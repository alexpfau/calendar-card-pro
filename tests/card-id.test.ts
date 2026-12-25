/**
 * The id the visual editor writes into a card: evidence for which card is which, and nothing else.
 *
 * No choice is kept under it, and the save that first writes it is no edit of the card.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import {
  type MountedEditor,
  changeField,
  fakeHass,
  lastConfig,
  mountEditor,
  reportsOf,
} from './helpers/editor-host';
import { memoryStorage } from './memory-storage';
import { upgrade } from '../src/config/v8/migrate';
import {
  buildQuickSetupConfig,
  initialAnswers,
  isFreshCard,
} from '../src/rendering/editor/quick-setup';
import { CARD_MEMORY_STORAGE_KEY, choose, readChoices } from '../src/utils/card-memory';
import { type KnownCard, outlineOf, pairCards } from '../src/utils/card-pairing';
import { keysOf } from '../src/utils/choice-carry';
import { choosingCard, chosenOn, keyOf, settleAround } from '../src/utils/device-choices';

// `tests/setup/card-id.ts` leaves the id out for every other file.
vi.unmock('../src/rendering/editor/card-id');

type Config = Record<string, unknown>;

/** A dashboard's near copies: one calendar each of the same two, and little else to tell them by. */
const CARD: Config = {
  type: 'custom:calendar-card-pro',
  config_version: 8,
  title: 'Home',
  view: 'agenda',
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
};
const other = (config: Config, change: Config) => ({ ...config, ...change });
const withId = (id: string, change: Config = {}) => ({ ...CARD, ...change, card_id: id });

let storage: Storage;
let since = 0;
beforeEach(() => {
  storage = memoryStorage();
  const inUse = { version: 1, at: 0, cards: {}, dashboards: {} };
  storage.setItem(CARD_MEMORY_STORAGE_KEY, JSON.stringify(inUse));
});
const settle = (cards: Config[]) =>
  settleAround({ path: 'home', since: (since += 1), editing: false, cards }, choosingCard, storage);
const hide = (config: Config) => {
  const { key, author } = choosingCard(config);
  const against = author('view', { value: 'month' });
  if (typeof against !== 'object') throw new Error('no such choice');
  choose(key, { view: { value: 'month', against } }, storage);
};
const chose = (config: Config) => readChoices(choosingCard(config).key, storage).view?.value;

describe('the id and a card’s fingerprint', () => {
  it('leaves a card with an id the card it was without', () => {
    expect(keyOf(withId('a1'))).toBe(keyOf(CARD));
    expect(outlineOf(withId('a1'))).toEqual(outlineOf(CARD));
    // The line at the root alone: a calendar with one of that name is a calendar that says so.
    const deep = { ...CARD, month: { card_id: 'a1' } };
    expect(keyOf(deep)).not.toBe(keyOf({ ...CARD, month: {} }));
  });

  it('makes the save that writes it no edit: every choice stays where it was', () => {
    settle([CARD]);
    hide(CARD);
    const before = JSON.parse(storage.getItem(CARD_MEMORY_STORAGE_KEY)!);
    settle([withId('a1')]);
    const after = JSON.parse(storage.getItem(CARD_MEMORY_STORAGE_KEY)!);
    expect(chose(withId('a1'))).toBe('month');
    expect(Object.keys(after.cards)).toEqual(Object.keys(before.cards));
    const [key] = Object.keys(before.cards);
    expect(after.cards[key].choices).toEqual(before.cards[key].choices);
    expect(after.cards[key].earlier).toBeUndefined();
  });

  it('is known from that save on', () => {
    settle([CARD, other(CARD, { title: 'Hall' })]);
    hide(CARD);
    settle([withId('a1'), withId('b2', { title: 'Hall' })]);
    // Too alike to tell apart, and both changed at once.
    const [first, second] = [withId('b2', { title: 'x' }), withId('a1', { title: 'y' })];
    settle([first, second]);
    expect([chose(first), chose(second)]).toEqual([undefined, 'month']);
  });
});

describe('the id as evidence', () => {
  const known = (config: Config): KnownCard => ({
    key: keyOf(config),
    outline: outlineOf(config),
    id: config.card_id as string | undefined,
  });
  const pair = (before: Config[], now: Config[]) => {
    const pairs = pairCards(before.map(known), now.map(known));
    return now.map((one) => before.findIndex((was) => keyOf(was) === pairs.get(keyOf(one))));
  };
  const titled = (id: string | undefined, title: string) =>
    id === undefined ? other(CARD, { title }) : withId(id, { title });

  it('finds a card again however much of it changed', () => {
    const all = {
      card_id: 'a1',
      view: 'month',
      profiles: [{ id: 'z', calendars: ['calendar.z'] }],
    };
    expect(pair([withId('a1')], [all])).toEqual([0]);
    expect(pair([CARD], [{ ...all, card_id: undefined }])).toEqual([-1]);
  });

  it('settles near copies that were all edited at once, which nothing else can', () => {
    const [before, now] = [
      ['a', 'b'],
      ['x', 'y'],
    ].map(
      (titles) => (ids: (string | undefined)[]) =>
        titles.map((title, at) => titled(ids[at], title)),
    );
    expect(pair(before(['1', '2']), now(['2', '1']))).toEqual([1, 0]);
    expect(pair(before([undefined, undefined]), now(['2', '1']))).toEqual([-1, -1]);
  });

  it('says nothing where two cards share it, as a copy and its original do', () => {
    // One of the two was edited; the outline says which.
    const copies = [titled('1', 'a'), withId('1', { title: 'b', view: 'grid', height: '9px' })];
    expect(pair(copies, [copies[0], other(copies[1], { title: 'c' })])).toEqual([-1, 1]);
    // Both were, and nothing tells them apart.
    const twins = [titled('1', 'a'), titled('1', 'b')];
    expect(pair(twins, [titled('1', 'x'), titled('1', 'y')])).toEqual([-1, -1]);
  });

  it('keeps two cards with an id of their own apart, however alike', () => {
    expect(pair([titled('1', 'a')], [titled('2', 'b')])).toEqual([-1]);
    // The same two without, or with one that lost its line, are one card.
    expect(pair([titled(undefined, 'a')], [titled('2', 'b')])).toEqual([0]);
    expect(pair([titled('1', 'a')], [titled(undefined, 'b')])).toEqual([0]);
  });

  it('leaves the rest to the outlines, and gives nobody a past taken already', () => {
    const before = [titled('1', 'a'), titled(undefined, 'b')];
    expect(pair(before, [titled(undefined, 'x'), titled('1', 'y')])).toEqual([1, 0]);
    // Its past is the first one's, which the card beside it is as near to.
    expect(pair([titled('1', 'a')], [titled('1', 'x'), titled(undefined, 'y')])).toEqual([0, -1]);
  });

  it('takes no card’s past that still stands, wherever its id went', () => {
    expect(pair([titled('1', 'a')], [titled(undefined, 'a'), titled('1', 'z')])).toEqual([-1, -1]);
  });

  it('finds one of two equal cards by its own id', () => {
    const twins = [titled('1', 'a'), titled('2', 'a')];
    expect(pair(twins, [titled('1', 'x'), titled('2', 'a')])).toEqual([0, -1]);
    expect(pair(twins, [titled('1', 'x'), titled('2', 'y')])).toEqual([0, 0]);
  });

  it('is not held up by a card nothing is known of, once that has been found', () => {
    const forgotten = { ...known(titled('1', 'a')), outline: undefined };
    const now = [titled('1', 'x'), titled(undefined, 'y')].map(known);
    const pairs = pairCards([forgotten, known(titled(undefined, 'b'))], now);
    expect([...pairs]).toEqual([[now[1].key, known(titled(undefined, 'b')).key]]);
  });
});

describe('what a device chose with v7.3', () => {
  /** A card as v7.3 read it, in its own format or in the one before. */
  const V73: Config = {
    type: 'custom:calendar-card-pro',
    config_version: 7,
    view: 'list',
    profiles: CARD.profiles,
    toolbar: { show: true, view_switcher: true, legend: 'chips' },
  };
  const V71: Config = { type: V73.type, entities: ['calendar.anna', 'calendar.ben'], view: 'list' };
  const asCard = (written: Config) => {
    const upgraded = upgrade(written);
    return choosingCard(upgraded.config as Config, () => keysOf(upgraded, written));
  };
  const show = (cards: Config[]) =>
    settleAround({ path: 'home', since: (since += 1), editing: false, cards }, asCard, storage);
  const has = (written: Config) => {
    const { view, ...rest } = chosenOn(asCard(written), storage)?.choices ?? {};
    return [view?.value, Object.keys(rest).filter((name) => name.startsWith('filter.'))];
  };

  it.each([
    ['its own format', V73, (config: Config) => v7.migrate(config).config, 'profile:ben'],
    ['an older one', V71, (config: Config) => v7.migrate(config).config, 'profile:ben'],
    ['an older one, by v7.1', V71, (config: Config) => config, 'calendar.ben'],
  ])('is found by a card that took an id since, written in %s', (_what, card, key, ben) => {
    v7.store(v7.fingerprint(key(card)), { view: 'month', hidden: [ben] }, storage);
    const expected = has(card);
    expect(expected[0]).toBe('month');
    expect(expected[1]).toHaveLength(1);
    expect(has({ ...card, card_id: 'a1' })).toEqual(expected);
    show([{ ...card, card_id: 'a1' }]);
    expect(has({ ...card, card_id: 'a1' }), 'and once it is moved to the new store').toEqual(
      expected,
    );
  });

  it('stays through the editor’s first save, once this version has shown the card', async () => {
    v7.store(
      v7.fingerprint(v7.migrate(V73).config),
      { view: 'month', hidden: ['profile:ben'] },
      storage,
    );
    show([V73]);
    const editor = await mountEditor(structuredClone(V73));
    await changeField(editor, 'card:title', 'Hall');
    const saved = lastConfig(editor)!;
    expect(saved).toMatchObject({ config_version: 8, card_id: expect.any(String) });
    show([saved]);
    expect(has(saved)).toEqual(['month', ['filter.profile:ben']]);
  });
});

describe('the editor', () => {
  const mount = async (config: Config) => {
    const editor = await mountEditor(structuredClone(config), {
      hass: fakeHass({ states: { 'calendar.anna': {}, 'calendar.ben': {} } }),
    });
    // Home Assistant hands each write back.
    editor.addEventListener('config-changed', (event) =>
      editor.setConfig((event as CustomEvent).detail.config),
    );
    return editor;
  };
  const undo = (editor: MountedEditor) => (editor as unknown as { _undo(): void })._undo();

  it('writes one with the first change, keeps it, and sends nothing before', async () => {
    const editor = await mount({ entities: ['calendar.anna'] });
    expect(reportsOf(editor)).toEqual([]);
    await changeField(editor, 'card:title', 'Home');
    const id = lastConfig(editor)?.card_id;
    expect(id).toMatch(/^[a-z][a-z0-9]{7}$/);
    await changeField(editor, 'card:title', 'Hall');
    expect(lastConfig(editor)).toMatchObject({ title: 'Hall', card_id: id });
    expect(reportsOf(editor)).toHaveLength(2);
  });

  it('gives no two cards the same', async () => {
    const ids = new Set<unknown>();
    for (let n = 0; n < 5; n++) {
      const editor = await mount({ entities: ['calendar.anna'] });
      await changeField(editor, 'card:title', 'Home');
      ids.add(lastConfig(editor)?.card_id);
    }
    expect(ids.size).toBe(5);
  });

  it('leaves the one a card has', async () => {
    const editor = await mount({ ...CARD, card_id: 'mine' });
    await changeField(editor, 'card:title', 'Hall');
    expect(lastConfig(editor)?.card_id).toBe('mine');
  });

  it('keeps it through Quick Setup, and is no reason not to offer it', () => {
    const fresh = {
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna'],
      card_id: 'mine',
    };
    expect(isFreshCard(fresh)).toBe(true);
    expect(buildQuickSetupConfig(fresh, initialAnswers(fresh, 'simple_agenda', {})).card_id).toBe(
      'mine',
    );
  });

  it('takes it out with an Undo back to the start', async () => {
    const config = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'] };
    const editor = await mount(config);
    await changeField(editor, 'card:title', 'Home');
    undo(editor);
    expect(lastConfig(editor)).toEqual(config);
  });
});
