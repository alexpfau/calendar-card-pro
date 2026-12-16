/**
 * 🚨 Legacy, editor only: v7.2's flat identities as the editor before profiles reads them. The
 * card reads every shape through `config/migrate.ts` and `config/profiles.ts`; the editor lane
 * that rebuilds the editor on profiles deletes this file with the People section and the
 * conversion that use it.
 *
 * People and shared spaces: the identities the card's calendars and lists belong to.
 *
 * `identities:` lists them, each with an `id`, a `kind` (person or shared), a name and a look;
 * a calendar entry or a to-do list names one with `belongs_to`. Nothing is ever written to get
 * there: every calendar and list that names none is read as an identity of its own, the one it
 * always was, so a card without `identities:` reads exactly as before.
 *
 * - **Implicit identities.** One per unit the calendar filter has always had: a calendar's loose
 *   entries together with the lists linked to it, keyed by the calendar's entity id, and a list
 *   linked to nothing, keyed by its own. They have no look of their own and draw no face.
 * - **A written identity with a look** (a person, or a shared space with a `color` or `label`)
 *   gives everything under it one color, one mark, one lane and one chip, keyed `identity:<id>`.
 *   The sources' own look keys rest until they leave it; nothing inside overrides it.
 * - **A written identity without one** (a shared space with neither) groups: one chip, faceless,
 *   in its first visible member's color with a From line naming its members, while each member
 *   keeps its own look and lane.
 * - **Rule T.** A list linked to a calendar follows it into an identity only where every entry of
 *   that calendar is under that one identity; a list with its own `belongs_to` never moves.
 * - **Rule L.** Under an identity a list's link gives up its look and keeps its behavior: the
 *   calendar's viewer conditions where the list has none, and its text scale. Nothing here needs
 *   to do that: the link's look is read off the calendar's first entry, which draws the
 *   identity's once it is under one (rule L′).
 * - **Rule P.** The palette that colors lists without a color of their own keeps reading the
 *   entries as written, so putting one source under an identity never recolors another list.
 *
 * The filter's hidden set holds unit keys: a calendar's or a list's entity id, or
 * `identity:<id>`. Stored choices of a card without identities therefore keep their shape.
 *
 * 🚨 Identity only, and it has to stay that way. The editor and `utils/lanes.ts` import this, and
 * anything that reaches the card's label or date formatting from here drags Day.js and every
 * locale into `editor.js`, which `check:bundle` refuses. Types only.
 */

import type * as Core from '../../config/types';
import type * as Types from '../../config/types';
import { CALENDAR_ID, isTodoListId } from '../../todos/id';
import type { LabelType } from '../../utils/helpers';

/** The v7.2 shapes this file reads, which only it and the editor still name. */
type Config = Core.Config & {
  readonly identities?: unknown;
  readonly _identities?: Core.IdentityProjection;
};

/** Starts the key of a written identity's unit; an entity id always reads `domain.object`. */
export const IDENTITY_PREFIX = 'identity:';

/** An identity's `id`, as `belongs_to` names it. */
const IDENTITY_ID = /^[a-z][a-z0-9_]*$/;

/** A Home Assistant person's entity id, as `utils/person-pictures.ts` reads one. */
const PERSON_ID = /^person\.[a-z0-9_]+$/;

/** The shapes `label_type` names, as `utils/helpers.ts` › `isLabelType` reads them. */
const LABEL_TYPES: ReadonlyArray<unknown> = ['none', 'text', 'icon', 'image'];

/**
 * The colors an identity with a look but no `color` takes, one fixed by its id, so it never
 * depends on the order of anything: Home Assistant's theme colors, which follow the theme.
 */
const PALETTE: ReadonlyArray<string> = [
  'red',
  'pink',
  'purple',
  'deep-purple',
  'indigo',
  'blue',
  'light-blue',
  'cyan',
  'teal',
  'green',
  'light-green',
  'amber',
  'orange',
  'deep-orange',
  'brown',
  'blue-grey',
];

/** Non-empty text, trimmed, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

const isBlock = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A `label` as the card reads a calendar's: a non-empty string, or a list of its non-empty
 * strings. Anything else is no label.
 *
 * @param value - `label` as written
 * @returns The label, or undefined
 */
function labelOf(value: unknown): string | string[] | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (!Array.isArray(value)) return undefined;
  return value.filter((part): part is string => typeof part === 'string' && part !== '');
}

//-----------------------------------------------------------------------------
// IDENTITIES
//-----------------------------------------------------------------------------

/**
 * The identities `identities` lists, normalized: each an object with a valid `id`, the first of a
 * repeated id kept. `kind` reads as `shared` unless it says `person`, so a hand-written identity
 * that leaves it out never makes a list someone's alone. A member of the wrong type reads as unset.
 *
 * @param value - `identities` as written
 * @param size - Reads `label_image_size` as the card reads a calendar's
 * @returns The identities, in the order written
 */
export function normalizeIdentities(
  value: unknown,
  size: (value: unknown) => string | undefined = text,
): Types.Identity[] {
  if (!Array.isArray(value)) return [];
  const identities: Types.Identity[] = [];
  for (const item of value as unknown[]) {
    if (!isBlock(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!IDENTITY_ID.test(id) || identities.some((each) => each.id === id)) continue;
    const person = text(item.person);
    const linked = person !== undefined && PERSON_ID.test(person) ? person : undefined;
    // `label: none` is a look of color alone, as `label_type: none` says it.
    const none = item.label === 'none';
    const label = none ? undefined : labelOf(item.label);
    const labelType = none ? 'none' : item.label_type;
    identities.push({
      id,
      kind: item.kind === 'person' ? 'person' : 'shared',
      ...(text(item.name) !== undefined && { name: text(item.name) }),
      ...(linked !== undefined && { person: linked }),
      ...(text(item.color) !== undefined && { color: text(item.color) }),
      ...(label !== undefined && { label }),
      ...(LABEL_TYPES.includes(labelType) && { label_type: labelType as LabelType }),
      ...(text(item.label_icon_color) !== undefined && {
        label_icon_color: text(item.label_icon_color),
      }),
      ...(size(item.label_image_size) !== undefined && {
        label_image_size: size(item.label_image_size),
      }),
      ...(typeof item.show_in_legend === 'boolean' && { show_in_legend: item.show_in_legend }),
      ...(typeof item.hidden_by_default === 'boolean' && {
        hidden_by_default: item.hidden_by_default,
      }),
    });
  }
  return identities;
}

/**
 * Whether an identity has a look of its own: a person always does; a shared space does where it
 * writes a `color` or a `label`. Without one it groups, its members keeping their own.
 *
 * @param identity - The identity
 * @returns True where it gives its sources one color, mark and lane
 */
export function hasLook(identity: Types.Identity): boolean {
  return identity.kind === 'person' || identity.color !== undefined || identity.label !== undefined;
}

/**
 * The palette color an identity's id fixes: the same for an id wherever it is used.
 *
 * @param id - The identity's id
 * @returns A theme color
 */
export function paletteColor(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  return `var(--${PALETTE[hash % PALETTE.length]}-color)`;
}

/**
 * The color an identity with a look draws in: its `color` as written, a template or
 * `home-assistant` included, else the one its id fixes.
 *
 * @param identity - An identity with a look
 * @returns The color, as written
 */
export function lookColor(identity: Types.Identity): string {
  return identity.color ?? paletteColor(identity.id);
}

/**
 * The first character of a name, for a person with nothing else to draw.
 *
 * @param name - The name
 * @returns One character, in upper case
 */
export function initialOf(name: string): string {
  const [first = ''] = Array.from(name.trim());
  return first.toLocaleUpperCase();
}

/**
 * The mark an identity with a look draws: its `label` as written; for a person without one, their
 * Home Assistant person's picture; nothing otherwise. A person with nothing to draw is shown by
 * their initial where a mark stands alone, on their chip and their lane's header, in their color.
 *
 * @param identity - An identity with a look
 * @returns The label, or undefined
 */
export function lookLabel(identity: Types.Identity): string | string[] | undefined {
  if (identity.label !== undefined) return identity.label;
  // `label: none` or `label_type: none`: a look of color alone, no picture.
  if (identity.label_type === 'none') return undefined;
  return identity.kind === 'person' ? identity.person : undefined;
}

/**
 * The name an identity goes by: as written, else its Home Assistant person's, else its id.
 *
 * @param identity - The identity
 * @param hass - Home Assistant, for a person's name
 * @returns The name
 */
export function identityName(
  identity: Types.Identity,
  hass?: Pick<Types.Hass, 'states'> | null,
): string {
  if (identity.name !== undefined) return identity.name;
  const own = identity.person && hass?.states?.[identity.person]?.attributes?.friendly_name;
  return typeof own === 'string' && own.trim() !== '' ? own.trim() : identity.id;
}

/**
 * The key of a written identity's unit in the calendar filter and its lane.
 *
 * @param id - The identity's id
 * @returns `identity:<id>`
 */
export function identityKey(id: string): string {
  return IDENTITY_PREFIX + id;
}

/**
 * Whether a filter or lane key is a written identity's.
 *
 * @param key - A key
 * @returns True for `identity:<id>`
 */
export function isIdentityUnit(key: string): boolean {
  return key.startsWith(IDENTITY_PREFIX);
}

/**
 * The identity a key names, on a card that reads it.
 *
 * @param key - A filter or lane key
 * @param config - The card's configuration
 * @returns The identity, or undefined
 */
export function identityOfKey(
  key: string,
  config: Pick<Config, '_identities'>,
): Types.Identity | undefined {
  if (!isIdentityUnit(key)) return undefined;
  const id = key.slice(IDENTITY_PREFIX.length);
  return config._identities?.identities.find((identity) => identity.id === id);
}

//-----------------------------------------------------------------------------
// OWNERSHIP
//-----------------------------------------------------------------------------

/** One `todo_lists` entry as ownership reads it. */
interface ListRef {
  readonly entity: string;
  readonly belongsTo?: string;
  readonly link?: string;
}

/**
 * The lists `todo_lists` names, as `todos/config.ts` › `normalizeTodoLists` keeps them: a string
 * is one list, the first of a repeated entity wins, a link is a trimmed `calendar.*` id.
 *
 * @param value - `todo_lists` as written
 * @returns The lists, in the order written
 */
function listRefs(value: unknown): ListRef[] {
  const items = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  const lists: ListRef[] = [];
  for (const item of items as unknown[]) {
    const entry = typeof item === 'string' ? { entity: item } : isBlock(item) ? item : {};
    const entity = entry.entity;
    if (!isTodoListId(entity) || lists.some((list) => list.entity === entity)) continue;
    const link = typeof entry.link_calendar === 'string' ? entry.link_calendar.trim() : '';
    lists.push({
      entity,
      ...(text(entry.belongs_to) !== undefined && { belongsTo: text(entry.belongs_to) }),
      ...(CALENDAR_ID.test(link) && { link }),
    });
  }
  return lists;
}

/** Who owns what: the result of reading `belongs_to` and rule T. */
export interface Ownership {
  /** Every identity, normalized. */
  readonly identities: ReadonlyArray<Types.Identity>;
  /** The identity each entry of `entities` is under, by index; undefined for a loose one. */
  readonly entries: ReadonlyArray<string | undefined>;
  /** The identity each list is under, by entity id; absent for one under none. */
  readonly lists: ReadonlyMap<string, string>;
  /** Each identity's first source, by id: an entity id, calendars before lists. */
  readonly firstSource: ReadonlyMap<string, string>;
}

/**
 * Reads who owns what: each entry and list under the identity its `belongs_to` names, where one
 * has that id, and a list with no `belongs_to` of its own under the identity every entry of its
 * linked calendar is under (rule T).
 *
 * @param identities - The identities, normalized
 * @param entities - The card's calendar entries, normalized
 * @param todoLists - `todo_lists` as written
 * @returns Who owns what
 */
export function readOwnership(
  identities: ReadonlyArray<Types.Identity>,
  entities: ReadonlyArray<Types.EntityConfig>,
  todoLists: unknown,
): Ownership {
  const ids = new Set(identities.map((identity) => identity.id));
  const owned = (value: unknown) => {
    const id = text(value);
    return id !== undefined && ids.has(id) ? id : undefined;
  };
  const entries = entities.map((entry) => owned(entry.belongs_to));
  const lists = new Map<string, string>();
  for (const list of listRefs(todoLists)) {
    const own = owned(list.belongsTo);
    if (own !== undefined) {
      lists.set(list.entity, own);
      continue;
    }
    if (list.link === undefined) continue;
    const owners = entities.flatMap((entry, index) =>
      entry.entity === list.link ? [entries[index]] : [],
    );
    const [first] = owners;
    if (first !== undefined && owners.every((owner) => owner === first)) {
      lists.set(list.entity, first);
    }
  }
  const firstSource = new Map<string, string>();
  entities.forEach((entry, index) => {
    const owner = entries[index];
    if (owner !== undefined && !firstSource.has(owner)) firstSource.set(owner, entry.entity);
  });
  for (const [list, owner] of lists) if (!firstSource.has(owner)) firstSource.set(owner, list);
  return { identities, entries, lists, firstSource };
}

/**
 * The calendar entries as the card draws them: each under an identity with a look takes its
 * color, mark, lane and chip; each under one without takes its chip alone; a loose one is as it
 * was. Every entry is stamped with the identity it is under (`_ownerId`), or none.
 *
 * @param entities - The card's calendar entries, normalized
 * @param ownership - Who owns what
 * @returns The entries, in the same order
 */
export function projectEntities(
  entities: ReadonlyArray<Types.EntityConfig>,
  ownership: Ownership,
): Types.EntityConfig[] {
  const byId = new Map(ownership.identities.map((identity) => [identity.id, identity]));
  return entities.map((entry, index) => {
    const owner = ownership.entries[index];
    const identity = owner === undefined ? undefined : byId.get(owner);
    if (identity === undefined) return entry;
    const chip = {
      _ownerId: identity.id,
      show_in_legend: identity.show_in_legend,
      hidden_by_default: identity.hidden_by_default,
    };
    if (!hasLook(identity)) return { ...entry, ...chip };
    return {
      ...entry,
      ...chip,
      accent_color: lookColor(identity),
      label: lookLabel(identity),
      label_type: identity.label !== undefined ? identity.label_type : undefined,
      label_icon_color: identity.label_icon_color,
      label_image_size: identity.label_image_size,
      lane: identityKey(identity.id),
      _lookFrom: ownership.firstSource.get(identity.id) ?? entry.entity,
    };
  });
}

/**
 * What each list under an identity takes from it: the identity, and its look where it has one.
 *
 * @param ownership - Who owns what
 * @returns The lists under an identity, by entity id
 */
export function listLooks(ownership: Ownership): Record<string, Types.IdentityListLook> {
  const byId = new Map(ownership.identities.map((identity) => [identity.id, identity]));
  const looks: Record<string, Types.IdentityListLook> = {};
  for (const [list, owner] of ownership.lists) {
    const identity = byId.get(owner)!;
    if (!hasLook(identity)) {
      looks[list] = { owner };
      continue;
    }
    const label = lookLabel(identity);
    looks[list] = {
      owner,
      look: {
        entity: ownership.firstSource.get(owner) ?? list,
        ...(label !== undefined && { label }),
        ...(identity.label !== undefined &&
          identity.label_type !== undefined && { label_type: identity.label_type }),
        ...(identity.label_icon_color !== undefined && {
          label_icon_color: identity.label_icon_color,
        }),
        accent_color: lookColor(identity),
      },
    };
  }
  return looks;
}

/**
 * `todo_lists` with the lane each list under an identity with a look draws in: the identity's.
 * Every other entry is as written, and so is the value where no list changes.
 *
 * @param todoLists - `todo_lists` as written
 * @param looks - The lists under an identity ({@link listLooks})
 * @returns `todo_lists`, each list under a look in its identity's lane
 */
export function projectListLanes(
  todoLists: Types.Config['todo_lists'],
  looks: Readonly<Record<string, Types.IdentityListLook>>,
): Types.Config['todo_lists'] {
  const items = typeof todoLists === 'string' ? [todoLists] : todoLists;
  if (!Array.isArray(items)) return todoLists;
  const seen = new Set<string>();
  let changed = false;
  const lists = items.map((item) => {
    const entry = typeof item === 'string' ? { entity: item } : item;
    const id = isBlock(entry) ? entry.entity : undefined;
    if (!isTodoListId(id) || seen.has(id)) return item;
    seen.add(id);
    const look = looks[id];
    if (look?.look === undefined) return item;
    changed = true;
    return { ...entry, lane: identityKey(look.owner) };
  });
  return changed ? lists : todoLists;
}

//-----------------------------------------------------------------------------
// FILTER UNITS
//-----------------------------------------------------------------------------

/**
 * The filter unit an entry belongs to: its identity's, or its calendar's entity id.
 *
 * Reads an entry the card normalized and stamped (`_ownerId`); an entry as the editor holds it
 * reads as its calendar's.
 *
 * @param entry - An entry of `entities`
 * @returns The unit's key; '' for an entry with no calendar
 */
export function filterUnit(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  if (entry === null || typeof entry !== 'object') return '';
  const block = entry as { entity?: unknown; _ownerId?: unknown };
  if (typeof block._ownerId === 'string') return identityKey(block._ownerId);
  return typeof block.entity === 'string' ? block.entity : '';
}

/** One row of the calendar filter, before names and colors are resolved. */
export interface FilterUnit {
  /** The key the hidden set holds: an entity id, or `identity:<id>`. */
  readonly key: string;

  /** The written identity's id; absent for a calendar's own unit. */
  readonly identity?: string;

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

  const units = new Map<string, { identity?: string; ids: string[]; entries: unknown[] }>();
  for (const entry of entities) {
    const key = filterUnit(entry);
    if (key === '') continue;
    let unit = units.get(key);
    if (!unit) {
      unit = {
        ...(isIdentityUnit(key) && { identity: key.slice(IDENTITY_PREFIX.length) }),
        ids: [],
        entries: [],
      };
      units.set(key, unit);
    }
    unit.entries.push(entry);
    const id = typeof entry === 'string' ? entry : (entry as { entity?: unknown }).entity;
    if (typeof id === 'string' && !unit.ids.includes(id)) unit.ids.push(id);
  }

  return [...units].map(([key, { identity, ids, entries }]) => ({
    key,
    ...(identity === undefined ? {} : { identity }),
    entityIds: ids,
    entries,
  }));
}

/**
 * Whether the configuration sets a filter switch for a unit, as far as it says.
 *
 * A calendar reads the entries it has outside any identity, the first boolean deciding, exactly
 * as before identities. A written identity's entries all carry its own switch.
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
 * Whether any entry is under a written identity, so a unit can differ from a calendar.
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
 * every entry of it is, so a calendar one of whose entries sits under an identity left showing
 * still draws, and one all of whose entries sit under hidden identities does not. Anything else
 * the set holds, a list's id for one, stays.
 *
 * Returns the same set where no entry is under an identity, so a card without identities reads
 * exactly what it read before.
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
    if (!hidden.has(filterUnit(entry)) && !unavailable?.(entry)) shown.add(id);
  }

  const derived = new Set<string>();
  for (const key of hidden) if (isIdentityUnit(key) === false && !seen.has(key)) derived.add(key);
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

/**
 * The lists under identities whose chip switch says so: those its `hidden_by_default` starts
 * hidden, or those its `show_in_legend: false` leaves out of the filter, as it does its calendars.
 *
 * @param config - The card's configuration
 * @param flag - The switch
 * @returns The lists, by entity id
 */
export function listsByFlag(
  config: Pick<Config, '_identities'>,
  flag: 'hidden_by_default' | 'left_out',
): string[] {
  const projection = config._identities;
  if (projection === undefined) return [];
  const byId = new Map(projection.identities.map((identity) => [identity.id, identity]));
  return Object.entries(projection.lists)
    .filter(([, { owner }]) => {
      const identity = byId.get(owner);
      return flag === 'left_out'
        ? identity?.show_in_legend === false
        : identity?.show_in_legend !== false && identity?.hidden_by_default === true;
    })
    .map(([list]) => list);
}

//-----------------------------------------------------------------------------
// ASSIGNEES
//-----------------------------------------------------------------------------

/** A person who can be given a to-do, as the lists read them. */
export interface RosterPerson {
  /** What an assignment stores: their `person.*` where linked, else the identity's id. */
  readonly token: string;
  /** The identity that receives it: the first that links them. */
  readonly identity: string;
  /** Their name as written on that identity, where it is. */
  readonly name?: string;
}

/**
 * The people a card's to-dos can be given to: each person once, by token, so one Home Assistant
 * person used twice is one person, received by the first identity linking them.
 *
 * @param identities - The identities, normalized
 * @returns The people, in the order written
 */
export function rosterPeople(identities: ReadonlyArray<Types.Identity>): RosterPerson[] {
  const people: RosterPerson[] = [];
  for (const identity of identities) {
    if (identity.kind !== 'person') continue;
    const token = identity.person ?? identity.id;
    if (!people.some((person) => person.token === token)) {
      people.push({
        token,
        identity: identity.id,
        ...(identity.name !== undefined && { name: identity.name }),
      });
    }
  }
  return people;
}

/**
 * Whether a list takes assignees: it does unless it is a person's (model A).
 *
 * @param listId - The list's entity id
 * @param config - The card's configuration
 * @returns False for a list under a person
 */
export function takesAssignees(listId: string, config: Pick<Config, '_identities'>): boolean {
  const projection = config._identities;
  const owner = projection?.lists[listId]?.owner;
  if (owner === undefined) return true;
  return projection!.identities.find((identity) => identity.id === owner)?.kind !== 'person';
}

/**
 * The person a list belongs to, by the token an assignment stores for them: every to-do on a
 * person's list is hers (model A).
 *
 * @param listId - The list's entity id
 * @param config - The card's configuration
 * @returns Her token, or undefined for a list that is no one's
 */
export function listOwner(listId: string, config: Pick<Config, '_identities'>): string | undefined {
  const projection = config._identities;
  const owner = projection?.lists[listId]?.owner;
  if (owner === undefined) return undefined;
  const identity = projection!.identities.find((each) => each.id === owner);
  if (identity?.kind !== 'person') return undefined;
  // The token the roster names her by: the first identity linking the same person receives.
  return identity.person ?? identity.id;
}
