/**
 * Weeks that scroll inside the card, week by week and without an end (`month.mode: weeks`): which
 * stand in view and which are drawn, and where the events of those outside the card's page come from.
 * The week on top is what the card shows: it names the month, the arrows count from it, and once the
 * weeks are at rest it starts the card's page, so everything else of the card goes by it.
 */

import * as Activation from './activation';
import { keepEdges } from './edge-fade';
import type { EmptyDays } from './month';
import { DOWN, MonthTrack, WEEK, WeekCount, stillSeen, veilWeeks } from './month-track';
import { type HeldSpan, type HeldWeeks, MonthsHeld, type MonthsHeldHost } from './months-held';
import type { Arrival } from './swipe-controller';
import * as Types from '../config/types';
import * as Dates from '../utils/dates';
import * as FormatUtils from '../utils/format';
import { FOLLOW, WEEKS_DRAWN, drawnFrom } from '../utils/month-follow';
import type { PageRange } from '../utils/paging';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

/** What the scrolling weeks ask of the card. */
export interface WeeksRunHost extends MonthsHeldHost {
  /** The page asked for that is to slide in, if one is. */
  arrival(): Arrival | null;
  cardFirstWeekday(): number;
  focusedInCard(): Element | null;
  isInitialLoad(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
}

/** The weeks a wide month draws of those that scroll. */
export interface WeeksView {
  /** The number of the first one drawn in the track, its first day, and how many there are. */
  readonly from: number;
  readonly start: Date;
  readonly count: number;
  /** The days with events or to-dos among them. */
  readonly days: ReadonlyArray<Types.EventsByDay>;
  /** What may be said of a week's days without events, or undefined while they are still to come. */
  readonly emptyDays: ReadonlyArray<EmptyDays | undefined>;
  /** Where the card opens, whose week number it may leave out. */
  readonly opens: Date;
  /** The weeks in view. */
  readonly shown: PageRange;
  /** How much of the weeks before and after those is seen at rest, in pixels. */
  readonly before: number;
  readonly after: number;
}

/** The card's page as it draws it. */
export interface WeeksPage {
  readonly start: Date;
  readonly days: ReadonlyArray<Types.EventsByDay>;
  readonly emptyDays: EmptyDays;
}

export class WeeksRun {
  private readonly _track = new MonthTrack(
    () => this._box,
    (box) => this._weekPx(box),
    (at, rests) => this._scrolled(at, rests),
    () => {
      this._veil();
      this._sized();
    },
    (top) => this._before(top),
    // As many as are drawn on either side of those in view.
    { ...DOWN, far: WEEKS_DRAWN.beyond },
    undefined,
    undefined,
    true,
    () => this._turned(),
  );
  private readonly _held: MonthsHeld;
  private readonly _count = new WeekCount(
    () => this._host.cardFirstWeekday(),
    () => {
      this._from = this._keeps = null;
      this._track.leaveTrack();
      this._part = 0;
    },
  );

  private get _box(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('[data-scrolls] > .month-track');
  }

  /** The first week in view, or the one a hand has nearest to it. */
  private readonly _top = new Paging.KeptDay();
  /** The first weekday the weeks were cut by. */
  private _cut: number | null = null;
  private _part = 0;
  /** The least a week may be, a date and a line, as the card measured it (`measureMonthFloors`). */
  leastPx = 1;
  /** How many are in view. */
  private _rows = 1;
  private _from: number | null = null;
  /** Where the card opens: its week is the one with nothing before it in view. */
  private _opens: Date | null = null;
  /** The card's page when it was last drawn, by its first day. */
  private readonly _page = new Paging.KeptDay();
  /** How many weeks one request covers. */
  private _span = 1;
  /** Which way the weeks went last, 0 before they did. */
  private _onward = 0;

  /** What the weeks around those in view and the month named were drawn as. */
  private _drawn: { readonly before: number; readonly named: number } | null = null;
  /** What each of the weeks drawn is filled from, `page` where that is the card's. */
  private _filled: ReadonlyArray<HeldWeeks | 'page' | undefined> = [];
  /** The first week in view as of when they were last at rest. */
  private readonly _rested = new Paging.KeptDay();

  /**
   * @param _host - The card
   * @param _moved - Hears that other weeks are in view, and whether they rest there
   * @param _adopts - Makes a week the start of the card's page, once its events are at hand
   * @param _sized - Hears that the weeks may have another height
   */
  constructor(
    private readonly _host: WeeksRunHost,
    private readonly _moved: (rests: boolean) => void,
    private readonly _adopts: (day: Date) => boolean,
    private readonly _sized: () => void,
  ) {
    this._held = new MonthsHeld(_host, () => this._cameIn());
  }

  /**
   * Cuts the weeks anew where the first weekday is another: those in view stay, by their first day, or go
   * on being the page's where they are.
   *
   * @param page - The page's first day by now
   */
  private _recut(page: Date): void {
    const cut = this._host.cardFirstWeekday();
    if (this._top.day) {
      // Counted here, so weeks counted anew are out of a hand's before their dates are said.
      const top = this._count.weekStart(this._count.weekNumber(this._top.day));
      if (this._cut !== null && this._cut !== cut) {
        this._top.day = this.away ? top : page;
        this._page.day = page;
      }
    }
    this._cut = cut;
  }

  /** The weeks in view, or null while the card draws none that scroll. */
  get inView(): PageRange | null {
    return this._top.day && { start: this._top.day, days: 7 * this._rows };
  }

  /**
   * The week on top while the card's page is the one it was drawn with, or null: a page turned puts its
   * own there.
   *
   * @param page - The page's first day
   */
  onTop(page: Date): Date | null {
    this._recut(page);
    return this._page.day?.getTime() === page.getTime() ? this._top.day : null;
  }

  /** The weeks in view, or while a hand has them those it took them from: whose dates are said. */
  get restedOn(): PageRange | null {
    if (!this._track.held) this._rested.day = this._top.day;
    return this._rested.day && { start: this._rested.day, days: 7 * this._rows };
  }

  /** Whether they are others than the card's page, as while their events are still to come. */
  get away(): boolean {
    return this._page.day !== null && this._top.day !== null && +this._top.day !== +this._page.day;
  }

  /** The month a week names: that of its last day. */
  private _names(week: Date): number {
    const last = Dates.addDays(week, 6);
    return Zone.at(Zone.year(last), Zone.month(last), 1).getTime();
  }

  /** The month the weeks name, as drawn. */
  get named(): number | null {
    return this._drawn?.named ?? null;
  }

  private _before(top: number): number {
    return this._opens && top === this._count.weekOutside(this._opens) ? 0 : WEEKS_DRAWN.before;
  }

  /** A share of the height for each, less what is seen of those before and after, and at least a line. */
  private _weekPx(box: HTMLElement): number {
    if (box.clientHeight === 0) return 0;
    const share = Math.floor((box.clientHeight - WEEKS_DRAWN.peek) / this._rows);
    const week = Math.max(share, this.leastPx);
    box.style.setProperty(WEEK, `${week}px`);
    return week;
  }

  private _scrolled(at: number, rests: boolean): void {
    const week = Math.round(at);
    this._part = at - week;
    const top = this._count.weekStart(week);
    const moved = top.getTime() !== this._top.day?.getTime();
    if (moved) this._onward = top < this._top.day! ? -1 : 1;
    this._top.day = top;
    this._veil();
    if (moved) {
      this._keepEnds(week);
      // Asked for before they are drawn, so most are there by then.
      if (!this._host.isInitialLoad()) this._hold();
    }
    if (moved || rests) this._moved(rests);
  }

  /** What is seen of the weeks around those in view, where the card opens and away from there. */
  private _endsAt(top: number): { before: number; after: number } {
    const before = this._before(top);
    return { before, after: WEEKS_DRAWN.peek - before };
  }

  /** Has the fades lie on that alone as the weeks are scrolled, too. */
  private _keepEnds(top: number): void {
    const ends = this._endsAt(top);
    if (!this._drawn || ends.before === this._drawn.before) return;
    this._drawn = { ...this._drawn, before: ends.before };
    keepEdges(this._box, ends);
  }

  /**
   * Takes another month as the one named, where that is all that changed.
   *
   * @returns Whether it is another
   */
  takesName(): boolean {
    const named = this._top.day && this._names(this._top.day);
    if (!named || !this._drawn || named === this._drawn.named) return false;
    this._drawn = { ...this._drawn, named };
    return true;
  }

  /** Whether the weeks drawn are no longer right for those in view, the month named aside. */
  get differs(): boolean {
    if (!this._top.day) return false;
    const top = this._count.weekNumber(this._top.day);
    return drawnFrom(this._from, top, this._rows, WEEKS_DRAWN) !== this._from || this._isStale;
  }

  /**
   * Brings a day's week into view with the least move, as the keyboard goes to it.
   *
   * @param day - The day
   */
  showDay(day: Date): void {
    if (!this._top.day) return;
    const week = this._count.weekNumber(day);
    const top = this._count.weekNumber(this._top.day);
    const next = Math.min(week, Math.max(top, week - this._rows + 1));
    if (next !== top) this._goTo(next);
  }

  private _goTo(week: number): void {
    const top = this._count.weekStart(week);
    this._onward = this._top.day && top < this._top.day ? -1 : 1;
    this._top.day = top;
    this._part = 0;
    this._track.moveTo(week);
    this._veil();
  }

  /** The first week in view as a turn set off, which stays drawn until that is over. */
  private _keeps: number | null = null;

  /** Whether a turn goes through all that lies between, which then is drawn. */
  private _keepsTurn(from: Date | null, to: Date): boolean {
    if (!from) return false;
    if (this._keeps !== null) {
      this._keeps = stillSeen(this._keeps, this._track.passes);
      return true;
    }
    const [was, goal] = [from, to].map((day) => this._count.weekOutside(day));
    if (Math.abs(goal - was) > FOLLOW.turns) return false;
    this._keeps = was;
    return true;
  }

  /** A turn is over: what it went through is drawn no longer. */
  private _turned(): void {
    this._keeps = null;
    this._veil();
    this._host.requestUpdate();
  }

  /**
   * Brings the card's page back into view, as it is asked for again.
   *
   * @returns Whether other weeks were
   */
  toPageShown(): boolean {
    const page = this._page.day;
    if (!page || this._top.day?.getTime() === page.getTime()) return false;
    this._goTo(this._count.weekNumber(page));
    return true;
  }

  /**
   * What the month draws.
   *
   * @param page - The card's page as it draws it
   * @param rows - How many weeks are in view
   * @param opens - The first day of the weeks the card opens on
   * @param todosOn - The to-dos of some days, on a card with lists
   * @param stands - The week to stand on in place of that page's, while the page starting there is on its
   *   way
   * @returns The weeks
   */
  weeksView(
    page: WeeksPage,
    rows: number,
    opens: Date,
    todosOn: (first: Date, count: number) => ReadonlyArray<unknown> | undefined,
    stands: Date | null = null,
  ): WeeksView {
    this._opens = opens;
    this._rows = rows;
    this._recut(page.start);
    // A page turned, Home or a day picked puts its weeks in view; one that only followed them here
    // finds them there.
    if (this._page.day?.getTime() !== page.start.getTime()) {
      const start = stands ?? page.start;
      if (this._top.day?.getTime() !== start.getTime()) {
        const was = this._top.day;
        this._top.day = start;
        this._part = 0;
        const slides = this._host.arrival()?.down === true;
        const turns = slides && !this._track.comesBeside && this._keepsTurn(was, start);
        if (slides && !turns && was) this._track.takeLeaving(start > was ? 1 : -1);
        this._track.jump(slides, turns);
      }
      this._page.day = page.start;
    }
    const top = this._count.weekNumber(this._top.day ?? page.start);
    this._top.day = this._count.weekStart(top);
    this._from = drawnFrom(this._from, top, rows, WEEKS_DRAWN);
    let count = rows + 2 * WEEKS_DRAWN.beyond;
    if (this._keeps !== null) {
      const until = Math.max(this._from + count, this._keeps + rows + 1);
      this._from = Math.min(this._from, this._keeps - 1);
      count = until - this._from;
    }
    const ends = this._endsAt(top);
    this._drawn = { before: ends.before, named: this._names(this._top.day!) };
    const from = this._from;
    const paged = this._count.weekNumber(page.start);
    const days: Types.EventsByDay[] = [...page.days];
    this._filled = Array.from({ length: count }, (_week, row) =>
      from + row >= paged && from + row < paged + rows ? 'page' : this._heldIn(from + row),
    );
    const emptyDays = this._filled.map((held, row): EmptyDays | undefined => {
      if (held === 'page') return page.emptyDays;
      if (!held) return undefined;
      const week = from + row;
      const start = this._count.weekStart(week);
      const end = Dates.addDays(start, 7);
      const own = held.days.filter(({ timestamp }) => {
        const day = new Date(timestamp);
        return day >= start && day < end;
      });
      days.push(...withTodos(own, start, todosOn(start, 7)));
      return held.emptyDays;
    });
    return {
      from,
      start: this._count.weekStart(from),
      count,
      days,
      emptyDays,
      opens,
      shown: this.inView!,
      ...ends,
    };
  }

  /**
   * The weeks one request covers that a week is among: counted from where the card opens, and so the
   * same wherever the reader is.
   */
  private _spanOf(week: number): HeldSpan {
    const home = this._count.weekOutside(this._opens!);
    const first = home + Math.floor((week - home) / this._span) * this._span;
    return { first: this._count.weekStart(first), days: 7 * this._span, joins: 'days' };
  }

  /**
   * Puts the weeks where they stand after an update, holds those around them, and at rest makes the
   * week on top the start of the card's page, once its events are at hand.
   */
  syncWeeks(): void {
    if (!this._top.day) return;
    this._track.syncTrack(this._count.weekNumber(this._top.day));
    // There at once, as for a viewer who asked for less motion.
    if (this._keeps !== null && !this._track.turns) this._turned();
    this._veil();
    if (this._host.isInitialLoad()) return;
    this._hold();
    if (this._isStale) this._host.requestUpdate();
    this._settle();
  }

  /** Makes the weeks they rest on the card's page before they are drawn there, once that is at hand. */
  rest(): void {
    if (this._host.isInitialLoad() || !this._settles()) return;
    this._hold();
    this._settle();
  }

  private _settle(): void {
    if (!this._settles()) return;
    const top = this._top.day!;
    if (this._adopts(top)) this._page.day = top;
  }

  /** What a week outside the card's page is filled from, as far as it is there. */
  private _heldIn(week: number): HeldWeeks | undefined {
    return this._held.heldWeeks(this._spanOf(week));
  }

  /** Whether any of the weeks drawn would be filled from something else by now. */
  private get _isStale(): boolean {
    return this._filled.some((held, row) => {
      if (held === 'page') return false;
      const now = this._heldIn(this._from! + row);
      // What is held no longer, out of view, is right as it was drawn.
      return now !== undefined && now !== held;
    });
  }

  /**
   * Hears that weeks asked for came, and asks for those that waited for them. Each draw is the whole
   * card's, so what came past the weeks drawn is drawn with the next one.
   */
  private _cameIn(): void {
    if (!this._top.day || this._from === null || this._host.isInitialLoad()) {
      this._host.requestUpdate();
      return;
    }
    this._hold();
    if (this._isStale) this._host.requestUpdate();
    else this._settle();
  }

  /** Whether the weeks rest on others than the card's page. */
  private _settles(): boolean {
    return !this._track.held && this._top.day?.getTime() !== this._page.day?.getTime();
  }

  /** Holds the weeks around those in view, and at rest the page that starts with the one on top. */
  private _hold(): void {
    // A page's load goes on past its weeks where a viewer may count more of them than are shown.
    const { config } = this._host.pageLoad(this._top.day!);
    this._span = Math.max(WEEKS_DRAWN.load, this._rows, config._shown?.weeks ?? 0);
    const top = this._count.weekNumber(this._top.day!);
    const weeks = Array.from({ length: this._rows }, (_week, row) => top + row);
    // Those the reader goes toward, and on the other side as many as are seen at once.
    const past = (direction: number) =>
      this._rows * (direction === this._onward ? WEEKS_DRAWN.onward : WEEKS_DRAWN.behind);
    const after = Array.from({ length: past(1) }, (_week, row) => top + this._rows + row);
    const before = Array.from({ length: past(-1) }, (_week, row) => top - 1 - row);
    const around = this._onward >= 0 ? [...after, ...before] : [...before, ...after];
    const paged = this._page.day && this._count.weekNumber(this._page.day);
    const inPage = (week: number) => paged !== null && week >= paged && week < paged + this._rows;
    const spans = [...weeks, ...around].filter((week) => !inPage(week)).map((w) => this._spanOf(w));
    if (this._settles()) {
      // The page goes on past its weeks where another layout shows more days: those too, before it.
      const first = Paging.pageStart(config.start_date!);
      for (let day = 0; day < config.days_to_show; day += 7) {
        spans.push(this._spanOf(this._count.weekNumber(Dates.addDays(first, day))));
      }
      spans.push({ first: this._top.day!, days: 7 * this._rows, joins: 'page' });
    }
    const once = new Map(spans.map((span) => [`${span.first.getTime()} ${span.joins}`, span]));
    this._held.holdMonths([...once.values()], this._settles());
  }

  private _veil(): void {
    if (!this._top.day || this._from === null) return;
    const root = this._host.renderRoot();
    const top = this._count.weekNumber(this._top.day) - this._from + this._part;
    const held = this._host.focusedInCard()?.closest('.month-week');
    veilWeeks(root.querySelectorAll('.month-track .month-week'), top, this._rows, held);
  }

  /**
   * Whether something drawn in a week is in view.
   *
   * @param item - The element
   * @returns True where its week is, or it is in none
   */
  shows(item: Element): boolean {
    const cell = item.closest('.month-week')?.querySelector('.month-day');
    const day = Activation.monthCellOn(cell ?? null);
    if (day === undefined || !this._top.day) return true;
    const at = FormatUtils.getCalendarDayDiff(this._top.day, new Date(day));
    return at >= 0 && at < 7 * this._rows;
  }

  /**
   * The first cell in view, for focus that a week took along as it went.
   *
   * @returns Its element, or undefined
   */
  firstInView(): HTMLElement | undefined {
    const day = this._top.day?.getTime();
    return [
      ...this._host.renderRoot().querySelectorAll<HTMLElement>('.month-track .month-day'),
    ].find((cell) => Activation.monthCellOn(cell) === day);
  }

  /** The events a day outside the card's page was loaded with. */
  eventsOn(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    if (!this._top.day || this._page.day === null) return undefined;
    const at = FormatUtils.getCalendarDayDiff(this._page.day, day);
    return at >= 0 && at < 7 * this._rows ? undefined : this._held.heldEvents(day);
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  weeksChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /** Has the weeks stand where the card's page starts with the next draw, at once. */
  toPage(): void {
    this._page.day = null;
  }

  /** Rests as the card leaves the page: it stands where it did when it is put back. */
  restWeeks(): void {
    this._track.leaveTrack();
    this._held.dropMonths();
    this._from = this._drawn = this._keeps = null;
    this._part = 0;
  }

  /** Lets go of the weeks, as the card draws none that scroll. */
  leaveWeeks(): void {
    this.restWeeks();
    this._top.day = this._page.day = this._rested.day = null;
    this._onward = 0;
  }
}

/** Days with the to-dos of theirs, those with to-dos alone among them. */
function withTodos(
  days: ReadonlyArray<Types.EventsByDay>,
  start: Date,
  todos: ReadonlyArray<unknown> | undefined,
): ReadonlyArray<Types.EventsByDay> {
  if (!todos) return days;
  return todos.flatMap((own, index) => {
    const date = Dates.addDays(start, index);
    const day = days.find(({ timestamp }) => Zone.sameDay(new Date(timestamp), date));
    if (!day && own === undefined) return [];
    return {
      ...(day ?? { timestamp: date.getTime(), events: [] }),
      todos: own,
    } as Types.EventsByDay;
  });
}
