/**
 * What the lines of Now & Next need of the card once they are drawn (`now-next.ts`): focus stays with
 * the event that had it as others come and go around it, and a low card's days keep some room.
 */

import { type NowNextContent, SIDE_BY_SIDE } from './now-next';
import { computedPx } from '../utils/content-box';
import { SCROLL_ROOM_LINE, hasRoom } from '../utils/events-room';
import { focusOn } from '../utils/press-focus';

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
   * Whether two events, one under the other, would leave the days of a low card too little: then one
   * is named. Judged from what the lines and the days take together, which naming one doesn't change.
   *
   * @param content - What the lines say
   */
  fit(content: NowNextContent | null | undefined): void {
    const low = !!content && content.running.length > 1 && this._isLow(content.running.length);
    if (low === this._low) return;
    this._low = low;
    this._host.requestUpdate();
  }

  private _isLow(running: number): boolean {
    if (!this._host.heightIsSet()) return false;
    const root = this._host.renderRoot();
    const lines = root.querySelector<HTMLElement>('.now-next');
    const word = lines?.querySelector<HTMLElement>('dt');
    const area = root.querySelector<HTMLElement>('.content-container');
    if (!lines || !word || !area || area.clientHeight === 0) return this._low;
    // Two on one line leave the days no less than one. As drawn, or by their width where one is.
    const [first, second] = lines.querySelectorAll<HTMLElement>('.now-next-item');
    const em = computedPx(getComputedStyle(word).fontSize);
    const beside = second
      ? first.offsetTop === second.offsetTop
      : lines.clientWidth - word.offsetWidth >= em * SIDE_BY_SIDE[running > 2 ? 1 : 0];
    if (beside) return false;
    // Three lines, two of them for what is on.
    const roomPx = area.clientHeight + lines.offsetHeight - 3 * word.offsetHeight;
    return !hasRoom(roomPx, !this._low, SCROLL_ROOM_LINE);
  }
}
