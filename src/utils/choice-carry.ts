/**
 * What v7 kept of a device's choices for a card, for v8 to take over once.
 *
 * v7 keeps each choice under the fingerprint of a card's profile shape, or, on a device that has
 * not loaded the card since v7.1, under that of the YAML as written, in three stores of its own: the
 * layout and the filter, the to-dos, and the sidebar's width by the page's path as well. They are
 * read and emptied here and never written to, so going back to v7 starts from the card's settings.
 *
 * A record goes only once v8 holds what was in it (`device-choices.ts`), and then every old record
 * of the card with it, so a Reset finds nothing left to come back.
 */

import { withoutId } from './card-pairing';
import { hasOwn, isConfigBlock } from './helpers';
import type { TodoChoice } from './todo-choice';
import { type ChoiceStorage, configFingerprint } from './view-choice';
import { migrate } from '../config/migrate';
import type { Upgrade } from '../config/v8/migrate';

const VIEW_STORE = 'calendar_card_pro_view_choice';
const TODO_STORE = 'calendar_card_pro_todo_choice';
const WIDTH_STORE = 'calendar_card_pro_sidebar_width';

const STORES = [VIEW_STORE, TODO_STORE, WIDTH_STORE] as const;

/** The stores that may say something about a card: a card without lists has nothing in two. */
const storesOf = (lists: boolean) => (lists ? STORES : [VIEW_STORE]);

/**
 * Whether v7 kept anything on this device, which is asked before the work of finding what it kept a
 * card's choices under.
 *
 * @param storage - The device's storage
 * @param lists - Whether the card has lists
 */
export function holdsOld(storage: ChoiceStorage | null, lists: boolean): boolean {
  try {
    return storesOf(lists).some((name) => storage !== null && storage.getItem(name) !== null);
  } catch {
    return false;
  }
}

type Successors = Readonly<Record<string, ReadonlyArray<string>>>;
type Records = Record<string, Record<string, unknown>>;

/** What v7 kept a card's choices under, and what each filter key from before profiles became. */
export interface OldKeys {
  /** Its profile shape's fingerprint, which v7.2 and v7.3 used. */
  readonly profiles: string;
  /** The YAML's as written, which came before. */
  readonly written: string;
  readonly successors: Successors;
}

/** What v7 kept for a card; a list or a layout as it was stored, unchecked. */
export type OldChoices = TodoChoice & {
  readonly view?: unknown;
  readonly hidden?: ReadonlyArray<string>;
  readonly hiddenLists?: ReadonlyArray<string>;
  readonly only?: string;
  /** The sidebar's widths, by the page's path. */
  readonly widths: ReadonlyArray<readonly [path: string, width: unknown]>;
};

/**
 * What v7 kept a card's choices under. It knew no id, so one written into the card since counts for
 * nothing here either.
 *
 * @param upgrade - The card's upgrade
 * @param written - The configuration as written
 * @returns The keys
 */
export function keysOf(upgrade: Upgrade, written: Readonly<Record<string, unknown>>): OldKeys {
  const { config, receipt } = upgrade.profiles ?? migrate(written);
  return {
    profiles: configFingerprint(withoutId(config)),
    written: configFingerprint(withoutId(written)),
    successors: receipt.successors,
  };
}

/** Every record of a store, or undefined where it can't be read. */
function readRecords(storage: ChoiceStorage, name: string): Records | undefined {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(name) ?? 'null');
    if (!isConfigBlock(parsed) || parsed.version !== 1 || !isConfigBlock(parsed.choices)) {
      return undefined;
    }
    return Object.fromEntries(
      Object.entries(parsed.choices).filter((entry): entry is [string, Records[string]] =>
        isConfigBlock(entry[1]),
      ),
    );
  } catch {
    return undefined;
  }
}

/** The page and the card a width is stored under. */
function readWidthKey(key: string): readonly [path: unknown, card: unknown] {
  try {
    const parsed: unknown = JSON.parse(key);
    return Array.isArray(parsed) ? [parsed[0], parsed[1]] : [undefined, undefined];
  } catch {
    return [undefined, undefined];
  }
}

const texts = (value: unknown): string[] | undefined =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : undefined;

/** A record with the filter's keys from before profiles in the words of the upgrade into them. */
function translate(old: Records[string], successors: Successors): Records[string] {
  const { hidden, hiddenLists, only, ...rest } = old;
  const became = (key: string) => (hasOwn(successors, key) ? successors[key] : undefined);
  const now = (keys: unknown) =>
    texts(keys) && [...new Set(texts(keys)!.flatMap((key) => [...(became(key) ?? []), key]))];
  const after = typeof only === 'string' ? (became(only) ?? [only]) : [];
  return {
    ...rest,
    ...(hidden !== undefined && { hidden: now(hidden) }),
    ...(hiddenLists !== undefined && { hiddenLists: now(hiddenLists) }),
    // Showing one piece of what split would show less than before.
    ...(after.length === 1 && { only: after[0] }),
  };
}

/**
 * What v7 kept for a card. Each store goes by itself: a device may hold a layout under one key and
 * its to-dos under the other, and the later one counts.
 *
 * @param keys - What v7 kept it under
 * @param storage - The device's storage
 * @param lists - Whether the card has lists
 * @returns The choices, or undefined where there are none
 */
export function readOld(
  keys: OldKeys,
  storage: ChoiceStorage | null,
  lists = true,
): OldChoices | undefined {
  if (!storage) return undefined;
  const places = [
    [keys.profiles, {}],
    [keys.written, keys.successors],
  ] as const;
  let found = false;
  let choices: Record<string, unknown> = {};
  for (const name of lists ? [VIEW_STORE, TODO_STORE] : [VIEW_STORE]) {
    const records = readRecords(storage, name) ?? {};
    const place = places.find(([key]) => hasOwn(records, key));
    if (!place) continue;
    found = true;
    choices = { ...choices, ...translate(records[place[0]], place[1]) };
  }
  // When it was chosen, which is no choice.
  delete choices.at;
  const widths = new Map<string, unknown>();
  const stored = Object.entries((lists && readRecords(storage, WIDTH_STORE)) || {});
  // v7.3's own key last, so that it counts where both hold a page.
  for (const [key] of [...places].reverse()) {
    for (const [at, record] of stored) {
      const [path, card] = readWidthKey(at);
      if (card === key && typeof path === 'string') widths.set(path, record.sidebarWidth);
    }
  }
  return found || widths.size > 0 ? ({ ...choices, widths: [...widths] } as OldChoices) : undefined;
}

/**
 * Forgets what v7 kept for a card, once v8 holds it or it was reset.
 *
 * @param keys - What v7 kept it under
 * @param storage - The device's storage
 * @param lists - Whether the card has lists
 */
export function forgetOld(keys: OldKeys, storage: ChoiceStorage | null, lists = true): void {
  const mine = new Set<unknown>([keys.profiles, keys.written]);
  for (const name of storesOf(lists)) {
    const records = storage && readRecords(storage, name);
    if (!records) continue;
    const kept = Object.entries(records).filter(
      ([key]) => !mine.has(name === WIDTH_STORE ? readWidthKey(key)[1] : key),
    );
    if (kept.length === Object.keys(records).length) continue;
    try {
      if (kept.length === 0) storage.removeItem(name);
      else {
        storage.setItem(name, JSON.stringify({ version: 1, choices: Object.fromEntries(kept) }));
      }
    } catch {
      // It stays, and nothing reads it: v8 has a record of the card now.
    }
  }
}
