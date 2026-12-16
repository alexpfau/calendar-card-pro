/**
 * People and shared spaces as the editor reads and writes them (backlog item 821): the identities
 * the card's calendars and lists belong to, what each holds, and every change the editor makes to
 * them. `config/identities.ts` is how the card reads the same YAML; this module answers the
 * editor's questions about it and writes it.
 *
 * DOM-free, so the operations are tested on their own.
 *
 * Every write takes the YAML and returns it changed, nothing changed in place, and keeps three
 * rules:
 *
 * - **Nothing is reordered.** An entry or a list put under someone keeps its place in `entities`
 *   or `todo_lists`; a new one joins the end. The calendar list's rule that one calendar's entries
 *   never change order (`calendar-list.ts`) holds because nothing here moves one.
 * - **A source's own look stays written.** Its `accent_color`, `label` and the rest rest while it
 *   is under someone with a look of their own, and are back in force once it leaves.
 * - **An identity's `id` is written once**, from its name, and kept through renames, so a
 *   `belongs_to` never has to follow a new name.
 */

import { entityDisplayName } from './entities';
import { entityIdOf } from './synthetic';
import { entityOf, entriesOf, isListId } from './todo-list';
import { addTodoList } from './todo-yaml';
import {
  type Ownership,
  hasLook,
  identityName,
  initialOf,
  lookColor,
  normalizeIdentities,
  paletteColor,
  readOwnership,
  rosterPeople,
} from '../../config/identities';
import type * as Types from '../../config/types';
import { CALENDAR_ID } from '../../todos/id';
import * as Helpers from '../../utils/helpers';
import { personPicture } from '../../utils/person-pictures';

type Entry = string | Types.EntityConfig;
type Raw = Readonly<Record<string, unknown>>;
/** What the readers read: the YAML, or the configuration the editor holds. */
type Readable = {
  readonly identities?: unknown;
  readonly entities?: unknown;
  readonly todo_lists?: unknown;
};

/** What an identity is, as the editor's choice names it. */
export type Kind = Types.IdentityKind;

/** An identity's `id`, as `config/identities.ts` reads one. */
const IDENTITY_ID = /^[a-z][a-z0-9_]*$/;

/** A Home Assistant person's entity id. */
const PERSON_ID = /^person\.[a-z0-9_]+$/;

/**
 * A calendar entry's keys that draw its look, which rest while it is under an identity with a
 * look of its own and come back once it leaves (`config/identities.ts` › `projectEntities`).
 */
export const LOOK_KEYS: ReadonlyArray<string> = [
  'accent_color',
  'label',
  'label_type',
  'label_icon_color',
  'label_image_size',
  'lane',
];

/** A calendar entry's keys for its chip, which are its identity's under any identity. */
export const CHIP_KEYS: ReadonlyArray<string> = ['show_in_legend', 'hidden_by_default'];

/** A to-do list's keys that draw its look, which its identity's look takes the place of. */
export const LIST_LOOK_KEYS: ReadonlyArray<string> = [
  'color',
  'label',
  'label_type',
  'label_icon_color',
  'lane',
];

/**
 * The keys a calendar entry's or a list's page leaves out while it belongs to someone: its chip's
 * under anyone, and its look's under someone with a look of their own. They stay written.
 *
 * @param owner - Whom it belongs to, if anyone
 * @param list - Whether it is a to-do list
 * @returns The keys
 */
export function restingKeys(owner: Types.Identity | undefined, list: boolean): ReadonlySet<string> {
  if (owner === undefined) return new Set();
  return new Set([
    ...(list ? [] : CHIP_KEYS),
    ...(hasLook(owner) ? (list ? LIST_LOOK_KEYS : LOOK_KEYS) : []),
  ]);
}

/**
 * Whether a field rests under the keys given: it writes keys, and every one of them rests.
 *
 * @param configKeys - The keys the field writes
 * @param resting - The keys that rest
 * @returns True where the page leaves the field out
 */
export function rests(configKeys: ReadonlyArray<string>, resting: ReadonlySet<string>): boolean {
  return configKeys.length > 0 && configKeys.every((key) => resting.has(key));
}

/**
 * Whether Add may write an identity: `identities` is absent or a list. Anything else written there
 * is the author's to correct, and Add never replaces it.
 *
 * @param raw - The YAML, or the configuration
 * @returns True where an identity can be written
 */
export function identitiesWritable(raw: Readable): boolean {
  return raw.identities === undefined || raw.identities === null || Array.isArray(raw.identities);
}

//-----------------------------------------------------------------------------
// READING
//-----------------------------------------------------------------------------

/**
 * `identities` as written: its entries that are objects, each with its place in the list.
 *
 * @param raw - The YAML
 * @returns The written entries, in order
 */
function writtenIdentities(raw: Readable): Record<string, unknown>[] {
  return Array.isArray(raw.identities)
    ? (raw.identities as unknown[]).filter(Helpers.isConfigBlock)
    : [];
}

/**
 * The identities the card reads, normalized, in the order written.
 *
 * @param raw - The YAML, or the configuration
 * @returns The identities
 */
export function identitiesOf(raw: Readable): Types.Identity[] {
  return normalizeIdentities(raw.identities);
}

/**
 * Whether the card has an identity of its own: what draws the People & Shared Spaces block and
 * every control below that names one.
 *
 * @param raw - The YAML, or the configuration
 * @returns True where `identities` lists one the card reads
 */
export function hasIdentities(raw: Readable): boolean {
  return identitiesOf(raw).length > 0;
}

/**
 * The calendar entries as ownership reads them: each an object with its entity.
 *
 * @param entities - `entities` as written
 * @returns The entries, in order
 */
function entryConfigs(entities: unknown): Types.EntityConfig[] {
  return (Array.isArray(entities) ? (entities as unknown[]) : []).map((entry) =>
    typeof entry === 'string'
      ? { entity: entry }
      : Helpers.isConfigBlock(entry)
        ? (entry as unknown as Types.EntityConfig)
        : { entity: '' },
  );
}

/**
 * Who owns what, as the card reads it: each entry and list under the identity `belongs_to` names,
 * and a linked list following its calendar where every entry of it is under one identity (rule T).
 *
 * @param raw - The YAML, or the configuration
 * @returns Who owns what
 */
export function ownershipOf(raw: Readable): Ownership {
  return readOwnership(identitiesOf(raw), entryConfigs(raw.entities), raw.todo_lists);
}

/** What one identity holds. */
export interface Sources {
  /** Its calendar entries, by index in `entities`. */
  readonly entries: ReadonlyArray<number>;
  /** Its lists, by entity id, in the order `todo_lists` writes them. */
  readonly lists: ReadonlyArray<string>;
  /** The lists among them that are its only by following a linked calendar (rule T). */
  readonly following: ReadonlyArray<string>;
}

/**
 * What one identity holds.
 *
 * @param raw - The YAML, or the configuration
 * @param id - The identity's id
 * @param ownership - Who owns what, where the caller has read it already
 * @returns Its entries and lists
 */
export function sourcesOf(raw: Readable, id: string, ownership = ownershipOf(raw)): Sources {
  const entries = ownership.entries.flatMap((owner, index) => (owner === id ? [index] : []));
  const lists: string[] = [];
  const following: string[] = [];
  for (const entry of entriesOf(raw.todo_lists)) {
    const entity = entityOf(entry);
    if (!isListId(entity) || lists.includes(entity) || ownership.lists.get(entity) !== id) continue;
    lists.push(entity);
    const own = Helpers.isConfigBlock(entry) ? entry.belongs_to : undefined;
    if (typeof own !== 'string' || own.trim() !== id) following.push(entity);
  }
  return { entries, lists, following };
}

/**
 * The identity an entry is under, where it names one the card has.
 *
 * @param raw - The YAML, or the configuration
 * @param index - The entry's place in `entities`
 * @returns The identity, or undefined for a loose entry
 */
export function ownerOfEntry(raw: Readable, index: number): Types.Identity | undefined {
  const ownership = ownershipOf(raw);
  const id = ownership.entries[index];
  return id === undefined ? undefined : ownership.identities.find((each) => each.id === id);
}

/**
 * The identity a list is under: the one it names, or the one its linked calendar is under
 * (rule T).
 *
 * @param raw - The YAML, or the configuration
 * @param entity - The list's entity id
 * @returns The identity and whether the list follows its calendar there, or undefined
 */
export function ownerOfList(
  raw: Readable,
  entity: string,
): { readonly identity: Types.Identity; readonly following: boolean } | undefined {
  const ownership = ownershipOf(raw);
  const id = ownership.lists.get(entity);
  const identity = ownership.identities.find((each) => each.id === id);
  if (identity === undefined) return undefined;
  return { identity, following: sourcesOf(raw, identity.id, ownership).following.includes(entity) };
}

/**
 * The name an identity goes by: as written, else its Home Assistant person's, else its id.
 *
 * @param identity - The identity
 * @param hass - Home Assistant
 * @returns The name
 */
export function nameOf(identity: Types.Identity, hass?: Types.Hass | null): string {
  return identityName(identity, hass);
}

/** What an identity's face shows, on its row and its page. */
export interface Face {
  readonly type: 'image' | 'icon' | 'text' | 'initial' | 'none';
  /** The picture's address, the icon's name, the text or the initial. */
  readonly value: string;
  /** The ring and the icon's or initial's color, as written; absent for one without a look. */
  readonly color?: string;
}

/**
 * The face the editor draws for an identity: its picture, icon or text as the card draws its
 * mark, else a person's initial, in its color; a shared space without a look draws none.
 *
 * @param identity - The identity
 * @param hass - Home Assistant, for a person's picture and name
 * @returns The face
 */
export function faceOf(identity: Types.Identity, hass?: Types.Hass | null): Face {
  if (!hasLook(identity)) return { type: 'none', value: '' };
  const color = lookColor(identity);
  const initial = { type: 'initial' as const, value: initialOf(nameOf(identity, hass)), color };
  if (identity.label_type === 'none') return initial;
  const label = Array.isArray(identity.label) ? identity.label[0] : identity.label;
  if (label === undefined) {
    const picture = identity.kind === 'person' ? personPicture(identity.person, hass) : undefined;
    return picture ? { type: 'image', value: picture, color } : initial;
  }
  if (PERSON_ID.test(label)) {
    const picture = personPicture(label, hass);
    return picture ? { type: 'image', value: picture, color } : initial;
  }
  const type = Helpers.resolveLabelType(label, identity.label_type);
  if (type === 'icon' || type === 'image' || type === 'text') return { type, value: label, color };
  return initial;
}

/**
 * The first identity linking the same Home Assistant person as this one, where it is not this
 * one: to-dos assigned to that person are this one's too, and are given to the first.
 *
 * @param identities - The identities, in order
 * @param id - This identity's id
 * @returns The first one, or undefined
 */
export function firstLinking(
  identities: ReadonlyArray<Types.Identity>,
  id: string,
): Types.Identity | undefined {
  const own = identities.find((each) => each.id === id);
  if (own?.kind !== 'person' || own.person === undefined) return undefined;
  const first = identities.find((each) => each.kind === 'person' && each.person === own.person);
  return first?.id === id ? undefined : first;
}

/**
 * Whether anything is assigned to an identity, which keeps its kind from changing: a person with
 * to-dos assigned cannot become shared, which cannot be given one. A to-do's notes store a person
 * by the Home Assistant person she links, else by her id, and the first identity holding that token
 * receives them (`identities.ts` › `rosterPeople`); a later one linking the same person is given
 * none, so nothing keeps it a person.
 *
 * @param identities - The identities, in order
 * @param id - This identity's id
 * @param assigned - Every token the card's lists' to-dos are assigned to (`assignments.ts`)
 * @returns Whether the identity has to-dos assigned
 */
export function hasAssignments(
  identities: ReadonlyArray<Types.Identity>,
  id: string,
  assigned: ReadonlySet<string>,
): boolean {
  return rosterPeople(identities).some(
    (person) => person.identity === id && assigned.has(person.token),
  );
}

/**
 * The card's to-do lists, each once, as `todo_lists` writes them.
 *
 * @param raw - The configuration as written
 * @returns Their entity ids
 */
export function listIdsOf(raw: Pick<Readable, 'todo_lists'>): string[] {
  return [
    ...new Set(
      entriesOf(raw.todo_lists)
        .map((entry) => entityOf(entry))
        .filter((id): id is string => typeof id === 'string' && isListId(id)),
    ),
  ];
}

/**
 * The Google Birthdays calendars Home Assistant has, which Add offers to put under one shared
 * space. Home Assistant names that calendar by its platform and translation key alone.
 *
 * @param hass - Home Assistant
 * @returns Their entity ids, sorted
 */
export function birthdayCalendars(hass?: Types.Hass | null): string[] {
  return Object.entries(hass?.entities ?? {})
    .filter(
      ([id, registered]) =>
        CALENDAR_ID.test(id) &&
        registered?.platform === 'google' &&
        registered.translation_key === 'birthdays',
    )
    .map(([id]) => id)
    .sort();
}

/** Where a calendar or a list is on the card already. */
export interface Place {
  readonly kind: 'calendar' | 'todo_list';
  /** A calendar's entries, by index in `entities`; a list has none. */
  readonly entries: ReadonlyArray<number>;
  /** The identity it is under, where it is under one; for a calendar, its first entry's. */
  readonly owner?: Types.Identity;
}

/**
 * Where a calendar or a list is on the card, if it is.
 *
 * @param raw - The YAML, or the configuration
 * @param entity - Its entity id
 * @returns Where it is, or undefined where the card does not show it
 */
export function placeOf(raw: Readable, entity: string): Place | undefined {
  const ownership = ownershipOf(raw);
  const find = (id: string | undefined) => ownership.identities.find((each) => each.id === id);
  if (isListId(entity)) {
    const on = entriesOf(raw.todo_lists).some((entry) => entityOf(entry) === entity);
    return on
      ? { kind: 'todo_list', entries: [], owner: find(ownership.lists.get(entity)) }
      : undefined;
  }
  const entities = Array.isArray(raw.entities) ? (raw.entities as Entry[]) : [];
  const entries = entities.flatMap((entry, index) => (entityIdOf(entry) === entity ? [index] : []));
  if (entries.length === 0) return undefined;
  return { kind: 'calendar', entries, owner: find(ownership.entries[entries[0]]) };
}

/**
 * The lists linked to a calendar that would come with it into an identity (rule T): those with no
 * `belongs_to` of their own, while every entry of the calendar is under that identity.
 *
 * @param raw - The YAML, or the configuration
 * @param calendar - The calendar's entity id
 * @returns The lists, by entity id
 */
export function linkedLists(raw: Readable, calendar: string): string[] {
  const lists: string[] = [];
  for (const entry of entriesOf(raw.todo_lists)) {
    if (!Helpers.isConfigBlock(entry)) continue;
    const entity = entry.entity;
    const link = typeof entry.link_calendar === 'string' ? entry.link_calendar.trim() : '';
    const own = typeof entry.belongs_to === 'string' ? entry.belongs_to.trim() : '';
    if (!isListId(entity) || link !== calendar || own !== '' || lists.includes(entity)) continue;
    lists.push(entity);
  }
  return lists;
}

/**
 * What unlinking a list takes from it beyond its look: the calendar's conditions, where the list
 * has none of its own, and the calendar's text size.
 *
 * @param raw - The YAML, or the configuration
 * @param entity - The list's entity id
 * @returns What it loses
 */
export function unlinkLoses(
  raw: Readable,
  entity: string,
): { readonly conditions: boolean; readonly scale: boolean } {
  const entry = entriesOf(raw.todo_lists).find((each) => entityOf(each) === entity);
  const link = Helpers.isConfigBlock(entry) ? entry.link_calendar : undefined;
  const calendar = firstEntry(raw, typeof link === 'string' ? link.trim() : '');
  if (!Helpers.isConfigBlock(entry) || calendar === undefined) {
    return { conditions: false, scale: false };
  }
  const has = (value: unknown) => Array.isArray(value) && value.length > 0;
  const scale = Number(calendar.text_scale);
  return {
    conditions: has(calendar.visibility) && !has(entry.visibility),
    scale: Number.isFinite(scale) && scale > 0 && scale !== 1,
  };
}

/**
 * A calendar's first entry, as an object.
 *
 * @param raw - The YAML
 * @param calendar - The calendar's entity id
 * @returns The entry, or undefined where the card does not show it
 */
function firstEntry(raw: Readable, calendar: string): Record<string, unknown> | undefined {
  const entities = Array.isArray(raw.entities) ? (raw.entities as unknown[]) : [];
  const entry = entities.find((each) => entityIdOf(each as Entry) === calendar);
  if (entry === undefined) return undefined;
  return typeof entry === 'string' ? { entity: entry } : Helpers.isConfigBlock(entry) ? entry : {};
}

//-----------------------------------------------------------------------------
// WRITING
//-----------------------------------------------------------------------------

/**
 * An id made from a name, once: lowercase letters, digits and underscores, starting with a
 * letter, and unlike every id taken. A name with nothing of that kind in it gives `person` or
 * `shared`.
 *
 * @param name - The name
 * @param kind - The identity's kind, for a name that gives no id
 * @param taken - The ids already used
 * @returns The id
 */
export function mintId(name: string, kind: Kind, taken: ReadonlyArray<string>): string {
  const folded = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+$/, '');
  const base = IDENTITY_ID.test(folded) ? folded : kind;
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const id = `${base}_${n}`;
    if (!taken.includes(id)) return id;
  }
}

/** What Add holds before it writes anything. */
export interface Draft {
  readonly kind: Kind;
  /** The name as typed; empty where none is. */
  readonly name: string;
  /** A Home Assistant person, for a person. */
  readonly person?: string;
  /** A color as written. */
  readonly color?: string;
  /** A label as written: an icon's name, a picture's address or text. */
  readonly label?: string;
  /** The calendars and lists chosen, by entity id, in the order chosen. */
  readonly sources: ReadonlyArray<string>;
}

/**
 * Whether Add writes a plain calendar or list rather than an identity: a shared space with exactly
 * one source and no name or look of its own is that source on its own, as it always was.
 *
 * @param draft - What Add holds
 * @returns True where Add writes the source alone
 */
export function isPlain(draft: Draft): boolean {
  return (
    draft.kind === 'shared' &&
    draft.sources.length === 1 &&
    draft.name.trim() === '' &&
    draft.color === undefined &&
    draft.label === undefined
  );
}

/**
 * Whether Add can write what it holds: a person needs a name, and so does a shared space with no
 * source or more than one.
 *
 * @param draft - What Add holds
 * @returns True where Add is enabled
 */
export function canAdd(draft: Draft): boolean {
  if (draft.kind === 'person') return draft.name.trim() !== '' || draft.person !== undefined;
  return draft.sources.length === 1 || draft.name.trim() !== '';
}

/**
 * A copy of the YAML's `entities`, as written.
 *
 * @param raw - The YAML
 * @returns The entries
 */
function entitiesOf(raw: Raw): Entry[] {
  return Array.isArray(raw.entities) ? [...(raw.entities as Entry[])] : [];
}

/**
 * An entry with `belongs_to` set or taken away, every other key as written: a bare id becomes an
 * object to hold it, and an object left holding only its entity stays one.
 *
 * @param entry - The entry as written
 * @param id - The identity, or undefined to take it out
 * @returns The entry
 */
function withOwner<T>(entry: T, id: string | undefined): T | Record<string, unknown> {
  if (typeof entry === 'string')
    return id === undefined ? entry : { entity: entry, belongs_to: id };
  if (!Helpers.isConfigBlock(entry)) return entry;
  const next: Record<string, unknown> = { ...entry };
  if (id === undefined) delete next.belongs_to;
  else next.belongs_to = id;
  return next;
}

/**
 * Puts a calendar entry under an identity, or takes it out of the one it is under.
 *
 * @param raw - The YAML
 * @param index - The entry's place in `entities`
 * @param id - The identity, or undefined to take it out
 * @returns The YAML after the change
 */
export function setEntryOwner(raw: Raw, index: number, id: string | undefined): Raw {
  const entities = entitiesOf(raw);
  if (index < 0 || index >= entities.length) return raw;
  entities[index] = withOwner(entities[index], id) as Entry;
  return { ...raw, entities };
}

/**
 * Puts a to-do list under an identity, or takes it out of the one it names. Every entry of
 * `todo_lists` naming the list is changed, so the card's first one, which it reads, is too.
 *
 * @param raw - The YAML
 * @param entity - The list's entity id
 * @param id - The identity, or undefined to take it out
 * @returns The YAML after the change
 */
export function setListOwner(raw: Raw, entity: string, id: string | undefined): Raw {
  const lists = entriesOf(raw.todo_lists);
  if (!lists.some((entry) => entityOf(entry) === entity)) return raw;
  return {
    ...raw,
    todo_lists: lists.map((entry) => (entityOf(entry) === entity ? withOwner(entry, id) : entry)),
  };
}

/**
 * Takes a list's link to its calendar away and writes the look the link gave it onto the list, as
 * the calendar's first entry writes it, where the list writes none of its own: so the list keeps
 * its color, label and lane, and no longer follows the calendar into an identity (rule T). What
 * the link gave it besides, the calendar's conditions and text size, goes ({@link unlinkLoses}).
 *
 * @param raw - The YAML
 * @param entity - The list's entity id
 * @returns The YAML after the change
 */
export function unlinkList(raw: Raw, entity: string): Raw {
  const lists = entriesOf(raw.todo_lists);
  return {
    ...raw,
    todo_lists: lists.map((entry) => {
      if (entityOf(entry) !== entity || !Helpers.isConfigBlock(entry)) return entry;
      const link = typeof entry.link_calendar === 'string' ? entry.link_calendar.trim() : '';
      const calendar = firstEntry(raw, link) ?? {};
      const next: Record<string, unknown> = { ...entry };
      delete next.link_calendar;
      const copy: ReadonlyArray<readonly [string, string]> = [
        ['accent_color', 'color'],
        ['label', 'label'],
        ['label_type', 'label_type'],
        ['label_icon_color', 'label_icon_color'],
        ['lane', 'lane'],
      ];
      for (const [from, to] of copy) {
        if (calendar[from] !== undefined && next[to] === undefined) {
          next[to] = structuredClone(calendar[from]);
        }
      }
      return next;
    }),
  };
}

/**
 * Changes an identity's own keys: a value of `undefined` takes the key away. Its `id` never
 * changes.
 *
 * @param raw - The YAML
 * @param id - The identity's id
 * @param patch - The keys to write
 * @returns The YAML after the change
 */
export function setIdentity(raw: Raw, id: string, patch: Readonly<Record<string, unknown>>): Raw {
  if (!Array.isArray(raw.identities)) return raw;
  let found = false;
  const identities = (raw.identities as unknown[]).map((entry) => {
    if (found || !Helpers.isConfigBlock(entry) || entry.id !== id) return entry;
    found = true;
    const next: Record<string, unknown> = { ...entry };
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'id') continue;
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    return next;
  });
  return found ? { ...raw, identities } : raw;
}

/**
 * Removes an identity. Its calendars and lists stay on the card, each on its own again with the
 * settings it kept: every `belongs_to` naming it goes. A card left with no identity loses the
 * `identities` line.
 *
 * @param raw - The YAML
 * @param id - The identity's id
 * @returns The YAML after the change
 */
export function removeIdentity(raw: Raw, id: string): Raw {
  if (!Array.isArray(raw.identities)) return raw;
  const named = (entry: unknown) =>
    Helpers.isConfigBlock(entry) &&
    typeof entry.belongs_to === 'string' &&
    entry.belongs_to.trim() === id;
  const identities = (raw.identities as unknown[]).filter(
    (entry) => !(Helpers.isConfigBlock(entry) && entry.id === id),
  );
  const next: Record<string, unknown> = { ...raw };
  if (identities.length === 0) delete next.identities;
  else next.identities = identities;
  if (Array.isArray(raw.entities)) {
    next.entities = (raw.entities as unknown[]).map((entry) =>
      named(entry) ? withOwner(entry, undefined) : entry,
    );
  }
  if (Helpers.hasOwn(raw, 'todo_lists') && Array.isArray(raw.todo_lists)) {
    next.todo_lists = (raw.todo_lists as unknown[]).map((entry) =>
      named(entry) ? withOwner(entry, undefined) : entry,
    );
  }
  return next;
}

/**
 * Puts one source under an identity: a calendar or list the card does not show yet joins it,
 * under the identity, at the end of `entities` or `todo_lists`; one it shows moves there, a
 * calendar only where it has one entry. A calendar with several entries is moved an entry at a
 * time, from each entry's page, so nothing here decides which of them goes.
 *
 * @param raw - The YAML
 * @param entity - The calendar's or the list's entity id
 * @param id - The identity's id
 * @returns The YAML after the change; unchanged for a calendar with several entries
 */
export function attachSource(raw: Raw, entity: string, id: string): Raw {
  const place = placeOf(raw, entity);
  if (isListId(entity)) {
    if (place !== undefined) return setListOwner(raw, entity, id);
    const added = addTodoList(raw, entity).raw;
    return setListOwner(added, entity, id);
  }
  if (place === undefined) {
    return { ...raw, entities: [...entitiesOf(raw), { entity, belongs_to: id }] };
  }
  if (place.entries.length !== 1) return raw;
  return setEntryOwner(raw, place.entries[0], id);
}

/**
 * Whether a source can be put under an identity in one step: anything the card does not show yet,
 * a list, or a calendar with one entry.
 *
 * @param raw - The YAML, or the configuration
 * @param entity - Its entity id
 * @returns True where {@link attachSource} moves it
 */
export function attachable(raw: Readable, entity: string): boolean {
  const place = placeOf(raw, entity);
  return place === undefined || place.kind === 'todo_list' || place.entries.length === 1;
}

/**
 * Writes what Add holds: a new identity with its name, kind and look, and its calendars and lists
 * under it. A shared space with one source and nothing of its own writes that source alone
 * ({@link isPlain}); a person with no color of its own is given the palette color its id fixes,
 * so its color is written and never depends on order.
 *
 * @param raw - The YAML
 * @param draft - What Add holds
 * @returns The YAML after the change, and the identity's id where one was written
 */
export function applyDraft(raw: Raw, draft: Draft): { readonly raw: Raw; readonly id?: string } {
  if (isPlain(draft)) {
    const [entity] = draft.sources;
    if (placeOf(raw, entity) !== undefined) return { raw };
    if (isListId(entity)) return { raw: addTodoList(raw, entity).raw };
    return { raw: { ...raw, entities: [...entitiesOf(raw), entity] } };
  }
  if (!identitiesWritable(raw)) return { raw };
  const taken = writtenIdentities(raw).map((each) => String(each.id ?? ''));
  const name = draft.name.trim();
  // A Home Assistant person chosen before switching to Shared does not count.
  const person = draft.kind === 'person' ? draft.person : undefined;
  const id = mintId(name || person?.replace(/^person\./, '') || '', draft.kind, taken);
  const color =
    draft.color ??
    (draft.kind === 'person' && draft.label !== 'none' ? paletteColor(id) : undefined);
  const identity: Record<string, unknown> = {
    id,
    kind: draft.kind,
    ...(name !== '' && { name }),
    ...(person !== undefined && { person }),
    ...(color !== undefined && { color }),
    ...(draft.label !== undefined && { label: draft.label }),
  };
  let next: Raw = {
    ...raw,
    identities: [...(Array.isArray(raw.identities) ? (raw.identities as unknown[]) : []), identity],
  };
  for (const entity of draft.sources) next = attachSource(next, entity, id);
  return { raw: next, id };
}

/**
 * The name a source goes by in Add and on an identity's page: the name this card gives it, else
 * Home Assistant's, else its id.
 *
 * @param raw - The YAML, or the configuration
 * @param entity - Its entity id
 * @param hass - Home Assistant
 * @returns The name
 */
export function sourceName(raw: Readable, entity: string, hass?: Types.Hass | null): string {
  if (isListId(entity)) {
    const entry = entriesOf(raw.todo_lists).find((each) => entityOf(each) === entity);
    const own = Helpers.isConfigBlock(entry) ? entry.name : undefined;
    if (typeof own === 'string' && own.trim() !== '') return own.trim();
  } else {
    const entities = Array.isArray(raw.entities) ? (raw.entities as unknown[]) : [];
    for (const entry of entities) {
      if (!Helpers.isConfigBlock(entry) || entry.entity !== entity) continue;
      if (typeof entry.name === 'string' && entry.name.trim() !== '') return entry.name.trim();
    }
  }
  return entityDisplayName(entity, hass ?? undefined);
}
