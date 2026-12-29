/**
 * A to-do list's label (backlog item 481): `todo_lists → label`, `label_type` and
 * `label_icon_color`, read as a calendar's are and drawn by the card's own label renderer. It takes
 * the list's dot's place wherever the list is named (the sidebar's headers, the To-dos view's cards
 * and rail, Completed's groups) and leads a to-do's title wherever to-dos of several lists, or a
 * list among events, meet: rows of List, Columns and the Day Panel, a wide month's lines, Grid's
 * pills and markers, and the rows of Today and Scheduled. A lane's rows leave out the label its
 * header shows, as an event's do. A popover's list line and its pickers draw the list's dot alone,
 * as they draw a calendar's (backlog item 523). The real `todos.js` behind the card's own loader;
 * only Home Assistant and the layout's sizes are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { css, html, render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { layOutGrid, setDateWidth, setPlaneHeight } from './helpers/grid-geometry';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { cardStyles } from '../src/rendering/styles';
import { linkedColor, ringColor } from '../src/todos/colors';
import { listLabel, normalizeTodoLists, resolveLinks } from '../src/todos/config';
import { todoStyles } from '../src/todos/styles';
import * as EntityColors from '../src/utils/entity-colors';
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
const PERSON_ANNA = 'person.anna';
const ANNA_PICTURE = '/api/image/serve/anna/256x256';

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
  timed(BEN, 'Football', '2026-06-17', '18:00', '19:30'),
];

/** Chores: a date-only one, two timed ones that meet, one alone, and one overdue. */
const CHORE_ITEMS = [
  pushed('c1', 'Call the dentist', { due: '2026-06-17' }),
  pushed('c2', 'Feed the cat', { due: '2026-06-17T10:30:00Z' }),
  pushed('c3', 'Water the plants', { due: '2026-06-17T10:40:00Z' }),
  pushed('c4', 'Pick up the parcel', { due: '2026-06-18T14:00:00Z' }),
  pushed('c5', 'Return the library books', { due: '2026-06-15' }),
  pushed('c6', 'Clean the windows', { status: 'completed' }),
];
const SHOPPING_ITEMS = [pushed('s1', 'Buy stamps', { due: '2026-06-17' })];

let lists: Record<string, unknown[]> = {};
let subscribers = new Map<string, (message: unknown) => void>();
let choresIcon: string | undefined = 'mdi:broom';
/** Home Assistant's entity registry, and what it calls when an entry changes. */
let registryEntries: unknown[] = [];
let onRegistryUpdated: (() => void) | undefined;

function fakeHass(language = 'en'): Types.Hass {
  const state = (id: string, name: string, value = 'off', extra: Record<string, unknown> = {}) => ({
    entity_id: id,
    state: value,
    attributes: { friendly_name: name, supported_features: 127, ...extra },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  return {
    states: {
      [ANNA]: state(ANNA, 'Anna', 'off', { icon: 'mdi:briefcase' }),
      [BEN]: state(BEN, 'Ben'),
      [CHORES]: state(CHORES, 'Chores', '5', choresIcon ? { icon: choresIcon } : {}),
      [SHOPPING]: state(SHOPPING, 'Shopping', '1'),
      [PERSON_ANNA]: state(PERSON_ANNA, 'Anna', 'home', { entity_picture: ANNA_PICTURE }),
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language,
    translationMetadata: { translations: { en: { isRTL: false }, he: { isRTL: true } } },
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
      subscribeEvents: (callback: () => void) => {
        onRegistryUpdated = callback;
        return Promise.resolve(() => {});
      },
      sendMessagePromise: () => new Promise(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: (message: { type?: string }) =>
      message.type === 'config/entity_registry/list'
        ? Promise.resolve(structuredClone(registryEntries))
        : new Promise(() => {}),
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
        'panel.todo': 'To-do lists',
        'ui.components.todo.item.edit': 'Edit item',
      })[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

let recorder: Recorder;
let unlayOut: () => void = () => {};

/** Opens the event popover Home Assistant's dialog manager would. */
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
let stopDialogs: () => void = () => {};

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

/** Chores labeled with Anna's picture, Shopping without a label. */
const LABELED = [{ entity: CHORES, label: PERSON_ANNA }, SHOPPING];

async function mount(
  config: Record<string, unknown> = {},
  width = 1400,
  language = 'en',
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    todo_lists: LABELED,
    view: 'list',
    days_to_show: 3,
    ...config,
    // Two rows a list, as the sidebar draws before it is measured, which these tests never do.
    todos: {
      sidebar_min_rows: 2,
      ...((config.todos as object | undefined) ?? { sidebar: 'closed' }),
    },
  });
  card.hass = fakeHass(language);
  document.body.appendChild(card);
  await play(card, 0);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await play(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) =>
  root.querySelector<T>(selector);
const $$ = <T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) => [
  ...root.querySelectorAll<T>(selector),
];
const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** What a label draws, part by part: `img:<src>`, `icon:<name>` or the text. */
const parts = (label: Element | null | undefined) =>
  label
    ? [
        ...label.querySelectorAll(
          '.label-image, .label-icon, .calendar-label, .ccp-avatar-img, .ccp-avatar-initials > *, .ccp-avatar-emoji',
        ),
      ].map((part) =>
        part.classList.contains('label-image') || part.classList.contains('ccp-avatar-img')
          ? `img:${part.getAttribute('src')}`
          : part.classList.contains('ccp-avatar-emoji')
            ? `emoji:${text(part)}`
            : part.classList.contains('ccp-avatar-letters') && part.closest('.ccp-avatar-initials')
              ? `letters:${text(part)}`
              : part.classList.contains('label-icon')
                ? `icon:${part.getAttribute('icon')}`
                : text(part),
      )
    : [];

/**
 * What leads a calendar day's row: its profile's avatar (backlog item 821), where one does, then its
 * list's own label, part by part. A picture an older list's label held is its profile's avatar now.
 */
const lead = (row: Element | null | undefined) => {
  const title = row?.matches('.todo-title') ? row : row?.querySelector('.todo-title');
  // A Month line or a Grid pill holds its lead in a run of its own.
  if (!title) return parts(row?.querySelector('.month-line-label, .todo-grid-label'));
  return title
    ? [
        ...title.querySelectorAll(
          ':scope > .ccp-avatar, :scope > .todo-avatar-lead > .ccp-avatar, :scope > .todo-label',
        ),
      ].flatMap((each) =>
        each.classList.contains('ccp-avatar-emoji')
          ? [`emoji:${text(each)}`]
          : each.classList.contains('ccp-avatar') && !each.querySelector('.ccp-avatar-img')
            ? [`letters:${text(each)}`]
            : parts(each),
      )
    : [];
};

/** A row's title by its text, the element holding the title (and any label before it). */
function titleOf(root: ParentNode, title: string, selector = '.todo-title'): HTMLElement {
  const found = $$(root, selector).find((element) => text(element).endsWith(title));
  if (!found) throw new Error(`no ${selector} for ${title}`);
  return found;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  stopDialogs = dialogManager();
  lists = { [CHORES]: CHORE_ITEMS, [SHOPPING]: SHOPPING_ITEMS };
  subscribers = new Map();
  choresIcon = 'mdi:broom';
  registryEntries = [];
  onRegistryUpdated = undefined;
  EntityColors.resetEntityColors();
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
// THE CONFIGURATION
//-----------------------------------------------------------------------------

describe('a list’s label members', () => {
  it('reads them as a calendar’s, each wrong one as unset with a warning', () => {
    const warn = vi.fn();
    const read = normalizeTodoLists(
      [
        { entity: 'todo.a', label: 'person.anna', label_type: 'image', label_icon_color: 'red' },
        { entity: 'todo.b', label: ['🧹', 3, '', 'mdi:broom'] },
        { entity: 'todo.c', label: '' },
        { entity: 'todo.d', label: 7, label_type: 'emoji', label_icon_color: '' },
        'todo.e',
      ],
      warn,
    );
    expect(
      read.map(({ entity, label, label_type, label_icon_color }) => ({
        entity,
        label,
        label_type,
        label_icon_color,
      })),
    ).toEqual([
      { entity: 'todo.a', label: 'person.anna', label_type: 'image', label_icon_color: 'red' },
      {
        entity: 'todo.b',
        label: ['🧹', 'mdi:broom'],
        label_type: undefined,
        label_icon_color: undefined,
      },
      { entity: 'todo.c', label: undefined, label_type: undefined, label_icon_color: undefined },
      { entity: 'todo.d', label: undefined, label_type: undefined, label_icon_color: undefined },
      { entity: 'todo.e', label: undefined, label_type: undefined, label_icon_color: undefined },
    ]);
    expect(warn.mock.calls.map(([, about]) => (about as { entity?: string }).entity)).toEqual([
      'todo.d',
    ]);
  });
});

describe('the label the card draws for a list', () => {
  const drawn = (
    list: Parameters<typeof Loader.todoListLabel>[0],
    omit?: never | { value: string; type: 'image' | 'icon' | 'text' },
  ) => {
    const host = document.createElement('div');
    render(html`${Loader.todoListLabel(list, CHORES, fakeHass(), omit)}`, host);
    return host;
  };

  it('draws a person’s picture, named after them, and the list’s own icon for home-assistant', () => {
    const picture = drawn({ label: PERSON_ANNA });
    expect(parts($(picture, '.todo-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    expect($(picture, '.label-image')!.getAttribute('alt')).toBe('Anna');
    expect(parts($(drawn({ label: 'home-assistant' }), '.todo-label'))).toEqual(['icon:mdi:broom']);
  });

  it('draws every part in order, an icon in its color', () => {
    const host = drawn({ label: [PERSON_ANNA, 'mdi:soccer', '🧹'], label_icon_color: 'red' });
    expect(parts($(host, '.todo-label'))).toEqual([`img:${ANNA_PICTURE}`, 'icon:mdi:soccer', '🧹']);
    expect($(host, '.label-icon')!.getAttribute('style')).toBe('color: red;');
  });

  it('draws nothing where nothing resolves, or label_type says none', () => {
    choresIcon = undefined;
    expect($(drawn({ label: 'home-assistant' }), '.todo-label')).toBeNull();
    choresIcon = 'mdi:broom';
    expect($(drawn({ label: 'mdi:broom', label_type: 'none' }), '.todo-label')).toBeNull();
    expect($(drawn({}), '.todo-label')).toBeNull();
  });

  it('reads home-assistant as words under label_type: text', () => {
    expect(parts($(drawn({ label: 'home-assistant', label_type: 'text' }), '.todo-label'))).toEqual(
      ['home-assistant'],
    );
  });

  it('says which way its words read where the dashboard runs the other way (backlog item 1041)', () => {
    const reads = (label: string | string[], language: string | undefined) => {
      const translations = { he: { isRTL: true }, en: {} };
      const hass = {
        ...fakeHass(),
        ...(language && { language, translationMetadata: { translations } }),
      } as Types.Hass;
      const host = document.createElement('div');
      render(html`${Loader.todoListLabel({ label }, CHORES, hass)}`, host);
      return $(host, '.todo-label')!.getAttribute('data-reads');
    };
    expect(reads('Home', 'he')).toBe('ltr');
    expect(reads('בית', 'en')).toBe('rtl');
    // Not with the dashboard, not on one whose direction is unknown, and not for what is no word or
    // several parts, whose order is the card's.
    expect(reads('Home', 'en')).toBeNull();
    expect(reads('בית', 'he')).toBeNull();
    expect(reads('Home', undefined)).toBeNull();
    expect(reads('mdi:broom', 'he')).toBeNull();
    expect(reads(['Home', 'mdi:broom'], 'he')).toBeNull();
  });

  it('leaves out only the one label a lane’s header draws the same way', () => {
    const picture = { value: ANNA_PICTURE, type: 'image' } as const;
    expect($(drawn({ label: PERSON_ANNA }, picture), '.todo-label')).toBeNull();
    expect(
      $(drawn({ label: PERSON_ANNA }, { ...picture, type: 'text' }), '.todo-label'),
    ).not.toBeNull();
    expect($(drawn({ label: [PERSON_ANNA, '🧹'] }, picture), '.todo-label')).not.toBeNull();
  });
});

//-----------------------------------------------------------------------------
// WHERE THE LIST IS NAMED
//-----------------------------------------------------------------------------

describe('a labeled list where it is named', () => {
  const head = (card: Card, list: string) =>
    $$(card.shadowRoot!, '.todo-sb-head').find((each) => text(each).includes(list))!;

  it('draws its label in the sidebar header’s dot, and keeps the dot without one', async () => {
    const card = await mount({ view: 'grid', show_labels: false, todos: { sidebar: 'open' } });
    const chores = head(card, 'Chores');
    expect(parts($(chores, '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    expect($(chores, '.todo-dot')).toBeNull();
    expect($(head(card, 'Shopping'), '.todo-dot')).not.toBeNull();
    expect($(head(card, 'Shopping'), '.todo-label')).toBeNull();
    // Under its own header a list's rows carry no label.
    const block = chores.closest('.todo-sb-block')!;
    expect($$(block, '.todo-row .todo-label')).toHaveLength(0);
  });

  it('keeps the dot for a list whose label draws nothing', async () => {
    choresIcon = undefined;
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      config_version: 7,
      todo_lists: undefined,
      profiles: [
        { id: 'chores', todo_lists: [{ entity: CHORES, label: 'home-assistant' }] },
        { id: 'shopping', todo_lists: [SHOPPING] },
      ],
    });
    expect($(head(card, 'Chores'), '.todo-dot')).not.toBeNull();
    expect($(head(card, 'Chores'), '.todo-head-label')).toBeNull();
  });

  it('draws the initials where an upgraded list’s home-assistant label found no icon', async () => {
    // DESIGN A39: the upgrade moves the label to the profile's avatar, as it does every icon, so
    // a list with no icon in Home Assistant shows its initials where v7.1 kept the dot.
    choresIcon = undefined;
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      todo_lists: [{ entity: CHORES, label: 'home-assistant' }, SHOPPING],
    });
    const label = $(head(card, 'Chores'), '.todo-head-label .ccp-avatar.ccp-avatar-initials');
    expect(label?.textContent?.trim()).toBe('C');
    expect($(head(card, 'Chores'), '.todo-dot')).toBeNull();
  });

  it('leads each row’s source in the sidebar’s Today with its profile’s avatar, after its title', async () => {
    const card = await mount({ view: 'grid', todos: { sidebar: 'open', sidebar_mode: 'today' } });
    const row = titleOf(card.shadowRoot!, 'Call the dentist').closest('.todo-row')!;
    // Where profiles meet, the row names its list after its title, the picture its label held,
    // its profile's avatar now, leading it (backlog item 821); the title itself carries none, so
    // every title starts on one column (559).
    expect($(row, '.todo-title .todo-label, .todo-title .ccp-avatar')).toBeNull();
    expect(parts($(row, '.todo-source'))).toEqual([`img:${ANNA_PICTURE}`]);
    expect(text($(row, '.todo-source-name'))).toBe('Chores');
    // Shopping, a list alone under its own name, names itself with no avatar.
    const stamps = titleOf(card.shadowRoot!, 'Buy stamps').closest('.todo-row')!;
    expect($(stamps, '.ccp-avatar, .todo-label')).toBeNull();
  });

  it('names it in the To-dos view’s cards, rail, Today, Scheduled and Completed', async () => {
    {
      const card = await mount({ view: 'todos', show_labels: false, todos: { sidebar: 'open' } });
      const root = card.shadowRoot!;
      const board = $$(root, '.todo-card-head').find((each) => text(each).includes('Chores'))!;
      expect(parts($(board, '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
      const rail = $(root, `.todo-rail-row[data-at="list:${CHORES}"]`)!;
      expect(parts($(rail, '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
      expect($(root, `.todo-rail-row[data-at="list:${SHOPPING}"] .todo-dot`)).not.toBeNull();
      // A card on the board is one list's: its rows carry none.
      expect($$(board.closest('.todo-board-card')!, '.todo-row .todo-label')).toHaveLength(0);

      for (const destination of ['today', 'scheduled']) {
        $(root, `.todo-tile[data-at="${destination}"]`)!.click();
        await play(card);
        // Its source after its title, its profile's avatar leading it (backlog item 821).
        const row = titleOf(root, 'Call the dentist').closest('.todo-row')!;
        expect(parts($(row, '.todo-source'))).toEqual([`img:${ANNA_PICTURE}`]);
        expect($(row, '.todo-title .todo-label, .todo-title .ccp-avatar')).toBeNull();
        expect(
          $(titleOf(root, 'Buy stamps').closest('.todo-row')!, '.todo-label, .ccp-avatar'),
        ).toBeNull();
      }

      $(root, '.todo-tile[data-at="completed"]')!.click();
      await play(card);
      // Its avatar's letters, under its picture, are text too: the name ends the heading.
      const heading = $$(root, '.todo-group-heading').find((each) =>
        text(each)?.endsWith('Chores'),
      )!;
      expect(parts($(heading, '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
      expect($$(root, '.todo-group .todo-row .todo-label')).toHaveLength(0);

      $(root, `.todo-rail-row[data-at="list:${CHORES}"]`)!.click();
      await play(card);
      expect($$(root, '.todo-row .todo-label')).toHaveLength(0);
      // Its own pane names it after its label, which stays there while the rail is folded.
      expect(parts($(root, '.todo-pane-heading .todo-head-label'))).toEqual([
        `img:${ANNA_PICTURE}`,
      ]);
      $(root, `.todo-rail-row[data-at="list:${SHOPPING}"]`)!.click();
      await play(card);
      expect($(root, '.todo-pane-heading .todo-head-label')).toBeNull();
    }
  });

  it('draws only its dot in a popover’s list line and picker, as a calendar is drawn there', async () => {
    const card = await mount({ view: 'grid', todos: { sidebar: 'open' } });
    // The sidebar still names it by its label.
    expect(parts($(head(card, 'Chores'), '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    /** The popover's list line: one dot, in a color, and no label (backlog item 523). */
    const dotOnly = (popover: ShadowRoot) => {
      const line = $(popover, '.cell.calendar')!;
      expect($(line, '.todo-label')).toBeNull();
      const dots = $$(line, '.dot');
      expect(dots).toHaveLength(1);
      // As written: a ring's mix is a color-mix(), which happy-dom drops from a parsed style.
      expect(dots[0].getAttribute('style')).toMatch(/^background:\s*\S/);
      return line;
    };
    // A to-do's details, whose List row is the move picker where another list can take it.
    titleOf(card.shadowRoot!, 'Call the dentist')
      .closest('.todo-row')!
      .querySelector<HTMLElement>('.todo-body')!
      .click();
    await play(card);
    const details = document.body.querySelector(EVENT_POPOVER_TAG)!.shadowRoot!;
    expect(dotOnly(details).getAttribute('aria-haspopup')).toBe('listbox');
    details.querySelector<HTMLButtonElement>('.close, [aria-label="Close"]')?.click();
    await play(card);
    document.body.querySelector(EVENT_POPOVER_TAG)?.remove();
    // The add form's list picker, in To-do mode, on the list a sidebar header's + adds to.
    $(head(card, 'Chores'), '.todo-add-to')!.click();
    await play(card);
    const form = document.body.querySelector(EVENT_POPOVER_TAG)!.shadowRoot!;
    expect(dotOnly(form).getAttribute('aria-haspopup')).toBe('listbox');
  });
});

//-----------------------------------------------------------------------------
// ON CALENDAR DAYS
//-----------------------------------------------------------------------------

describe('a labeled list’s to-dos on calendar days', () => {
  it.each([
    { view: 'list', language: 'he', summary: 'Call the dentist' },
    { view: 'column', language: 'he', summary: 'Call the dentist' },
    { view: 'list', language: 'en', summary: 'להשקות את הצמחים' },
    { view: 'column', language: 'en', summary: 'اسق النباتات' },
  ])(
    'keeps the list label outside the title’s direction in $language $view',
    async ({ view, language, summary }) => {
      lists[CHORES] = [pushed('c1', summary, { due: '2026-06-19' })];
      const card = await mount({ view }, 1400, language);
      const title = titleOf(card.shadowRoot!, summary);
      expect(title.hasAttribute('dir')).toBe(false);
      expect(title.firstElementChild?.matches('.todo-label, .todo-avatar-lead')).toBe(true);
      const words = title.querySelector('.todo-title-text');
      expect(words?.getAttribute('dir')).toBe('auto');
      expect(words?.textContent).toBe(summary);
      expect(titleOf(card.shadowRoot!, 'Buy stamps').getAttribute('dir')).toBe('auto');
    },
  );

  it.each([
    { view: 'list', block: 'list', selector: '.todo-cell .todo-title' },
    { view: 'column', block: 'column', selector: '.todo-cell .todo-title' },
    { view: 'grid', block: 'time_grid', selector: '.todo-grid-pill, .todo-grid-marker' },
    { view: 'month', block: 'month', selector: '.todo-line' },
  ])(
    'hides inherited and custom labels in $view but keeps the list name',
    async ({ view, block, selector }) => {
      if (view === 'grid') unlayOut = layOutGrid();
      const chore = view === 'month' ? 'Pick up the parcel' : 'Call the dentist';
      if (view === 'month') lists[SHOPPING] = [pushed('s1', 'Buy stamps', { due: '2026-06-19' })];
      const setup = {
        view,
        entities: [{ entity: ANNA, label: PERSON_ANNA }, BEN],
        todo_lists: [
          { entity: CHORES, link_calendar: ANNA },
          { entity: SHOPPING, label: '🛒' },
        ],
      };
      const itemsOf = (root: ShadowRoot) =>
        $$(root, selector).filter(
          (row) => text(row).includes(chore) || text(row).includes('Buy stamps'),
        );
      const shown = await mount(setup);
      const visible = itemsOf(shown.shadowRoot!);
      // Shopping's 🛒 is its profile's avatar now (backlog item 845).
      expect(visible.map((item) => lead(item))).toEqual([[`img:${ANNA_PICTURE}`], ['emoji:🛒']]);
      shown.remove();
      const card = await mount({ ...setup, [block]: { show_labels: false } });
      const root = card.shadowRoot!;
      const items = itemsOf(root);
      expect(items).toHaveLength(2);
      for (const item of items) {
        expect(lead(item)).toEqual([]);
        const button = item.closest('[aria-label]')!;
        const described = (button.getAttribute('aria-describedby') ?? '').split(' ');
        expect(
          `${button.getAttribute('aria-label')} ${described.map((id) => text(root.getElementById(id))).join(' ')}`,
        ).toContain(text(item).includes(chore) ? 'Chores' : 'Shopping');
      }
      if (view === 'grid') {
        const group = $$(root, '.todo-grid-group').find((item) =>
          text(item).includes('Feed the cat'),
        )!;
        expect(group).toBeDefined();
        expect(lead(group)).toEqual([]);
      }
    },
  );

  it('uses Month’s switch in the Day Panel opened from Grid', async () => {
    unlayOut = layOutGrid();
    for (const show of [true, false]) {
      const card = await mount({
        view: 'grid',
        time_grid: { show_labels: !show },
        month: { show_labels: show },
      });
      const group = $$(card.shadowRoot!, '.todo-grid-group').find((item) =>
        text(item).includes('Feed the cat'),
      )!;
      group.click();
      await play(card);
      const panel = document.body.querySelector(DAY_PANEL_TAG)!;
      const title = titleOf(panel.shadowRoot!, 'Feed the cat');
      expect(lead(title).length > 0).toBe(show);
      panel.remove();
      card.remove();
    }
  });

  it('lead a List and a Columns row’s title, a list without one drawing none', async () => {
    for (const view of ['list', 'column']) {
      const card = await mount({ view });
      const title = titleOf(card.shadowRoot!, 'Call the dentist');
      expect(lead(title)).toEqual([`img:${ANNA_PICTURE}`]);
      // Before the words, inside the title.
      expect(title.firstElementChild?.matches('.todo-label, .todo-avatar-lead')).toBe(true);
      expect(lead(titleOf(card.shadowRoot!, 'Buy stamps'))).toEqual([]);
      card.remove();
    }
  });

  it('leave out the label a lane’s header shows, and keep a different one', async () => {
    for (const view of ['list', 'column']) {
      const card = await mount({
        view,
        lanes: true,
        entities: [{ entity: ANNA, label: PERSON_ANNA }, BEN],
        todo_lists: [
          { entity: CHORES, label: PERSON_ANNA, lane: ANNA },
          { entity: SHOPPING, label: '🛒', lane: ANNA },
        ],
      });
      const root = card.shadowRoot!;
      expect(
        $(root, '.lane-label .label-image, .lane-label .ccp-avatar-img')!.getAttribute('src'),
      ).toBe(ANNA_PICTURE);
      // The lists read as profiles of their own in Anna's lane, which several profiles share, so
      // each row keeps its own avatar (backlog item 821, A12).
      expect(lead(titleOf(root, 'Call the dentist'))).toEqual([`img:${ANNA_PICTURE}`]);
      expect(lead(titleOf(root, 'Buy stamps'))).toEqual(['emoji:🛒']);
      card.remove();
    }
  });

  // A list in no lane is drawn on no day of a laned layout (backlog item 493), so the day's own row
  // under the lanes, which no header names, holds no to-do to keep a label in.
  it('keep it in a lane whose header shows another calendar’s', async () => {
    const card = await mount({
      lanes: true,
      entities: [{ entity: ANNA, label: PERSON_ANNA }, BEN],
      todo_lists: [{ entity: CHORES, label: PERSON_ANNA, lane: BEN }, SHOPPING],
    });
    const title = titleOf(card.shadowRoot!, 'Call the dentist');
    expect(title.closest('.lane-cell')?.getAttribute('data-lane')).toBe('profile:ben');
    expect(lead(title)).toEqual([`img:${ANNA_PICTURE}`]);
  });

  it('lead a wide month’s line, in the run a calendar’s label takes', async () => {
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [pushed('s3', 'Buy bread', { due: '2026-06-19' })],
    };
    const card = await mount({ view: 'month' }, 1400);
    const line = (title: string) =>
      $$(card.shadowRoot!, '.month-line.todo-line').find((each) => text(each).includes(title))!;
    expect(parts($(line('Pick up the parcel'), '.month-line-label'))).toEqual([
      `img:${ANNA_PICTURE}`,
    ]);
    // After the ring, before the title, with no overdue mark between (A33).
    expect([...line('Return the library books').children].map((child) => child.className)).toEqual([
      'todo-line-ring',
      'month-line-label',
      'month-line-title',
    ]);
    expect($(line('Buy bread'), '.month-line-label')).toBeNull();
    expect($(line('1 overdue'), '.month-line-label')).toBeNull();
  });

  it('lead a Grid pill and marker, and a collapsed marker only of one list', async () => {
    unlayOut = layOutGrid();
    lists = {
      [CHORES]: CHORE_ITEMS,
      [SHOPPING]: [...SHOPPING_ITEMS, pushed('s2', 'Buy milk', { due: '2026-06-18T14:05:00Z' })],
    };
    const card = await mount({ view: 'grid', days_to_show: 7 });
    const root = card.shadowRoot!;
    const pill = $$(root, '.todo-grid-pill').find((each) =>
      text(each).includes('Call the dentist'),
    )!;
    expect(parts($(pill, '.todo-grid-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    const stamps = $$(root, '.todo-grid-pill').find((each) => text(each).includes('Buy stamps'))!;
    expect($(stamps, '.todo-grid-label')).toBeNull();
    // 10:30 and 10:40 are both Chores': the collapsed marker keeps the label.
    const same = $$(root, '.todo-grid-group').find((each) => text(each).includes('Feed the cat'))!;
    expect(parts($(same, '.todo-grid-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    // 14:00 is Chores', 14:05 Shopping's: a collapsed marker of two lists names neither.
    const mixed = $$(root, '.todo-grid-group').find((each) => text(each).includes('Pick up'))!;
    expect($(mixed, '.todo-grid-label')).toBeNull();
  });

  it('set a text label in a Grid pill in an event label’s weight, its title in the title’s', async () => {
    // The pill carries the titles' weight for its title and what follows it (backlog item 680);
    // a label is no title, and an event's beside its title keeps the line's weight.
    unlayOut = layOutGrid();
    const card = await mount({
      view: 'grid',
      days_to_show: 7,
      entities: [{ entity: ANNA, label: 'Anna' }, BEN],
      todo_lists: [{ entity: CHORES, label: 'Chores' }, SHOPPING],
    });
    const root = card.shadowRoot!;
    const weights = (selector: string) => [
      ...new Set($$(root, selector).map((each) => getComputedStyle(each).fontWeight)),
    ];
    const events = weights('.event-title > .calendar-label, .grid-event .calendar-label');
    expect(events).toHaveLength(1);
    expect(weights('.todo-grid-label .calendar-label')).toEqual(events);
    expect(weights('.todo-grid-pill:not(.todo-grid-entry) .todo-grid-title')).toEqual([
      getComputedStyle($(root, '.event-title')!).fontWeight,
    ]);
  });

  it('keep the labels in Grid’s lanes, which draw no header', async () => {
    unlayOut = layOutGrid();
    const card = await mount({
      view: 'grid',
      lanes: true,
      entities: [{ entity: ANNA, label: PERSON_ANNA }, BEN],
      todo_lists: [{ entity: CHORES, label: PERSON_ANNA, lane: ANNA }, SHOPPING],
    });
    const marker = $$(card.shadowRoot!, '.todo-grid-marker').find((each) =>
      text(each).includes('Feed the cat'),
    )!;
    expect(parts($(marker, '.todo-grid-label'))).toEqual([`img:${ANNA_PICTURE}`]);
  });
});

describe('the label’s styles', () => {
  it('keep a row’s picture at the text’s height, and draw a header’s round without a ring', () => {
    const sheet = todoStyles(css).cssText;
    expect(sheet).toMatch(/\.todo-label\s*\{\s*--calendar-card-label-image-size:\s*1em;/);
    // Backlog item 497: no ring around a list's picture where it is named, in the sidebar's
    // headers, the board's, the rail's and a pane's title, nor around a lane's (DESIGN A47).
    const pictures = declarations(sheet).filter(({ selectors }) =>
      selectors.some((selector) => /\.todo-head-label .*\.label-image$/.test(selector)),
    );
    expect(pictures.map(({ property }) => property)).toContain('border-radius');
    expect(pictures.filter(({ property }) => /box-shadow|outline|border$/.test(property))).toEqual(
      [],
    );
    expect(
      declarations(cardStyles.cssText).filter(
        ({ selectors, property }) =>
          (selectors.includes('.lane-label > .label-image') ||
            selectors.includes('.lane-initial')) &&
          /box-shadow|outline|border$/.test(property),
      ),
    ).toEqual([]);
    // In a marker too narrow for both, the title gives way first and the label is cut, never drawn
    // past the marker's end.
    expect(sheet).toMatch(/\.todo-grid-label\s*\{[^}]*min-inline-size:\s*0;\s*overflow:\s*hidden;/);
    expect(sheet).toMatch(/\.todo-grid-label ~ \.todo-grid-title\s*\{\s*flex-shrink:\s*1000;/);
  });

  it('set a label as far from its title as an event’s, in a wide month’s line and a grid’s pill (679)', () => {
    // Measured in a browser, a to-do's title stood 12.2px past its picture in a wide month's line
    // where an event's stood 4px, and 3.6px in a grid pill: each kind of label holds 4px at its
    // end, and a to-do's container adds a gap after it. The label takes that gap back, in the
    // font the gap is in (a month line's is a fixed length, backlog item 680), and is no box of
    // its own where the month's label run holds it, so its parts keep the one 4px an event's
    // parts keep.
    const rules = declarations(todoStyles(css).cssText).filter(({ at }) => !at.length);
    const of = (selector: string) =>
      rules
        .filter(({ selectors }) => selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    const gapOf = (selector: string) =>
      of(selector)
        .find((each) => each.startsWith('gap: '))
        ?.slice('gap: '.length);
    const lineGap = gapOf('.todo-line');
    expect(lineGap).toBe('var(--todo-line-gap)');
    expect(of('.todo-line')).toContain('--todo-line-gap: 4px');
    expect(of('.month-line-label > .todo-label')).toContain('display: contents');
    expect(of('.todo-line > .month-line-label')).toContain(
      `margin-inline-end: calc(-1 * ${lineGap})`,
    );
    const pillGap = gapOf('.todo-grid-pill');
    expect(pillGap).toBeDefined();
    expect(gapOf('.todo-grid-marker')).toBe(pillGap);
    expect(of('.todo-grid-label')).toContain(`margin-inline-end: -${pillGap}`);
    // The 4px each part holds, as the card's rules give it to an event's; nothing in the to-do
    // sheet takes it from a part a line or a pill draws.
    const card = declarations(cardStyles.cssText).filter(({ at }) => !at.length);
    for (const part of [
      '.label-image',
      '.label-icon',
      '.calendar-label',
      '.month-line-label > *',
    ]) {
      expect(
        card
          .filter(
            ({ selectors, property }) =>
              selectors.includes(part) && property === 'margin-inline-end',
          )
          .map(({ value }) => value),
        part,
      ).toEqual(['4px']);
    }
    expect(
      rules.filter(
        ({ selectors, property }) =>
          property.startsWith('margin') &&
          selectors.some(
            (each) =>
              !each.includes('.todo-grid-scrolls') &&
              !each.includes('[data-reads]') &&
              /(todo-grid-label|month-line-label).*\.(label-image|label-icon|calendar-label)/.test(
                each,
              ),
          ),
      ),
    ).toEqual([]);
    // Before a title that scrolls, words that can be cut hand their 4px to the box around them.
    const scrolls = ".todo-grid-scrolls:not([data-yields~='none'])";
    expect(of(`${scrolls} > .todo-grid-label > .todo-label > .calendar-label:last-child`)).toEqual([
      'margin-inline: 0',
    ]);
    // Words set in their own direction hold it at their start, which is the card's end.
    const against = '.todo-grid-label > .todo-label[data-reads]';
    expect(of(`${against} > .calendar-label`)).toEqual(['margin-inline: 4px 0']);
    expect(of(`${scrolls} > .todo-grid-label:has(.calendar-label:last-child)`)).toEqual([
      `margin-inline-end: calc(4px - ${pillGap})`,
    ]);
  });

  it('size a list’s mark by one token, a pane title’s 28px, centered on its line (500, 559)', () => {
    // Backlog item 500: half as big again as the title drew a face taller than its line, set on
    // the baseline above the words. One mark size wherever a list is named (559): 24px beside a
    // header's name, 28px beside a pane's title, which is only a little taller than its 24px
    // words, and centered on the name's line, with nothing else to move it.
    const rules = declarations(todoStyles(css).cssText);
    const of = (selector: string) =>
      rules
        .filter(({ at, selectors }) => !at.length && selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    expect(of('.todo-surface')).toEqual(expect.arrayContaining(['--todo-mark: 24px']));
    expect(of('.todo-pane-heading')).toEqual(
      expect.arrayContaining(['--todo-mark: 28px', '--todo-mark-dot: 16px']),
    );
    expect(of('.todo-pane-heading > .todo-head-label')).toContain('align-self: center');
    expect(of('.todo-head-label .todo-label')).toContain(
      '--calendar-card-label-image-size: var(--todo-mark)',
    );
    expect(of('.todo-head-label .label-image')).toEqual(
      expect.arrayContaining(['inline-size: var(--todo-mark)', 'block-size: var(--todo-mark)']),
    );
    expect(of('.todo-head-label .label-icon')).toContain('--mdc-icon-size: var(--todo-mark)');
    // An avatar alone adds no gap of its own, so the name starts on the titles' column.
    expect(of('.todo-head-label > .ccp-avatar:last-child')).toEqual(['margin-inline-end: 0']);
    // No rule sizes a pane title's mark apart any more.
    expect(
      rules.filter(({ selectors }) =>
        selectors.some((each) => each.startsWith('.todo-pane-heading .todo-head-label')),
      ),
    ).toEqual([]);
  });

  it('center a row’s picture or icon on its title’s words, as an event’s are (570)', async () => {
    {
      // A to-do's words stay on their baseline, where an event's sit middle beside its label or in
      // a centered row (the card's .summary-scroll): the label is a centered row of its own, one of
      // the title's lines tall at the line's top, with no text in it for WebKit's clamp to count.
      const LABELS = ['.label-image', '.label-icon'].map(
        (part) => `.todo-title > .todo-label:has(> ${part}):not(:has(> .calendar-label))`,
      );
      const rules = declarations(todoStyles(css).cssText);
      for (const label of LABELS) {
        expect(
          rules
            .filter(({ selectors }) => selectors.includes(label))
            .map(({ at, property, value }) => `${at.join(' ')} ${property}: ${value}`),
        ).toEqual(
          [
            'display: inline-flex',
            'align-items: center',
            'block-size: 1lh',
            'vertical-align: top',
            'text-indent: 0',
          ].map((each) => `@supports (block-size: 1lh) ${each}`),
        );
      }
      expect(
        declarations(cardStyles.cssText)
          .filter(({ at, selectors }) => at.length === 0 && selectors.includes('.summary-scroll'))
          .map(({ property, value }) => `${property}: ${value}`),
      ).toContain('align-items: center');
      // It reaches every row that leads its title with a list's picture, a calendar day's, and
      // never a label with words in it, which as a row could not wrap. The sidebar's and the To-dos
      // view's Today lead the line under the title with it instead (backlog item 559), centered
      // there on that line by a rule of its own.
      // A profile's avatar, which a list's picture now is (backlog item 821), takes a box of its own.
      const AVATAR = '.todo-title > .todo-avatar-lead';
      expect(
        rules
          .filter(({ selectors }) => selectors.includes(AVATAR))
          .map(({ at, property, value }) => `${at.join(' ')} ${property}: ${value}`),
      ).toEqual(
        [
          'display: inline-flex',
          'align-items: center',
          'block-size: 1lh',
          'vertical-align: top',
          'text-indent: 0',
        ].map((each) => `@supports (block-size: 1lh) ${each}`),
      );
      const reached = (root: ParentNode, title: string) =>
        !!$(titleOf(root, title), ':scope > .todo-label, :scope > .todo-avatar-lead')?.matches(
          [...LABELS, AVATAR].join(', '),
        );
      // Where rows of several lists meet, the picture leads the source named after the title
      // instead (backlog item 821), a centered row of its own.
      const inMeta = (root: ParentNode, title: string) =>
        !!titleOf(root, title)
          .closest('.todo-row')!
          .querySelector(':scope .todo-source > .ccp-avatar') &&
        !$(titleOf(root, title), ':scope > .todo-label, :scope > .todo-avatar-lead');
      expect(
        rules
          .filter(({ at, selectors }) => at.length === 0 && selectors.includes('.todo-source'))
          .map(({ property, value }) => `${property}: ${value}`),
      ).toEqual(expect.arrayContaining(['display: inline-flex', 'align-items: center']));
      expect(
        rules
          .filter(({ selectors }) => selectors.includes('.todo-meta > .todo-label'))
          .map(({ at, property, value }) => `${at.join(' ')} ${property}: ${value}`),
      ).toEqual(
        expect.arrayContaining([
          ' align-items: center',
          '@supports (block-size: 1lh) block-size: 1lh',
          '@supports (block-size: 1lh) vertical-align: top',
        ]),
      );
      const day = await mount({ view: 'list' });
      expect(reached(day.shadowRoot!, 'Call the dentist')).toBe(true);
      day.remove();
      const worded = await mount({
        view: 'list',
        todo_lists: [{ entity: CHORES, label: [PERSON_ANNA, 'Chores'] }, SHOPPING],
      });
      expect(parts($(titleOf(worded.shadowRoot!, 'Call the dentist'), '.todo-label'))).toEqual([
        `img:${ANNA_PICTURE}`,
        'Chores',
      ]);
      expect(reached(worded.shadowRoot!, 'Call the dentist')).toBe(false);
      worded.remove();
      const sidebar = await mount({
        view: 'grid',
        todos: { sidebar: 'open', sidebar_mode: 'today' },
      });
      expect(inMeta(sidebar.shadowRoot!, 'Call the dentist')).toBe(true);
      sidebar.remove();
      const view = await mount({ view: 'todos' });
      $(view.shadowRoot!, '.todo-tile[data-at="today"]')!.click();
      await play(view);
      expect(inMeta(view.shadowRoot!, 'Call the dentist')).toBe(true);
    }
  });
});

//-----------------------------------------------------------------------------
// A LIST LINKED TO A CALENDAR
//-----------------------------------------------------------------------------

describe('a list linked to a calendar', () => {
  const ANNA_ENTRY = {
    entity: ANNA,
    label: PERSON_ANNA,
    label_icon_color: 'blue',
    accent_color: '#e91e63',
  };

  it('reads the calendar’s first entry, its lane where the list names none', () => {
    const warn = vi.fn();
    const lists = resolveLinks(
      normalizeTodoLists([
        { entity: 'todo.a', link_calendar: ANNA },
        { entity: 'todo.b', link_calendar: ANNA, lane: 'Kids' },
        { entity: 'todo.c', link_calendar: BEN },
        { entity: 'todo.d', link_calendar: 'calendar.nobody' },
        { entity: 'todo.e', link_calendar: 'todo.chores' },
      ]),
      [ANNA_ENTRY, { entity: ANNA, label: '🧹' }, BEN],
      warn,
    );
    expect(lists.map(({ lane, linked }) => ({ lane, linked }))).toEqual([
      { lane: ANNA, linked: ANNA_ENTRY },
      { lane: 'Kids', linked: ANNA_ENTRY },
      { lane: BEN, linked: { entity: BEN } },
      { lane: undefined, linked: undefined },
      { lane: undefined, linked: undefined },
    ]);
    expect(warn).toHaveBeenCalledWith(
      'todo_lists: todo.d links a calendar the card does not show:',
      'calendar.nobody',
    );
  });

  it('takes the calendar’s label where the list sets none, and none under label_type: none', () => {
    const [own, inherited, off, iconColor] = resolveLinks(
      normalizeTodoLists([
        { entity: 'todo.a', link_calendar: ANNA, label: '🧹' },
        { entity: 'todo.b', link_calendar: ANNA },
        { entity: 'todo.c', link_calendar: ANNA, label_type: 'none' },
        { entity: 'todo.d', link_calendar: ANNA, label_icon_color: 'red' },
      ]),
      [ANNA_ENTRY],
    );
    expect(listLabel(own)).toEqual({
      label: { label: '🧹', label_type: undefined, label_icon_color: undefined },
      from: 'todo.a',
    });
    expect(listLabel(inherited)).toEqual({
      label: { label: PERSON_ANNA, label_type: undefined, label_icon_color: 'blue' },
      from: ANNA,
    });
    expect(listLabel(off)).toBeUndefined();
    expect(listLabel(iconColor)?.label.label_icon_color).toBe('red');
    // A shape with no label to draw ends the inheritance too, as the visual editor reads it.
    const [bare] = resolveLinks(
      normalizeTodoLists([{ entity: 'todo.e', link_calendar: ANNA, label_type: 'icon' }]),
      [ANNA_ENTRY],
    );
    expect(listLabel(bare)).toBeUndefined();
  });

  it('takes the calendar’s text_scale, from its first entry, and none at the card’s size (680)', () => {
    const scale = (entries: Array<Record<string, unknown>>) =>
      resolveLinks(
        [{ entity: 'todo.a', show_in_calendar: true, link_calendar: ANNA }],
        entries as never,
      )[0].linked?.text_scale;
    expect(
      scale([
        { entity: ANNA, text_scale: 1.5 },
        { entity: ANNA, text_scale: 2 },
      ]),
    ).toBe(1.5);
    expect(scale([{ entity: ANNA, text_scale: 1 }])).toBeUndefined();
    expect(scale([{ entity: ANNA }])).toBeUndefined();
    // An unlinked list takes no calendar's.
    expect(
      resolveLinks(
        [{ entity: 'todo.a', show_in_calendar: true }],
        [{ entity: ANNA, text_scale: 1.5 }],
      )[0],
    ).not.toHaveProperty('linked');
  });

  it('takes the calendar’s own color, Home Assistant’s where it follows it, never the card’s', () => {
    const registry = new Map([[ANNA, 'var(--teal-color)']]);
    const color = (accent: string | undefined, cardAccent: string, calendar = ANNA) =>
      linkedColor(
        resolveLinks(
          [{ entity: 'todo.a', show_in_calendar: true, link_calendar: calendar }],
          [{ entity: calendar, ...(accent !== undefined && { accent_color: accent }) }],
          undefined,
          cardAccent,
        )[0].linked,
        registry,
      );
    expect(color('#e91e63', 'red')).toBe('#e91e63');
    expect(color('#e91e63', 'home-assistant')).toBe('#e91e63');
    expect(color('home-assistant', 'red')).toBe('var(--teal-color)');
    expect(color(undefined, 'home-assistant')).toBe('var(--teal-color)');
    expect(color(undefined, 'red')).toBeUndefined();
    expect(color('home-assistant', 'red', BEN)).toBeUndefined();
    expect(linkedColor(undefined, registry)).toBeUndefined();
  });

  const ring = (element: Element | null | undefined) =>
    (element as HTMLElement | null)?.style.getPropertyValue('--calendar-card-todo-ring');

  it('draws the calendar’s label and color in the list’s header and rows', async () => {
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      entities: [ANNA_ENTRY, BEN],
      todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    });
    const root = card.shadowRoot!;
    const head = $$(root, '.todo-sb-head').find((each) => text(each).includes('Chores'))!;
    expect(parts($(head, '.todo-head-label'))).toEqual([`img:${ANNA_PICTURE}`]);
    expect(ring($(head, '.todo-head-label'))).toBe('#e91e63');
    const row = titleOf(root, 'Call the dentist').closest('.todo-row')!;
    expect(ring(row)).toBe(ringColor('#e91e63'));
  });

  it('keeps the calendar’s color in its header, and mixes its rings apart where they need it', async () => {
    // Backlog item 513: orange rings fall under 3:1 on a light card, so a row's rings draw it mixed
    // toward the text color; the header keeps the calendar's own color, as its events do.
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      entities: [{ ...ANNA_ENTRY, accent_color: '#ff9800' }, BEN],
      todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    });
    const root = card.shadowRoot!;
    const head = $$(root, '.todo-sb-head').find((each) => text(each).includes('Chores'))!;
    expect(ring($(head, '.todo-head-label'))).toBe('#ff9800');
    const row = titleOf(root, 'Call the dentist').closest('.todo-row')!;
    expect(ring(row)).toBe('color-mix(in srgb, #ff9800 58%, var(--primary-text-color))');
  });

  it('reads home-assistant as the calendar’s icon, and the list’s own label over it', async () => {
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      entities: [{ entity: ANNA, label: 'home-assistant' }, BEN],
      todo_lists: [
        { entity: CHORES, link_calendar: ANNA },
        { entity: SHOPPING, link_calendar: ANNA, label: '🛒' },
      ],
    });
    const head = (name: string) =>
      $$(card.shadowRoot!, '.todo-sb-head').find((each) => text(each).includes(name))!;
    expect(parts($(head('Chores'), '.todo-head-label'))).toEqual(['icon:mdi:briefcase']);
    expect(parts($(head('Shopping'), '.todo-head-label'))).toEqual(['🛒']);
  });

  it('puts the list in the calendar’s lane, its label left out under the lane’s header', async () => {
    const card = await mount({
      lanes: true,
      entities: [ANNA_ENTRY, BEN],
      todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    });
    const root = card.shadowRoot!;
    const cell = titleOf(root, 'Call the dentist').closest<HTMLElement>('.lane-cell')!;
    // The list sits under the calendar's profile, whose lane it is.
    expect(cell.dataset.lane).toBe('profile:anna');
    expect($(titleOf(root, 'Call the dentist'), '.todo-label')).toBeNull();
  });

  it('follows Home Assistant’s color for the calendar as the registry changes it', async () => {
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'teal' } } }];
    const card = await mount({
      view: 'grid',
      todos: { sidebar: 'open' },
      entities: [{ entity: ANNA, accent_color: 'home-assistant' }, BEN],
      todo_lists: [{ entity: CHORES, link_calendar: ANNA }, SHOPPING],
    });
    const head = () =>
      $$(card.shadowRoot!, '.todo-sb-head').find((each) => text(each).includes('Chores'))!;
    await play(card);
    expect(ring($(head(), '.todo-dot'))).toBe('var(--teal-color)');
    // A new color in the registry, with no new `hass`.
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'red' } } }];
    onRegistryUpdated?.();
    await play(card);
    expect(ring($(head(), '.todo-dot'))).toBe('var(--red-color)');
  });
});
