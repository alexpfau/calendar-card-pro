/**
 * A load for more days than the card draws asks only for the days it does not hold
 * (`events.ts` › `widening`), as − and + in the mode menu do: the answer is laid after the events
 * held, and the whole is kept as one load of the longer window.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import * as LiveCalendars from '../src/utils/live-calendars';

const event = (summary: string, from: number, days = 0, more: object = {}) => ({
  uid: summary,
  summary,
  start: { dateTime: `2026-06-${from}T09:00:00Z` },
  end: { dateTime: `2026-06-${from + days}T10:00:00Z` },
  ...more,
});

/** Wednesday, June 17: a trip over the third day's end, and an event on the fifth. */
let calendars: Record<string, ReturnType<typeof event>[] | Error>;
let asked: string[];

const hass = {
  states: {},
  locale: { language: 'en' },
  callApi: (_: string, path: string) => {
    const [, id, start, end] = /calendars\/([^?]+)\?start=([^&]+)&end=(.+)/.exec(path)!;
    asked.push(`${id} ${start.slice(0, 10)} ${end.slice(0, 10)}`);
    const held = calendars[id];
    if (held instanceof Error) return Promise.reject(held);
    return Promise.resolve(
      held.filter((each) => each.end.dateTime > start && each.start.dateTime < end),
    );
  },
} as unknown as Types.Hass;

const days = (days_to_show: number, extra: object = {}) =>
  buildConfig({ entities: ['calendar.anna', 'calendar.ben'], days_to_show, ...extra });
const summaries = ({ raw }: Types.EventFetchResult) => raw!.map((each) => each.summary).sort();

const load = (config: Types.Config, held?: EventUtils.HeldLoad) =>
  EventUtils.fetchEventData(
    hass,
    config,
    `load-${config.days_to_show}`,
    'network',
    0,
    undefined,
    'persistent',
    undefined,
    undefined,
    held,
  );
const three = { config: days(3), instanceId: 'load-3' };

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
  vi.stubGlobal('localStorage', memoryStorage());
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  asked = [];
  calendars = {
    'calendar.anna': [event('Dentist', 17), event('Trip', 19, 2), event('Concert', 21)],
    'calendar.ben': [event('Football', 18), event('Recycling', 21)],
  };
  await load(three.config);
  asked = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a load for more days', () => {
  it('asks for the missing days alone, and holds the whole window once', async () => {
    const result = await load(days(5), three);
    expect(asked).toEqual([
      'calendar.anna 2026-06-20 2026-06-22',
      'calendar.ben 2026-06-20 2026-06-22',
    ]);
    // The trip is in both answers, and drawn once.
    expect(summaries(result)).toEqual(['Concert', 'Dentist', 'Football', 'Recycling', 'Trip']);
    asked = [];
    const again = await EventUtils.fetchEventData(hass, days(5), 'load-5', 'cache');
    expect([summaries(again), asked]).toEqual([summaries(result), []]);
  });

  it('asks for nothing where it holds more than it needs', async () => {
    const result = await load(days(2), three);
    expect([asked, summaries(result)]).toEqual([[], ['Dentist', 'Football', 'Trip']]);
  });

  it('is as old as the days it started from', async () => {
    const before = Date.now();
    vi.setSystemTime(before + 60_000);
    const result = await load(days(5), three);
    expect([result.fetchedAt, result.lastSuccess!['calendar.anna']]).toEqual([before, before]);
  });

  it('takes the newer answer for an event over both', async () => {
    calendars['calendar.anna'] = [event('Trip', 19, 2, { location: 'Lake' })];
    const trips = (await load(days(5), three)).raw!.filter((each) => each.summary === 'Trip');
    expect(trips.map((each) => each.location)).toEqual(['Lake']);
  });

  it('keeps what it holds of a calendar that fails to say more, and names it', async () => {
    calendars['calendar.ben'] = new Error('Unavailable');
    const result = await load(days(5), three);
    expect(result.failedEntities).toEqual(['calendar.ben']);
    expect(summaries(result)).toEqual(['Concert', 'Dentist', 'Football', 'Trip']);
  });

  const all = ['calendar.anna 2026-06-17 2026-06-22', 'calendar.ben 2026-06-17 2026-06-22'];

  it.each([
    ['the days held are due again', () => vi.setSystemTime(Date.now() + 24 * 3600_000 - 1), {}],
    [
      'a write expired them',
      () => EventUtils.expireStoredCalendars((ids) => ids.includes('calendar.anna')),
      {},
    ],
    ['it starts on another day', () => undefined, { start_date: '2026-06-16' }],
  ])('asks for every day where %s', async (_, change, extra) => {
    change();
    const config = days(5, extra);
    await load(config, three);
    expect(asked).toHaveLength(2);
    const [, from] = asked[0].split(' ');
    expect(from).not.toBe('2026-06-20');
  });

  it('asks for every day where a calendar is live, whose subscription answers for all', async () => {
    vi.spyOn(LiveCalendars, 'peek').mockReturnValue({
      state: 'live',
      fingerprint: '',
      version: 1,
      reconnecting: false,
    });
    await load(days(5), three);
    expect(asked).toEqual(all);
  });
});
