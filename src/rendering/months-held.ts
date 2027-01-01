/**
 * The months a small month holds beside its page: each loaded as the page that draws it would be,
 * from the same store and by the same requests, so that turning to it asks for nothing again. A day
 * is always drawn from its own month's load, so an event two loads hold is never drawn twice.
 */

import type { LoadedDays } from './loaded-days';
import type { EmptyDays } from './month';
import type { PageLoad } from './month-controller';
import * as Types from '../config/types';
import * as Dates from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as LiveCalendars from '../utils/live-calendars';
import * as Logger from '../utils/logger';
import * as MonthDay from '../utils/month-day';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

/** What the held months ask of the card. */
export interface MonthsHeldHost {
  effectiveLanguage(): string;
  hass(): Types.Hass | undefined;
  /** The load the card opens with. */
  homeLoad(): EventUtils.StoredLoad;
  /** The page a day is on, held for that many days at least, or `alone` for no others. */
  pageLoad(day: Date, days?: number, alone?: boolean): PageLoad;
  requestUpdate(): void;
  shownOf(events: Types.CalendarEventData[]): Types.CalendarEventData[];
}

/** A month's days, first day first, and what may be said of an empty one. */
export interface MonthLists {
  readonly days: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>;
  readonly emptyDays: EmptyDays;
  /** Every event of its load, those the calendar filter hides too. */
  readonly loaded: ReadonlyArray<Types.CalendarEventData>;
}

/** Days to hold beside the page: a month, or some weeks, which a page's own load covers. */
export interface HeldSpan {
  readonly first: Date;
  readonly days: number;
  /**
   * Has only those days asked for that no other load holds: `days` for a load of these alone, `page` for
   * the page they are, once the others are there. Without it the page is loaded as it would be itself.
   */
  readonly joins?: 'days' | 'page';
}

interface HeldMonth extends HeldSpan {
  readonly load: PageLoad;
  result?: Types.EventFetchResult;
  /** The request under way, or the last one made. */
  asked?: object;
  waits: boolean;
  /** Whether it is to be asked for, once fewer others are on their way. */
  due: boolean;
  /** How, where that is again for what may have changed. */
  again?: { readonly load: EventUtils.EventLoad; readonly afterWrite?: number };
  /** Lets go of the live subscriptions it follows. */
  releases: ReadonlyArray<(linger: number) => void>;
  /** The live changes it last loaded for, so one it can't settle isn't loaded for again. */
  drift: string;
  /** Its days as last listed, and what they were listed from. */
  lists?: { readonly from: ReadonlyArray<unknown>; readonly lists: MonthLists };
  /** The same as a wide month draws them (`heldWeeks`). */
  weeks?: { readonly from: ReadonlyArray<unknown>; readonly weeks: HeldWeeks };
  /** Its events as List's columns take them (`heldEventsOf`). */
  loaded?: {
    readonly from: Types.EventFetchResult;
    readonly load: LoadedDays;
  };
}

/** Days as a wide month draws them, and what may be said of an empty one. */
export interface HeldWeeks {
  /** Those with events. */
  readonly days: ReadonlyArray<Types.EventsByDay>;
  readonly emptyDays: EmptyDays;
}

/** By its days and the time zone they are of: a day begins at another moment in the next. */
const keyOf = ({ first, days, joins }: HeldSpan): string =>
  `${FormatUtils.getLocalDateKey(first)} ${days} ${joins} ${Zone.currentRevision()}`;

const storeOf = ({ page }: PageLoad): 'persistent' | 'page' =>
  page === null ? 'persistent' : 'page';

/**
 * How many months may be on their way at once, those a reader left behind included, since a request
 * can't be called back: one in each direction ahead of the reader, and for the month rested on as many
 * as this beside it.
 */
const AHEAD = 2;
const BESIDE = 4;

const same = (one: ReadonlyArray<unknown>, other: ReadonlyArray<unknown>): boolean =>
  one.length === other.length && one.every((each, index) => each === other[index]);

/** What may be said of a day without events, by which of its calendars answered. */
function emptyDaysOf(month: HeldMonth, result: Types.EventFetchResult): EmptyDays {
  const failed = new Set(result.failedEntities);
  if (failed.size === 0) return 'known';
  const ids = EventUtils.calendarEntityIds(month.load.config.entities);
  return ids.some((id) => !failed.has(id)) ? 'partial' : 'unknown';
}

/**
 * Loads on their way for others to be made of (`joinLoad`): whose calendars, from when until when, and the
 * time zone they are for, whose days need not end as those of the next do even where they begin alike.
 */
const coming = new Set<{
  ids: string;
  start: number;
  end: number;
  zone: number;
  came: Promise<unknown>;
}>();

/** Asks for a load that others may be made of. */
function askFor(
  hass: Types.Hass,
  { config, instanceId }: PageLoad,
): Promise<Types.EventFetchResult> {
  const { entityIds, window } = EventUtils.liveScope(hass, config);
  const came = EventUtils.fetchEventData(hass, config, instanceId, 'network', 0, undefined, 'page');
  const [start, end] = [window.start.getTime(), window.end.getTime()];
  const own = { ids: entityIds.join(), start, end, zone: Zone.currentRevision(), came };
  coming.add(own);
  void came.catch(() => {}).then(() => coming.delete(own));
  return came;
}

/** What joining a load asks of the card. */
type JoinHost = Pick<MonthsHeldHost, 'hass' | 'homeLoad' | 'pageLoad'>;

/** The loads on their way that hold some of a load's days, and what then is still missing of it. */
function lackingOf(host: JoinHost, hass: Types.Hass, config: Types.Config) {
  const { entityIds, window } = EventUtils.liveScope(hass, config);
  const [ids, from, until] = [entityIds.join(), window.start.getTime(), window.end.getTime()];
  const others = [...coming].filter(
    (each) =>
      each.ids === ids &&
      each.zone === Zone.currentRevision() &&
      each.start < until &&
      each.end > from,
  );
  const missing = EventUtils.missingDays(hass, config, host.homeLoad(), others);
  return { others, missing, whole: missing !== null && missing.days >= config.days_to_show };
}

/**
 * Has a load's events in the store without asking for a day another load holds or is about to.
 *
 * @param host - The card
 * @param load - The load
 * @returns Whether they are, once what was missing has come; false where all of it was, or it failed
 */
export async function joinLoad(host: JoinHost, load: PageLoad): Promise<boolean> {
  const hass = host.hass();
  if (!hass) return false;
  const { others, missing, whole } = lackingOf(host, hass, load.config);
  if (whole) return false;
  const waits = others.map(({ came }) => came);
  if (missing) waits.push(askFor(hass, host.pageLoad(missing.first, missing.days, true)));
  await Promise.allSettled(waits);
  return EventUtils.joinHeldDays(hass, load, host.homeLoad());
}

/**
 * The same for a page asked for, which is loaded as any other where none of its days is held.
 *
 * @param host - The card
 * @param load - The page's load
 * @returns The way it is joined, or null where the page can be loaded now
 */
export function joinPage(host: JoinHost, load: PageLoad): Promise<boolean> | null {
  const hass = host.hass();
  if (!hass || EventUtils.readEventSnapshot(hass, load.config, load.instanceId, 'page'))
    return null;
  if (EventUtils.joinHeldDays(hass, load, host.homeLoad())) return null;
  if (!lackingOf(host, hass, load.config).whole) return joinLoad(host, load);
  // The page's own request joins this one, which the pages turned to next are made of too.
  void askFor(hass, load).catch(() => {});
  return null;
}

/**
 * Has a page asked for loaded without the days other loads hold.
 *
 * @param host - The card
 * @param page - The page
 * @returns Whether it is on its way that way, and drawn as it comes; else it is loaded as any page
 */
export function gatherPage(
  host: JoinHost & {
    loadPage(): void;
    /** Whether the page shown is drawn before its own events are in. */
    pageAhead(): boolean;
    pageRequested(): string | null;
    pageShown(): string | null;
  },
  page: string,
): boolean {
  const joined = joinPage(host, host.pageLoad(Paging.pageStart(page)));
  void joined
    ?.catch(() => false)
    .then(() => {
      const waits =
        host.pageRequested() === page && (host.pageShown() !== page || host.pageAhead());
      if (waits) host.loadPage();
    });
  return joined !== null;
}

export class MonthsHeld {
  private readonly _months = new Map<string, HeldMonth>();
  /** The months on their way, dropped ones too, and whether a reader rested on each. */
  private readonly _underWay = new Map<object, boolean>();
  /** The time zone those are of. */
  private _zone = Zone.currentRevision();
  private _liveTimer?: ReturnType<typeof setTimeout>;
  /** What is held, the one being read first, and whether the reader rests there. */
  private _order: { readonly keys: ReadonlyArray<string>; readonly rests: boolean } = {
    keys: [],
    rests: false,
  };

  /**
   * @param _host - The card
   * @param _came - Hears that one came, and that others may be asked for now: by the next draw, where
   *   nobody else does
   */
  constructor(
    private readonly _host: MonthsHeldHost,
    private readonly _came: () => void = () => _host.requestUpdate(),
  ) {}

  /**
   * Holds these months and no others: asks for those not held yet, or due again, as far as others are
   * not still on their way. The rest follow as those come.
   *
   * @param spans - The days of each, the one being read first
   * @param rests - Whether the reader rests on the first, which then waits for hardly any
   * @returns Whether one was at hand, so it can be drawn
   */
  holdMonths(spans: ReadonlyArray<HeldSpan>, rests: boolean): boolean {
    // Nobody waits for what another time zone's days were asked for, so nothing new does either.
    if (this._zone !== Zone.currentRevision()) this._underWay.clear();
    this._zone = Zone.currentRevision();
    const keys = new Set(spans.map(keyOf));
    this._order = { keys: [...keys], rests };
    for (const [key, month] of this._months) {
      if (!keys.has(key)) this._drop(key, month);
    }
    return spans.map((span, index) => this._hold(span, rests && index === 0)).includes(true);
  }

  private _hold(span: HeldSpan, rested: boolean): boolean {
    const key = keyOf(span);
    const load = this._host.pageLoad(span.first, span.days, span.joins === 'days');
    let month = this._months.get(key);
    // Another configuration, day or first weekday loads another window.
    if (month && month.load.config !== load.config) {
      this._drop(key, month);
      month = undefined;
    }
    if (!month) {
      month = { ...span, load, waits: false, due: true, releases: [], drift: '' };
      this._months.set(key, month);
      // At once where it is at hand, so a month that was the card's page a moment ago stays drawn.
      const hass = this._host.hass();
      const kept = hass && this._stored(hass, month);
      if (kept) {
        this._answer(month, kept);
        month.due = kept.due || kept.inFlight;
      }
      this._askDue(month, rested);
      return month.result !== undefined;
    }
    const again = month.result?.nextAttemptAt;
    if (again !== undefined && !month.waits && Date.now() >= again && !this._isLive(month)) {
      month.due = true;
    }
    this._askDue(month, rested);
    return false;
  }

  /** What the store has of it, made of what other loads hold where it may be. */
  private _stored(hass: Types.Hass, { load, joins }: HeldMonth): Types.EventSnapshot | null {
    const read = () =>
      EventUtils.readEventSnapshot(hass, load.config, load.instanceId, storeOf(load));
    const own = read();
    if (!joins || load.page === null) return own;
    // One from before a change is asked for again rather than drawn beside what is newer.
    if (own && !own.outdated) return own;
    return EventUtils.joinHeldDays(hass, load, this._host.homeLoad()) ? read() : null;
  }

  private _askDue(month: HeldMonth, rested: boolean): void {
    if (!month.due || month.waits) return;
    // A page is made of the days around it, which may be on their way.
    const others = [...this._months.values()].filter((other) => other !== month);
    if (month.joins === 'page' && others.some(({ due, waits }) => due || waits)) return;
    const ahead = [...this._underWay.values()].filter((other) => !other).length;
    if (rested ? this._underWay.size > BESIDE : ahead >= AHEAD) return;
    const { load = 'network', afterWrite } = month.again ?? {};
    month.again = undefined;
    this._ask(month, load, afterWrite);
    this._underWay.set(month.asked!, rested);
  }

  private _drop(key: string, month: HeldMonth): void {
    month.asked = undefined;
    for (const release of month.releases) release(LiveCalendars.DISCONNECT_LINGER);
    this._months.delete(key);
  }

  /** Whether its calendars all say themselves when they change. */
  private _isLive(month: HeldMonth): boolean {
    const hass = this._host.hass();
    if (!hass || month.releases.length === 0) return false;
    const { entityIds, window } = EventUtils.liveScope(hass, month.load.config);
    return LiveCalendars.allLive(hass, entityIds, window);
  }

  private _ask(month: HeldMonth, load: EventUtils.EventLoad, afterWrite?: number): void {
    const hass = this._host.hass();
    if (!hass) return;
    const { config, instanceId, page } = month.load;
    const joins = month.joins !== undefined && page !== null && !month.result;
    const asked = (month.asked = {});
    month.waits = true;
    month.due = false;
    this._underWay.set(asked, false);
    const whole = () =>
      EventUtils.fetchEventData(hass, config, instanceId, load, 0, afterWrite, storeOf(month.load));
    (joins && load === 'network'
      ? joinLoad(this._host, month.load)
          .catch(() => false)
          .then((joined) => (joined && this._stored(hass, month)) || askFor(hass, month.load))
      : whole()
    )
      .catch((error: unknown): Types.EventFetchResult => {
        Logger.error('Failed to load a month beside the page:', error);
        const now = Date.now();
        return {
          raw: [],
          events: [],
          lastSuccess: {},
          fetchedAt: now,
          loadedAt: now,
          ...month.result,
          failedEntities: EventUtils.calendarEntityIds(config.entities),
          nextAttemptAt: now + EventUtils.getCacheDuration(config),
        };
      })
      .then((result) => {
        this._underWay.delete(asked);
        if (month.asked === asked) {
          month.waits = false;
          this._answer(month, result);
        } else if (![...this._months.values()].some(({ due }) => due)) {
          return;
        }
        this._came();
      });
  }

  private _answer(month: HeldMonth, result: Types.EventFetchResult): void {
    month.result = result;
    this._follow(month);
  }

  /**
   * Follows its calendars live with a share of its own in each subscription, anew each time: a refresh or a
   * write closes them all, and one that is open again may be another card's.
   */
  private _follow(month: HeldMonth): void {
    const hass = this._host.hass();
    if (!hass) return;
    const { entityIds, window } = EventUtils.liveScope(hass, month.load.config);
    const was = month.releases;
    month.releases = entityIds.flatMap((id) => LiveCalendars.hold(hass, id, window) ?? []);
    for (const release of was) release(0);
  }

  /**
   * Its days as the card draws them.
   *
   * @param span - The days
   * @returns Them, or undefined until their events are there
   */
  monthLists(span: HeldSpan): MonthLists | undefined {
    const month = this._months.get(keyOf(span));
    const result = month?.result;
    if (!month || !result) return undefined;
    const hass = this._host.hass();
    const language = this._host.effectiveLanguage();
    const events = this._host.shownOf(result.events);
    const from = [events, result, language, hass?.locale, hass?.config];
    if (month.lists && same(month.lists.from, from)) return month.lists.lists;
    const lists: MonthLists = {
      days: MonthDay.monthDayLists(
        events,
        month.load.drawn,
        month.first,
        month.days,
        language,
        hass,
      ),
      emptyDays: emptyDaysOf(month, result),
      loaded: result.events,
    };
    month.lists = { from, lists };
    return lists;
  }

  /**
   * Its days as a wide month draws them, bars and lines.
   *
   * @param span - The days
   * @returns Them, or undefined until their events are there
   */
  heldWeeks(span: HeldSpan): HeldWeeks | undefined {
    const month = this._months.get(keyOf(span));
    const result = month?.result;
    if (!month || !result) return undefined;
    const hass = this._host.hass();
    const language = this._host.effectiveLanguage();
    const events = this._host.shownOf(result.events);
    const { drawn } = month.load;
    const from = [events, result, drawn, language, hass?.locale, hass?.config];
    if (month.weeks && same(month.weeks.from, from)) return month.weeks.weeks;
    const config = {
      ...drawn,
      start_date: FormatUtils.getLocalDateKey(month.first),
      days_to_show: month.days,
    };
    const weeks = {
      days: EventUtils.groupEventsByDay(events, config, true, language, 'month', hass),
      emptyDays: emptyDaysOf(month, result),
    };
    month.weeks = { from, weeks };
    return weeks;
  }

  /**
   * The events of some days held, those the calendar filter hides too.
   *
   * @param span - The days
   * @returns Them, the same object until they are loaded again, or undefined until they are there
   */
  heldEventsOf(span: HeldSpan): LoadedDays | undefined {
    const month = this._months.get(keyOf(span));
    const result = month?.result;
    if (!month || !result) return undefined;
    if (month.loaded?.from !== result) {
      const { first, days } = month;
      const { events, failedEntities: failed = [], lastSuccess: loadedAt = {} } = result;
      month.loaded = { from: result, load: { first, days, events, failed, loadedAt } };
    }
    return month.loaded.load;
  }

  /**
   * The events of a day held, as they were loaded.
   *
   * @param day - The day
   * @returns Every event of its load, or undefined where none holds it
   */
  heldEvents(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    for (const { first, days, result } of this._months.values()) {
      const at = FormatUtils.getCalendarDayDiff(first, day);
      if (result && at >= 0 && at < days) return result.events;
    }
    return undefined;
  }

  /**
   * Asks again for what may have changed.
   *
   * @param load - `live` for a change Home Assistant pushed, `reload` for a write or a refresh
   * @param afterWrite - The write a `reload` is for
   */
  heldMonthsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    if (this._months.size === 0) return;
    if (load === 'reload') {
      for (const month of this._months.values()) {
        // What is on its way may be from before.
        month.asked = undefined;
        month.waits = false;
        month.due = true;
        month.again = { load, afterWrite };
      }
      this._askInOrder();
      return;
    }
    clearTimeout(this._liveTimer);
    this._liveTimer = setTimeout(() => this._takeLive(), 0);
  }

  /**
   * Whether some days held are asked for again or still.
   *
   * @param from - The first
   * @param until - The day after the last
   */
  awaitsDays(from: Date, until: Date): boolean {
    return [...this._months.values()].some(
      ({ first, days, due, waits }) =>
        (due || waits) && first < until && Dates.addDays(first, days) > from,
    );
  }

  /** Asks for those due, the one being read first and the rest as far as few are on their way. */
  private _askInOrder(): void {
    this._order.keys.forEach((key, index) => {
      const month = this._months.get(key);
      if (month) this._askDue(month, this._order.rests && index === 0);
    });
  }

  private _takeLive(): void {
    const hass = this._host.hass();
    if (!hass) return;
    for (const month of this._months.values()) {
      const { result, waits } = month;
      if (!result?.raw || waits) continue;
      this._follow(month);
      const failed = result.failedEntities ?? [];
      const drift = EventUtils.liveDrift(hass, month.load.config, result.raw, failed).join();
      if (!drift || drift === month.drift) continue;
      month.drift = drift;
      month.due = true;
      month.again ??= { load: 'live' };
    }
    this._askInOrder();
  }

  /** Lets go of every month, as the card draws no list of them or leaves the page. */
  dropMonths(): void {
    clearTimeout(this._liveTimer);
    for (const [key, month] of this._months) this._drop(key, month);
  }
}
