/**
 * Today's overdue entry on a Columns day's header, with the real `todos.js` behind the card's own
 * loader (backlog item 632): after the date's line, as Grid draws its own, so that it reads as
 * that day's. The order along the line is the day's number, its month, its weather, the entry; the
 * weather gives way to it, and only where the line leaves no room does it take a second line under
 * the date. Laned and unlaned Columns share the rule, so both are walked.
 *
 * happy-dom computes no layout, so `layOutColumns` places what the measurement reads as a browser
 * would: headers a set width wide, a date's line 40 px of number, 24 px of month and a weather of
 * a set width, each 6 px after the one before it, and an entry a set width. Only Home Assistant and
 * those sizes are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  layOutColumns,
  setColumnWeatherWidth,
  setColumnWidth,
  setEntryWidth,
  setLineLead,
} from './helpers/column-geometry';
import { declarations } from './helpers/css-declarations';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { todoStyles } from '../src/todos/styles';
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

const NOW = new Date('2026-06-17T10:00:00Z');
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';
const WEATHER = 'weather.home';

const FORECAST = Array.from({ length: 14 }, (_, day) => ({
  datetime: new Date(Date.UTC(2026, 5, 15 + day, 12)).toISOString(),
  condition: 'cloudy',
  temperature: 3,
  templow: -1,
}));

/** One to-do due today and one overdue from Monday, before the page. */
const ITEMS = [
  pushed('c1', 'Call the dentist', { due: '2026-06-17' }),
  pushed('c2', 'Return the library books', { due: '2026-06-15' }),
];

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
};

let heldForecast: Array<() => void> | null = null;
let recorder: Recorder;
let unlayOut: () => void = () => {};

function fakeHass(): Types.Hass {
  const state = (id: string, name: string, value = 'off', features = 7) => ({
    entity_id: id,
    state: value,
    attributes: { friendly_name: name, supported_features: features },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  return {
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
      [CHORES]: state(CHORES, 'Chores', '2', 127),
      [WEATHER]: state(WEATHER, 'Home', 'cloudy', 0),
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language: 'en',
    config: { country: 'DE', time_zone: 'UTC', version: '2026.6.0' },
    themes: { darkMode: false },
    user: { id: 'u-anna', is_admin: true },
    entities: {},
    devices: {},
    areas: {},
    connection: {
      subscribeMessage: (
        callback: (message: unknown) => void,
        message: Record<string, unknown>,
      ) => {
        if (message.type === 'weather/subscribe_forecast') {
          const send = () => callback({ type: 'daily', forecast: structuredClone(FORECAST) });
          if (heldForecast) heldForecast.push(send);
          else setTimeout(send, 0);
          return Promise.resolve(() => {});
        }
        if (message.type !== 'todo/item/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        setTimeout(() => callback({ items: structuredClone(ITEMS) }), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
      sendMessagePromise: () => new Promise(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: () => new Promise(() => {}),
    callService: () => Promise.resolve({}),
    callApi: () => Promise.resolve([]),
    localize: () => '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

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

async function mount(config: Record<string, unknown> = {}, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: [CHORES],
    view: 'column',
    days_to_show: 3,
    todos: { sidebar: 'closed' },
    ...config,
  });
  card.hass = fakeHass();
  document.body.appendChild(card);
  await play(card, 0);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await play(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<T>(selector),
];

/** Today's entry, and where the card measured it. */
const entryOf = (card: Card) => {
  const entry = $(card, '.day-column > .todo-entry-date')!;
  return {
    place: entry.getAttribute('data-todo-place'),
    inline: entry.style.getPropertyValue('--calendar-card-todo-entry-inline'),
    room: entry.parentElement!.querySelector<HTMLElement>('.column-date-content')!.style
      .paddingInlineEnd,
    block: entry.style.getPropertyValue('--calendar-card-todo-entry-block'),
    held: entry
      .parentElement!.querySelector('.column-date-content')!
      .hasAttribute('data-todo-room'),
  };
};

const LANES = {
  lanes: true,
  entities: [ANNA, BEN],
  todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  heldForecast = null;
  setColumnWidth(200);
  setColumnWeatherWidth(0);
  setEntryWidth(30);
  setLineLead(0);
  document.body.replaceChildren();
});

afterEach(() => {
  unlayOut();
  unlayOut = () => {};
  document.body.replaceChildren();
  recorder.uninstall();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each([
  ['Columns', {}],
  ['laned Columns', LANES],
])('the overdue entry on a day’s header in %s', (_name, config) => {
  it('goes right after the month, a gap clear of it', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    // The number ends at 40, the month 6 after it at 70; the entry starts 4 after that.
    expect(entryOf(card)).toEqual({
      place: 'date',
      inline: '74px',
      room: '38px',
      block: '5px',
      held: true,
    });
  });

  it('goes after the weather, which moves in between the month and the entry', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    expect($$(card, '.column-date-content > .weather').length).toBeGreaterThan(0);
    // The month ends at 70, the weather 6 after it and 40 wide at 116; the entry 4 after that.
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '120px' });
  });

  it('lets a wide weather give way to the entry, which keeps its place after the weather', async () => {
    setColumnWeatherWidth(150);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    // The header keeps 38px at its end for the entry; the weather takes what is left, up to 162.
    expect(entryOf(card)).toEqual({
      place: 'date',
      inline: '166px',
      room: '38px',
      block: '5px',
      held: true,
    });
  });

  it('takes a second line under the date, at its start, where the line leaves it no room', async () => {
    setColumnWidth(100);
    unlayOut = layOutColumns();
    const card = await mount(config);
    // 30px of the 100 are left after the month, and the entry needs 38; its room is given back.
    expect(entryOf(card)).toEqual({
      place: 'below',
      inline: '0px',
      room: '',
      block: '',
      held: false,
    });
  });

  it('measures again when the weather widens with nothing redrawn', async () => {
    setColumnWeatherWidth(30);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    expect(entryOf(card).inline).toBe('110px');
    const weather = $(card, '.column-date-content > .weather')!;
    expect(deliverWidth(weather, 30, 20)).toBeGreaterThan(0);
    await play(card, 100);
    setColumnWeatherWidth(50);
    deliverWidth(weather, 50, 20);
    await play(card, 100);
    expect(entryOf(card).inline).toBe('130px');
  });

  it('measures again once the entry’s own size is reported changed', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    const entry = $(card, '.day-column > .todo-entry-date')!;
    expect(deliverWidth(entry, 30, 24)).toBeGreaterThan(0);
    await play(card, 100);
    // A larger font widens it past the 130px the line leaves it, with nothing redrawn.
    setEntryWidth(140);
    deliverWidth(entry, 140, 24);
    await play(card, 100);
    expect(entryOf(card)).toEqual({
      place: 'below',
      inline: '0px',
      room: '',
      block: '',
      held: false,
    });
  });

  it('follows a header running right to left, measuring from its right edge', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    for (const header of $$(card, '.column-day-header')) header.style.direction = 'rtl';
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '120px' });
  });

  it('keeps what it drew, and writes nothing, where nothing is laid out', async () => {
    const card = await mount(config);
    // happy-dom's boxes are all empty, as a card that is not shown has.
    expect(entryOf(card)).toEqual({ place: null, inline: '', room: '', block: '', held: false });
  });

  it('keeps its place under the date inside the room its day has for it', async () => {
    setColumnWidth(100);
    setLineLead(12);
    setEntryWidth(90);
    unlayOut = layOutColumns();
    const card = await mount(config);
    // The line starts 12px in, but the 90px entry has only 10px to spare in a 100px day.
    expect(entryOf(card)).toEqual({
      place: 'below',
      inline: '10px',
      room: '',
      block: '',
      held: false,
    });
  });

  it('keeps the room its date holds while the card is hidden, and takes it back once shown', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    expect(entryOf(card)).toEqual({
      place: 'date',
      inline: '74px',
      room: '38px',
      block: '5px',
      held: true,
    });
    setColumnWidth(0);
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card)).toEqual({
      place: 'date',
      inline: '74px',
      room: '38px',
      block: '5px',
      held: true,
    });
    setColumnWidth(100);
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card)).toEqual({
      place: 'below',
      inline: '0px',
      room: '',
      block: '',
      held: false,
    });
  });

  it('gives the room back to a date once its entry is gone', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    expect(entryOf(card).held).toBe(true);
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: [CHORES],
      view: 'list',
      days_to_show: 3,
      todos: { sidebar: 'closed' },
    });
    await play(card, 200);
    expect($$(card, '.column-date-content[data-todo-room]')).toEqual([]);
  });
});

describe('the entry’s styles', () => {
  const rules = declarations(todoStyles(css).cssText);
  const of = (selector: string) =>
    rules
      .filter((rule) => rule.selectors.includes(selector))
      .map((rule) => `${rule.property}: ${rule.value}`);

  it('stands at the offset the card measured, and under the date until it has', () => {
    expect(of('.day-column > .todo-entry-date')).toContain(
      'margin-inline: var(--calendar-card-todo-entry-inline, 0px) 0',
    );
    // The header keeps a second line's room for every entry that did not take the date's line.
    expect(
      of(".day-column:has(> .todo-entry-date:not([data-todo-place='date'])) > .column-day-header"),
    ).toEqual(['padding-block-end: calc(var(--calendar-card-column-header-gap, 8px) + 28px)']);
    // A laned day's entry is a grid item at its own offset, at the start where it is measured.
    expect(of('.column-grid.with-lanes > .day-column > .todo-entry-date')).toEqual([
      'grid-area: 1 / 1',
      'justify-self: start',
      'align-self: end',
      'margin-block: 0 var(--calendar-card-todo-entry-block, var(--calendar-card-column-header-gap, 8px))',
    ]);
  });
});
