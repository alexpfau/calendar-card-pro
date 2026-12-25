/**
 * What a viewer can choose on a card, and the author's setting each choice answers to
 * (`src/utils/device-choices.ts`): for every row of its table, that an edit of that setting forgets
 * the choice and an edit of anything else keeps it, and that nothing a store holds but a value the
 * card knows reaches it.
 *
 * What v7 kept is `choice-carry.test.ts`'s, and the same on the card `choices-survive-edit.test.ts`'s.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { memoryStorage } from './memory-storage';
import { TODO_CHOICE_MEMBERS } from '../src/todos/choice';
import {
  CARD_MEMORY_STORAGE_KEY,
  type Choices,
  choose,
  readChoices,
} from '../src/utils/card-memory';
import {
  choosingCard,
  chosenHidden,
  chosenOnly,
  chosenTodos,
  chosenView,
  chosenWidth,
  isUrgent,
  rememberFilter,
  rememberTodos,
  rememberView,
  rememberWidth,
  resetChoices,
  settleAround,
  startsHidden,
} from '../src/utils/device-choices';

type Config = Record<string, unknown>;

const upgrade = (config: Config) => choosingCard(config);

/** A card in v8's shape with every kind of thing to choose. */
const CARD: Config = {
  type: 'custom:calendar-card-pro',
  title: 'Home',
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] },
    { id: 'ben', calendars: ['calendar.ben', 'calendar.school'] },
    { id: 'mia', calendars: ['calendar.mia'], hidden_by_default: true },
  ],
};

let storage: Storage;
let since = 0;
beforeEach(() => {
  storage = memoryStorage();
});

const settle = (configs: Config[], path = 'home') =>
  settleAround({ path, since: (since += 1), editing: false, cards: configs }, upgrade, storage);
const keptBy = (config: Config) => readChoices(choosingCard(config).key, storage);

/** What is left of a choice once a card was edited. */
function after(before: Config, name: string, value: unknown, edited: Config): unknown {
  settle([before]);
  const { key, author } = choosingCard(before);
  const against = author(name, { value });
  expect(against, 'can be chosen').toBeDefined();
  choose(key, { [name]: against === true ? { value } : { value, against } }, storage);
  expect(settle([edited])).toBe(true);
  return keptBy(edited)[name]?.value;
}

const PEOPLE = CARD.profiles as Config[];
/** The card with one profile changed. */
const withPerson = (id: string, change: Config): Config => ({
  ...CARD,
  profiles: PEOPLE.map((each) => (each.id === id ? { ...each, ...change } : each)),
});

/** Every row: a choice, the edit of its own setting, and one beside it, which is another's. */
const ROWS: Array<[name: string, value: unknown, own: Config, other: Config]> = [
  ['view', 'month', { view: 'time_grid' }, { agenda: { mode: 'day_cards' } }],
  ['surface', 'todos', { view: 'month' }, { todos: { sidebar: 'closed' } }],
  ['mode.agenda', 'day_cards', { agenda: { mode: 'day_cards' } }, { view: 'month' }],
  [
    'filter.profile:ben',
    'hidden',
    withPerson('ben', { hidden_by_default: true }),
    withPerson('ben', { name: 'B' }),
  ],
  [
    'filter.profile:mia',
    'shown',
    withPerson('mia', { hidden_by_default: false }),
    withPerson('ben', { hidden_by_default: true }),
  ],
  [
    'filter.source:ben/calendar.school',
    'hidden',
    withPerson('ben', { hidden_by_default: true }),
    withPerson('ben', { color: 'red' }),
  ],
  [
    'filter.todo.anna',
    'hidden',
    withPerson('anna', { hidden_by_default: true }),
    withPerson('ben', { hidden_by_default: true }),
  ],
  ['sidebarOpen', true, { todos: { sidebar: 'closed' } }, { todos: { sidebar_width: 300 } }],
  ['sidebarMode', 'today', { todos: { sidebar_mode: 'today' } }, { todos: { sidebar: 'closed' } }],
  ['width./wall/home', 320, { todos: { sidebar_width: 300 } }, { todos: { sidebar: 'closed' } }],
  [
    'listSorts.todo.anna',
    'custom',
    { todos: { default_sort: 'title' } },
    { todos: { sidebar: 'open' } },
  ],
];

describe('an edit of the card', () => {
  it.each(ROWS)('forgets %s with its own setting alone', (name, value, own, other) => {
    expect(after(CARD, name, value, { ...CARD, ...other })).toEqual(value);
    storage = memoryStorage();
    expect(after(CARD, name, value, { ...CARD, ...own })).toBeUndefined();
  });

  it.each([
    ['only', 'profile:ben'],
    ['sidebarList', 'profile:anna'],
    ['sidebarList', 'list:todo.anna'],
    ['destination', 'scheduled'],
    ['destination', 'list:todo.anna'],
    ['add', 'todo'],
  ])('keeps %s, which answers to no setting: %s', (name, value) => {
    expect(after(CARD, name, value, { ...CARD, title: 'Kitchen', view: 'month' })).toBe(value);
  });

  it.each([
    ['the only layout left', 'view', 'month', { views: ['agenda', 'time_grid'] }],
    ['To-dos, no longer offered', 'surface', 'todos', { views: ['agenda', 'month'] }],
    ['a mode no longer offered', 'mode.agenda', 'day_cards', { agenda: { modes: ['list'] } }],
    ['a person who is gone', 'only', 'profile:ben', { profiles: [PEOPLE[0], PEOPLE[2]] }],
    [
      'a person left out of the filter',
      'filter.profile:ben',
      'hidden',
      withPerson('ben', { show_in_legend: false }),
    ],
    [
      'a list that is gone',
      'sidebarList',
      'list:todo.anna',
      withPerson('anna', { todo_lists: ['todo.home'] }),
    ],
    [
      'its page',
      'destination',
      'list:todo.anna',
      withPerson('anna', { todo_lists: ['todo.home'] }),
    ],
    [
      'its order',
      'listSorts.todo.anna',
      'custom',
      withPerson('anna', { todo_lists: ['todo.home'] }),
    ],
    [
      'the add form of a card without lists',
      'add',
      'todo',
      withPerson('anna', { todo_lists: undefined }),
    ],
  ])('forgets what names something that left: %s', (_what, name, value, edit) => {
    expect(after(CARD, name, value, { ...CARD, ...edit })).toBeUndefined();
  });

  it('writing out what applied anyway is no change to it, and neither is taking it away', () => {
    const written = { ...CARD, view: 'agenda', title: 'Kitchen' };
    expect(after(CARD, 'view', 'month', written)).toBe('month');
    storage = memoryStorage();
    expect(after(written, 'view', 'month', { ...CARD, title: 'Kitchen' })).toBe('month');
  });

  it('keeps a choice only a newer version knows', () => {
    const { key } = choosingCard(CARD);
    settle([CARD]);
    choose(key, { 'later.thing': { value: 7 } }, storage);
    settle([{ ...CARD, title: 'Kitchen' }]);
    expect(keptBy({ ...CARD, title: 'Kitchen' })['later.thing']).toEqual({ value: 7 });
  });
});

describe('choosing', () => {
  const card = choosingCard(CARD);
  const kept = () =>
    Object.fromEntries(Object.entries(keptBy(CARD)).map(([name, { value }]) => [name, value]));

  it('a view keeps its layout and its mode apart, and neither where the card opens so', () => {
    for (const [view, stored] of [
      ['month', { view: 'month' }],
      ['grid', { view: 'time_grid' }],
      // Agenda is the card's layout, so only its mode is a choice.
      ['column', { 'mode.agenda': 'day_cards' }],
      ['list', {}],
    ] as const) {
      rememberView(card, view, storage);
      expect([kept(), chosenView(keptBy(CARD), CARD)]).toEqual([
        stored,
        view === 'list' ? undefined : view,
      ]);
    }
  });

  it('a mode is still the choice for its layout after a look at another', () => {
    rememberView(card, 'column', storage);
    rememberView(card, 'month', storage);
    expect(kept()).toEqual({ view: 'month', 'mode.agenda': 'day_cards' });
    expect(chosenView(keptBy(CARD), CARD)).toBe('month');
  });

  it('the filter keeps what differs from how the card starts', () => {
    const start = startsHidden(CARD);
    expect(start).toEqual(['profile:mia']);
    rememberFilter(card, ['profile:ben', 'profile:mia'], start, 'profile:anna', storage);
    expect(kept()).toEqual({ 'filter.profile:ben': 'hidden', only: 'profile:anna' });
    rememberFilter(card, [], start, undefined, storage);
    expect(kept()).toEqual({ 'filter.profile:mia': 'shown' });
    expect(chosenHidden(keptBy(CARD), start)).toEqual([]);
    rememberFilter(card, start, start, undefined, storage);
    expect(kept()).toEqual({});
  });

  it('a person added to the card starts as written, whatever was chosen for the others', () => {
    settle([CARD]);
    rememberFilter(card, [], startsHidden(CARD), undefined, storage);
    const zoe = { id: 'zoe', calendars: ['calendar.zoe'], hidden_by_default: true };
    const grown = { ...CARD, profiles: [...PEOPLE, zoe] };
    settle([grown]);
    expect(chosenHidden(keptBy(grown), startsHidden(grown))).toEqual(['profile:zoe']);
  });

  it('a to-do choice changes the members it names together, and forgets undefined', () => {
    rememberTodos(card, { surface: 'todos', sidebarOpen: true }, storage);
    rememberTodos(card, { surface: 'calendar', sidebarOpen: undefined }, storage);
    rememberTodos(card, { listSorts: { 'todo.anna': 'custom' } }, storage);
    expect(chosenTodos(keptBy(CARD), TODO_CHOICE_MEMBERS)).toEqual({
      surface: 'calendar',
      listSorts: { 'todo.anna': 'custom' },
    });
    // The whole map each time, as the views hand it over.
    rememberTodos(card, { listSorts: {} }, storage);
    expect(kept()).toEqual({ surface: 'calendar' });
  });

  it('the width goes by the page, and a Reset takes this page’s alone', () => {
    rememberWidth(card, '/home', 320, storage);
    rememberWidth(card, '/wall', 340, storage);
    rememberView(card, 'month', storage);
    resetChoices(card, '/home', storage);
    expect(kept()).toEqual({ 'width./wall': 340 });
  });

  it('says whether the device kept it, and throws for none', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    const start = startsHidden(CARD);
    expect(rememberView(card, 'month', storage)).toBe(true);
    for (const at of [refusing, null]) {
      expect(rememberView(card, 'month', at)).toBe(false);
      expect(rememberFilter(card, [], start, undefined, at)).toBe(false);
      expect(rememberTodos(card, { surface: 'todos' }, at)).toBe(false);
      expect(rememberWidth(card, '/home', 320, at)).toBe(false);
    }
  });
});

describe('what a store may hold', () => {
  const holding = (values: Record<string, unknown>): Choices => {
    const cards = Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, { value }]),
    );
    return cards;
  };

  it.each([
    ['a layout there is none of', { view: 'week' }],
    ['one by the name v7 had for it', { view: 'grid' }],
    ['a layout that is no text', { view: 7 }],
  ])('%s is no choice', (_what, values) => {
    expect(chosenView(holding(values), CARD)).toBeUndefined();
  });

  it('a mode there is none of leaves the layout’s own', () => {
    expect(chosenView(holding({ view: 'agenda', 'mode.agenda': 'spiral' }), CARD)).toBe('list');
  });

  it('only hidden and shown say anything about the filter, and only text about Only', () => {
    const choices = holding({ 'filter.profile:ben': true, 'filter.profile:anna': 'hidden' });
    expect(chosenHidden(choices, ['profile:mia'])).toEqual(['profile:mia', 'profile:anna']);
    expect(chosenOnly(holding({ only: ['profile:ben'] }))).toBeUndefined();
  });

  it('to-do choices are read one by one, each only as it can be', () => {
    const choices = holding({
      surface: 'drawer',
      sidebarOpen: 'yes',
      sidebarMode: 'today',
      add: 7,
      'listSorts.todo.anna': 'custom',
      'listSorts.todo.home': 'sideways',
      'listSorts.calendar.anna': 'custom',
      constructor: 'custom',
    });
    expect(chosenTodos(choices, TODO_CHOICE_MEMBERS)).toEqual({
      sidebarMode: 'today',
      listSorts: { 'todo.anna': 'custom' },
    });
  });

  it.each([['wide'], [Number.NaN], [40], [4000], [null]])('%s is no width', (width) => {
    expect(chosenWidth(holding({ 'width./home': width }), '/home')).toBeUndefined();
  });

  it.each([
    ['view', 'week'],
    ['surface', 'drawer'],
    ['mode.agenda', 'spiral'],
    ['filter.profile:ben', true],
    ['only', 7],
    ['sidebarOpen', 'yes'],
    ['sidebarMode', 'week'],
    ['width./home', 4000],
    ['listSorts.todo.anna', 7],
    ['sidebarList', ['list:todo.anna']],
    ['destination', 7],
    ['add', 'note'],
  ])('%s is no choice as %s, so an edit keeps none of it', (name, value) => {
    expect(choosingCard(CARD).author(name, { value })).toBeUndefined();
  });

  it('names every object has are no rows', () => {
    const { author } = choosingCard(CARD);
    expect(author('constructor', { value: 1 })).toBe(true);
    expect(author('toString.x', { value: 1 })).toBe(true);
  });
});

describe('a dashboard', () => {
  it('is settled once for each state of it, whoever asks', () => {
    const around = { path: 'home', since: 1, editing: false, cards: [CARD] };
    expect(settleAround(around, upgrade, storage)).toBe(true);
    storage.removeItem(CARD_MEMORY_STORAGE_KEY);
    expect(settleAround(around, upgrade, storage)).toBe(false);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBeNull();
  });

  it('is left alone while somebody edits it', () => {
    const around = { path: 'home', since: 1, editing: true, cards: [CARD] };
    expect(settleAround(around, upgrade, storage)).toBe(false);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBeNull();
  });

  it('is urgent only for a card new to a dashboard that is known', () => {
    const around = (path: string) => ({ path, since: 1, editing: false, cards: [CARD] });
    expect(isUrgent(around('home'), choosingCard(CARD), storage)).toBe(false);
    settle([CARD]);
    expect(isUrgent(around('home'), choosingCard(CARD), storage)).toBe(false);
    const edited = choosingCard({ ...CARD, title: 'Kitchen' });
    expect(isUrgent(around('home'), edited, storage)).toBe(true);
    expect(isUrgent(around('wall'), edited, storage)).toBe(false);
  });
});
