/**
 * Converting an existing card (backlog item 822): the calendars that already carry a person's
 * picture, and what making each one that person on this card would change.
 *
 * Every card reads as it always did without this (`config/identities.ts`: each calendar's loose
 * entries, with the lists linked to it, are an identity of their own with no look). This module
 * finds the units worth turning into a person and says what doing it would change, so the editor
 * can offer them; nothing is written until the author applies one.
 *
 * - **A candidate** is one calendar whose entries are all loose and all carry the same one
 *   `person.*` picture (`label_type` unset or `image`). Names, lanes and a leftover `group:` are
 *   never evidence, and a list alone never is either: nothing about it says whose it is.
 * - **Clean** where converting it changes only its chip's face, for every viewer: Home Assistant
 *   holds the picture, its entries agree on their look, its lane keeps its name and members, the
 *   lists that come with it draw nothing of their own that the person replaces, no list with its
 *   own conditions could turn its chip into the person's for a viewer the calendar's conditions
 *   hide, Full Size does not name it in its own entities, and no other calendar carries the same
 *   picture. Clean candidates are pre-selected.
 * - **Offered** where converting it is possible but changes more; each change is named.
 * - **Not offered** where the person would draw differently with nothing to choose: Home
 *   Assistant holds no picture, so the chip would gain an initial where it draws nothing today.
 *
 * What a conversion writes is the person, named as the chip is and colored as the calendar is
 * drawn (its own accent as written, else the card's, else the card's built-in default), and
 * `belongs_to` on the calendar's entries and on each list that comes with it. Nothing is removed,
 * reordered or written anywhere else, and the sources' own look keys stay, resting.
 *
 * DOM-free and free of Day.js, as the editor's own modules are.
 */

import { mintId } from './people';
import { entityIdOf } from './synthetic';
import { entityOf, entriesOf } from './todo-list';
import { DEFAULT_CONFIG } from '../../config/config';
import { normalizeIdentities } from '../../config/identities';
import type * as Types from '../../config/types';
import { listLane, normalizeTodoLists } from '../../todos/config';
import { calendarName } from '../../utils/calendar-names';
import * as Helpers from '../../utils/helpers';
import { laneKey } from '../../utils/lanes';
import { personPicture } from '../../utils/person-pictures';

type Raw = Readonly<Record<string, unknown>>;

/** A Home Assistant person's entity id. */
const PERSON_ID = /^person\.[a-z0-9_]+$/;

/** The accent the card draws a calendar in where neither it nor the card sets one. */
export const BUILT_IN_ACCENT = DEFAULT_CONFIG.accent_color as string;

/** A list's keys that draw its look, which a person's look takes the place of. */
const LIST_LOOK_KEYS = ['label', 'label_type', 'label_icon_color', 'lane'] as const;

/** What a conversion changes besides the chip's face. */
export type Change =
  /** The label holds more than the picture: the rest rests under the person. */
  | { readonly kind: 'label_parts' }
  /** The calendar's entries draw in different colors, marks or lanes: all take the person's. */
  | { readonly kind: 'entries_differ' }
  /** Its lane is named by its `lane:` text, and would be named for the person. */
  | { readonly kind: 'lane_name'; readonly from: string; readonly to: string }
  /** Another calendar or list shares its lane, and would stay in a lane of its own. */
  | { readonly kind: 'lane_shared'; readonly lane: string }
  /** A list that comes with it draws a mark or lane of its own, which the person's replaces. */
  | { readonly kind: 'list_look'; readonly list: string }
  /** A list that comes with it draws in a color other than the person's. */
  | { readonly kind: 'list_color'; readonly list: string }
  /** For a viewer the calendar's conditions hide, its list's own chip would become the person's. */
  | { readonly kind: 'viewer'; readonly list: string }
  /** Full Size names the calendar in its own entities, where it stays the calendar's. */
  | { readonly kind: 'full_size' }
  /** Another calendar carries the same picture. */
  | { readonly kind: 'same_picture'; readonly others: ReadonlyArray<string> }
  /** Several calendars become one person: one chip, one color and one lane for all of them. */
  | { readonly kind: 'merge'; readonly calendars: ReadonlyArray<string> };

/** Why a calendar with a person's picture is not offered. */
export type Reason = { readonly kind: 'no_picture'; readonly person: string };

/** How a candidate fares. */
export type Verdict = 'clean' | 'offered' | 'not_offered';

/** One calendar that carries a person's picture, as it is drawn now. */
export interface Unit {
  /** The calendar's entity id, the key its chip and saved choices have now. */
  readonly calendar: string;
  /** The person its picture is. */
  readonly person: string;
  /** Its entries, by index in `entities`. */
  readonly entries: ReadonlyArray<number>;
  /** The lists that come with it, by entity id: linked to it, under no one of their own. */
  readonly lists: ReadonlyArray<string>;
  /** Its chip's name now, which the person takes. */
  readonly name: string;
  /** Its color as written, which the person takes: its own, the card's, or the built-in one. */
  readonly color: string;
  /** Its lane's name now, where it has a lane of its own. */
  readonly lane: string;
}

/** One conversion the review offers: one calendar, or several with one picture made one person. */
export interface Candidate {
  /** Stable while the card is unchanged: the calendar, or `merge:` and the person. */
  readonly key: string;
  readonly verdict: Verdict;
  /** The calendars it converts, in the order written. */
  readonly units: ReadonlyArray<Unit>;
  /** What it changes besides the chip's face; none for a clean one. */
  readonly changes: ReadonlyArray<Change>;
  /** Why it is not offered, for one that is not. */
  readonly reason?: Reason;
  /** The person it writes, as written, its `id` aside, which Apply mints. */
  readonly identity: Readonly<Record<string, unknown>>;
}

/** What the review shows. */
export interface Review {
  /** Every candidate, the calendars one at a time in the order written, merges after. */
  readonly candidates: ReadonlyArray<Candidate>;
  /** The pictures several calendars carry, each with its calendars' candidates and the merge. */
  readonly shared: ReadonlyArray<{
    readonly person: string;
    readonly each: ReadonlyArray<string>;
    readonly merge: string;
  }>;
}

//-----------------------------------------------------------------------------
// READING
//-----------------------------------------------------------------------------

/** Non-empty text, trimmed, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/** Whether `visibility` holds a condition: one, or a list of at least one. */
const conditions = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null;

/** An entry as an object, its entity kept for a bare id. */
const block = (entry: unknown): Record<string, unknown> =>
  typeof entry === 'string'
    ? { entity: entry }
    : Helpers.isConfigBlock(entry)
      ? (entry as Record<string, unknown>)
      : {};

/**
 * The person an entry's label pictures: one `person.*` among its parts, where its `label_type`
 * leaves it a picture.
 *
 * @param entry - The entry as written
 * @returns The person, or undefined
 */
function personOf(entry: Record<string, unknown>): string | undefined {
  if (entry.label_type !== undefined && entry.label_type !== 'image') return undefined;
  const people = Helpers.labelParts(entry.label).filter((part) => PERSON_ID.test(part));
  return people.length === 1 ? people[0] : undefined;
}

/** What an entry's look is made of, as written, for telling two entries apart. */
function lookOf(entry: Record<string, unknown>): string {
  return JSON.stringify([
    text(entry.accent_color) ?? null,
    Helpers.labelParts(entry.label),
    entry.label_type ?? null,
    text(entry.label_icon_color) ?? null,
    entry.label_image_size ?? null,
    laneKey(entry as unknown as Types.EntityConfig),
  ]);
}

/**
 * The identities the YAML names, by id, so an entry naming one is not loose.
 *
 * @param raw - The YAML
 * @returns Their ids
 */
function identityIds(raw: Raw): ReadonlySet<string> {
  return new Set(normalizeIdentities(raw.identities).map((identity) => identity.id));
}

/**
 * Every calendar that carries one person's picture on all of its entries, each entry loose, as
 * it is drawn now, and the lists that would come with it.
 *
 * @param raw - The YAML
 * @param hass - Home Assistant, for names
 * @returns The units, in the order their calendars first appear
 */
export function unitsOf(raw: Raw, hass?: Types.Hass | null): Unit[] {
  const entities = Array.isArray(raw.entities) ? (raw.entities as unknown[]) : [];
  const ids = identityIds(raw);
  const owned = (entry: Record<string, unknown>) => {
    const id = text(entry.belongs_to);
    return id !== undefined && ids.has(id);
  };
  const lists = normalizeTodoLists(raw.todo_lists);
  const cardAccent = text(raw.accent_color);
  const units: Unit[] = [];
  const seen = new Set<string>();
  for (const first of entities) {
    const calendar = entityIdOf(first as string | Types.EntityConfig);
    if (typeof calendar !== 'string' || calendar === '' || seen.has(calendar)) continue;
    seen.add(calendar);
    const entries = entities.flatMap((entry, index) =>
      entityIdOf(entry as string | Types.EntityConfig) === calendar ? [index] : [],
    );
    const blocks = entries.map((index) => block(entities[index]));
    if (blocks.some(owned)) continue;
    const people = [...new Set(blocks.map(personOf))];
    if (people.length !== 1 || people[0] === undefined) continue;
    const head = blocks[0];
    // A list naming no identity the card has follows its calendar (rule T).
    const coming = lists
      .filter(
        (list) =>
          list.link_calendar === calendar &&
          (list.belongs_to === undefined || !ids.has(list.belongs_to)),
      )
      .map((list) => list.entity);
    const named = text(head.lane);
    units.push({
      calendar,
      person: people[0],
      entries,
      lists: coming,
      name: calendarName(calendar, raw as Pick<Types.Config, 'entities'>, hass),
      color: text(head.accent_color) ?? cardAccent ?? BUILT_IN_ACCENT,
      lane: named ?? calendarName(calendar, raw as Pick<Types.Config, 'entities'>, hass),
    });
  }
  return units;
}

/**
 * What converting one calendar changes besides its chip's face.
 *
 * @param raw - The YAML
 * @param unit - The calendar
 * @param group - The calendars converted with it into one person, itself among them: a lane they
 *   share with each other is no change, and the lane takes the first one's name
 * @returns The changes, in a fixed order
 */
function changesOf(raw: Raw, unit: Unit, group: ReadonlyArray<Unit> = [unit]): Change[] {
  const entities = (Array.isArray(raw.entities) ? (raw.entities as unknown[]) : []).map(block);
  const own = unit.entries.map((index) => entities[index]);
  const changes: Change[] = [];
  if (own.some((entry) => Helpers.labelParts(entry.label).length > 1)) {
    changes.push({ kind: 'label_parts' });
  }
  if (new Set(own.map(lookOf)).size > 1) changes.push({ kind: 'entries_differ' });

  const head = own[0];
  const lane = laneKey(head as unknown as Types.EntityConfig);
  const named = text(head.lane);
  const to = group[0].name;
  if (named !== undefined && named !== to) changes.push({ kind: 'lane_name', from: named, to });
  const configs = entities as unknown as Types.EntityConfig[];
  const lists = normalizeTodoLists(raw.todo_lists);
  const entries = new Set(group.flatMap((each) => each.entries));
  const coming = new Set(group.flatMap((each) => each.lists));
  const sharesEntry = entities.some(
    (entry, index) =>
      !entries.has(index) && laneKey(entry as unknown as Types.EntityConfig) === lane,
  );
  const sharesList = lists.some(
    (list) =>
      !coming.has(list.entity) && listLane(list.lane ?? list.link_calendar, configs) === lane,
  );
  if (sharesEntry || sharesList) changes.push({ kind: 'lane_shared', lane: unit.lane });

  const ownAccent = text(head.accent_color) !== undefined;
  const followsHa = text(raw.accent_color) === 'home-assistant';
  const conditioned = own.some((entry) => conditions(entry.visibility));
  for (const entity of unit.lists) {
    const list = lists.find((each) => each.entity === entity)!;
    const written = list as unknown as Record<string, unknown>;
    if (LIST_LOOK_KEYS.some((key) => written[key] !== undefined)) {
      changes.push({ kind: 'list_look', list: entity });
    }
    // A list linked to a calendar with no accent of its own draws in the lists' palette today.
    const color = text(written.color);
    if (color !== undefined ? color !== unit.color : !ownAccent && !followsHa) {
      changes.push({ kind: 'list_color', list: entity });
    }
    if (conditioned && conditions(list.visibility)) {
      changes.push({ kind: 'viewer', list: entity });
    }
  }

  const overlay = Helpers.isConfigBlock(raw.overlay) ? raw.overlay : undefined;
  const fullSize = Array.isArray(overlay?.entities) ? (overlay.entities as unknown[]) : [];
  if (fullSize.some((entry) => entityIdOf(entry as string | Types.EntityConfig) === unit.calendar))
    changes.push({ kind: 'full_size' });
  return changes;
}

/**
 * The person a conversion writes, its `id` aside: named as the chip is, the picture its calendars
 * carry, colored as the first is drawn, with its label's modifiers and its chip's switches.
 *
 * @param raw - The YAML
 * @param units - The calendars it converts
 * @returns The person, as written
 */
function identityFor(raw: Raw, units: ReadonlyArray<Unit>): Record<string, unknown> {
  const [unit] = units;
  const entities = Array.isArray(raw.entities) ? (raw.entities as unknown[]) : [];
  const head = block(entities[unit.entries[0]]);
  const flag = (key: 'show_in_legend' | 'hidden_by_default') => {
    for (const index of unit.entries) {
      const value = block(entities[index])[key];
      if (typeof value === 'boolean') return value;
    }
    return undefined;
  };
  const shown = flag('show_in_legend');
  const hidden = flag('hidden_by_default');
  return {
    kind: 'person',
    name: unit.name,
    person: unit.person,
    color: unit.color,
    ...(head.label_icon_color !== undefined && {
      label_icon_color: structuredClone(head.label_icon_color),
    }),
    ...(head.label_image_size !== undefined && {
      label_image_size: structuredClone(head.label_image_size),
    }),
    ...(shown !== undefined && { show_in_legend: shown }),
    ...(hidden !== undefined && { hidden_by_default: hidden }),
  };
}

/**
 * The review: every calendar that carries a person's picture, clean, offered or not offered, and
 * for each picture several calendars carry, the merge into one person.
 *
 * @param raw - The YAML
 * @param hass - Home Assistant, for names and pictures
 * @returns The review
 */
export function reviewOf(raw: Raw, hass?: Types.Hass | null): Review {
  const units = unitsOf(raw, hass);
  const byPerson = new Map<string, Unit[]>();
  for (const unit of units) byPerson.set(unit.person, [...(byPerson.get(unit.person) ?? []), unit]);
  const candidates: Candidate[] = [];
  const shared: Array<{ person: string; each: string[]; merge: string }> = [];
  for (const unit of units) {
    const identity = identityFor(raw, [unit]);
    if (personPicture(unit.person, hass) === undefined) {
      candidates.push({
        key: unit.calendar,
        verdict: 'not_offered',
        units: [unit],
        changes: [],
        reason: { kind: 'no_picture', person: unit.person },
        identity,
      });
      continue;
    }
    const changes = changesOf(raw, unit);
    const others = byPerson
      .get(unit.person)!
      .filter((each) => each !== unit && personPicture(each.person, hass) !== undefined)
      .map((each) => each.calendar);
    if (others.length > 0) changes.push({ kind: 'same_picture', others });
    candidates.push({
      key: unit.calendar,
      verdict: changes.length === 0 ? 'clean' : 'offered',
      units: [unit],
      changes,
      identity,
    });
  }
  for (const [person, group] of byPerson) {
    if (group.length < 2 || personPicture(person, hass) === undefined) continue;
    // Each change once: two calendars in one shared lane name it alike.
    const seen = new Set<string>();
    const changes: Change[] = [
      { kind: 'merge', calendars: group.map((unit) => unit.calendar) },
      ...group
        .flatMap((unit) => changesOf(raw, unit, group))
        .filter((change) => {
          const key = JSON.stringify(change);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
    ];
    const key = `merge:${person}`;
    candidates.push({
      key,
      verdict: 'offered',
      units: group,
      changes,
      identity: identityFor(raw, group),
    });
    shared.push({ person, each: group.map((unit) => unit.calendar), merge: key });
  }
  return { candidates, shared };
}

/**
 * The candidates the landing line counts: those the review offers, clean or not.
 *
 * @param review - The review
 * @returns The candidates
 */
export function offered(review: Review): Candidate[] {
  return review.candidates.filter((candidate) => candidate.verdict !== 'not_offered');
}

/**
 * The calendars the landing line counts: each one the review offers, once.
 *
 * @param review - The review
 * @returns Their entity ids
 */
export function offeredCalendars(review: Review): string[] {
  return [
    ...new Set(
      offered(review).flatMap((candidate) => candidate.units.map((unit) => unit.calendar)),
    ),
  ];
}

/**
 * The candidates pre-selected: every clean one.
 *
 * @param review - The review
 * @returns Their keys
 */
export function preselected(review: Review): string[] {
  return review.candidates
    .filter((candidate) => candidate.verdict === 'clean')
    .map((candidate) => candidate.key);
}

/**
 * What a set of candidates says, as the landing line remembers having been declined: each
 * calendar the review offers with its picture. A calendar given a picture later brings the line
 * back.
 *
 * @param review - The review
 * @returns The signature, empty where nothing is offered
 */
export function signatureOf(review: Review): string {
  return offered(review)
    .filter((candidate) => candidate.units.length === 1)
    .map((candidate) => `${candidate.units[0].calendar}=${candidate.units[0].person}`)
    .sort()
    .join('|');
}

/**
 * The candidate that converts one calendar alone, as its page offers it.
 *
 * @param review - The review
 * @param calendar - The calendar's entity id
 * @returns The candidate, where the review offers it
 */
export function candidateFor(review: Review, calendar: string): Candidate | undefined {
  return review.candidates.find(
    (candidate) => candidate.key === calendar && candidate.verdict !== 'not_offered',
  );
}

//-----------------------------------------------------------------------------
// WRITING
//-----------------------------------------------------------------------------

/**
 * An entry with `belongs_to` set, every other key as written; a bare id becomes an object to
 * hold it.
 *
 * @param entry - The entry as written
 * @param id - The identity's id
 * @returns The entry
 */
function owned(entry: unknown, id: string): unknown {
  if (typeof entry === 'string') return { entity: entry, belongs_to: id };
  if (!Helpers.isConfigBlock(entry)) return entry;
  return { ...entry, belongs_to: id };
}

/**
 * Writes the candidates chosen: one person each, appended to `identities`, and `belongs_to` on
 * the entries of each calendar it converts and on every entry of `todo_lists` naming a list that
 * comes with one. Two candidates that would convert the same calendar keep the first. Nothing
 * else in the YAML changes.
 *
 * @param raw - The YAML
 * @param chosen - The candidates, in the order to write them
 * @returns The YAML after the change, and the ids written
 */
export function applyCandidates(
  raw: Raw,
  chosen: ReadonlyArray<Candidate>,
): { readonly raw: Raw; readonly ids: ReadonlyArray<string> } {
  if (raw.identities !== undefined && raw.identities !== null && !Array.isArray(raw.identities)) {
    return { raw, ids: [] };
  }
  const identities = Array.isArray(raw.identities) ? [...(raw.identities as unknown[])] : [];
  // An id nothing reads yet may still be named: a `belongs_to` left from an identity removed by
  // hand would put its calendar or list under the new person, so those are taken too.
  const named = (entries: unknown): string[] =>
    entriesOf(entries).flatMap((entry) => {
      const id = Helpers.isConfigBlock(entry) ? text(entry.belongs_to) : undefined;
      return id === undefined ? [] : [id];
    });
  const taken = [
    ...identities.flatMap((each) => {
      const id = Helpers.isConfigBlock(each) ? text(each.id) : undefined;
      return id === undefined ? [] : [id];
    }),
    ...named(raw.entities),
    ...named(raw.todo_lists),
  ];
  const entities = Array.isArray(raw.entities) ? [...(raw.entities as unknown[])] : [];
  const lists = new Map<string, string>();
  const done = new Set<string>();
  const ids: string[] = [];
  for (const candidate of chosen) {
    if (candidate.verdict === 'not_offered') continue;
    if (candidate.units.some((unit) => done.has(unit.calendar))) continue;
    const id = mintId(String(candidate.identity.name ?? ''), 'person', taken);
    taken.push(id);
    ids.push(id);
    identities.push({ id, ...structuredClone(candidate.identity) });
    for (const unit of candidate.units) {
      done.add(unit.calendar);
      for (const index of unit.entries) entities[index] = owned(entities[index], id);
      for (const list of unit.lists) lists.set(list, id);
    }
  }
  if (ids.length === 0) return { raw, ids };
  const next: Record<string, unknown> = { ...raw, identities, entities };
  if (lists.size > 0) {
    next.todo_lists = entriesOf(raw.todo_lists).map((entry) => {
      const entity = entityOf(entry);
      // A list naming an identity the card lacks follows its calendar as it is; its line stays.
      const own = Helpers.isConfigBlock(entry) ? text(entry.belongs_to) : undefined;
      return typeof entity === 'string' && lists.has(entity) && own === undefined
        ? owned(entry, lists.get(entity)!)
        : entry;
    });
  }
  return { raw: next, ids };
}

/**
 * Makes a shared space with no look of its own a person, as its page offers it where every
 * calendar of it carries the same picture: the person that picture is, colored as its chip is
 * drawn now, its first calendar's color.
 *
 * @param raw - The YAML
 * @param id - The shared space's id
 * @returns The keys to write onto it, or undefined where it is no such shared space
 */
export function personPatchFor(
  raw: Raw,
  id: string,
): Readonly<Record<string, unknown>> | undefined {
  const identity = normalizeIdentities(raw.identities).find((each) => each.id === id);
  if (
    identity === undefined ||
    identity.kind === 'person' ||
    identity.color !== undefined ||
    identity.label !== undefined
  ) {
    return undefined;
  }
  const entities = (Array.isArray(raw.entities) ? (raw.entities as unknown[]) : []).map(block);
  const own = entities.filter((entry) => text(entry.belongs_to) === id);
  if (own.length === 0) return undefined;
  const people = [...new Set(own.map(personOf))];
  if (people.length !== 1 || people[0] === undefined) return undefined;
  return {
    kind: 'person',
    person: people[0],
    color: text(own[0].accent_color) ?? text(raw.accent_color) ?? BUILT_IN_ACCENT,
  };
}

//-----------------------------------------------------------------------------
// DECLINING
//-----------------------------------------------------------------------------

/** Where this browser remembers the landing line declined: `{ "v": 1, "declined": [...] }`. */
export const DECLINED_KEY = 'calendar-card-pro-people-review';

/** How many declined signatures are kept, newest last. */
const DECLINED_LIMIT = 50;

/**
 * The browser's storage, where it can be reached.
 *
 * @returns It, or `undefined`
 */
function storage(): Storage | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * The signatures this browser has declined.
 *
 * @returns Them, oldest first
 */
function readDeclined(): string[] {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(DECLINED_KEY) ?? 'null');
    const declined = Helpers.isConfigBlock(parsed) ? parsed.declined : undefined;
    return Array.isArray(declined)
      ? declined.filter((each): each is string => typeof each === 'string')
      : [];
  } catch {
    return [];
  }
}

/**
 * Whether this browser declined the landing line for these candidates.
 *
 * @param signature - The candidates' signature ({@link signatureOf})
 * @returns True where Not Now was pressed for them
 */
export function isDeclined(signature: string): boolean {
  return signature !== '' && readDeclined().includes(signature);
}

/**
 * Remembers the landing line declined for these candidates, in this browser only.
 *
 * @param signature - The candidates' signature
 */
export function decline(signature: string): void {
  if (signature === '') return;
  const declined = [...readDeclined().filter((each) => each !== signature), signature].slice(
    -DECLINED_LIMIT,
  );
  try {
    storage()?.setItem(DECLINED_KEY, JSON.stringify({ v: 1, declined }));
  } catch {
    // Private browsing: the line comes back next time.
  }
}
