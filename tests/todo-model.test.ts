/**
 * The To-dos view's destinations that read no clock (spec §3.6, §7.4 to §7.10): the board's row
 * bound, the list + adds to, the rail's counts, the Completed order, rows kept in place after a
 * press, and when Today and Scheduled are offered. The clock's half is in
 * `todo-destinations.dst.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import { type Due, NO_DUE, dueState, parseDue } from '../src/todos/due';
import {
  type Kept,
  type ListModel,
  type Model,
  NONE_KEPT,
  type RowModel,
  boardRows,
  completedRows,
  defaultList,
  offersDates,
  openRows,
  railCounts,
  scheduledRows,
  todayRows,
} from '../src/todos/model';
import type { TodoItem } from '../src/todos/store';

const NOW = Date.parse('2026-06-17T10:00:00Z');

/** A row: open unless `done`, with a completion time where one is given. */
function row(
  listId: string,
  index: number,
  {
    due = NO_DUE,
    done = false,
    completedAt,
  }: { due?: Due; done?: boolean; completedAt?: number } = {},
): RowModel {
  const item: TodoItem = {
    listId,
    uid: `u${index}`,
    identity: true,
    providerIndex: index,
    summary: `Item ${index}`,
    description: null,
    state: done ? 'completed' : 'open',
    noStatus: false,
    due,
    completedAt,
    seq: 1,
  };
  return {
    key: `uid\n${listId}\nu${index}`,
    listId,
    item,
    done,
    due: dueState(due, !done, NOW),
    checkable: true,
  };
}

/** A list of rows, available, fresh and able to add unless said otherwise. */
function list(id: string, rows: RowModel[], over: Partial<ListModel> = {}): ListModel {
  return {
    id,
    name: id,
    color: '#000',
    ring: '#000',
    scale: 1,
    order: 0,
    status: 'ready',
    available: true,
    mask: 0,
    writable: true,
    can: { add: true, check: true, edit: true, delete: true },
    keeps: { date: false, time: false, notes: false },
    dated: rows.some((each) => each.item.due.kind !== 'none'),
    rows,
    openCount: rows.filter((each) => !each.done).length,
    overdueCount: rows.filter((each) => each.due.overdue).length,
    fresh: true,
    ...over,
  };
}

const model = (...lists: ListModel[]): Model => ({ lists, now: NOW });
const indexes = (rows: readonly RowModel[]) => rows.map((each) => each.item.providerIndex);

describe('a board card', () => {
  it('draws six rows where that is all, else five and the rest as more', () => {
    const rows = (count: number) => Array.from({ length: count }, (_, at) => row('todo.a', at));
    expect(boardRows(rows(0))).toEqual({ rows: [], more: 0 });
    expect(indexes(boardRows(rows(6)).rows)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(boardRows(rows(6)).more).toBe(0);
    expect(indexes(boardRows(rows(7)).rows)).toEqual([0, 1, 2, 3, 4]);
    expect(boardRows(rows(7)).more).toBe(2);
  });
});

describe('the list + adds to', () => {
  const undated = list('todo.undated', [], { order: 0 });
  const dated = list('todo.dated', [], {
    order: 1,
    keeps: { date: true, time: false, notes: false },
  });
  const locked = list('todo.locked', [], {
    can: { add: false, check: false, edit: false, delete: false },
  });

  it('is the first list that adds, preferring one that keeps dates on Today and Scheduled', () => {
    expect(defaultList(model(undated, dated), 'all')?.id).toBe('todo.undated');
    expect(defaultList(model(undated, dated), 'completed')?.id).toBe('todo.undated');
    expect(defaultList(model(undated, dated), 'today')?.id).toBe('todo.dated');
    expect(defaultList(model(undated, dated), 'scheduled')?.id).toBe('todo.dated');
    expect(defaultList(model(locked, undated), 'today')?.id).toBe('todo.undated');
  });

  it('is a list’s own on its destination, else the first that adds, and none where none can', () => {
    expect(defaultList(model(undated, dated), 'list:todo.dated')?.id).toBe('todo.dated');
    expect(defaultList(model(undated, locked), 'list:todo.locked')?.id).toBe('todo.undated');
    expect(defaultList(model(locked), 'list:todo.locked')).toBeUndefined();
    expect(defaultList(model(locked), 'all')).toBeUndefined();
  });
});

describe('the rail’s counts', () => {
  it('counts open items in available lists only, done ones and unavailable lists aside', () => {
    const counts = railCounts(
      model(
        list('todo.a', [
          row('todo.a', 0, { due: parseDue('2026-06-15') }),
          row('todo.a', 1, { due: parseDue('2026-06-17') }),
          row('todo.a', 2, { due: parseDue('2026-06-17T09:00:00Z') }),
          row('todo.a', 3, { due: parseDue('2026-06-20') }),
          row('todo.a', 4),
          row('todo.a', 5, { due: parseDue('2026-06-16'), done: true }),
        ]),
        list('todo.gone', [row('todo.gone', 0, { due: parseDue('2026-06-01') })], {
          available: false,
        }),
      ),
    );
    expect(counts).toEqual({
      today: 3,
      overdue: true,
      overdueCount: 2,
      dueToday: 1,
      scheduled: 4,
      all: 5,
    });
  });
});

describe('Completed', () => {
  it('puts known completion times first, newest first, then the rest in provider order', () => {
    const chores = list('todo.a', [
      row('todo.a', 0, { done: true }),
      row('todo.a', 1, { done: true, completedAt: NOW - 3_600_000 }),
      row('todo.a', 2),
      row('todo.a', 3, { done: true, completedAt: NOW - 60_000 }),
      row('todo.a', 4, { done: true }),
    ]);
    expect(indexes(completedRows(chores, NONE_KEPT))).toEqual([3, 1, 0, 4]);
  });
});

describe('a row kept in place after a press', () => {
  const checked = row('todo.a', 1, { done: true });
  const reopened = row('todo.a', 2);
  const chores = list('todo.a', [row('todo.a', 0), checked, reopened]);
  const kept: Kept = new Map([
    [checked.key, { side: 'open' }],
    [reopened.key, { side: 'done' }],
  ]);

  it('stays where it was pressed, and is not shown twice', () => {
    expect(indexes(openRows(chores, kept))).toEqual([0, 1]);
    expect(indexes(completedRows(chores, kept))).toEqual([2]);
    expect(indexes(openRows(chores, NONE_KEPT))).toEqual([0, 2]);
    expect(indexes(completedRows(chores, NONE_KEPT))).toEqual([1]);
  });

  it('keeps an overdue row among the overdue ones once it is checked off', () => {
    const late = (index: number, day: string, done = false) =>
      row('todo.a', index, { due: parseDue(day), done });
    const rows = [
      late(0, '2026-06-10'),
      late(1, '2026-06-12'),
      late(2, '2026-06-14'),
      late(3, '2026-06-20'),
    ];
    const order = indexes(openRows(list('todo.a', rows), NONE_KEPT));
    expect(order).toEqual([0, 1, 2, 3]);
    // The oldest, checked: done, so no longer overdue, but kept where it was pressed, by its due
    // as it was then.
    const checkedRows = [late(0, '2026-06-10', true), ...rows.slice(1)];
    const held: Kept = new Map([[rows[0].key, { side: 'open', due: rows[0].due }]]);
    expect(indexes(openRows(list('todo.a', checkedRows), held))).toEqual(order);
  });

  it('keeps a reopened row where it was in Completed once its completion time is gone', () => {
    const rows = [
      row('todo.a', 0, { done: true, completedAt: NOW - 60_000 }),
      row('todo.a', 1, { done: true, completedAt: NOW - 3_600_000 }),
      row('todo.a', 2, { done: true, completedAt: NOW - 7_200_000 }),
      row('todo.a', 3, { done: true }),
    ];
    expect(indexes(completedRows(list('todo.a', rows), NONE_KEPT))).toEqual([0, 1, 2, 3]);
    // Row 1 reopened: its write landed, so the snapshot no longer has a completion time.
    const reopenedRows = [rows[0], row('todo.a', 1), ...rows.slice(2)];
    const held: Kept = new Map([[rows[1].key, { side: 'done', completedAt: NOW - 3_600_000 }]]);
    expect(indexes(completedRows(list('todo.a', reopenedRows), held))).toEqual([0, 1, 2, 3]);
  });

  it('keeps a checked row in its place in Today and Scheduled', () => {
    const rows = [
      row('todo.a', 0, { due: parseDue('2026-06-10') }),
      row('todo.a', 1, { due: parseDue('2026-06-12') }),
      row('todo.a', 2, { due: parseDue('2026-06-17') }),
      row('todo.a', 3, { due: parseDue('2026-06-20') }),
    ];
    const before = todayRows(model(list('todo.a', rows)), NONE_KEPT);
    expect([indexes(before.overdue), indexes(before.today)]).toEqual([[0, 1], [2]]);
    expect(indexes(scheduledRows(model(list('todo.a', rows)), NONE_KEPT))).toEqual([0, 1, 2, 3]);
    const checkedRows = [
      row('todo.a', 0, { due: parseDue('2026-06-10'), done: true }),
      ...rows.slice(1),
    ];
    const held: Kept = new Map([[rows[0].key, { side: 'open', due: rows[0].due }]]);
    const after = todayRows(model(list('todo.a', checkedRows)), held);
    expect([indexes(after.overdue), indexes(after.today)]).toEqual([[0, 1], [2]]);
    expect(indexes(scheduledRows(model(list('todo.a', checkedRows)), held))).toEqual([0, 1, 2, 3]);
  });
});

describe('Today and Scheduled', () => {
  it('are offered where a list holds or can hold a due, and while any list loads', () => {
    const plain = list('todo.a', [row('todo.a', 0)]);
    expect(offersDates(model(plain))).toBe(false);
    expect(offersDates(model(plain, list('todo.b', [], { status: 'loading', fresh: false })))).toBe(
      true,
    );
    expect(offersDates(model(plain, list('todo.b', [], { dated: true })))).toBe(true);
  });

  it('are not kept for a list that will not load, nor offered by one Home Assistant lacks', () => {
    const plain = list('todo.a', [row('todo.a', 0)]);
    // Neither ever becomes fresh: loading is a status, not the want of a snapshot.
    for (const status of ['notFound', 'failed', 'notSetUp', 'needsVersion'] as const) {
      expect(
        offersDates(model(plain, list('todo.b', [], { status, available: false, fresh: false }))),
        status,
      ).toBe(false);
    }
    // An unavailable list counts nowhere (spec §15.2), whatever its mask says it could hold.
    expect(
      offersDates(
        model(
          plain,
          list('todo.b', [], {
            status: 'unavailable',
            available: false,
            dated: true,
            fresh: false,
          }),
        ),
      ),
    ).toBe(false);
  });
});
