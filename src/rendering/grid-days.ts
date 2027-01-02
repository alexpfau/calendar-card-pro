/**
 * The days Grid slides through (`grid-run.ts`): the card's page, and on either side as many more as are
 * drawn or soon will be, in loads that lie end to end (`months-held.ts`). They are grouped together, so an
 * event over several of them is one, whichever load holds it.
 *
 * A day says the same thing for as long as its events do (`saysOf`), so what is drawn of it is left alone
 * as others come in, and as the card's page moves on under it.
 */

import { type LoadedDays, type LoadsHost, eventsOnce, hasAnswered, untilOf } from './loaded-days';
import { type HeldSpan, MonthsHeld, type MonthsHeldHost } from './months-held';
import type * as Types from '../config/types';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as Zone from '../utils/zone';

/** How many days one request asks for, at least. */
const LOAD_DAYS = 14;

/** What the days ask of the card. */
export interface GridDaysHost extends MonthsHeldHost, LoadsHost {
  /** The days the card's own page is loaded with, and its events; null before any load. */
  loadedPage(): LoadedDays | null;
  effectiveView(): Types.EffectiveView;
  /** The first day the card opens on. */
  homeWindowStart(now: Date): Date;
}

const same = (one: ReadonlyArray<unknown>, other: ReadonlyArray<unknown>): boolean =>
  one.length === other.length && one.every((each, index) => each === other[index]);

/** A day's events as text, but for the place each came in at, which moves with the loads around it. */
const saysOf = ({ events }: Types.EventsByDay): string =>
  JSON.stringify(events, (key, value: unknown) => (key === '_arrival' ? undefined : value));

/** Days as they were grouped, and what from. */
interface Grouped {
  readonly of: ReadonlyArray<unknown>;
  /** When the next event begins or ends, which may take one off its day. */
  readonly until: number;
  readonly days: Types.EventsByDay[];
}

export class GridDays {
  private readonly _held: MonthsHeld;
  private _grouped: Grouped | null = null;
  private _loads: LoadedDays[] = [];
  /** Each day drawn last, by its date, with what it says; for the configuration it was drawn with. */
  private _known = new Map<string, { readonly day: Types.EventsByDay; readonly says: string }>();
  private _knownOf: ReadonlyArray<unknown> = [];
  /** The loads asked for, by their first day. */
  private _spans: HeldSpan[] = [];

  constructor(private readonly _host: GridDaysHost) {
    this._held = new MonthsHeld(_host);
  }

  /**
   * Some days with their events, as Grid draws them.
   *
   * @param first - The first
   * @param count - How many
   * @param config - The configuration resolved for Grid
   * @returns Them, one after another
   */
  daysFrom(first: Date, count: number, config: Types.Config): ReadonlyArray<Types.EventsByDay> {
    const host = this._host;
    const hass = host.hass();
    const end = addDays(first, count);
    const page = host.loadedPage();
    const shown = host.calendarsShown();
    const held = this._spans.map((span) => this._held.heldEventsOf(span));
    this._loads = [page, ...held].filter(
      (load): load is LoadedDays =>
        !!load && load.first < end && untilOf(load) > first && hasAnswered(load, shown),
    );
    const now = new Date();
    const by = [
      config,
      host.effectiveLanguage(),
      hass?.locale,
      hass?.config,
      getLocalDateKey(now),
      Zone.key(),
      shown.join(),
    ];
    const of = [
      ...by,
      +first,
      count,
      ...this._loads.flatMap((load) => [load, host.shownOf(load.events)]),
    ];
    const was = this._grouped;
    if (was && same(was.of, of) && +now < was.until) return was.days;
    const events = eventsOnce(this._loads, host);
    const grouped = this._group(events, first, count, config, now);
    const isSame = same(this._knownOf, by);
    const known: typeof this._known = new Map();
    const days = grouped.map((day, at) => {
      const date = addDays(first, at);
      const key = getLocalDateKey(date);
      const last = isSame ? this._known.get(key) : undefined;
      // A day no load has now stays as it was, as while the page that had it has moved on.
      const isKnown = this._loads.some((load) => load.first <= date && untilOf(load) > date);
      // Not where it only says the same: a bar over several days is one by its event's being one.
      const own = !isKnown && last ? last : { day, says: saysOf(day) };
      known.set(key, own);
      return own.day;
    });
    this._known = known;
    this._knownOf = by;
    const until = EventUtils.nextEventBoundary(events, +now, config) ?? Infinity;
    this._grouped = { of, until, days };
    return days;
  }

  /** What a day holds, as text: the same for as long as nothing drawn of it changes. */
  saysOf(day: Date): string {
    return this._known.get(getLocalDateKey(day))?.says ?? '';
  }

  /** The days grouped as a page of them is; those before the card opens with what is over, as pages are. */
  private _group(
    events: Types.CalendarEventData[],
    first: Date,
    count: number,
    config: Types.Config,
    now: Date,
  ): Types.EventsByDay[] {
    const view = this._host.effectiveView() === 'column' ? 'column' : 'grid';
    const list = (from: Date, days: number, past: boolean): Types.EventsByDay[] => {
      if (days <= 0) return [];
      const own = { days_to_show: days, ...(past && { show_past_events: true }) };
      return EventUtils.groupEventsByDay(
        events,
        {
          ...config,
          ...own,
          start_date: getLocalDateKey(from),
          // Its block goes before the top level once more as the events are grouped.
          ...(view === 'grid'
            ? { time_grid: { ...config.time_grid, ...own } }
            : { column: { ...config.column, ...own } }),
        },
        true,
        this._host.effectiveLanguage(),
        view,
        this._host.hass(),
      );
    };
    if (config.show_past_events) return list(first, count, false);
    const home = this._host.homeWindowStart(now);
    const before = Math.min(count, Math.max(0, getCalendarDayDiff(first, home)));
    return [...list(first, before, true), ...list(addDays(first, before), count - before, false)];
  }

  /**
   * Holds the loads of some days, and at rest the page that starts with one.
   *
   * @param first - The first of those days
   * @param count - How many
   * @param from - The day being read, whose load comes first
   * @param page - The first day of that page, or null while there is none to make
   * @returns Whether one was at hand that is not drawn yet
   */
  hold(first: Date, count: number, from: Date, page: Date | null): boolean {
    const loaded = this._host.loadedPage();
    const home = this._host.homeWindowStart(new Date());
    const start = Math.floor(getCalendarDayDiff(home, first) / LOAD_DAYS);
    const end = Math.ceil((getCalendarDayDiff(home, first) + count) / LOAD_DAYS);
    const spans: HeldSpan[] = [];
    for (let at = start; at < end; at += 1) {
      const span = {
        first: addDays(home, at * LOAD_DAYS),
        days: LOAD_DAYS,
        joins: 'days',
      } as const;
      const isPaged =
        loaded && span.first >= loaded.first && addDays(span.first, LOAD_DAYS) <= untilOf(loaded);
      if (!isPaged) spans.push(span);
    }
    const away = (span: HeldSpan): number =>
      Math.abs(getCalendarDayDiff(from, span.first) + LOAD_DAYS / 2);
    this._spans = spans.sort((one, other) => away(one) - away(other));
    const pages = page ? [{ first: page, days: 1, joins: 'page' } as const] : [];
    return this._held.holdMonths([...this._spans, ...pages], page !== null);
  }

  /** The events a day drawn was loaded with, those the calendar filter hides too. */
  eventsOn(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    return this._loads.find((load) => load.first <= day && untilOf(load) > day)?.events;
  }

  /** Whether every calendar shown has answered for a day drawn, so that it holds nothing else. */
  knows(day: Date): boolean {
    const shown = this._host.calendarsShown();
    return this._loads.some(
      (load) =>
        load.first <= day &&
        untilOf(load) > day &&
        // One still to answer is no failure yet.
        shown.every((id) => load.loadedAt[id] !== undefined && !load.failed.includes(id)),
    );
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  daysChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /** Lets go of every load, as the card draws none of the days. */
  rest(): void {
    this._held.dropMonths();
    this._spans = [];
    this._loads = [];
    this._grouped = null;
    this._known.clear();
  }
}
