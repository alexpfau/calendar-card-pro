/**
 * A press whose lift never comes ends with the next one (`interaction/lost-lift.ts`): Safari may take a finger
 * away without a `pointerup` or a `pointercancel`, and the card took it for one still down from then on.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { slid, slidCards } from './helpers/slid-card';
import { watchFingers } from '../src/utils/fingers';

vi.hoisted(() => {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

slidCards();

const isOver = vi.fn();
afterEach(() => isOver.mockClear());

const pointer = (on: EventTarget, type: string, more: PointerEventInit = {}) =>
  on.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      bubbles: true,
      composed: true,
      clientX: 100,
      clientY: 300,
      ...more,
    }),
  );

/** A finger comes down or goes, with those there are then. */
const finger = (on: EventTarget, type: string, identifier: number, there: number[]) =>
  on.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true, composed: true }), {
      changedTouches: [{ identifier, target: on }],
      touches: there.map((each) => ({ identifier: each })),
    }),
  );

describe('a card whose last finger never lifted', () => {
  it.each(['in place', 'gone from the page'])(
    'takes the next finger’s tap, with what the last was on %s',
    async (where) => {
      const card = await slid();
      const opens = vi.fn();
      card.card._showDialog = opens;
      const [first, second] = card.card.shadowRoot.querySelectorAll(
        '.grid-event.event-interactive',
      );
      pointer(first, 'pointerdown');
      expect(card.card._activePointerId).toBe(1);
      if (where !== 'in place') first.remove();
      pointer(second, 'pointerdown', { pointerId: 2 });
      expect(card.card._activePointerId).toBe(2);
      pointer(second, 'pointerup', { pointerId: 2 });
      expect(card.card._activePointerId).toBeNull();
      expect(opens).toHaveBeenCalledTimes(1);
    },
  );

  it('takes the next finger’s tap in Safari, which calls that one the second', async () => {
    const card = await slid();
    const opens = vi.fn();
    card.card._showDialog = opens;
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    pointer(event, 'pointerdown', { pointerId: 11 });
    finger(event, 'touchstart', 11, [11]);
    // Its lift is lost again and again, as while text stays selected, then one comes.
    for (const id of [12, 13]) {
      finger(event, 'touchend', id - 1, [id]);
      expect(card.card._activePointerId).toBeNull();
      pointer(event, 'pointerdown', { pointerId: id, isPrimary: false });
      finger(event, 'touchstart', id, [id]);
      expect(card.card._activePointerId).toBe(id);
    }
    pointer(event, 'pointerup', { pointerId: 13, isPrimary: false });
    finger(event, 'touchend', 13, []);
    expect(card.card._activePointerId).toBeNull();
    expect(opens).toHaveBeenCalledTimes(1);
  });

  it('calls no later second finger the first, though it has the number of one that was', async () => {
    const card = await slid();
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    pointer(event, 'pointerdown', { pointerId: 1 });
    finger(event, 'touchstart', 1, [1]);
    finger(event, 'touchend', 1, [2]);
    pointer(event, 'pointerdown', { pointerId: 2, isPrimary: false });
    finger(event, 'touchstart', 2, [2]);
    // Its end is lost as well, and a first finger comes and goes.
    pointer(event, 'pointerdown', { pointerId: 3 });
    pointer(event, 'pointerup', { pointerId: 3 });
    pointer(event, 'pointerdown', { pointerId: 4 });
    pointer(event, 'pointerdown', { pointerId: 2, isPrimary: false });
    expect(card.card._activePointerId).toBe(4);
  });

  it('calls none the first that comes down beside the card', async () => {
    const card = await slid();
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    const other = document.body.appendChild(document.createElement('button'));
    const said: boolean[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup'])
      other.addEventListener(type, (ev) => said.push((ev as PointerEvent).isPrimary));
    pointer(event, 'pointerdown', { pointerId: 1 });
    finger(event, 'touchstart', 1, [1]);
    finger(event, 'touchend', 1, [2]);
    for (const type of ['pointerdown', 'pointermove', 'pointerup'])
      pointer(other, type, { pointerId: 2, isPrimary: false });
    other.remove();
    expect(said).toEqual([false, false, false]);
    expect(card.card._activePointerId).toBeNull();
  });

  it('says so of a finger it calls the first until that lifts', async () => {
    const card = await slid();
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    const said: boolean[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup'])
      event.addEventListener(type, (ev: PointerEvent) => said.push(ev.isPrimary));
    pointer(event, 'pointerdown', { pointerId: 1 });
    finger(event, 'touchstart', 1, [1]);
    finger(event, 'touchend', 1, [2]);
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointermove'])
      pointer(event, type, { pointerId: 2, isPrimary: false });
    expect(said).toEqual([true, true, true, true, false]);
  });

  it('keeps the first of three fingers as another lifts, whose touch has its pointer’s number', async () => {
    const card = await slid();
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    // Chromium counts touches from 0 and pointers on and on.
    const there: number[] = [];
    for (const touch of [0, 1, 2]) {
      there.push(touch);
      pointer(event, 'pointerdown', { pointerId: touch + 2, isPrimary: touch === 0 });
      finger(event, 'touchstart', touch, there);
    }
    pointer(event, 'pointerup', { pointerId: 4, isPrimary: false });
    isOver.mockClear();
    const ends = vi.fn();
    event.addEventListener('pointercancel', ends);
    finger(event, 'touchend', 2, [0, 1]);
    expect(ends).not.toHaveBeenCalled();
  });

  it('still takes a second finger for one, and a pen beside it', async () => {
    const card = await slid();
    const event = card.card.shadowRoot.querySelector('.grid-event.event-interactive');
    pointer(event, 'pointerdown');
    pointer(event, 'pointerdown', { pointerId: 2, isPrimary: false });
    pointer(event, 'pointerdown', { pointerId: 3, pointerType: 'pen' });
    expect(card.card._activePointerId).toBe(1);
  });
});

describe('what goes by the press', () => {
  /** An element of a card's that counts the ends it hears. */
  const draw = () => {
    const card = document.createElement('calendar-card-pro-dev-event-popover');
    const on = card.appendChild(document.createElement('b'));
    const elsewhere = document.createElement('i');
    document.body.append(card, elsewhere);
    card.addEventListener('pointercancel', (ev) => isOver(ev.pointerId));
    return { card, on, elsewhere };
  };

  it('hears the end that never came, once, and before the next press', () => {
    const { on, elsewhere } = draw();
    pointer(on, 'pointerdown');
    const order: string[] = [];
    isOver.mockImplementationOnce(() => order.push('end'));
    elsewhere.addEventListener('pointerdown', () => order.push('press'));
    pointer(elsewhere, 'pointerdown', { pointerId: 2 });
    pointer(elsewhere, 'pointerdown', { pointerId: 3 });
    expect(order).toEqual(['end', 'press', 'press']);
    expect(isOver.mock.calls).toEqual([[1]]);
  });

  it.each(['pointerup', 'pointercancel'])('hears nothing more after its own %s', (end) => {
    const { card, on } = draw();
    pointer(on, 'pointerdown');
    on.remove();
    pointer(on, end);
    pointer(card, 'pointerdown', { pointerId: 2 });
    expect(isOver).not.toHaveBeenCalled();
  });

  it('has no finger left where the next comes down elsewhere', () => {
    const { card, on, elsewhere } = draw();
    const held: boolean[] = [];
    const gone = vi.fn();
    on.addEventListener('touchcancel', (ev) => gone((ev as TouchEvent).changedTouches.item(0)));
    watchFingers(card, new AbortController().signal, (down) => held.push(down));
    finger(on, 'touchstart', 7, [7]);
    // Beside another it is still there.
    finger(elsewhere, 'touchstart', 8, [7, 8]);
    expect(held).toEqual([true]);
    on.remove();
    finger(elsewhere, 'touchstart', 9, [9]);
    expect(held).toEqual([true, false]);
    expect(gone.mock.calls).toEqual([[{ identifier: 7, target: on }]]);
  });
});
