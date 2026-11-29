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

import { layOutGrid, setDateWidth, setPlaneHeight } from './helpers/grid-geometry';
import { ON_RING, ON_TITLE, layOutLine, pressLine } from './helpers/ring-press';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import {
  type Box,
  HIT_EXTRA,
  hitBox,
  markerTopStyle,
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

let lists: Record<string, unknown[]> = {};
let subscribers = new Map<string, (message: unknown) => void>();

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
        if (message.type !== 'todo/item/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        subscribers.set(message.entity_id as string, callback);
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
        EVENTS.filter(
          (event) => event.calendar === id && at(event.start) < to && at(event.end) > from,
        ).map(({ calendar: _calendar, ...event }) => structuredClone(event)),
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

async function mount(config: Record<string, unknown> = {}, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    todo_lists: [CHORES, SHOPPING],
    view: 'grid',
    days_to_show: 7,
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
const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const styleOf = (element: Element, property: string) =>
  (element as HTMLElement).style.getPropertyValue(property);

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

/** A marker's top as its style writes it: happy-dom reads no `max()` back. */
const topOf = (marker: HTMLElement) =>
  /top:\s*([^;]+)/.exec(marker.getAttribute('style') ?? '')![1];

/** Each drawn marker, as `column title top`. */
const markers = (card: Card) =>
  $$(card, '.todo-grid-marker').map(
    (marker) =>
      `${marker.closest<HTMLElement>('.todo-grid-day')!.dataset.column} ${text(marker)} ${topOf(marker)}`,
  );

/** Each day's mark, as `column text`. */
const marks = (card: Card) =>
  $$(card, '.todo-grid-mark').map((mark) => `${mark.dataset.column} ${text(mark)}`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  stopDialogs = dialogManager();
  lists = { [CHORES]: CHORE_ITEMS, [SHOPPING]: [] };
  subscribers = new Map();
  setDateWidth(60);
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
        { todos: [todo('a'), todo('b')], entry: true },
        undefined,
        { todos: [todo('c')], entry: false },
      ],
      [{ column: 0, span: 2, row: 1 }],
      3,
    );
    expect(plan.columns[0]).toMatchObject({ entryRow: 2, left: 1 });
    expect(plan.columns[0]!.pills.map((pill) => pill.row)).toEqual([3]);
    expect(plan.columns[1]).toBeUndefined();
    expect(plan.columns[2]!.pills.map((pill) => pill.row)).toEqual([1]);
    expect(plan.rows).toBe(3);
  });

  it('opens no row past allday_band_max_rows, and counts what it leaves', () => {
    const plan = planGridBand([{ todos: [todo('a'), todo('b')], entry: false }], [], 1);
    expect(plan.columns[0]).toMatchObject({ left: 1 });
    expect(plan.rows).toBe(1);
  });
});

/** A top as a marker's style writes it, in pixels on a plane this tall. */
const drawnTop = (style: string, height: number) => {
  const share = /(-?[\d.]+)%/.exec(style);
  const floor = /max\((-?[\d.]+)px/.exec(style);
  return Math.max(floor ? Number(floor[1]) : -Infinity, (Number(share![1]) / 100) * height);
};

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
  const at = (id: string, minute: number) => ({ id, minute, left: 0, right: 150 });

  it('counts every to-do until the plane is measured', () => {
    expect(placeMarkers({ ...base, height: 0, todos: [at('a', 600)] })).toEqual({
      markers: [],
      hidden: ['a'],
    });
  });

  it('keeps a marker at the first hour clear of the plane’s top, its hit area whole', () => {
    const plan = placeMarkers({ ...base, todos: [at('first', 420), at('soon', 420.5)] });
    expect(plan.markers.map((marker) => [marker.ids, marker.top])).toEqual([
      [['first', 'soon'], 1],
    ]);
    expect(hitBox(plan.markers[0], 22).top).toBe(0);
    // An event right under its 24 px still hides it.
    const covered = placeMarkers({
      ...base,
      obstacles: [{ top: 23.5, bottom: 60, left: 0, right: 150 }],
      todos: [at('first', 420)],
    });
    expect(covered.hidden).toEqual(['first']);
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
        { id: 'a', minute: 600, left: 0, right: 75 },
        { id: 'b', minute: 600, left: 75, right: 150 },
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
      const todos = Array.from({ length: Math.floor(next() * 12) }, (_, at) => ({
        id: `t${at}`,
        minute: Math.floor(380 + next() * 1000),
        ...slot(Math.floor(next() * lanes)),
      })).sort((a, b) => a.minute - b.minute);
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
      const todos = Array.from({ length: 1 + Math.floor(next() * 8) }, (_, at) => ({
        id: `t${at}`,
        minute: next() < 0.3 ? 420 + Math.floor(next() * 3) : Math.floor(420 + next() * 890),
        left: 0,
        right: width,
      })).sort((a, b) => a.minute - b.minute);
      const markerHeight = 22;
      const [from, to] = [200 + next() * 1700, 200 + next() * 1700];
      const place = (height: number) =>
        placeMarkers({
          ...base,
          height,
          width,
          markerHeight,
          obstacles: obstaclesAt(height),
          todos,
        });
      const before = place(from);
      const after = place(to);
      const drawn = samePlan(before, after) ? before : after;
      const hits = drawn.markers.map((marker) =>
        hitBox(
          {
            ...marker,
            top: drawnTop(markerTopStyle(marker, base.startMin, base.endMin), to),
          },
          markerHeight,
        ),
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

describe('Grid’s to-dos', () => {
  it('draws date-only ones as pills in the band, today’s overdue entry first', async () => {
    const card = await mount();
    // Today is the grid's first day, column 2; the band opened for them, Camp keeping its row.
    expect(pills(card)).toEqual(['2/1 1 overdue', '2/2 Call the dentist', '3/1 Pack the swim bag']);
    expect($(card, '.grid-allday-band')!.style.gridTemplateRows).toBe('repeat(2, auto)');
    expect(text($(card, '.grid-banner-title'))).toBe('Camp');
  });

  it('counts every timed one in its day’s mark until the plane is measured', async () => {
    const card = await mount();
    expect($$(card, '.todo-grid-marker')).toHaveLength(0);
    expect(marks(card)).toEqual(['0 +4', '1 +1']);
  });

  it('draws a timed one where no event is, collapses those that meet, counts the rest', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    expect(markers(card)).toEqual([
      // 10:30 and 10:40 meet: one marker opening the Day Panel. 14:00 on Thursday is free.
      '0 Feed the cat · +1 more max(1px, 23.333333333333332%)',
      '1 Pick up the parcel max(1px, 46.666666666666664%)',
    ]);
    // Today counts the one over Football and the one after the drawn hours.
    expect(marks(card)).toEqual(['0 +2']);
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

  it('names the mark by what it counts, and keeps a press on any part off the slots', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const more = $(card, '.todo-grid-more')!;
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

    lists = { [CHORES]: CHORE_ITEMS.filter((item) => item.uid !== 'g1'), [SHOPPING]: [] };
    const full = await mount({
      time_grid: { allday_band_max_rows: 1 },
      days_to_show: 4,
    });
    // Friday's Camp holds the one row on its days, not today's: today's entry takes it.
    expect(pills(full)[0]).toBe('2/1 1 overdue');
  });

  it('puts a day’s mark right after its date, on the date’s line', async () => {
    unlayOut = layOutGrid();
    const card = await mount();
    const mark = $(card, '.todo-grid-mark')!;
    expect(mark.classList.contains('below')).toBe(false);
    // The date's line ends 60px into its 150px column; the mark starts 4px after it, at its bottom.
    expect([mark.style.marginInlineStart, mark.style.marginBlockEnd]).toEqual(['64px', '5px']);
  });

  it('takes a second line under every date where one column leaves its marks no room', async () => {
    setDateWidth(140);
    unlayOut = layOutGrid();
    const card = await mount();
    const head = $$(card, '.todo-grid-mark');
    expect(head.every((mark) => mark.classList.contains('below'))).toBe(true);
    expect(head.every((mark) => mark.style.marginBlockStart === '50px')).toBe(true);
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
    const wipe = pushed('w', 'Wipe the counters', {
      due: '2026-06-17T08:30:00Z',
      status: 'completed',
    });
    const swim = CHORE_ITEMS.find((item) => item.uid === 'g6')!;
    lists = { [CHORES]: [wipe, swim], [SHOPPING]: [] };
    const card = await mount();
    const calls = vi.spyOn(card.hass as unknown as { callWS(m: unknown): unknown }, 'callWS');
    const band = () => [$(card, '.grid-allday-band')!.style.gridTemplateRows, ...pills(card)];
    const marker = () =>
      layOutLine(
        $$(card, '.todo-grid-marker').find(
          (each) => text(each.querySelector('.todo-grid-title')) === 'Wipe the counters',
        )!,
      );
    const before = { band: band(), top: topOf(marker()) };
    expect(before.band.slice(1)).toEqual(['3/1 Pack the swim bag']);
    expect(marks(card)).toEqual([]);
    pressLine(marker(), 'mouse', ON_RING);
    await play(card, 100);
    expect(marker().classList.contains('todo-completed')).toBe(false);
    // Nor a count after today's date, which could take the marks to a line of their own: the
    // count comes with its place, once confirmed. The marker shows it overdue meanwhile.
    expect(marks(card)).toEqual([]);
    expect(marker().classList.contains('todo-overdue')).toBe(true);
    expect({ band: band(), top: topOf(marker()) }).toEqual(before);
    vi.advanceTimersByTime(TODO_GRACE_MS + 500);
    await play(card, 100);
    expect(calls.mock.calls.map(([message]) => (message as { service?: string }).service)).toEqual([
      'update_item',
    ]);
    expect({ band: band(), top: topOf(marker()) }).toEqual(before);
    await push(card, CHORES, [{ ...wipe, status: 'needs_action' }, swim]);
    expect(pills(card)).toEqual(['2/1 1 overdue', '3/1 Pack the swim bag']);
  });

  it('holds the overdue part of today’s mark, unseen, until the check-off of its last one is confirmed', async () => {
    unlayOut = layOutGrid();
    const wipe = pushed('w', 'Wipe the counters', { due: '2026-06-17T08:30:00Z' });
    const swim = CHORE_ITEMS.find((item) => item.uid === 'g6')!;
    lists = { [CHORES]: [wipe, swim], [SHOPPING]: [] };
    // With the sidebar open, today's overdue number is in its mark.
    const card = await mount({ todos: { sidebar: 'open' } }, 1600);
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
    expect(drawnTop(topOf(fish()!), 1800)).toBeGreaterThanOrEqual(HIT_EXTRA);
    // Measured again at 300 px, the same plan: its 07:01 is a third of a pixel down now.
    setPlaneHeight(300);
    const thursday = $$(card, '.grid-container > .grid-day-body')[1];
    expect(deliverWidth(thursday, 150, 300)).toBeGreaterThan(0);
    await play(card, 100);
    expect(fish()).toBeDefined();
    expect(drawnTop(topOf(fish()!), 300)).toBeGreaterThanOrEqual(HIT_EXTRA);
  });

  it('measures again once a font has loaded, the header keeping its size', async () => {
    // As a browser's document.fonts: every font loaded already, until one lands late.
    const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
    const added = vi.spyOn(fonts, 'addEventListener');
    const removed = vi.spyOn(fonts, 'removeEventListener');
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      unlayOut = layOutGrid();
      const card = await mount();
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
    const card = await mount();
    expect(marks(card).length).toBeGreaterThan(0);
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
  it('takes the place of a marker it moves over, and gives it back as it moves on', async () => {
    unlayOut = layOutGrid();
    const card = await mount({ day_tap_action: { action: 'add-event' } });
    const parcel = () => markers(card).filter((each) => each.includes('Pick up the parcel'));
    expect(parcel()).toHaveLength(1);
    let params: { changed?: (draft: unknown) => undefined; calendarId: string } | undefined;
    card.addEventListener('show-dialog', (ev) => {
      params = (ev as CustomEvent).detail.dialogParams;
    });
    const at = (hour: number) => new Date(Date.UTC(2026, 5, 18, hour));
    const times = (hour: number) => ({ allDay: false, start: at(hour), end: at(hour + 1) });
    const open = card as unknown as {
      _openCreateEventDialog(times: unknown, origin: undefined, show: boolean): void;
    };
    open._openCreateEventDialog(times(10), undefined, true);
    await play(card, 100);
    expect(params?.changed).toBeDefined();
    const draft = (hour: number) => ({
      calendarId: params!.calendarId,
      summary: 'Swimming',
      location: '',
      description: '',
      times: times(hour),
      repeat: { kind: 'none' },
    });
    // The block moves over the parcel's 14:00 marker, painted outside the card's update.
    params!.changed!(draft(14));
    await settle([card]);
    expect(parcel()).toEqual([]);
    expect(marks(card).find((mark) => mark.startsWith('1 '))).toContain('+1');
    params!.changed!(draft(11));
    await settle([card]);
    expect(parcel()).toHaveLength(1);
    // Back over it, then thrown away: the block goes, and the marker with it comes back.
    params!.changed!(draft(14));
    await settle([card]);
    expect(parcel()).toEqual([]);
    (params as unknown as { closed: () => void }).closed();
    await settle([card]);
    expect(parcel()).toHaveLength(1);
  });
});

describe('Grid’s lanes', () => {
  it('draws a list’s markers in the lane it names, and counts a list no lane takes', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [pushed('s1', 'Buy stamps', { due: '2026-06-17T13:00:00Z' })],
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
      'Take out the recycling',
    ]);
    expect(
      today.map((marker) => [
        styleOf(marker, 'inset-inline-start'),
        styleOf(marker, 'inline-size'),
      ]),
    ).toEqual([
      ['0%', '50%'],
      ['0%', '50%'],
    ]);
    // After the drawn hours, and Shopping, which names no lane: counted, never across the lanes.
    expect(marks(card)[0]).toBe('0 +2');
    // Date-only ones stay in the band the lanes share.
    expect(pills(card)).toContain('2/2 Call the dentist');
  });
});

describe('Grid’s events beside its to-dos', () => {
  /** The card's refit calls: true for a full one, false for none. */
  const refits = (card: Card) => {
    const calls: boolean[] = [];
    const sync = vi.spyOn(
      card as unknown as { _syncGridDisclosureSafety(remeasure?: boolean): void },
      '_syncGridDisclosureSafety',
    );
    sync.mockImplementation((remeasure) => {
      calls.push(remeasure !== false);
    });
    return calls;
  };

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
    expect(rows()).toBe('repeat(2, auto)');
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
    const entry = declared('.todo-grid-pill', '.todo-grid-entry');
    const strut = declared('.todo-grid-strut');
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
    expect(rows()).toBe('repeat(2, auto)');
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
});
