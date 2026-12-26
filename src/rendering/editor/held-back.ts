/**
 * What a card holds back of a calendar: that it is private, its filters, and who sees it. A calendar
 * given one more place on the card, under another person or the same one, is as private and as filtered there as in one
 * place it has already, its donor ({@link donorOf}), so nothing the card kept back shows because it
 * stands somewhere else too.
 *
 * Every way that adds a place writes it through here: Add, Add Here, another calendar picked for an
 * entry, and Quick Setup's people. Duplicate, Move & Copy and a split copy the entry itself.
 *
 * Who sees a calendar is its profile's, so no entry can carry it: {@link widensFrom} finds where a new
 * place shows what its donor shows to more viewers, which is said instead.
 *
 * DOM-free.
 */

import * as Profiles from './profiles';
import { deepEqual } from './value';

type Raw = Readonly<Record<string, unknown>>;
type Block = Record<string, unknown>;

/** What picks an entry's events by their text, and how that text is read. */
const TEXT: ReadonlyArray<string> = ['allowlist', 'blocklist'];
/** What an event's text is replaced with, which is one rule of three keys. */
const REPLACEMENT: ReadonlyArray<string> = ['replace_field', 'replace_pattern', 'replace_with'];
/** What else keeps an entry's events off the card, each by itself. */
const EACH: ReadonlyArray<string> = [
  'event_type',
  'days_of_week',
  'starts_after',
  'starts_before',
  // An older calendar's own conditions, which its upgrade keeps.
  '_visibility',
];

/** What keeps events of an entry off the card, or their words: an entry's filters and replacement. */
const FILTERS: ReadonlyArray<string> = [
  ...TEXT,
  'filter_field',
  'filter_match',
  ...EACH,
  ...REPLACEMENT,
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

const conditionsOf = (config: Raw, id: string | undefined): unknown[] => {
  if (id === undefined) return [];
  const { visibility } = Profiles.headOf(config, id);
  if (Array.isArray(visibility)) return visibility as unknown[];
  return visibility === undefined || visibility === null ? [] : [visibility];
};

/** Whether only some viewers see a profile. */
export const isLimited = (config: Raw, id: string | undefined): boolean =>
  conditionsOf(config, id).length > 0;

/**
 * Whether an entry surely shows no more of its calendar than another: it has every filter of the
 * other's, each the same. Two that filter by different words show different events, and neither does.
 */
function showsNoMore(entry: unknown, than: unknown): boolean {
  const a = filtersOf(entry);
  const b = filtersOf(than);
  const isMet = (key: string): boolean => b[key] === undefined || deepEqual(a[key], b[key]);
  const read = ({ filter_field: field = 'title', filter_match: match = 'anywhere' }: Raw) => [
    field,
    match,
  ];
  return (
    (isPrivate(entry) || !isPrivate(than)) &&
    [...TEXT, ...EACH].every(isMet) &&
    (TEXT.every((key) => b[key] === undefined) || deepEqual(read(a), read(b))) &&
    (REPLACEMENT.every((key) => b[key] === undefined) ||
      REPLACEMENT.every((key) => deepEqual(a[key], b[key])))
  );
}

/** Of places in order, the first none of the others surely shows less than. */
function leastOf(placements: ReadonlyArray<Placement>): Placement | undefined {
  const isWithin = (a: Placement, b: Placement): boolean =>
    a.entries.every((entry) => b.entries.some((than) => showsNoMore(entry, than)));
  return placements.reduce<Placement | undefined>(
    (best, each) =>
      best === undefined || (isWithin(each, best) && !isWithin(best, each)) ? each : best,
    undefined,
  );
}

/** Those of some places that say yes to a question, or all where none does. */
const preferring = (
  placements: ReadonlyArray<Placement>,
  isPreferred: (placement: Placement) => boolean,
): ReadonlyArray<Placement> => {
  const some = placements.filter(isPreferred);
  return some.length > 0 ? some : placements;
};

/**
 * The place a new one is like. A private one before any other. Then one every viewer sees: what it shows
 * is held back from nobody, where another may show some viewers alone what no filter tells apart. Then
 * the one that surely shows the least, and of those that cannot be compared the first.
 *
 * @param config - The card in the editor's working form
 * @param placements - The places
 * @returns It, or undefined where there are none
 */
export function donorOf(config: Raw, placements: ReadonlyArray<Placement>): Placement | undefined {
  const hidden = preferring(
    preferring(placements, ({ entries }) => entries.some(isPrivate)),
    ({ entries }) => entries.every(isPrivate),
  );
  return leastOf(preferring(hidden, ({ id }) => !isLimited(config, id)));
}

/**
 * Whether a place shows what another does to more viewers: only some see the other, and not the same see
 * this one. Who else holds the calendar says nothing, as they may show other events of it.
 *
 * @param before - The card in the editor's working form, without the new place
 * @param donor - The profile whose calendar or list it shows
 * @param to - The profile it is put under
 * @param after - The card with that profile
 * @returns True where more viewers see it
 */
export const widensFrom = (
  before: Raw,
  donor: string | undefined,
  to: string,
  after: Raw = before,
): boolean =>
  donor !== to &&
  isLimited(before, donor) &&
  !deepEqual(conditionsOf(before, donor), conditionsOf(after, to));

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
  const donor = donorOf(config, placements);
  if (donor?.id === undefined) return undefined;
  // Its own entries stay as they are to one another; another's private entry makes all of them so.
  const hidden = placements.some((each) => each !== donor && each.entries.some(isPrivate));
  const all = donor.entries.map((entry) => ({
    ...filtersOf(entry),
    ...((hidden || isPrivate(entry)) && { private: true }),
  }));
  const entries = all.filter((each, at) => all.findIndex((other) => deepEqual(other, each)) === at);
  const held = {
    from: donor.id,
    isPrivate: entries.some(isPrivate),
    isFiltered: entries.some((each) => Object.keys(filtersOf(each)).length > 0),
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
  const [least] = donorOf(
    {},
    entries.map((each) => ({ id: undefined, entries: [each] })),
  )!.entries;
  const filters = filtersOf(least);
  const own: Block =
    typeof entry === 'string' ? { entity: entry } : { ...(settingsOf(entry) as Block) };
  if (Object.keys(filters).length > 0) for (const key of FILTERS) delete own[key];
  return { ...own, ...filters, ...(isKept && { private: true }) };
}

/**
 * The profile whose viewers alone saw what a new place of a calendar, or a list put elsewhere, shows to
 * others too.
 *
 * @param config - The card in the editor's working form, without the new place
 * @param source - The calendar's or the list's entity id
 * @param to - The profile it is put under; empty for one that is new
 * @returns The profile's id, or undefined where no more viewers see it
 */
export function onlySomeSee(config: Raw, source: string, to: string): string | undefined {
  const donor =
    donorOf(config, placementsOf(config, source))?.id ?? Profiles.holderOfList(config, source)?.id;
  return widensFrom(config, donor, to) ? donor : undefined;
}
