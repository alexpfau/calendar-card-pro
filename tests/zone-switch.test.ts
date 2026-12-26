/**
 * A card whose Home Assistant profile changes its time zone setting while it is open (backlog item
 * 900): it fetches its window again in the new zone, puts each event on that zone's day, turns its
 * day at that zone's midnight, and comes back when the setting does. The browser is UTC (`unit`);
 * Home Assistant's zone is Honolulu, ten hours behind. Names are invented.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { settle } from './helpers/zero-impact';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as Zone from '../src/utils/zone';
import { SERVER_ZONE, setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';
import '../src/calendar-card-pro';

/** The switch as it ships, which each test leaves it as. */
const SHIPPED = SERVER_ZONE.enabled;

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  updateComplete: Promise<unknown>;
};

const ANNA = 'calendar.anna';
/** 00:30 UTC on Thursday 15 January: 14:30 on Wednesday the 14th in Honolulu. */
const LATE_CALL = {
  summary: 'Late call',
  start: { dateTime: '2026-01-15T00:30:00Z' },
  end: { dateTime: '2026-01-15T01:00:00Z' },
};

let asked: string[] = [];

function hass(time_zone: 'local' | 'server'): Types.Hass {
  return {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } } },
    locale: { language: 'en', time_format: '24', time_zone },
    config: { time_zone: 'Pacific/Honolulu', version: '2026.11.0' },
    entities: {},
    connection: {
      subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
        message.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => {}),
      ),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
    },
    callApi: vi.fn((_method: string, path: string) => {
      asked.push(new URLSearchParams(path.split('?')[1]).get('start')!);
      return Promise.resolve([{ ...LATE_CALL }]);
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

/** The day the card groups the late call under, as it names it. */
function dayOfLateCall(card: Card): string {
  const days = (card as unknown as { groupedEvents: Types.EventsByDay[] }).groupedEvents;
  const day = days.find((each) => each.events.some((event) => event.summary === 'Late call'));
  return day ? `${day.weekday} ${day.day}` : 'none';
}

const last = (list: string[]): string | undefined => list[list.length - 1];

async function quiet(card: Card): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-14T20:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  SERVER_ZONE.enabled = true;
  setZoneImporter(() => Promise.resolve(ZoneModule));
  asked = [];
});

afterEach(() => {
  document.body.replaceChildren();
  SERVER_ZONE.enabled = SHIPPED;
  setZoneImporter(undefined);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('moves its window, its days and its midnight with the profile, and back', async () => {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ entities: [ANNA], days_to_show: 3, show_empty_days: true });
  card.hass = hass('local');
  document.body.appendChild(card);
  await quiet(card);
  expect(Zone.key()).toBe('');
  expect(last(asked)).toBe('2026-01-14T00:00:00.000Z');
  expect(dayOfLateCall(card)).toBe('Thu 15');

  card.hass = hass('server');
  await quiet(card);
  expect(Zone.key()).toBe('Pacific/Honolulu');
  // Today in Honolulu is the 14th, from 10:00 UTC.
  expect(last(asked)).toBe('2026-01-14T10:00:00.000Z');
  expect(dayOfLateCall(card)).toBe('Wed 14');

  // UTC's midnight passes without turning the day; Honolulu's turns it.
  const before = asked.length;
  await vi.advanceTimersByTimeAsync(5 * 3_600_000);
  await quiet(card);
  expect(asked.slice(before)).not.toContain('2026-01-15T00:00:00.000Z');
  await vi.advanceTimersByTimeAsync(9 * 3_600_000 + 2_000);
  await quiet(card);
  expect(asked.slice(before)).toContain('2026-01-15T10:00:00.000Z');

  card.hass = hass('local');
  await quiet(card);
  expect(Zone.key()).toBe('');
  expect(last(asked)).toBe('2026-01-15T00:00:00.000Z');
});

interface Internals {
  _midnightTimerId: number | null;
  _stepPage(direction: -1 | 1): void;
  _homeWindowStart(now: Date): Date;
  _dayPanel: unknown;
}

async function mount(config: Record<string, unknown>): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ entities: [ANNA], ...config });
  card.hass = hass('local');
  document.body.appendChild(card);
  await quiet(card);
  return card;
}

const NAVIGATION = {
  show: true,
  navigation: true,
  view_switcher: false,
  add_event: false,
  reset: false,
  refresh: false,
  legend: false,
};

it("sets the midnight timer for the new zone's midnight, not the old one's", async () => {
  // Read off the timer itself: the card draws again every half hour and sets the timer afresh each
  // time, so a timer set for the wrong midnight could be replaced before it ever fired.
  const deadlines = new Map<number, number>();
  const set = window.setTimeout;
  vi.spyOn(window, 'setTimeout').mockImplementation(((
    handler: TimerHandler,
    delay?: number,
    ...rest: unknown[]
  ) => {
    const id = set(handler, delay, ...rest);
    deadlines.set(id, Date.now() + (delay ?? 0));
    return id;
  }) as typeof window.setTimeout);
  const card = await mount({ days_to_show: 3, show_empty_days: true });
  const internals = card as unknown as Internals;
  const deadline = (): string =>
    new Date(deadlines.get(internals._midnightTimerId!)!).toISOString();
  expect(deadline()).toBe('2026-01-15T00:00:01.000Z');
  card.hass = hass('server');
  await quiet(card);
  expect(deadline()).toBe('2026-01-15T10:00:01.000Z');
  card.hass = hass('local');
  await quiet(card);
  expect(deadline()).toBe('2026-01-15T00:00:01.000Z');
});

it('loads the page on screen again in the new zone, though its day is the same', async () => {
  const card = await mount({
    days_to_show: 7,
    start_date: 'start_of_week',
    first_day_of_week: 'monday',
    toolbar: NAVIGATION,
  });
  (card as unknown as Internals)._stepPage(1);
  await quiet(card);
  expect(last(asked)).toBe('2026-01-19T00:00:00.000Z');

  card.hass = hass('server');
  await quiet(card);
  expect(last(asked)).toBe('2026-01-19T10:00:00.000Z');
});

it('starts home on the configured date in the new zone', async () => {
  const card = await mount({ days_to_show: 3, start_date: '2026-01-20', toolbar: NAVIGATION });
  const internals = card as unknown as Internals;
  expect(internals._homeWindowStart(new Date()).toISOString()).toBe('2026-01-20T00:00:00.000Z');
  card.hass = hass('server');
  await quiet(card);
  expect(internals._homeWindowStart(new Date()).toISOString()).toBe('2026-01-20T10:00:00.000Z');
});

it('closes the Day Panel, whose day is a midnight of the old zone', async () => {
  const card = await mount({ days_to_show: 3 });
  const close = vi.fn();
  const internals = card as unknown as Internals;
  (internals as unknown as { _dayPanelOrigin: unknown })._dayPanelOrigin = {
    view: 'list',
    anchor: document.body,
  };
  internals._dayPanel = {
    changed: vi.fn(),
    close,
    root: () => null,
    announce: vi.fn(),
    back: () => false,
  };
  card.hass = { ...hass('local') };
  await quiet(card);
  expect(close).not.toHaveBeenCalled();
  card.hass = hass('server');
  await quiet(card);
  expect(close).toHaveBeenCalled();
});

it('moves its zone for a change of either setting, and for nothing else', async () => {
  const card = await mount({ days_to_show: 3 });
  const proto = Object.getPrototypeOf(card) as { render(): unknown };
  const render = vi.spyOn(proto, 'render');
  const local = card.hass;
  const settled = async (next: Types.Hass) => {
    render.mockClear();
    const revision = Zone.currentRevision();
    const fetched = asked.length;
    card.hass = next;
    await quiet(card);
    return {
      drawn: render.mock.calls.length > 0,
      moved: Zone.currentRevision() !== revision,
      fetched: asked.length > fetched,
    };
  };

  // The same settings, held in the same objects: nothing at all.
  expect(await settled({ ...local })).toEqual({ drawn: false, moved: false, fetched: false });
  // A new core configuration holding the same zone draws, as any change of it does; the zone stays.
  expect(await settled({ ...local, config: { ...local.config } })).toEqual({
    drawn: true,
    moved: false,
    fetched: false,
  });
  // The profile's setting.
  const server = { ...local, locale: { ...local.locale, time_zone: 'server' } } as Types.Hass;
  expect(await settled(server)).toEqual({ drawn: true, moved: true, fetched: true });
  expect(last(asked)).toBe('2026-01-14T10:00:00.000Z');
  // Home Assistant's own zone, while the profile follows it.
  const tokyo = { ...server, config: { ...server.config, time_zone: 'Asia/Tokyo' } } as Types.Hass;
  expect(await settled(tokyo)).toEqual({ drawn: true, moved: true, fetched: true });
  // 05:00 on the 15th in Tokyo; its day began at 15:00 UTC on the 14th.
  expect(last(asked)).toBe('2026-01-14T15:00:00.000Z');
});
