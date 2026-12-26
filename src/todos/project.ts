/**
 * Which to-dos stand on which calendar day, and in what order beside the day's events (spec §3.3,
 * §4.1): the day model every layout's leaves draw from, before and after the layout's budgets.
 * Pure, and free of Lit and of the page, so it is tested on its own and under every zone.
 *
 * A record is on calendar days when its list shows on them (`show_in_calendar`), is available
 * and is shown by the filter, its due is dated, and it is open, or completed while
 * `show_completed` is on, or held in its cancel window whatever that says (spec decision 68).
 * Days are the to-dos' local calendar days (`DueState.dayKey`).
 *
 * Events keep their sequence; to-dos are merged into it by a key whose primary part is time: a
 * date-only to-do sits with the day's all-day events and after them, a timed one by its instant,
 * after any event of the same instant. Under `latest_first` the primary direction reverses and the
 * ties do not. The merge never moves an event: a to-do goes before the first event its time
 * comes before, and after every other.
 */

import { dueState } from './due';
import type { ListModel, Model, RowModel } from './model';
import { Zone } from './zone';
import type { CalendarEventData, TodoListConfig } from '../config/types';

/** One to-do on a calendar day. */
export interface DayTodo {
  readonly row: RowModel;
  readonly list: ListModel;
  /** Its due's minute of the local day, or null for a date-only to-do. */
  readonly minute: number | null;
}

/** What the day model is built from. */
export interface ProjectionInput {
  readonly model: Model;
  /** The lists as configured, for `show_in_calendar`. */
  readonly lists: readonly TodoListConfig[];
  readonly showCompleted: boolean;
  /** The lists the card's filter hides (spec §9.6). */
  readonly hidden: ReadonlySet<string>;
}

/** A day's to-dos and, on today, its overdue entry (spec §4.1). */
export interface ProjectedDay {
  readonly key: string;
  readonly todos: readonly DayTodo[];
  /**
   * Open to-dos overdue from an earlier day in the shown lists, on today; absent elsewhere and at
   * zero.
   */
  readonly overdue?: number;
}

/**
 * A local day's key, `YYYY-MM-DD`.
 *
 * @param date - The day
 * @returns Its key
 */
export function dayKey(date: Date): string {
  return `${Zone.year(date)}-${String(Zone.month(date) + 1).padStart(2, '0')}-${String(
    Zone.date(date),
  ).padStart(2, '0')}`;
}

/**
 * The lists whose to-dos the calendar view counts: available, and shown by the filter (spec §3.6).
 *
 * @param input - The model and the filter
 * @returns The lists
 */
function shownLists(input: Pick<ProjectionInput, 'model' | 'hidden'>): ListModel[] {
  return input.model.lists.filter((list) => list.available && !input.hidden.has(list.id));
}

/**
 * Whether a row stands on its day: dated, and open, completed while completed ones show, or held
 * in its cancel window.
 *
 * @param row - The row
 * @param showCompleted - `todos.show_completed`
 * @returns Whether it does
 */
function onDays(row: RowModel, showCompleted: boolean): boolean {
  if (!row.due.dayKey) return false;
  return !row.done || showCompleted || row.intent?.state === 'held';
}

/**
 * Two to-dos in a day's order: date-only first, then by time, then by list and provider order.
 *
 * @param a - A to-do
 * @param b - Another
 * @returns Their order
 */
function byTime(a: DayTodo, b: DayTodo): number {
  return compareAt(at(a), at(b)) || byList(a, b);
}

/** A to-do's place in time on its day: its due instant, or before every instant if date-only. */
const at = (todo: DayTodo) =>
  todo.row.item.due.kind === 'datetime' ? todo.row.item.due.at : -Infinity;

/** Two instants' order, `-Infinity` (date-only) equal to itself. */
const compareAt = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);

/** Two to-dos of one instant: by list, then provider order. */
const byList = (a: DayTodo, b: DayTodo) =>
  a.list.order - b.list.order || a.row.item.providerIndex - b.row.item.providerIndex;

/**
 * Every on-the-days to-do, by its day, each day's in order (spec §3.3, §4.1).
 *
 * @param input - The model, the lists' options and the filter
 * @returns The days holding to-dos, by key
 */
export function projectTodos(input: ProjectionInput): Map<string, DayTodo[]> {
  const inCalendar = new Set(
    input.lists.filter((list) => list.show_in_calendar).map((list) => list.entity),
  );
  const days = new Map<string, DayTodo[]>();
  for (const list of shownLists(input)) {
    if (!inCalendar.has(list.id)) continue;
    for (const row of list.rows) {
      if (!onDays(row, input.showCompleted)) continue;
      const due = row.item.due;
      const minute =
        due.kind === 'datetime'
          ? Zone.hours(new Date(due.at)) * 60 + Zone.minutes(new Date(due.at))
          : null;
      const key = row.due.dayKey!;
      const day = days.get(key) ?? [];
      day.push({ row, list, minute });
      days.set(key, day);
    }
  }
  for (const todos of days.values()) todos.sort(byTime);
  return days;
}

/**
 * The overdue entry's rows: open to-dos due on earlier days in the shown lists, whether
 * or not their list shows on calendar days (spec §3.6, §4.1).
 *
 * @param input - The model and the filter
 * @returns The rows, before sorting for display
 */
export function overdueRows(input: Pick<ProjectionInput, 'model' | 'hidden'>): RowModel[] {
  return shownLists(input).flatMap((list) => list.rows.filter((row) => row.due.overdue));
}

/** What one list has overdue: the number shown, and as the lists hold it ({@link settledOverdueCount}). */
export interface ListOverdue {
  readonly overdue: number;
  readonly settled: number;
}

/**
 * The overdue number list by list, for a day whose lanes each count their own (backlog item 773).
 *
 * @param input - The model and the lists' settings
 * @returns Each shown list's numbers, by id; a list with nothing overdue is left out
 */
export function overdueByList(input: ProjectionInput): ReadonlyMap<string, ListOverdue> {
  return new Map(
    shownLists(input).flatMap((list) => {
      const model = { ...input.model, lists: [list] };
      const overdue = overdueCount({ ...input, model });
      const settled = settledOverdueCount({ ...input, model });
      return overdue || settled ? [[list.id, { overdue, settled }] as const] : [];
    }),
  );
}

/** The calendar badge counts exactly the rows its panel opens. */
export function overdueCount(input: ProjectionInput): number {
  return overdueRows(input).length;
}

/**
 * The overdue number as the lists hold it: {@link overdueCount} with no check-off still waiting
 * to be sent or confirmed, so a press here that has not settled changes nothing of it.
 *
 * @param input - The model and the lists' settings
 * @returns The number
 */
export function settledOverdueCount(input: ProjectionInput): number {
  const { now } = input.model;
  return shownLists(input).reduce(
    (sum, list) =>
      sum +
      list.rows.filter((row) => dueState(row.item.due, row.item.state !== 'completed', now).overdue)
        .length,
    0,
  );
}

//-----------------------------------------------------------------------------
// ORDER BESIDE EVENTS
//-----------------------------------------------------------------------------

/** One item of a day in the order it is drawn. */
export type DayItem =
  | { readonly kind: 'event'; readonly index: number }
  | { readonly kind: 'todo'; readonly todo: DayTodo };

/** The all-day tier's place in time: before every instant of the day. */
const ALL_DAY = -Infinity;

/** A timed event from an earlier day: after the all-day tier, before every instant of this one. */
const CARRIED_OVER = -Number.MAX_VALUE;

/**
 * An event's place in time on a day: the all-day tier, or the instant it starts; a timed event
 * that started on an earlier day starts this one first. Instants, not the wall clock, so the hour
 * an autumn clock change repeats is drawn in the order it passes.
 *
 * @param event - The event, as grouping lists it on the day
 * @param key - The day's key
 * @returns Its place
 */
function eventTime(event: CalendarEventData, key: string): number {
  const at = event.start?.dateTime;
  if (!at) return ALL_DAY;
  const start = Zone.parse(at);
  if (Number.isNaN(start.getTime())) return ALL_DAY;
  return dayKey(start) < key ? CARRIED_OVER : start.getTime();
}

/**
 * A day's events and to-dos in the order they are drawn (spec §4.1): the events in their own
 * sequence, each to-do before the first event its time comes before. On a tie, the event comes
 * first in either direction.
 *
 * @param events - The day's events, in the order grouping lists them, already reversed under
 *   `latest_first`
 * @param todos - The day's to-dos, in their own order
 * @param key - The day's key
 * @param latestFirst - Whether the day reads latest first
 * @returns The items
 */
export function mergeDay(
  events: readonly CalendarEventData[],
  todos: readonly DayTodo[],
  key: string,
  latestFirst: boolean,
): DayItem[] {
  const time = at;
  const queue = drawnOrder(todos, latestFirst);
  const comesBefore = (todo: DayTodo, event: CalendarEventData) =>
    latestFirst ? time(todo) > eventTime(event, key) : time(todo) < eventTime(event, key);
  const items: DayItem[] = [];
  let next = 0;
  events.forEach((event, index) => {
    while (next < queue.length && comesBefore(queue[next], event)) {
      items.push({ kind: 'todo', todo: queue[next++] });
    }
    items.push({ kind: 'event', index });
  });
  while (next < queue.length) items.push({ kind: 'todo', todo: queue[next++] });
  return items;
}

/**
 * A day's to-dos in the order it draws them: as they are, or under `latest_first` later instants
 * first, ties still in list and provider order.
 *
 * @param todos - The day's to-dos, in their own order
 * @param latestFirst - Whether the day reads latest first
 * @returns The to-dos
 */
export function drawnOrder(todos: readonly DayTodo[], latestFirst: boolean): DayTodo[] {
  return latestFirst
    ? [...todos].sort((a, b) => compareAt(at(b), at(a)) || byList(a, b))
    : [...todos];
}

/**
 * A day drawn in lanes, each of its to-dos in its list's lane, in the order the day draws them.
 * List and Columns draw every to-do of a day, as they draw every event, since their days grow to
 * hold them (backlog item 524). A to-do whose list's lane is not drawn is drawn nowhere on the day
 * and counted nowhere: it shows in the sidebar and the To-dos view (spec §5, amended).
 *
 * @param todos - The day's to-dos, in their own order
 * @param latestFirst - Whether the day reads latest first
 * @param laneOf - The lane a to-do's list is drawn in, or null for none drawn
 * @returns The to-dos each lane draws, by key
 */
export function splitByLane(
  todos: readonly DayTodo[],
  latestFirst: boolean,
  laneOf: (todo: DayTodo) => string | null,
): ReadonlyMap<string, readonly DayTodo[]> {
  const lanes = new Map<string, DayTodo[]>();
  for (const todo of drawnOrder(todos, latestFirst)) {
    const lane = laneOf(todo);
    if (lane !== null) lanes.set(lane, [...(lanes.get(lane) ?? []), todo]);
  }
  return lanes;
}

/** A collapsed compact List's limits, as `compact_events_to_show` and its options set them. */
export interface CompactBudget {
  /** `compact_events_to_show`: the rows drawn, events and to-dos together. */
  readonly events?: number;
  /** `compact_days_to_show`: the days drawn that hold a row. */
  readonly days?: number;
  /** `compact_events_complete_days`: a day once started is drawn whole. */
  readonly completeDays: boolean;
}

/**
 * A collapsed compact List's days with its budget spent on to-dos as on events (backlog item
 * 493): the rows are counted in the order they are drawn, a day's to-do rows among its events,
 * and drawing stops where the budget does. The overdue entry, on the date, counts nothing. A day
 * the budget cuts draws only the rows inside it, and no "+N more", since what it leaves is behind
 * the card's expand control as a cut event is; under `completeDays` a day once
 * started is drawn whole. `days` counts the days holding a row. A day holding none, a "No events"
 * notice, is kept where it lies before the last day drawn, and dropped after it.
 *
 * Only ever draws less than grouping did: grouping spent the same budget on events alone, so its
 * days already hold every event a budget shared with to-dos can reach.
 *
 * @param days - The days, composed, in the order drawn
 * @param budget - The limits
 * @param latestFirst - Whether the days read latest first
 * @param todosOf - A day's to-dos
 * @param cut - A day holding only the events and to-dos given, in their order
 * @returns The days drawn
 */
export function budgetDays<D extends GroupedDay>(
  days: readonly D[],
  budget: CompactBudget,
  latestFirst: boolean,
  todosOf: (day: D) => readonly DayTodo[],
  cut: (day: D, events: CalendarEventData[], todos: DayTodo[]) => D,
): D[] {
  // A budget of none holds every row back, which the caller answers before composing.
  if (budget.events !== undefined && budget.events <= 0) return [...days];
  let left = budget.events ?? Infinity;
  let counted = 0;
  let stopped = false;
  const drawn: D[] = [];
  let pending: D[] = [];
  for (const day of days) {
    const events = day.events.filter((event) => !event._isEmptyDay);
    const items = mergeDay(events, todosOf(day), dayKey(new Date(day.timestamp)), latestFirst);
    if (items.length === 0) {
      pending.push(day);
      continue;
    }
    if (stopped) break;
    drawn.push(...pending);
    pending = [];
    counted += 1;
    if (budget.completeDays || items.length <= left) {
      drawn.push(day);
      left -= Math.min(left, items.length);
    } else {
      const kept = items.slice(0, left);
      drawn.push(
        cut(
          day,
          kept.flatMap((item) => (item.kind === 'event' ? [events[item.index]] : [])),
          kept.flatMap((item) => (item.kind === 'todo' ? [item.todo] : [])),
        ),
      );
      left = 0;
    }
    if (left <= 0 || (budget.days !== undefined && counted >= budget.days)) stopped = true;
  }
  return stopped ? drawn : [...drawn, ...pending];
}

//-----------------------------------------------------------------------------
// DAYS
//-----------------------------------------------------------------------------

/** A day as grouping hands it over, as far as composing reads it. */
export interface GroupedDay {
  readonly timestamp: number;
  readonly events: readonly CalendarEventData[];
  readonly todos?: unknown;
}

/**
 * A card's drawn days with to-dos attached (spec §4.1). It never removes, reorders, re-slices or
 * changes an event day or an event in it: a day gaining to-dos takes a `todos` member, and loses
 * only the synthesized "No events" row (`_isEmptyDay`), so that never sits beside to-dos. A day
 * holding only to-dos is added inside the bounds given; nothing else changes, and a card none of
 * whose to-dos lands gets its days back as they were. A collapsed compact List's budget then
 * applies to the result ({@link budgetDays}).
 *
 * @param days - The days, as grouping hands them over, in their order
 * @param attached - What to attach to each day holding to-dos, by day key
 * @param bounds - The first and last day a day of to-dos alone may be added on, local midnights;
 *   null for none added
 * @param latestFirst - Whether the days run latest first
 * @param makeDay - A day holding no event, as grouping would make it
 * @param replaces - Whether what a day gains takes the place of its "No events": every attached
 *   day unless told otherwise; a List or Columns day gaining only the overdue entry, which its date
 *   draws, keeps it
 * @returns The days
 */
export function composeDays<D extends GroupedDay, T>(
  days: readonly D[],
  attached: ReadonlyMap<string, T>,
  bounds: { readonly first: Date; readonly last: Date } | null,
  latestFirst: boolean,
  makeDay: (date: Date) => D,
  replaces: (todos: T) => boolean = () => true,
): D[] {
  if (attached.size === 0) return days as D[];
  const seen = new Set<string>();
  const composed = days.map((day) => {
    const key = dayKey(new Date(day.timestamp));
    seen.add(key);
    const todos = attached.get(key);
    if (todos === undefined) return day;
    return {
      ...day,
      events:
        replaces(todos) && day.events.some((event) => event._isEmptyDay)
          ? day.events.filter((event) => !event._isEmptyDay)
          : day.events,
      todos,
    };
  });
  if (!bounds) return composed;
  const first = dayKey(bounds.first);
  const last = dayKey(bounds.last);
  let added = false;
  for (const [key, todos] of attached) {
    if (seen.has(key) || key < first || key > last) continue;
    const [y, m, d] = key.split('-').map(Number);
    composed.push({ ...makeDay(Zone.at(y, m - 1, d)), todos });
    added = true;
  }
  if (added) {
    composed.sort((a, b) => (latestFirst ? b.timestamp - a.timestamp : a.timestamp - b.timestamp));
  }
  return composed;
}

//-----------------------------------------------------------------------------
// WIDE MONTH
//-----------------------------------------------------------------------------

/** What a wide month's week tells the leaves about one day (`month-layout.ts`). */
export interface MonthDayRoom {
  /** The line tracks under the date, from 0. */
  readonly capacity: number;
  /** The tracks events hold that day, a line set larger holding each of its own. */
  readonly taken: ReadonlySet<number>;
  /** Events the day hides. */
  readonly hidden: number;
  /** Whether the day draws its "+N more" on its last track. */
  readonly more: boolean;
}

/** Where a day's to-dos go in a wide month (spec §4.5). */
export interface MonthPlan {
  /** The overdue entry's track, where today draws it on a line or keeps it empty. */
  readonly entryTrack?: number;
  /**
   * Each drawn to-do's first track and the tracks it holds from there, in the day's order: one, or
   * as many as a line set larger at its list's scale is tall (backlog item 680).
   */
  readonly lines: ReadonlyArray<{
    readonly todo: DayTodo;
    readonly track: number;
    readonly lines: number;
  }>;
  /** A "+N more" on the last free track, for the to-dos it and the tracks after it cannot hold. */
  readonly moreTrack?: { readonly track: number; readonly count: number };
  /** To-dos the day's drawn "+N more" counts with its hidden events. */
  readonly onMore: number;
  /**
   * Whether the day asks its week to keep its last line for "+N more": its to-dos have no free
   * track and no event of its is hidden, so nothing yet counts them. Laid out again keeping it, the
   * day's "+N more" counts them with the event it took the line from (`onMore`).
   */
  readonly keep: boolean;
  /** Whether the date-row mark draws the overdue part. */
  readonly markOverdue: boolean;
  /** To-dos the day draws nowhere and counts nowhere visible: in the cell's name alone. */
  readonly unseen: number;
}

/**
 * The tracks a day leaves free once its events are laid out: never one an event holds, nor the
 * ones its "+N more" takes.
 *
 * @param room - The day's room
 * @returns The free tracks, from the top
 */
export function freeTracks(room: MonthDayRoom): number[] {
  const free: number[] = [];
  for (let track = 0; track < room.capacity; track += 1) {
    if (room.taken.has(track)) continue;
    if (room.more && track >= room.capacity - 1) continue;
    free.push(track);
  }
  return free;
}

/**
 * The day's to-dos, in order, each on the first run of consecutive tracks from `from` on that holds
 * its lines, after the one before it: as many as fit before the first that does not, so a later
 * to-do never stands above an earlier one.
 *
 * @param todos - The day's to-dos, in order
 * @param tracks - The tracks to place them on, from the top
 * @param from - The first of `tracks` to use
 * @param linesOf - How many tracks each takes
 * @returns The placed ones, in order
 */
function placeLines(
  todos: readonly DayTodo[],
  tracks: readonly number[],
  from: number,
  linesOf: (todo: DayTodo) => number,
): MonthPlan['lines'] {
  const placed: Array<MonthPlan['lines'][number]> = [];
  let at = from;
  for (const todo of todos) {
    const lines = Math.max(1, linesOf(todo));
    let start = at;
    while (
      start + lines <= tracks.length &&
      tracks[start + lines - 1] - tracks[start] !== lines - 1
    ) {
      start += 1;
    }
    if (start + lines > tracks.length) break;
    placed.push({ todo, track: tracks[start], lines });
    at = start + lines;
  }
  return placed;
}

/**
 * Where a wide month day's to-dos go (spec §4.5). They take the tracks the event layout left free
 * or yielded to the first open timed to-do, the overdue entry first on today, then the day's to-dos
 * in order. What they cannot hold goes to the day's drawn "+N more" where an event is hidden, else
 * to a "+N more" on the last free track, else the day asks its week to keep its last line for
 * "+N more" (`keep`), which then counts them with the event it took that line from; at zero
 * capacity, nowhere visible.
 *
 * The entry takes a track while the lists as Home Assistant holds them have an overdue to-do
 * (`track`), so a check-off or a reopen that can still be taken back moves no line: the last
 * overdue one checked off leaves the entry's track held, and one reopened is drawn in the date-row
 * mark, until Home Assistant confirms it.
 *
 * @param room - The day's room after its events
 * @param todos - The day's to-dos, in order
 * @param overdue - The overdue entry's number on today, else 0
 * @param sidebarOpen - Whether the sidebar is open, which takes the entry to the date-row mark
 * @param track - Whether the entry has a track, drawn or held
 * @param linesOf - The tracks each to-do holds: more than one for a line set larger at its list's
 *   scale, which takes consecutive free tracks, as an event set larger does (backlog item 680)
 * @returns The plan
 */
export function planMonthDay(
  room: MonthDayRoom,
  todos: readonly DayTodo[],
  overdue: number,
  sidebarOpen: boolean,
  track = overdue > 0,
  linesOf: (todo: DayTodo) => number = () => 1,
): MonthPlan {
  const free = freeTracks(room);
  const wantsEntry = track && !sidebarOpen;
  // Every item fits on the free tracks.
  const all =
    wantsEntry && free.length === 0 ? [] : placeLines(todos, free, wantsEntry ? 1 : 0, linesOf);
  if (all.length === todos.length && (!wantsEntry || free.length > 0)) {
    return {
      ...(wantsEntry && { entryTrack: free[0] }),
      lines: all,
      onMore: 0,
      keep: false,
      markOverdue: overdue > 0 && !wantsEntry,
      unseen: 0,
    };
  }
  // Too many: the day's own "+N more" counts the rest where an event is hidden, else the last
  // free track becomes one, and the tracks before it hold what they can.
  const room1 = room.more ? free.length : Math.max(0, free.length - 1);
  const entryDrawn = wantsEntry && room1 > 0;
  // The entry gone to the date-row mark, the to-dos alone may fit the free tracks.
  if (wantsEntry && !entryDrawn) {
    const alone = placeLines(todos, free, 0, linesOf);
    if (alone.length === todos.length) {
      return { lines: alone, onMore: 0, keep: false, markOverdue: overdue > 0, unseen: 0 };
    }
  }
  const lines = placeLines(todos, free.slice(0, room1), entryDrawn ? 1 : 0, linesOf);
  const left = todos.length - lines.length;
  const base = {
    ...(entryDrawn && { entryTrack: free[0] }),
    lines,
    markOverdue: overdue > 0 && !entryDrawn,
  };
  if (room.more) return { ...base, onMore: left, keep: false, unseen: 0 };
  if (free.length > 0) {
    return {
      ...base,
      moreTrack: { track: free[free.length - 1], count: left },
      onMore: 0,
      keep: false,
      unseen: 0,
    };
  }
  // No free track and no "+N more": the day asks for its last line where it has one; until its week
  // keeps it, and at zero capacity for good, the cell's name alone says so.
  return { ...base, onMore: 0, keep: left > 0 && room.capacity >= 1, unseen: left };
}
