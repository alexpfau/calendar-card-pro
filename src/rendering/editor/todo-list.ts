/**
 * The to-do lists as data: `todo_lists` as written, a key per entry, and every change the
 * overview's To-do Lists block and a list's page make to them (spec §18.1, §18.2, §18.6).
 *
 * The block shows a row per list the card draws: each `todo.*` id `todo_lists` names, once, at its
 * first entry, in the order written, as `todos/config.ts` › `normalizeTodoLists` reads them. An
 * entry that names no list, and a list named twice, stay as written; the block names them under its
 * rows (`entryProblems`) and nothing here rewrites them, a move aside, which carries a repeated
 * list with its first entry so the card still reads the same one.
 *
 * Keys travel with their entries, as the calendar list's do (`calendar-list.ts`): `keys` parallels
 * the entries, so a list's page, which holds a key rather than a place, stays on its list after a
 * move, a removal above it or an undo.
 *
 * DOM-free and free of Day.js, as the editor's own modules are.
 */

import {
  LABEL_MEMBERS,
  asEntityConfig,
  isEmptyVisibility,
  labelTypeOf,
  storedLabel,
  tagPartToLine,
} from './entities';
import type { HaFormSchema } from './ha-form';
import {
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SOURCE,
  LABEL_TYPE,
  labelIconSourceOf,
  labelImageSourceOf,
} from './schemas/entity';
import {
  LANE_MODES,
  LANE_MODE_NAME,
  type LaneMode,
  laneFieldsFor,
  todoListSchemaFor,
} from './schemas/todo-list';
import type { ListsBefore } from './todo-yaml';
import { deepEqual } from './value';
import { normalizeEntities } from '../../config/config';
import { todoListIds } from '../../config/todo-config';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import { calendarColors, linkedColor, listColorTokens } from '../../todos/colors';
import { listLane, normalizeTodoLists, resolveLinks } from '../../todos/config';
import { isTodoListId as isListId } from '../../todos/id';
import { READS_FROM, WRITES_FROM, atLeast, parseVersion } from '../../todos/version';
import { FEATURE as LIST_FEATURE } from '../../todos/writes';
import * as Helpers from '../../utils/helpers';
import { buildLanes, canonicalEntries, laneKey, laneUniverse, listLanes } from '../../utils/lanes';

/** The lists as stored: `todo_lists`, each entry as written, and a key per entry. */
export interface TodoListState {
  readonly todo_lists: ReadonlyArray<unknown>;
  readonly keys: ReadonlyArray<number>;
}

/** One list the block draws. */
export interface ListRow {
  /** Its `todo.*` entity. */
  readonly entity: string;
  /** Its first entry's key, which its page holds. */
  readonly key: number;
  /** Its first entry's place in `todo_lists`. */
  readonly index: number;
}

/** The fields a list's page edits, each a member of its entry. */
export const LIST_FIELDS = [
  'name',
  'color',
  'hide_when_empty',
  'show_in_calendar',
  'show_avatar',
  'text_scale',
  'lane',
  'link_calendar',
] as const;

export { isListId };

/**
 * `todo_lists` as a list of entries: a single string is one, any other value none.
 *
 * @param value - `todo_lists` as written
 * @returns Its entries, as written
 */
export function entriesOf(value: unknown): unknown[] {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? [...value] : [];
}

/**
 * The entity an entry names, whichever form it is written in.
 *
 * @param entry - One entry as written
 * @returns The entity, or whatever stands in its place
 */
export function entityOf(entry: unknown): unknown {
  return Helpers.isConfigBlock(entry) ? entry.entity : entry;
}

/**
 * The lists the block draws, in the order written: each `todo.*` id once, at its first entry.
 *
 * @param state - The lists
 * @returns A row per list
 */
export function listRows(state: TodoListState): ListRow[] {
  const rows: ListRow[] = [];
  state.todo_lists.forEach((entry, index) => {
    const entity = entityOf(entry);
    if (!isListId(entity) || rows.some((row) => row.entity === entity)) return;
    rows.push({ entity, key: state.keys[index], index });
  });
  return rows;
}

/**
 * Adds a list at the end.
 *
 * @param state - The lists
 * @param entity - The list's `todo.*` entity
 * @param key - The new entry's key
 * @returns The lists with it
 */
export function addList(state: TodoListState, entity: string, key: number): TodoListState {
  return { todo_lists: [...state.todo_lists, entity], keys: [...state.keys, key] };
}

/**
 * Moves a list to a place among the lists. A list named again later goes with its first entry, so
 * the card keeps reading the same one; an entry that names no list stays where it is.
 *
 * @param state - The lists
 * @param entity - The list to move
 * @param to - Its new place among the lists, counting from zero; clamped to them
 * @returns The lists, the one moved at its new place
 */
export function moveList(state: TodoListState, entity: string, to: number): TodoListState {
  const order = listRows(state).map((row) => row.entity);
  if (!order.includes(entity)) return { todo_lists: [...state.todo_lists], keys: [...state.keys] };
  const rest = order.filter((each) => each !== entity);
  rest.splice(Math.min(Math.max(0, Math.trunc(to) || 0), rest.length), 0, entity);
  const placed: number[] = [];
  const seen = new Set<string>();
  let next = 0;
  state.todo_lists.forEach((entry, index) => {
    const id = entityOf(entry);
    if (!isListId(id)) {
      placed.push(index);
      return;
    }
    if (seen.has(id)) return;
    seen.add(id);
    const list = rest[next++];
    state.todo_lists.forEach((other, at) => {
      if (entityOf(other) === list) placed.push(at);
    });
  });
  return {
    todo_lists: placed.map((index) => state.todo_lists[index]),
    keys: placed.map((index) => state.keys[index]),
  };
}

/**
 * Keys for `todo_lists` after a change the YAML made as a whole, the last list's removal among
 * them: an entry naming a list keeps the key that list's entry had, the first unused one, and any
 * other entry takes a new one.
 *
 * @param before - The lists as they were
 * @param after - `todo_lists` as it is now
 * @param mint - Makes a new key
 * @returns A key per entry of `after`
 */
export function carryListKeys(before: TodoListState, after: unknown, mint: () => number): number[] {
  const queues = new Map<string, number[]>();
  before.todo_lists.forEach((entry, at) => {
    const id = entityOf(entry);
    if (isListId(id)) queues.set(id, [...(queues.get(id) ?? []), before.keys[at]]);
  });
  return entriesOf(after).map((entry) => {
    const id = entityOf(entry);
    return (isListId(id) ? queues.get(id)?.shift() : undefined) ?? mint();
  });
}

/**
 * What `todo_lists` holds while the YAML names no list, for the session to keep (spec §18.5): the
 * value to put back when the card's last list is removed.
 *
 * @param raw - The YAML
 * @returns What it holds, or `undefined` where it names a list
 */
export function listsBefore(raw: Readonly<Record<string, unknown>>): ListsBefore | undefined {
  if (todoListIds(raw.todo_lists).length > 0) return undefined;
  return Helpers.hasOwn(raw, 'todo_lists')
    ? { had: true, value: structuredClone(raw.todo_lists) }
    : { had: false };
}

/** A list's label fields: the members it stores and the two sources read off its value. */
export const LABEL_FIELDS = [...LABEL_MEMBERS, LABEL_ICON_SOURCE, LABEL_IMAGE_SOURCE] as const;

/**
 * The label a list takes from the calendar it links, where it writes no label of its own: neither a
 * `label` nor a `label_type`. Its own `label_icon_color` still wins over the calendar's.
 *
 * @param entry - The entry as written
 * @param config - The card's configuration; absent, nothing is inherited
 * @returns The calendar's label members; `undefined` where the list inherits none
 */
export function inheritedLabel(
  entry: unknown,
  config?: Readonly<Types.Config>,
): Types.LinkedCalendar | undefined {
  if (config === undefined) return undefined;
  const own = Helpers.isConfigBlock(entry) ? entry : { entity: entry };
  const label = own.label;
  if ((typeof label === 'string' && label !== '') || Array.isArray(label)) return undefined;
  if (Helpers.isLabelType(own.label_type)) return undefined;
  const linked = linkedLists(config).find((list) => list.entity === own.entity)?.linked;
  return linked?.label === undefined ? undefined : linked;
}

/**
 * What the note under a list's lane name says (`laneNote`): that the lane takes the place of the one
 * the list takes from its linked calendar, that it is that one, or that the list joins a calendar's.
 */
export type LaneNoteKind = 'replaces' | 'redundant' | 'joins';

/**
 * What a list's page says under its lane's name where that lane is a calendar's (backlog item 504):
 * where the entry links a calendar the card shows, that the lane takes the place of the one the list
 * takes from that calendar, or, where it is that same lane, that the list takes it anyway (backlog
 * item 535); and where it links none the card shows, that the list joins the calendar's lane it
 * names. Each is read as the card reads it: the entry by `todos/config.ts` › `normalizeTodoLists`
 * and `resolveLinks`, a lane by `listLane`, over the calendars as `normalizeEntities` keeps them,
 * and only a lane the card draws (`buildLanes`, `listLanes`) is claimed: one naming a calendar the
 * card does not show puts the list in none, and so does one only a malformed entry names, which
 * goes for the lane the list would take from its calendar as for the one written. The two
 * notes beside a link speak of the lane the list takes from that calendar rather than of the
 * calendar's lane, since a calendar listed twice can have two. Each is written by hand: Belongs To
 * writes one of the two members and never both, and a lane of its own by a name no calendar's lane
 * uses.
 *
 * @param entry - The entry as written
 * @param config - The card's configuration, for its calendars' lanes
 * @returns The note's kind and the calendar it names; undefined for a lane of the list's own
 */
export function laneNote(
  entry: unknown,
  config: Readonly<Types.Config>,
): { readonly kind: LaneNoteKind; readonly calendar: string } | undefined {
  const [list] = normalizeTodoLists([entry]);
  const lane = list?.lane;
  if (lane === undefined) return undefined;
  const entities = normalizeEntities([...(config.entities ?? [])]);
  const drawn = new Set(
    [...buildLanes(entities), ...listLanes([{ entity: list.entity, lane }], entities)].map(
      (each) => each.key,
    ),
  );
  const here = listLane(lane, entities);
  if (here === undefined || !drawn.has(here)) return undefined;
  const { linked, lane: taken } = resolveLinks([{ ...list, lane: undefined }], entities)[0];
  if (linked !== undefined) {
    const inherited = listLane(taken, entities);
    if (inherited === undefined || !drawn.has(inherited)) return undefined;
    return { kind: inherited === here ? 'redundant' : 'replaces', calendar: linked.entity };
  }
  const entries = canonicalEntries(entities);
  const calendar =
    entries.find((each) => laneKey(each) === lane) ?? entries.find((each) => each.entity === lane);
  return calendar === undefined ? undefined : { kind: 'joins', calendar: calendar.entity };
}

/**
 * The layouts that draw lanes and so leave this list off their days: it shows on calendar days, but
 * no lane the card draws is its own, from `lane` or from the calendar it links (`todos/calendar.ts`
 * › `drawnOn`). The flag keeps its meaning in the layouts that draw no lanes, where the list is
 * drawn anyway, so it is never read as off.
 *
 * @param entry - The entry as written
 * @param config - The card's configuration
 * @returns The layouts, in the card's order; none where the list shows in each, or shows nowhere
 */
export function layoutsNeedingLane(
  entry: unknown,
  config: Readonly<Types.Config>,
): Types.EffectiveView[] {
  const [list] = normalizeTodoLists([entry]);
  const entities = normalizeEntities([...(config.entities ?? [])]);
  if (list === undefined || list.show_in_calendar === false || entities.length === 0) return [];
  const { lane } = resolveLinks([list], entities)[0];
  const here = listLane(lane, entities);
  // Each layout lays out its own lanes (`laneUniverse`): Grid leaves a calendar that keeps only
  // all-day events out of them, so the lane a list takes from it is not drawn there.
  return (['list', 'column', 'grid'] as const).filter((view) => {
    const effective = ViewConfig.resolveEffectiveConfig(config, view);
    const universe = laneUniverse(
      { ...effective, entities, todo_lists: [{ entity: list.entity, lane }] },
      view,
    );
    return (
      universe.length > 0 && !(here !== undefined && universe.some((each) => each.key === here))
    );
  });
}

/**
 * What a list's page holds of Belongs To this session (`element.ts` › `_laneModes`): the choice on
 * the page, and whether the lane's name stays drawn beside a calendar once the lane written there
 * is emptied or reset, so the field is not taken from under the cursor.
 */
export interface LaneHold {
  readonly mode: LaneMode;
  readonly keepsLane: boolean;
}

/**
 * Whom a list belongs to (backlog item 504): a calendar where its entry writes `link_calendar`, a
 * lane of its own where it writes `lane` alone, and otherwise the choice made on its page this
 * session and not yet written, else neither. A choice with nothing to write yet, such as A Calendar
 * before one is picked, or a lane's name emptied to type anew, is held by the editor rather than
 * stored, so the field it draws stays under the cursor.
 *
 * @param entry - The entry as written
 * @param held - What the editor holds for the list, if anything
 * @returns The choice
 */
export function laneModeOf(entry: unknown, held?: LaneHold): LaneMode {
  const own = Helpers.isConfigBlock(entry) ? entry : {};
  const written = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';
  if (written(own.link_calendar)) return 'calendar';
  if (written(own.lane)) return 'own';
  return held?.mode ?? 'none';
}

/**
 * A list's form data: its name, color and lane where written, whether it shows on calendar days,
 * on unless written off, whom it belongs to (`laneModeOf`), and its label as a calendar's page
 * binds one: its shape and sources read off the value as stored, or off its linked calendar's where
 * it writes none (`inheritedLabel`).
 *
 * @param entry - The entry as written
 * @param config - The card's configuration, for the label a linked list inherits
 * @param held - What the editor holds of the list's Belongs To, if anything: a lane's name kept
 *   beside a calendar reads as empty rather than absent, so its field stays drawn
 * @returns The data, by field name
 */
export function listFormData(
  entry: unknown,
  config?: Readonly<Types.Config>,
  held?: LaneHold,
): Record<string, unknown> {
  const own = Helpers.isConfigBlock(entry) ? entry : {};
  const text = (value: unknown): string | undefined =>
    typeof value === 'string' && value !== '' ? value : undefined;
  const inherited = inheritedLabel(entry, config);
  const mode = laneModeOf(entry, held);
  const label = asLabel(
    inherited === undefined
      ? own
      : { ...own, label: inherited.label, label_type: inherited.label_type },
  );
  return {
    name: text(own.name),
    color: text(own.color),
    hide_when_empty: own.hide_when_empty === true,
    show_in_calendar: own.show_in_calendar !== false,
    show_avatar: own.show_avatar !== false,
    text_scale: typeof own.text_scale === 'number' ? own.text_scale : undefined,
    lane: text(own.lane) ?? (mode === 'calendar' && held?.keepsLane ? '' : undefined),
    [LANE_MODE_NAME]: mode,
    link_calendar: text(own.link_calendar),
    [LABEL_TYPE]: labelTypeOf(label),
    [LABEL_ICON_SOURCE]: labelIconSourceOf(label.label),
    [LABEL_IMAGE_SOURCE]: labelImageSourceOf(label.label),
    // A tag part on its line as a calendar's page shows it (`entities.ts` › `tagPartToLine`).
    label: Array.isArray(label.label) ? label.label.map(tagPartToLine) : label.label,
    label_icon_color: text(own.label_icon_color) ?? inherited?.label_icon_color,
    // As written, for the YAML box where Home Assistant's Visibility editor is missing.
    visibility: own.visibility,
  };
}

/**
 * The shape and sources a list's label is drawn for, and which of Belongs To's fields it draws,
 * from its form data, which pick its fields (`field-index.ts` › `todoListFieldIndex`).
 *
 * @param data - The list's form data ({@link listFormData})
 * @returns The shape and sources, and Belongs To's fields
 */
export function labelShape(data: Readonly<Record<string, unknown>>): {
  readonly type: string;
  readonly iconSource: string;
  readonly imageSource: string;
  readonly lanes: ReadonlyArray<string>;
} {
  const mode = LANE_MODES.find((each) => each === data[LANE_MODE_NAME]) ?? 'none';
  return {
    type: String(data[LABEL_TYPE]),
    iconSource: String(data[LABEL_ICON_SOURCE]),
    imageSource: String(data[LABEL_IMAGE_SOURCE]),
    lanes: laneFieldsFor(mode, data.lane),
  };
}

/**
 * A list's schema as its own label and Belongs To call for it.
 *
 * @param declared - The schema as declared (`schemas/todo-list.ts` › `buildTodoListSchema`)
 * @param entry - The list's entry as written
 * @param config - The card's configuration, for the label a linked list inherits
 * @param held - What the editor holds of the list's Belongs To, if anything
 * @returns The schema the list draws
 */
export function listSchema(
  declared: ReadonlyArray<HaFormSchema>,
  entry: unknown,
  config?: Readonly<Types.Config>,
  held?: LaneHold,
): HaFormSchema[] {
  const shape = labelShape(listFormData(entry, config, held));
  return todoListSchemaFor(declared, shape.type, shape.iconSource, shape.imageSource, shape.lanes);
}

/**
 * A list's label members as a calendar entry holds them, for the calendar page's readers.
 *
 * @param own - The entry, as an object
 * @returns The members, the list's id as the entity
 */
function asLabel(own: Readonly<Record<string, unknown>>): Types.EntityConfig {
  const label = own.label;
  return asEntityConfig({
    entity: typeof own.entity === 'string' ? own.entity : '',
    ...((typeof label === 'string' && label !== '') || Array.isArray(label) ? { label } : {}),
    ...(Helpers.isLabelType(own.label_type) ? { label_type: own.label_type } : {}),
  } as Types.EntityConfig);
}

/**
 * Writes a list's form data into its entry, the members that moved and no other, so a member the
 * YAML holds unchanged stays as written even where it says the default. A name, a color or a lane
 * cleared
 * leaves the entry; Show on Calendar Days turned on leaves it too, since on is the default. An entry
 * left naming its list alone is written as the bare id.
 *
 * @param entries - `todo_lists` as written
 * @param index - The entry's place
 * @param data - Its whole form data (`listFormData`), as a form sent it: a member it leaves out is
 *   one the change cleared
 * @param hass - Home Assistant, for the icon or the person a moved source starts from
 * @param config - The card's configuration, for the label a linked list inherits: a change that
 *   leaves the calendar's label as it was keeps following it, and None writes `label_type: none`
 * @returns The entries after the change
 */
export function writeList(
  entries: ReadonlyArray<unknown>,
  index: number,
  data: Readonly<Record<string, unknown>>,
  hass?: Types.Hass,
  config?: Readonly<Types.Config>,
): unknown[] {
  const next = [...entries];
  if (index < 0 || index >= entries.length) return next;
  const entry = entries[index];
  const before = listFormData(entry, config);
  const inherited = inheritedLabel(entry, config);
  const id = Helpers.isConfigBlock(entry) ? entry.entity : entry;
  const linked =
    config === undefined
      ? undefined
      : linkedLists(config).find((list) => list.entity === id)?.linked;
  const own: Record<string, unknown> = Helpers.isConfigBlock(entry)
    ? { ...entry }
    : { entity: entry };
  let moved = false;
  // Belongs To writes only what its choice needs: a calendar to follow takes the list's lane off,
  // a lane of its own its calendar, and neither both, so the YAML never holds a choice the page
  // does not show. What the new choice draws is written by its own field, once filled.
  const mode = LANE_MODES.find((each) => each === data[LANE_MODE_NAME]);
  if (mode !== undefined && mode !== before[LANE_MODE_NAME]) {
    for (const key of ['link_calendar', 'lane']) {
      const kept = mode === 'calendar' ? 'link_calendar' : mode === 'own' ? 'lane' : undefined;
      if (key === kept || !Helpers.hasOwn(own, key)) continue;
      delete own[key];
      moved = true;
    }
  }
  for (const key of LIST_FIELDS) {
    if (data[key] === before[key]) continue;
    moved = true;
    const value = data[key];
    if (key === 'show_in_calendar') {
      if (value === false) own[key] = false;
      else delete own[key];
    } else if (key === 'hide_when_empty') {
      if (value === true) own[key] = true;
      else delete own[key];
    } else if (key === 'show_avatar') {
      if (value === false) own[key] = false;
      else delete own[key];
    } else if (key === 'text_scale') {
      // A scale of 1 is the default: the list's to-dos draw at the day's size.
      if (typeof value === 'number' && value > 0 && value !== 1) own[key] = value;
      else delete own[key];
    } else if (typeof value === 'string' && value.trim() !== '') own[key] = value;
    else delete own[key];
  }
  // Who Sees It stores its conditions as sent, and nothing once they say nothing, as a calendar's
  // does (backlog item 671).
  if (!deepEqual(data.visibility, before.visibility)) {
    moved = true;
    if (data.visibility === undefined || isEmptyVisibility(data.visibility)) delete own.visibility;
    else own.visibility = data.visibility;
  }
  // The label is written as a calendar's is, the family together: a new shape keeps the value only
  // where it can draw it, and a source moved seeds the icon or the person to start from.
  if (LABEL_FIELDS.some((key) => !deepEqual(data[key], before[key]))) {
    const entity = typeof own.entity === 'string' ? own.entity : '';
    const previous =
      inherited === undefined
        ? own
        : { ...own, label: inherited.label, label_type: inherited.label_type };
    // A source moved starts from the icon on screen: the calendar's, where the list follows it.
    const stored = { ...storedLabel(inherited?.entity ?? entity, data, previous, hass) };
    const shapeOf = (members: { label?: unknown; label_type?: unknown }) =>
      labelTypeOf({ entity, ...members } as Types.EntityConfig);
    if (
      inherited !== undefined &&
      deepEqual(stored.label, inherited.label) &&
      shapeOf(stored) === shapeOf(inherited)
    ) {
      // The calendar's label as it was: the list keeps following it.
      delete stored.label;
      delete stored.label_type;
    }
    if (linked?.label !== undefined && stored.label === undefined && data[LABEL_TYPE] === 'none') {
      // None on a list whose calendar has a label is the one way to draw none.
      stored.label_type = 'none';
    }
    for (const key of LABEL_MEMBERS) {
      if (deepEqual(stored[key], own[key])) continue;
      moved = true;
      if (stored[key] === undefined) delete own[key];
      else own[key] = stored[key];
    }
  }
  if (!moved) return next;
  next[index] = Object.keys(own).length === 1 && isListId(own.entity) ? own.entity : own;
  return next;
}

/**
 * A list's entry with some of its members taken off as they are stored, whatever they hold: a
 * Reset's change, which a write of the default cannot make where the entry holds a value no list
 * reads (`name: 42`) or the default itself (`show_in_calendar: true`). An entry left naming its
 * list alone is written as the bare id, as `writeList` writes it.
 *
 * @param entries - `todo_lists` as written
 * @param index - The entry's place
 * @param members - The members to take off
 * @returns The entries, the same array where the entry holds none of them
 */
export function resetMembers(
  entries: ReadonlyArray<unknown>,
  index: number,
  members: ReadonlyArray<string>,
): ReadonlyArray<unknown> {
  const entry = entries[index];
  if (!Helpers.isConfigBlock(entry) || !members.some((key) => Helpers.hasOwn(entry, key))) {
    return entries;
  }
  const own: Record<string, unknown> = { ...entry };
  for (const key of members) delete own[key];
  const next = [...entries];
  next[index] = Object.keys(own).length === 1 && isListId(own.entity) ? own.entity : own;
  return next;
}

/**
 * What the card calls a list: the name its entry writes, else Home Assistant's, else its id.
 *
 * @param entry - The entry as written
 * @param hass - Home Assistant
 * @returns The name
 */
export function listName(entry: unknown, hass?: Types.Hass): string {
  const written = listFormData(entry).name;
  if (typeof written === 'string' && written.trim() !== '') return written;
  const entity = String(entityOf(entry) ?? '');
  const friendly = hass?.states?.[entity]?.attributes?.friendly_name;
  return typeof friendly === 'string' && friendly.trim() !== '' ? friendly : entity;
}

/**
 * The line under a list's row (spec §18.1): whether its dated to-dos appear on calendar days, from
 * Show on Calendar Days alone, never from what the list can write. None on a card with lists alone,
 * where there are no calendar days.
 *
 * @param entry - The entry as written
 * @param mixed - Whether the card has a calendar
 * @returns `on` or `off`, or `undefined` where the row says nothing
 */
export function onCalendarDays(entry: unknown, mixed: boolean): 'on' | 'off' | undefined {
  if (!mixed) return undefined;
  return listFormData(entry).show_in_calendar === false ? 'off' : 'on';
}

/**
 * The theme color each list draws in where its entry writes none, as the card assigns it
 * (`todos/colors.ts` › `listColorTokens`), by entity.
 *
 * @param config - The card's configuration
 * @param registry - Each calendar's color in Home Assistant's registry, which a linked list may take
 * @param lists - The lists with their linked colors resolved, when drawing the editor
 * @returns Each list's theme color by name, `purple`; a list with its own color, or its linked
 *   calendar's, has none
 */
export function automaticColors(
  config: Readonly<Types.Config>,
  registry?: ReadonlyMap<string, string>,
  lists = linkedLists(config),
): Map<string, string> {
  const tokens = listColorTokens(
    lists.map((list) => list.color ?? linkedColor(list.linked, registry)),
    calendarColors(config),
  );
  const colors = new Map<string, string>();
  lists.forEach((list, at) => {
    const token = tokens[at];
    if (token !== undefined) colors.set(list.entity, token);
  });
  return colors;
}

/**
 * The lists as the card reads them, each with what its `link_calendar` takes from the card's
 * calendars (`todos/config.ts` › `resolveLinks`).
 *
 * @param config - The configuration
 * @returns The lists
 */
export function linkedLists(config: Readonly<Types.Config>): Types.ResolvedTodoList[] {
  return resolveLinks(
    normalizeTodoLists(config.todo_lists),
    config.entities,
    undefined,
    config.accent_color,
  );
}

/** A calendar's ID as `todos/config.ts` reads a list's `link_calendar`: no other links anything. */
const CALENDAR_ID = /^calendar\.[a-z0-9_]+$/;

/**
 * The calendars a list's Calendar offers (backlog item 548): the card's own, each once, since a
 * link to any other links nothing (`todos/config.ts` › `resolveLinks`); and the one the list's
 * entry writes where that is not among them, so Home Assistant's picker draws the value as itself
 * rather than as unknown, until another is picked.
 *
 * @param entry - The list's entry as written
 * @param config - The card's configuration
 * @returns The calendars' IDs, in the card's order, the written one last
 */
export function linkChoices(entry: unknown, config: Readonly<Types.Config>): string[] {
  const choices = new Set<string>();
  for (const each of config.entities ?? []) {
    const id = Helpers.isConfigBlock(each) ? each.entity : each;
    if (typeof id === 'string' && CALENDAR_ID.test(id)) choices.add(id);
  }
  const written = Helpers.isConfigBlock(entry) ? entry.link_calendar : undefined;
  if (typeof written === 'string' && written.trim() !== '') choices.add(written);
  return [...choices];
}

/**
 * The calendar a list's entry links that links nothing, read as the card reads it
 * (`normalizeTodoLists`, `resolveLinks`): one the card does not show, or a value that is no
 * calendar's ID. Its page says so under Calendar (backlog item 548).
 *
 * @param entry - The list's entry as written
 * @param config - The card's configuration
 * @returns The value as written; undefined where the entry writes none or the card links it
 */
export function offCardLink(entry: unknown, config: Readonly<Types.Config>): string | undefined {
  const written = Helpers.isConfigBlock(entry) ? entry.link_calendar : undefined;
  if (typeof written !== 'string' || written.trim() === '') return undefined;
  const [list] = normalizeTodoLists([entry]);
  if (list === undefined) return undefined;
  return resolveLinks([list], config.entities)[0].linked === undefined ? written : undefined;
}

/**
 * A list's `supported_features`, as Home Assistant reports it.
 *
 * @param entity - The list
 * @param hass - Home Assistant
 * @returns The mask; `undefined` where Home Assistant has no such list
 */
export function maskOf(entity: string, hass?: Types.Hass): number | undefined {
  const state = hass?.states?.[entity];
  if (state === undefined) return undefined;
  const mask = Number(state.attributes?.supported_features ?? 0);
  return Number.isFinite(mask) ? mask : 0;
}

/**
 * Whether Home Assistant has a list but cannot reach it now.
 *
 * @param entity - The list
 * @param hass - Home Assistant
 * @returns `true` for an unavailable list
 */
export function unavailable(entity: string, hass?: Types.Hass): boolean {
  const state = hass?.states?.[entity]?.state;
  return state === 'unavailable' || state === 'unknown';
}

/**
 * What a list can do, as the facts under What This List Can Do name it (spec §18.2), each a string
 * key: what ships, in order. A list that only takes new to-dos says so in one word, and one that
 * takes nothing reads as read-only. Move is named where the list can delete and another list on
 * the card can add, as the card's own move needs.
 *
 * @param entity - The list
 * @param lists - Every list on the card
 * @param hass - Home Assistant
 * @returns The keys; none where Home Assistant has no such list
 */
export function factKeys(
  entity: string,
  lists: ReadonlyArray<string>,
  hass?: Types.Hass,
): string[] {
  const mask = maskOf(entity, hass);
  if (mask === undefined) return [];
  const has = (bit: number): boolean => (mask & bit) !== 0;
  if (mask === LIST_FEATURE.create) return ['todo_list.fact.add_only'];
  const facts: string[] = [];
  if (has(LIST_FEATURE.create)) facts.push('todo_list.fact.add');
  if (has(LIST_FEATURE.update)) facts.push('todo_list.fact.check_off', 'todo_list.fact.rename');
  if (has(LIST_FEATURE.delete)) facts.push('todo_list.fact.delete');
  if (has(LIST_FEATURE.date)) facts.push('todo_list.fact.due_dates');
  if (has(LIST_FEATURE.datetime)) facts.push('todo_list.fact.times');
  if (has(LIST_FEATURE.notes)) facts.push('todo_list.fact.notes');
  const addsElsewhere = lists.some(
    (other) => other !== entity && ((maskOf(other, hass) ?? 0) & LIST_FEATURE.create) !== 0,
  );
  if (has(LIST_FEATURE.delete) && addsElsewhere) {
    facts.push('todo_list.fact.move');
  }
  return facts.length === 0 ? ['todo_list.fact.read_only'] : facts;
}

/**
 * Whether a list can set due dates here: whether it takes a date or a date and time.
 *
 * @param entity - The list
 * @param hass - Home Assistant
 * @returns `false` only for a list Home Assistant has that takes neither
 */
export function takesDates(entity: string, hass?: Types.Hass): boolean {
  const mask = maskOf(entity, hass);
  return mask === undefined || (mask & (LIST_FEATURE.date | LIST_FEATURE.datetime)) !== 0;
}

/**
 * The integrations that project their tasks onto calendars too (round 1's §16.4): a list and a
 * calendar from one of them may show the same to-do twice on its day.
 */
export const PROJECTING_PLATFORMS: ReadonlySet<string> = new Set([
  'todoist',
  'habitica',
  'grocy',
  'donetick',
  'home_tasks',
  'taskmate',
  'better_todo',
]);

/**
 * The calendars on the card that may repeat a list's dated to-dos: those from the same integration,
 * where it is one that projects its tasks onto calendars, read from Home Assistant's entity
 * registry. A shared integration says only that they may overlap, never that they do, and nothing
 * here compares titles.
 *
 * @param entity - The list
 * @param config - The card's configuration
 * @param hass - Home Assistant
 * @returns The calendars' ids, in the card's order, each once
 */
export function overlappingCalendars(
  entity: string,
  config: Readonly<Types.Config>,
  hass?: Types.Hass,
): string[] {
  const platform = hass?.entities?.[entity]?.platform;
  if (platform === undefined || !PROJECTING_PLATFORMS.has(platform)) return [];
  const ids: string[] = [];
  for (const entry of config.entities ?? []) {
    const id = Helpers.isConfigBlock(entry) ? entry.entity : entry;
    if (typeof id !== 'string' || ids.includes(id)) continue;
    if (hass?.entities?.[id]?.platform === platform) ids.push(id);
  }
  return ids;
}

/**
 * What Home Assistant's version allows the lists (spec §18.6): below 2023.12 the card shows none,
 * below 2024.1 it shows them read-only. A version that cannot be read says nothing here.
 *
 * @param hass - Home Assistant
 * @returns `hidden`, `read-only`, or `undefined` where nothing is held back
 */
export function versionFloor(hass?: Types.Hass): 'hidden' | 'read-only' | undefined {
  const version = parseVersion(hass?.config?.version);
  if (version === null) return undefined;
  if (!atLeast(version, READS_FROM)) return 'hidden';
  return atLeast(version, WRITES_FROM) ? undefined : 'read-only';
}

/** What `todo_lists` holds that the card does not read as written. */
export interface EntryProblems {
  /** Lists named more than once, by id, in the order first repeated; the card reads the first. */
  readonly repeated: ReadonlyArray<string>;
  /** How many entries name no `todo.*` entity; the card skips them. */
  readonly invalid: number;
  /** Whether `todo_lists` is a value that is no list at all. */
  readonly notList: boolean;
}

/**
 * What `todo_lists` holds that the card reads otherwise than written: lists named twice, entries
 * naming no list, and a value that is no list.
 *
 * @param value - `todo_lists` as written
 * @returns The problems
 */
export function entryProblems(value: unknown): EntryProblems {
  const seen = new Set<string>();
  const repeated: string[] = [];
  let invalid = 0;
  for (const entry of entriesOf(value)) {
    const id = entityOf(entry);
    if (!isListId(id)) invalid += 1;
    else if (seen.has(id)) {
      if (!repeated.includes(id)) repeated.push(id);
    } else seen.add(id);
  }
  return {
    repeated,
    invalid,
    notList:
      value !== undefined && value !== null && typeof value !== 'string' && !Array.isArray(value),
  };
}

/**
 * The `todo.*` ids listed among the card's calendars, which the card cannot read there: each
 * belongs in To-do Lists.
 *
 * @param config - The card's configuration
 * @returns The ids, each once, in the order listed
 */
export function listsAmongCalendars(config: Readonly<Types.Config>): string[] {
  const ids: string[] = [];
  for (const entry of config.entities ?? []) {
    const id = Helpers.isConfigBlock(entry) ? entry.entity : entry;
    if (isListId(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Moves a `todo.*` id listed among the calendars to To-do Lists, as one change: every calendar
 * entry naming it leaves `entities`, and the list joins `todo_lists` at its end unless it is there.
 *
 * @param raw - The YAML
 * @param entity - The list
 * @returns The entities left and `todo_lists` after the move
 */
export function moveToLists(
  raw: Readonly<Record<string, unknown>>,
  entity: string,
): { entities: unknown[]; todo_lists: unknown[] } {
  const entities = (Array.isArray(raw.entities) ? raw.entities : []).filter((entry: unknown) => {
    const id = Helpers.isConfigBlock(entry) ? entry.entity : entry;
    return id !== entity;
  });
  const lists = entriesOf(raw.todo_lists);
  return {
    entities,
    todo_lists: lists.some((entry) => entityOf(entry) === entity) ? lists : [...lists, entity],
  };
}
