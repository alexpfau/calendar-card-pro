/**
 * What a card holds back of a calendar: that it is private, and its filters. A calendar given a second
 * place on the card, under another person or the same one, is as private and as filtered there as where
 * it shows the least, so nothing the card kept back shows because it stands somewhere else too.
 *
 * Every way that adds a place writes it through here: Add, Add Here, another calendar picked for an
 * entry, and Quick Setup's people. Duplicate, Move & Copy and a split copy the entry itself.
 *
 * Who sees a calendar is its profile's, so no entry can carry it: {@link onlySomeSee} finds where a new
 * place shows it to more viewers, which is said instead.
 *
 * DOM-free.
 */

import * as Profiles from './profiles';
import { deepEqual } from './value';

type Raw = Readonly<Record<string, unknown>>;
type Block = Record<string, unknown>;

/** What keeps events of an entry off the card, or their words: an entry's filters and replacement. */
const FILTERS: ReadonlyArray<string> = [
  'allowlist',
  'blocklist',
  'filter_field',
  'filter_match',
  'event_type',
  'days_of_week',
  'starts_after',
  'starts_before',
  'replace_field',
  'replace_pattern',
  'replace_with',
  // An older calendar's own conditions, which its upgrade keeps.
  '_visibility',
];

/** A card's calendar entries, or its lists, as its working form has them. */
export const entriesOf = (config: Raw, key: 'entities' | 'todo_lists'): unknown[] =>
  Array.isArray(config[key]) ? (config[key] as unknown[]) : [];

/** An entry's settings, none where it is written as its id alone. */
export const settingsOf = (entry: unknown): Raw =>
  typeof entry === 'object' && entry !== null ? (entry as Raw) : {};

/** Whether an entry keeps its events private. */
export const isPrivate = (entry: unknown): boolean => settingsOf(entry).private === true;

/** The filters an entry has. */
export const filtersOf = (entry: unknown): Raw =>
  Object.fromEntries(
    Object.entries(settingsOf(entry)).filter(
      ([key, value]) => FILTERS.includes(key) && value !== undefined && value !== null,
    ),
  );

const filterCount = (entry: unknown): number => Object.keys(filtersOf(entry)).length;

/** A profile's entries of one calendar. */
export interface Placement {
  readonly id: string | undefined;
  readonly entries: ReadonlyArray<unknown>;
}

/**
 * Where a card has a calendar.
 *
 * @param config - The card in the editor's working form
 * @param calendar - The calendar's entity id
 * @returns Each profile's entries of it, in the card's order
 */
export function placementsOf(config: Raw, calendar: string): Placement[] {
  const found = new Map<string | undefined, unknown[]>();
  for (const entry of entriesOf(config, 'entities')) {
    if (Profiles.entityOf(entry) !== calendar) continue;
    const id = Profiles.ownerOf(entry);
    found.set(id, [...(found.get(id) ?? []), entry]);
  }
  return [...found].map(([id, entries]) => ({ id, entries }));
}

/**
 * The placement that shows the least: the one whose loosest entry has the most filters, then one with a
 * private entry, then the first.
 *
 * @param placements - The placements
 * @returns It, or undefined where there are none
 */
export function strictest(placements: ReadonlyArray<Placement>): Placement | undefined {
  const rank = ({ entries }: Placement): number =>
    Math.min(...entries.map(filterCount)) + (entries.some(isPrivate) ? 0.5 : 0);
  return placements.reduce<Placement | undefined>(
    (best, each) => (best === undefined || rank(each) > rank(best) ? each : best),
    undefined,
  );
}

/** What a card holds back of a calendar, and where it does. */
export interface HeldBack {
  /** The profile a new place is like. */
  readonly from: string;
  readonly isPrivate: boolean;
  readonly isFiltered: boolean;
  /** What each entry of a new place holds: several where that profile splits the calendar. */
  readonly entries: ReadonlyArray<Raw>;
}

/**
 * What a new place of a calendar holds.
 *
 * @param config - The card in the editor's working form, without the new place
 * @param calendar - The calendar's entity id
 * @returns It, or undefined where the card has no such calendar or holds nothing of it back
 */
export function heldBack(config: Raw, calendar: string): HeldBack | undefined {
  const placements = placementsOf(config, calendar);
  const least = strictest(placements);
  if (least?.id === undefined) return undefined;
  // Its own entries stay as they are to one another; another's private entry makes all of them so.
  const hidden = placements.some((each) => each !== least && each.entries.some(isPrivate));
  const all = least.entries.map((entry) => ({
    ...filtersOf(entry),
    ...((hidden || isPrivate(entry)) && { private: true }),
  }));
  const entries = all.filter((each, at) => all.findIndex((other) => deepEqual(other, each)) === at);
  const held = {
    from: least.id,
    isPrivate: entries.some(isPrivate),
    isFiltered: entries.some((each) => filterCount(each) > 0),
    entries,
  };
  return held.isPrivate || held.isFiltered ? held : undefined;
}

/**
 * The card with every calendar entry just added holding what the card held back of its calendar before.
 *
 * @param before - The card and its keys, before they were added
 * @param after - The card with them, each as its id alone, and its keys
 * @param mint - Makes a key for each entry a split calendar brings beyond the first
 * @returns The card and its keys
 */
export function withHeldBack(
  before: Profiles.Tree,
  after: Profiles.Tree,
  mint: () => number,
): Profiles.Tree {
  const known = new Set(before.keys);
  const keys: number[] = [];
  const entities = entriesOf(after.config, 'entities').flatMap((entry, at): unknown[] => {
    const key = after.keys[at];
    const calendar = Profiles.entityOf(entry);
    const held =
      known.has(key) || calendar === undefined ? undefined : heldBack(before.config, calendar);
    if (held === undefined) {
      keys.push(key);
      return [entry];
    }
    return held.entries.map((settings, n) => {
      keys.push(n === 0 ? key : mint());
      return { ...settingsOf(entry), ...settings };
    });
  });
  return { config: { ...after.config, entities }, keys };
}

/**
 * An entry that reads another calendar now, holding what the card holds back of that one. It is one
 * entry, so of a split calendar it takes the entry that shows the least. Its own filters give way to the
 * calendar's, where it has any.
 *
 * @param entry - The entry, already naming the calendar
 * @param held - What the card holds back
 * @returns The entry
 */
export function heldTo(entry: unknown, { entries, isPrivate: isKept }: HeldBack): Block {
  const least = entries.reduce((best, each) =>
    filterCount(each) > filterCount(best) ? each : best,
  );
  const filters = filtersOf(least);
  const own: Block =
    typeof entry === 'string' ? { entity: entry } : { ...(settingsOf(entry) as Block) };
  if (Object.keys(filters).length > 0) for (const key of FILTERS) delete own[key];
  return { ...own, ...filters, ...(isKept && { private: true }) };
}

const conditionsOf = (config: Raw, id: string): unknown[] => {
  const { visibility } = Profiles.headOf(config, id);
  if (Array.isArray(visibility)) return visibility as unknown[];
  return visibility === undefined || visibility === null ? [] : [visibility];
};

/**
 * The profile whose viewers alone saw a calendar or list, where a new place shows it to others.
 *
 * @param before - The card in the editor's working form, without the new place
 * @param source - The calendar's or the list's entity id
 * @param to - The profile it is put under
 * @param after - The card with that profile
 * @returns The profile's id, or undefined where no more viewers see it
 */
export function onlySomeSee(
  before: Raw,
  source: string,
  to: string,
  after: Raw = before,
): string | undefined {
  const holders = Profiles.profilesOf(before).filter(
    ({ calendars, lists }) => calendars.includes(source) || lists.includes(source),
  );
  if (holders.length === 0 || holders.some(({ id }) => id === to)) return undefined;
  const now = conditionsOf(after, to);
  const isSeen = holders.some(({ id }) => {
    const conditions = conditionsOf(before, id);
    return conditions.length === 0 || deepEqual(conditions, now);
  });
  return isSeen ? undefined : holders[0].id;
}
