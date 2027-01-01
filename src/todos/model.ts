/**
 * One card's view of its lists (spec §3.2, §3.6, §7.4): each list with its name, color, feature
 * bits, lock and status, each item as a row with its due flags, and the destinations the To-dos
 * view draws from them. Derived on every render from the shared store, so two cards ordering the
 * same lists differently never disagree; pure, apart from reading the store.
 *
 * A row shows what a check-off in progress will make it (R1-01): a completion held, sending or
 * acknowledged is done at once, in its counts too, and a cancel or failure restores it.
 */

import { NO_ROSTER, assigns } from './assignees';
import { boardFloor } from './board-plan';
import type { Intent } from './checkoff';
import { linkedColor, listColors, ringColor } from './colors';
import { type ResolvedTodos, listLabel } from './config';
import { type DueState, dueState } from './due';
import { intlLocales } from './intl-locales';
import type { TodoListLabel, TodoRoster } from './kit';
import { type Priority, assigneesOf, parseNotes, priorityOf } from './notes-line';
import type { TodoConsumer, TodoItem, TodoListStatus } from './store';
import { canWrite } from './version';
import { FEATURE } from './writes';
import { Zone } from './zone';
import type { Hass, ResolvedTodoList, TodoSortOrder } from '../config/types';

/** One list as a card reads it. */
export interface ListModel {
  readonly id: string;
  readonly name: string;
  /** Its color, as CSS: its dot's, its name's, its lane's. */
  readonly color: string;
  /** The color its rings draw in: its color, mixed toward the text where a ring needs it to hold
   * 3:1 (`colors.ts` › `ringColor`). */
  readonly ring: string;
  /** Its label members, drawn by the kit (`TodoKit.label`); absent for a list with no label. */
  readonly label?: TodoListLabel;
  /** The entity whose icon its label's `home-assistant` reads: itself, or its linked calendar. */
  readonly labelFrom?: string;
  /**
   * The scale its to-dos' text is drawn at on calendar days: its linked calendar's `text_scale`, so
   * they match the events around them, else 1 (backlog item 680).
   */
  readonly scale: number;
  /** Its place among the card's lists. */
  readonly order: number;
  readonly status: TodoListStatus;
  /** Whether it failed and is being asked for again, and how often it failed (`TodoList`). */
  readonly retrying?: boolean;
  readonly failures?: number;
  /** Whether Home Assistant reports it available; an unavailable list counts nowhere. */
  readonly available: boolean;
  /** Its feature bits. */
  readonly mask: number;
  /** Whether it can be written at all: available, Home Assistant 2024.1 or later, a transport. */
  readonly writable: boolean;
  /** What the mask and the lock allow (spec §3.9, §14). */
  readonly can: {
    readonly add: boolean;
    readonly check: boolean;
    readonly edit: boolean;
    readonly delete: boolean;
  };
  /** Whether it keeps dates, times and notes (bits 16 or 32, 32, 64). */
  readonly keeps: { readonly date: boolean; readonly time: boolean; readonly notes: boolean };
  /** Whether it can hold a due, or holds one: what offers Today and Scheduled (spec §7.4). */
  readonly dated: boolean;
  /** Every item as a row, in provider order. */
  readonly rows: readonly RowModel[];
  /** Open rows, and those overdue. */
  readonly openCount: number;
  readonly overdueCount: number;
  /** Whether its first snapshot has arrived: before that it is loading, never empty. */
  readonly fresh: boolean;
  /**
   * Whether its to-dos are assigned here: the card assigns and the list keeps notes (backlog item
   * 817). Absent only on a model built by hand.
   */
  readonly assigns?: boolean;
  /**
   * Whether its to-dos take a priority here: `todos.priority`, else on wherever the card assigns,
   * on a list that keeps notes.
   */
  readonly prioritizes?: boolean;
}

/**
 * What a card reads off a to-do's notes line (`notes-line.ts`, backlog item 817). Every card reads
 * and hides the line, whether or not it assigns or takes a priority, and every write keeps it.
 */
export interface RowMeta {
  /** The notes without any line of its shape, as the card shows them; null where nothing is left. */
  readonly notes: string | null;
  /**
   * Who it is assigned to, as the line stores them, whether or not its list takes assignees here:
   * an assignment made on another card is kept, and drawn only where `ListModel.assigns` says.
   */
  readonly assignees: readonly string[];
  /** Its priority, where the line names one. */
  readonly priority?: Priority;
  /** A newer version's line stands in its notes: neither is written here. */
  readonly newer: boolean;
}

/** One item as rows draw it. */
export interface RowModel {
  /** Tagged, so a real uid such as "#0" never meets a place's key. */
  readonly key: string;
  readonly listId: string;
  readonly item: TodoItem;
  /** Completed, with any check-off in progress laid over the snapshot. */
  readonly done: boolean;
  /** Its due flags, from {@link done}. */
  readonly due: DueState;
  readonly intent?: Intent;
  /** Whether its checkbox can write: an identity, a writable list with bit 4. */
  readonly checkable: boolean;
  /**
   * Whether it stands in for a to-do a drop is moving here, drawn where it will land until the
   * move ends (backlog item 606): busy, and nothing in it can be pressed.
   */
  readonly moving?: boolean;
  /**
   * Whether it stands for the to-do an open add form is adding (`Session.previewed`), drawn on Grid
   * as it will be once added: no control, and nothing assistive technology reads.
   */
  readonly adding?: boolean;
  /** Its notes line, read; absent only on a row built by hand, whose notes are drawn as stored. */
  readonly meta?: RowMeta;
}

/** Everything a card's to-do surfaces draw. */
export interface Model {
  readonly lists: readonly ListModel[];
  readonly now: number;
  /**
   * How the card reads its to-dos' notes line (backlog item 817): whether it assigns, whether it
   * takes priorities, and whom it can assign. Every card reads the line; absent only on a model
   * built by hand.
   */
  readonly notesLine?: {
    readonly assigning: boolean;
    readonly priority: boolean;
    readonly roster: TodoRoster;
    /**
     * Whether the details offer Assigned To: the card assigns and has two or more profiles, so
     * there is someone else to give a to-do to (DESIGN §3). A to-do already assigned still shows
     * its assignee on a card with one.
     */
    readonly offersAssignees?: boolean;
  };
}

/** What {@link buildModel} reads. */
export interface ModelInput {
  /** The lists, normalized, in the order written. */
  readonly lists: readonly ResolvedTodoList[];
  readonly todos: ResolvedTodos;
  readonly consumer: TodoConsumer;
  readonly hass: Hass | undefined;
  readonly now: number;
  /** The colors the card's calendars draw in, which the palette keeps clear of. */
  readonly calendarColors: readonly string[];
  /** Whether the browser has color-mix(); a palette color is written unmixed where it has not. */
  readonly mixes?: boolean;
  /** Each calendar's color in Home Assistant's registry, resolved for CSS. */
  readonly registry?: ReadonlyMap<string, string>;
  /** Whom the card can assign to-dos to; no one where it does not say. */
  readonly roster?: TodoRoster;
}

/**
 * A to-do's notes as the card shows them: without the notes line, or an older one beside it.
 *
 * @param row - The row
 * @returns Its notes; null for none
 */
export function notesOf(row: RowModel): string | null {
  return row.meta ? row.meta.notes : row.item.description;
}

/**
 * What a card reads off a to-do's notes.
 *
 * @param description - Its notes as stored
 * @returns The notes line, read
 */
export function metaOf(description: string | null): RowMeta {
  const { body, line, newer } = parseNotes(description);
  const priority = priorityOf(line);
  return {
    notes: body,
    assignees: assigneesOf(line),
    ...(priority !== undefined && { priority }),
    newer,
  };
}

/**
 * The model, from the store's snapshots and the card's configuration.
 *
 * @param input - What it is built from
 * @returns The model
 */
export function buildModel(input: ModelInput): Model {
  const { consumer, hass, now, todos } = input;
  // What each list draws in of its own, its profile's color included, which the palette keeps
  // clear of; a list with neither takes the next palette color.
  const own = input.lists.map(
    (list) => list.color ?? linkedColor(list.look ?? list.linked, input.registry),
  );
  const colors = listColors(own, input.calendarColors, input.mixes);
  const writes = canWrite(hass);
  const roster = input.roster ?? NO_ROSTER;
  const keepsNotes = (id: string) =>
    (Number(hass?.states?.[id]?.attributes?.supported_features) & FEATURE.notes) !== 0;
  // Assigning is on by itself wherever the card has someone else to give a to-do to and a list
  // that keeps notes; `todos.assignees: false` turns it off (DESIGN §3). Every profile is an
  // assignee, and every list that keeps notes hands its to-dos out (`TodoRoster.takesAssignees`).
  const assigning = assigns(
    todos,
    roster,
    input.lists.map((list) => ({ id: list.entity, notes: keepsNotes(list.entity) })),
  );
  // Priority follows assigning unless the card sets it.
  const prioritizing = todos.priority ?? assigning;
  const lists = input.lists.map((config, order): ListModel => {
    const id = config.entity;
    const state = hass?.states?.[id];
    const list = consumer.list(id);
    const available = !!state && state.state !== 'unavailable' && state.state !== 'unknown';
    const mask = Number(state?.attributes?.supported_features) || 0;
    const writable = available && writes;
    const has = (bit: number) => (mask & bit) === bit;
    const name =
      config.name ??
      (typeof state?.attributes?.friendly_name === 'string' && state.attributes.friendly_name
        ? state.attributes.friendly_name
        : id);
    const items = list?.items ?? [];
    const rows = items.map((stored): RowModel => {
      const due = stored.uid ? consumer.ops?.dueShown(id, stored.uid) : undefined;
      const item = due ? { ...stored, due } : stored;
      const intent = item.uid ? consumer.checkoffs?.of(id, item.uid) : undefined;
      const showsTarget =
        intent &&
        (intent.state === 'held' || intent.state === 'sending' || intent.state === 'acknowledged');
      const done = showsTarget ? intent.target === 'completed' : item.state === 'completed';
      return {
        key: item.identity ? `uid\n${id}\n${item.uid}` : `ord\n${id}\n${item.providerIndex}`,
        listId: id,
        item,
        done,
        due: dueState(item.due, !done, now),
        intent,
        checkable: item.identity && writable && has(FEATURE.update),
        meta: metaOf(item.description),
      };
    });
    const open = rows.filter((row) => !row.done);
    const color = identityColor(config, own[order] ?? colors[order], input.registry);
    return {
      id,
      name,
      color,
      ring: ringColor(color, input.mixes),
      label: listLabel(config)?.label,
      labelFrom: listLabel(config)?.from,
      scale: config.look?.text_scale ?? config.text_scale ?? config.linked?.text_scale ?? 1,
      order,
      status: list?.status ?? 'loading',
      ...(list?.retrying && { retrying: true }),
      ...(list?.failures && { failures: list.failures }),
      available,
      mask,
      writable,
      can: {
        add: writable && has(FEATURE.create),
        check: writable && has(FEATURE.update),
        edit: writable && has(FEATURE.update) && todos.allow_edit,
        delete: writable && has(FEATURE.delete) && todos.allow_delete,
      },
      keeps: {
        date: has(FEATURE.date) || has(FEATURE.datetime),
        time: has(FEATURE.datetime),
        notes: has(FEATURE.notes),
      },
      dated:
        has(FEATURE.date) ||
        has(FEATURE.datetime) ||
        items.some((item) => item.due.kind !== 'none'),
      rows,
      openCount: available ? open.length : 0,
      overdueCount: available ? open.filter((row) => row.due.overdue).length : 0,
      fresh: list?.fresh ?? false,
      assigns: assigning && has(FEATURE.notes) && roster.takesAssignees(id),
      prioritizes: prioritizing && has(FEATURE.notes),
    };
  });
  return {
    lists,
    now,
    notesLine: {
      assigning,
      priority: prioritizing,
      roster,
      offersAssignees: assigning && roster.people.length >= 2,
    },
  };
}

//-----------------------------------------------------------------------------
// ORDER
//-----------------------------------------------------------------------------

/** A due's place in time: its day, date-only before timed, then its time. */
function dueRank(row: RowModel): readonly [number, number, number] {
  const due = row.item.due;
  if (due.kind === 'date') return [Date.UTC(due.y, due.m - 1, due.d), 0, 0];
  if (due.kind === 'datetime') {
    const at = new Date(due.at);
    return [Date.UTC(Zone.year(at), Zone.month(at), Zone.date(at)), 1, due.at];
  }
  return [Infinity, 0, 0];
}

/**
 * Rows by due: overdue first, oldest first; on a day, date-only before timed, then by time; then
 * undated in the list's own order. Ties keep provider order.
 *
 * @param a - A row
 * @param b - Another
 * @returns Their order
 */
export function byDue(a: RowModel, b: RowModel): number {
  return compareDue(a, a.due, b, b.due);
}

/**
 * {@link byDue}, reading each row's due flags from those given.
 *
 * @param a - A row
 * @param aDue - Its due flags
 * @param b - Another
 * @param bDue - Its due flags
 * @returns Their order
 */
function compareDue(a: RowModel, aDue: DueState, b: RowModel, bDue: DueState): number {
  const [x, y] = [dueRank(a), dueRank(b)];
  const late = Number(bDue.overdue) - Number(aDue.overdue);
  return (
    late || x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.item.providerIndex - b.item.providerIndex
  );
}

/**
 * {@link byDue} for rows among which some are kept: a kept row by its due flags as they were
 * when pressed, so checking it off moves nothing (spec §7.7).
 *
 * @param kept - Rows kept in place
 * @returns The comparator
 */
const byDueKept =
  (kept: Kept) =>
  (a: RowModel, b: RowModel): number =>
    compareDue(a, kept.get(a.key)?.due ?? a.due, b, kept.get(b.key)?.due ?? b.due);

//-----------------------------------------------------------------------------
// DESTINATIONS
//-----------------------------------------------------------------------------

/** Where the To-dos view's pane is: a destination of the rail, or one list. */
export type Destination =
  | 'today'
  | 'scheduled'
  | 'all'
  | 'completed'
  | `list:${string}`
  /** A profile's overview, the board of its lists (backlog item 821). */
  | `profile:${string}`;

/**
 * A row a press in the pane keeps in its place until it folds (spec §7.7): a row checked among
 * open ones stays there, a row reopened among completed ones stays there, each in the order it had
 * when pressed, though the press changes what that order reads.
 */
export interface KeptRow {
  /** Which rows it stays among: open ones after a check, completed ones after a reopen. */
  readonly side: 'open' | 'done';
  /** Its due flags when pressed, which place it among open rows. */
  readonly due?: DueState;
  /** Its completion time when pressed, which places it among completed rows. */
  readonly completedAt?: number;
}

/** Rows kept in place, by key. */
export type Kept = ReadonlyMap<string, KeptRow>;

/** No row kept. */
export const NONE_KEPT: Kept = new Map();

/**
 * Whether a row belongs with the open ones: open and not kept among completed ones, or kept here.
 *
 * @param row - The row
 * @param kept - The rows kept
 * @returns Whether it does
 */
const showsOpen = (row: RowModel, kept: Kept) => {
  const side = kept.get(row.key)?.side;
  return side === 'open' || (!row.done && side !== 'done');
};

/**
 * Whether Today and Scheduled are offered: some list Home Assistant reports can hold a due or holds
 * one. Kept while a list loads, so they never come and go as snapshots arrive (spec §7.4), but not
 * for a list that will not load, which is never fresh; an unavailable list counts nowhere (§15.2).
 *
 * @param model - The model
 * @returns Whether they are
 */
export function offersDates(model: Model): boolean {
  return model.lists.some((list) => list.status === 'loading' || (list.available && list.dated));
}

/**
 * The lists every destination but a list's own draws from: available ones; an unavailable list
 * counts nowhere (spec §15.2).
 *
 * @param model - The model
 * @returns Its lists
 */
const counted = (model: Model) => model.lists.filter((list) => list.available);

/**
 * Today's rows (spec §7.4): open items overdue, oldest first, then those due today.
 *
 * @param model - The model
 * @param kept - Rows kept in place
 * @returns The two runs
 */
export function todayRows(model: Model, kept: Kept): { overdue: RowModel[]; today: RowModel[] } {
  const rows = counted(model)
    .flatMap((list) => list.rows)
    .filter((row) => showsOpen(row, kept))
    .sort(byDueKept(kept));
  const was = (row: RowModel) => (row.done ? dueState(row.item.due, true, model.now) : row.due);
  return {
    overdue: rows.filter((row) => was(row).overdue),
    today: rows.filter((row) => was(row).dueToday),
  };
}

/**
 * Every open dated row, by due, for Scheduled's groups.
 *
 * @param model - The model
 * @param kept - Rows kept in place
 * @returns The rows
 */
export function scheduledRows(model: Model, kept: Kept): RowModel[] {
  return counted(model)
    .flatMap((list) => list.rows)
    .filter((row) => showsOpen(row, kept) && row.item.due.kind !== 'none')
    .sort(byDueKept(kept));
}

/**
 * A list's open rows. The board and sidebar keep due-date order; the list page can also draw
 * provider order or sort titles in the card's language.
 *
 * @param list - The list
 * @param kept - Rows kept in place
 * @param order - How to order the rows
 * @param language - The language used for alphabetical order
 * @returns The rows
 */
export function openRows(
  list: ListModel,
  kept: Kept,
  order: TodoSortOrder = 'due_date',
  language = 'en',
): RowModel[] {
  const open = list.rows.filter((row) => showsOpen(row, kept));
  if (order === 'custom') return open;
  if (order === 'due_date') return open.sort(byDueKept(kept));
  const collator = new Intl.Collator(intlLocales(language), { numeric: true, sensitivity: 'base' });
  return open.sort((a, b) => {
    const left = a.item.summary.trim();
    const right = b.item.summary.trim();
    return Number(!left) - Number(!right) || collator.compare(left, right);
  });
}

/**
 * When a completed row was completed, where the provider says: a row reopened here keeps the
 * time it had when pressed, which its write clears.
 *
 * @param row - The row
 * @param kept - Rows kept in place
 * @returns Epoch milliseconds, or undefined
 */
export function completedAt(row: RowModel, kept: Kept): number | undefined {
  return kept.has(row.key) ? kept.get(row.key)!.completedAt : row.item.completedAt;
}

/**
 * A list's completed rows (spec §7.6): those with a known completion time first, newest first,
 * then the rest in provider order. A row checked elsewhere and kept there is left out, so nothing
 * shows twice; one reopened here and kept stays.
 *
 * @param list - The list
 * @param kept - Rows kept in place
 * @returns The rows
 */
export function completedRows(list: ListModel, kept: Kept): RowModel[] {
  const at = (row: RowModel) => completedAt(row, kept) ?? -Infinity;
  return list.rows
    .filter((row) => {
      const side = kept.get(row.key)?.side;
      return side === 'done' || (row.done && side !== 'open');
    })
    .sort((a, b) => at(b) - at(a) || a.item.providerIndex - b.item.providerIndex);
}

/**
 * A board card's rows: as many as its plan gives it (`board-plan.ts`), and how many "+N more"
 * counts. Unplanned, the default floor: up to five, six where that is all, else five and "+N more".
 *
 * @param rows - The list's open rows, in order
 * @param count - The rows it draws
 * @returns The rows drawn, and how many are not
 */
export function boardRows(
  rows: readonly RowModel[],
  count = boardFloor(rows.length),
): { rows: readonly RowModel[]; more: number } {
  if (rows.length <= count) return { rows, more: 0 };
  return { rows: rows.slice(0, count), more: rows.length - count };
}

/** The numbers the rail and the title menu show (spec §3.6). */
export interface RailCounts {
  /** Overdue and due today. */
  readonly today: number;
  readonly overdue: boolean;
  /** Overdue alone. */
  readonly overdueCount: number;
  /** Due today, and not overdue. */
  readonly dueToday: number;
  /** Every open dated to-do. */
  readonly scheduled: number;
  /** Every open to-do. */
  readonly all: number;
}

/**
 * The rail's counts, over every available list, the filter aside (spec §3.6, R2-5).
 *
 * @param model - The model
 * @returns The counts
 */
export function railCounts(model: Model): RailCounts {
  const open = counted(model)
    .flatMap((list) => list.rows)
    .filter((row) => !row.done);
  const overdueCount = open.filter((row) => row.due.overdue).length;
  const dueToday = open.filter((row) => row.due.dueToday).length;
  return {
    today: overdueCount + dueToday,
    overdue: overdueCount > 0,
    overdueCount,
    dueToday,
    scheduled: open.filter((row) => row.item.due.kind !== 'none').length,
    all: open.length,
  };
}

/** No list taken off the display. */
const NONE_VEILED: ReadonlySet<string> = new Set();

/**
 * The list + adds to from a destination (spec §7.10): that list on a list's own where it can add;
 * otherwise the first list in configuration order that can, preferring on Today and Scheduled one
 * that keeps dates. The To-dos view hands it the lists the filter shows (backlog item 670). A list
 * `hide_when_empty` takes off the display is chosen only where no list on show can add (#1365):
 * a list on show comes first, one keeping dates first among them on Today and Scheduled, and
 * where every list that can add is hidden empty, the first of them is chosen as before.
 *
 * @param model - The model
 * @param destination - The pane's destination
 * @param veiled - The lists `hide_when_empty` takes off the display now
 * @returns The list, or undefined where none can add
 */
export function defaultList(
  model: Model,
  destination: Destination,
  veiled: ReadonlySet<string> = NONE_VEILED,
): ListModel | undefined {
  const adds = model.lists.filter((list) => list.can.add);
  const shown = veiled.size ? adds.filter((list) => !veiled.has(list.id)) : adds;
  if (destination.startsWith('list:')) {
    return adds.find((list) => `list:${list.id}` === destination) ?? shown[0] ?? adds[0];
  }
  if (destination === 'today' || destination === 'scheduled') {
    return (
      shown.find((list) => list.keeps.date) ??
      shown[0] ??
      adds.find((list) => list.keeps.date) ??
      adds[0]
    );
  }
  return shown[0] ?? adds[0];
}

/**
 * Whether a list holds no open to-do in its loaded snapshot (#1365): Home Assistant sent it, the
 * list is available, and every item is completed in the snapshot and in what a check-off in
 * progress lays over it. A list loading, failed or unavailable is never empty, and neither is one
 * whose last open to-do a check-off is only holding or sending, which an undo or a failure brings
 * back: only Home Assistant's snapshot empties a list, and only its next one with an open to-do,
 * a first add's or another's, fills it again.
 *
 * @param list - The list
 * @returns Whether it is empty
 */
export function emptyOfOpen(list: ListModel): boolean {
  return (
    list.status === 'ready' &&
    list.available &&
    list.rows.every((row) => row.done && row.item.state === 'completed')
  );
}

/**
 * Whether every list has settled once: Today and Scheduled show a spinner until then.
 *
 * @param model - The model
 * @returns Whether they have
 */
export function settled(model: Model): boolean {
  return model.lists.every((list) => list.status !== 'loading');
}

/**
 * A list's color under an identity with a look: the identity's, else, while a template or a
 * registry color it follows has no value yet, the one the list takes without it.
 *
 * @param config - The list
 * @param color - Its color without the identity
 * @param registry - Each entity's color in Home Assistant's registry
 * @returns The color
 */
function identityColor(
  config: ResolvedTodoList,
  color: string,
  registry: ReadonlyMap<string, string> | undefined,
): string {
  return (config.look && linkedColor(config.look, registry)) ?? color;
}
