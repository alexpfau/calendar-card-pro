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
  carryOlder,
  choosingCard,
  chosenOn,
  olderChoices,
  resetChoices,
  settleAround,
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
/** The profiles her one calendar went to. */
const ANNAS = SUCCESSORS['calendar.anna'].map((key) => key.slice('profile:'.length));
const CHOOSING = choosingCard(migrate(CARD) as Raw, () => KEYS);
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

const carry = (at: Store) => carryOlder(CHOOSING, at);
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
      'filter.source:calendar.anna': { in: ['anna'], of: ANNAS },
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
    const card = choosingCard(config, () => KEYS);
    const at = storage();
    v7.store(KEYS.profiles, { hidden: [] }, at);
    // Each of v7's two stores for itself: his lists stay as they start.
    expect(values(olderChoices(card, at)!)).toEqual({
      'filter.profile:ben': 'shown',
    });
    v7.store(KEYS.profiles, { todos: { hiddenLists: [] } }, at);
    expect(values(olderChoices(card, at)!)).toEqual({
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

  it('for every card of a dashboard, as it is settled', () => {
    const at = storage();
    const other = { ...CARD, title: 'Hall' };
    const card = (written: Raw) => {
      const upgraded = upgradeV8(written);
      return choosingCard(upgraded.config as Raw, () => keysOf(upgraded, written));
    };
    v7.store(keysOf(upgradeV8(other), other).profiles, { view: 'month' }, at);
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    settleAround({ path: 'home', since: 1, editing: false, cards: [CARD, other] }, card, at);
    expect([held(at), values(readChoices(card(other).key, at))]).toEqual([
      { view: 'time_grid' },
      { view: 'month' },
    ]);
    expect(at.items.has(OLD.view)).toBe(false);
  });

  it('and nothing where a record names no page, or what every object has', () => {
    const at = storage();
    v7.store(KEYS.written, { hidden: ['constructor', 'toString'], only: 'constructor' }, at);
    const width = { [JSON.stringify([7, KEYS.profiles])]: { sidebarWidth: 300, at: 1 } };
    at.items.set(OLD.width, JSON.stringify({ version: 1, choices: width }));
    expect(olderChoices(CHOOSING, at)).toEqual({});
  });

  it('from the first version of v7’s stores alone', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.items.set(OLD.view, at.items.get(OLD.view)!.replace('"version":1', '"version":2'));
    expect(olderChoices(CHOOSING, at)).toBeUndefined();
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

  it('one there is no room for among a device’s cards stays where v7 kept it', () => {
    const at = storage();
    const seen = Date.now() + 1000;
    const against = { setting: 'view', value: 'agenda', written: false };
    const cards = Object.fromEntries(
      Array.from({ length: MAX_CARDS }, (_, n) => [
        `card ${n}`,
        { seen, choices: { view: { value: 'month', against } } },
      ]),
    );
    at.setItem(MEMORY, JSON.stringify({ version: 1, at: 0, cards, dashboards: {} }));
    v7.store(KEYS.written, { view: 'grid' }, at);
    settleAround({ path: 'home', since: 1, editing: false, cards: [CARD] }, () => CHOOSING, at);
    expect(readChoices(CHOOSING.key, at)).toEqual({});
    expect(chosenOn(CHOOSING, at)?.choices.view?.value).toBe('time_grid');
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
  const reset = (at: Store) => resetChoices(CHOOSING, '/home', at);

  it("leaves nothing to come back, and another page's width alone", () => {
    const at = storage();
    const widths = { '/home': 300, '/kitchen': 340 };
    v7.store(KEYS.profiles, { view: 'grid', todos: TODOS, widths }, at);
    carry(at);
    expect(reset(at)).toBe(true);
    carry(at);
    expect(held(at)).toEqual({ 'width./kitchen': 340 });
  });

  it('keeps another page’s width that was still in v7’s store', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid', widths: { '/home': 300, '/kitchen': 340 } }, at);
    expect(reset(at)).toBe(true);
    expect(held(at)).toEqual({ 'width./kitchen': 340 });
    expect([at.items.has(OLD.view), at.items.has(OLD.width)]).toEqual([false, false]);
  });

  it('has worked where there was nothing to forget', () => {
    expect(reset(storage())).toBe(true);
  });

  it('stands against what a tab still running v7 chose since', () => {
    const at = storage();
    v7.store(KEYS.profiles, { widths: { '/kitchen': 340 }, view: 'grid' }, at);
    reset(at);
    resetChoices(CHOOSING, '/kitchen', at);
    // The card's dashboard has it on record, with nothing chosen.
    choose(CHOOSING.key, { only: { value: 'profile:ben' } }, at);
    const memory = JSON.parse(at.items.get(MEMORY)!);
    memory.cards[CHOOSING.key].choices = {};
    at.items.set(MEMORY, JSON.stringify(memory));
    v7.store(KEYS.profiles, { view: 'month' }, at);
    expect(chosenOn(CHOOSING, at)).toEqual({ choices: {}, older: false, edited: false });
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
