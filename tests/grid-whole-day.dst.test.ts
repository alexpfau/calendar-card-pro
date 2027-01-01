/**
 * What a press in a Grid that scrolls through the whole day writes at the edges of what is seen of it
 * (backlog item 1051): while it scrolls by itself, up to midnight and down to midnight, on ordinary
 * days and on the ones the clocks change, and with the pointer over the dates. A drop never lands on an
 * hour other than the one shown.
 *
 * The expected hours come from where the pointer is and how far the hours are scrolled, read by
 * `Intl.DateTimeFormat`, not from the card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AREA, HEAD, column, wholeDayCard } from './helpers/whole-day-card';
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

const wall = (date: Date): string => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
};

/** The days before each change of the clocks, and an ordinary one. */
const EVES = [
  ['an ordinary day', 2026, 5, 16],
  ['America, forward', 2026, 2, 7],
  ['Europe, forward', 2026, 2, 28],
  ['Australia, back', 2026, 3, 4],
  ['Australia, forward', 2026, 9, 3],
  ['Europe, back', 2026, 9, 24],
  ['America, back', 2026, 9, 31],
] as const;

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

describe.each(EVES)('before a change of the clocks: %s', (_name, year, month, day) => {
  /** From 08:00 to 09:00 on the first day, and a card that opens on it. */
  const opened = async () => {
    vi.setSystemTime(new Date(year, month, day, 12));
    const card = await wholeDayCard([
      {
        summary: 'Dentist',
        start: new Date(year, month, day, 8),
        end: new Date(year, month, day, 9),
      },
    ]);
    // Its first set hour, under the room its label and one all-day row take.
    expect(card.hour()).toBeCloseTo(7 - 32 / 60, 5);
    return card;
  };
  /** Where a minute of the day is seen. */
  const seenAt = (top: number, minute: number) => HEAD + minute - top;

  it.each([0, 1, 2])('goes to midnight at the end of day %i, and no further', async (at) => {
    const card = await opened();
    const press = await card.press(card.block('Dentist')!, [column(0), seenAt(card.top(), 480)]);
    await press.move(column(0), 400);
    await press.move(column(at), AREA - 2);
    await press.hold(3000);
    // At the end of the hours, an hour long: 23:00 is its last start.
    expect(card.top()).toBe(HEAD + 1440 - AREA);
    const shown = press.shown()!;
    expect(wall(shown.start)).toBe(wall(new Date(year, month, day + at, 23)));
    expect(+shown.end - +shown.start).toBe(3_600_000);
    expect(await press.release()).toEqual(shown);
    // The hours stay where the drag left them.
    await card.settle(3000);
    expect(card.top()).toBe(HEAD + 1440 - AREA);
  });

  it.each([0, 1, 2])('goes to midnight at the start of day %i, and no further', async (at) => {
    const card = await opened();
    const press = await card.press(card.block('Dentist')!, [column(0), seenAt(card.top(), 480)]);
    await press.move(column(0), 400);
    // Over the dates, where the hours are hidden, it is still on the first one seen.
    await press.move(column(at), 20);
    const first = press.shown()!;
    expect(wall(first.start)).toBe(wall(new Date(year, month, day + at, 6, 30)));
    await press.hold(3000);
    expect(card.top()).toBe(0);
    const shown = press.shown()!;
    expect(wall(shown.start)).toBe(wall(new Date(year, month, day + at)));
    expect(await press.release()).toEqual(shown);
  });

  it('writes the hour under the pointer wherever the hours have gone by then', async () => {
    const card = await opened();
    for (const [y, ms] of [
      [AREA - 20, 700],
      [AREA - 2, 900],
      [AREA - 30, 1200],
      [HEAD + 20, 600],
    ] as const) {
      const from = card.top();
      const grabbed = seenAt(from, 480);
      if (grabbed < HEAD || grabbed > AREA) await card.scroll(7 * 60 - 8);
      const press = await card.press(card.block('Dentist')!, [column(0), seenAt(card.top(), 480)]);
      await press.move(column(1), 300);
      await press.move(column(1), y);
      await press.hold(ms);
      expect(card.top()).not.toBe(7 * 60 - 8);
      const minute = Math.round((y - HEAD + card.top()) / 15) * 15;
      const shown = press.shown()!;
      expect(wall(shown.start)).toBe(wall(new Date(year, month, day + 1, 0, minute)));
      expect(await press.release()).toEqual(shown);
      expect(card.came[card.came.length - 1]).toEqual(shown);
    }
  });

  it('draws a new event down to midnight, and up to it', async () => {
    const card = await opened();
    // The second day in view: others are drawn before it, out of view.
    const plane = [...card.card.shadowRoot.querySelectorAll('.grid-day-body')]
      .find((body: Element) => {
        const { left, right } = body.getBoundingClientRect();
        return left < column(1) && column(1) < right;
      })!
      .querySelector('.grid-day-plane')!;
    const down = await card.press(plane, [column(1), seenAt(card.top(), 10 * 60 + 5)]);
    await down.move(column(1), 400);
    await down.move(column(1), AREA - 2);
    await down.hold(3000);
    const late = down.shown()!;
    expect([wall(late.start), wall(late.end)]).toEqual([
      wall(new Date(year, month, day + 1, 10)),
      wall(new Date(year, month, day + 2)),
    ]);
    expect(await down.release()).toEqual(late);

    await card.scroll(7 * 60 - 8);
    const up = await card.press(plane, [column(1), seenAt(card.top(), 10 * 60 + 5)]);
    await up.move(column(1), 200);
    await up.move(column(1), HEAD + 1);
    await up.hold(3000);
    const early = up.shown()!;
    expect(wall(early.start)).toBe(wall(new Date(year, month, day + 1)));
    expect(await up.release()).toEqual(early);
  });
});

it('scrolls for no press that only rests at the edge, nor for one off the card', async () => {
  vi.setSystemTime(new Date(2026, 5, 16, 12));
  const card = await wholeDayCard([
    { summary: 'Late', start: new Date(2026, 5, 16, 15, 30), end: new Date(2026, 5, 16, 16) },
  ]);
  const top = card.top();
  const at = [column(0), HEAD + 15 * 60 + 40 - top] as const;
  const rests = await card.press(card.block('Late')!, at);
  await rests.hold(2000);
  expect(card.top()).toBe(top);
  await rests.move(column(0), 300);
  await rests.move(900, AREA - 2);
  await rests.hold(2000);
  expect(card.top()).toBe(top);
  expect(await rests.release()).toBeUndefined();
});
