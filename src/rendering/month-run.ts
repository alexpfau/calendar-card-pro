/**
 * A small month whose list beside it, or under it, runs on without an end: which weeks stand in view
 * and which are drawn, which months the list holds, and how the weeks follow the day being read
 * (`utils/month-follow.ts`). The list itself is `month-days.ts`'s, the weeks' box `month-track.ts`'s,
 * and the events of the months beside the page `months-held.ts`'s.
 */

import * as Activation from './activation';
import type { EmptyDays } from './month';
import { MonthTrack, WEEK, WeekCount, stillSeen, veilWeeks } from './month-track';
import { type HeldSpan, type MonthLists, MonthsHeld, type MonthsHeldHost } from './months-held';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Dates from '../utils/dates';
import * as FormatUtils from '../utils/format';
import { FOLLOW, drawnFrom, followWeek } from '../utils/month-follow';
import { KeptDay, type PageRange, monthInView } from '../utils/paging';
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
  /** The 1st of the month the heading names: the one being read, or while the weeks are browsed the one most in view. */
  readonly named: Date;
  /** The month the others stand back from: that one, but among a card's own number of weeks. */
  readonly dims: Date | null;
  /** Which way the day being read lies from the weeks in view, while those are browsed by hand. */
  readonly back?: '↑' | '↓';
  /** Whether the weeks can be: not on a card that turns no pages, nor while one stands alone. */
  readonly scrolls: boolean;
  /** How many weeks are in view: all of the month's, or the one being read. */
  readonly shown: number;
  /** The number of the first week drawn in the track, and the weeks from there. */
  readonly from: number;
  readonly weeks: ReadonlyArray<ReadonlyArray<RunDay>>;
  /** The days drawn, in the weeks and the list: one span, or two where they are apart. */
  readonly spans: ReadonlyArray<{ readonly start: Date; readonly count: number }>;
  /** The list's months, each with what it was made from where nothing else changes it. */
  readonly months: ReadonlyArray<{
    readonly first: Date;
    readonly days: ReadonlyArray<RunDay>;
    readonly lists?: MonthLists;
  }>;
}

/**
 * The days of a list near one of them, as many as a view that is still to come in shows: from that day
 * on, and from before it only where too few come after. The list keeps its place as the rest is drawn.
 *
 * @param months - The list's months
 * @param day - The day being read
 * @param count - How many days fill the list
 * @returns The months with those days
 */
export function daysNear(months: RunView['months'], day: Date, count: number): RunView['months'] {
  const days = months.flatMap((month) => month.days);
  const at = days.findIndex(({ date }) => date.getTime() === day.getTime());
  const from = Math.max(0, Math.min(at, days.length - count));
  const drawn = new Set(days.slice(from, from + count));
  return months
    .map((month) => ({ ...month, days: month.days.filter((each) => drawn.has(each)) }))
    .filter((month) => month.days.length > 0);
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

/** How many of the weeks are in view, where the way back needs the room of one (`styles/month.ts`). */
const ROWS = '--calendar-card-month-rows';

/** The 1st of the month some months from a day's. */
const monthFrom = (day: Date, months = 0): Date =>
  Zone.at(Zone.year(day), Zone.month(day) + months, 1);

/** A month's days. */
const monthSpan = (first: Date): HeldSpan => ({
  first,
  days: FormatUtils.getCalendarDayDiff(first, monthFrom(first, 1)),
});

/**
 * How many whole weeks have their numbers and marks clear of what stands over the weeks' foot.
 *
 * @param box - The weeks' box
 * @param foot - Where that begins, in the window
 * @param shown - How many it shows with nothing over it
 * @returns The weeks, at least one
 */
function rowsOver(box: HTMLElement, foot: number, shown: number): number {
  const weeks = [...box.querySelectorAll<HTMLElement>('.month-week')];
  const week = weeks[0]?.getBoundingClientRect().height;
  if (!week) return shown;
  const drawn = Math.max(
    ...weeks.flatMap((each) => {
      const { top } = each.getBoundingClientRect();
      const parts = each.querySelectorAll('.month-narrow-marks, .month-week-number');
      return [...parts].map((part) => part.getBoundingClientRect().bottom - top);
    }),
  );
  const above = foot - box.getBoundingClientRect().top;
  const rows = Math.floor((above - drawn - 1) / week) + 1;
  if (rows >= shown) return shown;
  // A tinted range's line runs at the very foot of a week, where only the sixth has the way back over it.
  const whole = box.closest('[data-tints]') ? Math.floor(above / week) : rows;
  return Math.max(1, Math.min(rows, whole));
}

export class MonthRun {
  private readonly _track = new MonthTrack(
    () => this._host.renderRoot().querySelector<HTMLElement>('.month-track'),
    (box) => this.weekPx(box),
    (at, rests) => {
      this._shows.day = null;
      this._browseTo(at, rests);
      this._browsed(rests);
    },
    () => {
      // A draw from within the browser's round of new sizes would change some again.
      if (this._fitRows()) setTimeout(() => this._from !== null && this._browsed(true));
      this.veilWeeks();
    },
    undefined,
    undefined,
    undefined,
    undefined,
    true,
    () => this.veilWeeks(),
  );
  private readonly _held: MonthsHeld;

  private readonly _count = new WeekCount(
    () => this._host.cardFirstWeekday(),
    () => {
      this._endScroll();
      this._laid = this._browse.day !== null;
    },
  );
  /** The first week in view, by its first day, so a new count of the weeks leaves it standing. */
  private readonly _top = new KeptDay();
  /** The first week in view while someone browses the weeks, which then wait where `_top` is. */
  private readonly _browse = new KeptDay();
  /** How far a hand has them from there, in weeks, and how many are in view above the way back. */
  private _part = 0;
  private _rows = WEEKS;
  /** How many weeks the month shows: all of them, or the one being read (`foldRun`). */
  private _weeks = WEEKS;
  /** How many that is unfolded, and for a card's own number of weeks the first day of its page. */
  private _all = WEEKS;
  private _start: Date | null = null;
  /** The page a reader rests on, until it is the card's (`holdPage`). */
  private readonly _next = new KeptDay();
  /** What the height of a week under a list was measured with. */
  private _look = '';
  /** The day the keyboard browsed to, which stays in view. */
  private readonly _shows = new KeptDay();
  /** Whether the track was laid anew under weeks browsed to, which are at rest by that. */
  private _laid = false;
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

  /**
   * How tall a week is, in whole pixels: beside the list a share of the height the weeks have, over it
   * as tall as the tallest of them, which all take.
   *
   * @param box - The weeks' box, where one is drawn
   * @returns The pixels, or 0 while the weeks are not on screen
   */
  weekPx(box: HTMLElement | null = this._track.found): number {
    const weeks = box?.querySelector<HTMLElement>(':scope > .month-track-weeks');
    if (!box) return 0;
    if (!weeks || !box.closest('.month-under')) {
      this._look = '';
      return Math.floor(box.clientHeight / WEEKS);
    }
    const date = weeks.querySelector('.month-date > .day');
    const style = date && getComputedStyle(date);
    const look = `${box.clientWidth} ${style?.fontSize} ${style?.lineHeight}`;
    // They are at least as tall as they were last, for another look they are measured anew.
    if (look !== this._look) box.style.removeProperty(WEEK);
    this._look = look;
    const week = Math.ceil(weeks.offsetHeight / weeks.childElementCount - 0.05);
    if (week > 0 && box.style.getPropertyValue(WEEK) !== `${week}px`) {
      box.style.setProperty(WEEK, `${week}px`);
    }
    return week || 0;
  }

  /**
   * Says how many weeks the month shows unfolded.
   *
   * @param weeks - How many
   * @param start - The first day of the page where they are the card's own number, else null
   */
  setWeeks(weeks: number, start: Date | null): void {
    if (weeks !== this._all && this._weeks === this._all) this._weeks = this._rows = weeks;
    this._all = weeks;
    this._start = start;
  }

  /**
   * Holds the page a reader rests on as well, which holds other days than the months.
   *
   * @param start - Its first day
   * @returns Whether it wasn't held yet
   */
  holdPage(start: Date): boolean {
    if (this._next.day?.getTime() === start.getTime()) return false;
    this._next.day = start;
    return true;
  }

  /** The first week in view as the month was put or followed a reader, wherever it is browsed to. */
  get restTop(): Date | null {
    return this._top.day;
  }

  /**
   * Has the month show one week, the one being read, or all of its own, from the 1st's on.
   *
   * @param weeks - How many
   * @param day - The day being read
   * @param slides - Whether it goes there sliding, as for a press
   */
  foldRun(weeks: number, day: Date, slides: boolean): void {
    if (weeks === this._weeks) return;
    this._weeks = this._rows = weeks;
    this._browse.day = this._shows.day = null;
    this._track.forget();
    if (slides) {
      this._track.growTrack();
      // Weeks around the one that stays, for a box that is still as tall as it was.
      this._from = null;
    }
    this._top.day = this._topFor(day);
  }

  /**
   * The first week in view where the month was put at a day: its 1st's, or of a card's own number of
   * weeks the page's, or the day's own alone.
   */
  private _topFor(day: Date): Date {
    const start = this._start;
    const at = start && FormatUtils.getCalendarDayDiff(start, day);
    if (start && this._weeks === this._all && at! >= 0 && at! < 7 * this._all) return start;
    const first = this._weeks < this._all || start ? day : monthFrom(day);
    return ViewConfig.monthRowsStart(first, this._host.cardFirstWeekday());
  }

  /**
   * Has the weeks begin with the first weekday there is now. Those in view stay, by their first day.
   *
   * @returns Whether others begin there by that
   */
  recutRun(): boolean {
    const { day } = this._top;
    if (!day || this._count.weekOf(day).getTime() === day.getTime()) return false;
    this._top.day = this._count.weekOf(day);
    if (this._browse.day) this._browse.day = this._count.weekOf(this._browse.day);
    return true;
  }

  /** How a month is held: as its page, or beside a page of weeks as its days alone. */
  private _spanOf(first: Date): HeldSpan {
    return { ...monthSpan(first), ...(this._start && { joins: 'days' as const }) };
  }

  private _number(day: Date): number {
    return this._count.weekNumber(day);
  }

  private _weekStart(number: number): Date {
    return this._count.weekStart(number);
  }

  /** Whether a hand has the weeks, which then come to rest later. */
  get held(): boolean {
    return this._track.held;
  }

  /** Lets go of the track. A hand's scroll ends with it, on the week it had nearest. */
  private _endScroll(): void {
    this._track.leaveTrack();
    this._from = null;
    this._part = 0;
    if (this._browse.day?.getTime() === this._top.day?.getTime()) this._browse.day = null;
  }

  /** The first day in view. */
  get runTop(): Date | null {
    return this._browse.day ?? this._top.day;
  }

  /** The weeks in view. */
  get weeksInView(): PageRange | null {
    const start = this.runTop;
    return start && { start, days: 7 * (this._browse.day ? this._rows : this._weeks) };
  }

  /**
   * The month most of the days in view are in, as the weeks stand, and between two alike the one named
   * already. Null unless the weeks are browsed.
   */
  get browsedMonth(): Date | null {
    const top = this._browse.day;
    if (!top) return null;
    const past = Math.floor(this._part);
    const first = Dates.addDays(top, 7 * past);
    return monthInView(first, this._part - past, this._rows, new Date(this._named));
  }

  /** The month whose days stood out as the weeks were last drawn, or null where none stood back. */
  get standsOut(): Date | null {
    return this._start || this._from === null ? null : new Date(this._named);
  }

  private _browseTo(at: number, rests: boolean): void {
    const week = Math.round(at);
    const day = this._weekStart(week);
    this._part = at - week;
    this._browse.day = rests && day.getTime() === this._top.day?.getTime() ? null : day;
    this.veilWeeks();
  }

  private _wayBack(): '↑' | '↓' | undefined {
    if (!this._browse.day || !this._top.day) return undefined;
    return this._browse.day > this._top.day ? '↑' : '↓';
  }

  /** Whether what is drawn is no longer right for the weeks browsed to. */
  get browseDiffers(): boolean {
    const named = this.browsedMonth?.getTime() ?? this._named;
    return (
      named !== this._named ||
      this._wayBack() !== this._back ||
      drawnFrom(this._from, this._number(this.runTop!), this._weeks) !== this._from
    );
  }

  /** Brings the weeks back from where they were browsed to. */
  endBrowse(): void {
    if (!this._browse.day) return;
    this._browse.day = null;
    this._showWeek(this._number(this._top.day!));
  }

  /** Has the weeks stay where they were browsed to, as a day of theirs is chosen. */
  standHere(): void {
    this._top.day = this.runTop;
    this._browse.day = null;
  }

  /**
   * Puts the weeks of a day's month in view, its 1st's week on top: a page turned, Home, a day picked.
   *
   * @param day - Any day of the month
   * @param stays - Whether weeks someone browses to stay in view, as where only midnight passed
   */
  putMonth(day: Date, stays = false): void {
    this._top.day = this._topFor(day);
    if (stays && this._browse.day && this._browse.day.getTime() !== this._top.day.getTime()) return;
    this._track.forget();
    this._browse.day = null;
    this._reads = false;
    // A hand that still has the weeks lets go of them, or they would come to rest where it left them.
    if (this._track.held) this._track.jump(true);
  }

  /**
   * What a turn goes through, which stays drawn until it is over (`keepTurn`): the week it set off from, and
   * the month read then.
   */
  private _keeps: {
    readonly week: number;
    readonly month: Date;
    /** Set where what lies between is left out: which way it goes, where to, and where that stands meanwhile. */
    readonly far?: { readonly way: -1 | 1; readonly to: Date; readonly at: number };
  } | null = null;
  /** How many weeks are drawn from the first. */
  private _drawn = 0;

  /** Whether a week on top has all it takes to be seen drawn. */
  private _drawsFrom(week: number): boolean {
    return (
      this._from !== null && week >= this._from && week + this._weeks <= this._from + this._drawn
    );
  }

  /**
   * Says where a turn sets off and where it goes, for the draw that brings what is missing.
   *
   * @param day - The day read as it sets off, or the last that is still seen of a turn under way
   * @param top - The first week it goes to
   * @returns Whether it can
   */
  keepTurn(day: Date, top: Date): boolean {
    if (!this.runTop || this._keeps?.far) return false;
    if (this._keeps) {
      // However often it is turned in a row: what is out of view by now is drawn no longer.
      const week = stillSeen(this._keeps.week, this._track.passes);
      this._keeps = { week, month: monthFrom(day) };
      return true;
    }
    const week = this._count.weekOutside(this.runTop);
    const away = this._count.weekOutside(top) - week;
    if (Math.abs(away) <= FOLLOW.turns) {
      this._keeps = { week, month: monthFrom(day) };
      return true;
    }
    const way = away > 0 ? 1 : -1;
    this._keeps = {
      week,
      month: monthFrom(day),
      far: { way, to: top, at: week + way * this._weeks },
    };
    return true;
  }

  /** Whether a turn is under way that leaves out what lies between, and so ends before another. */
  get turnsFar(): boolean {
    return this._keeps?.far !== undefined;
  }

  /** Lets go of that, once it is over or where it never began. */
  dropTurn(): void {
    // The next draw has the weeks at their own place again.
    if (this._keeps?.far) this._track.jump();
    this._keeps = null;
  }

  /** Where a week on top stands in the track: beside what a far turn leaves, until that is over. */
  private _standsAt(top: Date): number {
    return this._keeps?.far?.at ?? this._number(top);
  }

  /**
   * Turns to a page, where its weeks are drawn.
   *
   * @param top - Its first week
   * @returns Whether it does
   */
  turnRun(top: Date): boolean {
    const number = this._standsAt(top);
    if (!this._drawsFrom(number) || !this._track.turnTo(number)) return false;
    this._onward = this._top.day && top < this._top.day ? -1 : 1;
    this._top.day = top;
    this._browse.day = null;
    this.veilWeeks();
    return true;
  }

  /**
   * Has the months on either side asked for, as somebody is about to turn or to scroll.
   *
   * @param day - The day being read
   * @returns Whether one was at hand, which is to be drawn
   */
  readAhead(day: Date): boolean {
    if (!this._page || this._page.only) return false;
    this._reads = true;
    return this._hold(day, this._page, false);
  }

  /**
   * A reader went on to another day: the weeks follow, and say whether the card has to draw what they
   * and the list need next. Another month's name and days can wait until the scroll rests: a draw takes a
   * phone a third of a second, which no day passed meanwhile would be seen in.
   *
   * @param day - The day now read
   * @param was - The day read before
   * @param waits - Whether the weeks stand still meanwhile, as while the keyboard is on one of their days
   * @param isScroll - Whether a hand's scroll came there, rather than the card or a key at once
   * @returns Whether anything else has to be drawn: now, or once the scroll rests
   */
  readOn(day: Date, was: Date, waits: boolean, isScroll = true): 'now' | 'rest' | false {
    const { only } = this._page ?? {};
    if (only && this._weeks === this._all) return false;
    this._onward = day < was ? -1 : 1;
    if (!this._reads) {
      this._reads = true;
      // The months on either side are asked for with the first scroll, before anything is drawn.
      if (this._page) this._hold(day, this._page, false);
    }
    const browsed = this._browse.day !== null && !waits;
    if (!waits && this._top.day) {
      this._browse.day = null;
      const week = this._number(day);
      const top = this._number(this._top.day);
      const next = followWeek(top, week, this._number(was), this._weeks);
      if (next !== top || browsed) this._showWeek(next, isScroll);
    }
    // Its page's weeks and days are all drawn.
    if (only) return false;
    if (
      browsed ||
      drawnFrom(this._from, this._number(this.runTop ?? day), this._weeks) !== this._from
    ) {
      return 'now';
    }
    if (monthFrom(day).getTime() === monthFrom(was).getTime()) return false;
    // What comes next is asked for at once all the same.
    if (this._page) this._hold(day, this._page, false);
    return 'rest';
  }

  /**
   * Brings a day's week into view with the least move, as the keyboard goes to it.
   *
   * @param day - The day
   * @param browses - Whether it goes on past the day being read, which then has a way back
   */
  showDay(day: Date, browses: boolean): void {
    if (!this._top.day) return;
    // The day first: near the track's end it is what the weeks are counted from anew.
    const week = this._number(day);
    const top = this._number(this.runTop!);
    this._shows.day = browses ? day : null;
    const rows = this._browse.day ? this._rows : this._weeks;
    const next = Math.min(week, Math.max(top, week - rows + 1));
    if (next === top) return;
    if (browses) {
      this._browseTo(next, true);
      this._track.moveTo(next);
    } else this._showWeek(next);
  }

  private _showWeek(number: number, follows = false): void {
    this._top.day = this._weekStart(number);
    this._track.moveTo(number, undefined, undefined, follows);
    this.veilWeeks();
  }

  /**
   * Leaves the way back room of its own: it stands over the foot of the last week where nothing is
   * drawn there, else that week gives way for as long as there is a way back.
   */
  private _makeRoom(): void {
    const root = this._host.renderRoot();
    const box = root.querySelector<HTMLElement>('.month-track');
    if (!box) return;
    const back = root.querySelector('.month-return')?.getBoundingClientRect();
    this._rows = back?.height ? rowsOver(box, back.top, this._weeks) : this._weeks;
    if (this._rows < this._weeks) box.style.setProperty(ROWS, String(this._rows));
    else box.style.removeProperty(ROWS);
  }

  /**
   * Gives the way back its room. Where that leaves fewer weeks in view, the day the keyboard is on
   * stays among them.
   *
   * @returns Whether other weeks are in view by that, which are at rest
   */
  private _fitRows(): boolean {
    const was = this._rows;
    this._makeRoom();
    if (!this._browse.day || this._track.held) return false;
    const top = this._browse.day;
    const cell = Activation.monthCellOn(this._host.focusedInCard());
    const day = this._shows.day ?? (cell === undefined ? null : new Date(cell));
    if (day) {
      const row = this._number(day) - this._number(top);
      if (row >= this._rows && row < was) this.showDay(day, true);
    }
    const moved = this._laid || this._rows !== was || this._browse.day !== top;
    this._laid = false;
    return moved;
  }

  /** Hides the weeks out of view from a screen reader (`month-track.ts`). */
  veilWeeks(): void {
    if (!this.runTop || this._from === null || this._keeps?.far) return;
    const held = this._host.focusedInCard()?.closest('.month-week');
    const top = this._number(this.runTop) - this._from + (this._browse.day ? this._part : 0);
    const rows = this._browse.day ? this._rows : this._weeks;
    const weeks = this._host.renderRoot().querySelectorAll('.month-track .month-week');
    veilWeeks(weeks, top, rows, held);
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
    if (only && this._weeks === this._all) this._top.day = page.start;
    else if (only) this._top.day = this._topFor(day);
    else if (!this._top.day) this.putMonth(day);
    this._page = { start: page.start, days: page.days.length, only: only !== undefined };
    if (ready) this._hold(day, this._page, rests);
    this.recutRun();
    const top = this._number(this.runTop!);
    // Another month draws every day anew, and so is when to draw weeks around those in view again.
    const named = only ?? this.browsedMonth ?? monthFrom(day);
    this._back = this._wayBack();
    this._from = only
      ? this._number(page.start)
      : drawnFrom(named.getTime() === this._named ? this._from : null, top, this._weeks);
    this._named = named.getTime();
    let drawn = only ? this._all : this._weeks + 2 * FOLLOW.beyond;
    const far = this._keeps?.far;
    const goal = far ? this._number(far.to) : top;
    if (this._keeps && !far && !only) {
      const until = Math.max(this._from + drawn, this._keeps.week + this._weeks + 1);
      this._from = Math.min(this._from, this._keeps.week);
      drawn = until - this._from;
    }
    this._drawn = drawn;

    const lists = new Map<number, MonthLists | undefined>();
    const listsOf = (first: Date) => {
      const key = first.getTime();
      if (!lists.has(key)) lists.set(key, this._held.monthLists(this._spanOf(first)));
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
    const shown = this._weeks;
    const dims = this._start ? null : named;
    const weekOf = (number: number) =>
      Array.from({ length: 7 }, (_day, column) =>
        dayOf(Dates.addDays(this._weekStart(number), column)),
      );
    const numbers = Array.from({ length: drawn }, (_week, row) => from + row);
    if (far) {
      // The weeks it leaves, and right beside them those it goes to.
      const count = (first: number) =>
        Array.from({ length: this._weeks }, (_week, at) => first + at);
      const [leaves, comes] = [count(this._keeps!.week), count(goal)];
      numbers.splice(0, drawn, ...(far.way > 0 ? [...leaves, ...comes] : [...comes, ...leaves]));
      this._from = far.way > 0 ? this._keeps!.week : far.at;
      this._drawn = numbers.length;
    }
    const weeks = numbers.map(weekOf);
    if (only) {
      const months = [{ first: only, days: weeks.flat() }];
      const spans = [{ start: page.start, count: drawn * 7 }];
      return { spans, named, dims, scrolls: false, shown, from, weeks, months };
    }
    const firstWeek = this._weekStart(far ? goal : from);
    // A turn goes through the month it set off from as well.
    const kept = this._keeps?.month;
    const sets = kept
      ? (Zone.year(kept) - Zone.year(day)) * 12 + Zone.month(kept) - Zone.month(day)
      : 0;
    const [before, after] = far ? [-1, 1] : [Math.min(-1, sets), Math.max(1, sets)];
    const aways = Array.from({ length: after - before + 1 }, (_month, at) => before + at);
    if (far && !aways.includes(sets)) aways[far.way > 0 ? 'unshift' : 'push'](sets);
    const firstMonth = monthFrom(day, before);
    const spanOf = (start: Date, end: Date) => ({
      start,
      count: FormatUtils.getCalendarDayDiff(start, end),
    });
    const [weeksEnd, monthsEnd] = [
      this._weekStart(far ? goal + this._weeks : from + drawn),
      monthFrom(day, after + 1),
    ];
    const apart = weeksEnd < firstMonth || monthsEnd < firstWeek;
    const left = far
      ? [
          spanOf(
            this._weekStart(this._keeps!.week),
            this._weekStart(this._keeps!.week + this._weeks),
          ),
          spanOf(kept!, monthFrom(kept!, 1)),
        ]
      : [];
    return {
      spans: apart
        ? [spanOf(firstWeek, weeksEnd), spanOf(firstMonth, monthsEnd), ...left]
        : [
            spanOf(
              firstWeek < firstMonth ? firstWeek : firstMonth,
              weeksEnd > monthsEnd ? weeksEnd : monthsEnd,
            ),
            ...left,
          ],
      named,
      dims,
      back: this._back,
      scrolls: shown > 1,
      shown,
      from: this._from,
      weeks,
      months: aways.map((away) => {
        const first = monthFrom(day, away);
        const count = FormatUtils.getCalendarDayDiff(first, monthFrom(day, away + 1));
        const days = Array.from({ length: count }, (_day, index) =>
          dayOf(Dates.addDays(first, index)),
        );
        const last = FormatUtils.getCalendarDayDiff(page.start, days[count - 1].date);
        const begins = FormatUtils.getCalendarDayDiff(page.start, first);
        const beside = last < 0 || begins >= page.days.length;
        return { first, days, ...(beside && { lists: listsOf(first) }) };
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
    if (this.runTop) this._track.syncTrack(this._standsAt(this.runTop));
    if (this._fitRows()) this._browsed(true);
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
    const first = browsed ?? read[0];
    const around = browsed ? [monthFrom(browsed, 1), monthFrom(browsed, -1)] : [];
    // Six weeks may touch three months: each of a day in view that the page doesn't hold.
    const { start, days } = this.weeksInView!;
    const seen = Array.from({ length: days }, (_day, index) => Dates.addDays(start, index))
      .filter((each) => {
        const own = FormatUtils.getCalendarDayDiff(page.start, each);
        return own < 0 || own >= page.days;
      })
      .map((each) => monthFrom(each));
    const wanted = [
      ...new Map(
        [first, ...seen, ...around, ...read].map((month) => [month.getTime(), month]),
      ).values(),
    ].filter((month) => !inPage(month));
    const spans = wanted.map((month) => this._spanOf(month));
    if (page.start.getTime() === this._next.day?.getTime()) this._next.day = null;
    if (this._next.day) spans.push({ first: this._next.day, days: 7 * this._all, joins: 'page' });
    return this._held.holdMonths(spans, rests && wanted[0]?.getTime() === first.getTime());
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  runChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /** Rests as the card leaves the page: the weeks stand where they did when it is put back. */
  restRun(): void {
    this._keeps = null;
    this._endScroll();
    this._held.dropMonths();
  }

  /** Lets go of the weeks browsed to and the months, as the card draws no list beside them. */
  leaveRun(): void {
    this.restRun();
    this._browse.day = null;
  }
}
