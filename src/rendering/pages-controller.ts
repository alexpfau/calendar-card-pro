/**
 * The dates the card shows, as the card element keeps them: the page on screen and the one asked for,
 * the days a page holds in the view on screen, the configuration it is loaded with, and every way to
 * another page: the arrows, Home, a date picked and a day carried from one view to the next. The
 * arithmetic is `utils/paging.ts`'s.
 */

import type { MonthController, PageLoad } from './month-controller';
import type { Arrival } from './swipe-controller';
import * as Toolbar from './toolbar';
import * as Config from '../config/config';
import * as Constants from '../config/constants';
import * as DayLine from '../config/day-line';
import * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Dates from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as Logger from '../utils/logger';
import * as MonthDay from '../utils/month-day';
import * as Paging from '../utils/paging';
import * as StartDate from '../utils/start-date';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** The window a load drawn was asked for (`loadedWindowShown`), as its load config names it. */
export interface LoadedWindow {
  /** The load's `start_date`: the configuration's own, or for a month's load its first day. */
  readonly startDate: string | undefined;
  /** The load's `days_to_show`, counted from `startDate`. */
  readonly days: number;
  /** Whether the load spans a month's weeks, and so names a first day of its own. */
  readonly spansMonth: boolean;
  /**
   * The days it was asked for. What `startDate` says may be another day by now, past midnight or in
   * another time zone, and the events are still those of these.
   */
  readonly range: Paging.PageRange;
}

/** What the pages ask of the card. */
export interface PagesHost {
  cardRightToLeft(): boolean;
  config(): Types.Config;
  cardDayKey(now: Date): string;
  /** Resolves once the card has drawn what it was asked to. */
  cardDrawn(): Promise<unknown>;
  isConnected(): boolean;
  dayIsOpen(): boolean;
  effectiveConfig(): Types.Config;
  /** The configuration last worked out for the view on screen, with the days it asks for. */
  effectiveConfigCache(): { readonly configuredDays: number } | undefined;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  cardFirstWeekday(): number;
  hass(): Types.Hass | undefined;
  haString(key: string): string | undefined;
  homeStale(): boolean;
  isBeingEdited(): boolean;
  listLaneMode(): ViewConfig.ListLaneMode | null;
  /** The moment to work out home's days at (`NextDayController.momentForDays`). */
  momentForDays(now: Date): Date;
  openPageDatePicker(button: HTMLElement, pressed: Toolbar.ButtonPress | undefined): void;
  /** Hears a press begin on the date picker's button, whose click is its own then. */
  pressPageDatePicker(): void;
  renderRoot(): HTMLElement | DocumentFragment;
  writtenConfig(): Readonly<Record<string, unknown>>;
  requestUpdate(): void;
  /** Turns the page where List's days run in columns; false for any other view. */
  turnColumns(direction: -1 | 1, slides?: boolean): boolean;
  /** Whether List's columns scroll on without an end, and the days in view then. */
  columnsRun(): boolean;
  columnsInView(): Paging.PageRange | null;
  /** Whether Grid's days slide, or will once they are drawn, so that a page may start on any of them. */
  gridMaySlide(): boolean;
  /** Whether they slide as configured, whatever keeps them from it now (`GridRun.isMeantTo`). */
  gridMeantToSlide(): boolean;
  /** The days of it in view as they last rested, or null where they don't slide now. */
  slidDays(): Paging.PageRange | null;
  /** The day Grid's days are on their way to, or rest on before the card's page is there. */
  gridDayAhead(): Date | null;
  /** Has Grid's days back on the card's page, where they were on their way to another. */
  gridToPage(): void;
  /** Has a page those columns are to start with loaded without the days they hold (`gatherPage`). */
  columnsGather(page: string): boolean;
  /** Brings List's columns back to the page's first. */
  columnsToStart(): void;
  /** Whether what the arrows lead to lies above and below what is shown, rather than beside it. */
  scrollsDown(): boolean;
  /**
   * Which way the days that scroll on were put since this was last asked, without the page being another:
   * `1` for on, `-1` for back, 0 where they weren't, or scroll there.
   */
  takePut(): -1 | 0 | 1;
  /** Scrolls the days to where they start, a year aside, which finds its day alone. */
  daysToStart(smooth: boolean): void;
  /** Whether List's columns turn whole windows, whose limits count from their first day. */
  columnsReadWindows(): boolean;
  /** Puts the column of a day picked first in List's columns. */
  columnsToDay(day: string): void;
  /** The day List's columns were scrolled to, or null on their first. */
  columnsDay(): Date | null;
  searchRing(): { readonly page: string | null } | null;
  setHomeStale(value: boolean): void;
  setSwipeArrival(value: Arrival | null): void;
  /** Draws the page asked for with what is known of it, while its events are on their way. */
  drawAhead(): void;
  settleSearchRing(): void;
  shedColumns(): number;
  todoSetup(): TodoConfig.TodoSetup;
  updateEvents(mode: 'network' | 'page'): void;
}

/** How many pages' configurations are kept, for a reader who turns on and on: more than are held at once. */
const MOST_PAGES = 64;

/**
 * One card's pages. A page is named by its first day, and home, the window the configuration asks for,
 * by null. The card loads a page's events and says here once they are drawn.
 */
export class PagesController {
  constructor(
    private readonly _host: PagesHost,
    private readonly _month: MonthController,
  ) {}

  /**
   * Set for a moment after a press on home brought the card back, while home shows a filled
   * house (`_pressHome`); the timer that clears it.
   */
  private _homeConfirming: Toolbar.HomeMark | undefined;
  private _homeConfirmTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * First day of the page the date navigation asked for, as `YYYY-MM-DD`, or null for home:
   * the window the card is configured to open with.
   *
   * A day every layout reads alike: List, Columns and Grid start on it, and Month draws the weeks
   * of the month holding it, so a layout switch that keeps it keeps the load as well.
   *
   * Never stored anywhere: a reload, any change to the configuration and the start of editing
   * all bring the card home. A fixed day rather than a distance from home, so a page stays on
   * its dates at midnight while home moves on.
   */
  pageRequested: string | null = null;
  /** How many times a page was asked for, which one that only follows a reader's scroll is not. */
  pagesAsked = 0;

  /**
   * First day of the page whose events `events` holds, or null for home.
   *
   * Lags `pageRequested` while a page loads: the days on screen stay those of the page the
   * events belong to, dimmed, rather than drawing one window's events under another's dates.
   */
  pageShown: string | null = null;

  /**
   * The day, `YYYY-MM-DD`, that anchors a page opened by a layout switch or on the weekly
   * paging path. Width changes may recut the page around it (`_refitPage`). The heading's
   * selection can travel between layouts without changing the existing resize anchor.
   */
  carriedDay: string | null = null;

  /**
   * The window the events in `events` were loaded for, or null before any load has put events
   * there.
   *
   * Lags the configuration while a wider load is out, as `pageShown` lags a page: raising
   * `days_to_show` past the days loaded keeps the days on screen those the events cover, rather
   * than adding days that read as empty before anything has been asked about them. A complete
   * load moves it, failures included, since the card names a calendar that failed. A partial one
   * (`_schedulePartialCommit`) moves it only for a window starting elsewhere, such as the next
   * month: it has not heard from every calendar yet, but measured against the window before, a
   * page would draw only the days the two share.
   */
  loadedWindowShown: LoadedWindow | null = null;

  /** The configuration each page is loaded with, for one configuration, day and first weekday. */
  private _loadConfigs: {
    config: Types.Config;
    key: string;
    pages: Map<string, Types.Config>;
  } | null = null;

  /** The configuration a page is drawn and fetched with, per page, for one configuration. */
  private _pageConfigs: { config: Types.Config; pages: Map<string, Types.Config> } | null = null;

  /** First day of the configured window, for the local day and options it was resolved for. */
  private _homeWindowCache: { key: string; start: Date } | null = null;

  /**
   * The configuration a view draws a page with: the page's own, resolved for the view. For month
   * it is its weeks, from the page's first row (`MonthController.monthRowsStart`), so grouping holds exactly
   * the grid's days. A List or Columns page of a card drawing the day line takes what the line
   * brings where the author wrote nothing (`DayLine.withDayLine`).
   *
   * @param page - First day of the page, or null for home
   * @param view - The view drawing it
   * @param now - The current moment
   * @returns The configuration the view draws with, before any wait for a wider load
   */
  drawnConfig(
    page: string | null,
    view: Types.EffectiveView,
    now: Date = new Date(),
  ): Types.Config {
    const own = this.configForPage(page);
    // A month drawn small reads what `day_list:` says of it, whichever mode it was asked for.
    const config =
      view === 'month' && this._month.monthNarrow ? ViewConfig.smallMonthConfig(own) : own;
    const effective = ViewConfig.resolveEffectiveConfig(config, view);
    const resolved = DayLine.drawsDayLine(this._host.writtenConfig(), view, this._host.todoSetup())
      ? DayLine.withDayLine(effective, this._host.writtenConfig(), view)
      : effective;
    // A list too narrow for its lanes under `lanes_fallback: list` is drawn, grouped and
    // deduplicated as one without them. Grouping resolves the `list:` block again, so the lanes
    // go off there too, or a `list: { lanes: true }` would bring them back for deduplication.
    if (view === 'list' && resolved.lanes && this._host.listLaneMode() === 'list') {
      return { ...resolved, lanes: false, list: { ...resolved.list, lanes: false } };
    }
    if (view === 'grid' && page === null && this._host.momentForDays(now) !== now) {
      return { ...resolved, start_date: Paging.pageKey(this.homeWindowStart(now)) };
    }
    if (view !== 'month') return resolved;
    return {
      ...resolved,
      start_date: Paging.pageKey(this._month.monthRowsStart(page, now)),
      days_to_show: this._month.monthPageDays,
      // Month draws none of the weather written before v6.
      weather: ViewConfig.drawnViewWeather(config, 'month'),
    };
  }

  /**
   * How many of a view's days, from its first, the events loaded cover.
   *
   * A load that does not span a month starts where every view does, at `start_date`, so its
   * length is the answer, but for a Grid that starts with the next day already. A month's load starts on a first day of its own,
   * before the view's first day wherever the month's weeks begin earlier, so the days between
   * the two are taken off.
   *
   * @param loaded - The window the events were loaded for
   * @param page - First day of the page drawn, or null for home
   * @param view - The view drawing it
   * @param now - The current moment
   * @returns Days from the view's first day that the load covers, at least one
   */
  loadedRoom(
    loaded: LoadedWindow,
    page: string | null,
    view: Types.EffectiveView,
    now: Date,
  ): number {
    if (!loaded.spansMonth || loaded.startDate === undefined) {
      if (page !== null || this._host.momentForDays(now) === now) return loaded.days;
      const { start } = EventUtils.getTimeWindow(
        loaded.days,
        loaded.startDate,
        this._host.cardFirstWeekday(),
        now,
      );
      const ahead = FormatUtils.getCalendarDayDiff(start, this.homeWindowStart(now));
      return Math.max(1, loaded.days - ahead);
    }
    const viewStart =
      view === 'month'
        ? this._month.monthRowsStart(page, now)
        : page === null
          ? this.homeWindowStart(now)
          : Paging.pageStart(page);
    const offset = FormatUtils.getCalendarDayDiff(Paging.pageStart(loaded.startDate), viewStart);
    return Math.max(1, loaded.days - offset);
  }

  /**
   * The configuration a page is fetched and drawn with: home's is the card's own; any other's
   * starts on that page's first day and shows past events.
   *
   * Past events because `show_past_events: false` hides whatever has ended, which on a page in
   * the past is everything; looking back is the reason to page there. It is set in every view
   * block that sets it too, since a block's value outranks the shared one. Memoized per
   * configuration, so the caches downstream that compare configurations by identity keep
   * hitting while a page stays on screen.
   *
   * @param page - First day of the page, or null for home
   * @returns The configuration for that page
   */
  configForPage(page: string | null): Types.Config {
    if (page === null) return this._host.config();

    if (this._pageConfigs?.config !== this._host.config()) {
      this._pageConfigs = { config: this._host.config(), pages: new Map() };
    }
    const cached = this._pageConfigs.pages.get(page);
    if (cached) return cached;

    const derived: Types.Config = {
      ...this._host.config(),
      start_date: page,
      show_past_events: true,
    };
    for (const view of ViewConfig.VIEWS) {
      const blockKey = ViewConfig.VIEW_BLOCKS[view]?.blockKey as keyof Types.Config | undefined;
      const block = blockKey ? this._host.config()[blockKey] : undefined;
      if (blockKey && Helpers.isConfigBlock(block) && 'show_past_events' in block) {
        (derived as unknown as Record<string, unknown>)[blockKey] = {
          ...block,
          show_past_events: true,
        };
      }
    }

    this._pageConfigs.pages.set(page, derived);
    return derived;
  }

  /**
   * The query identity a page's events are fetched and cached under: home's is the card's
   * own; a page's is that of a card configured to open on its first day, so two cards on one
   * page share its request and its entry. Keyed by the window loaded (`loadConfigForPage`),
   * which spans every view the card can show, so switching views never changes it, as that
   * window names itself (`ViewConfig.loadIdentity`): home's, where month is reachable, by its
   * window as configured, so it does not move with the months.
   *
   * The first weekday is resolved here, from the profile as it is now, and counts only where it
   * moves the window (`Helpers.firstDayKeyPart`). So `system` and the weekday it resolves to
   * share a query, and home's identity moves when a profile change moves its week. A page's load
   * that spans a month names its first day as a date, which already says where its weeks begin;
   * home's names the weekday. Resolved on every call rather than kept from `setConfig`, which
   * usually runs before Home Assistant hands over `hass`.
   *
   * @param page - First day of the page, or null for home
   * @returns The instance id
   */
  instanceIdForPage(page: string | null): string {
    return this._instanceIdOf(this.loadConfigForPage(page));
  }

  private _instanceIdOf(load: Types.Config): string {
    const identity = ViewConfig.loadIdentity(load);
    return Helpers.generateDeterministicId(
      this._host.config().entities,
      identity.days,
      identity.startDate,
      this._host.cardFirstWeekday(),
      identity.variant,
    );
  }

  /**
   * The configuration a page's events are loaded with (`ViewConfig.loadConfig`): the page's own,
   * with `days_to_show` as long as the longest view the card can show, so every view draws from
   * one load, and where month is reachable, widened to the month's weeks.
   *
   * Memoized per configuration, day and first weekday, which are all a month's weeks depend on,
   * so the caches downstream that compare configurations by identity keep hitting, and resolving
   * a relative `start_date`, which logs, happens once a day.
   *
   * @param page - First day of the page, or null for home
   * @returns The configuration to fetch and read the cache with
   */
  loadConfigForPage(page: string | null): Types.Config {
    const now = new Date();
    const key = this._host.cardDayKey(now);
    if (this._loadConfigs?.config !== this._host.config() || this._loadConfigs.key !== key) {
      this._loadConfigs = { config: this._host.config(), key, pages: new Map() };
    }
    const { pages } = this._loadConfigs;
    const cached = pages.get(page ?? '');
    if (cached) {
      // Last again, so that what is still held stays the object it is.
      pages.delete(page ?? '');
      pages.set(page ?? '', cached);
      return cached;
    }

    let load = ViewConfig.loadConfig(
      this.configForPage(page),
      this._host.cardFirstWeekday(),
      page === null,
      now,
    );
    const through = this._through;
    if (
      through?.config === this._host.config() &&
      through.page === page &&
      through.days > load.days_to_show
    ) {
      load = { ...load, days_to_show: through.days };
    }
    pages.set(page ?? '', load);
    for (const [oldest] of [...pages].slice(0, -MOST_PAGES)) pages.delete(oldest);
    return load;
  }

  /**
   * Whether the page asked for is loaded with a day's events: the day falls in the window its load
   * spans, which reaches as far as the longest view the card can show.
   *
   * @param day - The day
   * @returns Whether it does
   */
  loadCovers(day: Date): boolean {
    return Paging.rangeContains(this.loadWindow(), day);
  }

  /**
   * Has the page asked for loaded further, in whole weeks, for a day after its load that its layout
   * leaves out, as a working week does a Saturday. The page stays the one it is, so the layout is
   * found as it was.
   *
   * @param day - The day
   * @returns Whether it is being loaded; not for a day before the page
   */
  loadThrough(day: Date): boolean {
    const past = FormatUtils.getCalendarDayDiff(this.loadWindow().start, day);
    if (past < 0) return false;
    this._through = {
      config: this._host.config(),
      page: this.pageRequested,
      days: (Math.floor(past / 7) + 1) * 7,
    };
    this._loadConfigs?.pages.delete(this.pageRequested ?? '');
    this.loadPage();
    return true;
  }

  /** The page `loadThrough` last loaded further, and how many days it asked for. */
  private _through: { config: Types.Config; page: string | null; days: number } | null = null;

  /** Whether the events held are still those of another page than the one asked for, or of less. */
  get pageLoads(): boolean {
    if (this.pageRequested !== this.pageShown) return true;
    const through = this._through;
    return (
      through?.config === this._host.config() &&
      through.page === this.pageShown &&
      (this.loadedWindowShown?.days ?? Infinity) < through.days
    );
  }

  /**
   * Whether the days drawn are another page's than the one asked for, which the toolbar names
   * already. A day opened over them is drawn for itself.
   */
  get drawsOtherPage(): boolean {
    return this.pageRequested !== this.pageShown && !this._host.dayIsOpen();
  }

  /** The days the page asked for is loaded with. */
  loadWindow(): Paging.PageRange {
    return this._windowOf(this.loadConfigForPage(this.pageRequested));
  }

  /** The days a load asks for, whether or not its first is written as a date. */
  private _windowOf(load: Types.Config): Paging.PageRange {
    let window = this._loadWindows.get(load);
    if (!window) {
      const { start, end } = EventUtils.getTimeWindow(
        load.days_to_show,
        load.start_date,
        this._host.cardFirstWeekday(),
      );
      window = { start, days: FormatUtils.getCalendarDayDiff(start, end) };
      this._loadWindows.set(load, window);
    }
    return window;
  }

  /** The days each load spans, by the configuration it is asked with, which names its own day. */
  private readonly _loadWindows = new WeakMap<Types.Config, Paging.PageRange>();

  /**
   * How many days the view on screen spans: its own `days_to_show`. Paging, the date picker and
   * the range follow it at once; only the days drawn wait for a wider load (`_loadedDaysShown`),
   * so pages stay lined up with home whenever the arrows are pressed.
   */
  get viewDays(): number {
    void this._host.effectiveConfig();
    return this._host.effectiveConfigCache()!.configuredDays;
  }

  /** Whether the configuration asks for the date navigation. */
  get wantsNavigation(): boolean {
    const toolbar = Config.resolveToolbar(this._host.config());
    return toolbar.show && toolbar.navigation;
  }

  /**
   * First day of the window the card is configured to open with, at local midnight.
   *
   * Memoized per local day and per the options that decide it, because resolving a relative
   * `start_date` logs, and this is read on every render while the date navigation is on.
   *
   * @param clock - The current moment
   * @param now - The one its days are worked out at, where another mode of Grid's is asked about
   * @returns The configured window's first day
   */
  homeWindowStart(clock: Date, now = this._host.momentForDays(clock)): Date {
    const firstDayOfWeek = this._host.cardFirstWeekday();
    const key = [
      FormatUtils.getLocalDateKey(now),
      this._host.config().start_date ?? '',
      this._host.config().days_to_show,
      firstDayOfWeek,
      // The same date is another moment in another zone.
      Zone.key(),
    ].join('|');
    if (this._homeWindowCache?.key !== key) {
      const { start } = EventUtils.getTimeWindow(
        this._host.config().days_to_show,
        this._host.config().start_date,
        firstDayOfWeek,
        now,
      );
      this._homeWindowCache = { key, start };
    }
    return this._homeWindowCache.start;
  }

  /**
   * The page the card opens with, as drawn now: the configured window, or the slice of it the
   * card draws while the layout drops columns. For month, the weeks of Month's home month:
   * the start date's, or today's (`MonthController.monthHomeDay`), or under `month → start: week` the weeks from
   * that day's.
   *
   * @param now - The current moment
   * @returns Home
   */
  homePageRange(now: Date = new Date()): Paging.PageRange {
    if (this._host.effectiveView() === 'month') {
      return { start: this._month.monthRowsStart(null, now), days: this._month.monthPageDays };
    }
    const at = this._host.momentForDays(now);
    if (this.turnsByWeek) {
      return Paging.homeWeekPage(this.weekWindow(now), this._weekColumns, at, this._evenWeeks);
    }
    return Paging.homeRange(this.homeWindowStart(now), this.viewDays, this._host.shedColumns(), at);
  }

  /**
   * Whether the layout on screen pages through weeks (`Paging.pagesByWeek`): a week-relative
   * `start_date` and fewer than seven days, so its pages stay inside each week's window. Never
   * Month, which pages by its own months or weeks.
   */
  get turnsByWeek(): boolean {
    // The start date first: it reads nothing of Home Assistant, so a card without a week-relative
    // start reads what it always did. Without the date navigation nothing pages, and home stays
    // the slice the days drawn show (`Paging.homeRange`).
    const startDate = this._host.config().start_date;
    if (typeof startDate !== 'string' || !StartDate.isWeekRelative(startDate)) return false;
    return (
      this.wantsNavigation &&
      this._host.effectiveView() !== 'month' &&
      // Columns that scroll on leave no day out between two weeks.
      !this._host.columnsRun() &&
      Paging.pagesByWeek(startDate, this.viewDays, this._host.cardFirstWeekday())
    );
  }

  /**
   * The configured window of a layout that pages through weeks: its first day, and the days the
   * layout on screen shows.
   *
   * @param now - The current moment
   * @param at - As {@link homeWindowStart} takes it
   * @returns The window
   */
  weekWindow(now: Date = new Date(), at?: Date): Paging.PageRange {
    return { start: this.homeWindowStart(now, at), days: this.viewDays };
  }

  /** Days a page of the weekly windows draws: every day, or the columns drawn while some drop. */
  private get _weekColumns(): number {
    return Paging.pageSpan(this.viewDays, this._host.shedColumns());
  }

  /**
   * Whether the weekly windows are walked in pages all as long (`Paging.windowPage`): where Grid's days
   * are meant to slide, which go on by the same days from any of them, and also while they scroll
   * through a page because fewer fit than `min_days_to_show` holds. A window cut short by the card's width then
   * ends on a page that shares days with the one before it, Thursday and Friday of a working week two
   * days at a time, rather than on Friday alone, and the weekend is still never a page.
   */
  private get _evenWeeks(): boolean {
    return this._host.gridMeantToSlide();
  }

  /**
   * Whether the view on screen lists its days latest first. The toolbar then names a page by
   * its top day, the most recent, rather than its first; paging itself stays in time order.
   */
  get listsNewestFirst(): boolean {
    return ViewConfig.listsLatestFirst(this._host.effectiveConfig(), this._host.effectiveView());
  }

  /**
   * The days a page covers as drawn now: as many as the view on screen shows, from the page's
   * first day. Month draws the weeks of the month holding that day, or under
   * `month → start: week` the weeks from that day's, or those scrolled to from there.
   *
   * @param page - First day of the page, or null for home
   * @param now - The current moment
   * @returns The page's days
   */
  pageRange(page: string | null, now: Date = new Date()): Paging.PageRange {
    // Weeks that scroll are where a hand has them, whether or not their events are there yet.
    const inView = this._month.weeksOver(page) ?? this._columnsOver(page);
    return inView ?? this._ownRange(page, now);
  }

  /**
   * Whether the page asked for holds a day: in view now, or among the days List's columns have as a page.
   *
   * @param day - Any moment of the day
   * @returns True where it does
   */
  holds(day: Date): boolean {
    const page = this.pageRequested;
    const ranges = [this.pageRange(page)];
    if (this._host.columnsRun()) ranges.push(this._ownRange(page));
    return ranges.some((range) => Paging.rangeContains(range, day));
  }

  /** The days a page is made of, wherever a hand has them. */
  private _ownRange(page: string | null, now: Date = new Date()): Paging.PageRange {
    if (page === null) return this.homePageRange(now);
    if (this._host.effectiveView() === 'month') {
      return { start: this._month.monthRowsStart(page, now), days: this._month.monthPageDays };
    }
    const start = Paging.pageStart(page);
    return {
      start,
      days:
        this.turnsByWeek && !this._evenWeeks
          ? Paging.weekPageDays(
              start,
              this.weekWindow(now),
              this._weekColumns,
              this._host.cardFirstWeekday(),
            )
          : Paging.pageSpan(this.viewDays, this._host.shedColumns()),
    };
  }

  /** The days List's columns have in view, where a hand has them and not the page. */
  private _columnsOver(page: string | null): Paging.PageRange | null {
    const stands = page === this.pageShown && page === this.pageRequested;
    return stands ? this._host.columnsInView() : null;
  }

  /** The days the events on hand were loaded for, as of when they were, or null before any. */
  loadedDays(): Paging.PageRange | null {
    return this.loadedWindowShown?.range ?? null;
  }

  /**
   * The days a load was asked for.
   *
   * @param load - The configuration it was asked with
   * @param window - Its bounds, where the answer says them
   */
  rangeLoaded(load: Types.Config, window?: { start: string; end: string }): Paging.PageRange {
    const { start, end } = window
      ? { start: Zone.parse(window.start), end: Zone.parse(window.end) }
      : EventUtils.getTimeWindow(load.days_to_show, load.start_date, this._host.cardFirstWeekday());
    return { start, days: FormatUtils.getCalendarDayDiff(start, end) };
  }

  /** The dates a page covers, in the card's language, as the heading's tooltip has them. */
  rangeShown(now: Date = new Date()): string {
    return Paging.rangeLabel(
      this.pageRange(this.pageRequested, now),
      this._host.effectiveLanguage(),
      now,
    );
  }

  /**
   * The day this page opens as one day: the date in view, or at home the one day home would show,
   * today where its days hold it.
   *
   * @param now - The current moment
   * @param at - The one home's days are worked out at in the mode it opens in
   *   (`NextDayController.momentInMode`), where that is not the one on screen
   * @returns The day, at its first moment
   */
  dayForOneDay(now: Date = new Date(), at = this._host.momentForDays(now)): Date {
    const day = this.dateInView(now);
    if (day !== null) return day;
    return this.turnsByWeek
      ? Paging.homeWeekPage(this.weekWindow(now, at), 1, at).start
      : Paging.homeRange(this.homeWindowStart(now, at), this.viewDays, 1, at).start;
  }

  /**
   * The date navigation, when the configuration asks for it.
   *
   * While the card is being edited everything is drawn and nothing responds. Previous and next
   * are named by Home Assistant's own strings, in its language, as the add button is; without
   * them the wrapper falls back to English accessible names that are never shown. Home is named
   * through `Intl` in the card's language, so no card string is needed.
   *
   * @returns Navigation description for the wrapper, or undefined for none
   */
  dateNavigation(): Toolbar.DateNavigation | undefined {
    if (!this.wantsNavigation) return undefined;

    const now = new Date();
    const language = this._host.effectiveLanguage();
    const latestFirst = this.listsNewestFirst;

    return {
      homeName:
        this._host.effectiveView() === 'month' && !this._month.monthStartsAtWeek
          ? Paging.monthHomeButtonName(this.homePageRange(now), language, now)
          : Paging.homeButtonName(this.homePageRange(now), language, now, latestFirst),
      languageMark: TextDirection.languageMark(language, this._host.hass()),
      previousName: this._host.haString('ui.common.previous'),
      nextName: this._host.haString('ui.common.next'),
      inert: this._host.isBeingEdited(),
      // Only while the card is still home: paging away ends it at once.
      homeConfirming: this._isHome ? this._homeConfirming : undefined,
      onPress: () => this.readAhead(),
      onPrevious: () => this.slidePage(() => this.turnPage(-1)),
      onHome: () => this.turnHome(),
      onNext: () => this.slidePage(() => this.turnPage(1)),
      onOpenPicker: (button, pressed) => this._host.openPageDatePicker(button, pressed),
      onPressPicker: () => this._host.pressPageDatePicker(),
    };
  }

  /**
   * Turns the page as `turn` does, and has the page it asks for slide in once drawn, as a swipe's
   * does (`SwipeController.syncSwipeArrival`): from the inline end going forward in time, from the inline start
   * going back, so the side it comes from says which way the card went (backlog item 556). Where the view
   * scrolls up and down it comes from below or from above, as it would if it were scrolled to (1045).
   *
   * @param turn - What turns the page: an arrow, home or the date picker
   */
  slidePage(turn: () => void): void {
    const before = this.pageRequested;
    const was = this._startShown;
    this._host.takePut();
    this.sayDates();
    turn();
    if (this.pageRequested !== before) this._drawAhead();
    const page = this.pageRequested;
    const put = this._host.takePut();
    // Weeks that a hand has elsewhere come back to a page that is the card's already.
    if (page === before && put === 0 && !this._month.weeksScroll) return;
    // The page's own days: those in view are still the ones before it.
    const way = put || Math.sign(this._ownRange(page).start.getTime() - was);
    if (way !== 0) this.slideIn(way > 0 ? 1 : -1);
  }

  /**
   * Has the page asked for slide in once it is drawn, as after a press.
   *
   * @param way - `1` where it comes after what is shown, `-1` before
   */
  slideIn(way: -1 | 1): void {
    const down = this._host.scrollsDown();
    this._host.setSwipeArrival({
      page: this.pageRequested,
      from: way > 0 !== (!down && this._host.cardRightToLeft()) ? 1 : -1,
      step: true,
      down,
    });
  }

  /** Where what is on screen starts, a page asked for since still on its way or not. */
  private get _startShown(): number {
    const page = this.pageShown;
    const inView = this._month.weeksOver(page) ?? this._host.columnsInView();
    return (inView ?? this._ownRange(page)).start.getTime();
  }

  /** Whether the card is home, or a month that runs on reads there. */
  private get _isHome(): boolean {
    const reads = this._month.namedMonth;
    return reads ? this.pageOf(reads) === null : this.pageRequested === null;
  }

  /** Goes home as a press on its button does. */
  turnHome(): void {
    this.slidePage(() => this._pressHome());
  }

  /**
   * Goes home from a press on the home button, and shows that it did for `HOME_CONFIRMATION`.
   * A press with the card already home scrolls its days back to where they start, and shows
   * nothing else; while the card is being edited it does nothing.
   */
  private _pressHome(): void {
    const away = !this._isHome;
    const turns = this._month.turnTo(null);
    // Home lists Month's home day on a narrow month, whichever day was selected, on home's page
    // or not, and puts a month's tab stop back on its own day. Nor does a day a switch carried here
    // carry on from it.
    if (!this._host.isBeingEdited()) {
      this.carriedDay = null;
      if (!turns) this._month.leaveReading();
    }
    if (
      !turns &&
      (this._month.headingSelection || this._month.monthSelection || this._month.monthFocusDay) &&
      !this._host.isBeingEdited()
    ) {
      this._month.headingSelection = null;
      this._month.monthSelection = null;
      this._month.monthFocusDay = null;
      this._host.requestUpdate();
    }
    this._host.columnsToStart();
    if (!turns) {
      if (!this._host.isBeingEdited()) this._host.daysToStart(!away);
      this.goToPage(null);
    }
    if (!away || !this._isHome) return;

    clearTimeout(this._homeConfirmTimer);
    const mark: Toolbar.HomeMark = (this._homeConfirming = {});
    this._homeConfirmTimer = setTimeout(() => {
      this._homeConfirmTimer = undefined;
      this._homeConfirming = undefined;
      mark.end?.();
    }, Constants.TIMING.HOME_CONFIRMATION);
  }

  /** Ends home's filled house at once, as on disconnect, so a card put back is never stuck on it. */
  settleHomeConfirmation(): void {
    clearTimeout(this._homeConfirmTimer);
    this._homeConfirmTimer = undefined;
    this._homeConfirming = undefined;
  }

  /**
   * Moves one page back or forward, by exactly the days on screen, or through the weekly windows
   * on a layout that pages through weeks (`turnsByWeek`); for month, to the weeks of the month
   * before or after the one the heading names, or under `month → start: week` by its weeks, as
   * the other layouts move.
   *
   * From the page asked for rather than the one shown, so quick presses add up while a page
   * is still loading. List's columns turn by the days read (`ListColumnsController.turnColumns`).
   *
   * @param direction - `-1` for back, `1` for forward
   * @param slides - Whether days that scroll on are scrolled there, as by an arrow
   */
  turnPage(direction: -1 | 1, slides = true): void {
    if (!this._host.turnColumns(direction, slides)) this.turnWholePage(direction);
  }

  /**
   * Where a page turn from a day leads on a layout that pages through weeks (`turnsByWeek`): to the start
   * of a week's window or of a part of it, from within one as from its start.
   *
   * @param from - The day
   * @param direction - `-1` for back, `1` for forward
   * @returns The first day there, or null on any other layout
   */
  weekTurn(from: Date, direction: -1 | 1): Date | null {
    if (!this.turnsByWeek) return null;
    const first = this._host.cardFirstWeekday();
    const even = this._evenWeeks;
    return Paging.weekPageStep(from, this.weekWindow(), this._weekColumns, first, direction, even);
  }

  /** Which way the page was turned last. */
  private _onward: -1 | 1 = 1;

  /** The 1st of the month before or after the one a month names; null on any other layout. */
  private _monthBeside(direction: -1 | 1): Date | null {
    if (this._host.effectiveView() !== 'month' || this._month.monthStartsAtWeek) return null;
    const month =
      this._month.pageWaiting ??
      this._month.namedMonth ??
      Paging.majorityMonth(this.pageRange(this.pageRequested));
    return Zone.at(Zone.year(month), Zone.month(month) + direction, 1);
  }

  /**
   * Has the page a month turns to next at hand, the way it was turned last unless told.
   *
   * @param direction - `-1` for back, `1` for forward
   */
  readAhead(direction: -1 | 1 = this._onward): void {
    const range = this.pageRange(this.pageRequested);
    const next =
      this._monthBeside(direction) ?? Paging.stepPage(range.start, range.days, direction);
    this._month.readAhead(next);
  }

  /**
   * Goes to a page a turn leads to: in a month that runs on by turning there, else as to any page.
   *
   * @param start - Its first day
   * @returns Whether it turns there as it is
   */
  turnToPage(start: Date): boolean {
    if (this._month.turnTo(this.pageOf(start))) return true;
    this._month.leaveReading();
    this.goToPage(start);
    this._drawAhead();
    return false;
  }

  /** Draws the month just turned to before its events are in: its dates, and what the one before holds of it. */
  private _drawAhead(): void {
    if (this.pageShown !== this.pageRequested && this._month.drawsAhead) this._host.drawAhead();
  }

  /**
   * Moves by the page's own days, as `turnPage` does in every view but List's columns.
   *
   * @param direction - `-1` for back, `1` for forward
   */
  turnWholePage(direction: -1 | 1): void {
    this._onward = direction;
    const month = this._monthBeside(direction);
    if (month) {
      this.turnToPage(month);
      return;
    }
    const from = this.pageRange(this.pageRequested);
    const week = this.weekTurn(from.start, direction);
    if (week) {
      this.goToPage(week);
      return;
    }
    this.turnToPage(
      Paging.stepPage(
        this._month.pageWaiting ?? this._month.weekOnTop ?? from.start,
        from.days,
        direction,
      ),
    );
  }

  /**
   * Opens the page holding a day picked in the date picker, lined up with home, or home when
   * the day is one of its own; on a layout that pages through weeks, the page of the day's
   * week's window that holds it (`Paging.weekPageStart`). For month, the weeks of the picked day's month, or home when
   * those are home's; under `month → start: week`, the page lined up with home that holds the
   * day, as the other layouts open.
   *
   * @param value - The picked day, `YYYY-MM-DD`
   * @param turns - Whether a month that runs on turns there, rather than being there at once
   */
  goToPickedDate(value: string, turns = true): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const date = Paging.pageStart(value);
    if (isNaN(date.getTime())) return;

    if (this._host.effectiveView() === 'month' && !this._month.monthStartsAtWeek) {
      const first = Zone.at(Zone.year(date), Zone.month(date), 1);
      if (!turns || !this._month.turnTo(this.pageOf(first), date)) this.goToPage(first);
      return;
    }

    if (this._host.columnsRun()) {
      this.goToPage(date);
      this._host.columnsToDay(value);
      return;
    }

    const home = this.homePageRange();
    const weekly = this.turnsByWeek;
    if (Paging.rangeContains(home, date)) {
      this.goToPage(null);
    } else if (weekly) {
      this.goToPage(this._weekPageFor(date));
    } else {
      this.goToPage(Paging.pageContaining(date, home, home.days));
    }
    // The day picked, for a change of width to cut the page again around (`_refitPage`).
    if (weekly) this.carriedDay = this.pageRequested === value ? null : value;
    this._host.columnsToDay(value);
  }

  /**
   * Opens the page a day is found on: the picked date's (`goToPickedDate`), but for a day its week's
   * window leaves out before its first, as a week from Monday to Friday does a Sunday it starts
   * with, the last page before the day. That page's load reaches on to the day (`loadThrough`), and
   * the way back from it leads to the day before it.
   *
   * @param day - Any moment of the day
   */
  goToDay(day: Date): void {
    let on = day;
    if (this.turnsByWeek) {
      while (FormatUtils.getCalendarDayDiff(this._weekPageFor(on), day) < 0) {
        on = Dates.addDays(on, -1);
      }
    }
    this.goToPickedDate(Paging.pageKey(on), false);
  }

  /**
   * Asks for a page, and loads it.
   *
   * A page that draws what home does is home: it draws the card's own window, past events
   * hidden as configured. For Month that is any day of home's month, whose weeks are home's, or
   * under `month → start: week` any day of home's first week; for the other layouts home's first
   * day. Nothing happens for the page already asked for, so the home button at home is inert, and
   * nothing at all while the card is being edited.
   *
   * A month page under `start: week` is keyed by its first row's first day, the week holding the
   * day asked for, so a layout switch's day opens the weeks from its own.
   *
   * @param start - First day of the page, or null for home
   */
  goToPage(start: Date | null): void {
    if (this._host.isBeingEdited()) {
      Logger.debug('Not paging while the card is being edited');
      return;
    }

    const page = this.pageOf(start);
    if (page === this.pageRequested) {
      this._month.weeksToPage();
      this._host.gridToPage();
      return;
    }

    Logger.debug(`Paging to ${page ?? 'home'}`);
    this.requestPage(page);
    this._host.requestUpdate();
    const gathers = this._month.gathersPage(page) || (page && this._host.columnsGather(page));
    if (!gathers) this.loadPage();
  }

  /**
   * The page a day opens on the view on screen, by its key: null where it draws what home does.
   *
   * @param start - First day of the page, or null for home
   */
  pageOf(start: Date | null): string | null {
    const month = this._host.effectiveView() === 'month';
    const first =
      start !== null && month && this._month.monthStartsAtWeek
        ? ViewConfig.monthRowsStart(start, this._host.cardFirstWeekday())
        : start;
    return first === null ||
      (month
        ? Paging.pageKey(
            ViewConfig.monthPageRowsStart(
              first,
              this._host.config(),
              this._host.cardFirstWeekday(),
            ),
          ) === Paging.pageKey(this._month.monthRowsStart(null))
        : Paging.pageKey(first) === Paging.pageKey(this.homePageRange().start))
      ? null
      : Paging.pageKey(first);
  }

  /**
   * Makes a page the card's own though nobody turned to it, as a reader has scrolled on into it: what
   * is selected, what has focus and what is on screen stay, and nothing is dimmed or arrives. Only a
   * page whose events are at hand, which the ordinary load then draws at once, and so ends any load
   * still out for the page before.
   *
   * @param start - First day of the page
   * @param asked - Whether somebody turned the card there, as by an arrow, so that its dates are said
   * @returns Whether it is the card's page now; not while another is on its way
   */
  adoptPage(start: Date, asked = false): boolean {
    const page = this.pageOf(start);
    if (page === this.pageRequested) return !this.pageLoads;
    const hass = this._host.hass();
    if (!hass || this._host.isBeingEdited() || this.pageLoads) return false;
    const { config, instanceId } = this._loadOf(page);
    const store = page === null ? 'persistent' : 'page';
    const held = EventUtils.readEventSnapshot(hass, config, instanceId, store);
    if (!held || (page !== null && held.outdated)) return false;
    Logger.debug(`Reading on in ${page ?? 'home'}`);
    this.pageRequested = page;
    this.carriedDay = null;
    this._host.settleSearchRing();
    // Home from before a write or a refresh is due (`EventUtils.readStoredEntry`), and so asked again.
    if (page === null) this._host.setHomeStale(false);
    this._host.updateEvents('page');
    if (asked) {
      this.sayDates();
      this._host.requestUpdate();
    } else if (this._asked) {
      // Turned there just now, in no frame yet: a browser would find them off, and never say them.
      this._host.requestUpdate();
    } else this.leaveUnsaid();
    return this.pageShown === page;
  }

  /** Set while a page a reader scrolled on into is drawn, whose dates are not said as those of one turned to are. */
  private _unsaid: ReturnType<typeof setTimeout> | null = null;

  /**
   * Leaves dates nobody asked for unsaid as they are drawn, and has them heard again a while later. Not
   * sooner: a browser tells a screen reader of a change after the frame that draws it, and by what the
   * region is then.
   */
  leaveUnsaid(): void {
    this._leaveOff();
    this._host.requestUpdate();
  }

  private _leaveOff(): void {
    this.hearDates();
    // A card's last draw may come after it left the page.
    if (!this._host.isConnected()) return;
    this._unsaid = setTimeout(() => {
      this._unsaid = null;
      // On the element itself: nothing else of the card changes with it, so nothing is drawn.
      this._host
        .renderRoot()
        .querySelector('.toolbar-range-text')
        ?.setAttribute('aria-live', 'polite');
    }, Constants.TIMING.DATES_UNSAID);
  }

  /** Has the dates heard from the next draw on: as somebody turns them, or the card leaves the page. */
  hearDates(): void {
    if (this._unsaid !== null) clearTimeout(this._unsaid);
    this._unsaid = null;
  }

  /** What the heading's dates said as it was last drawn, and what they say in the draw under way. */
  private _datesDrawn?: string;
  private _datesNext?: string;

  /** Whether somebody asked for other dates, until the draw that brings them, and until told. */
  private _asked = false;
  private _turned = false;

  /**
   * Has the dates the card comes to said, as somebody asks for others. Any other change, by midnight,
   * a width, another configuration or a return to the start, is drawn and goes unsaid: a card on a
   * wall never speaks by itself.
   */
  sayDates(): void {
    this._asked = this._turned = true;
    this.hearDates();
  }

  /** Leaves unsaid what was asked for, where focus says it or nobody asked. */
  quiet(): void {
    this._asked = this._turned = false;
  }

  /** Whether somebody turned the card since this was last asked. */
  takeTurn(): boolean {
    const turned = this._turned;
    this._turned = false;
    return turned;
  }

  /**
   * Whether the dates about to be drawn change without anybody having asked for it.
   *
   * @param dates - What they say
   */
  datesUnsaid(dates: string): boolean {
    this._datesNext = dates;
    const other = this._datesDrawn !== undefined && this._datesDrawn !== dates;
    return this._unsaid !== null || (other && !this._asked);
  }

  /**
   * Has dates that changed unsaid heard again a while later. After every update.
   *
   * @param settled - Whether no other draw follows this one
   */
  datesWereDrawn(settled: boolean): void {
    const other = this._datesDrawn !== undefined && this._datesDrawn !== this._datesNext;
    this._datesDrawn = this._datesNext;
    if (other && !this._asked && !this._unsaid) this._leaveOff();
    // What a page asked for opens inside may be known only once its events are measured.
    if (settled && !this.pageLoads && !this._month.turnUnsaid) this._asked = false;
  }

  private _loadOf(page: string | null): { config: Types.Config; instanceId: string } {
    return { config: this.loadConfigForPage(page), instanceId: this.instanceIdForPage(page) };
  }

  /** The load the card opens with. */
  homeLoad(): EventUtils.StoredLoad {
    return this._loadOf(null);
  }

  /**
   * The page that draws a day's month, and how it is loaded and drawn.
   *
   * @param day - The month's 1st, by which its page is named, or a day of a week among weeks
   * @param days - How many days from there it has to hold, though the page itself may show fewer
   * @param alone - Whether to load those days and no others, whatever the page would
   */
  pageLoad(day: Date, days = 0, alone = false): PageLoad {
    const page = this.pageOf(day);
    const own = { page, ...this._loadOf(page), drawn: this.drawnConfig(page, 'month') };
    const from = this._windowOf(own.config).start;
    const lacks = FormatUtils.getCalendarDayDiff(from, day) + days - own.config.days_to_show;
    if (!alone && lacks <= 0) return own;
    // A load of its own, by the days it asks for: no page has it.
    const config = alone
      ? this._otherDays(own.config, day, days)
      : this._otherDays(own.config, from, own.config.days_to_show + Math.ceil(lacks / 7) * 7);
    return {
      ...own,
      page: page ?? Paging.pageKey(day),
      config,
      instanceId: this._instanceIdOf(config),
    };
  }

  /** Loads of other days than their page's (`pageLoad`), so a configuration stays the same object. */
  private readonly _otherLoads = new WeakMap<Types.Config, Map<string, Types.Config>>();

  private _otherDays(load: Types.Config, first: Date, days: number): Types.Config {
    const kept = this._otherLoads.get(load) ?? new Map<string, Types.Config>();
    this._otherLoads.set(load, kept);
    const start_date = Paging.pageKey(first);
    const key = `${start_date} ${days}`;
    const other = kept.get(key) ?? { ...load, start_date, days_to_show: days };
    kept.set(key, other);
    return other;
  }

  /**
   * Asks for another page without loading it yet.
   *
   * @param page - First day of the page, or null for home
   */
  requestPage(page: string | null): void {
    this.pageRequested = page;
    this.pagesAsked += 1;
    this.hearDates();
    this.carriedDay = null;
    this._month.headingSelection = null;
    // Another page lists its own day, and keeps a month's tab stop on it. A key or a pick that
    // moves a month's focus onto it says so once this returns (`MonthController._moveMonthFocus`,
    // `_pickSearchResult`); a page asked for any other way does not.
    if (this._month.monthSelection && this._month.monthSelection.page !== page)
      this._month.monthSelection = null;
    this._month.monthFocusDay = null;
    this._month.monthFocusPending = false;
    // A page asked for any way at all ends the slide a swipe's page was waiting for. A swipe
    // asks through here as well, and records its arrival only once this returns.
    this._host.setSwipeArrival(null);
    // Likewise a search ring waiting for another page than this one: it would otherwise ring,
    // and take focus, whenever that page was next shown, however long after.
    const ring = this._host.searchRing();
    if (ring && ring.page !== page) this._host.settleSearchRing();
  }

  /** Takes back a page asked for that is still to come: a reader goes on in the days that are there. */
  stayOnPage(): void {
    if (this.pageRequested === this.pageShown || this._host.isBeingEdited()) return;
    this.requestPage(this.pageShown);
    this._host.requestUpdate();
    this.loadPage();
  }

  /**
   * Loads the page asked for: drawn from its cache at once when there is one, fetched when it
   * is due or missing. Home after a calendar changed while the card was away is fetched.
   */
  loadPage(): void {
    this.dropLoadSoon();
    if (this.pageRequested === null && this._host.homeStale()) {
      this._host.setHomeStale(false);
      this._host.updateEvents('network');
      return;
    }
    this._host.updateEvents('page');
  }

  private _loadSoon?: ReturnType<typeof setTimeout>;

  /** Counts up as a load is asked for or dropped, so one still waiting for its draw can tell. */
  private _loadsAsked = 0;

  /**
   * Loads the page once no press has asked for another number of days for a moment. As a whole and
   * past the cache: what was loaded for this number earlier may hold an event deleted since.
   *
   * The moment begins once the press is drawn. Where a draw takes longer than the wait, on a slow
   * tablet, the wait ran out behind it and Safari loaded before it took the next press.
   */
  loadPageSoon(): void {
    this.dropLoadSoon();
    const asked = this._loadsAsked;
    void Promise.resolve()
      .then(() => this._host.cardDrawn())
      .catch(() => undefined)
      .then(() => {
        if (asked !== this._loadsAsked) return;
        this._loadSoon = setTimeout(() => {
          if (this.pageRequested === null) this._host.setHomeStale(false);
          this._host.updateEvents('network');
        }, Constants.TIMING.COUNT_LOAD_DELAY);
      });
  }

  /** Forgets that load: another reads the same configuration, or the card left the page. */
  dropLoadSoon(): void {
    this._loadsAsked += 1;
    clearTimeout(this._loadSoon);
    this._loadSoon = undefined;
  }

  /**
   * The date in view, which a view switch carries to the next view: on a month the day selected
   * on the page asked for, else that page's own (`MonthController.monthOwnDay`: today where its month holds it,
   * else its 1st); on any other view its page's first day, in time order whichever way a list
   * reads, so List, Columns and Grid switch among themselves on the same days. At home it is the
   * day selected, or the day a switch carried there (`carriedDay`), and otherwise null, where the
   * next view opens on its own home. A page of the weekly windows that a switch or a change of
   * width opened around a day keeps that day too, so a round trip comes back to it.
   *
   * @param now - The current moment
   * @returns The day, at local midnight, or null
   */
  dateInView(now: Date = new Date()): Date | null {
    const page = this.pageRequested;
    if (this._host.effectiveView() === 'month') {
      const selected = this._month.selectedDayOn(page, now);
      if (selected !== null) return selected;
      return page === null && !this._month.weeksAway ? null : this._month.monthOwnDay(page, now);
    }
    const ahead = this._host.gridDayAhead();
    if (ahead) return ahead;
    if (
      this.carriedDay !== null &&
      (page !== null ||
        !this._month.headingSelection ||
        this._month.headingDayOnPage(page, now) !== null)
    ) {
      return Paging.pageStart(this.carriedDay);
    }
    return this._host.columnsDay() ?? (page === null ? null : Paging.pageStart(page));
  }

  /**
   * Opens the view on screen on a day another view carried (`dateInView`), or on its own home
   * for none. A month opens on the weeks of the month holding the day, with the day selected,
   * listed where the month is narrow and kept where it is wide, and its cell the tab stop either
   * way. Any other view opens on the page starting that day, or on a layout that pages through
   * weeks on the page of its week's window that holds it. A page that draws what home does is
   * home (`goToPage`), which keeps the day for the next switch (`carriedDay`). List's columns open
   * on the window the arrows would reach the day in where its limits count from the first day, so
   * that none counts again from the day.
   *
   * The day is kept as a date, never as today's token, since the page it came from stays on its
   * dates at midnight.
   *
   * @param day - The day carried, or null
   */
  openOnDate(day: Date | null): void {
    this._month.monthSelection = null;
    this._month.monthFocusDay = null;
    this.carriedDay = null;
    if (day !== null && !this.turnsByWeek && this._host.columnsReadWindows()) {
      this.goToPickedDate(Paging.pageKey(day));
      return;
    }
    this.goToPage(day !== null && this.turnsByWeek ? this._weekPageFor(day) : day);
    if (day === null) return;
    const key = Paging.pageKey(day);
    if (this._host.effectiveView() === 'month') {
      // An ordinary layout switch carries its page's calendar date, not a Today selection.
      this._month.monthSelection = { page: this.pageRequested, day: key };
      this._month.monthFocusDay = key;
    } else if (this.pageRequested !== key) {
      this.carriedDay = key;
    }
  }

  /** The first day of the page of its week's window that a day is on, or is nearest to. */
  private _weekPageFor(day: Date): Date {
    return Paging.weekPageStart(
      day,
      this.weekWindow(),
      this._weekColumns,
      this._host.cardFirstWeekday(),
      this._evenWeeks,
    );
  }

  /**
   * Opens the page asked for again after a change of its width, its zone or the first weekday: around the
   * day it was opened for on a layout that pages through weeks, whose windows may have moved. Days that
   * slide rest on any day, and stay on theirs, but for those that only begin to at a new width.
   */
  openAgain(): void {
    const page = this.pageRequested;
    const isOwn = !this._host.dayIsOpen();
    const slides = isOwn && this._host.slidDays() !== null && this._host.gridMaySlide();
    const stays = page !== null && this.turnsByWeek && slides;
    const day = stays ? page : (this.carriedDay ?? page);
    if (day === null) return;
    const start = Paging.pageStart(day);
    // A working week's last page, once more days fit, would show the weekend: it ends with the week again.
    // Days that already ran on past it, at rest where a finger left them, stay where they are. So does a
    // weekend they rest on, until another number of days is drawn, as from Day to several: a page anew.
    const window = this.weekWindow();
    const first = this._host.cardFirstWeekday();
    const before = this._host.slidDays()?.days ?? this._weekColumns;
    const isCut =
      stays &&
      (Paging.inWeekWindow(start, window)
        ? Paging.weekPageOverruns(start, window, this._weekColumns, first) &&
          !Paging.weekPageOverruns(start, window, before, first)
        : before !== this._weekColumns);
    if (stays) this.goToPage(isCut ? this._weekPageFor(start) : start);
    else this.openOnDate(start);
  }

  keepHeadingDay(day: Date): void {
    this._month.headingSelection = MonthDay.monthSelectionOf(day, this.pageRequested);
    if (
      this.pageRequested === null &&
      this._month.headingSelection.day === MonthDay.SELECTED_TODAY
    ) {
      this.carriedDay = null;
    }
    if (this._host.effectiveView() === 'month') {
      this._month.monthSelection = null;
      this._month.monthFocusDay = null;
    }
  }

  /** Before changing the fit, discard a heading anchor that already fell off the home page. */
  clearExpiredHeadingAnchor(now?: Date): void {
    if (
      this.pageRequested === null &&
      this.carriedDay !== null &&
      this._month.headingSelection &&
      this._month.headingDayOnPage(null, now ?? new Date()) === null
    ) {
      this.carriedDay = null;
      this._month.headingSelection = null;
    }
  }

  /** Choosing Today at home does not override the next layout's own home. */
  canCarryHeadingDay(): boolean {
    return !(
      this.pageRequested === null && this._month.headingSelection?.day === MonthDay.SELECTED_TODAY
    );
  }
}
