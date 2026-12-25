/**
 * The editor opens every card in v8's shape and writes that shape with the first change: what a card
 * draws is the same after its first save but for the change, on the card and full size, and an Undo
 * gives back the YAML as it was. Opening and closing the editor sends nothing. What a viewer chose
 * on the card outlasts that save as well.
 *
 * Over the corpus of every card the docs print and the tests configure (`scripts/v7-oracle/`), read
 * through the modules the card reads itself with (`helpers/v8-candidate.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import { migrate, read } from './helpers/v8-candidate';
import { type Raw, omit } from './helpers/v8-cards';
import { memoryStorage } from './memory-storage';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';
import { profileKey, readProfiles } from '../src/config/profiles';
import { LAYOUT_NAMES, modesOf } from '../src/config/v8/layouts';
import { shapeOf } from '../src/config/v8/shape';
import { CalendarCardProEditor } from '../src/rendering/editor/element';
import {
  CARD_MEMORY_STORAGE_KEY,
  type Choice,
  choose,
  readChoices,
} from '../src/utils/card-memory';
import { choosingCard, settleAround } from '../src/utils/device-choices';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
}));

customElements.define('editor-saves-v8', CalendarCardProEditor);

interface EditorUnderTest extends HTMLElement {
  setConfig(config: Raw): void;
  _writeFieldValue(owner: { kind: 'card' }, field: string, value: unknown): void;
  _commit(label: string, coalesce: undefined, run: () => void): void;
  _undo(): void;
}

/** An editor on a card, holding Home Assistant's side: what it was sent, echoed as it echoes. */
function open(card: Raw) {
  const editor = document.createElement('editor-saves-v8') as unknown as EditorUnderTest;
  const sent: Raw[] = [];
  editor.addEventListener('config-changed', (event) => {
    const { config } = (event as CustomEvent<{ config: Raw }>).detail;
    sent.push(structuredClone(config));
    editor.setConfig(structuredClone(config));
  });
  editor.setConfig(card);
  expect(sent).toEqual([]);
  return {
    sent,
    change: (field: string, value: unknown) =>
      editor._commit('Change', undefined, () =>
        editor._writeFieldValue({ kind: 'card' }, field, value),
      ),
    undo: () => editor._undo(),
  };
}

const TITLE = 'A Title of Its Own';
/** What a card draws, its title aside. */
const drawnBy = (config: Raw) => {
  const answer = structuredClone(read(config, {})) as unknown as Record<
    'card' | 'full',
    { card: { title?: unknown }; sources: { profiles?: { idWritten?: unknown }[] } }
  >;
  for (const { card, sources } of [answer.card, answer.full]) {
    delete card.title;
    // The first save writes every profile's id, so it stops following its name.
    sources.profiles?.forEach((profile) => delete profile.idWritten);
  }
  return answer;
};

/**
 * What a first save writes for a card but its title: the card's own upgrade, line for line. Three
 * things alone are spelled another way: every profile's id is written, a calendar or list that says
 * nothing but its entity is written as that, and a profile's empty list isn't written.
 */
const asSaved = (upgraded: Raw, saved: Raw): Raw => {
  const child = (item: unknown) =>
    typeof item === 'object' && item !== null && Object.keys(item).join() === 'entity'
      ? (item as Raw).entity
      : item;
  const children = (items: unknown) =>
    Array.isArray(items) ? (items.length > 0 ? items.map(child) : undefined) : items;
  return {
    ...omit(upgraded, 'title'),
    ...(Array.isArray(upgraded.profiles) && {
      profiles: (upgraded.profiles as Raw[]).map((profile, at) => ({
        ...profile,
        id: profile.id ?? (saved.profiles as Raw[])[at]?.id,
        calendars: children(profile.calendars),
        todo_lists: children(profile.todo_lists),
      })),
    }),
  };
};

/** The places where two answers differ, so a failure names the option rather than the card. */
function differences(before: unknown, after: unknown, path = ''): string[] {
  if (Object.is(before, after)) return [];
  const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
  if (!isObject(before) || !isObject(after)) {
    return [`${path}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`];
  }
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) =>
    differences(before[key], after[key], `${path}.${key}`),
  );
}

/** Everything a viewer can choose on a card, each with the author's setting it answers to. */
function choicesOn(config: Raw): Record<string, Choice>[] {
  const profiles = readProfiles(config.profiles);
  const ids = profiles.map(({ profile }) => profile.id);
  const lists = profiles.flatMap((one) => one.lists.map(({ entity }) => entity));
  const keys = [...ids.map((id) => profileKey(id)), ...lists];
  const candidates: [string, unknown][] = [
    ...LAYOUT_NAMES.map((layout): [string, unknown] => ['view', layout]),
    ['surface', 'todos'],
    ['surface', 'calendar'],
    ...LAYOUT_NAMES.flatMap((layout) =>
      modesOf(layout).map((mode): [string, unknown] => [`mode.${layout}`, mode]),
    ),
    ...keys.flatMap((key): [string, unknown][] => [
      [`filter.${key}`, 'hidden'],
      [`filter.${key}`, 'shown'],
      ['only', key],
    ]),
    ...profiles.flatMap(({ profile, calendars }) =>
      calendars.map(({ entity }): [string, unknown] => [
        `filter.source:${entity}`,
        { in: [profile.id], of: ids },
      ]),
    ),
    ...lists.flatMap((list): [string, unknown][] => [
      [`listSorts.${list}`, 'alphabetical'],
      ['sidebarList', `list:${list}`],
      ['destination', `list:${list}`],
    ]),
    ['sidebarOpen', true],
    ['sidebarMode', 'today'],
    ['width./home', 320],
    ['add', 'todo'],
  ];
  const { author } = choosingCard(config);
  return candidates.flatMap(([name, value]) => {
    const against = author(name, { value });
    if (!against) return [];
    return [{ [name]: against === true ? { value } : { value, against } }];
  });
}

/** Every twelfth card here; `EDITOR_SAVES_EVERY=1` takes all of them, a minute or two. */
const EVERY = Number(process.env.EDITOR_SAVES_EVERY ?? 12);
const CARDS = [
  ...(readCorpus() as Card[]).filter((_, at) => at % EVERY === 0),
  ...(generatedCards({ every: 100 * EVERY }) as Card[]),
  ...V8_HAND.map((card) => ({ card, from: ['by hand'] })),
].filter(({ card }) => shapeOf(card as Raw) !== 'future');

afterEach(() => document.body.replaceChildren());

describe('the first change someone saves', () => {
  it(
    'writes v8 and draws the card as it was, and Undo takes it back',
    { timeout: EVERY === 1 ? 3_600_000 : 120_000 },
    () => {
      const wrong: unknown[] = [];
      for (const { card, from } of CARDS) {
        const asWritten = omit(card as Raw, 'title');
        const editor = open(structuredClone(asWritten));
        editor.change('card:title', TITLE);
        const saved = editor.sent[0];
        try {
          expect(editor.sent).toHaveLength(1);
          expect(saved).toMatchObject({ config_version: 8, title: TITLE });
          expect(shapeOf(saved)).toBe('v8');
          expect(JSON.stringify(saved)).not.toMatch(/_layouts|_ownerId/);
          // Nothing goes and nothing comes but the change, drawn or not.
          expect(differences(asSaved(migrate(asWritten), saved), omit(saved, 'title'))).toEqual([]);
          expect(differences(drawnBy(migrate(asWritten)), drawnBy(saved))).toEqual([]);
          editor.undo();
          expect(editor.sent[1]).toEqual(asWritten);
        } catch (error) {
          wrong.push({ from, asWritten, saved, error: String(error) });
        }
      }
      expect(wrong).toEqual([]);
    },
  );

  it(
    'leaves everything a viewer chose on the card',
    { timeout: EVERY === 1 ? 3_600_000 : 120_000 },
    () => {
      const lost: unknown[] = [];
      let made = 0;
      for (const { card, from } of CARDS) {
        const asWritten = omit(card as Raw, 'title');
        const before = migrate(asWritten);
        // A card is known by its calendars and lists; one with neither has nothing to choose.
        const held = readProfiles(before.profiles);
        if (!held.some((one) => one.calendars.length > 0 || one.lists.length > 0)) continue;
        const editor = open(structuredClone(asWritten));
        editor.change('card:title', TITLE);
        const saved = editor.sent[0];
        for (const choice of choicesOn(before)) {
          const storage = memoryStorage();
          // A device somebody chose something on before, which keeps the cards of a dashboard.
          storage.setItem(
            CARD_MEMORY_STORAGE_KEY,
            JSON.stringify({ version: 1, at: 0, cards: {}, dashboards: {} }),
          );
          const see = (config: Raw, since: number) =>
            settleAround(
              { path: 'home', since, editing: false, cards: [config] },
              (written) => choosingCard(migrate(written)),
              storage,
            );
          see(asWritten, 1);
          choose(choosingCard(before).key, choice, storage);
          see(saved, 2);
          made += 1;
          const kept = readChoices(choosingCard(migrate(saved)).key, storage);
          const [name] = Object.keys(choice);
          if (JSON.stringify(kept[name]?.value) !== JSON.stringify(choice[name].value)) {
            lost.push({ from, name, choice: choice[name], asWritten, saved });
          }
        }
      }
      expect(lost).toEqual([]);
      expect(made).toBeGreaterThan(CARDS.length);
    },
  );
});
