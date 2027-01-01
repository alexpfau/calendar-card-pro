/**
 * Agenda's Summary as the card's element runs it (backlog item 769): measures each day's snippets,
 * has `utils/summary-fit.ts` lay them on the lines the day may take, and writes what it found on what
 * the render drew: which snippets show, where a line ends, how wide a cut title is and what "+N"
 * counts.
 *
 * It runs after every render, before anything is painted, and once more for each new width and after
 * a font has loaded. A snippet is measured once, for as long as what it says and the fonts it is
 * drawn in stay as they are, and a line once for each width of the card, so a pass over days nothing
 * has changed on reads the card's width and no more. Everything that has to be measured is read in
 * one layout.
 *
 * An event over several days stands on the first of its days in view with room for it
 * (`summary-days.ts` › `standOnce`). Its first day holds it whether or not it is drawn there, and
 * beside it how it reads on a later day, both hidden and measured with the rest. So every pass works
 * out the same day from the same widths, whichever day the event is drawn on, and one more draw puts
 * it there (`_giveDays`).
 */

import { type LaterElement, MARK_CLASS, SNIPPET_CLASS, type SummaryLineElement } from './summary';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx, pageScale } from '../utils/content-box';
import { getLocalDateKey } from '../utils/dates';
import { textWidth } from '../utils/month-line-fit';
import { measureSoon, watchSizes } from '../utils/rests';
import * as SummaryFit from '../utils/summary-fit';
import * as Zone from '../utils/zone';

/** What the Summary asks of the card. */
export interface SummaryHost {
  config(): Types.Config;
  effectiveView(): Types.EffectiveView;
  isConnected(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  /** Whether the days scroll on without an end, so that only those around the reader are drawn. */
  daysRunOn(): boolean;
}

/** Where the date stands above its items, since the line beside it would be too short. */
export const STACKED = 'data-stacked';

/**
 * What a line leaves out where a snippet doesn't fit it otherwise: its trips' days, then its times
 * too.
 */
export const BARE = 'data-bare';
const LEVELS = ['', 'days', 'times'] as const;
type Level = (typeof LEVELS)[number];

/** On a line while its snippets are measured, each as wide as what it says. */
export const MEASURED = 'data-measured';

/** How much closer than the line's gap "+N" follows today's mark: the to-do file's rule beside it. */
const MARK_CLOSER = 4;

/** On today's mark where the date above its items leaves it no room beside "+N". */
export const ON_LINE = 'data-on-line';

/** The line beside a date below which the date goes above it, in the titles' size. */
const LEAST_LINE_EM = 12;

/**
 * How much longer the line has to be for the date to come back beside it, in pixels. So that a width
 * at the threshold doesn't flicker, a card that grew into this band keeps its dates above and may
 * hold other events on a day, or a trip on another one, than a card drawn at that width.
 */
const STACK_HYSTERESIS = 8;

/** Kept free at a line's end, so rounding never wraps its last snippet. */
const LINE_SLACK = 0.5;

/** How many texts' widths are remembered at most. */
const TEXTS = 4000;

/** A snippet's size and what its title is measured with. */
interface Size extends SummaryFit.SnippetSize {
  readonly font: string;
}

/** What a snippet measured at each level, for as long as it says the same. */
interface Known {
  readonly says: string;
  readonly sizes: Partial<Record<Level, Size>>;
}

/** One day's line. */
interface Day {
  readonly line: SummaryLineElement;
  readonly table: HTMLElement;
  readonly more: HTMLButtonElement;
  /** Today's overdue entry, which stands before "+N". */
  readonly mark: HTMLElement | null;
  /** What is laid out on its lines. */
  readonly elements: ReadonlyArray<HTMLElement>;
  /** Its events, those that found room on another day included. */
  readonly events: ReadonlyArray<HTMLElement>;
  /** Everything it holds in its order, but for what came from another day. */
  readonly own: ReadonlyArray<HTMLElement>;
  /** How those that may go to a later day read there, each after the snippet it has here. */
  readonly later: ReadonlyArray<LaterElement>;
}

/** What a day's lines were last laid out from, and what was written on them. */
interface Laid {
  readonly elements: ReadonlyArray<HTMLElement>;
  readonly known: ReadonlyArray<Known>;
  readonly room: SummaryFit.DayRoom;
  readonly over: ReadonlyArray<HTMLElement>;
}

/** What a day holds of its own, and what that has to fit into. */
interface Stood {
  readonly sizes: ReadonlyArray<Size>;
  readonly room: SummaryFit.DayRoom;
}

/** What all the days of a pass share. */
interface Pass {
  readonly days: ReadonlyArray<Day>;
  readonly lines: Types.SummaryLines;
  readonly focused: Element | null;
  /** The card's width for its days, in its own pixels, and the page's pixels per pixel of it. */
  readonly width: number;
  readonly scale: number;
}

/** One card's Summary. */
export class SummaryController {
  constructor(private readonly _host: SummaryHost) {}

  /** Whether the dates stand above their items. */
  private _stacked = false;

  /** What the measurements below were taken in: the configuration and the fonts it draws with. */
  private _drawnIn = '';
  private _drawnWith: Types.Config | null = null;
  private _known = new WeakMap<HTMLElement, Known>();
  private _laid = new WeakMap<HTMLElement, Laid>();
  /** Each day's line, by its date's words, the card's width and where the date stands. */
  private _lengths = new Map<string, number>();
  private _mores = new Map<string, number>();
  private _marks = new Map<string, number>();
  /** How wide the date of a day with a mark is. */
  private _dates = new Map<string, number>();
  private _texts = new Map<string, number>();
  private _gap = 0;
  /** The date each event without room on its first day was given. */
  private _places = new Map<string, string>();
  /**
   * What each day held when it was last drawn, by its date. Days that scroll on are drawn around what is
   * in view alone, and one further out is taken for as full as it was.
   */
  private readonly _stood = new Map<string, Stood>();
  /** Whether a day was laid out anew since. */
  private _unsettled = false;

  private _observer: ResizeObserver | null = null;
  private _observed: HTMLElement | null = null;
  private _frame: (() => void) | null = null;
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

  /** The dates events were given, the same object until one moves. */
  get places(): ReadonlyMap<string, string> {
    return this._places;
  }

  /** The date an event that stands once was given in place of its first in view, by its key. */
  readonly placeOf = (key: string): string | undefined => this._places.get(key);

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

  /**
   * Forgets where events stood that are no longer held, and what days held that aren't.
   *
   * @param days - The days held
   */
  keepPlaces(days: ReadonlyArray<Types.EventsByDay>): void {
    if (this._stood.size > 0) {
      const dates = new Set(days.map(({ timestamp }) => getLocalDateKey(new Date(timestamp))));
      for (const date of this._stood.keys()) if (!dates.has(date)) this._stood.delete(date);
    }
    if (this._places.size === 0) return;
    const held = new Set(days.flatMap(({ events }) => events.map((each) => each._standsOnce?.key)));
    for (const key of this._places.keys()) if (!held.has(key)) this._places.delete(key);
  }

  /** Stops watching. */
  stop(): void {
    this._places = new Map();
    this._stood.clear();
    this._observer?.disconnect();
    this._observer = null;
    this._observed = null;
    this._fontsCleanup?.();
    this._fontsCleanup = null;
    this._frame?.();
    this._frame = null;
  }

  private _drawn(): Day[] {
    const lines = this._host.renderRoot().querySelectorAll<SummaryLineElement>('.summary-line');
    return [...lines].flatMap((line) => {
      const more = line.querySelector<HTMLButtonElement>(':scope > .summary-more');
      const table = line.closest('table');
      if (!more || !table) return [];
      const snippets = [...line.querySelectorAll<HTMLElement>(`:scope > .${SNIPPET_CLASS}`)].filter(
        titleOf,
      );
      const but = (...stands: string[]) =>
        snippets.filter(({ dataset }) => !stands.includes(dataset.once ?? ''));
      return [
        {
          line,
          table,
          more,
          mark: line.querySelector<HTMLElement>(`:scope > .${MARK_CLASS}`),
          elements: but('away', 'later'),
          events: but('later').filter((element) => element.classList.contains('event')),
          own: but('later', 'came'),
          later: snippets.filter(({ dataset }) => dataset.once === 'later'),
        },
      ];
    });
  }

  /** Watches the length of the lines, all of them as long as the first, and the fonts. */
  private _watch(line: HTMLElement): void {
    if (typeof ResizeObserver !== 'undefined' && this._observed !== line) {
      this._observer ??= watchSizes(() => this._schedule());
      this._observer.disconnect();
      this._observer.observe(line);
      this._observed = line;
    }
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (this._fontsCleanup || !fonts) return;
    // `ready` as well while one is on its way, since WebKit announces no font a page's first text
    // loads.
    let watching = true;
    const loaded = () => {
      if (!watching) return;
      this._drawnWith = null;
      this._schedule();
    };
    if (fonts.status === 'loading') void fonts.ready?.then(loaded);
    fonts.addEventListener?.('loadingdone', loaded);
    this._fontsCleanup = () => {
      watching = false;
      fonts.removeEventListener?.('loadingdone', loaded);
    };
  }

  /** Lays the days out again on the next frame, as laying them out resizes what is watched. */
  private _schedule(): void {
    if (this._frame !== null || typeof requestAnimationFrame === 'undefined') return;
    this._frame = measureSoon(this._host.renderRoot(), () => {
      this._frame = null;
      const drawn = this._lines === undefined ? [] : this._drawn();
      if (drawn.length > 0) this._fit(drawn);
    });
  }

  private _fit(days: ReadonlyArray<Day>): void {
    this._forget(days);
    const [{ table }] = days;
    const rect = table.getBoundingClientRect();
    // Not laid out yet: every snippet stays, and the card's first width lays them out.
    if (rect.width <= 0) return;
    const scale = pageScale(table, rect);
    const pass: Pass = {
      days,
      lines: this._lines ?? 1,
      focused: focusedIn(this._host.renderRoot()),
      width: rect.width / scale,
      scale,
    };
    this._place(pass);

    const lengths = this._lengthsOf(pass);
    let left = days.map((day, at) => ({ day, length: lengths[at] }));
    this._measureMores(pass);
    const writes: Array<() => void> = [];
    // Large text on a narrow line: what a day gives up so that a title has room.
    for (const level of LEVELS) {
      this._measure(
        left.map(({ day }) => day),
        level,
        scale,
      );
      left = left.filter(({ day, length }) => {
        const known = day.elements.map((element) => this._known.get(element)!);
        const room = this._roomOf(day, length, pass);
        const before = this._laid.get(day.line);
        if (before && level === '' && sameDay(before, day, known, room)) {
          writes.push(() => say(day, before.over, pass));
          return false;
        }
        this._unsettled = true;
        const sizes = known.map((each) => each.sizes[level]!);
        const plan = SummaryFit.planDay(sizes, room);
        if (plan.tight && level !== LEVELS[LEVELS.length - 1]) return true;
        const cuts = this._cutsOf(day, sizes, plan);
        writes.push(() => {
          const over = write(day, sizes, plan, cuts, room, level, pass);
          this._laid.set(day.line, { elements: day.elements, known, room, over });
        });
        return false;
      });
    }
    writes.forEach((run) => run());
    this._setMarks(pass, lengths);
    if (this._giveDays(pass, lengths)) this._host.requestUpdate();
  }

  /**
   * Gives each event without room on its first day in view the next of its days with any, beside
   * what stands there and those given it before.
   *
   * @returns Whether any was given another day than before
   */
  private _giveDays(pass: Pass, lengths: ReadonlyArray<number>): boolean {
    const { days, focused } = pass;
    // One with the focus stays on the day it went to.
    if (!this._unsettled || (focused as HTMLElement | null)?.dataset.once === 'came') return false;
    this._unsettled = false;
    const sizeOf = (element: HTMLElement) => this._known.get(element)!.sizes['']!;
    const shows = (at: number, sizes: ReadonlyArray<Size>, room: SummaryFit.DayRoom) => {
      const { rows, tight } = SummaryFit.planDay(sizes, room);
      return tight ? at === (room.keep[0] ?? 0) : rows.flat().some(({ item }) => item === at);
    };
    // One whose first day isn't drawn by now stays where it went from there.
    const keyOn = (element: HTMLElement) => (element as LaterElement).calendarCardOnce?.key ?? '';
    const drawn = new Set(days.flatMap(({ own }) => own.map(keyOn)));
    const isRun = this._host.daysRunOn();
    const kept = new Map([...this._places].filter(([key]) => isRun && !drawn.has(key)));
    const homeless: LaterElement[] = [];
    const taken = new Map(
      days.map((day, at) => {
        const roomFor = (elements: ReadonlyArray<HTMLElement>) =>
          this._roomOf({ ...day, elements }, lengths[at], pass);
        const without = day.later.filter(({ previousElementSibling: here }) => {
          const place = day.own.indexOf(here as HTMLElement);
          return !shows(place, day.own.map(sizeOf), roomFor(day.own));
        });
        homeless.push(...without);
        const gone = without.map((element) => element.previousElementSibling);
        const stays = [
          ...day.own.filter((element) => !gone.includes(element)),
          ...day.elements.filter(
            (element) => element.dataset.once === 'came' && kept.has(keyOn(element)),
          ),
        ];
        return [dateOf(day), { sizes: stays.map(sizeOf), room: roomFor(stays) }] as const;
      }),
    );
    taken.forEach((stood, date) => this._stood.set(date, stood));
    const [{ room: any }] = taken.values();
    const dates = [...taken.keys()];
    // A day that isn't drawn has nothing on it, but for one before or after those drawn as days scroll
    // on, which holds what it did when it was.
    const isOut = (date: string) => isRun && (date < dates[0] || date > dates[dates.length - 1]);
    const undrawn = (date: string): Stood => {
      const { sizes, room } = (isOut(date) ? this._stood.get(date) : undefined) ?? {
        sizes: [],
        room: { ...any, beyond: false, mark: 0, keep: [], last: [] },
      };
      return { sizes, room: { ...room, line: any.line, moreApart: any.moreApart } };
    };
    const places = new Map(kept);
    for (const element of homeless) {
      const { key, days: later } = element.calendarCardOnce!;
      for (const date of later) {
        const { sizes, room } = taken.get(date) ?? undrawn(date);
        const all = [...sizes, sizeOf(element)];
        const beside = { ...room, last: [...room.last, sizes.length] };
        if (!shows(sizes.length, all, beside)) continue;
        taken.set(date, { sizes: all, room: beside });
        places.set(key, date);
        break;
      }
    }
    if (JSON.stringify([...this._places]) === JSON.stringify([...places])) return false;
    this._places = places;
    return true;
  }

  /** What a day's snippets have to fit into. */
  private _roomOf(
    { line, table, mark, elements, events }: Day,
    length: number,
    pass: Pass,
  ): SummaryFit.DayRoom {
    // What has the focus keeps its place, whoever else would come first (`placesOf`).
    const held = elements.findIndex((element) => element === pass.focused);
    const placed = (which: 'first' | 'last') =>
      (line.calendarCardSummary?.order[which] ?? []).map((at) => elements.indexOf(events[at]));
    return {
      line: length - LINE_SLACK,
      gap: this._gap,
      more: this._mores.get(widest(line)) ?? 0,
      lines: pass.lines,
      beyond: (line.calendarCardSummary?.ended ?? 0) > 0,
      moreApart: this._stacked,
      mark:
        mark && !this._besideDate(table, mark, line, length)
          ? (this._marks.get(saidBy(mark)) ?? 0)
          : 0,
      keep: [...new Set([held, ...placed('first')])].filter((at) => at >= 0),
      last: placed('last').filter((at) => at >= 0),
    };
  }

  /** Forgets every measurement once the card draws with another configuration or other fonts. */
  private _forget(days: ReadonlyArray<Day>): void {
    const [{ line, more }] = days;
    const elements = days.flatMap((day) => day.elements);
    const config = this._host.config();
    const parts = ['.month-line-title', '.month-line-time', '.month-line-label'].map((part) =>
      elements.map((element) => element.querySelector(`:scope > ${part}`)).find(Boolean),
    );
    const gap = getComputedStyle(line).columnGap;
    const drawnIn = [gap, ...[more, ...parts].map((part) => (part ? fontOf(part) : ''))].join('|');
    if (this._drawnWith === config && this._drawnIn === drawnIn) return;
    this._drawnWith = config;
    this._drawnIn = drawnIn;
    this._gap = computedPx(gap);
    this._known = new WeakMap();
    this._laid = new WeakMap();
    this._stood.clear();
    for (const known of [this._lengths, this._mores, this._marks, this._dates, this._texts])
      known.clear();
  }

  /** Puts the dates beside their lines, or above them where that leaves too little of a line. */
  private _place(pass: Pass): void {
    const { days } = pass;
    const stack = (on: boolean) =>
      days.forEach(({ table }) => {
        if (table.hasAttribute(STACKED) !== on) table.toggleAttribute(STACKED, on);
      });
    const { line } = days[0];
    const first = days.find(({ elements }) => elements.length > 0)?.elements[0];
    const key = lengthKey(days[0], pass.width, false);
    let beside = this._lengths.get(key);
    if (beside === undefined) {
      stack(false);
      beside = lengthOf(line, pass.scale);
      this._remember(key, beside);
    }
    const em = Math.max(computedPx(getComputedStyle(titleOf(first) ?? line).fontSize), 1);
    const least = LEAST_LINE_EM * em + (this._stacked ? STACK_HYSTERESIS : 0);
    this._stacked = beside > 0 && beside < least;
    stack(this._stacked);
  }

  /** How long each day's line is: read once for every date at every width of the card. */
  private _lengthsOf({ days, width, scale }: Pass): number[] {
    return days.map((day) => {
      const key = lengthKey(day, width, this._stacked);
      const known = this._lengths.get(key);
      if (known !== undefined) return known;
      const length = lengthOf(day.line, scale);
      this._remember(key, length);
      return length;
    });
  }

  private _remember(key: string, length: number): void {
    if (this._lengths.size > TEXTS) this._lengths.clear();
    this._lengths.set(key, length);
  }

  /** Measures "+N" for every count of digits the days can need, and today's mark. */
  private _measureMores({ days, scale }: Pass): void {
    for (const { mark, table } of days) {
      if (!mark) continue;
      const text = saidBy(mark);
      if (!this._marks.has(text)) this._marks.set(text, lengthOf(mark, scale));
      const date = table.querySelector('.summary-date');
      if (date && !this._dates.has(dateSays(table))) {
        this._dates.set(dateSays(table), lengthOf(date, scale));
      }
    }
    const due = new Map<string, HTMLButtonElement>();
    for (const { line, more } of days) {
      const text = widest(line);
      if (!this._mores.has(text) && !due.has(text)) due.set(text, more);
    }
    const drawn = [...due].map(([text, more]) => {
      const was = { text: more.textContent, hidden: more.hidden };
      more.textContent = text;
      more.hidden = false;
      return { text, more, was };
    });
    for (const { text, more } of drawn) this._mores.set(text, lengthOf(more, scale));
    for (const { more, was } of drawn) {
      more.textContent = was.text;
      more.hidden = was.hidden;
    }
  }

  /**
   * Whether today's mark has room on the date's own line, between the date and "+N", where the dates
   * stand above their items. Elsewhere it is on the items' last line.
   *
   * @param more - How wide "+N" is, as wide as it can get unless said
   */
  private _besideDate(
    table: HTMLElement,
    mark: HTMLElement,
    line: SummaryLineElement,
    length: number,
    more = line.calendarCardSummary?.items ? (this._mores.get(widest(line)) ?? 0) : 0,
  ): boolean {
    if (!this._stacked) return false;
    const date = this._dates.get(dateSays(table)) ?? 0;
    const ends = [this._marks.get(saidBy(mark)) ?? 0, more].filter((width) => width > 0);
    // Half a gap is enough between the date and what is no part of it.
    return ends.reduce((sum, width) => sum + this._gap + width, date - this._gap / 2) <= length;
  }

  /** Puts today's mark before "+N" where both stand beside the date, at the width "+N" has there. */
  private _setMarks({ days, scale }: Pass, lengths: ReadonlyArray<number>): void {
    days.forEach(({ line, table, mark, more, elements }, at) => {
      if (!mark) return;
      let width = 0;
      if (this._stacked && !more.hidden) {
        const text = saidBy(more);
        width = this._mores.get(text) ?? lengthOf(more, scale);
        this._mores.set(text, width);
      }
      // "3 ended" is longer than "+3", and leaves the items' line to the mark.
      const alone = elements.every((element) => element.hidden);
      const beside = this._besideDate(table, mark, line, lengths[at], alone ? width : undefined);
      const end = beside && width > 0 ? `${width + this._gap - MARK_CLOSER}px` : '';
      if (mark.style.insetInlineEnd !== end) mark.style.insetInlineEnd = end;
      const onLine = this._stacked && !beside;
      if (mark.hasAttribute(ON_LINE) !== onLine) mark.toggleAttribute(ON_LINE, onLine);
    });
  }

  /** Measures the snippets that haven't been at this level, all of them in one layout. */
  private _measure(days: ReadonlyArray<Day>, level: Level, scale: number): void {
    const due = days.flatMap((day) =>
      [
        ...new Set([
          ...day.elements,
          // What isn't drawn is measured for `_giveDays` alone, which reads it as it is said whole.
          ...(level === '' ? [...day.own, ...day.later] : []),
        ]),
      ].flatMap((element) => {
        const says = saysOf(element);
        let known = this._known.get(element);
        if (known?.says !== says) {
          known = { says, sizes: {} };
          this._known.set(element, known);
        }
        return known.sizes[level] ? [] : [{ day, element, known }];
      }),
    );
    if (due.length === 0) return;
    const lines = new Map(due.map(({ day }) => [day.line, day.line.getAttribute(BARE)]));
    lines.forEach((_, line) => {
      line.toggleAttribute(MEASURED, true);
      bare(line, level);
    });
    for (const { element } of due) {
      element.hidden = false;
      element.style.marginInlineEnd = '';
      titleOf(element)!.style.removeProperty('max-width');
    }
    for (const { element, known } of due) {
      const title = titleOf(element)!;
      const style = getComputedStyle(title);
      const text = Math.max(
        0,
        lengthOf(title, scale) - computedPx(style.paddingLeft) - computedPx(style.paddingRight),
      );
      known.sizes[level] = {
        fixed: lengthOf(element, scale) - text,
        title: text,
        em: computedPx(style.fontSize),
        font: fontOf(title),
      };
    }
    for (const { element } of due) element.hidden = /away|later/.test(element.dataset.once ?? '');
    lines.forEach((was, line) => {
      line.removeAttribute(MEASURED);
      bare(line, (was ?? '') as Level);
    });
  }

  /** How wide each cut title is drawn, by its snippet's place in the day. */
  private _cutsOf(
    { elements }: Day,
    sizes: ReadonlyArray<Size>,
    { rows }: SummaryFit.DayPlan,
  ): ReadonlyMap<number, number> {
    const cuts = new Map<number, number>();
    for (const row of rows) {
      for (const { item, title: width } of row) {
        if (width === undefined) continue;
        const title = titleOf(elements[item])!;
        const { font, em } = sizes[item];
        const text = title.textContent ?? '';
        const measure = (part: string) => this._textWidth(part, title, font);
        const ellipsis = measure('\u2026');
        const floor = (row.length > 1 ? SummaryFit.TITLE_FLOOR_EM : SummaryFit.TITLE_ALONE_EM) * em;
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
                measure: (end) => measure(text.slice(0, end)) ?? 0,
              }),
        );
      }
    }
    return cuts;
  }

  /** A text's width in a title's font, measured once. */
  private _textWidth(text: string, title: HTMLElement, font: string): number | undefined {
    const key = `${font}\n${text}`;
    const known = this._texts.get(key);
    if (known !== undefined) return known;
    const width = textWidth(text, title);
    if (width === undefined) return undefined;
    if (this._texts.size > TEXTS) this._texts.clear();
    this._texts.set(key, width);
    return width;
  }
}

/** A day's date, as the events' days are written. */
const dateOf = ({ line }: Day): string =>
  getLocalDateKey(new Date(line.calendarCardSummary?.day ?? 0));

/** The element that holds focus in the card. */
function focusedIn(root: HTMLElement | DocumentFragment): Element | null {
  return root instanceof ShadowRoot ? root.activeElement : null;
}

/** How long a box is, in the card's own pixels. */
function lengthOf(element: Element, scale: number): number {
  return element.getBoundingClientRect().width / scale;
}

/** What decides how long a day's line is: its date, the card's width and where the date stands. */
function lengthKey({ table }: Day, width: number, stacked: boolean): string {
  const date = table.querySelector('.date-column');
  const looks = `${table.className}|${date?.querySelector('.summary-date')?.className ?? ''}`;
  return `${stacked}|${width.toFixed(1)}|${looks}|${date?.textContent ?? ''}`;
}

/** The font a text is drawn in, as far as it decides how wide the text is. */
function fontOf(element: Element): string {
  const style = getComputedStyle(element);
  return [
    style.fontStyle,
    style.fontWeight,
    style.fontStretch,
    style.fontSize,
    style.fontFamily,
    style.letterSpacing,
    style.wordSpacing,
  ].join(' ');
}

/** What a snippet says and looks like, as far as either decides how wide it is. */
function saysOf(element: HTMLElement): string {
  const label = element.querySelector(':scope > .month-line-label');
  // Without the margin `write` gives a line's last snippet, nor the space it stands behind.
  const style = element.style.cssText.replace(/margin-inline-end:[^;]*;?\s*/, '').trim();
  return [element.className, style, label?.innerHTML ?? '', element.textContent].join('\n');
}

const titleOf = (element: HTMLElement | undefined) =>
  element?.querySelector<HTMLElement>(':scope > .month-line-title');

/** What a day's date says, as far as it decides how wide it is. */
const dateSays = (table: HTMLElement): string =>
  `${table.querySelector('.summary-date')?.className}|${table.querySelector('.date-column')?.textContent}`;

const saidBy = (element: HTMLElement): string => element.textContent ?? '';

/** A day's "+N" with as many digits as it can need. */
function widest({ calendarCardSummary: words }: SummaryLineElement): string {
  if (!words) return '';
  return words.text(Number(String(words.items).replace(/\d/g, '8')), 'more');
}

function bare(line: HTMLElement, level: Level): void {
  if (level === '') line.removeAttribute(BARE);
  else line.setAttribute(BARE, level);
}

/** Whether a day would be laid out from the very same as it was. */
function sameDay(
  before: Laid,
  { elements }: Day,
  known: ReadonlyArray<Known>,
  room: SummaryFit.DayRoom,
): boolean {
  const same = <T>(a: ReadonlyArray<T>, b: ReadonlyArray<T>) =>
    a.length === b.length && a.every((each, at) => each === b[at]);
  const { keep, last, ...rest } = room;
  return (
    same(before.elements, elements) &&
    same(before.known, known) &&
    same(before.room.keep, keep) &&
    same(before.room.last, last) &&
    Object.entries(rest).every(
      ([key, value]) => before.room[key as keyof SummaryFit.DayRoom] === value,
    )
  );
}

/** Writes a day's lines on what was drawn, and returns the snippets they have no room for. */
function write(
  day: Day,
  sizes: ReadonlyArray<Size>,
  { rows, moreAlone }: SummaryFit.DayPlan,
  cuts: ReadonlyMap<number, number>,
  { line: length, gap }: SummaryFit.DayRoom,
  level: Level,
  pass: Pass,
): HTMLElement[] {
  const { line, elements } = day;
  const placed = new Set(rows.flat().map(({ item }) => elements[item]));
  bare(line, level);
  elements.forEach((element, at) => {
    if (placed.has(element)) element.hidden = false;
    element.style.marginInlineEnd = '';
    const cut = cuts.get(at);
    titleOf(element)!.style.maxWidth = cut === undefined ? '' : `${cut}px`;
  });
  rows.forEach((row, at) => {
    // What is left of the line goes after its last snippet, so the next one starts a new line
    // whatever its width.
    if (at === rows.length - 1 && !moreAlone) return;
    const used = row.reduce(
      (sum, { item }) => sum + gap + sizes[item].fixed + (cuts.get(item) ?? sizes[item].title),
      -gap,
    );
    const last = elements[row[row.length - 1].item];
    last.style.marginInlineEnd = `${Math.max(0, length - used)}px`;
  });
  const over = elements.filter((element) => !placed.has(element));
  say(day, over, pass);
  // After "+N" has the focus of the one that had it.
  for (const element of over) element.hidden = true;
  return over;
}

/** Says in "+N" what the lines leave out, and hands it the focus of a snippet among that. */
function say({ line, more, elements }: Day, over: ReadonlyArray<HTMLElement>, pass: Pass): void {
  const { focused, lines } = pass;
  const shown = elements.filter((element) => !over.includes(element));
  const words = line.calendarCardSummary;
  const count = over.length + (words?.ended ?? 0);
  // All of a day's snippets on as many lines as they take leave nothing worth counting.
  if (!words || count === 0 || (lines === 0 && shown.length > 0)) {
    // Its last snippet takes the focus of a "+N" the line no longer needs.
    if (more === focused) shown[shown.length - 1]?.focus({ preventScroll: true });
    if (!more.hidden) more.hidden = true;
    return;
  }
  const has = (name: string) => over.filter(({ classList }) => classList.contains(name)).length;
  const ended = words.ended + has('past-event');
  const as = shown.length > 0 ? 'more' : ended === count ? 'ended' : count > 1 ? 'items' : 'more';
  const text = words.text(count, as);
  if (more.textContent !== text) more.textContent = text;
  const name = words.name(count, as, ended, has('todo-line'));
  if (more.getAttribute('aria-label') !== name) more.setAttribute('aria-label', name);
  more.toggleAttribute('data-instead', as !== 'more');
  if (more.hidden) more.hidden = false;
  if (over.some((element) => element === focused)) more.focus({ preventScroll: true });
}
