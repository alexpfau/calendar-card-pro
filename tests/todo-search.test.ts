/**
 * To-dos in the card's search (backlog item 530), on the real card with the real `todos.js`
 * behind its loader: what the panel finds of the to-dos beside the events in a calendar layout,
 * and alone in the To-dos view and on a to-do-only card; which lists and which checked to-dos it
 * searches; what a pick opens; and how a change to the to-dos reaches an open panel. Only Home
 * Assistant and its dialog manager are fakes; every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { layOutGrid } from './helpers/grid-geometry';
import { layOutMonthList } from './helpers/month-geometry';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import { TODO_STRINGS } from '../src/todos/strings';
import { todoStyles } from '../src/todos/styles';
import { TODO_LANGUAGE_STRINGS } from '../src/translations/todos/registry';
import * as EventUtils from '../src/utils/events';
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
  requestUpdate(): void;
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

/** Shows the Day Panel the card asked for last for a search's pick, as Home Assistant does. */
async function showPanel(card: Card, at: Home) {
  const request = requests.filter((each) => each.dialogTag === DAY_PANEL_TAG).pop();
  expect(request).toBeDefined();
  expect((request!.dialogParams as { focusRinged?: boolean }).focusRinged).toBe(true);
  const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
    showDialog(params: unknown): void;
    hass: unknown;
  };
  panel.hass = at.hass;
  panel.showDialog(request!.dialogParams);
  document.body.appendChild(panel);
  await settle([card]);
  for (let frame = 0; frame < 4; frame += 1) {
    vi.advanceTimersToNextFrame();
    await settle([card]);
  }
  return panel;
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

  it('searches a to-do’s notes without its notes line where the card reads it (backlog item 817)', async () => {
    const line = 'CCP-META/1: assignee=person.ben; priority=high';
    const total = async (config: Record<string, unknown>, term: string) => {
      const at = home();
      const card = await mount(config, at);
      at.fake.push(CHORES, [
        ...CHORE_ITEMS,
        pushed('t1', 'Take out recycling', { description: `Blue bin\n${line}` }),
      ]);
      await settle([card]);
      const opened = await openSearch(card);
      await settle([card]);
      const found = opened.params.source.find(term).total;
      opened.gone();
      document.body.replaceChildren();
      return found;
    };
    const reads = { ...LIST_CARD, todos: { priority: true } };
    expect(await total(reads, 'blue bin')).toBe(1);
    expect(await total(reads, 'ccp-meta')).toBe(0);
    expect(await total(reads, 'person.ben')).toBe(0);
    // With both switches off it is still read and hidden, so never searched (DESIGN §3). Every
    // profile takes assignments, so a card of several lists says so (backlog item 821).
    const off = { ...LIST_CARD, todos: { assignees: false, priority: false } };
    expect(await total(off, 'ccp-meta')).toBe(0);
    expect(await total(off, 'blue bin')).toBe(1);
  });

  it('names a passed time without giving the result overdue status', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(CHORES, [
      ...CHORE_ITEMS,
      pushed('t9', 'Take out the bins', { due: '2026-11-20T09:00:00Z' }),
    ]);
    await settle([card]);
    const opened = await openSearch(card);
    expect(found(opened, 'bins')).toEqual([
      ['November 2026', [['Take out the bins', '9:00 has passed|Chores']]],
    ]);
    const hit = opened.params.source.find('bins').groups[0].hits[0];
    expect(hit.row.todo?.overdue).toBe(false);
  });

  it('reads its words afresh once the language’s to-do strings arrive, not as it read them before', async () => {
    // A card that drew before its language file came in reads its to-dos in English until then.
    delete TODO_STRINGS.de;
    try {
      const card = await mount({ ...LIST_CARD, language: 'de' }, home());
      const opened = await openSearch(card);
      const completed = () => found(opened, 'clean').map(([label]) => label);
      expect(completed()).toEqual(['Completed']);

      TODO_STRINGS.de = TODO_LANGUAGE_STRINGS.de;
      expect(completed()).toEqual([TODO_LANGUAGE_STRINGS.de.completed]);
    } finally {
      TODO_STRINGS.de = TODO_LANGUAGE_STRINGS.de;
    }
  });

  it('leaves out a list the filter hides, which hides it from the calendar view', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, toolbar: { ...LIST_CARD.toolbar, legend: 'chips' } },
      at,
      1400,
    );
    await press(card, '.legend-chip[data-calendar="profile:shopping"]');
    const opened = await openSearch(card);

    expect(opened.params.source.find('milk').total).toBe(0);
    expect(opened.params.source.find('water').total).toBe(4);
  });

  it('leaves out a list hidden with the lane Others, as its events are, until lanes are off', async () => {
    const at = home();
    const card = await mount(
      {
        config_version: 8,
        view: 'time_grid',
        lanes: true,
        profiles: [
          { name: 'Anna', calendars: [ANNA] },
          { name: 'Chores', todo_lists: [CHORES] },
          { name: 'Shopping', lane: 'others', todo_lists: [SHOPPING] },
        ],
        toolbar: LIST_CARD.toolbar,
      },
      at,
    );
    const milk = async () => (await openSearch(card)).params.source.find('milk').total;
    const some = await milk();
    expect(some).toBeGreaterThan(0);
    await press(card, '.mode-button[aria-haspopup]');
    await press(card, '.lanes-choice');
    await press(card, '.lane-check:last-of-type');
    expect(await milk()).toBe(0);
    await press(card, '.mode-switch');
    expect(await milk()).toBe(some);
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

  it('opens its To-dos view list and focuses the picked row once search is gone', async () => {
    const card = await mount(LIST_CARD, home());
    const opened = await openSearch(card);
    const milk = opened.params.source.find('milk').groups[0].hits[0].row;

    opened.params.source.pick(milk.id);
    await settle([card]);
    expect($(card, '.todo-view-surface')).toBeNull();
    opened.gone();
    await afterClose(card);

    expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
    const ring = $(card, '.todo-view-surface .todo-search-ring');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Milk');
    expect(card.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    expect($(card, '.todo-pane-title')?.textContent).toContain('Shopping');
  });

  it('unfolds a completed list and reveals a result beyond its first page', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(
      SHOPPING,
      Array.from({ length: 32 }, (_, index) =>
        pushed(`w${index}`, `Washed cup ${index}`, { status: 'completed' }),
      ),
    );
    await settle([card]);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('cup 31').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    expect($(card, '.todo-fold')?.getAttribute('aria-expanded')).toBe('true');
    const ring = $(card, '.todo-view-surface .todo-search-ring');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Washed cup 31');
    expect(card.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
  });

  it.each(['the ring ends', 'another search opens'])(
    'reveals the completed sidebar row only until %s',
    async (finish) => {
      const at = home();
      const card = await mount(
        {
          ...LIST_CARD,
          toolbar: { ...LIST_CARD.toolbar, view_switcher_layouts: ['list', 'month'] },
          todos: { sidebar: 'closed', sidebar_mode: 'today', show_completed: true },
        },
        at,
      );
      at.fake.push(CHORES, [CHORE_ITEMS[2]]);
      await settle([card]);
      expect($(card, '.todo-sb')).toBeNull();
      const opened = await openSearch(card);
      opened.params.source.pick(opened.params.source.find('clean').groups[0].hits[0].row.id);
      // The newly opened sidebar has rows but the browser won't focus them until it measures.
      const nativeFocus = HTMLElement.prototype.focus;
      const blocked = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
        this: HTMLElement,
        options?: FocusOptions,
      ) {
        if (!this.matches('.todo-sb .todo-body')) nativeFocus.call(this, options);
      });
      try {
        opened.gone();
        await afterClose(card);
        expect($(card, '.todo-sb .todo-search-ring')).toBeNull();
      } finally {
        blocked.mockRestore();
      }
      card.requestUpdate();
      await settle([card]);

      expect($(card, '.todo-view-surface')).toBeNull();
      expect($(card, '.todo-sb [data-mode="lists"]')?.getAttribute('aria-pressed')).toBe('true');
      const ring = $(card, '.todo-sb .todo-search-ring');
      expect(ring?.querySelector('.todo-title')?.textContent).toBe('Clean the watering can');
      expect(card.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
      expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);

      if (finish === 'the ring ends') {
        vi.advanceTimersByTime(Constants.TIMING.SEARCH_RING);
        await settle([card]);
      } else {
        await openSearch(card);
      }
      const block = $(card, `.todo-sb [data-block-key="list:${CHORES}"]`);
      expect(block?.querySelector('.todo-row')).toBeNull();
      expect(block?.querySelector('.todo-sb-status')?.textContent?.trim()).toBe('All done');
      expect(card.shadowRoot?.activeElement).toBe(
        finish === 'the ring ends' ? block?.querySelector('h3') : $(card, '.search-button'),
      );
    },
  );

  it('pages to the calendar row when neither list surface is available', async () => {
    const card = await mount(LIST_CARD, home());
    card.setConfig({
      ...LIST_CARD,
      view: 'list',
      days_to_show: 2,
      toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['list', 'month'] },
      todos: { sidebar: 'closed' },
    });
    await settle([card]);
    expect($(card, '.todo-cal[data-todo-day="2026-11-24"][data-key]')).toBeNull();
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    const ring = $(card, '.todo-cal.todo-search-ring[data-todo-day="2026-11-24"]');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
    expect(card.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
  });

  it('opens the details of a to-do no place on the card shows', async () => {
    const card = await mount(LIST_CARD, home());
    card.setConfig({
      ...LIST_CARD,
      view: 'list',
      toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['list', 'month'] },
      todos: { sidebar: 'closed' },
    });
    await settle([card]);
    const opened = await openSearch(card);
    // Without a date, on a card whose lists have no view and no sidebar of their own.
    const [undated] = opened.params.source
      .find('')
      .groups.concat(opened.params.source.find('e').groups)
      .flatMap((group) => group.hits)
      .filter(({ row }) => row.todo && !row.todo.dated && !row.todo.done);
    expect(undated).toBeDefined();
    opened.params.source.pick(undated.row.id);
    opened.gone();
    await afterClose(card);
    expect(requests.map((request) => request.dialogTag)).toEqual([
      SEARCH_PANEL_TAG,
      'calendar-card-pro-dev-event-popover',
    ]);
    expect($(card, '.day-way-back')).toBeNull();
  });

  it('opens the day of a to-do past the card’s limit, and rings it there', async () => {
    const at = home();
    const day = { start: { date: '2026-11-24' }, end: { date: '2026-11-25' } };
    at.hass.callApi = (() =>
      Promise.resolve([
        { uid: 'f1', summary: 'Fair', ...day },
      ])) as unknown as Types.Hass['callApi'];
    // A calendar of its own: the days another test loaded for the first one hold no fair.
    const ben = 'calendar.ben';
    at.hass.states[ben] = { ...at.hass.states[ANNA], entity_id: ben } as never;
    const card = await mount(LIST_CARD, at);
    card.setConfig({
      ...LIST_CARD,
      entities: [ben],
      view: 'list',
      days_to_show: 2,
      compact_events_to_show: 1,
      toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['list', 'month'] },
      todos: { sidebar: 'closed' },
    });
    await settle([card]);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);
    await settle([card]);
    expect($(card, '.day-way-back')).not.toBeNull();
    const ring = $(card, '.todo-cal.todo-search-ring[data-todo-day="2026-11-24"]');
    expect(ring?.textContent).toContain('Buy a watering can');
  });

  describe('on a day its layout leaves out', () => {
    // A page another test loaded is still held for its calendars.
    beforeEach(() => EventUtils.clearPageStore());

    /** A calendar of its own, whose loads a test holds, and a card on it without a list surface. */
    async function cardWithout(
      over: Record<string, unknown>,
      title: string,
      due: string,
      festivals = 1,
    ) {
      const at = home();
      const ben = 'calendar.ben';
      at.hass.states[ben] = { ...at.hass.states[ANNA], entity_id: ben } as never;
      let held: Promise<void> | undefined;
      at.hass.callApi = (async (_method: string, path: string) => {
        // Another calendar of the card, which answers at once.
        if (path.includes(ANNA)) {
          return [
            {
              uid: 'standup',
              summary: 'Standup',
              start: { dateTime: `${due}T09:00:00Z` },
              end: { dateTime: `${due}T10:00:00Z` },
            },
          ];
        }
        await held;
        return Array.from({ length: festivals }, (_, at) => ({
          uid: `f-${due}-${at}`,
          summary: `Festival ${at + 1}`,
          start: { date: due },
          end: { date: new Date(Date.parse(due) + 86400000).toISOString().slice(0, 10) },
        }));
      }) as unknown as Types.Hass['callApi'];
      const card = await mount(
        {
          ...LIST_CARD,
          entities: [ben],
          toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['list', 'month'] },
          todos: { sidebar: 'closed' },
          ...over,
        },
        at,
      );
      at.fake.push(CHORES, [pushed('w1', title, { due })]);
      await settle([card]);
      const pick = async () => {
        const opened = await openSearch(card);
        opened.params.source.pick(opened.params.source.find(title).groups[0].hits[0].row.id);
        opened.gone();
        await afterClose(card);
        await settle([card]);
      };
      return { at, card, pick, hold: (until: Promise<void>) => (held = until) };
    }

    it('opens a Saturday a working week leaves out', async () => {
      const { card, pick } = await cardWithout(
        { view: 'grid', days_to_show: 5, start_date: 'start_of_week', first_day_of_week: 'monday' },
        'Paint the fence',
        '2026-11-21',
      );
      await pick();
      expect($(card, '.day-way-back')).not.toBeNull();
      const ring = $(card, '.todo-grid-pill.todo-search-ring');
      expect(ring?.textContent).toContain('Paint the fence');
      expect(card.shadowRoot?.activeElement).toBe(ring);
    });

    it('lists it in the Day Panel on a card too low for its day', async () => {
      const { at, card, pick } = await cardWithout(
        { view: 'list', days_to_show: 2, compact_events_to_show: 1, card_height: '140px' },
        'Water the plants',
        '2026-12-08',
      );
      Object.defineProperty($(card, '.content-container')!, 'clientHeight', { value: 90 });
      await pick();
      expect($(card, '.day-way-back')).toBeNull();
      const panel = await showPanel(card, at);
      const ring = panel.shadowRoot?.querySelector('.todo-search-ring');
      expect(ring?.textContent).toContain('Water the plants');
      expect(panel.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    });

    it.each([undefined, '150px'])(
      'waits for the day’s events, which may take its place (%s)',
      async (card_height) => {
        const { at, card, pick, hold } = await cardWithout(
          {
            view: 'grid',
            days_to_show: 5,
            start_date: 'start_of_week',
            first_day_of_week: 'monday',
            time_grid: { allday_band_max_rows: 2 },
            toolbar: {
              ...LIST_CARD.toolbar,
              todos: false,
              view_switcher_layouts: ['grid', 'list'],
            },
            ...(card_height && { card_height }),
          },
          'Paint the fence',
          '2026-11-21',
          2,
        );
        if (card_height) {
          Object.defineProperty($(card, '.content-container')!, 'clientHeight', { value: 90 });
        }
        let answer = () => {};
        hold(new Promise((resolve) => (answer = resolve)));
        await pick();
        expect($(card, '.todo-search-ring')).toBeNull();
        expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
        answer();
        await settle([card]);
        await settle([card]);
        const panel = await showPanel(card, at);
        expect(panel.shadowRoot?.textContent).toContain('Festival');
        const ring = panel.shadowRoot?.querySelector('.todo-search-ring');
        expect(ring?.textContent).toContain('Paint the fence');
      },
    );

    it('is not found on a page some of whose calendars still load', async () => {
      const { at, card, pick, hold } = await cardWithout(
        {
          entities: [ANNA, 'calendar.ben'],
          view: 'grid',
          days_to_show: 2,
          time_grid: { allday_band_max_rows: 2 },
          toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['grid', 'list'] },
        },
        'Paint the fence',
        '2026-11-24',
        2,
      );
      let answer = () => {};
      hold(new Promise((resolve) => (answer = resolve)));
      await pick();
      vi.advanceTimersByTime(1000);
      await settle([card]);
      expect($(card, '.todo-grid-pill')?.textContent).toContain('Paint the fence');
      expect($(card, '.todo-search-ring')).toBeNull();
      answer();
      await settle([card]);
      await settle([card]);
      const panel = await showPanel(card, at);
      expect(panel.shadowRoot?.querySelector('.todo-search-ring')?.textContent).toContain('Paint');
    });

    it('rings one of a list without a lane in the row across them all', async () => {
      const { card, pick } = await cardWithout(
        { view: 'list', days_to_show: 4, lanes: true },
        'Paint the fence',
        '2026-11-21',
      );
      expect($(card, '.lane-day')).not.toBeNull();
      await pick();
      expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
      await settle([card]);
      expect($(card, '.lane-shared .todo-search-ring')?.textContent).toContain('Paint the fence');
    });

    it('waits as long as its page takes to load', async () => {
      const { card, pick, hold } = await cardWithout(
        { view: 'list', days_to_show: 2, compact_events_to_show: 1 },
        'Water the plants',
        '2026-12-08',
      );
      let answer = () => {};
      hold(new Promise((resolve) => (answer = resolve)));
      await pick();
      vi.advanceTimersByTime(5500);
      card.requestUpdate();
      await settle([card]);
      expect($(card, '.day-way-back')).toBeNull();
      answer();
      await settle([card]);
      await settle([card]);
      expect($(card, '.day-way-back')).not.toBeNull();
      expect($(card, '.todo-search-ring')?.textContent).toContain('Water the plants');
    });
  });

  it('rings and focuses a Grid pill when neither list surface is available', async () => {
    const card = await mount(LIST_CARD, home());
    card.setConfig({
      ...LIST_CARD,
      view: 'grid',
      days_to_show: 2,
      toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['grid', 'list'] },
      todos: { sidebar: 'closed' },
    });
    await settle([card]);
    expect($(card, '.todo-cal[data-todo-day="2026-11-24"][data-key]')).toBeNull();
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);
    const pill = $(card, '.todo-grid-pill.todo-search-ring[data-todo-day="2026-11-24"]');
    expect(pill?.querySelector('.todo-grid-title')?.textContent).toBe('Buy a watering can');
    expect(card.shadowRoot?.activeElement).toBe(pill);
  });

  /** A Grid card with neither list surface, on the 24th, its to-dos as given. */
  async function gridCard(
    at: Home,
    chores: unknown[],
    grid: Record<string, unknown> = {},
    from = '2026-11-24',
  ) {
    const card = await mount(
      {
        ...LIST_CARD,
        view: 'grid',
        days_to_show: 2,
        start_date: from,
        time_grid: grid,
        toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['grid', 'list'] },
        todos: { sidebar: 'closed' },
      },
      at,
    );
    at.fake.push(CHORES, chores);
    await settle([card]);
    return card;
  }

  /**
   * Records each element scrolled into view and each dialog asked for, in order, so a test can
   * tell whether the panel's anchor was brought into view before the panel opened beside it.
   */
  function recordOrder(card: Card): Array<Element | string> {
    const order: Array<Element | string> = [];
    const scrolls = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
    ) {
      order.push(this);
    });
    onTestFinished(() => scrolls.mockRestore());
    card.addEventListener('show-dialog', (ev) =>
      order.push((ev as Event & { detail: { dialogTag: string } }).detail.dialogTag),
    );
    return order;
  }

  /** Picks the watering can in search and lets the panel close. */
  async function pickCan(card: Card): Promise<void> {
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);
  }

  it('rings a Grid to-do folded behind its day’s "+N more" in that day’s panel', async () => {
    const at = home();
    // One band row: the first of the 24th's three to-dos takes the pill, and "+N more" the rest.
    const card = await gridCard(
      at,
      [
        pushed('s1', 'Sweep 1', { due: '2026-11-24' }),
        pushed('s2', 'Sweep 2', { due: '2026-11-24' }),
        ...CHORE_ITEMS,
      ],
      { allday_band_max_rows: 2 },
    );
    expect($(card, '.todo-grid-pill[data-key*="b1"]')).toBeNull();
    const more = $(card, '.grid-more');
    expect(more).not.toBeNull();
    const order = recordOrder(card);
    await pickCan(card);
    // A crammed grid may have scrolled it away: in view before the panel opens beside it.
    expect(order.slice(-2)).toEqual([more, DAY_PANEL_TAG]);

    const panel = await showPanel(card, at);
    const ring = panel.shadowRoot?.querySelector('.todo-cell.todo-search-ring');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
    expect(panel.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
  });

  it('rings a Grid to-do a "+N" strip counts in its day’s panel', async () => {
    const unlayOut = layOutGrid();
    try {
      const at = home();
      // Two at one minute, with room for one beside the other: the strip counts the second.
      const card = await gridCard(
        at,
        [
          pushed('t1', 'Feed the cat', { due: '2026-11-24T10:00:00Z' }),
          pushed('b1', 'Buy a watering can', { due: '2026-11-24T10:00:00Z' }),
        ],
        { max_simultaneous_events: 1 },
      );
      await settle([card]);
      expect($(card, '.todo-cal[data-key*="b1"]')).toBeNull();
      const strip = $(card, 'button.grid-event-overflow-label');
      expect(strip).not.toBeNull();
      const order = recordOrder(card);
      await pickCan(card);
      expect(order.slice(-2)).toEqual([strip, DAY_PANEL_TAG]);

      const panel = await showPanel(card, at);
      const ring = panel.shadowRoot?.querySelector('.todo-cell.todo-search-ring');
      expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
      expect(panel.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    } finally {
      unlayOut();
    }
  });

  it('rings an event a "+N" strip counts beside a to-do in its day’s panel', async () => {
    const at = home();
    // With room for one, the strip counts the event that starts later, and the to-do with it.
    EVENTS.push({
      summary: 'Fair',
      start: { dateTime: '2026-11-21T15:45:00Z' },
      end: { dateTime: '2026-11-21T18:00:00Z' },
      uid: 'fair',
    });
    onTestFinished(() => void EVENTS.pop());
    const card = await gridCard(
      at,
      [pushed('t1', 'Pack the towels', { due: '2026-11-21T15:50:00Z' })],
      { max_simultaneous_events: 1 },
      '2026-11-21',
    );
    const strip = $(card, 'button.grid-event-overflow-label');
    expect(strip?.parentElement?.title).toBe('Water polo\nPack the towels');
    const order = recordOrder(card);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('water polo').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);
    expect(order.slice(-2)).toEqual([strip, DAY_PANEL_TAG]);
    const panel = await showPanel(card, at);
    expect(panel.shadowRoot!.querySelector('.search-ring')?.textContent).toContain('Water polo');
  });

  it.each(['a press', 'a key', 'focus moved'])(
    'lets a pick still waiting for its row go after %s, never taking focus back',
    async (input) => {
      const card = await gridCard(home(), CHORE_ITEMS);
      // The pill is drawn but cannot take focus yet, as a row the browser has not measured: the
      // pick waits for a later update.
      const nativeFocus = HTMLElement.prototype.focus;
      const blocked = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
        this: HTMLElement,
        options?: FocusOptions,
      ) {
        if (!this.matches('.todo-grid-pill')) nativeFocus.call(this, options);
      });
      try {
        await pickCan(card);
        expect($(card, '.todo-search-ring')).toBeNull();
      } finally {
        blocked.mockRestore();
      }
      // Meanwhile the user goes on to something else.
      const elsewhere = document.createElement('button');
      document.body.appendChild(elsewhere);
      if (input === 'a press') {
        elsewhere.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      } else if (input === 'a key') {
        elsewhere.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      }
      elsewhere.focus();
      // A later update, such as a push, would have revealed it.
      card.requestUpdate();
      await settle([card]);

      expect($(card, '.todo-grid-pill[data-key*="b1"]')).not.toBeNull();
      expect($(card, '.todo-search-ring')).toBeNull();
      expect(document.activeElement).toBe(elsewhere);
    },
  );

  it.each(['a press', 'a key', 'focus moved'])(
    'lets a pick go after %s while search is still closing',
    async (input) => {
      const card = await gridCard(home(), CHORE_ITEMS);
      const opened = await openSearch(card);
      opened.params.source.pick(
        opened.params.source.find('buy a watering').groups[0].hits[0].row.id,
      );
      opened.gone();
      // Before the two frames the dismissal waits, the user goes on to something else.
      const elsewhere = document.createElement('button');
      document.body.appendChild(elsewhere);
      if (input === 'a press') {
        elsewhere.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      } else if (input === 'a key') {
        elsewhere.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      }
      elsewhere.focus();
      await afterClose(card);

      expect($(card, '.todo-grid-pill[data-key*="b1"]')).not.toBeNull();
      expect($(card, '.todo-search-ring')).toBeNull();
      expect(document.activeElement).toBe(elsewhere);
    },
  );

  it('keeps a pick while Home Assistant gives focus back to the search button', async () => {
    const card = await gridCard(home(), CHORE_ITEMS);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    // Focus elsewhere when the dialog closes, then back on the magnifier, as Home Assistant puts it.
    document.body.focus();
    opened.gone();
    $(card, '.search-button')!.focus();
    await afterClose(card);
    const pill = $(card, '.todo-grid-pill.todo-search-ring');
    expect(pill?.dataset.key).toContain('b1');
    expect(card.shadowRoot?.activeElement).toBe(pill);
  });

  it('still reveals a waiting pick when the user does nothing meanwhile', async () => {
    const card = await gridCard(home(), CHORE_ITEMS);
    const nativeFocus = HTMLElement.prototype.focus;
    const blocked = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
      this: HTMLElement,
      options?: FocusOptions,
    ) {
      if (!this.matches('.todo-grid-pill')) nativeFocus.call(this, options);
    });
    try {
      await pickCan(card);
    } finally {
      blocked.mockRestore();
    }
    card.requestUpdate();
    await settle([card]);
    const pill = $(card, '.todo-grid-pill.todo-search-ring');
    expect(pill?.dataset.key).toContain('b1');
    expect(card.shadowRoot?.activeElement).toBe(pill);
  });

  it('keeps a ringed Grid pill or marker ringed in forced colors, and steady under keyboard focus', () => {
    const sheet = declarations(todoStyles(css).cssText);
    /**
     * The value that wins for a property on an element of these classes, in these states and
     * under these media, among the sheet's rules made of classes and those states alone.
     */
    const winner = (classes: string[], states: string[], media: string[], property: string) => {
      let best: { weight: number; index: number; value: string } | undefined;
      for (const decl of sheet) {
        if (decl.property !== property) continue;
        if (!decl.at.every((at) => media.includes(at))) continue;
        for (const selector of decl.selectors) {
          const parts = selector.match(/[.:][\w-]+/g) ?? [];
          if (parts.join('') !== selector) continue;
          const ok = parts.every((part) =>
            part.startsWith('.') ? classes.includes(part.slice(1)) : states.includes(part),
          );
          if (!ok) continue;
          const weight = parts.length;
          if (
            !best ||
            weight > best.weight ||
            (weight === best.weight && decl.index > best.index)
          ) {
            best = { weight, index: decl.index, value: decl.value };
          }
        }
      }
      return best?.value;
    };
    const forced = ['@media (forced-colors: active)'];
    for (const kind of ['todo-grid-pill', 'todo-grid-marker']) {
      const ringed = [kind, 'todo-cal', 'todo-search-ring'];
      expect(winner(ringed, [], forced, 'outline')).toBe('2px solid Highlight');
      expect(winner(ringed, [], forced, 'animation')).toBe('none');
      expect(winner([kind, 'todo-cal'], [], forced, 'outline')).toBe('1px solid CanvasText');
      expect(winner(ringed, [':focus-visible'], [], 'animation')).toBe('none');
      expect(winner(ringed, [], [], 'animation')).toBe('ccp-search-ring 2s ease-out forwards');
    }
  });

  it('rings a month’s to-do drawn only behind its day’s "+N more" in that day’s panel (backlog item 680)', async () => {
    const at = home();
    // Chores at Anna's 2: each of its to-dos holds two of a day's lines, so on the 24th the to-do
    // searched for, after four others, is behind "+N more".
    const card = await mount(
      {
        ...LIST_CARD,
        entities: [{ entity: ANNA, text_scale: 2 }],
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
        // Neither list surface: no sidebar button, and no To-dos in the switcher.
        toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['month', 'list'] },
        todos: { sidebar: 'closed' },
      },
      at,
    );
    at.fake.push(CHORES, [
      ...[1, 2, 3, 4].map((n) => pushed(`s${n}`, `Sweep ${n}`, { due: '2026-11-24' })),
      ...CHORE_ITEMS,
    ]);
    await settle([card]);
    const key = [...(card.shadowRoot?.querySelectorAll<HTMLElement>('[data-key]') ?? [])].find(
      (each) => each.textContent?.includes('Buy a watering can'),
    );
    expect(key).toBeUndefined();
    expect($(card, '.month-more.todo-cal[data-todo-day="2026-11-24"]')).not.toBeNull();
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    const panel = await showPanel(card, at);
    const ring = panel.shadowRoot?.querySelector('.todo-cell.todo-search-ring');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
    expect(panel.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    // The ring ends after its time, the panel drawn again for it, with nothing else moving.
    vi.advanceTimersByTime(2000);
    await settle([card, panel as unknown as Card]);
    expect(panel.shadowRoot?.querySelector('.todo-search-ring')).toBeNull();
    expect(panel.shadowRoot?.querySelector('.todo-cell .todo-title')).not.toBeNull();
  });

  it('rings a narrow month’s to-do in its Day List where it fits, once the list is fitted (backlog item 680)', async () => {
    // Before its first fit the Day List draws "+N more" alone: a pick opens no panel then.
    const unlayOut = layOutMonthList({ room: 400 });
    try {
      const at = home();
      const card = await mount(
        {
          ...LIST_CARD,
          toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['month', 'list'] },
          todos: { sidebar: 'closed' },
        },
        at,
        375,
      );
      const opened = await openSearch(card);
      opened.params.source.pick(
        opened.params.source.find('buy a watering').groups[0].hits[0].row.id,
      );
      opened.gone();
      await afterClose(card);
      expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
      const ring = $(
        card,
        '.month-day-list:not(.month-day-list-probe) .todo-cell.todo-search-ring',
      );
      expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
      expect(card.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    } finally {
      unlayOut();
    }
  });

  it('rings a narrow month’s to-do its Day List has no room for in the day’s panel (backlog item 680)', async () => {
    // Room for "+N more" alone: the 24th's one to-do is behind it, though the Day List's unseen
    // copy, which its fit measures, holds its row.
    const unlayOut = layOutMonthList({ room: 30 });
    try {
      const at = home();
      const card = await mount(
        {
          ...LIST_CARD,
          toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['month', 'list'] },
          todos: { sidebar: 'closed' },
        },
        at,
        375,
      );
      const opened = await openSearch(card);
      opened.params.source.pick(
        opened.params.source.find('buy a watering').groups[0].hits[0].row.id,
      );
      opened.gone();
      await afterClose(card);
      const list = $(card, '.month-day-list:not(.month-day-list-probe)');
      expect(list?.querySelector('.todo-cell')).toBeNull();
      expect(list?.querySelector('.month-day-list-more')?.textContent).toContain('+1 more');
      expect($(card, '.month-day-list-probe .todo-cell[data-key]')).not.toBeNull();

      const panel = await showPanel(card, at);
      const ring = panel.shadowRoot?.querySelector('.todo-cell.todo-search-ring');
      expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
      expect(panel.shadowRoot?.activeElement).toBe(ring?.querySelector('.todo-body'));
    } finally {
      unlayOut();
    }
  });

  it('rings a to-do in the day’s panel where a narrow month is too low for a Day List', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        toolbar: { ...LIST_CARD.toolbar, todos: false, view_switcher_layouts: ['month', 'list'] },
        todos: { sidebar: 'closed' },
      },
      at,
      375,
    );
    // As a slot of a few rows makes it, which nothing here is laid out to measure.
    (card as unknown as { _month: { _short: boolean } })._month._short = true;
    card.requestUpdate();
    await settle([card]);
    expect($(card, '.month-day-list')).toBeNull();
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('buy a watering').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    const panel = await showPanel(card, at);
    const ring = panel.shadowRoot?.querySelector('.todo-cell.todo-search-ring');
    expect(ring?.querySelector('.todo-title')?.textContent).toBe('Buy a watering can');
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
    await press(card, '[data-view="agenda"]');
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

  it('takes an event picked in the To-dos view to the layout last shown, its day and its ring (673)', async () => {
    const card = await mount(LIST_CARD, home());
    await press(card, '[data-view="agenda"]');
    await press(card, '[data-view="todos"]');
    const opened = await openSearch(card);
    await settle([card]);
    const polo = opened.params.source.find('polo').groups[0].hits[0].row;
    expect(polo.todo).toBeUndefined();
    opened.params.source.pick(polo.id);
    opened.gone();
    await afterClose(card);

    expect($(card, '.todo-view-surface')).toBeNull();
    expect($(card, '[data-view="agenda"]')?.getAttribute('aria-pressed')).toBe('true');
    expect($(card, '.search-ring')?.textContent).toContain('Water polo');
  });

  describe('what a pick opens to show its result', () => {
    const SIDEBAR = {
      toolbar: { ...LIST_CARD.toolbar, view_switcher_layouts: ['list', 'month'] },
      todos: { sidebar: 'closed', sidebar_mode: 'today' },
    };
    it.each([
      ['the To-dos view', {}, 'list', 'milk', '.todo-view-surface'],
      ['the calendar', {}, 'todos', 'polo', '.search-ring'],
      ['the sidebar in Lists', SIDEBAR, 'list', 'milk', '.todo-sb .todo-search-ring'],
    ])('is not remembered: %s', async (_place, over, from, term, shows) => {
      const card = await mount({ ...LIST_CARD, ...over }, home());
      if (from === 'todos') await press(card, '[data-view="todos"]');
      const remembered = () =>
        Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at)!)
          .sort()
          .map((key) => [key, localStorage.getItem(key)]);
      const before = remembered();
      expect($(card, shows)).toBeNull();
      const opened = await openSearch(card);
      opened.params.source.pick(opened.params.source.find(term).groups[0].hits[0].row.id);
      opened.gone();
      await afterClose(card);
      expect($(card, shows)).not.toBeNull();
      expect(remembered()).toEqual(before);

      // The sidebar's own button is a choice, as ever.
      if (from === 'todos') return;
      await press(card, '.todos-button');
      expect(remembered()).not.toEqual(before);
    });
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

  it('still reveals a to-do without a uid that nothing moved', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    at.fake.push(SHOPPING, [pushed(null, 'Buy milk', { description: 'oat' })]);
    await settle([card]);
    const opened = await openSearch(card);
    opened.params.source.pick(opened.params.source.find('milk').groups[0].hits[0].row.id);
    opened.gone();
    await afterClose(card);

    expect($(card, '.todo-view-surface .todo-search-ring')?.textContent).toContain('Buy milk');
    expect(requests.map((request) => request.dialogTag)).toEqual([SEARCH_PANEL_TAG]);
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
  it('draws the magnifier rather than an empty slot, and finds events and to-dos as a layout does, on the lists the filter shows (670, 673)', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, toolbar: { ...LIST_CARD.toolbar, legend: 'chips' } },
      at,
      1400,
    );
    await press(card, '.legend-chip[data-calendar="profile:shopping"]');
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
          ['Water polo', 'event'],
          ['Buy a watering can', 'Tue|Chores'],
        ],
      ],
      ['Completed', [['Clean the watering can', 'Nov 10|Chores']]],
    ]);
    // Shopping, hidden by the filter, is hidden from the To-dos view's search too.
    expect(opened.params.source.find('milk').total).toBe(0);
    // The year of events a layout's search loads is loaded here too.
    expect(
      at.fetched.slice(fetchedBefore).some((path) => path.startsWith(`calendars/${ANNA}`)),
    ).toBe(true);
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
