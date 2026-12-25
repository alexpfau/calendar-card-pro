/**
 * Which card on a dashboard is one the device knew before somebody edited it.
 *
 * Home Assistant gives a card no identity: an edit changes its fingerprint, and a save builds every
 * card anew without a word about what it replaces. So a card is recognized by elimination. A device
 * remembers which cards a dashboard held; where one is gone and another stands there that was not
 * there before, much like it, that is the same card, edited.
 *
 * **In doubt, nobody is recognized.** Forgetting a choice is what every edit did before; handing it
 * to another card could show or hide a calendar nobody meant. So one card has to be clearly nearer
 * to the other than every rival of either.
 *
 * The visual editor writes an id into each card it saves (`card_id`). It is evidence for which card
 * is which, asked first, and nothing more: a copy of a card carries it too, so no choice is kept
 * under it, and it is no part of a card's fingerprint or outline. Its first save would otherwise be
 * an edit of its own.
 *
 * Pure: no storage, no DOM. `card-memory.ts` remembers, and `dashboard-around.ts` finds the cards.
 */

import { reduced } from './dashboard-note';
import { hasOwn, isConfigBlock } from './helpers';

/**
 * What is remembered of a configuration to tell how far another is from it: a digest for each of
 * its calendars and to-do lists, and one for each line of it.
 */
export interface Outline {
  readonly sources: string;
  readonly lines: string;
}

/** A card as it was, or as it is: its fingerprint and its outline, where it is known. */
export interface KnownCard {
  readonly key: string;
  readonly outline?: Outline;
  /** The id written in it, if any. */
  readonly id?: string;
}

//-----------------------------------------------------------------------------
// THE ID
//-----------------------------------------------------------------------------

/** The line that holds a card's id. */
const ID_KEY = 'card_id';

/**
 * The id written in a card, if there is one to read. YAML takes one of digits alone for a number.
 *
 * @param config - A configuration
 * @returns The id
 */
export function idOf(config: unknown): string | undefined {
  const id = isConfigBlock(config) ? config[ID_KEY] : undefined;
  return (typeof id === 'string' && id !== '') || typeof id === 'number' ? String(id) : undefined;
}

/**
 * A configuration without the card's id.
 *
 * @param config - A configuration
 * @returns It, or a copy without the line
 */
export function withoutId(config: unknown): unknown {
  if (!isConfigBlock(config) || !hasOwn(config, ID_KEY)) return config;
  const rest = { ...config };
  delete rest[ID_KEY];
  return rest;
}

//-----------------------------------------------------------------------------
// DIGESTS
//-----------------------------------------------------------------------------

/**
 * A 53-bit hash of a text. `helpers.ts` › `hashString` gives `calendar.an` and `calendar.c0` the
 * same value, which costs a cache entry there and would make two cards one here, so a card's
 * fingerprint in the memory is taken with this one as well.
 *
 * @param text - Any text
 * @returns Its hash in base 36
 */
export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const DIGITS = 6;
const digest = (text: string) => hashText(text).slice(-DIGITS).padStart(DIGITS, '0');

//-----------------------------------------------------------------------------
// OUTLINES
//-----------------------------------------------------------------------------

/** The fields that name a calendar or a list, at the root and in a profile. */
const SOURCE_FIELDS = ['entities', 'calendars', 'todo_lists'] as const;

/** One list may be written as its id alone. */
const items = (value: unknown): ReadonlyArray<unknown> =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

function sourcesOf(config: unknown): Set<string> {
  const blocks = isConfigBlock(config) ? [config, ...items(config.profiles)] : [];
  const entries = blocks.flatMap((block) =>
    isConfigBlock(block) ? SOURCE_FIELDS.flatMap((field) => items(block[field])) : [],
  );
  const ids = entries.map((entry) => (isConfigBlock(entry) ? entry.entity : entry));
  return new Set(ids.filter((id): id is string => typeof id === 'string'));
}

/**
 * The outline of a configuration.
 *
 * A line is a value and the keys that lead to it, a list's members told apart by nothing but what
 * they say, so moving one changes no line and one put in front leaves the rest alone. Taken of the
 * configuration as v7.3 notes it (`dashboard-note.ts`), so of an action it says the kind alone
 * and of conditions nothing.
 *
 * @param config - A configuration, as its fingerprint is taken from
 * @returns Its outline
 */
export function outlineOf(config: unknown): Outline {
  const lines: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (value === undefined) return;
    if (typeof value !== 'object' || value === null) lines.push(digest(`${path}=${String(value)}`));
    else if (Array.isArray(value)) for (const member of value) walk(member, path);
    else for (const [key, member] of Object.entries(value)) walk(member, `${path}.${key}`);
  };
  walk(reduced(withoutId(config)), '');
  return { sources: [...sourcesOf(config)].map(digest).join(''), lines: lines.join('') };
}

interface Digests {
  readonly counts: ReadonlyMap<string, number>;
  readonly size: number;
}

/** How often each of an outline's digests stands in it, and how many there are. */
function countsOf(digests: string): Digests {
  const counts = new Map<string, number>();
  for (let at = 0; at < digests.length; at += DIGITS) {
    const one = digests.slice(at, at + DIGITS);
    counts.set(one, (counts.get(one) ?? 0) + 1);
  }
  return { counts, size: digests.length / DIGITS };
}

/** How many digests two outlines have in common. */
function inCommon(a: Digests, b: Digests): number {
  let common = 0;
  for (const [one, times] of a.counts) common += Math.min(times, b.counts.get(one) ?? 0);
  return common;
}

type Counted = Record<keyof Outline, Digests>;
const count = ({ sources, lines }: Outline): Counted => ({
  sources: countsOf(sources),
  lines: countsOf(lines),
});

/** Whether two sets of digests share at least half of the smaller one, and anything at all. */
const halfInCommon = (common: number, a: Digests, b: Digests) =>
  common > 0 && common * 2 >= Math.min(a.size, b.size);

/**
 * How many lines stand in one card and not in the other, so one value changed is two of them;
 * infinite for cards too different to be one: less than half of the calendars and lists, or of the
 * lines, of the one that has fewer.
 */
function apart(a: Counted, b: Counted): number {
  if (!halfInCommon(inCommon(a.sources, b.sources), a.sources, b.sources)) return Infinity;
  const common = inCommon(a.lines, b.lines);
  if (!halfInCommon(common, a.lines, b.lines)) return Infinity;
  return a.lines.size + b.lines.size - 2 * common;
}

//-----------------------------------------------------------------------------
// PAIRS
//-----------------------------------------------------------------------------

/**
 * How many lines nearer a card has to be than its nearest rival: more than one changed value, or
 * just that where both stand at the same place on a dashboard that holds as many cards as before.
 * The place alone never decides, since two cards may have changed places as well.
 */
const LEAD = 3;
const LEAD_IN_PLACE = 2;

/** The ids of a card that stands on a dashboard once or more; undefined among them for none. */
type Ids = Set<string | undefined>;

/** Whether the ids say that two cards are not the same: each place has one, and none is shared. */
const areOthers = (a: Ids, b: Ids) =>
  !a.has(undefined) && !b.has(undefined) && ![...a].some((id) => b.has(id));

/** What an id that stands once among some cards belongs to. */
function byId(cards: ReadonlyArray<KnownCard>): Map<string, string> {
  const often = new Map<string, number>();
  for (const { id } of cards) if (id !== undefined) often.set(id, (often.get(id) ?? 0) + 1);
  return new Map(
    cards.flatMap(({ id, key }) =>
      id !== undefined && often.get(id) === 1 ? [[id, key] as const] : [],
    ),
  );
}

/** The new cards an id finds again, each with the fingerprint it had, where its ids agree on it. */
function sameIds(
  before: ReadonlyArray<KnownCard>,
  now: ReadonlyArray<KnownCard>,
  isNew: (key: string) => boolean,
): Array<readonly [key: string, was: string]> {
  const were = byId(before);
  const found = [...byId(now)].flatMap(([id, key]) => {
    const was = were.get(id);
    return was !== undefined && isNew(key) ? [[key, was] as const] : [];
  });
  return found.filter(([key, was]) => found.every((other) => other[0] !== key || other[1] === was));
}

/**
 * Pairs the cards that vanished from a dashboard with those that appeared on it.
 *
 * An id that stands once on either side settles it, however far apart the two are. Two cards that
 * each have an id, and not the same one, are never a pair. The outlines decide the rest.
 *
 * Every card takes part at once, so the answer does not depend on which of them asks. A card that
 * stood there twice and stands there once has vanished once: whichever of the two was edited, both
 * are known. Where nothing is known of one that vanished, nobody is recognized.
 *
 * @param before - The dashboard's cards as they were, in order
 * @param now - Its cards as they are, in order
 * @param existed - Whether the device knew a card already; one it knew has a past of its own, takes
 *   part in no pair and is nobody's rival
 * @returns The fingerprint each edited card had before, by the one it has now
 */
export function pairCards(
  before: ReadonlyArray<KnownCard>,
  now: ReadonlyArray<KnownCard>,
  existed: (key: string) => boolean = () => false,
): Map<string, string> {
  /** The cards by fingerprint, each with the places it stands at. */
  const placed = (cards: ReadonlyArray<KnownCard>) => {
    const byKey = new Map<string, { outline?: Outline; places: number[]; ids: Ids }>();
    cards.forEach(({ key, outline, id }, place) => {
      const one = byKey.get(key);
      if (one) {
        one.places.push(place);
        one.ids.add(id);
      } else byKey.set(key, { outline, places: [place], ids: new Set([id]) });
    });
    return byKey;
  };
  const were = placed(before);
  const are = placed(now);

  const paired = new Map<string, string>();
  const isNew = (key: string) => !were.has(key) && !existed(key);
  const named = sameIds(before, now, isNew);
  const found = new Set<string>();

  const gone = [...were].flatMap(([key, { outline, places, ids }]) => {
    let times = places.length - (are.get(key)?.places.length ?? 0);
    for (const [card, was] of times > 0 ? named : []) {
      if (was !== key) continue;
      times -= 1;
      found.add(card);
      // One nothing is known of has nothing to hand on, and is found all the same.
      if (outline) paired.set(card, was);
    }
    return times > 0 ? [{ key, places, times, outline, ids }] : [];
  });
  // Any card that appeared could be the one nothing is known of.
  if (gone.some(({ outline }) => outline === undefined)) return paired;
  const vanished = gone.map((was) => ({ ...was, counted: count(was.outline as Outline) }));
  const appeared = [...are].flatMap(([key, { outline, places, ids }]) =>
    outline && isNew(key) && !found.has(key) ? [{ key, places, ids, counted: count(outline) }] : [],
  );
  const distances = appeared.map((card) =>
    vanished.map((was) =>
      areOthers(card.ids, was.ids) ? Infinity : apart(card.counted, was.counted),
    ),
  );

  appeared.forEach((card, row) => {
    vanished.forEach((was, column) => {
      const distance = distances[row][column];
      const inPlace =
        before.length === now.length && was.places.some((place) => card.places.includes(place));
      const lead = distance + (inPlace ? LEAD_IN_PLACE : LEAD);
      const others = distances[row].filter((_, other) => other !== column);
      const rivals = distances
        .filter((_, other) => other !== row)
        .map((theirs) => theirs[column])
        .sort((a, b) => a - b);
      // A card gone as many times has room for as many.
      const rival = rivals[was.times - 1] ?? Infinity;
      if (distance < Infinity && rival >= lead && others.every((other) => other >= lead)) {
        paired.set(card.key, was.key);
      }
    });
  });
  return paired;
}
