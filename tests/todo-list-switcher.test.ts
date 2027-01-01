/**
 * The sidebar's List Switcher (backlog item 904) in a card, with the real `todos.js` behind the
 * card's own loader: its avatars and badges, a list shown alone with every to-do in it, what the
 * device remembers, what the filter takes off the row, a profile's lists as one choice, and the
 * swipe along Today, All and each list. Only Home Assistant and the layout's sizes are fakes.
 * Friday, November 20, 2026, 10:00 UTC.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { ringed } from './helpers/avatar-ring';
import { declarations } from './helpers/css-declarations';
import { storedChoices } from './helpers/device-choice';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { withoutComments } from './helpers/without-comments';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { measureEdges } from '../src/rendering/edge-fade';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import { modality } from '../src/todos/checkoff';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const CALENDAR = 'calendar.family';
const GROCERIES = 'todo.groceries';
const ERRANDS = 'todo.errands';
const SCHOOL = 'todo.school';
const GARDEN = 'todo.garden';
const NAMES = {
  [GROCERIES]: 'Groceries',
  [ERRANDS]: 'Errands',
  [SCHOOL]: 'School',
  [GARDEN]: 'Garden',
};

const ITEMS: Record<string, unknown[]> = {
  [GROCERIES]: Array.from({ length: 20 }, (_, n) => pushed(`g${n}`, `Item ${n}`)),
  [ERRANDS]: [
    pushed('e1', 'Pick up the parcel', { due: '2026-11-19' }),
    pushed('e2', 'Post the letters'),
  ],
  [SCHOOL]: [pushed('s1', 'Sign the form', { due: '2026-11-20' })],
  [GARDEN]: [pushed('r1', 'Order seeds')],
};

/** Groceries, Anna with two lists in one block, and Garden, each a profile. */
const PROFILES = [
  { id: 'family', name: 'Family', calendars: [CALENDAR] },
  { id: 'groceries', name: 'Groceries', avatar: 'mdi:cart', todo_lists: [GROCERIES] },
  { id: 'anna', name: 'Anna', color: '#e91e63', todo_lists: [ERRANDS, SCHOOL] },
  { id: 'garden', name: 'Garden', todo_lists: [GARDEN] },
];
const LIST = { groceries: `list:${GROCERIES}`, anna: 'profile:anna', garden: `list:${GARDEN}` };

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

let recorder: Recorder;
/** The configuration the card last mounted was given. */
let written: Record<string, unknown>;
/** Pushes a list's items to the card last mounted. */
let push: ReturnType<typeof fakeTodoHass>['push'];
const frames = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  modality.keyboard = false;
  vi.useRealTimers();
  recorder.uninstall();
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
});

/** Mounts a card with the switcher on, its lists delivered and its sidebar measured. */
async function mount(
  config: Record<string, unknown> = {},
  todos: Record<string, unknown> = { sidebar_list_switcher: true },
  extra: Record<string, unknown> = {},
  loading: readonly string[] = [],
): Promise<Card> {
  const lists = Object.fromEntries(
    Object.entries(NAMES).map(([id, name]) => [
      id,
      {
        state: String(ITEMS[id].length),
        attributes: { supported_features: 127, friendly_name: name, ...(extra[id] as object) },
      },
    ]),
  );
  const fake = fakeTodoHass({ lists });
  push = fake.push;
  const card = document.createElement('calendar-card-pro-dev') as Card;
  written = {
    type: 'custom:calendar-card-pro',
    config_version: 7,
    profiles: PROFILES,
    view: 'month',
    toolbar: { show: true, legend: 'menu', reset: true },
    todos: { sidebar: 'open', ...todos },
    ...config,
  };
  card.setConfig(written);
  card.hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [CALENDAR]: { entity_id: CALENDAR, state: 'off', attributes: { friendly_name: 'Family' } },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map(({ value }) => value));
  await settle([card]);
  for (const id of Object.keys(NAMES)) {
    if (fake.live(id).length && !loading.includes(id)) fake.push(id, ITEMS[id]);
  }
  await settle([card]);
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of $$(card, selector)) deliverWidth(element, inline, block);
  };
  tell('.todo-sb', 320, 500);
  tell('.todo-sb-scroll', 304, 400);
  for (const [name, size] of Object.entries({
    head: 45,
    bare: 12,
    row: 32,
    row2: 44,
    status: 34,
    more: 28,
  })) {
    tell(`[data-measure="${name}"]`, 304, size);
  }
  tell('[data-measure="room"]', 200, 20);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

const choose = (card: Card, key: string) => press(card, `[data-choice="${key}"]`);
/** The same from the keyboard, which leaves focus on it. */
async function byKey(card: Card, key: string): Promise<void> {
  modality.keyboard = true;
  $(card, `[data-choice="${key}"]`)!.focus();
  await choose(card, key);
}
const offered = (card: Card) => $$(card, '.todo-sb-choice').map((each) => each.dataset.choice);
const pressed = (card: Card) =>
  $$(card, '.todo-sb-choice[aria-pressed="true"]').map((each) => each.dataset.choice);
const blocks = (card: Card) =>
  $$(card, '.todo-sb-block[data-block-key]').map((each) => each.dataset.blockKey);
/** Each tile of a profile shown alone: its key, its title as seen and its to-dos. */
const tiles = (card: Card) =>
  $$(card, '.todo-sb-scroll > [data-tile]').map((tile) => [
    tile.dataset.blockKey,
    [...tile.querySelectorAll('.todo-sb-tile-name, .todo-sb-tile > .todo-count')]
      .map((each) => text(each))
      .join(''),
    [...tile.querySelectorAll('.todo-title')].map((each) => text(each)),
  ]);
const rows = (card: Card) =>
  $$(card, '.todo-sb-scroll > .todo-sb-block .todo-row[data-key]').length;
/** Where the sidebar stands: `today`, `all` or a block's key. */
const place = (card: Card) =>
  $(card, '.todo-sb-segment[data-mode="today"]')?.getAttribute('aria-pressed') === 'true'
    ? 'today'
    : pressed(card)[0];
const stored = () => storedChoices()[0];

/** One finger across the sidebar, from a part of it. */
async function swipe(card: Card, dx: number, dy = 4, from = '.todo-sb-scroll'): Promise<void> {
  const target = $(card, from)!;
  const contact = (type: string, x: number, y: number) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        clientX: x,
        clientY: y,
      }),
    );
  contact('pointerdown', 300, 300);
  contact('pointermove', 300 + dx / 3, 300 + dy / 3);
  contact('pointerup', 300 + dx, 300 + dy);
  await settle([card]);
}
const next = (card: Card) => swipe(card, -70);
/** The sides the row fades at, read once a browser would have measured it. */
const faded = (card: Card) => {
  const row = $(card, '.todo-sb-switcher')!;
  measureEdges(row);
  const mask = row.style.getPropertyValue('mask-image');
  return [
    ['left', '#0000 0px'],
    ['right', '#0000 100%'],
  ].flatMap(([side, edge]) => (mask.includes(edge) ? [side] : []));
};

/**
 * Lays the row out as a browser would, 60 px an avatar, which happy-dom does not.
 *
 * @param width - How wide the row is, read each time
 * @param letter - How much wider each letter of its name makes an avatar
 * @returns Puts the layout back
 */
function layOutRow(width: { value: number }, letter = 0): () => void {
  const wide = (each: Element) =>
    60 + letter * (text(each.querySelector('.todo-sb-choice-name')) ?? '').length;
  const upTo = (row: Element, at: number) =>
    [...row.children].slice(0, at).reduce((sum, each) => sum + wide(each), 0);
  const proto = HTMLElement.prototype;
  const own = (element: Element) => element.classList.contains('todo-sb-switcher');
  const sizes = ['clientWidth', 'scrollWidth'] as const;
  const kept = sizes.map((name) => Object.getOwnPropertyDescriptor(proto, name));
  const rect = proto.getBoundingClientRect;
  const ownsRect = Object.prototype.hasOwnProperty.call(proto, 'getBoundingClientRect');
  const size = (name: (typeof sizes)[number], read: (element: Element) => number) =>
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: Element) {
        return own(this) ? read(this) : 0;
      },
    });
  size('clientWidth', () => width.value);
  size('scrollWidth', (row) => Math.max(width.value, upTo(row, row.childElementCount)));
  proto.getBoundingClientRect = function (this: Element) {
    if (own(this)) return new DOMRect(0, 0, width.value, 60);
    const row = this.classList.contains('todo-sb-choice') ? this.parentElement : null;
    if (!row) return rect.call(this);
    const at = upTo(row, [...row.children].indexOf(this));
    return new DOMRect(at - row.scrollLeft, 0, wide(this), 60);
  };
  return () => {
    sizes.forEach((name, at) => {
      delete (proto as unknown as Record<string, unknown>)[name];
      if (kept[at]) Object.defineProperty(proto, name, kept[at]);
    });
    if (ownsRect) proto.getBoundingClientRect = rect;
    else delete (proto as unknown as Record<string, unknown>).getBoundingClientRect;
  };
}
const back = (card: Card) => swipe(card, 70);
/** The first list under another name, once the row has rested. */
async function rename(card: Card, name: string): Promise<void> {
  await vi.advanceTimersByTimeAsync(1000);
  const { states } = card.hass!;
  const attributes = { ...states[GROCERIES].attributes, friendly_name: name };
  const list = { ...states[GROCERIES], attributes };
  card.hass = { ...card.hass!, states: { ...states, [GROCERIES]: list } } as Types.Hass;
  await settle([card]);
  expect(text($(card, `[data-choice="${LIST.groceries}"] .todo-sb-choice-name`))).toBe(name);
}

describe('the List Switcher', () => {
  it('is off unless turned on, and draws and stores nothing then', async () => {
    const card = await mount({}, {});
    expect($(card, '.todo-sb-switcher, .todo-sb-top, [data-measure="bare"]')).toBeNull();
    expect(stored()).toBeUndefined();
  });

  it('offers All and each block, with its open to-dos and a dot for an overdue one', async () => {
    const card = await mount();
    expect(offered(card)).toEqual(['all', LIST.groceries, LIST.anna, LIST.garden]);
    expect(pressed(card)).toEqual(['all']);
    expect($$(card, '.todo-sb-choice-off')).toEqual([]);
    expect(
      $$(card, '.todo-sb-choice').map((each) => text(each.querySelector('.todo-sb-choice-name'))),
    ).toEqual(['All', 'Groceries', 'Anna', 'Garden']);
    expect(
      $$(card, '.todo-sb-choice').map((each) => text(each.querySelector('.todo-sb-choice-count'))),
    ).toEqual([undefined, '20', '3', '1']);
    expect(
      $$(card, '.todo-sb-choice:has(.todo-sb-choice-overdue)').map((each) => each.dataset.choice),
    ).toEqual([LIST.anna]);
    expect($(card, `[data-choice="${LIST.anna}"]`)!.getAttribute('aria-label')).toBe(
      'Anna, 3 to-dos, 1 overdue',
    );
    // Under All the sidebar is as it is without the row, titles included.
    expect(blocks(card)).toEqual([LIST.groceries, LIST.anna, LIST.garden]);
    expect($$(card, '.todo-sb-scroll > .todo-sb-block > .todo-sb-head')).toHaveLength(3);
    expect($(card, '.todo-sb-top .todo-add-to')).toBeNull();
  });

  it('stands the dot and the number at the avatar’s corner, both unspoken', async () => {
    const card = await mount();
    const anna = $(card, `[data-choice="${LIST.anna}"]`)!;
    const count = anna.querySelector('.todo-sb-choice-count')!;
    // Beside the avatar rather than in it, whose corner is cut out under them.
    expect(count.previousElementSibling).toBe(anna.querySelector('.todo-sb-choice-face'));
    // Told by the choice's own name instead, the overdue ones among them.
    expect(count.getAttribute('aria-hidden')).toBe('true');
    // The dot first; "12+" is written that way round on a right-to-left dashboard too.
    expect(withoutComments(count).innerHTML.replace(/\s+(?=>)/g, '')).toBe(
      '<span class="todo-sb-choice-overdue"></span><bdi dir="ltr">3</bdi>',
    );
    // All counts nothing.
    expect($(card, '[data-choice="all"] .todo-sb-choice-count')).toBeNull();
  });

  it('shows one list alone, every to-do in it, its title gone and its + beside the tabs', async () => {
    const card = await mount();
    expect(rows(card)).toBeLessThan(20);
    await choose(card, LIST.groceries);
    expect(blocks(card)).toEqual([LIST.groceries]);
    // Far more than the 400 px measured hold: the sidebar scrolls rather than say "+N more".
    expect(rows(card)).toBe(20);
    expect($(card, '.todo-sb-scroll > .todo-sb-block .todo-sb-more:not(.todo-sb-open)')).toBeNull();
    expect($(card, '.todo-sb-scroll > .todo-sb-block .todo-sb-head')).toBeNull();
    expect(text($(card, '.todo-sb-scroll > .todo-sb-block h3.todo-visually-hidden'))).toBe(
      'Groceries, 20 to-dos',
    );
    expect($(card, '.todo-sb-top .todo-add-to')!.getAttribute('aria-label')).toBe(
      'Add to Groceries',
    );
    expect($$(card, '.todo-sb-choice-off').map((each) => each.dataset.choice)).toEqual([
      'all',
      LIST.anna,
      LIST.garden,
    ]);
    // Today counts every list, whichever is shown.
    expect(text($(card, '.todo-sb-segment[data-mode="today"] .todo-count'))).toBe('2');
  });

  it('ends a list shown alone with a way into its own page, and All with none', async () => {
    const card = await mount();
    const link = () => $(card, '.todo-sb-scroll button.todo-sb-open');
    expect(link()).toBeNull();
    for (const [key, name] of [
      [LIST.groceries, 'Groceries'],
      [LIST.anna, 'Anna'],
    ]) {
      await choose(card, key);
      expect(text(link())).toBe('Open in To-dos');
      expect(link()!.getAttribute('aria-label')).toBe(`${name}: Open in To-dos`);
      // One, and the last of what scrolls, after every to-do and every tile.
      expect($$(card, '.todo-sb-scroll button.todo-sb-open')).toHaveLength(1);
      expect(link()!.nextElementSibling).toBeNull();
      expect(link()!.parentElement!.nextElementSibling).toBeNull();
    }
    link()!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([card]);
    expect(
      $(card, '.todo-rail-row[aria-current="true"], .todo-rail-row.selected')?.dataset.at,
    ).toBe(LIST.anna);
  });

  it('offers no way into a To-dos view the card does not have', async () => {
    const card = await mount({}, { sidebar_list_switcher: true, view_in: 'full_size' });
    await choose(card, LIST.groceries);
    expect(rows(card)).toBe(20);
    expect($(card, '.todo-sb-open')).toBeNull();
  });

  it('brings every list back by a second press, or by All', async () => {
    const card = await mount();
    await choose(card, LIST.garden);
    await choose(card, LIST.garden);
    expect(pressed(card)).toEqual(['all']);
    await choose(card, LIST.garden);
    await choose(card, 'all');
    expect(blocks(card)).toHaveLength(3);
  });

  it('is one choice for a profile of several lists, which draws each as a tile', async () => {
    const card = await mount();
    // Under All they stay one block, each to-do naming its list.
    expect(
      $$(card, `[data-block-key="${LIST.anna}"] .todo-source-name`).map((each) => text(each)),
    ).toEqual(['Errands', 'School', 'Errands']);
    expect($(card, '[data-tile], [data-tiles], .todo-sb-end')).toBeNull();

    await choose(card, LIST.anna);
    expect(pressed(card)).toEqual([LIST.anna]);
    expect(tiles(card)).toEqual([
      [`list:${ERRANDS}`, 'Errands2', ['Pick up the parcel', 'Post the letters']],
      [`list:${SCHOOL}`, 'School1', ['Sign the form']],
    ]);
    expect($(card, '.todo-sb-scroll > .todo-sb-block .todo-source')).toBeNull();
    // Named and counted for assistive technology: whose they are, then each list.
    expect(text($(card, '.todo-sb-scroll-frame > h3'))).toBe('Anna, 3 to-dos, 1 overdue');
    expect(
      $$(card, '[data-tile] > .todo-sb-tile').map((each) =>
        text(each.querySelector('.todo-visually-hidden')),
      ),
    ).toEqual([', 2 to-dos, 1 overdue', ', 1 to-do']);
    // One + for both, which asks, and none of their own.
    expect($$(card, '.todo-sb-top .todo-add-to')).toHaveLength(1);
    expect($(card, '.todo-sb-scroll > .todo-sb-block .todo-add-to')).toBeNull();

    await choose(card, 'all');
    expect(blocks(card)).toEqual([LIST.groceries, LIST.anna, LIST.garden]);
    expect($(card, '[data-tile], [data-tiles], .todo-sb-end')).toBeNull();
  });

  it('leaves a profile with one list, and a list without one, without a title', async () => {
    const card = await mount();
    await choose(card, LIST.garden);
    expect(
      $(card, '[data-tile], [data-tiles], .todo-sb-end, .todo-sb-scroll-frame > h3'),
    ).toBeNull();
    expect(text($(card, '.todo-sb-scroll > .todo-sb-block > h3'))).toBe('Garden, 1 to-do');
  });

  it('says beside a tile’s name what its list withholds, or that nothing is left', async () => {
    const card = await mount(
      {
        profiles: [
          ...PROFILES.slice(0, 1),
          { id: 'anna', name: 'Anna', todo_lists: [ERRANDS, SCHOOL, GARDEN] },
          PROFILES[1],
        ],
      },
      undefined,
      { [SCHOOL]: { supported_features: 0 } },
    );
    push(ERRANDS, []);
    push(SCHOOL, []);
    card.hass = {
      ...card.hass!,
      states: {
        ...card.hass!.states,
        [GARDEN]: { ...card.hass!.states[GARDEN], state: 'unavailable' },
      },
    } as Types.Hass;
    await settle([card]);
    await choose(card, LIST.anna);
    expect(
      $$(card, '[data-tile] > .todo-sb-tile').map((each) => text(each.querySelector('.todo-tag'))),
    ).toEqual(['· All done', '· Read only · All done', '· Unavailable']);
    // Said once: no row under the title repeats it, and an unavailable list counts nothing.
    expect($(card, '[data-tile] .todo-sb-status')).toBeNull();
    expect($$(card, '[data-tile]:last-of-type .todo-count')).toEqual([]);
    // Its last snapshot's to-do still shows.
    expect($$(card, '[data-tile] .todo-row')).toHaveLength(1);
  });

  it('keeps a list still loading under its title', async () => {
    const card = await mount({}, undefined, {}, [SCHOOL]);
    await choose(card, LIST.anna);
    expect(tiles(card).map(([key]) => key)).toEqual([`list:${ERRANDS}`, `list:${SCHOOL}`]);
    expect($(card, `[data-block-key="list:${SCHOOL}"] .todo-spinner`)).not.toBeNull();
    push(SCHOOL, ITEMS[SCHOOL]);
    await settle([card]);
    expect(tiles(card)[1]).toEqual([`list:${SCHOOL}`, 'School1', ['Sign the form']]);
  });

  it('takes away and brings back the tile of a list hidden when empty', async () => {
    const card = await mount({
      profiles: PROFILES.map((profile) =>
        profile.id === 'anna'
          ? {
              ...profile,
              todo_lists: [ERRANDS, SCHOOL].map((entity) => ({ entity, hide_when_empty: true })),
            }
          : profile,
      ),
    });
    await choose(card, LIST.anna);
    push(ERRANDS, []);
    await settle([card]);
    // The one left keeps its title, which says whose to-dos these are; nothing else moves.
    expect(tiles(card)).toEqual([[`list:${SCHOOL}`, 'School1', ['Sign the form']]]);
    expect(text($(card, '.todo-sb-scroll > .todo-sb-end'))).toBe('Open in To-dos');
    push(ERRANDS, ITEMS[ERRANDS]);
    await settle([card]);
    expect(tiles(card).map(([key]) => key)).toEqual([`list:${ERRANDS}`, `list:${SCHOOL}`]);
    // Both empty, Anna leaves the row and every other list shows, until one fills.
    push(ERRANDS, []);
    push(SCHOOL, []);
    await settle([card]);
    expect(offered(card)).toEqual(['all', LIST.groceries, LIST.garden]);
    expect(pressed(card)).toEqual(['all']);
    expect($(card, '[data-tile], [data-tiles]')).toBeNull();
    push(SCHOOL, ITEMS[SCHOOL]);
    await settle([card]);
    expect(pressed(card)).toEqual([LIST.anna]);
    expect(tiles(card)).toEqual([[`list:${SCHOOL}`, 'School1', ['Sign the form']]]);
  });

  it('tells the lists of a lone profile apart by their own labels and initials', async () => {
    const card = await mount({
      profiles: [
        {
          id: 'family',
          name: 'Family',
          calendars: [CALENDAR],
          todo_lists: [{ entity: GROCERIES, label: '🛒' }, SCHOOL],
        },
      ],
    });
    const face = (id: string) => $(card, `[data-choice="list:${id}"] .ccp-avatar`)!;
    expect(face(GROCERIES).classList.contains('ccp-avatar-emoji')).toBe(true);
    expect(text(face(SCHOOL))).toBe('S');
  });

  it('says what a read-only list withholds, where its + would stand', async () => {
    const card = await mount({}, undefined, { [GARDEN]: { supported_features: 0 } });
    await choose(card, LIST.garden);
    expect($(card, '.todo-sb-top .todo-add-to')).toBeNull();
    expect(text($(card, '.todo-sb-top-end'))).toBe('Read only');
  });

  it('fills a list chosen from the keyboard while it loads, once it arrives', async () => {
    const card = await mount({}, undefined, {}, [GARDEN]);
    await byKey(card, LIST.garden);
    expect(rows(card)).toBe(0);
    push(GARDEN, ITEMS[GARDEN]);
    await settle([card]);
    expect(rows(card)).toBe(1);
  });

  it('hands the focus of an avatar that leaves to All', async () => {
    const card = await mount({
      profiles: PROFILES.map((profile) =>
        profile.id === 'garden'
          ? { ...profile, todo_lists: [{ entity: GARDEN, hide_when_empty: true }] }
          : profile,
      ),
    });
    await byKey(card, LIST.garden);
    push(GARDEN, []);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(6000);
    await settle([card]);
    expect(offered(card)).not.toContain(LIST.garden);
    expect((card.shadowRoot!.activeElement as HTMLElement | null)?.dataset.choice).toBe('all');
  });

  it('never scrolls an avatar out from under the keyboard, and shows the pressed one else', async () => {
    const card = await mount();
    await choose(card, LIST.garden);
    const row = $(card, '.todo-sb-switcher')!;
    row.getBoundingClientRect = () => new DOMRect(0, 0, 100, 60);
    $$(card, '.todo-sb-choice').forEach((each, at) => {
      each.getBoundingClientRect = () => new DOMRect(at * 60 - row.scrollLeft, 0, 60, 60);
    });
    row.scrollLeft = 140;
    await byKey(card, LIST.garden);
    expect(pressed(card)).toEqual(['all']);
    expect(row.scrollLeft).toBe(140);
    await byKey(card, LIST.garden);
    modality.keyboard = false;
    await choose(card, 'all');
    expect(row.scrollLeft).toBeLessThanOrEqual(0);
  });

  it('fades each side with more avatars, however the row came to stand there', async () => {
    const width = { value: 100 };
    const restore = layOutRow(width);
    try {
      const card = await mount();
      const row = () => $(card, '.todo-sb-switcher')!;
      // 240 px of avatars in 100: at its start before any scroll, then in the middle.
      expect(faded(card)).toEqual(['right']);
      await next(card);
      await next(card);
      expect(place(card)).toBe(LIST.anna);
      expect(row().scrollLeft).toBeGreaterThan(0);
      expect(faded(card)).toEqual(['left', 'right']);
      // Scrolled by hand to its end.
      row().scrollLeft = 140;
      row().dispatchEvent(new Event('scroll'));
      expect(faded(card)).toEqual(['left']);
      // A wider sidebar holds every avatar.
      width.value = 300;
      deliverWidth($(card, '.todo-sb')!, 420, 500);
      await vi.advanceTimersByTimeAsync(20);
      await settle([card]);
      expect(faded(card)).toEqual([]);
      width.value = 100;
      await choose(card, LIST.garden);
      card.remove();
      // The next card opens on the list this one remembered, its avatar in view.
      const again = await mount();
      expect(pressed(again)).toEqual([LIST.garden]);
      expect(faded(again)[0]).toBe('left');
    } finally {
      restore();
    }
  });

  it('mirrors the fades on a right-to-left dashboard', async () => {
    const restore = layOutRow({ value: 100 });
    try {
      const card = await mount();
      const row = $(card, '.todo-sb-switcher')!;
      row.style.direction = 'rtl';
      row.scrollLeft = 0;
      row.dispatchEvent(new Event('scroll'));
      expect(faded(card)).toEqual(['left']);
      row.scrollLeft = -140;
      row.dispatchEvent(new Event('scroll'));
      expect(faded(card)).toEqual(['right']);
    } finally {
      restore();
    }
  });

  it('keeps the list shown in view as another joins the row ahead of it', async () => {
    const restore = layOutRow({ value: 100 });
    try {
      const card = await mount();
      await choose(card, LIST.garden);
      const row = $(card, '.todo-sb-switcher')!;
      const legend = '.legend-menu-row[data-calendar="todo.groceries"]';
      await press(card, legend);
      expect(offered(card)).toHaveLength(3);
      // A browser holds the position within the row's new length.
      row.scrollLeft = 80;
      await press(card, legend);
      expect(offered(card)).toHaveLength(4);
      const at = $(card, `[data-choice="${LIST.garden}"]`)!.getBoundingClientRect();
      expect(at.right).toBeLessThanOrEqual(100);
      expect(faded(card)[0]).toBe('left');
    } finally {
      restore();
    }
  });

  it('leaves the row to whoever moves it, or has moved it, as an avatar joins', async () => {
    const restore = layOutRow({ value: 100 });
    try {
      const card = await mount();
      await choose(card, LIST.garden);
      const row = $(card, '.todo-sb-switcher')!;
      const legend = '.legend-menu-row[data-calendar="todo.groceries"]';
      const quiet = () => vi.advanceTimersByTimeAsync(1000);
      const touch = (type: string) =>
        row.lastElementChild!.dispatchEvent(new Event(type, { bubbles: true }));
      const drag = (on: boolean) => row.toggleAttribute('data-dragging', on);
      /** Groceries off the row, Garden in view at 80, then back on it while something holds. */
      const joins = async (hold: () => void, letGo: () => void, at = 80): Promise<number> => {
        await press(card, legend);
        row.scrollLeft = at;
        row.dispatchEvent(new Event('scroll'));
        await quiet();
        hold();
        await press(card, legend);
        letGo();
        expect(offered(card)).toHaveLength(4);
        return row.scrollLeft;
      };
      const nothing = () => {};
      // Nobody moves it: Garden, in view before, is brought back.
      expect(await joins(nothing, nothing)).toBeGreaterThan(80);
      // A mouse drags it, a finger rests on it, or it still moves after either.
      expect(
        await joins(
          () => drag(true),
          () => drag(false),
        ),
      ).toBe(80);
      expect(
        await joins(
          () => touch('touchstart'),
          () => touch('touchend'),
        ),
      ).toBe(80);
      const moves = () => {
        row.scrollLeft = 82;
        row.dispatchEvent(new Event('scroll'));
      };
      expect(await joins(moves, nothing)).toBe(82);
      // Scrolled away from Garden on purpose, it stays there.
      expect(await joins(nothing, nothing, 0)).toBe(0);
      // Let go again, the row follows as before.
      expect(await joins(nothing, nothing)).toBeGreaterThan(80);
    } finally {
      restore();
    }
  });

  it('keeps the list shown in view as a name ahead of it grows, unless someone moves the row', async () => {
    const restore = layOutRow({ value: 160 }, 10);
    try {
      const card = await mount();
      const row = $(card, '.todo-sb-switcher')!;
      const garden = $(card, `[data-choice="${LIST.garden}"]`)!;
      const right = () => garden.getBoundingClientRect().right;
      const quiet = () => vi.advanceTimersByTimeAsync(1000);
      await rename(card, 'Shop');
      await choose(card, LIST.garden);
      expect(right()).toBeLessThanOrEqual(160);
      await rename(card, 'Weekly shopping');
      expect(right()).toBeLessThanOrEqual(160);
      // Back to where it stood, with a finger on the row: it stays under the finger.
      await rename(card, 'Shop');
      const at = row.scrollLeft;
      row.dispatchEvent(new Event('scroll'));
      await quiet();
      row.lastElementChild!.dispatchEvent(new Event('touchstart', { bubbles: true }));
      await rename(card, 'Weekly shopping');
      expect(row.scrollLeft).toBe(at);
      row.lastElementChild!.dispatchEvent(new Event('touchend', { bubbles: true }));
      // Scrolled away from by hand, the row stays with what is looked at.
      row.scrollLeft = 0;
      row.dispatchEvent(new Event('scroll'));
      await rename(card, 'Shops');
      expect(row.scrollLeft).toBe(0);
    } finally {
      restore();
    }
  });

  it('follows the list shown with the keyboard on it, never from under another avatar', async () => {
    const restore = layOutRow({ value: 160 }, 10);
    try {
      const card = await mount();
      const row = $(card, '.todo-sb-switcher')!;
      const garden = $(card, `[data-choice="${LIST.garden}"]`)!;
      await rename(card, 'Shop');
      await byKey(card, LIST.garden);
      await rename(card, 'Shopping');
      expect(garden.getBoundingClientRect().right).toBeLessThanOrEqual(160);
      $(card, `[data-choice="${LIST.anna}"]`)!.focus({ preventScroll: true });
      const at = row.scrollLeft;
      await rename(card, 'Weekly shopping');
      expect(row.scrollLeft).toBe(at);
    } finally {
      restore();
    }
  });

  it('rings the avatars of the lists, and none of the switcher’s, chosen or not', async () => {
    const card = await mount();
    const faces = () => $$(card, '.todo-sb-choice-face > .ccp-avatar');
    const lists = () =>
      $$(card, '.todo-surface .ccp-avatar').filter((each) => !faces().includes(each));
    expect(faces().length).toBe(3);
    expect(faces().filter(ringed)).toEqual([]);
    expect(lists().length).toBeGreaterThan(0);
    expect(lists().every(ringed)).toBe(true);
    await choose(card, LIST.anna);
    expect(pressed(card)).toEqual([LIST.anna]);
    // The chosen one's own line says which is chosen: no second ring under it, none on the others.
    expect(faces().filter(ringed)).toEqual([]);
    expect(lists().every(ringed)).toBe(true);
  });

  it('draws no row for a single list', async () => {
    const card = await mount({
      profiles: [{ id: 'a', name: 'A', calendars: [CALENDAR], todo_lists: [GROCERIES] }],
    });
    expect($(card, '.todo-sb-switcher')).toBeNull();
    expect(blocks(card)).toEqual([LIST.groceries]);
  });
});

describe('how the avatars are marked (backlog item 1039)', () => {
  const sheet = declarations(todoStyles(css).cssText);
  const of = (selector: string) => sheet.filter((each) => each.selectors.includes(selector));
  const plain = (selector: string) =>
    Object.fromEntries(
      of(selector)
        .filter((each) => !each.at.length)
        .map((each) => [each.property, each.value]),
    );
  const FACE = ".todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face";
  const LINE = `${FACE}::after`;

  it('draws the one shown one line that starts on its avatar, with no gap', () => {
    const line = plain(LINE);
    const width = Number(/^(\d+)px solid /.exec(line.border)![1]);
    const out = Number(/^-(\d+)px$/.exec(line.inset)![1]);
    expect(width).toBeGreaterThan(out);
    // In the accent every ring of a list's color takes (backlog item 1056): each browser mixes the
    // text color in, or draws that alone, never the list's color bare.
    expect(line.border).toBe(`${width}px solid var(--todo-sb-mark)`);
    const marks = of(FACE).filter((each) => each.property === '--todo-sb-mark');
    expect(marks.map((each) => each.at.join())).toEqual([
      '',
      expect.stringContaining('color-mix(in oklab'),
      expect.stringContaining('oklch(from red'),
    ]);
    expect(marks[0].value).toBe('var(--primary-text-color)');
    for (const each of marks) expect(each.value).toContain('var(--primary-text-color)');
  });

  it('paints nothing behind or around a number, but where a browser cannot cut the avatar', () => {
    const boxed = /^(background|border$|border-(width|style|color)|box-shadow|outline)/;
    const counts = sheet.filter((each) =>
      each.selectors.some((selector) => selector.endsWith('.todo-sb-choice-count')),
    );
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.filter((each) => boxed.test(each.property)).map((each) => each.at)).toEqual([
      ["@supports not (clip-path: path('M0 0'))"],
    ]);
  });

  it('cuts the avatar out under its number, in the size and the place the number has', async () => {
    const { cutCounts } = await import('../src/todos/list-switcher');
    const row = document.createElement('div');
    /** An avatar whose number is laid out so, and what is left of the avatar. */
    const avatar = (left: number, width: number, corner = 7.5) => {
      const head = document.createElement('span');
      head.className = 'todo-sb-choice-head';
      head.innerHTML = '<span></span><span class="todo-sb-choice-count"></span>';
      const count = head.lastElementChild as HTMLElement;
      const at = (from: number, wide: number) =>
        Object.assign(count.style, {
          left: `${from}px`,
          top: '-4px',
          width: `${wide}px`,
          height: '15px',
          borderTopLeftRadius: `${corner}px`,
        });
      at(left, width);
      row.append(head);
      return { count, at, cut: () => (head.firstElementChild as HTMLElement).style.clipPath };
    };
    /** Where the box cut out starts and how wide it is, read from the path. */
    const box = (path: string) => {
      const [, x, y, straight, r] =
        /^path\(evenodd, "M-9 -9H99V99H-9ZM([\d.-]+) ([\d.-]+)h([\d.-]+)a([\d.-]+) /
          .exec(path)!
          .map(Number);
      return { left: x - r, top: y, width: straight + 2 * r, r };
    };
    document.body.append(row);
    try {
      const four = avatar(27, 15);
      const long = avatar(6.25, 35.75);
      // On a right-to-left dashboard, past the other side.
      const other = avatar(-6, 23.5, 4);
      const none = avatar(27, 15);
      none.count.remove();
      cutCounts(row);
      expect(box(four.cut())).toEqual({ left: 27, top: -4, width: 15, r: 7.5 });
      expect(box(long.cut())).toEqual({ left: 6.25, top: -4, width: 35.75, r: 7.5 });
      expect(box(other.cut())).toEqual({ left: -6, top: -4, width: 23.5, r: 4 });
      // All the way round, corner by corner, back to where it began.
      expect(other.cut()).toBe(
        'path(evenodd, "M-9 -9H99V99H-9ZM-2 -4h15.5a4 4 0 0 1 4 4v7a4 4 0 0 1 -4 4h-15.5a4 4 0 0 1 -4 -4v-7a4 4 0 0 1 4 -4Z")',
      );
      expect(none.cut()).toBe('');
      // As the number grows, and whole again once it is gone.
      four.at(20, 22);
      long.count.remove();
      cutCounts(row);
      expect(box(four.cut())).toEqual({ left: 20, top: -4, width: 22, r: 7.5 });
      expect(long.cut()).toBe('');
    } finally {
      row.remove();
    }
  });

  it('cuts in a mounted sidebar as it draws, and again as a number alone changes its size', async () => {
    const width = { value: 15 };
    const read = window.getComputedStyle;
    const laidOut = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('todo-sb-choice-count')
        ? ({
            left: `${42 - width.value}px`,
            top: '-4px',
            width: `${width.value}px`,
            height: '15px',
            borderTopLeftRadius: '7.5px',
          } as CSSStyleDeclaration)
        : read.call(window, element, pseudo),
    );
    try {
      const card = await mount();
      const cut = (key: string) =>
        $(card, `[data-choice="${key}"] .todo-sb-choice-face`)!.style.clipPath;
      expect(cut(LIST.anna)).toContain('M34.5 -4');
      expect(cut('all')).toBe('');
      // A font that arrives late widens the number, and nothing is drawn again.
      width.value = 25;
      deliverWidth($(card, `[data-choice="${LIST.anna}"] .todo-sb-choice-count`)!, 25, 15);
      expect(cut(LIST.anna)).toContain('M24.5 -4');
    } finally {
      laidOut.mockRestore();
    }
  });

  it('gives the number the same room on every side, and the name the whole line', () => {
    const count = plain('.todo-sb-choice-count');
    expect(count).toMatchObject({ 'justify-content': 'center', 'align-items': 'center' });
    expect(count['padding-inline']).toMatch(/^\d+px$/);
    // It is no part of the line, so neither its width nor its size is the row's.
    expect(count.position).toBe('absolute');
    expect(plain('.todo-sb-choice-name')).toMatchObject({
      'max-inline-size': '100%',
      'text-overflow': 'ellipsis',
    });
  });
});

describe('how a profile’s tiles are drawn', () => {
  const sheet = declarations(todoStyles(css).cssText);
  const declared = (selector: string, property: string) =>
    sheet
      .filter((each) => !each.at.length && each.selectors.includes(selector))
      .filter((each) => each.property === property)
      .map((each) => each.value);

  it('counts on room for a list’s name only where rows name their lists', async () => {
    const card = await mount();
    // A name so wide that a title beside it keeps too little of the 200 px measured.
    for (const each of $$(card, '.todo-sb-source')) deliverWidth(each, 120, 14);
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
    const two = () => $(card, '.todo-sb')!.classList.contains('two-line');
    expect(two()).toBe(true);
    // At once, before anything is measured again.
    await choose(card, LIST.anna);
    expect(two()).toBe(false);
    await choose(card, LIST.groceries);
    expect(two()).toBe(false);
    await choose(card, 'all');
    expect(two()).toBe(true);
  });

  it('grounds a pinned title and the line on a color no theme’s value can void', () => {
    for (const box of ['[data-pinned] > .todo-sb-tile', '.todo-sb-ahead']) {
      // A gradient read in a color's place voids the declaration it is in: never this one.
      expect(declared(`${box}::before`, 'background-color')).toEqual(['Canvas']);
      expect(declared(`${box}::before`, 'background')).toEqual([]);
      // Nor is the card's color read in the same box.
      expect(declared(`${box}::before`, 'background-image').join()).not.toContain('--card-');
      expect(declared(`${box}::before`, 'background-image').join()).not.toContain('calendar-card-');
      expect(declared(`${box}::before`, 'inset')).toEqual(['0']);
    }
  });

  it('says one list of a profile is unavailable at the size of the others’ to-dos', async () => {
    const card = await mount();
    card.hass = {
      ...card.hass!,
      states: {
        ...card.hass!.states,
        [SCHOOL]: { ...card.hass!.states[SCHOOL], state: 'unavailable' },
      },
    } as Types.Hass;
    await settle([card]);
    const said = $$(card, `[data-block-key="${LIST.anna}"] > .todo-sb-status`);
    expect(said.map((each) => text(each))).toEqual(['School · Unavailable']);
    expect(said[0].classList.contains('todo-sb-status-among')).toBe(true);
    expect(declared('.todo-sb-status-among', 'font-size')).toEqual(
      declared('.todo-sb .todo-title', 'font-size'),
    );
    expect(declared('.todo-sb-status-among', 'font-size')).toHaveLength(1);
    // A status that is all its block draws keeps its own size.
    push(GARDEN, []);
    await settle([card]);
    expect($(card, `[data-block-key="${LIST.garden}"] > .todo-sb-status`)!.className).toBe(
      'todo-sb-status',
    );
  });

  it('cuts a line’s name short, never its count or its arrow', () => {
    expect(declared('.todo-sb-ahead-lines', 'grid-template-columns')).toEqual(['minmax(0, 1fr)']);
    expect(declared('.todo-sb-ahead-lines .todo-badge', 'flex')).toEqual(['none']);
    expect(declared('.todo-sb-ahead-lines .todo-icon', 'flex')).toEqual(['none']);
    expect(declared('.todo-sb-open-words', 'text-overflow')).toEqual(['ellipsis']);
  });

  it('hides a line by display, since WebKit leaves the name of one visibility brings back blank', () => {
    expect(declared('.todo-sb-ahead-lines > :not([data-shown])', 'display')).toEqual(['none']);
    const byVisibility = sheet.filter(
      (each) =>
        each.property === 'visibility' &&
        each.selectors.some((selector) => /\.todo-sb-(ahead-lines|more|open-words)/.test(selector)),
    );
    expect(byVisibility.map((each) => each.selectors)).toEqual([]);
  });
});

describe('a profile’s lists longer than the sidebar', () => {
  /** Errands and School, and Chores after them, laid out 700, 300 and 300 px tall in a 400 px view. */
  const CHORES = GROCERIES;
  const LATE = { due: '2026-11-18' };
  const heights: Record<string, number> = { [ERRANDS]: 700, [SCHOOL]: 300, [CHORES]: 300 };
  const kept = ['offsetTop', 'offsetHeight', 'clientHeight', 'scrollHeight'].map(
    (name) =>
      [
        name,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, name) ??
          Object.getOwnPropertyDescriptor(Element.prototype, name)!,
      ] as const,
  );
  beforeEach(() => {
    heights[CHORES] = 300;
    const tall = (element: Element) =>
      heights[(element as HTMLElement).dataset.blockKey?.slice('list:'.length) ?? ''] ?? 0;
    const read: Record<string, (element: HTMLElement) => number> = {
      offsetTop: (element) => {
        const all = [...(element.parentElement?.querySelectorAll(':scope > [data-tile]') ?? [])];
        return all.slice(0, Math.max(0, all.indexOf(element))).reduce((sum, e) => sum + tall(e), 0);
      },
      offsetHeight: (element) =>
        element.matches('.todo-sb-ahead, .todo-sb-ahead-lines')
          ? 28
          : element.matches('.todo-sb-tile')
            ? 30
            : tall(element),
      clientHeight: () => 400,
      scrollHeight: (element) =>
        [...element.querySelectorAll(':scope > [data-tile]')].reduce((sum, e) => sum + tall(e), 0),
    };
    for (const [name] of kept) {
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        get(this: HTMLElement) {
          return read[name](this);
        },
      });
    }
  });
  afterEach(() => {
    for (const [name, own] of kept) {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
      Object.defineProperty(
        name in Element.prototype ? Element.prototype : HTMLElement.prototype,
        name,
        own,
      );
    }
  });

  const three = {
    profiles: [
      PROFILES[0],
      { id: 'anna', name: 'Anna', todo_lists: [ERRANDS, SCHOOL, CHORES] },
      PROFILES[3],
    ],
  };
  /** The line at the foot as seen, or none. */
  const line = (card: Card) => {
    const shown = $$(card, '.todo-sb-ahead-lines > [data-shown]');
    expect(shown.length).toBeLessThan(2);
    expect($(card, '.todo-sb-scroll-frame')!.hasAttribute('data-ahead')).toBe(shown.length === 1);
    return shown.length ? text(shown[0]) : undefined;
  };
  const scrollTo = (card: Card, top: number) => {
    const scroll = $(card, '.todo-sb-scroll')!;
    scroll.scrollTop = top;
    scroll.dispatchEvent(new Event('scroll'));
  };
  const pinned = (card: Card) =>
    $$(card, '[data-tile][data-pinned]').map((t) => t.dataset.blockKey);

  it('names the nearest list with something overdue below, while it is out of view', async () => {
    const card = await mount(three);
    await choose(card, LIST.anna);
    // School's is due today only, and Errands' own overdue one is in view.
    expect(line(card)).toBeUndefined();
    expect($(card, '.todo-sb-ahead, .todo-sb-ahead-lines')).toBeNull();
    push(CHORES, [pushed('c1', 'Sweep', LATE), pushed('c2', 'Dust', LATE)]);
    await settle([card]);
    expect(line(card)).toBe('Groceries⊙ 2');
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    await settle([card]);
    expect(line(card)).toBe('School⊙ 1');
    expect($(card, '.todo-sb-ahead-lines > [data-shown]')!.getAttribute('aria-label')).toBe(
      'School, 1 overdue',
    );
    // School at 700: in view once the 372 px above the line reach it, and Chores, at 1000, is next.
    scrollTo(card, 327);
    expect(line(card)).toBe('School⊙ 1');
    scrollTo(card, 328);
    expect(line(card)).toBe('Groceries⊙ 2');
    scrollTo(card, 628);
    expect(line(card)).toBeUndefined();
    // At the very end nothing is further down, so nothing covers the way into the To-dos view, though
    // a last list this short starts within the line's own height.
    heights[CHORES] = 20;
    scrollTo(card, 610);
    expect(line(card)).toBe('Groceries⊙ 2');
    scrollTo(card, 620);
    expect(line(card)).toBeUndefined();
  });

  it('grounds only the title rows pass under', async () => {
    const card = await mount(three);
    await choose(card, LIST.anna);
    expect(pinned(card)).toEqual([]);
    scrollTo(card, 1);
    expect(pinned(card)).toEqual([`list:${ERRANDS}`]);
    scrollTo(card, 700);
    expect(pinned(card)).toEqual([]);
    scrollTo(card, 750);
    expect(pinned(card)).toEqual([`list:${SCHOOL}`]);
  });

  it('goes to the list it names, focus on its title', async () => {
    const card = await mount({
      profiles: three.profiles.map((profile) =>
        profile.id === 'anna'
          ? {
              ...profile,
              todo_lists: [ERRANDS, { entity: SCHOOL, hide_when_empty: true }, CHORES],
            }
          : profile,
      ),
    });
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    await choose(card, LIST.anna);
    $(card, '.todo-sb-ahead-lines > [data-shown]')!.click();
    expect($(card, '.todo-sb-scroll')!.scrollTop).toBe(700);
    const title = $(card, `[data-block-key="list:${SCHOOL}"] > .todo-sb-tile`);
    expect(card.shadowRoot!.activeElement).toBe(title);
    // Focus let go of is not taken back as the sidebar draws again.
    title!.blur();
    push(CHORES, [pushed('c9', 'Sweep')]);
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBeNull();
    title!.focus();
    // Its last to-do done elsewhere, the tile goes, and focus stays with the profile shown.
    push(SCHOOL, []);
    await settle([card]);
    expect(tiles(card).map(([key]) => key)).not.toContain(`list:${SCHOOL}`);
    expect((card.shadowRoot!.activeElement as HTMLElement | null)?.dataset.choice).toBe(LIST.anna);
  });

  it('hands focus to that list as its line goes, where its title is in view', async () => {
    const card = await mount(three);
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    await choose(card, LIST.anna);
    $(card, '.todo-sb-ahead-lines > [data-shown]')!.focus();
    scrollTo(card, 400);
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-block-key="list:${SCHOOL}"] > .todo-sb-tile`),
    );
  });

  it('never turns the focused line into another list’s, nor hands focus out of sight', async () => {
    const card = await mount(three);
    const shown = () => $(card, '.todo-sb-ahead-lines > [data-shown]');
    const focused = () => card.shadowRoot!.activeElement as HTMLElement | null;
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    push(CHORES, [pushed('c1', 'Sweep', LATE)]);
    await choose(card, LIST.anna);
    const school = shown()!;
    school.focus();
    // School's done elsewhere: its own line goes, and the next list's, another button, takes focus.
    push(SCHOOL, [pushed('s1', 'Sign the form')]);
    await settle([card]);
    expect(school.isConnected).toBe(false);
    expect(text(shown())).toBe('Groceries⊙ 1');
    expect(focused()).toBe(shown());
    // A nearer list's line takes it over the same way.
    const chores = shown();
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    await settle([card]);
    expect(text(shown())).toBe('School⊙ 1');
    expect(shown()).not.toBe(chores);
    expect(focused()).toBe(shown());
    // None left, and School's title out of view at 700: the avatar shown.
    push(SCHOOL, [pushed('s1', 'Sign the form')]);
    push(CHORES, [pushed('c1', 'Sweep')]);
    await settle([card]);
    expect(shown()).toBeNull();
    expect(focused()?.dataset.choice).toBe(LIST.anna);
    expect($(card, '.todo-sb-scroll')!.scrollTop).toBe(0);
  });

  it('leaves focus on the next line while the title it would go to is behind that line', async () => {
    const card = await mount(three);
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    push(CHORES, [pushed('c1', 'Sweep', LATE)]);
    await choose(card, LIST.anna);
    const focused = () => card.shadowRoot!.activeElement;
    const shown = () => $(card, '.todo-sb-ahead-lines > [data-shown]')!;
    const title = $(card, `[data-block-key="list:${SCHOOL}"] > .todo-sb-tile`);
    /** Focus on School's line, then its title, at 700 and 30 tall, that far above the view's end. */
    const scrolled = (above: number) => {
      scrollTo(card, 0);
      shown().focus();
      expect(text(focused() as HTMLElement)).toBe('School⊙ 1');
      scrollTo(card, 300 + above);
      expect(line(card)).toBe('Groceries⊙ 1');
    };
    // The line takes the view's last 28.
    for (const above of [28, 57]) {
      scrolled(above);
      expect(focused()).toBe(shown());
    }
    scrolled(58);
    expect(focused()).toBe(title);
  });

  it('brings the avatar shown into view as focus comes to it', async () => {
    const restore = layOutRow({ value: 100 });
    try {
      const card = await mount(three);
      push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
      await choose(card, LIST.anna);
      const row = $(card, '.todo-sb-switcher')!;
      $(card, '.todo-sb-ahead-lines > [data-shown]')!.focus();
      const away = () => {
        row.scrollLeft = 120;
        row.dispatchEvent(new Event('scroll'));
      };
      const avatar = $(card, `[data-choice="${LIST.anna}"]`)!;
      away();
      expect(avatar.getBoundingClientRect().left).toBeLessThan(0);
      push(SCHOOL, [pushed('s1', 'Sign the form')]);
      await settle([card]);
      expect(card.shadowRoot!.activeElement).toBe(avatar);
      expect(avatar.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
      expect(avatar.getBoundingClientRect().right).toBeLessThanOrEqual(100);
    } finally {
      restore();
    }
  });

  it('keeps its lines out of what scrolls, where focus on one would scroll the rows', async () => {
    const card = await mount(three);
    push(SCHOOL, [pushed('s1', 'Sign the form', LATE)]);
    await choose(card, LIST.anna);
    expect($(card, '.todo-sb-scroll [data-ahead]')).toBeNull();
    // Before the rows for a keyboard and a screen reader; their ground is the last of what scrolls.
    const lines = $(card, '.todo-sb-ahead-lines')!;
    expect(lines.nextElementSibling).toBe($(card, '.todo-sb-scroll'));
    expect($(card, '.todo-sb-scroll')!.lastElementChild!.className).toBe('todo-sb-ahead');
  });

  it('draws no line for a list shown alone, however much of it is overdue', async () => {
    const card = await mount();
    push(GROCERIES, [pushed('g1', 'Milk', LATE)]);
    await choose(card, LIST.groceries);
    expect($(card, '.todo-sb-ahead, .todo-sb-ahead-lines')).toBeNull();
  });
});

describe('what the device keeps of it', () => {
  it('remembers the list for the next card, and Reset brings back All', async () => {
    let card = await mount();
    const lit = () => !$(card, '.reset-button')!.classList.contains('unavailable');
    expect(lit()).toBe(false);
    await choose(card, LIST.anna);
    expect(stored()?.sidebarList).toBe(LIST.anna);
    expect(lit()).toBe(true);
    card.remove();

    card = await mount();
    expect(pressed(card)).toEqual([LIST.anna]);
    await press(card, '.reset-button');
    expect(pressed(card)).toEqual(['all']);
    expect(stored()).toBeUndefined();
  });

  it('keeps a list chosen while Today has nothing to offer once it does again', async () => {
    // Groceries and Garden keep no dates.
    const card = await mount(
      {},
      { sidebar_list_switcher: true, sidebar_mode: 'today' },
      { [GROCERIES]: { supported_features: 15 }, [GARDEN]: { supported_features: 15 } },
    );
    expect(place(card)).toBe('today');
    const states = card.hass!.states;
    const dated = [ERRANDS, SCHOOL];
    const gone = dated.map((id) => [id, { ...states[id], state: 'unavailable' }]);
    card.hass = { ...card.hass!, states: { ...states, ...Object.fromEntries(gone) } };
    await settle([card]);
    // No dated list is left, so the sidebar draws Lists in Today's place.
    expect($(card, '.todo-sb-segment')).toBeNull();
    await choose(card, LIST.garden);
    card.hass = { ...card.hass!, states };
    await settle([card]);
    for (const id of dated) push(id, ITEMS[id]);
    await settle([card]);
    expect($(card, '.todo-sb-segment[data-mode="today"]')).not.toBeNull();
    expect(place(card)).toBe(LIST.garden);
  });

  it('can be reset from a sidebar that starts on Today', async () => {
    const card = await mount({}, { sidebar_list_switcher: true, sidebar_mode: 'today' });
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    await choose(card, LIST.anna);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(false);
    await press(card, '.reset-button');
    expect(stored()?.sidebarList).toBeUndefined();
    // Once its check mark has gone.
    await vi.advanceTimersByTimeAsync(5000);
    await settle([card]);
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(true);
  });

  it('forgets it with All, rather than storing All', async () => {
    const card = await mount();
    await choose(card, LIST.anna);
    await choose(card, 'all');
    expect(stored()?.sidebarList).toBeUndefined();
  });

  it('takes a list the filter hides off the row, showing the rest until it is back', async () => {
    const card = await mount();
    await choose(card, LIST.garden);
    await press(card, `.legend-menu-row[data-calendar="${GARDEN}"]`);
    expect(offered(card)).toEqual(['all', LIST.groceries, LIST.anna]);
    expect(pressed(card)).toEqual(['all']);
    await press(card, `.legend-menu-row[data-calendar="${GARDEN}"]`);
    expect(pressed(card)).toEqual([LIST.garden]);
  });
});

describe('a search result', () => {
  const SEARCH = {
    toolbar: { show: true, search: true, view_switcher_layouts: ['list', 'month'] },
  };

  /** Finds Garden's to-do and picks it. */
  async function pickSeeds(card: Card): Promise<void> {
    const asked: SearchPanelParams[] = [];
    card.addEventListener('show-dialog', (ev) => {
      const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
      if (dialogTag === SEARCH_PANEL_TAG) asked.push(dialogParams);
    });
    await press(card, '.search-button');
    const { source } = asked[0];
    const gone = source.attach({ changed: () => {}, close: () => {} });
    source.pick(source.find('seeds').groups[0].hits[0].row.id);
    gone();
    for (let frame = 0; frame < 4; frame += 1) {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
      await settle([card]);
    }
  }

  it('ends with its configuration for good, though one without the row comes between', async () => {
    const card = await mount(SEARCH);
    await choose(card, LIST.groceries);
    await pickSeeds(card);
    expect(pressed(card)).toEqual([LIST.garden]);
    card.setConfig({ ...written, todos: { sidebar: 'open' } });
    await settle([card]);
    expect($(card, '.todo-sb-switcher')).toBeNull();
    card.setConfig(structuredClone(written));
    await settle([card]);
    // The choice this device keeps for that configuration, not what the search showed over it.
    expect(pressed(card)).toEqual([LIST.groceries]);
  });

  it('keeps its list as an equal configuration is set again, read afresh or not', async () => {
    // A profile that holds nothing has the card read the device's choices once more.
    const card = await mount({
      ...SEARCH,
      profiles: [...PROFILES, { id: 'guest', name: 'Guest' }],
    });
    await choose(card, LIST.groceries);
    await pickSeeds(card);
    expect(pressed(card)).toEqual([LIST.garden]);
    card.setConfig(structuredClone(written));
    await settle([card]);
    expect(pressed(card)).toEqual([LIST.garden]);
    expect(stored()?.sidebarList).toBe(LIST.groceries);
  });

  it('shows its own list in place of another shown alone, without changing what is kept', async () => {
    const card = await mount(SEARCH);
    await choose(card, LIST.groceries);
    await pickSeeds(card);
    expect(pressed(card)).toEqual([LIST.garden]);
    expect(stored()?.sidebarList).toBe(LIST.groceries);
    // A new configuration starts over, as it does for a list chosen by its avatar.
    card.setConfig({ ...written, title: 'Family' });
    await settle([card]);
    expect(pressed(card)).toEqual(['all']);
  });
});

describe('a swipe with the List Switcher', () => {
  it('moves one step along Today, All and each list, and stops at both ends', async () => {
    const card = await mount();
    const line = ['today', 'all', LIST.groceries, LIST.anna, LIST.garden];
    await back(card);
    expect(place(card)).toBe('today');
    await back(card);
    expect(place(card)).toBe('today');
    for (const step of line.slice(1)) {
      await next(card);
      expect(place(card)).toBe(step);
    }
    await next(card);
    expect(place(card)).toBe(LIST.garden);
    expect(stored()?.sidebarList).toBe(LIST.garden);
    for (const step of line.slice(0, -1).reverse()) {
      await back(card);
      expect(place(card)).toBe(step);
    }
  });

  it('reaches All from Today whatever list was last shown, where Lists brings that one back', async () => {
    const card = await mount();
    await choose(card, LIST.anna);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(place(card)).toBe(LIST.anna);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await next(card);
    expect(place(card)).toBe('all');
  });

  it('opens a list at its top, and one stepped back to at once where it was left', async () => {
    const card = await mount();
    const scroll = $(card, '.todo-sb-scroll')!;
    await choose(card, LIST.groceries);
    scroll.scrollTop = 240;
    scroll.dispatchEvent(new Event('scroll'));
    await next(card);
    expect(scroll.scrollTop).toBe(0);
    await back(card);
    expect(scroll.scrollTop).toBe(240);
    await next(card);
    await next(card);
    await choose(card, LIST.groceries);
    expect(scroll.scrollTop).toBe(0);
  });

  it('opens again where it was closed, which a Reset doesn’t bring back, nor another list', async () => {
    const card = await mount();
    const top = () => $(card, '.todo-sb-scroll')!.scrollTop;
    const scrollTo = (px: number) => {
      $(card, '.todo-sb-scroll')!.scrollTop = px;
      $(card, '.todo-sb-scroll')!.dispatchEvent(new Event('scroll'));
    };
    const reopen = async () => {
      await press(card, '.todos-button');
      expect($(card, '.todo-sidebar')).toBeNull();
      await press(card, '.todos-button');
    };
    await choose(card, LIST.groceries);
    scrollTo(240);
    await reopen();
    expect([place(card), top()]).toEqual([LIST.groceries, 240]);
    // And a second time, though nobody has scrolled since.
    await reopen();
    expect(top()).toBe(240);
    await choose(card, LIST.anna);
    expect(top()).toBe(0);
    await reopen();
    expect([place(card), top()]).toEqual([LIST.anna, 0]);
    await choose(card, 'all');
    scrollTo(240);
    await reopen();
    await choose(card, LIST.anna);
    await press(card, '.reset-button');
    expect([place(card), top()]).toEqual(['all', 0]);
  });

  it('opens at its top where a Reset came while it was closed', async () => {
    const card = await mount();
    const scroll = () => $(card, '.todo-sb-scroll')!;
    scroll().scrollTop = 240;
    scroll().dispatchEvent(new Event('scroll'));
    await press(card, '.todos-button');
    expect($(card, '.todo-sidebar')).toBeNull();
    await press(card, '.reset-button');
    if (!$(card, '.todo-sidebar')) await press(card, '.todos-button');
    expect([place(card), scroll().scrollTop]).toEqual(['all', 0]);
  });

  it('mirrors on a right-to-left dashboard', async () => {
    const card = await mount();
    $(card, '.todo-sb')!.style.direction = 'rtl';
    await swipe(card, 70);
    expect(place(card)).toBe(LIST.groceries);
    await swipe(card, -70);
    await swipe(card, -70);
    expect(place(card)).toBe('today');
  });

  it('leaves a scroll, a short swipe and one that starts on the avatars alone', async () => {
    const card = await mount();
    await swipe(card, -60, 90);
    await swipe(card, -40);
    await swipe(card, -70, 4, '.todo-sb-switcher');
    expect(place(card)).toBe('all');
  });

  it('steps along the lists on a card without Today', async () => {
    const card = await mount(
      {
        profiles: PROFILES.map((profile) =>
          profile.id === 'anna' ? { ...profile, todo_lists: [] } : profile,
        ),
      },
      undefined,
      {
        [GROCERIES]: { supported_features: 15 },
        [GARDEN]: { supported_features: 15 },
      },
    );
    expect($(card, '.todo-sb-segment')).toBeNull();
    await back(card);
    expect(pressed(card)).toEqual(['all']);
    await next(card);
    expect(pressed(card)).toEqual([LIST.groceries]);
  });
});
