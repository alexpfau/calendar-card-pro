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

import { TemplateResult, html, nothing } from 'lit';

import * as Activation from './activation';
import { FILL_CARD } from './card-size';
import * as GridRender from './grid';
import type { GridRoom } from './grid-room';
import * as Leaves from './leaves';
import type { RowPlace } from './list-columns-controller';
import * as MonthRender from './month';
import type { MonthController } from './month-controller';
import type { PagesController } from './pages-controller';
import { DEV_READING_TRACE, readingLanded, readingPressed } from './reading-trace';
import type { Move } from './relay';
import type { Arrival } from './swipe-controller';
import * as Toolbar from './toolbar';
import type { VisitIntent } from './visit-fence';
import {
  type Opened,
  type WayBackForm,
  hearEscape,
  ignoreEscape,
  leaveOnEscape,
  renderWayBack,
} from './way-back';
import { TIMING } from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { type HistoryDay, type HistoryVisit, dayHistory } from '../interaction/day-history';
import * as Localize from '../translations/localize';
import { computedPx } from '../utils/content-box';
import * as Dates from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import type { HeadingStep } from '../utils/heading-fit';
import * as Helpers from '../utils/helpers';
import * as Lanes from '../utils/lanes';
import * as Logger from '../utils/logger';
import { isPhone } from '../utils/media';
import * as MonthDay from '../utils/month-day';
import { scrollBehind, verticalScrollerOf } from '../utils/page-scroll';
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
export const LEAST_ROOM = 160;

/** The hours a card that grows with its events shows at least, at the height the card gives one. */
const LEAST_HOURS = 4;

/** What stays free under a card fitted to the screen, in pixels. */
const SCREEN_FOOT = 8;

/** Keeps the card's top clear of Home Assistant's own header, which stays over the page. */
const SCREEN_HEAD =
  'calc(var(--header-height, 56px) + var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 8px)';

//-----------------------------------------------------------------------------
// THE CARD
//-----------------------------------------------------------------------------

/** What the opened day asks of the card. */
export interface OpenedDayHost {
  cardRightToLeft(): boolean;
  /** The declarations the view behind writes for the card's own height, none where it has none. */
  cardSize(): Record<string, string>;
  /** Has List's columns show a day of their page: one they left out as read, or one further on. */
  columnsShow(day: string): void;
  /** The part of a day pressed in List's columns, where the day goes on there from another one. */
  columnsPart(pressed: Element): RowPlace | null;
  /** What takes focus on the way back to it, where the day's own date is out of view. */
  columnsPartControl(part: RowPlace): HTMLElement | undefined;
  /** Whether List's columns draw a day they are to show; they ask for another draw where they don't yet. */
  columnsReach(day: string): boolean;
  /** Where a day stands in List's columns, which says whether it still does; null without any. */
  columnsAt(day: string, part: RowPlace | null): string | null;
  /** Has List's columns bring an item into view, no further than it takes. */
  columnsBring(item: HTMLElement): void;
  /** Gives focus in List's columns, which stay where they stand for it. */
  columnsStay(focus: () => void): void;
  config(): Types.Config;
  effectiveLanguage(): string;
  emptyDays(): MonthRender.EmptyDays;
  /** Draws the page asked for with what the year holds of it (`CalendarCardPro._drawAhead`). */
  drawAhead(): void;
  /** Fades something in where it stands, until another motion begins (`SwipeController.fadeIn`). */
  fadeIn(elements: ReadonlyArray<HTMLElement>): void;
  /** Why a day is empty where the calendar filter hides what it holds, with its way out. */
  filterEmptied(day: Date): TemplateResult | undefined;
  /** The configuration a view's days are fitted with: every calendar and list this viewer has. */
  fitConfig(): Types.Config;
  hass(): Types.Hass | undefined;
  haString(key: string): string | undefined;
  holdsSectionsSlot(): boolean;
  /** Whether the request for events last made failed. */
  pageFailed(): boolean;
  /** Whether a load that every calendar answered has covered the day, in the card's zone. */
  dayComplete(key: string): boolean;
  /** Whether events are being loaded. */
  eventsLoad(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  /** Whether this viewer or the author wants a day in lanes; undefined where neither says for Grid. */
  laneChoice(): boolean | undefined;
  /** The author's `min_lane_width` for Grid's Day: its own, Grid's or the card's; undefined for none. */
  dayLaneWidth(): number | undefined;
  /** The view behind the day, and what the switcher calls it. */
  layoutView(): Types.EffectiveView;
  layoutName(): string;
  openedMonthHistory(): HistoryDay;
  stageHistoryVisit(visit: HistoryVisit, run: VisitIntent): void;
  /** A day of the month Month's heading names. */
  monthShown(): Date;
  /** Whether the page Month is on is the day's own month (`month-controller.ts`). */
  monthHolds(day: Date): boolean;
  /** Has Year show the year that holds a day, with the day in view. */
  yearToDay(day: Date): void;
  /** Whether Year is a list of dates here, which keeps its own place. */
  yearDrawsDates(): boolean;
  /** Tells Year what of it a day opens from, and asks what takes focus on the way back. */
  yearOpensDay(from: HTMLElement | undefined): void;
  yearControlFor(day: Date): HTMLElement | undefined;
  /** Has the view on the card leave for the next one, before that is drawn (`Relay.begin`). */
  relay(move: Move): void;
  /** Reads what stays over the events area again, which what is scrolled into view keeps clear of. */
  measureArea(): void;
  /** Measures the pinned Grid rows before projecting the reading minute. */
  pinHead(): void;
  measuredWidthPx(): number | null;
  /** The card's own width, open to-do lists beside the calendar or not. */
  cardWidthPx(): number | null;
  /** Whether there are open to-do lists beside the calendar that a press may close. */
  listsYield(): boolean;
  openDayPanel(
    day: Date,
    anchor: HTMLElement,
    focusRinged?: boolean,
    returnToAnchor?: boolean,
  ): void;
  /** The card's shadow root, from its first time on the page on. */
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
  setSwipeArrival(value: Arrival | null): void;
  shownEvents(): Types.CalendarEventData[];
  /** Whether a Summary that scrolls on is behind the day, and whether it had a day wholly in view. */
  daysRunOn(): boolean;
  /** Whether Grid's days slide sideways. */
  gridSlides(): boolean;
  /** Whether every calendar answered for a day drawn among those that slide. */
  gridKnows(day: Date): boolean;
  /** Tells days that slide of one asked for by name (`GridRun.toDay`). */
  gridToDay(day: Date): void;
  /** Has days that slide go on to the next one, or back, where they do (`GridRun.turn`). */
  turnSlid(direction: -1 | 1): boolean;
  daysStoodOver(day: Date): boolean;
  weatherForecasts(): Types.WeatherForecasts;
}

/** Where focus goes once the card has drawn what it was asked for. */
interface PendingFocus {
  /** The day to find on the view behind, or null for the opened day's own heading. */
  readonly day: string | null;
  /** Whether it shows its ring: the way there was the keyboard's. */
  readonly ring: boolean;
}

//-----------------------------------------------------------------------------
// THE CONTROLLER
//-----------------------------------------------------------------------------

/** One card's opened day. */
export class OpenedDayController {
  constructor(
    private readonly _host: OpenedDayHost,
    private readonly _pages: PagesController,
    private readonly _month: MonthController,
    private readonly _room: GridRoom,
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
   * where on the screen the card began, whether it was pressed there rather than searched for,
   * on which part of it, where List's columns had it go on in another, and the month it showed.
   */
  private _behind: {
    readonly page: string | null;
    readonly day: string;
    readonly top: number;
    readonly left: number;
    readonly at: number;
    readonly pressed: boolean;
    readonly part: RowPlace | null;
    /** Where it stood in List's columns (`columnsAt`). */
    readonly column: string | null;
    /** The month its heading named, where the view was Month. */
    readonly month: Date | null;
    readonly weekdays?: MonthRender.DayWeekdays;
    /** The hour the day opened at, where that was somebody's, and the one it was left at. */
    minute?: number | null;
    leftAt?: number | null;
  } | null = null;

  /** Ends the guard against what the press that opened or left the day still sends (`guardPress`). */
  private _unguard?: () => void;

  /** Whether the day was brought onto the screen, once per opening. */
  private _onScreen = false;

  private _readingTicket?: object;
  private _traceDrawOwed = false;

  /** Where on the screen that left the card, where the dashboard moved for it. */
  private _broughtTo: number | null = null;

  /**
   * Whether the day on screen is the one that was opened, which is said with what it is, by what takes
   * focus. One turned to since, that one again among them, is said by its date alone.
   */
  private _opening = false;

  /** Whether focus is owed to the way back, and whether it shows there (`settleBack`). */
  private _backOwed: { readonly ring: boolean } | null = null;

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
    showAgain: (visit) => {
      const month = this._host.openedMonthHistory();
      if (visit?.after?.includes(month)) {
        this._host.stageHistoryVisit(visit, (hop) => {
          if (!this.dayIsOpen && this._last) {
            this._open(this._last, false, undefined, hop.before.includes(month));
          }
        });
      } else if (!this.dayIsOpen && this._last) this._open(this._last, false);
    },
    hide: (_asked, visit) => {
      // A card off the page has nothing to go back to: it only lets go of its day.
      const month = this._host.openedMonthHistory();
      if (visit && (visit.before.includes(month) || visit.after?.includes(month))) {
        this._host.stageHistoryVisit(visit, (hop) => {
          if (this._host.isConnected() && hop.after?.includes(month)) {
            this._leave(false);
          } else this._close();
        });
      } else if (this._host.isConnected()) this._leave(false);
      else this._close();
    },
  };

  /** The day as its way back and Escape leave it. */
  private readonly _opened: Opened = { leave: (keyboard) => this.leaveDay(keyboard) };

  /** The address of the page the day was opened on. */
  private _at = '';

  /** The day's configuration, and what it was worked out from. */
  private _config: {
    readonly config: Types.Config;
    readonly day: string;
    readonly events: Types.CalendarEventData[];
    readonly lanes: boolean;
    readonly rows: number | null;
    readonly timeFont: number | undefined;
    readonly phone: boolean;
    readonly resolved: Types.Config;
    /** The hour of its first event, where it scrolls through the whole day and that is before the set hours. */
    readonly opensAt?: number;
  } | null = null;

  //---------------------------------------------------------------------------
  // STATE
  //---------------------------------------------------------------------------

  /** Whether a day is open. */
  get dayIsOpen(): boolean {
    return this._asked !== null;
  }

  /** The weekday band carried from the Month form this visit opened from. */
  get dayWeekdays(): MonthRender.DayWeekdays | undefined {
    return this.dayIsOpen ? this._behind?.weekdays : undefined;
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

  /**
   * Whether the day drawn waits for its events, while no load every calendar answered has covered
   * it (backlog item 1058), as a far day opened from Year. Its hours stand there meanwhile, with what
   * is held of it, nothing says that it is empty, and no hour moves as the events land
   * (`GridRoom.placeHours`). One question, whichever request answers it: a refresh, a
   * reconnect or a change of time zone does not end the wait, and a new attempt after a failure
   * waits again.
   */
  get dayLoads(): boolean {
    const key = this._drawn;
    if (key === null || this._host.pageFailed()) return false;
    if (this._host.dayComplete(key)) {
      // Complete once, it stays drawn: a change of zone loads again without hiding its hours.
      if (this._cold === key) this._cold = null;
      return false;
    }
    return this._cold === key && (this._host.eventsLoad() || this._pages.pageLoads);
  }

  /** The day drawn, where no complete load had covered it when it was first drawn, or null. */
  private _cold: string | null = null;

  /** What the last draw had of a day's events while they loaded (`dayLoads`), or null where they were in. */
  private _waited: ReadonlySet<Element> | null = null;

  /** Whether the card's height is set from outside: by a dashboard's slot or a `card_height`. */
  get heightIsSet(): boolean {
    return (
      this._host.holdsSectionsSlot() ||
      ViewConfig.resolveCardSize(this._host.config(), this._host.layoutView()).height !== 'auto'
    );
  }

  /**
   * Whether the opened day keeps to a height that was given, rather than growing to what a day needs
   * (`_growToLeast`). Undefined while none is open.
   */
  get dayHeightGiven(): boolean | undefined {
    return this.dayIsOpen ? this._held === null : undefined;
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
  private _open(day: Date, keyboard: boolean, from?: HTMLElement, moves = true): void {
    if (DEV_READING_TRACE) {
      readingPressed(this._host.renderRoot());
      this._traceDrawOwed = true;
    }
    const key = FormatUtils.getLocalDateKey(day);
    const month = this._monthOn();
    if (moves) this._relay(true, day, month, from);
    const card = this._card;
    const part = (from && this._host.columnsPart(from)) ?? null;
    const set = this._host.holdsSectionsSlot() || 'height' in this._host.cardSize();
    this._held = set || !card || card.offsetHeight <= 0 ? null : card.offsetHeight;
    this._behind = {
      page: this._pages.pageRequested,
      day: key,
      top: this._area?.scrollTop ?? 0,
      // Days that slide put themselves there, on a track no other view has.
      left: this._host.gridSlides() ? 0 : (this._area?.scrollLeft ?? 0),
      at: card?.getBoundingClientRect().top ?? 0,
      pressed: from !== undefined,
      part,
      column: this._host.columnsAt(key, part),
      month,
      weekdays: month ? this._month.dayWeekdays() : undefined,
    };
    if (this._host.layoutView() === 'year') this._host.yearOpensDay(from);
    this._onScreen = false;
    this._broughtTo = null;
    this._asked = this._drawn = key;
    this._cold = this._host.dayComplete(key) ? null : key;
    this._at = location.pathname;
    this._returned = null;
    if (this._host.layoutView() === 'grid') this._room.keepHour(key);
    else this._room.placeAgain();
    this._behind.minute = this._room.readMinute();
    if (this._host.layoutView() === 'month' || this._cold) this._beginReading(key);
    this._focus = { day: null, ring: keyboard };
    this._opening = true;
    hearEscape(this._opened);
    this._load(day);
    if (this._host.layoutView() === 'year') this._host.drawAhead();
    this._unguard?.();
    if (!keyboard) {
      const within = this._month.doubleTapped ? TIMING.DOUBLE_PRESS : undefined;
      this._unguard = guardPress(this._host.renderRoot(), within);
    }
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
    // The card at full size grows by itself.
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
    if (DEV_READING_TRACE && this.dayIsOpen) {
      readingPressed(this._host.renderRoot());
      this._traceDrawOwed = true;
    }
    const drawn = this.dayDrawn;
    const month = drawn && (this._backInMonth(drawn)?.month ?? this._monthOn());
    if (drawn) this._relay(false, drawn, month);
    const day = this._close();
    if (!day) return false;
    this.revealDay(day, keyboard);
    this._returned = { page: this._pages.pageRequested, view: this._host.layoutName() };
    this._pages.sayDates();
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

  /** Closes the day with the month it was opened in, which the browser went back past. */
  closeDay(): void {
    this._close();
  }

  /** Has the view behind and the day give way to one another (`relay.ts`), before either is drawn. */
  private _relay(into: boolean, date: Date, month: Date | null, pressed?: Element): void {
    const view = this._host.layoutView();
    const over = view === 'grid' ? 'days' : view === 'list' || view === 'column' ? 'agenda' : view;
    this._host.relay({
      over,
      under: 'day',
      into,
      date,
      pressed,
      renames: this._renames(date, month),
    });
  }

  /** What the heading said over the view behind, as a day opened. */
  private _headed = '';

  /** Whether the heading names another month over the day than over the view behind it, in whatever form. */
  private _renames(date: Date, month: Date | null): boolean {
    if (month) return Paging.pageKey(date).slice(0, 7) !== Paging.pageKey(month).slice(0, 7);
    if (!this.dayIsOpen) {
      const title = this._host.renderRoot()?.querySelector('.toolbar-month-text');
      this._headed = title?.textContent?.trim() ?? '';
    }
    const language = this._host.effectiveLanguage();
    const [long, short] = (['long', 'short'] as const).map((form) =>
      Paging.monthHeadingText(Paging.monthHeadingParts(date, language, form)),
    );
    // A narrow heading draws the short form and says the long one after it.
    return ![long, short, short + long].includes(this._headed);
  }

  /** Lets go of the day drawn. */
  private _close(): Date | null {
    const day = this.dayDrawn;
    if (!day) return null;
    this._last = day;
    this._asked = this._drawn = this._held = this._focus = this._config = this._backOwed = null;
    this._cold = null;
    this._waited = null;
    this._readingTicket = undefined;
    if (this._behind) this._behind.leftAt = this._room.readMinute();
    this._room.leaveScroll();
    ignoreEscape(this._opened);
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
    const key = FormatUtils.getLocalDateKey(day);
    const behind = this._behind;
    // Of List's columns one can be pressed that is cut off at the edge, and is on no page of theirs.
    const stays =
      behind?.pressed === true && behind.day === key && this._host.layoutView() === 'list';
    if (behind && (stays || this._host.daysRunOn())) {
      // Days that scroll on stand where they stood, whatever page this one needed loaded. One turned to
      // that is not among them goes to the top, as a date picked does.
      if (behind.day !== key && !this._host.daysStoodOver(day)) this._pages.goToDay(day);
      else this._pages.goToPage(behind.page === null ? null : Paging.pageStart(behind.page));
      this._host.requestUpdate();
    } else this.carryDay(day);
    this._focus = { day: key, ring: keyboard };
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
    if (!this._turnBehind(day)) {
      const elsewhere =
        this._host.layoutView() === 'month' &&
        this._behind?.day !== key &&
        !this._host.monthHolds(day);
      if (elsewhere || !this._pages.holds(day)) this._pages.goToDay(day);
      else this._host.columnsShow(key);
    }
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
    if (!this.dayIsOpen) return false;
    if (key === this._asked) {
      this._host.gridToDay(day);
      return false;
    }
    this._asked = key;
    this._opening = false;
    this._pages.sayDates();
    this._load(day);
    this._host.gridToDay(day);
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
   * Makes the day that days which slide have come to the one open (`GridRun`): it is there already, so
   * nothing arrives.
   *
   * @param day - The day
   * @param asked - Whether somebody turned there, as by an arrow, so that its date is said
   * @returns Whether it is the one drawn now; not while its events load
   */
  slidTo(day: Date, asked: boolean): boolean {
    const key = FormatUtils.getLocalDateKey(day);
    if (!this.dayIsOpen) return false;
    if (key !== this._asked) {
      this._asked = key;
      this._opening = false;
      if (asked) this._pages.sayDates();
      else this._pages.leaveUnsaid();
      this._load(day);
      this._host.requestUpdate();
    }
    return !this.dayPending;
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

  /** Turns to it, as ‹ and › do: the days slide there where they can. */
  private _turnTo(direction: -1 | 1): void {
    if (!this._host.turnSlid(direction)) this.slideToDay(this._dayBeside(direction));
  }

  /**
   * Turns to the next day or the one before, for a swipe, or by a week for one over the week.
   *
   * @param direction - `-1` for back, `1` for forward
   * @param days - How far
   * @returns Whether it turned
   */
  turnDay(direction: -1 | 1, days = 1): boolean {
    return this.showDay(Dates.addDays(this.dayAsked ?? new Date(), direction * days));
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
    if (!this._pages.loadCovers(day) && !this._turnBehind(day)) this._pages.goToDay(day);
    if (!this._pages.loadCovers(day) && !this._pages.loadThrough(day)) {
      this._pages.goToPage(Dates.startOfDay(day));
    }
    this.settleDay();
  }

  /** Draws the day asked for once the events held are those of its page. Before every render. */
  settleDay(): void {
    if (this._asked !== null && !this._pages.pageLoads) {
      this._drawn = this._asked;
      const cold = this._host.dayComplete(this._drawn) ? null : this._drawn;
      if (cold !== null && cold !== this._cold) this._beginReading(cold);
      this._cold = cold;
    }
  }

  /** Has the hours keep the place they are first drawn at, whatever events are still to come. */
  private _beginReading(key: string): void {
    this._readingTicket = {};
    this._room.beginReading(key, this._readingTicket);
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
    const timeFont = this._host.fitConfig()._gridTimeFontPx;
    const phone = isPhone();
    const memo = this._config;
    if (
      memo &&
      memo.config === config &&
      memo.day === day &&
      memo.events === events &&
      memo.lanes === lanes &&
      memo.rows === this._room.rows &&
      memo.timeFont === timeFont &&
      memo.phone === phone
    ) {
      return memo.resolved;
    }
    const alone = this._resolve(config, day, lanes, {});
    const base = ViewConfig.wholeDay(alone, phone);
    const span = this._spanOf(base, events);
    // Through the whole day it scrolls to what lies outside the set hours, and opens at the first of it.
    const whole = base._gridWholeDay === true;
    const hours = whole ? null : span;
    const resolved = hours
      ? this._resolve(config, day, lanes, {
          start_time: clock(hours[0]),
          end_time: clock(hours[1]),
        })
      : base;
    this._config = {
      config,
      day,
      events,
      lanes,
      rows: this._room.rows,
      timeFont,
      phone,
      resolved,
      ...(whole && span && { opensAt: span[0] }),
    };
    return resolved;
  }

  /**
   * The same for the days that slide past on either side of it: one object for as long as each of them is
   * drawn alike, whichever is the one open.
   */
  get dayRunConfig(): Types.Config | null {
    const resolved = this.dayConfig;
    const memo = this._config;
    if (!resolved || !memo) return null;
    const { start_time: from, end_time: until } = resolved.time_grid ?? {};
    const of = [memo.config, memo.lanes, memo.rows, this._room.low, memo.timeFont, memo.phone];
    const by = [...of, from, until];
    const was = this._runConfig;
    if (was?.by.every((each, at) => each === by[at])) return was.config;
    this._runConfig = { by, config: resolved };
    return resolved;
  }

  private _runConfig: { readonly by: readonly unknown[]; readonly config: Types.Config } | null =
    null;

  /** The minute the day's hours open at where that isn't the first one set. */
  get dayOpensAt(): number | undefined {
    return this._config?.opensAt;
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
    const timeFont = this._host.fitConfig()._gridTimeFontPx;
    const own = {
      days_to_show: 1,
      show_past_events: true,
      show_empty_days: true,
      height: 'auto',
      max_height: 'none',
      lanes,
      ...(this._room.rows !== null && { allday_band_max_rows: this._room.rows }),
      ...(this._room.low && { _gridLow: true }),
      ...(timeFont !== undefined && { _gridTimeFontPx: timeFont }),
    };
    return ViewConfig.resolveEffectiveConfig(
      {
        ...config,
        ...own,
        start_date: day,
        time_grid: { ...this._dayBlock(config), ...own, ...hours },
      } as Types.Config,
      'grid',
    );
  }

  /**
   * The hours that hold the day's every timed event, where one lies outside the configured ones.
   *
   * @param config - The day's configuration, with the configured hours
   * @param events - The events shown
   * @returns From and until when, whole hours in minutes, or null where the configured ones do
   */
  private _spanOf(
    config: Types.Config,
    events: Types.CalendarEventData[],
  ): readonly [number, number] | null {
    const [day] = EventUtils.groupEventsByDay(
      events,
      config,
      false,
      this._host.effectiveLanguage(),
      'grid',
      this._host.hass(),
    );
    const timed = day ? GridRender.timedOn(day) : [];
    if (timed.length === 0) return null;
    const band = ViewConfig.gridHours(config).set;
    const first = Math.min(...timed.map((event) => event.startMin));
    const last = Math.ceil(Math.max(...timed.map((event) => event.endMin)) / 60);
    const from = Math.max(0, Math.min(band.startMin, Math.floor(first / 60) * 60));
    const until = Math.min(24 * 60, Math.max(band.endMin, last * 60));
    if (from === band.startMin && until === band.endMin) return null;
    return [from, until];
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

  /**
   * Whether the opened day draws lanes, or undefined where fewer than two would, even with the to-do
   * lists beside it closed.
   */
  get dayLanes(): boolean | undefined {
    if (!this.dayIsOpen) return undefined;
    if (this._lanesFit) return this._namesLanes(this._host.config());
    return this.lanesNeedLists ? false : undefined;
  }

  /** Whether only the open to-do lists leave the day no room for lanes. */
  get lanesNeedLists(): boolean {
    return !this._lanesFit && this._host.listsYield() && this._lanesFitIn(this._host.cardWidthPx());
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

  /** Grid's block as the day reads it: its lanes are as wide as Day's, whatever mode Grid is in. */
  private _dayBlock(config: Types.Config): Record<string, unknown> {
    const block: Record<string, unknown> = { ...blockOf(config) };
    delete block.min_lane_width;
    const width = this._host.dayLaneWidth();
    return width === undefined ? block : { ...block, min_lane_width: width };
  }

  private get _lanesFit(): boolean {
    return this._lanesFitIn(this._host.measuredWidthPx());
  }

  /** Whether there are two lanes or more, and room for two in a width: any more scroll into view. */
  private _lanesFitIn(widthPx: number | null): boolean {
    const fit = this._host.fitConfig();
    const day = { ...fit, lanes: true, time_grid: { ...this._dayBlock(fit), lanes: true } };
    return (
      Lanes.laneUniverse(day, 'grid').length >= 2 &&
      ViewConfig.dayHoldsLanes(day as Types.Config, widthPx)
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
    step?: HeadingStep & {
      readonly wraps: boolean;
      readonly tight: boolean;
      readonly doubled?: boolean;
      readonly over?: number;
    },
  ): Toolbar.MonthHeading | undefined {
    const day = this.dayAsked;
    if (!day) return undefined;
    const language = this._host.effectiveLanguage();
    const form = (step && step.month !== 'long') || short ? 'short' : 'long';
    const range = MonthRender.monthDayTitle(day, language);
    const said = this._opening ? this._openedWords(day, language) : range;
    return {
      text: Paging.monthHeadingParts(day, language, form),
      sharedTitle: true,
      ...(form !== 'long' && {
        spoken: Paging.monthHeadingText(Paging.monthHeadingParts(day, language, 'long')),
      }),
      reserve: [],
      full: Paging.monthHeadings(language, 'long'),
      short: form !== 'long',
      shorter: [Paging.monthHeadings(language, 'short')],
      ...(step && { wraps: step.wraps, tight: step.tight, doubled: step.doubled }),
      range,
      said,
      unsaid: this._pages.datesUnsaid(said),
      languageMark: TextDirection.languageMark(language, this._host.hass()),
      after: this.dayFacts(day, this.dayConfig, step?.over),
    };
  }

  /** An opened day in words: its date, that it is a day, and whether in lanes. */
  private _openedWords(day: Date, language: string): string {
    const words = Localize.getTranslations(language);
    return [
      MonthRender.monthDayTitle(day, language),
      words.modeDay,
      this.dayLanes ? words.lanes : '',
    ]
      .filter(Boolean)
      .join(words.separator);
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
   * What a day's own header would say besides its date, where that is said elsewhere.
   *
   * @param day - The day
   * @param config - The configuration it is drawn with
   * @param over - The room the row leaves it, once that is measured (`heading-fit.ts` › `openedStep`)
   * @param badges - Whether it draws the date's weather and week number
   * @returns The line, or undefined where there is nothing to say
   */
  dayFacts(
    day: Date,
    config: Types.Config | null,
    over?: number,
    badges = true,
  ): TemplateResult | undefined {
    if (!config) return undefined;
    const language = this._host.effectiveLanguage();
    const weather = badges
      ? Leaves.renderDateWeather(day, config, this._host.weatherForecasts())
      : nothing;
    const week =
      !badges || config.show_week_numbers === null || !config.show_current_week_number
        ? null
        : EventUtils.calculateWeekNumberWithMajorityRule(
            day,
            config,
            FormatUtils.getFirstDayOfWeek(config.first_day_of_week, this._host.hass()?.locale),
          );
    const secondary = MonthRender.monthDaySecondary(day, language, config);
    if (weather === nothing && week === null && !secondary) return undefined;
    const room = over === undefined ? nothing : `max-width: ${Math.max(0, over).toFixed(2)}px`;
    return html`<div class="day-facts" style=${room}>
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
      homeConfirming: undefined,
      onPrevious: () => this._turnTo(-1),
      onHome: () => this.slideToDay(this._homeDay(new Date())),
      onNext: () => this._turnTo(1),
    };
  }

  /** The month Month's heading names as a day opens over it. */
  private _monthOn(): Date | null {
    return this._host.layoutView() === 'month' ? this._host.monthShown() : null;
  }

  /**
   * Where the way back leads in the Month a day was opened over: its page, and the month the heading
   * names there, which the way back is called by. The page it was opened on while that holds the day, or
   * the one asked for since. Else another, of the day's own month: among weeks the one with the day's week
   * on top, or where that week is headed by the next month, with the week before it.
   *
   * @param day - The day gone back from
   * @returns Both, or null where the day was opened over anything but a month
   */
  private _backInMonth(day: Date): { readonly page: string | null; readonly month: Date } | null {
    const behind = this._behind;
    if (!behind?.month || this._host.layoutView() !== 'month') return null;
    const month = this._month;
    const pressed = behind.day === FormatUtils.getLocalDateKey(day);
    if (!month.monthStartsAtWeek) {
      if (pressed) return { page: behind.page, month: month.namesDayRead ? day : behind.month };
      const first = Zone.at(Zone.year(day), Zone.month(day), 1);
      const page = month.monthHolds(day) ? this._pages.pageRequested : this._pages.pageOf(first);
      return { page, month: day };
    }
    const days = month.monthPageDays;
    const holds = (page: string | null) =>
      Paging.rangeContains({ start: month.monthRowsStart(page), days }, day);
    let page = [behind.page, this._pages.pageRequested].find(holds);
    if (page === undefined) {
      const top = month.monthRowsStart(Paging.pageKey(day));
      const next = Zone.month(Paging.weeksMonth(top)) !== Zone.month(day) && days > 7;
      page = this._pages.pageOf(next ? Dates.addDays(top, -7) : top);
    }
    const headed = Paging.weeksMonth(month.monthRowsStart(page));
    return { page, month: month.namesDayRead ? day : headed };
  }

  /** Has Month behind the day turn to the page the way back leads to, where it is not on it. */
  private _turnBehind(day: Date): boolean {
    const back = this._backInMonth(day);
    if (back && back.page !== this._pages.pageRequested) {
      this._pages.goToPage(back.page === null ? null : Paging.pageStart(back.page));
    }
    return back !== null;
  }

  /**
   * The month the way back leads to, by any of its days. By the day drawn, as the way back goes by it
   * while another loads. Null where it leads to anything but a month.
   */
  get monthBehind(): Date | null {
    const day = this.dayDrawn;
    return day && (this._backInMonth(day)?.month ?? null);
  }

  /**
   * The way back, named after the view it leads to, or after its month or its year.
   *
   * @param form - How it is drawn (`renderWayBack`)
   * @param headed - Whether a heading beside it says the day
   * @returns The button, or undefined while no day is open
   */
  wayBack(form: WayBackForm, headed: boolean): TemplateResult | undefined {
    if (!this.dayIsOpen) return undefined;
    const back = this._host.haString('ui.common.back');
    // It has focus as the day opens, and says it; one turned to since the heading says, where drawn.
    const day = this._opening || !headed ? this.dayAsked : null;
    const language = this._host.effectiveLanguage();
    const month = this.monthBehind;
    const name = month
      ? Paging.monthName(month, language)
      : this._host.layoutView() === 'year'
        ? Paging.monthHeadingYear(this.dayDrawn!, language)
        : this._host.layoutName();
    const says = day ? this._openedWords(day, language) : undefined;
    const drawn = month && form.short ? Paging.monthName(month, language, 'short') : undefined;
    return renderWayBack(this._opened, name, form, back, says, drawn);
  }

  /**
   * What Grid draws of the day's date: its own only where no heading names the day, and what the
   * card may say of a day that holds nothing, the filter's word and its way out where that hides
   * what the day holds. Undefined while no day is open.
   *
   * @param days - The day as grouped, on its own
   * @param headed - Whether the toolbar draws its heading
   * @param add - The button that adds on it for the keyboard, where no other control does
   * @returns What to draw
   */
  dayNote(
    days: ReadonlyArray<Types.EventsByDay>,
    headed: boolean,
    add: (day: Types.EventsByDay) => TemplateResult | undefined,
  ): GridRender.DayNote | undefined {
    const day = this.dayDrawn;
    if (!day) return undefined;
    const loads = this.dayLoads;
    const isEmpty = ({ todos, events }: Types.EventsByDay): boolean =>
      Boolean(!todos && events.every((event) => event._isEmptyDay));
    const note = loads ? this._loadingNote() : days.every(isEmpty) ? this._emptyNote(day) : nothing;
    return {
      headed,
      note: (each) => {
        const date = new Date(each.timestamp);
        if (Zone.sameDay(date, day)) return note;
        // One beside it says the same before it is the one open, but for what nobody knows of it yet.
        return isEmpty(each) && this._host.gridKnows(date)
          ? this._emptyNote(date, 'known')
          : nothing;
      },
      add,
    };
  }

  /** What a day says while its events load: the card's loading words, heard alone. */
  private _loadingNote(): TemplateResult {
    const language = this._host.effectiveLanguage();
    const mark = TextDirection.languageMark(language, this._host.hass());
    const words = Localize.getTranslations(language).loading;
    return html`<div class="label-name day-loads" role="status">
      ${TextDirection.inLanguageDirection(words, mark)}
    </div>`;
  }

  /**
   * What the card may say of a day that holds nothing.
   *
   * @param day - The day
   * @param known - What is known of it, by which of the calendars answered
   * @returns The words, or nothing where no calendar answered
   */
  private _emptyNote(
    day: Date,
    known: MonthRender.EmptyDays = this._host.emptyDays(),
  ): TemplateResult | typeof nothing {
    const filtered = this._host.filterEmptied(day);
    if (filtered) return html`<div class="day-empty">${filtered}</div>`;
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
    return this.dayIsOpen && leaveOnEscape(ev, this._opened);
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
    // Days that slide are there before their events, and go on.
    if (this.dayIsOpen) {
      this._area?.toggleAttribute('inert', this.dayPending && !this._host.gridSlides());
    }
    if (this.dayIsOpen && !this.dayPending) {
      this._bringOnScreen();
      this._room.fitBand();
      this._growToLeast();
      this._host.pinHead();
      this._room.placeHours(this._waited !== null);
    }
    // The hours stand where they are, and what comes in on them fades in there.
    const loads = this.dayLoads;
    const waited = this._waited;
    if (loads || waited) {
      const drawn = [...(this._area?.querySelectorAll<HTMLElement>('.event') ?? [])];
      const come = waited && this.dayIsOpen ? drawn.filter((event) => !waited.has(event)) : [];
      if (come.length > 0) this._host.fadeIn(come);
      this._waited = loads ? new Set(drawn) : null;
    }
    this._settleFocus();
    if (DEV_READING_TRACE && this._traceDrawOwed) {
      this._traceDrawOwed = false;
      readingLanded(this._host.renderRoot());
    }
    if (this._readingTicket && this.dayIsOpen && !this.dayPending && this._drawn !== null) {
      this._room.readingHandoff(this._readingTicket, this._host.dayComplete(this._drawn));
    }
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

  /**
   * Grows a card too low for a day: to its rows over the hours and four of them. Only a card that
   * grows with its events, and back to its own height as the day closes.
   */
  private _growToLeast(): void {
    const card = this._card;
    const area = this._area;
    const body = area?.querySelector<HTMLElement>('.grid-day-body');
    const grid = body?.parentElement;
    if (this._held === null || !card || !area || area.clientHeight <= 0) return;
    if (!grid || !body) return;
    const over = Math.max(0, body.getBoundingClientRect().top - grid.getBoundingClientRect().top);
    const hour = ViewConfig.hourHeightPx(this.dayConfig ?? this._host.config());
    const least = Math.ceil(card.offsetHeight - area.clientHeight + over + LEAST_HOURS * hour);
    if (least <= this._held) return;
    this._held = least;
    this._host.requestUpdate();
  }

  /** Puts focus where the day, or the view it came back to, starts, once that is drawn. */
  private _settleFocus(): void {
    const focus = this._focus;
    if (!focus || this._pages.pageLoads) return;
    const root = this._host.renderRoot();
    if (!root || (focus.day !== null && !this._host.columnsReach(focus.day))) return;
    this._focus = null;
    if (focus.day === null) {
      const heading = root.querySelector<HTMLElement>('.toolbar-month-button');
      if (heading) focusOn(heading, focus.ring);
      else this._backOwed = focus;
      return;
    }
    const area = this._area;
    const behind = this._behind;
    this._behind = null;
    const returned = behind?.page === this._pages.pageRequested;
    // Columns laid out anew meanwhile, as on a phone unfolded, have that place somewhere else.
    const same = !behind || this._host.columnsAt(behind.day, behind.part) === behind.column;
    const inYear = this._host.layoutView() === 'year';
    const day = Paging.pageStart(focus.day);
    // A year as a list keeps the row that was read, and any year goes to a day never pressed in it.
    const stood = !inYear || (!this._host.yearDrawsDates() && behind?.pressed === true);
    if (area && behind && returned && stood) {
      // As in `GridRoom.placeHours`: what is pinned only once measured would take the place along with it.
      area.style.setProperty('overflow-anchor', 'none');
      // Days that scroll on put themselves there.
      if (!this._host.daysRunOn()) area.scrollTop = behind.top;
      if (same) area.scrollLeft = behind.left;
      this._room.leaveScroll();
      // The hour in sight stays so, whichever of the two somebody scrolled.
      const { leftAt: left = null } = behind;
      if (this._host.layoutView() === 'grid' && left !== null && left !== behind.minute) {
        this._room.standAt(left);
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => area.style.removeProperty('overflow-anchor')),
      );
    }
    // The list beside a month's weeks goes to its place first, which the date is looked for in.
    this._month.syncMonthDays();
    // The day it was opened on stands where it stood; one turned to since may be out of sight. A
    // header that stays at the area's top reads as out of sight until it is measured again, so its
    // place is never asked of it.
    const stands = returned && same && !inYear && behind?.day === focus.day;
    const part = stands ? behind?.part : null;
    const target =
      (inYear && this._host.yearControlFor(day)) ||
      (part && this._host.columnsPartControl(part)) ||
      this._dateOn(day);
    if (area && target && !stands) {
      this._host.measureArea();
      bringIntoArea(area, target);
      this._host.columnsBring(target);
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
    this._host.columnsStay(() =>
      focusOn(
        target ?? root.querySelector<HTMLElement>('.toolbar-month-button') ?? card,
        focus.ring,
      ),
    );
  }

  /** Gives the way back the focus it is owed as a day opens, once it stands where it stays. */
  settleBack(): void {
    const owed = this._backOwed;
    if (!owed) return;
    this._backOwed = null;
    focusOn(
      this._host.renderRoot()?.querySelector<HTMLElement>('.day-way-back') ?? null,
      owed.ring,
    );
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
    ignoreEscape(this._opened);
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
    if (this.dayIsOpen) hearEscape(this._opened);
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
