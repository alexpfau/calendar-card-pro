/**
 * The load behind Year (`src/year/events.ts`) and what it shares with a search
 * (`src/interaction/wide-events.ts`): what is asked when, and what a viewer sees of the answers.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config/config';
import type { CalendarEventData, Config, EntityConfig, Hass } from '../src/config/types';
import { advanceWriteGeneration } from '../src/utils/events';
import * as LiveCalendars from '../src/utils/live-calendars';
import { YearEvents, isSource, lastsADay } from '../src/year/events';

const NOW = new Date('2026-12-25T12:00:00').getTime();
const MINUTE = 60_000;
const NOTHING = {
  hidden: new Set<string>(),
  visibility: { hidden: new Set(), calendars: new Set() },
};
const viewer = (more = {}) =>
  ({ ...NOTHING, ...more }) as unknown as Parameters<YearEvents['events']>[0];

const window = (year = 2026) => ({
  start: new Date(year, 11, 1),
  end: new Date(year + 1, 11, 1),
  days: 365,
  key: `${year}-12-01`,
});
const configOf = (...entities: Array<string | Partial<EntityConfig>>) =>
  ({ ...DEFAULT_CONFIG, entities }) as Config;
const allDay = (summary: string, from: string, to: string) =>
  ({ summary, start: { date: from }, end: { date: to } }) as CalendarEventData;
const TRIP = allDay('Trip', '2027-01-15', '2027-01-18');
const DENTIST = {
  summary: 'Dentist',
  start: { dateTime: '2027-01-15T10:00:00' },
  end: { dateTime: '2027-01-15T11:00:00' },
} as CalendarEventData;

/** What was asked and not yet answered, by calendar. */
let asked: Array<{
  id: string;
  year: string;
  answer(events: unknown): Promise<void>;
  fail(): Promise<void>;
}>;
let hass: Hass;
const live = new Map<string, number>();
const heard = vi.fn();
let years: YearEvents;

const settled = () => vi.advanceTimersByTimeAsync(0);
const ids = () => asked.map(({ id }) => id);
const answerAll = async (events: unknown = [TRIP]) => {
  for (const each of asked.splice(0)) await each.answer(events);
};
const show = (config: Config, more: { year?: number; sources?: string[] } = {}) =>
  years.show([{ hass, config, window: window(more.year), sources: more.sources }], Date.now());

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  live.clear();
  vi.spyOn(LiveCalendars, 'eventChanges').mockImplementation((of) =>
    [...of].reduce((sum, id) => sum + (live.get(id) ?? 0), 0),
  );
  asked = [];
  hass = {
    callApi: (_method: string, path: string) =>
      new Promise((resolve, reject) => {
        const [, id, start] = /calendars\/(.*)\?start=(\d{4})/.exec(path)!;
        asked.push({
          id,
          year: start,
          answer: (events) => (resolve(events), settled().then(() => undefined)),
          fail: () => (reject(new Error('gone')), settled().then(() => undefined)),
        });
      }),
  } as unknown as Hass;
  heard.mockClear();
  years = new YearEvents(heard);
});
afterEach(() => {
  years.leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('asks nothing until a year is shown, then each calendar once, those it draws first', async () => {
  const config = configOf('calendar.office', 'calendar.family', { entity: 'calendar.family' });
  expect(asked).toEqual([]);
  show(config, { sources: ['calendar.family'] });
  expect(ids()).toEqual(['calendar.family', 'calendar.office']);
  expect(years.loading).toBe(true);
  await asked[0].answer([TRIP]);
  expect([years.loading, heard.mock.calls.length]).toEqual([false, 1]);
  await asked[1].answer([DENTIST]);
  show(config, { sources: ['calendar.family'] });
  expect(asked).toHaveLength(2);
});

it('keeps what every calendar sent, and draws what its own ones have of a day or longer', async () => {
  const config = configOf('calendar.family', 'calendar.office');
  show(config, { sources: ['calendar.family'] });
  await answerAll([TRIP, DENTIST]);
  const events = years.events(viewer());
  expect(events.map(({ summary, _entityId }) => `${_entityId} ${summary}`)).toEqual([
    'calendar.family Trip',
    'calendar.family Dentist',
    'calendar.office Trip',
    'calendar.office Dentist',
  ]);
  const drawn = years.drawn(events);
  expect(drawn.map(({ summary, _entityId }) => [_entityId, summary])).toEqual([
    ['calendar.family', 'Trip'],
  ]);
});

it('leaves out what the filter and an entry’s conditions hide, without asking', async () => {
  const conditions = [{ condition: 'user', users: ['u'] }];
  const config = configOf('calendar.family', { entity: 'calendar.office', visibility: conditions });
  show(config);
  await answerAll();
  const seen = (more: object) => years.events(viewer(more)).map(({ _entityId }) => _entityId);
  expect(seen({})).toEqual(['calendar.family', 'calendar.office']);
  expect(seen({ hidden: new Set(['calendar.family']) })).toEqual(['calendar.office']);
  const { entryKey } = await import('../src/utils/visibility');
  const visibility = {
    hidden: new Set([entryKey('calendar.office', conditions)]),
    calendars: new Set(),
  };
  expect(seen({ visibility })).toEqual(['calendar.family']);
  expect(asked).toEqual([]);
});

it('keeps four years, and asks a fifth anew', async () => {
  const config = configOf('calendar.family');
  for (const year of [2026, 2027, 2028, 2029, 2026]) {
    show(config, { year });
    await answerAll();
  }
  expect(years.events(viewer())).toHaveLength(1);
  show(config, { year: 2030 });
  expect(asked.splice(0)).toHaveLength(1);
  show(config, { year: 2026 });
  expect(asked, 'the year before the last is still there').toHaveLength(0);
  show(config, { year: 2027 });
  expect(asked.map(({ year }) => year)).toEqual(['2027']);
});

it('drops an answer to a year no longer shown from what it says, and keeps it for that year', async () => {
  const config = configOf('calendar.family');
  show(config);
  show(config, { year: 2027 });
  await asked[0].answer([TRIP]);
  expect(heard).not.toHaveBeenCalled();
  expect([years.loading, years.events(viewer())]).toEqual([true, []]);
  show(config);
  expect([years.loading, years.events(viewer()).length, asked.length]).toEqual([false, 1, 2]);
});

it('asks a calendar that failed again, alone, and keeps the others', async () => {
  const config = configOf('calendar.family', 'calendar.office');
  show(config);
  const [family, office] = asked.splice(0);
  await family.answer([TRIP]);
  await office.fail();
  expect([years.failed, years.loading]).toEqual([['calendar.office'], false]);
  years.retry(Date.now(), 'calendar.family');
  expect(asked).toEqual([]);
  years.retry(Date.now(), 'calendar.office');
  expect([ids(), years.failed]).toEqual([['calendar.office'], []]);
  await answerAll();
  expect(years.events(viewer())).toHaveLength(2);
});

it('asks again after the refresh interval, with what is drawn staying meanwhile', async () => {
  const config = { ...configOf('calendar.family'), refresh_interval: 30 } as Config;
  show(config);
  await answerAll();
  vi.setSystemTime(NOW + 31 * MINUTE);
  show(config);
  expect(ids()).toEqual(['calendar.family']);
  expect([years.loading, years.events(viewer()).length]).toEqual([false, 1]);
  await asked[0].fail();
  expect([years.failed, years.events(viewer()).length]).toEqual([['calendar.family'], 1]);
});

it('asks a calendar that was written to at once, and it alone', async () => {
  const config = configOf('calendar.family', 'calendar.office');
  show(config);
  await answerAll();
  advanceWriteGeneration();
  years.changed(['calendar.office'], Date.now());
  expect(ids()).toEqual(['calendar.office']);
  await answerAll([TRIP, DENTIST]);
  show(config);
  expect(asked, 'the other calendar was not written to').toEqual([]);
  expect(years.events(viewer())).toHaveLength(3);
});

it('asks a calendar that keeps changing live once a minute at most', async () => {
  const config = configOf('calendar.family', 'calendar.office');
  show(config);
  await answerAll();
  const change = () => {
    live.set('calendar.family', (live.get('calendar.family') ?? 0) + 1);
    years.changed([], Date.now());
  };
  for (let each = 0; each < 5; each += 1) {
    change();
    await vi.advanceTimersByTimeAsync(5000);
  }
  expect(asked).toEqual([]);
  await vi.advanceTimersByTimeAsync(35_000);
  expect(ids()).toEqual(['calendar.family']);
  await answerAll();
  await vi.advanceTimersByTimeAsync(5 * MINUTE);
  expect(asked, 'nothing changed since').toEqual([]);
  change();
  expect(ids()).toEqual(['calendar.family']);
});

it('asks for nothing once Year is left', async () => {
  show(configOf('calendar.family'));
  await answerAll();
  live.set('calendar.family', 1);
  years.changed([], Date.now());
  years.leave();
  await vi.advanceTimersByTimeAsync(2 * MINUTE);
  years.changed(['calendar.family'], Date.now());
  years.refresh();
  expect([asked, years.events(viewer())]).toEqual([[], []]);
});

it('shows each year its own events, turned back and forth', async () => {
  const config = configOf('calendar.family');
  const seen: string[] = [];
  for (const [year, summary] of [
    [2026, 'Blue'],
    [2027, 'Green'],
    [2026, ''],
    [2027, ''],
  ] as const) {
    show(config, { year });
    await answerAll([allDay(summary, `${year + 1}-03-03`, `${year + 1}-03-04`)]);
    seen.push(
      years
        .events(viewer())
        .map((event) => `${event.summary} ${event.start.date}`)
        .join(),
    );
  }
  const [blue, green] = ['Blue 2027-03-03', 'Green 2028-03-03'];
  expect(seen).toEqual([blue, green, blue, green]);
});

it('counts a calendar’s minute on through turns and redraws, and asks no other', async () => {
  const config = configOf('calendar.anna', 'calendar.ben');
  show(config);
  await answerAll();
  const push = async () => {
    live.set('calendar.anna', (live.get('calendar.anna') ?? 0) + 1);
    years.changed();
    await vi.advanceTimersByTimeAsync(1000);
  };
  await push();
  show(config, { year: 2027 });
  await answerAll();
  for (const year of [2026, 2026, 2026]) {
    show(config, { year });
    await push();
  }
  expect(ids(), 'before its minute').toEqual([]);
  await vi.advanceTimersByTimeAsync(56_000);
  expect(asked.map(({ id, year }) => `${id} ${year}`)).toEqual(['calendar.anna 2026']);
  await answerAll();
  // A write while the year is on screen waits for nothing.
  advanceWriteGeneration();
  years.changed(['calendar.ben']);
  expect(ids()).toEqual(['calendar.ben']);
});

it('asks for nothing in the background, and catches up on return', async () => {
  const config = configOf('calendar.anna', 'calendar.ben');
  show(config);
  await answerAll();
  live.set('calendar.ben', 1);
  years.changed();
  years.rest();
  live.set('calendar.anna', 1);
  years.changed();
  await vi.advanceTimersByTimeAsync(3 * MINUTE);
  expect(ids()).toEqual([]);
  show(config);
  expect(ids()).toEqual(['calendar.anna', 'calendar.ben']);
});

it('asks those that failed again in the order configured', async () => {
  show(configOf('calendar.anna', 'calendar.ben'));
  const [anna, ben] = asked.splice(0);
  await ben.fail();
  await anna.fail();
  years.retry(Date.now());
  expect(ids()).toEqual(['calendar.anna', 'calendar.ben']);
});

it('asks nothing again at a redraw, where a calendar keeps failing', async () => {
  const config = configOf('calendar.family');
  show(config);
  await asked.splice(0)[0].fail();
  for (let draw = 0; draw < 3; draw++) show(config);
  expect(ids()).toEqual([]);
  years.leave();
  show(config);
  expect(ids()).toEqual(['calendar.family']);
});

it('lets the years go once nobody has looked for the refresh interval, and not before', async () => {
  const config = configOf('calendar.family');
  const back = async (minutes: number) => {
    await vi.advanceTimersByTimeAsync(minutes * MINUTE);
    show(config);
    return asked.splice(0).length;
  };
  const interval = config.refresh_interval;
  show(config);
  await answerAll();
  years.leave();
  expect(await back(interval - 1), 'back in time').toBe(0);
  years.rest();
  await vi.advanceTimersByTimeAsync((interval + 1) * MINUTE);
  expect(years.events(viewer()), 'in the background for longer').toEqual([]);
  expect(await back(0)).toBe(1);
  expect(years.loading, 'as a first load, with nothing kept').toBe(true);
});

it('takes sources by calendar or by profile', () => {
  const entry = { entity: 'calendar.a', _ownerId: 'anna' } as EntityConfig;
  expect([undefined, [], ['calendar.a'], ['anna']].map((of) => isSource(entry, of))).toEqual(
    Array(4).fill(true),
  );
  expect(isSource(entry, ['ben', 'calendar.b'])).toBe(false);
  expect([isSource('calendar.a', ['calendar.a']), isSource('calendar.a', ['anna'])]).toEqual([
    true,
    false,
  ]);
});

it('counts a day by the wall clock', () => {
  const timed = (from: string, to: string) =>
    lastsADay({ start: { dateTime: from }, end: { dateTime: to } } as CalendarEventData);
  expect(lastsADay(TRIP)).toBe(true);
  expect(timed('2027-01-15T12:00:00', '2027-01-16T12:00:00')).toBe(true);
  expect(timed('2027-01-15T00:00:00', '2027-01-16T00:00:00')).toBe(true);
  expect(timed('2027-01-15T22:00:00', '2027-01-16T06:00:00')).toBe(false);
  expect(lastsADay(DENTIST)).toBe(false);
});

describe('what the years hold of some days', () => {
  const config = configOf('calendar.family', 'calendar.office');
  const LATE = allDay('Late', '2027-11-20', '2027-12-05');
  const held = (from: Date, until: Date) =>
    years.heldIn(from, until).map(({ summary, _entityId }) => `${_entityId} ${summary}`);
  const january = () => held(new Date(2027, 0, 1), new Date(2027, 1, 1));

  it('is what each calendar that answered sent of them', async () => {
    show(config);
    expect(january()).toEqual([]);
    const [family, office] = asked.splice(0);
    await family.answer([TRIP, LATE]);
    expect(january()).toEqual(['calendar.family Trip']);
    await office.fail();
    expect(january()).toEqual(['calendar.family Trip']);
    expect(held(new Date(2027, 5, 1), new Date(2027, 6, 1))).toEqual([]);
    // Days past the year's last, which nobody asked for.
    expect(held(new Date(2027, 11, 1), new Date(2028, 0, 1))).toEqual([]);
    expect(held(new Date(2027, 10, 1), new Date(2027, 11, 5))).toEqual(['calendar.family Late']);
  });

  it.each([
    ['null', { end: null }],
    ['absent', { end: undefined }],
    ['empty', { end: {} }],
    ['before its start', { end: { dateTime: '2026-12-15T09:00:00' } }],
  ])(
    'has an event whose end is %s at its start, as the card does everywhere',
    async (_name, end) => {
      show(config);
      await answerAll([
        { ...DENTIST, ...end },
        { ...TRIP, ...end },
        { summary: 'Nowhere', start: null, end: null },
      ]);
      expect(january()).toEqual(['calendar.family Dentist', 'calendar.office Dentist']);
      const [dentist] = years.heldIn(new Date(2027, 0, 1), new Date(2027, 1, 1));
      expect(dentist.end).toEqual({ dateTime: dentist.start.dateTime });
    },
  );

  it('has nothing of a calendar that changed since, until it has answered again', async () => {
    show(config);
    await answerAll([TRIP]);
    const both = ['calendar.family Trip', 'calendar.office Trip'];
    expect(january()).toEqual(both);
    // A write the year hasn't heard of may have been to either.
    advanceWriteGeneration();
    expect(january()).toEqual([]);
    years.changed(['calendar.office']);
    expect(january()).toEqual(['calendar.family Trip']);
    await answerAll([TRIP]);
    expect(january()).toEqual(both);
    live.set('calendar.family', 1);
    expect(january()).toEqual(['calendar.office Trip']);
  });

  it('has an event two of them were sent once', async () => {
    const ask = { hass, config };
    years.show([
      { ...ask, window: window(2026) },
      { ...ask, window: window(2027) },
    ]);
    await answerAll([LATE]);
    expect(held(new Date(2027, 10, 1), new Date(2028, 0, 1))).toEqual([
      'calendar.family Late',
      'calendar.office Late',
    ]);
  });
});

describe('two years on screen', () => {
  const ask = (config: Config, year: number) => ({ hass, config, window: window(year) });

  it('ask for the next one only once those on screen are in, and wait for no other', async () => {
    const config = configOf('calendar.family');
    years.show([ask(config, 2026)], Date.now(), [ask(config, 2027)]);
    expect(asked.map(({ year }) => year)).toEqual(['2026']);
    await answerAll();
    years.show([ask(config, 2026)], Date.now(), [ask(config, 2027)]);
    expect([asked.map(({ year }) => year), years.loading, years.waiting]).toEqual([
      ['2027'],
      false,
      [],
    ]);
    await asked[0].fail();
    expect(years.failed).toEqual([]);
    // On screen it is asked for again, and what failed counts.
    asked = [];
    years.show([ask(config, 2026), ask(config, 2027)], Date.now());
    expect(asked.map(({ year }) => year)).toEqual(['2027']);
    expect(years.loading).toBe(true);
    await asked[0].fail();
    expect(years.failed).toEqual(['calendar.family']);
  });

  it('hold an event that goes on from one to the next once, and each year by itself all of it', async () => {
    const config = configOf('calendar.family', 'calendar.office');
    const long = allDay('Long', '2027-11-20', '2027-12-05');
    const next = allDay('Next', '2027-12-01', '2027-12-02');
    years.show([ask(config, 2026), ask(config, 2027)], Date.now());
    const answer = (id: string, year: string, events: CalendarEventData[]) =>
      asked.find((each) => each.id === id && each.year === year)!.answer(events);
    await answer('calendar.family', '2026', [long]);
    await answer('calendar.family', '2027', [long, next]);
    await answer('calendar.office', '2027', [long]);
    const titles = (key?: string) =>
      years.events(viewer(), key).map(({ summary, _entityId }) => `${_entityId} ${summary}`);
    // What only the later year knows of yet isn't left out for that.
    expect(titles()).toEqual([
      'calendar.family Long',
      'calendar.family Next',
      'calendar.office Long',
    ]);
    expect(titles('2027-12-01')).toHaveLength(3);
    expect([years.has('2027-12-01'), years.has('2028-12-01')]).toEqual([true, false]);
  });
});
