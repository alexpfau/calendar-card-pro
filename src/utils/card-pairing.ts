/**
 * Which card on a dashboard is one the device knew before somebody edited it.
 *
 * Home Assistant gives a card no identity: an edit changes its fingerprint, and a save builds every
 * card anew without a word about what it replaces. So a card is recognized by elimination. A device
 * remembers which cards a dashboard held; where one is gone and another stands there that was not
 * there before, much like it, that is the same card, edited.
 *
 * Pure: no storage, no DOM. `card-memory.ts` remembers, and `dashboard-around.ts` finds the cards.
 */

import { hashString } from './helpers';

/**
 * What is remembered of a configuration to tell how much another is like it: four characters for
 * each of its calendars and to-do lists, and four for each line of it. A digest rather than the
 * lines, which would take ten times the room.
 */
export interface Outline {
  readonly sources: string;
  readonly lines: string;
}

/** A card as it was, or as it is: its fingerprint and its outline. */
export interface KnownCard {
  readonly key: string;
  readonly outline: Outline;
}

const DIGITS = 4;
const digest = (text: string) => hashString(text).slice(-DIGITS).padStart(DIGITS, '0');

const SOURCE = /^(?:calendar|todo)\.\w+$/;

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
  const sources = new Set<string>();
  const lines: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (value === undefined) return;
    if (typeof value !== 'object' || value === null) {
      if (typeof value === 'string' && SOURCE.test(value)) sources.add(digest(value));
      lines.push(digest(`${path}=${String(value)}`));
    } else if (Array.isArray(value)) {
      for (const member of value) walk(member, path);
    } else {
      for (const [key, member] of Object.entries(value)) walk(member, `${path}.${key}`);
    }
  };
  walk(config, '');
  return { sources: [...sources].join(''), lines: lines.join('') };
}

type Counts = ReadonlyMap<string, number>;

/** How often each of an outline's digests stands in it, and how many there are. */
function countsOf(digests: string): { counts: Counts; size: number } {
  const counts = new Map<string, number>();
  for (let at = 0; at < digests.length; at += DIGITS) {
    const one = digests.slice(at, at + DIGITS);
    counts.set(one, (counts.get(one) ?? 0) + 1);
  }
  return { counts, size: digests.length / DIGITS };
}

/** How many digests two outlines have in common. */
function inCommon(a: Counts, b: Counts): number {
  let common = 0;
  for (const [one, times] of a) common += Math.min(times, b.get(one) ?? 0);
  return common;
}

type Counted = Record<keyof Outline, ReturnType<typeof countsOf>>;
const count = (outline: Outline): Counted => ({
  sources: countsOf(outline.sources),
  lines: countsOf(outline.lines),
});

/**
 * How much two cards are alike, from 0 to 2, or undefined where they cannot be one card: less than
 * half of the calendars and lists of the one that has fewer in common, or none.
 */
function likeness(a: Counted, b: Counted): number | undefined {
  const sources = inCommon(a.sources.counts, b.sources.counts);
  if (sources === 0 || sources * 2 < Math.min(a.sources.size, b.sources.size)) return undefined;
  const lines = inCommon(a.lines.counts, b.lines.counts);
  return (
    sources / (a.sources.size + b.sources.size - sources) +
    lines / (a.lines.size + b.lines.size - lines)
  );
}

/**
 * What the same place among the dashboard's cards is worth. It decides between cards nearly alike
 * that were all edited, and nothing else: measured over random dashboards (`tests/card-pairing.test.ts`),
 * the right card in the hardest case went from 60% to 97%.
 */
const SAME_PLACE = 0.15;

/**
 * Pairs the cards that vanished from a dashboard with those that appeared on it, the most alike
 * first.
 *
 * Every card takes part at once, so the answer does not depend on which of them asks. A card that
 * stood there twice and stands there once has vanished once: whichever of the two was edited, both
 * are known.
 *
 * @param before - The dashboard's cards as they were, in order
 * @param now - Its cards as they are, in order
 * @returns The fingerprint each edited card had before, by the one it has now
 */
export function pairCards(
  before: ReadonlyArray<KnownCard>,
  now: ReadonlyArray<KnownCard>,
): Map<string, string> {
  const vanished = before.map((card, place) => ({ card, place }));
  for (const { key } of now) {
    const still = vanished.findIndex(({ card }) => card.key === key);
    if (still !== -1) vanished.splice(still, 1);
  }
  const known = new Set(before.map(({ key }) => key));
  const appeared = now
    .map((card, place) => ({ card, place }))
    .filter(
      ({ card, place }) =>
        !known.has(card.key) && now.findIndex(({ key }) => key === card.key) === place,
    );

  const were = vanished.map((one) => ({ ...one, counted: count(one.card.outline) }));
  const comparable = before.length === now.length;
  const pairs = appeared.flatMap(({ card, place }) => {
    const counted = count(card.outline);
    return were.flatMap((was) => {
      const alike = likeness(counted, was.counted);
      if (alike === undefined) return [];
      const stayed = comparable && was.place === place;
      return [{ to: card.key, was, alike: stayed ? alike + SAME_PLACE : alike }];
    });
  });
  pairs.sort((a, b) => b.alike - a.alike);

  const paired = new Map<string, string>();
  const taken = new Set<number>();
  for (const { to, was } of pairs) {
    if (paired.has(to) || taken.has(was.place)) continue;
    paired.set(to, was.card.key);
    taken.add(was.place);
  }
  return paired;
}
