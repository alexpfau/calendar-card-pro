/**
 * Profiles: the people, places and things the card's calendars and to-do lists sit under
 * (backlog item 821, `config_version: 7`).
 *
 * `profiles:` lists them in order, each with its calendars and lists nested inside. Order is the
 * order of chips, lanes, Assigned To and duplicate priority: flattened (profiles in order, then
 * each profile's calendars in order) it is the order every reader of `entities` sees. An older
 * card reads through `config/migrate.ts` first, so this module only ever reads the nested shape.
 *
 * The card's runtime still reads flat calendar entries and to-do lists, so this module is a
 * compatibility projection: {@link flattenProfiles} turns the tree into `entities` and
 * `todo_lists` in the shape every reader already takes, each entry stamped with the profile it is
 * under (`_ownerId`) and carrying the profile's keys (color, lane, Who Sees It, chip switches),
 * and each list with the look it draws under its profile. What only a profile knows (its name,
 * person, avatar) stays on {@link Types.Profile}, which `Config._profiles` holds.
 *
 * Every calendar and list is under a profile, so every filter unit and every lane a profile owns
 * is keyed `profile:<id>` ({@link profileKey}); the calendar filter's hidden set holds these.
 *
 * 🚨 Profiles only, and it has to stay that way. The editor and `utils/lanes.ts` import this, and
 * anything that reaches the card's label or date formatting from here drags Day.js and every
 * locale into `editor.js`, which `check:bundle` refuses. Types only.
 */

import { DEFAULT_ACCENT_COLOR, automaticProfileColors } from './profile-colors';
import type * as Types from './types';
import { isTodoListId } from '../todos/id';
import { type WrittenLabel, readLabel } from '../todos/label-parts';
import type { LabelType } from '../utils/helpers';
import type { VisibilityCondition } from '../utils/visibility';
import { wordPattern } from '../utils/word-match';

/** Starts the key of a profile's unit in the calendar filter and of its lane. */
export const PROFILE_PREFIX = 'profile:';

/** A profile's `id`. */
export const PROFILE_ID = /^[a-z][a-z0-9_]*$/;

/** A Home Assistant person's entity id, as `utils/person-pictures.ts` reads one. */
const PERSON_ID = /^person\.[a-z0-9_]+$/;

/**
 * An entity id a calendar child may name: any `domain.object`, as an entry of `entities` always
 * could, so one that is no calendar reaches the card's own check and its notice
 * (`utils/events.ts`), as it did before profiles.
 */
const CALENDAR_ENTITY = /^[a-z_]+\.[^\s]+$/;

/** The shapes `label_type` names, as `utils/helpers.ts` › `isLabelType` reads them. */
const LABEL_TYPES: ReadonlyArray<unknown> = ['none', 'text', 'icon', 'image', 'tag'];

/**
 * Keys a calendar child does not hold in the profile model, even where written: the profile's
 * (`lane`, `visibility`, `show_in_legend`, `hidden_by_default`), the v7.1 accent key
 * (`accent_color`, now `color`), and v7.2's reference (`belongs_to`). Read nowhere, so a stray
 * one never changes what draws.
 */
const NOT_ON_A_CALENDAR: ReadonlySet<string> = new Set([
  'lane',
  'visibility',
  'show_in_legend',
  'hidden_by_default',
  'accent_color',
  'belongs_to',
  'link_calendar',
  '_ownerId',
  '_lookFrom',
  '_visibility',
]);

/** Non-empty text, trimmed, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

const isBlock = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A `label` as the card reads a calendar's: a non-empty string, a list of its parts, or a tag
 * part (`{ tag: Work }`) kept as written for `utils/helpers.ts` to read. Anything else is none.
 *
 * @param value - `label` as written
 * @returns The label, or undefined
 */
function labelOf(value: unknown): WrittenLabel | undefined {
  return readLabel(value);
}

/** Viewer conditions as a calendar entry takes them: a list, one condition a list of one. */
function conditionsOf(value: unknown): VisibilityCondition[] | undefined {
  if (value === undefined || value === null) return undefined;
  const list = Array.isArray(value) ? value : [value];
  return list.length === 0 ? undefined : (list as VisibilityCondition[]);
}

//-----------------------------------------------------------------------------
// IDS
//-----------------------------------------------------------------------------

/**
 * A slug for an id: folded to ASCII, lower case, every run of other characters one `_`. A slug
 * that does not start with a letter is prefixed `profile_`; one with nothing left is `profile`.
 *
 * @param value - A name or an entity's object id
 * @returns A valid id
 */
export function slugId(value: string): string {
  const folded = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (folded === '') return 'profile';
  return /^[a-z]/.test(folded) ? folded : `profile_${folded}`;
}

/**
 * The object id of an entity, as an id candidate: `calendar.demo_anna` → `demo_anna`.
 *
 * @param entity - An entity id
 * @returns A valid id
 */
export function objectIdOf(entity: string): string {
  const dot = entity.indexOf('.');
  return slugId(dot < 0 ? entity : entity.slice(dot + 1));
}

/** The first child's entity id of a profile as written, calendars before lists. */
function firstChildOf(item: Record<string, unknown>): string | undefined {
  for (const key of ['calendars', 'todo_lists'] as const) {
    const children = item[key];
    if (key === 'todo_lists' && typeof children === 'string') return text(children);
    if (!Array.isArray(children)) continue;
    for (const child of children as unknown[]) {
      const entity = typeof child === 'string' ? child : isBlock(child) ? child.entity : undefined;
      if (text(entity) !== undefined) return text(entity);
    }
  }
  return undefined;
}

/**
 * The id every profile reads by, one allocator for the card, the migration and the editor:
 *
 * 1. Valid ids written (`[a-z][a-z0-9_]*`) are reserved first, in order. A repeated one keeps
 *    the first; a later profile writing it again takes a derived one, as an unwritten one does.
 * 2. Every other profile derives a candidate: its written `name` as a slug, else its first
 *    child's object id, else `profile`.
 * 3. A candidate already taken takes `_2`, `_3` and so on, in profile order.
 *
 * @param items - `profiles` as written; a member that is no object takes no id
 * @param reserved - Ids already taken elsewhere, kept from every candidate
 * @returns The id of each item, by index; `undefined` for an item that is no object
 */
export function profileIds(
  items: ReadonlyArray<unknown>,
  reserved: Iterable<string> = [],
): Array<string | undefined> {
  const used = new Set<string>(reserved);
  const ids: Array<string | undefined> = items.map(() => undefined);
  items.forEach((item, index) => {
    if (!isBlock(item)) return;
    const id = text(item.id);
    if (id !== undefined && PROFILE_ID.test(id) && !used.has(id)) {
      used.add(id);
      ids[index] = id;
    }
  });
  items.forEach((item, index) => {
    if (!isBlock(item) || ids[index] !== undefined) return;
    const name = text(item.name);
    const child = firstChildOf(item);
    const base = name !== undefined ? slugId(name) : child ? objectIdOf(child) : 'profile';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    ids[index] = id;
  });
  return ids;
}

//-----------------------------------------------------------------------------
// PROFILES
//-----------------------------------------------------------------------------

/** One profile as read, with its children as written. */
export interface ReadProfile {
  readonly profile: Types.Profile;
  /** Its calendar children, each an object with an `entity`, in order. */
  readonly calendars: ReadonlyArray<Record<string, unknown> & { entity: string }>;
  /** Its list children, each an object with a `todo.*` entity, in order. */
  readonly lists: ReadonlyArray<Record<string, unknown> & { entity: string }>;
}

/**
 * The profiles `profiles` lists, read: each object a profile, with its id ({@link profileIds}),
 * its members read defensively (a member of the wrong type reads as unset), and its children.
 * A list sits under one profile on a card: a list a profile earlier in order already holds is
 * left out of a later one.
 *
 * @param value - `profiles` as written
 * @param size - Reads `avatar_size` as the card reads a picture's height
 * @returns The profiles, in order
 */
export function readProfiles(
  value: unknown,
  size: (value: unknown) => string | undefined = text,
): ReadProfile[] {
  if (!Array.isArray(value)) return [];
  const ids = profileIds(value);
  const seenLists = new Set<string>();
  const out: ReadProfile[] = [];
  (value as unknown[]).forEach((item, index) => {
    if (!isBlock(item)) return;
    const id = ids[index]!;
    const calendars = (Array.isArray(item.calendars) ? item.calendars : [])
      .map((child: unknown) =>
        typeof child === 'string'
          ? { entity: child.trim() }
          : isBlock(child) && text(child.entity) !== undefined
            ? { ...child, entity: text(child.entity)! }
            : undefined,
      )
      .filter(
        (child): child is Record<string, unknown> & { entity: string } =>
          child !== undefined && CALENDAR_ENTITY.test(child.entity),
      );
    const lists: Array<Record<string, unknown> & { entity: string }> = [];
    const written =
      typeof item.todo_lists === 'string'
        ? [item.todo_lists]
        : Array.isArray(item.todo_lists)
          ? item.todo_lists
          : [];
    for (const child of written as unknown[]) {
      const block =
        typeof child === 'string'
          ? { entity: child.trim() }
          : isBlock(child) && text(child.entity) !== undefined
            ? { ...child, entity: text(child.entity)! }
            : undefined;
      if (block === undefined || !isTodoListId(block.entity) || seenLists.has(block.entity)) {
        continue;
      }
      seenLists.add(block.entity);
      lists.push(block);
    }
    const person = text(item.person);
    const avatar = typeof item.avatar === 'string' ? item.avatar.trim() : undefined;
    const lane =
      item.lane === false ? false : text(item.lane) !== undefined ? text(item.lane) : undefined;
    out.push({
      profile: {
        id,
        idWritten: text(item.id) === id,
        ...(text(item.name) !== undefined && { name: text(item.name) }),
        ...(person !== undefined && PERSON_ID.test(person) && { person }),
        ...(text(item.color) !== undefined && { color: text(item.color) }),
        ...(avatar !== undefined && avatar !== '' && { avatar }),
        ...(size(item.avatar_size) !== undefined && { avatar_size: size(item.avatar_size) }),
        ...(lane !== undefined && { lane }),
        ...(conditionsOf(item.visibility) !== undefined && {
          visibility: conditionsOf(item.visibility),
        }),
        ...(typeof item.show_in_legend === 'boolean' && { show_in_legend: item.show_in_legend }),
        ...(typeof item.hidden_by_default === 'boolean' && {
          hidden_by_default: item.hidden_by_default,
        }),
        calendars: [...new Set(calendars.map((child) => child.entity))],
        lists: lists.map((child) => child.entity),
        ...(text(item._source) !== undefined && { _source: text(item._source) }),
      },
      calendars,
      lists,
    });
  });
  return out;
}

/**
 * The key of a profile's unit in the calendar filter, and of its own lane.
 *
 * @param id - The profile's id
 * @returns `profile:<id>`
 */
export function profileKey(id: string): string {
  return PROFILE_PREFIX + id;
}

/**
 * The calendars and lists under a profile that write `visibility` themselves, which nothing reads
 * there: conditions are the profile's.
 *
 * @param value - `profiles` as written
 * @returns Their entity ids, each once
 */
export function childrenWithConditions(value: unknown): string[] {
  const children = readProfiles(value).flatMap(({ calendars, lists }) => [...calendars, ...lists]);
  const conditioned = children.filter((child) => conditionsOf(child.visibility) !== undefined);
  return [...new Set(conditioned.map((child) => child.entity))];
}

/**
 * Conditions of profiles with no calendar or list to carry them, for their chips and the lanes named
 * after them. Never used for fetching.
 */
export function chipConditions(config: Pick<Types.Config, '_profiles'>): Types.EntityConfig[] {
  return (config._profiles?.profiles ?? [])
    .filter((profile) => profile.visibility && !profile.calendars.length && !profile.lists.length)
    .map((profile) => ({ entity: profileKey(profile.id), visibility: profile.visibility }));
}

/**
 * Whether a filter or lane key is a profile's.
 *
 * @param key - A key
 * @returns True for `profile:<id>`
 */
export function isProfileUnit(key: string): boolean {
  return key.startsWith(PROFILE_PREFIX);
}

/**
 * The profile a key names, on a card that reads it.
 *
 * @param key - A filter or lane key
 * @param config - The card's configuration
 * @returns The profile, or undefined
 */
export function profileOfKey(
  key: string,
  config: Pick<Types.Config, '_profiles'>,
): Types.Profile | undefined {
  if (!isProfileUnit(key)) return undefined;
  const id = key.slice(PROFILE_PREFIX.length);
  return config._profiles?.profiles.find((profile) => profile.id === id);
}

/**
 * A calendar's lane where its profile has none (`lane: false`): its events are drawn across all the
 * lanes there are (backlog item 970). Led by a character no lane is named with, as `utils/lanes.ts` ›
 * `OTHERS_LANE` is.
 */
export const NO_LANE = '\u001fnone';

/** `lane` as written for a profile that starts in the lane everybody without their own shares. */
const OTHERS = 'others';

/**
 * Whether a profile starts in that lane, until a viewer gives it its own (`lane: others`). Not where
 * a profile has that id, whose lane it names then.
 *
 * @param profile - The profile
 * @param byId - Every profile, by id
 * @returns True where it does
 */
const startsInOthers = (
  profile: Types.Profile,
  byId: ReadonlyMap<string, Types.Profile>,
): boolean => profile.lane === OTHERS && !byId.has(OTHERS);

/** What a profile's `lane` says, one step: before any other profile's is followed. */
export type LaneReference =
  /** No `lane`: a lane of its own. */
  | { readonly kind: 'own' }
  /** `lane: false`: no lane. */
  | { readonly kind: 'none' }
  /** `lane: others` with no profile of that id: the lane everybody set that way shares. */
  | { readonly kind: 'others' }
  /** Another profile's lane, or its own where it names itself. */
  | { readonly kind: 'profile'; readonly id: string }
  /** A lane named by text, which no profile's id is. */
  | { readonly kind: 'text'; readonly text: string };

/**
 * What a profile's `lane` says, read as {@link profileLane} reads it: `others` names a profile
 * of that id where there is one, and the shared Others lane where there is none.
 *
 * @param profile - The profile, as {@link readProfiles} reads it (its `lane` trimmed)
 * @param byId - Every profile, by id
 * @returns The reference
 */
export function laneReference(
  profile: Types.Profile,
  byId: ReadonlyMap<string, Types.Profile>,
): LaneReference {
  const lane = profile.lane;
  if (lane === undefined) return { kind: 'own' };
  if (lane === false) return { kind: 'none' };
  if (startsInOthers(profile, byId)) return { kind: 'others' };
  return byId.has(lane) ? { kind: 'profile', id: lane } : { kind: 'text', text: lane };
}

/**
 * The lane a profile's children draw into: its own (`profile:<id>`) unless its `lane` names
 * another profile, whose lane it shares (followed until a profile draws its own), or names a
 * lane by text. `false` draws them into none.
 *
 * @param profile - The profile
 * @param byId - Every profile, by id
 * @returns The lane's key, its own where it draws into none, and whether they draw in it
 */
export function profileLane(
  profile: Types.Profile,
  byId: ReadonlyMap<string, Types.Profile>,
): { readonly key: string; readonly drawn: boolean } {
  const seen = new Set<string>();
  let at = profile;
  for (;;) {
    seen.add(at.id);
    const ref = laneReference(at, byId);
    if (ref.kind === 'own' || ref.kind === 'none' || ref.kind === 'others') {
      return { key: profileKey(at.id), drawn: !(at === profile && ref.kind === 'none') };
    }
    if (ref.kind === 'text') return { key: ref.text, drawn: true };
    const next = byId.get(ref.id)!;
    if (seen.has(next.id)) return { key: profileKey(at.id), drawn: true };
    at = next;
  }
}

/** What a viewer's visibility conditions hide of a card ({@link seeProfiles}). */
interface Seen {
  /** What is left of each profile they hide a part of. */
  readonly profiles: ReadonlyMap<string, Types.Profile>;
  /** Whether they hide an entry, or a list by its id. */
  readonly hides: (source: Types.EntityConfig | string) => boolean;
}

/** By the projection every configuration of a card shares, whichever layout resolved it. */
const seenOf = new WeakMap<object, Seen>();

/**
 * Notes what this viewer sees of each profile, before the card draws. A profile without a name of
 * its own goes by its first calendar's, and takes its icon and color from it, which must not name a
 * calendar hidden from them.
 *
 * @param config - The card's configuration, its entries normalized
 * @param hides - Whether the conditions hide an entry, or a list by its id; undefined where they
 *   hide nothing
 */
export function seeProfiles(
  config: Pick<Types.Config, '_profiles' | 'entities'>,
  hides?: (source: Types.EntityConfig | string) => boolean,
): void {
  const projection = config._profiles;
  if (!projection) return;
  seenOf.delete(projection);
  if (!hides) return;
  const profiles = new Map<string, Types.Profile>();
  for (const profile of projection.profiles) {
    const calendars = profile.calendars.filter((entity) => {
      const own = config.entities.filter(
        (entry) =>
          typeof entry !== 'string' && entry.entity === entity && entry._ownerId === profile.id,
      );
      return own.length === 0 || own.some((entry) => !hides(entry));
    });
    const lists = profile.lists.filter((list) => !hides(list));
    if (calendars.length + lists.length < profile.calendars.length + profile.lists.length) {
      profiles.set(profile.id, { ...profile, calendars, lists });
    }
  }
  seenOf.set(projection, { profiles, hides });
}

/**
 * What a memo of the profiles' names and faces is keyed by, beside the configuration.
 *
 * @param config - The card's configuration
 * @returns What {@link seeProfiles} last noted, or undefined where the viewer sees everything
 */
export function seenKey(config: Pick<Types.Config, '_profiles'>): object | undefined {
  return config._profiles && seenOf.get(config._profiles);
}

/** A profile with only what this viewer sees of it. */
function asSeen(profile: Types.Profile, config: Pick<Types.Config, '_profiles'>): Types.Profile {
  return (config._profiles && seenOf.get(config._profiles)?.profiles.get(profile.id)) ?? profile;
}

/**
 * The card's entries without those hidden from this viewer, whose `name` is hidden with them.
 *
 * @param config - The card's configuration
 * @returns The entries they see; the configuration's own list where nothing is hidden
 */
export function seenEntries(
  config: Pick<Types.Config, 'entities' | '_profiles'>,
): Types.Config['entities'] {
  const seen = config._profiles && seenOf.get(config._profiles);
  if (!seen) return config.entities;
  return config.entities.filter((entry) => typeof entry === 'string' || !seen.hides(entry));
}

/**
 * Whether the conditions hide a profile from this viewer, all it holds, so nothing may name it.
 *
 * @param profile - The profile
 * @param config - The card's configuration
 * @returns True where they see nothing of it
 */
export function isHiddenProfile(
  profile: Types.Profile,
  config: Pick<Types.Config, '_profiles'>,
): boolean {
  const seen = config._profiles && seenOf.get(config._profiles);
  if (!seen) return false;
  if (profile.calendars.length + profile.lists.length === 0) {
    const { id, visibility } = profile;
    return visibility !== undefined && seen.hides({ entity: profileKey(id), visibility });
  }
  const { calendars, lists } = asSeen(profile, config);
  return calendars.length + lists.length === 0;
}

/**
 * The calendar or list a profile's icon and color are read from: the first this viewer sees.
 *
 * @param profile - The profile
 * @param config - The card's configuration
 * @returns Its entity id, or undefined for a profile with none
 */
export function firstSourceOf(
  profile: Types.Profile,
  config: Pick<Types.Config, '_profiles'>,
): string | undefined {
  const seen = asSeen(profile, config);
  if (seen === profile) return config._profiles?.firstSource[profile.id];
  return seen.calendars[0] ?? seen.lists[0];
}

/**
 * The card's lists with the look their profiles give them, read from what this viewer sees.
 *
 * @param projection - The card's profiles
 * @param config - The card's configuration
 * @returns The same lists, each look naming its profile's first source they see
 */
export function listsAsSeen(
  projection: Types.ProfileProjection,
  config: Pick<Types.Config, '_profiles'>,
): Types.ProfileProjection['lists'] {
  const byId = new Map(projection.profiles.map((profile) => [profile.id, profile]));
  return Object.fromEntries(
    Object.entries(projection.lists).map(([list, { owner, look }]) => {
      const entity = firstSourceOf(byId.get(owner)!, config) ?? list;
      return [list, { owner, look: { ...look, entity } }];
    }),
  );
}

/**
 * What a profile with nothing to name it goes by: its id read as words, as Home Assistant reads an
 * entity's object id with no name, so `demo_leo` is "Demo Leo". An id is a slug of a name or of
 * a calendar's object id (`slugId`), so the words are the ones it was made from. Never the id
 * itself, which is the YAML's handle and not a name.
 *
 * @param id - The profile's id
 * @returns The words
 */
export function unnamedProfileName(id: string): string {
  const words = id
    .split(/[_\s]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words.length === 0 ? id : words.join(' ');
}

/**
 * The name a profile goes by: as written, else its Home Assistant person's, else its first
 * calendar's (as the card names it: written on it, else Home Assistant's, else its entity id),
 * else its first list's, else its id read as words ({@link unnamedProfileName}).
 *
 * @param profile - The profile
 * @param hass - Home Assistant, for a person's, a calendar's or a list's name
 * @param childName - A child's name as the card writes it, by entity id
 * @returns The name
 */
export function profileName(
  profile: Types.Profile,
  hass?: Pick<Types.Hass, 'states'> | null,
  childName?: (entity: string) => string | undefined,
): string {
  if (profile.name !== undefined) return profile.name;
  const friendly = (entity: string | undefined) => {
    const own = entity && hass?.states?.[entity]?.attributes?.friendly_name;
    return typeof own === 'string' && own.trim() !== '' ? own.trim() : undefined;
  };
  const first = profile.calendars[0] ?? profile.lists[0];
  return (
    friendly(profile.person) ??
    (first === undefined
      ? unnamedProfileName(profile.id)
      : (childName?.(first) ?? friendly(first) ?? first))
  );
}

/**
 * {@link profileName}, a child's name read from the card's own entries and lists: the first
 * non-blank `name` written on the profile's own entries of the calendar, else on any, or a list's.
 * Only what this viewer sees names it ({@link seeProfiles}).
 *
 * @param profile - The profile
 * @param config - The card's configuration, its entries normalized
 * @param hass - Home Assistant
 * @returns The name
 */
export function profileNameOn(
  profile: Types.Profile,
  config: Pick<Types.Config, 'entities' | 'todo_lists' | '_profiles'>,
  hass?: Pick<Types.Hass, 'states'> | null,
): string {
  return profileName(asSeen(profile, config), hass, (entity) => {
    // Its own entries first: two profiles holding one calendar may each name it.
    const entries = (seenEntries(config) ?? []).filter(
      (entry): entry is Types.EntityConfig => typeof entry !== 'string' && entry.entity === entity,
    );
    for (const entry of [
      ...entries.filter((each) => each._ownerId === profile.id),
      ...entries.filter((each) => each._ownerId !== profile.id),
    ]) {
      if (text(entry.name)) return text(entry.name);
    }
    const lists = Array.isArray(config.todo_lists) ? config.todo_lists : [];
    for (const list of lists) {
      if (typeof list !== 'string' && list.entity === entity && text(list.name)) {
        return text(list.name);
      }
    }
    return undefined;
  });
}

/**
 * Whether a rule's words compile as the card builds them, so it applies the rule at all.
 *
 * @param words - The rule's words
 * @param match - Its `match`
 * @returns False for a rule the card skips
 */
function compilesAs(words: string, match: unknown): boolean {
  try {
    wordPattern(words, match);
    return true;
  } catch {
    return false;
  }
}

/**
 * The colors a calendar's `rules` draw its events in: a rule with words, on a calendar that is not
 * private, whose rules do nothing (`events.ts` › `entryForTitle`).
 *
 * @param child - A calendar under a profile
 * @returns Each such rule's color that is a string
 */
function ruleColors(child: Record<string, unknown>): Array<string | undefined> {
  if (child.private === true || !Array.isArray(child.rules)) return [];
  return child.rules.map((rule) =>
    isBlock(rule) &&
    typeof rule.words === 'string' &&
    rule.words.trim() !== '' &&
    compilesAs(rule.words, rule.match)
      ? text(rule.color)
      : undefined,
  );
}

/**
 * Every profile's color, by id: as written, else its Automatic one (`config/profile-colors.ts`),
 * resolved in profile order from the configuration alone. Every profile has one (DESIGN A22).
 *
 * @param read - The profiles, as {@link readProfiles} reads them
 * @param cardAccent - The card's `accent_color` as written
 * @param shared - The card's `duplicate_accent_color` as written
 * @returns Each profile's color, by id
 */
export function profileColors(
  read: ReadonlyArray<ReadProfile>,
  cardAccent: unknown,
  shared?: unknown,
): Map<string, string> {
  const own = (child: Record<string, unknown>) => text(child.color);
  const automatic = automaticProfileColors(
    read.map(({ profile, calendars, lists }) => ({
      id: profile.id,
      ...(profile.color !== undefined && { color: profile.color }),
      // A Full-Size profile none of whose calendars its block names still holds them on the card.
      calendars: calendars.length > 0 || profile._source !== undefined,
      // A calendar's rules write colors its events draw in too, which a profile keeps clear of.
      calendarColors: calendars
        .flatMap((child) => [own(child), ...ruleColors(child)])
        .filter((color) => color !== undefined),
      listColors: lists.map(own).filter((color) => color !== undefined),
      ...((calendars[0] ?? lists[0]) !== undefined &&
        own(calendars[0] ?? lists[0]) !== undefined && { first: own(calendars[0] ?? lists[0]) }),
    })),
    cardAccent,
    shared,
  );
  return new Map(
    read.map(({ profile }) => [profile.id, profile.color ?? automatic.get(profile.id)!]),
  );
}

//-----------------------------------------------------------------------------
// THE PROJECTION
//-----------------------------------------------------------------------------

/** The flat model the card's runtime reads, and the profiles beside it. */
export interface FlatProfiles {
  /** Every calendar child, in flattened order, as an `entities` item, stamped. */
  readonly entities: Types.EntityConfig[];
  /** Every list child, in flattened order, as a `todo_lists` item. */
  readonly todo_lists: Types.TodoListEntry[];
  /** `Config._profiles`. */
  readonly projection: Types.ProfileProjection;
}

/**
 * The profiles as the card's runtime reads them ({@link FlatProfiles}): each calendar child an
 * entry carrying its profile's color (under its own), lane, Who Sees It and chip switches, its
 * own label and title color, stamped with its profile; each list child a list carrying the same,
 * with the look it draws under its profile. Pure; reads nothing but the configuration.
 *
 * Every profile carries its color, an Automatic one where it writes none ({@link profileColors}),
 * so its calendars and lists draw in it unless they write their own.
 *
 * @param value - `profiles` as written
 * @param cardAccent - The card's `accent_color` as written, which Automatic colors read
 * @param size - Reads `avatar_size` as the card reads a picture's height
 * @param shared - The card's `duplicate_accent_color` as written, which they keep clear of
 * @returns The flat model
 */
export function flattenProfiles(
  value: unknown,
  cardAccent: unknown,
  size: (value: unknown) => string | undefined = text,
  shared?: unknown,
): FlatProfiles {
  const written = readProfiles(value, size);
  const colors = profileColors(written, cardAccent, shared);
  const card = text(cardAccent) ?? DEFAULT_ACCENT_COLOR;
  const read = written.map((each) => ({
    ...each,
    profile: { ...each.profile, color: colors.get(each.profile.id) },
  }));
  const byId = new Map(read.map(({ profile }) => [profile.id, profile]));
  const entities: Types.EntityConfig[] = [];
  const todoLists: Types.TodoListEntry[] = [];
  const lists: Record<string, Types.ProfileListLook> = {};
  const firstSource: Record<string, string> = {};
  const others = read
    .filter(({ profile }) => startsInOthers(profile, byId))
    .map(({ profile }) => profileKey(profile.id));
  for (const { profile, calendars, lists: children } of read) {
    const lane = profileLane(profile, byId);
    const first = profile.calendars[0] ?? profile._source ?? profile.lists[0];
    if (first !== undefined) firstSource[profile.id] = first;
    for (const child of calendars) {
      const entry: Record<string, unknown> = {};
      for (const [key, each] of Object.entries(child)) {
        if (!NOT_ON_A_CALENDAR.has(key) && key !== 'color' && key !== 'event_color') {
          entry[key] = each;
        }
      }
      Object.assign(entry, {
        // The card's own accent is what a calendar writing none draws already: left unwritten, so
        // a card's first profile, which takes it, draws its events exactly as before (A22).
        accent_color: text(child.color) ?? (profile.color === card ? undefined : profile.color),
        color: text(child.event_color),
        lane: lane.drawn ? lane.key : NO_LANE,
        show_in_legend: profile.show_in_legend,
        hidden_by_default: profile.hidden_by_default,
        // A Full-Size calendar's own conditions hold beside its profile's (`migrate.ts` ›
        // `overlayProfiles`); a card's own YAML never writes them.
        visibility: Array.isArray(child._visibility)
          ? [...(profile.visibility ?? []), ...(child._visibility as VisibilityCondition[])]
          : profile.visibility,
        show_avatar: typeof child.show_avatar === 'boolean' ? child.show_avatar : undefined,
        _ownerId: profile.id,
      });
      entities.push(entry as unknown as Types.EntityConfig);
    }
    for (const child of children) {
      const own = text(child.color);
      const color = own ?? profile.color;
      const label = labelOf(child.label);
      const labelType = LABEL_TYPES.includes(child.label_type)
        ? (child.label_type as LabelType)
        : undefined;
      const iconColor = text(child.label_icon_color);
      const scale =
        typeof child.text_scale === 'number' && child.text_scale > 0 && child.text_scale !== 1
          ? child.text_scale
          : undefined;
      todoLists.push({
        entity: child.entity,
        ...(text(child.name) !== undefined && { name: text(child.name) }),
        // `home-assistant` follows the registry color of the profile's first source, which only
        // the look can say (`look.entity`).
        ...(own !== undefined && own !== 'home-assistant' && { color: own }),
        ...(label !== undefined && { label }),
        ...(labelType !== undefined && { label_type: labelType }),
        ...(iconColor !== undefined && { label_icon_color: iconColor }),
        ...(typeof child.show_in_calendar === 'boolean' && {
          show_in_calendar: child.show_in_calendar,
        }),
        ...(typeof child.hide_when_empty === 'boolean' && {
          hide_when_empty: child.hide_when_empty,
        }),
        ...(lane.drawn && { lane: lane.key }),
        ...(profile.visibility !== undefined && { visibility: profile.visibility }),
        ...(scale !== undefined && { text_scale: scale }),
        ...(typeof child.show_avatar === 'boolean' && { show_avatar: child.show_avatar }),
      });
      lists[child.entity] = {
        owner: profile.id,
        look: {
          entity: first ?? child.entity,
          ...(label !== undefined && label.length > 0 && { label }),
          ...(labelType !== undefined && { label_type: labelType }),
          ...(iconColor !== undefined && { label_icon_color: iconColor }),
          ...(color !== undefined && { accent_color: color }),
          ...(scale !== undefined && { text_scale: scale }),
        },
      };
    }
  }
  return {
    entities,
    todo_lists: todoLists,
    projection: {
      profiles: read.map(({ profile }) => profile),
      lists,
      firstSource,
      ...(others.length > 0 && { others }),
    },
  };
}

//-----------------------------------------------------------------------------
// FILTER UNITS
//-----------------------------------------------------------------------------

/**
 * The filter unit an entry belongs to: its profile's, or, for an entry as the editor holds it
 * before the card reads it, its calendar's entity id.
 *
 * @param entry - An entry of `entities`
 * @returns The unit's key; '' for an entry with no calendar
 */
export function filterUnit(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  if (entry === null || typeof entry !== 'object') return '';
  const block = entry as { entity?: unknown; _ownerId?: unknown };
  if (typeof block._ownerId === 'string') return profileKey(block._ownerId);
  return typeof block.entity === 'string' ? block.entity : '';
}

/** One row of the calendar filter, before names and colors are resolved. */
export interface FilterUnit {
  /** The key the hidden set holds: `profile:<id>`, or an entity id for an unstamped entry. */
  readonly key: string;

  /** The profile's id; absent for an unstamped entry's unit. */
  readonly profile?: string;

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

  const units = new Map<string, { profile?: string; ids: string[]; entries: unknown[] }>();
  for (const entry of entities) {
    const key = filterUnit(entry);
    if (key === '') continue;
    let unit = units.get(key);
    if (!unit) {
      unit = {
        ...(isProfileUnit(key) && { profile: key.slice(PROFILE_PREFIX.length) }),
        ids: [],
        entries: [],
      };
      units.set(key, unit);
    }
    unit.entries.push(entry);
    const id = typeof entry === 'string' ? entry : (entry as { entity?: unknown }).entity;
    if (typeof id === 'string' && !unit.ids.includes(id)) unit.ids.push(id);
  }

  return [...units].map(([key, { profile, ids, entries }]) => ({
    key,
    ...(profile === undefined ? {} : { profile }),
    entityIds: ids,
    entries,
  }));
}

/**
 * Whether the configuration sets a filter switch for a unit, as far as it says: the first
 * boolean any entry of the unit carries, which for a profile is the profile's own.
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
 * Whether any entry is stamped with a profile, so a unit can differ from a calendar.
 *
 * @param entities - The card's `entities` list
 * @returns True where one is
 */
export function hasOwnedEntries(entities: ReadonlyArray<unknown> | undefined): boolean {
  return (
    Array.isArray(entities) &&
    entities.some((entry) => typeof (entry as { _ownerId?: unknown } | null)?._ownerId === 'string')
  );
}

/**
 * The calendars the filter hides, derived from its hidden set: a calendar is hidden only where
 * every entry of it is, so a calendar two profiles share still draws while one of them shows.
 * Anything else the set holds, a list's id for one, stays.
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
  if (hidden.size === 0 || !Array.isArray(entities) || !hasOwnedEntries(entities)) return hidden;

  const shown = new Set<string>();
  const seen = new Set<string>();
  for (const entry of entities) {
    const id = typeof entry === 'string' ? entry : (entry as { entity?: unknown } | null)?.entity;
    if (typeof id !== 'string') continue;
    seen.add(id);
    if (!entryFiltered(entry, hidden) && !unavailable?.(entry)) shown.add(id);
  }

  const derived = new Set<string>();
  for (const key of hidden) {
    if (!isProfileUnit(key) && !key.startsWith(SOURCE_PREFIX) && !seen.has(key)) derived.add(key);
  }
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

//-----------------------------------------------------------------------------
// ONE CALENDAR OF A PROFILE (A23)
//-----------------------------------------------------------------------------

/**
 * Starts the key the filter's hidden set holds for one calendar of a profile that holds two or
 * more, hidden on its own from the filter's menu: `source:<profile id>/<entity id>`. Not a
 * profile's key, so nothing reading `profile:` keys mistakes it for a profile, and stored with the
 * calendars, as a unit's key is.
 */
export const SOURCE_PREFIX = 'source:';

/**
 * The key of one calendar of a profile's unit.
 *
 * @param unit - The profile's unit key, `profile:<id>`
 * @param entity - The calendar's entity id
 * @returns `source:<id>/<entity>`
 */
export function sourceKey(unit: string, entity: string): string {
  return `${SOURCE_PREFIX}${unit.slice(PROFILE_PREFIX.length)}/${entity}`;
}

/**
 * The unit a key belongs to: a calendar's key its profile's unit, any other key itself.
 *
 * @param key - A key of the filter's hidden set
 * @returns The unit's key
 */
export function unitOfKey(key: string): string {
  if (!key.startsWith(SOURCE_PREFIX)) return key;
  const rest = key.slice(SOURCE_PREFIX.length);
  const slash = rest.indexOf('/');
  return slash < 0 ? key : profileKey(rest.slice(0, slash));
}

/**
 * Whether the filter hides what an entry admitted: its unit is hidden, or, under a profile, its
 * calendar on its own ({@link sourceKey}).
 *
 * @param entry - An entry of `entities`, or the one an event matched
 * @param hidden - The filter's hidden set
 * @param entityId - The calendar, where the entry does not name it
 * @returns True where it is hidden
 */
export function entryFiltered(
  entry: unknown,
  hidden: ReadonlySet<string>,
  entityId?: string,
): boolean {
  if (hidden.size === 0) return false;
  const unit = filterUnit(entry) || (entityId ?? '');
  if (hidden.has(unit)) return true;
  if (!isProfileUnit(unit)) return false;
  const named = (entry as { entity?: unknown } | null)?.entity;
  const id = typeof named === 'string' ? named : entityId;
  return id !== undefined && hidden.has(sourceKey(unit, id));
}

/**
 * Whether a key of the filter is hidden: in the set, or a calendar whose profile's unit is.
 *
 * @param hidden - The filter's hidden set
 * @param key - A key
 * @returns True where it is hidden
 */
export function keyHidden(hidden: ReadonlySet<string>, key: string): boolean {
  return hidden.has(key) || (key.startsWith(SOURCE_PREFIX) && hidden.has(unitOfKey(key)));
}

/**
 * The calendars of each profile's unit that holds two or more, by unit, as their keys: the ones
 * the filter's menu hides one at a time.
 *
 * @param units - The card's filter units ({@link filterUnits})
 * @returns Each such unit's calendar keys, in order
 */
export function splitUnits(units: ReadonlyArray<FilterUnit>): Map<string, string[]> {
  return new Map(
    units
      .filter((unit) => unit.profile !== undefined && unit.entityIds.length > 1)
      .map((unit) => [unit.key, unit.entityIds.map((id) => sourceKey(unit.key, id))]),
  );
}

/**
 * A hidden set written one way only: a profile whose every calendar is hidden holds its unit's
 * key, never its calendars' keys, so every reader of `profile:` keys (Only, lanes, the to-dos'
 * people) sees it as before; one partly hidden holds the keys of the calendars hidden.
 *
 * @param hidden - The filter's hidden set
 * @param split - {@link splitUnits}
 * @returns The set, written that way
 */
export function collapseSources(
  hidden: Iterable<string>,
  split: ReadonlyMap<string, ReadonlyArray<string>>,
): Set<string> {
  const next = new Set(hidden);
  for (const [unit, sources] of split) {
    if (next.has(unit) || sources.every((key) => next.has(key))) {
      for (const key of sources) next.delete(key);
      next.add(unit);
    }
  }
  return next;
}

/**
 * Shows or hides keys of the filter: a calendar's key acts on that calendar alone, a profile's
 * unit key on every calendar of it, any other key on itself.
 *
 * @param hidden - The filter's hidden set
 * @param keys - The keys to show or hide
 * @param shown - True to show them, false to hide them
 * @param split - {@link splitUnits}
 * @returns The new set, written as {@link collapseSources} writes it
 */
export function withKeysShown(
  hidden: ReadonlySet<string>,
  keys: ReadonlyArray<string>,
  shown: boolean,
  split: ReadonlyMap<string, ReadonlyArray<string>>,
): Set<string> {
  const next = new Set(hidden);
  // A profile hidden whole is its calendars hidden one by one, while one of them changes.
  for (const key of keys) {
    const unit = unitOfKey(key);
    const sources = split.get(unit);
    if (sources && next.has(unit)) {
      next.delete(unit);
      for (const source of sources) next.add(source);
    }
  }
  for (const key of keys) {
    for (const each of split.get(key) ?? [key]) {
      if (shown) next.delete(each);
      else next.add(each);
    }
    if (shown) next.delete(key);
  }
  return collapseSources(next, split);
}

/**
 * The lists under profiles whose chip switch says so: those its `hidden_by_default` starts
 * hidden, or those its `show_in_legend: false` leaves out of the filter, as it does its calendars.
 *
 * @param config - The card's configuration
 * @param flag - The switch
 * @returns The lists, by entity id
 */
export function listsByFlag(
  config: Pick<Types.Config, '_profiles'>,
  flag: 'hidden_by_default' | 'left_out',
): string[] {
  const projection = config._profiles;
  if (projection === undefined) return [];
  const byId = new Map(projection.profiles.map((profile) => [profile.id, profile]));
  return Object.entries(projection.lists)
    .filter(([, { owner }]) => {
      const profile = byId.get(owner);
      return flag === 'left_out'
        ? profile?.show_in_legend === false
        : profile?.show_in_legend !== false && profile?.hidden_by_default === true;
    })
    .map(([list]) => list);
}

//-----------------------------------------------------------------------------
// ASSIGNEES
//-----------------------------------------------------------------------------

/** Someone a to-do can be given to, as the lists read them: one per profile. */
export interface RosterPerson {
  /** What an assignment stores: the profile's id. */
  readonly token: string;
  /** The profile's id, the same as `token`. */
  readonly identity: string;
  /** Its name as written on the profile, where it is. */
  readonly name?: string;
}

/**
 * Whom a card's to-dos can be given to: every profile, once each, in profile order; the token is
 * the profile's id. One Home Assistant person linked by two profiles is two assignees.
 *
 * @param profiles - The profiles, read
 * @returns The roster
 */
export function rosterPeople(profiles: ReadonlyArray<Types.Profile>): RosterPerson[] {
  return profiles.map((profile) => ({
    token: profile.id,
    identity: profile.id,
    ...(profile.name !== undefined && { name: profile.name }),
  }));
}

/**
 * The profile a token a to-do's notes hold names: a profile's id as it is; a `person.*` written
 * by an earlier build, the first profile in order linking that person (read only, never
 * rewritten on load); anything else no one.
 *
 * @param profiles - The profiles, read
 * @param token - A token
 * @returns The profile's id, or undefined for a token no profile answers to
 */
export function tokenProfile(
  profiles: ReadonlyArray<Types.Profile>,
  token: string,
): string | undefined {
  if (profiles.some((profile) => profile.id === token)) return token;
  if (!PERSON_ID.test(token)) return undefined;
  return profiles.find((profile) => profile.person === token)?.id;
}

/**
 * Whose list it is: the profile it sits under.
 *
 * @param listId - The list's entity id
 * @param config - The card's configuration
 * @returns The profile's id, or undefined for a list no profile holds
 */
export function listOwner(
  listId: string,
  config: Pick<Types.Config, '_profiles'>,
): string | undefined {
  return config._profiles?.lists[listId]?.owner;
}
