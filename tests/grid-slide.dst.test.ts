/**
 * Grid's days as they slide over a change of the clocks (backlog item 1051): each day drawn is the day its
 * date says, and an event let go on one is written there at the hour it had. The days are told by
 * `Intl.DateTimeFormat`, not by the card.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { column, wholeDayCard } from './helpers/whole-day-card';
import { clearPageStore } from '../src/utils/events';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const wall = (date: Date, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-US', { hourCycle: 'h23', ...options }).format(date);
const dayOf = (date: Date) => wall(date, { month: 'numeric', day: 'numeric' });
const hourOf = (date: Date) => wall(date, { hour: '2-digit', minute: '2-digit' });

const DONE = 1200;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  clearPageStore();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('runs where the clocks change', () => {
  const offsets = [0, 6].map((month) => new Date(2026, month, 15).getTimezoneOffset());
  expect(offsets[0]).not.toBe(offsets[1]);
});

it.each([
  ['America, forward', 2026, 2, 5],
  ['Europe, forward', 2026, 2, 26],
  ['Australia, back', 2026, 3, 2],
  ['Australia, forward', 2026, 9, 1],
  ['Europe, back', 2026, 9, 22],
  ['America, back', 2026, 9, 29],
])('names and writes the days over a change of the clocks: %s', async (_name, year, month, day) => {
  const on = (at: number, hour = 0) => new Date(year, month, day + at, hour);
  vi.setSystemTime(on(0, 12));
  const card = await wholeDayCard(
    Array.from({ length: 40 }, (_, at) => ({
      summary: `At ${dayOf(on(at - 15, 12))}`,
      start: on(at - 15, 9),
      end: on(at - 15, 10),
    })),
  );
  await card.settle(DONE);
  // Two days on at a time, over the change and past it.
  for (let turned = 1; turned <= 4; turned += 1) {
    const area = card.area();
    const finger = { identifier: 1, target: area };
    const touch = (type: string) =>
      area.dispatchEvent(Object.assign(new Event(type), { changedTouches: [finger] }));
    touch('touchstart');
    area.scrollLeft += 200;
    await card.settle(200);
    touch('touchend');
    await card.settle(DONE);

    const all = [...card.card.shadowRoot.querySelectorAll('.grid-day-body')].map((body) => ({
      left: body.getBoundingClientRect().left,
      says: body.querySelector('.event-title')?.textContent?.trim(),
    }));
    const inView = all.filter(({ left }) => left >= 50 && left < 350);
    expect(inView.map(({ says }) => says)).toEqual(
      [0, 1, 2].map((at) => `At ${dayOf(on(2 * turned + at, 12))}`),
    );
  }
  const y = 60 + 9 * 60 + 20 - card.top();
  const press = await card.press(card.block(`At ${dayOf(on(8, 12))}`)!, [column(0), y]);
  await press.move(column(2), y);
  const { start, end } = await press.release();
  expect([dayOf(start), hourOf(start), hourOf(end)]).toEqual([dayOf(on(10, 12)), '09:00', '10:00']);
});
