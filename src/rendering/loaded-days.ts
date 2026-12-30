/**
 * Days loaded in several requests that overlap, and what they say together: each event once, by the load
 * that heard from its calendar last. List's columns, its days that scroll on and Grid's go by it.
 */

import type * as Types from '../config/types';
import { addDays } from '../utils/dates';
import * as EventUtils from '../utils/events';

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

/** What of the loads the card shows. */
export interface LoadsHost {
  shownOf(events: Types.CalendarEventData[]): Types.CalendarEventData[];
  /** The calendars whose events the card shows now. */
  calendarsShown(): ReadonlyArray<string>;
}

/** The day after a load's last. */
export const untilOf = ({ first, days }: LoadedDays): Date => addDays(first, days);

/** When a load last heard from a calendar. */
export const heardAt = ({ failed, loadedAt }: LoadedDays, id: string): number =>
  loadedAt[id] ?? (failed.includes(id) ? -Infinity : 0);

/** Whether any of some calendars said something of a load's days, then or before. */
export function hasAnswered(
  { failed, loadedAt }: LoadedDays,
  shown: ReadonlyArray<string>,
): boolean {
  const has = (id: string) => !failed.includes(id) || loadedAt[id] !== undefined;
  return shown.length === 0 || shown.some(has);
}

/**
 * The events shown of the loads known, each once: from the load that heard from its calendar last among
 * those it falls in, the first of them where two did at once. So one that was moved or taken away since
 * is gone, though a load from before still has it.
 *
 * @param loads - The loads
 * @param host - What of them the card shows
 * @returns The events, those that start together in the calendars' order
 */
export function eventsOnce(
  loads: ReadonlyArray<LoadedDays>,
  host: LoadsHost,
): Types.CalendarEventData[] {
  const windows = loads.map((load) => ({
    start: load.first.getTime(),
    end: untilOf(load).getTime(),
    load,
  }));
  const events = loads.flatMap((load, at) =>
    host.shownOf(load.events).filter((event) => {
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
  const order = new Map(host.calendarsShown().map((id, at) => [id, at]));
  const place = ({ _entityId: id }: Types.CalendarEventData) => order.get(id ?? '') ?? 0;
  const byCalendar = (one: Types.CalendarEventData, other: Types.CalendarEventData) =>
    place(one) - place(other);
  if (loads.length < 2) return events.sort(byCalendar);
  const named = new Map<string, number>();
  const says = ({ _entityId: id, uid, _source, summary, start, end }: Types.CalendarEventData) =>
    JSON.stringify([id, _source?.uid ?? uid, summary, start, end]);
  // By date: all that start with one that is in two loads are in the earlier of them.
  for (const { events: all } of [...loads].sort((a, b) => +a.first - +b.first)) {
    for (const event of all) if (!named.has(says(event))) named.set(says(event), named.size);
  }
  const at = new Map(events.map((event) => [event, named.get(says(event)) ?? named.size]));
  return events.sort((one, other) => byCalendar(one, other) || at.get(one)! - at.get(other)!);
}
