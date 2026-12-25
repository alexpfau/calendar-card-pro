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
 * Pure: no storage, no DOM. `card-memory.ts` remembers, and `dashboard-around.ts` finds the cards.
 */

import { isConfigBlock } from './helpers';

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
 * they say, so moving one changes no line and one put in front leaves the rest alone.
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
  walk(config, '');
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

/**
 * Pairs the cards that vanished from a dashboard with those that appeared on it.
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
    const byKey = new Map<string, { outline?: Outline; places: number[] }>();
    cards.forEach(({ key, outline }, place) => {
      const one = byKey.get(key);
      if (one) one.places.push(place);
      else byKey.set(key, { outline, places: [place] });
    });
    return byKey;
  };
  const were = placed(before);
  const are = placed(now);

  const gone = [...were].flatMap(([key, { outline, places }]) => {
    const times = places.length - (are.get(key)?.places.length ?? 0);
    return times > 0 ? [{ key, places, times, outline }] : [];
  });
  // Any card that appeared could be the one nothing is known of.
  if (gone.some(({ outline }) => outline === undefined)) return new Map();
  const vanished = gone.map((was) => ({ ...was, counted: count(was.outline as Outline) }));
  const appeared = [...are].flatMap(([key, { outline, places }]) =>
    outline && !were.has(key) && !existed(key) ? [{ key, places, counted: count(outline) }] : [],
  );
  const distances = appeared.map((card) => vanished.map((was) => apart(card.counted, was.counted)));

  const paired = new Map<string, string>();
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
