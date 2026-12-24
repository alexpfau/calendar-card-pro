/**
 * What a device remembers, carried from v7's stores into v8's (`utils/choice-carry.ts` and
 * `utils/device-choices.ts`): written here by v7.3's own functions, and read back from the stores
 * themselves.
 */
import { describe, expect, it } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import type { Raw } from './helpers/v8-cards';
import * as Profiles from '../src/config/migrate';
import { migrate, upgrade as upgradeV8 } from '../src/config/v8/migrate';
import {
  type Choices,
  MAX_CARDS,
  CARD_MEMORY_STORAGE_KEY as MEMORY,
  choose,
  readChoices,
} from '../src/utils/card-memory';
import { keysOf } from '../src/utils/choice-carry';
import {
  type Upgraded,
  carryOlder,
  choosingCard,
  olderChoices,
  resetChoices,
} from '../src/utils/device-choices';

/** A card from v7.1, whose Anna is one calendar in two lanes, so her chip splits. */
const CARD = {
  entities: [
    { entity: 'calendar.anna', event_type: 'timed', lane: 'x' },
    { entity: 'calendar.anna', event_type: 'all_day', lane: 'y' },
    'calendar.ben',
  ],
  todo_lists: ['todo.anna'],
  toolbar: { show: true },
};
const KEYS = keysOf(upgradeV8(CARD), CARD);
const { successors: SUCCESSORS } = KEYS;
const UP: Upgraded = { config: migrate(CARD) as Raw, old: () => KEYS };
const CHOOSING = choosingCard(UP.config);
const OLD = {
  view: 'calendar_card_pro_view_choice',
  todos: 'calendar_card_pro_todo_choice',
  width: 'calendar_card_pro_sidebar_width',
};

/** A storage that notes the order of its writes and can refuse a store. */
function storage() {
  const items = new Map<string, string>();
  const writes: string[] = [];
  let refused = (_key: string) => false;
  return {
    items,
    writes,
    refuse: (test: (key: string) => boolean) => void (refused = test),
    getItem: (key: string) => items.get(key) ?? null,
    setItem(key: string, text: string) {
      if (refused(key)) throw new Error('full');
      writes.push(key);
      items.set(key, text);
    },
    removeItem(key: string) {
      writes.push(key);
      items.delete(key);
    },
  };
}
type Store = ReturnType<typeof storage>;

const carry = (at: Store) => carryOlder(CHOOSING, UP, at);
const records = (at: Store, name: string): Raw => {
  const text = at.items.get(name);
  return text === undefined ? {} : JSON.parse(text).choices;
};
const values = (choices: Choices) =>
  Object.fromEntries(Object.entries(choices).map(([name, { value }]) => [name, value]));
/** Everything the device holds for the card in v8's store. */
const held = (at: Store) => values(readChoices(CHOOSING.key, at));
const TODOS = { surface: 'todos', sidebarOpen: false, sidebarList: 'list:todo.anna', add: 'todo' };

describe('the keys', () => {
  it("are v7's own for what it kept, whether or not the upgrade found them", () => {
    const expected = {
      profiles: v7.fingerprint(v7.migrate(CARD).config),
      written: v7.fingerprint(CARD),
      successors: Profiles.migrate(CARD).receipt.successors,
    };
    expect(KEYS).toEqual(expected);
    // A card with a new line is upgraded from its old ones alone, and was kept under all of them.
    const mixed = { ...CARD, agenda: { event_gap: '4px' } };
    expect(upgradeV8(mixed).profiles).toBeUndefined();
    expect(keysOf(upgradeV8(mixed), mixed).profiles).toBe(v7.fingerprint(v7.migrate(mixed).config));
  });
});

const BEN_HIDDEN = { 'filter.profile:ben': 'hidden' };

describe('what v7 kept moves once', () => {
  it("from v7.3's key, in v8's words, each against the setting as it is now", () => {
    const at = storage();
    const hidden = ['profile:ben', 'source:anna/calendar.anna'];
    v7.store(KEYS.profiles, { view: 'column', hidden, todos: TODOS, widths: { '/home': 300 } }, at);
    v7.store('another card', { view: 'month' }, at);
    expect(carry(at)).toBe(true);
    expect(held(at)).toEqual({
      'mode.agenda': 'day_cards',
      'filter.profile:ben': 'hidden',
      'filter.source:anna/calendar.anna': 'hidden',
      ...TODOS,
      'width./home': 300,
    });
    expect(readChoices(CHOOSING.key, at)['filter.profile:ben'].against).toEqual({
      setting: 'profile:ben.hidden_by_default',
      value: false,
      written: false,
    });
    expect(Object.keys(records(at, OLD.view))).toEqual(['another card']);
    expect([at.items.has(OLD.todos), at.items.has(OLD.width)]).toEqual([false, false]);
    const before = [...at.items];
    expect(carry(at)).toBe(false);
    expect([...at.items]).toEqual(before);
  });

  it.each([
    // The card opens in its list, so having picked it is no choice.
    ['list', {}],
    ['column', { 'mode.agenda': 'day_cards' }],
    ['grid', { view: 'time_grid' }],
    ['month', { view: 'month' }],
  ])('the layout %s', (view, choice) => {
    const at = storage();
    v7.store(KEYS.profiles, { view, only: 'profile:ben' }, at);
    carry(at);
    expect(held(at)).toEqual({ ...choice, only: 'profile:ben' });
  });

  it("from v7.1's key, whose filter knew calendars and not profiles", () => {
    const at = storage();
    const pieces = SUCCESSORS['calendar.anna'];
    expect(pieces.length).toBe(2);
    v7.store(KEYS.written, { hidden: ['calendar.anna'], only: 'calendar.ben' }, at);
    carry(at);
    expect(held(at)).toEqual({
      ...Object.fromEntries(pieces.map((key) => ['filter.' + key, 'hidden'])),
      only: SUCCESSORS['calendar.ben'][0],
    });
  });

  it('but not Only on what split, which would show less than before', () => {
    const at = storage();
    v7.store(KEYS.written, { only: 'calendar.anna', view: 'grid' }, at);
    carry(at);
    expect(held(at)).toEqual({ view: 'time_grid' });
  });

  it.each([
    ['Only alone', { only: 'profile:ben' }, { only: 'profile:ben' }],
    ['Not Assigned', { only: '@unassigned' }, { only: '@unassigned' }],
    ['a layout there is none of', { view: 'week', only: 'profile:ben' }, { only: 'profile:ben' }],
    ['a profile there is none of', { hidden: ['profile:gone', 'profile:ben'] }, BEN_HIDDEN],
  ])('with %s', (_name, choice, now) => {
    const at = storage();
    v7.store(KEYS.profiles, choice, at);
    carry(at);
    expect(held(at)).toEqual(now);
  });

  it('with nothing hidden, where the card starts someone hidden', () => {
    const config = {
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        {
          id: 'ben',
          calendars: ['calendar.ben'],
          todo_lists: ['todo.ben'],
          hidden_by_default: true,
        },
      ],
    };
    const up = { config, old: () => KEYS };
    const at = storage();
    v7.store(KEYS.profiles, { hidden: [] }, at);
    // Each of v7's two stores for itself: his lists stay as they start.
    expect(values(olderChoices(choosingCard(config), config, up.old(), at)!)).toEqual({
      'filter.profile:ben': 'shown',
    });
    v7.store(KEYS.profiles, { todos: { hiddenLists: [] } }, at);
    expect(values(olderChoices(choosingCard(config), config, up.old(), at)!)).toEqual({
      'filter.profile:ben': 'shown',
      'filter.todo.ben': 'shown',
    });
  });

  it("each store by itself, v7.3's record first where there are two, and both go", () => {
    const at = storage();
    v7.store(KEYS.written, { view: 'month', todos: TODOS }, at);
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    expect(held(at)).toEqual({ view: 'time_grid', ...TODOS });
    expect(at.items.has(OLD.view)).toBe(false);
  });

  it("every page's width at once", () => {
    const at = storage();
    v7.store(KEYS.profiles, { widths: { '/home': 300, '/kitchen': 340 } }, at);
    v7.store('another card', { widths: { '/home': 280 } }, at);
    carry(at);
    expect(held(at)).toEqual({ 'width./home': 300, 'width./kitchen': 340 });
    expect(Object.keys(records(at, OLD.width))).toEqual(['["/home","another card"]']);
  });

  it('leaves alone what a newer version wrote', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid', todos: TODOS }, at);
    at.items.set(MEMORY, '{"version":99,"cards":{}}');
    const before = [...at.items];
    expect(carry(at)).toBe(false);
    expect([...at.items]).toEqual(before);
  });
});

describe('nothing is lost on the way', () => {
  it('the new record is written before the old one goes', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.writes.length = 0;
    carry(at);
    expect(at.writes).toEqual([MEMORY, OLD.view]);
  });

  it('a storage with no room keeps the old one, which the next load carries', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.refuse((key) => key === MEMORY);
    expect(carry(at)).toBe(false);
    expect([held(at), records(at, OLD.view)[KEYS.profiles].view]).toEqual([{}, 'grid']);
    at.refuse(() => false);
    carry(at);
    expect(held(at)).toEqual({ view: 'time_grid' });
  });

  it('a choice made in v8 stays when an older one turns up', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    v7.store(KEYS.profiles, { view: 'month' }, at);
    expect(carry(at)).toBe(false);
    expect(held(at)).toEqual({ view: 'time_grid' });
  });

  it('it stays among the cards a device keeps when there are too many', () => {
    const at = storage();
    for (let index = 0; index < MAX_CARDS; index += 1) {
      choose('card ' + index, { only: { value: 'profile:ben' } }, at);
    }
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    expect(held(at)).toEqual({ view: 'time_grid' });
    expect(Object.keys(JSON.parse(at.items.get(MEMORY)!).cards)).toHaveLength(MAX_CARDS);
  });
});

describe('a Reset', () => {
  const reset = (at: Store) => resetChoices(CHOOSING, '/home', UP.old, at);

  it("leaves nothing to come back, and another page's width alone", () => {
    const at = storage();
    const widths = { '/home': 300, '/kitchen': 340 };
    v7.store(KEYS.profiles, { view: 'grid', todos: TODOS, widths }, at);
    carry(at);
    expect(reset(at)).toBe(true);
    carry(at);
    expect(held(at)).toEqual({ 'width./kitchen': 340 });
  });

  it('takes along a record there was no room to carry', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.refuse((key) => key === MEMORY);
    carry(at);
    reset(at);
    at.refuse(() => false);
    carry(at);
    expect(held(at)).toEqual({});
    expect(at.items.has(OLD.view)).toBe(false);
  });
});
