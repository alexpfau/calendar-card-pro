import { describe, expect, it } from 'vitest';

import { getCalendarDayDiff } from '../src/utils/dates';
import * as Paging from '../src/utils/paging';

/**
 * A layout that pages through weeks (#1473), across daylight-saving changes.
 *
 * Run under Berlin, Sydney, New York and the Azores (`vitest.config.mjs`), never UTC, where
 * every day is 24 hours long. A week holding a change is 167 or 169 hours long, so a walk that
 * counted hours rather than calendar days would land a page an hour off midnight, on the day
 * before in one hemisphere, and drift off the window's weekdays from there. Every expected value
 * is a calendar date, so the same answers hold in all four zones.
 *
 * Planted as a falsifier: `weekPageStep` in `paging.ts` reaching the next window as
 * `new Date(first.getTime() + 7 * 86_400_000)` rather than by `addDays` fails three cases here in
 * every zone and passes them all under UTC. No zone is uniquely required: each walks both changes
 * of its own year, and the Azores' spring change, which has no midnight, falls on a Sunday the
 * Sunday window starts on.
 */

const key = Paging.pageKey;

/** Every page start a walk reaches, one press at a time. */
function walk(
  from: Date,
  window: Paging.PageRange,
  columns: number,
  firstDayOfWeek: number,
  direction: -1 | 1,
  presses: number,
): Date[] {
  const reached: Date[] = [];
  let page = from;
  for (let press = 0; press < presses; press += 1) {
    page = Paging.weekPageStep(page, window, columns, firstDayOfWeek, direction);
    reached.push(page);
  }
  return reached;
}

describe('paging through weeks is independent of daylight saving', () => {
  it('runs under a zone that observes DST', () => {
    const janOffset = new Date(2026, 0, 1).getTimezoneOffset();
    const julOffset = new Date(2026, 6, 1).getTimezoneOffset();
    expect(janOffset).not.toBe(julOffset);
  });

  it('walks a Monday-to-Friday window two days at a time through a whole year', () => {
    const window = { start: Paging.pageStart('2026-01-05'), days: 5 };
    const forward = walk(window.start, window, 2, 1, 1, 52 * 3);
    for (const page of forward) {
      expect([1, 3, 5], key(page)).toContain(page.getDay());
      expect(page.getHours(), key(page)).toBe(0);
      expect(Paging.weekPageDays(page, window, 2, 1), key(page)).toBe(page.getDay() === 5 ? 1 : 2);
    }
    expect(key(forward[forward.length - 1])).toBe('2027-01-04');

    const back = walk(forward[forward.length - 1], window, 2, 1, -1, 52 * 3);
    expect(back.map(key)).toEqual([...forward.slice(0, -1).reverse(), window.start].map(key));
  });

  it('moves a whole window a week at a time across every change', () => {
    const window = { start: Paging.pageStart('2026-01-05'), days: 5 };
    const weeks = walk(window.start, window, 5, 1, 1, 52);
    weeks.forEach((page, index) => {
      expect(page.getDay(), key(page)).toBe(1);
      expect(page.getHours(), key(page)).toBe(0);
      expect(getCalendarDayDiff(window.start, page), key(page)).toBe(7 * (index + 1));
    });
  });

  it('keeps a Sunday window on Sundays, the Azores spring Sunday with no midnight included', () => {
    const window = { start: Paging.pageStart('2026-01-04'), days: 3 };
    const sundays = walk(window.start, window, 3, 0, 1, 52).map(key);
    expect(sundays).toContain('2026-03-29');
    expect(sundays).toContain('2026-10-25');
    expect(sundays).toContain('2026-04-05');
    expect(sundays).toContain('2026-10-04');
    expect(sundays).toContain('2026-03-08');
    expect(sundays).toContain('2026-11-01');
    sundays.forEach((sunday) => expect(Paging.pageStart(sunday).getDay(), sunday).toBe(0));
    expect(sundays[sundays.length - 1]).toBe('2027-01-03');
  });

  it('opens home and a picked day on the window page holding it, across a change', () => {
    // Europe's spring change is the Sunday before; New York's and Sydney's are weeks away.
    const window = { start: Paging.pageStart('2026-03-30'), days: 5 };
    const home = Paging.homeWeekPage(window, 2, new Date(2026, 3, 2, 9));
    expect(`${key(home.start)}+${home.days}`).toBe('2026-04-01+2');
    expect(key(Paging.weekPageStart(Paging.pageStart('2026-10-28'), window, 2, 1))).toBe(
      '2026-10-28',
    );
    expect(key(Paging.weekPageStart(Paging.pageStart('2026-11-01'), window, 2, 1))).toBe(
      '2026-10-30',
    );
  });
});
