/**
 * The days a List that scrolls on without an end is filled from: the card's page, and on either side
 * as many more as the reader needs, in loads that lie end to end (`months-held.ts`).
 *
 * What is known are the days that any of them holds, and what a calendar has on a day is what the load
 * says that heard from it last. So an event is there once, whichever loads hold it, and is left out by
 * none whose calendar failed or is older; and a day is empty only once every calendar shown said so.
 */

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
  /** The days with the to-dos of theirs, days of to-dos alone among them, and none that draws nothing. */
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
  /** The calendars that failed. */
  readonly failed: ReadonlyArray<string>;
  /** When each calendar last answered, before one that failed too, whose events are from then. */
  readonly loadedAt: Readonly<Record<string, number>>;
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
/** When a load last heard from a calendar. */
const heardAt = ({ failed, loadedAt }: LoadedDays, id: string): number =>
  loadedAt[id] ?? (failed.includes(id) ? -Infinity : 0);
const MORE: RunEdge = { edge: 'more', failed: [] };

const same = (one: ReadonlyArray<unknown>, other: ReadonlyArray<unknown>): boolean =>
  one.length === other.length && one.every((each, index) => each === other[index]);

/** Days as they were grouped, and what from. */
interface Grouped {
  /** What decides how, and then each load with the events shown of it. */
  readonly of: readonly [by: ReadonlyArray<unknown>, ...loads: unknown[]];
  readonly until: number;
  readonly events: Types.CalendarEventData[];
  readonly days: Types.EventsByDay[];
  readonly first: Date;
  readonly end: Date;
}

/** Whether a day holds nothing but the line that says so. */
const isEmpty = ({ events }: Types.EventsByDay): boolean =>
  events.every((event) => event._isEmptyDay);

/** The day an event starts on, `YYYY-MM-DD`. */
const dayOf = ({ start }: Types.CalendarEventData): string =>
  start.date ?? getLocalDateKey(Zone.parse(start.dateTime!));

/**
 * The nearest day to one, that day too, over whose start no event runs.
 *
 * @param events - The events
 * @param at - The day
 * @param way - Where to look, `-1` for earlier
 * @param limit - The day to look up to
 */
function clearOf(events: Types.CalendarEventData[], at: Date, way: -1 | 1, limit: Date): Date {
  const isOver = (day: Date): boolean =>
    events.some(
      (event) =>
        EventUtils.fallsIn(event, { start: -Infinity, end: +day }) &&
        EventUtils.fallsIn(event, { start: +day, end: Infinity }),
    );
  let day = at;
  while (way * (+limit - +day) > 0 && isOver(day)) day = addDays(day, way);
  return day;
}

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
  private _grouped: Grouped | null = null;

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
    if (!page || this._answered(page)) {
      if (page) this._keepLeft(page);
      this._page = page;
    }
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
    const grouped = known ? this._group(first, end) : [];
    const [before, last] = [this._lastBefore(-1, grouped, at), this._lastBefore(1, grouped, at)];
    const from = this._quietFrom(-1, before, first);
    const until = this._quietFrom(1, last, end);
    this._known = {
      days: grouped.filter(({ timestamp }) => timestamp >= +from && timestamp < +until),
      first: from,
      end: until,
      before: this._edgeOf(-1, before, from, first, page),
      after: this._edgeOf(1, last, until, end, page),
    };
    return this._known;
  }

  /**
   * Has the days the card's page is about to leave join the loads where none of those has them. The
   * loads stand one after another, and a gap would never be asked for: those past it are there.
   *
   * @param next - The page it goes on to
   */
  private _keepLeft(next: LoadedDays): void {
    const page = this._page;
    if (!page || !this._known || !this._loads.includes(page)) return;
    // Its own days need no other load, unless it is from before, as where a calendar failed since.
    const isNews = this._host
      .calendarsShown()
      .every((id) => heardAt(next, id) >= heardAt(page, id));
    if (isNews && next.first <= page.first && untilOf(next) >= untilOf(page)) return;
    const [first, last] = [this._spans[0], this._spans[this._spans.length - 1]];
    if (first && (page.first > endOf(last) || untilOf(page) < startOf(first))) return;
    const until = untilOf(page);
    const parts: Span[] = [];
    let at = page.first;
    const taken = [
      ...this._spans.map((span) => ({ from: startOf(span), to: endOf(span), span })),
      ...(isNews ? [{ from: next.first, to: untilOf(next), span: null }] : []),
    ].sort((one, other) => +one.from - +other.from);
    for (const { from, to, span } of [...taken, { from: until, to: until, span: null }]) {
      const end = from < until ? from : until;
      if (at < end) {
        const left = { first: getLocalDateKey(at), days: getCalendarDayDiff(at, end) };
        this._was.set(left, page);
        parts.push(left);
      }
      if (span) parts.push(span);
      if (to > at) at = to;
    }
    this._spans = parts;
  }

  /**
   * The last day with something on one side of a day, before nothing comes for longer than a search goes
   * on for. Where the card opens and where the reader was put count as one, so that no gap is longer seen
   * from the other end. It goes by the dates alone, never by how far a load happened to reach.
   */
  private _lastBefore(direction: -1 | 1, days: ReadonlyArray<Types.EventsByDay>, at: Date): Date {
    const eventful = days.filter((day) => !isEmpty(day) || day.todos !== undefined);
    const stops = [
      ...eventful.map(({ timestamp }) => Paging.pageStart(getLocalDateKey(new Date(timestamp)))),
      this._startDay,
      this._host.homeWindowStart(new Date()),
    ].sort((one, other) => direction * (+one - +other));
    let last = at;
    for (const day of stops) {
      if (direction * (+day - +last) <= 0) continue;
      if (Math.abs(getCalendarDayDiff(last, day)) > RUN_LOADS.quiet) break;
      last = day;
    }
    return last;
  }

  /** The end of the days on one side: as far as is known, or as a search goes past the last one. */
  private _quietFrom(direction: -1 | 1, last: Date, end: Date): Date {
    if (this._host.daysConfig().show_empty_days) return end;
    const most = addDays(last, direction * RUN_LOADS.quiet + (direction > 0 ? 1 : 0));
    return direction * (+end - +most) > 0 ? most : end;
  }

  /**
   * The load of some days, or undefined until they are there: the page where that has them all, unless it
   * heard from a calendar earlier than they did, as where it failed since. Both count then (`_eventsOnce`).
   */
  private _loadOf(span: Span, page: LoadedDays | null): LoadedDays | undefined {
    const paged = page && startOf(span) >= page.first && endOf(span) <= untilOf(page);
    const now = paged ? page : this._held.heldEventsOf(this._spanOf(span));
    // Days that were there stay until another load of them is, as past midnight or where the page moved on.
    const was = this._was.get(span);
    if (was && !(now && this._answered(now))) return was;
    if (
      was &&
      paged &&
      this._host.calendarsShown().some((id) => heardAt(was, id) > heardAt(page, id))
    )
      return was;
    if (now) this._was.set(span, now);
    return now;
  }

  /** Each load as it was last there. */
  private readonly _was = new WeakMap<Span, LoadedDays>();

  /** Whether any calendar shown said something of a load's days, then or before. */
  private _answered({ failed, loadedAt }: LoadedDays): boolean {
    const shown = this._host.calendarsShown();
    const has = (id: string) => !failed.includes(id) || loadedAt[id] !== undefined;
    return shown.length === 0 || shown.some(has);
  }

  private _spanOf(span: Span): HeldSpan {
    return { first: startOf(span), days: span.days, joins: 'days' };
  }

  /** The most days that were in view from the first one now. */
  private _inView: Paging.PageRange | null = null;

  /**
   * The calendars whose events some of the days in view lack. The notice that names them takes room
   * from the days, and the one it is about may be out of view for it: a day seen counts for as long as
   * the first one stays, or the two would take turns.
   *
   * @param range - Those days
   */
  failedIn(range: Paging.PageRange): ReadonlyArray<string> {
    const { start, days } = (this._inView = this._mostOf(range));
    return this._unheard(start, addDays(start, days));
  }

  private _mostOf(range: Paging.PageRange): Paging.PageRange {
    const was = this._inView;
    return was && +was.start === +range.start && was.days > range.days ? was : range;
  }

  /**
   * Whether some days are asked for again or still, beside the card's page: the same that `failedIn` goes by.
   *
   * @param range - The days in view
   */
  awaits(range: Paging.PageRange): boolean {
    const { start, days } = this._mostOf(range);
    return this._held.awaitsDays(start, addDays(start, days));
  }

  /**
   * Whether an event is one kept from before its calendar failed: for every load that has its days.
   *
   * @param event - The event
   * @returns Whether it is, or undefined where no load has them
   */
  hasFailed(event: Types.CalendarEventData): boolean | undefined {
    const { start, end = event.end } = event._source ?? event;
    const loads = this._loads.filter((load) =>
      EventUtils.fallsIn({ ...event, start, end }, { start: +load.first, end: +untilOf(load) }),
    );
    if (loads.length === 0) return undefined;
    return loads.every(({ failed }) => failed.includes(event._entityId ?? ''));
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

  /**
   * What lies past the days on one side.
   *
   * @param last - The last day with something there
   * @param end - Where the days end
   * @param known - Where what is known does
   */
  private _edgeOf(
    direction: -1 | 1,
    last: Date,
    end: Date,
    known: Date,
    page: LoadedDays | null,
  ): RunEdge {
    const shown = this._host.calendarsShown();
    if (+end !== +known) {
      const failed = direction < 0 ? this._unheard(end, last) : this._unheard(last, end);
      return { edge: failed.length > 0 ? 'failed' : 'ended', failed };
    }
    const next = this._spans.find((span) =>
      direction < 0
        ? startOf(span) < end && endOf(span) >= end
        : startOf(span) <= end && endOf(span) > end,
    );
    const load = next && this._loadOf(next, page);
    if (!load || this._answered(load)) return MORE;
    return { edge: 'failed', failed: load.failed.filter((id) => shown.includes(id)) };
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
    const by: unknown[] = [
      config,
      host.effectiveLanguage(),
      hass?.locale,
      hass?.config,
      host.isExpanded(),
      this._from,
      getLocalDateKey(now),
      Zone.key(),
      host.calendarsShown().join(),
    ];
    const of: Grouped['of'] = [
      by,
      ...this._loads.flatMap((load) => [load, host.shownOf(load.events)]),
    ];
    let grouped = this._grouped;
    const isCurrent = !!grouped && same(grouped.of[0], by) && now.getTime() < grouped.until;
    if (!isCurrent || !same(grouped!.of.slice(1), of.slice(1))) {
      const once = this._eventsOnce();
      const kept = isCurrent ? this._eventsKept(grouped!, once, first, end) : null;
      const events = kept ?? once;
      const read = this._from === null ? home : Paging.pageStart(this._from);
      const listsAt = [home, read].filter((day) => day > first && day < end);
      const list = (from: Date, until: Date): Types.EventsByDay[] => {
        const cuts = [from, ...listsAt.filter((day) => day > from && day < until), until];
        cuts.sort((one, other) => +one - +other);
        return cuts.slice(0, -1).flatMap((start, at) => {
          const lists = [+home, +read].includes(+start);
          return +start === +cuts[at + 1]
            ? []
            : this._list(events, config, start, cuts[at + 1], lists, start < home);
        });
      };
      // The days a load only adds to stay as they were, and what is drawn of them with them.
      const add = (): Types.EventsByDay[] => {
        const was = grouped!;
        // An event over the seam speaks for its days on the first one drawn, so its days are listed as one.
        const from = first < was.first ? clearOf(events, was.first, 1, was.end) : was.first;
        const until = end > was.end ? clearOf(events, was.end, -1, from) : was.end;
        const stay = was.days.filter(({ timestamp }) => timestamp >= +from && timestamp < +until);
        // Nothing stays where one runs over all of them.
        return from < until
          ? [...list(first, from), ...stay, ...list(until, end)]
          : list(first, end);
      };
      const days = kept ? add() : list(first, end);
      const next = EventUtils.nextEventBoundary(events, now.getTime(), config);
      grouped = { of, until: next ?? Infinity, events, days, first, end };
      this._grouped = grouped;
    }
    const count = getCalendarDayDiff(first, end);
    return [...host.daysWithTodos(grouped!.days, first, count)];
  }

  /**
   * The events to go on with where the days grouped before stay as they were: every calendar answered,
   * and other events only came before those days or after.
   *
   * @returns Them, or null where those days are to be grouped anew
   */
  private _eventsKept(
    was: Grouped,
    events: Types.CalendarEventData[],
    first: Date,
    end: Date,
  ): Types.CalendarEventData[] | null {
    const hasFailed = [...this._loads, ...was.of.slice(1)].some(
      (load) => ((load as LoadedDays).failed?.length ?? 0) > 0,
    );
    if (hasFailed || first > was.first || end < was.end) return null;
    const known = new Set(was.events);
    const stay = events.filter((event) => known.has(event));
    // Those that start together are drawn in the order they came in, so that counts as well.
    if (stay.length < was.events.length) {
      // A page made of the loads there has the same again, each as another object.
      const says = (all: Types.CalendarEventData[]): string =>
        JSON.stringify(all.map((each) => [each._entityId, each._source, each.start, each.end]));
      const isSame = +first === +was.first && +end === +was.end;
      return isSame && says(was.events) === says(events) ? was.events : null;
    }
    if (!same(stay, was.events)) return null;
    const span = { start: was.first.getTime(), end: was.end.getTime() };
    return events.some((event) => !known.has(event) && EventUtils.fallsIn(event, span))
      ? null
      : events;
  }

  /**
   * The events shown of the loads known, each once: from the load that heard from its calendar last among
   * those it falls in, the first of them where two did at once. So one that was moved or taken away since
   * is gone, though a load from before still has it.
   */
  private _eventsOnce(): Types.CalendarEventData[] {
    const windows = this._loads.map((load) => ({
      start: load.first.getTime(),
      end: untilOf(load).getTime(),
      load,
    }));
    const events = this._loads.flatMap((load, at) =>
      this._host.shownOf(load.events).filter((event) => {
        const id = event._entityId ?? '';
        const own = heardAt(load, id);
        return !windows.some((each, other) => {
          const heard = heardAt(each.load, id);
          return (heard > own || (heard === own && other < at)) && EventUtils.fallsIn(event, each);
        });
      }),
    );
    // Those that start together stand in the calendars' order, and one calendar's as it named them first,
    // though a later load may say one of them again.
    const order = new Map(this._host.calendarsShown().map((id, at) => [id, at]));
    const place = ({ _entityId: id }: Types.CalendarEventData) => order.get(id ?? '') ?? 0;
    const byCalendar = (one: Types.CalendarEventData, other: Types.CalendarEventData) =>
      place(one) - place(other);
    if (this._loads.length < 2) return events.sort(byCalendar);
    const named = new Map<string, number>();
    const says = ({ _entityId: id, uid, _source, summary, start, end }: Types.CalendarEventData) =>
      JSON.stringify([id, _source?.uid ?? uid, summary, start, end]);
    // By date: all that start with one that is in two loads are in the earlier of them.
    for (const { events: all } of [...this._loads].sort((a, b) => +a.first - +b.first)) {
      for (const event of all) if (!named.has(says(event))) named.set(says(event), named.size);
    }
    const at = new Map(events.map((event) => [event, named.get(says(event)) ?? named.size]));
    return events.sort((one, other) => byCalendar(one, other) || at.get(one)! - at.get(other)!);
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
      const from = this._outermost(direction);
      if (direction < 0) {
        this._spans.unshift({ first: getLocalDateKey(addDays(from, -days)), days });
      } else this._spans.push({ first: getLocalDateKey(from), days });
      // What the page was loaded with beyond the days it lists asks for nothing.
    } while (!this._waits(direction, 0));
    this._asked = true;
  }

  /** Where the days asked for or known end on one side, the card's page among them. */
  private _outermost(direction: -1 | 1): Date {
    const outer = this._spans[direction < 0 ? 0 : this._spans.length - 1] as Span | undefined;
    const { first, end } = this._known!;
    const known = first < end ? (direction < 0 ? first : end) : null;
    const asked = outer && (direction < 0 ? startOf(outer) : endOf(outer));
    if (!known || !asked) return known ?? asked ?? this._startDay;
    return direction * (+known - +asked) > 0 ? known : asked;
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
