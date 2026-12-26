/**
 * What the card writes in a time zone other than the browser's, against values written out by
 * hand rather than computed (backlog item 900). `zone-writes.zone.test.ts` holds every write to a
 * browser running in the zone; two runs that agree could still both be wrong for Home Assistant,
 * so these say what Home Assistant must receive. The browser is UTC (`unit`) throughout.
 */
import { afterEach, describe, expect, it } from 'vitest';

import * as Times from '../src/interaction/event-times';
import * as RRule from '../src/interaction/rrule';
import { parseDue } from '../src/todos/due';
import { localIso } from '../src/todos/writes';
import { useZone } from '../src/todos/zone';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

function inZone(zone: string): void {
  Zone.use(createZoneEngine(zone)!);
  useZone(Zone);
}

afterEach(() => {
  Zone.use(undefined);
});

describe('event times', () => {
  it('writes a skipped time as the moment after the gap, and a repeated one as the first', () => {
    inZone('America/New_York');
    const day = Times.parseDate('2026-03-08')!;
    const skipped = Times.withTime(day, '02:30')!;
    expect(Times.writeTimes({ allDay: false, start: skipped, end: skipped }).dtstart).toBe(
      '2026-03-08T07:30:00Z',
    );
    const repeated = Times.timesFromEntry('2026-11-01T01:30:00', '2026-11-01T02:30:00')!;
    expect(Times.writeTimes(repeated)).toEqual({
      dtstart: '2026-11-01T05:30:00Z',
      dtend: '2026-11-01T07:30:00Z',
    });
  });

  it('writes an all-day event as the dates of the zone, a day ahead of the browser', () => {
    inZone('Pacific/Kiritimati');
    // 11:00 UTC on 14 January is 01:00 on the 15th in Kiritimati.
    const times = Times.setAllDay(
      Times.timesFromEntry('2026-01-14T11:00:00Z', '2026-01-14T12:00:00Z')!,
      true,
      9,
    );
    expect(Times.writeTimes(times)).toEqual({ dtstart: '2026-01-15', dtend: '2026-01-16' });
  });
});

describe('repeat rules', () => {
  it("repeats on the zone's weekday and month day", () => {
    inZone('Pacific/Kiritimati');
    const start = new Date('2026-01-14T11:00:00Z');
    expect(RRule.defaultRule('weekly', start).weekdays).toEqual(['TH']);
    expect(RRule.defaultRule('monthly', start).monthly).toEqual({ kind: 'day', day: 15 });
  });

  it('ends a weekly series at its wall time on the last date, across a change of clocks', () => {
    inZone('America/New_York');
    // 10:00 on Sunday 1 March is 15:00 UTC; on 29 March, after the change, 10:00 is 14:00 UTC.
    const start = new Date('2026-03-01T15:00:00Z');
    const rule = RRule.buildRRule(
      { ...RRule.defaultRule('weekly', start), end: { kind: 'on', until: '2026-03-29' } },
      { allDay: false, start },
    );
    expect(rule).toContain('BYDAY=SU');
    expect(rule).toContain('UNTIL=20260329T140000Z');
  });
});

describe('to-do dues', () => {
  it("spells a time with the zone's offset, a quarter hour included", () => {
    inZone('Asia/Kathmandu');
    expect(localIso(Date.UTC(2026, 0, 15, 12))).toBe('2026-01-15T17:45:00+05:45');
    inZone('America/New_York');
    expect(localIso(Date.UTC(2026, 6, 15, 12))).toBe('2026-07-15T08:00:00-04:00');
  });

  it("reads Home Assistant's 23:59:59 as a date only where it is 23:59:59 in the zone", () => {
    inZone('America/New_York');
    expect(parseDue('2026-01-15T23:59:59-05:00', true)).toEqual({
      kind: 'date',
      y: 2026,
      m: 1,
      d: 15,
    });
    inZone('Europe/Berlin');
    expect(parseDue('2026-01-15T23:59:59-05:00', true)).toEqual({
      kind: 'datetime',
      at: Date.parse('2026-01-16T04:59:59Z'),
    });
    expect(parseDue('2026-01-15T23:59:59+01:00', true)).toEqual({
      kind: 'date',
      y: 2026,
      m: 1,
      d: 15,
    });
  });
});
