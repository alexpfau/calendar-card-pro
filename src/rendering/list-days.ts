/**
 * The days a List that scrolls on without an end is filled from: the card's page, and on either side
 * as many more as the reader needs, in loads that lie end to end (`months-held.ts`).
 *
 * The events of all of them are grouped together, each taken from one load alone, so a day reads the
 * same whichever load brought it: none is there twice, and none is missing where two loads meet.
 */

import type { EmptyDays } from './month';
import { type HeldSpan, MonthsHeld, type MonthsHeldHost } from './months-held';
import type * as Types from '../config/types';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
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
  /** How many days without an event in a row end the search for more. */
  quiet: 365,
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
}

/** Days whose events are there, those the calendar filter hides too. */
export interface LoadedDays {
  readonly first: Date;
  readonly days: number;
  readonly events: Types.CalendarEventData[];
  readonly emptyDays: EmptyDays;
}

/** Some days of a load, and all of those it holds. */
interface Part {
  readonly first: Date;
  readonly days: number;
  readonly load: LoadedDays;
}

/** What lies past the days known: more, on the way or not; nothing within a year; or a load that failed. */
export type RunEdge = 'more' | 'ended' | 'failed';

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

const same = (one: ReadonlyArray<unknown>, other: ReadonlyArray<unknown>): boolean =>
  one.length === other.length && one.every((each, index) => each === other[index]);

/** Whether a day holds nothing but the line that says so. */
const isEmpty = ({ events }: Types.EventsByDay): boolean =>
  events.every((event) => event._isEmptyDay);

export class ListDays {
  private readonly _held: MonthsHeld;
  /** The loads, one after another. */
  private _spans: Span[] = [];
  /** The day the reader was put on last, which lists what runs on it as the first day of any List does. */
  private _from: string | null = null;
  /** Each load as it was last there, which stays drawn while the same days are asked for again. */
  private readonly _kept = new Map<string, LoadedDays>();
  private _known: KnownDays | null = null;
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
    // As far as the page goes, whose events are there with the first draw.
    const page = this._host.loadedPage();
    const from = Paging.pageStart(day);
    const paged = page ? getCalendarDayDiff(from, addDays(page.first, page.days)) : 0;
    const covered = page && from >= page.first && paged > 0;
    this._spans = [{ first: day, days: covered ? paged : RUN_LOADS.least }];
    this._known = this._grouped = null;
    this._kept.clear();
  }

  /** The days known around a day being read, whose loads are there. */
  daysAround(day: string): KnownDays {
    const page = this._host.loadedPage();
    const at = Paging.pageStart(day);
    const loads = this._spans.map((span) => this._loadOf(span, page));
    let near = this._spans.findIndex((span) => at < endOf(span));
    if (near < 0) near = this._spans.length - 1;
    let from = near;
    let to = near;
    if (loads[near]) {
      while (from > 0 && usable(loads[from - 1])) from -= 1;
      while (to < loads.length - 1 && usable(loads[to + 1])) to += 1;
    }
    const first = startOf(this._spans[from]);
    const end = loads[near] ? endOf(this._spans[to]) : first;
    const days = loads[near] ? this._group(loads.slice(from, to + 1) as Part[], page, end) : [];
    const failed = (part: Part | undefined) => part !== undefined && !usable(part);
    this._known = {
      days,
      first,
      end,
      before: failed(loads[from - 1]) ? 'failed' : this._endsBefore(days, first),
      after: failed(loads[to + 1]) ? 'failed' : this._endsAfter(days, end),
    };
    return this._known;
  }

  /** The days of a load, from the page where that holds all of them. */
  private _loadOf(span: Span, page: LoadedDays | null): Part | undefined {
    const first = startOf(span);
    const paged = page && first >= page.first && endOf(span) <= addDays(page.first, page.days);
    const now = (paged ? page : undefined) ?? this._held.heldEventsOf(this._spanOf(span));
    // Days that were there stay while another load of theirs fails.
    const kept = this._kept.get(span.first);
    const load = !now || (kept && !says(now)) ? (kept ?? now) : now;
    if (!load) return undefined;
    this._kept.set(span.first, load);
    return { first, days: span.days, load };
  }

  private _spanOf(span: Span): HeldSpan {
    return { first: startOf(span), days: span.days, joins: 'days' };
  }

  /** The days of some loads, each event from one of them. */
  private _group(
    loads: ReadonlyArray<Part>,
    page: LoadedDays | null,
    end: Date,
  ): Types.EventsByDay[] {
    const host = this._host;
    const hass = host.hass();
    const config = host.daysConfig();
    const language = host.effectiveLanguage();
    const now = new Date();
    const { first } = loads[0];
    const home = host.homeWindowStart(now);
    const of: unknown[] = [
      config,
      language,
      hass?.locale,
      hass?.config,
      host.isExpanded(),
      this._from,
      getLocalDateKey(now),
      Zone.key(),
      ...loads.flatMap(({ first, days, load }) => [
        +first,
        days,
        host.shownOf(load.events),
        load.emptyDays,
      ]),
    ];
    const count = getCalendarDayDiff(first, end);
    let grouped = this._grouped;
    if (!grouped || !same(grouped.of, of) || now.getTime() >= grouped.until) {
      const events = this._eventsOnce(loads, page);
      const read = this._from === null ? home : Paging.pageStart(this._from);
      const starts = [home, read].filter((day) => day > first && day < end);
      const cuts = [first, ...starts.sort((one, other) => +one - +other), end];
      const days = cuts.slice(0, -1).flatMap((from, at) => {
        const lists = [+home, +read].includes(+from);
        return +from === +cuts[at + 1]
          ? []
          : this._list(events, config, from, cuts[at + 1], lists, from < home, loads);
      });
      const next = EventUtils.nextEventBoundary(events, now.getTime(), config);
      grouped = { of, until: next ?? Infinity, events, days };
      this._grouped = grouped;
    }
    return [...host.daysWithTodos(grouped.days, first, count)].filter(
      (day) => day.events.length > 0 || day.todos !== undefined,
    );
  }

  /** The events shown of some loads, one two of them hold from the first that does, the page before any. */
  private _eventsOnce(
    parts: ReadonlyArray<Part>,
    page: LoadedDays | null,
  ): Types.CalendarEventData[] {
    const loads = [...new Set(parts.map(({ load }) => load))];
    loads.sort((one, other) => Number(other === page) - Number(one === page));
    const windows = loads.map(({ first, days }) => ({
      start: first.getTime(),
      end: addDays(first, days).getTime(),
    }));
    return loads.flatMap((load, at) =>
      this._host
        .shownOf(load.events)
        .filter(
          (event) => !windows.slice(0, at).some((window) => EventUtils.fallsIn(event, window)),
        ),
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
    loads: ReadonlyArray<Part>,
  ): Types.EventsByDay[] {
    const start = getLocalDateKey(from);
    const days = EventUtils.groupEventsByDay(
      events,
      {
        ...config,
        // Its lines are in the options already, and would take the place of these again.
        list: undefined,
        // One that counts is on no card whose columns scroll on.
        compact_days_to_show: undefined,
        compact_events_to_show: undefined,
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
      const key = getLocalDateKey(new Date(day.timestamp));
      let drawn = day;
      if (isEmpty(day)) {
        // A List with nothing to show says so on its first day; here others follow.
        const kept = config.show_empty_days || (config.show_empty_today && key === today);
        if (!kept) return [];
        const part = loads.find(({ first, days }) => {
          const at = getCalendarDayDiff(first, new Date(day.timestamp));
          return at >= 0 && at < days;
        });
        if (part?.load.emptyDays === 'partial') {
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

  private _endsBefore(days: ReadonlyArray<Types.EventsByDay>, first: Date): RunEdge {
    if (this._host.daysConfig().show_empty_days) return 'more';
    const event = days.find((day) => !isEmpty(day) || day.todos !== undefined);
    const last = event ? new Date(event.timestamp) : this._startDay;
    return getCalendarDayDiff(first, last) >= RUN_LOADS.quiet ? 'ended' : 'more';
  }

  private _endsAfter(days: ReadonlyArray<Types.EventsByDay>, end: Date): RunEdge {
    if (this._host.daysConfig().show_empty_days) return 'more';
    const event = [...days].reverse().find((day) => !isEmpty(day) || day.todos !== undefined);
    const last = event ? new Date(event.timestamp) : this._startDay;
    return getCalendarDayDiff(last, end) > RUN_LOADS.quiet ? 'ended' : 'more';
  }

  private get _startDay(): Date {
    return this._from === null
      ? this._host.homeWindowStart(new Date())
      : Paging.pageStart(this._from);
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
    if (!known || (direction < 0 ? known.before : known.after) !== 'more') return;
    if (this._waits(direction, hurries ? 1 : 0)) return;
    const outer = this._spans[direction < 0 ? 0 : this._spans.length - 1];
    const wanted = perDay > 0 ? RUN_LOADS.screens / perDay : Infinity;
    const grown = RUN_LOADS.growth * Math.max(RUN_LOADS.least, outer.days);
    const most = Math.min(RUN_LOADS.most, grown);
    // What the page was loaded with beyond the days it lists asks for nothing.
    const page = this._host.loadedPage();
    const more = !page
      ? 0
      : direction < 0
        ? endOf(outer) <= addDays(page.first, page.days)
          ? getCalendarDayDiff(page.first, startOf(outer))
          : 0
        : startOf(outer) >= page.first
          ? getCalendarDayDiff(endOf(outer), addDays(page.first, page.days))
          : 0;
    const days = more > 0 ? more : Math.round(Math.max(RUN_LOADS.least, Math.min(most, wanted)));
    if (direction < 0) {
      this._spans.unshift({ first: getLocalDateKey(addDays(startOf(outer), -days)), days });
    } else this._spans.push({ first: getLocalDateKey(endOf(outer)), days });
  }

  /**
   * Lets go of the loads far from the reader.
   *
   * @param first - The first day to keep, `YYYY-MM-DD`, or undefined for every one before the reader
   * @param last - The last, or undefined for every one after
   */
  keep(first: string | undefined, last: string | undefined): void {
    this._spans = this._spans.filter((span) => {
      const kept =
        (first === undefined || endOf(span) > Paging.pageStart(first)) &&
        (last === undefined || startOf(span) <= Paging.pageStart(last));
      if (!kept) this._kept.delete(span.first);
      return kept;
    });
  }

  /**
   * Holds the loads, the nearest to the reader first, and at rest the page that starts with a day.
   *
   * @param day - The day being read, `YYYY-MM-DD`
   * @param onward - Which way the reader goes, whose loads come first
   * @param page - The first day of that page, or null while there is none to make
   * @returns Whether one was at hand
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
      .filter(
        (span) =>
          !loaded ||
          startOf(span) < loaded.first ||
          endOf(span) > addDays(loaded.first, loaded.days),
      )
      .sort((one, other) => away(one) - away(other))
      .map((span) => this._spanOf(span));
    if (page) spans.push({ first: page, days: 1, joins: 'page' });
    return this._held.holdMonths(spans, page !== null);
  }

  /** The calendars that failed in a load next to the days known. */
  heldFailures(): ReadonlyArray<string> {
    const known = this._known;
    if (!known) return [];
    const failed = this._spans
      .filter((span) => endOf(span) <= known.first || startOf(span) >= known.end)
      .flatMap((span) => this._held.heldFailuresOf(this._spanOf(span)));
    return [...new Set(failed)];
  }

  /** The events a day was loaded with, where the card's page doesn't hold it. */
  eventsOn(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    return this._held.heldEvents(day);
  }

  /** Hears that events may have changed (`MonthsHeld.heldMonthsChanged`). */
  daysChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._held.heldMonthsChanged(load, afterWrite);
  }

  /** Lets go of every load, as the card draws none of the days. */
  rest(): void {
    this._held.dropMonths();
    this._grouped = null;
  }
}

/** Whether a load says anything of its days: not where every calendar failed. */
const says = ({ emptyDays, events }: LoadedDays): boolean =>
  emptyDays !== 'unknown' || events.length > 0;

const usable = (part: Part | undefined): boolean => part !== undefined && says(part.load);

/** The day an event starts on, `YYYY-MM-DD`. */
const dayOf = ({ start }: Types.CalendarEventData): string =>
  start.date ?? getLocalDateKey(Zone.parse(start.dateTime!));
