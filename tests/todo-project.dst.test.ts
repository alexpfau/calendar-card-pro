/**
 * The day model of to-dos on calendar days under real zones (spec §3.3, §4.1): a to-do's day and
 * minute are its local ones, the merge reads an event's local minute, and the days a layout gains
 * keep their keys across every clock change of the year, the Azores' spring day, which has no
 * 00:00, included.
 *
 * Runs under Berlin, Sydney, New York and the Azores (`vitest.config.mjs`). The oracle for a
 * local day and time is `Intl.DateTimeFormat` in the runner's zone, not the `Date` getters the
 * code is built from. No zone is uniquely required: reading a due's day or minute in UTC fails in
 * every one of them, since each is off UTC in January.
 */

import { describe, expect, it } from 'vitest';

import type { CalendarEventData } from '../src/config/types';
import { dueState, parseDue } from '../src/todos/due';
import type { ListModel, RowModel } from '../src/todos/model';
import { composeDays, dayKey, mergeDay, projectTodos } from '../src/todos/project';
import type { TodoItem } from '../src/todos/store';

const ZONE = process.env.TZ ?? 'UTC';
const NOW = Date.parse('2026-01-10T12:00:00Z');

/** A day and minute as the zone reads an instant. */
function local(at: number): { key: string; minute: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return {
    key: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function rows(dues: string[]): RowModel[] {
  return dues.map((value, index) => {
    const due = parseDue(value);
    const item: TodoItem = {
      listId: 'todo.chores',
      uid: `u${index}`,
      identity: true,
      providerIndex: index,
      summary: value,
      description: null,
      state: 'open',
      noStatus: false,
      due,
      seq: 1,
    };
    return {
      key: `u${index}`,
      listId: 'todo.chores',
      item,
      done: false,
      due: dueState(due, true, NOW),
      checkable: true,
    };
  });
}

function chores(dues: string[]): ListModel {
  return {
    id: 'todo.chores',
    name: 'Chores',
    color: '#888',
    ring: '#888',
    scale: 1,
    order: 0,
    status: 'ready',
    available: true,
    mask: 127,
    writable: true,
    can: { add: true, check: true, edit: true, delete: true },
    keeps: { date: true, time: true, notes: true },
    dated: true,
    rows: rows(dues),
    openCount: dues.length,
    overdueCount: 0,
    fresh: true,
  };
}

describe('to-dos on calendar days in a zone off UTC', () => {
  it('runs under a zone off UTC in January and with a clock change', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(0);
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it('puts a timed to-do on its local day at its local minute, a date-only one on its date', () => {
    const instants = [
      '2026-01-15T23:30:00Z',
      '2026-01-15T00:15:00Z',
      '2026-01-15T12:00:00+05:00',
      '2026-01-15T23:30:00',
    ];
    const days = projectTodos({
      model: { lists: [chores([...instants, '2026-01-15'])], now: NOW },
      lists: [{ entity: 'todo.chores', show_in_calendar: true }],
      showCompleted: true,
      hidden: new Set(),
    });
    const placed = [...days].flatMap(([key, todos]) =>
      todos.map((todo) => [todo.row.item.summary, key, todo.minute]),
    );
    const expected = instants.map((value) => {
      const at = parseDue(value);
      const { key, minute } = local((at as { at: number }).at);
      return [value, key, minute];
    });
    expect(placed).toEqual(
      expect.arrayContaining([...expected, ['2026-01-15', '2026-01-15', null]]),
    );
    expect(placed).toHaveLength(5);
  });

  it('merges by the event’s local minute', () => {
    // 09:00 local in every zone; the to-do at 08:00 local comes before it, at 10:00 after.
    const nine = new Date(2026, 0, 15, 9).toISOString();
    const event: CalendarEventData = {
      summary: 'Standup',
      start: { dateTime: nine },
      end: { dateTime: nine },
    };
    const [early, late] = projectTodos({
      model: {
        lists: [
          chores([new Date(2026, 0, 15, 8).toISOString(), new Date(2026, 0, 15, 10).toISOString()]),
        ],
        now: NOW,
      },
      lists: [{ entity: 'todo.chores', show_in_calendar: true }],
      showCompleted: true,
      hidden: new Set(),
    }).get('2026-01-15')!;
    const order = mergeDay([event], [early, late], '2026-01-15', false).map((item) =>
      item.kind === 'event' ? 'event' : item.todo.minute,
    );
    expect(order).toEqual([480, 'event', 600]);
  });

  it('merges by instant through the hour the autumn change repeats (backlog item 648)', () => {
    // The instant the clocks go back, found in the runner's own zone.
    const step = 15 * 60_000;
    let change = new Date(2026, 0, 1).getTime();
    while (new Date(change + step).getTimezoneOffset() <= new Date(change).getTimezoneOffset()) {
      change += step;
    }
    change += step;
    // An event from half an hour before it; a to-do a quarter after it, an earlier wall clock.
    const event: CalendarEventData = {
      summary: 'Night shift',
      start: { dateTime: new Date(change - 30 * 60_000).toISOString() },
      end: { dateTime: new Date(change + 60 * 60_000).toISOString() },
    };
    const due = new Date(change + step).toISOString();
    const key = local(change - 30 * 60_000).key;
    expect(local(change + step).key).toBe(key);
    expect(local(change + step).minute).toBeLessThan(local(change - 30 * 60_000).minute);
    const [todo] = projectTodos({
      model: { lists: [chores([due])], now: NOW },
      lists: [{ entity: 'todo.chores', show_in_calendar: true }],
      showCompleted: true,
      hidden: new Set(),
    }).get(key)!;
    const order = (latestFirst: boolean) =>
      mergeDay([event], [todo], key, latestFirst).map((item) => item.kind);
    expect([order(false), order(true)]).toEqual([
      ['event', 'todo'],
      ['todo', 'event'],
    ]);
  });

  it('adds every day of the year under its own key, the clock-change days included', () => {
    const attached = new Map<string, number>();
    for (let day = new Date(2026, 0, 1); day.getFullYear() === 2026;) {
      attached.set(dayKey(day), day.getTime());
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    }
    const composed = composeDays(
      [],
      attached,
      { first: new Date(2026, 0, 1), last: new Date(2026, 11, 31) },
      false,
      (date): { timestamp: number; events: CalendarEventData[]; todos?: number } => ({
        timestamp: date.getTime(),
        events: [],
      }),
    );
    expect(composed).toHaveLength(365);
    for (const day of composed) {
      // The key the day was made from is the day the zone reads its first moment on.
      expect(local(day.timestamp).key).toBe(dayKey(new Date(day.timestamp)));
      expect(day.todos).toBe(attached.get(dayKey(new Date(day.timestamp))));
    }
    expect(
      composed.every((day, at) => at === 0 || day.timestamp > composed[at - 1].timestamp),
    ).toBe(true);
  });
});
