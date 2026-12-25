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
  setColumnDateParts,
  setColumnWeatherTop,
  setColumnWeatherWidth,
  setColumnWidth,
  setDrawnScale,
  setEntryWidth,
  setLineDrop,
  setLineEndInset,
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

function fakeHass(items = ITEMS): Types.Hass {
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
        setTimeout(() => callback({ items: structuredClone(items) }), 0);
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

async function mount(
  config: Record<string, unknown> = {},
  width = 1200,
  items = ITEMS,
): Promise<Card> {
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
  card.hass = fakeHass(items);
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
    rise: entry.style.getPropertyValue('--calendar-card-todo-entry-rise'),
  };
};

const WX = {
  weather_entity: WEATHER,
  column: { weather: { position: 'date' } },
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
  setLineDrop(0);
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
  it('sits in the same slot when the date has no weather', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    expect(entryOf(card)).toEqual({ place: 'date', inline: '44px', rise: '15px' });
  });

  it('sits there on a card whose tap adds an event, today’s own button ending at its number', async () => {
    unlayOut = layOutColumns();
    const card = await mount({ ...config, day_tap_action: { action: 'add-event' } });
    expect(entryOf(card)).toEqual({ place: 'date', inline: '44px', rise: '15px' });
    const width = '--calendar-card-date-button-width';
    const narrowed = [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>('.column-date-content.day-opens-apart'),
    ].filter((date) => date.style.getPropertyValue(width) !== '');
    expect(narrowed.map((date) => date.style.getPropertyValue(width))).toEqual(['40px']);

    // As wide as its date again once nothing stands over the month.
    setColumnWidth(60);
    card.requestUpdate();
    await settle([card]);
    expect(entryOf(card)?.place).toBe('below');
    expect(narrowed[0].style.getPropertyValue(width)).toBe('');
  });

  it('sits at the end of the day number and above the month even with weather', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    expect($$(card, '.column-date-content > .weather').length).toBeGreaterThan(0);
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '44px', rise: '15px' });
  });

  it('keeps the slot on either side of the rounded track width with weather', async () => {
    setColumnDateParts(40, 32.75, 0);
    setColumnWeatherWidth(40);
    setColumnWeatherTop(30.75);
    setEntryWidth(34);
    setColumnWidth(149.594);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    for (const width of [149.594, 150, 150.406, 150.594]) {
      setColumnWidth(width);
      card.requestUpdate();
      await play(card, 100);
      expect(entryOf(card), `${width}px track`).toMatchObject({ place: 'date', inline: '44px' });
    }
  });

  it('fits beside the number and above the weather without a month label', async () => {
    setColumnWeatherWidth(40);
    setColumnWeatherTop(29.75);
    setEntryWidth(34);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX, show_month: false });
    expect($(card, '.column-date-content > .month')).toBeNull();
    expect($(card, '.column-date-content > .weather')).not.toBeNull();
    expect(entryOf(card)).toEqual({ place: 'date', inline: '44px', rise: '18px' });
  });

  it('fits beside a picker-size day tile and below the date if weekday text occupies the slot', async () => {
    setColumnDateParts(35, 29, 22);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, day_font_size: '24px' });
    expect(entryOf(card)).toEqual({ place: 'date', inline: '39px', rise: '18px' });

    setColumnDateParts(35, 29, 48);
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card)).toEqual({ place: 'below', inline: '0px', rise: '' });
  });

  it('leaves the weather its full track when the badge fits beside the number', async () => {
    setColumnWeatherWidth(150);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    expect($(card, '.column-date-content > .weather')!.getBoundingClientRect().width).toBe(124);
    expect(entryOf(card)).toEqual({ place: 'date', inline: '44px', rise: '15px' });
  });

  it('measures from the logical start of an inset date in either direction', async () => {
    setColumnWidth(150);
    setLineLead(10);
    setLineEndInset(6);
    setColumnWeatherWidth(25);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    const today = $(card, '.day-column > .todo-entry-date')!.parentElement!;
    const weather = today.querySelector('.column-date-content > .weather')!;
    expect(weather.getBoundingClientRect().width).toBe(25);
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '54px' });

    today.querySelector<HTMLElement>('.column-day-header')!.style.direction = 'rtl';
    card.requestUpdate();
    await play(card, 100);
    expect(weather.getBoundingClientRect().width).toBe(25);
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '54px' });
  });

  it('takes a second line under the date when the complete target cannot fit', async () => {
    setColumnWidth(76);
    unlayOut = layOutColumns();
    const card = await mount(config);
    expect(entryOf(card)).toEqual({ place: 'below', inline: '0px', rise: '' });
  });

  it('falls below the date when resized weather would overlap the slot', async () => {
    setColumnWeatherWidth(30);
    setEntryWidth(34);
    unlayOut = layOutColumns();
    const card = await mount({
      ...config,
      weather_entity: WEATHER,
      column: { weather: { position: 'date' } },
    });
    expect(entryOf(card).place).toBe('date');
    const weather = $(card, '.column-date-content > .weather')!;
    expect(deliverWidth(weather, 30, 14)).toBeGreaterThan(0);
    await play(card, 100);
    setColumnWeatherTop(25);
    deliverWidth(weather, 30, 20);
    await play(card, 100);
    expect(entryOf(card)).toEqual({ place: 'below', inline: '0px', rise: '' });
  });

  it('measures again once the entry’s own size is reported changed', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    const entry = $(card, '.day-column > .todo-entry-date')!;
    expect(deliverWidth(entry, 30, 24)).toBeGreaterThan(0);
    await play(card, 100);
    // A wider count no longer fits after the day number, with nothing redrawn.
    setEntryWidth(160);
    deliverWidth(entry, 160, 24);
    await play(card, 100);
    expect(entryOf(card)).toEqual({ place: 'below', inline: '0px', rise: '' });
  });

  it('keeps what it drew, and writes nothing, where nothing is laid out', async () => {
    const card = await mount(config);
    // happy-dom's boxes are all empty, as a card that is not shown has.
    expect(entryOf(card)).toEqual({ place: null, inline: '', rise: '' });
  });

  it('keeps its place under the date inside the room its day has for it', async () => {
    setColumnWidth(100);
    setLineLead(12);
    setEntryWidth(90);
    unlayOut = layOutColumns();
    const card = await mount(config);
    // The line starts 12px in, but the 90px entry has only 10px to spare in a 100px day.
    expect(entryOf(card)).toEqual({ place: 'below', inline: '10px', rise: '' });
  });

  it('keeps its offsets while hidden and remeasures once shown', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    const held = { place: 'date', inline: '44px', rise: '15px' };
    expect(entryOf(card)).toEqual(held);
    setColumnWidth(0);
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card)).toEqual(held);
    setColumnWidth(76);
    card.requestUpdate();
    await play(card, 100);
    expect(entryOf(card).place).toBe('below');
  });

  it('moves into the slot and back without reusing its fallback offsets', async () => {
    setColumnWidth(76);
    setLineDrop(3);
    unlayOut = layOutColumns();
    const card = await mount(config);
    const header = $(card, '.column-day-header')!;
    expect(entryOf(card)).toMatchObject({ place: 'below', rise: '' });
    // The rise is read off the date; switching out of the padded header does not change it.
    setColumnWidth(200);
    expect(deliverWidth(header, 200, 50)).toBeGreaterThan(1);
    await play(card, 100);
    expect(entryOf(card)).toMatchObject({ place: 'date', inline: '44px', rise: '18px' });
    // And back, the rise gone with it.
    setColumnWidth(76);
    deliverWidth(header, 76, 50);
    await play(card, 100);
    expect(entryOf(card)).toMatchObject({ place: 'below', rise: '' });
  });

  it('writes nothing to a date it has left alone, however often the card updates', async () => {
    setColumnWidth(76);
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    const date = $(card, '.column-date-content')!;
    const entry = $(card, '.day-column > .todo-entry-date')!;
    const seen: MutationRecord[] = [];
    const watch = new MutationObserver((records) => seen.push(...records));
    watch.observe(date, { attributes: true });
    watch.observe(entry, { attributes: true });
    for (let round = 0; round < 3; round++) {
      card.requestUpdate();
      await play(card, 100);
    }
    seen.push(...watch.takeRecords());
    watch.disconnect();
    expect(entryOf(card).place).toBe('below');
    expect(
      seen.map((record) => `${record.target === date ? 'date' : 'entry'} ${record.attributeName}`),
    ).toEqual([]);
  });

  it('measures again once a font has loaded, the header keeping its size', async () => {
    const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
    const removed = vi.spyOn(fonts, 'removeEventListener');
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      setColumnWeatherWidth(30);
      setEntryWidth(34);
      unlayOut = layOutColumns();
      const card = await mount({ ...config, ...WX });
      expect(entryOf(card).place).toBe('date');
      // A font changes the weather's position without an observer report.
      setColumnWeatherTop(25);
      fonts.dispatchEvent(new Event('loadingdone'));
      await play(card, 100);
      expect(entryOf(card).place).toBe('below');
      card.remove();
      await settle([card]);
      expect(removed.mock.calls.filter(([type]) => type === 'loadingdone').length).toBeGreaterThan(
        0,
      );
    } finally {
      delete (document as unknown as { fonts?: unknown }).fonts;
    }
  });

  it('measures in layout pixels where a transform draws the card scaled', async () => {
    setDrawnScale(0.5);
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    expect(entryOf(card)).toEqual({ place: 'date', inline: '44px', rise: '15px' });
  });

  it('lets go of its observers once the card is gone', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    const header = $(card, '.column-day-header')!;
    expect(deliverWidth(header, 200, 50)).toBeGreaterThan(0);
    card.remove();
    await settle([card]);
    expect(recorder.observers).toContainEqual(
      expect.stringMatching(/ResizeObserver #\d+ disconnect .*column-entry\.ts/),
    );
  });

  it('stops watching an old Columns header after switching to List', async () => {
    setColumnWeatherWidth(40);
    unlayOut = layOutColumns();
    const card = await mount({ ...config, ...WX });
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: [CHORES],
      view: 'list',
      days_to_show: 3,
      todos: { sidebar: 'closed' },
    });
    await play(card, 200);
    expect(recorder.observers).toContainEqual(
      expect.stringMatching(/ResizeObserver #\d+ disconnect .*column-entry\.ts/),
    );
    expect($(card, '.date-column > .todo-entry-date')).not.toBeNull();
  });

  it('has the head pin watch each header while a day draws an entry, none else', async () => {
    unlayOut = layOutColumns();
    const card = await mount(config);
    // The card's pin observer and the entry's both watch it: the padding that moves the entry
    // under its date changes the header's border box and no content box.
    expect(deliverWidth($(card, '.column-day-header')!, 200, 50)).toBe(2);
    const bare = await mount({ ...config, todo_lists: undefined, entities: [ANNA] });
    expect(deliverWidth($(bare, '.column-day-header')!, 200, 50)).toBe(0);
  });
});

describe('the entry’s styles', () => {
  const rules = declarations(todoStyles(css).cssText);
  const of = (selector: string) =>
    rules
      .filter((rule) => rule.selectors.includes(selector))
      .map((rule) => `${rule.property}: ${rule.value}`);

  it('stands at the offsets the card measured, and under the date until it has', () => {
    // The padding its header keeps below its date, and the rise the card measured above it.
    expect(of('.day-column > .todo-entry-date')).toEqual([
      '--todo-entry-pad: var(--calendar-card-column-header-gap, 8px)',
      '--todo-entry-drop: calc(var(--todo-entry-pad) + var(--calendar-card-todo-entry-rise, 0px))',
      'box-sizing: border-box',
      'align-self: flex-start',
      'block-size: 24px',
      'min-inline-size: 24px',
      'justify-content: center',
      'margin-block: calc(-24px - var(--todo-entry-drop)) var(--todo-entry-drop)',
      'margin-inline: var(--calendar-card-todo-entry-inline, 0px) 0',
      'padding-inline: 3px',
    ]);
    // The header keeps a second line's room for every entry that did not take the date's line.
    expect(
      of(".day-column:has(> .todo-entry-date:not([data-todo-place='date'])) .column-day-header"),
    ).toEqual(['padding-block-end: calc(var(--calendar-card-column-header-gap, 8px) + 28px)']);
    // A pinned entry stays as far above its header's bottom as it stands.
    expect(of('.column-grid[data-pinned] > .day-column > .todo-entry-date')).toEqual([
      'position: sticky',
      'top: calc(var(--calendar-card-pinned-head-height, 0px) - 24px - var(--todo-entry-drop))',
    ]);
  });

  it('uses localized counts in the Columns header without changing the List badge', async () => {
    const items = Array.from({ length: 1234 }, (_, index) =>
      pushed(`overdue-${index}`, 'Return the library books', { due: '2026-06-15' }),
    );
    const columns = await mount({ language: 'de' }, 1200, items);
    const countOf = (card: Card) => $(card, '.todo-entry-date .todo-entry-count')?.textContent;
    expect(countOf(columns)).toContain('1.234');
    expect($(columns, '.todo-entry-date')?.getAttribute('aria-label')).toContain('1.234');
    const list = await mount({ language: 'de', view: 'list' }, 1200, items);
    expect(countOf(list)).toContain('1234');
  });

  it('keeps a laned day’s entry on the lane band’s padding, under its date too', () => {
    // A laned header pads below its date by the band's, where an unlaned one pads by the gap.
    expect(of('.column-grid.with-lanes > .day-column > .todo-entry-date')).toEqual([
      'grid-area: 1 / 1',
      '--todo-entry-pad: calc(var(--calendar-card-lane-band-pad-bottom) + 1px)',
      'justify-self: start',
      'align-self: end',
      'margin-block: 0 var(--todo-entry-drop)',
    ]);
    expect(
      of(
        ".column-grid.with-lanes > .day-column:has(> .todo-entry-date:not([data-todo-place='date'])) .column-day-header",
      ),
    ).toEqual(['padding-block-end: calc(var(--calendar-card-lane-band-pad-bottom) + 1px + 28px)']);
    // Pinned with the whole band (backlog item 729), whose height the card writes: its date's line
    // ends a pixel above the band's foot, and the entry stays over the band and its header.
    expect(of('.column-grid.with-lanes[data-pinned] > .day-column > .todo-entry-date')).toEqual([
      'top: calc(var(--calendar-card-pinned-head-height, 0px) - 1px - 24px - var(--todo-entry-drop))',
      'z-index: 5',
    ]);
  });
});
