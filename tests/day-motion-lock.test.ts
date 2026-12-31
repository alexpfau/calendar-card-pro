import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TIMING } from '../src/config/constants';
import { DayMotionLock } from '../src/rendering/day-motion-lock';
import { MotionOwner } from '../src/rendering/motion-ticket';

const month = { route: 'month', key: '2027-02', layout: 'wide' } as const;
const day = { route: 'day', key: '2027-02-11', layout: 'wide' } as const;

function lockedDay() {
  const owner = new MotionOwner(vi.fn());
  const ticket = owner.admit('month-day', 1, month, day, () => 'fresh', {}).ticket;
  owner.ready(ticket);
  const regions = vi.fn((id: number) => (id === ticket.id ? [new DOMRect(20, 30, 40, 50)] : []));
  const lock = new DayMotionLock(() => owner.current, regions);
  const card = document.createElement('div');
  const root = card.attachShadow({ mode: 'open' });
  const child = document.createElement('button');
  root.append(child);
  document.body.append(card);
  lock.lock(root, ticket);
  const clear = () => {
    lock.clear();
    owner.cancel(ticket, 'disconnect');
  };
  return { lock, child, root, ticket, regions, clear };
}

const pointer = (type: string, pointerId: number, clientX = 30, detail = 0) =>
  new PointerEvent(type, {
    pointerId,
    clientX,
    clientY: 40,
    detail,
    bubbles: true,
    composed: true,
    cancelable: true,
  });

let fixture: ReturnType<typeof lockedDay>;

describe('a crossfading Day pointer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fixture = lockedDay();
  });

  afterEach(() => {
    fixture.clear();
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('keeps the actual pointer target for swipes but swallows its click even after unlocking', () => {
    const { lock, child, ticket } = fixture;
    const targets: EventTarget[] = [];
    child.addEventListener('pointerdown', (event) => {
      expect(lock.swipeOnly(event.pointerId)).toBe(true);
      targets.push(...event.composedPath());
    });
    const click = vi.fn();
    child.addEventListener('click', click);

    expect(child.dispatchEvent(pointer('pointerdown', 1))).toBe(true);
    expect(targets[0]).toBe(child);
    lock.release(ticket);
    window.dispatchEvent(pointer('pointerup', 1));
    expect(child.dispatchEvent(pointer('click', -1))).toBe(true);
    expect(child.dispatchEvent(pointer('click', 2, 30, 1))).toBe(true);
    expect(child.dispatchEvent(pointer('click', 1, 30, 1))).toBe(false);
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('drops a missed release on reused mouse ids, and leaves header clicks alone', () => {
    const { lock, child, ticket, regions } = fixture;
    child.dispatchEvent(pointer('pointerdown', 1));
    lock.release(ticket);
    child.dispatchEvent(pointer('pointerdown', 1, 15));
    expect(lock.swipeOnly(1)).toBe(false);
    expect(child.dispatchEvent(pointer('click', 1, 15, 1))).toBe(true);
    expect(regions).toHaveBeenCalledTimes(1);
  });

  it('arms nothing for a press without a pointer id while no press is marked', () => {
    expect(fixture.lock.swipeOnly(undefined as unknown as number)).toBe(false);
  });

  it('swallows a pointer context menu before the release, but ignores keyboard context menus', () => {
    const { child } = fixture;
    child.dispatchEvent(pointer('pointerdown', 4));
    expect(child.dispatchEvent(pointer('contextmenu', -1))).toBe(true);
    expect(child.dispatchEvent(pointer('contextmenu', 4))).toBe(false);
    expect(child.dispatchEvent(pointer('contextmenu', 4))).toBe(true);
  });

  it('bounds marks and legacy click swallowing, including releases lost outside the card', () => {
    const { lock, child, ticket } = fixture;
    child.dispatchEvent(pointer('pointerdown', 1));
    lock.release(ticket);
    vi.advanceTimersByTime(TIMING.DERIVED_CLICK_WINDOW);
    expect(lock.swipeOnly(1)).toBe(false);
    window.dispatchEvent(pointer('pointerup', 1));
    expect(child.dispatchEvent(pointer('click', 1, 30, 1))).toBe(true);

    lock.lock(fixture.root, ticket);
    child.dispatchEvent(pointer('pointerdown', 1));
    window.dispatchEvent(pointer('pointercancel', 1));
    lock.release(ticket);
    const noId = () => new MouseEvent('click', { detail: 1, bubbles: true, cancelable: true });
    expect(child.dispatchEvent(noId())).toBe(false);
    expect(child.dispatchEvent(noId())).toBe(true);

    lock.lock(fixture.root, ticket);
    child.dispatchEvent(pointer('pointerdown', 1));
    window.dispatchEvent(pointer('pointerup', 1));
    lock.release(ticket);
    vi.advanceTimersByTime(TIMING.DERIVED_CLICK_WINDOW);
    expect(child.dispatchEvent(noId())).toBe(true);
  });
});
