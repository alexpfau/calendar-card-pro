/**
 * Grid's days, and Day Cards, as they slide sideways without an end (backlog items 1051 and 1137): which are drawn around those in
 * view, where a hand, ‹ and › have them, and how the card's page follows once they rest.
 *
 * The days stand on a track (`grid-track.ts`), a day's place its number on it. As many as are in view are
 * drawn on either side, all in one draw and only once what is in view is on the screen, so the first picture
 * is a page's and nothing has to be drawn while a finger moves. As soon as the days are on their way to rest
 * the first of those to come becomes the card's page (`PagesController.adoptPage`), so everything that goes by
 * the page goes by it, and the ones after it are drawn: the browser plays that way by itself meanwhile.
 */

import type { GridStrip } from './grid';
import { GridDays, type GridDaysHost } from './grid-days';
import { GridTrack, SETS_OUT } from './grid-track';
import { HoursShift } from './hours-shift';
import { GUTTER_PROPERTY } from './scroll-controller';
import { betweenFrames } from './slide-path';
import { swipeTo } from './swipe';
import { FOCUSABLE, veil } from './veil';
import * as Constants from '../config/constants';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { afterPaint } from '../utils/after-paint';
import { computedPx, ownSize } from '../utils/content-box';
import { addDays, getCalendarDayDiff } from '../utils/dates';
import { prefersReducedMotion } from '../utils/media';
import * as Paging from '../utils/paging';
import { watchSizes } from '../utils/rests';
import * as StartDate from '../utils/start-date';

/** How many screens of days the grid has columns for, of which three are drawn. */
const COLUMNS = 5;

/** As far as a page may turn, where one of a few days leads on to the next week. */
const WEEK = 7;

/**
 * How a day comes in that a week's turn brings: how long it takes, in milliseconds, and how fast it sets off,
 * by its average speed. It stands until the week is on its way, and is at rest little later than that.
 */
const BROUGHT = { ms: 350, pace: 2.5 } as const;

/** What part of a pixel a browser rounds a width to. */
const LAID = 64;

/**
 * How close to the last day drawn a hand may bring those in view before more are, in days, and how many: a
 * few at once, as each time the whole card is drawn.
 */
const SPARE = 1;
const MORE = 3;

/**
 * How many Day Cards are drawn on either side of those in view once a hand has been on them, and how many
 * more at once: each holds all a day has, which is laid out as it is drawn.
 */
const CARDS_BESIDE = 1;
const CARDS_MORE = 2;

/**
 * How long the days stand, in milliseconds, before what lies farther beside them than they need is let go: a
 * draw at once would be in the way of the next swipe.
 */
const TIDIES = 1000;

/** How much of a day may be in view, from 0 to 1, where another takes its place. */
const EDGE = 0.1;

/** What the run asks of the card. */
export interface GridRunHost extends GridDaysHost {
  /** Makes a day the start of the card's page without another load (`PagesController.adoptPage`). */
  adoptPage(day: Date, asked: boolean): boolean;
  /** The same for a day opened over a layout, which then is that one (`OpenedDayController.slidTo`). */
  adoptDay(day: Date, asked: boolean): boolean;
  /** What an opened day is drawn with, the same object for any day alike, or null while none is open. */
  dayRunConfig(): Types.Config | null;
  /** The opened day asked for, which waits for the one drawn while its events load (`dayPending`). */
  dayAsked(): Date | null;
  dayPending(): boolean;
  /** Hears that the days set off for another day, which the week over one of them may say at once. */
  daysSetOff(): void;
  /**
   * Hears where a hand has the one day in view, which the week over it goes along with.
   *
   * @param one - The day before the other, or the same
   * @param other - The day after it
   * @param part - How much of the first is out of view
   */
  dayBetween(one: Date, other: Date, part: number): void;
  /**
   * Hears that the one day in view begins to slide to another.
   *
   * @param day - That one
   * @param ms - How long it takes, or undefined for as long as a page turned takes
   * @param share - How fast it sets off, in parts of its width a millisecond
   */
  dayGoes(day: Date, ms?: number, share?: number): void;
  /** Whether the card has the arrows and turns by a swipe, and shows days it can turn. */
  canSwipeDates(): boolean;
  cardRightToLeft(): boolean;
  config(): Types.Config;
  dayIsOpen(): boolean;
  /** Whether the days are wider together than the card, which scrolls through a page of them. */
  daysScroll(): boolean;
  /** The days with the to-dos of theirs. */
  daysWithTodos(
    days: Types.EventsByDay[],
    first: Date,
    count: number,
  ): ReadonlyArray<Types.EventsByDay>;
  effectiveView(): Types.EffectiveView;
  /** Hears that the days stand somewhere else than before, under a press that holds an event too. */
  daysMoved(): void;
  /** Has the hours stay where they stand as another day comes into view (`GridRoom.stay`). */
  hoursStay(): void;
  focusedInCard(): Element | null;
  /** The configuration Grid draws its days with, the same object while nothing changes it. */
  gridDaysConfig(): Types.Config;
  /** The same for Day Cards, or null where those keep their pages. */
  columnDaysConfig(): Types.Config | null;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  pageRequested(): string | null;
  pageShown(): string | null;
  /** Whether a finger pulls the week over the day. */
  weekIsPulled(): boolean;
  /** Whether a press is on an hour or an event it may draw or move. */
  pressHeld(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  /**
   * Where a page turn from a day leads on a layout that pages through a part of each week, or null on any
   * other (`PagesController.weekTurn`).
   */
  weekTurn(from: Date, direction: -1 | 1): Date | null;
}

/** What Grid draws of the days. */
export interface GridRunDraw {
  readonly days: Types.EventsByDay[];
  readonly config: Types.Config;
  readonly strip: GridStrip;
}

/** The room the days have, as measured. */
interface Room {
  /** From the hour axis to the end of the events area. */
  readonly days: number;
  readonly axis: number;
  readonly gap: number;
  /** How many columns stand before the days'. */
  readonly leads: number;
}

/** Days by their number: from the first up to the one after the last. */
type Span = readonly [from: number, until: number];

/** How the days go where a hand left them for: so long, setting off so fast, in pixels a millisecond. */
interface Slide {
  readonly ms: number;
  readonly speed: number;
}

const placesOf = (from: number, to: number): number[] => {
  const first = Math.floor(from);
  return Array.from({ length: Math.ceil(to) - first + 1 }, (_place, nth) => first + nth);
};

const joined = (one: Span, other: Span): Span => [
  Math.min(one[0], other[0]),
  Math.max(one[1], other[1]),
];

export class GridRun {
  private readonly _days: GridDays;
  private readonly _track = new GridTrack({
    moved: (at) => this._moved(at),
    reach: () => this._reach,
    comes: (day) => this._cameTo(day),
    rests: () => this._stood(),
    startOf: (day) => this._startOf(day),
    pressHeld: () => this._host.pressHeld(),
    wheels: () => {
      if (!this._track.held && !this._isWeekDue) this._settles();
    },
    held: (isHeld) => {
      if (isHeld) {
        // A week turned over them is, whatever a finger does with them now: they follow once it lifts.
        if (this._isWeekDue) return;
        this._waits?.();
        this._waits = null;
        // Where a hand left them for a day still to be drawn, the finger now on them decides anew.
        if (this._dueSlide !== undefined) this._due = null;
        this._settles();
      } else if (this._due !== null) this._goTo(this._due, this._dueSlide);
      else {
        this._stretch();
        this.fill();
      }
    },
    swiped: (from, down, at, speed, way, ahead) => {
      const day = swipeTo(
        { from, down, at, ahead, speed, way, step: this._step, count: this._count },
        (start, direction) => this._turnedFrom(start, direction),
      );
      if (!this._isWeekDue) return day;
      // From the day of the week turned to, which has yet to set off; or back to the one in view.
      if (day === from) return this._due!;
      const turn = day < from ? -1 : 1;
      return turn === Math.sign(from - this._due!) ? from : this._turnedFrom(this._due!, turn);
    },
    slide: (day, ms, speed) => this._goTo(day, { ms, speed }),
  });

  /** The day numbered 0. */
  private readonly _origin = new Paging.KeptDay();
  /** What was in view as weeks were turned, and is a day of its own until it is out of it (`turnWeeks`). */
  private _kept = new Map<number, string>();
  /** The card's page as last drawn, `YYYY-MM-DD`. */
  private _page = '';
  /** The first day in view at rest, by its number, and how many are in view. */
  private _rests = 0;
  private _count = 0;
  /** The days to be drawn, as last asked for, and those on the page by now. */
  private _drawn: Span | null = null;
  private _there: Span | null = null;
  /** The day in the grid's first column. */
  private _from = 0;
  private _onward: -1 | 1 = 1;
  /** Where the days were last heard of. */
  private _heard = 0;
  /** The day to go to once those on the way are on the screen, and how, where a hand sent them. */
  private _due: number | null = null;
  private _dueSlide: Slide | undefined;
  /** Whether the day of a week just turned to waits for the week's own slide to be on the screen. */
  private _holds = false;
  /** The day a slide sets off to just now, which ends the one before it first. */
  private _setsOffTo: number | null = null;
  private _room: Room | null = null;
  /** Whether the card resolves the days' gutter itself (`_gapMoved`). */
  private _gapResolved = false;
  /** Whether what is in view is on the screen, so that the days may slide. */
  private _isOut = false;
  private _keys = new Map<number, string>();
  private readonly _rows = { now: 0, most: 0, comes: false };
  /** The hours as the room over them changes. */
  private readonly _hours = new HoursShift();
  /** What each day drawn last said, and what it was drawn with. */
  private _said = new Map<number, string>();
  private _saidBy: unknown = null;
  private _strip: GridStrip | null = null;
  /** The days a page was turned to, whose events in view are drawn before the others. */
  private _turnedTo: Span = [0, 0];
  private _waits: (() => void) | null = null;
  private _tidies?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;
  private _watched: Element[] = [];
  private _limits: { readonly of: Types.Config; readonly by: string; config: Types.Config } | null =
    null;

  /** Whether the days came to stand elsewhere since the last draw. */
  private _isMoved = false;

  /** Whether a hand moved the days last. */
  private _isByHand = false;

  /** Whether anybody moved them yet: until then nothing is drawn beside Day Cards. */
  private _isUsed = false;
  /** The Day Cards the card is as high as (`_stretch`). */
  private _tall = new Set<number>();

  /** Whether the day that is due is a step a drag held at the days' side asked for (`step`). */
  private _isDragStep = false;

  /** Whether the update under way draws Grid's days at all. */
  private _isAsked = false;
  /** Whether it draws other days in the elements of those before. */
  private _isTurned = false;

  /** Whether those drawn last were of an opened day, and whether that has just changed. */
  private _isOpened = false;
  private _isOther = false;
  /**
   * Whether what moves the days is what somebody did last, so that the day they come to is the one open
   * then. Not once another day was asked for by name (`toDay`), until a hand or an arrow moves them again.
   */
  private _isLast = false;

  /** Whether the update under way only added days beside those there, all of which are as they were. */
  onlyAdds = false;

  constructor(private readonly _host: GridRunHost) {
    this._days = new GridDays(_host);
  }

  /** Whether the days slide now. */
  get slides(): boolean {
    return this._strip !== null;
  }

  /**
   * Whether the days of the card as it is slide once they are drawn, and so go on after those of a week a
   * card starts with: several days, all of them side by side.
   */
  get may(): boolean {
    const host = this._host;
    if (!host.canSwipeDates() || host.daysScroll()) return false;
    if (this._isCards) return host.columnDaysConfig() !== null;
    return host.effectiveView() === 'grid' && this._slideWith(this._config);
  }

  /** Whether the days are Day Cards, and no Grid's. */
  private get _isCards(): boolean {
    return this._host.effectiveView() === 'column';
  }

  /** What the days are drawn with: an opened one's, or the card's own. */
  private get _config(): Types.Config {
    const host = this._host;
    return (
      (this._isCards && host.columnDaysConfig()) || (host.dayRunConfig() ?? host.gridDaysConfig())
    );
  }

  /** Whether another page, or an opened day, is on its way, so that nothing turns from the one drawn. */
  private get _isAwaited(): boolean {
    const host = this._host;
    if (!host.dayIsOpen()) return host.pageRequested() !== host.pageShown();
    // The one these days came to is no other: they go on from there before its events are in.
    return host.dayPending() && !this._restsOn(host.dayAsked()!);
  }

  /**
   * Whether Grid's days slide as configured, whatever keeps them from it just now: days wider together
   * than the card, a day open over them, the card being edited. The pages are cut by this, so that none
   * of those moves where a page starts or ends (backlog item 1085).
   */
  get isMeantTo(): boolean {
    return this._host.effectiveView() === 'grid' && this._slideWith(this._host.gridDaysConfig());
  }

  private _slideWith(config: Types.Config): boolean {
    return (
      ViewConfig.scrolling(config.scroll) !== 'off' &&
      config.show_empty_days &&
      ViewConfig.resolveTimeGridOption(config, 'show_axis_labels') &&
      !String(ViewConfig.resolveTimeGridOption(config, 'axis_width')).includes('%')
    );
  }

  private _numberOf(day: Date): number {
    const { day: origin } = this._origin;
    const key = Paging.pageKey(day);
    for (const [number, kept] of this._kept) if (kept === key) return number;
    return origin ? getCalendarDayDiff(origin, day) : 0;
  }

  private _dayOf(number: number): Date {
    const kept = this._kept.get(number);
    return kept === undefined ? addDays(this._origin.day!, number) : Paging.pageStart(kept);
  }

  /** The number of a day asked for by name, whose place another is still seen to leave. */
  private _placeOf(day: Date): number {
    const number = this._numberOf(day);
    const kept = this._kept.get(number);
    if (kept === undefined || kept === Paging.pageKey(day)) return number;
    this._unkeep(this._goal);
    return this._numberOf(day);
  }

  /**
   * Every place has the day it is numbered for again, drawn by the next update.
   *
   * @param from - The place that is numbered from, which keeps its day
   */
  private _unkeep(from: number): void {
    if (this._kept.size === 0) return;
    this._number(from, this._dayOf(from), []);
    this._keeps([from, from + this._count]);
  }

  /**
   * Numbers the places anew from the day of one, but for those in view, which keep theirs, as do the next
   * ones on their other side.
   *
   * @param place - The number of the day
   * @param day - The day
   * @param inView - The places that keep what they have
   */
  private _number(place: number, day: Date, inView: ReadonlyArray<number>): void {
    const others = inView.filter((each) => each !== place);
    const kept = new Map(others.map((each) => [each, this._dayOf(each)]));
    if (others.length > 0) {
      const way = others[0] < place ? -1 : 1;
      const end = way < 0 ? Math.min(...others) : Math.max(...others);
      for (let on = 1; on <= SPARE + 1; on += 1) {
        kept.set(end + way * on, addDays(this._dayOf(end), way * on));
      }
    }
    this._kept = new Map([...kept].map(([each, date]) => [each, Paging.pageKey(date)]));
    this._origin.day = addDays(day, -place);
  }

  /** Draws some days alone from here on, of which those count as drawn that are. */
  private _keeps(days: Span): void {
    this._drawn = days;
    const there = this._there;
    if (!there) return;
    const [from, until] = [Math.max(days[0], there[0]), Math.min(days[1], there[1])];
    this._there = from < until ? [from, until] : null;
  }

  /** Whether a day is the one they rest on, by its date: its number may be that of one still in view. */
  private _restsOn(day: Date): boolean {
    return (
      this._origin.day !== null && Paging.pageKey(this._dayOf(this._rests)) === Paging.pageKey(day)
    );
  }

  /** The places in view on the way from where they are to one. */
  private _inView(to: number): number[] {
    const { at } = this._track;
    return placesOf(Math.min(at, to), Math.max(at, to));
  }

  /** Those to one side of a place that are in view, or still are in a picture that is late. */
  private _late(place: number, side: number): number[] {
    const [from, until] = this._track.span;
    return placesOf(from, until).filter((each) => (each - place) * side > 0);
  }

  //---------------------------------------------------------------------------
  // WHAT IS DRAWN
  //---------------------------------------------------------------------------

  /** Before every draw, which may be of something else than Grid's days. */
  beforeDraw(): void {
    this._strip = null;
    this._isAsked = this.onlyAdds = this._isTurned = false;
  }

  /**
   * What Grid draws, or null where it draws the page as it is: before what is in view is on the screen, and
   * where the days don't slide.
   *
   * @param page - The page's days
   * @param limited - The configuration with the rows the all-day band has room for
   * @param ring - Rings what a search picked among the days
   * @returns The days, and where they stand
   */
  draw(
    page: Types.EventsByDay[],
    limited: (config: Types.Config) => Types.Config,
    ring: (days: Types.EventsByDay[]) => Types.EventsByDay[],
  ): GridRunDraw | null {
    this._isAsked = true;
    if (page.length === 0 || this._host.isInitialLoad() || !this.may) {
      this._isOut = false;
      this._page = '';
      return null;
    }
    const start = Paging.pageStart(Paging.pageKey(new Date(page[0].timestamp)));
    // A day that opens over those drawn, or gives way to them, is a page of its own first.
    if (this._page && this._isOpened !== this._host.dayIsOpen()) {
      this._isOther = true;
      this._isOut = false;
      this._page = '';
    }
    this._isOpened = this._host.dayIsOpen();
    if (this._page !== Paging.pageKey(start)) this._turnTo(start, page.length);
    if (this._count !== page.length) this._recount(page.length);
    if (!this._isOut || !this._room) return null;

    const [from, until] = (this._drawn = this._toDraw());
    const leads = this._leads;
    if (leads !== null) this._track.put(leads, this._due!, this._dueSlide !== undefined);
    const { base } = this._track;
    if (from < this._from || until > this._from + this._columns) {
      // With the day the strip is laid for among them where there is room, so that it may stay as it is.
      const all = joined([from, until], [base, base + this._count]);
      const [first, last] = all[1] - all[0] > this._columns ? [from, until] : all;
      this._from = first - Math.floor((this._columns - (last - first)) / 2);
    }
    const config = this._limited(limited);
    const held = this._heldOf(from, until);
    if (!held) return null;
    const days = ring([...held]);
    const says = days.map((day, at) => {
      const said = this._days.saysOf(this._dayOf(from + at));
      return day === held[at]
        ? said
        : said + JSON.stringify(day.events.map((event) => event._searchRing === true));
    });
    this.onlyAdds =
      !this._isTurned &&
      this._saidBy === config &&
      says.every((said, at) => (this._said.get(from + at) ?? said) === said);
    this._saidBy = config;
    this._said = new Map(says.map((said, at) => [from + at, said]));
    const { axis, gap } = this._room;
    const step = this._step;
    // The axis is held by the strip, and would go with its first column were that laid after the area's start.
    // On the way only then, which takes a dozen swipes and more without a rest.
    const isOut = base < this._from || base + this._count > this._from + this._columns;
    this._track.rebase(isOut ? 1 : this._count, isOut);
    this._rows.comes = this._track.glides;
    this._strip = {
      isRtl: this._host.cardRightToLeft(),
      from: from - this._from,
      columns: this._columns,
      first: this._firstIn([from, until]) - from,
      inView: this._count,
      dayPx: step - gap,
      gapPx: gap,
      widthPx: axis + this._room.leads * gap + this._count * step - gap,
      axisPx: axis,
      startPx: this._startOf(this._track.base),
      rows: this._rows,
      says,
      keys: says.map((_said, at) => this._keyOf(from + at)),
    };
    return { days, config, strip: this._strip };
  }

  /**
   * The first day taken for the one in view, of those drawn: where they rest. Swipe upon swipe may have them
   * far from there before they are heard to have come anywhere, and then it is where they are by now.
   */
  private _firstIn([from, until]: Span): number {
    const last = until - this._count;
    if (this._rests >= from && this._rests <= last) return this._rests;
    return Math.max(from, Math.min(last, Math.round(this._track.at)));
  }

  /** The days at some places, with all they hold, or null where one of them has no column. */
  private _heldOf(from: number, until: number): ReadonlyArray<Types.EventsByDay> | null {
    const load = (first: Date, count: number): ReadonlyArray<Types.EventsByDay> | null => {
      const known = this._days.daysFrom(first, count, this._config);
      const held = this._host.daysWithTodos([...known], first, count);
      // Each has its column, whether it holds anything or not.
      return held.length === count ? held : null;
    };
    if (this._kept.size === 0) return load(this._dayOf(from), until - from);
    // Among them is a day a week's turn leaves, beside days of another week.
    const dates = Array.from({ length: until - from }, (_day, at) => this._dayOf(from + at));
    const [first, last] = [Math.min, Math.max].map((most) => new Date(most(...dates.map(Number))));
    const all = load(first, getCalendarDayDiff(first, last) + 1);
    return all && dates.map((date) => all[getCalendarDayDiff(first, date)]);
  }

  /** Where the strip begins for a day to stand first in view. */
  private _startOf(day: number): number {
    return (this._from - day) * this._step;
  }

  /** Those whose events in view are drawn before the others: the ones a page was turned to, while drawn. */
  first(days: ReadonlyArray<Types.EventsByDay>): ReadonlyArray<Types.EventsByDay> {
    const [from] = this._drawn ?? [0];
    return days.slice(Math.max(0, this._turnedTo[0] - from), Math.max(0, this._turnedTo[1] - from));
  }

  /** The configuration with those rows, the same object until they or it change. */
  private _limited(limited: (config: Types.Config) => Types.Config): Types.Config {
    const of = this._config;
    const config = limited(of);
    const by = `${config._gridLow} ${config.time_grid?.allday_band_max_rows}`;
    if (this._limits?.of !== of || this._limits.by !== by) this._limits = { of, by, config };
    return this._limits.config;
  }

  /** What a day's elements are told by: those of a page turned to take the ones of the page before. */
  private _keyOf(number: number): string {
    const key = this._keys.get(number) ?? `day ${number}`;
    this._keys.set(number, key);
    return key;
  }

  /** How many days the grid has columns for: a turn may lead on by a week, whatever is in view. */
  private get _columns(): number {
    return COLUMNS * this._count + WEEK;
  }

  /** How wide a day is with the room before it, in what browsers lay out by, so that many days add up. */
  private get _step(): number {
    return this._room ? Math.floor((this._room.days / this._count) * LAID) / LAID : 0;
  }

  /** Whether no hand and nothing of the card's moves the days, so that a press may take hold of one. */
  get stands(): boolean {
    return !this._strip || (this._isResting && !this._track.glides);
  }

  /** Whether the days are as good as where they rest, though the browser may still play the way there. */
  get isThere(): boolean {
    return !this._strip || this._isResting;
  }

  private get _isResting(): boolean {
    return !this._track.held && !this._track.leaves && this._due === null;
  }

  /** The days to have drawn at least: those in view, and while they move those they come to. */
  private get _seen(): Span {
    const { _count: count } = this;
    if (this._isResting) {
      const rests: Span = [this._rests, this._rests + count];
      return this._track.glides ? joined(rests, this._wayTo(this._rests)) : rests;
    }
    const { held, span } = this._track;
    const { _leads: leads } = this;
    if (leads !== null) return [Math.min(leads, this._due!), Math.max(leads, this._due!) + count];
    if (!held) return this._wayTo((this._holds ? null : this._due) ?? this._track.goal);
    const more = this._isCards
      ? Math.min(CARDS_MORE, this._count)
      : Math.min(MORE, this._count + 1);
    let [before, after] = this._onward < 0 ? [more, 0] : [0, more];
    // Little is drawn as a week was turned to, and the hand may go either way. So it may over Day Cards it has
    // yet to move.
    if (this._isWeekDue || (this._isCards && this._heard === this._rests)) before = after = 1;
    // And all that is still in view on the way there.
    return [Math.floor(span[0]) - before, Math.ceil(span[1]) + count + after];
  }

  private get _area(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  /** The days that come by from where they are to another. */
  private _wayTo(day: number): Span {
    const [from, to] = this._track.span;
    return [Math.min(Math.floor(from), day), Math.max(Math.ceil(to), day) + this._count];
  }

  /** The days that may come first in view with what is drawn. */
  private get _reach(): Span {
    const [from, until] = this._there ?? [this._rests, this._rests + this._count];
    return [from, Math.max(from, until - this._count)];
  }

  /**
   * From where the days set off to one that is due and farther away than is drawn beside them: what comes
   * arrives over the page before it alone, where they stand as that is drawn. Until then they are where they
   * were. Null for one that is not.
   */
  private get _leads(): number | null {
    const { _due: day, _count: count } = this;
    if (day === null || Math.abs(day - this._track.at) <= Math.max(2 * count, WEEK)) return null;
    return day - this._onward * count;
  }

  /** Whether the page has those days by now. */
  private _hasDrawn([from, until]: Span): boolean {
    return this._there !== null && from >= this._there[0] && until <= this._there[1];
  }

  private _toDraw(): Span {
    const seen = this._seen;
    const [from, until] = this._drawn ?? seen;
    const { _count: count } = this;
    // Those in between would be drawn for nobody.
    if (seen[0] > until + 1 || seen[1] < from - 1) return seen;
    const all = joined([from, until], seen);
    const beside = this._isCards ? CARDS_BESIDE : Math.ceil(1.5 * count);
    // Nor more than there are columns for.
    const first = Math.max(all[0], seen[0] - beside, seen[1] - this._columns);
    return [first, Math.min(all[1], seen[1] + beside, first + this._columns)];
  }

  /** Another page was asked for than the one the days came to: it is there at once. */
  private _turnTo(start: Date, count: number): void {
    this._page = Paging.pageKey(start);
    if (!this._origin.day) {
      this._origin.day = start;
      this._from = -2 * count;
    }
    const number = this._placeOf(start);
    if (number === this._rests && this._drawn) return;
    this._number(number, start, []);
    // The elements there are take the days turned to, as those of a page do.
    const keys = Array.from({ length: count }, (_day, at) => String(at));
    this._keys = new Map(keys.map((key, at) => [number + at, key]));
    this._isTurned = true;
    this._said.clear();
    this._rests = number;
    this._count = count;
    this._drawn = this._turnedTo = [number, number + count];
    this._due = null;
    this._heard = number;
    this._track.put(number);
  }

  /** As many days as there is room for now, from the same one on, or the one they were on their way to. */
  private _recount(count: number): void {
    if (this._track.isLaid) this._rests = this._goal;
    this._count = count;
    this._isTurned = true;
    this._drawn = this._turnedTo = [this._rests, this._rests + count];
    this._from = this._rests - 2 * count;
    this._due = null;
    this._track.put(this._rests);
  }

  //---------------------------------------------------------------------------
  // AFTER EVERY UPDATE
  //---------------------------------------------------------------------------

  /** Puts the days where they stand, and holds those around them. */
  sync(): void {
    const area = this._area;
    if (!this._isAsked || !this._page || !area || !this._host.isConnected()) {
      this.rest(area);
      return;
    }
    if (this._isOther) {
      const [page, count, rests] = [this._page, this._count, this._rests];
      this.rest(area);
      [this._page, this._count, this._rests, this._heard] = [page, count, rests, rests];
      this._drawn = this._turnedTo = [rests, rests + count];
      this._track.put(rests);
    }
    const step = this._step;
    const gap = this._room?.gap;
    this._measure(area);
    if (!this._strip) return;
    if (Math.abs(this._step - step) > 0.01 || this._gapMoved(gap)) {
      this._host.requestUpdate();
      return;
    }
    this._there = this._drawn;
    this._track.lay(area, this._step, this._host.cardRightToLeft(), this._due !== null);
    this._setOff();
    this._veil(area);
    this._stretch();
    this._hold();
    // By what is in view now: a day under the hours is out of it.
    if (this._isMoved) this._host.daysMoved();
    this._isMoved = false;
  }

  /** Whether the hours may go from where they stood before this update, once all is in its place. */
  get movesHours(): boolean {
    return this._hours.isDue;
  }

  /** Once all is in its place after an update: has the hours go there from where they stood before it. */
  moveHours(): void {
    const area = this._area;
    if (area) this._hours.after(area, this._track.left);
  }

  /**
   * Whether the gap moved from what it was before the last measure, where the card resolves the
   * gutter itself (`_readGutter` in scroll-controller.ts). It writes it after the strip is drawn, and
   * a new gap leaves the step as it was while moving each day's width, so the strip is drawn again.
   * Any other gap is the one written in the markup, and nothing changes there.
   *
   * @param was - The gap before the measure
   * @returns True where the strip has to be drawn again for it
   */
  private _gapMoved(was: number | undefined): boolean {
    return this._gapResolved && this._room?.gap !== was;
  }

  /** Reads what room the days have. */
  private _measure(area: HTMLElement): void {
    const grid = area.querySelector<HTMLElement>('.grid-container');
    if (this._isCards) {
      this._measureCards(area);
      return;
    }
    const axis = grid?.querySelector<HTMLElement>(':scope > .grid-axis');
    if (!grid || !axis || area.clientWidth === 0) return;
    this._observe([area, axis]);
    const style = getComputedStyle(area);
    const bars = area.offsetWidth - area.clientWidth;
    const inner =
      ownSize(area).width - bars - computedPx(style.paddingLeft) - computedPx(style.paddingRight);
    const width = ownSize(axis).width;
    this._gapResolved = grid.style.getPropertyValue(GUTTER_PROPERTY) !== '';
    const gap = computedPx(getComputedStyle(grid).columnGap);
    const { days, axis: had, gap: was } = this._room ?? {};
    if (days === inner - width && had === width && was === gap) return;
    this._room = { days: inner - width, axis: width, gap, leads: 1 };
  }

  /** The same for Day Cards, whose lanes may be named before the days. */
  private _measureCards(area: HTMLElement): void {
    const grid = area.querySelector<HTMLElement>('.column-grid');
    if (!grid || area.clientWidth === 0) return;
    this._observe([area]);
    const style = getComputedStyle(area);
    const bars = area.offsetWidth - area.clientWidth;
    const inner =
      ownSize(area).width - bars - computedPx(style.paddingLeft) - computedPx(style.paddingRight);
    const gap = computedPx(getComputedStyle(grid).columnGap);
    const leads = grid.matches('.with-lanes:not(.names-over)') ? 1 : 0;
    const axis = leads * Constants.UI.LANE_TRACK;
    const days = inner - axis + (1 - leads) * gap;
    const was = this._room;
    if (was?.days === days && was.axis === axis && was.gap === gap) return;
    this._room = { days, axis, gap, leads };
  }

  private _observe(elements: Element[]): void {
    if (typeof ResizeObserver === 'undefined') return;
    if (elements.every((each, at) => each === this._watched[at])) return;
    this._watch ??= watchSizes(() => {
      const area = this._watched[0] as HTMLElement;
      const step = this._step;
      const gap = this._room?.gap;
      this._measure(area);
      // Hidden as it was drawn, it could be put nowhere, and is at the start of its years once shown.
      this._track.keep();
      if (this._strip && (Math.abs(this._step - step) > 0.01 || this._gapMoved(gap))) {
        this._host.requestUpdate();
      }
    });
    this._watch.disconnect();
    this._watched = elements;
    for (const each of elements) this._watch.observe(each);
  }

  /** Holds the days around those in view, and at rest makes the first of them the card's page. */
  private _hold(): void {
    const { _count: count } = this;
    // Beside a day a week's turn leaves are those of the week it goes to.
    const isAhead = this._kept.size > 0 && !this._isResting;
    const top = isAhead ? this._goal : Math.round(this._isResting ? this._rests : this._track.at);
    const day = this._dayOf(top);
    const first = addDays(day, -count * (this._onward < 0 ? 3 : 2));
    const isOpened = this._host.dayIsOpen();
    // An opened day may be another than the one asked for though it is the one drawn.
    const is = isOpened ? Paging.pageKey(this._host.dayAsked()!) : this._page;
    const isAway = this._isResting && is !== Paging.pageKey(day);
    // The page an opened day lies over is the layout's, which loads its own.
    const page = isAway && !isOpened ? day : null;
    if (this._days.hold(first, 6 * count, day, page)) {
      this._host.requestUpdate();
    }
    // An opened day is offered once, as it may load for long, and not where another was asked for since.
    const isNews = !isOpened || this._isLast;
    if (isAway) this._isLast = false;
    const adopts = isOpened ? this._host.adoptDay : this._host.adoptPage;
    if (isAway && isNews && adopts(day, !this._isByHand)) {
      this._page = Paging.pageKey(day);
      if (this._isByHand && !this._isCards) this._host.hoursStay();
    }
  }

  /**
   * Which of Day Cards the card is as high as: those in view, and on their way there those they come from too.
   * So it grows at most once for a swipe, as the finger has left them, and is lower again only once they stand.
   */
  private _stretch(): void {
    const area = this._area;
    if (!this._isCards || !this._strip || !area) return;
    const inView = placesOf(this._rests, this._rests + this._count - 1);
    const stands = this._isResting && !this._track.glides;
    this._tall = new Set(stands ? inView : [...this._tall, ...inView]);
    const [from] = this._drawn!;
    area.querySelectorAll('.slides > .day-column').forEach((day, at) => {
      day.toggleAttribute('data-beside', !this._tall.has(from + at));
    });
  }

  /** Keeps Tab and a screen reader to the days in view, and the focus with them. */
  private _veil(area: HTMLElement): void {
    const { from, first, inView } = this._strip!;
    const start = 1 + this._room!.leads + from + first;
    const items = area.querySelectorAll<HTMLElement>(
      '.grid-head > *, .grid-allday-band > *, .slides > .grid-day-body, .slides > .todo-grid-day, .slides > :is(.day-column, .column-week-number, .column-separator)',
    );
    const focused = this._host.focusedInCard();
    let isLost = false;
    let next: HTMLElement | undefined;
    for (const item of items) {
      const [column, span = 1] = (item.style.gridColumn.match(/\d+/g) ?? []).map(Number);
      if (column === undefined) continue;
      // What has focus keeps it while the days are still to go on, and hands it over where they rest.
      const isIn =
        (column < start + inView && column + span > start) ||
        (!this._isResting && item.contains(focused));
      veil(item, isIn);
      if (!isIn && item.contains(focused)) isLost = true;
      else if (isIn && item.matches('.grid-day-body, .todo-grid-day, .day-column')) {
        next ??= item.querySelector<HTMLElement>(FOCUSABLE) ?? undefined;
      }
    }
    if (!isLost || !this._isResting) return;
    if (!next && !area.hasAttribute('tabindex')) area.tabIndex = -1;
    (next ?? area).focus({ preventScroll: true });
  }

  /**
   * Draws the days beside those in view, once those are on the screen; and the first time has the days
   * slide. All at once: each draw is the whole card's, and one for each day held up a page of cards for
   * seconds, with nothing to swipe to meanwhile.
   */
  fill(): void {
    if (this._due !== null) return;
    this._waits?.();
    this._waits = null;
    if (!this._page || !this._room || !this._isResting) return;
    if (this._isAwaited) return;
    const { _around: around, _drawn: drawn } = this;
    if (this._isOut && drawn && around[0] >= drawn[0] && around[1] <= drawn[1]) return;
    this._waits = afterPaint(() => {
      this._waits = null;
      if (!this._host.isConnected() || !this._isResting) return;
      // A press tells its day by where the days lie.
      if (this._host.pressHeld()) {
        this.fill();
        return;
      }
      this._isOut = true;
      this._drawn = joined(this._drawn!, this._around);
      // What is at hand of them is drawn with them.
      this._hold();
      this._host.requestUpdate();
    });
  }

  /** The days to have drawn at rest: those in view, and as many on either side. */
  private get _around(): Span {
    const { _rests: rests, _count: count } = this;
    // For a hand that sets off no fewer than it can go without another draw.
    const beside = this._isCards ? CARDS_BESIDE * +this._isUsed : Math.max(count, SPARE + 1);
    return [rests - beside, rests + count + beside];
  }

  /**
   * A hand takes the days: whether the one a week's turn leaves is the next one on its side, or the day the
   * calendar has there. It is the one that is in view, so that none of them changes, and that undoes the turn;
   * with next to nothing of it in view, the calendar's takes its place. So it does under a hand that rests
   * until the new day has come (`_cameTo`).
   */
  private _settles(): void {
    this._isUsed = true;
    const { goal, took } = this._track;
    const isOther = (place: number): boolean =>
      1 - Math.abs(place - took) > EDGE &&
      +this._dayOf(place) !== +addDays(this._dayOf(goal), place - goal);
    const first = Math.floor(took);
    if (this._kept.size > 0 && !isOther(first) && !isOther(first + 1)) this._unkeep(goal);
    // The hand may go either way, and is held by what isn't drawn: just arrived, they have none beside them.
    const beside: Span = [goal - 1, goal + this._count + 1];
    if (!this._isOut || !this._drawn || this._hasDrawn(beside)) return;
    this._drawn = joined(this._drawn, beside);
    this._host.requestUpdate();
  }

  /** Hears where a hand has the days. */
  private _moved(at: number): void {
    if (!this._strip) return;
    if (at !== this._heard) this._onward = at < this._heard ? -1 : 1;
    this._heard = at;
    // The week is where it was turned to already, where that is ahead of them.
    if (this._count === 1 && !this._isWeekDue) {
      const one = Math.floor(at);
      this._host.dayBetween(this._dayOf(one), this._dayOf(Math.ceil(at)), at - one);
    }
    // They go where the hand has them, and no more where they were about to, but for a week turned.
    if (!this._isWeekDue) this._due = null;
    this._isByHand = this._isLast = true;
    const [from, until] = this._drawn!;
    const spare = this._isCards ? SPARE / 2 : SPARE;
    const isNear = this._onward < 0 ? at < from + spare : at + this._count > until - spare;
    if (isNear) this._host.requestUpdate();
  }

  /** The days are as good as at a day: it is the card's page from here, and the next ones are drawn. */
  private _cameTo(day: number): void {
    if (!this._strip) return;
    this._heard = this._rests = day;
    if (this._due !== null && this._isCards) {
      // As far as they were drawn: with the rest of the way comes what stands beside them there.
      const { _due: due, _count: count } = this;
      this._drawn = joined(this._drawn!, [due - CARDS_BESIDE, due + count + CARDS_BESIDE]);
      this._host.requestUpdate();
    }
    if (this._due !== null || this._goesOn) return;
    if (this._kept.size > 0) {
      const side = Math.sign(this._track.at - day) || (this._kept.has(day - 1) ? -1 : 1);
      this._number(day, this._dayOf(day), this._late(day, side));
    }
    if (this._track.glides && !this._isCards) this._hours.before(this._area);
    // In the draw a turn ends with, so that the next one finds them there.
    this._drawn = joined(this._drawn!, this._around);
    this._hold();
    this._host.requestUpdate();
  }

  /** Whether a week was turned to, whose day has yet to set off. */
  private get _isWeekDue(): boolean {
    return this._due !== null && this._kept.size > 0;
  }

  /**
   * Whether what ends is a slide that one to a week turned to comes right after: the places are numbered
   * for that week already.
   */
  private get _goesOn(): boolean {
    return this._kept.size > 0 && this._setsOffTo !== null && this._setsOffTo !== this._track.goal;
  }

  /** Nothing moves the days any more. */
  private _stood(): void {
    this._isMoved = this._strip !== null;
    this._stretch();
    clearTimeout(this._tidies);
    this._tidies = setTimeout(() => this._tidy(), TIDIES);
    if (this._kept.size === 0 || this._track.held || this._due !== null || this._goesOn) return;
    this._unkeep(this._track.goal);
    this.fill();
  }

  /**
   * Lets go of the days they left behind, where that is more than a screen of them, as after swipe upon
   * swipe. What one turn leaves goes with the next draw: one for that alone would cost more than it does.
   */
  private _tidy(): void {
    const { _drawn: drawn } = this;
    if (!drawn || !this._strip || !this._isResting || this._waits || this._host.pressHeld()) return;
    const [from, until] = this._toDraw();
    if (drawn[1] - drawn[0] - (until - from) > this._count) this._host.requestUpdate();
  }

  //---------------------------------------------------------------------------
  // WHERE THEY GO
  //---------------------------------------------------------------------------

  /**
   * Turns a page, as ‹ and › do: as many days as are in view, or on a card that starts with the week, from
   * within one, to where the next one starts.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether it did
   */
  turn(direction: -1 | 1): boolean {
    // Another page is on its way, picked while these are drawn: the turn is from that one.
    if (!this._strip || this._isAwaited) return false;
    this._goTo(this._turnedFrom(this._goal, direction));
    return true;
  }

  /** A finger is on the week over the one day: asks for the days a week to either side of it. */
  reachWeeks(): void {
    if (!this._strip) return;
    const day = this._dayOf(this._goal);
    this._days.hold(addDays(day, -WEEK), 2 * WEEK + 1, day, null);
  }

  /**
   * Turns to a day some weeks on, as a hand that turned the week over the one in view has it, which
   * comes right after the day in view rather than after all those between them. What is in view keeps its
   * day until it is out of it, and every other place is numbered from the day turned to. It is drawn
   * once the browser has the week's own slide, and sets off then.
   *
   * @param day - The day
   * @param by - Which way, back below 0
   * @returns Whether it does, which it doesn't before the days slide or while another page loads
   */
  turnWeeks(day: Date, by: number): boolean {
    if (!this._strip || this._isAwaited) return false;
    // One that has yet to set off gives its place to this one.
    const goal = this._isWeekDue ? this._track.goal : this._goal;
    if (+this._dayOf(goal) === +day) {
      // Back before it set off: the day in view is the one.
      this._waits?.();
      this._waits = this._due = null;
      this._number(goal, day, placesOf(...this._track.span));
      this.fill();
      return true;
    }
    const way = by < 0 ? -1 : 1;
    const seen = this._inView(goal);
    let place = goal + way;
    while (seen.includes(place) && +this._dayOf(place) !== +day) place += way;
    const all = [...seen, ...this._late(place, -way)];
    this._number(place, day, all);
    this._keeps([Math.min(...all), Math.max(...all) + 1]);
    this._isLast = this._isByHand = true;
    this._isDragStep = false;
    this._onward = way;
    this._due = place;
    this._dueSlide = { ms: BROUGHT.ms, speed: (way * BROUGHT.pace * this._step) / BROUGHT.ms };
    this._waits?.();
    this._holds = true;
    let cancel: () => void;
    const draws = (): void => {
      // Drawn while a finger pulls the next week in, it would hold that up, for a day on its way out already.
      if (this._host.weekIsPulled()) {
        cancel = betweenFrames(1, draws);
        return;
      }
      this._waits = null;
      this._holds = false;
      this._host.requestUpdate();
    };
    cancel = betweenFrames(SETS_OUT, draws);
    this._waits = () => {
      this._holds = false;
      cancel();
    };
    return true;
  }

  /** A press holds an event: the finger on the days is its own, which turns no page as it lifts. */
  pressed(): void {
    this._track.pressed();
  }

  /** What a press carries was drawn: days on their way slide under it, whichever of them it is in. */
  heldDrawn(): void {
    this._track.carryHeld();
  }

  /**
   * Moves the days on by one, as an event held at their side edge has them (`GridEditsController`), with
   * the glide a page turn has.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether they move, which they don't before they slide or while another page loads
   */
  step(direction: -1 | 1): boolean {
    if (!this._strip || this._isAwaited) return false;
    this._goTo(this._goal + direction);
    this._isDragStep = this._due !== null;
    return true;
  }

  /**
   * Where a page turned from a day starts: as many days on as are in view, or on a card that starts with
   * the week, from within one, where the next one starts.
   *
   * @param from - The day first in view
   * @param direction - `-1` for back, `1` for forward
   * @returns Its number
   */
  private _turnedFrom(from: number, direction: -1 | 1): number {
    const day = this._dayOf(from);
    // By its date, as a day that a week's turn leaves may still be seen in that place.
    const on = (days: number): number => this._placeOf(addDays(day, days));
    if (this._host.dayIsOpen()) return on(direction);
    const { start_date: start } = this._host.config();
    const week = this._host.weekTurn(day, direction);
    if (week) return this._placeOf(week);
    if (typeof start === 'string' && StartDate.isWeekRelative(start)) {
      const home = this._host.homeWindowStart(new Date());
      const into = ((getCalendarDayDiff(home, day) % 7) + 7) % 7;
      if (into > 0) return on(direction > 0 ? 7 - into : -into);
    }
    return on(direction * this._count);
  }

  /** The first day in view once the days are where they go. */
  private get _goal(): number {
    return this._due ?? this._track.lands;
  }

  /**
   * Has the days go to one, at once where those on the way are drawn, and else once they are.
   *
   * @param day - Its number
   * @param slide - How, where a hand left them for it
   */
  private _goTo(day: number, slide?: Slide): void {
    // A hand did as it moved them.
    if (!slide) this._isLast = true;
    this._isByHand = slide !== undefined;
    this._isDragStep = false;
    this._onward = day < this._track.at ? -1 : 1;
    this._waits?.();
    this._waits = null;
    this._isUsed = true;
    if (this._hasDrawn(this._wayTo(day))) {
      this._due = null;
      this._set(day, slide);
      return;
    }
    this._due = day;
    this._dueSlide = slide;
    // Day Cards a hand sets off have some to come drawn: they go as far as those, and the rest is drawn once
    // they are on their way (`_cameTo`), where the slide bends on.
    if (slide && this._isCards && !prefersReducedMotion()) {
      const [first, last] = this._reach;
      const near = Math.max(first, Math.min(last, day));
      const isOn = Math.abs(near - this._track.at) * this._step >= 1;
      if (isOn && this._hasDrawn(this._wayTo(near))) {
        this._dueSlide = { ms: slide.ms, speed: 0 };
        this._set(day, slide, near);
        return;
      }
    }
    this._host.requestUpdate();
  }

  /** Sets off to the day that is due, once those on the way are on the screen. */
  private _setOff(): void {
    const { _due: day, _dueSlide: slide } = this;
    if (day === null || this._holds) return;
    this._waits?.();
    this._waits = afterPaint(() => {
      this._waits = null;
      if (this._due !== day) return;
      // Under a finger they go nowhere: they set off once it lifts, over days drawn by then. A step a drag
      // asked for is that finger's own, so it goes as soon as they are drawn.
      if (this._track.held && !this._isDragStep) return;
      if (!this._hasDrawn(this._wayTo(day))) {
        this._host.requestUpdate();
        return;
      }
      this._due = null;
      this._isDragStep = false;
      if (this._strip) this._set(day, slide);
    });
  }

  private _set(day: number, slide?: Slide, upTo = day): void {
    this._setsOffTo = day;
    this._track.goTo(day, slide?.ms, slide?.speed, upTo);
    this._setsOffTo = null;
    if (this._count === 1) {
      this._host.dayGoes(this._dayOf(day), slide?.ms, slide && slide.speed / this._step);
    }
    // Once the browser has the slide, and before the card draws what it comes to.
    requestAnimationFrame(() => {
      if (this._strip && this._goal === day) this._host.daysSetOff();
    });
  }

  /** Back to the card's page, as somebody asks for it while the days are on their way to another. */
  toPage(): void {
    if (!this._strip || this._host.dayIsOpen() || this._isAwaited) return;
    const page = this._placeOf(Paging.pageStart(this._page));
    if (page !== this._goal || this._track.held) this._goTo(page);
  }

  /**
   * An opened day was asked for by name: whatever the days are on their way to counts no more. Where it is
   * the one drawn, which no other draw brings then, they go back to it.
   *
   * @param day - The day
   */
  toDay(day: Date): void {
    this._isLast = false;
    if (!this._strip || this._isAwaited || Paging.pageKey(day) !== this._page) return;
    const number = this._placeOf(day);
    if (number === this._goal && !this._track.held) return;
    this._goTo(number);
    this._isLast = false;
  }

  /** Back to where the card opens, where its page is that already. */
  toStart(): void {
    if (!this._strip || this._host.dayIsOpen() || this._host.pageRequested() !== null) return;
    const home = this._placeOf(this._host.homeWindowStart(new Date()));
    if (home !== this._goal || this._track.held) this._goTo(home);
  }

  /**
   * Brings a day into view with the least move, as the keyboard goes to it.
   *
   * @param day - Any moment of it
   */
  showDay(day: Date): void {
    if (!this._strip) return;
    const number = this._placeOf(day);
    const top = this._goal;
    const to = Math.min(number, Math.max(top, number - this._count + 1));
    if (to !== top) this._goTo(to);
  }

  /** Has the days back where they rest, where the browser scrolled them of its own accord. */
  keep(): void {
    this._track.keep();
  }

  /**
   * The days in view as they last rested, which the card's page is only once its events are at hand. What
   * is drawn of the page goes by the page alone.
   */
  get daysInView(): Paging.PageRange | null {
    return this._strip && { start: this._dayOf(this._rests), days: this._count };
  }

  /**
   * The day that starts what is in view, or will once the days are where they go, while the card's page is
   * still another: on their way by an arrow or a finger, or at rest before that day's events are loaded.
   */
  get dayAhead(): Date | null {
    if (!this._strip || this._isAwaited) return null;
    const day = this._dayOf(this._goal);
    return Paging.pageKey(day) === this._page ? null : day;
  }

  /** Whether the days stand on one, or as good as there, whatever of it is loaded. */
  isOn(day: Date): boolean {
    return this._strip !== null && this._restsOn(day);
  }

  /** The events a day drawn was loaded with, where that is not on the card's page. */
  eventsOn(day: Date): Types.CalendarEventData[] | undefined {
    const events = this._strip && this._days.eventsOn(day);
    return events ? this._host.shownOf([...events]) : undefined;
  }

  /** Whether all a day drawn holds is known. */
  knows(day: Date): boolean {
    return this._strip !== null && this._days.knows(day);
  }

  /** Hears that events may have changed, for the days held beside the page's own. */
  daysChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._days.daysChanged(load, afterWrite);
  }

  /**
   * Lets go of the days, as the card draws none that slide or leaves the page.
   *
   * @param area - The events area, which another view draws in from its start
   */
  rest(area: HTMLElement | null = null): void {
    this._waits?.();
    this._waits = null;
    clearTimeout(this._tidies);
    if (area && this._track.isLaid) area.scrollLeft = 0;
    this._track.leave();
    this._hours.end();
    this._watch?.disconnect();
    this._watched = [];
    this._days.rest();
    this._isOut = false;
    this._strip = this._drawn = this._there = this._room = this._due = null;
    this._isOther = false;
    this._isLast = this._isUsed = false;
    this._page = '';
    this._kept.clear();
    this._keys.clear();
    this._said.clear();
  }
}
