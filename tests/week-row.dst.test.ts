/** The week over a single day across a change of the clocks: seven dates in a row, each once. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

beforeEach(startDays);
afterEach(stopDays);

it('runs where the clocks change', () => {
  const [january, july] = [0, 6].map((month) => new Date(2026, month, 1).getTimezoneOffset());
  expect(january).not.toBe(july);
});

describe('the week over a day', () => {
  // The Sundays the clocks change on in New York, in Berlin and the Azores, and in Sydney.
  it.each([
    [8, ['03-02', '03-03', '03-04', '03-05', '03-06', '03-07', '03-08']],
    [29, ['03-23', '03-24', '03-25', '03-26', '03-27', '03-28', '03-29']],
    [36, ['03-30', '03-31', '04-01', '04-02', '04-03', '04-04', '04-05']],
  ])('holds every date once in the week of March %i, and turns by seven', async (day, week) => {
    const card = await cardWithDays({ view: 'month' });
    card.element._day.openDay(new Date(2026, 2, day));
    await card.settle();
    const dates = () =>
      [...card.root.querySelectorAll<HTMLElement>('.week-day')].map((each) => each.dataset.day);
    const open = () =>
      card.root.querySelector<HTMLElement>('.week-day[aria-pressed="true"]')!.dataset.day;
    expect(dates()).toEqual(week.map((each) => `2026-${each}`));
    const at = open();
    card.element._day.turnDay(1, 7);
    await card.settle();
    expect(new Date(`${open()}T12:00`).getDay()).toBe(0);
    card.element._day.turnDay(-1, 7);
    await card.settle();
    expect(open()).toBe(at);
  });
});
