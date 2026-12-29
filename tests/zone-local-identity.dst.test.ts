/**
 * The card on the browser's own time zone does exactly what it did before the time-zone layer
 * existed (backlog item 900, #1496).
 *
 * Home Assistant's profile can ask for the server's time zone. The card honors that through one
 * layer (`src/utils/zone.ts`), and while the zone is the browser's own, which is every card on the
 * default profile, the layer calls the very native `Date` methods the card called before. This file
 * holds that to a record: per zone, what the card drew in every layout, which windows it fetched,
 * the cache keys it stored, and what its day helpers, form helpers, repeat rules and to-do writes
 * returned, around each zone's clock changes.
 *
 * The records were taken on `fd0c3cd6`, before the layer existed, and are never re-recorded by
 * the change that adds the layer: a difference means the default path moved. Read the case it
 * names and fix the code, not the record. To take a record afresh, deliberately and for a reason
 * the pull request states: `ZONE_IDENTITY_RECORD=1 npx vitest run tests/zone-local-identity.dst.test.ts`.
 *
 * Every instant is written in UTC, so each zone puts the same events on its own days. Names are
 * invented.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOutMonthList } from './helpers/month-geometry';
import { serializeNodes } from './helpers/zero-impact';
import { memoryStorage } from './memory-storage';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as Times from '../src/interaction/event-times';
import * as RRule from '../src/interaction/rrule';
import { parseDue } from '../src/todos/due';
import { localIso } from '../src/todos/writes';
import { utcCalendarDay } from '../src/translations/intl-locales';
import * as Dates from '../src/utils/dates';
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

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const RECORD = process.env.ZONE_IDENTITY_RECORD === '1';
const RECORD_FILE = join(
  __dirname,
  'fixtures',
  'zone-identity',
  `${ZONE.replace(/\//g, '_')}.json`,
);

/** Moments the card is looked at: a plain winter night, and the eve of each zone's changes. */
const ANCHORS: ReadonlyArray<[string, string]> = [
  ['winter-midnight', '2026-01-14T23:30:00Z'],
  ['us-spring', '2026-03-07T20:00:00Z'],
  ['eu-spring', '2026-03-28T20:00:00Z'],
  ['au-autumn', '2026-04-04T10:00:00Z'],
  ['au-spring', '2026-10-03T10:00:00Z'],
  ['eu-autumn', '2026-10-24T20:00:00Z'],
  ['us-autumn', '2026-10-31T20:00:00Z'],
];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ANNA = 'calendar.anna';

/** A UTC `YYYY-MM-DD`. */
const utcKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Anna's events around an anchor: timed ones across midnights, all-day ones across the change. */
function eventsAround(anchor: number): Array<Record<string, unknown>> {
  const timed: Array<[number, number, string]> = [
    [-30, 1, 'Yoga'],
    [-6, 1, 'Dinner'],
    [1, 0.75, 'Call'],
    [3.5, 1, 'Late show'],
    [4, 8, 'Night shift'],
    [6, 25, 'Retreat'],
    [26, 1, 'Breakfast'],
    [30, 49, 'Conference'],
    [52, 2, 'Lunch'],
  ];
  const day = Date.parse(`${utcKey(anchor)}T00:00:00Z`);
  const allDay: Array<[number, number, string]> = [
    [0, 1, 'Holiday'],
    [1, 3, 'Trip'],
    [-1, 7, 'Fair'],
    [3, 1, 'Birthday'],
  ];
  return [
    ...timed.map(([from, hours, summary]) => ({
      summary,
      start: { dateTime: new Date(anchor + from * HOUR).toISOString() },
      end: { dateTime: new Date(anchor + (from + hours) * HOUR).toISOString() },
    })),
    ...allDay.map(([from, days, summary]) => ({
      summary,
      start: { date: utcKey(day + from * DAY) },
      end: { date: utcKey(day + (from + days) * DAY) },
    })),
  ];
}

/** The windows the card asked for, as Home Assistant received them. */
let asked: string[] = [];

function hass(anchor: number): Types.Hass {
  const events = eventsAround(anchor);
  return {
    states: {
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', supported_features: 7 },
      },
    },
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
    formatEntityState: (_stateObj: unknown, value?: string) => String(value ?? ''),
    callApi: vi.fn((_method: string, path: string) => {
      asked.push(path);
      return Promise.resolve(events.map((event) => ({ ...event })));
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  updateEvents(force?: boolean): Promise<void>;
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

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
}

/**
 * Each layout, and List with the options that read the clock most. A List names each month since
 * backlog item 1036, which these records are older than, so its cards leave the name out.
 */
const LAYOUTS: ReadonlyArray<[string, Record<string, unknown>]> = [
  ['list', { view: 'list', month_separator_label: false }],
  [
    'list-split',
    {
      view: 'list',
      month_separator_label: false,
      split_multiday_events: true,
      show_countdown: true,
      show_week_numbers: 'iso',
    },
  ],
  ['column', { view: 'column' }],
  ['grid', { view: 'grid', scroll: 'off', time_grid: { start_time: '00:00', end_time: '24:00' } }],
  ['month', { view: 'month' }],
];

async function drawn(anchor: number, config: Record<string, unknown>): Promise<string> {
  RecordingResizeObserver.instances = [];
  const storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  asked = [];
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    entities: [ANNA],
    days_to_show: 7,
    show_empty_days: true,
    first_day_of_week: 'monday',
    // The default when the records were taken. A day's tap opens the day since backlog item 772,
    // which is no time zone's doing.
    day_tap_action: { action: 'none' },
    ...config,
  });
  card.hass = hass(anchor);
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  for (const observer of RecordingResizeObserver.instances) {
    observer.callback([{ target: card, contentRect: { width: 1100, height: 0 } }]);
  }
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle(card);
  const dom = serializeNodes([...card.shadowRoot!.childNodes]);
  // A card still loading, or drawing no events, would record nothing worth keeping.
  expect(dom).toContain('Trip');
  expect(dom).toMatch(/Conference|Night shift|Retreat/);
  const keys = Object.keys(storageSnapshot(storage)).sort();
  card.remove();
  return [dom, ...asked.map((path) => `asked ${path}`), ...keys.map((k) => `key ${k}`)].join('\n');
}

function storageSnapshot(storage: Storage): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)!;
    out[name] = storage.getItem(name) ?? '';
  }
  return out;
}

const iso = (date: Date | undefined): string =>
  date === undefined ? 'undefined' : Number.isNaN(date.getTime()) ? 'NaN' : date.toISOString();

/** The day helpers, every half hour across two days from 12 hours before an anchor. */
function dayHelpers(anchor: number): string {
  const lines: string[] = [];
  for (let at = anchor - 12 * HOUR; at <= anchor + 36 * HOUR; at += HOUR / 2) {
    const d = new Date(at);
    const span = (hours: number) =>
      Dates.reachesFullDay(d, new Date(at + hours * HOUR)) ? 'Y' : 'n';
    const full = Dates.fullDaySpan(
      { dateTime: d.toISOString() },
      { dateTime: new Date(at + 30 * HOUR).toISOString() },
    );
    lines.push(
      [
        d.toISOString(),
        iso(Dates.startOfDay(d)),
        iso(Dates.addDays(d, 1)),
        iso(Dates.addDays(d, -1)),
        iso(Dates.addDaysKeepingTime(d, 1)),
        iso(Dates.addDaysKeepingTime(d, -1)),
        Dates.getLocalDateKey(d),
        Dates.getCalendarDayDiff(d, new Date(at + 40 * HOUR)),
        Dates.wallClock(d),
        span(23) + span(24) + span(25),
        full ? `${iso(full.first)}/${full.days}` : 'null',
        iso(Dates.parseAllDayDate(Dates.getLocalDateKey(d))),
        iso(utcCalendarDay(d)),
      ].join(' '),
    );
  }
  return lines.join('\n');
}

/** The add and edit form's helpers, and the repeat rules and to-do writes built from them. */
function formHelpers(anchor: number): string {
  const lines: string[] = [];
  for (let at = anchor - 6 * HOUR; at <= anchor + 30 * HOUR; at += HOUR) {
    const d = new Date(at);
    const times = Times.timesFromEntry(d.toISOString(), new Date(at + 2 * HOUR).toISOString())!;
    const key = Dates.getLocalDateKey(d);
    const tomorrow = Dates.getLocalDateKey(Dates.addDays(d, 1));
    const allDay = Times.setAllDay(times, true, 9);
    const back = Times.setAllDay(allDay, false, 9);
    lines.push(
      [
        d.toISOString(),
        Times.timeValue(d),
        Times.dateValue(d),
        iso(Times.parseDate(key)),
        iso(Times.withDate(d, tomorrow)),
        iso(Times.withTime(d, '02:30')),
        iso(Times.withTime(d, '23:59')),
        JSON.stringify(Times.writeTimes(times)),
        JSON.stringify(Times.writeTimes(allDay)),
        JSON.stringify(Times.writeTimes(back)),
        JSON.stringify(Times.writeTimes(Times.moveStart(times, Dates.addDays(d, 1)))),
        JSON.stringify(Times.writeTimes(Times.moveStart(times, new Date(at + 26 * HOUR), 'date'))),
        JSON.stringify(Times.timesFromEntry(key, tomorrow)),
        ...(['daily', 'weekly', 'monthly', 'yearly'] as const).map((freq) =>
          RRule.buildRRule(RRule.defaultRule(freq, d), { allDay: false, start: d }),
        ),
        RRule.buildRRule(
          { ...RRule.defaultRule('weekly', d), end: RRule.defaultEnd('on', 'weekly', d) },
          { allDay: false, start: d },
        ),
        RRule.buildRRule(
          { ...RRule.defaultRule('weekly', d), end: RRule.defaultEnd('on', 'weekly', d) },
          { allDay: true, start: Dates.startOfDay(d) },
        ),
        JSON.stringify(RRule.monthlyOptions(d)),
        localIso(at),
      ].join(' | '),
    );
  }
  return lines.join('\n');
}

/** To-do dues as providers send them, the date-only placeholder among them. */
function dues(anchor: number): string {
  const day = utcKey(anchor);
  const texts = [
    day,
    `${day}T23:59:59Z`,
    `${day}T23:59:59+01:00`,
    `${day}T23:59:59-05:00`,
    `${day}T23:59:59+10:00`,
    `${day}T18:59:59-05:00`,
    `${day}T22:59:59Z`,
    `${day}T23:59:59.000Z`,
    `${day}T23:59:59.500Z`,
    `${day}T23:59:59`,
    `${day}T09:30`,
    `${day}T02:30:00`,
  ];
  return texts
    .flatMap((text) =>
      [false, true].map((stores) => `${text} ${stores} ${JSON.stringify(parseDue(text, stores))}`),
    )
    .join('\n');
}

const recorded: Record<string, string> = RECORD
  ? {}
  : existsSync(RECORD_FILE)
    ? (JSON.parse(readFileSync(RECORD_FILE, 'utf8')) as Record<string, string>)
    : {};
const taken: Record<string, string> = {};

/** Hashes an output and checks it against the record, or records it. */
function check(name: string, output: string): void {
  const hash = createHash('sha256').update(output).digest('hex');
  taken[name] = hash;
  if (RECORD) return;
  expect(hash, `${name} differs from the record taken before the time-zone layer`).toBe(
    recorded[name],
  );
}

const originalResizeObserver = globalThis.ResizeObserver;
let unlayOut: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  RecordingResizeObserver.instances = [];
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  unlayOut = layOutMonthList({ room: 400 });
});

afterEach(() => {
  unlayOut();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
});

afterAll(() => {
  if (!RECORD) return;
  mkdirSync(join(__dirname, 'fixtures', 'zone-identity'), { recursive: true });
  writeFileSync(RECORD_FILE, `${JSON.stringify(taken, null, 2)}\n`);
});

it('runs under a zone that observes DST, against a record for that zone', () => {
  expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
    new Date(2026, 6, 1).getTimezoneOffset(),
  );
  if (!RECORD) expect(Object.keys(recorded).length).toBeGreaterThan(0);
});

describe.each(ANCHORS)('at %s', (name, when) => {
  const anchor = Date.parse(when);

  it('keeps the day helpers', () => check(`${name} days`, dayHelpers(anchor)));
  it('keeps the form helpers, repeat rules and to-do writes', () =>
    check(`${name} forms`, formHelpers(anchor)));
  it('keeps to-do dues', () => check(`${name} dues`, dues(anchor)));

  it.each(LAYOUTS)('keeps what %s draws, fetches and stores', async (layout, config) => {
    vi.setSystemTime(new Date(anchor));
    check(`${name} ${layout}`, await drawn(anchor, config));
  });
});

it('checked every recorded case', () => {
  if (RECORD) return;
  expect(Object.keys(taken).sort()).toEqual(Object.keys(recorded).sort());
});
