import { html, render } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { expect, it, vi } from 'vitest';

import { DayMotionHolds, dayHeld, dayLocked } from '../src/rendering/day-motion-holds';
import { type Endpoint, MotionOwner } from '../src/rendering/motion-ticket';

const month: Endpoint = { route: 'month', key: '2027-02', layout: 'narrow' };
const day: Endpoint = { route: 'day', key: '2027-02-01', layout: 'narrow' };

it('holds a new Day List node and releases it in the same task as the grid handoff', () => {
  const root = document.createElement('div');
  const picture = () =>
    html`<div class="month-day-list" data-gap-held=${dayHeld('side')}></div>
      <div
        class="grid-container"
        data-gap-held=${dayHeld('grid')}
        data-gap-locked=${dayLocked('grid')}
      ></div>`;
  const draw = (key: number) => holds.draw(() => render(html`${keyed(key, picture())}`, root));
  const update = vi.fn();
  const owner = new MotionOwner(update);
  const holds = new DayMotionHolds(() => root, update);
  const { ticket } = owner.admit('month-day', 1, month, day, () => 'fresh', {});
  const list = () => root.querySelector('.month-day-list')!;
  const grid = () => root.querySelector('.grid-container')!;

  draw(0);
  const first = list();
  holds.hold(ticket, ['side', 'grid']);
  holds.lock(ticket, ['grid']);
  expect(first.getAttribute('data-gap-held')).toBe(String(ticket.id));
  draw(1);
  expect(list()).not.toBe(first);
  expect(list().getAttribute('data-gap-held')).toBe(String(ticket.id));

  holds.release(ticket, 'grid');
  expect(grid().hasAttribute('data-gap-held')).toBe(false);
  expect(grid().getAttribute('data-gap-locked')).toBe(String(ticket.id));
  expect(list().getAttribute('data-gap-held')).toBe(String(ticket.id));
  const unrelated = document.createElement('div');
  render(picture(), unrelated);
  expect(unrelated.querySelector('[data-gap-held], [data-gap-locked]')).toBeNull();
  holds.release(ticket);
  holds.unlock(ticket);
  expect(list().hasAttribute('data-gap-held')).toBe(false);
  expect(grid().hasAttribute('data-gap-locked')).toBe(false);
  draw(2);
  expect(root.querySelector('[data-gap-held], [data-gap-locked]')).toBeNull();
  owner.cancel(ticket, 'disconnect');
});

it('does not release a transferred hold on an old completion', () => {
  const root = document.createElement('div');
  const list = document.createElement('div');
  list.className = 'month-day-list';
  root.append(list);
  const update = vi.fn();
  const owner = new MotionOwner(update);
  const holds = new DayMotionHolds(() => root, update);
  const initial = owner.admit('month-day', 1, month, day, () => 'fresh', {
    transfer: (from, to) => holds.transfer(from, to),
  }).ticket;
  holds.hold(initial, ['side']);
  const next = owner.admit('month-day', 1, day, month, () => 'reverse', {}).ticket;
  holds.release(initial);
  expect(list.dataset.gapHeld).toBe(String(next.id));
  owner.cancel(next, 'disconnect');
  holds.reconcile(owner.current);
  expect(list.dataset.gapHeld).toBeUndefined();
});
