/**
 * The time-zone engine `zone.js` ships, and `zone.ts` driving it (backlog item 900).
 *
 * Two oracles that share no code with the engine. Hand-written moments first: ordinary wall times
 * east and west of Greenwich, then both sides of a skipped and a repeated hour, a change at local
 * midnight, a skipped day and a fractional offset. Then the browser's own time-zone data: Node
 * reads a change of `process.env.TZ` at once, so every reading, constructor, setter and parse the
 * layer makes in a zone is compared with the native `Date` method run in that zone.
 *
 * Runs under `unit` alone: the engine reads its zone through `Intl` with the zone named, so the
 * browser's own zone cannot reach it, and nothing here would differ between projects.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { zonedInstant } from '../src/utils/visibility';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** Runs a function with the browser in a zone, as Node lets a process change its own. */
function natively<T>(zone: string, run: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
      new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone,
    );
    return run();
  } finally {
    process.env.TZ = before;
  }
}

/** Runs a function with the layer drawing in a zone. */
function zoned<T>(zone: string, run: () => T): T {
  const engine = createZoneEngine(zone);
  expect(engine).not.toBeNull();
  Zone.use(engine!);
  try {
    expect(Zone.key()).toBe(engine!.name);
    return run();
  } finally {
    Zone.use(undefined);
  }
}

afterEach(() => Zone.use(undefined));

const ZONES = [
  'Europe/Berlin',
  'Australia/Sydney',
  'America/New_York',
  'Atlantic/Azores',
  'America/Santiago',
  'Asia/Kathmandu',
  'Pacific/Kiritimati',
  'Australia/Lord_Howe',
  'UTC',
];

describe('hand-written moments', () => {
  const at = (zone: string, ...fields: [number, number, number, number, number]) =>
    zoned(zone, () => Zone.at(...fields).toISOString());

  it('reads an ordinary wall time east and west of Greenwich', () => {
    expect(at('America/New_York', 2026, 0, 1, 10, 0)).toBe('2026-01-01T15:00:00.000Z');
    expect(at('Australia/Sydney', 2026, 0, 1, 10, 0)).toBe('2025-12-31T23:00:00.000Z');
    expect(at('Asia/Kathmandu', 2026, 0, 1, 10, 0)).toBe('2026-01-01T04:15:00.000Z');
    expect(at('UTC', 2026, 0, 1, 10, 0)).toBe('2026-01-01T10:00:00.000Z');
  });

  it('pushes a skipped time forward by the gap', () => {
    expect(at('America/New_York', 2026, 2, 8, 2, 30)).toBe('2026-03-08T07:30:00.000Z');
    expect(at('Europe/Berlin', 2026, 2, 29, 2, 30)).toBe('2026-03-29T01:30:00.000Z');
    // The Azores skip 00:00 to 01:00, so the day's midnight is its first moment, 01:00.
    expect(at('Atlantic/Azores', 2026, 2, 29, 0, 0)).toBe('2026-03-29T01:00:00.000Z');
    expect(at('Atlantic/Azores', 2026, 2, 29, 0, 30)).toBe('2026-03-29T01:30:00.000Z');
    // Lord Howe skips half an hour.
    expect(at('Australia/Lord_Howe', 2026, 9, 4, 2, 15)).toBe('2026-10-03T15:45:00.000Z');
  });

  it('takes the first of a repeated time', () => {
    expect(at('America/New_York', 2026, 10, 1, 1, 30)).toBe('2026-11-01T05:30:00.000Z');
    expect(at('Europe/Berlin', 2026, 9, 25, 2, 30)).toBe('2026-10-25T00:30:00.000Z');
    // Santiago repeats 23:xx on the evening it falls back.
    expect(at('America/Santiago', 2026, 3, 4, 23, 30)).toBe('2026-04-05T02:30:00.000Z');
  });

  it('carries a time on a skipped day past it', () => {
    // Kiritimati skipped 31 December 1994 entirely, moving from -10:00 to +14:00.
    expect(at('Pacific/Kiritimati', 1994, 11, 31, 12, 0)).toBe('1994-12-31T22:00:00.000Z');
    expect(zoned('Pacific/Kiritimati', () => Zone.date(new Date('1994-12-31T22:00:00Z')))).toBe(1);
  });

  it('reads offsets with seconds in them, as the browser keeps them', () => {
    const paris = new Date(Date.UTC(1905, 0, 1, 12));
    expect(zoned('Europe/Paris', () => [Zone.minutes(paris), Zone.seconds(paris)])).toEqual([
      9, 21,
    ]);
    expect(zoned('Europe/Paris', () => Zone.offset(paris))).toBe(-9);
    // Monrovia changed from -0:44:30 to UTC at 00:44:30 UTC on 7 January 1972.
    const engine = createZoneEngine('Africa/Monrovia')!;
    expect(engine.offset(Date.UTC(1972, 0, 7, 0, 44, 29))).toBe(-(44 * MINUTE + 30_000));
    expect(engine.offset(Date.UTC(1972, 0, 7, 0, 44, 30))).toBe(0);
  });

  it('refuses a zone Intl does not know', () => {
    expect(createZoneEngine('Mars/Olympus_Mons')).toBeNull();
    expect(createZoneEngine('Asia/Kathmandu')!.name).toBe(
      new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kathmandu' }).resolvedOptions().timeZone,
    );
  });
});

/** Every quarter hour of each month a zone changes its clocks in, and of January and July. */
function momentsOf(year: number): number[] {
  const out: number[] = [];
  for (const month of [0, 2, 3, 6, 8, 9, 10]) {
    for (
      let t = Date.UTC(year, month, 1) - 14 * HOUR;
      t < Date.UTC(year, month + 1, 1);
      t += 15 * MINUTE
    ) {
      out.push(t + 7_777);
    }
  }
  return out;
}

const read = (d: Date) => [
  d.getTime(),
  Zone.year(d),
  Zone.month(d),
  Zone.date(d),
  Zone.day(d),
  Zone.hours(d),
  Zone.minutes(d),
  Zone.seconds(d),
  Zone.milliseconds(d),
  Zone.offset(d),
];

describe.each(ZONES)('in %s, against the browser in that zone', (zone) => {
  it('reads every quarter hour of 2026 as the browser does', () => {
    const moments = momentsOf(2026).map((t) => new Date(t));
    // The layer's local ops are the native getters, so this is the browser reading itself.
    const expected = natively(zone, () => moments.map(read));
    expect(zoned(zone, () => moments.map(read))).toEqual(expected);
  });

  it('builds every quarter-hour wall time of its change months as the browser does', () => {
    const walls: Array<[number, number, number, number, number]> = [];
    for (const month of [2, 3, 8, 9, 10]) {
      for (let d = 1; d <= 31; d++) {
        for (let minute = 0; minute < 24 * 60; minute += 15) {
          walls.push([2026, month, d, Math.floor(minute / 60), minute % 60]);
        }
      }
    }
    // Overflow, a year read as 1900s, and a NaN field.
    walls.push([2026, 1, 30, 25, 70], [50, 0, 1, 0, 0], [2026, 12, 1, 0, 0], [2026, 0, NaN, 0, 0]);
    const build = () => walls.map((fields) => Zone.at(...fields).getTime());
    expect(zoned(zone, build)).toEqual(natively(zone, build));
  });

  it('sets fields as the browser does, an invalid date and a year from 0 to 99 included', () => {
    const run = () =>
      momentsOf(2026)
        .filter((_, i) => i % 7 === 0)
        .flatMap((t) => {
          const d = () => new Date(t);
          const out: number[] = [];
          let x = d();
          Zone.setHours(x, 2, 30);
          out.push(x.getTime());
          x = d();
          Zone.setHours(x, 0);
          out.push(x.getTime());
          x = d();
          Zone.setDate(x, Zone.date(x) + 1);
          out.push(x.getTime());
          x = d();
          Zone.setMonth(x, Zone.month(x) - 1, 31);
          out.push(x.getTime());
          x = d();
          Zone.setFullYear(x, 50);
          out.push(x.getTime(), Zone.year(x));
          x = d();
          Zone.setMinutes(x, 90, 0, 0);
          out.push(x.getTime());
          x = d();
          Zone.setSeconds(x, 59, 999);
          Zone.setMilliseconds(x, 1);
          out.push(x.getTime());
          x = new Date(NaN);
          Zone.setHours(x, 1);
          out.push(x.getTime());
          x = new Date(NaN);
          Zone.setFullYear(x, 2026);
          out.push(x.getTime());
          return out;
        });
    expect(zoned(zone, run)).toEqual(natively(zone, run));
  });

  it('parses strings as the browser does, a wall time with no zone read in the zone', () => {
    const texts = [
      '2026-03-08T02:30',
      '2026-03-29T02:30:00',
      '2026-03-29T00:30',
      '2026-10-25T02:30:00.1234',
      '2026-11-01T01:30',
      '2026-04-04T23:30',
      '2026-10-04T02:15',
      '2026-02-30T10:00',
      '2026-01-01T24:00',
      '2026-01-01T24:00:01',
      '2026-01-01 10:00',
      '2026-01-01t10:00',
      '0050-06-01T12:00',
      '+002026-07-01T12:00',
      '2026-01-01',
      '2026-01',
      '2026',
      '2026-01-01T10:00Z',
      '2026-01-01T10:00:00+05:45',
      '2026-01-01T10:00:00-0300',
      '2026-01-01 10:00:00+01:00',
      'not a date',
    ];
    const run = () => texts.map((text) => Zone.parse(text).getTime());
    expect(zoned(zone, run)).toEqual(natively(zone, run));
  });

  it('agrees on the same calendar day as the browser does, invalid dates included', () => {
    const moments = momentsOf(2026).filter((_, i) => i % 5 === 0);
    const run = () => [
      ...moments.map((t) => Zone.sameDay(new Date(t), new Date(t + 6 * HOUR))),
      Zone.sameDay(new Date(NaN), new Date(NaN)),
      Zone.sameDay(new Date(NaN), new Date(moments[0])),
    ];
    expect(zoned(zone, run)).toEqual(natively(zone, run));
  });

  it('sets a year as written, a fraction and an overflow into another century included', () => {
    const run = () =>
      [
        (d: Date) => Zone.setFullYear(d, -0.5),
        (d: Date) => Zone.setFullYear(d, 50, -2400),
        (d: Date) => Zone.setFullYear(d, 1905, 0, 1),
        (d: Date) => Zone.setMonth(d, -12 * 120),
      ].map((set) => {
        const d = new Date(Date.UTC(2026, 5, 15, 12, 34, 56, 789));
        set(d);
        return d.getTime();
      });
    expect(zoned(zone, run)).toEqual(natively(zone, run));
  });
});

describe("visibility.ts's own engine", () => {
  it.each(ZONES)('builds the same moments in %s', (zone) => {
    const engine = createZoneEngine(zone)!;
    const differ: string[] = [];
    for (const month of [2, 3, 8, 9, 10]) {
      for (let day = 1; day <= 31; day++) {
        for (let minute = 0; minute < 24 * 60; minute += 15) {
          const ms = minute * MINUTE;
          const own = engine.instant(Date.UTC(2026, month, day, 0, 0, 0, ms));
          if (own !== zonedInstant(zone, 2026, month, day, ms)) {
            differ.push(`${month + 1}/${day} ${minute}`);
          }
        }
      }
    }
    expect(differ).toEqual([]);
  });
});

describe('local mean time, against the browser in that zone', () => {
  it.each([
    ['Europe/Paris', 1905],
    ['America/New_York', 1880],
    ['Africa/Monrovia', 1972],
    ['Europe/Dublin', 1916],
    ['Europe/Amsterdam', 1937],
  ])('reads and builds %s in %i as the browser does', (zone, year) => {
    const moments = momentsOf(year)
      .filter((_, i) => i % 3 === 0)
      .map((t) => new Date(t));
    const run = () => [
      ...moments.map(read),
      ...moments.map((d) => Zone.at(Zone.year(d), Zone.month(d), Zone.date(d), 12, 0).getTime()),
    ];
    expect(zoned(zone, run)).toEqual(natively(zone, run));
  });
});

describe('a string in a form other than ISO 8601', () => {
  it('is read as the browser reads it, which is the one place the browser zone remains', () => {
    const texts = ['Jan 5 2026 10:00', 'March 8, 2026 02:30', '2026-01-05 10:00 EST', '2026-1-05'];
    const browser = texts.map((text) => new Date(text).getTime());
    expect(zoned('Europe/Berlin', () => texts.map((text) => Zone.parse(text).getTime()))).toEqual(
      browser,
    );
  });
});

describe('the layer on the browser zone', () => {
  it('is the native call, an explicit undefined field included', () => {
    expect(Zone.key()).toBe('');
    expect(Zone.at(2026, 0, undefined).getTime()).toBeNaN();
    expect(Zone.at(2026, 0).getTime()).toBe(new Date(2026, 0).getTime());
    const d = new Date(2026, 5, 1, 12);
    expect(Zone.setHours(d, 3, undefined)).toBeNaN();
  });

  it('builds Intl options without a zone, and with the card zone named for another', () => {
    const options = { hour: 'numeric' } as const;
    expect(Zone.intl(options)).toBe(options);
    expect(zoned('Asia/Kathmandu', () => Zone.intl(options))).toEqual({
      hour: 'numeric',
      timeZone: createZoneEngine('Asia/Kathmandu')!.name,
    });
  });

  it('tells listeners of each switch, and counts it', () => {
    let told = 0;
    const stop = Zone.onChange(() => told++);
    const before = Zone.currentRevision();
    const engine = createZoneEngine('Asia/Kathmandu')!;
    Zone.use(engine);
    Zone.use(engine);
    Zone.use(undefined);
    stop();
    Zone.use(engine);
    expect(told).toBe(2);
    expect(Zone.currentRevision()).toBe(before + 3);
  });
});
