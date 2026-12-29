/**
 * A card whose Home Assistant profile changes its time zone setting while it is open (backlog item
 * 900): it fetches its window again in the new zone, puts each event on that zone's day, turns its
 * day at that zone's midnight, and comes back when the setting does. The browser is UTC (`unit`);
 * Home Assistant's zone is Honolulu, ten hours behind. Names are invented.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { pickDatePickerDay, readDatePicker } from './helpers/event-date-picker';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { settle } from './helpers/zero-impact';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as TodoLoader from '../src/utils/todos-loader';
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

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof TodoLoader>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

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
/** What that call is called now. */
let called = LATE_CALL.summary;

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
      return Promise.resolve([{ ...LATE_CALL, summary: called }]);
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

/** The first moment of the days the card's events were loaded for. */
const loadedFrom = (card: Card): string =>
  (card as unknown as { _pages: { loadedDays(): { start: Date } } })._pages
    .loadedDays()
    .start.toISOString();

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
  called = LATE_CALL.summary;
});

afterEach(() => {
  document.body.replaceChildren();
  SERVER_ZONE.enabled = SHIPPED;
  setZoneImporter(undefined);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('asks again in a zone it was in before a refresh, which said nothing of that zone', async () => {
  const mounted = () => {
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({ entities: [ANNA], days_to_show: 3 });
    card.hass = hass('local');
    document.body.appendChild(card);
    return card;
  };
  const titles = (card: Card) =>
    (card as unknown as { events: Types.CalendarEventData[] }).events.map(({ summary }) => summary);
  const card = mounted();
  await quiet(card);
  card.hass = hass('server');
  await quiet(card);
  card.hass = hass('local');
  await quiet(card);
  called = 'Early call';
  const refreshed = (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
  await quiet(card);
  await refreshed;
  expect(titles(card)).toEqual(['Early call']);
  card.hass = hass('server');
  await quiet(card);
  expect(Zone.key()).toBe('Pacific/Honolulu');
  expect(titles(card)).toEqual(['Early call']);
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
  expect(loadedFrom(card)).toBe('2026-01-14T10:00:00.000Z');
  expect(dayOfLateCall(card)).toBe('Wed 14');

  // UTC's midnight passes without turning the day; Honolulu's turns it.
  const before = asked.length;
  await vi.advanceTimersByTimeAsync(5 * 3_600_000);
  await quiet(card);
  expect(asked.slice(before)).not.toContain('2026-01-15T00:00:00.000Z');
  await vi.advanceTimersByTimeAsync(9 * 3_600_000 + 2_000);
  await quiet(card);
  expect(asked.slice(before)).toContain('2026-01-15T10:00:00.000Z');
  expect(loadedFrom(card)).toBe('2026-01-15T10:00:00.000Z');

  card.hass = hass('local');
  await quiet(card);
  expect(Zone.key()).toBe('');
  expect(last(asked)).toBe('2026-01-15T00:00:00.000Z');
});

interface Internals {
  _midnightTimerId: number | null;
  _pages: { turnPage(direction: -1 | 1): void; homeWindowStart(now: Date): Date };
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
  (card as unknown as Internals)._pages.turnPage(1);
  await quiet(card);
  expect(last(asked)).toBe('2026-01-19T00:00:00.000Z');

  card.hass = hass('server');
  await quiet(card);
  expect(last(asked)).toBe('2026-01-19T10:00:00.000Z');
});

it('starts home on the configured date in the new zone', async () => {
  const card = await mount({ days_to_show: 3, start_date: '2026-01-20', toolbar: NAVIGATION });
  const internals = card as unknown as Internals;
  expect(internals._pages.homeWindowStart(new Date()).toISOString()).toBe(
    '2026-01-20T00:00:00.000Z',
  );
  card.hass = hass('server');
  await quiet(card);
  expect(internals._pages.homeWindowStart(new Date()).toISOString()).toBe(
    '2026-01-20T10:00:00.000Z',
  );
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

it('cannot save a day from an inline Due picker opened in the old zone', async () => {
  vi.stubEnv('TZ', 'Europe/Berlin');
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  const list = 'todo.chores';
  const fake = fakeTodoHass({ lists: { [list]: '1' } });
  const locale = { language: 'en', time_format: '24' };
  const local: Types.Hass = {
    ...fake.hass,
    locale: { ...locale, time_zone: 'local' },
    config: { ...fake.hass.config, time_zone: 'America/New_York' },
  };
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ todo_lists: [list] });
  card.hass = local;
  document.body.appendChild(card);
  await Promise.all(vi.mocked(TodoLoader.loadTodos).mock.results.map(({ value }) => value));
  await quiet(card);
  fake.push(list, [pushed('dust', 'Dust the shelves')]);
  await quiet(card);
  const root = card.shadowRoot!;
  const open = async () => {
    root.querySelector<HTMLElement>('.todo-title')!.click();
    await quiet(card);
    root.querySelector<HTMLButtonElement>('.todo-edit-row [data-picker="date"]')!.click();
    await quiet(card);
    [...root.querySelectorAll<HTMLButtonElement>('dialog[data-menu="date"] .layout-menu-row')]
      .find((button) => button.textContent?.includes('Pick a Date'))!
      .click();
    return readDatePicker(root);
  };
  const save = async () => {
    root
      .querySelector('.todo-edit-row .todo-add-field')!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
    await quiet(card);
  };

  expect(new Date().getTimezoneOffset()).toBe(-60);
  expect(Zone.key()).toBe('');
  const stale = await open();
  const dec30 = stale.shadowRoot!.querySelector<HTMLButtonElement>('.day[data-key="2026-12-30"]')!;
  expect(dec30).not.toBeNull();
  card.hass = { ...local, locale: { ...locale, time_zone: 'server' } };
  await quiet(card);
  expect(Zone.key()).toBe('America/New_York');
  dec30.click();
  await quiet(card);
  expect(stale.isConnected).toBe(false);
  await save();
  expect(fake.calls.map(({ message }) => message.service_data)).toEqual([]);

  await pickDatePickerDay(await open(), '2026-12-30');
  await quiet(card);
  await save();
  expect(fake.calls.map(({ message }) => message.service_data)).toEqual([
    { item: 'dust', due_date: '2026-12-30' },
  ]);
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
