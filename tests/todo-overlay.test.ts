/**
 * The full-size card of a card with to-do lists (spec §8.6), through the real overlay element and
 * the real `todos.js`: the opener is authoritative. Lists written only in `overlay:` activate
 * nothing, the overlay's own lists and lock never replace or widen the opener's, its `view` never
 * starts it on To-dos, its sidebar docks by its own width, and its add form opens on the opener's
 * mode and remembers nothing. Only Home Assistant is a fake.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import '../src/rendering/overlay';
import { choiceAt } from './helpers/choice';
import { templateConnection } from './helpers/template-connection';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import type * as PopoverModel from '../src/interaction/popover-model';
import { OVERLAY_TAG } from '../src/rendering/overlay';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import * as EntityColors from '../src/utils/entity-colors';
import * as Logger from '../src/utils/logger';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';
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
  fitToWidth(width: number): void;
  readonly effectiveView: string;
  updateComplete: Promise<unknown>;
};

type Dialog = Card & { showDialog(params: unknown): void };

const LISTS = {
  [CHORES]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Shopping' } },
};

/** Home Assistant with both lists and Anna's calendar, which takes new events. */
function home() {
  const fake = fakeTodoHass({ lists: LISTS });
  const created: Record<string, unknown>[] = [];
  const send = fake.hass.connection!.sendMessagePromise as (m: unknown) => Promise<unknown>;
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', supported_features: 7 },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
    callWS: (message: Record<string, unknown>) => {
      if (message.type === 'config/entity_registry/list') {
        return Promise.resolve(structuredClone(registryEntries));
      }
      if (message.type !== 'calendar/event/create') return send(message);
      created.push(message);
      return Promise.resolve(null);
    },
  } as unknown as Types.Hass;
  return { fake, hass, created };
}

type Home = ReturnType<typeof home>;

/** What Home Assistant's entity registry holds, and the card's subscription to its changes. */
let registryEntries: unknown[] = [];
let onRegistryUpdated: (() => void) | undefined;

/** Lets a home's connection report registry changes to the card, as Home Assistant's does. */
function withRegistry(at: Home): Home {
  const connection = at.hass.connection as unknown as Record<string, unknown>;
  const events = connection.subscribeEvents as (...args: unknown[]) => Promise<unknown>;
  connection.subscribeEvents = (callback: () => void, type: string) => {
    if (type === 'entity_registry_updated') onRegistryUpdated = callback;
    return events(callback, type);
  };
  return at;
}

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: Record<string, unknown> }>;

beforeEach(() => {
  registryEntries = [];
  onRegistryUpdated = undefined;
  EntityColors.resetEntityColors();
  requests = [];
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  recorder.uninstall();
});

const last = () => requests[requests.length - 1];
const all = (root: ParentNode | null | undefined, selector: string) => [
  ...(root?.querySelectorAll<HTMLElement>(selector) ?? []),
];
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

/** Every element's update, and `todos.js` landing for any card that asked for it. */
async function quiet(...elements: Card[]): Promise<void> {
  await settle(elements);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(elements);
}

/** Mounts the opener at a width, both lists delivered. */
async function mount(
  config: Record<string, unknown>,
  at: Home,
  width = 1200,
  onConnect?: (card: Card) => void,
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  onConnect?.(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await quiet(card);
  at.fake.push(CHORES, [pushed('w1', 'Water the plants', { due: '2026-11-21' })]);
  at.fake.push(SHOPPING, [pushed('m1', 'Milk', { due: '2026-11-21' })]);
  await settle([card]);
  return card;
}

/** Shows the last dialog asked for, as Home Assistant does. */
async function shown(card: Card, at: Home): Promise<Dialog> {
  const request = last();
  const element = document.createElement(request.dialogTag) as Dialog;
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await quiet(element, card);
  return element;
}

/** Opens the opener full size, and its card at a width. */
async function overlay(card: Card, at: Home, width = 1200): Promise<Card> {
  (card as unknown as { _openOverlay(): void })._openOverlay();
  expect(last().dialogTag).toBe(OVERLAY_TAG);
  const element = await shown(card, at);
  const inner = element.shadowRoot!.querySelector<Card>('calendar-card-pro-dev')!;
  inner.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  inner.fitToWidth(width);
  await quiet(inner, card);
  at.fake.push(CHORES, [pushed('w1', 'Water the plants', { due: '2026-11-21' })]);
  at.fake.push(SHOPPING, [pushed('m1', 'Milk', { due: '2026-11-21' })]);
  await quiet(inner, card);
  return inner;
}

/** The lists Home Assistant was asked to send, once each. */
const subscribed = (at: Home) => [...new Set(at.fake.subscriptions.map((each) => each.listId))];

/** This device's stored to-do choices, every card's. */
function stored(): Record<string, unknown>[] {
  const raw = JSON.parse(localStorage.getItem(TODO_CHOICE_STORAGE_KEY) ?? '{}') as object;
  const cards = Object.values(raw).find((member) => typeof member === 'object') ?? {};
  return Object.values(cards) as Record<string, unknown>[];
}

describe('the full-size card of a card with lists', () => {
  it('activates nothing for lists written only in its own block', async () => {
    const at = home();
    const card = await mount(
      { toolbar: { show: true }, overlay: { todo_lists: [CHORES], todos: { sidebar: 'open' } } },
      at,
    );
    const inner = await overlay(card, at);
    expect(last().dialogParams).not.toHaveProperty('todos');
    expect(vi.mocked(Loader.loadTodos)).not.toHaveBeenCalled();
    expect(subscribed(at)).toEqual([]);
    expect(all(inner.shadowRoot, '[class*="todo"]')).toEqual([]);
  });

  it('keeps the opener’s lists over the ones its block writes', async () => {
    const at = home();
    const card = await mount(
      { todo_lists: [CHORES], toolbar: { show: true }, overlay: { todo_lists: [SHOPPING] } },
      at,
    );
    const inner = await overlay(card, at);
    expect(subscribed(at)).toEqual([CHORES]);
    expect(all(inner.shadowRoot, '.todo-title').map(text)).not.toContain('Milk');
  });

  it('gives no setup guidance where its block leaves no calendar but the lists stay', async () => {
    // Backlog item 896: the guidance is for a card holding nothing, and this one holds a list.
    const at = home();
    const card = await mount(
      {
        entities: [ANNA],
        todo_lists: [CHORES],
        toolbar: { show: true },
        overlay: { entities: [] },
      },
      at,
    );
    const inner = await overlay(card, at);
    expect(subscribed(at)).toEqual([CHORES]);
    expect(inner.shadowRoot!.querySelector('.setup')).toBeNull();
  });

  it('takes a linked list’s label as the opener read it, whatever its own calendars', async () => {
    const at = home();
    const card = await mount(
      {
        entities: [{ entity: ANNA, label: '🧹' }],
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
        view: 'list',
        toolbar: { show: true },
        overlay: { entities: ['calendar.ben'] },
      },
      at,
    );
    const inner = await overlay(card, at);
    // Its sidebar names the list after the label its opener read.
    const head = all(inner.shadowRoot, '.todo-sb-head').find((each) =>
      text(each)?.includes('Chores'),
    );
    expect(text(head?.querySelector('.todo-head-label'))).toBe('🧹');
  });

  it('draws a linked list at its own scale, whatever the full-size card’s calendars set', async () => {
    const at = home();
    const size = (root: Card) =>
      // The overlay draws Grid, its default layout full size.
      all(root.shadowRoot, '.todo-cell-todo, .todo-grid-pill:not(.todo-grid-entry)').map((each) =>
        (each as HTMLElement).style.getPropertyValue('--calendar-card-font-size-event'),
      );
    const card = await mount(
      {
        entities: [{ entity: ANNA, text_scale: 2 }],
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
        view: 'list',
        toolbar: { show: true },
        overlay: { entities: [{ entity: ANNA, text_scale: 0.75 }] },
      },
      at,
    );
    expect(size(card)).toEqual(['28px']);
    const inner = await overlay(card, at);
    // The calendar's 2 is the list's own scale since the upgrade into profiles, so Grid's 12px at
    // 2, which the overlay's 0.75 for the calendar leaves alone (DESIGN A5).
    expect(size(inner)).toEqual(['24px']);
  });

  /** The ring color of the overlay's sidebar head for Chores. */
  const choresRing = (inner: Card) =>
    all(inner.shadowRoot, '.todo-sb-head')
      .find((each) => text(each)?.includes('Chores'))
      ?.querySelector<HTMLElement>('.todo-dot')
      ?.style.getPropertyValue('--calendar-card-todo-ring');

  it('updates inherited colors on both cards with one subscription per template', async () => {
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'teal' } } }];
    const at = withRegistry(home());
    const net = templateConnection(at.hass.connection);
    at.hass.connection = net.connection;
    const accent = '{{ states("sensor.calendar_color") }}';
    const icon = '{{ "rebeccapurple" }}';
    const card = await mount(
      {
        accent_color: 'home-assistant',
        entities: [
          { entity: ANNA, label: 'mdi:broom', accent_color: accent, label_icon_color: icon },
        ],
        todo_lists: [
          { entity: CHORES, link_calendar: ANNA },
          { entity: SHOPPING, link_calendar: ANNA, color: 'orange', label_icon_color: 'navy' },
        ],
        view: 'list',
        toolbar: { show: true },
        todos: { sidebar: 'open' },
        overlay: { entities: ['calendar.ben'], accent_color: 'gray' },
      },
      at,
    );
    const inner = await overlay(card, at);
    const paint = (surface: Card, name: string) => {
      const label = all(surface.shadowRoot, '.todo-sb-head')
        .find((head) => text(head)?.includes(name))
        ?.querySelector<HTMLElement>('.todo-head-label');
      return {
        accent: label?.style.getPropertyValue('--calendar-card-todo-ring'),
        icon: label?.querySelector('.label-icon')?.getAttribute('style'),
      };
    };
    expect(paint(inner, 'Chores')).toEqual({ accent: 'var(--teal-color)', icon: null });
    expect(net.requests.map((request) => request.template)).toEqual([accent, icon]);

    net.requests[0].push({ result: '#3f51b5' });
    net.requests[1].push({ result: 'rebeccapurple' });
    await quiet(card, inner);
    for (const surface of [card, inner]) {
      expect(paint(surface, 'Chores')).toEqual({
        accent: '#3f51b5',
        icon: 'color: rebeccapurple;',
      });
      expect(paint(surface, 'Shopping')).toEqual({ accent: 'orange', icon: 'color: navy;' });
    }

    card.remove();
    net.requests[0].push({ result: 'purple' });
    await quiet(inner);
    expect(paint(inner, 'Chores').accent).toBe('purple');
    expect(net.requests[0].close).not.toHaveBeenCalled();
  });

  it('keeps a linked list on its opener’s Home Assistant color, whatever the overlay’s accent', async () => {
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'teal' } } }];
    const at = withRegistry(home());
    const card = await mount(
      {
        accent_color: 'home-assistant',
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
        view: 'list',
        toolbar: { show: true },
        overlay: { accent_color: 'red' },
      },
      at,
    );
    const inner = await overlay(card, at);
    expect(choresRing(inner)).toBe('var(--teal-color)');
  });

  it('repaints a linked list as the registry changes its opener’s calendar', async () => {
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'teal' } } }];
    const at = withRegistry(home());
    const card = await mount(
      {
        entities: [{ entity: ANNA, accent_color: 'home-assistant' }],
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
        view: 'list',
        toolbar: { show: true },
        overlay: { entities: ['calendar.ben'] },
      },
      at,
    );
    const inner = await overlay(card, at);
    expect(choresRing(inner)).toBe('var(--teal-color)');
    // Only the registry moves, with no new `hass`.
    registryEntries = [{ entity_id: ANNA, options: { calendar: { color: 'red' } } }];
    onRegistryUpdated?.();
    await quiet(inner, card);
    expect(choresRing(inner)).toBe('var(--red-color)');
  });

  it('redraws a linked list’s picture as its person changes, a person only its opener names', async () => {
    const at = home();
    const person = (picture: string) => ({
      entity_id: 'person.anna',
      state: 'home',
      attributes: { friendly_name: 'Anna', entity_picture: picture },
      last_changed: '2026-11-20T08:00:00Z',
    });
    (at.hass.states as Record<string, unknown>)['person.anna'] = person('/anna-1.png');
    const card = await mount(
      {
        entities: [{ entity: ANNA, label: 'person.anna' }],
        todo_lists: [{ entity: CHORES, link_calendar: ANNA }],
        view: 'list',
        toolbar: { show: true },
        overlay: { entities: ['calendar.ben'] },
      },
      at,
    );
    const inner = await overlay(card, at);
    const picture = () =>
      all(inner.shadowRoot, '.todo-sb-head')
        .find((each) => text(each)?.includes('Chores'))
        ?.querySelector('img')
        ?.getAttribute('src');
    expect(picture()).toBe('/anna-1.png');
    inner.hass = {
      ...at.hass,
      states: { ...at.hass.states, 'person.anna': person('/anna-2.png') },
    } as Types.Hass;
    await quiet(inner, card);
    expect(picture()).toBe('/anna-2.png');
  });

  it('draws a list’s own lane as the opener reads it, whatever lists its block writes', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [{ entity: CHORES, lane: 'Household' }],
        view: 'list',
        lanes: true,
        toolbar: { show: true },
        overlay: {
          view: 'list',
          todo_lists: [
            { entity: SHOPPING, lane: 'Errands' },
            { entity: CHORES, lane: 'Garden' },
          ],
        },
      },
      at,
    );
    const inner = await overlay(card, at);
    expect(all(inner.shadowRoot, '.lane-header').map((head) => head.dataset.lane)).toEqual([
      'profile:anna',
      'Household',
    ]);
    // Its width is fitted for the lanes it draws, the opener's.
    const fitted = (inner as unknown as { _fitConfig: Types.Config })._fitConfig;
    expect(ViewConfig.laneFit(fitted, 'list')?.count).toBe(2);
  });

  it('adds a to-do from a press in a list’s own lane, as its opener does, and remembers none', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [CHORES, { entity: SHOPPING, lane: 'Household' }],
        view: 'list',
        lanes: true,
        day_tap_action: { action: 'add-event' },
        toolbar: { show: true },
        overlay: { view: 'list' },
      },
      at,
    );
    const inner = await overlay(card, at);
    const cell = all(inner.shadowRoot, '.lane-cell[data-lane="Household"]').pop()!;
    for (const type of ['pointerdown', 'pointerup']) {
      cell.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
          pointerId: 1,
          button: 0,
          isPrimary: true,
          pointerType: 'mouse',
          clientX: 10,
          clientY: 10,
        }),
      );
    }
    await settle([inner]);
    const params = last().dialogParams as unknown as PopoverModel.PopoverParams;
    expect(params.shared?.mode).toBe('todo');
    const form = await shown(inner, at);
    const root = form.shadowRoot!;
    expect(choiceAt(root, '.cell.calendar')?.value).toBe(SHOPPING);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Bins out';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([form, inner]);
    all(root, '.foot button')
      .find((each) => text(each) === 'Add')!
      .click();
    await settle([form, inner]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({ service: 'add_item', target: { entity_id: SHOPPING } }),
    ]);
    at.fake.calls[0].resolve();
    await settle([form, inner]);
    expect(localStorage.getItem(TODO_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('draws no lane for lists only its block writes, on an opener without lists', async () => {
    const at = home();
    const card = await mount(
      {
        view: 'list',
        lanes: true,
        toolbar: { show: true },
        overlay: { view: 'list', todo_lists: [{ entity: CHORES, lane: 'Ghost' }] },
      },
      at,
    );
    const inner = await overlay(card, at);
    expect(all(inner.shadowRoot, '.lane-header').map((head) => head.dataset.lane)).toEqual([
      'profile:anna',
    ]);
    const fitted = (inner as unknown as { _fitConfig: Types.Config })._fitConfig;
    expect(ViewConfig.laneFit(fitted, 'list')?.count).toBe(1);
  });

  it('keeps the opener’s lock under a block that would lift it', async () => {
    const at = home();
    const open = async (lock: Record<string, unknown>) => {
      document.body.replaceChildren();
      const card = await mount(
        {
          todo_lists: [CHORES],
          toolbar: { show: true },
          todos: lock,
          overlay: { view: 'list', todos: { allow_delete: true } },
        },
        at,
      );
      const inner = await overlay(card, at);
      const row = all(inner.shadowRoot, '.todo-row').find(
        (each) => text(each.querySelector('.todo-title')) === 'Water the plants',
      );
      row!.querySelector<HTMLElement>('.todo-body')!.click();
      await settle([inner]);
      return all((await shown(inner, at)).shadowRoot, 'button').map(text);
    };
    // Unlocked, the details offer Delete; locked on the opener, they do not.
    expect(await open({})).toContain('Delete');
    expect(await open({ allow_delete: false })).not.toContain('Delete');
  });

  it.each([
    [undefined, true, true],
    [{ allow_edit: false, allow_delete: true }, false, true],
    [{ allow_edit: true, allow_delete: false }, true, false],
  ] as const)(
    'inherits the opener’s lists and lock before its runtime arrives (%j)',
    async (todos, edit, remove) => {
      const at = home();
      const card = await mount(
        {
          todo_lists: [CHORES, SHOPPING],
          todos,
          overlay: {
            view: 'list',
            todo_lists: [{ entity: CHORES, name: 'Errands', show_in_calendar: false }],
            todos: { allow_edit: !edit, allow_delete: !remove },
          },
        },
        at,
        1200,
        (card) => {
          expect((card as unknown as { _todos?: unknown })._todos).toBeUndefined();
          (card as unknown as { _openOverlay(): void })._openOverlay();
        },
      );
      expect(last().dialogTag).toBe(OVERLAY_TAG);
      const outer = await shown(card, at);
      const inner = outer.shadowRoot!.querySelector<Card>('calendar-card-pro-dev')!;
      inner.addEventListener('show-dialog', (ev) =>
        requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
      );
      inner.fitToWidth(1200);
      await quiet(inner);
      const rows = all(inner.shadowRoot, '.todo-row');
      expect(rows.map((each) => text(each.querySelector('.todo-title')))).toContain('Milk');
      const row = rows.find(
        (each) => text(each.querySelector('.todo-title')) === 'Water the plants',
      );
      row!.querySelector<HTMLElement>('.todo-body')!.click();
      await settle([inner]);
      const details = (await shown(inner, at)).shadowRoot!;
      const buttons = all(details, 'button').map(text);
      expect([!!details.querySelector('textarea.title'), buttons.includes('Delete')]).toEqual([
        edit,
        remove,
      ]);
    },
  );

  it('opens Grid, saying so, where its block names no layout', async () => {
    const at = home();
    const warn = vi.spyOn(Logger, 'warn');
    for (const view of ['todos', 'week']) {
      document.body.replaceChildren();
      const card = await mount(
        {
          config_version: 8,
          entities: undefined,
          profiles: [{ id: 'home', calendars: ['calendar.family'], todo_lists: [CHORES] }],
          toolbar: { show: true },
          overlay: { view },
        },
        at,
      );
      const inner = await overlay(card, at);
      expect(inner.effectiveView, view).toBe('grid');
      expect(inner.shadowRoot!.querySelector('.todo-view')).toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`overlay.view: "${view}"`));
    }
  });

  it('opens on To-dos from a card that shows them, unless its views leave them out', async () => {
    const at = home();
    const V8 = { config_version: 8, entities: undefined };
    const profiles = [{ id: 'home', calendars: ['calendar.family'], todo_lists: [CHORES] }];
    const card = { ...V8, profiles, view: 'todos', toolbar: { show: true } };
    const cases: [Record<string, unknown>, boolean][] = [
      [card, true],
      [{ ...card, overlay: { view: 'month', views: ['month', 'todos'] } }, true],
      [{ ...card, overlay: { views: ['agenda', 'time_grid'] } }, false],
      // The same card before v8, whose switcher's list said so.
      [
        {
          todo_lists: [CHORES],
          view: 'todos',
          toolbar: { show: true },
          overlay: { toolbar: { view_switcher_layouts: ['list', 'grid'] } },
        },
        false,
      ],
    ];
    for (const [config, shows] of cases) {
      document.body.replaceChildren();
      const opener = await mount(config, at);
      expect(opener.shadowRoot!.querySelector('.todo-view')).not.toBeNull();
      const inner = await overlay(opener, at);
      expect([config, !!inner.shadowRoot!.querySelector('.todo-view')]).toEqual([config, shows]);
    }
  });

  it('announces a refused check-off on the opener after full size closes', async () => {
    const at = home();
    const card = await mount({ todo_lists: [CHORES], view: 'todos' }, at);
    const inner = await overlay(card, at);
    inner.shadowRoot!.querySelector<HTMLInputElement>('.todo-view input.todo-ring')!.click();
    await quiet(inner, card);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls[0]?.message.service_data).toEqual({ item: 'w1', status: 'completed' });

    document.body
      .querySelector<HTMLElement & { closeDialog(): boolean }>(OVERLAY_TAG)!
      .closeDialog();
    document.body.querySelector(OVERLAY_TAG)?.remove();
    expect(inner.isConnected).toBe(false);
    at.fake.calls[0].reject({ code: 'service_validation_error', message: 'Locked' });
    await quiet(card);
    expect(text(card.shadowRoot!.querySelector('.todo-status'))).toBe(
      'Water the plants: Not saved: Locked',
    );
  });

  it('announces a refused quick add on the opener after full size closes', async () => {
    const at = home();
    const card = await mount(
      { todo_lists: [CHORES], view: 'todos', toolbar: { show: true }, overlay: { view: 'todos' } },
      at,
    );
    const inner = await overlay(card, at);
    inner
      .shadowRoot!.querySelector<HTMLElement>(`.todo-rail-row[data-at="list:${CHORES}"]`)!
      .click();
    await quiet(inner, card);
    const field = inner.shadowRoot!.querySelector<HTMLTextAreaElement>('.todo-add-field')!;
    field.focus();
    field.value = 'Bins in';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await quiet(inner, card);
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await quiet(inner, card);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'Bins in' }]);

    document.body
      .querySelector<HTMLElement & { closeDialog(): boolean }>(OVERLAY_TAG)!
      .closeDialog();
    document.body.querySelector(OVERLAY_TAG)?.remove();
    expect(inner.isConnected).toBe(false);
    at.fake.calls[0].reject({ code: 'service_validation_error', message: 'Locked' });
    await quiet(card);
    expect(text(card.shadowRoot!.querySelector('.todo-status'))).toBe('Bins in: Not saved: Locked');
  });

  it('announces Remove Completed Items’ count on the opener after full size closes', async () => {
    const at = home();
    const card = await mount(
      { todo_lists: [CHORES], view: 'todos', toolbar: { show: true }, overlay: { view: 'todos' } },
      at,
    );
    const inner = await overlay(card, at);
    const items = [
      pushed('w1', 'Water the plants', { due: '2026-11-21' }),
      pushed('c1', 'Clean the windows', { status: 'completed' }),
    ];
    at.fake.push(CHORES, items);
    await quiet(inner, card);
    inner.shadowRoot!.querySelector<HTMLElement>('.todo-rail [data-at="completed"]')!.click();
    await quiet(inner, card);
    inner.shadowRoot!.querySelector<HTMLElement>(`.todo-clear[data-list="${CHORES}"]`)!.click();
    await quiet(inner, card);
    inner.shadowRoot!.querySelector<HTMLElement>('.todo-danger')!.click();
    await quiet(inner, card);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'c1' }]);

    document.body
      .querySelector<HTMLElement & { closeDialog(): boolean }>(OVERLAY_TAG)!
      .closeDialog();
    document.body.querySelector(OVERLAY_TAG)?.remove();
    expect(inner.isConnected).toBe(false);
    at.fake.calls[0].resolve(null);
    at.fake.push(CHORES, [items[0]]);
    await quiet(card);
    expect(text(card.shadowRoot!.querySelector('.todo-status'))).toBe('Removed 1 of 1');
  });

  it('opens a card without lists on what an unknown block view always opened on', async () => {
    const at = home();
    const card = await mount(
      { view: 'list', toolbar: { show: true }, overlay: { view: 'todos' } },
      at,
    );
    const inner = await overlay(card, at);
    expect(inner.effectiveView).toBe('list');
  });

  it('docks the opener’s open sidebar only where its own frame fits one', async () => {
    const at = home();
    // Closed as configured, opened here with ◧: the overlay takes the opener's state, not its
    // configuration's. In List, which keeps its form beside a sidebar at either width.
    const card = await mount(
      {
        todo_lists: [CHORES],
        view: 'list',
        toolbar: { show: true },
        todos: { sidebar: 'closed' },
        overlay: { view: 'list' },
      },
      at,
    );
    expect(card.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    card.shadowRoot!.querySelector<HTMLElement>('.todos-button')!.click();
    await settle([card]);
    expect(card.shadowRoot!.querySelector('.todo-sidebar')).not.toBeNull();
    // It hands its own width over, so the overlay is never narrower than it while it docked one.
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ width: 1119.2 } as DOMRect);
    const phone = await overlay(card, at, 390);
    expect((last().dialogParams.todos as TodoConfig.OverlayTodos).sidebarOpen).toBe(true);
    expect(last().dialogParams).toHaveProperty('dockWidth', 1119.2);
    expect(phone.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    document.body.querySelector(OVERLAY_TAG)?.remove();
    const wide = await overlay(card, at, 1100);
    expect(wide.shadowRoot!.querySelector('.todo-sidebar')).not.toBeNull();
  });

  it('inherits the preferred sidebar width, clamps it to the Full Size frame, and keeps changes temporary', async () => {
    const at = home();
    const config = {
      todo_lists: [CHORES],
      view: 'list',
      toolbar: { show: true },
      todos: { sidebar_width: 305 },
      overlay: { view: 'list' },
    };
    const card = await mount(config, at);
    const width = (target: Card) =>
      target.shadowRoot!.querySelector<HTMLElement>('.todo-sidebar')?.style.inlineSize;
    const key = async (target: Card, name: string) => {
      target
        .shadowRoot!.querySelector('.todo-resize')!
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
        );
      await quiet(target);
    };
    await key(card, 'End');
    expect(width(card)).toBe('440px');
    const inner = await overlay(card, at, 760);
    expect(width(inner)).toBe('320px');
    inner.fitToWidth(1200);
    await quiet(inner);
    expect(width(inner)).toBe('440px');
    await key(inner, 'Home');
    expect(width(inner)).toBe('180px');
    expect(width(card)).toBe('440px');
    document.body.querySelector(OVERLAY_TAG)?.remove();
    vi.advanceTimersByTime(400);
    const restored = await mount(config, at);
    expect(width(restored)).toBe('440px');
  });

  it('docks beside its Grid with the days the calendar column fits, fewer than across it', async () => {
    const at = home();
    const days = (card: Card) => all(card.shadowRoot, '.grid-day-header').length;
    const config = { view: 'list', toolbar: { show: true }, overlay: { days_to_show: 7 } };
    const plain = await overlay(await mount(config, at), at, 1000);
    expect(plain.effectiveView).toBe('grid');
    expect(plain.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    const across = days(plain);
    document.body.replaceChildren();
    const inner = await overlay(await mount({ ...config, todo_lists: [CHORES] }, at), at, 1000);
    expect(inner.effectiveView).toBe('grid');
    expect(inner.shadowRoot!.querySelector('.todo-sidebar')).not.toBeNull();
    expect(days(inner)).toBeGreaterThan(0);
    expect(days(inner)).toBeLessThan(across);
  });

  it('keeps the opener’s open sidebar where its own toolbar draws no sidebar button', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [CHORES],
        view: 'list',
        toolbar: { show: true },
        todos: { sidebar: 'closed' },
        overlay: { view: 'list', toolbar: { show: false } },
      },
      at,
    );
    card.shadowRoot!.querySelector<HTMLElement>('.todos-button')!.click();
    await settle([card]);
    const inner = await overlay(card, at, 1100);
    expect(inner.shadowRoot!.querySelector('.todos-button')).toBeNull();
    expect(inner.shadowRoot!.querySelector('.todo-sidebar')).not.toBeNull();
  });

  it('decides its sidebar as a card does where the opener docks none', async () => {
    const at = home();
    // A narrow Month docks no sidebar; the full-size List has room, and opens one as a card would.
    const card = await mount(
      { todo_lists: [CHORES], view: 'month', toolbar: { show: true }, overlay: { view: 'list' } },
      at,
      400,
    );
    expect(card.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    const inner = await overlay(card, at, 1100);
    expect(last().dialogParams.todos).not.toHaveProperty('sidebarOpen');
    expect(last().dialogParams).not.toHaveProperty('dockWidth');
    expect(inner.shadowRoot!.querySelector('.todo-sidebar')).not.toBeNull();
  });

  it('keeps the sidebar’s mode chosen here through its To-dos view and back, storing none', async () => {
    const at = home();
    const card = await mount(
      { todo_lists: [CHORES], view: 'month', toolbar: { show: true }, overlay: { view: 'month' } },
      at,
    );
    const inner = await overlay(card, at, 1200);
    const press = async (selector: string) => {
      const target = inner.shadowRoot!.querySelector<HTMLElement>(selector);
      expect(target, selector).not.toBeNull();
      target!.click();
      await quiet(inner, card);
    };
    const mode = () =>
      inner.shadowRoot!.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]')?.dataset
        .mode;
    expect(mode()).toBe('lists');
    await press('.todo-sb-segment[data-mode="today"]');
    expect(mode()).toBe('today');
    await press('.view-switcher-segment[data-view="todos"]');
    expect(inner.shadowRoot!.querySelector('.todo-view-surface')).not.toBeNull();
    await press('.view-switcher-segment[data-view="month"]');
    expect(mode()).toBe('today');
    expect(stored().some((choice) => 'sidebarMode' in choice)).toBe(false);
  });

  it('shows the list its opener shows alone, and keeps another chosen here to itself', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [CHORES, SHOPPING],
        view: 'month',
        toolbar: { show: true },
        todos: { sidebar_list_switcher: true },
        overlay: { view: 'month' },
      },
      at,
    );
    const choice = (root: Card, name: string) =>
      all(root.shadowRoot, '.todo-sb-choice').find((each) => text(each)?.includes(name))!;
    const pressed = (root: Card) =>
      root.shadowRoot!.querySelector<HTMLElement>('.todo-sb-choice[aria-pressed="true"]')?.dataset
        .choice;
    choice(card, 'Shopping').click();
    await quiet(card);
    const kept = stored().map((each) => each.sidebarList);
    expect(kept).toContain(`list:${SHOPPING}`);
    const inner = await overlay(card, at, 1200);
    expect(pressed(inner)).toBe(`list:${SHOPPING}`);
    choice(inner, 'Chores').click();
    await quiet(inner, card);
    expect(pressed(inner)).toBe(`list:${CHORES}`);
    expect(pressed(card)).toBe(`list:${SHOPPING}`);
    expect(stored().map((each) => each.sidebarList)).toEqual(kept);
  });

  it('starts its sidebar over on Reset, not on the opener’s mode', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [CHORES],
        view: 'month',
        toolbar: { show: true, reset: true },
        overlay: { view: 'month' },
      },
      at,
    );
    card.shadowRoot!.querySelector<HTMLElement>('.todo-sb-segment[data-mode="today"]')!.click();
    await quiet(card);
    const inner = await overlay(card, at, 1200);
    const mode = () =>
      inner.shadowRoot!.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]')?.dataset
        .mode;
    expect(mode()).toBe('today');
    const reset = inner.shadowRoot!.querySelector<HTMLElement>('.reset-button');
    expect(reset).not.toBeNull();
    reset!.click();
    await quiet(inner, card);
    expect(mode()).toBe('lists');
  });

  it('opens its add form on the opener’s mode, and remembers none', async () => {
    const at = home();
    const card = await mount({ todo_lists: [CHORES], view: 'list', toolbar: { show: true } }, at);
    // An Add in To-do mode on the opener: the mode it remembers.
    card.shadowRoot!.querySelector<HTMLElement>('.add-event-button')!.click();
    await settle([card]);
    const form = await shown(card, at);
    const mode = (root: ShadowRoot, words: string) =>
      all(root, '.todo-add-switch button').find((each) => text(each) === words)!;
    mode(form.shadowRoot!, 'To-do').click();
    await settle([form, card]);
    const title = form.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Bins out';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([form, card]);
    all(form.shadowRoot, '.foot button')
      .find((each) => text(each) === 'Add')!
      .click();
    await settle([form, card]);
    at.fake.calls[0].resolve();
    await settle([form, card]);
    expect(stored()).toEqual([expect.objectContaining({ add: 'todo' })]);
    const before = localStorage.getItem(TODO_CHOICE_STORAGE_KEY);

    const inner = await overlay(card, at);
    expect((last().dialogParams.todos as TodoConfig.OverlayTodos).addMode).toBe('todo');
    inner.shadowRoot!.querySelector<HTMLElement>('.add-event-button')!.click();
    await settle([inner]);
    const params = last().dialogParams as unknown as PopoverModel.PopoverParams;
    expect(params.shared?.mode).toBe('todo');
    // An event added from the overlay changes nothing this device remembers.
    const sheet = await shown(inner, at);
    mode(sheet.shadowRoot!, 'Event').click();
    await settle([sheet, inner]);
    const eventTitle = sheet.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    eventTitle.value = 'Swimming';
    eventTitle.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([sheet, inner]);
    all(sheet.shadowRoot, '.foot button')
      .find((each) => text(each) === 'Add')!
      .click();
    await settle([sheet, inner]);
    expect(at.created).toHaveLength(1);
    expect(localStorage.getItem(TODO_CHOICE_STORAGE_KEY)).toBe(before);
  });

  it('hands a draft typed in its add row back to its opener when it closes (backlog item 543)', async () => {
    const at = home();
    const card = await mount(
      {
        todo_lists: [CHORES],
        view: 'todos',
        toolbar: { show: true },
        overlay: { view: 'todos' },
      },
      at,
    );
    const onChores = async (host: Card) => {
      host
        .shadowRoot!.querySelector<HTMLElement>(`.todo-rail-row[data-at="list:${CHORES}"]`)!
        .click();
      await quiet(host, card);
    };
    const field = (host: Card) =>
      host.shadowRoot!.querySelector<HTMLTextAreaElement>('.todo-add-field')!;
    await onChores(card);
    const inner = await overlay(card, at);
    await onChores(inner);
    field(inner).focus();
    field(inner).value = 'Bins in';
    field(inner).dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await quiet(inner, card);
    // The opener draws it at once, the overlay over it; and it outlives the overlay.
    expect(field(card).value).toBe('Bins in');
    document.body
      .querySelector<HTMLElement & { closeDialog(): boolean }>(OVERLAY_TAG)!
      .closeDialog();
    document.body.querySelector(OVERLAY_TAG)?.remove();
    await quiet(card);
    expect(field(card).value).toBe('Bins in');
    expect(card.shadowRoot!.querySelector('.todo-add-row')!.classList.contains('open')).toBe(true);
    // Sending it there lets it go for both.
    field(card).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await quiet(card);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([{ item: 'Bins in' }]);
    expect(field(card).value).toBe('');
  });
});

describe('a card with no calendars, full size (backlog item 641)', () => {
  it('draws its to-dos whatever layouts its overlay’s switcher writes', async () => {
    const at = home();
    const card = await mount(
      {
        entities: [],
        todo_lists: [CHORES],
        overlay: { toolbar: { view_switcher_layouts: ['grid', 'month'] } },
      },
      at,
    );
    expect(card.shadowRoot!.querySelector('.todo-view')).not.toBeNull();
    const inner = await overlay(card, at);
    expect(inner.shadowRoot!.querySelector('.todo-view')).not.toBeNull();
    expect(text(inner.shadowRoot!.querySelector('.todo-view .todo-title'))).toBe(
      'Water the plants',
    );
  });
});
