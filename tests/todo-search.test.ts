/**
 * To-dos in the card's search (backlog item 530), on the real card with the real `todos.js`
 * behind its loader: what the panel finds of the to-dos beside the events in a calendar layout,
 * and alone in the To-dos view and on a to-do-only card; which lists and which checked to-dos it
 * searches; what a pick opens; and how a change to the to-dos reaches an open panel. Only Home
 * Assistant and its dialog manager are fakes; every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Chores keeps dates, times and notes; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '2', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

const CHORE_ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-18' }),
  pushed('b1', 'Buy a watering can', { due: '2026-11-24', description: 'green, for the balcony' }),
  pushed('c1', 'Clean the watering can', { status: 'completed', due: '2026-11-10' }),
];
const SHOPPING_ITEMS = [
  pushed('m1', 'Milk'),
  pushed('e1', 'Eggs', { description: 'watercress too' }),
];

/** Anna's one event the searches below share a word with. */
const EVENTS = [
  {
    summary: 'Water polo',
    start: { dateTime: '2026-11-21T16:00:00Z' },
    end: { dateTime: '2026-11-21T17:00:00Z' },
    uid: 'polo',
  },
];

/** Home Assistant with two lists and one calendar, which records every event fetch. */
function home() {
  const fake = fakeTodoHass({ lists: LISTS });
  const fetched: string[] = [];
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    localize: (key: string) => (key === 'ui.common.search' ? 'Search' : ''),
    callApi: (_method: string, path: string) => {
      fetched.push(path);
      return Promise.resolve(path.startsWith(`calendars/${ANNA}`) ? EVENTS : []);
    },
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass, fetched };
}

type Home = ReturnType<typeof home>;

const LIST_CARD = {
  entities: [ANNA],
  todo_lists: [CHORES, SHOPPING],
  view: 'month',
  toolbar: { show: true, search: true },
};

let recorder: Recorder;
/** Each dialog a card asked Home Assistant to show. */
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card at a width, measured, `todos.js` in, both lists delivered. */
async function mount(config: Record<string, unknown>, at: Home, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, CHORE_ITEMS);
  at.fake.push(SHOPPING, SHOPPING_ITEMS);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);

async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** The search panel the card asked for last, as its source answers and is told. */
interface Opened {
  params: SearchPanelParams;
  changed: ReturnType<typeof vi.fn>;
  gone: () => void;
}

/** Presses the magnifier and attaches to the panel it asks for, as the panel does. */
async function openSearch(card: Card): Promise<Opened> {
  await press(card, '.search-button');
  const request = requests.filter((each) => each.dialogTag === SEARCH_PANEL_TAG).pop();
  expect(request).toBeDefined();
  const params = request!.dialogParams as SearchPanelParams;
  const changed = vi.fn();
  const gone = params.source.attach({ changed, close: () => {} });
  return { params, changed, gone };
}

/** What a term finds, as `[group, [title, detail]…]`. */
function found(opened: Opened, term: string) {
  return opened.params.source
    .find(term)
    .groups.map((group) => [
      group.label,
      group.hits.map(({ row }) => [
        row.title,
        row.todo ? `${row.dayText}|${row.location}` : 'event',
      ]),
    ]);
}

/** Lets the panel's close and the card's two frames after it pass. */
async function afterClose(card: Card): Promise<void> {
  for (let frame = 0; frame < 4; frame += 1) {
    vi.advanceTimersToNextFrame();
    vi.advanceTimersByTime(1);
    await settle([card]);
  }
}

describe('to-dos in a calendar layout’s search', () => {
  it('finds to-dos by title and notes beside the events: dated by month, undated, then checked', async () => {
    const card = await mount(LIST_CARD, home());
    const opened = await openSearch(card);
    await settle([card]);

    expect(found(opened, 'wat')).toEqual([
      [
        'November 2026',
        [
          ['Water the plants', 'Overdue, Wed 18|Chores'],
          ['Water polo', 'event'],
          ['Buy a watering can', 'Tue|Chores'],
        ],
      ],
      ['No date', [['Eggs', '|Shopping']]],
      ['Completed', [['Clean the watering can', 'Nov 10|Chores']]],
    ]);
    // Notes are found, not marked; a list's name is drawn and never searched.
    const eggs = opened.params.source.find('watercress').groups.flatMap((group) => group.hits)[0];
    expect([eggs.row.title, eggs.title]).toEqual(['Eggs', undefined]);
    expect(opened.params.source.find('shopping').total).toBe(0);
  });

  it('leaves out a list the filter hides, which hides it from the calendar view', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, toolbar: { ...LIST_CARD.toolbar, legend: 'chips' } },
      at,
      1400,
    );
    await press(card, `.legend-chip[data-calendar="${SHOPPING}"]`);
    const opened = await openSearch(card);

    expect(opened.params.source.find('milk').total).toBe(0);
    expect(opened.params.source.find('water').total).toBe(4);
  });

  it('finds no checked to-do on a card that shows them nowhere', async () => {
    const card = await mount(
      {
        ...LIST_CARD,
        todos: { show_completed: false },
        toolbar: { ...LIST_CARD.toolbar, view_switcher_layouts: ['list', 'month'] },
      },
      home(),
    );
    const opened = await openSearch(card);

    expect(found(opened, 'clean')).toEqual([]);
  });

  it('opens a picked to-do’s details beside the magnifier once the panel has gone, paging nothing', async () => {
    const card = await mount(LIST_CARD, home());
    const heading = $(card, '.toolbar-heading')?.textContent;
    const opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;

    opened.params.source.pick(milk.id);
    await settle([card]);
    expect(requests[requests.length - 1]?.dialogTag).toBe(SEARCH_PANEL_TAG);
    opened.gone();
    await afterClose(card);

    const popover = requests[requests.length - 1];
    expect(popover.dialogTag).toBe(EVENT_POPOVER_TAG);
    const params = popover.dialogParams as { todo?: unknown; anchor?: unknown };
    expect(params.todo).toBeDefined();
    expect(params.anchor).toBeDefined();
    expect($(card, '.toolbar-heading')?.textContent).toBe(heading);
  });

  it('opens a picked to-do’s details above the panel, beside its result, the panel staying (604)', async () => {
    const card = await mount(LIST_CARD, home());
    const heading = $(card, '.toolbar-heading')?.textContent;
    const opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;
    const polo = opened.params.source.find('polo').groups[0].hits[0].row;
    // A to-do's details open above it; an event's pick pages the card, which closes it first.
    expect(opened.params.source.stacks?.(milk.id)).toBe(true);
    expect(opened.params.source.stacks?.(polo.id)).toBe(false);

    const result = document.createElement('div');
    result.getBoundingClientRect = () => new DOMRect(600, 200, 300, 40);
    document.body.appendChild(result);
    opened.params.source.pick(milk.id, result);
    await settle([card]);

    const popover = requests[requests.length - 1];
    expect(popover.dialogTag).toBe(EVENT_POPOVER_TAG);
    const params = popover.dialogParams as { todo?: unknown; anchor?: { rect?: unknown } };
    expect(params.todo).toBeDefined();
    expect(params.anchor?.rect).toEqual({ left: 600, top: 200, right: 900, bottom: 240 });
    expect($(card, '.toolbar-heading')?.textContent).toBe(heading);
    result.remove();
  });

  it('writes a to-do’s time as the layout searched writes it, after a switch in the same minute (backlog item 594)', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        toolbar: { ...LIST_CARD.toolbar, view_switcher_layouts: ['month', 'list'] },
        month: { time_two_digit_hours: true },
      },
      at,
    );
    at.fake.push(CHORES, [
      ...CHORE_ITEMS,
      pushed('t1', 'Bins in', { due: '2026-11-21T08:05:00Z' }),
    ]);
    await settle([card]);
    const month = await openSearch(card);
    expect(found(month, 'bins')).toEqual([
      ['November 2026', [['Bins in', 'Tomorrow, 08:05|Chores']]],
    ]);
    month.gone();
    await afterClose(card);

    // List writes hours as it writes its events': with one digit. The lists and the minute are
    // the same, so only the clock tells the two answers apart.
    await press(card, '[data-view="list"]');
    const list = await openSearch(card);
    expect(found(list, 'bins')).toEqual([
      ['November 2026', [['Bins in', 'Tomorrow, 8:05|Chores']]],
    ]);
  });

  it('tells an open panel when the to-dos change, and not when the card only draws again', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const opened = await openSearch(card);
    opened.params.source.find('m');
    opened.changed.mockClear();

    // The same items again: the lists change, what the search finds does not.
    at.fake.push(
      SHOPPING,
      SHOPPING_ITEMS.map((item) => ({ ...item })),
    );
    vi.advanceTimersByTime(61_000);
    await settle([card]);
    expect(opened.changed).not.toHaveBeenCalled();

    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('t1', 'Mustard')]);
    await settle([card]);
    expect(opened.changed).toHaveBeenCalled();
    expect(found(opened, 'mustard')).toEqual([['No date', [['Mustard', '|Shopping']]]]);
  });
});

describe('what a pick and the card do around an open search', () => {
  it('opens nothing where a to-do without a uid went and the next one took its place', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(SHOPPING, [pushed(null, 'Milk'), pushed(null, 'Eggs')]);
    await settle([card]);
    const opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;
    opened.params.source.pick(milk.id);
    at.fake.push(SHOPPING, [pushed(null, 'Eggs')]);
    opened.gone();
    await afterClose(card);

    expect(requests[requests.length - 1].dialogTag).toBe(SEARCH_PANEL_TAG);
    expect($(card, '.todo-status')?.textContent?.trim()).toBe('This to-do is no longer available.');
  });

  it('lets go of an earlier pick’s ring waiting for its page when a to-do is picked', async () => {
    const card = await mount(LIST_CARD, home());
    const state = card as unknown as { _searchRing: unknown };
    let opened = await openSearch(card);
    const polo = opened.params.source.find('polo').groups[0].hits[0].row;
    opened.params.source.pick(polo.id);
    opened.gone();
    expect(state._searchRing).not.toBeNull();

    opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;
    opened.params.source.pick(milk.id);
    expect(state._searchRing).toBeNull();
  });

  it('closes the panel when the card switches between the calendar and the To-dos view', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '.search-button');
    const params = requests.filter((each) => each.dialogTag === SEARCH_PANEL_TAG).pop()!
      .dialogParams as SearchPanelParams;
    const close = vi.fn();
    params.source.attach({ changed: () => {}, close });
    await settle([card]);
    expect(close).not.toHaveBeenCalled();

    await press(card, '[data-view="todos"]');
    expect(close).toHaveBeenCalled();
  });

  it('says a picked to-do is gone, and opens nothing, where it went while the panel closed', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;
    opened.params.source.pick(milk.id);
    at.fake.push(SHOPPING, [SHOPPING_ITEMS[1]]);
    opened.gone();
    await afterClose(card);

    expect(requests[requests.length - 1].dialogTag).toBe(SEARCH_PANEL_TAG);
    expect($(card, '.todo-status')?.textContent?.trim()).toBe('This to-do is no longer available.');
  });

  it('opens nothing where a to-do without a uid went and one of the same title took its place', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const oat = pushed(null, 'Buy milk', { description: 'oat' });
    const cow = pushed(null, 'Buy milk', { description: 'cow' });
    at.fake.push(SHOPPING, [oat, cow]);
    await settle([card]);
    const opened = await openSearch(card);
    const picked = opened.params.source.find('oat').groups[0].hits[0].row;
    opened.params.source.pick(picked.id);
    at.fake.push(SHOPPING, [cow]);
    opened.gone();
    await afterClose(card);

    expect(requests[requests.length - 1].dialogTag).toBe(SEARCH_PANEL_TAG);
    expect($(card, '.todo-status')?.textContent?.trim()).toBe('This to-do is no longer available.');
  });

  it('still opens a to-do without a uid that nothing moved', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(SHOPPING, [pushed(null, 'Buy milk', { description: 'oat' })]);
    await settle([card]);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('milk').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    expect(requests[requests.length - 1].dialogTag).toBe(EVENT_POPOVER_TAG);
  });

  it('lists checked to-dos by when they were completed, those without a time after, by list order', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [
      pushed('n1', 'Wash the car', { status: 'completed', due: '2027-05-01' }),
      pushed('n2', 'Wax the floor', { status: 'completed', completed: '2026-11-19T08:00:00Z' }),
      pushed('n3', 'Wipe the oven', { status: 'completed', completed: '2026-11-20T08:00:00Z' }),
      pushed('n4', 'Weed the beds', { status: 'completed' }),
    ]);
    await settle([card]);
    const opened = await openSearch(card);

    expect(found(opened, 'w').find(([label]) => label === 'Completed')).toEqual([
      'Completed',
      [
        ['Wipe the oven', '|Chores'],
        ['Wax the floor', '|Chores'],
        ['Wash the car', 'May 1, 2027|Chores'],
        ['Weed the beds', '|Chores'],
      ],
    ]);
  });

  it('tells an open panel of a list renamed in Home Assistant', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const opened = await openSearch(card);
    opened.params.source.find('milk');
    opened.changed.mockClear();

    const shopping = at.hass.states[SHOPPING];
    card.hass = {
      ...at.hass,
      states: {
        ...at.hass.states,
        [SHOPPING]: {
          ...shopping,
          attributes: { ...shopping.attributes, friendly_name: 'Groceries' },
        },
      },
    } as Types.Hass;
    await settle([card]);

    expect(opened.changed).toHaveBeenCalled();
    expect(found(opened, 'milk')).toEqual([['No date', [['Milk', '|Groceries']]]]);
  });
});

describe('a card without lists', () => {
  it('never tells its open panel of to-dos it does not have', async () => {
    const card = await mount({ entities: [ANNA], toolbar: { show: true, search: true } }, home());
    const opened = await openSearch(card);
    opened.params.source.find('polo');
    opened.changed.mockClear();

    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([card]);

    expect(opened.changed).not.toHaveBeenCalled();
  });
});

describe('search in the To-dos view', () => {
  it('draws the magnifier rather than an empty slot, and finds the to-dos alone, on every list', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, toolbar: { ...LIST_CARD.toolbar, legend: 'chips' } },
      at,
      1400,
    );
    await press(card, `.legend-chip[data-calendar="${SHOPPING}"]`);
    await press(card, '[data-view="todos"]');

    expect($(card, '.toolbar-end > .todos-slot')).toBeNull();
    const fetchedBefore = at.fetched.length;
    const opened = await openSearch(card);
    await settle([card]);

    expect(found(opened, 'wat')).toEqual([
      [
        'November 2026',
        [
          ['Water the plants', 'Overdue, Wed 18|Chores'],
          ['Buy a watering can', 'Tue|Chores'],
        ],
      ],
      ['No date', [['Eggs', '|Shopping']]],
      ['Completed', [['Clean the watering can', 'Nov 10|Chores']]],
    ]);
    expect(opened.params.source.find('milk').total).toBe(1);
    // No year of events is loaded for it.
    expect(at.fetched.slice(fetchedBefore)).toEqual([]);
    expect(opened.params.source.failed).toEqual([]);
  });

  it('is drawn on a to-do-only card, which pages nothing', async () => {
    const at = home();
    const card = await mount(
      { entities: [], todo_lists: [CHORES, SHOPPING], toolbar: { show: true, search: true } },
      at,
    );

    expect($(card, '.search-button')).not.toBeNull();
    const opened = await openSearch(card);
    expect(found(opened, 'eggs')).toEqual([['No date', [['Eggs', '|Shopping']]]]);
  });

  it('is drawn on a to-do-only card whatever its date navigation says, which it never draws', async () => {
    // A to-do-only card draws no date navigation and its search pages nothing, so `navigation`
    // does not take the magnifier away there (backlog item 608), as the editor offers Search alone.
    const toolbar = { show: true, search: true, navigation: false };
    const alone = await mount({ entities: [], todo_lists: [CHORES, SHOPPING], toolbar }, home());
    expect($(alone, '.search-button')).not.toBeNull();
    document.body.replaceChildren();
    // The control: on a card with a calendar it still needs the date navigation, to page to a pick.
    const beside = await mount({ ...LIST_CARD, toolbar }, home());
    expect($(beside, '.search-button')).toBeNull();
  });
});
