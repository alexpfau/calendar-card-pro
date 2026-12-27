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
import { TODO_DEFAULTS } from '../src/todos/config';
import {
  CARD_MEMORY_STORAGE_KEY,
  type Choices,
  choose,
  readChoices,
} from '../src/utils/card-memory';
import {
  choosingCard,
  chosenHidden,
  chosenLayouts,
  chosenOn,
  chosenOnly,
  chosenTodos,
  chosenView,
  chosenWidth,
  draftAround,
  rememberFilter,
  rememberPicks,
  rememberTodos,
  rememberView,
  rememberWidth,
  resetChoices,
  resetFullSize,
  settleAround,
  startsHidden,
  timesSettled,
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
/** A device somebody chose something on before, which is when it keeps the cards of a dashboard. */
const IN_USE = JSON.stringify({ version: 1, at: 0, cards: {}, dashboards: {} });
const deviceInUse = () => {
  const device = memoryStorage();
  device.setItem(CARD_MEMORY_STORAGE_KEY, IN_USE);
  return device;
};
beforeEach(() => {
  storage = deviceInUse();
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
    { todos: { default_sort: 'alphabetical' } },
    { todos: { sidebar: 'open' } },
  ],
  ['mode.time_grid', 'day', { time_grid: { mode: 'day' } }, { time_grid: { lanes: true } }],
  ['mode.month', 'weeks', { month: { mode: 'weeks' } }, { month: { weeks: { count: 2 } } }],
  // Nobody offers Dates by that name, and a narrow card has it beside the Planner all the same.
  ['mode.year', 'dates', { year: { mode: 'month_columns' } }, { year: { start_month: 9 } }],
  [
    'count.days',
    5,
    { time_grid: { days: { days_to_show: 4 } } },
    { agenda: { day_cards: { days_to_show: 4 } } },
  ],
  // A number the card says for all its layouts is this one's too.
  ['count.day_cards', 2, { days_to_show: 6 }, { time_grid: { days: { days_to_show: 6 } } }],
  ['count.weeks', 2, { month: { weeks: { count: 5 } } }, { month: { mode: 'weeks' } }],
  ['count.month_columns', 5, { year: { month_columns: { months: 7 } } }, { days_to_show: 6 }],
  ['lanes', true, { time_grid: { day: { lanes: true } } }, { agenda: { lanes: true } }],
  // The most it allows counts too: another number is another start.
  ['columns', false, { agenda: { list: { columns: 3 } } }, { agenda: { lanes: true } }],
  ['columns', 'picked', { agenda: { list: { columns: 3 } } }, { agenda: { lanes: true } }],
  // Full size answers to its own settings, and to the card's where it takes those.
  ['full.view', 'month', { overlay: { view: 'agenda' } }, { view: 'month' }],
  [
    'full.mode.time_grid',
    'day',
    { overlay: { time_grid: { mode: 'day' } } },
    { overlay: { month: { mode: 'weeks' } } },
  ],
  ['full.mode.month', 'day_list', { month: { mode: 'weeks' } }, { overlay: { view: 'month' } }],
  [
    'full.count.days',
    5,
    { overlay: { time_grid: { days: { days_to_show: 4 } } } },
    { days_to_show: 6 },
  ],
  ['full.lanes', true, { overlay: { time_grid: { lanes: true } } }, { overlay: { view: 'month' } }],
];

describe('an edit of the card', () => {
  it.each(ROWS)('forgets %s with its own setting alone', (name, value, own, other) => {
    expect(after(CARD, name, value, { ...CARD, ...other })).toEqual(value);
    storage = deviceInUse();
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
    ['Dates without a Planner', 'mode.year', 'dates', { year: { modes: ['month_columns'] } }],
    ['its number', 'count.day_cards', 2, { agenda: { modes: ['list'] } }],
    ['lanes the author keeps', 'lanes', true, { time_grid: { lanes_switch: false } }],
    ['a mode’s lanes the author keeps', 'lanes.list', true, { time_grid: { lanes_switch: false } }],
    ['one column the author keeps', 'columns', true, { agenda: { list: { columns: 1 } } }],
    ['the same of List in Columns', 'columns', 'picked', { agenda: { list: { columns: 1 } } }],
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

  /** Every choice whose setting has a default, and the line that says just that. */
  const DEFAULTS: Array<[name: string, value: unknown, line: Config]> = [
    ['view', 'month', { view: 'agenda' }],
    ['surface', 'todos', { view: 'agenda' }],
    ['mode.agenda', 'day_cards', { agenda: { mode: 'list' } }],
    ['filter.profile:ben', 'hidden', withPerson('ben', { hidden_by_default: false })],
    ['filter.todo.anna', 'hidden', withPerson('anna', { hidden_by_default: false })],
    ['sidebarOpen', true, { todos: { sidebar: 'auto' } }],
    ['sidebarMode', 'today', { todos: { sidebar_mode: 'lists' } }],
    ['width./home', 320, { todos: { sidebar_width: null } }],
    ['listSorts.todo.anna', 'alphabetical', { todos: { default_sort: 'due_date' } }],
    ['mode.time_grid', 'day', { time_grid: { mode: 'days' } }],
    ['count.days', 5, { days_to_show: 3 }],
    ['count.weeks', 2, { month: { weeks: { count: 4 } } }],
    ['lanes', true, { lanes: false }],
    ['lanes.day_cards', true, { agenda: { day_cards: { lanes: false } } }],
    ['full.view', 'month', { overlay: { view: 'time_grid' } }],
    ['full.mode.month', 'weeks', { overlay: { month: { mode: 'full_month' } } }],
    ['full.count.days', 5, { overlay: { days_to_show: 7 } }],
  ];

  it.each(DEFAULTS)(
    'writing out the default is none to %s, nor is taking it away',
    (name, value, line) => {
      const written = { ...CARD, ...line };
      expect(after(CARD, name, value, { ...written, title: 'Kitchen' })).toEqual(value);
      storage = deviceInUse();
      expect(after(written, name, value, { ...CARD, title: 'Kitchen' })).toEqual(value);
    },
  );

  it('keeps who shares the others’ lane through every edit but their own leaving it', () => {
    const own = (edited: Config) => after(CARD, 'ownLane.profile:ben', false, edited);
    expect(own(withPerson('ben', { name: 'B', color: 'red' }))).toBe(false);
    expect(own({ ...CARD, time_grid: { lanes: true } })).toBe(false);
    expect(own(withPerson('ben', { lane: 'anna' }))).toBeUndefined();
    expect(own(withPerson('ben', { lane: 'others' }))).toBeUndefined();
    expect(own(withPerson('mia', { lane: 'others' }))).toBe(false);
    expect(own({ ...CARD, time_grid: { lanes_switch: false } })).toBeUndefined();
  });

  it('is no choice where no menu offers it', () => {
    const { author } = choosingCard(CARD);
    for (const [name, value] of [
      ['count.days', 0.5],
      ['count.days', 99],
      ['count.weeks', 7],
      ['count.list', 3],
      ['count.planner', 3],
      ['mode.month', 'day'],
      ['lanes', 'yes'],
      ['columns', 'yes'],
      ['full.count.days', '5'],
    ] as const) {
      expect([name, author(name, { value })]).toEqual([name, undefined]);
    }
  });

  it('is not a default of ours that changes, which nobody wrote', () => {
    const { author } = choosingCard({ ...CARD, view: 'agenda' });
    for (const [name, value] of DEFAULTS) {
      if (name === 'view' || name === 'surface') continue;
      expect([name, author(name, { value })]).toEqual([
        name,
        expect.objectContaining({ written: false }),
      ]);
    }
  });

  it('reads an unwritten order as the to-dos do', () => {
    const { author } = choosingCard(CARD);
    expect(author('listSorts.todo.anna', { value: 'custom' })).toMatchObject({
      value: TODO_DEFAULTS.todos.default_sort,
    });
  });

  it('keeps a choice only a newer version knows', () => {
    const { key } = choosingCard(CARD);
    settle([CARD]);
    choose(key, { 'later.thing': { value: 7 } }, storage);
    settle([{ ...CARD, title: 'Kitchen' }]);
    expect(keptBy({ ...CARD, title: 'Kitchen' })['later.thing']).toEqual({ value: 7 });
  });
});

describe('a calendar hidden by itself', () => {
  const cal = (id: string, ...calendars: string[]) => ({ id, calendars });
  const SCHOOL = 'calendar.school';
  /** Hides these on one card and says what is hidden once it was edited. */
  const moved = (from: Config[], hidden: string[], to: Config[]) => {
    const [before, now] = [from, to].map((profiles) => ({ ...CARD, profiles }));
    settle([before]);
    rememberFilter(choosingCard(before), hidden, startsHidden(before), undefined, storage);
    settle([now]);
    return chosenHidden(choosingCard(now), keptBy(now), startsHidden(now)).sort();
  };
  const BEN = cal('ben', 'calendar.ben', SCHOOL);
  const ANNA = cal('anna', 'calendar.anna', 'calendar.home');

  it.each<[string, Config[], string[], Config[], string[]]>([
    ['stays hidden where it was', [ANNA, BEN], ['ben'], [ANNA, { ...BEN, name: 'B' }], ['ben']],
    [
      'goes hidden to the profile it is moved to',
      [ANNA, BEN],
      ['ben'],
      [cal('anna', 'calendar.anna', 'calendar.home', SCHOOL), cal('ben', 'calendar.ben')],
      ['anna'],
    ],
    [
      'and to every one of several',
      [ANNA, BEN],
      ['ben'],
      [
        cal('anna', 'calendar.anna', SCHOOL),
        cal('ben', 'calendar.ben'),
        cal('zoe', 'calendar.zoe', SCHOOL),
      ],
      ['anna', 'zoe'],
    ],
    [
      'is hidden in a second place it is added to',
      [ANNA, BEN],
      ['ben'],
      [cal('anna', 'calendar.anna', SCHOOL), BEN],
      ['anna', 'ben'],
    ],
    [
      'is hidden in one of two places, as it was left',
      [cal('anna', 'calendar.anna', SCHOOL), BEN],
      ['ben'],
      [cal('anna', 'calendar.anna', SCHOOL), { ...BEN, name: 'B' }],
      ['ben'],
    ],
    [
      'is hidden in the other too once the one it was hidden in lost it',
      [cal('anna', 'calendar.anna', SCHOOL), BEN],
      ['ben'],
      [cal('anna', 'calendar.anna', SCHOOL), cal('ben', 'calendar.ben')],
      ['anna'],
    ],
    [
      'is hidden in both of two places',
      [cal('anna', 'calendar.anna', SCHOOL), BEN],
      ['anna', 'ben'],
      [{ ...cal('anna', 'calendar.anna', SCHOOL), name: 'A' }, BEN],
      ['anna', 'ben'],
    ],
    [
      'has nowhere to be hidden in a profile the filter leaves out',
      [ANNA, BEN],
      ['ben'],
      [
        { ...cal('anna', 'calendar.anna', SCHOOL), show_in_legend: false },
        cal('ben', 'calendar.ben'),
      ],
      [],
    ],
    [
      'goes along when its profile goes',
      [ANNA, BEN],
      ['ben'],
      [ANNA, cal('benjamin', 'calendar.ben', SCHOOL)],
      ['benjamin'],
    ],
  ])('%s', (_what, from, hidden, to, now) => {
    const keys = (ids: string[]) => ids.map((id) => `source:${id}/${SCHOOL}`);
    expect(moved(from, keys(hidden), to)).toEqual(keys(now));
  });

  it('stays hidden when who starts hidden is edited', () => {
    const from = [ANNA, { ...BEN, hidden_by_default: true }];
    expect(moved(from, [`source:ben/${SCHOOL}`], [ANNA, BEN])).toEqual([`source:ben/${SCHOOL}`]);
  });

  it('goes with it once it left the card', () => {
    const gone = [ANNA, cal('ben', 'calendar.ben')];
    expect(moved([ANNA, BEN], [`source:ben/${SCHOOL}`], gone)).toEqual([]);
    expect(keptBy({ ...CARD, profiles: gone })).toEqual({});
  });

  it('is told apart from its profile, which stays hidden and lets it go', () => {
    const to = [cal('anna', 'calendar.anna', 'calendar.home', SCHOOL), cal('ben', 'calendar.ben')];
    expect(moved([ANNA, BEN], ['profile:ben'], to)).toEqual(['profile:ben']);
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
      rememberView(card, view, {}, storage);
      expect([kept(), chosenView(keptBy(CARD), CARD)]).toEqual([
        stored,
        view === 'list' ? undefined : view,
      ]);
    }
  });

  it('a mode is still the choice for its layout after a look at another', () => {
    rememberView(card, 'column', {}, storage);
    rememberView(card, 'month', {}, storage);
    expect(kept()).toEqual({ view: 'month', 'mode.agenda': 'day_cards' });
    expect(chosenView(keptBy(CARD), CARD)).toBe('month');
  });

  it('back to the Summary a card opens in is no choice, though the view is List’s', () => {
    const summary = { ...CARD, agenda: { mode: 'summary' } };
    const own = choosingCard(summary);
    rememberView(own, 'column', {}, storage);
    expect(chosenView(keptBy(summary), summary)).toBe('column');
    rememberView(own, 'list', {}, storage);
    expect(keptBy(summary)).toEqual({});
  });

  it('back to a mode of another layout than Agenda’s leaves its own choice alone', () => {
    rememberPicks(card, {}, { modes: { month: 'weeks' } }, {}, storage);
    rememberView(card, 'month', {}, storage);
    expect(kept()).toEqual({ view: 'month', 'mode.month': 'weeks' });
  });

  it('of who has a lane is one for the card and its full size, and goes with the person', () => {
    const own = { 'profile:ben': false, 'profile:mia': true };
    rememberPicks(card, {}, { who: { own, others: false } }, { full: true }, storage);
    expect(kept()).toEqual({
      'ownLane.profile:ben': false,
      'ownLane.profile:mia': true,
      othersLane: false,
    });
    for (const at of [{}, { full: true }]) {
      expect(chosenLayouts(card, keptBy(CARD), at).picks).toEqual({ who: { own, others: false } });
    }
    rememberPicks(card, { who: { own, others: false } }, { who: { own } }, {}, storage);
    expect(kept()).toEqual({ 'ownLane.profile:ben': false, 'ownLane.profile:mia': true });
    for (const reset of [
      () => resetFullSize(card, storage),
      () => resetChoices(card, '/', storage),
    ]) {
      rememberPicks(card, {}, { who: { own } }, {}, storage);
      expect(reset()).toBe(true);
      expect(kept()).toEqual({});
    }
  });

  it('in the menu changes what was pressed alone, and full size’s apart', () => {
    rememberPicks(card, {}, { counts: { days: 4 }, lanes: { days: true } }, {}, storage);
    // Full size opened on a pressed day has read none of what was chosen in it.
    rememberPicks(card, {}, { counts: { days: 6 } }, { full: true }, storage);
    rememberPicks(card, {}, { lanes: { days: true } }, { full: true }, storage);
    rememberPicks(card, {}, { counts: { days: 5 } }, { full: true }, storage);
    rememberPicks(card, {}, { counts: { days: 6 } }, { full: true }, storage);
    rememberPicks(
      card,
      { counts: { days: 4 }, lanes: { days: true } },
      { lanes: { days: true } },
      {},
      storage,
    );
    expect(kept()).toEqual({
      'lanes.days': true,
      'full.count.days': 6,
      'full.lanes.days': true,
    });
    expect(chosenLayouts(card, keptBy(CARD))).toEqual({
      view: undefined,
      picks: { lanes: { days: true } },
    });
    expect(chosenLayouts(card, keptBy(CARD), { full: true })).toEqual({
      view: undefined,
      picks: { counts: { days: 6 }, lanes: { days: true } },
    });
    expect(resetFullSize(card, storage)).toBe(true);
    expect(kept()).toEqual({ 'lanes.days': true });
    rememberView(card, 'month', { full: true }, storage);
    expect(resetChoices(card, '/home', storage)).toBe(true);
    expect(kept()).toEqual({});
  });

  it('of lanes from when Grid had one switch holds for each of its modes until one is pressed', () => {
    choose(card.key, { lanes: { value: true }, 'full.lanes': { value: false } }, storage);
    const read = (full?: boolean) => chosenLayouts(card, keptBy(CARD), { full }).picks;
    const both = { day: true, days: true };
    expect(read()).toEqual({ lanes: both });
    rememberPicks(card, { lanes: both }, { lanes: { days: true } }, {}, storage);
    expect(kept()).toEqual({ 'lanes.days': true, 'full.lanes': false });
    expect(read()).toEqual({ lanes: { days: true } });
    // A pressed day in full size has read neither.
    rememberPicks(card, {}, { lanes: { day: true } }, { full: true }, storage);
    expect(read(true)).toEqual({ lanes: { day: true, days: false } });
    expect(kept()).not.toHaveProperty('full.lanes');
  });

  it('a view in full size is measured against the one it opens in', () => {
    const full = { full: true };
    const read = () => chosenLayouts(card, keptBy(CARD), full).view;
    rememberView(card, 'column', full, storage);
    expect([kept(), read()]).toEqual([
      { 'full.view': 'agenda', 'full.mode.agenda': 'day_cards' },
      'column',
    ]);
    // Back in Agenda as the card has it, then in the layout full size opens in.
    rememberView(card, 'list', full, storage);
    expect([kept(), read()]).toEqual([{ 'full.view': 'agenda' }, 'list']);
    rememberView(card, 'grid', full, storage);
    expect([kept(), read()]).toEqual([{}, undefined]);
  });

  it('of a mode shows nowhere without the mode button, and is there again with it', () => {
    const off = { modes: false };
    rememberView(card, 'column', {}, storage);
    rememberPicks(card, {}, { counts: { days: 4 }, lanes: { days: true } }, {}, storage);
    const all = kept();
    expect(chosenLayouts(card, keptBy(CARD), off)).toEqual({ view: undefined, picks: {} });
    for (const view of ['month', 'list'] as const) rememberView(card, view, off, storage);
    expect(kept()).toEqual(all);
    rememberView(card, 'month', off, storage);
    expect(chosenLayouts(card, keptBy(CARD), off)).toEqual({ view: 'month', picks: {} });
    rememberView(card, 'list', off, storage);
    expect(chosenLayouts(card, keptBy(CARD))).toEqual({
      view: 'column',
      picks: { modes: { agenda: 'day_cards' }, counts: { days: 4 }, lanes: { days: true } },
    });
  });

  it('Agenda’s mode is its view’s to keep, and nothing pressed is nothing written', () => {
    expect(rememberPicks(card, {}, { modes: { agenda: 'day_cards' } }, {}, storage)).toBe(true);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(IN_USE);
  });

  it('the filter keeps what differs from how the card starts', () => {
    const start = startsHidden(CARD);
    expect(start).toEqual(['profile:mia']);
    rememberFilter(card, ['profile:ben', 'profile:mia'], start, 'profile:anna', storage);
    expect(kept()).toEqual({ 'filter.profile:ben': 'hidden', only: 'profile:anna' });
    rememberFilter(card, [], start, undefined, storage);
    expect(kept()).toEqual({ 'filter.profile:mia': 'shown' });
    expect(chosenHidden(card, keptBy(CARD), start)).toEqual([]);
    rememberFilter(card, start, start, undefined, storage);
    expect(kept()).toEqual({});
  });

  it('a profile hidden whole stays so beside a calendar in it hidden by itself', () => {
    const one = (...calendars: string[]) => ({ ...CARD, profiles: [{ id: 'ivy', calendars }] });
    const own = choosingCard(one('calendar.x'));
    rememberFilter(own, ['profile:ivy'], [], undefined, storage);
    choose(
      own.key,
      { 'filter.source:calendar.x': { value: { in: ['ivy'], of: ['ivy'] } } },
      storage,
    );
    settle([one('calendar.x')]);
    rememberFilter(own, ['profile:ivy'], [], 'profile:ivy', storage);
    const grown = one('calendar.x', 'calendar.y');
    settle([grown]);
    expect(chosenHidden(choosingCard(grown), keptBy(grown), [])).toContain('profile:ivy');
  });

  it('a person added to the card starts as written, whatever was chosen for the others', () => {
    settle([CARD]);
    rememberFilter(card, [], startsHidden(CARD), undefined, storage);
    const zoe = { id: 'zoe', calendars: ['calendar.zoe'], hidden_by_default: true };
    const grown = { ...CARD, profiles: [...PEOPLE, zoe] };
    settle([grown]);
    expect(chosenHidden(choosingCard(grown), keptBy(grown), startsHidden(grown))).toEqual([
      'profile:zoe',
    ]);
  });

  it('a to-do choice changes the members it names together, and forgets undefined', () => {
    rememberTodos(card, { surface: 'todos', sidebarOpen: true }, {}, storage);
    rememberTodos(card, { surface: 'calendar', sidebarOpen: undefined }, {}, storage);
    rememberTodos(card, { listSorts: { 'todo.anna': 'custom' } }, {}, storage);
    expect(chosenTodos(keptBy(CARD), TODO_CHOICE_MEMBERS)).toEqual({
      surface: 'calendar',
      listSorts: { 'todo.anna': 'custom' },
    });
    // The whole map each time, as the views hand it over.
    rememberTodos(card, { listSorts: {} }, {}, storage);
    expect(kept()).toEqual({ surface: 'calendar' });
  });

  it('the width goes by the page, and a Reset takes this page’s alone', () => {
    rememberWidth(card, '/home', 320, storage);
    rememberWidth(card, '/wall', 340, storage);
    rememberView(card, 'month', {}, storage);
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
    expect(rememberView(card, 'month', {}, storage)).toBe(true);
    for (const at of [refusing, null]) {
      expect(rememberView(card, 'month', {}, at)).toBe(false);
      expect(rememberFilter(card, [], start, undefined, at)).toBe(false);
      expect(rememberTodos(card, { surface: 'todos' }, {}, at)).toBe(false);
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
    expect(chosenHidden(choosingCard(CARD), choices, ['profile:mia'])).toEqual([
      'profile:mia',
      'profile:anna',
    ]);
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
    ['filter.source:calendar.school', 'hidden'],
    ['filter.source:calendar.school', { in: [], of: ['ben'] }],
    ['filter.source:calendar.school', { in: [7], of: ['ben'] }],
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
    storage.setItem(CARD_MEMORY_STORAGE_KEY, IN_USE);
    expect(settleAround(around, upgrade, storage)).toBe(false);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(IN_USE);
  });

  it('is kept from the first choice on, with every card on it', () => {
    storage.clear();
    const twin = { ...CARD, title: 'Kitchen' };
    const around = { path: 'home', since: (since += 1), editing: false, cards: [CARD, twin] };
    const card = choosingCard(CARD);
    draftAround(around, card, upgrade, storage);
    expect(settleAround(around, upgrade, storage)).toBe(false);
    // The author's own layout, pressed: no choice.
    rememberView(card, 'list', {}, storage);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBeNull();

    const before = timesSettled();
    rememberView(card, 'month', {}, storage);
    expect(timesSettled(), 'no card has to read its choices again').toBe(before);
    // The neighbor is known, so its edit takes nothing of the card's.
    const edited = { ...twin, title: 'Kitchen wall' };
    settle([CARD, edited]);
    expect([keptBy(CARD).view?.value, keptBy(edited)]).toEqual(['month', {}]);
    settle([{ ...CARD, title: 'Hall' }, edited]);
    expect(keptBy({ ...CARD, title: 'Hall' }).view?.value).toBe('month');
  });

  it('is left alone while somebody edits it', () => {
    const around = { path: 'home', since: 1, editing: true, cards: [CARD] };
    expect(settleAround(around, upgrade, storage)).toBe(false);
    expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(IN_USE);
  });

  it('is drafted only for a card new to a dashboard that is known, and written by nobody', () => {
    const edited = { ...CARD, title: 'Kitchen' };
    const draft = (path: string, config: Config, editing = false) => {
      const before = timesSettled();
      const text = storage.getItem(CARD_MEMORY_STORAGE_KEY);
      const around = { path, since: (since += 1), editing, cards: [config] };
      const card = choosingCard(config);
      draftAround(around, card, upgrade, storage);
      expect(storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(text);
      return [timesSettled() - before, chosenOn(card, storage)?.choices.view?.value];
    };
    expect(draft('home', CARD)).toEqual([0, undefined]);
    settle([CARD]);
    rememberView(choosingCard(CARD), 'month', {}, storage);
    expect([draft('home', CARD), draft('wall', edited), draft('home', edited, true)]).toEqual([
      [0, 'month'],
      [0, undefined],
      [0, undefined],
    ]);
    expect(draft('home', edited)).toEqual([1, 'month']);
    // The same card elsewhere on the page, in a pop-up, stands on no dashboard.
    expect(chosenOn(choosingCard(edited), storage)?.choices).toEqual({});
  });

  it('that is drafted is written down with the first choice, and that on top', () => {
    const edited = { ...CARD, title: 'Kitchen' };
    const card = choosingCard(edited);
    settle([CARD]);
    rememberView(choosingCard(CARD), 'month', {}, storage);
    const around = { path: 'home', since: (since += 1), editing: false, cards: [edited] };
    draftAround(around, card, upgrade, storage);
    rememberFilter(card, ['profile:ben'], [], undefined, storage);
    expect(Object.keys(keptBy(edited)).sort()).toEqual(['filter.profile:ben', 'view']);
    expect(keptBy(CARD)).toEqual({});
  });

  it('that is drafted is written down by no card but its own', () => {
    const edited = { ...CARD, title: 'Kitchen' };
    const elsewhere = { ...CARD, title: 'Hall' };
    settle([CARD]);
    rememberView(choosingCard(CARD), 'month', {}, storage);
    const around = { path: 'home', since: (since += 1), editing: false, cards: [edited] };
    draftAround(around, choosingCard(edited), upgrade, storage);
    rememberView(choosingCard(elsewhere), 'grid', {}, storage);
    resetChoices(choosingCard(elsewhere), '/home', storage);
    rememberFilter(choosingCard(elsewhere), ['profile:ben'], [], undefined, storage);
    expect(Object.keys(keptBy(elsewhere))).toEqual(['filter.profile:ben']);
    expect(keptBy(CARD).view?.value).toBe('month');
    expect(keptBy(edited)).toEqual({});
  });

  it('that is drafted is reset for good', () => {
    const edited = { ...CARD, title: 'Kitchen' };
    const card = choosingCard(edited);
    settle([CARD]);
    rememberView(choosingCard(CARD), 'month', {}, storage);
    const around = { path: 'home', since: (since += 1), editing: false, cards: [edited] };
    draftAround(around, card, upgrade, storage);
    expect(resetChoices(card, '/home', storage)).toBe(true);
    settleAround(around, upgrade, storage);
    expect(chosenOn(card, storage)?.choices).toEqual({});
  });

  it('and shows what it was settled to where the storage takes nothing', () => {
    const edited = { ...CARD, title: 'Kitchen' };
    const card = choosingCard(edited);
    settle([CARD]);
    rememberView(choosingCard(CARD), 'month', {}, storage);
    const full = {
      getItem: (key: string) => storage.getItem(key),
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => {},
    };
    const around = { path: 'home', since: (since += 1), editing: false, cards: [edited] };
    draftAround(around, card, upgrade, full);
    settleAround(around, upgrade, full);
    expect(chosenOn(card, full)?.choices.view.value).toBe('month');
  });
});

describe('a card with a start of its own where it is narrow', () => {
  const NARROW = { ...CARD, narrow: { view: 'month', mode: 'day_list' } };
  /** What is left of a layout picked on it, narrow or not, once it was edited. */
  const left = (narrow: boolean, edit: Config, view: 'grid' | 'list' = 'grid') => {
    storage = deviceInUse();
    settle([NARROW]);
    rememberView(choosingCard(NARROW), view, { narrow }, storage);
    const edited = { ...NARROW, ...edit };
    settle([edited]);
    return chosenView(keptBy(edited), edited);
  };

  it('answers to the start it had', () => {
    const [wide, narrow] = [{ view: 'time_grid' }, { narrow: { view: 'agenda' } }];
    expect([left(false, wide), left(false, narrow)]).toEqual([undefined, 'grid']);
    expect([left(true, wide), left(true, narrow)]).toEqual(['grid', undefined]);
    expect([left(true, { title: 'Hall' }), left(false, { title: 'Hall' })]).toEqual([
      'grid',
      'grid',
    ]);
  });

  it('keeps the author’s own layout where it was picked over the other start', () => {
    expect(left(true, { title: 'Hall' }, 'list')).toBe('list');
  });

  it('has a mode answer to the start’s as well', () => {
    settle([NARROW]);
    const card = choosingCard(NARROW);
    rememberPicks(card, {}, { modes: { month: 'weeks' } }, { narrow: true }, storage);
    const other = { ...NARROW, month: { mode: 'weeks' } };
    settle([other]);
    expect(keptBy(other)['mode.month']?.value).toBe('weeks');
    const own = { ...other, narrow: { view: 'month', mode: 'full_month' } };
    settle([own]);
    expect(keptBy(own)['mode.month']).toBeUndefined();
  });
});
