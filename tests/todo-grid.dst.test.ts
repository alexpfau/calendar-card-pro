/**
 * Grid's to-dos on the days a zone's clock changes (spec §4.4): a date-only to-do's pill stands in
 * its own local day's column, a timed one's marker at its wall-clock minute, the minute Grid draws
 * its events by, and one over an event is counted, not drawn, on the spring day and the autumn day
 * alike. The Azores' spring day has no 00:00, which a pill's day must not trip on.
 *
 * Runs under Berlin, Sydney, New York and the Azores (`vitest.config.mjs`). The oracle for a local
 * day and hour is `Intl.DateTimeFormat` in the runner's zone, not the `Date` getters the code is
 * built from. No zone is uniquely required: placing a marker by UTC minutes, or a pill by its UTC
 * day, fails in each of them on these days.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOutGrid } from './helpers/grid-geometry';
import { pushed } from './helpers/todo-fakes';
import { deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ZONE = process.env.TZ ?? 'UTC';
const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';

/** Each zone's two clock-change days in 2026, as `[year, month, day]`. */
const CHANGES: Record<string, ReadonlyArray<readonly [number, number, number]>> = {
  'Europe/Berlin': [
    [2026, 3, 29],
    [2026, 10, 25],
  ],
  'Australia/Sydney': [
    [2026, 4, 5],
    [2026, 10, 4],
  ],
  'America/New_York': [
    [2026, 3, 8],
    [2026, 11, 1],
  ],
  'Atlantic/Azores': [
    [2026, 3, 29],
    [2026, 10, 25],
  ],
};

/** A day and hour as the zone reads an instant. */
function local(at: Date): { key: string; hour: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return { key: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
};

let unlayOut: () => void = () => {};

async function play(card: Card, ms = 1000): Promise<void> {
  const elements = () => [
    card,
    ...document.body.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*'),
  ];
  await settle(elements());
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements(), 1);
  }
  await settle(elements());
}

/** A card showing three days from the clock-change day, with one event and three to-dos. */
async function mount(events: unknown[], items: unknown[]): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: [CHORES],
    view: 'grid',
    scroll: 'off',
    days_to_show: 3,
    todos: { sidebar: 'closed' },
  });
  const state = (id: string, features: number) => ({
    entity_id: id,
    state: '1',
    attributes: { friendly_name: id, supported_features: features },
    last_changed: '2026-01-01T00:00:00Z',
    last_updated: '2026-01-01T00:00:00Z',
  });
  card.hass = {
    states: { [ANNA]: state(ANNA, 7), [CHORES]: state(CHORES, 127) },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language: 'en',
    config: { time_zone: ZONE, version: '2026.6.0' },
    themes: { darkMode: false },
    connection: {
      subscribeMessage: (callback: (message: unknown) => void, message: { type: string }) => {
        if (message.type !== 'todo/item/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        setTimeout(() => callback({ items: structuredClone(items) }), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callApi: () => Promise.resolve(structuredClone(events)),
    localize: () => '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await play(card, 0);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await play(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card);
  return card;
}

const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

beforeEach(() => {
  vi.useFakeTimers();
  EventUtils.clearPageStore();
  document.body.replaceChildren();
  unlayOut = layOutGrid();
});

afterEach(() => {
  unlayOut();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe(`Grid’s to-dos across a clock change in ${ZONE}`, () => {
  it('runs under a zone whose offset changes over the year', () => {
    const january = new Date(2026, 0, 15).getTimezoneOffset();
    const july = new Date(2026, 6, 15).getTimezoneOffset();
    expect(january).not.toBe(july);
  });

  for (const [year, month, day] of CHANGES[ZONE] ?? []) {
    const label = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    it(`places pills by local day and markers by wall-clock minute on ${label}`, async () => {
      const at = (hour: number, minute = 0, plus = 0) =>
        new Date(year, month - 1, day + plus, hour, minute);
      vi.setSystemTime(at(6));
      // The oracle: these instants are the zone's own 09:00, 15:00 and the next day's 08:00.
      expect(local(at(9))).toEqual({ key: label, hour: 9 });
      expect(local(at(15)).hour).toBe(15);
      const events = [
        {
          summary: 'Breakfast',
          start: { dateTime: at(9).toISOString() },
          end: { dateTime: at(10).toISOString() },
        },
      ];
      const card = await mount(events, [
        pushed('pill', 'Water the plants', { due: label }),
        pushed('over', 'Set the table', { due: at(9, 30).toISOString() }),
        pushed('free', 'Feed the cat', { due: at(15).toISOString() }),
        pushed('next', 'Take out the bins', { due: at(8, 0, 1).toISOString() }),
      ]);
      const headers = $$(card, '.grid-day-header');
      const column = (key: string) =>
        headers.find((header) => header.querySelector(`#calendar-card-day-${key}`))?.style
          .gridColumn;
      expect(column(label)).toBe('2');
      const pills = $$(card, '.todo-grid-pill');
      expect(pills.map((pill) => [pill.style.gridColumn, pill.textContent?.trim()])).toEqual([
        ['2', 'Water the plants'],
      ]);
      const markers = $$(card, '.todo-grid-marker').map((marker) => [
        marker.closest<HTMLElement>('.todo-grid-day')!.dataset.column,
        marker.textContent?.trim(),
        // The minute's share, as an event block's style writes it; the stylesheet adds its clearance.
        parseFloat(
          marker.parentElement!.style.getPropertyValue('--calendar-card-grid-block-top'),
        ).toFixed(3),
      ]);
      // 09:30, 15:00 and the next day's 08:00, by the wall clock the grid's hours run on.
      expect(markers).toEqual([
        ['0', 'Set the table', (((9 * 60 + 30 - 420) / 900) * 100).toFixed(3)],
        ['0', 'Feed the cat', (((15 * 60 - 420) / 900) * 100).toFixed(3)],
        ['1', 'Take out the bins', (((8 * 60 - 420) / 900) * 100).toFixed(3)],
      ]);
      // 09:30 falls inside Breakfast, by that clock too, and lies over it (backlog item 1160).
      expect(
        $$(card, '.todo-grid-at[data-raised]').map((marker) => marker.textContent?.trim()),
      ).toEqual(['Set the table']);
      expect($$(card, '.grid-more')).toEqual([]);
      expect($$(card, '.todo-grid-mark')).toEqual([]);
    });
  }
});
