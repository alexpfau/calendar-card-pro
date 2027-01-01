/**
 * What the lines of Now & Next need of the card once they are drawn (`now-next.ts`): focus stays with
 * the event that had it as others come and go around it, and a low card's days keep some room.
 */

import { type NowNextContent, SIDE_BY_SIDE } from './now-next';
import { computedPx } from '../utils/content-box';
import { SCROLL_ROOM_LINE, hasRoom } from '../utils/events-room';
import { focusOn } from '../utils/press-focus';
import { measureSoon, watchSizes } from '../utils/rests';

/** How much more room than they take the two lines need to become one, so an edge doesn't flicker. */
const ONE_LINE_SPARE = 8;

/** On the lines while Now and Next stand on one. */
const ONE_LINE = 'data-one-line';

/** What the lines ask of the card. */
export interface NowNextHost {
  focusedInCard(): Element | null;
  /** Whether the card's height is set from outside, so its days take what the lines leave. */
  heightIsSet(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
}

/** One card's lines. */
export class NowNextController {
  constructor(private readonly _host: NowNextHost) {}

  /** What had the focus before a draw: which event or count it was, and which one in the lines. */
  private _had: { readonly of: string; readonly at: number; readonly ring: boolean } | null = null;
  private _low = false;
  private _oneLine = false;
  private _content: NowNextContent | null | undefined;
  private _observer: ResizeObserver | null = null;
  private _observed: Element | null = null;
  private _frame: (() => void) | null = null;

  /** Whether one event in progress is named, and the others are counted. */
  get namesOne(): boolean {
    return this._low;
  }

  /** What can take the focus, in order. */
  private _stops(): HTMLElement[] {
    return [
      ...this._host
        .renderRoot()
        .querySelectorAll<HTMLElement>('.now-next :is([data-now-next], .summary-more)'),
    ];
  }

  /** Before a draw: notes what has the focus. */
  beforeDraw(): void {
    const active = this._host.focusedInCard();
    this._had = null;
    if (!active?.closest('.now-next')) return;
    const at = this._stops().indexOf(active as HTMLElement);
    if (at < 0) return;
    const { nowNext: of = '' } = (active as HTMLElement).dataset;
    this._had = { of, at, ring: active.matches(':focus-visible') };
  }

  /**
   * After a draw: gives focus back where the draw took it. It goes to the same event, where that is
   * named elsewhere now, else to what stands in its place, else to the card.
   */
  afterDraw(): void {
    const had = this._had;
    this._had = null;
    if (!had || this._host.focusedInCard()) return;
    const stops = this._stops();
    focusOn(
      stops.find(({ dataset }) => (dataset.nowNext ?? '') === had.of) ??
        stops[had.at] ??
        this._host.renderRoot().querySelector<HTMLElement>('ha-card'),
      had.ring,
    );
  }

  /**
   * Lays the lines out for the room they have, before anything is painted: Now and Next on one line
   * where all of it fits whole, and one of two events named where both would leave the days of a low
   * card too little. The latter is judged from what the lines and the days take together, which
   * neither answer changes.
   *
   * @param content - What the lines say
   */
  fit(content: NowNextContent | null | undefined): void {
    const lines = content && this._host.renderRoot().querySelector<HTMLElement>('.now-next');
    this._content = content;
    this._watch(lines?.firstElementChild ?? null);
    // As tall as they are until they are laid out anew, so days scrolled to their end stay there.
    if (lines) lines.style.height = `${lines.offsetHeight}px`;
    if (lines) this._oneLine = this._fitsOneLine(lines);
    const low = !!content && content.running.length > 1 && this._isLow(content.running.length);
    if (lines) {
      lines.toggleAttribute(ONE_LINE, this._oneLine);
      lines.toggleAttribute('data-beside', this._standsBeside(lines) === true);
      for (const line of lines.querySelectorAll('.now-next-line')) {
        const [word, said] = line.children as HTMLCollectionOf<HTMLElement>;
        line.toggleAttribute('data-above', said.offsetTop > word.offsetTop);
      }
      // WebKit lays a size container out before it restyles what is in it, so the height is let go
      // only once that has been laid out.
      void lines.offsetHeight;
      lines.style.height = '';
    }
    if (low === this._low) return;
    this._low = low;
    this._host.requestUpdate();
  }

  /**
   * Lays the lines out again once the tile or its first word has another size at the card's own: a
   * font that loads late changes that, and nothing else says so in every browser. On the next frame,
   * as laying them out resizes what is watched.
   */
  private _watch(tile: Element | null): void {
    if (tile === this._observed || typeof ResizeObserver === 'undefined') return;
    this._observed = tile;
    this._observer?.disconnect();
    if (!tile) return;
    this._observer ??= watchSizes(() => {
      this._frame ??= measureSoon(this._host.renderRoot(), () => {
        this._frame = null;
        if (this._observed?.isConnected) this.fit(this._content);
      });
    });
    this._observer.observe(tile);
    this._observer.observe(tile.querySelector('dt')!);
  }

  /**
   * Whether Now and Next fit on one line with nothing cut. Leaves them on two, and notes on each
   * whether it fits whole on a line of its own.
   *
   * @param lines - The lines as drawn
   */
  private _fitsOneLine(lines: HTMLElement): boolean {
    const tile = lines.firstElementChild!;
    const { width } = tile.getBoundingClientRect();
    if (width === 0) return this._oneLine;
    const room = tile.clientWidth;
    lines.setAttribute(ONE_LINE, 'measured');
    const taken = tile.getBoundingClientRect().width;
    // In the card's own pixels, on a page drawn larger or smaller.
    const scale = room / width;
    const each = [...tile.children].map((line) => ({
      line,
      word: line.firstElementChild!.getBoundingClientRect().width,
      length: line.getBoundingClientRect().width,
    }));
    lines.removeAttribute(ONE_LINE);
    // What the tile takes beside its lines, and both words as wide as the longer one.
    const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(tile);
    const inside = room - computedPx(paddingInlineStart) - computedPx(paddingInlineEnd);
    const longest = Math.max(...each.map(({ word }) => word));
    for (const { line, word, length } of each) {
      line.toggleAttribute('data-whole', (length - word + longest) * scale + 1 <= inside);
    }
    return each.length > 1 && room - taken * scale >= (this._oneLine ? 0 : ONE_LINE_SPARE);
  }

  /** Whether what a line holds second stands beside the first: undefined where each holds one thing. */
  private _standsBeside(lines: HTMLElement): boolean | undefined {
    const second = lines.querySelector<HTMLElement>('dd > * + *');
    return second
      ? second.offsetTop === (second.previousElementSibling as HTMLElement).offsetTop
      : undefined;
  }

  private _isLow(running: number): boolean {
    if (!this._host.heightIsSet()) return false;
    const root = this._host.renderRoot();
    const lines = root.querySelector<HTMLElement>('.now-next');
    const word = lines?.querySelector<HTMLElement>('dt');
    const area = root.querySelector<HTMLElement>('.content-container');
    if (!lines || !word || !area || area.clientHeight === 0) return this._low;
    // Two on one line leave the days no less than one. As drawn, or by their width where one is.
    const stands = this._standsBeside(lines);
    const em = computedPx(getComputedStyle(word).fontSize);
    const beside =
      stands !== undefined
        ? this._oneLine || stands
        : word.parentElement!.clientWidth - word.offsetWidth >=
          em * SIDE_BY_SIDE[running > 2 ? 1 : 0];
    if (beside) return false;
    // Three lines, two of them for what is on.
    const roomPx = area.clientHeight + lines.offsetHeight - 3 * word.offsetHeight;
    return !hasRoom(roomPx, !this._low, SCROLL_ROOM_LINE);
  }
}
