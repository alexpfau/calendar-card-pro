/**
 * A to-do list that belongs to a calendar (`link_calendar`) shares that calendar's filter chip, a
 * person's, and the filter's menu splits the person into their calendar and each of their lists
 * (backlog item 563). The ids the filter hides, and where they are remembered, are as they were.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as OverlayConfig from '../src/config/overlay';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as TodoLists from '../src/todos/config';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';

// The card's own load of todos.js never settles here, so the lists are named and colored from
// the configuration, as a card is before todos.js arrives.
vi.mock('../src/utils/todos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/todos-loader')>()),
  loadTodos: () => new Promise(() => {}),
}));

// Nor does a card wait for that load before it first draws (`FIRST_PAINT_HOLD`), which here
// would be a wait of the whole hold on every mount: these tests hand the card its runtime.
const HOLD = Constants.TIMING.FIRST_PAINT_HOLD;
beforeAll(() => {
  Constants.TIMING.FIRST_PAINT_HOLD = 0;
});
afterAll(() => {
  Constants.TIMING.FIRST_PAINT_HOLD = HOLD;
});

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const LEO = 'calendar.leo';
const CHORES = 'todo.anna_chores';
const HOMEWORK = 'todo.homework';
const BEN_LIST = 'todo.ben';
const LEO_LIST = 'todo.leo';
const GROCERIES = 'todo.groceries';
const LANE = 'todo.lane';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  requestUpdate(): void;
};

/** A Home Assistant that refuses every subscription and returns no events, Anna signed in. */
function hass(): Types.Hass {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: '0',
    attributes: { friendly_name: name, supported_features: 127 },
    last_changed: '2026-11-20T08:00:00Z',
  });
  const ids: [string, string][] = [
    [ANNA, 'Anna'],
    [BEN, 'Ben'],
    [LEO, 'Leo'],
    [CHORES, 'Anna'],
    [HOMEWORK, 'Homework'],
    [BEN_LIST, 'Ben'],
    [LEO_LIST, 'Leo'],
    [GROCERIES, 'Groceries'],
    [LANE, 'Lane'],
  ];
  return {
    states: Object.fromEntries(ids.map(([id, name]) => [id, state(id, name)])),
    user: { id: 'u-anna' },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
      addEventListener: () => {},
    },
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/**
 * Anna with two lists of hers, Ben left out of the filter, Leo hidden from this viewer while his
 * list's own conditions, which replace his calendar's, show it.
 */
const ENTITIES = [
  ANNA,
  { entity: BEN, show_in_legend: false },
  { entity: LEO, visibility: [{ condition: 'user', users: ['u-ben'] }] },
];
const TODO_LISTS = [
  { entity: CHORES, name: 'Anna', link_calendar: ANNA },
  { entity: HOMEWORK, name: 'Homework', link_calendar: ANNA },
  { entity: BEN_LIST, name: 'Ben', link_calendar: BEN },
  {
    entity: LEO_LIST,
    name: 'Leo',
    link_calendar: LEO,
    visibility: [{ condition: 'user', users: ['u-anna'] }],
  },
  { entity: GROCERIES, name: 'Groceries' },
  { entity: LANE, name: 'Lane', lane: ANNA },
];
const CHIPS = { toolbar: { show: true, legend: 'chips' } };
const MENU = { toolbar: { show: true, legend: 'menu' } };

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card at a width, its first measurement delivered and settled. */
async function mount(config: Record<string, unknown>, width = 1400): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: ENTITIES,
    todo_lists: TODO_LISTS,
    ...config,
  });
  card.hass = hass();
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const chip = (card: Card, id: string) => $(card, `.legend-chip[data-calendar="${id}"]`)!;
const dialog = (card: Card) => $<HTMLDialogElement>(card, 'dialog.legend-menu')!;
const head = (card: Card, id: string) =>
  $<HTMLInputElement>(card, `.legend-menu-row[data-person="${id}"] input`)!;
const disclose = (card: Card) => $<HTMLButtonElement>(card, '.legend-menu-disclose')!;
const split = (card: Card) =>
  $$(card, '.legend-menu-split .legend-menu-row').map((row) => [
    row.textContent!.trim(),
    row.dataset.calendar,
    row.querySelector('input')!.checked,
  ]);
const hidden = (card: Card) =>
  [...(card as unknown as { _hiddenCalendars: Set<string> })._hiddenCalendars].sort();

async function press(card: Card, element: HTMLElement): Promise<void> {
  element.click();
  await settle([card]);
}

/** The lists the device remembers as hidden, every card's entry together. */
function storedLists(): unknown[] {
  const text = localStorage.getItem(TODO_CHOICE_STORAGE_KEY);
  if (text === null) return [];
  const value = JSON.parse(text) as Record<string, unknown>;
  const cards = Object.values(value).find((member) => typeof member === 'object') as object;
  return Object.values(cards).flatMap(
    (entry) => (entry as { hiddenLists?: unknown[] }).hiddenLists ?? [],
  );
}

describe('a list that belongs to a calendar, in the filter', () => {
  it('shares its calendar’s chip; a list whose calendar has no chip here keeps its own', async () => {
    const card = await mount(CHIPS);
    const chips = $$(card, '.legend-chip').map((element) => [
      element.dataset.calendar,
      element.textContent!.trim(),
      element.className,
      element.getAttribute('role'),
      element.getAttribute('aria-checked') ?? element.getAttribute('aria-pressed'),
    ]);
    expect(chips).toEqual([
      [ANNA, 'Anna', 'legend-chip person', 'checkbox', 'true'],
      // Ben is left out of the filter and Leo is hidden from this viewer, so their lists keep
      // chips of their own, as do a list linked to nobody and one tied by its lane alone.
      [BEN_LIST, 'Ben', 'legend-chip todo-list', null, 'true'],
      [LEO_LIST, 'Leo', 'legend-chip todo-list', null, 'true'],
      [GROCERIES, 'Groceries', 'legend-chip todo-list', null, 'true'],
      [LANE, 'Lane', 'legend-chip todo-list', null, 'true'],
    ]);
    // A person's chip is named for the person alone, and its state is its checkedness.
    expect(chip(card, ANNA).hasAttribute('aria-pressed')).toBe(false);
    expect(chip(card, ANNA).hasAttribute('aria-description')).toBe(false);
  });

  it('filters calendars independently when beta YAML gives them the same group', async () => {
    const card = await mount({
      ...CHIPS,
      entities: [
        { entity: ANNA, group: 'Family', event_type: 'timed' },
        { entity: ANNA, group: 'Other', event_type: 'all_day' },
        { entity: BEN, group: 'Family' },
      ],
      todo_lists: [],
    });

    expect($$(card, '.legend-chip').map((element) => element.dataset.calendar)).toEqual([
      ANNA,
      BEN,
    ]);
    await press(card, chip(card, ANNA));
    expect(chip(card, ANNA).getAttribute('aria-pressed')).toBe('false');
    expect(chip(card, BEN).getAttribute('aria-pressed')).toBe('true');
  });

  it('shows or hides a person with one press: all of them unless all of them show', async () => {
    const card = await mount(CHIPS);
    await press(card, chip(card, ANNA));
    expect(hidden(card)).toEqual([ANNA, CHORES, HOMEWORK].sort());
    expect(chip(card, ANNA).getAttribute('aria-checked')).toBe('false');
    expect(chip(card, ANNA).className).toBe('legend-chip hidden-calendar person todos-off');
    // Each id stays where it always was: the lists in the to-do choice.
    expect(storedLists().sort()).toEqual([CHORES, HOMEWORK].sort());
    await press(card, chip(card, ANNA));
    expect(hidden(card)).toEqual([]);
    expect(chip(card, ANNA).getAttribute('aria-checked')).toBe('true');
    // Partly shown either way, a press shows all of them.
    for (const part of [CHORES, ANNA]) {
      (card as unknown as { _showCalendars(ids: string[], shown: boolean): void })._showCalendars(
        [part],
        false,
      );
      await settle([card]);
      expect(chip(card, ANNA).getAttribute('aria-checked')).toBe('mixed');
      await press(card, chip(card, ANNA));
      expect(hidden(card)).toEqual([]);
    }
  });

  it('splits a person in the menu into their calendar and each list, named', async () => {
    const card = await mount(MENU);
    await press(card, $(card, '.legend-button')!);
    expect(dialog(card).open).toBe(true);
    // Folded while fully shown; a button of its own opens it.
    expect(disclose(card).getAttribute('aria-expanded')).toBe('false');
    expect(disclose(card).getAttribute('aria-label')).toBe('Anna');
    expect(split(card)).toEqual([]);
    await press(card, disclose(card));
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    expect($(card, '.legend-menu-split')!.getAttribute('aria-label')).toBe('Anna');
    // A list named as its person reads To-dos; another keeps its name.
    expect(split(card)).toEqual([
      ['Calendar', ANNA, true],
      ['To-dos', CHORES, true],
      ['Homework', HOMEWORK, true],
    ]);
    // Their to-dos alone, hidden: the person is partly shown, the ring stays while Homework shows.
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    expect(head(card, ANNA).indeterminate).toBe(true);
    expect(split(card)).toEqual([
      ['Calendar', ANNA, true],
      ['To-dos', CHORES, false],
      ['Homework', HOMEWORK, true],
    ]);
    await press(card, $(card, `.legend-menu-split [data-calendar="${HOMEWORK}"] input`)!);
    expect(hidden(card)).toEqual([CHORES, HOMEWORK].sort());
    // The split stays open while it is used, mixed or not.
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    await press(card, $(card, `.legend-menu-split [data-calendar="${HOMEWORK}"] input`)!);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    // Its own checkbox, from partly shown, shows all of them.
    await press(card, $(card, `.legend-menu-split [data-calendar="${ANNA}"] input`)!);
    expect(head(card, ANNA).indeterminate).toBe(true);
    await press(card, head(card, ANNA));
    expect(hidden(card)).toEqual([]);
    expect([head(card, ANNA).checked, head(card, ANNA).indeterminate]).toEqual([true, false]);
    expect(dialog(card).open).toBe(true);
  });

  it('opens a person partly shown on this device by itself, and draws them so', async () => {
    const first = await mount(CHIPS);
    (first as unknown as { _showCalendars(ids: string[], shown: boolean): void })._showCalendars(
      [CHORES],
      false,
    );
    await settle([first]);
    first.remove();
    // The same configuration again, as after a reload: it reads what the device remembers.
    const card = await mount(CHIPS);
    expect(hidden(card)).toEqual([CHORES]);
    expect(chip(card, ANNA).getAttribute('aria-checked')).toBe('mixed');
    // Homework still shows, so the ring does too.
    expect(chip(card, ANNA).classList.contains('todos-off')).toBe(false);
    await press(card, $(card, '.legend-button')!);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    expect(head(card, ANNA).indeterminate).toBe(true);
    // Shown in full again from inside it, the split stays where the viewer is working.
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    expect(head(card, ANNA).indeterminate).toBe(false);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
  });

  it('covers a person’s lists with Show all and Hide all', async () => {
    const card = await mount(MENU);
    await press(card, $(card, '.legend-button')!);
    await press(card, $(card, '[data-action="hide-all"]')!);
    expect(hidden(card)).toEqual(
      [ANNA, BEN_LIST, CHORES, GROCERIES, HOMEWORK, LANE, LEO_LIST].sort(),
    );
    await press(card, $(card, '[data-action="show-all"]')!);
    expect(hidden(card)).toEqual([]);
  });

  it('keeps the filter’s button beside chips that hold a person, its menu open after a change', async () => {
    const card = await mount(CHIPS);
    expect($(card, '.legend-chips')).not.toBeNull();
    expect($(card, '.legend-button')).not.toBeNull();
    await press(card, $(card, '.legend-button')!);
    expect(dialog(card).open).toBe(true);
    await press(card, disclose(card));
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    expect(dialog(card).open).toBe(true);
    expect(chip(card, ANNA).getAttribute('aria-checked')).toBe('mixed');
    // Chips without a person draw no button, as ever.
    const plain = await mount({ ...CHIPS, todo_lists: [GROCERIES] });
    expect($(plain, '.legend-chips')).not.toBeNull();
    expect($(plain, '.legend-button')).toBeNull();
  });

  it('folds chips that hold a person once, judging the chips it draws', async () => {
    const card = await mount(CHIPS, 1000);
    expect($(card, '.legend-chips')).not.toBeNull();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const width = this.matches('calendar-card-pro-dev')
        ? 1000
        : this.matches('.legend-chips')
          ? 900
          : this.matches('.toolbar-month-probe')
            ? 200
            : this.matches('.toolbar-heading, .toolbar-heading-row')
              ? 1000
              : 0;
      return { left: 0, right: width, width, top: 0, bottom: 20, height: 20 } as DOMRect;
    });
    const fit = card as unknown as { _syncLegendFit(mayUnfold?: boolean): void };
    const syncs = vi.spyOn(fit, '_syncLegendFit');
    fit._syncLegendFit();
    for (
      let pass = 0;
      pass < 12 && (card as unknown as { isUpdatePending: boolean }).isUpdatePending;
      pass += 1
    ) {
      await card.updateComplete;
    }
    expect((card as unknown as { isUpdatePending: boolean }).isUpdatePending).toBe(false);
    expect($(card, '.legend-chips')).toBeNull();
    expect($(card, '.legend-button')).not.toBeNull();
    expect(syncs.mock.calls.length).toBeLessThan(4);
  });
});

// The overlay's configuration is the opener's with its `overlay:` block on top, and that block's
// `todo_lists` reaches nothing else there: the overlay's lists, links included, are its opener's
// as the opener resolved them (`OverlayTodos.lists`). Its filter groups them as those links say.
describe('a list that belongs to a calendar, in the full-size overlay', () => {
  /**
   * The overlay's card on its opener's lists, the opener showing these calendars.
   *
   * @param opener - The opener's calendars
   * @returns The card, and the configuration its frame shares
   */
  async function overlay(opener: unknown[]) {
    const unlinked = TODO_LISTS.map(({ entity, name }) => ({ entity, name }));
    const config = OverlayConfig.overlayConfig({
      type: 'custom:calendar-card-pro',
      entities: ENTITIES,
      todo_lists: TODO_LISTS,
      ...CHIPS,
      overlay: { ...CHIPS, todo_lists: unlinked },
    });
    const written = structuredClone(config.todo_lists);
    const lists = TodoLists.resolveLinks(
      TodoLists.normalizeTodoLists(TODO_LISTS),
      opener as Types.EntityConfig[],
    );
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
      config: Types.Config;
    };
    inner.overlayFrame = {
      close() {},
      hidden: [],
      todos: {
        setup: { ...TodoConfig.NO_TODOS, kind: 'mixed', lists: lists.map((list) => list.entity) },
        openerCardId: '1',
        surface: 'calendar',
        hiddenLists: [],
        lists,
      },
    };
    inner.setConfig(config);
    inner.hass = hass();
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1400);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([inner]);
    // The configuration the frame shares is left as written.
    expect([config.todo_lists, inner.config.todo_lists]).toEqual([written, written]);
    return inner;
  }
  const chips = (card: Card) => $$(card, '.legend-chip').map((element) => element.dataset.calendar);

  it('shares the calendar’s chip its opener links it to, whatever the overlay block writes', async () => {
    const inner = await overlay(ENTITIES);
    expect(chips(inner)).toEqual([ANNA, BEN_LIST, LEO_LIST, GROCERIES, LANE]);
  });

  it('keeps its own chip where its opener does not show the calendar it names', async () => {
    const inner = await overlay(ENTITIES.filter((entity) => entity !== ANNA));
    expect(chips(inner)).toEqual([ANNA, CHORES, HOMEWORK, BEN_LIST, LEO_LIST, GROCERIES, LANE]);
  });
});

describe('a link written with spaces around it', () => {
  it('is read as the lists read it', async () => {
    const card = await mount({
      ...CHIPS,
      todo_lists: TODO_LISTS.map((list) =>
        list.link_calendar ? { ...list, link_calendar: ` ${list.link_calendar} ` } : list,
      ),
    });
    expect($$(card, '.legend-chip').map((element) => element.dataset.calendar)).toEqual([
      ANNA,
      BEN_LIST,
      LEO_LIST,
      GROCERIES,
      LANE,
    ]);
  });
});
