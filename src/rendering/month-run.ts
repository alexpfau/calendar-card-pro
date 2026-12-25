/**
 * A small month whose list beside it runs on without an end: which weeks stand in view and which are
 * drawn, which months the list holds, and how the weeks follow the day being read
 * (`utils/month-follow.ts`). The list itself is `month-days.ts`'s, the weeks' box `month-track.ts`'s,
 * and the events of the months beside the page `months-held.ts`'s.
 */

import type { EmptyDays } from './month';
import { MonthTrack } from './month-track';
import { type MonthLists, MonthsHeld, type MonthsHeldHost } from './months-held';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Dates from '../utils/dates';
import * as FormatUtils from '../utils/format';
import { FOLLOW, TRACK_WEEKS, drawnFrom, followWeek } from '../utils/month-follow';
import * as Zone from '../utils/zone';

/** What the running month asks of the card. */
export interface MonthRunHost extends MonthsHeldHost {
  cardFirstWeekday(): number;
  focusedInCard(): Element | null;
  isInitialLoad(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
}

/** A day as the weeks and the list draw it. */
export interface RunDay {
  readonly date: Date;
  readonly events: ReadonlyArray<Types.CalendarEventData>;
  /** What may be said of it while it holds none. */
  readonly emptyDays: EmptyDays;
  /** Whether its events are still to come. */
  readonly waits: boolean;
  /** Whether they are a held month's, the same until that is loaded again. */
  readonly held: boolean;
  /** Every event of that month's load, those the calendar filter hides too. */
  readonly loaded?: ReadonlyArray<Types.CalendarEventData>;
}

/** What a running month draws. */
export interface RunView {
  /** The first of all the days drawn, in the weeks or the list, and how many there are from it. */
  readonly start: Date;
  readonly count: number;
  /** The 1st of the month being read, which the heading names and the others stand back from. */
  readonly named: Date;
  /** Which way the day being read lies from the weeks in view, while those are browsed by hand. */
  readonly back?: '↑' | '↓';
  /** Whether the weeks can be: not on a card that turns no pages. */
  readonly scrolls: boolean;
  /** The number of the first week drawn in the track, and the weeks from there. */
  readonly from: number;
  readonly weeks: ReadonlyArray<ReadonlyArray<RunDay>>;
  /** The list's months, each with what it was made from where nothing else changes it. */
  readonly months: ReadonlyArray<{
    readonly first: Date;
    readonly days: ReadonlyArray<RunDay>;
    readonly lists?: MonthLists;
  }>;
}

/** The days a page's own load holds. */
export interface RunPage {
  readonly start: Date;
  readonly days: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>;
  readonly emptyDays: EmptyDays;
  /** The 1st of its month where the card turns no pages: the list ends with it, and the weeks stand. */
  readonly only?: Date;
}

const WEEKS = ViewConfig.MONTH_ROWS;

/** The 1st of the month some months from a day's. */
const monthFrom = (day: Date, months = 0): Date =>
  Zone.at(Zone.year(day), Zone.month(day) + months, 1);

export class MonthRun {
  private readonly _track = new MonthTrack(
    () => this._host.renderRoot().querySelector<HTMLElement>('.month-track'),
    WEEKS,
    (week, rests) => {
      this._browseTo(week, rests);
      this._browsed(rests);
    },
  );
  private readonly _held: MonthsHeld;

  /** The track's first day, and what weeks were counted by then. */
  private _origin: { readonly by: string; readonly day: Date } | null = null;
  /** The first week in view, by its first day, so a new count of the weeks leaves it standing. */
  private _top: Date | null = null;
  /** The first week in view while someone browses the weeks, which then wait where `_top` is. */
  private _browse: Date | null = null;
  private _back?: '↑' | '↓';
  /** The number of the first week drawn, and the month named by then. */
  private _from: number | null = null;
  private _named = 0;
  /** Whether a reader has scrolled since the month was put somewhere, and which way by now. */
  private _reads = false;
  private _onward = 1;
  /** The card's page when the run was last drawn. */
  private _page: { readonly start: Date; readonly days: number; readonly only: boolean } | null =
    null;

  /**
   * @param _host - The card
   * @param _browsed - Hears that a hand scrolled the weeks, and whether they rest
   */
  constructor(
    private readonly _host: MonthRunHost,
    private readonly _browsed: (rests: boolean) => void = () => {},
  ) {
    this._held = new MonthsHeld(_host);
  }

  /** A week's number in the track, by any of its days. */
  private _number(day: Date): number {
    const by = `${this._host.cardFirstWeekday()} ${Zone.currentRevision()}`;
    const count = (origin: Date) => Math.floor(FormatUtils.getCalendarDayDiff(origin, day) / 7);
    let number = this._origin?.by === by ? count(this._origin.day) : -1;
    if (number < FOLLOW.beyond || number > TRACK_WEEKS - WEEKS - FOLLOW.beyond) {
      const start = ViewConfig.monthRowsStart(day, this._host.cardFirstWeekday());
      this._origin = { by, day: Dates.addDays(start, (-7 * TRACK_WEEKS) / 2) };
      this._from = null;
      this._track.leaveTrack();
      number = count(this._origin.day);
    }
    return number;
  }

  private _weekStart(number: number): Date {
    return Dates.addDays(this._origin!.day, number * 7);
  }

  /** The first day in view. */
  get runTop(): Date | null {
    return this._browse ?? this._top;
  }

  /** The month of the first week in view, by its last day, while the weeks are browsed. */
  get browsedMonth(): Date | null {
    return this._browse && monthFrom(Dates.addDays(this._browse, 6));
  }

  private _browseTo(week: number, rests: boolean): void {
    const day = this._weekStart(week);
    this._browse = rests && day.getTime() === this._top?.getTime() ? null : day;
    this.veilWeeks();
  }

  private _wayBack(): '↑' | '↓' | undefined {
    if (!this._browse || !this._top) return undefined;
    return this._browse > this._top ? '↑' : '↓';
  }

  /** Whether what is drawn is no longer right for the weeks browsed to. */
  get browseDiffers(): boolean {
    const named = this.browsedMonth?.getTime() ?? this._named;
    return (
      named !== this._named ||
      this._wayBack() !== this._back ||
      drawnFrom(this._from, this._number(this.runTop!), WEEKS) !== this._from
    );
  }

  /** Brings the weeks back from where they were browsed to. */
  endBrowse(): void {
    if (!this._browse) return;
    this._browse = null;
    this._showWeek(this._number(this._top!));
  }

  /** Has the weeks stay where they were browsed to, as a day of theirs is chosen. */
  standHere(): void {
    this._top = this.runTop;
    this._browse = null;
  }

  /**
   * Puts the weeks of a day's month in view, its 1st's week on top: a page turned, Home, a day picked.
   *
   * @param day - Any day of the month
   */
  putMonth(day: Date): void {
    this._top = ViewConfig.monthRowsStart(monthFrom(day), this._host.cardFirstWeekday());
    this._browse = null;
    this._reads = false;
  }

  /**
   * A reader went on to another day: the weeks follow, and say whether the card has to draw what they
   * and the list need next.
   *
   * @param day - The day now read
   * @param was - The day read before
   * @param waits - Whether the weeks stand still meanwhile, as while the keyboard is on one of their days
   * @returns Whether anything else has to be drawn
   */
  readOn(day: Date, was: Date, waits: boolean): boolean {
    if (this._page?.only) return false;
    this._onward = day < was ? -1 : 1;
    if (!this._reads) {
      this._reads = true;
      // The months on either side are asked for with the first scroll, before anything is drawn.
      if (this._page) this._hold(day, this._page, false);
    }
    const browsed = this._browse !== null && !waits;
    if (!waits && this._top) {
      this._browse = null;
      const top = this._number(this._top);
      const next = followWeek(top, this._number(day), this._number(was), WEEKS);
      if (next !== top || browsed) this._showWeek(next);
    }
    return (
      browsed ||
      monthFrom(day).getTime() !== monthFrom(was).getTime() ||
      drawnFrom(this._from, this._number(this.runTop ?? day), WEEKS) !== this._from
    );
  }

  /**
   * Brings a day's week into view with the least move, as the keyboard goes to it.
   *
   * @param day - The day
   * @param browses - Whether it goes on past the day being read, which then has a way back
   */
  showDay(day: Date, browses: boolean): void {
    if (!this._top) return;
    const top = this._number(this.runTop!);
    const week = this._number(day);
    const next = Math.min(week, Math.max(top, week - WEEKS + 1));
    if (next === top) return;
    if (browses) {
      this._browseTo(next, true);
      this._track.moveTo(next);
    } else this._showWeek(next);
  }

  private _showWeek(number: number): void {
    this._top = this._weekStart(number);
    this._track.moveTo(number);
    this.veilWeeks();
  }

  /**
   * Keeps the weeks drawn outside the box from a screen reader, which knows nothing of the box. One
   * that holds focus stays until focus has left it.
   */
  veilWeeks(): void {
    if (!this.runTop || this._from === null) return;
    const held = this._host.focusedInCard()?.closest('.month-week');
    const top = this._number(this.runTop) - this._from;
    const weeks = this._host.renderRoot().querySelectorAll('.month-track .month-week');
    weeks.forEach((week, index) => {
      const veiled = (index < top || index >= top + WEEKS) && week !== held;
      if (veiled === week.hasAttribute('aria-hidden')) return;
      if (veiled) week.setAttribute('aria-hidden', 'true');
      else week.removeAttribute('aria-hidden');
    });
  }

  /**
   * What the month draws for the day being read, once the months around it are held: one at hand is
   * drawn at once, any other as its events come.
   *
   * @param day - The day
   * @param page - The days the card's page holds
   * @param ready - Whether the card was measured, and so is known to draw this form
   * @param rests - Whether the reader rests
   */
  runView(day: Date, page: RunPage, ready: boolean, rests: boolean): RunView {
    const { only } = page;
    if (only) this._top = page.start;
    else if (!this._top) this.putMonth(day);
    this._page = { start: page.start, days: page.days.length, only: only !== undefined };
    if (ready) this._hold(day, this._page, rests);
    // A count that starts over keeps the first week in view, whose first day may be another now.
    this._top = this._weekStart(this._number(this._top!));
    if (this._browse) this._browse = this._weekStart(this._number(this._browse));
    const top = this._number(this.runTop!);
    // Another month draws every day anew, and so is when to draw weeks around those in view again.
    const named = only ?? this.browsedMonth ?? monthFrom(day);
    this._back = this._wayBack();
    this._from = only
      ? top
      : drawnFrom(named.getTime() === this._named ? this._from : null, top, WEEKS);
    this._named = named.getTime();

    const lists = new Map<number, MonthLists | undefined>();
    const listsOf = (first: Date) => {
      const key = first.getTime();
      if (!lists.has(key)) lists.set(key, this._held.monthLists(first));
      return lists.get(key);
    };
    const dayOf = (date: Date): RunDay => {
      const own = FormatUtils.getCalendarDayDiff(page.start, date);
      if (own >= 0 && own < page.days.length) {
        const { days, emptyDays } = page;
        return { date, events: days[own], emptyDays, waits: false, held: false };
      }
      const held = listsOf(monthFrom(date));
      return {
        date,
        events: held?.days[Zone.date(date) - 1] ?? [],
        emptyDays: held?.emptyDays ?? 'unknown',
        waits: !held,
        held: held !== undefined,
        loaded: held?.loaded,
      };
    };
    const from = this._from;
    const drawn = only ? WEEKS : WEEKS + 2 * FOLLOW.beyond;
    const weeks = Array.from({ length: drawn }, (_week, row) =>
      Array.from({ length: 7 }, (_day, column) =>
        dayOf(Dates.addDays(this._weekStart(from + row), column)),
      ),
    );
    if (only) {
      const months = [{ first: only, days: weeks.flat() }];
      return { start: page.start, count: drawn * 7, named, scrolls: false, from, weeks, months };
    }
    const firstWeek = this._weekStart(from);
    const firstMonth = monthFrom(day, -1);
    const start = firstWeek < firstMonth ? firstWeek : firstMonth;
    const ends = [this._weekStart(from + drawn), monthFrom(day, 2)];
    return {
      start,
      count: Math.max(...ends.map((end) => FormatUtils.getCalendarDayDiff(start, end))),
      named,
      back: this._back,
      scrolls: true,
      from,
      weeks,
      months: [-1, 0, 1].map((away) => {
        const first = monthFrom(day, away);
        const after = monthFrom(day, away + 1);
        const count = FormatUtils.getCalendarDayDiff(first, after);
        const days = Array.from({ length: count }, (_day, index) =>
          dayOf(Dates.addDays(first, index)),
        );
        const last = FormatUtils.getCalendarDayDiff(page.start, days[count - 1].date);
        const begins = FormatUtils.getCalendarDayDiff(page.start, first);
        const apart = last < 0 || begins >= page.days.length;
        return { first, days, ...(apart && { lists: listsOf(first) }) };
      }),
    };
  }

  /**
   * Puts the weeks where they stand, after an update, and holds the months a first draw didn't yet.
   *
   * @param day - The day being read
   * @param ready - Whether the card was measured, and so is known to draw this form
   * @param rests - Whether the reader rests
   */
  syncRun(day: Date, ready: boolean, rests: boolean): void {
    if (this.runTop) this._track.syncTrack(this._number(this.runTop));
    this.veilWeeks();
    if (ready && this._page && this._hold(day, this._page, rests)) this._host.requestUpdate();
  }

  /**
   * Holds the months around the one read, less what the page holds itself. Where nobody has scrolled,
   * the next one only near the month's end, so a card that just shows its month asks for little more
   * than before.
   */
  private _hold(day: Date, page: NonNullable<MonthRun['_page']>, rests: boolean): boolean {
    if (page.only) this._held.dropMonths();
    if (page.only || this._host.isInitialLoad()) return false;
    const at = FormatUtils.getCalendarDayDiff(page.start, day);
    const inPage = (first: Date): boolean =>
      first >= page.start &&
      FormatUtils.getCalendarDayDiff(page.start, monthFrom(first, 1)) <= page.days;
    const read = [0, this._onward, -this._onward]
      .filter(
        (away) => this._reads || away === 0 || (away < 0 ? at : page.days - 1 - at) <= FOLLOW.ahead,
      )
      .map((away) => monthFrom(day, away));
    // The months of weeks browsed to come first, the one that names them before the next.
    const browsed = this.browsedMonth;
    const seen = browsed ? [browsed, monthFrom(browsed, 1), monthFrom(browsed, -1)] : [];
    const first = (browsed ?? read[0]).getTime();
    const wanted = [
      ...new Map([...seen, ...read].map((month) => [month.getTime(), month])).values(),
    ].filter((month) => !inPage(month));
    return this._held.holdMonths(wanted, rests && wanted[0]?.getTime() === first);
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  runChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /**
   * Lets go of the weeks and the months, as the card draws no list beside them or leaves the page.
   *
   * @param forgets - Whether the weeks in view go too, rather than wait for the list to come back
   */
  leaveRun(forgets = false): void {
    this._track.leaveTrack();
    this._held.dropMonths();
    this._from = this._browse = null;
    if (forgets) this._top = null;
  }
}
