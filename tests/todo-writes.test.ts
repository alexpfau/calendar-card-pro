/**
 * The writes beyond a check-off (spec §3.4, §3.5, §3.7, §14, §3.9) against the real store and
 * coordinator and a fake Home Assistant: one due key, only what changed, adds attributed one to
 * one, Remove Completed Items one call at a time with each candidate checked again, and what the
 * feature mask and the lock allow.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type FakeCall, fakeTodoHass, pushed } from './helpers/todo-fakes';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import { resolveTodos } from '../src/todos/config';
import { buildModel } from '../src/todos/model';
import {
  type AddOperation,
  type AddRequest,
  CONFIRM_TIMEOUT,
  SEND_TIMEOUT,
} from '../src/todos/ops';
import { reasonText } from '../src/todos/popover';
import { LINGER, createTodoStore } from '../src/todos/store';
import { TODO_STRINGS, type TodoStrings } from '../src/todos/strings';
import {
  type ClearProgress,
  addData,
  clearCompleted,
  deleteWrite,
  dueData,
  editWrite,
  localIso,
} from '../src/todos/writes';

/** The item a `call_service` names. */
const itemOf = (call: FakeCall) => (call.message.service_data as { item: string }).item;

const CHORES = 'todo.chores';
const Logger = { warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

const done = (uid: string, summary: string) => pushed(uid, summary, { status: 'completed' });

/** A card holding one delivered list. */
async function setup(items: unknown[], mask = 127) {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '2', attributes: { supported_features: mask } } },
  });
  const card = createTodoStore(Logger).consume(() => {});
  card.update(fake.hass, [CHORES]);
  await settle();
  fake.push(CHORES, items);
  return { fake, card, ops: card.ops! };
}

describe('the due', () => {
  it('goes as one key, never both, and clears through the one the list keeps', () => {
    expect(dueData({ kind: 'date', y: 2026, m: 12, d: 5 }, 127)).toEqual({
      data: { due_date: '2026-12-05' },
      bits: 16,
    });
    const at = new Date(2026, 11, 5, 18, 30).getTime();
    expect(dueData({ kind: 'datetime', at }, 127)).toEqual({
      data: { due_datetime: localIso(at) },
      bits: 32,
    });
    expect(dueData({ kind: 'none' }, 127)).toEqual({ data: { due_date: null }, bits: 16 });
    // A list keeping times alone (mask 103) clears through due_datetime.
    expect(dueData({ kind: 'none' }, 103)).toEqual({ data: { due_datetime: null }, bits: 32 });
  });

  it('writes a time with its offset', () => {
    expect(localIso(new Date(2026, 11, 5, 18, 30).getTime())).toMatch(
      /^2026-12-05T18:30:00[+-]\d{2}:\d{2}$/,
    );
  });
});

describe('an edit', () => {
  it('sends only what changed, and needs each field’s bit', async () => {
    const { fake, ops } = await setup([pushed('a', 'Water the plants')]);
    ops.start(editWrite(CHORES, 'a', { summary: 'Water the ferns', description: null }, 127));
    await settle();
    expect(fake.calls[0].message.service_data).toEqual({
      rename: 'Water the ferns',
      description: null,
      item: 'a',
    });
    expect(editWrite(CHORES, 'a', { due: { kind: 'none' } }, 127).bits).toBe(4 + 16);
  });

  it('is refused on a list without the field’s bit', async () => {
    const { ops } = await setup([pushed('a', 'Water the plants')], 1 + 4);
    const op = ops.start(editWrite(CHORES, 'a', { description: 'Twice' }, 5));
    expect([op.outcome, op.reason]).toEqual(['blocked', 'unsupported']);
  });

  it('removes one uid with one call', async () => {
    const { fake, ops } = await setup([pushed('a', 'Water the plants')]);
    ops.start(deleteWrite(CHORES, 'a'));
    await settle();
    expect(fake.calls[0].message).toMatchObject({
      service: 'remove_item',
      service_data: { item: 'a' },
    });
  });
});

/** What an add holds of the request its starter made. */
const starterOf = (add: AddOperation) => (add as unknown as { request: AddRequest }).request;

describe('an add', () => {
  it('sends its title and its fields', async () => {
    const { fake, ops } = await setup([]);
    const fields = addData({ kind: 'date', y: 2026, m: 11, d: 21 }, 'Both bins');
    ops.add({ listId: CHORES, title: 'Bins out', ...fields });
    await settle();
    expect(fake.calls[0].message).toMatchObject({
      service: 'add_item',
      service_data: { item: 'Bins out', due_date: '2026-11-21', description: 'Both bins' },
    });
    expect(fields.bits).toBe(1 + 16 + 64);
  });

  it('is confirmed once a later snapshot holds a new item of its title, either order', async () => {
    const { fake, ops } = await setup([pushed('a', 'Water the plants')]);
    const add = ops.add({ listId: CHORES, title: 'Bins out', bits: 1 });
    fake.push(CHORES, [pushed('a', 'Water the plants'), pushed('n1', 'bins out ')]);
    await settle();
    expect([add.outcome, add.uid, add.unresolved]).toEqual(['sending', 'n1', false]);
    fake.calls[0].resolve();
    await settle();
    expect(add.outcome).toBe('confirmed');
    expect(ops.unresolved(CHORES)).toBe(0);
  });

  it('gives two adds of one title one new uid each, the earlier send first', async () => {
    const { fake, ops } = await setup([]);
    const first = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    const second = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.push(CHORES, [pushed('m1', 'Milk')]);
    await settle();
    expect([first.uid, second.uid]).toEqual(['m1', undefined]);
    fake.push(CHORES, [pushed('m1', 'Milk'), pushed('m2', 'Milk')]);
    await settle();
    expect(second.uid).toBe('m2');
  });

  it('attributes nothing where more new items share its title than adds sent it', async () => {
    const { fake, ops } = await setup([]);
    const add = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.push(CHORES, [pushed('m1', 'Milk'), pushed('m2', 'Milk')]);
    await settle();
    expect([add.uid, add.unresolved]).toEqual([undefined, true]);
  });

  it('gives no add an item that was on the list when it was sent, leaving an ambiguity unresolved', async () => {
    const { fake, ops } = await setup([]);
    const first = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.push(CHORES, [pushed('m1', 'Milk'), pushed('m2', 'Milk')]);
    await settle();
    expect(first.uid).toBeUndefined();
    // Both items were on the list when the second add was sent, so neither can be its.
    const second = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.push(CHORES, [pushed('m1', 'Milk'), pushed('m2', 'Milk')]);
    await settle();
    expect([first.uid, second.uid]).toEqual([undefined, undefined]);
    expect(ops.unresolved(CHORES)).toBe(2);
    // A third lands: it may be either add's, so neither takes it.
    fake.push(CHORES, [pushed('m1', 'Milk'), pushed('m2', 'Milk'), pushed('m3', 'Milk')]);
    await settle();
    expect([first.uid, second.uid]).toEqual([undefined, undefined]);
  });

  it('takes the one new item as a fallback while it is the list’s one unmatched add', async () => {
    const { fake, ops } = await setup([]);
    const add = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.push(CHORES, [pushed('x', 'Milk, oat')]);
    await settle();
    expect([add.uid, add.fallback]).toEqual(['x', true]);
  });

  it('stays unresolved once the fallback attributes it, until an item of its title lands', async () => {
    const { fake, ops } = await setup([]);
    const add = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    fake.calls[0].resolve();
    await settle();
    fake.push(CHORES, [pushed('x', 'Paper towels')]);
    await settle();
    // Shown as the add's, so the pending row goes; but its own may still land.
    expect([add.outcome, add.uid, add.fallback, add.unresolved]).toEqual([
      'confirmed',
      'x',
      true,
      true,
    ]);
    expect(ops.unresolved(CHORES)).toBe(1);
    // Another unrelated item: the fallback never moves what it showed.
    fake.push(CHORES, [pushed('x', 'Paper towels'), pushed('y', 'Soap')]);
    await settle();
    expect([add.uid, add.fallback, ops.unresolved(CHORES)]).toEqual(['x', true, 1]);
    // A later add takes a lone new item by the fallback as before.
    const second = ops.add({ listId: CHORES, title: 'Eggs', bits: 1 });
    fake.push(CHORES, [pushed('x', 'Paper towels'), pushed('y', 'Soap'), pushed('z', 'Eggs!')]);
    await settle();
    expect([second.uid, second.fallback]).toEqual(['z', true]);
    // Its own title lands: resolved.
    fake.push(CHORES, [
      pushed('x', 'Paper towels'),
      pushed('y', 'Soap'),
      pushed('z', 'Eggs!'),
      pushed('m', 'Milk'),
    ]);
    await settle();
    expect([add.uid, add.fallback, add.unresolved]).toEqual(['m', false, false]);
    expect(ops.unresolved(CHORES)).toBe(1);
  });

  it('is resolved by its title on the item the fallback showed, once that item reads so', async () => {
    const { fake, ops } = await setup([]);
    const add = ops.add({ listId: CHORES, title: 'Task', bits: 1 });
    fake.calls[0].resolve();
    await settle();
    fake.push(CHORES, [pushed('x', 'Task!')]);
    await settle();
    expect([add.uid, add.fallback, add.unresolved]).toEqual(['x', true, true]);
    fake.push(CHORES, [pushed('x', 'Task')]);
    await settle();
    expect([add.uid, add.fallback, add.unresolved]).toEqual(['x', false, false]);
  });

  it('lets go of its starter once it shows an item or is refused, never while it may show one', async () => {
    const { fake, ops } = await setup([]);
    const told = { onChange: () => {}, gate: () => null };
    const shown = ops.add({ listId: CHORES, title: 'Milk', bits: 1, ...told });
    fake.calls[0].resolve();
    await settle();
    fake.push(CHORES, [pushed('x', 'Paper towels')]);
    await settle();
    // Kept unresolved, it holds nothing of the surface that made it.
    expect([shown.unresolved, starterOf(shown).onChange, starterOf(shown).gate]).toEqual([
      true,
      undefined,
      undefined,
    ]);
    const refused = ops.add({ listId: CHORES, title: 'Eggs', bits: 1, ...told });
    fake.calls[1].reject({ code: 'invalid', message: 'No' });
    await settle();
    expect(starterOf(refused).onChange).toBeUndefined();
    // Not confirmed, it may still show its item, and its starter is told then.
    const lost = ops.add({ listId: CHORES, title: 'Bread', bits: 1, ...told });
    fake.calls[2].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect([lost.outcome, starterOf(lost).onChange]).toEqual(['unconfirmed', told.onChange]);
  });

  it('is attributed only by a snapshot shown after it went to Home Assistant', async () => {
    const { fake, ops } = await setup([]);
    let shown = false;
    // Its starter, told it is sending, shows a snapshot before the call goes.
    const add = ops.add({
      listId: CHORES,
      title: 'Task',
      bits: 1,
      onChange: (each) => {
        if (each.outcome !== 'sending' || shown) return;
        shown = true;
        fake.push(CHORES, [pushed('old', 'Task')]);
      },
    });
    expect([shown, fake.calls.length]).toEqual([true, 1]);
    expect([add.uid, add.unresolved]).toEqual([undefined, true]);
    fake.push(CHORES, [pushed('old', 'Task'), pushed('t1', 'Task')]);
    await settle();
    expect([add.uid, add.unresolved]).toEqual(['t1', false]);
  });

  it('is resolved by a refusal after its wait ended, and never by a lost connection', async () => {
    const { fake, ops } = await setup([]);
    const lostWhileSending = ops.add({ listId: CHORES, title: 'Milk', bits: 1 });
    const LOST = { type: 'result', success: false, error: { code: 3, message: 'Connection lost' } };
    fake.calls[0].reject(LOST);
    await settle();
    expect([lostWhileSending.outcome, lostWhileSending.unresolved]).toEqual(['unknown', true]);
    const refused = ops.add({ listId: CHORES, title: 'Eggs', bits: 1 });
    const lost = ops.add({ listId: CHORES, title: 'Bread', bits: 1 });
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect([refused.outcome, lost.outcome, ops.unresolved(CHORES)]).toEqual([
      'unknown',
      'unknown',
      3,
    ]);
    fake.calls[1].reject({ code: 'invalid', message: 'No' });
    fake.calls[2].reject(LOST);
    await settle();
    // What it showed stays; it no longer holds a move off.
    expect([refused.outcome, refused.unresolved, lost.unresolved]).toEqual([
      'unknown',
      false,
      true,
    ]);
    expect(ops.unresolved(CHORES)).toBe(2);
  });

  it('tells its starter nothing more once no card on its connection shows its list', async () => {
    const { fake, card, ops } = await setup([]);
    const onChange = vi.fn();
    const add = ops.add({ listId: CHORES, title: 'Bread', bits: 1, onChange });
    fake.calls[0].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    // Not confirmed, it may still show its item, and its starter is told then.
    expect(starterOf(add).onChange).toBe(onChange);
    card.update(fake.hass, []);
    await vi.advanceTimersByTimeAsync(LINGER - 1);
    expect(starterOf(add).onChange).toBe(onChange);
    await vi.advanceTimersByTimeAsync(1);
    expect([add.unresolved, starterOf(add).onChange]).toEqual([true, undefined]);
  });

  it('stays unresolved after its deadline, and until a snapshot attributes it', async () => {
    const { fake, ops } = await setup([]);
    const changes: AddOperation['outcome'][] = [];
    const add = ops.add({
      listId: CHORES,
      title: 'Bins out',
      bits: 1,
      onChange: (each) => changes.push(each.outcome),
    });
    fake.calls[0].resolve();
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect([add.outcome, add.unresolved, ops.unresolved(CHORES)]).toEqual(['unconfirmed', true, 1]);
    fake.push(CHORES, [pushed('n', 'Bins out')]);
    await settle();
    expect([add.unresolved, ops.unresolved(CHORES)]).toEqual([false, 0]);
    expect(changes).toEqual(['sending', 'acknowledged', 'unconfirmed', 'unconfirmed']);
  });

  it('frees the uid a refused add was given, for the add whose item it was (backlog item 647)', async () => {
    const { fake, ops } = await setup([]);
    const first = ops.add({ listId: CHORES, title: 'Water', bits: 1 });
    const second = ops.add({ listId: CHORES, title: 'Water', bits: 1 });
    await settle();
    // The second lands and is shown before either answer: send order gives it to the first.
    fake.push(CHORES, [pushed('n', 'Water')]);
    await settle();
    expect(first.uid).toBe('n');
    fake.calls[0].reject({ code: 'invalid', message: 'Locked' });
    await settle();
    expect([first.outcome, first.uid, second.uid]).toEqual(['rejected', undefined, 'n']);
    fake.calls[1].resolve();
    await settle();
    expect([second.outcome, ops.unresolved(CHORES)]).toEqual(['confirmed', 0]);
  });

  it('frees the uid of an add refused after its wait ended, for the add whose item it was (backlog item 647)', async () => {
    const { fake, ops } = await setup([]);
    const first = ops.add({ listId: CHORES, title: 'Water', bits: 1 });
    const second = ops.add({ listId: CHORES, title: 'Water', bits: 1 });
    await settle();
    // The second lands and is shown first, and is acknowledged; the first has no answer in time.
    fake.push(CHORES, [pushed('n', 'Water')]);
    await settle();
    fake.calls[1].resolve();
    await settle();
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT);
    expect([first.outcome, first.uid, second.uid]).toEqual(['unknown', 'n', undefined]);
    fake.calls[0].reject({ code: 'invalid', message: 'Locked' });
    await settle();
    expect([first.uid, second.uid, ops.unresolved(CHORES)]).toEqual([undefined, 'n', 0]);
    // Nothing is sent again.
    expect(fake.calls).toHaveLength(2);
  });

  it('ends an add waiting for a reconnect once its list leaves Home Assistant (backlog item 648)', async () => {
    const { fake, card, ops } = await setup([]);
    fake.emit('disconnected');
    fake.emit('ready');
    const add = ops.add({ listId: CHORES, title: 'Bins out', bits: 1 });
    await settle();
    expect(add.outcome).toBe('waiting');
    card.update({ ...fake.hass, states: {} } as typeof fake.hass, [CHORES]);
    await settle();
    expect([add.outcome, add.reason, fake.calls]).toEqual(['blocked', 'unavailable', []]);
  });

  it('is resolved by a refusal, which says why', async () => {
    const { fake, ops } = await setup([]);
    const add = ops.add({ listId: CHORES, title: 'Bins out', bits: 1 });
    fake.calls[0].reject({ code: 'invalid', message: 'No such list' });
    await settle();
    expect([add.outcome, add.reason, ops.unresolved(CHORES)]).toEqual([
      'rejected',
      'No such list',
      0,
    ]);
  });
});

describe('Remove Completed Items', () => {
  const ITEMS = [done('a', 'Wash up'), done('b', 'Sweep'), pushed('c', 'Dust'), done('d', 'Mop')];

  it('removes the frozen set one call at a time, never one completed after opening', async () => {
    const { fake, card, ops } = await setup(ITEMS);
    const progress: ClearProgress[] = [];
    const run = clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a', 'b'],
      () => null,
      (state) => progress.push(state),
    );
    await settle();
    expect(fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'a' }]);
    fake.calls[0].resolve();
    await settle();
    expect(fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'a' },
      { item: 'b' },
    ]);
    fake.calls[1].resolve();
    fake.push(CHORES, [pushed('c', 'Dust'), done('d', 'Mop')]);
    const end = await run;
    expect([end.done, end.total, end.running]).toEqual([2, 2, false]);
    expect(progress[0]).toMatchObject({ done: 0, total: 2, running: true });
  });

  it('leaves out an item reopened or reserved since, and checks each again before its call', async () => {
    const { fake, card, ops } = await setup(ITEMS);
    // Another write holds b: it is left out, and that write is never busy with the run.
    ops.start(editWrite(CHORES, 'b', { summary: 'Sweep the hall' }, 127));
    const run = clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a', 'b', 'd'],
      () => null,
      () => {},
    );
    await settle();
    // d is reopened elsewhere before its turn.
    fake.push(CHORES, [done('a', 'Wash up'), done('b', 'Sweep'), pushed('d', 'Mop')]);
    await settle();
    fake.calls.find((call) => itemOf(call) === 'a')!.resolve();
    const end = await run;
    expect(end.total).toBe(2);
    expect(end.skipped).toEqual(['d']);
    expect(fake.calls.map(itemOf)).toEqual(['b', 'a']);
  });

  it('rejects a competing write on an item it holds', async () => {
    const { card, ops } = await setup(ITEMS);
    void clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a', 'b'],
      () => null,
      () => {},
    );
    expect(ops.start(editWrite(CHORES, 'b', { summary: 'Sweep the hall' }, 127)).outcome).toBe(
      'busy',
    );
    expect(
      card.checkoffs!.press({ listId: CHORES, uid: 'b', current: 'completed', cardId: 'card' }),
    ).toBe('busy');
  });

  it('records a refusal and goes on, and stops on a call with no answer', async () => {
    const { fake, card, ops } = await setup(ITEMS);
    const run = clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a', 'b', 'd'],
      () => null,
      () => {},
    );
    await settle();
    fake.calls[0].reject({ message: 'Locked' });
    await settle();
    await vi.advanceTimersByTimeAsync(15_000);
    const end = await run;
    expect(end.failed).toEqual([{ uid: 'a', reason: 'Locked' }]);
    expect(end.unknown).toBe('b');
    expect(fake.calls).toHaveLength(2);
  });

  it('records a removal Home Assistant took that no snapshot showed, after the run (backlog item 584)', async () => {
    const { fake, card, ops } = await setup(ITEMS);
    const progress: ClearProgress[] = [];
    const run = clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a', 'b'],
      () => null,
      (state) => progress.push(state),
    );
    await settle();
    fake.calls[0].resolve();
    await settle();
    fake.calls[1].resolve();
    const end = await run;
    // Both taken, neither shown gone yet: the run is over, its removals still to be confirmed.
    expect(end).toMatchObject({ done: 0, running: false, unconfirmed: [] });
    fake.push(CHORES, [done('b', 'Sweep'), pushed('c', 'Dust'), done('d', 'Mop')]);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT);
    expect(progress[progress.length - 1]).toMatchObject({ done: 1, total: 2, unconfirmed: ['b'] });
  });

  it('keeps an item busy past the run while its delete awaits confirmation (backlog item 645)', async () => {
    const { fake, card, ops } = await setup(ITEMS);
    const run = clearCompleted(
      ops,
      () => card.list(CHORES)!.items,
      CHORES,
      ['a'],
      () => null,
      () => {},
    );
    await settle();
    fake.calls[0].resolve();
    await run;
    // Acknowledged, not yet shown gone: no other write may start on it.
    expect(ops.busy(CHORES, 'a')).toBe(true);
    expect(ops.start(editWrite(CHORES, 'a', { summary: 'Wash up now' }, 127)).outcome).toBe('busy');
    fake.push(CHORES, [done('b', 'Sweep'), pushed('c', 'Dust'), done('d', 'Mop')]);
    await settle();
    expect(ops.busy(CHORES, 'a')).toBe(false);
  });
});

describe('what a refusal says (backlog item 584)', () => {
  it('names every reason the card gives in words of the card’s language, and passes Home Assistant’s message on', () => {
    const words: Record<string, keyof TodoStrings> = {
      connection: 'reasonConnection',
      offline: 'reasonConnection',
      lease: 'reasonLoading',
      busy: 'reasonBusy',
      claim: 'reasonBusy',
      edited: 'reasonEditing',
      unconfigured: 'reasonNotOnCard',
      unavailable: 'unavailable',
      unsupported: 'readOnly',
      locked: 'readOnly',
      missing: 'itemGone',
      // Never said as a refusal, so nothing in particular; a to-do titled with another's ID, too
      // rare for words of its own; and an error code without a message.
      ambiguous: 'reasonUnknown',
      timeout: 'reasonUnknown',
      canceled: 'reasonUnknown',
      service_validation_error: 'reasonUnknown',
    };
    for (const language of ['en', 'de']) {
      const strings = TODO_STRINGS[language];
      for (const [reason, key] of Object.entries(words)) {
        expect(reasonText(reason, strings), `${language} ${reason}`).toBe(strings[key]);
      }
      expect(reasonText('version', strings)).toBe(
        strings.needsVersion.replace('{version}', '2024.1'),
      );
      expect(reasonText(undefined, strings)).toBe(strings.reasonUnknown);
      expect(reasonText('Item not found', strings)).toBe('Item not found');
    }
    expect(reasonText('lease', TODO_STRINGS.de)).not.toBe(reasonText('lease', TODO_STRINGS.en));
  });
});

describe('what a list allows (spec §14, §3.9)', () => {
  const ROWS: Array<[number, string]> = [
    [0, 'nothing'],
    [1, 'add'],
    [15, 'add check edit delete'],
    [71, 'add check edit delete'],
    [92, 'check edit'],
    [95, 'add check edit delete'],
    [103, 'add check edit delete'],
    [119, 'add check edit delete'],
    [127, 'add check edit delete'],
  ];

  it.each(ROWS)(
    'mask %i allows %s, and the lock narrows edit and delete only',
    async (mask, allowed) => {
      const fake = fakeTodoHass({
        lists: { [CHORES]: { state: '1', attributes: { supported_features: mask } } },
      });
      const card = createTodoStore(Logger).consume(() => {});
      card.update(fake.hass, [CHORES]);
      const model = (todos: unknown) =>
        buildModel({
          lists: [{ entity: CHORES, show_in_calendar: true }],
          todos: resolveTodos(todos),
          consumer: card,
          hass: fake.hass,
          now: Date.now(),
          calendarColors: [],
        }).lists[0].can;
      const words = (can: Record<string, boolean>) =>
        Object.entries(can)
          .filter(([, on]) => on)
          .map(([name]) => name)
          .join(' ') || 'nothing';
      expect(words(model(undefined))).toBe(allowed);
      const locked = model({ allow_edit: false, allow_delete: false });
      expect(words(locked)).toBe(
        allowed
          .split(' ')
          .filter((word) => word !== 'edit' && word !== 'delete')
          .join(' ') || 'nothing',
      );
    },
  );

  it('sends nothing a list stopped allowing while the write waited, and says why', async () => {
    const { fake, card } = await setup([pushed('a', 'Water the plants')], 1 + 4);
    const settled = vi.fn();
    expect(
      card.checkoffs!.press({ listId: CHORES, uid: 'a', current: 'open', cardId: 'c', settled }),
    ).toBe('held');
    fake.hass.states[CHORES] = {
      ...fake.hass.states[CHORES],
      attributes: { ...fake.hass.states[CHORES].attributes, supported_features: 1 },
    };
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(fake.calls).toEqual([]);
    expect(settled).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'failed', reason: 'unsupported' }),
    );
  });

  it('allows nothing to write below Home Assistant 2024.1, or with no version', () => {
    for (const version of ['2023.12.4', 'next']) {
      const fake = fakeTodoHass({ lists: { [CHORES]: '1' }, version });
      const card = createTodoStore(Logger).consume(() => {});
      card.update(fake.hass, [CHORES]);
      const can = buildModel({
        lists: [{ entity: CHORES, show_in_calendar: true }],
        todos: resolveTodos(undefined),
        consumer: card,
        hass: fake.hass,
        now: Date.now(),
        calendarColors: [],
      }).lists[0].can;
      expect(can).toEqual({ add: false, check: false, edit: false, delete: false });
    }
  });
});
