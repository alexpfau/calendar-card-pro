/**
 * An opened day paged across the changes of clock (backlog item 772): every day once, in order,
 * and the way back to the day last shown. UTC cannot get either wrong. New York changes on March 8,
 * 2026, Berlin and the Azores on the 29th, whose day has no 00:00 in the Azores, Sydney on April 5.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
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

answerNullForFocusElsewhere();
beforeEach(startDays);
afterEach(stopDays);

const OPENS = { view: 'month', day_tap_action: { action: 'open-day' } };
const NEXT = '.date-navigation-segment[aria-label="Next"]';

/** The dates of March 2026 from one on, `YYYY-MM-DD`, past its end into April. */
const dates = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(2026, 2, from + index)).toISOString().slice(0, 10),
  );

describe('an opened day across a change of clock', () => {
  it('runs in a zone with one', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it.each([
    [6, 5],
    [27, 11],
  ])('pages from March %i one day at a time and comes back to the last', async (from, count) => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(from);
    const seen = [card.day()];
    for (let step = 1; step < count; step += 1) {
      await card.click(NEXT);
      seen.push(card.day());
    }
    expect(seen).toEqual(dates(from, count));
    await card.click('.day-way-back');
    const last = new Date(`${dates(from, count)[count - 1]}T12:00:00Z`);
    expect(card.focusedDay()).toBe(
      last.toLocaleDateString('en-US', { dateStyle: 'full', timeZone: 'UTC' }),
    );
  });

  it('shows an event of the night the clocks change, from its first hour on', async () => {
    const card = await cardWithDays({
      ...OPENS,
      time_grid: { start_time: '09:00', end_time: '17:00' },
    });
    await card.pressDate(29);
    expect(card.root.querySelector('.grid-container')!.textContent).toContain('Night train');
    expect(card.root.querySelector('.grid-axis-label')!.textContent!.trim()).toMatch(/^0?[01]\b/);
  });
});
