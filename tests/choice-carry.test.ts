/**
 * What a device remembers, carried from v7's stores into v8's (`utils/choice-carry.ts`): written
 * here by v7.3's own functions, and read back from the stores themselves.
 */
import { describe, expect, it } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import { type Raw, omit } from './helpers/v8-cards';
import * as Profiles from '../src/config/migrate';
import { migrate, upgrade as upgradeV8 } from '../src/config/v8/migrate';
import {
  type ChoiceStore,
  carryChoices,
  forgetChoices,
  keysOf,
  readChoice,
  storeName,
} from '../src/utils/choice-carry';
import { configFingerprint } from '../src/utils/view-choice';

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
const EVERY: ChoiceStore[] = ['view', 'todos', 'width'];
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

const carry = (at: Store, stores = EVERY, now = 1000) => carryChoices(KEYS, stores, at, now);
const records = (at: Store, name: string): Raw => {
  const text = at.items.get(name);
  return text === undefined ? {} : JSON.parse(text).choices;
};
/** Everything the device holds for the card in v8's stores, its time aside. */
const held = (at: Store, path = '/home') =>
  Object.fromEntries(
    EVERY.map((store) => {
      return [store, omit(readChoice(store, KEYS.key, at, path), 'at')];
    }),
  );
const TODOS = { surface: 'todos', sidebarOpen: false, sidebarList: 'list:todo.anna', add: 'todo' };

describe('the keys', () => {
  it("are v7's own for what it kept, whether or not the upgrade found them", () => {
    const expected = {
      key: configFingerprint(migrate(CARD)),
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

describe('the names', () => {
  it("are v8's own, so v7 on the same device strips nothing", () => {
    expect(EVERY.map(storeName)).toEqual(EVERY.map((store) => OLD[store] + '_v8'));
    expect(new Set([KEYS.key, KEYS.profiles, KEYS.written]).size).toBe(3);
  });
});

describe('a record moves once', () => {
  it("from v7.3's key, in v8's words, members it doesn't know included", () => {
    const at = storage();
    const hidden = ['profile:ben', 'source:anna/calendar.anna'];
    v7.store(KEYS.profiles, { view: 'column', hidden, todos: TODOS, widths: { '/home': 300 } }, at);
    v7.store('another card', { view: 'month' }, at);
    carry(at);
    expect(held(at)).toEqual({
      view: { view: 'agenda', mode: 'day_cards', hidden },
      todos: TODOS,
      width: { sidebarWidth: 300 },
    });
    expect(Object.keys(records(at, OLD.view))).toEqual(['another card']);
    expect([at.items.has(OLD.todos), at.items.has(OLD.width)]).toEqual([false, false]);
    const before = [...at.items];
    carry(at, EVERY, 2000);
    expect([...at.items]).toEqual(before);
  });

  it.each([
    ['list', { view: 'agenda', mode: 'list' }],
    ['column', { view: 'agenda', mode: 'day_cards' }],
    ['grid', { view: 'time_grid' }],
    ['month', { view: 'month' }],
  ])('the layout %s', (view, choice) => {
    const at = storage();
    v7.store(KEYS.profiles, { view }, at);
    carry(at);
    expect(held(at).view).toEqual(choice);
  });

  it("from v7.1's key, whose filter knew calendars and not profiles", () => {
    const at = storage();
    const pieces = SUCCESSORS['calendar.anna'];
    expect(pieces.length).toBe(2);
    v7.store(KEYS.written, { hidden: ['calendar.anna'], only: 'calendar.ben' }, at);
    carry(at);
    expect(held(at).view).toEqual({
      hidden: [...pieces, 'calendar.anna'],
      only: SUCCESSORS['calendar.ben'][0],
    });
  });

  it('but not Only on what split, which would show less than before', () => {
    const at = storage();
    v7.store(KEYS.written, { only: 'calendar.anna', view: 'grid' }, at);
    carry(at);
    expect(held(at).view).toEqual({ view: 'time_grid' });
  });

  it.each([
    ['Only alone', { only: 'profile:ben' }],
    ['nothing hidden, which is not the same as no choice', { hidden: [] }],
    ['Not Assigned', { only: '@unassigned' }],
  ])('with %s', (_name, choice) => {
    const at = storage();
    v7.store(KEYS.profiles, choice, at);
    carry(at);
    expect(held(at).view).toEqual(choice);
  });

  it("each store by itself, v7.3's record first where there are two, and both go", () => {
    const at = storage();
    v7.store(KEYS.written, { view: 'month', todos: TODOS }, at);
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    expect(held(at)).toEqual({ view: { view: 'time_grid' }, todos: TODOS, width: {} });
    expect(at.items.has(OLD.view)).toBe(false);
  });

  it("every page's width at once", () => {
    const at = storage();
    v7.store(KEYS.profiles, { widths: { '/home': 300, '/kitchen': 340 } }, at);
    v7.store('another card', { widths: { '/home': 280 } }, at);
    carry(at);
    expect([held(at).width, held(at, '/kitchen').width]).toEqual([
      { sidebarWidth: 300 },
      { sidebarWidth: 340 },
    ]);
    expect(Object.keys(records(at, OLD.width))).toEqual(['["/home","another card"]']);
  });

  it("leaves alone what the card doesn't read, and what a newer version wrote", () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid', todos: TODOS }, at);
    carry(at, ['view']);
    expect(held(at).todos).toEqual({});
    at.items.set(storeName('todos'), '{"version":2,"choices":{}}');
    const before = [...at.items];
    carry(at);
    expect([...at.items]).toEqual(before);
  });
});

describe('nothing is lost on the way', () => {
  it('the new record is written before the old one goes', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.writes.length = 0;
    carry(at);
    expect(at.writes).toEqual([storeName('view'), OLD.view]);
  });

  it('a storage with no room keeps the old one, which the next load carries', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.refuse((key) => key === storeName('view'));
    carry(at);
    expect([held(at).view, records(at, OLD.view)[KEYS.profiles].view]).toEqual([{}, 'grid']);
    at.refuse(() => false);
    carry(at);
    expect(held(at).view).toEqual({ view: 'time_grid' });
  });

  it('a choice made in v8 stays when an older one turns up', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    v7.store(KEYS.profiles, { view: 'month' }, at);
    carry(at);
    expect(held(at).view).toEqual({ view: 'time_grid' });
    expect(at.items.has(OLD.view)).toBe(false);
  });

  it('keeps the newest fifty', () => {
    const at = storage();
    const many = Object.fromEntries(
      Array.from({ length: 50 }, (_, index) => ['card ' + index, { view: 'month', at: index }]),
    );
    at.items.set(storeName('view'), JSON.stringify({ version: 1, choices: many }));
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    carry(at);
    const kept = Object.keys(records(at, storeName('view')));
    expect([kept.length, kept.includes('card 0'), kept.includes(KEYS.key)]).toEqual([
      50,
      false,
      true,
    ]);
  });
});

describe('a store full of later records', () => {
  const later = (store: ChoiceStore, record: Raw) =>
    [
      storeName(store),
      JSON.stringify({
        version: 1,
        choices: Object.fromEntries(
          Array.from({ length: 50 }, (_, index) => ['["/","card ' + index + '"]', record]),
        ),
      }),
    ] as const;

  it('keeps the old one, and its page’s, until there is room', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid', widths: { '/wall': 300 } }, at);
    const crowded = [
      later('view', { view: 'month', at: 5000 }),
      later('width', { sidebarWidth: 200, at: 5000 }),
    ];
    for (const [name, text] of crowded) at.items.set(name, text);
    const before = [...at.items];
    carry(at, EVERY, 1000);
    expect([...at.items]).toEqual(before);
    for (const [name] of crowded) at.items.delete(name);
    carry(at, EVERY, 1000);
    expect([held(at, '/wall').view, held(at, '/wall').width]).toEqual([
      { view: 'time_grid' },
      { sidebarWidth: 300 },
    ]);
  });

  it('takes each page that fits, and leaves the rest where it was', () => {
    const at = storage();
    const pages = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => ['/page-' + index, 200 + index]),
    );
    v7.store(KEYS.profiles, { widths: pages }, at);
    const [name, text] = later('width', { sidebarWidth: 200, at: 5000 });
    const choices = Object.fromEntries(Object.entries(JSON.parse(text).choices).slice(0, 30));
    at.items.set(name, JSON.stringify({ version: 1, choices }));
    carry(at, ['width'], 1000);
    const moved = Object.keys(pages).filter((path) => held(at, path).width.sidebarWidth);
    const left = Object.keys(records(at, OLD.width));
    expect([moved.length, left.length]).toEqual([20, 20]);
    for (const path of moved) expect(left).not.toContain(JSON.stringify([path, KEYS.profiles]));
  });
});

describe('a Reset', () => {
  it("leaves nothing to come back, and another page's width alone", () => {
    const at = storage();
    const widths = { '/home': 300, '/kitchen': 340 };
    v7.store(KEYS.profiles, { view: 'grid', todos: TODOS, widths }, at);
    carry(at);
    expect(forgetChoices(KEYS, EVERY, '/home', at)).toBe(true);
    carry(at);
    expect(held(at)).toEqual({ view: {}, todos: {}, width: {} });
    expect(held(at, '/kitchen').width).toEqual({ sidebarWidth: 340 });
  });

  it('takes along a record there was no room to carry', () => {
    const at = storage();
    v7.store(KEYS.profiles, { view: 'grid' }, at);
    at.refuse((key) => key === storeName('view'));
    carry(at);
    forgetChoices(KEYS, EVERY, '/home', at);
    at.refuse(() => false);
    carry(at);
    expect(held(at).view).toEqual({});
  });
});
