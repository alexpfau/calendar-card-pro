/**
 * Shared harness for `*.zone.test.ts` (backlog item 900): a card reading days in a time zone other
 * than the browser's must read them exactly as a browser running in that zone does.
 *
 * Each file runs under every project, so the browser's zone is `unit`'s UTC and each DST
 * project's. Inside, {@link SERVER_ZONES} are the zones Home Assistant's profile can ask for. For
 * each pair, {@link differential} runs the same function twice, each time in a fresh module graph
 * so no formatter or cache built in one zone survives into the other:
 *
 * - expected: the browser moved into the server's zone (`process.env.TZ`, which Node reads at
 *   once), the layer on the browser's own zone, i.e. the native `Date` methods;
 * - actual: the browser in its own zone, the layer drawing in the server's zone through the engine.
 *
 * The two share no zone code, V8's own time-zone data against `Intl`, and each side asserts the
 * zone it ran in, so a restore that never happened cannot make both run in one.
 */
import { expect, vi } from 'vitest';

/**
 * The zones Home Assistant's profile can ask for here: the five test zones for their changes,
 * UTC for none, Kathmandu for a quarter-hour offset and Kiritimati for the farthest east.
 */
export const SERVER_ZONES = [
  'UTC',
  'Europe/Berlin',
  'Australia/Sydney',
  'America/New_York',
  'Atlantic/Azores',
  'America/Santiago',
  'Asia/Kathmandu',
  'Pacific/Kiritimati',
] as const;

/** The browser's zone, as this project runs it. */
export const BROWSER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

const canonical = (zone: string): string =>
  new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;

/** Whether a server zone is the browser's own, which the card draws without the engine. */
export const isBrowserZone = (zone: string): boolean => canonical(zone) === canonical(BROWSER_ZONE);

/** What a run is handed: the layer and the engine, from its own module graph. */
export interface ZoneRun {
  Zone: typeof import('../../src/utils/zone');
  createZoneEngine: typeof import('../../src/zone/engine').createZoneEngine;
}

/**
 * Runs `compute` natively in the server zone and through the engine from the browser's zone, and
 * returns both results.
 *
 * @param server - The zone Home Assistant's profile asks for
 * @param compute - Imports what it tests itself, after the run has set the zone up
 * @returns What each run computed
 */
export async function differential<T>(
  server: string,
  compute: (run: ZoneRun) => Promise<T>,
): Promise<{ expected: T; actual: T }> {
  const fresh = async (): Promise<ZoneRun> => {
    vi.resetModules();
    return {
      Zone: await import('../../src/utils/zone'),
      createZoneEngine: (await import('../../src/zone/engine')).createZoneEngine,
    };
  };

  const before = process.env.TZ;
  let expected: T;
  process.env.TZ = server;
  try {
    expect(canonical(Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(canonical(server));
    const run = await fresh();
    expect(run.Zone.key()).toBe('');
    expected = await compute(run);
  } finally {
    process.env.TZ = before;
  }

  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(BROWSER_ZONE);
  const run = await fresh();
  run.Zone.use(run.createZoneEngine(server)!);
  expect(run.Zone.key()).toBe(canonical(server));
  const actual = await compute(run);
  run.Zone.use(undefined);
  return { expected, actual };
}

/**
 * Moments around a UTC instant, every half hour for two days, each nudged off the half hour so a
 * reading of minutes and seconds is tested too.
 *
 * @param anchor - The middle moment
 * @returns Epoch milliseconds
 */
export function halfHoursAround(anchor: string): number[] {
  const middle = Date.parse(anchor);
  const out: number[] = [];
  for (let at = middle - 24 * 3_600_000; at <= middle + 24 * 3_600_000; at += 1_800_000) {
    out.push(at + 61_007);
  }
  return out;
}

/**
 * Midnights and changes that matter to some pair: each test zone's two changes in 2026, Santiago's
 * included, and a plain January night.
 */
export const ANCHORS = [
  '2026-01-14T23:30:00Z',
  '2026-03-08T07:00:00Z',
  '2026-03-29T01:00:00Z',
  '2026-04-04T16:00:00Z',
  '2026-04-05T03:00:00Z',
  '2026-09-06T04:00:00Z',
  '2026-10-03T16:00:00Z',
  '2026-10-25T01:00:00Z',
  '2026-11-01T06:00:00Z',
];
