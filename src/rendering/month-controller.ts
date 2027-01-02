/**
 * Month's part of the card element: which form its width gives it, how much fits its rows and its
 * day list, the day selected and the one focus is on, and the keyboard among its cells. What a month
 * draws is `month.ts`'s; the page it shows is the card's.
 */

import type { TemplateResult } from 'lit';

import * as Activation from './activation';
import { tileOf } from './day-tile';
import { LANDING } from './landing';
import { isTileIndicator } from './leaves';
import * as MonthRender from './month';
import { COVERED_NAME, MonthDays, READ } from './month-days';
import { MonthRun, daysNear } from './month-run';
import { gatherPage, joinPage } from './months-held';
import type * as Overlay from './overlay';
import { DAY_PANE, PageTurn, WEEKS_PANE } from './page-turn';
import { betweenFrames } from './slide-path';
import type { Arrival } from './swipe-controller';
import { TileTrace } from './tile-trace';
import { todoLeaves } from './todo-seam';
import { slideMonth } from './toolbar';
import { WeeksRun, type WeeksView } from './weeks-run';
import { asksForToolbar } from '../config/config';
import { TIMING, UI } from '../config/constants';
import * as DayLine from '../config/day-line';
import * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import * as Dates from '../utils/dates';
import { gridOptions } from '../utils/default-height';
import * as EventUtils from '../utils/events';
import * as EventsRoom from '../utils/events-room';
import * as FormatUtils from '../utils/format';
import * as Logger from '../utils/logger';
import { isPhone, onPhoneChange, prefersReducedMotion } from '../utils/media';
import * as MonthDay from '../utils/month-day';
import { WEEKS_DRAWN } from '../utils/month-follow';
import * as MonthListFit from '../utils/month-list-fit';
import * as Paging from '../utils/paging';
import { onceBoxed, watchSizes } from '../utils/rests';
import * as Search from '../utils/search';
import { weekdayForms } from '../utils/weekday-forms';
import * as WideLine from '../utils/wide-line';
import * as Zone from '../utils/zone';

/** The page that draws a month, and how it is loaded and drawn (`PagesController.pageLoad`). */
export interface PageLoad {
  /** Its key, or null for home. */
  readonly page: string | null;
  /** What its events are loaded with, and the identity they are kept under. */
  readonly config: Types.Config;
  readonly instanceId: string;
  /** What the month draws it with. */
  readonly drawn: Types.Config;
}

/** What a list that runs on under the weeks takes over its rows: the room over a day's name, and it. */
const LIST_NAME = 41;
const underRows = (count: number): number => LIST_NAME + count * UI.MONTH_LIST_ROW;

/** What the day's name over that list leaves the button to fold the month in its line. */
const FOLD_ROOM = '--calendar-card-month-fold-room';

/**
 * A week over such a list as its fonts make it, before one is drawn: its rule, its day's padding, the
 * gap and the capsule (`.month-under .month-tall .month-day`), and a date box 1.75 times the day's
 * size. The weekday names are 1.2 times theirs and the padding under them. An estimate: the weeks are
 * measured once drawn (`_syncUnder`).
 */
const UNDER_WEEK = { px: 20, day: 1.75 } as const;
const UNDER_NAMES = { px: 4, weekday: 1.2 } as const;

/** How many frames pass before a turn is on screen: two until it sets off (`sheet-slide.ts`), and two that show it. */
const SEEN_TO_TURN = 4;

/** What the card writes for its own height (`_roomCarries`). */
const CARD_SIZE = ['height', 'min-height', 'max-height'] as const;

/** A length in plain pixels, or null for any other. */
const plainPx = (value: unknown): number | null => {
  const match = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(String(value));
  return match ? Number(match[1]) : null;
};

/** What the month asks of the card. */
export interface MonthHost {
  /** Makes a day's month the card's page without turning to it (`PagesController.adoptPage`). */
  adoptPage(day: Date, asked?: boolean): boolean;
  /** The page asked for that is to slide in, if one is. */
  arrival(): Arrival | null;
  /** Says that it slid in. */
  tookArrival(): void;
  /** Hears that a page that turned is there. */
  pageRests(): void;
  /** Turns to a page as its arrows do (`PagesController.turnToPage`). */
  turnToPage(start: Date): boolean;
  /** Has the page asked for slide in once it is drawn: `1` from below, `-1` from above. */
  slideIn(way: -1 | 1): void;
  /** Runs what measures with what moves held where it ends. */
  atRest(run: () => void): void;
  cardRightToLeft(): boolean;
  config(): Types.Config;
  /** Whether the view drawn is still to come in; the card then draws again once it is there. */
  comesIn(): boolean;
  dayAddButtons(): Activation.DayAddButtons | undefined;
  effectiveConfig(): Types.Config;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  /** What may be said of a day without events. */
  emptyDays(): MonthRender.EmptyDays;
  /** Draws the toolbar's dates anew without announcing them (`PagesController.leaveUnsaid`). */
  leaveDatesUnsaid(): void;
  /** Names the month in view in the title as it is drawn; false where it has to be drawn for that. */
  nameMonth(): boolean;
  /** Has the dates the card comes to said (`PagesController.sayDates`). */
  sayDates(): void;
  /** Whether somebody turned the card since this was last asked. */
  takeTurn(): boolean;
  /** What a day the calendar filter emptied says in place of "No events", or undefined. */
  emptiedDay(
    day: Date,
    loaded?: ReadonlyArray<Types.CalendarEventData>,
  ): TemplateResult | undefined;
  cardFirstWeekday(): number;
  /** Hears a font finish loading, for as long as the card is on the page. */
  watchToolbarFonts(): void;
  /** Measures what the card measures in days of the Day List whose boxes are back. */
  fitDays(days: ReadonlyArray<HTMLElement>): void;
  focusedInCard(): Element | null;
  focusLost(): boolean;
  goToPage(start: Date | null): void;
  /** Turns to the page that holds a day, as a pick in the date picker does. */
  goToPickedDate(day: string): void;
  hass(): Types.Hass | undefined;
  holdsSectionsSlot(): boolean;
  /** Whether the card is a panel view's, whose height is the screen's. */
  inPanelView(): boolean;
  homeWindowStart(now: Date): Date;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  openDayPanel(
    day: Date,
    anchor: HTMLElement,
    focusRinged?: boolean,
    returnToAnchor?: boolean,
  ): void;
  overlayFrame(): Overlay.OverlayFrame | undefined;
  /** Whether the card is drawn as full size draws it: in its overlay, or in the editor's preview of it. */
  drawnFullSize(): boolean;
  /** Whether the card is as tall as the screen in a panel view, with no page behind it either. */
  fillsPanel(): boolean;
  /** Whether it opens in Month at the height that has by itself (`DefaultHeightController.isMonths`). */
  hasMonthsHeight(): boolean;
  /** The declarations the card writes for its own height as it draws Month now, the form being known. */
  monthCardSize(): Readonly<Record<string, string>>;
  /** Whether a tap on a day of a month too low for its list lists the day in the Day Panel. */
  monthTapLists(): boolean;
  /** Hears that Full Month gave way to a height too low for it, or came back. */
  monthHeightMoved(): void;
  /** Runs what a press that opens a month's day does, the author's own action included. */
  pressMonthCell(timestamp: number, cell: HTMLElement, keyboard: boolean): void;
  /** The page that draws a day's month, and how it is loaded and drawn. */
  pageLoad(day: Date, days?: number, alone?: boolean): PageLoad;
  /** The load the card opens with. */
  homeLoad(): EventUtils.StoredLoad;
  /** Loads the page asked for (`PagesController.loadPage`). */
  loadPage(): void;
  pageRange(page: string | null, now?: Date): Paging.PageRange;
  pageRequested(): string | null;
  pageShown(): string | null;
  /** Whether that page is drawn before its own events are in. */
  pageAhead(): boolean;
  /** Whether that page is drawn before its own events are in. */
  pageAhead(): boolean;
  writtenConfig(): Readonly<Record<string, unknown>>;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  searchRing(): {
    target: Search.RingTarget;
    page: string | null;
    day: string;
    until?: number;
    focus: boolean;
    listFitted: boolean;
    inPanel: boolean;
  } | null;
  searchRingPending(): boolean;
  setSpaceArmedOn(value: EventTarget | null): void;
  shadowRoot(): ShadowRoot | null;
  shownEvents(): Types.CalendarEventData[];
  /** Of any events, those the card draws: none its filter or a condition hides. */
  shownOf(events: Types.CalendarEventData[]): Types.CalendarEventData[];
  todoAxis(): boolean;
  todoSetup(): TodoConfig.TodoSetup;
  todosOn(start: Date, days: number): unknown[] | undefined;
  wantsNavigation(): boolean;
  weatherForecasts(): Types.WeatherForecasts;
}

/**
 * One card's month. The card makes it once and tells it when it has rendered (`updated`), when its
 * width was measured and when it leaves the page, in the order it always did; it asks for a render of
 * its own where a measurement came out differently.
 */
export class MonthController {
  constructor(private readonly _host: MonthHost) {}

  /**
   * Lines that fit under a month day's date, as last measured off a rendered row; the default
   * until a first measurement. See `syncMonthCapacity`.
   */
  monthCapacity = MonthRender.MONTH_LINE_CAPACITY_DEFAULT;

  /**
   * Lines a month event set at each `text_scale` takes, as last measured off the month's probes;
   * none until a first measurement, which `MonthRender.monthLinesOf` estimates. See
   * `syncMonthCapacity`.
   */
  monthScaleLines: MonthRender.MonthScaleLines = new Map();

  /**
   * How many lines high the date's row is in a month whose calendars tint their days, for a name
   * beside a date; one until a first measurement. See `syncMonthCapacity`.
   */
  monthDateLines = 1;

  /** The month's form, decided from the card's width by Month's wide line (`syncMonthForm`). */
  private readonly _form = new WideLine.WideForm();

  /**
   * The form the card's own width gives it, as with the to-do lists closed. It has a memory of its own: a
   * month seen narrow beside the lists has not been narrow without them.
   */
  private readonly _aloneForm = new WideLine.WideForm();

  /**
   * Whether Full Month has the height it needs in one a host sets (`syncMonthRoom`): it has until a
   * reading says otherwise.
   */
  private _fullMonthFits = true;

  /** Whether it would not with the to-do lists closed, where they alone leave it no width. */
  private _fullMonthLowAlone = false;

  /** Whether a height a host sets was read yet, before which no form holds its line. */
  private _roomRead = false;

  /** What the events area could take (`utils/events-room.ts`). */
  private readonly _room = new EventsRoom.EventsRoom(
    () => this._host.shadowRoot(),
    () => this.syncMonthRoom(),
  );

  /** Which of their forms (`_weekdayForms`) a small month's weekdays are in, 0 for the short names. */
  private _weekdayStep = 0;

  /** The forms, for the language they are in. */
  private _weekdaysIn: {
    readonly language: string;
    readonly forms: ReadonlyArray<string>[];
  } | null = null;

  /** The row they stand in, what watches its size, and the font and language they were fitted in. */
  private _weekdayRow: HTMLElement | null = null;
  private _weekdayWatch: ResizeObserver | null = null;
  private _weekdayText = '';

  /** Whether they wait for a font on its way. */
  private _weekdayFont = false;

  /**
   * Whether the card is too low for the day's list under the weeks (`_syncShortSlot`), which then
   * stand alone and open their days in the Day Panel.
   */
  private _short = false;

  /**
   * Whether a small month's weeks stand alone (`_short`): too low for the day's list under them, and
   * without one beside them.
   */
  get weeksAlone(): boolean {
    return this.drawsNarrowMonth && this._short && !this.listsBeside;
  }

  /**
   * Whether the month draws the selected day's list under its weeks, as a small one does unless it
   * is too low.
   */
  get listsMonthDay(): boolean {
    return this.drawsNarrowMonth && !this.weeksAlone && !this._runs;
  }

  /** Whether the calendar is wide enough for the list beside the weeks, by the card's one line. */
  private readonly _besideForm = new WideLine.WideForm();

  /**
   * Whether the card itself is wide, by the same line, whatever the lists beside the calendar leave it:
   * opening them changes what there is room for, never how a card behaves.
   */
  private readonly _cardForm = new WideLine.WideForm();

  /** Whether it has the height for it (`syncMonthRoom`): it has until a reading says otherwise. */
  private _besideFits = true;

  /** Whether that height was read. */
  private _besideRead = false;

  /** The same of the list under them on a wide card (`_wideUnder`). */
  private _underFits = true;
  private _underJudged = false;

  /** And of one day there, with all the weeks over it and a row of its own. */
  private _dayFits = false;

  /**
   * The room at which all six weeks stand whole beside the list, as last measured where they did not,
   * for the configuration, width and font they were drawn by. Null while no height was too low for them.
   */
  private _besideLeast: { readonly by: ReadonlyArray<unknown>; readonly px: number } | null = null;

  /** What Full Month and the list beside the weeks or under them wait for once the card gave them up. */
  private readonly _fullMonthLeft = new EventsRoom.GivenUp();
  private readonly _besideLeft = new EventsRoom.GivenUp();
  private readonly _underLeft = new EventsRoom.GivenUp();

  /** The list that runs on through the days beside the weeks, and the day read in it. */
  private readonly _days = new MonthDays({
    root: () => this._host.renderRoot(),
    read: (day) => this._readDay(day),
    woke: (days) => this._host.fitDays(days),
    turned: () => {
      this._run.dropTurn();
      this._settlesDrawn = true;
      this._drawRead();
    },
    // The weeks and the list are drawn as they stand; what may differ is whether Home has a way to go.
    settled: () => {
      // Another month's days first, which the rest goes by.
      if (this._restDraws) {
        this._settlesDrawn = true;
        this._drawRead();
      } else this._settle();
    },
  });

  /** The weeks that follow that list, and the months it holds. */
  private readonly _run = new MonthRun(
    // Events that come for days nobody is about to see are drawn once the scroll rests.
    Object.assign(Object.create(this._host) as MonthHost, {
      requestUpdate: () => {
        if (this._days.turns || (this._days.scrolls && !this._days.waitsInView))
          this._restDraws = true;
        else this._host.requestUpdate();
      },
    }),
    (rests) => {
      if (rests) {
        this._sayWeeks();
        this._host.requestUpdate();
      } else if (this._run.browseDiffers) this._host.requestUpdate();
    },
  );

  /** The weeks that scroll in a wide month (`weeksScroll`). */
  private readonly _weeks = new WeeksRun(
    this._host,
    (rests) => this._weeksMoved(rests),
    (day) => this._adopt(day),
    () => this.syncMonthCapacity(),
  );

  /** A page turned where only that is drawn: its weeks, and the day listed under them (`syncTurn`). */
  private readonly _paged = new PageTurn(
    () => this._host.renderRoot().querySelector<HTMLElement>(WEEKS_PANE),
    (pane) => [...pane.querySelectorAll<HTMLElement>('.month-week')],
    (week) => String(Activation.monthCellOn(week.querySelector('.month-day'))),
    () => {
      this._host.pageRests();
      this._host.requestUpdate();
    },
  );
  private readonly _pagedDay = new PageTurn(
    () => this._host.renderRoot().querySelector<HTMLElement>(DAY_PANE),
    (pane) => [...pane.querySelectorAll<HTMLElement>('.month-day-list')],
    () => null,
    // Its rows are fitted to the room it has at rest.
    () => this._host.requestUpdate(),
  );
  /** The page such a month was last drawn for; undefined where none was. */
  private _pageDrawn: string | null | undefined = undefined;

  /** Takes what goes out of the month drawn, where another page of it is drawn now that is to slide in. */
  private _takePaged(): void {
    const host = this._host;
    const page = host.pageShown();
    const arrival = host.arrival();
    const isPaged = host.effectiveView() === 'month' && !this.weeksScroll && !this._runs;
    const was = this._pageDrawn;
    this._pageDrawn = isPaged ? page : undefined;
    if (!isPaged || !arrival?.down || arrival.page !== page || was === undefined || was === page) {
      if (!isPaged || was !== page) this.endTurn();
      return;
    }
    if (host.isInitialLoad() || host.isBeingEdited() || prefersReducedMotion()) return;
    const first = this.monthRowsStart(page);
    // What has focus may go with it.
    if (!this.monthFocusPending && host.focusedInCard()?.closest('.month-week, .month-day-list')) {
      this.takeFocusOn(this.monthTabStop(first));
    }
    const weeks = Array.from({ length: this.monthPageDays / 7 }, (_week, at) =>
      String(Dates.addDays(first, 7 * at).getTime()),
    );
    const takes = [this._paged.take(new Set(weeks)), this._pagedDay.take(new Set())];
    for (const take of takes) take?.();
  }

  /**
   * Has the page just drawn slide in, once nothing more is to be drawn before that is seen.
   *
   * @param waits - Whether another draw follows at once
   */
  syncTurn(waits: boolean): void {
    const arrival = this._host.arrival();
    if (waits || !arrival?.down || this._host.pageShown() !== arrival.page) return;
    if (this._host.effectiveView() !== 'month' || this._host.isInitialLoad()) return;
    this._host.tookArrival();
    this._paged.go(arrival.from);
    this._pagedDay.go(arrival.from);
  }

  /** Ends a page's turn where it is: it is there. */
  endTurn(): void {
    this._paged.end();
    this._pagedDay.end();
  }

  /** Whether the height leaves weeks room to scroll (`syncMonthRoom`), and whether it was read. */
  private _weeksFit = false;
  private _weeksRead = false;
  private readonly _weeksLeft = new EventsRoom.GivenUp();

  /** Whether the weeks are to scroll, room for it aside: not on a card that turns no pages. */
  private get _weeksAsked(): boolean {
    return (
      this._host.effectiveView() === 'month' &&
      this.monthStartsAtWeek &&
      !this.monthNarrow &&
      this._host.wantsNavigation() &&
      ViewConfig.scrollsOn(this._host.config(), 'month')
    );
  }

  /** Whether a wide month draws its weeks scrolling, one after another without an end. */
  get weeksScroll(): boolean {
    return this._weeksAsked && this._weeksFit;
  }

  /** What they draw, from the card's page as it draws it; undefined where they don't scroll. */
  scrollingWeeks(rowsStart: Date, days: ReadonlyArray<Types.EventsByDay>): WeeksView | undefined {
    if (!this.weeksScroll) return undefined;
    return this._weeks.weeksView(
      { start: rowsStart, days, emptyDays: this._host.emptyDays() },
      this.monthPageDays / 7,
      this.monthRowsStart(null),
      (first, count) => this._host.todosOn(first, count),
      this._backOn(),
    );
  }

  /** The page of weeks asked for as the list that ran on gave way to them. */
  private _back: { readonly page: string | null } | null = null;

  /** Its first day while it is on its way, which weeks that scroll show at once, its events or not. */
  private _backOn(): Date | null {
    const page = this._host.pageRequested();
    if (this._back?.page !== page) return null;
    return page === this._host.pageShown() ? null : this.monthRowsStart(page);
  }

  /** The first week in view where the weeks scroll and the page asked for is on screen, else null. */
  get weekOnTop(): Date | null {
    const page = this._host.pageShown();
    if (this._host.pageRequested() !== page) return null;
    if (this.weeksScroll) return this._weeks.onTop(this.monthRowsStart(page));
    return this._readMonth && this.monthStartsAtWeek && !this._folded ? this._run.runTop : null;
  }

  /**
   * The weeks in view, where a hand has them and not the page: what every action goes by, however long
   * their events take.
   *
   * @param page - The page asked about
   * @returns Them, or null on any other page and where the weeks don't scroll
   */
  weeksOver(page: string | null): Paging.PageRange | null {
    if (!this.weeksScroll || page !== this._host.pageShown()) return null;
    const start = this.weekOnTop;
    return start && { start, days: this.monthPageDays };
  }

  /** Whether those are other weeks than the page's. */
  get weeksAway(): boolean {
    return this.weeksScroll && this._weeks.away;
  }

  /**
   * Has a page of weeks asked for loaded without the days that are held already.
   *
   * @param page - The page, or null for home
   * @returns Whether it is on its way that way, and drawn as it comes; else it is loaded as any page
   */
  gathersPage(page: string | null): boolean {
    if (page === null || !this.monthStartsAtWeek || this._leaving) return false;
    if (!this.weeksScroll && !this._runsOn) return false;
    return gatherPage(this._host, page);
  }

  /** What a turn has read, until its page is the card's. */
  private _turnedTo: MonthDay.MonthSelection | null = null;
  /** Whether the day it goes to and the dates around it are still to be said, as of any page turned to. */
  private _tells = false;
  /** One asked for while another is under way that none can go on from, and so follows it. */
  private _turnsThen: {
    readonly page: string | null;
    readonly picked?: Date;
    readonly read: MonthDay.MonthSelection | null;
  } | null = null;
  /** A turn of the running month that waits for the draw that brings where it goes. */
  private _turnsTo: {
    readonly day: Date;
    readonly top: Date;
    readonly read: MonthDay.MonthSelection;
  } | null = null;

  /**
   * Turns the running month to a page as a reader would scroll there, weeks and days together: that day is
   * read at once, and what depends on the page follows as it does after any scroll.
   *
   * @param page - The page, or null for home
   * @param picked - The day to read there, where that is not the page's own
   * @returns Whether it does; any other month is turned by its page
   */
  turnTo(page: string | null, picked?: Date): boolean {
    const host = this._host;
    if (!this._runs || !host.wantsNavigation()) return false;
    if (host.isBeingEdited() || prefersReducedMotion()) return false;
    if (host.pageRequested() !== host.pageShown() || host.isInitialLoad()) return false;
    // Its days are drawn anew by month before it sets off: those that move would be taken from under it.
    const begins = !this._runsOn;
    if (begins) this._passes = true;
    const day = picked ?? this.monthOwnDay(page, new Date());
    const top = ViewConfig.monthRowsStart(
      this.listsUnder && this._folded ? day : this.monthRowsStart(page),
      host.cardFirstWeekday(),
    );
    if (this._run.turnsFar) {
      this._turnsThen = { page, picked, read: this.monthSelection };
      return true;
    }
    const was = this.monthSelectedDay();
    const seen = this._days.seenOn(day < was ? -1 : 1);
    if (!this._run.keepTurn(seen ? Paging.pageStart(seen) : was, top)) return false;
    this._trace.end();
    this._tells = true;
    this._sayInMonth('');
    this._reading = { page: host.pageShown(), day: FormatUtils.getLocalDateKey(day) };
    this.monthSelection = this._turnedTo = this._reading;
    this._turnsTo = { day, top, read: this._reading };
    this.headingSelection = this.monthFocusDay = null;
    // What is at hand of it and not drawn yet is there from the first frame on.
    const waits = this._days.waitsFor(FormatUtils.getLocalDateKey(day));
    const comes = this._run.readAhead(day);
    if (begins || (comes && waits) || !this._setsOut()) {
      // A slide not seen to set off yet would stand for as long as that draw takes.
      if (this._drawsOn) this._nameTurned();
      else host.requestUpdate();
    }
    return true;
  }

  /** Has the turn that waits set off, where all it goes through is drawn. */
  private _setsOut(): boolean {
    const { day, top, read } = this._turnsTo ?? {};
    // Not where another day was chosen since, or none, as for another configuration.
    if (!day || !top || read !== this.monthSelection) return false;
    const from = this._run.runTop;
    if (!this._days.draws(FormatUtils.getLocalDateKey(day)) || !this._run.turnRun(top))
      return false;
    this._turnsTo = null;
    // The way the weeks go, which a day read past the page, or weeks browsed away, may lie against.
    const way = Math.sign(top.getTime() - (from ?? top).getTime());
    this._days.turnTo(FormatUtils.getLocalDateKey(day), 0, way);
    this._mark(day, day);
    if (!this.monthStartsAtWeek) this._dim(day);
    if (!this._nameTurned()) this._host.requestUpdate();
    // What another turn on top goes to is drawn once the browser plays the slide: a draw holds up what it hasn't shown.
    this._drawsOn?.();
    this._drawsOn = betweenFrames(SEEN_TO_TURN, () => {
      this._drawsOn = undefined;
      if (this._days.turns || this._turnsTo) this._host.requestUpdate();
    });
    return true;
  }

  private _drawsOn?: () => void;

  /** Names the month a turn goes to without a draw, its name coming in with that and not once more with the next. */
  private _nameTurned(): boolean {
    if (!this._host.nameMonth()) return false;
    this._comeToMonth();
    return true;
  }

  /**
   * Has the page a turn leads to at hand, as a finger or a press may be about to ask for it, and the one
   * after that as soon as a turn is over. Kept as any page somebody turned to, and followed no longer.
   *
   * @param next - The first day of that page
   */
  readAhead(next: Date | null): void {
    const host = this._host;
    if (host.isInitialLoad() || host.isBeingEdited() || host.effectiveView() !== 'month') return;
    if (this._runsOn) {
      if (this._run.readAhead(this.monthSelectedDay())) host.requestUpdate();
    } else if (next && !this.weeksScroll && !this._runs) void joinPage(host, host.pageLoad(next));
  }

  /** Whether another page may be drawn before its events are in, with what is known of it. */
  get drawsAhead(): boolean {
    return this._host.effectiveView() === 'month' && !this.weeksScroll && !this._runs;
  }

  /** Brings the weeks back to the card's page, as it is asked for though it is the card's already. */
  weeksToPage(): void {
    if (this._runsOn && this.monthStartsAtWeek) this.leaveReading();
    if (this.weeksScroll && this._weeks.toPageShown()) this._host.requestUpdate();
  }

  /** The events a day in view was loaded with, where that is not the card's page. */
  eventsOn(day: Date): Types.CalendarEventData[] | undefined {
    const events = this.weeksScroll ? this._weeks.eventsOn(day) : undefined;
    return events && this._host.shownOf([...events]);
  }

  /** Follows weeks a hand has: what is drawn, the month named, and focus, which never leaves the view. */
  private _weeksMoved(rests: boolean): void {
    const held = this._host.focusedInCard();
    if (held?.closest('.month-track')) {
      if (rests && !this._weeks.shows(held)) {
        this.monthFocusDay = null;
        this._weeks.firstInView()?.focus({ preventScroll: true });
      } else this._focusGoes = held;
    }
    if (!rests && !this._weeks.differs) {
      if (this._weeks.takesName()) this._nameWeeks();
      return;
    }
    if (rests) {
      this._host.leaveDatesUnsaid();
      this._weeks.rest();
    }
    this._host.requestUpdate();
  }

  /** Names the month the weeks came to, in the title alone: the rest of the card follows at rest. */
  private _nameWeeks(): void {
    if (this._host.nameMonth()) this._slideName();
    else this._host.requestUpdate();
  }

  /** Has another month's name come in from where its weeks do, as it is asked for and not once they are here. */
  private _slideName(): void {
    const host = this._host;
    const top = this.weekOnTop ?? host.pageRange(host.pageRequested()).start;
    const day = this._weeks.named === null ? null : Paging.weeksMonth(top);
    const named = day && Zone.at(Zone.year(day), Zone.month(day), 1);
    const was = this._namedDrawn.day;
    if (named && was && +named !== +was) slideMonth(host.renderRoot(), named > was);
    this._namedDrawn.day = named;
  }

  /** Puts the scrolling weeks where they stand, after every update that draws the calendar. */
  private _syncWeeks(): void {
    if (!this.weeksScroll) return;
    this._weeks.syncWeeks();
    this._slideName();
    const gone = this._focusGoes;
    this._focusGoes = null;
    if (gone && !gone.isConnected && this._host.focusedInCard() === null) {
      this._weeks.firstInView()?.focus({ preventScroll: true });
    }
  }

  /**
   * Where the running month was put last, by identity: a page turned, Home or a day picked puts it, and
   * a reader's scroll or a press on a day doesn't. The page moves along with a reader (`_takePage`).
   */
  private _put: {
    page: string | null;
    chosen: MonthDay.MonthSelection | null;
    day: string;
  } | null = null;

  /** The month the heading named when the running month was last drawn. */
  private readonly _namedDrawn = new Paging.KeptDay();

  /** What had focus as a scroll or a way back asked for a draw, which may take it away. */
  private _focusGoes: Element | null = null;
  /** What had it as a draw began, and that one's day, which may be drawn as another element after. */
  private _focused: Element | null = null;
  private readonly _focusedDay = new Paging.KeptDay();
  /** The first day drawn beside a list that runs on. */
  private readonly _firstDrawn = new Paging.KeptDay();

  /** The weeks whose dates the toolbar says, as of when the month was last at rest: the first day of them. */
  private readonly _said = new Paging.KeptDay();
  private _daysSaid = 0;

  /** Whether the selection was away from the page's own day in the update last made. */
  private _awayDrawn = false;

  /** The selection a reader's scroll made, told by identity from one chosen. */
  private _reading: MonthDay.MonthSelection | null = null;

  /**
   * Whether the Day List stands beside its weeks: asked for, or drawn in a height too low for Full
   * Month, where the calendar reaches the wide line and the height leaves the list its room. Below
   * Month's own line a Full Month or Weeks card keeps the list under the weeks.
   */
  get listsBeside(): boolean {
    return this._besideAsked && this._besideFits;
  }

  /**
   * Whether the list under the weeks is to run on through the days, room for it aside: by itself at full
   * size, and on a wide card as the one beside them would.
   */
  private get _underAsked(): boolean {
    if (!this.monthNarrow || this.listsBeside) return false;
    // Weeks told to stop there turn page by page in every form.
    const weeks = this.monthStartsAtWeek;
    if (weeks && !ViewConfig.scrollsOn(this._host.config(), 'month')) return false;
    if (!this._listScrollsOn) return false;
    return (
      this._host.drawnFullSize() || (this._wideUnder ? this._underFits : this._isGiven('narrow'))
    );
  }

  /**
   * Whether the card is wide itself and draws the small month, so that the list running on beside the
   * weeks does so under them as well. Too low for it, it lists one day, whether or not the to-do lists are
   * open.
   */
  private get _wideUnder(): boolean {
    return this.monthNarrow && !this._cardForm.narrow && !this._leavesToPage;
  }

  /**
   * Whether a finger on the list is to scroll the page: on a phone, on its side as well, but at full size
   * and in a panel the card fills, which have no page behind them. The list then keeps to one day, under
   * the weeks.
   */
  private get _leavesToPage(): boolean {
    return isPhone() && !this._host.drawnFullSize() && !this._host.fillsPanel();
  }

  /**
   * Whether the one day listed under the weeks scrolls in its room on such a card, as it does beside them,
   * rather than ending in "+N more".
   */
  private get _dayScrolls(): boolean {
    return this._wideUnder && !this.scrollsInside && this._dayFits;
  }

  /** Whether it does. */
  get listsUnder(): boolean {
    return this._underAsked && !this._short;
  }

  /**
   * Whether the month scrolls inside a card that has a height for it, which the card then keeps to: what
   * the screen leaves it, or where a month that doesn't scroll only waits for the to-do lists to close,
   * `month`'s own, since opening them never changes how tall a card is.
   */
  get keepsHeight(): MonthRender.KeptHeight {
    if (!this.scrollsInside && !this.weeksScroll && !this._dayScrolls) return false;
    return this._narrowForLists && this._standsAlone ? 'month' : 'screen';
  }

  /** Whether what is drawn with the to-do lists closed stands still: Full Month, or weeks that turn pages. */
  private get _standsAlone(): boolean {
    const config = this._host.config();
    const mode = ViewConfig.monthMode(config);
    if (mode === 'full_month') return !this._fullMonthLowAlone;
    if (mode !== 'weeks') return false;
    return !ViewConfig.scrollsOn(config, 'month') || !this._host.wantsNavigation();
  }

  /** Whether the Day List does. */
  get scrollsInside(): boolean {
    return this.listsBeside || this._underAsked;
  }

  /** Whether the height the list under the weeks has was read. */
  private _underRead = false;

  /**
   * The layout the card drew last, and whether something other than its configuration gave the card
   * its height then (`_heightGiven`), as `beforeDraw` notes them: whose events area a cold month
   * opens in.
   */
  private _drawnBefore: { readonly view: Types.EffectiveView; readonly given: boolean } | null =
    null;

  /**
   * What there is room for over that list: `whole` all six weeks and the list's least, `roomy` a list
   * of a few rows with them.
   */
  private _over = { whole: true, roomy: true };

  /** Whether a viewer asked for the whole month over the list, or for one week of it. */
  private _unfolded: boolean | null = null;

  /** Whether one week stands over the list, the one being read. */
  private _folded = false;

  /** Whether there is more than one to fold. */
  private get _folds(): boolean {
    return this.monthPageDays > 7;
  }

  /** What `scroll` says of the Day List, from its own block where it stands in for another mode. */
  private get _listScrollsOn(): boolean {
    return ViewConfig.scrollsOn(ViewConfig.smallMonthConfig(this._host.config()), 'month');
  }

  /**
   * Whether the card was given a height to go on in: its author's, the rows of a Sections dashboard, full
   * size, or the one a new card has by itself. A low one will do then, and a narrow card goes on in no
   * other. None is on a phone, whose page is to scroll.
   */
  private _isGiven(form: ViewConfig.MonthCardForm): boolean {
    return this._host.drawnFullSize() || (!this._leavesToPage && this._hasHeight(form));
  }

  /** Whether it has a height, given or by itself, rather than being told to take what a month needs. */
  private _hasHeight(form: ViewConfig.MonthCardForm): boolean {
    return (
      this._host.holdsSectionsSlot() ||
      this._host.hasMonthsHeight() ||
      ViewConfig.resolveCardSize(this._host.config(), 'month', form).height !== 'auto'
    );
  }

  /**
   * Whether Full Month gave way to the Day List for want of height, whatever the width does since: what
   * the sidebar opens by, which must not depend on the room it takes itself.
   */
  get monthTooLow(): boolean {
    return !this._fullMonthFits && ViewConfig.monthMode(this._host.config()) === 'full_month';
  }

  /** The same but for the height. */
  private get _besideAsked(): boolean {
    return (
      this.drawnMode === 'day_list' &&
      !this._besideForm.narrow &&
      !this._leavesToPage &&
      (ViewConfig.monthMode(this._host.config()) === 'day_list' || !this._form.narrow)
    );
  }

  /** Whether the card's width and height were read, before which it may turn out to draw another form. */
  private get _measured(): boolean {
    return this._monthWidthPx !== null && (this.listsBeside ? this._besideRead : this._underRead);
  }

  /** Whether the list runs through every day, rather than holding the selected one. */
  private get _runs(): boolean {
    return this.listsBeside ? this._listScrollsOn : this.listsUnder;
  }

  /** Whether a list that ends at its page goes on past it for now, as it turns to another (`turnTo`). */
  private _passes = false;

  /**
   * Whether that list goes on past its page, the weeks following it. A Full Month dashboard
   * list under the weeks ends at its page so scrolling can pass back to the dashboard, unless
   * the to-do sidebar alone moved the list there. Only as it turns does that go on too, or there would
   * be no way from one month to the next (backlog item 1176).
   */
  private get _runsOn(): boolean {
    return (
      this._runs &&
      this._host.wantsNavigation() &&
      (this._passes ||
        this.listsBeside ||
        ViewConfig.monthMode(this._host.config()) !== 'full_month' ||
        (this._narrowForLists && !this._fullMonthLowAlone) ||
        this._host.drawnFullSize() ||
        this._host.fillsPanel())
    );
  }

  /** Whether what the arrows lead to lies above and below what is shown: weeks or days that scroll on. */
  get scrollsDown(): boolean {
    return this.weeksScroll || this._runsOn;
  }

  /**
   * Whether a finger up or down on Full Month's weeks turns the month as well, where they stand still on
   * their page (backlog item 1066): on a card that scrolls on its own,
   * given a height, at full size or in a panel view, and on a phone only with a height its author gave it.
   * One that grows with the page leaves that to the page, and weeks that run past their area to their scroll.
   */
  get swipesDown(): boolean {
    if (this.drawnMode !== 'full_month' || this.scrollsDown || this._weeksOverflow) return false;
    const host = this._host;
    if (host.drawnFullSize() || host.inPanelView()) return true;
    if (!isPhone()) return this._hasHeight('wide');
    // On a phone, a height the card has by itself is the page's to scroll past: only its author's
    // own, a card_height or a Sections slot's rows, makes the card's scroll its own.
    const config = host.config();
    return host.holdsSectionsSlot()
      ? typeof gridOptions(config).rows === 'number'
      : !host.hasMonthsHeight() &&
          ViewConfig.resolveCardSize(config, 'month', 'wide').height !== 'auto';
  }

  /** Whether Full Month's weeks run past their area, which then scrolls them (`syncWeeksOverflow`). */
  private _weeksOverflow = false;

  /**
   * Reads whether Full Month's weeks run past the events area, as they do on a card lower than their
   * least height. A finger up or down has to scroll them into view then, so the weeks turn only
   * sideways (`swipesDown`). Called after every update that draws the calendar, as the card resizes, and
   * as a font or a theme moves the month's floors (`syncMonthCapacity`).
   */
  syncWeeksOverflow(): void {
    // The area of another view scrolls for reasons of its own.
    if (this._host.effectiveView() !== 'month') return;
    const area = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    const over =
      this.drawnMode === 'full_month' && area !== null && area.scrollHeight > area.clientHeight + 1;
    if (over === this._weeksOverflow) return;
    this._weeksOverflow = over;
    this._host.requestUpdate();
  }

  /** Whether other weeks can come into view than those the page starts with. */
  private get _weeksMove(): boolean {
    return this._runsOn || (this._runs && this.listsUnder && this._folded);
  }

  /** The least the day's list needs to be drawn, as last measured while it was. */
  private _listLeast: number | null = null;

  /** The calendar's width the month's form was last decided at, or null before it was measured. */
  private _monthWidthPx: number | null = null;

  /** The card's own then. */
  private _cardWidthPx: number | null = null;

  /**
   * The day Month lists after a narrow-day press, search or ordinary layout switch. Only an
   * explicit heading selection can also mark Wide Month.
   */
  monthSelection: MonthDay.MonthSelection | null = null;

  /** The heading pick while its page holds it; it may mark Month or travel to the next layout. */
  headingSelection: MonthDay.MonthSelection | null = null;

  /**
   * How many of the selected day's events a narrow month's list draws, as last fitted to its room
   * (`syncMonthListFit`), and the day they were fitted for. The list draws them on that day alone;
   * on any other it draws "+N more" alone until the card has fitted it.
   */
  monthListFit: { readonly day: string; readonly shown: number } | null = null;

  /**
   * The day a narrow month's list was drawn for in the render just made, `YYYY-MM-DD`, and how
   * many events it holds; null where no list is drawn. What `syncMonthListFit` fits.
   */
  monthListDrawn: { readonly day: string; readonly count: number } | null = null;

  /**
   * Watches what a narrow month's list is fitted from, the staged rows and the rows' box, for a
   * change of size, as a font loading, a width that changes the rows or a card that changes height
   * makes, and fits the list again from its callback (`_watchMonthList`).
   */
  private _monthListWatch: ResizeObserver | null = null;

  /** What it watches, as last drawn. */
  private _monthListWatched: ReadonlyArray<Element> = [];

  /**
   * Whether a narrow month's list that grows under a cap listens for the viewport's resize
   * (`_watchMonthList`), which moves a cap in a viewport unit without resizing anything else.
   */
  private _monthListViewportWatched = false;

  /**
   * The heights of a narrow month's "+N more" and "No events" last read, in the card's own
   * pixels, for the least the list may be (`MonthListFit.measureMonthListMin`).
   */
  private readonly _monthListParts: { more: number | null; empty: number | null } = {
    more: null,
    empty: null,
  };

  /**
   * The day a narrow month's Day List was last drawn for and the rows it drew, undefined before the
   * card had fitted it: what a to-do search's reveal waits on (`_openSearchPanel`).
   */
  monthListShownDrawn: { day: string; shown: number | undefined } | null = null;

  /** The day a narrow month's list that scrolls was last drawn for, which it scrolls back to the top on leaving. */
  private _monthListScrolledDay: string | null = null;

  /**
   * The row or "+N more" of a narrow month's list that had focus as the update began, which a
   * new fit can take away (`keepMonthListFocus`), and the day the list was drawn for then.
   */
  monthListFocus: { readonly part: HTMLElement; readonly day: string | null } | null = null;

  /**
   * Watches a wide month's three probes, which change size when a font loads or a theme changes
   * one, so the floors and the line capacity follow (`watchMonthProbes`).
   */
  private _monthProbeWatch: ResizeObserver | null = null;

  /** The probes it watches, as last drawn. */
  private _monthProbes: ReadonlyArray<HTMLElement> = [];

  /**
   * The day, `YYYY-MM-DD`, whose cell is a month's one tab stop once the keyboard, a tap, a pick
   * or a view switch (`PagesController.openOnDate`) has put it there, while it is among the rows drawn; see
   * `monthTabStop`.
   */
  monthFocusDay: string | null = null;

  /**
   * Whether focus goes to the month's tab stop once the page holding it is drawn: a key moved it,
   * maybe onto another page (`_moveMonthFocus`). Any other page asked for ends it.
   */
  monthFocusPending = false;

  /** The gridcell held before a keyboard redraw that may replace it. */
  private _monthFocusBeforeDraw: Element | null = null;

  /**
   * Whether the month's form changed while a part of it held focus, so the render drawing the new
   * form gives focus to the cell of the day that part belonged to (`keepMonthFormFocus`).
   */
  private _monthFormFocus: 'form' | 'page' | null = null;

  /** Fits a growing narrow month's list again when the viewport resizes. */
  private readonly _onMonthListViewport = (): void => {
    if (!onceBoxed(this._host.renderRoot(), this._onMonthListViewport)) this.syncMonthListFit();
  };

  /**
   * The first day of a month page's rows: at home the weeks of Month's home month
   * (`monthHomeDay`), on a page the weeks of the month holding the page's day. Month's own moves
   * key a month by its 1st; a layout switch keys it by the day it carried (`PagesController.openOnDate`). Under
   * `month → start: week` the week holding that day instead (`ViewConfig.monthPageRowsStart`),
   * which a page's key already is.
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The first row's first day, at local midnight
   */
  monthRowsStart(page: string | null, now: Date = new Date()): Date {
    return ViewConfig.monthPageRowsStart(
      page === null ? this.monthHomeDay(now) : Paging.pageStart(page),
      this._host.config(),
      this._host.cardFirstWeekday(),
    );
  }

  /**
   * The days a month page draws: six weeks, or `month → weeks` under `month → start: week`
   * (`ViewConfig.monthPageDays`).
   */
  get monthPageDays(): number {
    return ViewConfig.monthPageDays(this._host.config());
  }

  /**
   * The month the heading names and the arrows count from, where the month says it itself rather than
   * by its page. Null while a page asked for is still to come, so that quick presses add up.
   */
  get namedMonth(): Date | null {
    const read = this._readMonth;
    return read && (this._run.browsedMonth ?? read);
  }

  /** The first day of the page asked for while a turn is under way that it has to wait for, or null. */
  get pageWaiting(): Date | null {
    const then = this._turnsThen;
    if (!then || then.read !== this.monthSelection) return null;
    if (this.monthStartsAtWeek) return this.monthRowsStart(then.page);
    const day = then.picked ?? this.monthOwnDay(then.page, new Date());
    return Zone.at(Zone.year(day), Zone.month(day), 1);
  }

  /** The month of the day being read, which the weeks may be browsed away from. */
  private get _readMonth(): Date | null {
    if (!this._runsOn || this._host.effectiveView() !== 'month') return null;
    if (this._host.pageRequested() !== this._host.pageShown()) return null;
    const day = this.monthSelectedDay();
    return Zone.at(Zone.year(day), Zone.month(day), 1);
  }

  /** The page's own month, whose weeks it is loaded for. */
  private _pageMonth(page: string | null): Date {
    return Paging.majorityMonth(this._host.pageRange(page));
  }

  /**
   * Leaves the day a reader scrolled to and the weeks browsed to, for the page's own: the arrows and
   * Home may lead back to the very page the reader started from, which asking for again would do nothing.
   */
  leaveReading(): void {
    const reads = this._reading !== null && this.monthSelection === this._reading;
    if (!reads && this._run.browsedMonth === null) return;
    this.monthSelection = this._reading = null;
    this.monthFocusDay = this._put = null;
    this._host.requestUpdate();
  }

  /** The month the heading names, its 1st, on the page asked for. */
  private get _headed(): Date {
    return (
      this.pageWaiting ??
      this.namedMonth ??
      Paging.majorityMonth(this._host.pageRange(this._host.pageRequested()))
    );
  }

  /**
   * Hears that events may have changed, for the months held beside the page's own.
   *
   * @param load - `live` for a change Home Assistant pushed, `reload` for a write or a refresh
   * @param afterWrite - The write a `reload` is for (`EventUtils.advanceWriteGeneration`)
   */
  monthsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._run.runChanged(load, afterWrite);
    this._weeks.weeksChanged(load, afterWrite);
  }

  /** Whether the heading names the month of the day selected or read, whatever page that is on. */
  get namesDayRead(): boolean {
    return this._runsOn;
  }

  /** Whether the month's first row is the week holding its start date (`month → start: week`). */
  get monthStartsAtWeek(): boolean {
    return ViewConfig.monthStartsAtWeek(this._host.config());
  }

  /**
   * Whether the page asked for is a day's own month, rather than the month beside it whose first or
   * last weeks show the day too. A page that starts at a week is no month's, and holds every day.
   *
   * @param day - Any moment of the day
   * @returns True where it is
   */
  monthHolds(day: Date): boolean {
    if (this.monthStartsAtWeek) return true;
    const named = this._headed;
    return Zone.month(named) === Zone.month(day) && Zone.year(named) === Zone.year(day);
  }

  /**
   * The day Month's home is the month of (`ViewConfig.monthHomeDay`): the resolved `start_date`,
   * or today where it is unset, Tomorrow or Start of Week. Only Month reads it; every other view's
   * home starts on `PagesController.homeWindowStart`.
   *
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  monthHomeDay(now: Date): Date {
    return ViewConfig.monthHomeDay(
      this._host.homeWindowStart(now),
      ViewConfig.monthOpensToday(this._host.config().start_date),
      now,
    );
  }

  /**
   * Writes a wide month's floors, re-reads how many lines fit under a month day's date and how
   * many an event set at each `text_scale` takes, and re-renders once if either moved.
   *
   * Stable by construction. The card's height is a slot's or a declared one, known before
   * anything is drawn; the floors are read from fonts alone (`MonthRender.measureMonthFloors`)
   * and written only when they change, onto the month's style where no render binds them; and a
   * row's height follows from those, never from the capacity, so nothing the render this
   * triggers draws can change what it reads. Nothing is read while the month is not on screen
   * or not laid out, which keeps the last floors and capacity rather than collapsing them.
   */
  syncMonthCapacity(): void {
    if (!this._host.isConnected() || this._host.effectiveView() !== 'month') return;
    // Weeks on their way are measured once they are there, for which the card is drawn again.
    if (this._paged.moves) return;

    // Floors a font or a theme raised can push the weeks past a low card, which the check after the
    // last draw could not see (`syncWeeksOverflow`).
    if (this._writeMonthFloors()) this.syncWeeksOverflow();
    this._syncWeeks();
    const scaleLines = MonthRender.measureMonthScaleLines(this._host.renderRoot());
    const scalesMoved =
      scaleLines !== null &&
      (scaleLines.size !== this.monthScaleLines.size ||
        [...scaleLines].some(([scale, lines]) => this.monthScaleLines.get(scale) !== lines));
    if (scalesMoved) {
      Logger.debug(`Month lines by text scale: ${JSON.stringify(Object.fromEntries(scaleLines))}`);
      this.monthScaleLines = scaleLines;
    }
    const next = MonthRender.measureMonthCapacity(this._host.renderRoot());
    const capacityMoved = next !== null && next !== this.monthCapacity;
    if (capacityMoved) {
      Logger.debug(`Month line capacity ${this.monthCapacity} -> ${next}`);
      this.monthCapacity = next;
    }
    const dateLines = MonthRender.measureMonthDateLines(this._host.renderRoot());
    const datesMoved = dateLines !== null && dateLines !== this.monthDateLines;
    if (datesMoved) this.monthDateLines = dateLines;
    if (scalesMoved || capacityMoved || datesMoved) this._host.requestUpdate();
  }

  /**
   * Writes a wide month's floors on it (`MonthRender.MONTH_FLOOR_PROPERTIES`), straight onto its
   * style and only where they changed, as `_writeMonthListMin` writes the day list's least, so it
   * costs no render. A month not laid out writes nothing and keeps what it had, or the
   * stylesheet's estimate before the first.
   *
   * @returns Whether it wrote a floor
   */
  private _writeMonthFloors(): boolean {
    const month = this._host
      .renderRoot()
      .querySelector<HTMLElement>('.month-container:not(.month-narrow)');
    const floors = month ? MonthRender.measureMonthFloors(month) : null;
    if (!month || !floors) return false;
    let wrote = false;
    if (this._weeks.leastPx !== floors.week) {
      this._weeks.leastPx = floors.week;
      this.syncMonthRoom();
    }
    for (const key of ['week', 'month'] as const) {
      const value = `${floors[key]}px`;
      const property = MonthRender.MONTH_FLOOR_PROPERTIES[key];
      if (month.style.getPropertyValue(property) !== value) {
        month.style.setProperty(property, value);
        wrote = true;
      }
    }
    return wrote;
  }

  /**
   * Watches a wide month's three probes for a change of size, as a font loading or a theme makes,
   * and syncs the floors and the capacity from its callback. Re-aimed whenever the probes drawn
   * are other elements, as after a switch between the forms; no month, no watch.
   */
  watchMonthProbes(): void {
    const probes =
      this._host.isConnected() && this._host.effectiveView() === 'month'
        ? [
            ...this._host
              .renderRoot()
              .querySelectorAll<HTMLElement>(
                `.month-container > .${MonthRender.MONTH_PROBE_CLASS}`,
              ),
          ]
        : [];
    if (
      probes.length === this._monthProbes.length &&
      probes.every((probe, index) => probe === this._monthProbes[index])
    ) {
      return;
    }
    this.stopMonthProbes();
    this._monthProbes = probes;
    if (probes.length === 0 || typeof ResizeObserver === 'undefined') return;
    // Weeks on their way in reach past their area, which would read as weeks that have to scroll.
    this._monthProbeWatch = watchSizes(() => this._host.atRest(() => this.syncMonthCapacity()));
    for (const probe of probes) this._monthProbeWatch.observe(probe);
  }

  /** Stops watching a wide month's probes. */
  stopMonthProbes(): void {
    this._monthProbeWatch?.disconnect();
    this._monthProbeWatch = null;
    this._monthProbes = [];
  }

  /**
   * Fits a narrow month's list to its room: measures the day's rows, staged beside the list, and
   * the room (`MonthListFit.measureMonthList`), decides how many fit (`MonthListFit.fitMonthList`),
   * and re-renders once if that is another number or another day than the list draws. Called
   * after every update, and from a resize observer on what the fit is read from
   * (`_watchMonthList`), so a font that loads, a width that changes the rows or a card that changes
   * height fits it again before the frame is painted.
   *
   * Stable by construction. The rows are staged whatever the list draws, and the room is the rows'
   * box, which the list's flexible height sets whatever is in it; a list that grows under a cap
   * takes the cap less everything else, which the rows it draws do not change either. So the
   * render this triggers reads the same and fits the same. Nothing is read while the list is not
   * on screen or not laid out: the list keeps its last fit, and a day it has not fitted draws
   * "+N more" alone until it is shown.
   */
  syncMonthListFit(): void {
    const { moves } = this._pagedDay;
    if (!moves) this._syncShortSlot();
    const drawn = this._host.isConnected() ? this.monthListDrawn : null;
    // A list that scrolls lists every row, so there is nothing to fit.
    if (this._monthListScrolls) {
      this._watchMonthList();
      if (!drawn) return;
      this._writeMonthListMin();
      this._syncMonthListScroll(drawn.day);
      return;
    }
    this._watchMonthList();
    if (!drawn) return;
    this._writeMonthListMin();
    const { count } = drawn;
    if (count === 0) return;
    // One that grows is as tall as what it holds, which is anywhere but in its place while it moves: as many
    // as the day before shows then.
    const isHeld = moves && this.monthListGrows;
    const geometry = isHeld
      ? null
      : MonthListFit.measureMonthList(this._host.renderRoot(), this.monthListGrows);
    if (!geometry && !isHeld) return;
    const shown = geometry
      ? MonthListFit.fitMonthList(geometry)
      : Math.min(count, this.monthListFit?.shown ?? 0);
    // A pick held in the list this render drew waits for this fit, the first made after it, and
    // the next render rings its row or routes it behind "+N more" (`_syncSearchRing`).
    const ring = this._host.searchRing();
    const settlesRing = ring !== null && this._host.searchRingPending() && !ring.listFitted;
    if (ring && settlesRing) ring.listFitted = true;
    const fit = this.monthListFit;
    if (fit?.day === drawn.day && fit.shown === shown) {
      if (settlesRing) this._host.requestUpdate();
      return;
    }
    Logger.debug(`Month list ${drawn.day}: ${shown} of ${count} events fit`);
    this.monthListFit = { day: drawn.day, shown };
    this._host.requestUpdate();
  }

  /**
   * Decides whether the card is too low for the day's list under its weeks: where its height is given
   * or written, and what the weeks leave cannot hold the day's name, one row and "+N more". Then the
   * weeks stand alone, as many whole ones as fit and the rest scrolled to, and a press on a day opens
   * the Day Panel. The weeks are as tall either way and the card's height is no form's, so the answer
   * never moves what it was read from.
   */
  private _syncShortSlot(): void {
    if (!this._host.isConnected() || !this.drawsNarrowMonth) return;
    const root = this._host.renderRoot();
    const area = root.querySelector<HTMLElement>('.content-container');
    if (this._underAsked) {
      if (area) this._syncUnder(area);
      return;
    }
    this._underRead = false;
    const month = area?.querySelector<HTMLElement>(':scope > .month-container.month-narrow');
    if (!area || !month || !(month.offsetHeight > 0)) return;
    const definite =
      this._host.holdsSectionsSlot() ||
      ViewConfig.resolveCardSize(this._host.config(), 'month', 'narrow').height !== 'auto';
    const room = EventsRoom.withoutPadding(area, area.clientHeight);
    const names = month.querySelector<HTMLElement>(':scope > .month-weekdays')?.offsetHeight ?? 0;
    const weeks = [...month.querySelectorAll<HTMLElement>('.month-week')];
    const week = weeks[0]?.offsetHeight ?? 0;
    if (!this._short) {
      const least = MonthListFit.measureMonthListMin(root, this._monthListParts);
      if (least !== null)
        this._listLeast = least + (this._monthListParts.more ?? UI.MONTH_LIST_ROW);
    }
    const short =
      definite &&
      !this.monthListGrows &&
      this._listLeast !== null &&
      week > 0 &&
      room - names - week * weeks.length < this._listLeast;
    const box = month.querySelector<HTMLElement>(':scope > .month-weeks');
    if (short && box) {
      const whole = Math.max(1, Math.min(weeks.length, Math.floor((room - names - 1) / week)));
      // And what the week before keeps above the first one, where there is room for it.
      const before = whole < weeks.length ? MonthRender.MONTH_WEEK_BEFORE : 0;
      const height = `${Math.min(whole * week + before, Math.max(week, room - names - 1))}px`;
      if (box.style.maxHeight !== height) box.style.maxHeight = height;
      this._showSelectedWeek(box, weeks);
    }
    this._setShort(short);
  }

  private _setShort(short: boolean): void {
    if (short === this._short) return;
    Logger.debug(`Month ${short ? 'has no room for its day list' : 'lists its day again'}`);
    this._holdMonthFocus();
    this._short = short;
    this._host.requestUpdate();
  }

  /**
   * Decides how much of the month stands over a list that runs on: the weeks as many as the viewer
   * asked for, or else all of them while they leave the list a few rows. The card has a height of its
   * own and the weeks are as tall either way, so neither moves what it was decided by. Where not even
   * one week leaves room for a row, the weeks stand alone, as without such a list.
   *
   * @param area - The events area
   */
  private _syncUnder(area: HTMLElement): void {
    // Every size is read before anything is written, so the reads lay the card out once, and what is
    // written is written only where it moved, so a draw that changes nothing dirties nothing.
    const side = area.querySelector<HTMLElement>('.month-under > .month-side');
    const button = area.querySelector<HTMLElement>('.month-fold')?.offsetWidth ?? 0;
    const month = area.querySelector<HTMLElement>('.month-container.month-narrow');
    const names = month?.querySelector<HTMLElement>(':scope > .month-weekdays')?.offsetHeight ?? 0;
    const height = area.clientHeight;
    // Last of the reads, since it writes the week's height once it has measured one.
    const week =
      this._run.weekPx() || (month?.querySelector<HTMLElement>('.month-week')?.offsetHeight ?? 0);
    // What the day's name leaves the button in its line.
    const foldRoom = `${button && button + 8}px`;
    if (side && side.style.getPropertyValue(FOLD_ROOM) !== foldRoom) {
      side.style.setProperty(FOLD_ROOM, foldRoom);
    }
    if (!month || week === 0) return;
    // A pixel for the rule under the weeks.
    const room = EventsRoom.withoutPadding(area, height) - names - 1;
    const { whole } = this._over;
    const left = room - (week * this.monthPageDays) / 7;
    this._over = { whole: left >= underRows(1), roomy: left >= underRows(3) };
    this._underRead = true;
    // The button goes or comes, and what had focus on it goes on to the day being read.
    if (whole !== this._over.whole) {
      const held = this._host.focusedInCard();
      if (held?.matches('.month-fold')) this._focusGoes = held;
      this._host.requestUpdate();
    }
    this._setShort(room - week < underRows(1) + (this._short ? UI.MONTH_LIST_ROW / 2 : 0));
    this._fold(false);
  }

  /**
   * Folds a cold month over a list that runs on under it before the weeks are first drawn, where it
   * is plainly too low for a row of that list: from the room the layout drawn before leaves, and the
   * height Month's fonts give a week. So such a month draws folded at once, not whole and then folded
   * in a second update. That room is Month's only where Year was drawn before it and the card keeps
   * the very height it had (`_roomCarries`), and a month is folded here only where it is short by
   * more than half a row of the list, which leaves room for what the estimate misses. Anything else,
   * and a font size not in plain pixels, is left to the weeks' own measure once drawn
   * (`_syncUnder`), which also sets right what this misjudged, at the cost of the second update it
   * always took.
   *
   * @param before - What the card drew last, or null before its first draw
   */
  private _foldBeforeDraw(before: typeof this._drawnBefore): void {
    if (this._underRead || !this._host.isConnected() || !this.drawsNarrowMonth) return;
    if (!this._underAsked || !this._roomCarries(before)) return;
    const area = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    const config = ViewConfig.resolveEffectiveConfig(this._host.config(), 'month');
    const day = plainPx(config.day_font_size);
    const weekday = plainPx(config.weekday_font_size);
    const height = area?.clientHeight ?? 0;
    if (!area || day === null || weekday === null || !(height > 0)) return;
    const week = Math.ceil(UNDER_WEEK.px + UNDER_WEEK.day * day);
    const names = Math.ceil(UNDER_NAMES.weekday * weekday) + UNDER_NAMES.px;
    const room = EventsRoom.withoutPadding(area, height) - names - 1;
    if (room - (week * this.monthPageDays) / 7 + UI.MONTH_LIST_ROW / 2 >= underRows(1)) return;
    this._over = { whole: false, roomy: false };
    this._fold(false);
  }

  /**
   * Whether the events area on screen is as tall as the month's will be: the layout drawn before is
   * Year, the card wrote for its height there exactly what it writes for Month now, a height among
   * it, and nothing of Year's own stands over its events (`_chromeCarries`). Never from another
   * layout, whose own parts over its events no list of them can be sure to name, and never where a
   * dashboard's slot, full size or the month's own height for its weeks gives the card its height,
   * then or now, which may differ from one layout to the next.
   *
   * @param before - What the card drew last
   */
  private _roomCarries(before: typeof this._drawnBefore): boolean {
    if (before?.view !== 'year' || before.given || this._heightGiven) return false;
    const card = this._host.renderRoot().querySelector<HTMLElement>('ha-card');
    const size = this._host.monthCardSize();
    if (!card || !size.height || !this._chromeCarries(card)) return false;
    const as = document.createElement('div').style;
    return CARD_SIZE.every((key) => {
      as.setProperty(key, size[key] ?? '');
      return card.style.getPropertyValue(key) === as.getPropertyValue(key);
    });
  }

  /**
   * Whether the events area Year drew is as tall as the month's will be, beyond the card's height:
   * it sits in the card itself, not beside to-do lists, and no list can bring Month a dock either;
   * no Now & Next or fetch-error rows stand over it, which Month may not draw; Year capped it at no
   * `max_height`, which Month doesn't apply; and Month draws the same title and toolbar.
   *
   * @param card - The card as Year drew it
   */
  private _chromeCarries(card: HTMLElement): boolean {
    const area = card.querySelector<HTMLElement>(':scope > .content-container');
    if (!area || card.querySelector('.now-next, .fetch-error')) return false;
    if (!['', 'none'].includes(card.style.getPropertyValue('--calendar-card-max-height').trim())) {
      return false;
    }
    if (this._host.todoSetup().kind !== 'none') return false;
    const config = this._host.config();
    const month = ViewConfig.resolveEffectiveConfig(config, 'month');
    return (
      month.title === config.title &&
      JSON.stringify(month.toolbar) === JSON.stringify(config.toolbar)
    );
  }

  /** Whether a dashboard's slot, full size or the month's height for its weeks sizes the card. */
  private get _heightGiven(): boolean {
    return (
      this._host.holdsSectionsSlot() || this._host.drawnFullSize() || this._host.hasMonthsHeight()
    );
  }

  /**
   * Folds the month to the week being read, or shows it whole again.
   *
   * @param pressed - Whether a viewer asked for it, which slides, and waits for nothing
   */
  private _fold(pressed: boolean): void {
    const folded = this._folds && (!this._over.whole || !(this._unfolded ?? this._over.roomy));
    if (folded === this._folded || this._short) return;
    const held = this._host.focusedInCard();
    const day = held === null ? undefined : Activation.monthCellOn(held);
    // The keyboard may be on a week that would go, which waits while the list has room for a row.
    const waits = folded && !pressed && this._over.whole;
    if (day !== undefined && waits && held!.matches(':focus-visible')) return;
    Logger.debug(
      `Month over its list: ${folded ? 'one week' : 'whole'} (${JSON.stringify(this._over)})`,
    );
    this._folded = folded;
    const read = this.monthSelectedDay();
    this._run.foldRun(folded ? 1 : this.monthPageDays / 7, read, pressed);
    if (day !== undefined && pressed) {
      this.monthFocusDay = null;
      // Not every browser gives a button focus for a press, and the date's week may be out of view now.
      const button = this._host.renderRoot().querySelector<HTMLElement>('.month-fold');
      button?.focus({ preventScroll: true });
    } else if (day !== undefined && folded) {
      // A date in another week hands its focus to its weekday in the one that stays.
      const start = ViewConfig.monthRowsStart(read, this._host.cardFirstWeekday());
      const column = FormatUtils.getCalendarDayDiff(start, new Date(day));
      const next = Dates.addDays(start, ((column % 7) + 7) % 7);
      this.monthFocusDay = FormatUtils.getLocalDateKey(next);
      this.monthCellFor(next)?.focus({ preventScroll: true });
      this._focusGoes = this._host.focusedInCard();
    }
    this._sayWeeks();
    this._host.requestUpdate();
  }

  private readonly _toggleFold = (): void => {
    this._unfolded = this._folded;
    this._fold(true);
  };

  /**
   * The day whose week a low card last brought into view, and how, so a reader's scroll stays: where a
   * reader left the weeks, by the week at the top and how far into it (`anchor`), read at each of their
   * scrolls, and where the box was scrolled as that was read.
   */
  private _weekShown: {
    key: string;
    height: number;
    top: number;
    box: HTMLElement;
    anchor: WeekAnchor | null;
  } | null = null;

  /** The boxes of weeks whose scrolls are heard, when a reader last scrolled one, and whether it was put back since. */
  private _weekBoxes = new WeakSet<HTMLElement>();
  private _weeksBrowsed = -Infinity;
  private _weeksKept = false;
  private _weeksWheeled = -Infinity;

  /** Reads where a reader has the weeks at each scroll of theirs, before anything is drawn anew. */
  private _hearWeeks(box: HTMLElement): void {
    if (this._weekBoxes.has(box)) return;
    this._weekBoxes.add(box);
    box.addEventListener(
      'scroll',
      () => {
        const shown = this._weekShown;
        // The card's own write.
        if (shown?.box !== box || Math.abs(box.scrollTop - shown.top) <= 1) return;
        shown.anchor = weekAnchor(box, [...box.querySelectorAll<HTMLElement>('.month-week')]);
        shown.top = box.scrollTop;
        this._weeksBrowsed = performance.now();
      },
      { passive: true },
    );
    // A press, a touch or a key starts another gesture; a wheel only after a quiet, as a trackpad's
    // gesture sends one with each of its moves.
    for (const type of ['touchstart', 'pointerdown', 'keydown'])
      box.addEventListener(type, () => (this._weeksKept = false), { passive: true });
    box.addEventListener(
      'wheel',
      () => {
        const now = performance.now();
        if (now - Math.max(this._weeksBrowsed, this._weeksWheeled) >= LANDING.quiet)
          this._weeksKept = false;
        this._weeksWheeled = now;
      },
      { passive: true },
    );
  }

  /**
   * Brings the selected day's week into view on a low card, once per day selected or page shown, or
   * where the weeks' box is another one (backlog item 1077: `reveal`). A reader who scrolled the weeks
   * since keeps their place, part of a week and all, as the box or the weeks are drawn another size, and
   * is never taken back to the selected week (`adjust`): written only where the week they read moved,
   * and once a gesture while the browser carries it on. One who didn't still has the selected week kept
   * in view as the box is another height. A reader's own scroll is never written over (`browse`).
   *
   * @param box - What scrolls them
   * @param weeks - Its weeks
   */
  private _showSelectedWeek(box: HTMLElement, weeks: ReadonlyArray<HTMLElement>): void {
    const selected = this.monthSelectedDay();
    const key = `${this._host.pageShown()} ${FormatUtils.getLocalDateKey(selected)}`;
    const height = box.clientHeight;
    const shown =
      this._weekShown?.key === key && this._weekShown.box === box ? this._weekShown : null;
    this._hearWeeks(box);
    if (shown) {
      // Scrolled where no scroll was heard yet: where it is now is the place.
      if (Math.abs(box.scrollTop - shown.top) > 1) shown.anchor = weekAnchor(box, weeks);
      if (shown.anchor) {
        const { row: index, offset, pitch, rowTop } = shown.anchor;
        const row = weeks[index];
        if (row) {
          const [now, tall] = [row.offsetTop - weeks[0].offsetTop, row.offsetHeight];
          const scaled = pitch > 0 && tall !== pitch ? offset * (tall / pitch) : offset;
          const target = now + scaled;
          const moved = (now !== rowTop || tall !== pitch) && Math.abs(target - box.scrollTop) >= 1;
          if (moved && !this._mayKeepWeeks()) shown.anchor = weekAnchor(box, weeks);
          else {
            if (moved) box.scrollTop = target;
            shown.anchor = { row: index, offset: scaled, pitch: tall, rowTop: now };
          }
        }
        shown.height = height;
        shown.top = box.scrollTop;
        return;
      }
      if (shown.height === height) return;
    }
    const start = this.monthRowsStart(this._host.pageShown());
    const row = weeks[Math.floor(FormatUtils.getCalendarDayDiff(start, selected) / 7)];
    if (!row) return;
    const top = row.offsetTop - weeks[0].offsetTop;
    // From where the box is on a press on the same page; else from the top, as WebKit can leave a box
    // that has just begun to scroll at its end.
    const from = !shown && this._weekShown?.box === box ? box.scrollTop : 0;
    const inView = top >= from && top + row.offsetHeight <= from + height;
    // Else under what the week before keeps.
    const target = inView ? from : Math.max(0, top - MonthRender.MONTH_WEEK_BEFORE);
    if (target !== box.scrollTop) box.scrollTop = target;
    this._weekShown = { key, height, top: box.scrollTop, box, anchor: null };
  }

  /** Whether the weeks may be put back where their reader had them: once a gesture while it carries on. */
  private _mayKeepWeeks(): boolean {
    if (performance.now() - this._weeksBrowsed >= LANDING.quiet) return true;
    if (this._weeksKept) return false;
    this._weeksKept = true;
    return true;
  }

  /**
   * Whether a narrow month's list lists every event of its day and scrolls them in its room, under
   * weeks that stay where they are, rather than listing the ones that fit and "+N more": in the
   * overlay, where the card is all the screen shows, so the room under its weeks is all the
   * list can have, and nothing outside the card scrolls for a scroll inside it to fight, and beside
   * the weeks. On a dashboard the page scrolls, and on a phone a list under the weeks that scrolled
   * inside it would take the page's scroll wherever a finger landed on it.
   */
  private get _monthListScrolls(): boolean {
    return (
      this.drawsNarrowMonth &&
      !this.weeksAlone &&
      (this.scrollsInside || this._dayScrolls || this._host.overlayFrame() !== undefined)
    );
  }

  /**
   * Brings a narrow month's list that scrolls to its top when it is drawn for another day.
   *
   * @param day - The day the list is drawn for, `YYYY-MM-DD`
   */
  private _syncMonthListScroll(day: string): void {
    const box = this._monthListScroller;
    if (!box || this._monthListScrolledDay === day) return;
    this._monthListScrolledDay = day;
    box.scrollTop = 0;
  }

  /** A narrow month's list that scrolls, where one is drawn. */
  private get _monthListScroller(): HTMLElement | null {
    return this._host
      .renderRoot()
      .querySelector<HTMLElement>(
        `.month-day-list > .month-day-list-rows.${MonthRender.MONTH_LIST_SCROLLS_CLASS}`,
      );
  }

  /**
   * Whether a narrow month's list grows with its day under a cap, rather than taking a fixed room:
   * never in a Sections slot, which the card fills (`MonthRender.monthNarrowGrows`).
   */
  get monthListGrows(): boolean {
    return (
      this.drawsNarrowMonth &&
      !this.scrollsInside &&
      !this._dayScrolls &&
      !this._host.holdsSectionsSlot() &&
      MonthRender.monthNarrowGrows(this._host.config())
    );
  }

  /**
   * Writes the least a narrow month's list may be on it (`MonthRender.MONTH_LIST_MIN_PROPERTY`),
   * straight onto its style and only when it changed, as `_writeMonthFloors` writes a wide
   * month's floors, so it costs no render. A list not laid out writes nothing and keeps what it
   * had, or the stylesheet's estimate before the first.
   */
  private _writeMonthListMin(): void {
    const list = this._host.renderRoot().querySelector<HTMLElement>('.month-day-list');
    const least = list
      ? MonthListFit.measureMonthListMin(this._host.renderRoot(), this._monthListParts)
      : null;
    if (!list || least === null) return;
    const value = `${least}px`;
    if (list.style.getPropertyValue(MonthRender.MONTH_LIST_MIN_PROPERTY) !== value) {
      list.style.setProperty(MonthRender.MONTH_LIST_MIN_PROPERTY, value);
    }
  }

  /**
   * Watches what a narrow month's list is fitted from for a change of size: the staged rows, and
   * the rows' box where it is the room. A list that grows under a cap leaves its box out, as that
   * changes with every fit and sets nothing. A list that scrolls stages nothing. Re-aimed whenever those are other elements, as after a day without events or a switch of form;
   * no list, no watch.
   *
   * A growing list's room is its cap, which no box here follows. A cap that clamps the card, or
   * stops clamping it, resizes the card, which the card's own resize observer hears
   * (`_startWidthObserver`); one in a viewport unit moves with the viewport, so the list also
   * listens for the window's resize while it grows. A cap a CSS variable moves without resizing
   * anything is fitted again on the next render, which reads it afresh; nothing polls for it.
   */
  private _watchMonthList(): void {
    const targets: Element[] = [];
    if (this._host.isConnected() && this.monthListDrawn) {
      const staged = this._host
        .renderRoot()
        .querySelector(`.${MonthRender.MONTH_LIST_PROBE_CLASS} > .month-day-table`);
      const box = this.monthListGrows
        ? null
        : this._host.renderRoot().querySelector('.month-day-list > .month-day-list-rows');
      if (staged) targets.push(staged);
      if (box) targets.push(box);
    }
    const grows = targets.length > 0 && this.monthListGrows;
    if (
      targets.length === this._monthListWatched.length &&
      targets.every((target, index) => target === this._monthListWatched[index]) &&
      grows === this._monthListViewportWatched
    ) {
      return;
    }
    this.stopMonthList();
    this._monthListWatched = targets;
    if (targets.length === 0 || typeof ResizeObserver === 'undefined') return;
    this._monthListWatch = watchSizes(() => this.syncMonthListFit());
    for (const target of targets) this._monthListWatch.observe(target);
    if (grows) {
      window.addEventListener('resize', this._onMonthListViewport);
      this._monthListViewportWatched = true;
    }
  }

  /** The weekdays in the letters they were found to fit in, or undefined for the short names. */
  private _weekdayNames(): ReadonlyArray<string> | undefined {
    return this._weekdayStep === 0 ? undefined : this._weekdayForms()[this._weekdayStep];
  }

  /** The band of the Month form the viewer is leaving for Day. */
  dayWeekdays(): MonthRender.DayWeekdays {
    const config = this._host.effectiveConfig();
    const narrow = this.monthNarrow;
    return {
      config,
      narrow,
      gutter: narrow && config.show_week_numbers !== null,
      names: narrow ? this._weekdayNames() : undefined,
    };
  }

  /**
   * The short names and their shorter forms, each shorter than the last: Catalan's own shortest ("dl.")
   * isn't. Worked out once for a language.
   */
  private _weekdayForms(): ReadonlyArray<string>[] {
    const language = this._host.effectiveLanguage();
    if (this._weekdaysIn?.language !== language) {
      const { daysOfWeek } = Localize.getTranslations(language);
      const shorter = weekdayForms(daysOfWeek, language).map(({ names }) => names);
      const longest = (names: ReadonlyArray<string>) =>
        Math.max(...names.map((name) => name.length));
      const forms = [daysOfWeek, ...shorter].filter(
        (names, at) => at < 2 || longest(names) < longest(shorter[at - 2]),
      );
      this._weekdaysIn = { language, forms };
    }
    return this._weekdaysIn.forms;
  }

  /**
   * Follows a small month's weekdays after every update: their row's size, which a theme's text changes
   * without one, and their font and language here. A draw that changes none of it measures nothing.
   */
  syncWeekdays(): void {
    const row = this._host.isConnected()
      ? this._host.renderRoot().querySelector<HTMLElement>('.month-narrow > .month-weekdays')
      : null;
    if (row !== this._weekdayRow) {
      this.stopWeekdays();
      this._weekdayRow = row;
      if (row && typeof ResizeObserver !== 'undefined') {
        this._weekdayWatch = watchSizes(() => this.fitWeekdays());
        this._weekdayWatch.observe(row);
      }
      if (row) this._host.watchToolbarFonts();
    }
    const cell = row?.querySelector('.month-weekday');
    if (!cell) return;
    const { fontFamily, fontSize, fontWeight, letterSpacing } = getComputedStyle(cell);
    const text = [
      this._host.effectiveLanguage(),
      fontFamily,
      fontSize,
      fontWeight,
      letterSpacing,
    ].join('|');
    if (text === this._weekdayText) return;
    this._weekdayText = text;
    this.fitWeekdays();
  }

  /**
   * Draws a small month's weekdays in fewer letters where one would be cut, as text a device enlarges
   * is: "T…" names two days. All seven take the longest form they fit in, by the width of every form in
   * their own font and never by the one drawn, so the way they came to a width makes no difference.
   */
  fitWeekdays(): void {
    const cell = this._weekdayRow?.querySelector<HTMLElement>('.month-weekday');
    const room = cell?.getBoundingClientRect().width ?? 0;
    if (!cell || room <= 0) return;
    const forms = this._weekdayForms();
    const probe = document.createElement('span');
    probe.dataset.probe = '';
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
    for (const name of forms.flat()) {
      const word = document.createElement('span');
      word.textContent = name;
      probe.append(word, ' ');
    }
    cell.append(probe);
    const widths = [...probe.children].map((word) => word.getBoundingClientRect().width);
    probe.remove();
    // WebKit tells of a font that arrived by this promise alone.
    if (document.fonts?.status === 'loading' && !this._weekdayFont) {
      this._weekdayFont = true;
      void document.fonts.ready.then(() => {
        this._weekdayFont = false;
        const fit = () => this.fitWeekdays();
        if (!onceBoxed(this._host.renderRoot(), fit)) fit();
      });
    }
    // A browser rounds both to a fraction of a pixel.
    const fits = forms.findIndex((names, form) =>
      names.every((_, day) => widths[form * 7 + day] < room + 0.05),
    );
    const step = fits === -1 ? forms.length - 1 : fits;
    if (step === this._weekdayStep) return;
    this._weekdayStep = step;
    this._host.requestUpdate();
  }

  /** Stops following the weekdays, leaving their form. */
  stopWeekdays(): void {
    this._weekdayWatch?.disconnect();
    this._weekdayWatch = null;
    this._weekdayRow = null;
    this._weekdayText = '';
  }

  /** Stops watching a narrow month's list, and the viewport for it, leaving its fit. */
  stopMonthList(): void {
    this._monthListWatch?.disconnect();
    this._monthListWatch = null;
    this._monthListWatched = [];
    if (this._monthListViewportWatched) {
      window.removeEventListener('resize', this._onMonthListViewport);
      this._monthListViewportWatched = false;
    }
  }

  /**
   * The row or "+N more" of a narrow month's list that has focus, or null: anything focused in
   * its rows' box, which a new fit can take away.
   */
  focusedMonthListPart(): HTMLElement | null {
    const active = this._host.focusedInCard();
    return active instanceof HTMLElement && active.closest('.month-day-list > .month-day-list-rows')
      ? active
      : null;
  }

  /**
   * Whether the render just made took away the row or "+N more" of a narrow month's list that had
   * focus, leaving focus nowhere in the card, as a new fit or a to-do that leaves can; and whether
   * the list still lists the day it did then. Read before the to-dos' rows play, which put back a
   * copy of a row that left.
   *
   * @returns Null where it was not taken
   */
  monthListFocusTaken(): { readonly sameDay: boolean } | null {
    const before = this.monthListFocus;
    this.monthListFocus = null;
    if (!before || before.part.isConnected || this._host.shadowRoot()?.activeElement) return null;
    return { sameDay: before.day !== null && before.day === this.monthListDrawn?.day };
  }

  /**
   * Gives focus a place to go once the render just made took away the row or "+N more" of a narrow
   * month's list that had it (`monthListFocusTaken`): the list's "+N more", which now stands for
   * that row, else the selected day's cell, without scrolling; in a list that runs on its own day
   * (`_keepFocus`). Nothing when anything in the card
   * holds focus, as a to-do's chain may have given it on the day still listed (spec §13.3).
   */
  keepMonthListFocus(): void {
    this._keepFocus();
    if (this._host.shadowRoot()?.activeElement) return;
    const more = this._host
      .renderRoot()
      .querySelector<HTMLElement>('.month-day-list > .month-day-list-rows > .month-day-list-more');
    const target =
      more ?? (this.drawsNarrowMonth ? this.monthCellFor(this.monthSelectedDay()) : null);
    target?.focus({ preventScroll: true });
  }

  /**
   * Decides the month's form at the card's width, by the one rule every layout's wide form
   * takes (`WideLine.WideForm`) on Month's line, which `month → min_day_width` moves. Its own
   * state, apart from shedding columns and from List's fallback, neither of which a month uses.
   * Decided whatever the view, so a switch to month draws the form the width asks for at once;
   * and from the calendar's width alone. A form can move that width only by its height, as the
   * page's scroll bar comes or goes, which the line's band outlasts.
   *
   * @param widthPx - The calendar's width, or the width last measured
   * @param cardPx - The card's own, the to-do lists beside the calendar included
   * @returns Whether the form changed
   */
  syncMonthForm(
    widthPx: number | null = this._monthWidthPx,
    cardPx: number | null = this._cardWidthPx,
  ): boolean {
    this._monthWidthPx = widthPx;
    this._cardWidthPx = cardPx;
    if (widthPx === null || cardPx === null) return false;
    const beside = this.listsBeside;
    const under = this._underAsked;
    const read = this._runsOn ? this.monthSelectedDay() : null;
    this._cardForm.fit(cardPx);
    this._besideForm.fit(widthPx);
    const line = ViewConfig.monthWideLine(this._host.config());
    this._aloneForm.fit(cardPx, line);
    if (widthPx >= cardPx && !this._aloneForm.narrow) this._form.forget();
    const moved = this._form.fit(widthPx, line);
    if (!moved && beside === this.listsBeside && under === this._underAsked) return false;
    Logger.debug(`Month ${this.monthNarrow ? 'narrow' : 'wide'} at ${Math.round(widthPx)}px`);
    this._holdMonthFocus();
    this._keepReading(read);
    return true;
  }

  /**
   * Turns to the day being read where the list stops running on and the card's page doesn't hold it, so
   * the form that comes shows that day: to its month, or among weeks to its own week, which the month's
   * first may be weeks away from. A reader need not have come to rest, nor the day's events be there.
   * Only while a month is drawn: in another layout the day read is that one's to keep.
   *
   * @param day - The day read before the form changed, or null where no list ran
   */
  private _keepReading(day: Date | null): void {
    if (day === null || this._runs || this._host.effectiveView() !== 'month') return;
    if (Paging.rangeContains(this._host.pageRange(this._host.pageShown()), day)) return;
    const first = Zone.at(Zone.year(day), Zone.month(day), 1);
    this._host.goToPage(this.monthStartsAtWeek ? day : first);
    this._back = this.monthStartsAtWeek ? { page: this._host.pageRequested() } : null;
    this.monthSelection = MonthDay.monthSelectionOf(day, this._host.pageRequested());
  }

  /**
   * Notes the day of the month's part that holds focus as its form is about to change, which
   * draws every part afresh: a day's cell, a wide day's line or "+N more", or anything in a narrow
   * month's list, which belongs to the day selected. That day becomes the tab stop, and its cell
   * takes focus once the new form is drawn (`keepMonthFormFocus`). Nothing when focus is anywhere
   * else, in the card or out of it.
   */
  private _holdMonthFocus(): void {
    if (this._host.effectiveView() !== 'month') return;
    const active = this._host.focusedInCard();
    if (!(active instanceof HTMLElement)) return;
    let day: Date | null = null;
    const cell = Activation.monthCellOn(active);
    if (cell !== undefined) {
      day = new Date(cell);
    } else if (active.closest('.month-day-list, .month-days, .month-foot')) {
      // The day selected, which the next form goes on listing, though a reader may have scrolled away
      // from what has focus.
      day = this.monthSelectedDay();
    } else if (active.closest('.month-container')) {
      const key = MonthRender.monthItemDay(active.id);
      day = key === null ? null : Paging.pageStart(key);
    }
    if (day === null) return;
    this.monthFocusDay = FormatUtils.getLocalDateKey(day);
    this._monthFormFocus = 'form';
  }

  /** Has the month about to be drawn take focus on a day, once its page is, if nothing else has it. */
  takeFocusOn(day: Date): void {
    this.monthFocusDay = FormatUtils.getLocalDateKey(day);
    this._monthFormFocus = 'page';
  }

  /**
   * Gives focus to the cell of the day whose part held it as the month's form changed
   * (`_holdMonthFocus`), where the new form's render left focus nowhere in the card. The cell is
   * drawn in either form, as the rows are the same six weeks. Called after every update.
   */
  keepMonthFormFocus(): void {
    if (!this._monthFormFocus) return;
    // The month before may hold the day as well, in a cell that is another day's once this one is in.
    if (this._monthFormFocus === 'page' && this._host.pageRequested() !== this._host.pageShown()) {
      return;
    }
    const cell =
      this._host.effectiveView() === 'month' && this.monthFocusDay !== null
        ? this.monthCellFor(Paging.pageStart(this.monthFocusDay))
        : undefined;
    this._monthFormFocus = null;
    if (this._host.focusedInCard()) return;
    cell?.focus({ preventScroll: true });
    // Weeks just measured to scroll are drawn anew next, and take what has it with them.
    if (cell && this.weeksScroll && !cell.closest('.month-track')) this._monthFormFocus = 'form';
  }

  /**
   * The mode the month draws, on screen or not: the one asked for (`ViewConfig.monthMode`) wherever
   * it fits. A card below the wide line draws the Day List, or on one set to Weeks those weeks over
   * it, and Full Month in a height too low for it draws the Day List as well.
   */
  get drawnMode(): ViewConfig.MonthMode {
    const asked = ViewConfig.monthMode(this._host.config());
    if (asked === 'weeks') return asked;
    return asked === 'full_month' && this.modeFits(asked) === true ? asked : 'day_list';
  }

  /**
   * Whether a mode can be drawn now, and what is missing where it can't: what the mode menu leaves
   * out, and says why.
   *
   * @param mode - The mode
   * @returns True, or what it needs more of
   */
  modeFits(mode: ViewConfig.MonthMode): true | 'width' | 'height' {
    if (mode === 'day_list') return true;
    if (this._form.narrow) return 'width';
    return mode === 'weeks' || this._fullMonthFits ? true : 'height';
  }

  /**
   * The same with the to-do lists beside the calendar closed: by the card's own width.
   *
   * @param mode - The mode
   * @returns True, or what the card itself needs more of
   */
  modeFitsAlone(mode: ViewConfig.MonthMode): true | 'width' | 'height' {
    if (!this._narrowForLists) return this.modeFits(mode);
    return mode === 'full_month' && this._fullMonthLowAlone ? 'height' : true;
  }

  /** Whether the month is small for want of the width that open to-do lists take, and nothing else. */
  private get _narrowForLists(): boolean {
    return this._form.narrow && !this._aloneForm.narrow;
  }

  /**
   * Whether a month draws its small weeks with the day's list, on screen or not: below the wide line,
   * and as the Day List at every width. The wide form until the card has been measured.
   */
  get monthNarrow(): boolean {
    return this._form.narrow || this.drawnMode === 'day_list';
  }

  /**
   * Judges Full Month and the Day List beside its weeks by the height the card is given or, for that
   * list, could take. Full Month only in a Sections slot, full size or a panel view, below whose line
   * (`EventsRoom.MONTH_ROOM_LINE`) the month draws its Day List: a card whose height is its own keeps
   * it at every height. Called after every update that draws the calendar.
   */
  syncMonthRoom(): void {
    this._hearPhone();
    if (!this._host.isConnected() || this._host.effectiveView() !== 'month') return;
    const config = this._host.config();
    const fills = this._host.holdsSectionsSlot();
    const asked = ViewConfig.monthMode(config);
    // Whatever mode is drawn, as the mode menu leaves out what the card is too low for.
    const given = fills || this._host.inPanelView();
    const judged = !this._form.narrow && given;
    const alone = given && this._narrowForLists;
    const lowMonth = asked === 'full_month' && judged;
    const besideOpen =
      !this._besideForm.narrow && !this._leavesToPage && (asked === 'day_list' || lowMonth);
    const weeksAsked = this._weeksAsked;
    const underOpen = this._wideUnder;
    let fits = true;
    let beside = this._besideFits;
    let under = this._underFits;
    let day = false;
    let scrolls = false;
    const wasLowAlone = this._fullMonthLowAlone;
    if (judged || alone || besideOpen || underOpen || weeksAsked) {
      const root = this._host.renderRoot();
      const card = root.querySelector<HTMLElement>('ha-card');
      const area = root.querySelector<HTMLElement>('.content-container');
      const size = ViewConfig.resolveCardSize(
        config,
        'month',
        weeksAsked || (judged && asked !== 'day_list') ? 'wide' : 'narrow',
      );
      const read = (of: { height: string; max: string }) => {
        const height = fills ? null : EventsRoom.roomHeight(of, asksForToolbar(config));
        return card && area ? this._room.read(card, area, height) : null;
      };
      // Full Month's room with the to-do lists closed, before the room of the form drawn, which is watched.
      const alonePx = alone ? read(ViewConfig.resolveCardSize(config, 'month', 'wide')) : null;
      const px = read(size);
      if (px === null) return;
      // The same height either way, whose Full Month it was before the lists opened or not.
      const held = this._roomRead && !this._fullMonthLowAlone;
      if (judged) {
        const wide = root.querySelector('.month-container:not(.month-narrow)') !== null;
        fits = this._fullMonthLeft.settle(
          EventsRoom.hasRoom(px, held, EventsRoom.MONTH_ROOM_LINE),
          wide,
          px,
          [config, this._monthWidthPx],
          '',
        );
      }
      this._fullMonthLowAlone = judged
        ? !fits
        : alonePx !== null && !EventsRoom.hasRoom(alonePx, held, EventsRoom.MONTH_ROOM_LINE);
      this._roomRead = judged || alone;
      // A form that scrolls and gives way to another as the width changes hands on the height it holds.
      const holds = this._scrolled;
      if (besideOpen) beside = this._besideFitsIn(px, holds);
      if (underOpen) {
        under = this._underFitsIn(px, holds);
        day = under && this._dayFitsIn(px);
      }
      if (weeksAsked) scrolls = this._weeksFitIn(px, holds);
    } else {
      this._room.release();
      this._roomRead = this._fullMonthLowAlone = false;
    }
    if (!besideOpen) this._besideRead = false;
    this._underJudged = underOpen;
    this._weeksRead = weeksAsked;
    if (
      fits === this._fullMonthFits &&
      beside === this._besideFits &&
      under === this._underFits &&
      day === this._dayFits &&
      scrolls === this._weeksFit
    ) {
      if (this._fullMonthLowAlone !== wasLowAlone) this._host.requestUpdate();
      return;
    }
    if (fits !== this._fullMonthFits) {
      Logger.debug(`Month ${fits ? 'has the height for' : 'is too low for'} Full Month`);
    }
    this._holdMonthFocus();
    const low = this.monthTooLow;
    this._fullMonthFits = fits;
    this._besideFits = beside;
    this._underFits = under;
    this._dayFits = day;
    this._weeksFit = scrolls;
    if (low !== this.monthTooLow) this._host.monthHeightMoved();
    this._host.requestUpdate();
  }

  /** Whether a form that scrolls had the room at the last reading: the list beside or under, or the weeks. */
  private get _scrolled(): boolean {
    return (
      (this._besideRead && this._besideFits) ||
      (this._underJudged && this._underFits) ||
      (this._weeksRead && this._weeksFit)
    );
  }

  /**
   * Whether weeks have the height to scroll: a page's worth on a dashboard, and where the card was given
   * a height or has the whole screen, two rows. And all of them always, each a date and a line, so the weeks in
   * view, the dates said and what the arrows turn are the same ones.
   */
  private _weeksFitIn(px: number, holds: boolean): boolean {
    const config = this._host.config();
    const line =
      this._isGiven('wide') || this._host.inPanelView()
        ? EventsRoom.SCROLL_ROOM_LINE
        : EventsRoom.ROOM_LINE;
    const root = this._host.renderRoot();
    const names = root.querySelector<HTMLElement>('.month-container > .month-weekdays');
    const rows = this.monthPageDays / 7;
    const least = (names?.offsetHeight ?? 0) + rows * this._weeks.leastPx + WEEKS_DRAWN.peek;
    const held = this._weeksRead ? this._weeksFit : holds;
    const fits =
      EventsRoom.hasRoom(px, held, line) && px >= least + (held ? 0 : line.enter - line.stay);
    const drawn = root.querySelector('.month-container[data-scrolls]') !== null;
    return this._weeksLeft.settle(fits, drawn, px, [config, this._monthWidthPx], '');
  }

  /**
   * Whether a wide card has the height the list beside its weeks asks for, where that list has to go
   * under them.
   */
  private _underFitsIn(px: number, holds: boolean): boolean {
    const held = this._underJudged ? this._underFits : holds;
    const line = this._isGiven('narrow') ? EventsRoom.SCROLL_ROOM_LINE : EventsRoom.ROOM_LINE;
    const drawn =
      this._host.renderRoot().querySelector('.month-under, .month-day-list-rows.scrolls') !== null;
    const given = [this._host.config(), this._monthWidthPx];
    return this._underLeft.settle(EventsRoom.hasRoom(px, held, line), drawn, px, given, '');
  }

  /** Whether the weeks, which are as tall as their days, leave one day under them its name and a row. */
  private _dayFitsIn(px: number): boolean {
    const month = this._host.renderRoot().querySelector('.month-container.month-narrow');
    const names = month?.querySelector<HTMLElement>(':scope > .month-weekdays')?.offsetHeight ?? 0;
    const week = month?.querySelector<HTMLElement>('.month-week')?.offsetHeight ?? 0;
    if (week === 0) return this._dayFits;
    const least = names + (week * this.monthPageDays) / 7 + LIST_NAME + UI.MONTH_LIST_ROW;
    return (
      px >= least + (this._dayFits ? 0 : EventsRoom.ROOM_LINE.enter - EventsRoom.ROOM_LINE.stay)
    );
  }

  /**
   * Whether the list has the height to stand beside the weeks, whose six rows do not scroll and have to
   * stand whole: what they lack is measured where they are drawn, and remembered for the way back.
   *
   * @param px - What the events area could take
   * @param holds - Whether another form that scrolls held that room
   * @returns True where it has
   */
  private _besideFitsIn(px: number, holds: boolean): boolean {
    const held = this._besideRead ? this._besideFits : holds;
    const root = this._host.renderRoot();
    // What the weeks need depends on their width and font too: with another it is measured again.
    const date = root.querySelector('.month-narrow .month-date > .day');
    const font = date && getComputedStyle(date);
    const look = font ? [font.fontSize, font.lineHeight, font.fontFamily] : [];
    const given = [this._host.config(), this._monthWidthPx];
    const by = [...given, ...look];
    if (!by.every((each, index) => each === this._besideLeast?.by[index])) this._besideLeast = null;
    const weeks = root.querySelector<HTMLElement>(
      '.month-beside:not(.month-under) > .month-tall > .month-weeks',
    );
    if (weeks) {
      const lacks = MonthRender.weeksLack(weeks);
      if (lacks > 0) this._besideLeast = { by, px: px + lacks };
      else if (px < (this._besideLeast?.px ?? 0)) this._besideLeast = null;
    }
    const line = this._isGiven('narrow') ? EventsRoom.SCROLL_ROOM_LINE : EventsRoom.ROOM_LINE;
    const least = this._besideLeast && this._besideLeast.px + (held ? 0 : line.enter - line.stay);
    this._besideRead = true;
    const fits = EventsRoom.hasRoom(px, held, line) && (least === null || px >= least);
    return this._besideLeft.settle(fits, weeks !== null, px, given, look.join('|'));
  }

  /**
   * Has the weeks and the lists that scroll stand at their day again, wherever a reader left them.
   *
   * @param afresh - Whether what a viewer asked for goes too, as where the card starts over by itself
   */
  monthToStart(afresh = false): void {
    // A day read in home's own month too, where going home turns no page.
    this.headingSelection = this.monthSelection = this._reading = null;
    this.monthFocusDay = this._put = null;
    this._weekShown = null;
    this._monthListScrolledDay = null;
    if (afresh) this._unfolded = null;
    this._days.toStart();
    this._weeks.toPage();
  }

  /** Lets go of the weeks that scrolled, whose place another form of the month takes up. */
  private _leaveWeeks(): void {
    const top = this._weeks.away ? this._weeks.inView!.start : null;
    this._weeks.leaveWeeks();
    const settled = this._host.pageRequested() === this._host.pageShown();
    if (!top || !settled || this._host.effectiveView() !== 'month') return;
    // The form that comes says nothing of days on their way, so the card does: it loads the page.
    this._leaving = true;
    this._host.goToPage(top);
    this._leaving = false;
  }

  /** Set while the page of weeks that scrolled is asked for by another form. */
  private _leaving = false;

  /** The days drawn beside a list that runs on. */
  private _cells(): HTMLElement[] {
    const root = this._host.renderRoot();
    return [...root.querySelectorAll<HTMLElement>('.month-track .month-day')];
  }

  /**
   * Notes as a draw begins what has focus in the weeks or the list beside them, which the draw may take
   * away, and where the list is: nobody scrolls it during one, but the browser does where it is shorter for
   * a moment, as with the months let go of above it or as focus goes. And
   * decides a cold month's fold over a list under its weeks (`_foldBeforeDraw`).
   */
  beforeDraw(): void {
    this._restDraws = false;
    const before = this._drawnBefore;
    this._drawnBefore = { view: this._host.effectiveView(), given: this._heightGiven };
    this._foldBeforeDraw(before);
    const drawn = this.drawsNarrowMonth && this._runs;
    const held = drawn || this.monthFocusPending ? this._host.focusedInCard() : null;
    this._monthFocusBeforeDraw =
      this.monthFocusPending && held?.matches('.month-day') ? held : null;
    this._takePaged();
    if (!drawn) return;
    this._days.beforeDraw();
    if (!held?.closest('.month-track, .month-days')) return;
    this._focused = held;
    this._focusedDay.day = this._dayOf(held);
    const first = this._firstDrawn.day;
    if (first && held.matches('.month-day')) {
      // Counted from the first, since by now the days may begin at another moment than the cells say.
      this._focusedDay.day = Dates.addDays(first, this._cells().indexOf(held as HTMLElement));
    }
  }

  /** The day something in the weeks or in the list beside them is drawn for. */
  private _dayOf(item: Element): Date | null {
    const { day } = item.closest<HTMLElement>('.month-days-day')?.dataset ?? {};
    const cell = Activation.monthCellOn(item);
    if (day) return Paging.pageStart(day);
    return cell === undefined ? null : new Date(cell);
  }

  /** Has focus stay on its day where the draw just made took it, or gave its element another day. */
  private _keepFocus(): void {
    const held = this._focused;
    const { day } = this._focusedDay;
    this._focused = null;
    const now = this._host.focusedInCard();
    if (!held || !day || this.monthFocusPending || (now ? now !== held : held.isConnected)) return;
    if (now && this._dayOf(held)?.getTime() === day.getTime()) return;
    if (held.matches('.month-day')) {
      // To the day that is read where its own went out of what is drawn, as by a few turns in a row.
      const cell = this.monthCellFor(day) ?? this.monthCellFor(this.monthSelectedDay());
      cell?.focus({ preventScroll: true });
    } else this._days.focusInstead(held, FormatUtils.getLocalDateKey(day));
  }

  /** Turns any other month to where the one that ran on was turned right before it gave way. */
  private _keepTurn(): void {
    const isTurned = this._turnedTo !== null && this._turnedTo === this.monthSelection;
    const day = isTurned ? Paging.pageStart(this._turnedTo!.day) : null;
    this._tells = false;
    this._turnedTo = null;
    this._turnsTo = this._turnsThen = null;
    if (!day || !this._host.isConnected() || this._host.effectiveView() !== 'month') return;
    this._host.goToPage(this.monthStartsAtWeek ? day : Zone.at(Zone.year(day), Zone.month(day), 1));
  }

  /** Follows the list beside the weeks to the day selected, after every update. */
  syncMonthDays(): void {
    const drawn = this._host.isConnected() && this.drawsNarrowMonth && this._runs;
    if (!this.weeksScroll) this._leaveWeeks();
    if (!this._host.isConnected() || !this.drawsNarrowMonth) this._trace.end();
    if (!drawn) {
      this._keepTurn();
      this._passes = false;
      this._days.leave();
      if (this._host.isConnected()) this._run.leaveRun();
      else this._run.restRun();
      if (this.listsMonthDay && this._host.isConnected()) {
        this._tellDay(
          this.headingSelection ?? this.monthSelection,
          this._host.pageShown() ?? 'home',
        );
      } else this._told = null;
      if (!this.weeksScroll) this._namedDrawn.day = null;
      return;
    }
    this._awayDrawn = this.monthSelectionAway;
    const chosen = this.headingSelection ?? this.monthSelection;
    const selection = chosen !== null && chosen === this._reading ? READ : chosen;
    const day = this.monthSelectedDay();
    this._mark(day, this.monthTabStop(this.monthRowsStart(this._host.pageShown())));
    // What changed them since is unknown to the draw, which leaves each cell it finds as it drew it.
    const standsOut = this._run.standsOut;
    if (standsOut) this._dim(standsOut);
    if (this.monthSelection === null) this._tells = false;
    if (this._turnsTo && !this._setsOut()) {
      // Nothing there to go through after all: it is there at once.
      if (this._turnsTo.read !== this.monthSelection) this._tells = false;
      this._turnsTo = null;
      this._run.dropTurn();
      this._run.putMonth(day);
    }
    this._run.syncRun(day, this._measured, !this._days.scrolls);
    const ends = !this._runsOn || this._passes;
    this._days.sync(selection, this._put, FormatUtils.getLocalDateKey(day), ends);
    this._tellDay(selection, this._put);
    this._comeToMonth();
    this._keepFocus();
    const gone = this._focusGoes;
    this._focusGoes = null;
    if (gone && !gone.isConnected && this._host.focusedInCard() === null) {
      if (gone.matches('.month-return, .month-fold, .month-day'))
        this.monthCellFor(day)?.focus({ preventScroll: true });
      else this._days.focusInstead(gone, FormatUtils.getLocalDateKey(day));
    }
    const first = this._host.renderRoot().querySelector('.month-track .month-day');
    this._firstDrawn.day = first && this._dayOf(first);
    // The day's name goes behind the way back, which says the same day.
    if (this._host.focusedInCard()?.closest(COVERED_NAME)) {
      const back = this._host.renderRoot().querySelector<HTMLElement>('.month-return');
      back?.focus({ preventScroll: true });
    }
    // A day pressed in another month, or one whose events have come by now: the list is at rest.
    if (this._settlesDrawn && !this._days.scrolls) this._settle();
    else if (!this._days.scrolls) this._takePageSoon();
    this._tellTurn();
    const then = this._days.turns ? null : this._turnsThen;
    if (!then) {
      this._endAtPage();
      return;
    }
    this._turnsThen = null;
    if (then.read === this.monthSelection) this.turnTo(then.page, then.picked);
  }

  /** Has a list that went on only to turn end at its page again, once that is the one it turned to. */
  private _endAtPage(): void {
    if (!this._passes || this._days.turns || this._days.scrolls || this._turnsTo) return;
    if (!this._onItsPage() || this._host.pageRequested() !== this._host.pageShown()) return;
    this._passes = false;
    this._host.requestUpdate();
  }

  /** Has the name of another month slide in once the title has it, and says it to who reads by keyboard. */
  private _comeToMonth(): void {
    const named = this.namedMonth;
    const was = this._namedDrawn.day;
    if (named && was && named.getTime() !== was.getTime()) {
      slideMonth(this._host.renderRoot(), named > was);
      const reads = this.monthSelection !== null && this.monthSelection === this._reading;
      const reader = this._host.focusedInCard();
      if (reads && reader?.closest('.month-days')?.matches(':has(:focus-visible)')) {
        this._sayInMonth(Paging.monthHeading(named, this._host.effectiveLanguage()));
      }
    }
    if (named) this._namedDrawn.day = named;
  }

  private _taking?: ReturnType<typeof setTimeout>;

  private _takePageSoon(): void {
    clearTimeout(this._taking);
    if (this._onItsPage()) return;
    this._taking = setTimeout(() => {
      // A turn takes the page once it is over: a draw in the middle would show in Safari.
      if (this._days.turns || this._turnsTo) return;
      this._takePage();
      this._endAtPage();
    }, TIMING.READING_SETTLED);
  }

  /**
   * Whether the list that runs on is on screen: it stays there where a month a reader came to could
   * not be loaded, beside the notice that says so, or there would be no way back.
   */
  get keepsReading(): boolean {
    return (this._runsOn || this.weeksScroll) && this._namedDrawn.day !== null;
  }

  /** The six weeks in view beside a list that runs on, as of when the month was last at rest. */
  get weeksSaid(): Paging.PageRange | null {
    if (this.weeksScroll) return this.weekOnTop && this._weeks.restedOn;
    if (this.namedMonth === null) return null;
    // Asked before the weeks are drawn, where they may have been sent to since.
    this._putRun(this.monthSelectedDay());
    // At rest they are those in view, however they came there: a scroll cut short says none itself.
    if (!this._run.held && !this._days.scrolls) this._say(this._run.weeksInView!);
    return this._said.day && { start: this._said.day, days: this._daysSaid };
  }

  /**
   * Has the toolbar name the weeks the list came to rest on, and announces them after a turn alone.
   *
   * @returns Whether those are others
   */
  private _sayWeeks(): boolean {
    const weeks = this._run.weeksInView;
    if (!this._runsOn || !weeks) return false;
    const same = weeks.start.getTime() === this._said.day?.getTime();
    if (same && weeks.days === this._daysSaid) return false;
    this._say(weeks);
    if (this._tells) {
      this._host.sayDates();
      this._host.requestUpdate();
    } else this._host.leaveDatesUnsaid();
    return true;
  }

  private _say({ start, days }: Paging.PageRange): void {
    this._said.day = start;
    this._daysSaid = days;
  }

  /** Whether the day being read is in the card's page's own month, or no list runs on. */
  private _onItsPage(): boolean {
    const read = this._readMonth;
    if (!read) return true;
    const page = this._host.pageShown();
    if (!this.monthStartsAtWeek) return read.getTime() === this._pageMonth(page).getTime();
    // Among weeks the page is those in view, or while one stands alone, those it is one of.
    const range = this._host.pageRange(page);
    return this._folded
      ? Paging.rangeContains(range, this.monthSelectedDay())
      : this._run.restTop?.getTime() === range.start.getTime();
  }

  /**
   * Makes the month being read the card's page, once the reader rests: what depends on the page, as Home,
   * the add button, a refresh and live updates do, is then the reader's (`PagesController.adoptPage`).
   * Nothing moves by it. A month whose events are still to come waits for them.
   */
  private _takePage(): void {
    clearTimeout(this._taking);
    const read = this._readMonth;
    if (!read || this._onItsPage()) return;
    if (!this.monthStartsAtWeek) {
      this._adopt(read);
      return;
    }
    const page = this._host.pageRange(this._host.pageShown());
    const next =
      (!this._folded && this._run.restTop) ||
      Paging.pageContaining(this.monthSelectedDay(), page, page.days);
    if (!this._adopt(next) && this._run.holdPage(next)) this._host.requestUpdate();
  }

  /**
   * Makes a day's page the card's, and what is selected a selection on it.
   *
   * @param day - The day
   * @returns Whether it is the card's page now
   */
  private _adopt(day: Date): boolean {
    const was = this._host.pageShown();
    if (!this._host.adoptPage(day, this._tells)) return false;
    this._turnedTo = null;
    const page = this._host.pageShown();
    // The same selection by identity, on the page it is on now.
    for (const each of [this.monthSelection, this.headingSelection, this._put]) {
      if (each?.page === was) (each as { page: string | null }).page = page;
    }
    return true;
  }

  /**
   * Puts the running month where it was sent since it was last drawn: to a page, Home, or a day picked.
   *
   * @param day - The day selected
   */
  private _putRun(day: Date): void {
    const chosen = this.headingSelection ?? this.monthSelection;
    const page = this._host.pageShown();
    const at = Paging.pageKey(day);
    const weeks = this.monthPageDays / 7;
    this._run.setWeeks(weeks, this.monthStartsAtWeek ? this.monthRowsStart(page) : null);
    this._run.foldRun(this.listsUnder && this._folded ? 1 : weeks, day, false);
    if (this._run.recutRun()) this._say(this._run.weeksInView!);
    const was = this._put;
    const sent =
      chosen === null
        ? was?.chosen !== null || was.day !== at
        : chosen !== was?.chosen && chosen === this.headingSelection;
    if (!was || was.page !== page || sent) {
      this._put = { page, chosen, day: at };
      // Midnight moves the day read, never weeks someone is looking at.
      const passed = was?.page === page && chosen === null && was.chosen === null;
      this._run.putMonth(day, passed);
      this._say(this._run.weeksInView!);
    } else {
      was.chosen = chosen;
      was.day = at;
    }
  }

  /** What was selected when the list was last drawn, and where the month was put by then. */
  private _told: { readonly selection: unknown; readonly put: unknown } | null = null;

  /**
   * Says the day the list went to as somebody turned there by a button, Home or the date picker, away
   * from what has focus. A day pressed, or come to by key, is said by its cell, which focus is on, and
   * one nobody asked for, as at midnight, goes unsaid.
   *
   * @param selection - What is selected, by identity
   * @param put - Where the month was put, by identity
   */
  private _tellDay(selection: unknown, put: unknown): void {
    // The dates name the page asked for at once, the list goes there, and its day is said with its events.
    if (this._host.pageRequested() !== this._host.pageShown()) return;
    if (this._host.pageAhead()) {
      // Focus is there before them, and says its own day.
      if (this.monthFocusPending) this._host.takeTurn();
      return;
    }
    const told = this._told;
    this._told = { selection, put };
    const turned = this._host.takeTurn();
    if (told?.put && told.selection === selection && told.put === put) return;
    const cell = this.monthCellFor(this.monthSelectedDay()) as MonthCell | undefined;
    const focused = this.monthFocusPending || (cell && cell === this._host.focusedInCard());
    const says = told?.put && turned && selection !== READ && !focused;
    this._sayInMonth(says ? (cell?.calendarCardCellBrief ?? '') : '');
  }

  /** Whether a turn is under way whose dates are to be said as they come. */
  get turnUnsaid(): boolean {
    return this._tells;
  }

  /** Says the day a turn came to, once its events are there, unless focus on it does. */
  private _tellTurn(): void {
    const day = this.monthSelectedDay();
    if (!this._tells || this._days.scrolls || this._days.turns) return;
    if (this._days.waitsFor(FormatUtils.getLocalDateKey(day))) return;
    // The dates first, which are drawn next.
    if (this._sayWeeks()) return;
    this._tells = false;
    const cell = this.monthCellFor(day) as MonthCell | undefined;
    if (this.monthFocusPending || (cell && cell === this._host.focusedInCard())) return;
    this._sayInMonth(cell?.calendarCardCellBrief ?? '');
  }

  private _sayInMonth(text: string): void {
    const status = this._host.renderRoot().querySelector('.month-days-status');
    // A line already empty is left alone; anything said is written again, to be heard again.
    if (status && (text !== '' || status.textContent !== '')) status.textContent = text;
  }

  /** Has the days far from those in view do without boxes, once an update has measured them. */
  restFarDays(): void {
    this._days.restFar();
  }

  /** Lets go of the list beside the weeks, as the card leaves the page. */
  stopMonthDays(): void {
    clearTimeout(this._taking);
    this._drawsOn?.();
    this._names?.();
    this._drawsOn = this._names = undefined;
    this._trace.end();
    this.endTurn();
    this._turnsTo = this._turnsThen = null;
    this._tells = false;
    this._days.leave();
    this._run.restRun();
    this._weeks.restWeeks();
  }

  /**
   * Makes a day a reader scrolled to the selected one: a date, which midnight leaves where it is. The
   * weeks' mark moves on their cells, and the tab stop with it unless a cell has focus.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @returns Whether it was another day
   */
  private _readDay(day: string): boolean {
    // The list still stands where it did before a press, or a turn that waits: that day is no reading.
    if (this._trace.presses || this._turnsTo) return false;
    const before = this.monthSelectedDay();
    this._reading = { page: this._host.pageShown(), day };
    this.monthSelection = this._reading;
    this.headingSelection = null;
    this._tells = false;
    // What was said of a day chosen before, so choosing it again says it again.
    const status = this._host.renderRoot().querySelector('.month-days-status');
    if (status?.firstChild) status.textContent = '';
    const after = Paging.pageStart(day);
    if (after.getTime() === before.getTime()) return false;
    const held = this._host.focusedInCard();
    const focused = Activation.monthCellOn(held) !== undefined;
    if (!focused) this.monthFocusDay = null;
    this._trace.pass(this._tilesBetween(before, after), this._days.leaps);
    this._mark(after, focused ? undefined : after);
    // The weeks never move under a day the keyboard is on; one that was tapped holds nothing up.
    const waits = focused && held!.matches(':focus-visible');
    const draws = this._run.readOn(after, before, waits, !this._days.leaps);
    this._restDraws ||= draws === 'rest';
    // Not where the days drawn end before the scroll may.
    if (draws === 'now' || (this._restDraws && this._days.nearsEnd)) this._drawRead();
    else if (draws === 'rest') {
      // Not in the frame the weeks set out in, which the cells would make a late one.
      this._names ??= betweenFrames(SEEN_TO_TURN, () => {
        this._names = undefined;
        this._nameRead();
      });
    }
    return true;
  }

  /**
   * Names the month read in the title and has its days stand out, where nothing has been drawn since: a
   * flung list runs out for seconds, in which the month before would be named.
   */
  private _nameRead(): void {
    const named = this.namedMonth;
    if (!this._restDraws || !named || !this._host.nameMonth()) return;
    if (!this.monthStartsAtWeek) this._dim(named);
    this._comeToMonth();
  }

  private _names?: () => void;
  /** Whether another month was read since the last draw, which waits for the scroll to rest. */
  private _restDraws = false;
  /** Whether that draw is under way, and what follows a scroll at rest waits for it. */
  private _settlesDrawn = false;

  /** What follows once a scroll of the list has come to rest. */
  private _settle(): void {
    this._settlesDrawn = false;
    this._takePage();
    this._run.syncRun(this.monthSelectedDay(), this._measured, true);
    this._sayWeeks();
    this._tellTurn();
    this._endAtPage();
    if (this.monthSelectionAway !== this._awayDrawn) this._host.requestUpdate();
  }

  /** Draws the month and the day a scroll has come to. */
  private _drawRead(): void {
    this._restDraws = false;
    const held = this._host.focusedInCard();
    this._focusGoes = held?.closest('.month-days-day, .month-return') ? held : null;
    this._host.requestUpdate();
  }

  /** The trace a reader's scroll leaves on the weeks. */
  private readonly _trace = new TileTrace();

  /** The tiles of the days from one to another, both included, in that order; null where none is drawn. */
  private _tilesBetween(from: Date, to: Date): Array<HTMLElement | null> {
    const [first, last] = [from, to].map((day) => day.getTime()).sort((a, b) => a - b);
    const tiles = new Map(
      this._cells().flatMap((cell) => {
        const day = Activation.monthCellOn(cell);
        return day !== undefined && day >= first && day <= last
          ? [[day, tileOf(cell) as HTMLElement | null] as const]
          : [];
      }),
    );
    const ends = [first, last].map((day) => tiles.get(day) ?? null);
    const between = [...tiles].filter(([day]) => day > first && day < last);
    const inOrder = [ends[0], ...between.map(([, tile]) => tile), ends[1]];
    return first === from.getTime() ? inOrder : inOrder.reverse();
  }

  /**
   * Marks a day's cell as the selected one, and as the one tab stop, on the cells themselves. A scroll
   * marks day after day without a draw, and the next draw changes only what differs from the draw before
   * it, so the marks are set right after every one too.
   *
   * @param selected - The day selected
   * @param stop - The day of the tab stop, or undefined to leave it where it is
   */
  private _mark(selected: Date, stop?: Date): void {
    for (const cell of this._cells()) {
      const day = Activation.monthCellOn(cell);
      const on = day === selected.getTime();
      if (cell.classList.contains('month-selected') !== on) {
        cell.classList.toggle('month-selected', on);
      }
      if (cell.getAttribute('aria-selected') !== String(on)) {
        cell.setAttribute('aria-selected', String(on));
      }
      const at = day === stop?.getTime() ? 0 : -1;
      if (stop && cell.tabIndex !== at) cell.tabIndex = at;
    }
  }

  /** Dims the days of other months than a day's, straight on the cells, as the next draw does. */
  private _dim(day: Date): void {
    const first = Zone.at(Zone.year(day), Zone.month(day), 1).getTime();
    const next = Zone.at(Zone.year(day), Zone.month(day) + 1, 1).getTime();
    for (const cell of this._cells()) {
      const at = Activation.monthCellOn(cell);
      cell.classList.toggle('other-month', at === undefined || at < first || at >= next);
    }
  }

  /**
   * Puts focus on the selected day among the weeks, where it is the one tab stop again.
   *
   * @param scroll - Whether the dashboard may move to show it, as for a key
   */
  private _focusSelectedDay(scroll = true): void {
    const day = this.monthSelectedDay();
    this.monthFocusDay = FormatUtils.getLocalDateKey(day);
    if (this._weeksMove) {
      this._run.endBrowse();
      this._run.showDay(day, false);
      this._sayWeeks();
    }
    const cell = this.monthCellFor(day);
    if (cell) this._focusCell(cell, scroll);
    else {
      this.monthFocusPending = true;
      // What has focus, the way back or a day far from here, goes with the draw that brings the cell.
      this._focusGoes = this._host.focusedInCard();
    }
    this._host.requestUpdate();
  }

  /**
   * Gives a day's cell focus. In the weeks that follow a list the browser would scroll their box to it,
   * which stands on whole weeks and shows the day already: there only the dashboard may move.
   *
   * @param cell - The cell
   * @param scroll - Whether the dashboard may move to show it
   */
  private _focusCell(cell: HTMLElement, scroll = true): void {
    const track = cell.closest('.month-track');
    cell.focus({ preventScroll: !scroll || track !== null });
    if (track) this._run.veilWeeks();
    if (scroll) track?.scrollIntoView?.({ block: 'nearest' });
  }

  /**
   * Judges what depends on the card's height again as its box changes, which no update of the card
   * tells: a tablet turned, a keyboard closed, a slot or a dialog made taller. Heard from the card's
   * own resize observer, whatever form is drawn.
   */
  syncMonthHeights(): void {
    this.syncMonthRoom();
    this.syncWeeksOverflow();
    this._syncShortSlot();
  }

  /** Lets go of what the height is read with, as the card leaves the page. */
  stopMonthRoom(): void {
    this._room.release();
    this._phoneLeft = isPhone();
    this._deafen();
  }

  /** Stops hearing of a phone, while it does. */
  private _stopPhone?: () => void;
  /** Whether it was on one as it left the page, for a card put back. */
  private _phoneLeft?: boolean;

  private _deafen(): void {
    this._stopPhone?.();
    this._stopPhone = undefined;
  }

  /** Hears the window become a phone's or stop being one, while what the month draws goes by that. */
  private _hearPhone(): void {
    const { _host: host } = this;
    const goesByIt =
      host.isConnected() &&
      host.effectiveView() === 'month' &&
      !host.drawnFullSize() &&
      (this._listScrollsOn || ViewConfig.scrollsOn(host.config(), 'month')) &&
      // Without a height a narrow card lists one day anywhere, and a wide month has no list.
      (this._hasHeight(this._cardForm.narrow ? 'narrow' : 'wide') ||
        (this.monthNarrow && !this._cardForm.narrow));
    if (!goesByIt) this._deafen();
    else if (!this._stopPhone) {
      this._stopPhone = onPhoneChange(() => host.requestUpdate());
      if (this._phoneLeft !== undefined && this._phoneLeft !== isPhone()) host.requestUpdate();
    }
    this._phoneLeft = undefined;
  }

  /**
   * Notes the narrow month as just drawn, which the form holds to from then on (`WideForm.seen`).
   * Called after every update that draws the calendar.
   */
  noteMonthForm(): void {
    if (!this.drawsNarrowMonth) return;
    const small = this._host.renderRoot().querySelector('.month-container.month-narrow');
    this._form.seen(small);
    this._aloneForm.seen(small);
    this._cardForm.seen(small);
    if (!this.listsBeside) this._besideForm.seen(small);
  }

  /** Whether the card draws a narrow month now. */
  get drawsNarrowMonth(): boolean {
    return this._host.effectiveView() === 'month' && this.monthNarrow;
  }

  /**
   * Whether a Month day's rows draw the day line, the Day Panel's and the Day List's: as List
   * resolves it, list: before the top level, since their rows are List's (month: is never read
   * for it), whichever layout opened the panel; on a card with lists alone, which reads nothing to
   * say so otherwise.
   */
  get monthDayLine(): boolean {
    return (
      this._host.todoSetup().kind !== 'none' &&
      DayLine.drawsDayLine(this._host.writtenConfig(), 'list', this._host.todoSetup())
    );
  }

  /**
   * The day a narrow month lists under its weeks: the one selected on the page shown, else the
   * page's own (`MonthDay.selectedMonthDay`).
   *
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  monthSelectedDay(now: Date = new Date()): Date {
    const page = this._host.pageShown();
    return (
      this._selectedOn(this.headingSelection ?? this.monthSelection, page, now) ??
      this.monthOwnDay(page, now)
    );
  }

  /**
   * The day selected on a page: one of its days, or in a list that runs on past them any day, until the
   * month it is in is the card's page (`_takePage`).
   *
   * @param selection - The day selected, if any
   * @param page - The page, or null for home
   * @param now - The current moment
   * @returns The day, at local midnight, or null where nothing on the page is selected
   */
  private _selectedOn(
    selection: MonthDay.MonthSelection | null,
    page: string | null,
    now: Date,
  ): Date | null {
    if (this._runsOn && selection?.page === page) {
      return MonthDay.monthSelectionDate(selection, now);
    }
    return MonthDay.selectionOnPage(
      selection,
      page,
      this.weeksOver(page)?.start ?? this.monthRowsStart(page, now),
      now,
      this.monthPageDays,
    );
  }

  /**
   * The day a reader scrolled the list to, and the first item in view there, for what goes on reading in
   * another layout; null where the day was chosen or nobody scrolled.
   */
  dayRead(): { readonly day: Date; readonly item: Element | null } | null {
    if (this._reading === null || this.monthSelection !== this._reading) return null;
    return { day: this.monthSelectedDay(), item: this._days.itemInView() };
  }

  /**
   * Brings an item of the list under its day's name, once an update has put the list at that day.
   *
   * @param item - The item, as drawn
   * @param under - How far under the list's top it may stay instead, where it stands there
   */
  bringItem(item: Element, under?: number): void {
    this._days.bringItem(item, under);
  }

  /** The day tapped, read or carried on a page, which a switch to another layout carries on. */
  selectedDayOn(page: string | null, now: Date): Date | null {
    return this._selectedOn(this.monthSelection, page, now);
  }

  /**
   * The day a month page lists by itself on a narrow month, with nothing selected: at home,
   * Month's home day (`monthHomeDay`), the start date or today, so the card opens, and Home
   * returns, on the day it is configured to start; on any other page, today where it falls in the
   * month the heading names, else that month's 1st, or under `month → start: week` today where
   * the page holds it, else its first day (`MonthDay.defaultMonthDay`).
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  monthOwnDay(page: string | null, now: Date): Date {
    const inView = this.weeksAway ? this.weeksOver(page) : null;
    if (inView && inView.start.getTime() !== this.monthRowsStart(null, now).getTime()) {
      return MonthDay.defaultMonthDay(inView.start, now, inView.days);
    }
    return page === null || inView
      ? this.monthHomeDay(now)
      : MonthDay.defaultMonthDay(
          this.monthRowsStart(page, now),
          now,
          this.monthStartsAtWeek ? this.monthPageDays : undefined,
        );
  }

  /**
   * Whether Reset would clear a visible Wide Month mark or change the day Narrow Month lists.
   */
  get monthSelectionAway(): boolean {
    if (this.weeksAway) return true;
    if (this.headingSelection === null && this.monthSelection === null) return false;
    if (this._host.effectiveView() !== 'month') return false;
    const now = new Date();
    if (!this.drawsNarrowMonth) {
      const picked = this.headingDayOnPage(this._host.pageShown(), now);
      return (
        picked !== null &&
        !(Zone.sameDay(picked, now) && isTileIndicator(this._host.effectiveConfig()))
      );
    }
    const own = this.monthOwnDay(this._host.pageShown(), now);
    return this.monthSelectedDay(now).getTime() !== own.getTime();
  }

  /**
   * The day of the month browsed to that the date picker opens on, as many days in as the one read is
   * in its own. Null while no month is browsed.
   */
  get browsedDay(): Date | null {
    const browsed = this.namedMonth && this._run.browsedMonth;
    if (!browsed) return null;
    return MonthDay.dayInMonth(this.monthSelectedDay(), Zone.year(browsed), Zone.month(browsed));
  }

  /** The heading pick belongs to the page only while the page still includes it. */
  headingDayOnPage(page: string | null, now: Date): Date | null {
    if (this.headingSelection === null) return null;
    const { start, days } = this._host.pageRange(page, now);
    return MonthDay.selectionOnPage(this.headingSelection, page, start, now, days);
  }

  /**
   * Has a date somebody picked keep its mark where a wide month comes for another day read, and holds
   * the date as well. A narrow one lists the day read.
   *
   * @param picked - The date, on the page it was picked on
   */
  keepPick(picked: MonthDay.MonthSelection): void {
    const page = this._host.pageRequested();
    const was = this.headingSelection;
    this.headingSelection = { ...picked, page };
    if (this.monthNarrow || !this.headingDayOnPage(page, new Date())) this.headingSelection = was;
  }

  /**
   * Selects a narrow month's day for a tap on it. Selecting is all a tap on a day does there:
   * adding is the toolbar's add, dated on the day selected, and `day_tap_action` the list's.
   *
   * @param timestamp - The day, any moment of it
   */
  selectMonthDay(timestamp: number): void {
    if (this._host.isBeingEdited()) return;
    const before = this.monthSelectedDay();
    this._run.standHere();
    this.headingSelection = null;
    this.monthSelection = MonthDay.monthSelectionOf(new Date(timestamp), this._host.pageShown());
    this.monthFocusDay = FormatUtils.getLocalDateKey(new Date(timestamp));
    Logger.debug(`Month: selected ${this.monthSelection.day}`);
    const day = this.monthSelectedDay();
    this._trace.press(
      day.getTime() === before.getTime() ? [] : [before, day].map((each) => this._tileOn(each)),
      () => this._mark(day),
      () => this._host.requestUpdate(),
    );
  }

  /** A day's tile among the weeks beside a list that runs on, or null where that isn't drawn. */
  private _tileOn(day: Date): HTMLElement | null {
    const cell = this._cells().find((each) => Activation.monthCellOn(each) === day.getTime());
    return cell ? (tileOf(cell) as HTMLElement | null) : null;
  }

  /**
   * What a narrow month draws besides its weeks: the day selected, and every day's events as
   * the day model lists them, which its capsules count and its list draws, as many of the selected
   * day's as the card last fitted to the list's room (`monthListFit`), or all of them in a list
   * that scrolls (`_monthListScrolls`). The selected day's list rings the event a search picked,
   * where it holds it. Undefined for a wide month.
   *
   * @param rowsStart - The page's first row's first day
   * @param ring - The event a pick rings on this page, or null
   * @returns The narrow form's options; where the ring is drawn, in the list, behind its
   *   "+N more", or not yet known while the list waits for its fit; and the day the list is drawn
   *   for, with how many events it holds; or undefined
   */
  monthNarrowView(
    rowsStart: Date,
    ring: Search.RingTarget | null,
  ):
    | {
        narrow: MonthRender.MonthNarrow;
        ringed: boolean;
        behindMore: boolean;
        ringPending: boolean;
        list: { day: string; count: number } | null;
      }
    | undefined {
    if (!this.drawsNarrowMonth) return undefined;
    const selected = this.monthSelectedDay();
    const dayLists = MonthDay.monthDayLists(
      this._host.shownEvents(),
      this._host.effectiveConfig(),
      rowsStart,
      this.monthPageDays,
      this._host.effectiveLanguage(),
      this._host.hass(),
    );
    const index = FormatUtils.getCalendarDayDiff(rowsStart, selected);
    const day = FormatUtils.getLocalDateKey(selected);
    const dayTodos = this._host.todosOn(rowsStart, dayLists.length);
    // The day's to-dos are listed after its events, by the same fit (spec §4.6).
    const todos = dayTodos?.[index];
    const count = (dayLists[index] ?? []).length + (todoLeaves(todos)?.count(todos) ?? 0);
    const listed = ring ? Search.ringRows(dayLists[index] ?? [], ring) : null;
    const found = listed?.found ?? false;
    // The rows the card fitted to this day, else none until it has; a pick past them is behind
    // "+N more", which opens the day's panel to ring it there. A pick waits for a fit made after
    // it, even on a day fitted before, since the fit its render was drawn from may be about to
    // change (`syncMonthListFit`).
    const scrolls = this._monthListScrolls;
    const under = this.listsUnder;
    const beside = this.listsBeside || under;
    const runs = this._runs;
    const shown = scrolls
      ? count
      : this.monthListFit?.day === day
        ? this.monthListFit.shown
        : undefined;
    this.monthListShownDrawn = { day, shown };
    // A list that scrolls holds every row from its first render, so a pick waits for nothing.
    const waits = !scrolls && this._host.searchRing()?.listFitted === false;
    const pending = (shown === undefined || waits) && count > 0;
    const at = listed ? listed.rows.findIndex((event) => event._searchRing === true) : -1;
    const alone = this.weeksAlone;
    if (runs) {
      this._putRun(selected);
    }
    const whole = runs
      ? this._run.runView(
          selected,
          {
            start: rowsStart,
            days: listed
              ? dayLists.map((list, each) => (each === index ? listed.rows : list))
              : dayLists,
            emptyDays: this._host.emptyDays(),
            only: this._runsOn ? undefined : this._pageMonth(this._host.pageShown()),
          },
          this._measured,
          !this._days.scrolls,
        )
      : undefined;
    // What is out of sight is most of the list, and would keep the month from coming in.
    const near = whole && this._host.comesIn() ? this._daysInSight : undefined;
    const run = near ? { ...whole!, months: daysNear(whole!.months, selected, near) } : whole;
    return {
      narrow: {
        selected,
        dayLists: listed
          ? dayLists.map((list, each) => (each === index ? listed.rows : list))
          : dayLists,
        dayTodos,
        weatherForecasts: this._host.weatherForecasts(),
        dayAdd: this._host.dayAddButtons(),
        shown,
        scroll: scrolls,
        more: (moreDay, button) => this._host.openDayPanel(moreDay, button, false, true),
        todoRows: this._host.todoAxis() ? { line: this.monthDayLine } : undefined,
        emptied: count === 0 ? this._host.emptiedDay(selected) : undefined,
        short: alone,
        tapLists: alone && this._host.monthTapLists(),
        weekdays: this._weekdayNames(),
        beside: beside
          ? {
              run,
              under: under
                ? {
                    folded: this._folded,
                    toggle: this._over.whole && this._folds ? this._toggleFold : undefined,
                  }
                : undefined,
              opens: this.monthRowsStart(null),
              scrolled: this._days.scrolled,
              emptied: (each, loaded) => this._host.emptiedDay(each, loaded),
              todosOn: (first, count) => this._host.todosOn(first, count),
              back: () => this._focusSelectedDay(),
              past: () => this._afterList?.focus(),
            }
          : undefined,
      },
      // A low card draws no list, so its Day Panel rings the pick.
      ringed: !alone && found && !pending && at < Math.min(shown ?? 0, count),
      behindMore: found && (alone || (!pending && at >= Math.min(shown ?? 0, count))),
      ringPending: !alone && found && pending,
      list: alone || runs ? null : { day, count },
    };
  }

  /** How many days fill a list as tall as the events area, each no taller than its name and a line. */
  private get _daysInSight(): number | undefined {
    const area = this._host.renderRoot().querySelector('.content-container');
    return area ? Math.ceil(area.clientHeight / underRows(1)) + 1 : undefined;
  }

  /**
   * The day whose cell is a month's one tab stop (`tabindex="0"`): the day the keyboard, a tap or
   * a pick last put it on while that day is among the rows, else the narrow form's selected
   * day, else today where the rows show it, else the 1st of the month the header names, or under
   * `month → start: week` the page's first day.
   *
   * @param rowsStart - The page's first row's first day
   * @param now - The current moment
   * @returns The day, at local midnight
   */
  monthTabStop(rowsStart: Date, now: Date = new Date()): Date {
    const top = this.weekOnTop;
    const range = (this._weeksMove && this._run.weeksInView) || {
      start: top ?? rowsStart,
      days: this.monthPageDays,
    };
    if (this.monthFocusDay !== null) {
      const day = Paging.pageStart(this.monthFocusDay);
      if (Paging.rangeContains(range, day)) return day;
    }
    if (this.drawsNarrowMonth) {
      const day = this.monthSelectedDay(now);
      return this._weeksMove && !Paging.rangeContains(range, day) ? range.start : day;
    }
    const picked = this.headingDayOnPage(this._host.pageShown(), now);
    if (picked !== null) return picked;
    const today = Dates.startOfDay(now);
    if (Paging.rangeContains(range, today)) return today;
    return this.monthStartsAtWeek ? Dates.startOfDay(range.start) : Paging.majorityMonth(range);
  }

  /**
   * A month day's cell, as drawn now, in either form.
   *
   * @param day - The day, any moment of it
   * @returns Its cell, or null where the rows drawn do not hold it
   */
  monthCellFor(day: Date): HTMLElement | null {
    const timestamp = Dates.startOfDay(day).getTime();
    const cells = this._host
      .renderRoot()
      .querySelectorAll<HTMLElement>('.month-container .month-day');
    return Array.from(cells).find((cell) => Activation.monthCellOn(cell) === timestamp) ?? null;
  }

  /**
   * Moves a month's keyboard focus to a day: its cell becomes the tab stop and takes focus once
   * drawn (`syncMonthFocus`). A day past the rows drawn pages to its month's weeks first, as the
   * date navigation's arrows would, and so does any day where the key pages a month, though the
   * day is drawn beside the month shown. Under `month → start: week` it pages by whole pages from
   * the one asked for, to the one holding the day. Only where the card pages: with the date
   * navigation, and not while it is being edited. Elsewhere focus moves only to a day drawn, and
   * otherwise stays where it is.
   *
   * @param day - The day, at local midnight
   * @param toItsMonth - Whether to page to the day's month even where its rows are drawn
   */
  private _moveMonthFocus(day: Date, toItsMonth = false): void {
    if (this._weeksMove) {
      const page = this._host.pageRange(this._host.pageShown());
      if (!this._runsOn && !Paging.rangeContains(page, day)) return;
      // The weeks go on with the keyboard as they do with a reader, past the page's own.
      this._run.showDay(day, true);
      this._sayWeeks();
      this.monthFocusDay = FormatUtils.getLocalDateKey(day);
      this.monthFocusPending = true;
      this._host.requestUpdate();
      return;
    }
    const page = this._host.pageRange(this._host.pageRequested());
    const top = this.weekOnTop;
    if (top && !toItsMonth) {
      this._weeks.showDay(day);
      this._host.leaveDatesUnsaid();
      this.monthFocusDay = FormatUtils.getLocalDateKey(day);
      this.monthFocusPending = true;
      this._host.requestUpdate();
      return;
    }
    const from = { start: top ?? page.start, days: page.days };
    const drawn = Paging.rangeContains(from, day);
    if (toItsMonth || !drawn) {
      if (this._host.wantsNavigation() && !this._host.isBeingEdited()) {
        this._host.sayDates();
        const was = this._host.pageRequested();
        this._host.turnToPage(this._pageOfDay(day, from, toItsMonth));
        const page = this._host.pageRequested();
        if (page !== was) {
          this._host.slideIn(this.monthRowsStart(page) < from.start ? -1 : 1);
        }
      } else if (!drawn) {
        return;
      }
    }
    this.monthFocusDay = FormatUtils.getLocalDateKey(day);
    this.monthFocusPending = true;
    this._host.requestUpdate();
  }

  /**
   * The page a key turns to: the day's month, or among weeks a whole page of them on, or for a day past
   * the first or the last week the one that week alone is new on.
   */
  private _pageOfDay(day: Date, from: Paging.PageRange, whole: boolean): Date {
    if (!this.monthStartsAtWeek) return Zone.at(Zone.year(day), Zone.month(day), 1);
    if (whole) return Paging.pageContaining(day, from, from.days);
    const week = ViewConfig.monthRowsStart(day, this._host.cardFirstWeekday());
    return week < from.start ? week : Dates.addDays(week, 7 - from.days);
  }

  /**
   * Puts focus on a month's tab stop once a key has moved it there and the page holding it is
   * drawn. The old cell may have been replaced by that draw; focus moved elsewhere meanwhile
   * stays there.
   * Called after every update.
   */
  syncMonthFocus(): void {
    const before = this._monthFocusBeforeDraw;
    this._monthFocusBeforeDraw = null;
    if (!this.monthFocusPending) return;
    if (this._host.effectiveView() !== 'month' || this.monthFocusDay === null) {
      this.monthFocusPending = false;
      return;
    }
    if (this._host.pageRequested() !== this._host.pageShown() || this._host.isInitialLoad()) return;
    const cell = this.monthCellFor(Paging.pageStart(this.monthFocusDay));
    if (!cell) return;
    this.monthFocusPending = false;
    const active = this._host.focusedInCard();
    // Focus was there as this was drawn, and is nowhere now: its day left, or its week was moved up.
    const replaced = active === null && before !== null && this._host.focusLost();
    if (!replaced && active !== cell && !active?.closest('.month-container')) {
      return;
    }
    this._focusCell(cell);
  }

  /**
   * The keys of a month's grid, on a focused day's cell: the arrows move a day or a week, mirrored
   * reading right to left, Home and End to the ends of the cell's week, and Page Up and Page Down
   * page to the month before or after the one the heading names (`majorityMonth`), to the cell's
   * date there where it has one, else its last day. Counted from the heading rather than from the
   * cell, since six rows draw days of the months either side: a step from the cell would land on
   * a date already drawn, and the month would not move. Under `month → start: week` they page by
   * a whole page instead, to the same weekday in the same row. A day past the rows drawn pages
   * there (`_moveMonthFocus`). Enter opens a wide month day's panel and selects a narrow
   * one, on its keydown; Space does on its keyup, as a native button does, so a panel it opened
   * never takes the keyup as a press on what it focused (`_handleKeyUp`). A key with a modifier,
   * and any key on anything but a cell, is left alone, so Home Assistant's own shortcuts work
   * everywhere else.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns True when the key was the month's, and was consumed
   */
  handleMonthKeyDown(ev: KeyboardEvent): boolean {
    if (this._host.effectiveView() !== 'month' || ev.defaultPrevented) return false;
    if (ev.key === 'Tab' && this._runs && this._handleRunTab(ev)) return true;
    if ((ev.key === 'Home' || ev.key === 'End') && this._runsOn && this._handleRunEnds(ev)) {
      return true;
    }
    const timestamp = Activation.monthCellOn(ev.target);
    if (timestamp === undefined) return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return false;
    const pages = ev.key === 'PageUp' || ev.key === 'PageDown';
    if (pages && !this._host.wantsNavigation()) return false;

    if (this._runs && ev.key === 'Escape') {
      // From another day back to the selected one.
      if (
        this._run.browsedMonth === null &&
        Zone.sameDay(new Date(timestamp), this.monthSelectedDay())
      ) {
        return false;
      }
      this._focusSelectedDay();
      return takeKey(ev);
    }
    if (pages && this.scrollsInside && !this.weeksAlone) {
      if (!this._host.isBeingEdited()) this._turnMonth(ev.key === 'PageUp' ? -1 : 1);
      return takeKey(ev);
    }

    const day = new Date(timestamp);
    const monthAway = (months: number): Date => {
      if (this.monthStartsAtWeek) return Dates.addDays(day, months * this.monthPageDays);
      const named = this._headed;
      return MonthDay.dayInMonth(day, Zone.year(named), Zone.month(named) + months);
    };
    const target = pages
      ? monthAway(ev.key === 'PageUp' ? -1 : 1)
      : MonthDay.monthGridDay(
          day,
          ev.key,
          this._host.cardFirstWeekday(),
          this._host.cardRightToLeft(),
        );

    if (target === null && ev.key !== 'Enter' && ev.key !== ' ') return false;
    ev.preventDefault();
    ev.stopPropagation();
    if (target !== null) {
      this._moveMonthFocus(target, pages);
    } else if (!ev.repeat) {
      if (ev.key === ' ') this._host.setSpaceArmedOn(ev.target);
      else this.activateMonthCell(timestamp, ev.target as HTMLElement);
    }
    return true;
  }

  /** Home and End anywhere in a list that runs on but a field being typed in (`MonthDays.toMonthEnd`). */
  private _handleRunEnds(ev: KeyboardEvent): boolean {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return false;
    const target = ev.target;
    if (!(target instanceof Element) || !target.closest('.month-days')) return false;
    if (target.matches('input, textarea, select, [contenteditable]')) return false;
    this._days.toMonthEnd(FormatUtils.getLocalDateKey(this.monthSelectedDay()), ev.key === 'End');
    return takeKey(ev);
  }

  /**
   * Tab between the weeks and a list that runs through the days: from a day's cell to what the list
   * holds from the selected day on, rather than to its first day, and with Shift from there back to
   * that day's cell. Everywhere else Tab is the browser's.
   *
   * @param ev - The keydown
   * @returns True when the key was taken
   */
  private _handleRunTab(ev: KeyboardEvent): boolean {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return false;
    const read = FormatUtils.getLocalDateKey(this.monthSelectedDay());
    if (ev.shiftKey) {
      // Past the list, as the skip before it leads here.
      if (ev.target === this._afterList) {
        this._betweenLast?.focus();
        return takeKey(ev);
      }
      const back = this._days.leavesFrom(ev.target, read);
      if (back === false) {
        const name = this._days.nameBefore(ev.target);
        name?.focus({ preventScroll: true });
        return name ? takeKey(ev) : false;
      }
      const last = this._betweenLast;
      if (back === true && last) last.focus();
      else if (back === true) this._focusSelectedDay();
      else back.focus();
      return takeKey(ev);
    }
    const onList = ev.target === this._days.box;
    const last = this._betweenLast;
    if (!onList && ev.target !== last) {
      if (Activation.monthCellOn(ev.target) === undefined) {
        if (!this._days.endsMonth(ev.target)) return false;
        this._afterList?.focus();
        return takeKey(ev);
      }
      if (last) return false;
    }
    const target = this._days.enter(read, onList);
    if (!target) return false;
    // A day's name stands at the top already, where the browser would bring it to the middle.
    target.focus({ preventScroll: true });
    if (!target.closest('.month-day-list-heading')) target.scrollIntoView?.({ block: 'nearest' });
    return takeKey(ev);
  }

  /** The way back behind the list, where a skip past it and Tab from the end of its month lead. */
  private get _afterList(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.month-days-end');
  }

  /** The last button between the weeks and the list, the one that passes it where it runs on. */
  private get _betweenLast(): HTMLElement | null {
    const buttons = this._host
      .renderRoot()
      .querySelectorAll<HTMLElement>('.month-return, .month-fold, .month-skip');
    return buttons[buttons.length - 1] ?? null;
  }

  /**
   * Turns to the month before or after the one the heading names, beside a list of its days: that
   * month's own day is selected, listed and focused.
   *
   * @param direction - `-1` for back, `1` for forward
   */
  private _turnMonth(direction: -1 | 1): void {
    const named = this._headed;
    const was = this._host.pageRequested();
    const { start, days } = this._host.pageRange(was);
    this._host.sayDates();
    const turns = this._host.turnToPage(
      this.monthStartsAtWeek
        ? Paging.stepPage(this.pageWaiting ?? this.weekOnTop ?? start, days, direction)
        : Zone.at(Zone.year(named), Zone.month(named) + direction, 1),
    );
    if (!turns) this.headingSelection = this.monthSelection = null;
    if (this._host.pageRequested() !== was) this._host.slideIn(direction);
    const own = turns
      ? this.monthSelectedDay()
      : this.monthOwnDay(this._host.pageRequested(), new Date());
    this.monthFocusDay = FormatUtils.getLocalDateKey(own);
    this.monthFocusPending = true;
    this._host.requestUpdate();
  }

  /** The narrow month's day pressed last, when, and whether the press found it selected already. */
  private _pressedLast: {
    readonly day: number;
    readonly at: number;
    readonly again: boolean;
  } | null = null;

  /** Whether what runs now is the second press of a double tap, which a third may follow as soon. */
  doubleTapped = false;

  /**
   * A narrow month's day was pressed: selected, which its list shows. On the day selected already the
   * press does what one on the date over the list does, however soon it follows the press that
   * selected it, but not for a key, which goes on to the list with Tab, and not twice for a double
   * tap. Without room for the list the press opens at once, as a wide month's does.
   *
   * @param timestamp - The day's local midnight
   * @param cell - What was pressed
   * @param keyboard - Whether a key or assistive technology pressed it, which `none` still answers
   * @param key - Whether it was a key: a screen reader's press opens the selected day as a finger's
   *   does (backlog item 784)
   */
  pressNarrowDay(timestamp: number, cell: HTMLElement, keyboard: boolean, key = false): void {
    // A day only scrolled to is chosen by its first press, which brings its start to the top.
    const chosen = this._runs
      ? this._reading === null || this.monthSelection !== this._reading
      : this.listsMonthDay;
    const again = !key && chosen && this.monthSelectedDay().getTime() === timestamp;
    const last = this._pressedLast;
    const at = Date.now();
    // A key's or a reader's press is no half of a double tap.
    if (!keyboard) this._pressedLast = { day: timestamp, at, again };
    if (!this.weeksAlone && !again) {
      this.selectMonthDay(timestamp);
      // A reader's press moves no focus of its own: the cell says what was chosen as it takes it.
      if (keyboard && !key) {
        this.monthCellFor(new Date(timestamp))?.focus({ preventScroll: true });
        this.monthFocusPending = true;
      }
      return;
    }
    const soon =
      again && !keyboard && last?.day === timestamp && at - last.at < TIMING.DOUBLE_PRESS;
    if (soon && last.again) return;
    this.doubleTapped = soon;
    this._host.pressMonthCell(timestamp, cell, keyboard);
    this.doubleTapped = false;
  }

  /**
   * What Enter and Space, or assistive technology's click, do on a month day's cell. A narrow
   * month's is selected. A wide month's does what a press that opens it does, and Space lists it in
   * the Day Panel, whatever a press is set to (backlog item 772).
   *
   * @param timestamp - The day's local midnight
   * @param cell - Its cell, which focus comes back to
   * @param lists - Whether Space asked, for the day's list
   */
  activateMonthCell(timestamp: number, cell: HTMLElement, lists = false): void {
    if (this.drawsNarrowMonth) {
      this.pressNarrowDay(timestamp, cell, true, true);
    } else if (lists) {
      this._host.openDayPanel(new Date(timestamp), cell);
    } else {
      this._host.pressMonthCell(timestamp, cell, true);
    }
  }
}

/** A small month's day, with what is said of it once it is chosen. */
interface MonthCell extends HTMLElement {
  calendarCardCellBrief?: string;
}

/** Takes a key, which goes no further. */
function takeKey(ev: KeyboardEvent): true {
  ev.preventDefault();
  ev.stopPropagation();
  return true;
}

/** Where a reader left a low card's weeks: the week at the top, how far into it, how tall and how far down it was. */
interface WeekAnchor {
  readonly row: number;
  readonly offset: number;
  readonly pitch: number;
  readonly rowTop: number;
}

/**
 * Reads where a low card's weeks are scrolled: the last week whose top is at or above the box's top, and
 * how far below that the box's top is, in pixels.
 *
 * @param box - What scrolls them
 * @param weeks - Its weeks
 * @returns The place
 */
function weekAnchor(box: HTMLElement, weeks: ReadonlyArray<HTMLElement>): WeekAnchor {
  const at = box.scrollTop;
  const first = weeks[0]?.offsetTop ?? 0;
  let row = 0;
  for (let index = 1; index < weeks.length; index++) {
    if (weeks[index].offsetTop - first > at) break;
    row = index;
  }
  const week = weeks[row];
  const rowTop = week ? week.offsetTop - first : 0;
  return { row, offset: at - rowTop, pitch: week?.offsetHeight ?? 0, rowTop };
}
