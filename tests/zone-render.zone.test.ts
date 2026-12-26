/**
 * What the card draws in a time zone other than the browser's does not depend on the browser's
 * zone (backlog item 900). Each layout is drawn with the card in a server zone twice, the browser
 * moved between the two to a zone that puts the same moments on other days (`process.env.TZ`,
 * which Node reads at once); a native reading anywhere in the render reads the browser and
 * differs. A mounted card cannot be imported afresh, its element would be defined twice, so this
 * is the render's check where `differential` is the pure functions'. And on the browser's own
 * zone, the engine draws byte for byte what the native methods draw. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOutMonthList } from './helpers/month-geometry';
import { serializeNodes } from './helpers/zero-impact';
import { BROWSER_ZONE } from './helpers/zone-pairs';
import { memoryStorage } from './memory-storage';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const HOUR = 3_600_000;
const ANNA = 'calendar.anna';
const ANCHORS = ['2026-01-14T23:30:00Z', '2026-03-29T01:00:00Z', '2026-11-01T06:00:00Z'];
const SERVERS = ['Europe/Berlin', 'America/New_York', 'Asia/Kathmandu', 'Pacific/Kiritimati'];
const LAYOUTS: ReadonlyArray<Record<string, unknown>> = [
  { view: 'list', split_multiday_events: true, show_countdown: true, show_week_numbers: 'iso' },
  { view: 'column' },
  { view: 'grid', time_grid: { start_time: '00:00', end_time: '24:00' } },
  { view: 'month' },
];

/** A browser zone that puts the anchors on other days than the project's own. */
const OTHER_BROWSER =
  BROWSER_ZONE === 'Pacific/Kiritimati' ? 'Pacific/Honolulu' : 'Pacific/Kiritimati';

function eventsAround(anchor: number): Array<Record<string, unknown>> {
  const utcKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const day = Date.parse(`${utcKey(anchor)}T00:00:00Z`);
  return [
    ...(
      [
        [-6, 1, 'Dinner'],
        [1, 0.75, 'Call'],
        [3.5, 1, 'Late show'],
        [4, 8, 'Night shift'],
        [6, 25, 'Retreat'],
        [30, 49, 'Conference'],
      ] as const
    ).map(([from, hours, summary]) => ({
      summary,
      start: { dateTime: new Date(anchor + from * HOUR).toISOString() },
      end: { dateTime: new Date(anchor + (from + hours) * HOUR).toISOString() },
    })),
    {
      summary: 'Trip',
      start: { date: utcKey(day + 86_400_000) },
      end: { date: utcKey(day + 4 * 86_400_000) },
    },
  ];
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];
  constructor(
    readonly callback: (
      entries: Array<{ target: Element; contentRect: { width: number; height: number } }>,
    ) => void,
  ) {
    RecordingResizeObserver.instances.push(this);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  updateComplete: Promise<boolean>;
  updateEvents(mode?: unknown): Promise<void>;
};

async function settle(card: Card): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
}

/** One layout drawn at an anchor, as serialized DOM and the windows it asked for. */
async function drawn(anchor: number, layout: Record<string, unknown>): Promise<string> {
  RecordingResizeObserver.instances = [];
  vi.stubGlobal('localStorage', memoryStorage());
  vi.setSystemTime(anchor);
  const asked: string[] = [];
  const events = eventsAround(anchor);
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ entities: [ANNA], days_to_show: 5, show_empty_days: true, ...layout });
  card.hass = {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } } },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
        message.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => {}),
      ),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
    },
    callWS: vi.fn().mockResolvedValue({}),
    localize: (name: string) => name,
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
    callApi: vi.fn((_method: string, path: string) => {
      asked.push(path);
      return Promise.resolve(events.map((event) => ({ ...event })));
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  for (const observer of RecordingResizeObserver.instances) {
    observer.callback([{ target: card, contentRect: { width: 1100, height: 0 } }]);
  }
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle(card);
  const dom = serializeNodes([...card.shadowRoot!.childNodes]);
  card.remove();
  expect(dom).toContain('Trip');
  return [dom, ...asked].join('\n');
}

const originalResizeObserver = globalThis.ResizeObserver;
let unlayOut: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  unlayOut = layOutMonthList({ room: 400 });
});

afterEach(() => {
  Zone.use(undefined);
  process.env.TZ = BROWSER_ZONE;
  unlayOut();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe.each(SERVERS)('the card in %s', (server) => {
  it('draws every layout the same from two browsers in other zones', async () => {
    Zone.use(createZoneEngine(server)!);
    const runs: string[][] = [];
    for (const browser of [BROWSER_ZONE, OTHER_BROWSER]) {
      process.env.TZ = browser;
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
        new Intl.DateTimeFormat('en-US', { timeZone: browser }).resolvedOptions().timeZone,
      );
      const run: string[] = [];
      for (const anchor of ANCHORS) {
        for (const layout of LAYOUTS) run.push(await drawn(Date.parse(anchor), layout));
      }
      runs.push(run);
    }
    expect(runs[1]).toEqual(runs[0]);
  });
});

it("draws on the browser's own zone through the engine what the native methods draw", async () => {
  const native: string[] = [];
  for (const anchor of ANCHORS) {
    for (const layout of LAYOUTS) native.push(await drawn(Date.parse(anchor), layout));
  }
  Zone.use(createZoneEngine(BROWSER_ZONE)!);
  const zoned: string[] = [];
  for (const anchor of ANCHORS) {
    for (const layout of LAYOUTS) zoned.push(await drawn(Date.parse(anchor), layout));
  }
  expect(zoned).toEqual(native);
});
