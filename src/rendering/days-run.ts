/**
 * Agenda's List and its Summary as they fill a height they are given and scroll on through the days
 * without an end (`scroll`): which days are drawn around the one being read, where ‹, › and Today lead,
 * and how the card's page follows the reader.
 *
 * The days are `list-days.ts`'s, as Column List's columns have them, and what scrolls them, keeping
 * what a reader sees where it is, is the Day List's (`month-days.ts`). A day looks as it does on a page
 * (`render.ts`, `summary.ts`), and `summary-controller.ts` lays out a Summary's before this places them.
 * Where the days end, as on a phone, they are a page, which `page-steps.ts` goes through.
 */

import { type TemplateResult, html, noChange, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type * as Activation from './activation';
import { drawnScale, offRest } from './edge-fade';
import { dayKey, renderNote } from './list-columns';
import { type KnownDays, ListDays, type ListDaysHost, RUN_LOADS, type RunEdge } from './list-days';
import { type DayParts, MonthDays, READ } from './month-days';
import { gatherPage } from './months-held';
import {
  type ListDayLead,
  type ListLanes,
  acrossYears,
  laneClasses,
  listDayLead,
  renderDay,
  renderDaySeparator,
  renderLaneDay,
  renderLaneMatrix,
} from './render';
import { type SaidAbove, saidAbove, saidAgain, sayOnce } from './said-once';
import { type SummaryDays, summaryDates } from './summary';
import { stopCardGesture } from './toolbar';
import { FOCUSABLE, veil } from './veil';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import { afterPaint, inTurn } from '../utils/after-paint';
import { computedPx, ownSize } from '../utils/content-box';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import { PANEL_HEIGHT } from '../utils/events-room';
import { HEAD_MAX_SHARE } from '../utils/head-pin';
import * as Helpers from '../utils/helpers';
import { isPhone, onPhoneChange } from '../utils/media';
import * as Paging from '../utils/paging';
import { watchSizes } from '../utils/rests';

/** What the run asks of the card. */
export interface DaysRunHost extends ListDaysHost {
  /** Makes a day the start of the card's page without turning to it (`PagesController.adoptPage`). */
  adoptPage(day: Date): boolean;
  config(): Types.Config;
  dayIsOpen(): boolean;
  effectiveView(): Types.EffectiveView;
  /** Whether the filter or a visibility condition keeps all of an entry's events off the card. */
  entryHidden(entry: Types.EntityConfig): boolean;
  focusedInCard(): Element | null;
  holdsSectionsSlot(): boolean;
  inPanelView(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  /** Leaves the dates a scroll came to unsaid. */
  leaveDatesUnsaid(): void;
  loadPage(): void;
  pageRequested(): string | null;
  pageShown(): string | null;
  /** Whether that page is drawn before its own events are in. */
  pageAhead(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  /** Has the card drawn for other days of the run alone, whose days that stay are as they were. */
  requestMove(): void;
  /** Has the dates the card comes to said (`PagesController.sayDates`). */
  sayDates(): void;
  /** Takes back a page asked for that is still to come. */
  stayOnPage(): void;
  /** Whether List's days stand in columns, or will: `list-columns-controller.ts` has them then. */
  columnsStand(): boolean;
  /** Whether the card is drawn at full size, with no page behind it that waits to be scrolled. */
  drawnFullSize(): boolean;
  /** Whether the card is as tall as the screen in a panel view, with no page behind it either. */
  fillsPanel(): boolean;
  /** Has days put in the place of others slide in from the side they come from. */
  slideIn(way: -1 | 1): void;
  /** Goes home as a press on its button does. */
  turnHome(): void;
  /** Whether the card has the arrows, and with them a way back of its own. */
  wantsNavigation(): boolean;
}

/** How much is drawn and held, by how many days are in view. */
const RUN = {
  /** How many times those in view are drawn on either side of them, and how few may be left. */
  beyond: 1.5,
  spare: 0.75,
  /** How many are loaded past them, the way a reader goes and the other, and from where on let go of. */
  onward: 2,
  behind: 1,
  kept: 3,
} as const;

/** How many are taken to be in view until they were counted, and the least. */
const IN_VIEW = {
  lines: { first: 16, least: 4 },
  /** List's, about six times as tall: no more than its page draws. */
  days: { first: 5, least: 1 },
} as const;

/** How many turns back lead exactly to where each came from (`_trail`). */
const TRAIL = 60;

/** The least height the days can be scrolled in, in pixels: about one of them. */
const LEAST_PX = 24;

/** The same where the way back may take a line of it (`wayBack`), which has to leave one of them. */
const LEAST_WITH_BACK_PX = 80;

/** How far into a day of List's it is read on, in pixels, and no longer from its start. */
const READ_ON = 32;

/** What a hand scrolls with. */
const HANDS = ['wheel', 'touchmove', 'pointerdown'] as const;

/** What comes before that, and before a press on an arrow. */
const WAKES = ['pointerenter', 'pointerdown', 'wheel', 'focusin'] as const;

/** The keys that scroll what has focus. */
const SCROLL_KEYS = /^(Arrow(Up|Down)|Page(Up|Down)| )$/;

/** Set on the events area while more days come, so that a finger's scroll stays in it at its end. */
const GOES_ON = 'data-goes-on';

/** What is drawn of the run. */
interface Drawn {
  readonly known: KnownDays;
  /** The first day drawn, by its place among those known, and the one after the last. */
  readonly from: number;
  readonly until: number;
  /** The day at the top as the days are drawn: the one read, or the next that has something. */
  readonly stands: string;
}

/** Days that end with the card's height: from one on, or for `-1` those before it. */
interface Span {
  readonly day: string;
  readonly way: -1 | 1;
  /** Whether they were found to fill it. */
  readonly isFull?: boolean;
  /** The last one that they had where a turn left them, which they have again on the way back. */
  readonly upTo?: string;
  /** The day a turn came back from, before which all is to be in view. */
  readonly before?: string;
}

/** What a day is drawn from, but for what they all are drawn with. */
type DrawnFrom = readonly [
  day: Types.EventsByDay,
  before: Types.EventsByDay | undefined,
  namesMonth: boolean,
  /** Whether the card opens on it and the day before it is drawn, with the rule between. */
  isLed: boolean,
  said: SaidAbove,
];

/** What the days are drawn with. */
export interface DaysRunContext {
  readonly config: Types.Config;
  readonly language: string;
  readonly hass?: Types.Hass | null;
  readonly eventsTappable: boolean;
  readonly dayAdd?: Activation.DayAddButtons;
  readonly headingMonth?: Date;
  /** The lanes List draws beside one another, if any. */
  readonly lanes?: ListLanes;
  /** What a Summary has beside its events; none for List. */
  readonly summary?: SummaryDays;
  readonly weather?: Types.WeatherForecasts;
  readonly failed: (ids: ReadonlyArray<string>) => { names: string; retry: () => void };
  /** Whether nothing but which days are drawn has changed since they last were. */
  readonly onlyMoved: boolean;
}

/**
 * Where a reader asked to go that the days known don't reach yet: so many turns on or back, or an end of
 * the month of a day, or of the one beside it.
 */
type Way =
  | { readonly turns: number }
  | {
      readonly monthEnd: -1 | 1;
      /** The day it is asked from, `YYYY-MM-DD`; none for the first of a page still to come. */
      readonly from?: string;
    };

/** That, with the page asked for then: it counts from there, and another page asked for since ends it. */
type Wish = Way & { readonly page: string | null };

const keyOf = (day: Date): string => getLocalDateKey(day);

/** How far down in a box something in it is laid out. */
const offsetIn = (each: Element, box: Element): number => {
  const [one, other] = [each, box].map((element) => element.getBoundingClientRect().top);
  return (one - other) / drawnScale(box as HTMLElement) + box.scrollTop;
};

/** The last day of a month, `YYYY-MM`. */
const lastOf = (month: string): Date => {
  const next = keyOf(addDays(Paging.pageStart(`${month}-01`), 31)).slice(0, 7);
  return addDays(Paging.pageStart(`${next}-01`), -1);
};

/** One card's List or Summary where it scrolls on. */
export class DaysRun {
  private readonly _days: ListDays;
  private readonly _list = new MonthDays({
    root: () => this._host.renderRoot(),
    parts: this._partsOf(),
    read: (day) => this._readDay(day),
    before: (day, count) => this._daysBefore(day, count),
    settled: (arrived, into) => this._settled(arrived, into),
    resized: () => this._host.requestUpdate(),
  });

  constructor(private readonly _host: DaysRunHost) {
    this._days = new ListDays({ ..._host, requestUpdate: () => _host.requestMove() });
  }

  /** The day being read, `YYYY-MM-DD`, which may have nothing on it, and the one ‹ › or Today go to. */
  private _read = '';
  private _going: string | null = null;
  /** Where the card put the reader last, by identity, and whether a scroll has read a day since. */
  private _put: object = {};
  private _byHand = false;
  /** How far into its day that is. */
  private _into = 0;
  /**
   * Where the days that end with the card's height begin, or for `-1` the day they end before, until how
   * many fill it is known; and how many that are. Those come back to go up to the day they went to at least.
   */
  private _span: Span | null = null;
  private _fits = 0;
  /** How large the card was then. */
  private _fullAt = '';
  /** Which way more days are needed to fill it than are known. */
  private _lacks: -1 | 0 | 1 = 0;
  private _moved = false;
  private _onward: -1 | 1 = 1;
  /** What waits for its days: one thing at most, the last one asked for (`_goes`). */
  private _wish: Wish | null = null;
  /** The days in view as they last came to rest. */
  private _seen: Paging.PageRange | null = null;
  /** The same up to the last one of which something can be read. */
  private _readable: Paging.PageRange | null = null;
  /** The card's page as last followed, undefined before any, and the day it opened on then. */
  private _page: string | null | undefined;
  private _home = '';

  private _drawn: Drawn | null = null;
  /** What each day drawn was drawn from, by its date. */
  private _parts: ReadonlyMap<string, DrawnFrom> = new Map();
  /** The first day drawn and the last, by their dates, and how many are in view. */
  private _edges: readonly [string, string] | null = null;
  private _view = 0;
  private _viewOf?: typeof IN_VIEW.lines | typeof IN_VIEW.days;
  /** How many more than those beside them are drawn before and after, where the next ones are lower. */
  private _more = [0, 0];
  /** Whether anybody came to the card: no day is asked for before that none in view needs. */
  private _isAwake = false;
  /** Whether more than those in view are drawn by now. */
  private _wide = false;
  private _widens: (() => void) | null = null;
  /** The dates in view as the heading was last drawn with them. */
  private _said = '';
  /** Whether the days are drawn anew, so that what was read in another layout may still be brought here. */
  private _fresh = true;
  private _area: HTMLElement | null = null;
  /** What had focus among the days as they were about to be drawn. */
  private _focused: Element | null = null;
  /** The configuration whose height turned out to be none, and what hears that there is one. */
  private _boundless: Types.Config | null = null;
  private _hears: ResizeObserver | null = null;
  /** The days Tab goes through while it is among them, by their dates. */
  private _tabs: ReadonlySet<string> | null = null;
  /** The rows of a day partly in view that aren't, as `rowsOf` names them, and those kept from Tab for it. */
  private _out: ReadonlySet<string> = new Set();
  private _cut: Element[] = [];
  /** A reader scrolls, and those days are to be the ones then in view: until focus next moves on at rest. */
  private _follows = false;

  /** Where the days stand. */
  private _partsOf(): DayParts {
    const areLines = (): boolean => this._areLines;
    return {
      box: '.content-container',
      days: ':scope > .days-run > [data-day]',
      above: ':scope > .days-run-room',
      top: ':scope > :is(.week-row-table, .month-separator-labeled, .day-table, .lane-day)',
      name: 32,
      over: () => this._headsPx,
      get bySteps() {
        return areLines();
      },
    };
  }

  //---------------------------------------------------------------------------
  // WHETHER IT RUNS
  //---------------------------------------------------------------------------

  /** Whether the days are a Summary's, of a line or two each. */
  private get _areLines(): boolean {
    return ViewConfig.summaryLines(this._host.config()) !== undefined;
  }

  /**
   * Whether the days scroll on: in a height the card is given, unless its limits count from a page's first
   * day. On a phone they end with that height (`_ends`).
   */
  get runs(): boolean {
    const host = this._host;
    const config = host.config();
    return (
      host.effectiveView() === 'list' &&
      !host.dayIsOpen() &&
      ViewConfig.scrollsOn(config, 'list') &&
      (host.holdsSectionsSlot() || this._isSized(config) || this._hasScreen) &&
      (this._areLines || !host.columnsStand()) &&
      !this._isLimited(config) &&
      this._boundless !== config
    );
  }

  /**
   * Whether the days end once they fill the card, and no sooner than `days_to_show`: on a phone, where a
   * list without an end would keep every finger from the dashboard around it. Not at full size or in a
   * panel the card fills, which have none around them.
   */
  private get _ends(): boolean {
    return isPhone() && !this._host.drawnFullSize() && !this._host.fillsPanel();
  }

  /**
   * Whether the days are counted from a page's first. A compact limit on the days is, however many a page
   * has, until the card is expanded.
   */
  private _isLimited(config: Types.Config): boolean {
    const host = this._host;
    const list = ViewConfig.resolveEffectiveConfig(config, 'list');
    const isOut = (entry: Types.EntityConfig) => host.entryHidden(entry);
    return host.isExpanded()
      ? ViewConfig.listCountsFromPage(list, isOut, true)
      : ViewConfig.listKeepsPages(list, isOut);
  }

  /** Whether a dashboard's panel gives it the screen, which a List there takes only if its author says so. */
  private get _hasScreen(): boolean {
    return this._areLines && this._host.inPanelView();
  }

  /** Whether the card's author gave it or its events area a height. */
  private _isSized(config: Types.Config): boolean {
    return (
      ViewConfig.resolveCardSize(config, 'list').height !== 'auto' ||
      ViewConfig.resolveEffectiveConfig(config, 'list').height !== 'auto'
    );
  }

  /** The card's height in a dashboard's panel where its author wrote none: the screen's. */
  get ownHeight(): string | undefined {
    const host = this._host;
    const isOwn = host.inPanelView() && !host.holdsSectionsSlot() && !this._isSized(host.config());
    return isOwn && this.runs ? PANEL_HEIGHT : undefined;
  }

  //---------------------------------------------------------------------------
  // WHERE THE READER IS
  //---------------------------------------------------------------------------

  /** The first day known from a date on, by its place among them, or how many there are. */
  private _indexOf(date: string): number {
    const days = this._drawn?.known.days ?? [];
    const at = days.findIndex((day) => dayKey(day) >= date);
    return at < 0 ? days.length : at;
  }

  private get _dayRead(): string {
    return this._going ?? this._read;
  }

  /** Whether the card stands where it opens: a day may be read on without leaving it. */
  get atStart(): boolean {
    const isDay = this._indexOf(this._dayRead) === this._indexOf(this._home);
    // A scroll that comes to rest leaves none of a Summary's days that fits.
    const isLine = this._areLines && !this._list.isTall;
    const isDayTop = this._going !== null || isLine || !this._area;
    return isDay && (isDayTop || this._list.into < READ_ON);
  }

  /** The day a switch to another view carries, or null on the first. */
  scrolledDay(): Date | null {
    return this.atStart ? null : Paging.pageStart(this._dayRead);
  }

  /** The days in view, first to last, or null before any are. */
  get daysInView(): Paging.PageRange | null {
    return this._rangeTo(this._area && this._list.lastInView);
  }

  private _rangeTo(last: string | null): Paging.PageRange | null {
    if (!last) return null;
    // Where the card opens may have nothing, and the first day drawn is a later one.
    const start = Paging.pageStart(this._going ?? this._drawn!.stands);
    return { start, days: Math.max(1, getCalendarDayDiff(start, Paging.pageStart(last)) + 1) };
  }

  /** Reads where a scroll left the days that the browser is still to tell of. */
  readNow(): void {
    if (this._area) this._list.hearNow();
  }

  /** The calendars that failed for some of the days in view, as those last came to rest. */
  get failedInView(): ReadonlyArray<string> {
    return this._drawn && this._readable ? this._days.failedIn(this._readable) : [];
  }

  /** Whether some of those days are asked for again, or still. */
  get awaitsInView(): boolean {
    return this._readable !== null && this._days.awaits(this._readable);
  }

  /** Whether an event's calendar failed for the days it was loaded with, or undefined where none here was. */
  hasFailed(event: Types.CalendarEventData): boolean | undefined {
    return this._drawn ? this._days.hasFailed(event) : undefined;
  }

  /** The days drawn. */
  get daysDrawn(): Types.EventsByDay[] | undefined {
    if (!this._drawn) return undefined;
    const { known, from, until } = this._drawn;
    return known.days.slice(from, until);
  }

  /** Whether the days drawn have lanes, whose names stay over them. */
  hasLanes = false;

  /** Every event the days known were made of. */
  get eventsHeld(): Types.CalendarEventData[] | undefined {
    return this._drawn ? this._days.heldEvents : undefined;
  }

  /** The same while they are still being listed. */
  get eventsKnown(): Types.CalendarEventData[] {
    return this._days.heldEvents ?? [];
  }

  /** The days that list what began before them, as a page's first does. */
  get starts(): ReadonlySet<string> {
    return new Set([this._home, this._days.from ?? this._home]);
  }

  /** The events a day was loaded with, where the card's page doesn't hold it. */
  eventsOn(day: Date): Types.CalendarEventData[] | undefined {
    const events = this._drawn && this._days.eventsOn(day);
    return events ? this._host.shownOf([...events]) : undefined;
  }

  /** A scroll came to a day at the top. */
  private _readDay(day: string): boolean {
    this._byHand = true;
    // Read on the way to where the card itself goes, else by a hand, which goes before all that waits, a
    // page still to come among it.
    if (this._going === null) {
      this._wish = null;
      this._trail = [];
      this._host.stayOnPage();
    }
    const { stands } = this._drawn ?? {};
    if (!stands || day === stands) return false;
    this._onward = day < stands ? -1 : 1;
    const month = this._read.slice(0, 7);
    this._read = day;
    this._drawn = { ...this._drawn!, stands: day };
    this._moved = true;
    if (this._area) this._say(this._area);
    // On the way to a day the heading names that one already, whichever months lie between.
    const isOther = this._going === null && day.slice(0, 7) !== month;
    if (isOther || !this._isEnough(this._indexOf(day))) this._host.requestMove();
    return true;
  }

  private _daysBefore(day: string, count: number): { day: string; count: number } {
    if (this._ends) return { day, count: 0 };
    const at = this._indexOf(day);
    const to = Math.max(0, at - count);
    const { days } = this._drawn!.known;
    return { day: days[to] ? dayKey(days[to]) : day, count: at - to };
  }

  /**
   * A scroll came to rest.
   *
   * @param arrived - Whether where the card was going
   * @param into - How far into the day it was going to that was
   */
  private _settled(arrived: boolean, into: number): void {
    const going = this._going;
    this._going = null;
    const isHeld = this._area?.contains(this._host.focusedInCard()) === true;
    if (going !== null && !arrived && !isHeld) {
      // Stopped by no hand (`_hand`), as where the card got another width on the way: put there at once.
      this._read = going;
      this._put = {};
      this._into = into;
      this._byHand = false;
    }
    if (going === null) this._host.leaveDatesUnsaid();
    // Before the draw asked for here, which then draws the page with it. A turn that waits goes first.
    if (this._wide && this._wish === null && !this._host.isInitialLoad()) this._follow();
    // That draw's heading says the days in view now, and needs none after it.
    this._noteDates();
    this._host.requestUpdate();
  }

  /** A hand takes over from a scroll of the card's own, which is then nowhere to go any more. */
  private readonly _hand = (ev: Event): void => {
    if (ev.type === 'pointerdown' && ev.target !== this._area) return;
    if (this._widens) this._widen();
    this._follows = true;
    if (this._going === null) return;
    this._goes(null);
    this._list.halt(ev);
  };

  /**
   * The one place that says where the card goes next. What was asked for last goes before all that was
   * asked for earlier; days that come, a size that changes and a redraw ask for nothing, and leave the
   * day being read where it is (`month-days.ts`).
   *
   * @param going - The day it is on its way to, `YYYY-MM-DD`, or null
   * @param way - What waits for its days after that
   */
  private _goes(going: string | null, way: Way | null = null): void {
    this._going = going;
    this._wish = way && { ...way, page: this._host.pageRequested() };
  }

  /** What waits, unless another page was asked for since. */
  private get _due(): Wish | null {
    return this._wish?.page === this._host.pageRequested() ? this._wish : null;
  }

  /** Whether the page asked for is still to come, which all that is asked for meanwhile counts from. */
  private get _awaitsPage(): boolean {
    return this._host.pageShown() !== this._host.pageRequested();
  }

  /** Puts a day at the top, everything filled anew around it, with what waits for its days there. */
  private _startAt(day: string, wish: Wish | null = null): void {
    this._days.startAt(day);
    this._read = day;
    this._going = null;
    this._wish = wish;
    this._put = {};
    this._into = 0;
    this._byHand = this._moved = false;
    this._onward = 1;
    this._edges = this._span = null;
    this._turning = false;
    this._trail = [];
  }

  //---------------------------------------------------------------------------
  // WHAT IS DRAWN
  //---------------------------------------------------------------------------

  /**
   * From a day to the one the card is on its way to, by their places: a turn leaves the list where it was
   * until it is over, and the next one goes on from where it leads.
   */
  private _wayFrom(at: number): readonly [from: number, to: number] {
    const going = this._going === null ? at : this._indexOf(this._going);
    return [Math.min(at, going), Math.max(at, going)];
  }

  /** Whether enough days are drawn around one, and around the one the card is on its way to. */
  private _isEnough(day: number): boolean {
    if (!this._drawn) return false;
    if (this._ends) return true;
    const [at, to] = this._wayFrom(day);
    const { known, from, until } = this._drawn;
    // A turn that waits takes a whole view more.
    const least = this._due ? RUN.beyond : RUN.spare;
    const spare = this._wide ? least * this._view : 0;
    const after = known.days.length - (to + this._view);
    return at - from >= Math.min(spare, at) && until - (to + this._view) >= Math.min(spare, after);
  }

  /** Works out what to draw, by the card's page and the days known. */
  private _look(): Drawn {
    const host = this._host;
    const page = host.pageShown();
    const home = keyOf(host.homeWindowStart(new Date()));
    const turned = page === host.pageRequested() && page !== this._page;
    // Midnight takes a card along that stands at its start, and moves no other.
    const passed = page === null && home !== this._home && this._home !== '' && this.atStart;
    this._home = home;
    const first = page ?? home;
    if (this._page === undefined || passed || (turned && this._dayRead !== first)) {
      this._startAt(first, this._due);
      this._fresh = true;
    }
    if (turned || this._page === undefined) this._page = page;

    const known = this._days.daysAround(this._read);
    const { days } = known;
    this._drawn = { known, from: 0, until: 0, stands: this._read };
    if (this._ends) return this._lookIn(known);
    this._span = null;
    this._list.closes = false;
    const at = this._indexOf(this._read);
    const edges = this._edges?.map((date) => this._indexOf(date));
    if (edges) this._drawn = { ...this._drawn, from: edges[0], until: edges[1] + 1 };
    if (!edges || edges[1] >= days.length || !this._isEnough(at)) {
      if (edges) this._more = [0, 0];
      const beyond = this._wide ? Math.ceil(RUN.beyond * this._view) : 0;
      const [before, after] = this._more;
      const [start, to] = this._wayFrom(at);
      this._drawn = {
        ...this._drawn,
        from: Math.max(0, start - beyond - before),
        until: Math.min(days.length, to + this._view + Math.max(1, beyond) + after),
      };
    }
    const { from, until } = this._drawn;
    this._edges = until > from ? [dayKey(days[from]), dayKey(days[until - 1])] : null;
    this._drawn = { ...this._drawn, stands: at < days.length ? dayKey(days[at]) : this._read };
    this._list.begins = from === 0 && known.before.edge !== 'more';
    return this._drawn;
  }

  /** The same where the days end with the card's height. */
  private _lookIn(known: KnownDays): Drawn {
    const { days } = known;
    const { day, way, upTo } = (this._span ??= { day: this._read, way: 1 });
    const count = this._host.daysConfig().days_to_show;
    const fits = this._fits || this._viewOf!.first;
    const at = this._indexOf(day);
    // As many dates as a page has at least, whatever is on them.
    const page = this._indexOf(keyOf(addDays(Paging.pageStart(day), count)));
    const least = Math.max(page, upTo ? this._indexOf(upTo) + 1 : 0);
    const [from, until] =
      way > 0
        ? [at, Math.min(days.length, Math.max(least, at + fits))]
        : [Math.max(0, at - fits), at];
    // How many it takes is only a guess before any are laid out, and nothing is asked for on one.
    const isShort = this._fits > 0 && (way > 0 ? at + fits > days.length : at - fits < 0);
    this._lacks = isShort && (way > 0 ? known.after : known.before).edge === 'more' ? way : 0;
    if (way < 0 && days[from]) this._read = dayKey(days[from]);
    const stands = this._indexOf(this._read);
    this._edges = until > from ? [dayKey(days[from]), dayKey(days[until - 1])] : null;
    this._drawn = { known, from, until, stands: days[stands] ? dayKey(days[stands]) : this._read };
    this._list.begins = this._list.closes = true;
    return this._drawn;
  }

  /**
   * Has as many days drawn as fill the card, once those drawn are laid out. From then on no fewer: where the
   * way back takes a line of the card, the last of them would go from under a reader. Only where nobody went
   * anywhere yet do they get fewer, as a calendar that answers later makes them taller. A card of another
   * size, as on a phone that was turned, is filled anew, from the day being read.
   */
  private _fillUp(area: HTMLElement): void {
    // Let go since they were drawn, as the timed return does: the next draw begins another.
    if (!this._span) return;
    const { way, isFull } = this._span;
    const { known, from, until } = this._drawn!;
    const { days } = known;
    const fills = this._list.fills(way);
    if (fills === null) return;
    const { offsetWidth, offsetHeight } = area.closest<HTMLElement>('ha-card') ?? area;
    const size = `${offsetWidth} ${offsetHeight}`;
    const isOther = isFull && size !== this._fullAt;
    if (isOther) {
      this._trail = [];
      if (this._span.upTo) this._host.requestMove();
      this._span = { ...this._span, upTo: undefined };
    }
    this._fullAt = size;
    const were = this._fits || this._viewOf!.first;
    const isFirst = this._fits === 0;
    const isUntouched = !this._moved && this.atStart && !this._list.isDown;
    const fits = isFull && !isOther && !isUntouched ? Math.max(were, fills) : fills;
    this._fits = fits;
    const isMore = way > 0 ? until < days.length : from > 0;
    const isShort = way > 0 ? from + fits > days.length : until - fits < 0;
    const asks = isFirst && isShort && (way > 0 ? known.after : known.before).edge === 'more';
    if (asks || (fits !== were && (isMore || fits < were))) this._host.requestMove();
    else if (this._lacks === 0 && from < until) {
      if (way < 0) return this._standBack();
      const { before } = this._span;
      if (before && (this._indexOf(before) > until || !this._list.reaches(before))) {
        // Something came in between since, so that the way back leads over it by the days there are.
        this._trail = [];
        this._startSpan({ day: before, way: -1 }, this._read);
        this._host.requestMove();
        return;
      }
      this._turning = false;
      // By the day asked for, which may have nothing on it yet.
      this._span = { ...this._span, isFull: true, before: undefined };
    }
  }

  /**
   * Has the days that were turned back to begin with the first one from which all are wholly in view, up to
   * the last, and as many follow as fill the card. Where that last one is taller than it, its end is in view.
   */
  private _standBack(): void {
    const { known, from, until } = this._drawn!;
    const foot = this._list.foot!;
    const start = Math.max(from, until - foot.whole);
    this._read = dayKey(known.days[start]);
    this._into = foot.whole > 1 ? 0 : foot.into;
    this._put = {};
    this._fits = until - start;
    this._span = { day: this._read, way: 1, isFull: true };
    this._host.requestMove();
  }

  /**
   * The days around the one being read, with what lies past them at either end.
   *
   * @param ring - Rings what a search picked among the days
   * @param context - What they are drawn with
   * @returns The days
   */
  draw(
    ring: (days: Types.EventsByDay[]) => Types.EventsByDay[],
    context: DaysRunContext,
  ): TemplateResult {
    const { config, language, headingMonth } = context;
    const areLines = this._areLines;
    const inView = areLines ? IN_VIEW.lines : IN_VIEW.days;
    if (this._viewOf !== inView) {
      // List in the Summary's place, or the other way around, is another list on the same day.
      this.rest();
      this._view = inView.first;
    }
    this._viewOf = inView;
    if (this._area && this._drawn && this._seen === null && this._area.clientHeight > 0) {
      // As it was first drawn, the card's own box had no height yet: with the dates in view known now, the
      // heading says them in this draw, and needs none of its own.
      this._stand();
      this._noteDates();
    }
    if (this._area) this._list.beforeDraw();
    const held = this._host.focusedInCard();
    // The way back goes once it was pressed, as does what a day holds with the day.
    const isOurs = this._area?.contains(held) || held?.closest('.days-run-back');
    this._focused = isOurs ? held : null;
    const { known, from, until, stands } = this._look();
    // Seen where a scroll goes faster than the days above are drawn.
    const loading = Localize.getTranslations(language).loading;
    const days = [...known.days];
    const isBare = days.length === 0 || this._indexOf(this._read) === days.length;
    const start = this._indexOf(this._home);
    const dates = areLines ? summaryDates(days, config, language, headingMonth, start) : undefined;
    const drawn = ring(days.slice(from, until));
    const note = (edge: RunEdge, day: Date, earlier: boolean) =>
      renderNote({ ...edge, day }, earlier, context);
    // With no day at all one says it for both, and that a calendar failed before anything else.
    const after = days.length === 0 && known.before.edge === 'failed' ? known.before : known.after;
    // Where they end with the card, more may come after though nothing waits for it.
    const isLast = known.after.edge !== 'more' || this._lacks > 0;
    const { lanes } = context;
    // Held by something else, each is drawn in there first.
    if (this.hasLanes !== (lanes !== undefined)) this._parts = new Map();
    this.hasLanes = lanes !== undefined;
    const parts = new Map<string, DrawnFrom>();
    const shown = drawn.map((day, index) => {
      const at = from + index;
      // Days that end with the card begin as a page does.
      const isFirst = this._ends && index === 0;
      const before = isFirst ? undefined : days[at - 1];
      const isStart = isFirst || at === start;
      const isLed = at === start && index > 0;
      const page = this._ends ? from : null;
      const said = isLed
        ? saidAbove(days, at, (each) => each >= from, page, config, context.hass)
        : '';
      const of: DrawnFrom = [day, before, dates?.[at].namesMonth === true, isLed, said];
      const was = context.onlyMoved && this._parts.get(dayKey(day));
      parts.set(dayKey(day), of);
      if (was && was.every((each, nth) => each === of[nth])) return noChange;
      return renderPart(of, isStart, dates?.[at], context);
    });
    this._parts = parts;
    const all = html`
      <div class="days-run-room" aria-hidden="true"><div>${loading}</div></div>
      ${from === 0 && days.length > 0 && !this._ends ? note(known.before, known.first, true) : nothing}
      ${repeat(drawn, dayKey, (_day, index) => shown[index])}
      ${
        until < days.length || (this._ends && days.length > 0 && !isLast)
          ? nothing
          : html`<div class="days-run-end" data-day=${isBare ? stands : nothing}>
              ${note(after, addDays(known.end, -1), false)}
            </div>`
      }
    `;
    return lanes
      ? renderLaneMatrix(all, lanes, config, 'days-run')
      : html`<div class="days-run">${all}</div>`;
  }

  /**
   * The way back to where the card opens, on one without a toolbar's, once somebody went from there. It has
   * a line of its own under the days, as whatever it stood over there may be pressed.
   */
  wayBack(language: string): TemplateResult | typeof nothing {
    const host = this._host;
    if (!this._drawn || host.wantsNavigation() || host.isBeingEdited() || this.atStart)
      return nothing;
    const now = new Date();
    const home = { start: host.homeWindowStart(now), days: host.daysConfig().days_to_show };
    return html`<div class="days-run-back">
      <button
        class="month-return"
        type="button"
        @pointerdown=${stopCardGesture}
        @click=${(ev: Event) => {
          stopCardGesture(ev);
          host.turnHome();
        }}
      >
        <span aria-hidden="true">${this._dayRead >= this._home ? '\u2191' : '\u2193'}</span>
        ${Paging.homeButtonName(home, language, now)}
      </button>
    </div>`;
  }

  //---------------------------------------------------------------------------
  // AFTER EVERY UPDATE
  //---------------------------------------------------------------------------

  /** Puts the days where they stand, once each is laid out, and holds those around them. */
  sync(): void {
    const host = this._host;
    const area = host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!this._drawn) return;
    if (!area?.querySelector(':scope > .days-run')) {
      // Something else is said in the days' place, as that every calendar is hidden.
      this.rest();
      return;
    }
    if (area.clientWidth > 0 && area.clientHeight < this._least) {
      // The same whether or not the way back stands there now, or the days would come and go with it.
      const back = area.parentElement!.querySelector<HTMLElement>('.days-run-back');
      if (area.clientHeight + (back?.offsetHeight ?? 0) < this._least) {
        this._refuse(area);
        return;
      }
    }
    this._bind(area);
    this._fresh = false;
    if (this.hasLanes) noteRules(area);
    this._stand();
    // On a dashboard's hidden tab nothing is in view, and all that follows goes by what is. Shown again, the
    // card is drawn anew (`MonthDays._observe`), and the heading once more: that draw may give the toolbar
    // other rows and the days another height than it named them by.
    if (this._list.isHidden) {
      this._said = '';
      return;
    }
    this._say(area);
    // Under a scroll no fewer, so that a day that comes in doesn't draw them all anew.
    const { holds, scrolls } = this._list;
    this._view = Math.max(scrolls ? this._view : this._viewOf!.least, holds);
    if (this._ends) this._fillUp(area);
    else if (!this._isEnough(this._indexOf(this._read)) || this._isShort()) host.requestMove();
    this._keepFocus(area);
    if (!this._wide) this._widens ??= inTurn(afterPaint, host.onceIn)(() => this._widen());
    this._headDates();
    // What is in view is painted before anything beside it is asked for, but for what is to be in view.
    const isFull =
      this._lacks === 0 &&
      (this._ends || this._indexOf(this._read) + this._view <= this._drawn.known.days.length);
    if ((!this._wide && isFull) || host.isInitialLoad()) return;
    this._pay();
    this._ask();
    this._follow();
  }

  /** Holds the days around the one read, and at rest makes it the start of the card's page. */
  private _follow(): void {
    const host = this._host;
    const page = this._settles() ? Paging.pageStart(this._read) : null;
    if (this._days.hold(this._read, this._onward, page)) host.requestUpdate();
    const due = this._due;
    if (page && host.adoptPage(page)) {
      this._page = host.pageShown();
      // Other days lie around that page: what is at hand of them is drawn with it, not after it.
      if (this._days.hold(this._read, this._onward, null)) host.requestUpdate();
    }
    // A page that follows the reader is no other place to go.
    if (due) this._goes(this._going, due);
  }

  /**
   * Whether the days drawn end too close by though there are more, as those after a long one are many to a
   * screen; more of them are drawn then.
   */
  private _isShort(): boolean {
    if (!this._wide) return false;
    const { known, from, until } = this._drawn!;
    const [above, below] = this._list.beyond;
    const least = this._due ? RUN.beyond : RUN.spare;
    const short = [from > 0 && above < least, until < known.days.length && below < least];
    if (!short.includes(true)) return false;
    this._more = this._more.map((count, side) => count + (short[side] ? this._view + 2 : 0));
    this._edges = null;
    return true;
  }

  /** Puts the days drawn where they stand. */
  private _stand(): void {
    const { stands } = this._drawn!;
    this._list.sync(this._byHand ? READ : null, this._put, stands, false, this._into);
    this._list.even();
  }

  /** The least height the days need to scroll in, under the names of their lanes where those stay (`headPin`). */
  private get _least(): number {
    const least = this._host.wantsNavigation() ? LEAST_PX : LEAST_WITH_BACK_PX;
    return Math.max(least + this._headsPx, this._headsPx / HEAD_MAX_SHARE);
  }

  /** How high the names of the lanes are that stay over the days, with the room under them. */
  private get _headsPx(): number {
    const heads = this._host
      .renderRoot()
      .querySelector<HTMLElement>('.content-container > .days-run > .lane-heads');
    if (!heads) return 0;
    // In whole pixels, as the days' places are told.
    return Math.round(ownSize(heads).height + computedPx(getComputedStyle(heads).marginBottom));
  }

  /**
   * Keeps pages for a height that is one of nothing, as a percentage in a card that grows, or too low for
   * the days and the way back, until the card is another size and has room for them, which is tried without
   * drawing any.
   */
  private _refuse(area: HTMLElement): void {
    const host = this._host;
    const config = (this._boundless = host.config());
    host.requestUpdate();
    const card = area.closest<HTMLElement>('ha-card');
    this._hears?.disconnect();
    if (!card || typeof ResizeObserver === 'undefined') return;
    const listens = new AbortController();
    const hears = (this._hears = watchSizes(() => look()));
    const isPanels = host.inPanelView() && !host.holdsSectionsSlot() && !this._isSized(config);
    const look = () => {
      if (this._area) return;
      const { className, style } = card;
      const { height } = style;
      let room: number;
      if (isPanels) {
        // Pages are as tall as their days there, so what the panel leaves is worked out.
        const taken = card.offsetHeight - area.offsetHeight;
        style.height = PANEL_HEIGHT;
        room = card.offsetHeight - taken;
        style.height = height;
      } else {
        card.classList.add('days-run-on');
        room = area.clientHeight;
        card.className = className;
      }
      if (room < this._least && this._boundless === config && card.isConnected) return;
      this._boundless = null;
      hears.disconnect();
      listens.abort();
      host.requestUpdate();
    };
    window.addEventListener('resize', look, { signal: listens.signal });
    this._hears.observe(card);
  }

  private _bind(area: HTMLElement | null): void {
    if (area === this._area) return;
    this._area?.removeEventListener('scroll', this._list.scrolled);
    this._area?.removeEventListener('focusin', this._came);
    this._area?.removeEventListener('focusout', this._left);
    for (const type of HANDS) this._area?.removeEventListener(type, this._hand);
    if (this._area) offRest.delete(this._area);
    this._area?.removeAttribute(GOES_ON);
    this._area = area;
    if (area) offRest.set(area, () => this._list.offRest);
    for (const type of WAKES) this._card?.removeEventListener(type, this._wake);
    this._card = this._isAwake ? null : (area?.closest('ha-card') ?? null);
    for (const type of WAKES) this._card?.addEventListener(type, this._wake, { passive: true });
    area?.addEventListener('scroll', this._list.scrolled, { passive: true });
    area?.addEventListener('focusin', this._came);
    area?.addEventListener('focusout', this._left);
    for (const type of HANDS) area?.addEventListener(type, this._hand, { passive: true });
  }

  /** Has those beside the days in view drawn as well. */
  private _widen(): void {
    this._widens?.();
    this._widens = null;
    this._wide = true;
    this._host.requestMove();
  }

  /** Somebody is about to go somewhere, so the days around those in view are asked for. */
  private readonly _wake = (): void => {
    if (this._isAwake) return;
    this._isAwake = true;
    for (const type of WAKES) this._card?.removeEventListener(type, this._wake);
    this._card = null;
    this._widen();
  };

  /** What hears of them, while nobody has come yet. */
  private _card: Element | null = null;

  /** The browser scrolls to what takes focus, which is no reader's scroll. */
  private readonly _came = (): void => {
    if (!this._list.scrolls) this._follows = false;
  };

  /** Focus went on past the days, which it comes back to where they are in view. */
  private readonly _left = (ev: FocusEvent): void => {
    if (!this._area || this._area.contains(ev.relatedTarget as Node | null)) return;
    this._tabs = null;
    this._say(this._area, null);
  };

  /**
   * Keeps Tab and a screen reader to the days in view, the rule between two of them with them, and a
   * finger's scroll in the card where more come. Of a day of List's partly in view it is the rows that
   * are. While focus is on one of them, Tab goes through those that were in view as it came, or as a reader
   * last scrolled: each it brings into view itself would bring the next, and it would never get past them.
   */
  private _say(area: HTMLElement, focused = this._host.focusedInCard()): void {
    if (!this._list.scrolls) {
      const days = this._list.daysSeen();
      const over = this._headsPx;
      const isHeld = days.some(([day, isIn]) => isIn && day.contains(focused));
      if (!isHeld || !this._tabs || this._follows) {
        const seen = days.flatMap(([day, isIn]) => (isIn ? [day] : []));
        this._tabs = new Set(seen.map(({ dataset }) => dataset.day!));
        const read = days.flatMap(([day, isIn]) => (isIn || day.contains(focused) ? [day] : []));
        const cut = read.filter((day) => !this._areLines && inView(day, area, over) !== 'whole');
        const rows = cut.flatMap(rowsOf).filter(([, row]) => !inView(row, area, over));
        this._out = new Set(rows.map(([name]) => name));
      }
      for (const row of this._cut) veil(row, true);
      for (const [day] of days)
        veil(day, this._tabs.has(day.dataset.day!) || day.contains(focused));
      this._cut =
        this._out.size === 0
          ? []
          : days
              .flatMap(([day]) => rowsOf(day))
              .flatMap(([name, row]) =>
                this._out.has(name) && !row.contains(focused) ? [row] : [],
              );
      for (const row of this._cut) veil(row, false);
      // The one rule outside the days (`ledRule`).
      const rule = area.querySelector<HTMLElement>(
        ':scope > .days-run > :is(.month-separator, .week-separator, .week-row-table, .separator)',
      );
      if (rule) {
        const top = rule.offsetTop - area.scrollTop;
        veil(rule, top + rule.offsetHeight > 1 && top < area.clientHeight - 1);
      }
    }
    const led = area.querySelector(':scope > .days-run > [data-again]');
    if (led) sayOnce(led, this._indexOf(this._drawn!.stands) < this._indexOf(this._home));
    const { before, after } = this._drawn!.known;
    const isMore = (area.scrollTop <= 1 ? before : after).edge === 'more';
    area.toggleAttribute(GOES_ON, isMore && !this._ends);
  }

  /**
   * Has the heading drawn again at rest where it was drawn with other dates than are in view. While the
   * days scroll, a new month draws it (`_readDay`).
   */
  private _headDates(): void {
    if (!this._list.scrolls && this._noteDates()) this._host.requestUpdate();
  }

  /** Notes the days in view, and says whether they are others than the heading was drawn with. */
  private _noteDates(): boolean {
    const range = this.daysInView;
    this._seen = range;
    this._readable = this._rangeTo(this._area && this._list.lastReadable);
    const failed = this.failedInView.join();
    const said = range ? `${keyOf(range.start)} ${range.days} ${failed}` : '';
    if (said === this._said) return false;
    this._said = said;
    return true;
  }

  /** What had focus and left the page, with its day or as the way back, hands it to the days themselves. */
  private _keepFocus(area: HTMLElement): void {
    const focused = this._focused;
    this._focused = null;
    if (!focused || focused.isConnected || this._host.focusedInCard()) return;
    area.focus({ preventScroll: true });
  }

  /** Whether the days rest on another one than the card's page starts with. */
  private _settles(): boolean {
    const page = this._host.pageShown();
    const rests =
      !this._list.scrolls && this._going === null && page === this._host.pageRequested();
    return rests && this._read !== (page ?? this._home);
  }

  /** Asks for more days where too few are left on either side of those in view. */
  private _ask(): void {
    const { known } = this._drawn!;
    const { days, first, end } = known;
    const at = this._indexOf(this._read);
    const [back, on] = this._wayFrom(at);
    const read = Paging.pageStart(this._read);
    const perDay = days.length / Math.max(1, getCalendarDayDiff(first, end)) / this._view;
    // Those after a long one of List's may be many to a screen.
    const view = Math.max(this._view, IN_VIEW.days.first);
    for (const direction of [this._onward, this._onward > 0 ? -1 : 1] as const) {
      const hurries = this._moved && direction === this._onward;
      const screens = hurries ? RUN.onward : RUN.behind;
      const left = direction > 0 ? days.length - on - this._view : back;
      const past = direction > 0 ? getCalendarDayDiff(read, end) : getCalendarDayDiff(first, read);
      // On a quiet calendar a screen may be years, of which one is far enough ahead, unless what was asked
      // for lies there.
      const isWished = this._wishes === direction && !this._awaitsPage;
      const isFar = past > RUN_LOADS.quiet && !isWished;
      const isLacking = this._ends && this._lacks === direction;
      const isShort = isLacking || (isWished && 'monthEnd' in this._wish!);
      const isAsked = this._isAwake || this._moved || isLacking;
      if (!isAsked && (left >= 0 || this._ends)) continue;
      if (isShort || left < 0 || (left < screens * view && !isFar)) {
        this._days.extend(direction, perDay, hurries);
      }
    }
    if (this._list.scrolls) return;
    const kept = Math.ceil(RUN.kept * this._view);
    const farthest = (to: number, limit: Date): Date => {
      const day = days[to] && Paging.pageStart(dayKey(days[to]));
      return day && (to < at ? day > limit : day < limit) ? day : limit;
    };
    this._days.keep(
      farthest(back - kept, addDays(read, -RUN_LOADS.quiet - 1)),
      farthest(
        on + this._view + kept,
        addDays(read, (this.daysInView?.days ?? 0) + RUN_LOADS.quiet + 1),
      ),
    );
  }

  /**
   * Has the card drawn as its window becomes a phone's or stops being one, which its days end on.
   *
   * @param isDrawn - Whether the card draws its calendar now
   */
  watchScreen(isDrawn: boolean): void {
    // A draw asked for before the card left the page is still finished after.
    const hears = isDrawn && this._host.isConnected() && this.runs;
    if (hears) this._unwatch ??= onPhoneChange(() => this._host.requestUpdate());
    else this._stopWatch();
  }

  private _unwatch?: () => void;

  private _stopWatch(): void {
    this._unwatch?.();
    this._unwatch = undefined;
  }

  /** Lets go of everything as the card leaves the page. */
  release(): void {
    this._stopWatch();
    this.rest();
  }

  /** Lets go of the page as the days are drawn otherwise; they stand where they did when they are again. */
  rest(): void {
    if (!this._area && !this._drawn) return;
    this._read = this._dayRead;
    this._widens?.();
    this._widens = null;
    this._tabs = null;
    this._out = new Set();
    this._cut = [];
    if (this._area) this._list.clear();
    this._list.leave();
    this._bind(null);
    this._days.rest();
    this._drawn = null;
    this._parts = new Map();
    this._edges = null;
    this._goes(null);
    this._wide = false;
    this._fresh = true;
  }

  //---------------------------------------------------------------------------
  // MOVING
  //---------------------------------------------------------------------------

  /**
   * Turns by the days in view, once those to go to are there.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether it does; false where no Summary scrolls on
   */
  turnColumns(direction: -1 | 1): boolean {
    if (!this._drawn || !this.runs || this._host.isBeingEdited()) return false;
    if (this._widens) this._widen();
    this._onward = direction;
    this._moved = true;
    const wish = this._due;
    const owed = wish && 'turns' in wish ? wish.turns : 0;
    const waits = owed !== 0 || this._awaitsPage || this._turning;
    const day = waits ? null : this._turn(direction);
    if (day && !this._slides) this._placed = direction;
    if (day) this._goes(this._slides ? day : null);
    else this._goes(this._going, owed + direction === 0 ? null : { turns: owed + direction });
    this._host.requestUpdate();
    return true;
  }

  /**
   * Which way the days were put somewhere since this was last asked, rather than scrolled there.
   *
   * @returns `1` for on, `-1` for back, 0 where they weren't
   */
  takePut(): -1 | 0 | 1 {
    const placed = this._placed;
    this._placed = 0;
    return placed;
  }

  /** Which way a day lies from what is at the top, 0 where that is its start. */
  private _wayTo(day: string): -1 | 0 | 1 {
    const read = this._dayRead;
    if (day !== read) return day < read ? -1 : 1;
    return this._list.into > 0 ? -1 : 0;
  }

  /** Whether the last turn slid there, or had other days drawn in the place of these. */
  private _slides = true;
  /** Which way the days in view were put in the place of others, until asked (`takePut`). */
  private _placed: -1 | 0 | 1 = 0;
  /** Whether those are still to be drawn, or as many of them as fill the card. */
  private _turning = false;

  /** Where the turns made since somebody last scrolled came from, and which way each went. */
  private _trail: ReadonlyArray<{
    readonly way: -1 | 1;
    /** The first of the days that ended with the card then. */
    readonly span: string | undefined;
    /** The last of them, as more may have been drawn than it takes to fill the card now. */
    readonly upTo: string | undefined;
    readonly day: string;
    readonly within: number;
    readonly into: number;
    /** How many events that day had. */
    readonly many: number;
  }> = [];

  private _eventsOf(day: string): number {
    const known = this._drawn!.known.days[this._indexOf(day)] as Types.EventsByDay | undefined;
    return known && dayKey(known) === day ? known.events.length : -1;
  }

  /**
   * Goes on by the days in view, and says to which; null where they are still to come. A turn the other way
   * leads back to where the last one came from: how many days fit is another number from their other end.
   */
  private _turn(direction: -1 | 1): string | null {
    const { known, until } = this._drawn!;
    const from = this._list.stands;
    const last = this._trail[this._trail.length - 1] as (typeof this._trail)[number] | undefined;
    const isLast = until === known.days.length && known.after.edge !== 'more';
    this._slides = true;
    if (last && last.way !== direction) {
      // What is under it is still to be drawn: it would slide into an empty list, and end short of there.
      if (!this._ends && !isLast && !this._list.fillsFrom(last.day, last.within)) return null;
      this._trail = this._trail.slice(0, -1);
      const day = this._turnBack(last);
      if (day) return day;
      this._trail = [];
    }
    const span = this._span?.day;
    const upTo = this._edges?.[1];
    const day = this._ends ? this._turnOver(direction) : this._list.turnDays(direction, isLast);
    if (day && from) {
      const { day: read, within, into } = from;
      const many = this._eventsOf(read);
      const place = { way: direction, span, upTo, day: read, within, into, many };
      this._trail = [...this._trail, place].slice(-TRAIL);
    }
    return day;
  }

  /**
   * Back to where a turn came from, and says to which day; null where that is no such place any more: its
   * day isn't drawn or has other events, as where a calendar was hidden, it doesn't lie that way, or what
   * came in between since wouldn't be in view. Days drawn anew tell only then (`_fillUp`).
   */
  private _turnBack(place: (typeof this._trail)[number]): string | null {
    const { way, span, upTo, day, within, into, many } = place;
    if (this._eventsOf(day) !== many) return null;
    if (!this._ends || !span || span === this._span?.day) {
      const at = this._list.placeOf(day, within);
      const isBack = at !== null && way * (this._list.stands!.at - at) >= 1;
      return isBack && !this._list.passesOver(at) && this._list.slideTo(day, within) ? day : null;
    }
    if (way * (this._indexOf(this._read) - this._indexOf(day)) < 0) return null;
    const { known, from, until } = this._drawn!;
    if (way < 0) {
      // On, to the first that isn't wholly in view here at the most.
      const { ahead, stands } = this._list;
      const cut = ahead?.isTall ? stands?.day : ahead?.day;
      if (this._indexOf(day) > (cut ? this._indexOf(cut) : until)) return null;
      this._startSpan({ day: span, way: 1, upTo }, day, into);
    } else {
      const before = dayKey(known.days[from]);
      this._startSpan({ day: span, way: 1, upTo, before }, day, into);
    }
    return day;
  }

  /** Has other days drawn that end with the card, and one of them at the top. */
  private _startSpan(span: Span, read: string, into = 0) {
    this._span = span;
    this._read = read;
    this._into = into;
    this._put = {};
    this._byHand = false;
    this._slides = false;
    this._turning = true;
  }

  /**
   * The same where the days end with the card: through those drawn as long as much of them is out of view,
   * and then on to as many others as fill it. On, they begin with the first that wasn't wholly in view, and
   * back, they end before the first of these, so that no day is passed over.
   */
  private _turnOver(direction: -1 | 1): string | null {
    const { known, from, until } = this._drawn!;
    const height = (this._area?.clientHeight ?? 0) - this._headsPx;
    const ahead = this._list.ahead;
    const isWithin =
      direction > 0
        ? !!ahead && (ahead.isTall ? ahead.left > 1 : !!ahead.day && ahead.left > height / 2)
        : this._list.isDown;
    const at = this._list.stands?.at ?? 0;
    const within = isWithin ? this._list.turnDays(direction, true) : null;
    // One that has nowhere to go within them is none.
    if (within && Math.abs((this._list.stands?.at ?? 0) - at) >= 1) return within;
    this._slides = false;
    if (direction > 0) {
      const next = ahead?.day ?? (known.days[until] && dayKey(known.days[until]));
      if (!next) return null;
      this._startSpan({ day: next, way: 1 }, next);
    } else {
      if (from === 0) return null;
      this._startSpan({ day: dayKey(known.days[from]), way: -1 }, this._read);
    }
    return this._read;
  }

  /** Which way what waits lies, 0 for none. */
  private get _wishes(): -1 | 0 | 1 {
    const wish = this._due;
    if (!wish) return 0;
    if ('monthEnd' in wish) return wish.monthEnd;
    return wish.turns > 0 ? 1 : -1;
  }

  /** Goes where was asked for, as far as the days that came in since reach. */
  private _pay(): void {
    const wish = this._due;
    const direction = this._wishes;
    if (!wish || direction === 0 || this._awaitsPage || this._turning) return;
    // A turn goes on from where a hand's scroll ends, or bends a slide under way on. An end of a month is
    // nothing it leads to.
    if (this._list.scrolls && !this._list.turns && 'turns' in wish) return;
    const { before, after } = this._drawn!.known;
    const isMore = (direction > 0 ? after : before).edge === 'more';
    if ('monthEnd' in wish) {
      const day = this._monthEnd(direction, wish.from);
      if (day) this.toDay(day);
      else if (!isMore) this._goes(null);
      return;
    }
    const day = this._turn(direction);
    const left = wish.turns - direction;
    if (day && !this._slides) this._host.slideIn(direction);
    if (day) {
      this._goes(this._slides ? day : null, left === 0 ? null : { turns: left });
      // Asked for as the arrow was pressed, before there was anything to say.
      this._host.sayDates();
      this._host.requestUpdate();
    } else if (!isMore) this._goes(null);
  }

  /** Back to where the card opens, its page being the card's own already. */
  toStart(): void {
    this._wish = null;
    this._trail = [];
    // A page of its own that is drawn gives way to the start as that comes in.
    if (!this._drawn || this._host.pageShown() !== null) return;
    const { days } = this._drawn.known;
    const home = this._indexOf(this._home);
    // Days that end with the card begin where it opens then.
    const isNear = this._ends
      ? this._drawn.from === home
      : Math.abs(home - this._indexOf(this._read)) <= this._view;
    if (isNear && days[home] && this._list.slideTo(dayKey(days[home]))) this._goes(this._home);
    else {
      this._placed = this._wayTo(this._home);
      this._startAt(this._home);
    }
    this._host.requestUpdate();
  }

  /**
   * Puts a day at the top, one picked or come back to.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  toDay(day: string): void {
    this._wish = null;
    // One on a page still to come is put there with it.
    if (!this._drawn || this._awaitsPage) return;
    this._placed = this._wayTo(day);
    this._startAt(day);
    this._host.requestUpdate();
  }

  /** What is read at the top, or null where the card stands at its start. */
  firstRow(): Element | null {
    if (this.atStart || !this._area) return null;
    // Where the card is on its way to, if it is.
    const day = this._drawn?.known.days[this._indexOf(this._dayRead)];
    const rows = day
      ? [...this._area.querySelectorAll<HTMLElement>(`[data-day="${dayKey(day)}"] .day-table tr`)]
      : [];
    const isIn = this._going === null && !this._areLines && this._list.into >= READ_ON;
    const top = isIn ? this._area.scrollTop + this._headsPx : -Infinity;
    // The first whole one of a day read on, or its last.
    return (
      rows.find((row) => offsetIn(row, this._area!) >= top - 1) ?? rows[rows.length - 1] ?? null
    );
  }

  /**
   * Whether a day was wholly in view as the days last stood still, for one opened over them.
   *
   * @param day - Any moment of the day
   */
  stoodOver(day: Date): boolean {
    return this._seen !== null && Paging.rangeContains(this._seen, day);
  }

  /**
   * Has the day of what was read in another layout stand at the top, as the days are drawn anew, and in a
   * day of List's that very row.
   *
   * @param item - What was read, as drawn here, or something in its day
   */
  dayFirst(item: Element | null): void {
    const part = item?.closest<HTMLElement>('.days-run > [data-day]');
    const day = part?.dataset.day;
    if (!this._fresh || !day) return;
    const row = this._areLines ? null : item!.closest<HTMLElement>('.day-table tr');
    const isFirst = !row || row === row.parentElement?.firstElementChild;
    const into = isFirst ? 0 : offsetIn(row, part!) - offsetIn(part!.lastElementChild!, part!);
    if (day === this._drawn?.stands && into === 0) return;
    this._startAt(day);
    this._into = into;
    this._host.requestUpdate();
  }

  /**
   * Has a page the days are to start with loaded without the days they hold.
   *
   * @param page - The page
   * @returns Whether it is on its way that way
   */
  gathersPage(page: string): boolean {
    return this._drawn !== null && gatherPage(this._host, page);
  }

  /**
   * Hears that events may have changed, for the days held beside the page's own.
   *
   * @param load - `live` for a change Home Assistant pushed, `reload` for a write or a refresh
   * @param afterWrite - The write a `reload` is for
   */
  columnsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._days.daysChanged(load, afterWrite);
  }

  /**
   * The first day of a day's month, or its last with something on it, and from there the month's before
   * or after.
   *
   * @param direction - `-1` for the first, `1` for the last
   * @param from - The day, `YYYY-MM-DD`, or undefined for the one at the top
   * @returns The day, `YYYY-MM-DD`, or null where the days known don't tell yet, or there is none
   */
  private _monthEnd(direction: -1 | 1, from?: string): string | null {
    const { known, stands } = this._drawn!;
    const { days, end, after } = known;
    const at = this._indexOf(from ?? stands);
    const rests = this._going === null && this._list.offRest < 1;
    const isThere = (day: number) => day === at && at === this._indexOf(stands) && rests;
    const inMonth = (month: string): string | null => {
      if (direction < 0) {
        // Those before it may be unknown, and are filled in around it.
        const first = `${month}-01`;
        return isThere(this._indexOf(first)) && first >= keyOf(known.first) ? null : first;
      }
      const last = lastOf(month);
      if (end <= last && after.edge === 'more') return null;
      const day = this._indexOf(keyOf(addDays(last, 1))) - 1;
      return days[day] && !isThere(day) ? dayKey(days[day]) : null;
    };
    const month = (from ?? stands).slice(0, 7);
    const day = inMonth(month);
    if (day || (direction > 0 && end <= lastOf(month) && after.edge === 'more')) return day;
    const beside = days[at + direction] as Types.EventsByDay | undefined;
    return beside ? inMonth(dayKey(beside).slice(0, 7)) : null;
  }

  /**
   * The keys on the days, as on the Day List: Home and End to the first and the last day of the month
   * being read, and on the area itself Enter to the first item in view. The rest scroll it.
   *
   * @param ev - The key
   * @returns Whether it was one of theirs
   */
  handleKeyDown(ev: KeyboardEvent): boolean {
    const area = this._area;
    const target = area && ev.composedPath()[0];
    if (!(target instanceof Element) || !area!.contains(target)) return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return false;
    if (ev.key === 'Enter' && target === area) {
      const seen = this._list.daysSeen().flatMap(([day, isIn]) => (isIn ? [day] : []));
      // Those a scroll still under way brought in as well.
      const over = this._headsPx;
      const isSeen = (each: Element) => this._areLines || inView(each, target, over) !== null;
      for (const day of seen) veil(day, true);
      for (const row of this._cut) veil(row, isSeen(row));
      const items = seen
        .flatMap((day) => [
          ...day.querySelectorAll<HTMLElement>(`:is(.summary-cell, .event) :is(${FOCUSABLE})`),
        ])
        .filter((item) => Helpers.isShown(item) && isSeen(item));
      const first = items.find((item) => inView(item, target, over) === 'whole') ?? items[0];
      if (!first) return false;
      first.focus({ preventScroll: true });
    } else if (ev.key === 'Home' || ev.key === 'End') {
      this._onward = ev.key === 'End' ? 1 : -1;
      this._moved = true;
      const from = this._awaitsPage ? undefined : this._dayRead;
      this._goes(this._going, { monthEnd: this._onward, from });
      this._host.requestUpdate();
    } else {
      if (SCROLL_KEYS.test(ev.key) && (target === area || ev.key !== ' ')) this._hand(ev);
      return false;
    }
    ev.preventDefault();
    ev.stopPropagation();
    return true;
  }
}

/** Whether something is in the area's view under what covers so much of its top, wholly or in part, or null. */
function inView(each: Element, area: Element, over: number): 'whole' | 'part' | null {
  const [box, view] = [each.getBoundingClientRect(), area.getBoundingClientRect()];
  const top = view.top + over * drawnScale(area as HTMLElement);
  if (box.bottom <= top + 1 || box.top >= view.bottom - 1) return null;
  return box.top >= top - 1 && box.bottom <= view.bottom + 1 ? 'whole' : 'part';
}

/**
 * Notes on each day drawn in lanes what the next one begins with, as far as the wash behind its date
 * reaches down to it (styles/day-press.ts): a month's rule, a week's, or nothing but its space or its
 * week's number.
 */
function noteRules(area: Element): void {
  for (const part of area.querySelectorAll<HTMLElement>(':scope > .days-run > .days-part')) {
    const next = part.nextElementSibling;
    const first = next?.matches('.days-part') ? next.firstElementChild : null;
    const under = first?.matches('.month-separator')
      ? 'month'
      : first?.matches('.week-separator')
        ? 'week'
        : first?.matches('.week-row-table, .lane-day')
          ? 'near'
          : undefined;
    if (part.dataset.under === under) continue;
    if (under) part.dataset.under = under;
    else delete part.dataset.under;
  }
}

/** What each row of a day of List's holds beside the date, by the day and its place in it. */
const rowsOf = (day: HTMLElement): Array<readonly [name: string, row: Element]> =>
  [...day.querySelectorAll('.day-table tr > td:not(.date-column)')].map((row, at) => [
    `${day.dataset.day} ${at}`,
    row,
  ]);

/**
 * What parts the day the card opens on from the one before it, which comes in with that one: that day
 * begins as a page's first does, with no line over it. It stands outside both, so the day stays at the top
 * as it was. Under what that day says over itself by then, its week's number or its month's name, there is
 * nothing more to say but the month, where the toolbar named it and the day didn't.
 */
function ledRule(
  before: Types.EventsByDay,
  day: Types.EventsByDay,
  own: ListDayLead['separator'],
  { config, language, hass, headingMonth, lanes }: DaysRunContext,
): ListDayLead['separator'] {
  const laned = lanes !== undefined;
  const pair = [acrossYears(before, day), day];
  if (own === nothing) {
    const { separator, boundaryInfo } = listDayLead(
      pair,
      1,
      config,
      language,
      hass,
      undefined,
      laned,
    );
    return separator === nothing
      ? renderDaySeparator(config, before, boundaryInfo, laned)
      : separator;
  }
  if (!headingMonth) return nothing;
  const alone = {
    ...config,
    show_week_numbers: null,
    week_separator_width: '0px',
    list: { ...config.list, week_separator_label: false },
  };
  return listDayLead(pair, 1, alone, language, hass, undefined, laned).separator;
}

/** One day of the run, with the rule that parts it from the day before. */
function renderPart(
  [day, before, , isLed, said]: DrawnFrom,
  isStart: boolean,
  date: ReturnType<typeof summaryDates>[number] | undefined,
  context: DaysRunContext,
): TemplateResult {
  const { config, language, hass, eventsTappable, dayAdd, summary, weather, headingMonth, lanes } =
    context;
  // Where the card opens, with what a page's first day has, such as its week's number, and that for
  // good: a day before it that comes in later, in another week or month, changes nothing over it.
  const heading = headingMonth && new Date(day.timestamp);
  const lead = isStart
    ? listDayLead([day], 0, config, language, hass, heading)
    : listDayLead(
        [before ? acrossYears(before, day) : day, day],
        1,
        config,
        language,
        hass,
        undefined,
        lanes !== undefined,
      );
  const rule = isLed && before ? ledRule(before, day, lead.separator, context) : nothing;
  const from = isStart ? undefined : before;
  return html`${rule}
    <div
      class=${lanes ? `days-part ${laneClasses(lanes)}` : 'days-part'}
      data-day=${dayKey(day)}
      data-again=${saidAgain(lead, said) ?? nothing}
    >
      ${lead.separator}
      ${
        lanes
          ? renderLaneDay(
              day,
              lanes.heads,
              config,
              language,
              from,
              lead.boundaryInfo,
              weather,
              hass,
              eventsTappable,
              dayAdd,
            )
          : renderDay(
              day,
              config,
              language,
              from,
              lead.boundaryInfo,
              weather,
              hass,
              eventsTappable,
              dayAdd,
              summary,
              date,
            )
      }
    </div>`;
}
