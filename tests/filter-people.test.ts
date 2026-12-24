/**
 * A to-do list that belongs to a calendar (`link_calendar`) shares that calendar's filter chip, a
 * person's, and the filter's menu splits the person into their calendar and each of their lists
 * (backlog item 563). Since the upgrade to profiles (backlog item 821) the person is a profile, the
 * list under its calendar's, and the filter hides a profile's calendars by its key
 * (`profile:<id>`); a list is still hidden, and remembered, by its own id.
 */

import { mdiCalendarBlankOutline, mdiFormatListChecks } from '@mdi/js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import * as OverlayConfig from '../src/config/overlay';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { todoSeamStyles } from '../src/rendering/todo-styles';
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
// Every calendar and list sits under a profile, and the filter's chips are the profiles'. Ids come
// from each profile's first child, and a second profile minted from one name takes `_2`: Ben's and
// Leo's lists split off their calendars' profiles, so they hold `ben_2` and `leo_2`.
const P_ANNA = 'profile:anna';
const P_BEN_LIST = 'profile:ben_2';
const P_LEO_LIST = 'profile:leo_2';
const P_GROCERIES = 'profile:groceries';
const P_LANE = 'profile:lane';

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
  [
    ...(card as unknown as { _calendarFilter: { hiddenCalendars: Set<string> } })._calendarFilter
      .hiddenCalendars,
  ].sort();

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
      element.querySelector('.legend-chip-initial, .ccp-avatar-letters')?.textContent,
      element.querySelector('.legend-chip-label')!.textContent!.trim(),
      element.className,
      element.getAttribute('role'),
      element.getAttribute('aria-checked') ?? element.getAttribute('aria-pressed'),
    ]);
    // A profile that is one list alone draws as that list's chip, pressed or not, as a list's
    // chip was in v7.2.
    expect(chips).toEqual([
      [P_ANNA, 'A', 'Anna', 'legend-chip faced person', 'checkbox', 'true'],
      // Ben is left out of the filter and Leo is hidden from this viewer, so their lists keep
      // chips of their own, as do a list linked to nobody and one tied by its lane alone.
      [P_BEN_LIST, 'B', 'Ben', 'legend-chip todo-list faced', null, 'true'],
      [P_LEO_LIST, 'L', 'Leo', 'legend-chip todo-list faced', null, 'true'],
      [P_GROCERIES, 'G', 'Groceries', 'legend-chip todo-list faced', null, 'true'],
      [P_LANE, 'L', 'Lane', 'legend-chip todo-list faced', null, 'true'],
    ]);
    // A person's chip is named for the person alone, and its state is its checkedness.
    expect(chip(card, P_ANNA).hasAttribute('aria-pressed')).toBe(false);
    expect(chip(card, P_ANNA).hasAttribute('aria-description')).toBe(false);
  });

  it('shows or hides a person with one press: all of them unless all of them show', async () => {
    const card = await mount(CHIPS);
    await press(card, chip(card, P_ANNA));
    expect(hidden(card)).toEqual([P_ANNA, CHORES, HOMEWORK].sort());
    expect(chip(card, P_ANNA).getAttribute('aria-checked')).toBe('false');
    expect(chip(card, P_ANNA).className).toBe('legend-chip hidden-calendar faced person todos-off');
    // Each id stays where it always was: the lists in the to-do choice.
    expect(storedLists().sort()).toEqual([CHORES, HOMEWORK].sort());
    await press(card, chip(card, P_ANNA));
    expect(hidden(card)).toEqual([]);
    expect(chip(card, P_ANNA).getAttribute('aria-checked')).toBe('true');
    // Partly shown either way, a press shows all of them.
    for (const part of [CHORES, P_ANNA]) {
      (
        card as unknown as {
          _calendarFilter: { showCalendars(ids: string[], shown: boolean): void };
        }
      )._calendarFilter.showCalendars([part], false);
      await settle([card]);
      expect(chip(card, P_ANNA).getAttribute('aria-checked')).toBe('mixed');
      // Drawn as partly shown whichever part is hidden, never as hidden.
      expect(chip(card, P_ANNA).classList.contains('hidden-calendar')).toBe(false);
      await press(card, chip(card, P_ANNA));
      expect(hidden(card)).toEqual([]);
    }
  });

  it('draws a profile of several lists hidden once every one of them is', async () => {
    const card = await mount({
      ...CHIPS,
      entities: undefined,
      todo_lists: undefined,
      config_version: 7,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: [ANNA] },
        { id: 'home', name: 'Home', todo_lists: [CHORES, HOMEWORK] },
      ],
    });
    const home = chip(card, 'profile:home');
    expect(home.classList.contains('hidden-calendar')).toBe(false);
    await press(card, home);
    expect(chip(card, 'profile:home').getAttribute('aria-checked')).toBe('false');
    expect(chip(card, 'profile:home').classList.contains('hidden-calendar')).toBe(true);
  });

  it('splits a person in the menu into their calendar and each list, named', async () => {
    const card = await mount(MENU);
    await press(card, $(card, '.legend-button')!);
    expect(dialog(card).open).toBe(true);
    // Folded while fully shown; a button of its own opens it.
    expect(disclose(card).getAttribute('aria-expanded')).toBe('false');
    expect(disclose(card).getAttribute('aria-label')).toBe('Anna: calendars and lists');
    expect(disclose(card).hasAttribute('aria-controls')).toBe(false);
    expect(split(card)).toEqual([]);
    await press(card, disclose(card));
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    // A disclosure: it names the split it opened.
    const controlled = disclose(card).getAttribute('aria-controls')!;
    expect($(card, `[id="${controlled}"]`)).toBe($(card, '.legend-menu-split'));
    expect($(card, '.legend-menu-split')!.getAttribute('aria-label')).toBe('Anna');
    // A list named as its person reads To-dos; another keeps its name.
    expect(split(card)).toEqual([
      ['Calendar', P_ANNA, true],
      ['To-dos', CHORES, true],
      ['Homework', HOMEWORK, true],
    ]);
    // Their to-dos alone, hidden: the person is partly shown, the ring stays while Homework shows.
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    expect(head(card, P_ANNA).indeterminate).toBe(true);
    expect(split(card)).toEqual([
      ['Calendar', P_ANNA, true],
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
    await press(card, $(card, `.legend-menu-split [data-calendar="${P_ANNA}"] input`)!);
    expect(head(card, P_ANNA).indeterminate).toBe(true);
    await press(card, head(card, P_ANNA));
    expect(hidden(card)).toEqual([]);
    expect([head(card, P_ANNA).checked, head(card, P_ANNA).indeterminate]).toEqual([true, false]);
    expect(dialog(card).open).toBe(true);
  });

  it('opens a person partly shown on this device by itself, and draws them so', async () => {
    const first = await mount(CHIPS);
    (
      first as unknown as {
        _calendarFilter: { showCalendars(ids: string[], shown: boolean): void };
      }
    )._calendarFilter.showCalendars([CHORES], false);
    await settle([first]);
    first.remove();
    // The same configuration again, as after a reload: it reads what the device remembers.
    const card = await mount(CHIPS);
    expect(hidden(card)).toEqual([CHORES]);
    expect(chip(card, P_ANNA).getAttribute('aria-checked')).toBe('mixed');
    // Homework still shows, so the ring does too.
    expect(chip(card, P_ANNA).classList.contains('todos-off')).toBe(false);
    await press(card, $(card, '.legend-button')!);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    expect(head(card, P_ANNA).indeterminate).toBe(true);
    // Shown in full again from inside it, the split stays where the viewer is working.
    await press(card, $(card, `.legend-menu-split [data-calendar="${CHORES}"] input`)!);
    expect(head(card, P_ANNA).indeterminate).toBe(false);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
  });

  it('covers a person’s lists with Show all and Hide all', async () => {
    const card = await mount(MENU);
    await press(card, $(card, '.legend-button')!);
    await press(card, $(card, '[data-action="hide-all"]')!);
    expect(hidden(card)).toEqual(
      [P_ANNA, BEN_LIST, CHORES, GROCERIES, HOMEWORK, LANE, LEO_LIST].sort(),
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
    expect(chip(card, P_ANNA).getAttribute('aria-checked')).toBe('mixed');
    // Chips without a person draw no button, as ever, on a card without lists, which offers no
    // Only. A card with lists and two or more profiles offers Only, whose button it draws.
    const plain = await mount({ ...CHIPS, todo_lists: [] });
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
    const fit = (
      card as unknown as { _calendarFilter: { syncLegendFit(mayUnfold?: boolean): void } }
    )._calendarFilter;
    const syncs = vi.spyOn(fit, 'syncLegendFit');
    fit.syncLegendFit();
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
// `todo_lists` reaches nothing else there: the overlay keeps the opener's profiles, which hold its
// lists as the upgrade read their links (`overlayConfig`), and takes the opener's lists as the
// opener read them (`OverlayTodos.lists`). Its filter groups them as those profiles say.
describe('a list that belongs to a calendar, in the full-size overlay', () => {
  /**
   * The overlay's card on its opener's lists, the opener showing these calendars.
   *
   * @param opener - The opener's calendars
   * @returns The card, and the configuration its frame shares
   */
  async function overlay(opener: unknown[]) {
    const unlinked = TODO_LISTS.map(({ entity, name }) => ({ entity, name }));
    // The opener reads its configuration upgraded to profiles (`_rawConfig`), so its links are
    // read once, by the upgrade, against the calendars it shows, and its lists are its profiles'.
    const opened = Config.readProfileConfig({
      type: 'custom:calendar-card-pro',
      entities: opener,
      todo_lists: TODO_LISTS,
      ...CHIPS,
      overlay: { ...CHIPS, todo_lists: unlinked },
    }).config;
    const config = OverlayConfig.overlayConfig(opened);
    const written = structuredClone(config);
    const lists = TodoLists.normalizeTodoLists(opened.todo_lists);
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
    expect(config).toEqual(written);
    return inner;
  }
  const chips = (card: Card) => $$(card, '.legend-chip').map((element) => element.dataset.calendar);

  it('shares the calendar’s chip its opener links it to, whatever the overlay block writes', async () => {
    const inner = await overlay(ENTITIES);
    expect(chips(inner)).toEqual([P_ANNA, P_BEN_LIST, P_LEO_LIST, P_GROCERIES, P_LANE]);
  });

  it('keeps its own chip where its opener does not show the calendar it names', async () => {
    const inner = await overlay(ENTITIES.filter((entity) => entity !== ANNA));
    // The upgrade drops a link to a calendar the card does not show, so Anna's lists are profiles
    // of their own, after those of the calendars it does show.
    expect(chips(inner)).toEqual([
      P_BEN_LIST,
      P_LEO_LIST,
      'profile:anna_chores',
      'profile:homework',
      P_GROCERIES,
      P_LANE,
    ]);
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
      P_ANNA,
      P_BEN_LIST,
      P_LEO_LIST,
      P_GROCERIES,
      P_LANE,
    ]);
  });
});

describe('a profile split into its calendars and lists, in the filter’s menu (A23)', () => {
  /** Ben's list first, then Anna with two calendars and a list, then Leo with one calendar. */
  const SPLIT = {
    ...MENU,
    entities: undefined,
    todo_lists: undefined,
    config_version: 7,
    profiles: [
      { id: 'ben', name: 'Ben', todo_lists: [BEN_LIST] },
      { id: 'anna', name: 'Anna', calendars: [ANNA, BEN], todo_lists: [CHORES] },
      { id: 'leo', name: 'Leo', calendars: [LEO] },
    ],
  };
  const A_ANNA = 'source:anna/calendar.anna';
  const A_BEN = 'source:anna/calendar.ben';
  type Internals = Card & {
    config: Types.Config;
    _eventShown(event: Partial<Types.CalendarEventData>): boolean;
    _calendarFilter: { setOnly(key: string | null): void };
  };
  /** Whether the card draws an event of this calendar under Anna. */
  const draws = (card: Card, entity: string) => {
    const internals = card as Internals;
    const entry = internals.config.entities.find(
      (each) => typeof each === 'object' && each.entity === entity && each._ownerId === 'anna',
    ) as Types.EntityConfig;
    return internals._eventShown({ _matchedConfig: entry, _entityId: entity });
  };
  /** The menu's rows, each as its label and what leads it: a face's letter, else its kind. */
  const kinds: Record<string, string> = {
    [mdiCalendarBlankOutline]: 'calendar',
    [mdiFormatListChecks]: 'list',
  };
  const rows = (card: Card) =>
    $$(card, '.legend-menu-row').map((row) => [
      row.querySelector('.legend-menu-label')!.textContent!.trim(),
      row.querySelector('.legend-menu-face')
        ? row.querySelector('.ccp-avatar-letters')?.textContent
        : kinds[row.querySelector('.legend-menu-kind path')?.getAttribute('d') ?? ''],
    ]);

  it('lists every profile under one heading, in the order written, each led by its avatar', async () => {
    const card = await mount(SPLIT);
    expect($$(card, '.legend-menu-heading').map((heading) => heading.textContent)).toEqual([
      'Profiles',
    ]);
    // Opened, Anna's calendars and her list each lead with what they are, as the editor draws them.
    await press(card, disclose(card));
    expect(rows(card)).toEqual([
      ['Ben', 'B'],
      ['Anna', 'A'],
      ['Calendar', 'calendar'],
      ['Ben', 'calendar'],
      ['To-dos', 'list'],
      ['Leo', 'L'],
      // On its own after the profiles, with its own mark.
      ['Not assigned', undefined],
    ]);
    expect($(card, '.legend-menu-own .legend-only-unassigned')).not.toBeNull();
    expect(split(card).map(([, id]) => id)).toEqual([A_ANNA, A_BEN, CHORES]);
  });

  it('hides one calendar on its own, the profile partly shown and its avatar dimmed', async () => {
    const card = await mount(SPLIT);
    await press(card, disclose(card));
    await press(card, $(card, `.legend-menu-split [data-calendar="${A_BEN}"] input`)!);
    expect(hidden(card)).toEqual([A_BEN]);
    expect([draws(card, ANNA), draws(card, BEN)]).toEqual([true, false]);
    expect(head(card, P_ANNA).indeterminate).toBe(true);
    expect($(card, `.legend-menu-row[data-person="${P_ANNA}"]`)!.classList).toContain('partly');
    // Its other calendar too: the profile's calendars are hidden by its key again, as a press on
    // its chip hides them, its list still shown.
    await press(card, $(card, `.legend-menu-split [data-calendar="${A_ANNA}"] input`)!);
    expect(hidden(card)).toEqual([P_ANNA]);
    expect([draws(card, ANNA), draws(card, BEN)]).toEqual([false, false]);
    // One back, from hidden whole.
    await press(card, $(card, `.legend-menu-split [data-calendar="${A_ANNA}"] input`)!);
    expect(hidden(card)).toEqual([A_BEN]);
    // The profile's own checkbox, from partly shown, shows all of it.
    await press(card, head(card, P_ANNA));
    expect(hidden(card)).toEqual([]);
    expect([draws(card, ANNA), draws(card, BEN)]).toEqual([true, true]);
  });

  it('remembers a calendar hidden on its own on this device, and Only shows the profile whole', async () => {
    const card = await mount(SPLIT);
    await press(card, disclose(card));
    await press(card, $(card, `.legend-menu-split [data-calendar="${A_BEN}"] input`)!);
    document.body.replaceChildren();
    const again = await mount(SPLIT);
    expect(hidden(again)).toEqual([A_BEN]);
    // Only Anna shows every calendar and list of hers, as it always did, the choice kept for after.
    (again as Internals)._calendarFilter.setOnly(P_ANNA);
    await settle([again]);
    expect([draws(again, ANNA), draws(again, BEN)]).toEqual([true, true]);
    (again as Internals)._calendarFilter.setOnly(null);
    await settle([again]);
    expect([draws(again, ANNA), draws(again, BEN)]).toEqual([true, false]);
  });
});

describe('a profile of several calendars on a card without lists (A23)', () => {
  const CALENDARS = {
    ...MENU,
    entities: undefined,
    todo_lists: undefined,
    config_version: 7,
    profiles: [
      { id: 'anna', name: 'Anna', calendars: [ANNA, BEN] },
      { id: 'leo', name: 'Leo', calendars: [LEO] },
    ],
  };

  it('opens to its calendars, each hidden on its own', async () => {
    const card = await mount(CALENDARS);
    expect($$(card, '.legend-menu-heading')).toEqual([]);
    await press(card, disclose(card));
    expect(split(card).map(([, id]) => id)).toEqual([
      'source:anna/calendar.anna',
      'source:anna/calendar.ben',
    ]);
    await press(
      card,
      $(card, `.legend-menu-split [data-calendar="source:anna/calendar.ben"] input`)!,
    );
    expect(hidden(card)).toEqual(['source:anna/calendar.ben']);
    expect(head(card, P_ANNA).indeterminate).toBe(true);
  });

  // The row and its button were laid out only by the to-do seams' sheet, which a card without lists
  // never adopts: the button fell under the row, an empty gray block with no chevron (backlog item
  // 889). Read from the sheets the card adopted, so a rule left in a sheet it does not is missed.
  it('lays out the profile’s row and its chevron button from the sheets it adopts', async () => {
    const card = await mount(CALENDARS);
    const sheets = card.shadowRoot!.adoptedStyleSheets;
    expect(sheets).not.toContain(todoSeamStyles.styleSheet);
    const rules = (list: CSSRuleList): CSSStyleRule[] =>
      [...list].flatMap((rule) =>
        'cssRules' in rule && !('selectorText' in rule)
          ? rules((rule as CSSGroupingRule).cssRules)
          : 'selectorText' in rule
            ? [rule as CSSStyleRule]
            : [],
      );
    const adopted = sheets.flatMap((sheet) => rules(sheet.cssRules));
    const value = (selector: string, property: string) =>
      adopted
        .filter((rule) => rule.selectorText === selector)
        .map((rule) => rule.style.getPropertyValue(property))
        .filter((each) => each !== '');
    expect(value('.legend-menu-person-head', 'display')).toEqual(['flex']);
    expect(value('.legend-menu-person-head > .legend-menu-row', 'flex')).toEqual(['1 1 auto']);
    expect(value('.legend-menu-disclose', 'width')).toEqual(['44px']);
    expect(value('.legend-menu-disclose', 'background')).toEqual(['transparent']);
    expect(value('.legend-menu-disclose svg', 'width')).toEqual(['20px']);
    expect(value('.legend-menu-disclose svg', 'height')).toEqual(['20px']);
    expect(value('.legend-menu-split', 'border-inline-start')).toHaveLength(1);
  });

  it('keeps a calendar its opener hid on its own hidden in Full Size, where it is its profile’s only one', async () => {
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: ['source:anna/calendar.ben', 'source:leo/x.y'] };
    inner.setConfig({
      type: 'custom:calendar-card-pro',
      ...CALENDARS,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: [BEN] },
        { id: 'leo', name: 'Leo', calendars: [LEO] },
      ],
    });
    inner.hass = hass();
    document.body.appendChild(inner);
    await settle([inner]);
    // Anna holds Ben's calendar alone here, so it is Anna hidden; a calendar it doesn't hold is
    // nothing to keep.
    expect(hidden(inner)).toEqual([P_ANNA]);
  });
});

describe('calendars and lists named alike in a profile’s split (backlog item 893)', () => {
  it('names each so no two read alike: Home Assistant’s name where that tells it apart, else its id', async () => {
    const card = await mount({
      ...MENU,
      config_version: 7,
      entities: undefined,
      todo_lists: undefined,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          calendars: [
            { entity: ANNA, name: 'Anna' },
            { entity: LEO, name: 'Anna' },
          ],
          todo_lists: [
            { entity: CHORES, name: 'Anna' },
            { entity: HOMEWORK, name: 'Anna' },
          ],
        },
        {
          id: 'ben',
          name: 'Ben',
          calendars: [
            { entity: 'calendar.ben_home', name: 'Ben' },
            { entity: 'calendar.ben_work', name: 'Ben' },
          ],
        },
      ],
    });
    for (const at of [0, 1]) await press(card, $$(card, '.legend-menu-disclose')[at]);
    // Home Assistant calls Anna's calendar and her chores list "Anna", so each still reads as hers;
    // it names Ben's two calendars nothing, so they read as their ids.
    expect(split(card).map(([label]) => label)).toEqual([
      'Calendar',
      'Leo',
      'To-dos',
      'Homework',
      'calendar.ben_home',
      'calendar.ben_work',
    ]);

    // Named "Ben" and "Calendar" there, both would read "Calendar": compared as drawn, they keep
    // their ids.
    const base = hass();
    const state = (id: string, name: string) => ({
      ...base.states[ANNA],
      entity_id: id,
      attributes: { friendly_name: name },
    });
    card.hass = {
      ...base,
      states: {
        ...base.states,
        'calendar.ben_home': state('calendar.ben_home', 'Ben'),
        'calendar.ben_work': state('calendar.ben_work', 'Calendar'),
      },
    } as Types.Hass;
    await settle([card]);
    expect(
      split(card)
        .map(([label]) => label)
        .slice(4),
    ).toEqual(['calendar.ben_home', 'calendar.ben_work']);
  });
});

describe('a calendar its viewer’s conditions hide, under a profile of several (A23)', () => {
  const CONDITIONED = {
    ...MENU,
    entities: undefined,
    todo_lists: undefined,
    config_version: 7,
    // Ben's calendar under Anna is for another viewer alone, as Full Size writes a calendar's
    // own conditions (`migrate.ts` › `overlayProfiles`).
    profiles: [
      {
        id: 'anna',
        name: 'Anna',
        calendars: [ANNA, { entity: BEN, _visibility: [{ condition: 'user', users: ['u-ben'] }] }],
      },
      { id: 'leo', name: 'Leo', calendars: [LEO] },
    ],
  };
  const annaSource = 'source:anna/calendar.anna';
  const benSource = 'source:anna/calendar.ben';

  it('draws the profile as one of a single calendar, its row hiding that calendar alone (backlog item 893)', async () => {
    const card = await mount(CONDITIONED);
    // No split to open for one row: Anna's row is her one calendar's, named and drawn as hers.
    expect($(card, '.legend-menu-disclose')).toBeNull();
    expect($(card, '.legend-menu-split')).toBeNull();
    const row = () => $(card, `.legend-menu-row[data-calendar="${annaSource}"]`)!;
    expect(row().querySelector('.legend-menu-name')!.textContent).toBe('Anna');
    expect(row().querySelector('.legend-menu-face')).not.toBeNull();
    await press(card, row().querySelector('input')!);
    // Ben's calendar, which the conditions hide here, keeps what it was set to.
    expect(hidden(card)).toEqual([annaSource]);
    expect(row().querySelector('input')!.checked).toBe(false);
    expect(row().classList.contains('hidden-calendar')).toBe(true);

    // Shown to Ben, the profile holds both again, and opens to them as they were left.
    card.hass = { ...hass(), user: { id: 'u-ben' } } as Types.Hass;
    await settle([card]);
    expect(head(card, P_ANNA).indeterminate).toBe(true);
    expect(split(card).map(([, id, checked]) => [id, checked])).toEqual([
      [annaSource, false],
      [benSource, true],
    ]);
  });

  it('draws its chip as one calendar’s, pressed while that calendar shows', async () => {
    const card = await mount({ ...CONDITIONED, ...CHIPS });
    expect(chip(card, P_ANNA).hasAttribute('role')).toBe(false);
    expect(chip(card, P_ANNA).getAttribute('aria-pressed')).toBe('true');
    await press(card, chip(card, P_ANNA));
    expect(hidden(card)).toEqual([annaSource]);
    expect(chip(card, P_ANNA).getAttribute('aria-pressed')).toBe('false');
    expect(chip(card, P_ANNA).classList.contains('hidden-calendar')).toBe(true);
  });

  it('preserves the conditioned source’s filter choice across both bulk actions', async () => {
    const card = await mount(CONDITIONED);
    await press(card, $(card, '.legend-button')!);
    await press(card, $(card, '[data-action="hide-all"]')!);
    expect(hidden(card)).toContain(annaSource);
    expect(hidden(card)).not.toContain(P_ANNA);

    card.hass = { ...hass(), user: { id: 'u-ben' } } as Types.Hass;
    await settle([card]);
    expect(disclose(card).getAttribute('aria-expanded')).toBe('true');
    await press(card, $(card, `.legend-menu-split [data-calendar="${benSource}"] input`)!);
    expect(hidden(card)).toContain(P_ANNA);

    card.hass = hass();
    await settle([card]);
    await press(card, $(card, '[data-action="show-all"]')!);
    expect(hidden(card)).toEqual([benSource]);
  });

  it('does not offer Reset when only a conditioned source differs from the start', async () => {
    const card = await mount({ ...CONDITIONED, toolbar: { ...MENU.toolbar, reset: true } });
    card.hass = { ...hass(), user: { id: 'u-ben' } } as Types.Hass;
    await settle([card]);
    await press(card, disclose(card));
    await press(card, $(card, `.legend-menu-split [data-calendar="${benSource}"] input`)!);
    expect($(card, '.reset-button')?.hasAttribute('aria-disabled')).toBe(false);

    card.hass = hass();
    await settle([card]);
    expect(hidden(card)).toEqual([benSource]);
    expect($(card, '.reset-button')?.getAttribute('aria-disabled')).toBe('true');
  });
});
