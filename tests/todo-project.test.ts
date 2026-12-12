/**
 * The day model of to-dos on calendar days (spec §3.3, §4.1, §4.5): which to-dos stand on a day,
 * their order beside the day's events, List's and Columns' cap, Month's free tracks, and the
 * days a layout gains. Pure functions over models built here; the clock's half is in
 * `todo-project.dst.test.ts`. Wednesday, June 17, 2026, 10:00 UTC.
 */

import { describe, expect, it } from 'vitest';

import type { CalendarEventData } from '../src/config/types';
import { type Due, NO_DUE, dueState, parseDue } from '../src/todos/due';
import type { ListModel, Model, RowModel } from '../src/todos/model';
import {
  type DayItem,
  type DayTodo,
  type MonthDayRoom,
  budgetDays,
  composeDays,
  dayKey,
  freeTracks,
  mergeDay,
  overdueCount,
  planMonthDay,
  projectTodos,
  splitByLane,
} from '../src/todos/project';
import type { TodoItem } from '../src/todos/store';

const NOW = Date.parse('2026-06-17T10:00:00Z');

/** A row of a list: open unless `done`, held in its cancel window where `held`. */
function row(
  listId: string,
  index: number,
  { due = NO_DUE, done = false, held = false }: { due?: Due; done?: boolean; held?: boolean } = {},
): RowModel {
  const item: TodoItem = {
    listId,
    uid: `u${index}`,
    identity: true,
    providerIndex: index,
    summary: `${listId} ${index}`,
    description: null,
    state: done && !held ? 'completed' : 'open',
    noStatus: false,
    due,
    seq: 1,
  };
  return {
    key: `uid\n${listId}\nu${index}`,
    listId,
    item,
    done,
    due: dueState(due, !done, NOW),
    checkable: true,
    ...(held && {
      intent: { state: 'held', target: 'completed' } as unknown as RowModel['intent'],
    }),
  };
}

/** A list in a model. */
function list(id: string, order: number, rows: RowModel[], available = true): ListModel {
  const open = rows.filter((each) => !each.done);
  return {
    id,
    name: id,
    color: '#888',
    ring: '#888',
    scale: 1,
    order,
    status: 'ready',
    available,
    mask: 127,
    writable: true,
    can: { add: true, check: true, edit: true, delete: true },
    keeps: { date: true, time: true, notes: true },
    dated: true,
    rows,
    openCount: available ? open.length : 0,
    overdueCount: available ? open.filter((each) => each.due.overdue).length : 0,
    fresh: true,
  };
}

const date = (value: string) => parseDue(value);

/** Chores shows on calendar days; Shopping does not. */
const CHORES = list('todo.chores', 0, [
  row('todo.chores', 0, { due: date('2026-06-17T18:00:00Z') }),
  row('todo.chores', 1, { due: date('2026-06-17') }),
  row('todo.chores', 2, { due: date('2026-06-16') }),
  row('todo.chores', 3),
  row('todo.chores', 4, { due: date('2026-06-17T08:00:00Z'), done: true }),
  row('todo.chores', 5, { due: date('2026-06-18'), done: true, held: true }),
]);
const SHOPPING = list('todo.shopping', 1, [
  row('todo.shopping', 0, { due: date('2026-06-15') }),
  row('todo.shopping', 1, { due: date('2026-06-17') }),
]);
const MODEL: Model = { lists: [CHORES, SHOPPING], now: NOW };
const CONFIGS = [
  { entity: 'todo.chores', show_in_calendar: true },
  { entity: 'todo.shopping', show_in_calendar: false },
];

const titles = (todos: readonly DayTodo[] | undefined) =>
  (todos ?? []).map((todo) => todo.row.item.summary);

describe('which to-dos stand on calendar days', () => {
  const input = { model: MODEL, lists: CONFIGS, showCompleted: true, hidden: new Set<string>() };

  it('takes dated to-dos of the lists shown on days, on their day, date-only first', () => {
    const days = projectTodos(input);
    expect([...days.keys()].sort()).toEqual(['2026-06-16', '2026-06-17', '2026-06-18']);
    // Date-only before timed, timed by time; Shopping keeps off days, undated never stands on one.
    expect(titles(days.get('2026-06-17'))).toEqual([
      'todo.chores 1',
      'todo.chores 4',
      'todo.chores 0',
    ]);
    expect(days.get('2026-06-17')!.map((todo) => todo.minute)).toEqual([null, 480, 1080]);
  });

  it('keeps completed ones off while they are hidden, unless held in their window', () => {
    const days = projectTodos({ ...input, showCompleted: false });
    expect(titles(days.get('2026-06-17'))).toEqual(['todo.chores 1', 'todo.chores 0']);
    // A check-off in its cancel window stays where it was (spec decision 68).
    expect(titles(days.get('2026-06-18'))).toEqual(['todo.chores 5']);
  });

  it('leaves out a list the filter hides, and one that is unavailable', () => {
    expect(projectTodos({ ...input, hidden: new Set(['todo.chores']) }).size).toBe(0);
    const gone = { ...MODEL, lists: [{ ...CHORES, available: false }, SHOPPING] };
    expect(projectTodos({ ...input, model: gone }).size).toBe(0);
  });

  it('orders ties by list, then by the provider', () => {
    const a = list('todo.a', 0, [
      row('todo.a', 1, { due: date('2026-06-20') }),
      row('todo.a', 0, { due: date('2026-06-20') }),
    ]);
    const b = list('todo.b', 1, [row('todo.b', 0, { due: date('2026-06-20') })]);
    const days = projectTodos({
      model: { lists: [b, a].sort((x, y) => x.order - y.order), now: NOW },
      lists: [
        { entity: 'todo.a', show_in_calendar: true },
        { entity: 'todo.b', show_in_calendar: true },
      ],
      showCompleted: true,
      hidden: new Set(),
    });
    expect(titles(days.get('2026-06-20'))).toEqual(['todo.a 0', 'todo.a 1', 'todo.b 0']);
  });

  it('counts the overdue entry over every shown list, on days or not', () => {
    // Chores' June 16 and Shopping's June 15: Shopping is off days, and still counted.
    expect(overdueCount(input)).toBe(2);
    expect(overdueCount({ ...input, hidden: new Set(['todo.shopping']) })).toBe(1);
  });
});

/** A timed event on June 17. */
const timed = (summary: string, from: string): CalendarEventData => ({
  summary,
  start: { dateTime: `2026-06-17T${from}:00Z` },
  end: { dateTime: `2026-06-17T${from}:30Z` },
});
const allDay = (summary: string): CalendarEventData => ({
  summary,
  start: { date: '2026-06-17' },
  end: { date: '2026-06-18' },
});

/** A to-do on June 17: date-only, or at a time. */
const todo = (name: string, at?: string, order = 0, index = 0): DayTodo => {
  const each = row('todo.x', index, {
    due: at ? date(`2026-06-17T${at}:00Z`) : date('2026-06-17'),
  });
  return {
    row: { ...each, item: { ...each.item, summary: name } },
    list: { ...CHORES, order },
    minute: at ? Number(at.slice(0, 2)) * 60 + Number(at.slice(3)) : null,
  };
};

const names = (items: DayItem[], events: CalendarEventData[]) =>
  items.map((item) =>
    item.kind === 'event' ? events[item.index].summary : `○ ${item.todo.row.item.summary}`,
  );

describe('a day’s order beside its events', () => {
  const events = [allDay('Camp'), timed('Standup', '08:00'), timed('Dentist', '15:00')];
  const todos = [todo('Call', undefined), todo('Bins', '08:00'), todo('Plants', '12:00')];

  it('puts date-only to-dos after the all-day events and timed ones by time, events first on a tie', () => {
    expect(names(mergeDay(events, todos, '2026-06-17', false), events)).toEqual([
      'Camp',
      '○ Call',
      'Standup',
      '○ Bins',
      '○ Plants',
      'Dentist',
    ]);
  });

  it('reverses the primary direction only under latest_first', () => {
    // Grouping has already reversed the events; to-dos keep list and provider order on a tie.
    const reversed = [...events].reverse();
    const tied = [todo('Late A', '15:00', 0, 0), todo('Late B', '15:00', 0, 1)];
    expect(names(mergeDay(reversed, [...todos, ...tied], '2026-06-17', true), reversed)).toEqual([
      'Dentist',
      '○ Late A',
      '○ Late B',
      '○ Plants',
      'Standup',
      '○ Bins',
      'Camp',
      '○ Call',
    ]);
  });

  it('orders to-dos of one minute by their instant in either direction', () => {
    const second = (name: string, seconds: number, index: number): DayTodo => {
      const each = todo(name, '09:00', 0, index);
      const due = each.row.item.due as { kind: 'datetime'; at: number };
      return {
        ...each,
        row: {
          ...each.row,
          item: { ...each.row.item, due: { ...due, at: due.at + seconds * 1000 } },
        },
      };
    };
    const both = [second('At :10', 10, 0), second('At :50', 50, 1)];
    expect(names(mergeDay([], both, '2026-06-17', false), [])).toEqual(['○ At :10', '○ At :50']);
    expect(names(mergeDay([], both, '2026-06-17', true), [])).toEqual(['○ At :50', '○ At :10']);
  });

  it('reads an event that started on an earlier day as starting at the day’s first minute', () => {
    const carried: CalendarEventData = {
      summary: 'Night shift',
      start: { dateTime: '2026-06-16T22:00:00Z' },
      end: { dateTime: '2026-06-17T06:00:00Z' },
    };
    expect(
      names(mergeDay([carried], [todo('Early', '00:00')], '2026-06-17', false), [carried]),
    ).toEqual(['Night shift', '○ Early']);
  });

  it('never moves an event, over any mix and either direction', () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let round = 0; round < 300; round += 1) {
      const count = Math.floor(random() * 6);
      // Events in any order, as grouping's quirks may leave them.
      const day = Array.from({ length: count }, (_, at) =>
        random() < 0.2
          ? allDay(`E${at}`)
          : timed(`E${at}`, `${String(Math.floor(random() * 24)).padStart(2, '0')}:00`),
      );
      const items = Array.from({ length: Math.floor(random() * 6) }, (_, at) =>
        random() < 0.3
          ? todo(`T${at}`)
          : todo(`T${at}`, `${String(Math.floor(random() * 24)).padStart(2, '0')}:00`, 0, at),
      );
      for (const latest of [false, true]) {
        const merged = mergeDay(day, items, '2026-06-17', latest);
        expect(merged.flatMap((item) => (item.kind === 'event' ? [item.index] : []))).toEqual(
          day.map((_, at) => at),
        );
        expect(merged.filter((item) => item.kind === 'todo')).toHaveLength(items.length);
      }
    }
  });
});

describe('List’s and Columns’ days (backlog item 524)', () => {
  it('splits every to-do of a laned day into its lane, a list in no lane drawn nowhere', () => {
    const anna = Array.from({ length: 9 }, (_, at) => todo(`A${at}`, '09:00', 0, at));
    const ben = Array.from({ length: 5 }, (_, at) => todo(`B${at}`, '10:00', 1, at));
    const none = Array.from({ length: 4 }, (_, at) => todo(`N${at}`, '08:00', 2, at));
    const lane = (each: DayTodo) => {
      const name = each.row.item.summary;
      return name.startsWith('A') ? 'anna' : name.startsWith('B') ? 'ben' : null;
    };
    const split = splitByLane([...none, ...anna, ...ben], false, lane);
    expect([...split.keys()]).toEqual(['anna', 'ben']);
    expect(titles(split.get('anna'))).toEqual(anna.map((each) => each.row.item.summary));
    expect(titles(split.get('ben'))).toEqual(['B0', 'B1', 'B2', 'B3', 'B4']);
    expect(splitByLane(none, false, lane)).toEqual(new Map());
  });
});

describe('a wide month day', () => {
  const room = (capacity: number, taken: number[], hidden = 0, more = false): MonthDayRoom => ({
    capacity,
    taken: new Set(taken),
    hidden,
    more,
  });
  const todos = (count: number) => Array.from({ length: count }, (_, at) => todo(`T${at}`));

  it('takes only the tracks events leave free, never the "+N more" track', () => {
    expect(freeTracks(room(4, [0, 2]))).toEqual([1, 3]);
    expect(freeTracks(room(4, [0], 2, true))).toEqual([1, 2]);
    expect(freeTracks(room(0, []))).toEqual([]);
  });

  it('counts the rest on the day’s own "+N more" where events are hidden (board 11, Thursday)', () => {
    const plan = planMonthDay(room(4, [0, 1, 2], 2, true), todos(6), 0, false);
    expect(plan.lines).toEqual([]);
    expect(plan.onMore).toBe(6);
    expect(plan.keep).toBe(false);
  });

  it('asks its week for the last line where the tracks hold events exactly and none is hidden', () => {
    const plan = planMonthDay(room(4, [0, 1, 2, 3]), todos(1), 0, false);
    expect(plan).toMatchObject({ lines: [], onMore: 0, keep: true, unseen: 1, markOverdue: false });
    // Kept, that line is the day's "+N more", and it counts them with the event it took.
    expect(planMonthDay(room(4, [0, 1, 2], 1, true), todos(1), 0, false)).toMatchObject({
      lines: [],
      onMore: 1,
      keep: false,
    });
    // The overdue entry alone asks for nothing: it is the date-row mark's.
    expect(planMonthDay(room(4, [0, 1, 2, 3]), todos(0), 2, false)).toMatchObject({
      keep: false,
      markOverdue: true,
    });
  });

  it('gives a to-do set larger as many consecutive free tracks as it is tall (backlog item 680)', () => {
    // T1 is set at its linked calendar's scale, two lines tall, as an event of it is.
    const linesOf = (each: DayTodo) => (each.row.item.summary === 'T1' ? 2 : 1);
    // Track 3 is free alone: T1 takes 5 and 6 below it, and T2 does not climb back above T1.
    expect(planMonthDay(room(8, [0, 2, 4]), todos(3), 0, false, false, linesOf).lines).toEqual([
      expect.objectContaining({ track: 1, lines: 1 }),
      expect.objectContaining({ track: 5, lines: 2 }),
      expect.objectContaining({ track: 7, lines: 1 }),
    ]);
    // One track short: the last free track is "+N more", and T1 no longer fits above it.
    expect(planMonthDay(room(7, [0, 2, 4]), todos(3), 0, false, false, linesOf)).toMatchObject({
      lines: [{ track: 1, lines: 1 }],
      moreTrack: { track: 6, count: 2 },
    });
    // At the card's size every to-do holds one track, as before.
    expect(planMonthDay(room(8, [0, 2, 4]), todos(3), 0, false).lines).toEqual([
      expect.objectContaining({ track: 1, lines: 1 }),
      expect.objectContaining({ track: 3, lines: 1 }),
      expect.objectContaining({ track: 5, lines: 1 }),
    ]);
  });

  it('turns the last free track into "+N more" for what it cannot hold (a free track)', () => {
    const plan = planMonthDay(room(4, [0]), todos(6), 0, false);
    expect(plan.lines.map((line) => line.track)).toEqual([1, 2]);
    expect(plan.moreTrack).toEqual({ track: 3, count: 4 });
    // With one free track, that line alone.
    expect(planMonthDay(room(4, [0, 1, 2]), todos(2), 0, false)).toMatchObject({
      lines: [],
      moreTrack: { track: 3, count: 2 },
    });
  });

  it('draws the overdue entry on today’s first free track, else as the date-row mark’s part', () => {
    expect(planMonthDay(room(4, [0]), todos(1), 2, false)).toMatchObject({
      entryTrack: 1,
      lines: [{ track: 2 }],
      markOverdue: false,
    });
    // With the sidebar open, or no free track, it is the date-row mark; the to-dos then ask for a
    // "+N more".
    expect(planMonthDay(room(4, [0]), todos(1), 2, true)).toMatchObject({
      lines: [{ track: 1 }],
      markOverdue: true,
    });
    expect(planMonthDay(room(4, [0, 1, 2, 3]), todos(3), 2, false)).toMatchObject({
      keep: true,
      markOverdue: true,
    });
    // One free track, the entry and one to-do: the entry goes to the mark, and the to-do takes the
    // track rather than a "+1 more" (backlog item 648).
    const one = planMonthDay(room(4, [0, 1, 2]), todos(1), 2, false);
    expect(one).toMatchObject({ lines: [{ track: 3 }], markOverdue: true, onMore: 0 });
    expect(one.moreTrack).toBeUndefined();
  });

  it('shows no count at zero capacity, and keeps them in the name', () => {
    expect(planMonthDay(room(0, [], 3, false), todos(2), 1, false)).toMatchObject({
      lines: [],
      onMore: 0,
      keep: false,
      markOverdue: true,
      unseen: 2,
    });
  });

  it('counts every to-do once: drawn, on a "+N more", or in the name alone until kept', () => {
    for (let capacity = 0; capacity <= 5; capacity += 1) {
      for (let taken = 0; taken <= capacity; taken += 1) {
        for (const more of capacity >= 1 ? [false, true] : [false]) {
          for (let count = 0; count <= 7; count += 1) {
            const day = room(
              capacity,
              Array.from(
                { length: Math.min(taken, more ? capacity - 1 : capacity) },
                (_, at) => at,
              ),
              more ? 1 : capacity === 0 && taken > 0 ? 1 : 0,
              more,
            );
            const plan = planMonthDay(day, todos(count), 0, false);
            const counted =
              plan.lines.length + (plan.moreTrack?.count ?? 0) + plan.onMore + plan.unseen;
            expect(counted).toBe(count);
            // Counted in the name alone only at zero capacity, or until the week keeps a line.
            expect(plan.unseen === 0 || capacity === 0 || plan.keep).toBe(true);
            const free = freeTracks(day);
            const used = [...plan.lines.map((line) => line.track)];
            if (plan.moreTrack) used.push(plan.moreTrack.track);
            expect(used.every((track) => free.includes(track))).toBe(true);
            expect(new Set(used).size).toBe(used.length);
          }
        }
      }
    }
  });
});

describe('the days a layout draws', () => {
  interface Day {
    timestamp: number;
    events: CalendarEventData[];
    todos?: string;
  }
  const at = (day: number) => new Date(2026, 5, day).getTime();
  const made = (date: Date): Day => ({ timestamp: date.getTime(), events: [] });
  const empty: CalendarEventData = {
    summary: 'No events',
    start: { date: '2026-06-18' },
    end: { date: '2026-06-18' },
    _isEmptyDay: true,
  };
  const days: Day[] = [
    { timestamp: at(17), events: [timed('Standup', '08:00')] },
    { timestamp: at(18), events: [empty] },
    { timestamp: at(20), events: [timed('Swim', '09:00')] },
  ];
  const bounds = { first: new Date(2026, 5, 17), last: new Date(2026, 5, 23) };

  it('gives the days back as they were where no to-do lands', () => {
    expect(composeDays(days, new Map(), bounds, false, made)).toBe(days);
  });

  it('attaches to-dos, drops "No events" beside them, and never changes an event day', () => {
    const composed = composeDays(
      days,
      new Map([
        ['2026-06-17', 'a'],
        ['2026-06-18', 'b'],
      ]),
      bounds,
      false,
      made,
    );
    expect(composed.map((day) => [dayKey(new Date(day.timestamp)), day.todos])).toEqual([
      ['2026-06-17', 'a'],
      ['2026-06-18', 'b'],
      ['2026-06-20', undefined],
    ]);
    expect(composed[0].events).toBe(days[0].events);
    expect(composed[1].events).toEqual([]);
    expect(composed[2]).toBe(days[2]);
  });

  it('keeps a day’s "No events" where what it gains does not take its place', () => {
    const composed = composeDays(
      days,
      new Map([['2026-06-18', 'entry']]),
      bounds,
      false,
      made,
      (todos) => todos !== 'entry',
    );
    expect(composed[1].events).toBe(days[1].events);
    expect(composed[1].todos).toBe('entry');
  });

  it('adds a day of to-dos alone inside the bounds only, and none without bounds', () => {
    const attached = new Map([
      ['2026-06-19', 'c'],
      ['2026-06-24', 'out'],
      ['2026-06-10', 'out'],
    ]);
    expect(
      composeDays(days, attached, bounds, false, made).map((day) =>
        dayKey(new Date(day.timestamp)),
      ),
    ).toEqual(['2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20']);
    expect(composeDays(days, attached, null, false, made)).toHaveLength(3);
    // Latest first, the added day takes its place in that order.
    expect(
      composeDays([...days].reverse(), attached, bounds, true, made).map((day) =>
        dayKey(new Date(day.timestamp)),
      ),
    ).toEqual(['2026-06-20', '2026-06-19', '2026-06-18', '2026-06-17']);
  });
});

describe('a collapsed compact List’s budget', () => {
  interface Day {
    timestamp: number;
    events: CalendarEventData[];
    todos: DayTodo[];
  }
  const day = (date: number, events: CalendarEventData[], todos: DayTodo[] = []): Day => ({
    timestamp: new Date(2026, 5, date).getTime(),
    events,
    todos,
  });
  const empty = (date: number): Day =>
    day(date, [
      {
        summary: 'No events',
        start: { date: `2026-06-${date}` },
        end: { date: `2026-06-${date}` },
        _isEmptyDay: true,
      },
    ]);
  const cut = (each: Day, events: CalendarEventData[], todos: DayTodo[]): Day => ({
    ...each,
    events,
    todos,
  });
  const run = (days: Day[], budget: Parameters<typeof budgetDays>[1], latestFirst = false) =>
    budgetDays(days, budget, latestFirst, (each) => each.todos, cut).map(
      (each) =>
        `${new Date(each.timestamp).getDate()}: ${[
          ...each.events.map((event) => event.summary),
          ...titles(each.todos).map((title) => `○ ${title}`),
        ].join(', ')}`,
    );
  const DAYS = [
    day(17, [timed('Standup', '08:00'), timed('Dentist', '15:00')], [todo('Call', '09:00')]),
    empty(18),
    day(
      19,
      [{ ...timed('Swim', '09:00'), start: { dateTime: '2026-06-19T09:00:00Z' } }],
      [todo('Bins', '07:00'), todo('Plants', '12:00')],
    ),
    day(20, [], [todo('Bake', '10:00')]),
  ];

  it('counts to-do rows with events in the order drawn, and cuts the day it runs out in', () => {
    expect(run(DAYS, { events: 4, completeDays: false })).toEqual([
      '17: Standup, Dentist, ○ Call',
      '18: No events',
      '19: ○ Bins',
    ]);
    // Enough for everything: every day as it was, the empty one included.
    expect(run(DAYS, { events: 20, completeDays: false })).toEqual([
      '17: Standup, Dentist, ○ Call',
      '18: No events',
      '19: Swim, ○ Bins, ○ Plants',
      '20: ○ Bake',
    ]);
  });

  it('draws a started day whole under compact_events_complete_days', () => {
    expect(run(DAYS, { events: 4, completeDays: true })).toEqual([
      '17: Standup, Dentist, ○ Call',
      '18: No events',
      '19: Swim, ○ Bins, ○ Plants',
    ]);
    expect(run(DAYS, { events: 3, completeDays: true })).toEqual(['17: Standup, Dentist, ○ Call']);
  });

  it('counts a day of to-dos alone among compact_days_to_show, and an empty day not at all', () => {
    expect(run(DAYS, { days: 2, completeDays: false })).toEqual([
      '17: Standup, Dentist, ○ Call',
      '18: No events',
      '19: Swim, ○ Bins, ○ Plants',
    ]);
    expect(run(DAYS, { days: 3, events: 99, completeDays: false })).toHaveLength(4);
  });

  it('counts every to-do of a day, a day cut short drawing only the rows inside it', () => {
    const many = Array.from({ length: 10 }, (_, at) => todo(`T${at}`, '12:00', 0, at));
    // Ten rows fit: the day is whole.
    expect(
      budgetDays(
        [day(17, [], many)],
        { events: 10, completeDays: false },
        false,
        (each) => each.todos,
        cut,
      )[0].todos,
    ).toHaveLength(10);
    // Nine: the day is cut to them, the tenth behind the expand control and no "+N more" for it.
    const nine = budgetDays(
      [day(17, [], many)],
      { events: 9, completeDays: false },
      false,
      (each) => each.todos,
      cut,
    )[0];
    expect(titles(nine.todos)).toEqual(many.slice(0, 9).map((each) => each.row.item.summary));
  });

  it('counts in the order a latest-first list draws', () => {
    const reversed = [...DAYS]
      .reverse()
      .map((each) => ({ ...each, events: [...each.events].reverse() }));
    expect(run(reversed, { events: 3, completeDays: false }, true)).toEqual([
      '20: ○ Bake',
      '19: Swim, ○ Plants',
    ]);
  });
});
