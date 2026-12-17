/**
 * Drag and drop in the sidebar (backlog item 551): in Lists mode an undated open row reorders
 * among the undated rows its list's block draws, shown at once while the sidebar holds still, and
 * a row drops onto another list's block to move there; the keyboard's grab works there as in the
 * To-dos view (`todo-drag.test.ts`), a placeholder keeping its slot; a drag never works from an
 * order the held sidebar no longer shares with its list; Today mode drags nothing; and a drag
 * started in the sidebar never reaches the calendar's gestures. A real card with the real
 * `todos.js`, a fake Home Assistant recording every `todo/item/move`.
 */

import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  type Card,
  ERRANDS,
  type Home,
  LIST_CARD,
  MILK,
  SHOPPING,
  adds,
  home,
  key,
  mount,
  removes,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { deliverWidth, settle } from './helpers/zero-impact';
import { DAY_PANEL_TAG, type DayPanelParams } from '../src/rendering/day-panel';
import { TODO_GRACE_MS, modality } from '../src/todos/checkoff';
import { HOLD_MS } from '../src/todos/drag';
import { HOLD_IDLE_MS } from '../src/todos/sidebar';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const frames = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };
beforeEach(() => {
  // A frame on the fake clock: happy-dom's runs on the real one, whenever Node gets to it.
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
});
afterEach(() => {
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
  modality.keyboard = false;
});

/** Chores: an undated one, a dated one, two more undated, then a completed one. */
const DUST = pushed('u1', 'Dust');
const BINS = pushed('t1', 'Bins out', { due: '2026-11-22' });
const VACUUM = pushed('u2', 'Vacuum');
const LAUNDRY = pushed('u3', 'Laundry');
const WINDOWS = pushed('c1', 'Clean the windows', { status: 'completed' });
const CHORES_NOW = [DUST, BINS, VACUUM, WINDOWS, LAUNDRY];
/** Inbox, which adds and deletes to-dos and has no bit 8. */
const INBOX_NOW = [pushed('i1', 'Post the letter'), pushed('i2', 'Call the plumber')];

/**
 * A card with its sidebar open in Lists mode, measured tall enough for every row, every popover
 * it asks for recorded.
 *
 * @returns The card, its Home Assistant, the popovers asked for, and a way to draw
 */
async function sidebar() {
  const at = home();
  const card = await mount(LIST_CARD, at, CHORES_NOW, INBOX_NOW);
  const dialogs: Array<{ dialogTag: string; dialogParams: unknown }> = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as CustomEvent).detail as (typeof dialogs)[number]),
  );
  await measure(card);
  return { at, card, dialogs, draw: () => settle([card]) };
}

/** Hands the sidebar's observer its sizes, as a browser would lay it out, and lets it commit. */
async function measure(card: Card, height = 1000): Promise<void> {
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of card.shadowRoot!.querySelectorAll(selector)) {
      deliverWidth(element, inline, block);
    }
  };
  tell('.todo-sb', 320, height + 100);
  tell('.todo-sb-scroll', 304, height);
  tell('[data-measure="head"]', 304, 45);
  tell('[data-measure="row"]', 304, 44);
  tell('[data-measure="row2"]', 304, 60);
  tell('[data-measure="status"]', 304, 44);
  tell('[data-measure="more"]', 304, 28);
  tell('[data-measure="room"]', 200, 20);
  tell('.todo-sb-due', 50, 18);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
}

/** What a list's block draws, in the order shown, by uid, a placeholder as `(gone uid)`. */
function drawn(card: Card, listId: string): string[] {
  return [
    ...card.shadowRoot!.querySelectorAll<HTMLElement>(
      `.todo-sb [data-block-key="list:${listId}"] .todo-rows > *`,
    ),
  ]
    .map((row, index) => ({ row, at: row.style.order === '' ? index : Number(row.style.order) }))
    .sort((a, b) => a.at - b.at)
    .map(({ row }) =>
      row.dataset.key
        ? row.dataset.key.split('\n')[2]
        : `(gone ${row.dataset.slot!.split('\n')[2]})`,
    );
}

/** A row's details button in the sidebar. */
const body = (card: Card, listId: string, uid: string) =>
  $(card, `.todo-sb [data-key="${CSS.escape(key(listId, uid))}"] > .todo-body`)!;

/** A list's block in the sidebar. */
const block = (card: Card, listId: string) =>
  $(card, `.todo-sb [data-block-key="list:${listId}"]`)!;

/** A list's block's count, as its header shows it. */
const count = (card: Card, listId: string) =>
  text($(card, `.todo-sb [data-block-key="list:${listId}"] .todo-count`));

/** Presses a key on an element, as the keyboard does. */
const press = (element: Element, keyName: string, init: KeyboardEventInit = {}) => {
  const ev = new KeyboardEvent('keydown', {
    key: keyName,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  element.dispatchEvent(ev);
  return ev;
};

/** The moves the fake received. */
const moves = (at: Home) => at.fake.calls.filter((call) => call.message.type === 'todo/item/move');

/** The layouts faked for the pointer, undone after each test. */
const spies: MockInstance[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

/**
 * Lays the sidebar out for the pointer, which happy-dom does not: each row of a block 44 px below
 * the one before it, the block's rows as tall as they are, and its scroller where a test puts it.
 *
 * @param card - The card
 * @param under - What the pointer is over, by height; null over nothing that takes a drop
 * @param scroller - Where the sidebar's scroller starts and ends, by height
 */
function layOut(
  card: Card,
  under: (y: number) => Element | null = () => null,
  scroller: readonly [number, number] = [0, 600],
) {
  const root = card.shadowRoot!;
  const rect = (top: number, height: number) =>
    ({
      top,
      bottom: top + height,
      left: 0,
      right: 300,
      width: 300,
      height,
      x: 0,
      y: top,
    }) as DOMRect;
  const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect');
  spies.push(spy);
  spy.mockImplementation(function (this: Element) {
    const rows = this.closest('.todo-rows');
    if (rows === this) return rect(0, 44 * rows.children.length);
    if (rows && this.parentElement === rows) {
      return rect(44 * [...rows.children].indexOf(this), 44);
    }
    return this.matches('.todo-sb-scroll')
      ? rect(scroller[0], scroller[1] - scroller[0])
      : rect(0, 600);
  });
  Object.assign(root, { elementFromPoint: (_x: number, y: number) => under(y) ?? root.host });
}

const init = (type: 'mouse' | 'touch' = 'mouse') => ({
  pointerId: 3,
  pointerType: type,
  isPrimary: true,
  button: 0,
  bubbles: true,
  composed: true,
});

/**
 * A pointer's press, travel and release on a row's button, which holds the pointer once the row
 * lifts, then the click its release makes.
 */
async function pointer(
  card: Card,
  from: Element,
  to: { x: number; y: number },
  type: 'mouse' | 'touch' = 'mouse',
) {
  from.dispatchEvent(new PointerEvent('pointerdown', { ...init(type), clientX: 10, clientY: 22 }));
  if (type === 'touch') await vi.advanceTimersByTimeAsync(HOLD_MS);
  for (const step of [0.25, 0.5, 1]) {
    from.dispatchEvent(
      new PointerEvent('pointermove', {
        ...init(type),
        clientX: 10 + (to.x - 10) * step,
        clientY: 22 + (to.y - 22) * step,
      }),
    );
  }
  from.dispatchEvent(
    new PointerEvent('pointerup', { ...init(type), clientX: to.x, clientY: to.y }),
  );
  from.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  await settle([card]);
}

describe('the sidebar’s rows, dragged', () => {
  it('names Alt+Arrow on the undated rows of a list with bit 8 in Lists mode, and on no other', async () => {
    const { card, draw } = await sidebar();
    const keyed = () =>
      [...card.shadowRoot!.querySelectorAll('.todo-sb .todo-rows > [data-key] > .todo-body')]
        .filter((each) => each.hasAttribute('aria-keyshortcuts'))
        .map((each) => text(each.querySelector('.todo-title')));
    // Bins out has a date, Milk is Shopping's only row, and Inbox has no bit 8.
    expect(keyed()).toEqual(['Dust', 'Vacuum', 'Laundry']);
    expect($(card, `.todo-sb [data-block-key="list:${CHORES}"] .todo-rows`)?.dataset.group).toBe(
      `list:${CHORES}`,
    );
    $(card, '.todo-sb-segment[data-mode="today"]')!.click();
    await draw();
    expect(keyed()).toEqual([]);
    expect($(card, '.todo-sb .todo-rows[data-group]')).toBeNull();
  });

  it('reorders by pointer, shown at once while the sidebar holds still, and kept once confirmed', async () => {
    const { at, card, dialogs, draw } = await sidebar();
    layOut(card);
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    // Laundry, the fourth row, dropped above Dust, the second.
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u3' },
    ]);
    // Drawn at once, though the drop holds the sidebar still for 5 s.
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    expect(dialogs).toEqual([]);
    expect($(card, '.todo-drag-ghost, [data-drop], [data-dragging], [data-drop-over]')).toBeNull();
    // Answered, then confirmed by a snapshot while the sidebar still holds: it stays. The snapshot
    // settles the reorder while the store is still taking it in.
    moves(at)[0].resolve();
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    expect($(card, '.todo-sb .todo-drop-notice')).toBeNull();
  });

  it('shares its room out again as a reorder still unanswered will be', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card);
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await draw();
    expect(moves(at)).toHaveLength(1);
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
  });

  it('puts a reorder back and says so, under its lists, where Home Assistant refuses', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card);
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    moves(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    expect(text($(card, '.todo-sb .todo-drop-notice'))).toBe('Laundry: Not saved: Refused');
    expect(text($(card, '.todo-status'))).toBe('Laundry: Not saved: Refused');
    expect($(card, '.todo-sb-scroll-frame + .todo-drop-notice')).not.toBeNull();
    // The next press in the sidebar takes the line away.
    $(card, '.todo-sb-scroll')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    await draw();
    expect($(card, '.todo-sb .todo-drop-notice')).toBeNull();
  });

  it('moves a to-do onto another list’s block at once where that list keeps all it holds', async () => {
    const { at, card, dialogs } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init(), clientX: 10, clientY: 66 }));
    dust.dispatchEvent(new PointerEvent('pointermove', { ...init(), clientX: 10, clientY: 500 }));
    // The list that takes it is marked, its own block is not, and its copy lies in rows of its
    // own, which the sidebar's row rules reach.
    expect(shopping.hasAttribute('data-drop-over')).toBe(true);
    expect(block(card, CHORES).hasAttribute('data-drop-over')).toBe(false);
    expect($(card, '.todo-sb > .todo-rows.todo-drag-ghost > .todo-row')).not.toBeNull();
    dust.dispatchEvent(new PointerEvent('pointerup', { ...init(), clientX: 10, clientY: 500 }));
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([card]);
    expect(at.fake.calls.map((call) => [call.message.service, call.message.target])).toEqual([
      ['add_item', { entity_id: SHOPPING }],
    ]);
    expect(adds(at)[0].message.service_data).toEqual({ item: 'Dust' });
    expect(dialogs).toEqual([]);
    expect($(card, '[data-drop-over], .todo-drag-ghost')).toBeNull();
  });

  it('draws a dropped to-do in its new list at once, its own block closing up, until it lands', async () => {
    const { at, card, dialogs, draw } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    // At once, though the drop holds the sidebar still (backlog item 606): no gap where it was,
    // and in Shopping, where Home Assistant adds it, busy, opening and checking nothing, both
    // lists' counts moved with it.
    expect(drawn(card, CHORES)).toEqual(['t1', 'u2', 'u3']);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 'u1']);
    const standIn = $(card, `.todo-sb [data-block-key="list:${SHOPPING}"] [aria-busy="true"]`)!;
    expect(text(standIn.querySelector('.todo-title'))).toBe('Dust');
    expect(count(card, CHORES)).toBe('3');
    expect(count(card, SHOPPING)).toBe('2');
    // Pressed once it has stood still, past the guard on a row that just moved.
    await vi.advanceTimersByTimeAsync(1_000);
    const box = standIn.querySelector<HTMLInputElement>('input')!;
    box.click();
    expect(box.checked).toBe(false);
    standIn.querySelector<HTMLElement>('.todo-body')!.click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 1_000);
    await draw();
    expect(dialogs).toEqual([]);
    expect(at.fake.calls.map((call) => call.message.service)).toEqual(['add_item']);
    // The copy takes its stand-in's slot as Shopping shows it, in the stand-in's own row, so
    // nothing is drawn away and in again.
    const copyRow = () => $(card, `.todo-sb [data-key="${CSS.escape(key(SHOPPING, 's1'))}"]`);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1']);
    expect(copyRow()).toBe(standIn);
    expect(count(card, SHOPPING)).toBe('2');
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== DUST),
    );
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Moved to Shopping');
    expect(drawn(card, CHORES)).toEqual(['t1', 'u2', 'u3']);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1']);
    expect($(card, '.todo-sb [aria-busy="true"]')).toBeNull();
    expect(copyRow()).toBe(standIn);
    // Nothing moves again once the hold ends.
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u2', 'u3']);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1']);
    expect(copyRow()).toBe(standIn);
  });

  it('puts a dropped to-do back, and says so, where its new list refuses it', async () => {
    const { at, card, draw } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(drawn(card, CHORES)).toEqual(['t1', 'u2', 'u3']);
    adds(at)[0].reject({ code: 'service_validation_error', message: 'Shopping is full' });
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    expect(drawn(card, SHOPPING)).toEqual(['m1']);
    expect(count(card, CHORES)).toBe('4');
    expect(count(card, SHOPPING)).toBe('1');
    expect(text($(card, '.todo-sb .todo-drop-notice'))).toBe(
      "Couldn't move it. Nothing changed. Shopping is full",
    );
  });

  it('draws the original and its copy where the move added one and deleted nothing', async () => {
    const { at, card, draw } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1']);
    expect(text($(card, '.todo-sb .todo-drop-notice'))).toBe(
      'A copy was added to Shopping. Nothing was deleted from Chores. Refused',
    );
  });

  /**
   * Drags Dust onto Shopping, then Vacuum onto a list, both held in the sidebar at once.
   *
   * @param second - The list Vacuum goes to
   */
  async function twoDrops(second: string) {
    const held = await sidebar();
    let over = SHOPPING;
    layOut(held.card, (y) => (y > 400 ? block(held.card, over) : null));
    await pointer(held.card, body(held.card, CHORES, 'u1'), { x: 10, y: 500 });
    over = second;
    await pointer(held.card, body(held.card, CHORES, 'u2'), { x: 10, y: 500 });
    return held;
  }

  for (const order of ['in the order dropped', 'the other way round'] as const) {
    it(`puts back only its own changes where two moves overlap and both are refused, ${order}`, async () => {
      const { at, card, draw } = await twoDrops(ERRANDS);
      expect(adds(at).map((call) => call.message.target)).toEqual([
        { entity_id: SHOPPING },
        { entity_id: ERRANDS },
      ]);
      expect([drawn(card, CHORES), drawn(card, SHOPPING), drawn(card, ERRANDS)]).toEqual([
        ['t1', 'u3'],
        ['m1', 'u1'],
        ['u2'],
      ]);
      const refusals = order === 'in the order dropped' ? [0, 1] : [1, 0];
      for (const index of refusals) {
        adds(at)[index].reject({ code: 'service_validation_error', message: 'Full' });
        await draw();
      }
      // Each refusal puts back what its own drop changed, and nothing the other did.
      expect([drawn(card, CHORES), drawn(card, SHOPPING), drawn(card, ERRANDS)]).toEqual([
        ['t1', 'u1', 'u2', 'u3'],
        ['m1'],
        [],
      ]);
      expect([count(card, CHORES), count(card, SHOPPING)]).toEqual(['4', '1']);
      expect($(card, `.todo-sb [data-block-key="list:${ERRANDS}"] .todo-sb-status`)).not.toBeNull();
    });
  }

  it('keeps a move that landed where a later one to the same list is refused', async () => {
    const { at, card, draw } = await twoDrops(SHOPPING);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 'u1', 'u2']);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== DUST),
    );
    await draw();
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1', 'u2']);
    // Vacuum's add went out once Dust's had landed, and is refused.
    expect(adds(at)).toHaveLength(2);
    adds(at)[1].reject({ code: 'service_validation_error', message: 'Full' });
    await draw();
    expect([drawn(card, CHORES), drawn(card, SHOPPING)]).toEqual([
      ['t1', 'u2', 'u3'],
      ['m1', 's1'],
    ]);
    expect([count(card, CHORES), count(card, SHOPPING)]).toEqual(['3', '2']);
  });

  it('draws the copy a refused delete left once, as the move, when the to-do is moved again', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card, (y) => (y > 400 ? block(card, SHOPPING) : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    expect([drawn(card, CHORES), drawn(card, SHOPPING)]).toEqual([
      ['t1', 'u1', 'u2', 'u3'],
      ['m1', 's1'],
    ]);
    const copyRow = () => $(card, `.todo-sb [data-key="${CSS.escape(key(SHOPPING, 's1'))}"]`);
    const copy = copyRow();
    // Moved again, it takes up that copy rather than adding one: the copy is drawn as the move,
    // busy, in its own row, and nothing stands in beside it.
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(adds(at)).toHaveLength(1);
    expect([drawn(card, CHORES), drawn(card, SHOPPING)]).toEqual([
      ['t1', 'u2', 'u3'],
      ['m1', 's1'],
    ]);
    expect([count(card, CHORES), count(card, SHOPPING)]).toEqual(['3', '2']);
    expect(copyRow()).toBe(copy);
    expect(copy!.getAttribute('aria-busy')).toBe('true');
    at.fake.reads[1].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[1].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== DUST),
    );
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Moved to Shopping');
    expect([drawn(card, CHORES), drawn(card, SHOPPING)]).toEqual([
      ['t1', 'u2', 'u3'],
      ['m1', 's1'],
    ]);
    expect(copyRow()).toBe(copy);
    expect(copy!.hasAttribute('aria-busy')).toBe(false);
  });

  it('stands a moved-again to-do in beside a copy it left that changed since', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card, (y) => (y > 400 ? block(card, SHOPPING) : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    // Renamed elsewhere, the copy is no longer one the move takes up: it adds another, and the
    // two are drawn apart.
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves')]);
    await draw();
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(adds(at)).toHaveLength(2);
    const rows = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>(
        `.todo-sb [data-block-key="list:${SHOPPING}"] .todo-rows > *`,
      ),
    ];
    expect(rows.map((row) => text(row.querySelector('.todo-title')))).toEqual([
      'Milk',
      'Dust the shelves',
      'Dust',
    ]);
    expect(new Set(rows.map((row) => row.dataset.key)).size).toBe(3);
    expect(count(card, SHOPPING)).toBe('3');
    // The new copy takes the stand-in's row, and the changed one keeps its own.
    adds(at)[1].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves'), pushed('s2', 'Dust')]);
    await draw();
    const now = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>(
        `.todo-sb [data-block-key="list:${SHOPPING}"] .todo-rows > *`,
      ),
    ];
    expect(now.map((row) => row.dataset.key!.split('\n')[2])).toEqual(['m1', 's1', 's2']);
    expect(now).toEqual(rows);
  });

  it('keeps each block’s size where both are cut short: the next row takes the dropped one’s slot', async () => {
    const { at, card, draw } = await sidebar();
    const errands = ['e1', 'e2', 'e3', 'e4'].map((uid, at) => pushed(uid, `Errand ${at + 1}`));
    at.fake.push(ERRANDS, errands);
    await draw();
    await measure(card, 520);
    const more = (listId: string) =>
      text($(card, `.todo-sb [data-block-key="list:${listId}"] .todo-sb-more`));
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['t1', 'u1'], '+2 more']);
    expect([drawn(card, ERRANDS), more(ERRANDS)]).toEqual([['e1', 'e2'], '+2 more']);
    layOut(card, (y) => (y > 400 ? block(card, ERRANDS) : null));
    // Bins out, dated, lands first among Errands' undated rows.
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(adds(at).map((call) => call.message.target)).toEqual([{ entity_id: ERRANDS }]);
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['u1', 'u2'], '+1 more']);
    expect([drawn(card, ERRANDS), more(ERRANDS)]).toEqual([['t1', 'e1'], '+3 more']);
    // Dust follows, onto Errands too, where it lands under "+N more". Both refused, each block
    // is as it was: the rows that came up for them go back under it.
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['u2', 'u3'], '']);
    expect([drawn(card, ERRANDS), more(ERRANDS)]).toEqual([['t1', 'e1'], '+4 more']);
    // Dust's add waits for Bins out's, both going to Errands.
    adds(at)[0].reject({ code: 'service_validation_error', message: 'Full' });
    await draw();
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['t1', 'u2'], '+1 more']);
    expect([drawn(card, ERRANDS), more(ERRANDS)]).toEqual([['e1', 'e2'], '+3 more']);
    expect(adds(at)).toHaveLength(2);
    adds(at)[1].reject({ code: 'service_validation_error', message: 'Full' });
    await draw();
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['t1', 'u1'], '+2 more']);
    expect([drawn(card, ERRANDS), more(ERRANDS)]).toEqual([['e1', 'e2'], '+2 more']);
  });

  it('keeps a cut-short block’s rows in order where a drop takes the row another brought up', async () => {
    const { at, card, draw } = await sidebar();
    const errands = ['e1', 'e2', 'e3', 'e4'].map((uid, at) => pushed(uid, `Errand ${at + 1}`));
    at.fake.push(ERRANDS, errands);
    at.fake.push(CHORES, [BINS, DUST, VACUUM]);
    await draw();
    await measure(card, 520);
    const more = (listId: string) =>
      text($(card, `.todo-sb [data-block-key="list:${listId}"] .todo-sb-more`));
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['t1', 'u1'], '+1 more']);
    layOut(card, (y) => (y > 400 ? block(card, ERRANDS) : null));
    // Dust goes, Vacuum comes up from under "+1 more", then goes too, both onto Errands.
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(drawn(card, CHORES)).toEqual(['t1', 'u2']);
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 500 });
    expect(drawn(card, CHORES)).toEqual(['t1']);
    // Refused in the order dropped, Vacuum's add waiting for Dust's: each comes back, and the
    // block draws its first two rows again, Vacuum under "+1 more".
    adds(at)[0].reject({ code: 'service_validation_error', message: 'Full' });
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1']);
    expect(adds(at)).toHaveLength(2);
    adds(at)[1].reject({ code: 'service_validation_error', message: 'Full' });
    await draw();
    expect([drawn(card, CHORES), more(CHORES)]).toEqual([['t1', 'u1'], '+1 more']);
  });

  it('draws a copy once where a move takes it up though its drop stood one in for it', async () => {
    const { at, card, draw } = await sidebar();
    let over = SHOPPING;
    layOut(card, (y) => (y > 400 ? block(card, over) : null));
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].reject({ code: 'failed', message: 'Refused' });
    await draw();
    // The copy is changed elsewhere, so the next drop of Dust stands one in, while Vacuum's add to
    // Shopping holds the list; the change is undone before Dust's move gets to it, which then
    // takes the copy up after all.
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves')]);
    await draw();
    over = SHOPPING;
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 500 });
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(adds(at)).toHaveLength(2);
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1', 'u2', 'u1']);
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust')]);
    await draw();
    adds(at)[1].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust'), pushed('s2', 'Vacuum')]);
    await draw();
    at.fake.reads[1].resolve({ items: CHORES_NOW });
    await draw();
    expect(adds(at)).toHaveLength(2);
    expect(removes(at)).toHaveLength(2);
    removes(at)[1].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== VACUUM),
    );
    await draw();
    at.fake.reads[2].resolve({ items: CHORES_NOW.filter((item) => item !== VACUUM) });
    await draw();
    removes(at)[2].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== VACUUM && item !== DUST),
    );
    await draw();
    expect(drawn(card, SHOPPING)).toEqual(['m1', 's1', 's2']);
  });

  it('refuses a selection while a finger holds a row, and takes away one made meanwhile', async () => {
    const { card, draw } = await sidebar();
    layOut(card);
    const sidebarRoot = $(card, '.todo-sb')!;
    const dust = body(card, CHORES, 'u1');
    const selection = document.getSelection()!;
    const select = () => {
      const range = document.createRange();
      range.selectNodeContents(dust.querySelector('.todo-title')!);
      selection.removeAllRanges();
      selection.addRange(range);
    };
    const starts = () => {
      const ev = new Event('selectstart', { bubbles: true, cancelable: true });
      $(card, '.todo-calendar')!.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    // A mouse's press refuses nothing.
    dust.dispatchEvent(new PointerEvent('pointerdown', { ...init(), clientX: 10, clientY: 66 }));
    expect([sidebarRoot.hasAttribute('data-press'), starts()]).toEqual([false, false]);
    dust.dispatchEvent(new PointerEvent('pointerup', { ...init(), clientX: 10, clientY: 66 }));
    await draw();
    // A finger's does, from the press, across the card's own root as well as the page (backlog
    // item 606), before the row lifts.
    select();
    dust.dispatchEvent(
      new PointerEvent('pointerdown', { ...init('touch'), clientX: 10, clientY: 66 }),
    );
    expect([sidebarRoot.hasAttribute('data-press'), starts()]).toEqual([true, true]);
    expect(selection.rangeCount).toBe(1);
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    expect($(card, '.todo-sb > .todo-drag-ghost')).not.toBeNull();
    expect(selection.rangeCount).toBe(0);
    select();
    dust.dispatchEvent(
      new PointerEvent('pointerup', { ...init('touch'), clientX: 10, clientY: 300 }),
    );
    expect(selection.rangeCount).toBe(0);
    expect([sidebarRoot.hasAttribute('data-press'), starts()]).toEqual([false, false]);
    // A finger that scrolls before the row lifts selects as it always did once it has gone.
    dust.dispatchEvent(
      new PointerEvent('pointerdown', { ...init('touch'), clientX: 10, clientY: 66 }),
    );
    dust.dispatchEvent(
      new PointerEvent('pointermove', { ...init('touch'), clientX: 10, clientY: 100 }),
    );
    expect([sidebarRoot.hasAttribute('data-press'), starts()]).toEqual([false, false]);
  });

  it('opens a dated to-do’s details with the list chosen where that list keeps no dates', async () => {
    const { at, card, dialogs } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(at.fake.calls).toEqual([]);
    expect(dialogs).toHaveLength(1);
    const element = document.createElement(dialogs[0].dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(dialogs[0].dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    const root = element.shadowRoot!;
    expect(choiceAt(root, '.cell.calendar')!.value).toBe(SHOPPING);
    expect(text(root.querySelector('.todo-move-line'))).toContain("Shopping doesn't keep dates.");
  });

  it('moves a row by keyboard among its block’s rows, a placeholder keeping its slot', async () => {
    const { at, card, draw } = await sidebar();
    const dust = body(card, CHORES, 'u1');
    modality.keyboard = true;
    dust.focus();
    // Vacuum is deleted elsewhere while focus holds the sidebar: a placeholder in its slot.
    at.fake.push(CHORES, [DUST, BINS, WINDOWS, LAUNDRY]);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', '(gone u2)', 'u3']);
    expect(press(dust, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    await draw();
    expect(text($(card, '.todo-status'))).toBe(
      'Dust, position 3 of 3. Arrow keys move it, Space drops it, Escape puts it back.',
    );
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', '(gone u2)', 'u1']);
    expect(card.shadowRoot!.activeElement).toBe(dust);
    expect(moves(at)).toEqual([]);
    press(dust, 'Enter');
    await draw();
    expect(moves(at).map((call) => call.message)).toEqual([
      { type: 'todo/item/move', entity_id: CHORES, uid: 'u1', previous_uid: 'u3' },
    ]);
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', '(gone u2)', 'u1']);
    expect(card.shadowRoot!.activeElement).toBe(body(card, CHORES, 'u1'));
    expect($(card, '[data-grabbed]')).toBeNull();

    body(card, CHORES, 'u1').blur();
    await vi.advanceTimersByTimeAsync(16);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', '(gone u2)', 'u1']);
  });

  it('puts a held row back once its list is reordered elsewhere, and picks up none by the old order', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card);
    const dust = body(card, CHORES, 'u1');
    modality.keyboard = true;
    dust.focus();
    press(dust, 'ArrowDown', { altKey: true });
    expect($(card, '[data-grabbed]')).not.toBeNull();
    // Another device puts Laundry first while focus holds the sidebar still.
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    expect($(card, '[data-grabbed]')).toBeNull();
    expect(text($(card, '.todo-status'))).toBe('Dust put back, position 2 of 4.');
    // Picked up again by the order still drawn: it stays where it is, and says so.
    at.fake.calls.splice(0);
    expect(press(dust, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    expect($(card, '[data-grabbed]')).toBeNull();
    await draw();
    expect(text($(card, '.todo-status'))).toBe('Dust put back, position 2 of 4.');
    press(dust, 'Enter');
    // Nor by a pointer: Vacuum dropped above Dust.
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 50 });
    expect(moves(at)).toEqual([]);
    // Released, the sidebar draws the list's order, and a drop lands again.
    modality.keyboard = false;
    dust.blur();
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    await pointer(card, body(card, CHORES, 'u2'), { x: 10, y: 50 });
    expect(moves(at).map((call) => call.message.uid)).toEqual(['u2']);
  });

  it('drops nothing by an order that changed since it was drawn, however soon', async () => {
    const { at, card, draw } = await sidebar();
    layOut(card);
    const dust = body(card, CHORES, 'u1');
    modality.keyboard = true;
    dust.focus();
    press(dust, 'ArrowDown', { altKey: true });
    // Dropped before the card draws the snapshot that reorders the list.
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    press(dust, 'Enter');
    await draw();
    expect(moves(at)).toEqual([]);
    expect(text($(card, '.todo-status'))).toBe('Dust put back, position 2 of 4.');
    // A pointer's row, lifted and over its place when the snapshot comes, goes back as well.
    modality.keyboard = false;
    dust.blur();
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u3', 'u1', 'u2']);
    const vacuum = body(card, CHORES, 'u2');
    vacuum.dispatchEvent(new PointerEvent('pointerdown', { ...init(), clientX: 10, clientY: 154 }));
    vacuum.dispatchEvent(new PointerEvent('pointermove', { ...init(), clientX: 10, clientY: 50 }));
    expect($(card, '[data-drop="before"]')).not.toBeNull();
    at.fake.push(CHORES, [DUST, LAUNDRY, BINS, VACUUM, WINDOWS]);
    await draw();
    vacuum.dispatchEvent(new PointerEvent('pointermove', { ...init(), clientX: 10, clientY: 52 }));
    vacuum.dispatchEvent(new PointerEvent('pointerup', { ...init(), clientX: 10, clientY: 52 }));
    vacuum.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await draw();
    expect(moves(at)).toEqual([]);
    expect($(card, '.todo-drag-ghost')).toBeNull();
  });

  it('still drops a row onto another list while its own block is drawn in an old order', async () => {
    const { at, card, draw } = await sidebar();
    const shopping = block(card, SHOPPING);
    layOut(card, (y) => (y > 400 ? shopping : null));
    modality.keyboard = true;
    body(card, CHORES, 'u3').focus();
    at.fake.push(CHORES, [LAUNDRY, DUST, BINS, VACUUM, WINDOWS]);
    await draw();
    expect(drawn(card, CHORES)).toEqual(['t1', 'u1', 'u2', 'u3']);
    await pointer(card, body(card, CHORES, 'u1'), { x: 10, y: 500 });
    expect(adds(at).map((call) => call.message.service_data)).toEqual([{ item: 'Dust' }]);
  });

  it('drags nothing in Today mode', async () => {
    const { at, card, draw } = await sidebar();
    $(card, '.todo-sb-segment[data-mode="today"]')!.click();
    await draw();
    layOut(card);
    const row = $(card, `.todo-sb [data-key="${CSS.escape(key(CHORES, 't1'))}"] > .todo-body`)!;
    expect(row).not.toBeNull();
    row.dispatchEvent(new PointerEvent('pointerdown', { ...init(), clientX: 10, clientY: 22 }));
    row.dispatchEvent(new PointerEvent('pointermove', { ...init(), clientX: 10, clientY: 300 }));
    expect($(card, '.todo-drag-ghost')).toBeNull();
    row.dispatchEvent(new PointerEvent('pointerup', { ...init(), clientX: 10, clientY: 300 }));
    expect(press(row, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
    expect(at.fake.calls).toEqual([]);
  });

  it('lifts a row under a finger held still, and scrolls the sidebar near its edge', async () => {
    const { card } = await sidebar();
    layOut(card, () => null, [0, 200]);
    const scroller = $(card, '.todo-sb-scroll')!;
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(
      new PointerEvent('pointerdown', { ...init('touch'), clientX: 10, clientY: 66 }),
    );
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    expect($(card, '.todo-sb > .todo-drag-ghost')).not.toBeNull();
    const touchmove = new Event('touchmove', { bubbles: true, cancelable: true });
    $(card, '.todo-sb')!.dispatchEvent(touchmove);
    expect(touchmove.defaultPrevented).toBe(true);
    expect(scroller.scrollTop).toBe(0);
    dust.dispatchEvent(
      new PointerEvent('pointermove', { ...init('touch'), clientX: 10, clientY: 195 }),
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(scroller.scrollTop).toBeGreaterThan(0);
    dust.dispatchEvent(new PointerEvent('pointercancel', { ...init('touch') }));
    expect($(card, '.todo-drag-ghost')).toBeNull();
  });

  it('never hands a drag in the sidebar to the calendar, nor a press on the calendar to the sidebar', async () => {
    const { at, card, dialogs } = await sidebar();
    layOut(card);
    const heading = text($(card, '.todo-calendar'));
    const actions: Event[] = [];
    for (const type of ['hass-action', 'hass-more-info', 'll-custom']) {
      card.addEventListener(type, (ev) => actions.push(ev));
    }
    // A finger lifts Dust and carries it far across the calendar, sideways, as a swipe would.
    const dust = body(card, CHORES, 'u1');
    dust.dispatchEvent(
      new PointerEvent('pointerdown', { ...init('touch'), clientX: 200, clientY: 66 }),
    );
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    for (const x of [300, 500, 700, 900]) {
      dust.dispatchEvent(
        new PointerEvent('pointermove', { ...init('touch'), clientX: x, clientY: 70 }),
      );
    }
    dust.dispatchEvent(
      new PointerEvent('pointerup', { ...init('touch'), clientX: 900, clientY: 70 }),
    );
    dust.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await vi.advanceTimersByTimeAsync(1000);
    await settle([card]);
    expect(text($(card, '.todo-calendar'))).toBe(heading);
    expect(actions).toEqual([]);
    expect(dialogs).toEqual([]);
    expect(at.fake.calls).toEqual([]);
    // A mouse pressed on the calendar and dragged over the sidebar lifts nothing there.
    const calendar = $(card, '.todo-calendar .content-container')!;
    calendar.dispatchEvent(
      new PointerEvent('pointerdown', { ...init(), clientX: 600, clientY: 66 }),
    );
    calendar.dispatchEvent(
      new PointerEvent('pointermove', { ...init(), clientX: 100, clientY: 66 }),
    );
    calendar.dispatchEvent(
      new PointerEvent('pointermove', { ...init(), clientX: 10, clientY: 66 }),
    );
    expect($(card, '.todo-drag-ghost, [data-dragging]')).toBeNull();
    calendar.dispatchEvent(new PointerEvent('pointerup', { ...init(), clientX: 10, clientY: 66 }));
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
  });

  it('drags nothing in the editor’s preview', async () => {
    const { at, card } = await sidebar();
    (card as unknown as { editMode: boolean }).editMode = true;
    await settle([card]);
    layOut(card);
    await pointer(card, body(card, CHORES, 'u3'), { x: 10, y: 50 });
    expect($(card, `.todo-sb [aria-keyshortcuts]`)).toBeNull();
    expect(moves(at)).toEqual([]);
  });
});

describe('the sidebar’s rows, dragged, under a block’s peek (backlog item 611)', () => {
  /** Presses a list's "+N more" and shows the peek it asks for, as Home Assistant would. */
  const peek = async (
    card: Card,
    at: Home,
    dialogs: Array<{ dialogTag: string; dialogParams: unknown }>,
    listId: string,
  ) => {
    const before = dialogs.length;
    $(card, `.todo-sb [data-block-key="list:${listId}"] > button.todo-sb-more`)!.click();
    await settle([card]);
    const asked = dialogs.slice(before).filter((each) => each.dialogTag === DAY_PANEL_TAG);
    expect(asked).toHaveLength(1);
    const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
      hass?: unknown;
      updateComplete?: Promise<unknown>;
      showDialog(params: DayPanelParams): void;
    };
    panel.hass = at.hass;
    panel.showDialog(asked[0].dialogParams as DayPanelParams);
    document.body.appendChild(panel);
    await settle([card, panel]);
    return panel;
  };
  /** A sidebar cut short: Chores and Errands each draw two rows and "+2 more". */
  const cutShort = async () => {
    const opened = await sidebar();
    const errands = ['e1', 'e2', 'e3', 'e4'].map((uid, at) => pushed(uid, `Errand ${at + 1}`));
    opened.at.fake.push(ERRANDS, errands);
    await opened.draw();
    await measure(opened.card, 520);
    expect(drawn(opened.card, CHORES)).toEqual(['t1', 'u1']);
    expect(drawn(opened.card, ERRANDS)).toEqual(['e1', 'e2']);
    return { ...opened, errands };
  };

  it('draws a row a drop brought up only once, as another leaves under a peek', async () => {
    const { at, card, dialogs, draw } = await cutShort();
    layOut(card, (y) => (y > 400 ? block(card, ERRANDS) : null));
    // Bins out goes to Errands: Vacuum comes up from under Chores' "+N more".
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(drawn(card, CHORES)).toEqual(['u1', 'u2']);
    // Under Chores' peek, Dust is completed elsewhere: the next row Chores holds takes its slot,
    // and Vacuum, drawn already, is not drawn twice.
    const panel = await peek(card, at, dialogs, CHORES);
    at.fake.push(
      CHORES,
      CHORES_NOW.map((item) => (item === DUST ? { ...item, status: 'completed' } : item)),
    );
    await draw();
    await settle([card, panel]);
    expect(drawn(card, CHORES)).toEqual(['u2', 'u3']);
  });

  it('keeps the slot a drop moved a row into, under a peek, once its copy lands', async () => {
    const { at, card, dialogs, draw, errands } = await cutShort();
    layOut(card, (y) => (y > 400 ? block(card, ERRANDS) : null));
    // Bins out, dated, lands first among Errands' rows, Errand 2 going under its "+N more".
    await pointer(card, body(card, CHORES, 't1'), { x: 10, y: 500 });
    expect(drawn(card, ERRANDS)).toEqual(['t1', 'e1']);
    const panel = await peek(card, at, dialogs, ERRANDS);
    // The copy lands while the peek is open: its stand-in's slot draws it, and keeps it once the
    // move ends.
    adds(at)[0].resolve();
    await draw();
    at.fake.push(ERRANDS, [pushed('x1', 'Bins out', { due: '2026-11-22' }), ...errands]);
    await draw();
    await settle([card, panel]);
    expect(drawn(card, ERRANDS)).toEqual(['x1', 'e1']);
    at.fake.reads[0].resolve({ items: CHORES_NOW });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORES_NOW.filter((item) => item !== BINS),
    );
    await draw();
    await settle([card, panel]);
    expect(drawn(card, ERRANDS)).toEqual(['x1', 'e1']);
  });
});
