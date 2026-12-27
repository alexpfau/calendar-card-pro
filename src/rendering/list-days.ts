/**
 * The days a List that scrolls on without an end is filled from: the card's page, and on either side
 * as many more as the reader needs, in loads that lie end to end (`months-held.ts`).
 *
 * What is known are the days that any of them holds, and what a calendar has on a day is what any load
 * says that heard from it. So an event is there once, whichever loads hold it, and is left out by none
 * whose calendar failed; and a day is empty only once every calendar shown said so.
 */

import { type HeldSpan, MonthsHeld, type MonthsHeldHost } from './months-held';
import type * as Types from '../config/types';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import { eventKey } from '../utils/event-key';
import * as EventUtils from '../utils/events';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

/** What the days are loaded by, in numbers. */
export const RUN_LOADS = {
  /** The least one request asks for, in days, and the most. */
  least: 28,
  most: 366,
  /** How many screens a request should bring, by how much the days before it held. */
  screens: 2,
  /** How many times as many as the last one a request may ask for, since a quiet month may be the only one. */
  growth: 4,
  /** How many days without an event in a row end the search for more: no birthday is further off. */
  quiet: 366,
} as const;

/** What List's days ask of the card. */
export interface ListDaysHost extends MonthsHeldHost {
  /** The days the card's own page is loaded with, and its events; null before any load. */
  loadedPage(): LoadedDays | null;
  /** What List draws its days with where the card opens. */
  daysConfig(): Types.Config;
  isExpanded(): boolean;
  /** The first day the card opens on. */
  homeWindowStart(now: Date): Date;
  /** The days with the to-dos of theirs, days of to-dos alone among them. */
  daysWithTodos(
    days: Types.EventsByDay[],
    first: Date,
    count: number,
  ): ReadonlyArray<Types.EventsByDay>;
  /** What a day says that is empty as far as the calendars that loaded know. */
  emptyAsLoaded(): string;
  /** The calendars whose events the card shows now. */
  calendarsShown(): ReadonlyArray<string>;
}

/** Days whose events are there, those the calendar filter hides too. */
export interface LoadedDays {
  readonly first: Date;
  readonly days: number;
  readonly events: Types.CalendarEventData[];
  /** The calendars that failed, and those of them that never answered: the others' events are older. */
  readonly failed: ReadonlyArray<string>;
  readonly missing: ReadonlyArray<string>;
}

/** What lies past the days known: more, on the way or not; nothing within a year; or a calendar that failed. */
export interface RunEdge {
  readonly edge: 'more' | 'ended' | 'failed';
  readonly failed: ReadonlyArray<string>;
}

/** The days known around the reader, one after another. */
export interface KnownDays {
  /** Those that draw a row, in order. */
  readonly days: ReadonlyArray<Types.EventsByDay>;
  /** The first day of them all, and the one after the last. */
  readonly first: Date;
  readonly end: Date;
  readonly before: RunEdge;
  readonly after: RunEdge;
}

/** A load by its first day, `YYYY-MM-DD`, which holds in every time zone. */
interface Span {
  readonly first: string;
  readonly days: number;
}

const startOf = ({ first }: Span): Date => Paging.pageStart(first);
const endOf = (span: Span): Date => addDays(startOf(span), span.days);
const untilOf = ({ first, days }: LoadedDays): Date => addDays(first, days);
const MORE: RunEdge = { edge: 'more', failed: [] };

const same = (one: ReadonlyArray<unknown>, other: ReadonlyArray<unknown>): boolean =>
  one.length === other.length && one.every((each, index) => each === other[index]);

/** Whether a day holds nothing but the line that says so. */
const isEmpty = ({ events }: Types.EventsByDay): boolean =>
  events.every((event) => event._isEmptyDay);

/** The day an event starts on, `YYYY-MM-DD`. */
const dayOf = ({ start }: Types.CalendarEventData): string =>
  start.date ?? getLocalDateKey(Zone.parse(start.dateTime!));

export class ListDays {
  private readonly _held: MonthsHeld;
  /** The loads, one after another from the day the reader was put on. */
  private _spans: Span[] = [];
  /** That day, which lists what runs on it as the first day of any List does. */
  private _from: string | null = null;
  private _known: KnownDays | null = null;
  /** The card's page as last answered. */
  private _page: LoadedDays | null = null;
  /** Whether more were asked for since they were last held. */
  private _asked = false;
  /** The loads known, the card's page first. */
  private _loads: LoadedDays[] = [];
  private _grouped: {
    readonly of: ReadonlyArray<unknown>;
    readonly until: number;
    readonly events: Types.CalendarEventData[];
    readonly days: Types.EventsByDay[];
  } | null = null;

  constructor(private readonly _host: ListDaysHost) {
    this._held = new MonthsHeld(_host);
  }

  /** Every event of the days known, each once. */
  get heldEvents(): Types.CalendarEventData[] | undefined {
    return this._grouped?.events;
  }

  /** The day the reader was put on last, `YYYY-MM-DD`. */
  get from(): string | null {
    return this._from;
  }

  /**
   * Starts over from a day: the card's page, or one picked.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  startAt(day: string): void {
    this._from = day;
    this._spans = [];
    this._known = this._grouped = null;
  }

  /** The days known around a day being read: those of every load that reaches it by others. */
  daysAround(day: string): KnownDays {
    const page = this._host.loadedPage();
    // Where the page went on to days that failed, those it had stay.
    if (!page || this._answered(page)) this._page = page;
    const at = Paging.pageStart(day);
    const all = [
      ...new Set([this._page, ...this._spans.map((span) => this._loadOf(span, page))]),
    ].filter((load): load is LoadedDays => !!load && this._answered(load));
    let [first, end] = [at, at];
    for (let count = -1; count !== +end - +first;) {
      count = +end - +first;
      for (const load of all) {
        if (load.first > end || untilOf(load) < first) continue;
        if (load.first < first) first = load.first;
        if (untilOf(load) > end) end = untilOf(load);
      }
    }
    // A load that only ends where the reader's day begins says nothing of it.
    const known = all.some((load) => load.first <= at && untilOf(load) > at);
    if (!known) [first, end] = [at, at];
    this._loads = known ? all.filter((load) => load.first < end && untilOf(load) > first) : [];
    const days = known ? this._group(first, end) : [];
    this._known = {
      days,
      first,
      end,
      before: this._edgeOf(-1, days, first, end, page),
      after: this._edgeOf(1, days, first, end, page),
    };
    return this._known;
  }

  /** The load of some days, the page where that has them all, or undefined until they are there. */
  private _loadOf(span: Span, page: LoadedDays | null): LoadedDays | undefined {
    const paged = page && startOf(span) >= page.first && endOf(span) <= untilOf(page);
    const now = paged ? page : this._held.heldEventsOf(this._spanOf(span));
    // Days that were there stay until another load of them is, as past midnight or where the page moved on.
    const was = this._was.get(span);
    if (was && !(now && this._answered(now))) return was;
    if (now) this._was.set(span, now);
    return now;
  }

  /** Each load as it was last there. */
  private readonly _was = new WeakMap<Span, LoadedDays>();

  /** Whether any calendar shown said something of a load's days, then or before. */
  private _answered({ missing }: LoadedDays): boolean {
    const shown = this._host.calendarsShown();
    return shown.length === 0 || shown.some((id) => !missing.includes(id));
  }

  private _spanOf(span: Span): HeldSpan {
    return { first: startOf(span), days: span.days, joins: 'days' };
  }

  /** The calendars shown that some days were never loaded of. */
  private _unheard(from: Date, until: Date): ReadonlyArray<string> {
    const failed = new Set(this._loads.flatMap((load) => load.failed));
    if (failed.size === 0) return [];
    const byDay = [...this._loads].sort((one, other) => +one.first - +other.first);
    return this._host.calendarsShown().filter((id) => {
      if (!failed.has(id)) return false;
      let at = from;
      for (const load of byDay) {
        if (load.first <= at && untilOf(load) > at && !load.failed.includes(id)) at = untilOf(load);
      }
      return at < until;
    });
  }

  /** What lies past the days known on one side. */
  private _edgeOf(
    direction: -1 | 1,
    days: ReadonlyArray<Types.EventsByDay>,
    first: Date,
    end: Date,
    page: LoadedDays | null,
  ): RunEdge {
    const next = this._spans.find((span) =>
      direction < 0
        ? startOf(span) < first && endOf(span) >= first
        : startOf(span) <= end && endOf(span) > end,
    );
    const load = next && this._loadOf(next, page);
    if (load && !this._answered(load)) {
      const shown = this._host.calendarsShown();
      return { edge: 'failed', failed: load.failed.filter((id) => shown.includes(id)) };
    }
    if (first >= end || this._host.daysConfig().show_empty_days) return MORE;
    const eventful = days.filter((day) => !isEmpty(day) || day.todos !== undefined);
    const last = eventful[direction < 0 ? 0 : eventful.length - 1];
    const from = last ? new Date(last.timestamp) : this._startDay;
    const quiet = direction < 0 ? getCalendarDayDiff(first, from) : getCalendarDayDiff(from, end);
    if (quiet <= RUN_LOADS.quiet) return MORE;
    const failed = direction < 0 ? this._unheard(first, from) : this._unheard(from, end);
    return { edge: failed.length > 0 ? 'failed' : 'ended', failed };
  }

  private get _startDay(): Date {
    return this._from === null
      ? this._host.homeWindowStart(new Date())
      : Paging.pageStart(this._from);
  }

  /** The days known, each with its events. */
  private _group(first: Date, end: Date): Types.EventsByDay[] {
    const host = this._host;
    const hass = host.hass();
    const config = host.daysConfig();
    const now = new Date();
    const home = host.homeWindowStart(now);
    const of: unknown[] = [
      config,
      host.effectiveLanguage(),
      hass?.locale,
      hass?.config,
      host.isExpanded(),
      this._from,
      getLocalDateKey(now),
      Zone.key(),
      host.calendarsShown().join(),
      ...this._loads.flatMap((load) => [load, host.shownOf(load.events)]),
    ];
    let grouped = this._grouped;
    if (!grouped || !same(grouped.of, of) || now.getTime() >= grouped.until) {
      const events = this._eventsOnce();
      const read = this._from === null ? home : Paging.pageStart(this._from);
      const starts = [home, read].filter((day) => day > first && day < end);
      const cuts = [first, ...starts.sort((one, other) => +one - +other), end];
      const days = cuts.slice(0, -1).flatMap((from, at) => {
        const lists = [+home, +read].includes(+from);
        return +from === +cuts[at + 1]
          ? []
          : this._list(events, config, from, cuts[at + 1], lists, from < home);
      });
      const next = EventUtils.nextEventBoundary(events, now.getTime(), config);
      grouped = { of, until: next ?? Infinity, events, days };
      this._grouped = grouped;
    }
    const count = getCalendarDayDiff(first, end);
    return [...host.daysWithTodos(grouped.days, first, count)].filter(
      (day) => day.events.length > 0 || day.todos !== undefined,
    );
  }

  /**
   * The events shown of the loads known, each once: from the first load that heard from its calendar and
   * holds it, else as the first that still has it from an answer before.
   */
  private _eventsOnce(): Types.CalendarEventData[] {
    const windows = this._loads.map((load) => ({
      start: load.first.getTime(),
      end: untilOf(load).getTime(),
      heard: (id: string) => !load.failed.includes(id),
    }));
    const kept = new Map<string, number>();
    return this._loads.flatMap((load, at) =>
      this._host.shownOf(load.events).filter((event) => {
        const id = event._entityId ?? '';
        const isHeard = windows[at].heard(id);
        const others = isHeard ? windows.slice(0, at) : windows;
        if (others.some((each) => each.heard(id) && EventUtils.fallsIn(event, each))) return false;
        if (isHeard) return true;
        const key = eventKey(event);
        if (!kept.has(key)) kept.set(key, at);
        return kept.get(key) === at;
      }),
    );
  }

  /** Some days as a List that starts with the first of them draws them. */
  private _list(
    events: Types.CalendarEventData[],
    config: Types.Config,
    from: Date,
    until: Date,
    listsRunning: boolean,
    past: boolean,
  ): Types.EventsByDay[] {
    const start = getLocalDateKey(from);
    const days = EventUtils.groupEventsByDay(
      events,
      {
        ...config,
        // Its lines are in the options already, and would take the place of these again.
        list: undefined,
        start_date: start,
        days_to_show: getCalendarDayDiff(from, until),
        ...(past && { show_past_events: true }),
      },
      this._host.isExpanded(),
      this._host.effectiveLanguage(),
      'list',
      this._host.hass(),
    );
    const today = getLocalDateKey(new Date());
    return days.flatMap((day) => {
      const date = new Date(day.timestamp);
      const key = getLocalDateKey(date);
      let drawn = day;
      if (isEmpty(day)) {
        // A List with nothing to show says so on its first day; here others follow.
        const kept = config.show_empty_days || (config.show_empty_today && key === today);
        if (!kept) return [];
        if (this._unheard(Paging.pageStart(key), addDays(date, 1)).length > 0) {
          const summary = this._host.emptyAsLoaded();
          const says = { summary, _isCustomEmptyText: true };
          drawn = { ...day, events: day.events.map((event) => ({ ...event, ...says })) };
        }
      } else if (key === start && !listsRunning) {
        // What began before is on the day it began, in the days before these.
        const own = day.events.filter((event) => dayOf(event) >= start);
        if (own.length === 0) return config.show_empty_days ? [this._empty(day, config)] : [];
        if (own.length < day.events.length) drawn = { ...day, events: own };
      }
      return [drawn];
    });
  }

  /** A day left without an event, as a List draws one. */
  private _empty(day: Types.EventsByDay, config: Types.Config): Types.EventsByDay {
    const date = getLocalDateKey(new Date(day.timestamp));
    const [empty] = EventUtils.groupEventsByDay(
      [],
      { ...config, list: undefined, start_date: date, days_to_show: 1 },
      true,
      this._host.effectiveLanguage(),
      'list',
      this._host.hass(),
    );
    return { ...empty, weekNumber: day.weekNumber, monthNumber: day.monthNumber };
  }

  /** Whether the outermost load on one side is still to come, or so many before the last. */
  private _waits(direction: -1 | 1, more: number): boolean {
    const known = this._known;
    const outer = this._spans[direction < 0 ? more : this._spans.length - 1 - more];
    if (!known || !outer) return !known;
    return direction < 0 ? startOf(outer) < known.first : endOf(outer) > known.end;
  }

  /**
   * Asks for more days on one side, where the last ones asked for there are in.
   *
   * @param direction - `-1` for earlier ones, `1` for later ones
   * @param perDay - How much of a screen a day takes there, as far as is known
   * @param hurries - Whether a reader is on the way there, for whom two may be asked for at once
   */
  extend(direction: -1 | 1, perDay: number, hurries: boolean): void {
    const known = this._known;
    if (!known || (direction < 0 ? known.before : known.after).edge !== 'more') return;
    if (this._waits(direction, hurries ? 1 : 0)) return;
    // Lengths the reader's place and the days there decide, never how many a page shows.
    do {
      const outer = this._spans[direction < 0 ? 0 : this._spans.length - 1] as Span | undefined;
      const wanted = perDay > 0 ? RUN_LOADS.screens / perDay : Infinity;
      const most = Math.min(RUN_LOADS.most, RUN_LOADS.growth * (outer?.days ?? 0));
      const days = Math.round(Math.max(RUN_LOADS.least, Math.min(most, wanted)));
      const from = outer ? (direction < 0 ? startOf(outer) : endOf(outer)) : this._startDay;
      if (direction < 0) {
        this._spans.unshift({ first: getLocalDateKey(addDays(from, -days)), days });
      } else this._spans.push({ first: getLocalDateKey(from), days });
      // What the page was loaded with beyond the days it lists asks for nothing.
    } while (!this._waits(direction, 0));
    this._asked = true;
  }

  /**
   * Lets go of the loads far from the reader: on either side one more stays than reaches some day, which
   * may be the one just asked for.
   *
   * @param first - The first day to keep
   * @param last - The last
   */
  keep(first: Date, last: Date): void {
    this._spans = this._spans.filter(
      (_span, at, spans) =>
        (at + 1 >= spans.length || endOf(spans[at + 1]) > first) &&
        (at === 0 || startOf(spans[at - 1]) <= last),
    );
  }

  /**
   * Holds the loads, the nearest to the reader first, and at rest the page that starts with a day.
   *
   * @param day - The day being read, `YYYY-MM-DD`
   * @param onward - Which way the reader goes, whose loads come first
   * @param page - The first day of that page, or null while there is none to make
   * @returns Whether one was at hand that is not drawn yet
   */
  hold(day: string, onward: -1 | 1, page: Date | null): boolean {
    const loaded = this._host.loadedPage();
    const at = Paging.pageStart(day);
    const away = (span: Span): number => {
      if (at < startOf(span)) return getCalendarDayDiff(at, startOf(span)) * (onward > 0 ? 1 : 2);
      return at >= endOf(span)
        ? getCalendarDayDiff(endOf(span), at) * (onward < 0 ? 1 : 2) + 1
        : -1;
    };
    const spans = this._spans
      .filter((span) => !loaded || startOf(span) < loaded.first || endOf(span) > untilOf(loaded))
      .sort((one, other) => away(one) - away(other))
      .map((span) => this._spanOf(span));
    if (page) spans.push({ first: page, days: 1, joins: 'page' });
    const known = this._known;
    const isNew = (span: Span) =>
      known !== null && (startOf(span) < known.first || endOf(span) > known.end);
    const asked = this._asked;
    this._asked = false;
    const atHand = this._held.holdMonths(spans, page !== null);
    // Days asked for again may be here from before, of which nothing more is heard.
    return (
      atHand || (asked && this._spans.some((each) => isNew(each) && !!this._loadOf(each, loaded)))
    );
  }

  /** The events of a day known, whichever load holds it. */
  eventsOn(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    const known = this._known;
    return known && day >= known.first && day < known.end ? this._grouped?.events : undefined;
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  daysChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /** Lets go of every load, as the card draws none of the days. */
  rest(): void {
    this._held.dropMonths();
    this._grouped = null;
    this._loads = [];
  }
}
