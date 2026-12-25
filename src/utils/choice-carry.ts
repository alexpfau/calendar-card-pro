/**
 * Which card a device's choices belong to ({@link keyOf}), and what v7 kept for one, carried into v8
 * once. `view-choice.ts` and `todo-choice.ts` read and write the choices themselves, under the key
 * they are handed; how a card is known again is decided here alone.
 *
 * v7 keeps each choice under the fingerprint of a card's profile shape, or, on a device that has
 * not loaded the card since v7.1, under that of the YAML as written. v8 keeps it under the
 * fingerprint of the upgraded configuration, which the first save doesn't change, and in stores of
 * its own, so that a v7 card on the same Home Assistant can't strip what it doesn't know.
 *
 * A record is written to its new place, and seen among those kept there, before the old one goes, so
 * neither a full storage nor a store full of newer records loses anything: the next load tries
 * again. Nothing marks it as carried. Every old record of a place goes with the first one carried
 * there, so a Reset finds nothing left to come back.
 *
 * Each store goes by itself: a device may hold a layout under one key and its to-dos under the
 * other. The caller keeps the editor's preview out, and a card that reads none of it.
 */

import { isConfigBlock } from './helpers';
import { TODO_CHOICE_STORAGE_KEY, WIDTH_STORAGE_KEY } from './todo-choice';
import {
  type ChoiceStorage,
  STORED_VIEWS,
  VIEW_CHOICE_STORAGE_KEY,
  configFingerprint,
  deviceStorage,
} from './view-choice';
import { migrate } from '../config/migrate';
import type { Upgrade } from '../config/v8/migrate';

/** The stores, by v7's name for each. The sidebar's is keyed by the page's path as well. */
const STORES = {
  view: 'calendar_card_pro_view_choice',
  todos: 'calendar_card_pro_todo_choice',
  width: 'calendar_card_pro_sidebar_width',
} as const;
const NOW: Readonly<Record<keyof typeof STORES, string>> = {
  view: VIEW_CHOICE_STORAGE_KEY,
  todos: TODO_CHOICE_STORAGE_KEY,
  width: WIDTH_STORAGE_KEY,
};

/** One of the stores. */
export type ChoiceStore = keyof typeof STORES;

/** v8's name for a store. */
export const storeName = (store: ChoiceStore): string => NOW[store];

/** The most records a store keeps, the oldest going first, as in v7. */
const MAX_RECORDS = 50;

type Successors = Readonly<Record<string, ReadonlyArray<string>>>;
type Choice = Record<string, unknown>;
type Records = Record<string, Choice>;

/** Whose choices are carried, by fingerprint. */
export interface CardKeys {
  /** The upgraded configuration's. */
  readonly key: string;
  /** Its profile shape's, which v7.2 and v7.3 keep choices under. */
  readonly profiles: string;
  /** The YAML's as written, which came before. */
  readonly written: string;
}

/** The keys, and what each filter key from before profiles became. */
export interface OldKeys extends CardKeys {
  readonly successors: Successors;
}

/**
 * What a card's choices are kept under.
 *
 * @param config - The configuration in v8's shape, which the first save doesn't change
 * @returns The key
 */
export const keyOf = (config: Readonly<Record<string, unknown>>): string =>
  configFingerprint(config);

/**
 * The same with what v7 kept them under, which only a card not in v8's shape yet asks for.
 *
 * @param upgrade - The card's upgrade
 * @param written - The configuration as written
 * @returns The keys
 */
export function keysOf(upgrade: Upgrade, written: Readonly<Record<string, unknown>>): OldKeys {
  const { config, receipt } = upgrade.profiles ?? migrate(written);
  return {
    key: keyOf(upgrade.config),
    profiles: configFingerprint(config),
    written: configFingerprint(written),
    successors: receipt.successors,
  };
}

/** Every record of a store, or undefined where it can't be read, or is a newer version's. */
function readRecords(storage: ChoiceStorage, name: string): Records | undefined {
  try {
    const text = storage.getItem(name);
    if (text === null) return {};
    const parsed: unknown = JSON.parse(text);
    if (!isConfigBlock(parsed) || parsed.version !== 1 || !isConfigBlock(parsed.choices)) {
      return undefined;
    }
    return Object.fromEntries(
      Object.entries(parsed.choices).filter((entry): entry is [string, Choice] =>
        isConfigBlock(entry[1]),
      ),
    );
  } catch {
    return undefined;
  }
}

/** When a record was made, which orders them; the beginning of time for one that doesn't say. */
const timeOf = ({ at }: Choice): number => (typeof at === 'number' ? at : 0);

/** The newest records, as many as a store keeps. */
function newest(records: Records): Records {
  return Object.fromEntries(
    Object.entries(records)
      .sort(([, a], [, b]) => timeOf(b) - timeOf(a))
      .slice(0, MAX_RECORDS),
  );
}

/** Writes a store back; whether it holds the records now. */
function writeRecords(storage: ChoiceStorage, name: string, choices: Records): boolean {
  try {
    if (Object.keys(choices).length === 0) storage.removeItem(name);
    else storage.setItem(name, JSON.stringify({ version: 1, choices }));
    return true;
  } catch {
    return false;
  }
}

/** What an object holds under a stored name, which may be anything, `constructor` included. */
const heldFor = <T>(held: Readonly<Record<string, T>>, name: unknown): T | undefined =>
  typeof name === 'string' && Object.prototype.hasOwnProperty.call(held, name)
    ? held[name]
    : undefined;

/**
 * A record in v8's words: its layout, and the filter's keys where they are from before profiles,
 * which an upgrade into profiles gave successors. A member that holds what no version wrote goes,
 * and the others stay.
 */
function translate(old: Choice, successors: Successors): Choice | undefined {
  const { view, ...rest } = old;
  const next: Choice = { ...heldFor(STORED_VIEWS, view), ...rest };
  for (const list of ['hidden', 'hiddenLists']) {
    if (next[list] === undefined) continue;
    const ids = Array.isArray(next[list]) ? (next[list] as unknown[]) : undefined;
    if (!ids) delete next[list];
    else {
      next[list] = [
        ...new Set(
          ids
            .filter((id) => typeof id === 'string')
            .flatMap((id) => [...(heldFor(successors, id) ?? []), id]),
        ),
      ];
    }
  }
  if (typeof next.only !== 'string') delete next.only;
  const after = heldFor(successors, next.only);
  // Showing one piece of what split would show less than before.
  if (after?.length === 1) next.only = after[0];
  else if (after !== undefined) delete next.only;
  return Object.keys(next).some((key) => key !== 'at') ? next : undefined;
}

/** A store's key for a page and a card, and both read back out of one. */
const widthKey = (path: unknown, card: string) => JSON.stringify([path, card]);
function readWidthKey(key: string): [unknown, unknown] {
  try {
    const parsed: unknown = JSON.parse(key);
    return Array.isArray(parsed) ? [parsed[0], parsed[1]] : [undefined, undefined];
  } catch {
    return [undefined, undefined];
  }
}

/**
 * Carries what a device chose for a card from v7's stores to v8's, once, every page's sidebar
 * width at the same time.
 *
 * @param keys - The card's keys
 * @param stores - The stores the card reads
 * @param storage - Where choices are kept
 * @param now - The time of the move, which orders the records
 * @returns Whether it carried any
 */
export function carryChoices(
  keys: OldKeys,
  stores: ReadonlyArray<ChoiceStore>,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  if (!storage) return false;
  let carried = false;
  for (const store of stores) {
    const old = readRecords(storage, STORES[store]);
    const kept = readRecords(storage, storeName(store));
    if (!old || !kept) continue;
    /** The card's old records, each with the place it goes to; none for one that holds nothing. */
    const found = new Map<string, string | undefined>();
    const added = new Set<string>();
    for (const from of new Set([keys.profiles, keys.written])) {
      const mine = Object.keys(old).filter((key) =>
        store === 'width' ? readWidthKey(key)[1] === from : key === from,
      );
      for (const key of mine) {
        const to = store === 'width' ? widthKey(readWidthKey(key)[0], keys.key) : keys.key;
        const record = translate(old[key], from === keys.profiles ? {} : keys.successors);
        found.set(key, record && to);
        if (record === undefined || Object.prototype.hasOwnProperty.call(kept, to)) continue;
        kept[to] = { ...record, at: now };
        added.add(to);
      }
    }
    const holds = newest(kept);
    const lasts = (to: string) => Object.prototype.hasOwnProperty.call(holds, to);
    if ([...added].some(lasts) && !writeRecords(storage, storeName(store), holds)) continue;
    carried ||= [...added].some(lasts);
    const gone = [...found].filter(([, to]) => to === undefined || lasts(to));
    if (gone.length === 0) continue;
    for (const [key] of gone) delete old[key];
    writeRecords(storage, STORES[store], old);
  }
  return carried;
}

/**
 * What a device chose for a card in one store.
 *
 * @param store - The store
 * @param key - The upgraded configuration's fingerprint
 * @param storage - Where choices are kept
 * @param path - The page's path, for the sidebar's width
 * @returns The record, empty for none
 */
export function readChoice(
  store: ChoiceStore,
  key: string,
  storage: ChoiceStorage | null = deviceStorage(),
  path?: string,
): Readonly<Choice> {
  const at = store === 'width' ? widthKey(path, key) : key;
  return (storage && readRecords(storage, storeName(store))?.[at]) ?? {};
}

/**
 * Forgets what a device chose for a card, as the toolbar's Reset does: every choice, and the
 * sidebar's width on this page alone. An old record that could not be carried yet goes too.
 *
 * @param keys - The card's fingerprints
 * @param stores - The stores the card reads
 * @param path - The page's path
 * @param storage - Where choices are kept
 * @returns Whether the storage holds none of it now
 */
export function forgetChoices(
  keys: CardKeys,
  stores: ReadonlyArray<ChoiceStore>,
  path?: string,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  if (!storage) return false;
  const places = stores.flatMap((store) => [
    { store, name: storeName(store), of: [keys.key] },
    { store, name: STORES[store], of: [keys.profiles, keys.written] },
  ]);
  return places
    .map(({ store, name, of }) => {
      const records = readRecords(storage, name);
      if (!records) return false;
      const mine = of
        .map((card) => (store === 'width' ? widthKey(path, card) : card))
        .filter((key) => Object.prototype.hasOwnProperty.call(records, key));
      for (const key of mine) delete records[key];
      return mine.length === 0 || writeRecords(storage, name, records);
    })
    .every(Boolean);
}
