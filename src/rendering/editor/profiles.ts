/**
 * Profiles as the editor holds and writes them (backlog item 821, `config_version: 7`).
 *
 * The YAML nests a profile's calendars and lists inside it (`profiles:`). The editor works on the
 * same tree laid out flat, its **working form**, because every page, form, search and Stored
 * Settings line already reads a calendar entry at `entities[i]` and a list at `todo_lists[i]`:
 *
 * - `profiles` holds each profile's own keys, its children left out, its `id` always written: the
 *   id the card reads it by (`config/profiles.ts` › `profileIds`), so the first save of a card
 *   writes every id and they stop moving (A7).
 * - `entities` holds every calendar child, profiles in order and each one's calendars in order,
 *   as the card flattens them; `todo_lists` every list child the same way. Each carries
 *   {@link OWNER}, the id of the profile it is under.
 * - A calendar child is held in the calendar entry's spelling, so its page reads it as it always
 *   did: its own color (`color` in the tree) as `accent_color`, its title color (`event_color`)
 *   as `color`.
 *
 * {@link toWorking} and {@link toNested} are each other's inverse on every key, unknown ones
 * included, so a save writes back what it read and changes only what was edited. The one thing
 * not kept is a written profile's key order around its children: they are written last.
 *
 * Every operation takes the working form and returns it changed, nothing changed in place, with
 * the calendar entries' keys (`element.ts` › `_entryKeys`) moved with their entries. The entries
 * stay grouped by profile in profile order, which is what the card reads; within one calendar no
 * operation reorders its entries (`calendar-list.ts`).
 *
 * DOM-free and Day.js-free, so the operations are tested on their own.
 */

import { type MigrationReceipt, migrate } from '../../config/migrate';
import {
  PROFILE_ID,
  objectIdOf,
  profileColors,
  profileIds,
  readProfiles,
  slugId,
} from '../../config/profiles';
import type * as Types from '../../config/types';

/** The key a working entry or list names its profile by. Never written to the YAML. */
export const OWNER = '_ownerId';

type Block = Record<string, unknown>;
type Raw = Readonly<Record<string, unknown>>;

const isBlock = (value: unknown): value is Block =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/** A calendar child's keys, renamed both ways between the tree and an entry. */
const TO_ENTRY: Readonly<Record<string, string>> = { color: 'accent_color', event_color: 'color' };
const TO_CHILD: Readonly<Record<string, string>> = { accent_color: 'color', color: 'event_color' };

/** The two keys a profile holds its children under. */
const CHILD_KEYS: ReadonlySet<string> = new Set(['calendars', 'todo_lists']);

/** Renames an object's keys in place order, by a map; others are kept as they are. */
function renamed(from: Block, names: Readonly<Record<string, string>>): Block {
  const out: Block = {};
  for (const [key, value] of Object.entries(from)) out[names[key] ?? key] = value;
  return out;
}

/** A child as an object with its entity, or undefined for what names none. */
function childBlock(child: unknown): (Block & { entity: string }) | undefined {
  if (typeof child === 'string') {
    const entity = text(child);
    return entity === undefined ? undefined : { entity };
  }
  if (!isBlock(child)) return undefined;
  const entity = text(child.entity);
  return entity === undefined ? undefined : { ...child, entity };
}

/** A profile's children under one key, as written: a list, or a single list id as text. */
function childrenAt(profile: Block, key: 'calendars' | 'todo_lists'): unknown[] {
  const value = profile[key];
  if (Array.isArray(value)) return value;
  return key === 'todo_lists' && typeof value === 'string' ? [value] : [];
}

/** The profile id a working entry or list names. */
export function ownerOf(item: unknown): string | undefined {
  return isBlock(item) ? text(item[OWNER]) : undefined;
}

/** Calendar entries with a key each, as the editor's calendar-list operations take them. */
export interface KeyedEntries<T> {
  readonly entities: ReadonlyArray<T>;
  readonly keys: ReadonlyArray<number>;
}

/**
 * Runs a calendar-list operation on one profile's entries alone, and puts what it returns back
 * where they stood. The operations group a calendar's entries by entity id (`calendar-list.ts`),
 * which across profiles would pull a calendar two profiles hold together and reorder the other
 * profile. An entry the operation adds joins the profile.
 *
 * @param state - Every entry, in order, with its key
 * @param owner - The profile's id
 * @param op - The operation, on the profile's entries; `undefined` changes nothing
 * @returns Every entry after it, or `undefined` where it changed nothing
 */
export function withinProfile<T>(
  state: KeyedEntries<T>,
  owner: string,
  op: (mine: KeyedEntries<T>) => KeyedEntries<T> | undefined,
): KeyedEntries<T> | undefined {
  const at = state.entities.flatMap((entry, index) => (ownerOf(entry) === owner ? [index] : []));
  const result = op({
    entities: at.map((index) => state.entities[index]),
    keys: at.map((index) => state.keys[index]),
  });
  if (result === undefined) return undefined;
  const stamped = result.entities.map((entry) =>
    isBlock(entry) && ownerOf(entry) === undefined ? ({ ...entry, [OWNER]: owner } as T) : entry,
  );
  // The profile's entries stand together; where it has none yet, at the end.
  const start = at.length > 0 ? at[0] : state.entities.length;
  const before = (index: number) => index < start && !at.includes(index);
  const others = state.entities.map((_, index) => index).filter((index) => !at.includes(index));
  const head = others.filter(before);
  const tail = others.filter((index) => !before(index));
  return {
    entities: [
      ...head.map((index) => state.entities[index]),
      ...stamped,
      ...tail.map((index) => state.entities[index]),
    ],
    keys: [
      ...head.map((index) => state.keys[index]),
      ...result.keys,
      ...tail.map((index) => state.keys[index]),
    ],
  };
}

/** An entry's or list's entity id. */
export function entityOf(item: unknown): string | undefined {
  return typeof item === 'string' ? text(item) : isBlock(item) ? text(item.entity) : undefined;
}

//-----------------------------------------------------------------------------
// THE WORKING FORM
//-----------------------------------------------------------------------------

/**
 * The working form of a configuration in the profile shape: its profiles' own keys, and their
 * calendars and lists laid out flat, each naming its profile. Anything not a profile is kept as
 * it is; a list a profile earlier in order already holds is left out, as the card reads it.
 *
 * @param nested - The configuration in the profile shape (`config/migrate.ts` › `migrate`)
 * @returns The working form
 */
export function toWorking(nested: Raw): Block {
  const out: Block = {};
  const items = Array.isArray(nested.profiles) ? (nested.profiles as unknown[]) : undefined;
  const ids = items === undefined ? [] : profileIds(items);
  const heads: Block[] = [];
  const entities: Block[] = [];
  const lists: Block[] = [];
  const seenLists = new Set<string>();
  (items ?? []).forEach((item, index) => {
    if (!isBlock(item)) return;
    const id = ids[index]!;
    const head: Block = {};
    for (const [key, value] of Object.entries(item)) {
      if (!CHILD_KEYS.has(key)) head[key] = value;
    }
    head.id = id;
    heads.push(head);
    for (const child of childrenAt(item, 'calendars')) {
      const block = childBlock(child);
      if (block === undefined) continue;
      entities.push({ ...renamed(block, TO_ENTRY), [OWNER]: id });
    }
    for (const child of childrenAt(item, 'todo_lists')) {
      const block = childBlock(child);
      if (block === undefined || seenLists.has(block.entity)) continue;
      seenLists.add(block.entity);
      lists.push({ ...block, [OWNER]: id });
    }
  });
  for (const [key, value] of Object.entries(nested)) {
    if (key === 'profiles') {
      out.profiles = heads;
      out.entities = entities;
      out.todo_lists = lists;
    } else if (key !== 'entities' && key !== 'todo_lists') out[key] = value;
  }
  if (items === undefined) {
    out.entities = entities;
    out.todo_lists = lists;
  }
  return out;
}

/**
 * The profile shape of a working form: each profile with its calendars and lists nested back in,
 * written last, each calendar a bare entity id where it holds nothing else. An entry or a list
 * naming no profile on the card gets one of its own at the end (one per calendar, one per list),
 * its id from its entity's object id, so nothing the editor holds is ever dropped. A profile
 * without an id takes one ({@link mintId}).
 *
 * @param working - The working form
 * @returns The configuration in the profile shape
 */
export function toNested(working: Raw): Block {
  const heads = (Array.isArray(working.profiles) ? (working.profiles as unknown[]) : []).filter(
    isBlock,
  );
  const taken = new Set(
    heads.map((head) => text(head.id)).filter((id): id is string => id !== undefined),
  );
  const resolved: Block[] = heads.map((head) => {
    const id = text(head.id);
    if (id !== undefined && PROFILE_ID.test(id)) return head;
    const minted = mintId(text(head.name) ?? 'profile', taken);
    taken.add(minted);
    return { ...head, id: minted };
  });
  const byId = new Map<string, Block>();
  for (const head of resolved) {
    const id = head.id as string;
    if (!byId.has(id)) byId.set(id, { ...head });
  }
  const loose: Block[] = [];
  const looseFor = (entity: string, list: boolean): Block => {
    const key = `${list ? 'list' : 'calendar'}:${entity}`;
    let found = loose.find((each) => each._for === key);
    if (found === undefined) {
      const id = mintId(objectIdOf(entity), taken, true);
      taken.add(id);
      found = { _for: key, id };
      loose.push(found);
    }
    return found;
  };
  const push = (profile: Block, key: 'calendars' | 'todo_lists', child: unknown) => {
    const children = (profile[key] as unknown[] | undefined) ?? [];
    children.push(child);
    profile[key] = children;
  };
  for (const item of Array.isArray(working.entities) ? (working.entities as unknown[]) : []) {
    const entity = entityOf(item);
    if (entity === undefined) continue;
    const owner = ownerOf(item);
    const profile =
      owner !== undefined && byId.has(owner) ? byId.get(owner)! : looseFor(entity, false);
    push(profile, 'calendars', calendarChild(item));
  }
  const seen = new Set<string>();
  for (const item of Array.isArray(working.todo_lists) ? (working.todo_lists as unknown[]) : []) {
    const entity = entityOf(item);
    if (entity === undefined || seen.has(entity)) continue;
    seen.add(entity);
    const owner = ownerOf(item);
    const profile =
      owner !== undefined && byId.has(owner) ? byId.get(owner)! : looseFor(entity, true);
    push(profile, 'todo_lists', listChild(item));
  }
  const profiles = [...[...byId.values()], ...loose.map(({ _for: _drop, ...profile }) => profile)];
  const out: Block = {};
  let placed = false;
  const place = () => {
    if (placed) return;
    placed = true;
    if (profiles.length > 0 || Array.isArray(working.profiles)) out.profiles = profiles;
  };
  for (const [key, value] of Object.entries(working)) {
    if (key === 'profiles' || key === 'entities' || key === 'todo_lists') place();
    else out[key] = value;
  }
  place();
  return out;
}

/** A working calendar entry as a calendar child. */
function calendarChild(item: unknown): unknown {
  if (typeof item === 'string') return item;
  const block = renamed(item as Block, TO_CHILD);
  delete block[OWNER];
  const keys = Object.keys(block);
  return keys.length === 1 && keys[0] === 'entity' ? block.entity : block;
}

/** A working list as a list child. */
function listChild(item: unknown): unknown {
  if (typeof item === 'string') return item;
  const block = { ...(item as Block) };
  delete block[OWNER];
  const keys = Object.keys(block);
  return keys.length === 1 && keys[0] === 'entity' ? block.entity : block;
}

/**
 * A new profile's id, slugged from a name, the next free `_2`, `_3`… where it is taken (A7).
 *
 * @param name - The name, or an entity's object id
 * @param taken - Ids already on the card
 * @param slugged - Whether `name` is already an id candidate
 * @returns The id
 */
export function mintId(name: string, taken: Iterable<string>, slugged = false): string {
  const used = new Set(taken);
  const base = slugged && PROFILE_ID.test(name) ? name : slugId(name);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
  return id;
}

/** A configuration as the editor opens it. */
export interface Opened {
  /** Its working form, its `config_version` as written. */
  readonly working: Block;
  /** Whether it was written in an older shape, which the upgrade read (DESIGN §8). */
  readonly upgraded: boolean;
  readonly receipt: MigrationReceipt;
  /**
   * What the upgrade left out because it drew nothing, each named by its calendar or list and its
   * key, so the editor can say so (no value is dropped silently): the receipt's, and the items of
   * `entities` and `todo_lists` that name no calendar or list at all.
   */
  readonly leftOut: ReadonlyArray<{ readonly source: string; readonly key: string }>;
  /**
   * The ids the configuration writes, rather than derives: a derived id follows a name or a
   * place, so a change from outside can hand it to another profile (A7).
   */
  readonly writtenIds: ReadonlySet<string>;
}

/**
 * A configuration as Home Assistant holds it, opened: read into the profile shape by the card's
 * own upgrade (`config/migrate.ts` › `migrate`), so the editor and the card never disagree, and
 * laid out as the working form. The version stays as written, so the layout format's own upgrade
 * still reads it; the first write stamps the current one.
 *
 * @param raw - The configuration as written
 * @returns The opened configuration
 */
export function open(raw: Raw): Opened {
  const migration = migrate(raw);
  const working = toWorking(migration.receipt.kind === 'future' ? raw : migration.config);
  if (raw.config_version === undefined) delete working.config_version;
  else working.config_version = raw.config_version;
  const upgraded = migration.receipt.kind === 'upgraded';
  // Reconciled against what the upgrade wrote, so an item it kept, under whichever profile, is
  // never named, and one it dropped is, whatever its shape.
  const kept = childEntities(migration.config);
  const leftOut = upgraded
    ? dedupe([
        ...migration.receipt.dropped.map(({ source, key }) => ({ source, key })),
        ...notCarried(raw.entities, kept, 'entities'),
        ...notCarried(raw.todo_lists, kept, 'todo_lists'),
      ])
    : [];
  const nested = migration.receipt.kind === 'future' ? raw : migration.config;
  const writtenIds = new Set(
    (Array.isArray(nested.profiles) ? (nested.profiles as unknown[]) : [])
      .map((item) => (isBlock(item) ? text(item.id) : undefined))
      .filter((id): id is string => id !== undefined && PROFILE_ID.test(id)),
  );
  return { working, upgraded, receipt: migration.receipt, leftOut, writtenIds };
}

/** Every entity the profiles of an upgraded card hold, as calendars or as lists. */
function childEntities(config: Raw): ReadonlySet<string> {
  const found = new Set<string>();
  for (const profile of Array.isArray(config.profiles) ? (config.profiles as unknown[]) : []) {
    if (!isBlock(profile)) continue;
    for (const key of ['calendars', 'todo_lists'] as const) {
      const children = profile[key];
      for (const child of Array.isArray(children) ? children : []) {
        const entity = entityOf(child);
        if (entity !== undefined) found.add(entity);
      }
    }
  }
  return found;
}

/**
 * The items of an older card's `entities` or `todo_lists` the upgrade carried into no profile:
 * one naming no entity, or one naming an entity no profile holds. A value that is no list, such
 * as `todo_lists: 42`, is one item.
 */
function notCarried(
  value: unknown,
  kept: ReadonlySet<string>,
  key: string,
): Array<{ readonly source: string; readonly key: string }> {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item) => {
    const entity = entityOf(item);
    if (entity !== undefined && kept.has(entity)) return [];
    return [{ source: entity ?? JSON.stringify(item), key }];
  });
}

/** Each item once, the first time it is named. */
function dedupe(
  items: ReadonlyArray<{ readonly source: string; readonly key: string }>,
): Array<{ readonly source: string; readonly key: string }> {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = `${item.key}\n${item.source}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

//-----------------------------------------------------------------------------
// READING
//-----------------------------------------------------------------------------

const READ = new WeakMap<object, ReadonlyArray<Types.Profile>>();

/**
 * The profiles a working form holds, normalized as the card reads them, each with its calendars'
 * and lists' entity ids. Remembered per configuration object, which is never changed once made.
 *
 * @param config - The working form, or the editor's configuration over it
 * @returns The profiles, in order
 */
export function profilesOf(config: Raw): ReadonlyArray<Types.Profile> {
  const known = READ.get(config);
  if (known !== undefined) return known;
  const read = readProfiles(toNested(config).profiles).map(({ profile }) => profile);
  READ.set(config, read);
  return read;
}

/**
 * One profile, by id.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @returns The profile, or undefined
 */
export function profileOf(config: Raw, id: string): Types.Profile | undefined {
  return profilesOf(config).find((profile) => profile.id === id);
}

/**
 * A profile's color as the card reads it: as written, else its Automatic one (DESIGN A22).
 *
 * @param config - The working form
 * @param id - The profile's id
 * @returns The color, or undefined where the profile is gone
 */
export function colorOf(config: Raw, id: string): string | undefined {
  return profileColors(
    readProfiles(toNested(config).profiles),
    config.accent_color,
    config.duplicate_accent_color,
  ).get(id);
}

/**
 * The color a profile takes from Automatic (DESIGN A22): the one the card gives it where it writes
 * none, read with its own color taken away.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @param later - Take every later profile's color away too, as the upgrade chose them: in order,
 *   each before the next was written
 * @returns The color, or undefined where the profile is gone
 */
export function automaticColorOf(config: Raw, id: string, later = false): string | undefined {
  const nested = toNested(config);
  const heads = Array.isArray(nested.profiles) ? (nested.profiles as unknown[]) : [];
  const at = heads.findIndex((head) => isBlock(head) && head.id === id);
  const without = heads.map((head, index) => {
    if (!isBlock(head) || !(index === at || (later && at >= 0 && index > at))) return head;
    const rest = { ...head };
    delete rest.color;
    return rest;
  });
  return profileColors(
    readProfiles(without),
    config.accent_color,
    config.duplicate_accent_color,
  ).get(id);
}

/**
 * Whether a profile's color is what Automatic would give it, so a choice of colors made for the
 * whole card, such as a Quick Setup story's, may replace it: written by the upgrade or by Add, or
 * not written at all.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @returns True where its color is its Automatic one
 */
export function hasAutomaticColor(config: Raw, id: string): boolean {
  const written = text(headOf(config, id).color);
  return (
    written === undefined ||
    written === automaticColorOf(config, id) ||
    written === automaticColorOf(config, id, true)
  );
}

/**
 * A profile's own keys as the working form holds them.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @returns Its keys, or an empty object where it is gone
 */
export function headOf(config: Raw, id: string): Readonly<Block> {
  const heads = Array.isArray(config.profiles) ? (config.profiles as unknown[]) : [];
  return (heads.find((head) => isBlock(head) && head.id === id) as Block | undefined) ?? {};
}

/** What a profile holds: its calendar entries by index into `entities`, its lists by entity. */
export interface Children {
  readonly entries: ReadonlyArray<number>;
  readonly lists: ReadonlyArray<string>;
}

/**
 * The calendar entries and lists one profile holds, in order.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @returns Its children
 */
export function childrenOf(config: Raw, id: string): Children {
  const entities = Array.isArray(config.entities) ? (config.entities as unknown[]) : [];
  const lists = Array.isArray(config.todo_lists) ? (config.todo_lists as unknown[]) : [];
  return {
    entries: entities.flatMap((item, index) => (ownerOf(item) === id ? [index] : [])),
    lists: lists.flatMap((item) => {
      const entity = entityOf(item);
      return ownerOf(item) === id && entity !== undefined ? [entity] : [];
    }),
  };
}

/**
 * The profile a calendar entry is under.
 *
 * @param config - The working form
 * @param index - The entry's index in `entities`
 * @returns The profile, or undefined
 */
export function ownerOfEntry(config: Raw, index: number): Types.Profile | undefined {
  const entities = Array.isArray(config.entities) ? (config.entities as unknown[]) : [];
  const id = ownerOf(entities[index]);
  return id === undefined ? undefined : profileOf(config, id);
}

/**
 * The profile a to-do list is under.
 *
 * @param config - The working form
 * @param entity - The list's entity id
 * @returns The profile, or undefined
 */
export function ownerOfList(config: Raw, entity: string): Types.Profile | undefined {
  const lists = Array.isArray(config.todo_lists) ? (config.todo_lists as unknown[]) : [];
  const id = ownerOf(lists.find((item) => entityOf(item) === entity));
  return id === undefined ? undefined : profileOf(config, id);
}

/**
 * The name the card shows for a profile: as written, else its person's, else its first calendar's
 * (as written on an entry of it, else Home Assistant's), else its first list's, else its id.
 *
 * @param profile - The profile
 * @param config - The working form, for the names its entries and lists write
 * @param hass - Home Assistant
 * @returns The name
 */
export function nameOf(
  profile: Types.Profile,
  config: Raw,
  hass?: Pick<Types.Hass, 'states'> | null,
): string {
  if (profile.name !== undefined) return profile.name;
  const friendly = (entity: string | undefined) => {
    const own = entity && hass?.states?.[entity]?.attributes?.friendly_name;
    return typeof own === 'string' && own.trim() !== '' ? own.trim() : undefined;
  };
  const written = (entity: string) => {
    for (const key of ['entities', 'todo_lists'] as const) {
      const items = Array.isArray(config[key]) ? (config[key] as unknown[]) : [];
      for (const item of items) {
        if (isBlock(item) && entityOf(item) === entity && text(item.name)) return text(item.name);
      }
    }
    return undefined;
  };
  const first = profile.calendars[0] ?? profile.lists[0];
  return (
    friendly(profile.person) ??
    (first === undefined ? profile.id : (written(first) ?? friendly(first) ?? first))
  );
}

/**
 * The profile whose shown name is this one, case folded (names are unique on a card where the
 * editor writes them, §1).
 *
 * @param config - The working form
 * @param name - A name
 * @param hass - Home Assistant
 * @param except - A profile's id to leave out, for a rename
 * @returns The profile holding the name, or undefined
 */
export function holderOfName(
  config: Raw,
  name: string,
  hass?: Pick<Types.Hass, 'states'> | null,
  except?: string,
): Types.Profile | undefined {
  const folded = name.trim().toLocaleLowerCase();
  if (folded === '') return undefined;
  return profilesOf(config).find(
    (profile) =>
      profile.id !== except && nameOf(profile, config, hass).toLocaleLowerCase() === folded,
  );
}

/**
 * The profile holding a to-do list, which sits once on a card.
 *
 * @param config - The working form
 * @param entity - The list's entity id
 * @returns The profile, or undefined where the card holds no such list
 */
export function holderOfList(config: Raw, entity: string): Types.Profile | undefined {
  return ownerOfList(config, entity);
}

/**
 * The profiles holding a calendar, which may sit under several (Anna and Anna Work).
 *
 * @param config - The working form
 * @param entity - The calendar's entity id
 * @returns The profiles, in order
 */
export function holdersOfCalendar(config: Raw, entity: string): Types.Profile[] {
  return profilesOf(config).filter((profile) => profile.calendars.includes(entity));
}

/** The calendars of a profile written `private: true`, by entity id, each once. */
export function privateCalendars(config: Raw, id: string): string[] {
  const entities = Array.isArray(config.entities) ? (config.entities as unknown[]) : [];
  const out: string[] = [];
  for (const item of entities) {
    if (ownerOf(item) !== id || !isBlock(item) || item.private !== true) continue;
    const entity = entityOf(item);
    if (entity !== undefined && !out.includes(entity)) out.push(entity);
  }
  return out;
}

//-----------------------------------------------------------------------------
// WRITING
//-----------------------------------------------------------------------------

/** The working form with the calendar entries' keys beside it, which move with their entries. */
export interface Tree {
  readonly config: Raw;
  readonly keys: ReadonlyArray<number>;
}

const heads = (config: Raw): Block[] =>
  (Array.isArray(config.profiles) ? (config.profiles as unknown[]) : []).filter(isBlock);
const entitiesOf = (config: Raw): unknown[] =>
  Array.isArray(config.entities) ? (config.entities as unknown[]) : [];
const listsOf = (config: Raw): unknown[] =>
  Array.isArray(config.todo_lists) ? (config.todo_lists as unknown[]) : [];

/**
 * The tree with its entries and lists grouped by profile in profile order, each group in its own
 * order, and the keys moved with the entries. An entry naming no profile keeps its place after
 * every profile's.
 *
 * @param tree - The working form and its keys
 * @returns The tree, regrouped
 */
export function regroup(tree: Tree): Tree {
  const order = new Map(heads(tree.config).map((head, at) => [head.id as string, at]));
  const rank = (item: unknown) => order.get(ownerOf(item) ?? '') ?? order.size;
  const entities = entitiesOf(tree.config);
  const placed = entities
    .map((item, at) => ({ item, at, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at);
  const lists = listsOf(tree.config)
    .map((item, at) => ({ item, at, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .map(({ item }) => item);
  return {
    config: {
      ...tree.config,
      entities: placed.map(({ item }) => item),
      todo_lists: lists,
    },
    keys: placed.map(({ at }) => tree.keys[at]),
  };
}

/**
 * The tree with one profile's own keys changed: a member set to `undefined` is removed. Its id
 * never changes here.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @param patch - The keys to set
 * @returns The working form
 */
export function setHead(config: Raw, id: string, patch: Readonly<Record<string, unknown>>): Block {
  return {
    ...config,
    profiles: heads(config).map((head) => {
      if (head.id !== id) return head;
      const next: Block = { ...head };
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'id' || CHILD_KEYS.has(key)) continue;
        if (value === undefined) delete next[key];
        else next[key] = value;
      }
      return next;
    }),
  };
}

/** What a new profile holds when it is added. */
export interface NewProfile {
  /** Its own keys; its `id` is minted from its name where absent. */
  readonly head: Readonly<Block>;
  /** Calendars to put under it, by entity id, each with the key its entry takes. */
  readonly calendars?: ReadonlyArray<{ readonly entity: string; readonly key: number }>;
  /** Lists to put under it: one already on the card moves here. */
  readonly lists?: ReadonlyArray<string>;
}

/**
 * The tree with a profile added at the end (or at `at`), with what it holds.
 *
 * @param tree - The working form and its keys
 * @param added - The profile
 * @param at - Where in the profiles it goes; the end where omitted
 * @returns The tree, and the new profile's id
 */
export function addProfile(
  tree: Tree,
  added: NewProfile,
  at?: number,
): { readonly tree: Tree; readonly id: string } {
  const all = heads(tree.config);
  const taken = all.map((head) => head.id as string);
  const named = text(added.head.name);
  const written = text(added.head.id);
  const id =
    written !== undefined && PROFILE_ID.test(written)
      ? mintId(written, taken, true)
      : mintId(
          named ?? (added.calendars?.[0] ? objectIdOf(added.calendars[0].entity) : 'profile'),
          taken,
          named === undefined && added.calendars?.[0] !== undefined,
        );
  const head: Block = { id };
  for (const [key, value] of Object.entries(added.head)) {
    if (key !== 'id' && !CHILD_KEYS.has(key) && value !== undefined) head[key] = value;
  }
  const profiles = [...all];
  profiles.splice(at === undefined ? profiles.length : Math.max(0, at), 0, head);
  const entities = [
    ...entitiesOf(tree.config),
    ...(added.calendars ?? []).map(({ entity }) => ({ entity, [OWNER]: id })),
  ];
  const keys = [...tree.keys, ...(added.calendars ?? []).map(({ key }) => key)];
  let lists = listsOf(tree.config);
  for (const entity of added.lists ?? []) {
    const atList = lists.findIndex((item) => entityOf(item) === entity);
    if (atList < 0) lists = [...lists, { entity, [OWNER]: id }];
    else lists = lists.map((item, n) => (n === atList ? withOwner(item, id) : item));
  }
  return {
    tree: regroup({ config: { ...tree.config, profiles, entities, todo_lists: lists }, keys }),
    id,
  };
}

/** An entry or list moved under a profile. */
function withOwner(item: unknown, id: string): Block {
  const block = typeof item === 'string' ? { entity: item } : { ...(item as Block) };
  block[OWNER] = id;
  return block;
}

/**
 * The tree without a profile, and without every calendar and list under it.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @returns The tree
 */
export function removeProfile(tree: Tree, id: string): Tree {
  const entities = entitiesOf(tree.config);
  const kept = entities.flatMap((item, at) => (ownerOf(item) === id ? [] : [at]));
  return {
    config: {
      ...tree.config,
      profiles: heads(tree.config).filter((head) => head.id !== id),
      entities: kept.map((at) => entities[at]),
      todo_lists: listsOf(tree.config).filter((item) => ownerOf(item) !== id),
    },
    keys: kept.map((at) => tree.keys[at]),
  };
}

/**
 * The tree with a profile moved to another place among the profiles, its children with it.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @param to - Its place after the move
 * @returns The tree
 */
export function moveProfile(tree: Tree, id: string, to: number): Tree {
  const all = heads(tree.config);
  const from = all.findIndex((head) => head.id === id);
  if (from < 0) return tree;
  const profiles = [...all];
  const [moved] = profiles.splice(from, 1);
  profiles.splice(Math.max(0, Math.min(to, profiles.length)), 0, moved);
  return regroup({ config: { ...tree.config, profiles }, keys: tree.keys });
}

/**
 * The tree with a calendar put under a profile, after its other calendars.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @param entity - The calendar's entity id
 * @param key - The key its entry takes
 * @returns The tree
 */
export function addCalendar(tree: Tree, id: string, entity: string, key: number): Tree {
  return regroup({
    config: { ...tree.config, entities: [...entitiesOf(tree.config), { entity, [OWNER]: id }] },
    keys: [...tree.keys, key],
  });
}

/**
 * The tree with a to-do list under a profile: added after its other lists, or moved here from
 * the profile it was under, keeping every setting of its own.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @param entity - The list's entity id
 * @returns The working form
 */
export function putList(config: Raw, id: string, entity: string): Raw {
  const lists = listsOf(config);
  const at = lists.findIndex((item) => entityOf(item) === entity);
  const next =
    at < 0
      ? [...lists, { entity, [OWNER]: id }]
      : [...lists.filter((_, n) => n !== at), withOwner(lists[at], id)];
  return regroup({ config: { ...config, todo_lists: next }, keys: [] }).config;
}

/**
 * The tree with one calendar entry moved under another profile, after its calendars, keeping
 * every setting of its own.
 *
 * @param tree - The working form and its keys
 * @param index - The entry's index in `entities`
 * @param id - The profile's id
 * @returns The tree
 */
export function moveEntry(tree: Tree, index: number, id: string): Tree {
  const entities = entitiesOf(tree.config);
  if (index < 0 || index >= entities.length) return tree;
  const moved = withOwner(entities[index], id);
  const rest = entities.filter((_, n) => n !== index);
  const keys = tree.keys.filter((_, n) => n !== index);
  return regroup({
    config: { ...tree.config, entities: [...rest, moved] },
    keys: [...keys, tree.keys[index]],
  });
}

/**
 * A profile's shared settings, as Copy Settings carries them from one profile to another: its
 * color, avatar and its size, lane, chip switches and Who Sees It; never its id, name, person or
 * children.
 */
export const SHARED_HEAD_KEYS: ReadonlyArray<string> = [
  'color',
  'avatar',
  'avatar_size',
  'lane',
  'show_in_legend',
  'hidden_by_default',
  'visibility',
];

/**
 * The tree with a copy of a profile after it: its own keys under a new id and the next free
 * name, and a copy of each of its calendar entries. Its lists stay where they are, since a list
 * sits once on a card.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @param name - The copy's name
 * @param mint - Makes a key for each copied entry
 * @returns The tree, and the copy's id
 */
export function duplicateProfile(
  tree: Tree,
  id: string,
  name: string,
  mint: () => number,
): { readonly tree: Tree; readonly id: string } {
  const all = heads(tree.config);
  const at = all.findIndex((head) => head.id === id);
  if (at < 0) return { tree, id };
  const copy = mintId(
    name,
    all.map((head) => head.id as string),
  );
  const head: Block = { ...structuredClone(all[at]), id: copy, name };
  const profiles = [...all];
  profiles.splice(at + 1, 0, head);
  const entities = entitiesOf(tree.config);
  const copies = entities
    .filter((item) => ownerOf(item) === id)
    .map((item) => withOwner(structuredClone(item), copy));
  return {
    tree: regroup({
      config: { ...tree.config, profiles, entities: [...entities, ...copies] },
      keys: [...tree.keys, ...copies.map(() => mint())],
    }),
    id: copy,
  };
}

/**
 * The next free name after one: "Anna 2", "Anna 3"…
 *
 * @param config - The working form
 * @param name - The name
 * @param hass - Home Assistant
 * @returns The name
 */
export function nextName(
  config: Raw,
  name: string,
  hass?: Pick<Types.Hass, 'states'> | null,
): string {
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (holderOfName(config, candidate, hass) === undefined) return candidate;
  }
}

/**
 * Whether a configuration as Home Assistant holds it reads in an older shape the editor upgrades
 * on opening: anything `migrate` changes beyond stamping the version.
 *
 * @param kind - The migration receipt's kind
 * @returns True for an upgrade
 */
export function isUpgrade(kind: string): boolean {
  return kind === 'upgraded';
}

//-----------------------------------------------------------------------------
// A PROFILE'S OWN SETTINGS
//-----------------------------------------------------------------------------

/** What a profile's Avatar choice names: what `avatar` holds, read by its shape. */
export type AvatarKind = 'automatic' | 'icon' | 'emoji' | 'letters' | 'picture' | 'person' | 'none';

/** Every Avatar choice, in the order its control offers them. */
export const AVATAR_KINDS: ReadonlyArray<AvatarKind> = [
  'automatic',
  'person',
  'picture',
  'icon',
  'emoji',
  'letters',
  'none',
];

/** The choices that hold a value of their own, which a second field writes. */
export const AVATAR_VALUE_KINDS: ReadonlyArray<AvatarKind> = [
  'person',
  'picture',
  'icon',
  'emoji',
  'letters',
];

const PICTURE = /^(\/|https?:\/\/|data:image\/)/i;
const PERSON = /^person\.[a-z0-9_]+$/;
const ICON = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

/**
 * Which Avatar choice a written `avatar` is, by its shape, as the card reads it.
 *
 * @param avatar - `avatar` as written
 * @returns The choice; unset is Automatic
 */
export function avatarKindOf(avatar: unknown): AvatarKind {
  if (typeof avatar !== 'string' || avatar.trim() === '') return 'automatic';
  const value = avatar.trim();
  if (value === 'none') return 'none';
  if (PERSON.test(value)) return 'person';
  if (PICTURE.test(value)) return 'picture';
  if (ICON.test(value) || value === 'home-assistant') return 'icon';
  if (PICTOGRAPH.test(value)) return 'emoji';
  return 'letters';
}

/**
 * The `avatar` a choice writes: nothing for Automatic, `none` for None, else the value given,
 * where it has the choice's shape. A choice changed without a value yet writes nothing, so the
 * avatar stays Automatic until one is given.
 *
 * @param kind - The choice
 * @param value - Its value, where the choice holds one
 * @returns The value to write; `undefined` takes `avatar` away
 */
export function avatarFor(kind: AvatarKind, value: string | undefined): string | undefined {
  if (kind === 'none') return 'none';
  if (kind === 'automatic' || value === undefined || value === '') return undefined;
  if (kind === 'letters') return [...value].slice(0, 2).join('');
  return value;
}

/** What a profile's lane choice names. */
export type LaneMode = 'own' | 'share' | 'none' | 'named';

/**
 * A profile's lane as its choice reads it: its own, another profile's it shares, none, or a lane
 * named in YAML, which is shown and kept but never offered.
 *
 * @param lane - `lane` as written
 * @param others - The other profiles' ids
 * @returns The choice, and the profile shared with
 */
export function laneChoiceOf(
  lane: unknown,
  others: ReadonlyArray<string>,
): { readonly mode: LaneMode; readonly with?: string } {
  if (lane === false) return { mode: 'none' };
  if (typeof lane !== 'string' || lane.trim() === '') return { mode: 'own' };
  return others.includes(lane.trim()) ? { mode: 'share', with: lane.trim() } : { mode: 'named' };
}

/**
 * The `lane` a choice writes.
 *
 * @param mode - The choice
 * @param share - The profile shared with, for Share
 * @param written - `lane` as written now, which a named lane keeps
 * @returns The value; `undefined` takes `lane` away
 */
export function laneFor(mode: LaneMode, share: string | undefined, written: unknown): unknown {
  if (mode === 'none') return false;
  if (mode === 'share') return share;
  if (mode === 'named') return written;
  return undefined;
}

/** A calendar entry's keys its profile holds in the profile model, set on the profile's page. */
export const CALENDAR_PROFILE_KEYS: ReadonlySet<string> = new Set([
  'lane',
  'show_in_legend',
  'hidden_by_default',
  'visibility',
]);

/** A list's keys its profile holds, or that v7.1 named and the profile model has no use for. */
export const LIST_PROFILE_KEYS: ReadonlySet<string> = new Set([
  'lane',
  'link_calendar',
  'visibility',
]);
