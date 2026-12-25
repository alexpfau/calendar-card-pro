/**
 * A day opened inside the card (backlog item 772): Grid with one day, laid over the view it was
 * opened from, which waits behind it on its own page. Nothing of it is stored.
 *
 * The view behind keeps its page, its fit and its choice; this module holds the day shown, how
 * Grid is configured for it, its heading and paging, the card's height while it is open, and where
 * the keyboard and the reader are put on the way in and out.
 *
 * How a view joins:
 * - Its days carry a day slot (`activation.ts` › `daySlot`), and what names a day carries the day as
 *   a button (`calendarCardDayAdd`) or as a grid's cell (`calendarCardMonthCell`). A press then
 *   reaches `pressDay`, which any other control may call itself, a list's "Open Dec 10" say.
 * - `revealDay` puts a day in view on the view behind, from its page to its focus. It reads the day
 *   off the same two properties, so it finds the view's date without knowing the view.
 */

import { mdiArrowLeft } from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';

import * as Activation from './activation';
import { FILL_CARD } from './card-size';
import * as GridRender from './grid';
import * as Leaves from './leaves';
import * as MonthRender from './month';
import type { MonthController } from './month-controller';
import type { PagesController } from './pages-controller';
import * as Toolbar from './toolbar';
import { TIMING } from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { type HistoryDay, dayHistory, handsDialogLevels } from '../interaction/day-history';
import * as Localize from '../translations/localize';
import { computedPx } from '../utils/content-box';
import * as Dates from '../utils/dates';
import * as EventUtils from '../utils/events';
import { deepActiveElement } from '../utils/focus';
import * as FormatUtils from '../utils/format';
import * as Grid from '../utils/grid';
import type { HeadingStep } from '../utils/heading-fit';
import * as Helpers from '../utils/helpers';
import * as Lanes from '../utils/lanes';
import * as Logger from '../utils/logger';
import * as MonthDay from '../utils/month-day';
import { hostOf, scrollBehind, verticalScrollerOf } from '../utils/page-scroll';
import * as Paging from '../utils/paging';
import { focusOn, guardPress } from '../utils/press-focus';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * The least of the events area a day is worth opening in, in pixels: a band of three rows and four
 * hours at their smallest. A card a dashboard holds lower than that opens the Day Panel instead.
 */
const LEAST_ROOM = 160;

/** The hours a card that grows with its events shows at least, at the height the card gives one. */
const LEAST_HOURS = 4;

/** What stays over the hour the hours open at, so its label is whole, in pixels. */
const LEAD_ROOM = 8;

/** What the hours leave above the event or the moment they open at, in minutes. */
const LEAD_MINUTES = { now: 60, event: 15 } as const;

/** What stays free under a card fitted to the screen, in pixels. */
const SCREEN_FOOT = 8;

/** The share of the events area the all-day band may take, as Grid's own band will (773). */
const BAND_SHARE = 1 / 3;

/** Keeps the card's top clear of Home Assistant's own header, which stays over the page. */
const SCREEN_HEAD =
  'calc(var(--header-height, 56px) + var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 8px)';

/** Home Assistant's own word for the way back, before `hass` has it. */
const UNLOCALIZED_BACK = 'Back';

//-----------------------------------------------------------------------------
// THE CARD
//-----------------------------------------------------------------------------

/** What the opened day asks of the card. */
export interface OpenedDayHost {
  cardRightToLeft(): boolean;
  /** The declarations the view behind writes for the card's own height, none where it has none. */
  cardSize(): Record<string, string>;
  /** Has List's columns draw a day they left out as read. */
  columnsShow(day: string): void;
  config(): Types.Config;
  effectiveLanguage(): string;
  emptyDays(): MonthRender.EmptyDays;
  /** Why a day is empty where the calendar filter hides what it holds, with its way out. */
  filterEmptied(day: Date): TemplateResult | undefined;
  /** The configuration a view's days are fitted with: every calendar and list this viewer has. */
  fitConfig(): Types.Config;
  hass(): Types.Hass | undefined;
  haString(key: string): string | undefined;
  holdsSectionsSlot(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  /** Whether this viewer or the author wants a day in lanes; undefined where neither says for Grid. */
  laneChoice(): boolean | undefined;
  /** The view behind the day, and what the switcher calls it. */
  layoutView(): Types.EffectiveView;
  layoutName(): string;
  /** Whether this is the card opened full size, a dialog of Home Assistant's. */
  inFullSize(): boolean;
  /** Whether the page Month is on is the day's own month (`month-controller.ts`). */
  monthHolds(day: Date): boolean;
  /** Has Year show the year that holds a day, with the day in view. */
  yearToDay(day: Date): void;
  /** Whether Year is a list of dates here, which keeps its own place. */
  yearDrawsDates(): boolean;
  /** Tells Year what of it a day opens from, and asks what takes focus on the way back. */
  yearOpensDay(from: HTMLElement | undefined): void;
  yearControlFor(day: Date): HTMLElement | undefined;
  /** Reads what stays over the events area again, which what is scrolled into view keeps clear of. */
  measureArea(): void;
  measuredWidthPx(): number | null;
  openDayPanel(
    day: Date,
    anchor: HTMLElement,
    focusRinged?: boolean,
    returnToAnchor?: boolean,
  ): void;
  /** Has the card's body fade in as it is next drawn, as a switch of views does. */
  queueArrival(): void;
  /** The card's shadow root, from its first time on the page on. */
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
  setSwipeArrival(value: { page: string | null; from: -1 | 1; step?: true } | null): void;
  shownEvents(): Types.CalendarEventData[];
  weatherForecasts(): Types.WeatherForecasts;
}

/** Where focus goes once the card has drawn what it was asked for. */
interface PendingFocus {
  /** The day to find on the view behind, or null for the opened day's own heading. */
  readonly day: string | null;
  /** Whether it shows its ring: the way there was the keyboard's. */
  readonly ring: boolean;
}

/** The days open on this page, in the order they were opened, across its cards. */
const OPENED: OpenedDayController[] = [];

/** What takes focus as a control of its own, or holds what does. */
const HOLDS_KEYS = 'a, button, input, select, textarea, [tabindex]:not([tabindex^="-"]), dialog';

/**
 * Escape with focus on no control of the page, as after a press on an empty hour: the day opened
 * last. Focus on a control, or anywhere in a dialog, keeps its key.
 */
const onPageKey = (ev: KeyboardEvent): void => {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return;
  for (let node: Element | null = deepActiveElement(); node; node = hostOf(node)) {
    if (node.closest(HOLDS_KEYS)) return;
  }
  const last = OPENED[OPENED.length - 1];
  if (!last) return;
  ev.preventDefault();
  last.leaveDay(true);
};

//-----------------------------------------------------------------------------
// THE CONTROLLER
//-----------------------------------------------------------------------------

/** One card's opened day. */
export class OpenedDayController {
  constructor(
    private readonly _host: OpenedDayHost,
    private readonly _pages: PagesController,
    private readonly _month: MonthController,
  ) {}

  /** The day asked for, `YYYY-MM-DD`, or null while none is open. */
  private _asked: string | null = null;

  /** The day drawn, which lags the one asked for while its events load. */
  private _drawn: string | null = null;

  /**
   * The card's height in pixels while the day is open, or null where a dashboard's slot or the card's
   * own configuration sets it, which it goes on following.
   */
  private _held: number | null = null;

  /**
   * Where the view behind stood as the day opened: its page, its day, how far it was scrolled,
   * where on the screen the card began, and whether it was pressed there rather than searched for.
   */
  private _behind: {
    readonly page: string | null;
    readonly day: string;
    readonly top: number;
    readonly left: number;
    readonly at: number;
    readonly pressed: boolean;
  } | null = null;

  /** Ends the guard against what the press that opened or left the day still sends (`guardPress`). */
  private _unguard?: () => void;

  /** The rows the all-day band has room for, or null before it was drawn (`_fitBand`). */
  private _bandRows: number | null = null;

  /** The tallest of its rows since the day was drawn at this width, which every one of them gets. */
  private _bandRow: { readonly key: string; readonly px: number } | null = null;

  /** The events area watched for its height while the day is open, which the band is a share of. */
  private _watched: { readonly area: HTMLElement; readonly observer: ResizeObserver } | null = null;

  /** Whether the day was brought onto the screen, once per opening. */
  private _onScreen = false;

  /** Where on the screen that left the card, where the dashboard moved for it. */
  private _broughtTo: number | null = null;

  /** Where focus still has to go. */
  private _focus: PendingFocus | null = null;

  /** The page the view came back to, which its range names with the view until it is turned. */
  private _returned: { readonly page: string | null; readonly view: string } | null = null;

  /** The day closed last, which the browser's Forward opens again. */
  private _last: Date | null = null;

  /** Whether the day still has to be told to the browser's history, once the card is on the page. */
  private _owesEntry = false;

  /** This card's day, to the browser's history (`day-history.ts`). */
  readonly inHistory: HistoryDay = {
    isConnected: () => this._host.isConnected(),
    inFullSize: () => this._host.inFullSize(),
    dialogLevels: () => handsDialogLevels(this._host.hass()?.config?.version),
    showAgain: () => {
      if (!this.dayIsOpen && this._last) this._open(this._last, false);
    },
    hide: () => {
      // A card off the page has nothing to go back to: it only lets go of its day.
      if (this._host.isConnected()) this._leave(false);
      else this._close();
    },
  };

  /** The address of the page the day was opened on. */
  private _at = '';

  /** The day whose hours were last put in place, so a scroll the viewer made is kept. */
  private _placed: string | null = null;

  /** The day's configuration, and what it was worked out from. */
  private _config: {
    readonly config: Types.Config;
    readonly day: string;
    readonly events: Types.CalendarEventData[];
    readonly lanes: boolean;
    readonly rows: number | null;
    readonly resolved: Types.Config;
    /** The minute the day's first timed event starts at, the day's first where it has none. */
    readonly first: number;
  } | null = null;

  //---------------------------------------------------------------------------
  // STATE
  //---------------------------------------------------------------------------

  /** Whether a day is open. */
  get dayIsOpen(): boolean {
    return this._asked !== null;
  }

  /** The day asked for, at its first moment, or null while none is open. */
  get dayAsked(): Date | null {
    return this._asked === null ? null : Paging.pageStart(this._asked);
  }

  /** The day drawn, at its first moment, or null while none is open. */
  get dayDrawn(): Date | null {
    return this._drawn === null ? null : Paging.pageStart(this._drawn);
  }

  /** Whether the day drawn is about to give way to the one asked for. */
  get dayPending(): boolean {
    return this._asked !== this._drawn;
  }

  /** Whether the card's height is set from outside: by a dashboard's slot or a `card_height`. */
  get heightIsSet(): boolean {
    return (
      this._host.holdsSectionsSlot() ||
      ViewConfig.resolveCardSize(this._host.config(), this._host.layoutView()).height !== 'auto'
    );
  }

  /**
   * Whether a day can be opened here: a card whose height is set from outside and leaves the days less than {@link LEAST_ROOM} shows it in the Day Panel. A
   * card that grows with its events grows to what a day needs (`_growToLeast`).
   */
  get hasRoomForDay(): boolean {
    const room = this._area?.clientHeight ?? 0;
    return this.dayIsOpen || !this.heightIsSet || room === 0 || room >= LEAST_ROOM;
  }

  //---------------------------------------------------------------------------
  // IN AND OUT
  //---------------------------------------------------------------------------

  /**
   * This day was pressed, and nothing of the author's took the press: it opens inside the card, or
   * in the Day Panel, where that is asked for or the card has no room for a day.
   *
   * @param day - Any moment of the day
   * @param anchor - What was pressed, which the panel opens beside
   * @param panel - Whether the panel was asked for
   * @param keyboard - Whether a key pressed it, so focus shows where it is
   */
  pressDay(day: Date, anchor: HTMLElement, panel = false, keyboard = false): void {
    if (this._host.isBeingEdited()) return;
    if (panel || !this.hasRoomForDay) {
      this._host.openDayPanel(Dates.startOfDay(day), anchor, false, true);
    } else {
      this.openDay(day, keyboard, anchor);
    }
  }

  /**
   * Opens a day over the view on screen, whose page stays as it is behind it.
   *
   * @param day - Any moment of the day
   * @param keyboard - Whether a key opened it
   * @param from - What was pressed in the view, or undefined where it opens from elsewhere
   */
  openDay(day: Date, keyboard = false, from?: HTMLElement): void {
    if (this._host.isBeingEdited()) return;
    if (this.dayIsOpen) {
      this.showDay(day);
      return;
    }
    this._open(day, keyboard, from);
    // Before the first of what follows waits for anything: on the press itself.
    void dayHistory.opened(this.inHistory);
  }

  /** Opens a day, on a press or as the browser comes back to its entry. */
  private _open(day: Date, keyboard: boolean, from?: HTMLElement): void {
    const key = FormatUtils.getLocalDateKey(day);
    const card = this._card;
    const set = this._host.holdsSectionsSlot() || 'height' in this._host.cardSize();
    this._held = set || !card || card.offsetHeight <= 0 ? null : card.offsetHeight;
    this._behind = {
      page: this._pages.pageRequested,
      day: key,
      top: this._area?.scrollTop ?? 0,
      left: this._area?.scrollLeft ?? 0,
      at: card?.getBoundingClientRect().top ?? 0,
      pressed: from !== undefined,
    };
    if (this._host.layoutView() === 'year') this._host.yearOpensDay(from);
    this._onScreen = false;
    this._broughtTo = null;
    this._asked = this._drawn = key;
    this._at = location.pathname;
    this._placed = this._returned = null;
    this._focus = { day: null, ring: keyboard };
    if (OPENED.push(this) === 1) window.addEventListener('keydown', onPageKey);
    this._load(day);
    this._unguard?.();
    if (!keyboard) {
      const within = this._month.doubleTapped ? TIMING.DOUBLE_PRESS : undefined;
      this._unguard = guardPress(this._host.renderRoot(), within);
    }
    this._host.queueArrival();
    this._host.requestUpdate();
    Logger.debug(`Opened ${key} over ${this._host.layoutView()}`);
  }

  /**
   * Opens a day for something on it that takes focus itself, a to-do a search picked.
   *
   * @param day - The day
   */
  openDayFor(day: Date): void {
    this.openDay(day, true);
    this._focus = null;
  }

  /**
   * Opens the day the card this one was opened from had open: before this one is drawn, with no press
   * to it here and no focus of its own, which is the dialog's to place.
   *
   * @param day - Any moment of the day
   */
  continueDay(day: Date): void {
    this._open(day, true);
    this._focus = null;
    this._owesEntry = true;
  }

  /**
   * Goes back to the view the day was opened from, with the day last shown in view there.
   *
   * @param keyboard - Whether a key asked for it
   */
  leaveDay(keyboard = false): void {
    if (this._leave(keyboard)) dayHistory.closed(this.inHistory);
  }

  /** Goes back, drawn first: what the browser's history owes for it is the caller's. */
  private _leave(keyboard: boolean): boolean {
    const day = this._close();
    if (!day) return false;
    this._host.queueArrival();
    this.revealDay(day, keyboard);
    this._returned = { page: this._pages.pageRequested, view: this._host.layoutName() };
    // The view's own controls are under the finger now, the month's name first.
    if (!keyboard) this._unguard = guardPress(this._host.renderRoot());
    return true;
  }

  /**
   * Ends the opened day without going anywhere: another view, the start of editing, another
   * configuration or a reset says where the card goes.
   *
   * @returns The day on screen, whatever day still loads, or null where none was open
   */
  dropDay(): Date | null {
    const day = this._close();
    // One the browser went back from may still be come forward to; it is over now.
    dayHistory.closed(this.inHistory);
    this._last = null;
    return day;
  }

  /** Lets go of the day drawn. */
  private _close(): Date | null {
    const day = this.dayDrawn;
    if (!day) return null;
    this._last = day;
    this._asked = this._drawn = this._held = this._placed = this._focus = this._config = null;
    this._release();
    this._unguard?.();
    this._unguard = undefined;
    this._area?.style.removeProperty('overflow-anchor');
    this._area?.removeAttribute('inert');
    this._host.requestUpdate();
    return day;
  }

  /**
   * Come back to this day: puts it in view on the view behind (`carryDay`), with focus on its date.
   *
   * @param day - Any moment of the day
   * @param keyboard - Whether a key asked for it
   */
  revealDay(day: Date, keyboard = false): void {
    this.carryDay(day);
    this._focus = { day: FormatUtils.getLocalDateKey(day), ring: keyboard };
  }

  /**
   * Turns the view behind to the page that holds a day, selected where the view selects days. Where
   * the view leaves the day out, as a working week does a Saturday, that is the page holding the
   * nearest day before it. A month shows the last days of the one before it and the first of the one
   * after: a day paged to is shown in its own month, and one pressed there on the page it was.
   *
   * @param day - Any moment of the day
   */
  carryDay(day: Date): void {
    const key = FormatUtils.getLocalDateKey(day);
    if (this._host.layoutView() === 'year') {
      // A year turns by itself, and the page the other views are on is the one it was before the day.
      const { page = null } = this._behind ?? {};
      this._pages.goToPage(page === null ? null : Paging.pageStart(page));
      if (this._behind?.day !== key || !this._behind.pressed) this._host.yearToDay(day);
      return;
    }
    const elsewhere =
      this._host.layoutView() === 'month' &&
      this._behind?.day !== key &&
      !this._host.monthHolds(day);
    if (elsewhere || !Paging.rangeContains(this._pages.pageRange(this._pages.pageRequested), day)) {
      this._pages.goToDay(day);
    } else this._host.columnsShow(key);
    if (this._host.layoutView() === 'month') {
      this._month.headingSelection = null;
      this._month.monthSelection = MonthDay.monthSelectionOf(
        Dates.startOfDay(day),
        this._pages.pageRequested,
      );
      this._month.monthFocusDay = key;
    }
    this._host.requestUpdate();
  }

  //---------------------------------------------------------------------------
  // PAGING
  //---------------------------------------------------------------------------

  /**
   * Shows another day in the day's place.
   *
   * @param day - Any moment of the day
   * @returns Whether it is another one
   */
  showDay(day: Date): boolean {
    const key = FormatUtils.getLocalDateKey(day);
    if (!this.dayIsOpen || key === this._asked) return false;
    this._asked = key;
    this._load(day);
    this._host.requestUpdate();
    return true;
  }

  /**
   * Shows another day, which slides in from the side it comes from, as a page does.
   *
   * @param day - Any moment of the day
   */
  slideToDay(day: Date): void {
    const before = this.dayAsked;
    if (!before || !this.showDay(day)) return;
    this._host.setSwipeArrival({
      page: this._pages.pageRequested,
      from: day.getTime() > before.getTime() !== this._host.cardRightToLeft() ? 1 : -1,
      step: true,
    });
  }

  /**
   * The next day, or the one before.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns The day
   */
  private _dayBeside(direction: -1 | 1): Date {
    return Dates.addDays(this.dayAsked ?? new Date(), direction);
  }

  /**
   * Turns to the next day or the one before, for a swipe.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether it turned
   */
  turnDay(direction: -1 | 1): boolean {
    return this.showDay(this._dayBeside(direction));
  }

  /**
   * The day home stands for: today where the view's home holds it, else home's first day.
   *
   * @param now - The current moment
   * @returns The day
   */
  private _homeDay(now: Date): Date {
    if (this._host.layoutView() === 'month') return this._month.monthHomeDay(now);
    const home = this._pages.homePageRange(now);
    return Paging.rangeContains(home, now) ? Dates.startOfDay(now) : home.start;
  }

  /**
   * Has the events of a day loaded: nothing where the page behind the day already loaded them,
   * which every day opened from it is on; else the page of the view behind that holds the day, so
   * going back waits for nothing, loaded further for a day that view leaves out.
   *
   * @param day - The day
   */
  private _load(day: Date): void {
    if (!this._pages.loadCovers(day)) this._pages.goToDay(day);
    if (!this._pages.loadCovers(day) && !this._pages.loadThrough(day)) {
      this._pages.goToPage(Dates.startOfDay(day));
    }
    this.settleDay();
  }

  /** Draws the day asked for once the events held are those of its page. Before every render. */
  settleDay(): void {
    if (this._asked !== null && !this._pages.pageLoads) {
      this._drawn = this._asked;
    }
  }

  //---------------------------------------------------------------------------
  // WHAT GRID DRAWS IT WITH
  //---------------------------------------------------------------------------

  /**
   * Grid's configuration for the day drawn: one day, whole. Its ended events show whatever
   * `show_past_events` says, its hours reach its first and last event, and it is as tall as the
   * card leaves it. Null while no day is open.
   */
  get dayConfig(): Types.Config | null {
    const day = this._drawn;
    if (day === null) return null;
    const config = this._host.config();
    const events = this._host.shownEvents();
    const lanes = this._drawsLanes(config);
    const memo = this._config;
    if (
      memo &&
      memo.config === config &&
      memo.day === day &&
      memo.events === events &&
      memo.lanes === lanes &&
      memo.rows === this._bandRows
    ) {
      return memo.resolved;
    }
    const base = this._resolve(config, day, lanes, {});
    const { hours, first } = this._hoursOf(base, events);
    const resolved = hours ? this._resolve(config, day, lanes, hours) : base;
    this._config = { config, day, events, lanes, rows: this._bandRows, resolved, first };
    return resolved;
  }

  /**
   * Grid's configuration for one day. Written into its block as well as the card's own options, as
   * the block's lines win and grouping reads them again.
   *
   * @param config - The card's configuration
   * @param day - The day, `YYYY-MM-DD`
   * @param lanes - Whether it draws lanes
   * @param hours - Its hours, where they are not the configured ones
   * @returns The configuration, resolved for Grid
   */
  private _resolve(
    config: Types.Config,
    day: string,
    lanes: boolean,
    hours: { readonly start_time?: string; readonly end_time?: string },
  ): Types.Config {
    const own = {
      days_to_show: 1,
      show_past_events: true,
      show_empty_days: true,
      height: 'auto',
      max_height: 'none',
      lanes,
      ...(this._bandRows !== null && { allday_band_max_rows: this._bandRows }),
    };
    return ViewConfig.resolveEffectiveConfig(
      {
        ...config,
        ...own,
        start_date: day,
        time_grid: { ...blockOf(config), ...own, ...hours },
      } as Types.Config,
      'grid',
    );
  }

  /**
   * The hours that hold the day's every timed event, where one lies outside the configured ones, and
   * the minute the first of them starts at.
   *
   * @param config - The day's configuration, with the configured hours
   * @param events - The events shown
   * @returns The hours, whole ones, or null where the configured ones do, and the minute
   */
  private _hoursOf(
    config: Types.Config,
    events: Types.CalendarEventData[],
  ): { hours: { start_time: string; end_time: string } | null; first: number } {
    const [day] = EventUtils.groupEventsByDay(
      events,
      config,
      false,
      this._host.effectiveLanguage(),
      'grid',
      this._host.hass(),
    );
    const timed = day ? GridRender.timedOn(day) : [];
    if (timed.length === 0) return { hours: null, first: 0 };
    const band = Grid.resolveBand(
      ViewConfig.resolveTimeGridOption(config, 'start_time'),
      ViewConfig.resolveTimeGridOption(config, 'end_time'),
    );
    const first = Math.min(...timed.map((event) => event.startMin));
    const last = Math.ceil(Math.max(...timed.map((event) => event.endMin)) / 60);
    const from = Math.max(0, Math.min(band.startMin, Math.floor(first / 60) * 60));
    const until = Math.min(24 * 60, Math.max(band.endMin, last * 60));
    if (from === band.startMin && until === band.endMin) return { hours: null, first };
    return { hours: { start_time: clock(from), end_time: clock(until) }, first };
  }

  /**
   * Whether the day draws lanes: as the author wrote for Grid's day, else where the card names any,
   * with `lane:` on a profile or `lanes` on in a view. Either way only where two of them have room.
   * Every one is drawn, and those that don't fit scroll into view, so nobody is missing from the
   * day.
   *
   * @param config - The card's configuration
   * @returns True for lanes
   */
  private _drawsLanes(config: Types.Config): boolean {
    return this._namesLanes(config) && this._lanesFit;
  }

  /** Whether the opened day draws lanes, or undefined where fewer than two would. */
  get dayLanes(): boolean | undefined {
    if (!this.dayIsOpen || !this._lanesFit) return undefined;
    return this._namesLanes(this._host.config());
  }

  /** Whether the day is asked for in lanes. */
  private _namesLanes(config: Types.Config): boolean {
    return (
      this._host.laneChoice() ??
      (config._profiles?.profiles.some((profile) => typeof profile.lane === 'string') ||
        ViewConfig.VIEWS.some((view) =>
          Lanes.lanesOn(ViewConfig.resolveEffectiveConfig(config, view), view),
        ))
    );
  }

  /** Whether there are two lanes or more, and room for two: any more scroll into view. */
  private get _lanesFit(): boolean {
    const fit = this._host.fitConfig();
    const day = { ...fit, lanes: true, time_grid: { ...blockOf(fit), lanes: true } };
    return (
      Lanes.laneUniverse(day, 'grid').length >= 2 &&
      ViewConfig.dayHoldsLanes(day as Types.Config, this._host.measuredWidthPx())
    );
  }

  /**
   * The card's own height while the day is open, so a press never moves the dashboard: the height
   * it had, in which the hours scroll. One taller than the screen, as a long list is, takes the
   * screen's, so the whole day and its way back are in view; what is under it was out of sight.
   * A height the configuration writes stays as written, and a slot's is the dashboard's: the day
   * fills either.
   *
   * @returns The declarations for `ha-card`, or undefined while no day is open
   */
  get daySize(): Record<string, string> | undefined {
    if (!this.dayIsOpen) return undefined;
    return {
      ...FILL_CARD,
      'scroll-margin-top': SCREEN_HEAD,
      ...(this._held === null ? this._host.cardSize() : { height: `${this._held}px` }),
    };
  }

  //---------------------------------------------------------------------------
  // THE HEADING
  //---------------------------------------------------------------------------

  /**
   * The toolbar's heading while the day is open: the day, and after it what a day's own header says
   * besides its date, its forecast, its week and its date in a second calendar.
   *
   * @param short - Whether it takes the language's short form
   * @param step - How it shares the row with the mode button, where one is drawn
   * @returns The heading
   */
  dayHeading(
    short: boolean,
    step?: HeadingStep & { readonly wraps: boolean },
  ): Toolbar.MonthHeading | undefined {
    const day = this.dayAsked;
    if (!day) return undefined;
    const now = new Date();
    const language = this._host.effectiveLanguage();
    const shortest = Paging.dayHeadings(language, 'short', now, day);
    return {
      text: Paging.dayHeadingParts(day, language, short ? 'short' : 'long', now),
      ...(short && {
        spoken: Paging.monthHeadingText(Paging.dayHeadingParts(day, language, 'long', now)),
      }),
      reserve: [],
      full: Paging.dayHeadings(language, 'long', now, day),
      short,
      // A day has no shorter form than the short one.
      shorter: [shortest, shortest],
      ...(step && { wraps: step.wraps, tight: step.mode === 'icon' }),
      range: MonthRender.monthDayTitle(day, language),
      languageMark: TextDirection.languageMark(language, this._host.hass()),
      after: this._facts(day, language),
    };
  }

  /**
   * The range the heading says to a screen reader: on the way back from a day the view's name and
   * its range, so the return is said once; from the next page on what the view says itself.
   *
   * @param range - The view's range
   * @returns What to say, or undefined where the view was not just come back to
   */
  dayReturned(range: string): string | undefined {
    const back = this._returned;
    if (!back) return undefined;
    if (back.page === this._pages.pageRequested && back.view === this._host.layoutName()) {
      return `${back.view}, ${range}`;
    }
    this._returned = null;
    return undefined;
  }

  /**
   * What the day's own header would say besides its date.
   *
   * @param day - The day
   * @param language - The card's language
   * @returns The line, or undefined where there is nothing to say
   */
  private _facts(day: Date, language: string): TemplateResult | undefined {
    const config = this.dayConfig;
    if (!config) return undefined;
    const weather = Leaves.renderDateWeather(day, config, this._host.weatherForecasts());
    const week =
      config.show_week_numbers === null || !config.show_current_week_number
        ? null
        : EventUtils.calculateWeekNumberWithMajorityRule(
            day,
            config,
            FormatUtils.getFirstDayOfWeek(config.first_day_of_week, this._host.hass()?.locale),
          );
    const secondary = MonthRender.monthDaySecondary(day, language, config);
    if (weather === nothing && week === null && !secondary) return undefined;
    return html`<div class="day-facts">
      ${weather}${week === null ? nothing : html`<div class="week-number">${week}</div>`}${
        secondary ? html`<span class="day-facts-date">${secondary.text}</span>` : nothing
      }
    </div>`;
  }

  /**
   * The date navigation while the day is open: a day at a time, home the view's home day.
   *
   * @param nav - The view's own, whose names and picker it keeps
   * @returns The navigation, or undefined where the card draws none
   */
  dayNavigation(nav: Toolbar.DateNavigation | undefined): Toolbar.DateNavigation | undefined {
    if (!nav || !this.dayIsOpen) return nav;
    const now = new Date();
    return {
      ...nav,
      homeName: Paging.homeButtonName(
        { start: this._homeDay(now), days: 1 },
        this._host.effectiveLanguage(),
        now,
      ),
      homeConfirming: false,
      onPrevious: () => this.slideToDay(this._dayBeside(-1)),
      onHome: () => this.slideToDay(this._homeDay(new Date())),
      onNext: () => this.slideToDay(this._dayBeside(1)),
    };
  }

  /**
   * The way back, on the line above the day: an arrow and the name of the view it leads to.
   *
   * @returns The button, or undefined while no day is open
   */
  get wayBack(): TemplateResult | undefined {
    if (!this.dayIsOpen) return undefined;
    const name = this._host.layoutName();
    const back = this._host.haString('ui.common.back') ?? UNLOCALIZED_BACK;
    return html`<button
      type="button"
      class="day-way-back"
      aria-label=${`${back}, ${name}`}
      @pointerdown=${Toolbar.stopCardGesture}
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        this.leaveDay(ev.detail === 0);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${mdiArrowLeft}></path></svg
      ><span>${name}</span>
    </button>`;
  }

  /**
   * What Grid draws of the day's date: its own only where no heading names the day, and what the
   * card may say of a day that holds nothing, the filter's word and its way out where that hides
   * what the day holds. Undefined while no day is open.
   *
   * @param days - The day as grouped, on its own
   * @param headed - Whether the toolbar draws its heading
   * @returns What to draw
   */
  dayNote(days: ReadonlyArray<Types.EventsByDay>, headed: boolean): GridRender.DayNote | undefined {
    const day = this.dayDrawn;
    if (!day) return undefined;
    const empty = days.every((each) =>
      Boolean(!each.todos && each.events.every((event) => event._isEmptyDay)),
    );
    return { headed, note: empty ? this._emptyNote(day) : nothing };
  }

  /**
   * What the card may say of a day that holds nothing.
   *
   * @param day - The day
   * @returns The words, or nothing where no calendar answered
   */
  private _emptyNote(day: Date): TemplateResult | typeof nothing {
    const filtered = this._host.filterEmptied(day);
    if (filtered) return html`<div class="day-empty">${filtered}</div>`;
    const known = this._host.emptyDays();
    if (known === 'unknown') return nothing;
    const words = Localize.getTranslations(this._host.effectiveLanguage());
    return html`<div class="day-empty">
      ${known === 'partial' ? words.noEventsLoaded : words.noEvents}
    </div>`;
  }

  //---------------------------------------------------------------------------
  // THE KEYBOARD
  //---------------------------------------------------------------------------

  /**
   * Escape in the card, once nothing in it took the key: one layer, the opened day.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns Whether it left the day
   */
  handleDayKey(ev: KeyboardEvent): boolean {
    if (ev.key !== 'Escape' || !this.dayIsOpen || ev.defaultPrevented) return false;
    // A menu's or a picker's own, which is a dialog of the card's.
    const path = ev.composedPath();
    const card = path.indexOf(ev.currentTarget as EventTarget);
    if (path.slice(0, card).some((node) => (node as Element).localName === 'dialog')) return false;
    ev.preventDefault();
    ev.stopPropagation();
    this.leaveDay(true);
    return true;
  }

  //---------------------------------------------------------------------------
  // ONCE DRAWN
  //---------------------------------------------------------------------------

  /** The card's own box, once drawn. */
  private get _card(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('ha-card') ?? null;
  }

  /** The events area, which scrolls the hours. */
  private get _area(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  /** After every update: the place and the height the day needs, its hours and the focus owed. */
  dayUpdated(): void {
    if (!this._host.isConnected() || this._host.isInitialLoad()) return;
    // While another day's events load, the last day's stay, dimmed: nothing on them answers.
    if (this.dayIsOpen) this._area?.toggleAttribute('inert', this.dayPending);
    if (this.dayIsOpen && !this.dayPending) {
      this._bringOnScreen();
      this._watchArea();
      this._fitBand();
      this._growToLeast();
      this._placeHours();
    }
    this._settleFocus();
  }

  /**
   * Has the day's heading in view, once per opening: a date pressed far down a long list leaves the
   * card's top above the screen, or above the column it scrolls in. A card taller than that takes
   * its height.
   */
  private _bringOnScreen(): void {
    const card = this._card;
    if (this._onScreen || !card || card.offsetHeight <= 0) return;
    this._onScreen = true;
    const column = verticalScrollerOf(card);
    const above = column ? column.getBoundingClientRect().top : 0;
    // Home Assistant's header covers the page's top, never a column's own.
    const head = column ? SCREEN_FOOT : computedPx(getComputedStyle(card).scrollMarginTop);
    const top = card.getBoundingClientRect().top - above;
    if (top < head - SCREEN_FOOT) {
      scrollBehind(card, top - head);
      this._broughtTo = card.getBoundingClientRect().top;
    }
    const height = column ? column.clientHeight : window.innerHeight;
    const room = Math.floor(height - head - SCREEN_FOOT);
    const taller = !this._host.holdsSectionsSlot() && (this._held ?? card.offsetHeight) > room;
    if (taller && room > 0) {
      this._held = room;
      this._host.requestUpdate();
    }
  }

  /** Hears the events area's height change on its own, as a card's slot or the window does. */
  private _watchArea(): void {
    const area = this._area;
    if (this._watched?.area === area) return;
    this._watched?.observer.disconnect();
    this._watched = null;
    if (!area) return;
    const observer = new ResizeObserver(() => {
      if (this.dayIsOpen && !this.dayPending) this._fitBand();
    });
    observer.observe(area);
    this._watched = { area, observer };
  }

  /**
   * Gives the all-day band as many rows as a third of the events area holds, and never fewer than
   * one, whatever the row limit says: what a day has besides its hours is hidden only where there is
   * no room for it, and never leaves the hours without theirs.
   *
   * Counted in the tallest row the band has had for the day at this width, never in the tallest one
   * drawn now: a to-do's row is taller than a banner's, and where the rows let in decided the
   * height, a to-do could leave for want of room, and come back for the room it left, without end.
   */
  private _fitBand(): void {
    const area = this._area;
    const band = area?.querySelector<HTMLElement>('.grid-allday-band');
    if (!area || !band || area.clientHeight <= 0) return;
    const style = getComputedStyle(band);
    // One day's lanes lay the band's rows out in a grid of their own.
    const rowsIn = getComputedStyle(band.querySelector('.grid-band-lanes') ?? band);
    const tracks = rowsIn.gridTemplateRows.split(' ').map(computedPx);
    const drawn = Math.max(...tracks.filter((track) => track > 0));
    if (!Number.isFinite(drawn)) return;
    const key = `${this._drawn} ${area.clientWidth}`;
    const row = Math.max(drawn, this._bandRow?.key === key ? this._bandRow.px : 0);
    this._bandRow = { key, px: row };
    const gap = computedPx(rowsIn.rowGap);
    const around = computedPx(style.paddingTop) + computedPx(style.paddingBottom);
    const fit = Math.floor((area.clientHeight * BAND_SHARE - around + gap) / (row + gap));
    const rows = Math.max(1, fit);
    if (rows === this._bandRows) return;
    this._bandRows = rows;
    this._host.requestUpdate();
  }

  /**
   * Grows a card too low for a day: to its rows over the hours and four of them. Only a card that
   * grows with its events, and back to its own height as the day closes.
   */
  private _growToLeast(): void {
    const card = this._card;
    const area = this._area;
    const body = area?.querySelector<HTMLElement>('.grid-day-body');
    const grid = body?.parentElement;
    if (this._held === null || !card || !area || !body || !grid || area.clientHeight <= 0) return;
    const hour = ViewConfig.hourHeightPx(this.dayConfig ?? this._host.config());
    const head = body.getBoundingClientRect().top - grid.getBoundingClientRect().top;
    const least = Math.ceil(
      card.offsetHeight - area.clientHeight + Math.max(0, head) + LEAST_HOURS * hour,
    );
    if (least <= this._held) return;
    this._held = least;
    this._host.requestUpdate();
  }

  /**
   * Puts the hours where the day is worth reading from, once per day: today an hour before now,
   * any other day at its first timed event. A scroll the viewer made afterwards is kept.
   */
  private _placeHours(): void {
    if (this._placed === this._drawn) return;
    const area = this._area;
    const body = area?.querySelector<HTMLElement>('.grid-day-body');
    const day = this.dayDrawn;
    if (!area || !body || !day || area.clientHeight <= 0) return;
    this._placed = this._drawn;
    if (area.scrollHeight <= area.clientHeight) return;
    const config = this.dayConfig!;
    const band = Grid.resolveBand(
      ViewConfig.resolveTimeGridOption(config, 'start_time'),
      ViewConfig.resolveTimeGridOption(config, 'end_time'),
    );
    const now = new Date();
    const minute = Zone.sameDay(day, now)
      ? Grid.minutesFromMidnight(now) - LEAD_MINUTES.now
      : this._config!.first - LEAD_MINUTES.event;
    const share = (minute - band.startMin) / (band.endMin - band.startMin);
    // The rows over the hours stay at the area's top as it scrolls, so the hours move under them.
    // They are pinned only once measured, and WebKit's scroll anchoring then follows what they
    // covered, an hour or two on.
    area.style.setProperty('overflow-anchor', 'none');
    area.scrollTop = Math.max(0, share * body.offsetHeight - LEAD_ROOM);
  }

  /** Puts focus where the day, or the view it came back to, starts, once that is drawn. */
  private _settleFocus(): void {
    const focus = this._focus;
    if (!focus || this._pages.pageLoads) return;
    const root = this._host.renderRoot();
    if (!root) return;
    this._focus = null;
    if (focus.day === null) {
      focusOn(
        root.querySelector<HTMLElement>('.toolbar-month-button') ??
          root.querySelector<HTMLElement>('.day-way-back'),
        focus.ring,
      );
      return;
    }
    const area = this._area;
    const behind = this._behind;
    this._behind = null;
    const returned = behind?.page === this._pages.pageRequested;
    const inYear = this._host.layoutView() === 'year';
    const day = Paging.pageStart(focus.day);
    // A year as a list keeps the row that was read, and any year goes to a day never pressed in it.
    const stood = !inYear || (!this._host.yearDrawsDates() && behind?.pressed === true);
    if (area && behind && returned && stood) {
      // As in `_placeHours`: what is pinned only once measured would take the place along with it.
      area.style.setProperty('overflow-anchor', 'none');
      area.scrollTop = behind.top;
      area.scrollLeft = behind.left;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => area.style.removeProperty('overflow-anchor')),
      );
    }
    // The list beside a month's weeks goes to its place first, which the date is looked for in.
    this._month.syncMonthDays();
    const target = (inYear && this._host.yearControlFor(day)) || this._dateOn(day);
    // The day it was opened on stands where it stood; one turned to since may be out of sight. A
    // header that stays at the area's top reads as out of sight until it is measured again, so its
    // place is never asked of it.
    const stands = returned && !inYear && behind?.day === focus.day;
    if (area && target && !stands) {
      this._host.measureArea();
      bringIntoArea(area, target);
    }
    const card = this._card;
    // What the opening moved the dashboard by goes back, unless the reader moved it since.
    if (card && behind && this._broughtTo !== null) {
      const top = card.getBoundingClientRect().top;
      if (Math.abs(top - this._broughtTo) < 1) scrollBehind(card, top - behind.at);
    }
    if (card && target && !onScreen(target)) {
      if (behind?.day === focus.day)
        scrollBehind(card, card.getBoundingClientRect().top - behind.at);
      if (!stands && !onScreen(target))
        target.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    }
    focusOn(target ?? root.querySelector<HTMLElement>('.toolbar-month-button') ?? card, focus.ring);
  }

  /**
   * The date a view draws for a day: its button or its cell where a press on it does something, else
   * where it names the day. Of several, as in a narrow month, the last, the date over the list. Where
   * the view leaves the day out, the last day before it, else the view's first.
   *
   * @param day - The day
   * @returns The date, or null where the view draws none
   */
  private _dateOn(day: Date): HTMLElement | null {
    const area = this._area;
    if (!area) return null;
    let own: HTMLElement | null = null;
    let before: { element: HTMLElement; at: number } | null = null;
    let first: { element: HTMLElement; at: number } | null = null;
    for (const element of area.querySelectorAll<HTMLElement>(Activation.DAYS_NAMED)) {
      const drawn = Activation.dayControlOn(element) ?? Activation.dayNamedBy(element);
      if (drawn === undefined) continue;
      // The date of a List day going on in another column, which is for the eye alone.
      if (element.querySelector(':scope > [aria-hidden="true"] .date-again')) continue;
      // Any moment of the day: a day as grouped is stamped with its first event's.
      const at = Dates.startOfDay(new Date(drawn)).getTime();
      if (at === day.getTime()) own = element;
      if (at < day.getTime() && (!before || at >= before.at)) before = { element, at };
      if (!first || at <= first.at) first = { element, at };
    }
    return own ?? (before ?? first)?.element ?? null;
  }

  /**
   * Lets go of the page's keys as the card leaves it. The day stays for a card put back on the page,
   * as one is that Home Assistant set aside while hidden, and for the browser's Back from another
   * page; a day without an entry ends with its page.
   */
  dayDetached(): void {
    const kept = dayHistory.detached(this.inHistory);
    if (this.dayIsOpen && !kept && location.pathname !== this._at) this.dropDay();
    this._release();
  }

  /** Takes this card's day off those the page's Escape leaves. */
  private _release(): void {
    this._watched?.observer.disconnect();
    this._watched = null;
    const at = OPENED.indexOf(this);
    if (at < 0) return;
    OPENED.splice(at, 1);
    if (OPENED.length === 0) window.removeEventListener('keydown', onPageKey);
  }

  /**
   * Hears the page's keys again, for a card put back with its day still open. Come to by a link
   * rather than by the browser's Back, the page shows the view behind.
   */
  dayAttached(): void {
    if (this._owesEntry) {
      this._owesEntry = false;
      void dayHistory.opened(this.inHistory);
    } else dayHistory.attached(this.inHistory);
    if (!this.dayIsOpen || OPENED.includes(this)) return;
    if (OPENED.push(this) === 1) window.addEventListener('keydown', onPageKey);
  }
}

//-----------------------------------------------------------------------------
// HELPERS
//-----------------------------------------------------------------------------

/** A card's own options for Grid, or none. */
function blockOf(config: Types.Config): Partial<Types.TimeGridOverrides> {
  return Helpers.isConfigBlock(config.time_grid) ? config.time_grid : {};
}

/**
 * A time of day as the configuration writes one.
 *
 * @param minutes - Minutes from midnight, up to the day's end
 * @returns `HH:MM`
 */
function clock(minutes: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Whether an element's middle is on the screen. */
function onScreen(element: HTMLElement): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  const middle = (top + bottom) / 2;
  return middle >= 0 && middle <= window.innerHeight;
}

/**
 * Scrolls the events area, and nothing around it, until an element is in its view, clear of what
 * stays over it and of its fades.
 *
 * @param area - The events area
 * @param element - What to bring into view
 */
function bringIntoArea(area: HTMLElement, element: HTMLElement): void {
  const box = area.getBoundingClientRect();
  const at = element.getBoundingClientRect();
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(area);
  const above = at.top - (box.top + computedPx(scrollPaddingTop));
  const below = at.bottom - (box.bottom - computedPx(scrollPaddingBottom));
  if (above < 0) area.scrollTop += above;
  else if (below > 0) area.scrollTop += Math.min(below, above);
}
