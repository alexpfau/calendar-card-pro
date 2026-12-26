/**
 * The months a small month holds beside its page: each loaded as the page that draws it would be,
 * from the same store and by the same requests, so that turning to it asks for nothing again. A day
 * is always drawn from its own month's load, so an event two loads hold is never drawn twice.
 */

import type { EmptyDays } from './month';
import type { PageLoad } from './month-controller';
import * as Types from '../config/types';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as LiveCalendars from '../utils/live-calendars';
import * as Logger from '../utils/logger';
import * as MonthDay from '../utils/month-day';

/** What the held months ask of the card. */
export interface MonthsHeldHost {
  effectiveLanguage(): string;
  hass(): Types.Hass | undefined;
  pageLoad(day: Date, days?: number): PageLoad;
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
}

interface HeldMonth extends HeldSpan {
  readonly load: PageLoad;
  result?: Types.EventFetchResult;
  /** The request under way, or the last one made. */
  asked?: object;
  waits: boolean;
  /** Whether it is to be asked for, once fewer others are on their way. */
  due: boolean;
  /** Lets go of the live subscriptions it follows. */
  releases: ReadonlyArray<(linger: number) => void>;
  /** The live changes it last loaded for, so one it can't settle isn't loaded for again. */
  drift: string;
  /** Its days as last listed, and what they were listed from. */
  lists?: { readonly from: ReadonlyArray<unknown>; readonly lists: MonthLists };
  /** The same as a wide month draws them (`heldWeeks`). */
  weeks?: { readonly from: ReadonlyArray<unknown>; readonly weeks: HeldWeeks };
}

/** Days as a wide month draws them, and what may be said of an empty one. */
export interface HeldWeeks {
  /** Those with events. */
  readonly days: ReadonlyArray<Types.EventsByDay>;
  readonly emptyDays: EmptyDays;
}

const keyOf = ({ first, days }: HeldSpan): string =>
  `${FormatUtils.getLocalDateKey(first)} ${days}`;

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

export class MonthsHeld {
  private readonly _months = new Map<string, HeldMonth>();
  /** The months on their way, dropped ones too, and whether a reader rested on each. */
  private readonly _underWay = new Map<object, boolean>();
  private _liveTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly _host: MonthsHeldHost) {}

  /**
   * Holds these months and no others: asks for those not held yet, or due again, as far as others are
   * not still on their way. The rest follow as those come.
   *
   * @param spans - The days of each, the one being read first
   * @param rests - Whether the reader rests on the first, which then waits for hardly any
   * @returns Whether one was at hand, so it can be drawn
   */
  holdMonths(spans: ReadonlyArray<HeldSpan>, rests: boolean): boolean {
    const keys = new Set(spans.map(keyOf));
    for (const [key, month] of this._months) {
      if (!keys.has(key)) this._drop(key, month);
    }
    return spans.map((span, index) => this._hold(span, rests && index === 0)).includes(true);
  }

  private _hold(span: HeldSpan, rested: boolean): boolean {
    const key = keyOf(span);
    const load = this._host.pageLoad(span.first, span.days);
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
      const kept =
        hass && EventUtils.readEventSnapshot(hass, load.config, load.instanceId, storeOf(load));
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

  private _askDue(month: HeldMonth, rested: boolean): void {
    if (!month.due || month.waits) return;
    const ahead = [...this._underWay.values()].filter((other) => !other).length;
    if (rested ? this._underWay.size > BESIDE : ahead >= AHEAD) return;
    this._ask(month, 'network');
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
    const { config, instanceId } = month.load;
    const asked = (month.asked = {});
    month.waits = true;
    month.due = false;
    this._underWay.set(asked, false);
    EventUtils.fetchEventData(hass, config, instanceId, load, 0, afterWrite, storeOf(month.load))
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
        // The next draw asks for a month that waited for this one.
        this._host.requestUpdate();
      });
  }

  private _answer(month: HeldMonth, result: Types.EventFetchResult): void {
    month.result = result;
    const hass = this._host.hass();
    if (!hass || month.releases.length > 0) return;
    const { entityIds, window } = EventUtils.liveScope(hass, month.load.config);
    month.releases = entityIds.flatMap((id) => LiveCalendars.hold(hass, id, window) ?? []);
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
      for (const month of this._months.values()) this._ask(month, load, afterWrite);
      return;
    }
    clearTimeout(this._liveTimer);
    this._liveTimer = setTimeout(() => this._takeLive(), 0);
  }

  private _takeLive(): void {
    const hass = this._host.hass();
    if (!hass) return;
    for (const month of this._months.values()) {
      const { result, waits } = month;
      if (!result?.raw || waits) continue;
      const failed = result.failedEntities ?? [];
      const drift = EventUtils.liveDrift(hass, month.load.config, result.raw, failed).join();
      if (!drift || drift === month.drift) continue;
      month.drift = drift;
      this._ask(month, 'live');
    }
  }

  /** Lets go of every month, as the card draws no list of them or leaves the page. */
  dropMonths(): void {
    clearTimeout(this._liveTimer);
    for (const [key, month] of this._months) this._drop(key, month);
  }
}
