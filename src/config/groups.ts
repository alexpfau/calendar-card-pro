/**
 * Named groups: the units the calendar filter hides and shows.
 *
 * Without `group`, a unit is one calendar, keyed by its entity id, and everything here answers as
 * the filter always did. An entry's `group` makes it part of a unit named for the group instead,
 * so several calendars, or several entries of one calendar, share one row and one switch
 * (`group: Birthdays` on three calendars, or `group: Business` on a calendar's work entry and
 * `group: Private` on its other).
 *
 * The filter's hidden set holds unit keys: an entity id for a calendar or a list, `group:<name>`
 * for a group. Stored choices therefore keep their shape and need no migration. The card reads
 * the set through the helpers here and never against a bare entity id, which would hide a whole
 * calendar for one group's sake.
 *
 * 🚨 Identity only, and it has to stay that way. The editor imports this, and anything that
 * reaches the card's label or date formatting from here drags Day.js and every locale into
 * `editor.js`, which `check:bundle` refuses. Types only.
 */

import type * as Types from './types';

/** Starts the key of a group's unit; an entity id always reads `domain.object`, so no clash. */
const GROUP_PREFIX = 'group:';

/**
 * A group's identity: its name trimmed, composed (NFC) and case-folded, so "Birthdays",
 * "birthdays" and " birthdays " are one group. Folding goes through upper case first, because
 * lower-casing alone keeps a Greek final sigma apart from its plain form ("ΟΣ" vs "οσ").
 *
 * @param name - An entry's `group`, as written
 * @returns The identity, or '' where the value names no group
 */
export function groupKey(name: unknown): string {
  if (typeof name !== 'string') return '';
  return name.trim().normalize('NFC').toUpperCase().toLowerCase().normalize('NFC');
}

/**
 * The key of a group's filter unit.
 *
 * @param name - A group's name, as written
 * @returns `group:<identity>`, or '' where the value names no group
 */
export function groupUnitKey(name: unknown): string {
  const key = groupKey(name);
  return key === '' ? '' : GROUP_PREFIX + key;
}

/**
 * Whether a filter key is a group's.
 *
 * @param key - A key of the filter's hidden set
 * @returns True for a group's unit
 */
export function isGroupUnit(key: string): boolean {
  return key.startsWith(GROUP_PREFIX);
}

/**
 * The filter unit an entry belongs to: its group's, or its calendar's entity id.
 *
 * Reads a configuration the card normalized or one the editor holds as written.
 *
 * @param entry - An entry of `entities`
 * @returns The unit's key; '' for an entry with no calendar
 */
export function filterUnit(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  if (entry === null || typeof entry !== 'object') return '';
  const block = entry as { entity?: unknown; group?: unknown };
  const grouped = groupUnitKey(block.group);
  if (grouped !== '') return grouped;
  return typeof block.entity === 'string' ? block.entity : '';
}

/**
 * The name a group goes by in the interface: the way its first entry spells it, where the list
 * is given, else the entry's own spelling.
 *
 * @param entry - An entry of `entities`
 * @param entities - The card's `entities` list, to find the first entry's spelling
 * @returns The name, or undefined where the entry has no group
 */
export function groupLabel(entry: unknown, entities?: ReadonlyArray<unknown>): string | undefined {
  if (entry === null || typeof entry !== 'object') return undefined;
  const key = groupUnitKey((entry as { group?: unknown }).group);
  if (key === '') return undefined;
  const first = filterUnits(entities).find((unit) => unit.key === key)?.group;
  return first ?? ((entry as { group: string }).group as string).trim();
}

/** One row of the calendar filter, before names and colors are resolved. */
export interface FilterUnit {
  /** The key the hidden set holds: an entity id, or `group:<identity>`. */
  readonly key: string;

  /** The group's name as its first entry spells it; absent for a calendar. */
  readonly group?: string;

  /** The calendars the unit holds, each once, in the order written. */
  readonly entityIds: ReadonlyArray<string>;

  /** The entries of `entities` that belong to it, in the order written. */
  readonly entries: ReadonlyArray<unknown>;
}

/**
 * Every unit the card's entries make, in the order each first appears.
 *
 * @param entities - The card's `entities` list
 * @returns The units; none for a list that is not an array
 */
export function filterUnits(entities: ReadonlyArray<unknown> | undefined): FilterUnit[] {
  if (!Array.isArray(entities)) return [];

  const units = new Map<string, { group?: string; ids: string[]; entries: unknown[] }>();
  for (const entry of entities) {
    const key = filterUnit(entry);
    if (key === '') continue;
    let unit = units.get(key);
    if (!unit) {
      const group =
        isGroupUnit(key) && entry !== null && typeof entry === 'object'
          ? ((entry as { group: string }).group as string).trim()
          : undefined;
      unit = { group, ids: [], entries: [] };
      units.set(key, unit);
    }
    unit.entries.push(entry);
    const id = typeof entry === 'string' ? entry : (entry as { entity?: unknown }).entity;
    if (typeof id === 'string' && !unit.ids.includes(id)) unit.ids.push(id);
  }

  return [...units].map(([key, { group, ids, entries }]) => ({
    key,
    ...(group === undefined ? {} : { group }),
    entityIds: ids,
    entries,
  }));
}

/**
 * Whether the configuration sets a filter switch for a unit, as far as it says.
 *
 * A calendar reads the entries it has outside any group, the first boolean deciding, exactly as
 * before groups. A group reads its own entries the same way, so the switch on any entry of a
 * group is the group's.
 *
 * @param entities - The card's `entities` list
 * @param unitKey - A unit's key
 * @param flag - The switch
 * @returns The first boolean any entry of the unit sets, or `undefined` where none does
 */
export function unitFlag(
  entities: ReadonlyArray<unknown> | undefined,
  unitKey: string,
  flag: 'show_in_legend' | 'hidden_by_default',
): boolean | undefined {
  if (!Array.isArray(entities)) return undefined;

  for (const entry of entities) {
    if (entry === null || typeof entry !== 'object') continue;
    if (filterUnit(entry) !== unitKey) continue;
    const value = (entry as Partial<Record<typeof flag, unknown>>)[flag];
    if (typeof value === 'boolean') return value;
  }

  return undefined;
}

/**
 * The units the filter lists: every one, less those that set `show_in_legend: false`.
 *
 * @param entities - The card's `entities` list
 * @returns Their keys, in the order each first appears
 */
export function listedUnits(entities: ReadonlyArray<unknown> | undefined): string[] {
  return filterUnits(entities)
    .map((unit) => unit.key)
    .filter((key) => unitFlag(entities, key, 'show_in_legend') !== false);
}

/**
 * The listed units that start hidden: those that set `hidden_by_default: true`.
 *
 * @param entities - The card's `entities` list
 * @returns Their keys
 */
export function startHiddenUnits(entities: ReadonlyArray<unknown> | undefined): string[] {
  return listedUnits(entities).filter(
    (key) => unitFlag(entities, key, 'hidden_by_default') === true,
  );
}

/**
 * Whether the filter hides an entry: its unit is in the hidden set.
 *
 * @param entry - An entry of `entities`, or an event's matched entry
 * @param hidden - The filter's hidden set
 * @returns True where the entry's unit is hidden
 */
export function entryHiddenByFilter(
  entry: Types.EntityConfig | string | undefined,
  hidden: ReadonlySet<string>,
): boolean {
  if (entry === undefined) return false;
  return hidden.has(filterUnit(entry));
}

/**
 * The calendars the filter hides, derived from its hidden set: a calendar is hidden only where
 * every entry of it is, so a calendar one of whose entries sits in a group left showing still
 * draws, and one all of whose entries sit in hidden groups does not. Anything else the set holds,
 * a list's id for one, stays.
 *
 * Returns the same set where the card has no group, so a card without groups reads exactly what
 * it read before.
 *
 * An entry the viewer's visibility conditions already hide (`unavailable`) does not keep its
 * calendar shown, so a calendar whose entries are each hidden by the filter or by a condition,
 * neither alone hiding all of them, counts as hidden.
 *
 * @param entities - The card's `entities` list
 * @param hidden - The filter's hidden set
 * @param unavailable - Whether an entry is hidden for another reason than the filter
 * @returns The hidden calendars and lists
 */
export function hiddenEntityIds(
  entities: ReadonlyArray<unknown> | undefined,
  hidden: ReadonlySet<string>,
  unavailable?: (entry: unknown) => boolean,
): ReadonlySet<string> {
  if (hidden.size === 0 || !Array.isArray(entities)) return hidden;
  if (
    !entities.some((entry) => groupUnitKey((entry as { group?: unknown } | null)?.group) !== '')
  ) {
    return hidden;
  }

  const shown = new Set<string>();
  const seen = new Set<string>();
  for (const entry of entities) {
    const id = typeof entry === 'string' ? entry : (entry as { entity?: unknown } | null)?.entity;
    if (typeof id !== 'string') continue;
    seen.add(id);
    if (!hidden.has(filterUnit(entry)) && !unavailable?.(entry)) shown.add(id);
  }

  const derived = new Set<string>();
  for (const key of hidden) if (isGroupUnit(key) === false && !seen.has(key)) derived.add(key);
  for (const id of seen) if (!shown.has(id)) derived.add(id);
  return derived;
}

/**
 * The units a lane's entries belong to, which the lane is shown through: a lane shows while any
 * of them is not hidden.
 *
 * @param entries - A lane's entries
 * @returns The unit keys, each once
 */
export function entryUnits(entries: ReadonlyArray<unknown>): string[] {
  return [...new Set(entries.map((entry) => filterUnit(entry)).filter((key) => key !== ''))];
}
