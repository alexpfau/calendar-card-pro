/**
 * What a card holds back of a calendar: that it is private, its filters, and who sees it. A calendar
 * given one more place on the card, under another person, is as private and as filtered there as in one
 * place it has already, its donor ({@link donorOf}), so nothing the card kept back shows because it
 * stands somewhere else too.
 *
 * Who sees a calendar is its profile's, so no entry can carry it: {@link widensFrom} finds where a new
 * place shows what its donor shows to more viewers, which is said instead.
 *
 * DOM-free.
 */

import * as Profiles from './profiles';
import { deepEqual } from './value';

type Raw = Readonly<Record<string, unknown>>;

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
