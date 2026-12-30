/** A box a finger scrolls one way at a time (backlog item 1051): the way it went farther, until it rests. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { OneWay } from '../src/rendering/one-way';

let box: HTMLElement;
let oneWay: OneWay;

const scroll = (across: number, down: number): void => {
  box.scrollLeft += across;
  box.scrollTop += down;
  oneWay.scrolled();
};
const held = () => [box.style.overflowX, box.style.overflowY];

beforeEach(() => {
  vi.useFakeTimers();
  // happy-dom says it can do anything, an iPhone's own too.
  vi.stubGlobal('CSS', { supports: () => false });
  box = document.createElement('div');
  box.scrollLeft = box.scrollTop = 500;
  oneWay = new OneWay(box);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ['across', 9, 8, ['', 'hidden']],
  ['down', -8, -9, ['hidden', '']],
])('goes %s where it went farther that way', (_way, across, down, hidden) => {
  oneWay.finger(true);
  scroll(1, 1);
  expect(held()).toEqual(['', '']);
  scroll(across, down);
  expect(held()).toEqual(hidden);
  // Its way is told once.
  scroll(down * 5, across * 5);
  expect(held()).toEqual(hidden);
});

it('goes both ways again once it has come to rest, or as the next finger comes', () => {
  oneWay.finger(true);
  scroll(20, 10);
  vi.advanceTimersByTime(1000);
  expect(held()).toEqual(['', 'hidden']);
  oneWay.finger(false);
  // It goes on by itself for a while.
  for (let frame = 0; frame < 20; frame += 1) {
    vi.advanceTimersByTime(100);
    scroll(20, 0);
  }
  expect(held()).toEqual(['', 'hidden']);
  oneWay.finger(true);
  expect(held()).toEqual(['', '']);
  scroll(20, 10);
  oneWay.finger(false);
  vi.advanceTimersByTime(200);
  expect(held()).toEqual(['', '']);
});

it('holds nothing where no finger scrolls', () => {
  scroll(20, 10);
  expect(held()).toEqual(['', '']);
});

it('leaves an iPhone and an iPad alone, which lose their place', () => {
  vi.stubGlobal('CSS', { supports: (name: string) => name === '-webkit-touch-callout' });
  oneWay.finger(true);
  scroll(20, 10);
  expect(held()).toEqual(['', '']);
});
