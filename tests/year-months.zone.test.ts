/**
 * The twelve months Year shows (`src/year/months.ts`), under every browser zone the projects run in
 * and, for the turn of a year, in every server zone.
 */

import { describe, expect, it } from 'vitest';

import { SERVER_ZONES, differential } from './helpers/zone-pairs';
import { yearMonths } from '../src/year/months';

const names = (startMonth: unknown, now: Date, turned?: number) =>
  yearMonths(startMonth, now, turned).map(({ year, month }) => `${year}-${month + 1}`);
const ends = (...given: Parameters<typeof names>) => {
  const all = names(...given);
  return [all[0], all[11], all.length];
};
const DECEMBER = new Date(2026, 11, 25, 14);

describe('a year of the card’s', () => {
  it('begins with the current month, and with every value that names none', () => {
    for (const written of ['current', undefined, null, 0, 13, 2.5, '', '13', 'august'])
      expect(ends(written, DECEMBER)).toEqual(['2026-12', '2027-11', 12]);
  });

  it('holds today, wherever it begins', () => {
    expect(ends('january', DECEMBER)).toEqual(['2026-1', '2026-12', 12]);
    expect(ends(1, DECEMBER)).toEqual(['2026-1', '2026-12', 12]);
    expect(ends(12, DECEMBER)).toEqual(['2026-12', '2027-11', 12]);
    for (const august of [8, '8']) expect(ends(august, DECEMBER)).toEqual(['2026-8', '2027-7', 12]);
    expect(ends(8, new Date(2027, 2, 1))).toEqual(['2026-8', '2027-7', 12]);
    expect(ends(8, new Date(2027, 7, 1))).toEqual(['2027-8', '2028-7', 12]);
  });

  it('turns by a year', () => {
    expect(ends('current', DECEMBER, 1)).toEqual(['2027-12', '2028-11', 12]);
    expect(ends(8, DECEMBER, -2)).toEqual(['2024-8', '2025-7', 12]);
  });

  it('knows each month’s days and the weekday of its 1st', () => {
    const [december, january, february] = yearMonths('current', DECEMBER);
    expect([december.days, december.startsOn]).toEqual([31, 2]);
    expect([january.days, january.startsOn]).toEqual([31, 5]);
    expect([february.days, february.startsOn]).toEqual([28, 1]);
    expect(yearMonths('january', new Date(2028, 5, 1))[1].days).toBe(29);
  });
});

it.each(SERVER_ZONES)('turns with the date in the server zone %s', async (server) => {
  const { expected, actual } = await differential(server, async () => {
    const { yearMonths: months } = await import('../src/year/months');
    const newYear = Date.UTC(2027, 0, 1);
    // Every half hour across the hours in which some zone's year turns.
    return Array.from({ length: 56 }, (_, at) =>
      ['current', 'january', 8].map((start) =>
        months(start, new Date(newYear + (at - 28) * 1.8e6)),
      ),
    );
  });
  expect(actual).toEqual(expected);
});
