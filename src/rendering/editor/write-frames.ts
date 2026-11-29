/**
 * What every editor write belongs to, and the part of a change it writes (backlog item 307).
 *
 * A write has an owner: the card, one calendar entry, one toolbar button or one to-do list. An
 * entry, a button and a list are named by a key the editor gives each of them, never by their place
 * in the list, which a removal above them moves. A form names its owner and the workspace it was drawn for in a frame,
 * built while rendering and closed over by its listener, so a change arriving late reaches what the
 * form was drawn for, never whatever stands in its place now, and one whose owner has left the card
 * writes nothing.
 *
 * A change writes only what moved in the form instance that sent it: the fields whose value differs
 * from that instance's baseline, the data it last showed or sent, laid over its owner as the owner
 * stands when the change arrives. So an instance drawn before another write cannot write back what
 * that write moved, and one that returns a field to the value it was first drawn with writes that
 * value like any other. The card's own forms already wrote this way (`routing.ts` ›
 * `applyWorkspaceChange`); an entry's and a button's are re-read whole at the moment of the change,
 * unknown keys included, because their writers rebuild the entry or the button from the data they
 * are handed (`entities.ts` › `writeEntity`, `buttons.ts` › `writeButton`).
 *
 * The keys are the editor's own, kept in `element.ts` beside the list they parallel. They are never
 * written to the configuration.
 *
 * No DOM and no Lit here, so the tests can call it directly.
 */

import * as Buttons from './buttons';
import * as Entities from './entities';
import type { IndexedField } from './field-index';
import type { HaFormSchema } from './ha-form';
import * as Routing from './routing';
import { entityIdOf } from './synthetic';
import * as TodoList from './todo-list';
import { deepEqual } from './value';
import type { EditorWorkspace } from './workspace';
import type * as Types from '../../config/types';
import { isConfigBlock, memoizeLast } from '../../utils/helpers';

/**
 * Who a write belongs to: the card, or one entry, one toolbar button or one to-do list, by its key.
 */
export type WriteOwner =
  | { readonly kind: 'card' }
  | { readonly kind: 'entry'; readonly key: number }
  | { readonly kind: 'button'; readonly key: number }
  | { readonly kind: 'todo_list'; readonly key: number };

/**
 * An owner as a string: `card`, `entry:<key>`, `button:<key>` or `todo_list:<key>`.
 *
 * @param owner - The owner
 * @returns Its key
 */
export function ownerKey(owner: WriteOwner): string {
  return owner.kind === 'card' ? 'card' : `${owner.kind}:${owner.key}`;
}

/** The card, as the owner of every write outside an entry and a toolbar button. */
export const CARD_OWNER: WriteOwner = { kind: 'card' };

/** What one form instance was drawn for, captured at render and handed to every write it makes. */
export interface OwnedFrame {
  readonly owner: WriteOwner;
  /** The workspace the form was drawn for. */
  readonly workspace: EditorWorkspace;
  /** The form's schema. */
  readonly schema: ReadonlyArray<HaFormSchema>;
  /** The baseline: what this instance last showed, as it was drawn, then as it sent it. */
  data: Record<string, unknown>;
}

/**
 * A field as a control the editor draws itself writes it: its node, where its data nests, and the
 * node in a form of its own (`field-index.ts` › `IndexedField`, which is one).
 */
export type WrittenField = Pick<IndexedField, 'node' | 'dataPath' | 'lifted'>;

/** What a write reads of the editor. */
export interface WriteState {
  readonly config: Types.Config;
  readonly pending: Readonly<Record<string, string>>;
  readonly authoredRootKeys: ReadonlySet<string>;
  readonly gridResetKeys: ReadonlySet<string>;
  /** A key per entry, in the order of `config.entities`. */
  readonly entryKeys: ReadonlyArray<number>;
  /** A key per toolbar button, in the order of `toolbar.buttons`. */
  readonly buttonKeys: ReadonlyArray<number>;
  /** A key per entry of `todo_lists`, as written (`todo-list.ts` › `entriesOf`). */
  readonly todoListKeys?: ReadonlyArray<number>;
}

/** The card's form data for a workspace, made again only when one of its inputs moves. */
const cardData = memoizeLast(Routing.workspaceFormData);

/**
 * Where an entry or a button stands in its list now.
 *
 * @param owner - An entry or a button
 * @param state - The editor's state
 * @returns The list and the owner's place in it; undefined where the owner has left
 */
function placeOf(
  owner: WriteOwner,
  state: WriteState,
): { readonly list: ReadonlyArray<unknown>; readonly index: number } | undefined {
  if (owner.kind === 'card') return undefined;
  const list =
    owner.kind === 'entry'
      ? (state.config.entities ?? [])
      : owner.kind === 'todo_list'
        ? TodoList.entriesOf(state.config.todo_lists)
        : Buttons.writtenButtons(state.config);
  const keys =
    owner.kind === 'entry'
      ? state.entryKeys
      : owner.kind === 'todo_list'
        ? (state.todoListKeys ?? [])
        : state.buttonKeys;
  const index = keys.indexOf(owner.key);
  return index >= 0 && index < list.length ? { list, index } : undefined;
}

/**
 * An owner's form data as it stands now: the card's for a workspace, or an entry's or a button's
 * whole projection, unknown keys included.
 *
 * @param owner - The owner
 * @param state - The editor's state
 * @param workspace - The workspace the card's data is projected for
 * @returns The data; undefined for an entry or a button that has left
 */
export function projectionFor(
  owner: WriteOwner,
  state: WriteState,
  workspace: EditorWorkspace,
): Record<string, unknown> | undefined {
  if (owner.kind === 'card') return cardData(state.config, workspace, state.pending);
  const place = placeOf(owner, state);
  if (place === undefined) return undefined;
  const entry = place.list[place.index];
  if (owner.kind === 'todo_list') return TodoList.listFormData(entry);
  return owner.kind === 'entry'
    ? Entities.toEntityFormData(
        entry as string | Types.EntityConfig,
        place.list as ReadonlyArray<string | Types.EntityConfig>,
      )
    : Buttons.toButtonFormData(entry);
}

/**
 * What a change writes: the path of every field the frame's form draws whose value in the change
 * differs from the frame's baseline. A compound value, such as an action, is compared whole.
 *
 * @param frame - The frame of the form that sent the change
 * @param incoming - The form's whole data, as it sent it
 * @returns The changed paths, each its enclosing data keys and then the field's name
 */
export function writeSet(
  frame: OwnedFrame,
  incoming: Record<string, unknown>,
): ReadonlyArray<ReadonlyArray<string>> {
  const changed: string[][] = [];
  for (const { node, path } of Routing.workspaceFields(frame.schema)) {
    if (
      !deepEqual(
        Routing.atPath(frame.data, path, node.name),
        Routing.atPath(incoming, path, node.name),
      )
    ) {
      changed.push([...path, node.name]);
    }
  }
  return changed;
}

/**
 * Folds a change into the configuration, for the owner its frame names.
 *
 * The card's goes through `routing.ts` › `applyWorkspaceChange`, which writes the fields that
 * moved against the frame's baseline into the frame's workspace. An entry's or a button's is
 * re-read whole as it stands now, the change's write set laid over it, and written whole, so
 * nothing the change did not move is written back. Either way the frame's baseline becomes the
 * change.
 *
 * @param state - The editor's state
 * @param frame - The frame of the form that sent the change
 * @param incoming - The form's whole data, as it sent it
 * @param hass - Home Assistant, from which an entry's writer seeds an icon
 * @returns The configuration and held text after the change; undefined where an entry or a button
 *   has left, or its change writes nothing
 */
export function applyOwnedChange(
  state: WriteState,
  frame: OwnedFrame,
  incoming: Record<string, unknown>,
  hass?: Types.Hass,
): { config: Types.Config; pending: Record<string, string> } | undefined {
  const { owner } = frame;
  if (owner.kind === 'card') {
    const applied = Routing.applyWorkspaceChange(
      state.config,
      frame,
      incoming,
      state.pending,
      state.gridResetKeys,
      state.authoredRootKeys,
    );
    // Keep what the form sent, not newly derived synthetic values it has not seen yet.
    frame.data = structuredClone(incoming);
    return applied;
  }

  const place = placeOf(owner, state);
  if (place === undefined) return undefined;
  const changed = writeSet(frame, incoming);
  frame.data = structuredClone(incoming);
  if (changed.length === 0) return undefined;

  let data = projectionFor(owner, state, frame.workspace)!;
  for (const path of changed) {
    const enclosing = path.slice(0, -1);
    const name = path[path.length - 1];
    data = Routing.writePath(data, enclosing, name, Routing.atPath(incoming, enclosing, name));
  }

  if (owner.kind === 'todo_list') {
    const lists = TodoList.writeList(place.list, place.index, data);
    return deepEqual(lists, place.list)
      ? undefined
      : {
          config: { ...state.config, todo_lists: lists as Types.Config['todo_lists'] },
          pending: { ...state.pending },
        };
  }

  if (owner.kind === 'entry') {
    const entities = place.list as ReadonlyArray<string | Types.EntityConfig>;
    const next = Entities.writeEntity(entities, place.index, data, state.config.accent_color, hass);
    return deepEqual(next, entities)
      ? undefined
      : { config: { ...state.config, entities: next }, pending: { ...state.pending } };
  }

  const buttons = Buttons.writeButton(place.list, place.index, data);
  if (deepEqual(buttons, place.list)) return undefined;
  const toolbar = isConfigBlock(state.config.toolbar) ? state.config.toolbar : {};
  return {
    config: {
      ...state.config,
      toolbar: { ...toolbar, buttons: buttons as Types.ToolbarButtonConfig[] },
    },
    pending: { ...state.pending },
  };
}

/**
 * The frame a control the editor draws itself writes through, for some of an owner's fields: their
 * one-field forms side by side, and as baseline the owner's data as it stands now (for the card,
 * the part of it those fields read). Laying values over that baseline (`withValue`) gives the
 * change to hand `applyOwnedChange`, which then writes those fields and nothing else.
 *
 * @param owner - The owner
 * @param fields - The fields written, each as the owner draws it
 * @param state - The editor's state
 * @param workspace - The workspace written in
 * @returns The frame; undefined for an entry or a button that has left
 */
export function frameFor(
  owner: WriteOwner,
  fields: ReadonlyArray<WrittenField>,
  state: WriteState,
  workspace: EditorWorkspace,
): OwnedFrame | undefined {
  const projection = projectionFor(owner, state, workspace);
  if (projection === undefined) return undefined;
  const schema = fields.flatMap((field) => field.lifted);
  return {
    owner,
    workspace,
    schema,
    data: owner.kind === 'card' ? Routing.formDataFor(projection, schema) : projection,
  };
}

/**
 * Form data with one field's value replaced at its data path, every other value kept, as a form
 * sends a change.
 *
 * @param data - Form data
 * @param field - The field
 * @param value - Its new value
 * @returns The new data
 */
export function withValue(
  data: Record<string, unknown>,
  field: WrittenField,
  value: unknown,
): Record<string, unknown> {
  return Routing.writePath(data, field.dataPath, field.node.name, value);
}

/**
 * Keys for a list whose length moved where nothing moved its keys with it, a fallback no write or
 * adopted configuration takes (`followEntryKeys` serves a change from outside): each place keeps
 * the key it had, and a place the list did not have before takes a new one.
 *
 * @param keys - The keys as they were
 * @param length - How many the list holds now
 * @param mint - Makes a new key
 * @returns A key per place, in order
 */
export function keysByPosition(
  keys: ReadonlyArray<number>,
  length: number,
  mint: () => number,
): number[] {
  return Array.from({ length }, (_, at) => (at < keys.length ? keys[at] : mint()));
}

/**
 * Keys for an entry list rebuilt a calendar at a time, as Quick Setup rebuilds it, and as the
 * calendar list's operations leave it, grouped (`calendar-list.ts`): each calendar's entries in
 * the order they had, so the n-th entry of a calendar now is the n-th it had before, and keeps
 * that one's key. An entry of a calendar the list did not hold takes a new key, and an entry
 * that is gone takes its key with it.
 *
 * 🚨 This holds only while nothing reorders the entries inside one calendar, which nothing in
 * the editor does (`calendar-list.ts`). An operation that did would hand one entry's key, and
 * with it its page and any late edit, to another.
 *
 * @param before - The list as it was
 * @param keys - A key per entry of `before`
 * @param after - The list as it is now
 * @param mint - Makes a new key
 * @returns A key per entry of `after`, in order
 */
export function carryEntryKeys(
  before: ReadonlyArray<string | Types.EntityConfig>,
  keys: ReadonlyArray<number>,
  after: ReadonlyArray<string | Types.EntityConfig>,
  mint: () => number,
): number[] {
  const queues = new Map<string, number[]>();
  before.forEach((entry, at) => {
    const id = calendarOf(entry);
    if (at < keys.length) queues.set(id, [...(queues.get(id) ?? []), keys[at]]);
  });
  return after.map((entry) => queues.get(calendarOf(entry))?.shift() ?? mint());
}

/**
 * The calendar an entry names, to group entries by: its id, or `''` for an entry naming none, as
 * one whose `entity` is not a string does. Such entries share one group, and are told apart by
 * what they hold, never by the identity of an object a copy of the configuration replaces.
 *
 * @param entry - The entry as stored
 * @returns The id, or `''`
 */
function calendarOf(entry: string | Types.EntityConfig): string {
  const id: unknown = entityIdOf(entry);
  return typeof id === 'string' ? id : '';
}

/**
 * Keys for an entry list a configuration from outside the editor changed, as YAML edited
 * elsewhere or in another tab changes it. Each key follows its entry by calendar, wherever the
 * list moved it, so a page or a form left open for an entry stays with that entry, and an entry
 * of a calendar the list no longer holds takes its key with it. A calendar the list did not hold
 * takes new keys.
 *
 * A calendar with one entry before and one after keeps its key whatever the change did to the
 * entry: that is an edit of it. Inside a calendar with more, the change says nothing of which entry
 * went where, so an entry is known only by what it holds: one unchanged in its place among the
 * calendar's entries keeps that place's key, then one unchanged elsewhere keeps the key of the
 * entry it equals. An entry the change edited cannot be told from one it replaced, so it takes a
 * new key and the one it may have had retires, closing its page: a late edit from that page then
 * writes nothing, rather than onto another entry of the calendar.
 *
 * @param before - The list as it was
 * @param keys - A key per entry of `before`
 * @param after - The list as it is now
 * @param mint - Makes a new key
 * @returns A key per entry of `after`, in order
 */
export function followEntryKeys(
  before: ReadonlyArray<string | Types.EntityConfig>,
  keys: ReadonlyArray<number>,
  after: ReadonlyArray<string | Types.EntityConfig>,
  mint: () => number,
): number[] {
  const byCalendar = (list: ReadonlyArray<string | Types.EntityConfig>, length: number) => {
    const groups = new Map<string, number[]>();
    list.slice(0, length).forEach((entry, at) => {
      const id = calendarOf(entry);
      groups.set(id, [...(groups.get(id) ?? []), at]);
    });
    return groups;
  };
  // A block naming its calendar alone is the bare id written another way.
  const held = (entry: string | Types.EntityConfig): unknown =>
    typeof entry === 'string' ? { entity: entry } : entry;
  const was = byCalendar(before, keys.length);
  const found: Array<number | undefined> = [];
  for (const [id, places] of byCalendar(after, after.length)) {
    const old = was.get(id) ?? [];
    const free = new Set(old.keys());
    const take = (at: number, rank: number) => {
      found[at] = keys[old[rank]];
      free.delete(rank);
    };
    const same = (at: number, rank: number) => deepEqual(held(after[at]), held(before[old[rank]]));
    places.forEach((at, rank) => {
      if (free.has(rank) && same(at, rank)) take(at, rank);
    });
    for (const at of places) {
      const rank = found[at] === undefined ? [...free].find((each) => same(at, each)) : undefined;
      if (rank !== undefined) take(at, rank);
    }
    if (old.length === 1 && places.length === 1 && free.has(0)) take(places[0], 0);
  }
  return after.map((_, at) => found[at] ?? mint());
}
