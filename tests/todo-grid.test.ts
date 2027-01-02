/**
 * To-dos in Grid, with the real `todos.js` behind the card's own loader (spec §4.4): date-only ones
 * as pills in the all-day band's free rows, timed ones as markers on the drawn plane where no event
 * is, collapsed where they meet, each day's mark after its date for what it does not draw, and
 * Grid's events, which no to-do ever moves, refitting only for a to-do change that moves geometry.
 *
 * happy-dom computes no layout, so `layOutGrid` places what the measurement reads as a browser
 * would: day bodies 150 px wide from x = 60 and 900 px tall from y = 100, a pixel a minute over the
 * default hours of 07:00 to 22:00; each event block where its own style puts it; day headers 150 px
 * wide and 50 tall, their dates 60 px wide. Only Home Assistant and those sizes are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  layOutGrid,
  setDateWidth,
  setDrawnScale,
  setFallbackHeight,
  setMarkPartWidth,
  setPlaneHeight,
  setWeatherWidth,
} from './helpers/grid-geometry';
import { ON_RING, ON_TITLE, layOutLine, pressLine } from './helpers/ring-press';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { GRID_BLOCK_GAP_ABOVE, GRID_BLOCK_TOP } from '../src/rendering/grid-block';
import { cardStyles } from '../src/rendering/styles';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import {
  type Box,
  HIT_EXTRA,
  hitBox,
  overlaps,
  placeMarkers,
  planGridBand,
  samePlan,
} from '../src/todos/grid-plan';
import { RING_SLOP, ringBox } from '../src/todos/ring';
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
const SHOPPING = 'todo.shopping';
const WEATHER = 'weather.home';

/** A daily forecast for every day the tests draw, as Home Assistant streams one. */
const FORECAST = Array.from({ length: 14 }, (_, day) => ({
  datetime: new Date(Date.UTC(2026, 5, 15 + day, 12)).toISOString(),
  condition: 'cloudy',
  temperature: 3,
  templow: -1,
}));

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
};

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

const EVENTS = [
  timed(ANNA, 'Standup', '2026-06-17', '08:00', '08:15'),
  timed(ANNA, 'Dentist', '2026-06-17', '15:00', '16:00'),
  timed(BEN, 'Football', '2026-06-17', '18:00', '19:30'),
  timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
  timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00'),
  { calendar: BEN, summary: 'Camp', start: { date: '2026-06-19' }, end: { date: '2026-06-22' } },
];

/**
 * Today: a date-only to-do, two close enough to collapse, one over Football and one after the
 * drawn hours; Thursday: a pill and a marker; and an overdue one from Monday, before the page.
 */
const CHORE_ITEMS = [
  pushed('g1', 'Call the dentist', { due: '2026-06-17' }),
  pushed('g2', 'Feed the cat', { due: '2026-06-17T10:30:00Z' }),
  pushed('g3', 'Water the plants', { due: '2026-06-17T10:40:00Z' }),
  pushed('g4', 'Take out the recycling', { due: '2026-06-17T18:15:00Z' }),
  pushed('g5', 'Bring the bike in', { due: '2026-06-17T22:30:00Z' }),
  pushed('g6', 'Pack the swim bag', { due: '2026-06-18' }),
  pushed('g7', 'Pick up the parcel', { due: '2026-06-18T14:00:00Z' }),
  pushed('g8', 'Return the library books', { due: '2026-06-15' }),
];

/** Events a test adds to `EVENTS` for itself. */
let moreEvents: typeof EVENTS = [];
let lists: Record<string, unknown[]> = {};
let subscribers = new Map<string, (message: unknown) => void>();
/** Lists that answer only once a test pushes to them. */
let silentLists: ReadonlySet<string> = new Set();
/** Forecasts held back until a test sends them, or null to send each at once. */
let heldForecast: Array<() => void> | null = null;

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
      [CHORES]: state(CHORES, 'Chores', '5', 127),
      [SHOPPING]: state(SHOPPING, 'Shopping', '0', 127),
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
        subscribers.set(message.entity_id as string, callback);
        if (silentLists.has(message.entity_id as string)) return Promise.resolve(() => {});
        const items = lists[message.entity_id as string] ?? [];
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
    callApi: (_method: string, path: string) => {
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path) ?? [];
      if (!id) return Promise.resolve([]);
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      const at = (when: { dateTime?: string; date?: string }) =>
        Date.parse(when.dateTime ?? `${when.date}T00:00:00Z`);
      return Promise.resolve(
        [...EVENTS, ...moreEvents]
          .filter((event) => event.calendar === id && at(event.start) < to && at(event.end) > from)
          .map(({ calendar: _calendar, ...event }) => structuredClone(event)),
      );
    },
    localize: (key: string) =>
      ({
        'ui.common.close': 'Close',
        'ui.components.calendar.event.add': 'Add event',
        'panel.todo': 'To-do lists',
        'ui.components.todo.item.edit': 'Edit item',
      })[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

let recorder: Recorder;
let stopDialogs: () => void = () => {};
let unlayOut: () => void = () => {};

function dialogManager(): () => void {
  const made = new Map<string, HTMLElement & { hass?: unknown; showDialog(p: unknown): void }>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    if (!customElements.get(detail.dialogTag)) return;
    let dialog = made.get(detail.dialogTag);
    if (!dialog) {
      dialog = document.createElement(detail.dialogTag) as never;
      made.set(detail.dialogTag, dialog!);
    }
    dialog!.hass = (event.target as Card).hass;
    dialog!.showDialog(detail.dialogParams);
    if (!dialog!.isConnected) document.body.appendChild(dialog!);
  };
  document.addEventListener('show-dialog', listener);
  return () => document.removeEventListener('show-dialog', listener);
}

async function play(card: Card | null, ms = 1000): Promise<void> {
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
  hass = fakeHass(),
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    todo_lists: [CHORES, SHOPPING],
    view: 'grid',
    scroll: 'off',
    days_to_show: 7,
    todos: { sidebar: 'closed' },
    ...config,
  });
  card.hass = hass;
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
const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/** A property as an element's style attribute writes it: happy-dom reads no `clamp()` back. */
const styleOf = (element: Element, property: string) =>
  new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]*)`)
    .exec(element.getAttribute('style') ?? '')?.[1]
    .trim() ?? '';

/** Pushes a list's items as Home Assistant would, and lets the card draw them. */
async function push(card: Card, list: string, items: unknown[]): Promise<void> {
  subscribers.get(list)!({ items: structuredClone(items) });
  await play(card);
}

/** Each band pill, as `column/row title`. */
const pills = (card: Card) =>
  $$(card, '.todo-grid-pill').map(
    (pill) =>
      `${styleOf(pill, 'grid-column')}/${styleOf(pill, 'grid-row')} ${text(pill.querySelector('.todo-grid-title'))}`,
  );

/** A marker's top as its style writes it: an event block's start, its clearance the stylesheet's. */
const topOf = (marker: HTMLElement) =>
  styleOf(marker.parentElement!, '--calendar-card-grid-block-top');

/** A marker's top in its plane, as the browser draws it (`layOutGrid`): the plane starts at 100. */
const drawnTopOf = (marker: HTMLElement) => marker.getBoundingClientRect().top - 100;

/** Each drawn marker, as `column title top`. */
const markers = (card: Card) =>
  $$(card, '.todo-grid-marker').map(
    (marker) =>
      `${marker.closest<HTMLElement>('.todo-grid-day')!.dataset.column} ${text(marker)} ${topOf(marker)}`,
  );

/** Each day's "+N more" in the band, as `column/row text`, its column counted from 0. */
const mores = (card: Card) =>
  $$(card, '.grid-more').map(
    (more) =>
      `${Number(styleOf(more, 'grid-column')) - 2}/${styleOf(more, 'grid-row')} ${text(more)}`,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  stopDialogs = dialogManager();
  lists = { [CHORES]: CHORE_ITEMS, [SHOPPING]: [] };
  moreEvents = [];
  silentLists = new Set();
  subscribers = new Map();
  heldForecast = null;
  setDateWidth(60);
  setWeatherWidth(0);
  setMarkPartWidth(30);
  setPlaneHeight(900);
  document.body.replaceChildren();
});

afterEach(() => {
  unlayOut();
  unlayOut = () => {};
  stopDialogs();
  document.body.replaceChildren();
  recorder.uninstall();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

//-----------------------------------------------------------------------------
// THE PLAN
//-----------------------------------------------------------------------------

/** A seeded generator, so a failing case can be run again (mulberry32). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the band plan', () => {
  const todo = (key: string) => ({ row: { row: key } }) as never;

  it('puts the entry first, then the pills, on the rows no banner holds in the column', () => {
    const plan = planGridBand(
      [
        { todos: [todo('a'), todo('b')], entry: true, extra: 0 },
        undefined,
        { todos: [todo('c')], entry: false, extra: 0 },
      ],
      [{ column: 0, span: 2, row: 1 }],
      4,
    );
    expect(plan.columns[0]).toMatchObject({ entryRow: 2, left: 0, reserve: false });
    expect(plan.columns[0]!.pills.map((pill) => pill.row)).toEqual([3, 4]);
    expect(plan.columns[0]!.more).toBeUndefined();
    expect(plan.columns[1]).toBeUndefined();
    expect(plan.columns[2]!.pills.map((pill) => pill.row)).toEqual([1]);
    expect(plan.rows).toBe(4);
  });

  it('gives a day’s last pill row to its "+N more" where its pills do not all fit', () => {
    const plan = planGridBand(
      [{ todos: [todo('a'), todo('b')], entry: true, extra: 0 }],
      [{ column: 0, span: 1, row: 1 }],
      3,
    );
    // The entry on row 2, row 3 the "+N more" counting both pills.
    expect(plan.columns[0]).toMatchObject({
      entryRow: 2,
      pills: [],
      left: 2,
      more: { todos: 2, row: 3 },
    });
    expect(plan.rows).toBe(3);
    const one = planGridBand([{ todos: [todo('a'), todo('b')], entry: false, extra: 0 }], [], 1);
    expect(one.columns[0]).toMatchObject({ pills: [], left: 2, more: { todos: 2, row: 1 } });
    expect(one.rows).toBe(1);
  });

  it('counts events that folded on a day without room for that and its to-dos', () => {
    const day = { todos: [todo('a'), todo('b')], entry: false, extra: 0 };
    // Under the pills while a row is left, on the last pill's row where none is.
    expect(planGridBand([day], [], 3, [false], [true]).columns[0]).toMatchObject({
      pills: [{ row: 1 }, { row: 2 }],
      more: { todos: 0, row: 3 },
    });
    expect(planGridBand([day], [], 2, [false], [true]).columns[0]).toMatchObject({
      pills: [{ row: 1 }],
      more: { todos: 1, row: 2 },
    });
  });

  it('counts them under an event the day before has pushed down a row, with its to-dos in the free one', () => {
    const under = (count: number, rows: number) => {
      const day = { todos: [todo('a'), todo('b')].slice(0, count), entry: false, extra: 0 };
      const trip = [{ column: 0, span: 1, row: 2 }];
      return planGridBand([day], trip, rows, [false], [true]).columns[0];
    };
    expect(under(0, 3)).toMatchObject({ pills: [], more: { todos: 0, row: 3 } });
    expect(under(1, 3)).toMatchObject({ pills: [{ row: 1 }], more: { todos: 0, row: 3 } });
    expect(under(2, 4)).toMatchObject({
      pills: [{ row: 1 }, { row: 3 }],
      more: { todos: 0, row: 4 },
    });
    // No row under it: the free one, which a to-do gives up.
    expect(under(0, 2)).toMatchObject({ pills: [], more: { todos: 0, row: 1 } });
    expect(under(1, 2)).toMatchObject({ pills: [], more: { todos: 1, row: 1 } });
  });

  it('gives the entry’s row to the day’s to-dos where that alone fits them all (backlog item 648)', () => {
    // One row, the entry and one pill: the entry goes to the date, the pill takes the row, and
    // nothing asks for a "+N more" or a kept row.
    const plan = planGridBand([{ todos: [todo('a')], entry: true, extra: 0 }], [], 1);
    expect(plan.columns[0]).toMatchObject({ pills: [{ row: 1 }], left: 0, reserve: false });
    expect(plan.columns[0]!.entryRow).toBeUndefined();
    expect(plan.columns[0]!.more).toBeUndefined();
  });

  it('counts timed to-dos the plane does not draw on the lowest free row, opening one', () => {
    const plan = planGridBand(
      [
        { todos: [], entry: false, extra: 2 },
        { todos: [todo('a')], entry: false, extra: 1 },
      ],
      [],
      3,
    );
    expect(plan.columns[0]).toMatchObject({ pills: [], more: { todos: 2, row: 1 } });
    expect(plan.columns[1]).toMatchObject({ pills: [{ row: 1 }], more: { todos: 1, row: 2 } });
    expect(plan.rows).toBe(2);
  });

  it('draws above a row the card keeps, and asks for one only where no pill can give it up', () => {
    const kept = planGridBand([{ todos: [todo('a'), todo('b')], entry: false, extra: 0 }], [], 2, [
      true,
    ]);
    expect(kept.columns[0]).toMatchObject({
      pills: [{ row: 1 }],
      left: 1,
      more: { todos: 1, row: 2 },
    });
    // Every row a banner's: nothing of its own to give up, so it asks for the last.
    const asks = planGridBand(
      [{ todos: [], entry: false, extra: 1 }],
      [
        { column: 0, span: 1, row: 1 },
        { column: 0, span: 1, row: 2 },
      ],
      2,
    );
    expect(asks.columns[0]).toMatchObject({ reserve: true });
    expect(asks.columns[0]!.more).toBeUndefined();
  });
});

/**
 * Where the browser draws a marker's top on a plane this tall over 07:00 to 22:00, as it draws an
 * event block's starting at the same minute (`placeAtMinute`): its minute's share, then the block
 * gap, and the 1 px rule as well on the hour.
 */
const blockTop = (minute: number, height: number) =>
  ((minute - 420) / 900) * height + (minute % 60 === 0 ? 2 : 1);

describe('the ring’s hit area', () => {
  const line = { top: 50, bottom: 70, left: 10, right: 130 };

  it('runs from the line’s inline start to a little past its ring, the line’s full height', () => {
    const ring = { top: 54, bottom: 66, left: 12, right: 24 };
    expect(ringBox(line, ring, false)).toEqual({ ...line, right: 24 + RING_SLOP });
    const rtl = { top: 54, bottom: 66, left: 116, right: 128 };
    expect(ringBox(line, rtl, true)).toEqual({ ...line, left: 116 - RING_SLOP });
  });

  it('never leaves its line, whatever the ring measures', () => {
    const wide = { top: 0, bottom: 200, left: -50, right: 400 };
    expect(ringBox(line, wide, false)).toEqual(line);
    expect(ringBox(line, wide, true)).toEqual(line);
    const before = { top: 54, bottom: 66, left: -40, right: -20 };
    expect(ringBox(line, before, false)).toEqual({ ...line, right: line.left });
    const after = { top: 54, bottom: 66, left: 200, right: 220 };
    expect(ringBox(line, after, true)).toEqual({ ...line, left: line.right });
  });
});

describe('the marker plan', () => {
  const base = {
    height: 900,
    width: 150,
    startMin: 420,
    endMin: 1320,
    markerHeight: 22,
    obstacles: [] as Box[],
  };
  const at = (id: string, minute: number, top = blockTop(minute, 900)) => ({
    id,
    minute,
    top,
    left: 0,
    right: 150,
  });

  it('counts every to-do until the plane is measured', () => {
    expect(placeMarkers({ ...base, height: 0, todos: [at('a', 600)] })).toEqual({
      markers: [],
      hidden: ['a'],
    });
  });

  it('takes the top the browser draws, an event block’s at its minute, its hit area whole', () => {
    const plan = placeMarkers({ ...base, todos: [at('first', 420), at('soon', 420.5)] });
    expect(plan.markers.map((marker) => [marker.ids, marker.top])).toEqual([
      [['first', 'soon'], 2],
    ]);
    expect(hitBox(plan.markers[0], 22).top).toBe(1);
    // An event right under its 24 px still hides it.
    const covered = placeMarkers({
      ...base,
      obstacles: [{ top: 24.5, bottom: 60, left: 0, right: 150 }],
      todos: [at('first', 420)],
    });
    expect(covered.hidden).toEqual(['first']);
    // A top whose hit area would reach into the band above, as with no clearance, is counted;
    // and so is a to-do with no box, which the card places nowhere.
    expect(placeMarkers({ ...base, todos: [at('flush', 420, 0)] }).hidden).toEqual(['flush']);
    expect(placeMarkers({ ...base, todos: [at('nowhere', 600, NaN)] }).hidden).toEqual(['nowhere']);
  });

  it('never has one across the lanes join a lane’s, in whatever order they come (backlog item 970)', () => {
    const anna = { ...at('anna', 600), right: 75 };
    const ben = { ...at('ben', 600), left: 75 };
    const shared = { ...at('shared', 600), across: true };
    for (const todos of [
      [shared, anna, ben],
      [anna, ben, shared],
    ]) {
      const plan = placeMarkers({ ...base, todos });
      expect(plan.markers.map(({ ids }) => ids)).toEqual([['anna'], ['ben']]);
      expect(plan.hidden).toEqual(['shared']);
    }
    // Two of them stand as one, as two of a lane do.
    const two = placeMarkers({ ...base, todos: [shared, { ...shared, id: 'other' }] });
    expect(two.markers.map(({ ids }) => ids)).toEqual([['shared', 'other']]);
  });

  it('bounds and meets each marker at its own height, a scaled one’s taller (backlog item 680)', () => {
    // The day's height is the first probe's; each to-do carries the one its own probe measured.
    const sized = (id: string, minute: number, height: number) => ({ ...at(id, minute), height });
    // 44px from 871 runs past the plane's end; the 22px one before it does not decide that.
    expect(
      placeMarkers({ ...base, todos: [sized('small', 600, 22), sized('tall', 1290, 44)] }).hidden,
    ).toEqual(['tall']);
    // A 22px marker there fits, though the first probe measured 44px.
    expect(
      placeMarkers({
        ...base,
        markerHeight: 44,
        todos: [sized('tall', 600, 44), sized('small', 1290, 22)],
      }).hidden,
    ).toEqual([]);
    // A tall marker's hit area meets one 40 minutes on, which a 22px one would not.
    expect(
      placeMarkers({
        ...base,
        todos: [sized('tall', 600, 44), sized('next', 640, 22)],
      }).markers.map((marker) => marker.ids),
    ).toEqual([['tall', 'next']]);
    expect(
      placeMarkers({
        ...base,
        todos: [sized('short', 600, 22), sized('next', 640, 22)],
      }).markers.map((marker) => marker.ids),
    ).toEqual([['short'], ['next']]);
  });

  it('counts a to-do outside the hours, crossing their end, or over an event', () => {
    const plan = placeMarkers({
      ...base,
      obstacles: [{ top: 300, bottom: 360, left: 0, right: 150 }],
      todos: [
        at('early', 400),
        at('over', 710),
        at('end', 1310),
        at('late', 1330),
        at('free', 800),
      ],
    });
    expect(plan.hidden).toEqual(['early', 'over', 'end', 'late']);
    expect(plan.markers.map((marker) => marker.ids)).toEqual([['free']]);
  });

  it('collapses to-dos whose hit areas meet into the first', () => {
    const plan = placeMarkers({ ...base, todos: [at('a', 600), at('b', 610), at('c', 700)] });
    expect(plan.markers.map((marker) => [marker.minute, marker.ids])).toEqual([
      [600, ['a', 'b']],
      [700, ['c']],
    ]);
  });

  it('keeps a lane’s markers to its lane, an event in another lane no obstacle', () => {
    const plan = placeMarkers({
      ...base,
      obstacles: [{ top: 180, bottom: 240, left: 0, right: 75 }],
      todos: [
        { id: 'a', minute: 600, top: 182, left: 0, right: 75 },
        { id: 'b', minute: 600, top: 182, left: 75, right: 150 },
      ],
    });
    expect(plan.hidden).toEqual(['a']);
    expect(plan.markers.map((marker) => marker.ids)).toEqual([['b']]);
  });

  // The stop condition: a marker's hit area never meets an event or another marker (spec §4.4).
  it('never draws a hit area over an event or another marker, over a thousand random days', () => {
    const next = random(22);
    for (let day = 0; day < 1000; day += 1) {
      const lanes = 1 + Math.floor(next() * 3);
      const width = 90 + next() * 200;
      const height = 300 + next() * 900;
      const slot = (lane: number) => ({
        left: (width * lane) / lanes,
        right: (width * (lane + 1)) / lanes,
      });
      const obstacles: Box[] = Array.from({ length: Math.floor(next() * 8) }, () => {
        const top = next() * height;
        const left = next() * width;
        return {
          top,
          bottom: top + 4 + next() * 120,
          left,
          right: left + 6 + next() * width,
        };
      });
      const todos = Array.from({ length: Math.floor(next() * 12) }, (_, at) => {
        const minute = Math.floor(380 + next() * 1000);
        return {
          id: `t${at}`,
          minute,
          top: blockTop(minute, height),
          ...slot(Math.floor(next() * lanes)),
        };
      }).sort((a, b) => a.minute - b.minute);
      const markerHeight = 22 + next() * 10;
      const plan = placeMarkers({ ...base, height, width, markerHeight, obstacles, todos });
      const hits = plan.markers.map((marker) => hitBox(marker, markerHeight));
      for (const [index, hit] of hits.entries()) {
        expect(obstacles.some((box) => overlaps(box, hit))).toBe(false);
        expect(hits.some((other, at) => at !== index && overlaps(other, hit))).toBe(false);
        expect(hit.top).toBeGreaterThanOrEqual(0);
        expect(hit.bottom).toBeLessThanOrEqual(height + HIT_EXTRA);
        // A mouse's ring area (ring.ts) stays in the marker's own: a ring anywhere, even past it.
        const size = 4 + next() * 40;
        const left = hit.left - 20 + next() * (hit.right - hit.left + 40);
        const ring = { top: hit.top, bottom: hit.top + size, left, right: left + size };
        for (const rtl of [false, true]) {
          const area = ringBox(hit, ring, rtl);
          expect(area.left).toBeGreaterThanOrEqual(hit.left);
          expect(area.right).toBeLessThanOrEqual(hit.right);
          expect([area.top, area.bottom]).toEqual([hit.top, hit.bottom]);
          expect(obstacles.some((box) => overlaps(box, area))).toBe(false);
          expect(hits.some((other, at) => at !== index && overlaps(other, area))).toBe(false);
        }
      }
      const ids = [...plan.markers.flatMap((marker) => marker.ids), ...plan.hidden].sort();
      expect(ids).toEqual(todos.map((todo) => todo.id).sort());
    }
  });

  // The plane resizes between two placements, and a measurement that finds the same plan keeps
  // what is drawn: what is drawn must hold at the new size too.
  it('keeps every drawn hit area in the plane and clear, as the plane resizes between placements', () => {
    const next = random(46);
    for (let day = 0; day < 1000; day += 1) {
      const width = 90 + next() * 200;
      const events = Array.from({ length: Math.floor(next() * 6) }, () => {
        const start = 420 + next() * 860;
        return { start, end: start + 5 + next() * 120, left: next() * width * 0.8 };
      });
      // Event blocks scale with the plane, and keep a minimum height in pixels.
      const obstaclesAt = (height: number): Box[] =>
        events.map(({ start, end, left }) => {
          const top = ((start - 420) / 900) * height;
          return {
            top,
            bottom: Math.max(top + 18, ((end - 420) / 900) * height),
            left,
            right: width,
          };
        });
      const minutes = Array.from({ length: 1 + Math.floor(next() * 8) }, () =>
        next() < 0.3 ? 420 + Math.floor(next() * 3) : Math.floor(420 + next() * 890),
      ).sort((a, b) => a - b);
      const markerHeight = 22;
      const [from, to] = [200 + next() * 1700, 200 + next() * 1700];
      const place = (height: number) =>
        placeMarkers({
          ...base,
          height,
          width,
          markerHeight,
          obstacles: obstaclesAt(height),
          todos: minutes.map((minute, at) => ({
            id: `t${at}`,
            minute,
            top: blockTop(minute, height),
            left: 0,
            right: width,
          })),
        });
      const before = place(from);
      const after = place(to);
      const drawn = samePlan(before, after) ? before : after;
      const hits = drawn.markers.map((marker) =>
        hitBox({ ...marker, top: blockTop(marker.minute, to) }, markerHeight),
      );
      for (const [index, hit] of hits.entries()) {
        expect(hit.top).toBeGreaterThanOrEqual(0);
        expect(obstaclesAt(to).some((box) => overlaps(box, hit))).toBe(false);
        expect(hits.some((other, at) => at !== index && overlaps(other, hit))).toBe(false);
      }
    }
  });
});

//-----------------------------------------------------------------------------
// THE CARD
//-----------------------------------------------------------------------------

// The scaled-overlay test mounts the card four times and took 2.0 s here and 5.0 s on loaded
// CI runners, at the default limit; the side-bar test beside it takes 1.4 s here.
/** The layer a sheet puts a selector on. */
const zIndex = (sheet: string, selector: string) =>
  Number(
    declarations(sheet).find(
      (each) =>
        each.at.length === 0 && each.selectors.includes(selector) && each.property === 'z-index',
    )?.value,
  );

describe('Grid’s to-dos', { timeout: 30_000 }, () => {
  it('draws an end-of-day due in the all-day band, but counts 23:59:00 in "+N more"', async () => {
    lists[CHORES] = [pushed('g1', 'Pack the picnic basket', { due: '2026-06-17T23:59:59Z' })];
    const card = await mount({ time_grid: { allday_band_max_rows: 2 } });
    expect($$(card, '.todo-grid-pill .todo-grid-title').map(text)).toEqual([
      'Pack the picnic basket',
    ]);
    expect(mores(card)).toEqual([]);

    await push(card, CHORES, [
      ...lists[CHORES],
      pushed('g2', 'Bring in the bike', { due: '2026-06-17T23:59:00Z' }),
    ]);
    expect(pills(card)).toHaveLength(1);
    expect(mores(card)).toEqual(['0/2 +1 more']);
  });

  it('draws date-only ones as pills in the band, today’s overdue entry first', async () => {
    const card = await mount();
    // Today is the grid's first day, column 2; the band opened for them, Camp keeping its row.
    expect(pills(card)).toEqual(['2/1 1 overdue', '2/2 Call the dentist', '3/1 Pack the swim bag']);
    // A third row for today's "+N more", for the timed ones an unmeasured plane does not draw.
    expect($(card, '.grid-allday-band')!.style.gridTemplateRows).toBe('repeat(3, auto)');
    expect(text($(card, '.grid-banner-title'))).toBe('Camp');
  });

  it('counts every timed one the plane does not draw in its day’s "+N more", on its lowest free row', async () => {
    const card = await mount();
    expect($$(card, '.todo-grid-marker')).toHaveLength(0);
    expect(mores(card)).toEqual(['0/3 +4 more', '1/2 +1 more']);
  });

  it('keeps a day’s to-dos as its all-day events that are over fold, and counts both under them', async () => {
    const today = (summary: string) => ({
      calendar: ANNA,
      summary,
      start: { date: '2026-06-17' },
      end: { date: '2026-06-18' },
    });
    moreEvents = ['Glass', 'Metal'].map(today);
    const config = {
      entities: [{ entity: ANNA, allday_expires_at: '11:00' }, BEN],
      time_grid: { allday_band_max_rows: 5 },
    };
    const card = await mount(config);
    const drawn = () => [
      ...$$(card, '.grid-banner-title').map(text),
      ...pills(card).filter((pill) => pill.startsWith('2/')),
      ...mores(card).filter((more) => more.startsWith('0/')),
    ];
    expect(drawn()).toEqual([
      'Camp',
      'Glass',
      'Metal',
      '2/3 1 overdue',
      '2/4 Call the dentist',
      '0/5 +4 more',
    ]);

    vi.setSystemTime(new Date('2026-06-17T11:00:00Z'));
    card.requestUpdate();
    await play(card);
    expect(drawn()).toEqual(['Camp', '2/1 1 overdue', '2/2 Call the dentist', '0/3 +6 more']);
    expect($(card, '.grid-more')!.getAttribute('aria-label')).toContain('2 events, 4 to-dos');

    // With no to-do to count, it still leaves theirs the rows above it.
    await push(card, CHORES, [pushed('g1', 'Call the dentist', { due: '2026-06-17' })]);
    expect(drawn()).toEqual(['Camp', '2/1 Call the dentist', '0/2 +2 more']);
  });

  it('keeps the counts of events and of to-dos in the order of the days, whichever comes or goes', async () => {
    const fairs = (day: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        calendar: ANNA,
        summary: `Fair ${index}`,
        start: { date: `2026-06-${day}` },
        end: { date: `2026-06-${day + 1}` },
      }));
    const chores = (day: number, count: number) =>
      Array.from({ length: count }, (_, index) =>
        pushed(`c${day}-${index}`, `Chore ${index}`, { due: `2026-06-${day}` }),
      );
    // To-dos alone today and on Tuesday, events alone on Thursday.
    moreEvents = fairs(18, 3);
    lists = { [CHORES]: [...chores(17, 3), ...chores(23, 3)] };
    const card = await mount({ time_grid: { allday_band_max_rows: 1 } });
    const days = () => mores(card).map((more) => more.split('/')[0]);
    expect(days()).toEqual(['0', '1', '6']);
    const buttons = $$(card, '.grid-more');
    // Events join Tuesday's to-dos, and go again.
    for (const events of [[...fairs(18, 3), ...fairs(23, 3)], fairs(18, 3)]) {
      moreEvents = events;
      await (card as Card & { updateEvents(mode: string): Promise<void> }).updateEvents('reload');
      await play(card);
      expect(days()).toEqual(['0', '1', '6']);
      expect($$(card, '.grid-more')).toEqual(buttons);
    }
  });

  it('counts a day’s to-dos and today’s overdue ones beside the date on a card too low for a band', async () => {
    const own = (name: 'clientHeight' | 'offsetHeight', wanted: string, px: number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains(wanted) ? px : 0;
      });
    own('clientHeight', 'content-container', 100);
    own('offsetHeight', 'grid-head', 55);
    lists = {
      [CHORES]: [
        pushed('a', 'Call the dentist', { due: '2026-06-17' }),
        pushed('b', 'Return the library books', { due: '2026-06-15' }),
        pushed('c', 'Pack the swim bag', { due: '2026-06-18' }),
      ],
    };
    const card = await mount({ height: '100px' });
    expect($(card, '.grid-low')).not.toBeNull();
    expect($$(card, '.todo-grid-pill, .todo-grid-mark, .todo-grid-entry')).toEqual([]);
    expect(
      $$(card, '.grid-day-header .grid-more').map((more) => more.getAttribute('aria-label')),
    ).toEqual([
      expect.stringMatching(/^\+2 more, 2 to-dos, .*June 17/),
      expect.stringMatching(/^\+1 more, 1 to-do, .*June 18/),
      // Camp, on each of its days.
      ...[19, 20, 21].map((day) => expect.stringMatching(new RegExp(`June ${day}`))),
    ]);
  });

  it('counts the band’s rows afresh once a to-do in it has a time (backlog item 969)', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('content-container') ? 300 : 0;
    });
    let track = 40;
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({ gridTemplateRows: `${track}px ${track}px`, rowGap: '2px' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    const chores = (due: string) => [
      pushed('a', 'Call the dentist', { due }),
      pushed('b', 'Feed the cat', { due: '2026-06-17' }),
      pushed('c', 'Pack the swim bag', { due: '2026-06-17' }),
    ];
    lists = { [CHORES]: chores('2026-06-17') };
    const card = await mount({ height: '300px', time_grid: { allday_band_max_rows: 5 } });
    const rows = () => (card as unknown as { _gridRoom: { rows: number | null } })._gridRoom.rows;
    expect(rows()).toBe(2);
    // Its rows as they were, the tallest one still counts.
    track = 20;
    card.requestUpdate();
    await play(card);
    expect(rows()).toBe(2);
    await push(card, CHORES, chores('2026-06-17T18:15:00Z'));
    expect(rows()).toBe(4);
  });

  it('draws a timed one where no event is, collapses those that meet, counts the rest', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    expect(markers(card)).toEqual([
      // 10:30 and 10:40 meet: one marker opening the Day Panel. 14:00 on Thursday is free.
      '0 Feed the cat · +1 more 23.333333333333332%',
      '1 Pick up the parcel 46.666666666666664%',
    ]);
    // Today counts the one over Football and the one after the drawn hours.
    expect(mores(card)).toEqual(['0/3 +2 more']);
  });

  it.each([true, false])(
    'draws a marker’s title as a timed event’s with scroll_long_titles %s, a pill’s as a banner’s (backlog item 1041)',
    async (on) => {
      unlayOut = layOutGrid();
      const card = await mount({ scroll_long_titles: on });
      const words = (part: string) =>
        $$(card, `${part} > .todo-grid-title`).map((title) =>
          text(title.querySelector(':scope > .event-title-scroll')),
        );
      expect(words('.todo-grid-marker')).toEqual(
        // One to-do's marker, and one that stands for several, whose count stays outside.
        on ? ['Feed the cat', 'Pick up the parcel'] : ['', ''],
      );
      expect(words('.todo-grid-pill').join('')).toBe('');
      // "+1" for where the count is too long; the name says all of it either way.
      expect($(card, '.todo-grid-extra')!.dataset.few).toBe('+1');
      expect($(card, '.todo-grid-group')!.getAttribute('aria-label')).toContain('+1 more');
      expect($$(card, '.todo-grid-scrolls')).toHaveLength(on ? 2 : 0);
      expect($$(card, '.todo-grid-marker > .event-title.title-scrollable')).toHaveLength(
        on ? 2 : 0,
      );
      expect(markers(card).map((marker) => marker.replace(/ [\d.]+%$/, ''))).toEqual([
        '0 Feed the cat · +1 more',
        '1 Pick up the parcel',
      ]);
    },
  );

  it('bounds a marker at a list’s scale by its own probe, not the day’s first (backlog item 680)', async () => {
    unlayOut = layOutGrid();
    // Thursday: Shopping's 10:30 probe is the day's first, 22px; Chores, linked to Anna at 2, is
    // 44px at 21:30, which runs past the plane's end where 22px would not.
    lists = {
      [CHORES]: [pushed('late', 'Lock the shed', { due: '2026-06-18T21:30:00Z' })],
      [SHOPPING]: [pushed('early', 'Buy bread', { due: '2026-06-18T10:30:00Z' })],
    };
    const card = await mount({
      entities: [{ entity: ANNA, text_scale: 2 }, BEN],
      todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    });
    expect(markers(card)).toEqual(['1 Buy bread 23.333333333333332%']);
    expect(mores(card)).toEqual(['1/1 +1 more']);
  });

  it('names the first passed time without naming one list for a collapsed group', async () => {
    vi.setSystemTime(new Date('2026-06-17T10:35:00Z'));
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: [pushed('early', 'Feed the cat', { due: '2026-06-17T10:30:00Z' })],
      [SHOPPING]: [pushed('later', 'Buy bread', { due: '2026-06-17T10:40:00Z' })],
    };
    const card = await mount();
    const label = $(card, '.todo-grid-group')!.getAttribute('aria-label');
    expect(label).toMatch(/^Feed the cat · 10:30 has passed · \+1 more/);
    expect(label).not.toMatch(/Chores|Shopping/);
    expect(label).toMatch(/, Show all$/);
  });

  it('draws a collapsed marker neither a ring nor a lock, as a press on it opens them all', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: [pushed('early', 'Feed the cat', { due: '2026-06-17T10:30:00Z' })],
      [SHOPPING]: [pushed('later', 'Buy bread', { due: '2026-06-17T10:40:00Z' })],
    };
    for (const first of [15, 0]) {
      const hass = fakeHass();
      hass.states[CHORES].attributes.supported_features = first;
      const card = await mount({}, undefined, hass);
      const group = $(card, '.todo-grid-group')!;
      expect(group.querySelector('.todo-line-ring')!.className).toBe('todo-line-ring group');
      expect(group.getAttribute('aria-haspopup')).toBe('dialog');
      card.remove();
    }
  });

  it('opens a marker’s details, and the Day Panel from a collapsed marker or the mark', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const thursday = $$(card, '.todo-grid-marker').find((marker) =>
      text(marker).startsWith('Pick up'),
    )!;
    thursday.click();
    await play(card);
    const popover = document.body.querySelector(EVENT_POPOVER_TAG);
    expect(text(popover?.shadowRoot?.querySelector('dialog'))).toContain('Pick up the parcel');
    document.body.querySelector(EVENT_POPOVER_TAG)?.remove();

    $(card, '.todo-grid-group')!.click();
    await play(card);
    const panel = document.body.querySelector(DAY_PANEL_TAG);
    const rows = text(panel?.shadowRoot?.querySelector('.day-panel'));
    for (const title of [
      'Call the dentist',
      'Feed the cat',
      'Water the plants',
      'Take out the recycling',
      'Bring the bike in',
    ]) {
      expect(rows).toContain(title);
    }
  });

  it('names the "+N more" by what it counts, and keeps a press on any part off the slots', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const more = $(card, '.grid-more')!;
    expect(more.getAttribute('aria-label')).toBe('+2 more, 2 to-dos, Wednesday, June 17');
    const dialogs: string[] = [];
    card.addEventListener('show-dialog', (ev) =>
      dialogs.push(
        `${(ev as CustomEvent).detail.dialogTag} ${(ev as CustomEvent).detail.dialogParams?.mode ?? ''}`,
      ),
    );
    for (const target of [more, $(card, '.todo-grid-pill:not(.todo-grid-entry)')!]) {
      target.click();
      await play(card);
    }
    // The Day Panel and a to-do's details, never a new event.
    expect(dialogs.some((dialog) => dialog.endsWith(' new'))).toBe(false);
    expect(dialogs).toHaveLength(2);
  });

  it('puts the entry in today’s header while the sidebar is open, or no band row is free', async () => {
    const open = await mount({ todos: { sidebar: 'open' } }, 1600);
    expect(pills(open).some((pill) => pill.includes('overdue'))).toBe(false);
    expect(text($(open, '.todo-grid-overdue'))).toContain('1');
    document.body.replaceChildren();

    lists = {
      [CHORES]: CHORE_ITEMS.filter((item) => !['g1', 'g4', 'g5'].includes(item.uid ?? '')),
      [SHOPPING]: [],
    };
    unlayOut = layOutGrid();
    const free = await mount({ time_grid: { allday_band_max_rows: 1 }, days_to_show: 4 });
    // Friday's Camp holds the one row on its days, not today's: today's entry takes it.
    expect(pills(free)[0]).toBe('2/1 1 overdue');
    document.body.replaceChildren();

    // With to-dos the plane does not draw, today's one row is its "+N more": the entry goes after
    // its date, as Month's goes to its date row.
    lists = { [CHORES]: CHORE_ITEMS.filter((item) => item.uid !== 'g1'), [SHOPPING]: [] };
    const full = await mount({ time_grid: { allday_band_max_rows: 1 }, days_to_show: 4 });
    expect(pills(full).some((pill) => pill.includes('overdue'))).toBe(false);
    expect(mores(full)[0]).toBe('0/1 +2 more');
    expect(text($(full, '.todo-grid-mark .todo-grid-overdue'))).toContain('1');
  });

  it('opens Overdue’s peek from its entry, in the band or in today’s header (602)', async () => {
    const opened = async (card: Card, entry: HTMLElement) => {
      const shown: string[] = [];
      card.addEventListener('show-dialog', (ev) =>
        shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
      );
      expect(entry.getAttribute('aria-haspopup')).toBe('dialog');
      entry.click();
      await play(card);
      expect(shown).toEqual([DAY_PANEL_TAG]);
      const root = document.body.querySelector(DAY_PANEL_TAG)!.shadowRoot!;
      expect(text(root.querySelector('#day-panel-day'))).toBe('Overdue');
      expect($(card, '.todo-view')).toBeNull();
    };
    const open = await mount({ todos: { sidebar: 'open' } }, 1600);
    await opened(open, $(open, 'button.todo-grid-overdue')!);
    document.body.replaceChildren();

    lists = {
      [CHORES]: CHORE_ITEMS.filter((item) => !['g1', 'g4', 'g5'].includes(item.uid ?? '')),
      [SHOPPING]: [],
    };
    unlayOut = layOutGrid();
    const free = await mount({ time_grid: { allday_band_max_rows: 1 }, days_to_show: 4 });
    await opened(free, $(free, 'button.todo-grid-entry')!);
  });

  it('puts today’s overdue entry beside the number without reserving weather space', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
    const mark = $(card, '.todo-grid-mark')!;
    expect(mark.classList.contains('below')).toBe(false);
    expect([mark.style.marginInlineStart, mark.style.marginBlockStart]).toEqual(['64px', '6px']);
    for (const date of $$(card, '.grid-day-header .column-date-content')) {
      expect(date.style.paddingInlineEnd).toBe('');
    }
  });

  it('puts the entry at the end of the number and above the month with weather', async () => {
    setWeatherWidth(40);
    unlayOut = layOutGrid();
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: { weather: { position: 'both' } },
      },
      1600,
    );
    expect($$(card, '.grid-day-header .weather').length).toBeGreaterThan(0);
    const mark = $(card, '.todo-grid-mark')!;
    expect(mark.classList.contains('below')).toBe(false);
    expect([mark.style.marginInlineStart, mark.style.marginBlockStart]).toEqual(['64px', '6px']);
  });

  it('does not shorten the weather to make room for the entry', async () => {
    setWeatherWidth(70);
    unlayOut = layOutGrid();
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: { weather: { position: 'date' } },
      },
      1600,
    );
    expect($(card, '.grid-day-header .weather')!.getBoundingClientRect().width).toBe(54);
    const mark = $(card, '.todo-grid-mark')!;
    expect(mark.classList.contains('below')).toBe(false);
    expect(mark.style.marginInlineStart).toBe('64px');
  });

  it('measures in layout pixels while a transform scales the card, as the full-size overlay grows (backlog item 591)', async () => {
    // The overlay grows its frame from a tenth of its size, which no resize reports: whatever is
    // measured then must hold once the grow ends.
    setWeatherWidth(40);
    unlayOut = layOutGrid();
    setDrawnScale(0.5);
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: { weather: { position: 'date' } },
      },
      1600,
    );
    const mark = () => $(card, '.todo-grid-mark')!;
    const placed = () => [
      mark().classList.contains('below'),
      mark().style.marginInlineStart,
      mark().style.marginBlockStart,
    ];
    expect(placed()).toEqual([false, '64px', '6px']);
    setDrawnScale(1);
    await play(card, 100);
    expect(placed()).toEqual([false, '64px', '6px']);

    // On a second line, where the date leaves it no room: as far under the dates as at full size.
    setDateWidth(140);
    document.body.replaceChildren();
    setDrawnScale(0.5);
    const narrow = await mount({ todos: { sidebar: 'open' } }, 1600);
    const under = () => {
      const each = $(narrow, '.todo-grid-mark')!;
      return [each.classList.contains('below'), each.style.marginBlockStart];
    };
    expect(under()).toEqual([true, '50px']);
    setDrawnScale(1);
    await play(narrow, 100);
    expect(under()).toEqual([true, '50px']);
    setDateWidth(60);

    // The markers too: those that meet, and two 25 px apart, which stay apart because each hit
    // area reaches one layout pixel past its marker (HIT_EXTRA) at any scale. Read at half size,
    // that pixel would be two, and they would meet.
    lists = {
      [CHORES]: [...CHORE_ITEMS, pushed('g9', 'Feed the fish', { due: '2026-06-18T14:25:00Z' })],
      [SHOPPING]: [],
    };
    document.body.replaceChildren();
    const full = await mount();
    const drawn = [markers(full), mores(full)];
    expect(drawn).toEqual([
      [
        '0 Feed the cat · +1 more 23.333333333333332%',
        '1 Pick up the parcel 46.666666666666664%',
        '1 Feed the fish 49.44444444444444%',
      ],
      ['0/3 +2 more'],
    ]);
    document.body.replaceChildren();
    setDrawnScale(0.5);
    const timed = await mount();
    expect([markers(timed), mores(timed)]).toEqual(drawn);
  });

  it('keeps the same slot where the day’s weather draws nothing', async () => {
    unlayOut = layOutGrid();
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: {
          weather: { position: 'date', date: { show_conditions: false, show_high_temp: false } },
        },
      },
      1600,
    );
    expect($$(card, '.grid-day-header .weather').length).toBeGreaterThan(0);
    expect($(card, '.todo-grid-mark')!.style.marginInlineStart).toBe('64px');
  });

  it('keeps the entry in the same slot when a forecast arrives later', async () => {
    setWeatherWidth(40);
    heldForecast = [];
    unlayOut = layOutGrid();
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: { weather: { position: 'date' } },
      },
      1600,
    );
    expect($(card, '.todo-grid-mark')!.style.marginInlineStart).toBe('64px');
    for (const send of heldForecast) send();
    await play(card);
    expect($$(card, '.grid-day-header .weather').length).toBeGreaterThan(0);
    expect($(card, '.todo-grid-mark')!.style.marginInlineStart).toBe('64px');
  });

  it('keeps the slot and timed markers when resized weather still fits underneath', async () => {
    setWeatherWidth(30);
    unlayOut = layOutGrid();
    const card = await mount(
      {
        todos: { sidebar: 'open' },
        weather_entity: WEATHER,
        time_grid: { weather: { position: 'date' } },
      },
      1600,
    );
    expect($(card, '.todo-grid-mark')!.style.marginInlineStart).toBe('64px');
    const weather = $(card, '.grid-day-header .weather')!;
    expect(deliverWidth(weather, 30, 20)).toBeGreaterThan(0);
    await play(card, 100);
    // The weather widens in its track, as a font or a theme widens it: the header keeps its size.
    setWeatherWidth(40);
    deliverWidth(weather, 40, 20);
    const stale = () => $$(card, '.todo-grid-day').map((layer) => layer.hasAttribute('data-stale'));
    expect(stale().every((each) => !each)).toBe(true);
    await play(card, 100);
    expect($(card, '.todo-grid-mark')!.style.marginInlineStart).toBe('64px');
  });

  it('takes a second line under the dates where the number leaves too little room', async () => {
    setDateWidth(140);
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
    const mark = () => $(card, '.todo-grid-mark')!;
    expect(mark().classList.contains('below')).toBe(true);
    expect(mark().style.marginBlockStart).toBe('50px');
    // Off the date's line and within its own column.
    expect(styleOf(mark(), 'max-inline-size')).toBe('calc(100% - 0px)');
    card.requestUpdate();
    await play(card, 100);
    expect(mark().classList.contains('below')).toBe(true);
    // Bounded to the column, too wide for it, its glyph wraps above its number.
    const wraps = declarations(todoStyles(css).cssText)
      .filter(
        (each) =>
          each.selectors.some((selector) => selector.startsWith('.todo-grid-mark.below')) &&
          ['flex-wrap', 'max-inline-size'].includes(each.property),
      )
      .map((each) => `${each.selectors.join(', ')} { ${each.property}: ${each.value} }`);
    expect(wraps).toEqual([
      '.todo-grid-mark.below { flex-wrap: wrap }',
      '.todo-grid-mark.below > * { flex-wrap: wrap }',
      '.todo-grid-mark.below > * { max-inline-size: 100% }',
    ]);
  });

  it('places the entry at the final offset on the first draw after widening', async () => {
    setDateWidth(140);
    setFallbackHeight(24);
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
    const mark = () => $(card, '.todo-grid-mark')!;
    expect(mark().classList.contains('below')).toBe(true);
    expect($(card, '.grid-day-header')!.getBoundingClientRect().height).toBe(74);

    const styles: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const { oldValue } of records) if (oldValue) styles.push(oldValue);
    });
    observer.observe(mark(), { attributeFilter: ['style'], attributeOldValue: true });
    setDateWidth(60);
    expect(deliverWidth($(card, '.grid-day-header.today')!, 150, 74)).toBeGreaterThan(0);
    await settle([card]);
    vi.advanceTimersToNextFrame();
    await settle([card]);
    observer.disconnect();
    expect(mark().classList.contains('below')).toBe(false);
    const height = $(card, '.grid-day-header')!.getBoundingClientRect().height;
    const first = document.createElement('div').style;
    first.cssText = [...styles, mark().style.cssText].find(
      (style) => !style.includes('max-inline-size'),
    )!;
    const top = first.marginBlockEnd
      ? height - parseFloat(first.marginBlockEnd) - mark().getBoundingClientRect().height
      : parseFloat(first.marginBlockStart);
    expect(top).toBe(6);
  });

  it('measures again when the entry’s own size is reported changed, the markers shown', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
    const mark = () => $(card, '.todo-grid-mark')!;
    expect(mark().classList.contains('below')).toBe(false);
    expect(deliverWidth(mark(), 30, 24)).toBeGreaterThan(0);
    await play(card, 100);
    // A larger font widens it past the 86px available after the date, with nothing redrawn.
    setMarkPartWidth(90);
    deliverWidth(mark(), 90, 24);
    const stale = () => $$(card, '.todo-grid-day').map((layer) => layer.hasAttribute('data-stale'));
    expect(stale().every((each) => !each)).toBe(true);
    await play(card, 100);
    expect(mark().classList.contains('below')).toBe(true);
  });

  it('paints the entry over its date’s box, which spans the header, so a press reaches it', () => {
    expect(zIndex(todoStyles(css).cssText, '.todo-grid-mark')).toBeGreaterThan(
      zIndex(cardStyles.cssText, '.column-date-content'),
    );
  });

  it('opens the Day Panel from the band’s "+N more" on a card without lists, and keeps it open', async () => {
    moreEvents = [
      {
        calendar: ANNA,
        summary: 'Fair',
        start: { date: '2026-06-19' },
        end: { date: '2026-06-20' },
      },
    ];
    const card = await mount({ todo_lists: [], time_grid: { allday_band_max_rows: 1 } });
    // Friday holds Camp and the fair in one row: "+2 more", Camp counted on each of its days.
    expect(mores(card)).toEqual(['2/1 +2 more', '3/1 +1 more', '4/1 +1 more']);
    expect($$(card, '.grid-banner')).toEqual([]);
    $(card, '.grid-more')!.click();
    await play(card);
    const panel = document.body.querySelector(DAY_PANEL_TAG) as HTMLElement & { open?: boolean };
    const rows = text(panel?.shadowRoot?.querySelector('.day-panel'));
    expect(rows).toContain('Camp');
    expect(rows).toContain('Fair');
    // A later update of the card leaves it open: it belongs to the "+N more" it opened from.
    card.requestUpdate();
    await play(card);
    expect(text(panel.shadowRoot?.querySelector('.day-panel'))).toContain('Fair');
  });

  it('keeps finished events in Grid overflow even when Month hides them', async () => {
    moreEvents = ['Fair', 'Picnic'].map((summary) => ({
      calendar: ANNA,
      summary,
      start: { date: '2026-06-16' },
      end: { date: '2026-06-17' },
    }));
    const card = await mount({
      todo_lists: [],
      start_date: '2026-06-16',
      time_grid: { allday_band_max_rows: 1, show_past_events: true },
      month: { show_past_events: false },
    });
    expect(mores(card)[0]).toBe('0/1 +2 more');
    $(card, '.grid-more')!.click();
    await play(card);
    const panel = document.body.querySelector(DAY_PANEL_TAG);
    const rows = text(panel?.shadowRoot?.querySelector('.day-panel-rows'));
    expect(rows).toContain('Fair');
    expect(rows).toContain('Picnic');
  });

  it.each([false, true])(
    'lists ongoing Grid banners with Month banners off (duplicates: %s)',
    async (duplicates) => {
      moreEvents = ['Fair', duplicates ? 'Fair' : 'Picnic', 'Finished'].map((summary, index) => ({
        calendar: index === 1 ? BEN : ANNA,
        summary,
        start: { dateTime: '2026-06-15T09:00:00Z' },
        end: { dateTime: summary === 'Finished' ? '2026-06-16T18:00:00Z' : '2026-06-18T18:00:00Z' },
      }));
      const card = await mount({
        todo_lists: [],
        start_date: '2026-06-16',
        time_grid: {
          allday_band_max_rows: 1,
          multiday_banners: true,
          show_past_events: false,
          filter_duplicates: false,
        },
        month: { multiday_banners: false, filter_duplicates: true },
      });
      expect(mores(card)[0]).toBe('0/1 +2 more');
      $(card, '.grid-more')!.click();
      await play(card);
      const panel = document.body.querySelector(DAY_PANEL_TAG);
      const rows = text(panel?.shadowRoot?.querySelector('.day-panel-rows'));
      expect(rows.match(/Fair/g)).toHaveLength(duplicates ? 2 : 1);
      if (!duplicates) expect(rows).toContain('Picnic');
      // The panel lists the whole date, what Grid leaves out as over included.
      expect(rows).toContain('Finished');
    },
  );

  it.each([true, false])(
    'merges banner copies in Grid overflow with Grid lanes %s',
    async (lanes) => {
      moreEvents = [ANNA, BEN].flatMap((calendar) =>
        ['Fair', 'Picnic'].map((summary) => ({
          calendar,
          summary,
          start: { date: '2026-06-17' },
          end: { date: '2026-06-18' },
        })),
      );
      const card = await mount({
        todo_lists: [],
        lanes: true,
        time_grid: {
          lanes,
          allday_band_max_rows: 1,
          multiday_banners: true,
          show_past_events: true,
          filter_duplicates: true,
        },
        month: { multiday_banners: false, filter_duplicates: false },
      });
      expect(mores(card)).toEqual(['0/1 +2 more']);
      $(card, '.grid-more')!.click();
      await play(card);
      const panel = document.body.querySelector(DAY_PANEL_TAG);
      const rows = text(panel?.shadowRoot?.querySelector('.day-panel-rows'));
      expect(rows.match(/Fair|Picnic/g)).toEqual(['Fair', 'Picnic']);
    },
  );

  it('says a lane holds nothing only once the list drawn in it has answered', async () => {
    // Chores links Ben's calendar, so it is drawn in that calendar's lane; Shopping is in none.
    silentLists = new Set([CHORES, SHOPPING]);
    const config = {
      lanes: true,
      days_to_show: 1,
      entities: [ANNA, { entity: BEN, lane: 'Team', allowlist: 'nothing' }],
      todo_lists: [{ entity: CHORES, link_calendar: BEN }, SHOPPING],
    };
    const card = await mount(config);
    const notes = (of = card) =>
      $$(of, '.lane-header').map((head) => head.querySelector('.label-name') !== null);
    expect(notes()).toEqual([false, false]);
    await push(card, CHORES, [pushed('g1', 'Call the dentist', { due: '2026-06-17' })]);
    expect(notes()).toEqual([false, false]);
    await push(card, CHORES, []);
    expect(notes()).toEqual([false, true]);

    // A card that starts from what the browser kept of the list has no answer yet either.
    card.remove();
    await play(null);
    const again = await mount(config);
    expect(notes(again)).toEqual([false, false]);
    await push(again, CHORES, []);
    expect(notes(again)).toEqual([false, true]);
  });

  it('closes a Day Panel whose "+N more" moves to another day', async () => {
    const fairs = (date: string) =>
      ['Fair', 'Picnic'].map((summary) => ({
        calendar: ANNA,
        summary,
        start: { date },
        end: { date: date.replace(/\d\d$/, (day) => String(Number(day) + 1)) },
      }));
    moreEvents = fairs('2026-06-17');
    const card = await mount({ todo_lists: [], time_grid: { allday_band_max_rows: 1 } });
    // Wednesday's two share its one row, and Camp keeps Friday's: the button after Camp's.
    expect(mores(card)).toEqual(['0/1 +2 more']);
    const wednesday = $(card, '.grid-more')!;
    wednesday.click();
    await play(card);
    const panel = () =>
      document.body.querySelector(DAY_PANEL_TAG) as (HTMLElement & { open?: boolean }) | null;
    expect(text(panel()?.shadowRoot?.querySelector('.day-panel'))).toContain('Picnic');
    // Moved to Thursday: Thursday's "+N more" is a button of its own, and Wednesday's leaves with
    // the panel it opened, rather than the same button, renamed, keeping it open.
    moreEvents = fairs('2026-06-18');
    await (card as unknown as { updateEvents(force?: boolean): Promise<void> }).updateEvents(true);
    await play(card);
    expect(mores(card)).toEqual(['1/1 +2 more']);
    expect(wednesday.isConnected).toBe(false);
    expect(panel()?.open ?? false).toBe(false);
  });

  it('is no button of its own where Grid draws a "+N more" on a card without lists', async () => {
    moreEvents = [
      {
        calendar: ANNA,
        summary: 'Fair',
        start: { date: '2026-06-19' },
        end: { date: '2026-06-20' },
      },
    ];
    const config = {
      todo_lists: [],
      toolbar: { show: false },
      tap_action: { action: 'more-info' },
      event_tap_action: { action: 'none' },
    };
    const plain = await mount(config);
    expect($$(plain, '.grid-more')).toEqual([]);
    expect($(plain, 'ha-card')!.getAttribute('role')).toBe('button');
    document.body.replaceChildren();
    const card = await mount({ ...config, time_grid: { allday_band_max_rows: 1 } });
    expect($$(card, '.grid-more').length).toBeGreaterThan(0);
    expect($(card, 'ha-card')!.hasAttribute('role')).toBe(false);
  });

  it('keeps a day’s band row for "+N more" where its to-dos need it and a banner holds it', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: [pushed('x1', 'Bring the bike in', { due: '2026-06-19T22:30:00Z' })],
      [SHOPPING]: [],
    };
    const card = await mount({ time_grid: { allday_band_max_rows: 1 } });
    // Friday's one row is Camp's; its to-do after the drawn hours needs a "+N more", so the row is
    // the day's "+N more", counting both, and Camp is counted on each of its days.
    expect(mores(card)).toEqual(['2/1 +2 more', '3/1 +1 more', '4/1 +1 more']);
    expect($(card, '.grid-more')!.getAttribute('aria-label')).toBe(
      '+2 more, 1 event, 1 to-do, Friday, June 19',
    );
    expect($$(card, '.grid-banner')).toEqual([]);
  });

  it('draws no count of to-dos in a day’s header', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    expect($$(card, '.todo-grid-mark')).toEqual([]);
    expect($$(card, '.grid-head .todo-line-ring')).toEqual([]);
  });
});

describe('a press on a Grid pill or marker', () => {
  /** A Grid with its plane laid out, its writes and dialogs watched. */
  const setUp = async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    const shown: string[] = [];
    card.addEventListener('show-dialog', (ev) =>
      shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
    );
    const sent = () =>
      calls.mock.calls
        .map(([message]) => message as { service?: string; service_data?: unknown })
        .filter((message) => message.service === 'update_item')
        .map((message) => message.service_data);
    const titled = (title: string) => () =>
      layOutLine(
        $$(card, '.todo-grid-pill, .todo-grid-marker').find(
          (each) => text(each.querySelector('.todo-grid-title')) === title,
        )!,
      );
    return { card, shown, sent, titled };
  };

  it('checks a pill or a marker off from a mouse on its ring, sent once the cancel window ends', async () => {
    const { card, shown, sent, titled } = await setUp();
    const pill = titled('Pack the swim bag');
    const marker = titled('Pick up the parcel');
    expect(pill().classList.contains('todo-grid-pill')).toBe(true);
    expect(marker().classList.contains('todo-grid-marker')).toBe(true);
    pressLine(pill(), 'mouse', ON_RING);
    // A press the browser gave the marker in its reach past its box (HIT_EXTRA), at a whole pixel
    // as WebKit reports a mouse: its ring's area reaches there too.
    pressLine(marker(), 'mouse', { x: ON_RING.x, y: 50 - HIT_EXTRA });
    await play(card, 100);
    expect(shown).toEqual([]);
    for (const line of [pill(), marker()]) {
      expect(line.classList.contains('todo-completed')).toBe(true);
    }
    expect(sent()).toEqual([]);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([
      { item: 'g6', status: 'completed' },
      { item: 'g7', status: 'completed' },
    ]);
  });

  it('marks a pill or a marker whose check-off is not saved, saying why in its name and tooltip (backlog item 584)', async () => {
    const { card, titled } = await setUp();
    // Home Assistant refuses the check-off; it answers nothing else here.
    const callWS = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    callWS.mockImplementation((message) =>
      (message as { type?: string }).type === 'call_service'
        ? Promise.reject({ code: 'service_validation_error', message: 'Locked' })
        : new Promise(() => {}),
    );
    for (const title of ['Pack the swim bag', 'Pick up the parcel']) {
      expect(titled(title)().hasAttribute('title')).toBe(false);
      pressLine(titled(title)(), 'mouse', ON_RING);
    }
    await play(card, 100);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    for (const title of ['Pack the swim bag', 'Pick up the parcel']) {
      const part = titled(title)();
      expect(part.className, title).toContain('todo-unsaved');
      expect(part.title, title).toBe('Not saved: Locked');
      expect(part.getAttribute('aria-label'), title).toMatch(/Not saved: Locked$/);
    }
    // Its title takes the error ink, after every other ink a rule gives that title; a completed pill's
    // ink is the pill's own, which the title's rule overrides.
    const color = declarations(todoStyles(css).cssText).filter((each) => each.property === 'color');
    for (const [title, others] of [
      [
        '.todo-line.todo-unsaved .month-line-title',
        [
          '.todo-line.todo-overdue .month-line-title',
          '.todo-line.todo-completed .month-line-title',
        ],
      ],
      [
        '.todo-grid-pill.todo-unsaved .todo-grid-title',
        ['.todo-grid-pill.todo-overdue .todo-grid-title'],
      ],
      [
        '.todo-grid-marker.todo-unsaved .todo-grid-title',
        ['.todo-grid-marker.todo-overdue .todo-grid-title'],
      ],
    ] as const) {
      const unsaved = color.find((each) => each.selectors.includes(title));
      expect(unsaved?.value, title).toBe('var(--todo-error-ink)');
      for (const other of others) {
        const before = color.filter((each) => each.selectors.includes(other));
        expect(before.length, other).toBeGreaterThan(0);
        for (const each of before) expect(each.index, other).toBeLessThan(unsaved!.index);
      }
    }
  });

  it('opens their details from a mouse on the title, a touch or a pen, sending nothing', async () => {
    const { card, shown, sent, titled } = await setUp();
    for (const title of ['Pack the swim bag', 'Pick up the parcel']) {
      const line = titled(title);
      pressLine(line(), 'mouse', ON_TITLE);
      pressLine(line(), 'touch', ON_RING);
      pressLine(line(), 'pen', ON_RING);
      line().click();
      await play(card, 100);
      expect(line().classList.contains('todo-completed'), title).toBe(false);
    }
    expect(shown).toHaveLength(8);
    expect(new Set(shown)).toEqual(new Set([EVENT_POPOVER_TAG]));
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([]);
  });

  it('asks no band row for an entry a reopen brings until it is confirmed, so nothing moves', async () => {
    unlayOut = layOutGrid();
    // Yesterday's, on a grid that starts then, so the entry on today counts it once confirmed.
    const wipe = pushed('w', 'Wipe the counters', {
      due: '2026-06-16T08:30:00Z',
      status: 'completed',
    });
    const swim = CHORE_ITEMS.find((item) => item.uid === 'g6')!;
    lists = { [CHORES]: [wipe, swim], [SHOPPING]: [] };
    const card = await mount({ start_date: '2026-06-16' });
    const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    const band = () => [$(card, '.grid-allday-band')!.style.gridTemplateRows, ...pills(card)];
    const marker = () =>
      layOutLine(
        $$(card, '.todo-grid-marker').find(
          (each) => text(each.querySelector('.todo-grid-title')) === 'Wipe the counters',
        )!,
      );
    const before = { band: band(), top: topOf(marker()) };
    expect(before.band.slice(1)).toEqual(['4/1 Pack the swim bag']);
    expect(mores(card)).toEqual([]);
    pressLine(marker(), 'mouse', ON_RING);
    await play(card, 100);
    expect(marker().classList.contains('todo-completed')).toBe(false);
    // Nor a count after today's date, which could take the marks to a line of their own: the
    // count comes with its place, once confirmed. The marker shows it overdue meanwhile.
    expect(mores(card)).toEqual([]);
    expect(marker().classList.contains('todo-overdue')).toBe(true);
    expect({ band: band(), top: topOf(marker()) }).toEqual(before);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(calls.mock.calls.map(([message]) => (message as { service?: string }).service)).toEqual([
      'update_item',
    ]);
    expect({ band: band(), top: topOf(marker()) }).toEqual(before);
    await push(card, CHORES, [{ ...wipe, status: 'needs_action' }, swim]);
    expect(pills(card)).toEqual(['3/1 1 overdue', '4/1 Pack the swim bag']);
  });

  it('says a passed time in its name, with no clock, without adding an overdue entry or toolbar dot (A33)', async () => {
    vi.setSystemTime(new Date('2026-06-17T08:59:00Z'));
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: [
        pushed('early', 'Feed the cat', { due: '2026-06-17T09:00:00Z' }),
        pushed('late', 'Walk the dog', { due: '2026-06-17T14:00:00Z' }),
      ],
      [SHOPPING]: [],
    };
    const card = await mount();
    const markers = () => $$(card, '.todo-grid-marker');
    const positions = () =>
      markers().map((marker) => [text(marker.querySelector('.todo-grid-title')), topOf(marker)]);
    const before = positions();
    expect(before.map(([title]) => title)).toEqual(['Feed the cat', 'Walk the dog']);

    vi.advanceTimersByTime(60_000);
    await play(card, 100);

    expect(positions()).toEqual(before);
    const [early, late] = markers();
    expect(early.getAttribute('aria-label')).toContain('9:00 has passed');
    expect(late.getAttribute('aria-label')).not.toContain('has passed');
    // Its place on the hours says when; a status mark beside its ring would be a third circle.
    for (const marker of [early, late]) {
      expect(marker.querySelector('svg')).toBeNull();
      expect(marker.classList.contains('todo-overdue')).toBe(false);
    }
    expect(pills(card)).toEqual([]);
    expect($(card, '.todos-button.overdue')).toBeNull();
  });

  it('holds the overdue part of today’s mark, unseen, until the check-off of its last one is confirmed', async () => {
    unlayOut = layOutGrid();
    // Yesterday's, on a grid that starts then, as above.
    const wipe = pushed('w', 'Wipe the counters', { due: '2026-06-16T08:30:00Z' });
    const swim = CHORE_ITEMS.find((item) => item.uid === 'g6')!;
    lists = { [CHORES]: [wipe, swim], [SHOPPING]: [] };
    // With the sidebar open, today's overdue number is in its mark.
    const card = await mount({ start_date: '2026-06-16', todos: { sidebar: 'open' } }, 1600);
    const part = () => $(card, '.todo-grid-mark .todo-grid-overdue');
    expect(part()?.classList.contains('todo-grid-held')).toBe(false);
    const marker = layOutLine(
      $$(card, '.todo-grid-marker').find(
        (each) => text(each.querySelector('.todo-grid-title')) === 'Wipe the counters',
      )!,
    );
    pressLine(marker, 'mouse', ON_RING);
    await play(card, 100);
    expect(part()?.classList.contains('todo-grid-held')).toBe(true);
    expect(part()?.getAttribute('aria-hidden')).toBe('true');
    expect(text(part())).toBe('1');
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(part()?.classList.contains('todo-grid-held')).toBe(true);
    await push(card, CHORES, [{ ...wipe, status: 'completed' }, swim]);
    expect(part()).toBeNull();
  });

  it('keeps today’s band row while the last overdue one, on another day, is checked off', async () => {
    unlayOut = layOutGrid();
    // Tuesday's two markers, the first overdue and the second done; today has no to-do of its own.
    const late = pushed('a', 'Mend the fence', { due: '2026-06-16T14:00:00Z' });
    const next = pushed('b', 'Sweep the porch', {
      due: '2026-06-16T16:00:00Z',
      status: 'completed',
    });
    lists = { [CHORES]: [late, next], [SHOPPING]: [] };
    const card = await mount({ start_date: '2026-06-16' });
    const band = () => [
      $(card, '.grid-allday-band')?.style.gridTemplateRows ?? 'no band',
      ...$$(card, '.todo-grid-pill, .todo-grid-strut').map((each) =>
        `${styleOf(each, 'grid-column')}/${styleOf(each, 'grid-row')} ${text(each)}`.trim(),
      ),
    ];
    const before = band();
    expect(before).toEqual(['repeat(1, auto)', '3/1 1 overdue']);
    const marker = layOutLine(
      $$(card, '.todo-grid-marker').find(
        (each) => text(each.querySelector('.todo-grid-title')) === 'Mend the fence',
      )!,
    );
    pressLine(marker, 'mouse', ON_RING);
    await play(card, 100);
    // The entry's row is held by its strut, so the plane under the band stays where it was.
    expect(band()).toEqual(['repeat(1, auto)', '3/1']);
    pressLine(marker, 'mouse', ON_RING);
    await play(card, 100);
    expect(band()).toEqual(before);
  });

  it('opens the Day Panel from a mouse on a collapsed marker’s ring, checking nothing off', async () => {
    const { card, shown, sent } = await setUp();
    const group = layOutLine($(card, '.todo-grid-group')!);
    expect(group.classList.contains('todo-checkable')).toBe(false);
    pressLine(group, 'mouse', ON_RING);
    await play(card);
    expect(shown).toEqual([DAY_PANEL_TAG]);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(sent()).toEqual([]);
  });
});

describe('Grid measuring again', () => {
  it('keeps a marker at the first hour clear of the band as the plane shrinks', async () => {
    setPlaneHeight(1800);
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: [...CHORE_ITEMS, pushed('g9', 'Feed the fish', { due: '2026-06-18T07:01:00Z' })],
      [SHOPPING]: [],
    };
    const card = await mount();
    const fish = () =>
      $$(card, '.todo-grid-marker').find((marker) => text(marker).includes('Feed the fish'));
    expect(fish()).toBeDefined();
    expect(drawnTopOf(fish()!)).toBeGreaterThanOrEqual(HIT_EXTRA);
    // Measured again at 300 px, the same plan: its 07:01 is a third of a pixel down now.
    setPlaneHeight(300);
    const thursday = $$(card, '.grid-container > .grid-day-body')[1];
    expect(deliverWidth(thursday, 150, 300)).toBeGreaterThan(0);
    await play(card, 100);
    expect(fish()).toBeDefined();
    expect(drawnTopOf(fish()!)).toBeGreaterThanOrEqual(HIT_EXTRA);
  });

  it('measures again once a font has loaded, the header keeping its size', async () => {
    // As a browser's document.fonts: every font loaded already, until one lands late.
    const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
    const added = vi.spyOn(fonts, 'addEventListener');
    const removed = vi.spyOn(fonts, 'removeEventListener');
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      unlayOut = layOutGrid();
      const card = await mount({ todos: { sidebar: 'open' } }, 1600);
      const mark = () => $(card, '.todo-grid-mark')!;
      expect(mark().style.marginInlineStart).toBe('64px');
      // The font lands and widens the date; the header, and so every size observed, stays.
      setDateWidth(78);
      fonts.dispatchEvent(new Event('loadingdone'));
      await play(card, 100);
      expect(mark().style.marginInlineStart).toBe('82px');
      // Grid's own fitting listens too; the card lets go of every listener it added.
      const listeners = added.mock.calls.filter(([type]) => type === 'loadingdone');
      expect(listeners.length).toBeGreaterThan(1);
      card.remove();
      await settle([card]);
      for (const [, listener] of listeners) {
        expect(removed.mock.calls).toContainEqual(['loadingdone', listener]);
      }
    } finally {
      delete (document as unknown as { fonts?: unknown }).fonts;
    }
  });

  it('measures a size its observer reports in the next frame, never inside the report', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
    expect($$(card, '.todo-grid-mark').length).toBeGreaterThan(0);
    expect($$(card, '.todo-grid-mark').some((mark) => mark.classList.contains('below'))).toBe(
      false,
    );
    // The dates grow, and the observer reports a header's new size: a redraw inside the report
    // would change the sizes it watches while the browser delivers it.
    setDateWidth(140);
    const header = $(card, '.grid-head > .grid-day-header')!;
    expect(deliverWidth(header, 150, 50)).toBeGreaterThan(0);
    await settle([card]);
    expect($$(card, '.todo-grid-mark').some((mark) => mark.classList.contains('below'))).toBe(
      false,
    );
    await play(card, 100);
    expect($$(card, '.todo-grid-mark').every((mark) => mark.classList.contains('below'))).toBe(
      true,
    );
  });

  // A font that changes a marker's clearance through an em, an hour_line_width of 0.25em, moves
  // every marker and resizes nothing else: its probe's clearance is observed for it. The markers
  // move with it as drawn, so they stay shown, and a focused one keeps the focus.
  it('measures again when a probe’s clearance or height is reported resized', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const stale = () => $$(card, '.todo-grid-day').map((layer) => layer.hasAttribute('data-stale'));
    const frames = vi.spyOn(window, 'requestAnimationFrame');
    for (const selector of ['.todo-grid-probe-gap', '.todo-grid-probe-box']) {
      const part = $(card, selector)!;
      expect(deliverWidth(part, 150, 1), selector).toBeGreaterThan(0);
      await play(card, 100);
      frames.mockClear();
      deliverWidth(part, 150, 3);
      expect(frames, selector).toHaveBeenCalled();
      expect(
        stale().every((each) => !each),
        selector,
      ).toBe(true);
      await play(card, 100);
    }
  });

  it('hides the markers from a reported resize until they are measured again', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const stale = () => $$(card, '.todo-grid-day').map((layer) => layer.hasAttribute('data-stale'));
    expect(stale().length).toBeGreaterThan(0);
    expect(stale().every((each) => !each)).toBe(true);
    const body = $(card, '.grid-container > .grid-day-body')!;
    // The report every element sends as it is first watched is its size, not a change: a
    // fractional width there, against a rounded one read before, hid every marker for a frame.
    expect(deliverWidth(body, 150.4, 900)).toBeGreaterThan(0);
    expect(stale().every((each) => !each)).toBe(true);
    await play(card, 100);
    deliverWidth(body, 150.4, 600);
    expect(stale().every((each) => each)).toBe(true);
    // Reported again before the frame comes, still hidden, and measured once.
    deliverWidth(body, 150.4, 650);
    expect(stale().every((each) => each)).toBe(true);
    await play(card, 100);
    expect(stale().every((each) => !each)).toBe(true);
  });
});

describe('a new event’s block in Grid', () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 5, 18, hour));
  const times = (hour: number, hours = 1) => ({
    allDay: false,
    start: at(hour),
    end: at(hour + hours),
  });
  const parcel = (card: Card) =>
    markers(card).filter((each) => each.includes('Pick up the parcel'));
  const block = (card: Card) =>
    card.shadowRoot!.querySelector('.grid-new-event > .grid-event')?.classList;

  /** Opens the add form on a new event, and hands back what the form tells the card. */
  async function adding(card: Card, hour: number) {
    let params:
      | {
          changed(draft: unknown): undefined;
          updated(...ids: string[]): undefined;
          closed(): undefined;
          calendarId: string;
        }
      | undefined;
    card.addEventListener('show-dialog', (ev) => {
      params = (ev as CustomEvent).detail.dialogParams;
    });
    (
      card as unknown as {
        _openCreateEventDialog(times: unknown, origin: undefined, show: boolean): void;
      }
    )._openCreateEventDialog(times(hour), undefined, true);
    await play(card, 100);
    return {
      async follow(next: ReturnType<typeof times>) {
        params!.changed({
          calendarId: params!.calendarId,
          summary: 'Swimming',
          location: '',
          description: '',
          times: next,
          repeat: { kind: 'none' },
        });
        await settle([card]);
      },
      /** Home Assistant has taken it, and the form closes. */
      async save() {
        params!.updated(params!.calendarId);
        params!.closed();
        await settle([card]);
      },
      async close() {
        params!.closed();
        await settle([card]);
      },
    };
  }

  /** Has the calendars answer only when told, as slow ones. */
  function holdCalendars(card: Card): () => Promise<void> {
    const answers: Array<() => void> = [];
    const { hass } = card;
    const api = hass.callApi!.bind(hass);
    hass.callApi = ((method: 'GET', path: string) =>
      new Promise((resolve) => answers.push(() => resolve(api(method, path))))) as never;
    return async () => {
      for (const answer of answers) answer();
      await play(card);
    };
  }

  it('leaves the to-do it covers where it is, and the band as tall (backlog item 1128)', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const before = mores(card);
    expect(parcel(card)).toHaveLength(1);
    const form = await adding(card, 10);
    expect(block(card)?.contains('grid-event-raised')).toBe(false);
    // Over the parcel's 14:00 marker, hidden beneath the block rather than counted in "+N more",
    // whose row would move the hours under the press.
    await form.follow(times(14));
    expect(parcel(card)).toHaveLength(1);
    expect(mores(card)).toEqual(before);
    expect(block(card)?.contains('grid-event-raised')).toBe(true);
    // Nor does one that comes meanwhile, which has the day's to-dos placed again.
    await push(card, SHOPPING, [pushed('s1', 'Bread', { due: '2026-06-18T12:30:00Z' })]);
    expect(markers(card).filter((each) => each.startsWith('1 '))).toHaveLength(2);
    expect(mores(card)).toEqual(before);
    await form.follow(times(11));
    expect(block(card)?.contains('grid-event-raised')).toBe(false);
    await form.close();
    expect(parcel(card)).toHaveLength(1);
    expect(mores(card)).toEqual(before);
  });

  it('keeps a marker its banner’s row squeezes, and places it again once it goes', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const before = mores(card);
    const form = await adding(card, 10);
    // A day or longer it is a banner, whose row a card with a height of its own takes from its hours.
    await form.follow(times(10, 26));
    setPlaneHeight(90);
    await play(card, 100);
    card.requestUpdate();
    await settle([card]);
    expect(parcel(card)).toHaveLength(1);
    expect(mores(card)).toEqual(before);
    await form.close();
    expect(parcel(card)).toEqual([]);
  });

  it('counts the to-do it covers once it is saved, before its calendar answers', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const form = await adding(card, 10);
    await form.follow(times(14));
    const answer = holdCalendars(card);
    await form.save();
    expect(block(card)).toBeDefined();
    expect(parcel(card)).toEqual([]);
    const after = mores(card);
    expect(after.find((more) => more.startsWith('1/'))).toContain('+1');
    moreEvents = [timed(ANNA, 'Swimming lesson', '2026-06-18', '14:00', '15:00')];
    await answer();
    expect(block(card)).toBeUndefined();
    expect($$(card, '.grid-event').map(text).join()).toContain('Swimming lesson');
    expect([parcel(card), mores(card)]).toEqual([[], after]);
  });

  it('keeps no marker in a place the card’s own size has taken from it', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const form = await adding(card, 10);
    expect(parcel(card)).toHaveLength(1);
    // As a phone turned under the form: less room for the grid, and so for its hours.
    Object.defineProperty($(card, '.content-container')!, 'offsetHeight', { value: 200 });
    setPlaneHeight(90);
    card.requestUpdate();
    await settle([card]);
    expect(parcel(card)).toEqual([]);
    await form.close();
  });

  it('has the to-dos placed again once it is gone, not at each step', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const form = await adding(card, 10);
    const { _todos } = card as unknown as { _todos: { gridPreviewed(host: unknown): void } };
    const placed = vi.spyOn(_todos, 'gridPreviewed');
    await form.follow(times(12));
    await form.follow(times(14));
    expect(placed).not.toHaveBeenCalled();
    await form.close();
    expect(placed).toHaveBeenCalled();
  });

  it('is drawn over the markers it covers, and under the line for now until a drag lifts it', () => {
    const todos = todoStyles(css).cssText;
    const line = zIndex(cardStyles.cssText, '.grid-now-line');
    for (const part of ['.grid-event', '.grid-event-backdrop']) {
      const drawn = zIndex(todos, `.grid-new-event > ${part}`);
      expect(drawn, part).toBeGreaterThan(zIndex(todos, '.todo-grid-day'));
      expect(drawn, part).toBeLessThan(line);
      expect(
        zIndex(cardStyles.cssText, `.grid-new-event[data-lifted] > ${part}`),
        part,
      ).toBeGreaterThanOrEqual(line);
    }
  });

  /** A finger on Thursday at an hour. */
  const touch = (target: Element, type: string, hour: number) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
        pointerId: 1,
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
        clientX: 285,
        clientY: 100 + (hour - 7) * 60,
      }),
    );

  it('dragged from one to-do onto another, trades them once Home Assistant has taken it', async () => {
    unlayOut = layOutGrid();
    moreEvents = [
      { ...timed(ANNA, 'Piano', '2026-06-18', '11:00', '12:00'), uid: 'piano' } as never,
    ];
    lists[CHORES] = [
      ...CHORE_ITEMS,
      pushed('g9', 'Tune the piano', { due: '2026-06-18T11:15:00Z' }),
    ];
    const card = await mount();
    const day = () => markers(card).filter((each) => each.startsWith('1 '));
    const before = [day(), mores(card)];
    expect(day()).toEqual([expect.stringContaining('Pick up the parcel')]);
    let take: (() => void) | undefined;
    card.hass.callWS = (() => new Promise((resolve) => (take = () => resolve({})))) as never;
    const piano = $$(card, '.grid-event').find((each) => text(each).includes('Piano'))!;
    touch(piano, 'pointerdown', 11.5);
    await play(card, Constants.TIMING.HOLD_THRESHOLD + 50);
    touch(piano, 'pointermove', 14.5);
    touch(piano, 'pointerup', 14.5);
    await settle([card]);
    expect(block(card)).toBeDefined();
    expect([day(), mores(card)]).toEqual(before);
    const answer = holdCalendars(card);
    take!();
    await settle([card]);
    expect(block(card)).toBeDefined();
    expect(day()).toEqual([expect.stringContaining('Tune the piano')]);
    expect(mores(card)).toEqual(before[1]);
    await answer();
  });

  it('is drawn on by a finger past a to-do, which is placed again once the press ends', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const before = mores(card);
    const body = $$(card, '.grid-day-body')[1];
    const point = (type: string, hour: number) => touch(body, type, hour);
    const drawn = () => text($(card, '.grid-new-event .time-actual'));
    point('pointerdown', 13);
    await play(card, Constants.TIMING.HOLD_THRESHOLD + 50);
    for (const [hour, end] of [
      [13.75, '14:00'],
      [14.25, '14:30'],
      [15, '15:15'],
    ] as const) {
      point('pointermove', hour);
      await play(card, 50);
      expect(drawn()).toContain(end);
      expect(parcel(card)).toHaveLength(1);
      expect(mores(card)).toEqual(before);
    }
    // The hours moved by another hand end it, and what stood still for it is measured.
    setPlaneHeight(90);
    point('pointermove', 15);
    await settle([card]);
    expect(drawn()).toBe('');
    expect(parcel(card)).toEqual([]);
  });
});

describe('Grid’s lanes', () => {
  it('draws a list’s markers in the lane it names, and those of a list without one across them all', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [
        pushed('s1', 'Buy stamps', { due: '2026-06-17T13:00:00Z' }),
        pushed('s2', 'Post the letter', { due: '2026-06-17' }),
      ],
    };
    const card = await mount({
      lanes: true,
      days_to_show: 3,
      todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING],
    });
    const today = $$(card, '.todo-grid-day[data-column="0"] .todo-grid-marker');
    // Football is Ben's: in Anna's lane 18:15 is free.
    expect(today.map((marker) => text(marker))).toEqual([
      'Feed the cat · +1 more',
      'Buy stamps',
      'Take out the recycling',
    ]);
    // Anna's lane's edges, a block gap inside them, as her events draw them; the whole day's for one
    // without a lane (backlog item 970).
    expect(
      today.map((marker) => [
        styleOf(marker.parentElement!, 'inset-inline-start'),
        styleOf(marker.parentElement!, 'width'),
      ]),
    ).toEqual([
      [
        'calc(0% + var(--calendar-card-grid-event-gap))',
        'calc(50% - var(--calendar-card-grid-event-gap) * 2)',
      ],
      [
        'calc(0% + var(--calendar-card-grid-event-gap))',
        'calc(100% - var(--calendar-card-grid-event-gap) * 2)',
      ],
      [
        'calc(0% + var(--calendar-card-grid-event-gap))',
        'calc(50% - var(--calendar-card-grid-event-gap) * 2)',
      ],
    ]);
    // After the drawn hours: counted, with what the band the lanes share has no row for.
    expect(mores(card)[0]).toBe('0/3 +2 more');
    expect(pills(card)).toContain('2/2 Call the dentist');
  });

  /** One day in lanes: Anna's holds the chores, Ben's the shopping. */
  const oneDay = (over: Record<string, unknown> = {}) =>
    mount({
      lanes: true,
      days_to_show: 1,
      todo_lists: [
        { entity: CHORES, lane: ANNA },
        { entity: SHOPPING, lane: BEN },
      ],
      ...over,
    });
  /** Each lane's header after its name: what its lists have overdue. */
  const overdue = (card: Card) =>
    $$(card, '.grid-lane-heads .lane-header').map((head) =>
      text(head.querySelector('.todo-grid-overdue')),
    );
  /** The band's "+N more" by lane, from 1. */
  const laneMores = (card: Card) =>
    $$(card, '.grid-band-lanes > .grid-more').map(
      (more) =>
        `${styleOf(more, 'grid-column')}/${styleOf(more, 'grid-row')} ${more.getAttribute('aria-label')}`,
    );

  it('on one day stand each list’s all-day to-dos in its lane, what it can’t show counted there', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: ['Milk', 'Bread', 'Rice', 'Tea'].map((summary, index) =>
        pushed(`s${index}`, summary, { due: '2026-06-17' }),
      ),
    };
    const card = await oneDay();
    expect(pills(card)).toEqual(['1/1 Call the dentist', '2/1 Milk', '2/2 Bread']);
    // Anna's counts the one after the drawn hours, Ben's the two without a row.
    expect(laneMores(card)).toEqual([
      '1/2 +1 more, 1 to-do, Anna, Wednesday, June 17',
      '2/3 +2 more, 2 to-dos, Ben, Wednesday, June 17',
    ]);
    // A day more, and they share one band again.
    const several = await oneDay({ days_to_show: 2 });
    expect($(several, '.grid-band-lanes')).toBeNull();
    expect(pills(several)).toContain('2/2 Call the dentist');
  });

  it('on one day draw a list’s to-dos without a lane across them all, and count in each what has no room', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: ['Milk', 'Bread', 'Rice'].map((summary, index) =>
        pushed(`s${index}`, summary, { due: '2026-06-17' }),
      ),
    };
    const card = await oneDay({ todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING] });
    expect(
      $$(card, '.grid-band-lanes > .todo-grid-pill').map(
        (pill) => `${styleOf(pill, 'grid-column')}/${styleOf(pill, 'grid-row')} ${text(pill)}`,
      ),
    ).toEqual(['1 / span 2/1 Milk', '1 / span 2/2 Bread']);
    // Rice is in both counts, beside Anna's own two.
    expect(laneMores(card)).toEqual([
      '1/3 +3 more, 3 to-dos, Anna, Wednesday, June 17',
      '2/3 +1 more, 1 to-do, Ben, Wednesday, June 17',
    ]);
  });

  it('beside days that slide say what is each day’s own, before it is in view', async () => {
    unlayOut = layOutGrid();
    // The room those days are measured in: 1000 px, 50 of them the hour axis.
    const widthOf = (at: HTMLElement) => (at.matches('.grid-axis') ? 50 : 1000);
    const laid = vi.mocked(HTMLElement.prototype.getBoundingClientRect);
    const boxOf = laid.getMockImplementation()!;
    laid.mockImplementation(function (this: HTMLElement) {
      return this.matches('.content-container, .grid-axis')
        ? new DOMRect(0, 0, widthOf(this), 900)
        : boxOf.call(this);
    });
    for (const name of ['clientWidth', 'offsetWidth'] as const) {
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
        return widthOf(this);
      });
    }
    lists[SHOPPING] = [pushed('s1', 'Buy stamps', { due: '2026-06-15' })];
    const card = await oneDay({
      scroll: 'auto',
      toolbar: { show: true },
      todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING],
    });
    // The page's day stands third in the grid, with the two before and the two after it.
    expect($$(card, '.grid-band-lanes').map((band) => styleOf(band, 'grid-column'))).toEqual([
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);
    expect(markers(card).map((marker) => marker.replace(/ [\d.]+%$/, ''))).toEqual([
      '2 Feed the cat · +1 more',
      '2 Take out the recycling',
      '3 Pick up the parcel',
    ]);
    expect(
      $$(card, '.grid-band-lanes').map((band) => text(band.querySelector('.todo-grid-pill'))),
    ).toEqual(['Buy stamps', '', 'Call the dentist', 'Pack the swim bag', '']);
    // What is overdue in a list without a lane is said once, by today's date.
    expect($$(card, '.todo-grid-mark').map((mark) => styleOf(mark, 'grid-column'))).toEqual(['4']);
    // Tab comes to those of the day in view alone, and a screen reader too; to the next day's with it.
    const all = () => $$(card, '.todo-grid-marker');
    const tabbed = () => all().filter(({ tabIndex }) => tabIndex >= 0);
    const read = () => all().filter((marker) => !marker.closest('[aria-hidden]'));
    const today = ['Feed the cat · +1 more', 'Take out the recycling'];
    expect(tabbed().map(text)).toEqual(today);
    expect(read().map(text)).toEqual(today);
    // One that has focus as its day leaves hands it to the day that comes.
    tabbed()[0].focus();
    const layers = $$(card, '.todo-grid-day');
    const columns = $$(card, '.grid-day-body').map((body) => styleOf(body, 'grid-column'));
    (card as Card & { _pages: { turnPage(by: number): void } })._pages.turnPage(1);
    await play(card, 600);
    expect(tabbed().map(text)).toEqual(['Pick up the parcel']);
    expect(read().map(text)).toEqual(['Pick up the parcel']);
    // The next draw lets go of a day before them, and each keeps its own.
    (card as Card & { requestUpdate(): void }).requestUpdate();
    await play(card, 20);
    expect(styleOf($$(card, '.grid-day-body')[0], 'grid-column')).not.toBe(columns[0]);
    expect($$(card, '.todo-grid-day')).toEqual(layers);
    expect(layers.every((layer) => layer.isConnected)).toBe(true);
    const focused = card.shadowRoot!.activeElement;
    expect(focused?.closest<HTMLElement>('.grid-day-body, .todo-grid-day')?.style.gridColumn).toBe(
      read()[0].closest<HTMLElement>('.todo-grid-day')!.style.gridColumn,
    );
  });

  it.each(['time_grid', 'agenda'])(
    'keeps those hidden with Others off the days once the filter leaves no lane (%s)',
    async (view) => {
      unlayOut = layOutGrid();
      lists = {
        [CHORES]: [
          pushed('a', 'Call the dentist', { due: '2026-06-17' }),
          pushed('b', 'Post the letter', { due: '2026-06-17T15:00:00Z' }),
        ],
        [SHOPPING]: [pushed('s', 'Buy stamps', { due: '2026-06-17' })],
      };
      const card = await mount({
        config_version: 8,
        view,
        lanes: true,
        days_to_show: 1,
        entities: undefined,
        todo_lists: undefined,
        profiles: [
          { id: 'anna', name: 'Anna', calendars: [ANNA] },
          { id: 'ben', name: 'Ben', calendars: [BEN] },
          { id: 'cleo', name: 'Cleo', lane: 'others', todo_lists: [CHORES] },
          { id: 'home', name: 'Home', lane: false, todo_lists: [SHOPPING] },
        ],
        toolbar: { show: true, legend: 'chips' },
      });
      const said = () =>
        ['Call the dentist', 'Post the letter', 'Buy stamps'].filter((title) =>
          text($(card, '.content-container')).includes(title),
        );
      const press = async (selector: string) => {
        $(card, selector)!.click();
        await play(card);
      };
      expect(said()).toContain('Call the dentist');
      await press('.mode-button[aria-haspopup]');
      await press('.lanes-choice');
      await press('.lane-check:last-of-type');
      expect(said()).toEqual(['Buy stamps']);
      await press('[data-calendar="profile:anna"]');
      await press('[data-calendar="profile:ben"]');
      expect($$(card, '.lane-header')).toEqual([]);
      expect(said()).toEqual(['Buy stamps']);
    },
  );

  it('puts one across the lanes in the band, its time first, where an event is in its way', async () => {
    unlayOut = layOutGrid();
    // Football is Ben's, from 18:00 on.
    const late = pushed('s1', 'Buy stamps', { due: '2026-06-17T18:15:00Z' });
    lists = { [CHORES]: [], [SHOPPING]: [late] };
    for (const days_to_show of [1, 3]) {
      const card = await oneDay({ days_to_show, todo_lists: [CHORES, SHOPPING] });
      expect($$(card, '.todo-grid-marker')).toEqual([]);
      expect($$(card, '.grid-more')).toEqual([]);
      const pill = $(card, '.todo-grid-pill')!;
      expect(text(pill)).toBe('18:15Buy stamps');
      expect(pill.classList.contains('grid-band-whole')).toBe(days_to_show === 1);
      // Out of its way again, it is back at its hour.
      await push(card, SHOPPING, [{ ...late, due: '2026-06-17T13:00:00Z' }]);
      expect($$(card, '.todo-grid-pill')).toEqual([]);
      expect(text($(card, '.todo-grid-marker'))).toBe('Buy stamps');
    }
  });

  it('on one day count each lane’s own overdue to-dos in its header, whose press lists them alone', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [
        pushed('s1', 'Buy stamps', { due: '2026-06-15' }),
        pushed('s2', 'Post the letter', { due: '2026-06-16' }),
      ],
    };
    const card = await oneDay();
    expect(overdue(card)).toEqual(['1', '2']);
    expect($(card, '.todo-grid-entry')).toBeNull();
    expect($(card, '.todo-grid-mark')).toBeNull();
    const [, bens] = $$(card, '.todo-lane-mark button');
    expect(bens.getAttribute('aria-label')).toBe('2 overdue, Ben');
    bens.click();
    await play(card);
    const listed = document.querySelector(DAY_PANEL_TAG)!.shadowRoot!.textContent;
    expect(listed).toContain('Post the letter');
    expect(listed).not.toContain('Return the library books');
    // Its last one done, the count stays while its list is open, and the other lane's is its own.
    await push(card, SHOPPING, []);
    expect(overdue(card)).toEqual(['1', '2']);
    // An open sidebar says it for them.
    const beside = await oneDay({ todos: { sidebar: 'open' } });
    expect(overdue(beside)).toEqual(['', '']);
  });

  it('on one day keep a list in no lane’s overdue beside the date', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [pushed('s1', 'Buy stamps', { due: '2026-06-15' })],
    };
    const card = await oneDay({ todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING] });
    expect(overdue(card)).toEqual(['1', '']);
    expect(text($(card, '.todo-grid-mark'))).toBe('1');
    // Beside the date, and as far from it once the lanes scroll under both.
    const beside = $(card, '.todo-grid-mark')!;
    expect(parseFloat(styleOf(beside, 'margin-inline-start'))).toBeGreaterThan(0);
    expect(styleOf(beside, '--todo-mark-inline')).toBe(styleOf(beside, 'margin-inline-start'));
    expect(
      declarations(todoStyles(css).cssText).find(
        ({ selectors, property }) =>
          property === 'inset-inline-start' &&
          selectors.some((each) => each.endsWith('.lanes-across > .grid-head > .todo-grid-mark')),
      )?.value,
    ).toContain('--todo-mark-inline');
    // Without names there is one band across the day, and today's entry in it, as before.
    const unnamed = await oneDay({ time_grid: { lane_headers: 'never' } });
    expect($(unnamed, '.grid-band-lanes')).toBeNull();
    expect(text($(unnamed, '.todo-grid-entry'))).toBe('2 overdue');
  });
});

describe('a Grid pill’s and marker’s box and picture (backlog item 601)', () => {
  const sheet = () => declarations(todoStyles(css).cssText);
  /** Each declaration of the rules naming a selector, as `at-rules property: value`. */
  const of = (selector: string) =>
    sheet()
      .filter(({ selectors }) => selectors.includes(selector))
      .map(({ at, property, value }) => `${at.join(' ')} ${property}: ${value}`.trim());
  const IN_LH = '@supports (block-size: 1lh)';
  /** The label rows a picture or an icon centers in, and the label inside each. */
  const ROWS = ['.label-image', '.label-icon'].map(
    (part) => `.todo-grid-label:has(> .todo-label > ${part}):not(:has(.calendar-label))`,
  );
  const LABELS = ['.label-image', '.label-icon'].map(
    (part) => `.todo-grid-label > .todo-label:has(> ${part}):not(:has(> .calendar-label))`,
  );

  /** A Grid whose chores lead with a picture, Thursday's pill and marker checked off. */
  const checked = async (label: unknown = '/local/anna.png') => {
    unlayOut();
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS.map((item) =>
        item.uid === 'g6' || item.uid === 'g7' ? { ...item, status: 'completed' } : item,
      ),
      [SHOPPING]: [],
    };
    const card = await mount({
      todo_lists: [{ entity: CHORES, label }, SHOPPING],
      todos: { sidebar: 'closed', show_completed: true },
    });
    const part = (title: string) =>
      $$(card, '.todo-grid-pill, .todo-grid-marker').find(
        (each) => text(each.querySelector('.todo-grid-title')) === title,
      )!;
    return { card, pill: part('Pack the swim bag'), marker: part('Pick up the parcel') };
  };

  it('keeps a checked one’s wash, its ring’s dot and its ink telling it apart', async () => {
    const { pill, marker } = await checked();
    for (const part of [pill, marker]) {
      expect(part.className).toContain('todo-completed');
      expect(part.querySelector('.todo-line-ring.done')).not.toBeNull();
    }
    // Every rule that washes a pill or a marker, with color-mix and without, reaches a checked one,
    // and no rule takes a checked one's wash away (it once did, so a checked marker drew as a bare
    // ring and title on the plane).
    const washes = sheet().filter(
      ({ property, value }) =>
        property === 'background' && value.includes('--calendar-card-todo-marker'),
    );
    expect(washes.map(({ at }) => at.join(' '))).toEqual([
      '',
      '@supports not (color: color-mix(in srgb, red, blue))',
    ]);
    for (const wash of washes) {
      for (const part of [pill, marker]) {
        expect(
          wash.selectors.some((selector) => part.matches(selector)),
          `${wash.at.join(' ')} ${part.className}`,
        ).toBe(true);
      }
    }
    expect(
      sheet().filter(
        ({ selectors, property }) =>
          property.startsWith('background') &&
          selectors.some((selector) =>
            /\.todo-grid-(?:pill|marker)\S*\.todo-completed/.test(selector),
          ),
      ),
    ).toEqual([]);
    expect(of('.todo-grid-marker.todo-completed')).toEqual([
      'color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink))',
    ]);
  });

  it('centers a picture or an icon on the title’s line, the marker’s line in its box', async () => {
    // The title stands on its baseline at the top of the content; the label is a row one of its
    // lines tall there, centering its picture, as a calendar day's to-do label is (backlog item
    // 570) and an event's picture is on its title.
    for (const row of ROWS) {
      expect(of(row), row).toEqual([`${IN_LH} align-self: flex-start`, `${IN_LH} block-size: 1lh`]);
    }
    for (const label of LABELS) {
      expect(of(label), label).toEqual([
        `${IN_LH} display: inline-flex`,
        `${IN_LH} align-items: center`,
      ]);
    }
    // A marker's line centered in its box, which keeps the height its probe measures.
    const height = of('.todo-grid-probe-box').find((each) => each.startsWith('block-size: '))!;
    expect(height).toBe('block-size: max(22px, 1.6em)');
    expect(of('.todo-grid-marker').filter((each) => each.includes('padding-block'))).toEqual([
      `${IN_LH} padding-block: max(1px, (${height.slice('block-size: '.length)} - 1lh) / 2)`,
    ]);
    // It reaches a pill's and a marker's picture, checked or not, and no label with words in it.
    const { card, pill, marker } = await checked();
    const open = $$(card, '.todo-grid-marker:not(.todo-completed)')[0]!;
    // A list's picture is its profile's avatar now (backlog item 821): the row centers it as it
    // centered a picture label, the row being a centered flex row already.
    const AVATAR_ROW = '.todo-grid-label:has(> .ccp-avatar):not(:has(.calendar-label))';
    expect(of(AVATAR_ROW)).toEqual([`${IN_LH} align-self: flex-start`, `${IN_LH} block-size: 1lh`]);
    for (const part of [pill, marker, open]) {
      const row = part.querySelector('.todo-grid-label')!;
      expect(row.matches([...ROWS, AVATAR_ROW].join(', ')), part.className).toBe(true);
      const label = row.querySelector('.todo-label');
      if (label) expect(label.matches(LABELS.join(', '))).toBe(true);
      else expect(row.querySelector(':scope > .ccp-avatar .ccp-avatar-img')).not.toBeNull();
    }
    card.remove();
    const worded = await checked(['/local/anna.png', 'Chores']);
    for (const part of [worded.pill, worded.marker]) {
      const row = part.querySelector('.todo-grid-label')!;
      expect(row.querySelector('.label-image')).not.toBeNull();
      expect(row.matches(ROWS.join(', ')), part.className).toBe(false);
    }
  });
});

describe('a timed to-do beside an event at its minute', () => {
  /** A stylesheet's rules, comments gone, each with its selectors and its declarations. */
  const rulesOf = (cssText: string) =>
    [...cssText.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
      ([, selectors, body]) => ({
        selectors: selectors!.split(',').map((selector) => selector.trim()),
        declarations: new Map(
          body!
            .split(';')
            .filter((line) => line.includes(':'))
            .map((line) => {
              const at = line.indexOf(':');
              return [
                line.slice(0, at).trim(),
                line
                  .slice(at + 1)
                  .replace(/\s+/g, ' ')
                  .trim(),
              ];
            }),
        ),
      }),
    );

  /** Whitespace as CSS reads it: insignificant beside a bracket, one space elsewhere. */
  const spacing = (value: string | undefined) =>
    (value ?? '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();

  it('composes its top as an event block’s, and takes an event block’s corner', () => {
    const card = rulesOf(cardStyles.cssText);
    const todo = rulesOf(todoStyles(css).cssText);
    // The card writes on a marker the two values the stylesheet composes a block's top with, so a
    // change to one copy that is not made to the other fails here.
    const block = (property: string) =>
      card
        .filter((rule) => rule.selectors.includes('.grid-event'))
        .map((rule) => rule.declarations.get(property))
        .filter(Boolean)
        .pop();
    expect(spacing(block('top'))).toBe(GRID_BLOCK_TOP);
    expect(spacing(block('--calendar-card-grid-block-gap-above'))).toBe(GRID_BLOCK_GAP_ABOVE);
    // Nothing of the to-dos' own places it again, and its plane gives the clamp the height it reads.
    const own = (selector: string) =>
      todo
        .filter((rule) => rule.selectors.includes(selector))
        .flatMap((rule) => [...rule.declarations]);
    for (const selector of ['.todo-grid-at', '.todo-grid-marker']) {
      for (const property of ['top', 'inset-inline-start', 'width', 'inset']) {
        expect(
          own(selector).map(([name]) => name),
          selector,
        ).not.toContain(property);
      }
    }
    // The marker fills the place it is given.
    expect(new Map(own('.todo-grid-marker')).get('inline-size')).toBe('100%');
    expect(new Map(own('.todo-grid-at')).get('inline-size')).toBeUndefined();
    expect(new Map(own('.todo-grid-day')).get('--calendar-card-grid-block-min-height')).toBe('0px');
    // The probes' layer is the plane, clipped: a probe past its end adds no scroll.
    expect(Object.fromEntries(own('.todo-grid-probes'))).toMatchObject({
      position: 'absolute',
      inset: '0',
      overflow: 'clip',
      visibility: 'hidden',
    });
    const radius = (rules: typeof card, selector: string) =>
      rules
        .filter((rule) => rule.selectors.includes(selector))
        .map((rule) => rule.declarations.get('border-radius'))
        .filter(Boolean)
        .pop();
    expect(radius(todo, '.todo-grid-marker')).toBe(radius(card, '.grid-event'));
    // Its place keeps the font an event block has, which sets none of its own, so a length in em
    // in its top, such as an hour_line_width of 0.25em, resolves as the block's; the events' size
    // is the marker's own, and its probe's, which the measurement reads its height off.
    for (const selector of ['.todo-grid-day', '.todo-grid-at', '.grid-event']) {
      const rules = selector === '.grid-event' ? card : todo;
      const fonts = rules
        .filter((rule) => rule.selectors.includes(selector))
        .flatMap((rule) => [...rule.declarations.keys()])
        .filter((name) => name === 'font' || name === 'font-size');
      expect(fonts, selector).toEqual([]);
    }
    const sized = todo.filter(
      (rule) =>
        rule.selectors.includes('.todo-grid-marker') &&
        rule.selectors.includes('.todo-grid-probe-box'),
    );
    expect(sized.map((rule) => Object.fromEntries(rule.declarations))).toEqual([
      { 'block-size': 'max(22px, 1.6em)', 'font-size': 'var(--calendar-card-font-size-event)' },
    ]);
  });

  /** What places a block, as its style writes it. */
  const PLACING = [
    '--calendar-card-grid-block-top',
    '--calendar-card-grid-block-gap-above',
    'top',
    'inset-inline-start',
    'width',
  ];
  /** An event block leaves its top and its default clearance to the stylesheet, which writes these. */
  const STYLESHEET: Record<string, string> = {
    top: GRID_BLOCK_TOP,
    '--calendar-card-grid-block-gap-above': GRID_BLOCK_GAP_ABOVE,
  };
  const placing = (element: HTMLElement, properties = PLACING) =>
    Object.fromEntries(
      properties.map((property) => [
        property,
        spacing(
          styleOf(element, property) ||
            (element.matches('.grid-event') ? STYLESHEET[property] : undefined),
        ),
      ]),
    );

  // Thursday's to-do and Friday's event start at one minute; Thursday's day is otherwise free there.
  it.each([
    { name: 'on the hour', at: '13:00' },
    { name: 'off every rule', at: '13:20' },
    { name: 'on a half-hour rule', at: '13:30', config: { time_grid: { slot_minutes: 30 } } },
    { name: 'a half hour no rule marks', at: '13:30' },
    { name: 'at the first hour', at: '07:00' },
    { name: 'with a wide rule', at: '13:00', config: { time_grid: { hour_line_width: '3px' } } },
    { name: 'in a calendar’s lane', at: '13:00', lanes: true },
    { name: 'off the hour in a lane', at: '13:20', lanes: true },
    {
      name: 'beside the sidebar',
      at: '13:00',
      config: { todos: { sidebar: 'open' } },
      width: 1800,
    },
  ])('shares its top edge and its edges with the event, $name', async (each) => {
    unlayOut = layOutGrid();
    moreEvents = [timed(ANNA, 'Piano', '2026-06-19', each.at, '14:45')];
    lists = {
      [CHORES]: [pushed('p1', 'Post the letter', { due: `2026-06-18T${each.at}:00Z` })],
      [SHOPPING]: [],
    };
    const card = await mount(
      {
        ...(each.lanes
          ? { lanes: true, todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING] }
          : {}),
        ...each.config,
      },
      each.width,
    );
    const piano = $$(card, '.grid-event').find((block) => text(block).includes('Piano'))!;
    const marker = $(card, '.todo-grid-marker')!;
    expect(marker, 'a marker is drawn').not.toBeNull();
    expect(placing(marker.parentElement!)).toEqual(placing(piano));
    // And to the pixel, as the browser composes both (`layOutGrid`).
    expect(drawnTopOf(marker)).toBe(piano.getBoundingClientRect().top - 100);
  });

  it('shares its top edge with events beside each other at its minute', async () => {
    unlayOut = layOutGrid();
    moreEvents = [
      timed(ANNA, 'Piano', '2026-06-19', '13:00', '14:00'),
      timed(BEN, 'Choir', '2026-06-19', '13:00', '15:00'),
    ];
    lists = {
      [CHORES]: [pushed('p1', 'Post the letter', { due: '2026-06-18T13:00:00Z' })],
      [SHOPPING]: [],
    };
    const card = await mount();
    const blocks = $$(card, '.grid-event').filter((block) => /Piano|Choir/.test(text(block)));
    expect(new Set(blocks.map((block) => styleOf(block, 'inset-inline-start'))).size).toBe(2);
    const marker = $(card, '.todo-grid-marker')!;
    const vertical = PLACING.slice(0, 3);
    for (const block of blocks) {
      expect(placing(marker.parentElement!, vertical)).toEqual(placing(block, vertical));
      expect(drawnTopOf(marker)).toBe(block.getBoundingClientRect().top - 100);
    }
  });

  it.each([
    { name: 'across the day', lanes: false },
    { name: 'in a lane', lanes: true },
  ])(
    'sits under a block ending at its minute as a block touching it would, $name',
    async (each) => {
      unlayOut = layOutGrid();
      // Lunch ends at 13:00 on both days; Piano starts there on Friday, the to-do on Thursday.
      moreEvents = [
        timed(ANNA, 'Lunch', '2026-06-18', '12:00', '13:00'),
        timed(ANNA, 'Lunch', '2026-06-19', '12:00', '13:00'),
        timed(ANNA, 'Piano', '2026-06-19', '13:00', '14:00'),
        // Ben's, ending at 13:00 in his own lane: beside Anna's lane, never above it.
        timed(BEN, 'Call', '2026-06-20', '12:00', '13:00'),
      ];
      lists = {
        [CHORES]: [
          pushed('p1', 'Post the letter', { due: '2026-06-18T13:00:00Z' }),
          pushed('p2', 'Feed the fish', { due: '2026-06-20T13:00:00Z' }),
        ],
        [SHOPPING]: [],
      };
      const card = await mount(
        each.lanes ? { lanes: true, todo_lists: [{ entity: CHORES, lane: ANNA }, SHOPPING] } : {},
      );
      const piano = $$(card, '.grid-event').find((block) => text(block).includes('Piano'))!;
      const marker = (title: string) =>
        $$(card, '.todo-grid-marker').find((each) => text(each).includes(title))!;
      expect(styleOf(piano, '--calendar-card-grid-block-gap-above')).toBe(
        'max(var(--calendar-card-grid-rule-width), var(--calendar-card-grid-event-gap))',
      );
      expect(placing(marker('Post the letter').parentElement!)).toEqual(placing(piano));
      expect(drawnTopOf(marker('Post the letter'))).toBe(piano.getBoundingClientRect().top - 100);
      // Saturday's Call is Ben's: in lanes it is beside the to-do, which sits as a lone block does;
      // across the day it is above it.
      expect(
        styleOf(marker('Feed the fish').parentElement!, '--calendar-card-grid-block-gap-above'),
      ).toBe(
        each.lanes
          ? GRID_BLOCK_GAP_ABOVE
          : 'max(var(--calendar-card-grid-rule-width), var(--calendar-card-grid-event-gap))',
      );
    },
  );

  // At 13:00 its box is 362 to 384 px, the rule and the gap above it, and its hit area a pixel
  // more each way; a block from 13:23 starts at 384, a pixel inside that reach, and one from 13:24
  // at 385, just clear of it. Placed by its minute alone, it would start two pixels higher, and
  // be drawn into the first.
  it.each([
    { from: '13:23', drawn: false },
    { from: '13:24', drawn: true },
  ])('is checked against the events where the browser draws it, one from $from', async (each) => {
    unlayOut = layOutGrid();
    moreEvents = [timed(ANNA, 'Piano', '2026-06-18', each.from, '14:30')];
    lists = {
      [CHORES]: [pushed('p1', 'Post the letter', { due: '2026-06-18T13:00:00Z' })],
      [SHOPPING]: [],
    };
    const card = await mount();
    expect(markers(card)).toEqual(each.drawn ? ['1 Post the letter 40%'] : []);
    expect(mores(card)).toEqual(each.drawn ? [] : ['1/1 +1 more']);
  });

  it('is placed where the browser draws its probe, which is drawn for each timed to-do', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const probes = $$(card, '.todo-grid-probe');
    // Today's four in the drawn hours and Thursday's one; 22:30 is past them, and has no place.
    expect(probes.map((probe) => probe.dataset.key!.split('\n').pop())).toEqual([
      'g2',
      'g3',
      'g4',
      'g7',
    ]);
    // Unseen and unread, in a layer of their own clipped to the plane.
    expect(
      probes.every(
        (probe) => probe.closest('.todo-grid-probes')?.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
    for (const marker of $$(card, '.todo-grid-marker')) {
      const probe = probes.find((each) => each.dataset.key === marker.dataset.key);
      if (!probe) continue;
      expect(placing(marker.parentElement!)).toEqual(placing(probe));
    }
  });
});

describe('Grid’s events beside its to-dos', () => {
  /** The card's refit calls: true for a full one, false for none. */
  const refits = (card: Card) => {
    const calls: boolean[] = [];
    const sync = vi.spyOn(
      (card as unknown as { _grid: { syncGridDisclosureSafety(remeasure?: boolean): void } })._grid,
      'syncGridDisclosureSafety',
    );
    sync.mockImplementation((remeasure) => {
      calls.push(remeasure !== false);
    });
    return calls;
  };

  it('refits once more when a measured to-do opens a band row for its day’s "+N more"', async () => {
    unlayOut = layOutGrid();
    lists = { [CHORES]: [], [SHOPPING]: [] };
    const card = await mount();
    const rows = () => $(card, '.grid-allday-band')!.style.gridTemplateRows;
    expect(rows()).toBe('repeat(1, auto)');
    const calls = refits(card);
    // After Friday's drawn hours: unknown as hidden until the plane is measured, then counted on
    // the row under Camp's, which the band opens, moving the hours a second time.
    await push(card, CHORES, [pushed('x1', 'Bring the bike in', { due: '2026-06-19T22:30:00Z' })]);
    expect(mores(card)).toEqual(['2/2 +1 more']);
    expect(rows()).toBe('repeat(2, auto)');
    expect(calls.filter(Boolean).length).toBeGreaterThanOrEqual(2);
  });

  it('refit for a to-do that moves, and never for a status alone', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'closed', show_completed: true } });
    const calls = refits(card);
    // Thursday's marker completed and renamed: a status, drawn as a class.
    await push(
      card,
      CHORES,
      CHORE_ITEMS.map((item) =>
        item.uid === 'g7'
          ? { ...item, summary: 'Pick up the big parcel', status: 'completed' }
          : item,
      ),
    );
    expect($(card, '.todo-grid-marker.todo-completed')).not.toBeNull();
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((full) => !full)).toBe(true);
    calls.length = 0;
    // A new one on Friday: the band takes it, and the events refit.
    await push(card, CHORES, [...CHORE_ITEMS, pushed('g9', 'Buy a gift', { due: '2026-06-19' })]);
    expect(calls).toContain(true);
  });

  /** Each hidden strut holding a row the entry left, as `column/row`. */
  const struts = (card: Card) =>
    $$(card, '.todo-grid-strut').map(
      (strut) => `${styleOf(strut, 'grid-column')}/${styleOf(strut, 'grid-row')}`,
    );

  it('refits for no check-off, the last overdue one’s included, keeping the entry’s row', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'closed', show_completed: true } });
    const rows = () => $(card, '.grid-allday-band')!.style.gridTemplateRows;
    const before = pills(card);
    expect(before).toEqual(['2/1 1 overdue', '2/2 Call the dentist', '3/1 Pack the swim bag']);
    expect(struts(card)).toEqual([]);
    const calls = refits(card);
    const returned = CHORE_ITEMS.map((item) =>
      item.uid === 'g8' ? { ...item, status: 'completed' } : item,
    );
    // Monday's books, the last overdue to-do, checked off: the entry goes, and a strut as tall
    // holds its row, so the band keeps its height.
    await push(card, CHORES, returned);
    expect($(card, '.todo-grid-entry')).toBeNull();
    expect(pills(card)).toEqual(['2/2 Call the dentist', '3/1 Pack the swim bag']);
    // Today's third row is its "+N more", for the timed ones the plane does not draw.
    expect(rows()).toBe('repeat(3, auto)');
    expect(struts(card)).toEqual(['2/1']);
    const strut = $(card, '.todo-grid-strut')!;
    expect(strut.getAttribute('aria-hidden')).toBe('true');
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((full) => !full)).toBe(true);
    // Taken back, it comes back to its row, and the strut goes.
    await push(card, CHORES, CHORE_ITEMS);
    expect(pills(card)).toEqual(before);
    expect(struts(card)).toEqual([]);
    expect(calls.every((full) => !full)).toBe(true);
    // A to-do that moves refits, and lets the row go.
    await push(card, CHORES, returned);
    expect(struts(card)).toEqual(['2/1']);
    await push(card, CHORES, [...returned, pushed('g9', 'Buy a gift', { due: '2026-06-19' })]);
    expect(calls).toContain(true);
    expect(pills(card)).toContain('2/1 Call the dentist');
    expect(struts(card)).toEqual([]);
  });

  it('holds a kept row with the entry’s own box', () => {
    // happy-dom lays nothing out, so the strut's height is the stylesheet's to say: whatever box
    // the entry takes from its rules, the strut takes as well (the browser check measures it).
    const source = todoStyles(css).cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({
      selectors: selectors!.split(',').map((selector) => selector.trim()),
      body: body!,
    }));
    const declared = (...selectors: string[]) => {
      const out = new Map<string, string>();
      for (const rule of rules) {
        if (!selectors.some((selector) => rule.selectors.includes(selector))) continue;
        for (const line of rule.body.split(';')) {
          const at = line.indexOf(':');
          if (at < 0) continue;
          out.set(
            line.slice(0, at).trim(),
            line
              .slice(at + 1)
              .replace(/\s+/g, ' ')
              .trim(),
          );
        }
      }
      return out;
    };
    // The font they undo is held at no specificity (backlog item 680), in a rule of its own.
    const entry = declared(':where(.todo-grid-pill)', '.todo-grid-pill', '.todo-grid-entry');
    const strut = declared(':where(.todo-grid-strut)', '.todo-grid-strut');
    const box = [
      'display',
      'align-items',
      'gap',
      'box-sizing',
      'margin',
      'padding',
      'border',
      'font',
      'font-size',
      'line-height',
      'white-space',
    ];
    expect(box.map((property) => [property, strut.get(property)])).toEqual(
      box.map((property) => [property, entry.get(property)]),
    );
    expect(box.every((property) => entry.has(property))).toBe(true);
    expect(strut.get('visibility')).toBe('hidden');
  });

  it('refits for a to-do leaving only a day it draws', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ todos: { sidebar: 'closed', show_completed: false } });
    const rows = () => $(card, '.grid-allday-band')!.style.gridTemplateRows;
    expect(pills(card)).toEqual(['2/1 1 overdue', '2/2 Call the dentist', '3/1 Pack the swim bag']);
    const calls = refits(card);
    // Monday's books, completed where completed to-dos leave the days: they leave Monday, a day
    // Grid does not draw, so nothing it draws moved but the entry, and its row is kept.
    const returned = CHORE_ITEMS.map((item) =>
      item.uid === 'g8' ? { ...item, status: 'completed' } : item,
    );
    await push(card, CHORES, returned);
    expect($(card, '.todo-grid-entry')).toBeNull();
    expect(rows()).toBe('repeat(3, auto)');
    expect(struts(card)).toEqual(['2/1']);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((full) => !full)).toBe(true);
    // Thursday's swim bag, completed, leaves a day Grid draws: that refits, and lets the row go.
    await push(
      card,
      CHORES,
      returned.map((item) => (item.uid === 'g6' ? { ...item, status: 'completed' } : item)),
    );
    expect(calls).toContain(true);
    expect(pills(card)).toEqual(['2/1 Call the dentist']);
    expect(struts(card)).toEqual([]);
  });

  it('keeps every event block, banner and header as its element while to-dos come and go', async () => {
    unlayOut = layOutGrid();
    lists = { [CHORES]: [], [SHOPPING]: [] };
    const card = await mount();
    const before = $$(card, '.grid-event, .grid-banner, .grid-day-header, .grid-day-body');
    const tops = $$(card, '.grid-event').map((block) =>
      styleOf(block, '--calendar-card-grid-block-top'),
    );
    await push(card, CHORES, CHORE_ITEMS);
    expect($$(card, '.todo-grid-pill').length).toBeGreaterThan(0);
    expect($$(card, '.todo-grid-marker').length).toBeGreaterThan(0);
    const after = $$(card, '.grid-event, .grid-banner, .grid-day-header, .grid-day-body');
    expect(after).toHaveLength(before.length);
    expect(after.every((element, index) => element === before[index])).toBe(true);
    // Events are never moved in time: a fixed height may draw them shorter, never elsewhere.
    expect(
      $$(card, '.grid-event').map((block) => styleOf(block, '--calendar-card-grid-block-top')),
    ).toEqual(tops);
    await push(card, CHORES, []);
    expect($$(card, '[class*="todo-grid"]')).toHaveLength(0);
    expect(after.every((element) => element.isConnected)).toBe(true);
  });

  it('keeps a later day’s markers and their pictures as an earlier day loses its timed to-dos', async () => {
    unlayOut = layOutGrid();
    const card = await mount({
      todo_lists: [{ entity: CHORES, label: '/local/anna.png' }, SHOPPING],
    });
    const thursday = () => $(card, '.todo-grid-day[data-column="1"]');
    const marker = () => thursday()?.querySelector<HTMLElement>('.todo-grid-marker');
    const before = {
      layer: thursday()!,
      marker: marker()!,
      picture: marker()!.querySelector('.todo-grid-label img')!,
    };
    expect(text(before.marker.querySelector('.todo-grid-title'))).toBe('Pick up the parcel');
    expect(before.picture.getAttribute('src')).toBe('/local/anna.png');
    expect($$(card, '.todo-grid-day')).toHaveLength(2);
    // Today keeps no timed to-do: its layer goes, and by place Thursday's took its element.
    await push(
      card,
      CHORES,
      CHORE_ITEMS.filter((item) => !['g2', 'g3', 'g4', 'g5'].includes(item.uid!)),
    );
    expect($$(card, '.todo-grid-day')).toHaveLength(1);
    expect(thursday()).toBe(before.layer);
    expect(marker()).toBe(before.marker);
    expect(marker()!.querySelector('.todo-grid-label img')).toBe(before.picture);
  });
});
