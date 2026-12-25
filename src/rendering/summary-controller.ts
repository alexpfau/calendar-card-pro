/**
 * Agenda's Summary as the card's element runs it (backlog item 769): measures each day's snippets,
 * has `utils/summary-fit.ts` lay them on the lines the day may take, and writes what it found on what
 * the render drew: which snippets show, where a line ends, how wide a cut title is and what "+N"
 * counts.
 *
 * It runs after every render, before anything is painted, and once more for each new width and after
 * a font has loaded. A pass reads every snippet of every day in one layout and writes them in one go.
 */

import { SNIPPET_CLASS, type SummaryLineElement } from './summary';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx, pageScale } from '../utils/content-box';
import { textWidth } from '../utils/month-line-fit';
import * as SummaryFit from '../utils/summary-fit';
import * as Zone from '../utils/zone';

/** What the Summary asks of the card. */
export interface SummaryHost {
  config(): Types.Config;
  effectiveView(): Types.EffectiveView;
  isConnected(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
}

/** Where the date stands above its items, since the line beside it would be too short. */
export const STACKED = 'data-stacked';

/**
 * What a line leaves out where not one snippet fits it whole: its trips' days, then its times too.
 */
export const BARE = 'data-bare';
const GIVES_WAY = ['days', 'times'] as const;

/** The line beside a date below which the date goes above it, in the titles' size. */
const LEAST_LINE_EM = 12;

/** How much longer the line has to be for the date to come back beside it, in pixels. */
const STACK_HYSTERESIS = 8;

/** Kept free at a line's end, so rounding never wraps its last snippet. */
const LINE_SLACK = 0.5;

/** One of a day's snippets. */
interface Snippet {
  readonly element: HTMLElement;
  readonly title: HTMLElement;
  readonly size: SummaryFit.SnippetSize;
}

/** One day's line. */
interface Day {
  readonly line: SummaryLineElement;
  readonly more: HTMLButtonElement;
  readonly elements: ReadonlyArray<HTMLElement>;
}

/** How a day's line was measured. */
interface Measured {
  readonly snippets: ReadonlyArray<Snippet>;
  readonly line: number;
  readonly gap: number;
  readonly more: number;
}

/** One card's Summary. */
export class SummaryController {
  constructor(private readonly _host: SummaryHost) {}

  /** Whether the dates stand above their items. */
  private _stacked = false;

  /** The line's length in the last pass, which a resize that leaves it alone needn't repeat. */
  private _width: number | null = null;

  private _observer: ResizeObserver | null = null;
  private _frame: number | null = null;
  private _fontsCleanup: (() => void) | null = null;

  /** The lines a day takes at most, where a Summary is drawn: asked of the configuration first. */
  private get _lines(): Types.SummaryLines | undefined {
    const lines = ViewConfig.summaryLines(this._host.config());
    return lines !== undefined && this._host.isConnected() && this._host.effectiveView() === 'list'
      ? lines
      : undefined;
  }

  /** Lays every day out after a render, and watches what would lay it out differently. */
  sync(): void {
    const drawn = this._lines === undefined ? [] : this._drawn();
    if (drawn.length === 0) {
      this.stop();
      return;
    }
    this._fit(drawn);
    this._watch(drawn[0].line);
  }

  /**
   * A day's "+N", where it counts anything.
   *
   * @param day - Any moment of the day
   * @returns The button, or undefined
   */
  moreOn(day: Date): HTMLElement | undefined {
    return this._drawn().find(({ line: { calendarCardSummary: words }, more }) => {
      return words && !more.hidden && Zone.sameDay(new Date(words.day), day);
    })?.more;
  }

  /**
   * The "+N" that counts the event a search's pick rings, where its day's lines have no room for it.
   *
   * @returns The button and its day, or null where the event is drawn
   */
  ringMore(): { readonly button: HTMLElement; readonly day: Date } | null {
    for (const { line, more, elements } of this._lines === undefined ? [] : this._drawn()) {
      const ringed = elements.find(({ classList }) => classList.contains('search-ring'));
      if (!ringed?.hidden || !line.calendarCardSummary) continue;
      return { button: more, day: new Date(line.calendarCardSummary.day) };
    }
    return null;
  }

  /** Stops watching. */
  stop(): void {
    this._observer?.disconnect();
    this._observer = null;
    this._width = null;
    this._fontsCleanup?.();
    this._fontsCleanup = null;
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
  }

  private _drawn(): Day[] {
    const lines = this._host.renderRoot().querySelectorAll<SummaryLineElement>('.summary-line');
    return [...lines].flatMap((line) => {
      const more = line.querySelector<HTMLButtonElement>(':scope > .summary-more');
      const elements = [...line.querySelectorAll<HTMLElement>(`:scope > .${SNIPPET_CLASS}`)];
      return more ? [{ line, more, elements }] : [];
    });
  }

  /** Watches the length of the lines, all of them as long as the first, and the fonts. */
  private _watch(line: HTMLElement): void {
    if (typeof ResizeObserver !== 'undefined') {
      this._observer ??= new ResizeObserver(() => this._schedule(false));
      this._observer.disconnect();
      this._observer.observe(line);
    }
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (this._fontsCleanup || !fonts) return;
    // `ready` as well, since WebKit announces no font a page's first text loads.
    let watching = true;
    const loaded = () => {
      if (watching) this._schedule(true);
    };
    void fonts.ready?.then(loaded);
    fonts.addEventListener?.('loadingdone', loaded);
    this._fontsCleanup = () => {
      watching = false;
      fonts.removeEventListener?.('loadingdone', loaded);
    };
  }

  /** Lays the days out again on the next frame, as laying them out resizes what is watched. */
  private _schedule(always: boolean): void {
    if (always) this._width = null;
    if (this._frame !== null || typeof requestAnimationFrame === 'undefined') return;
    this._frame = requestAnimationFrame(() => {
      this._frame = null;
      const drawn = this._lines === undefined ? [] : this._drawn();
      if (drawn.length === 0) return;
      if (this._width !== null && Math.abs(lengthOf(drawn[0].line) - this._width) < 0.5) return;
      this._fit(drawn);
    });
  }

  private _fit(days: ReadonlyArray<Day>): void {
    const lines = this._lines ?? 1;
    const focused = focusedIn(this._host.renderRoot());

    this._place(days);
    days.forEach(lay);
    const room = lengthOf(days[0].line);
    this._width = room;
    // Not laid out yet: every snippet stays, and the card's first width lays them out.
    if (room <= 0) {
      for (const { more } of days) more.hidden = true;
      return;
    }
    const measured = days.map((day) => measure(day));

    const planned = days.map((day, at) => {
      const plan = this._plan(day, measured[at], lines, focused);
      return { day, measured: measured[at], plan };
    });
    // Large text on a narrow line: what a day that would show nothing gives up for a title.
    for (const given of GIVES_WAY) {
      const empty = planned.filter(({ day, plan }) => day.elements.length > 0 && !plan.rows.length);
      empty.forEach(({ day }) => day.line.setAttribute(BARE, given));
      const again = empty.map(({ day }) => measure(day));
      empty.forEach((each, at) => {
        each.measured = again[at];
        each.plan = this._plan(each.day, again[at], lines, focused);
      });
    }

    // Reads every cut title before anything is written.
    const cuts = planned.map(({ measured, plan }) => cutsOf(measured, plan));
    planned.forEach(({ day, measured, plan }, at) => {
      write(day, measured, plan, cuts[at], lines, focused);
    });
  }

  private _plan(
    day: Day,
    { snippets, line, gap, more }: Measured,
    lines: Types.SummaryLines,
    focused: Element | null,
  ): SummaryFit.DayPlan {
    // What has the focus keeps its place, and what is on now takes one.
    const held = snippets.findIndex(({ element }) => element === focused);
    const now = snippets.findIndex(({ element }) => element.classList.contains('event-now'));
    return SummaryFit.planDay(
      snippets.map(({ size }) => size),
      {
        line: line - LINE_SLACK,
        gap,
        more,
        lines,
        beyond: (day.line.calendarCardSummary?.beyond.count ?? 0) > 0,
        moreApart: this._stacked,
        keep: [...new Set([held, now])].filter((at) => at >= 0),
      },
    );
  }

  /** Puts the dates beside their lines, or above them where that leaves too little of a line. */
  private _place(days: ReadonlyArray<Day>): void {
    const tables = days.map(({ line }) => line.closest('table'));
    const stack = (on: boolean) => tables.forEach((table) => table?.toggleAttribute(STACKED, on));
    stack(false);
    const { line } = days[0];
    const beside = lengthOf(line);
    const text = days.flatMap(({ elements }) => elements.map(titleOf)).find(Boolean) ?? line;
    const em = Math.max(computedPx(getComputedStyle(text).fontSize), 1);
    const least = LEAST_LINE_EM * em + (this._stacked ? STACK_HYSTERESIS : 0);
    this._stacked = beside > 0 && beside < least;
    if (this._stacked) stack(true);
  }
}

/** The element that holds focus in the card. */
function focusedIn(root: HTMLElement | DocumentFragment): Element | null {
  return root instanceof ShadowRoot ? root.activeElement : null;
}

/** How long a line is, in the card's own pixels. */
function lengthOf(line: HTMLElement): number {
  const { width } = line.getBoundingClientRect();
  return width / pageScale(line);
}

/** Draws a day whole, as it is measured: every snippet, no title cut, and "+N" at its widest. */
function lay({ line, more, elements }: Day): void {
  line.removeAttribute(BARE);
  for (const element of elements) {
    element.hidden = false;
    element.style.marginInlineEnd = '';
    titleOf(element)?.style.removeProperty('max-width');
  }
  more.hidden = false;
  const words = line.calendarCardSummary;
  const digits = String(words?.items ?? 0).replace(/\d/g, '8');
  if (words) more.textContent = words.text(Number(digits), 'more');
}

const titleOf = (element: HTMLElement) =>
  element.querySelector<HTMLElement>(':scope > .month-line-title');

/** Reads a day as {@link lay} drew it. */
function measure({ line, more, elements }: Day): Measured {
  const scale = pageScale(line);
  const width = (element: Element) => element.getBoundingClientRect().width / scale;
  return {
    line: width(line),
    gap: computedPx(getComputedStyle(line).columnGap),
    more: width(more),
    snippets: elements.flatMap((element) => {
      const title = titleOf(element);
      if (!title) return [];
      const style = getComputedStyle(title);
      const text = Math.max(
        0,
        width(title) - computedPx(style.paddingLeft) - computedPx(style.paddingRight),
      );
      const em = computedPx(style.fontSize);
      return [{ element, title, size: { fixed: width(element) - text, title: text, em } }];
    }),
  };
}

/** How wide each cut title is drawn, by its snippet's place in the day. */
function cutsOf({ snippets }: Measured, { rows }: SummaryFit.DayPlan): ReadonlyMap<number, number> {
  const cuts = new Map<number, number>();
  for (const row of rows) {
    for (const { item, title: width } of row) {
      if (width === undefined) continue;
      const { title, size } = snippets[item];
      const text = title.textContent ?? '';
      const ellipsis = textWidth('\u2026', title);
      const floor =
        (row.length > 1 ? SummaryFit.TITLE_FLOOR_EM : SummaryFit.TITLE_ALONE_EM) * size.em;
      const room = Math.floor(width);
      cuts.set(
        item,
        ellipsis === undefined
          ? room
          : SummaryFit.cutWidth({
              text,
              width: room,
              floor,
              ellipsis,
              measure: (end) => textWidth(text.slice(0, end), title) ?? 0,
            }),
      );
    }
  }
  return cuts;
}

/** Writes a day's lines on what was drawn. */
function write(
  { line, more, elements }: Day,
  { snippets, line: length, gap }: Measured,
  { rows, moreAlone }: SummaryFit.DayPlan,
  cuts: ReadonlyMap<number, number>,
  lines: Types.SummaryLines,
  focused: Element | null,
): void {
  const shown = new Set<HTMLElement>();
  rows.forEach((row, at) => {
    let used = -gap;
    for (const { item } of row) {
      const { element, title, size } = snippets[item];
      const cut = cuts.get(item);
      if (cut !== undefined) title.style.maxWidth = `${cut}px`;
      used += gap + size.fixed + (cut ?? size.title);
      shown.add(element);
    }
    // What is left of the line goes after its last snippet, so the next one starts a new line
    // whatever its width.
    if (at < rows.length - 1 || moreAlone) {
      const last = snippets[row[row.length - 1].item].element;
      last.style.marginInlineEnd = `${Math.max(0, length - used - LINE_SLACK)}px`;
    }
  });
  const over = elements.filter((element) => !shown.has(element));
  for (const element of over) element.hidden = true;

  const words = line.calendarCardSummary;
  const beyond = words?.beyond ?? { count: 0, ended: 0 };
  const count = over.length + beyond.count;
  // All of a day's snippets on as many lines as they take leave nothing worth counting.
  if (!words || count === 0 || (lines === 0 && shown.size > 0)) {
    // Its last snippet takes the focus of a "+N" the line no longer needs.
    if (more === focused) [...shown].pop()?.focus({ preventScroll: true });
    more.hidden = true;
    return;
  }
  const has = (name: string) => over.filter(({ classList }) => classList.contains(name)).length;
  const ended = beyond.ended + has('past-event');
  const as = shown.size > 0 ? 'more' : ended === count ? 'ended' : count > 1 ? 'items' : 'more';
  more.textContent = words.text(count, as);
  more.toggleAttribute('data-instead', as !== 'more');
  more.setAttribute('aria-label', words.name(count, as, ended, has('todo-line')));
}
