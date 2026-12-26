/**
 * The writes the to-do surfaces send beyond a check-off (spec §3.4, §3.7): a rename, a due set,
 * changed or cleared through the one key Home Assistant takes for it, notes, a delete, a reorder,
 * an add's fields, and Remove Completed Items, which removes a list's completed items one at a time.
 *
 * Every write patches only what changed and goes through the coordinator (`ops.ts`), which
 * reserves the item, runs the gates again right before sending and decides the outcome.
 */

import type { Due } from './due';
import {
  type NotesLine,
  type Priority,
  assigneesOf,
  composeNotes,
  parseNotes,
  priorityOf,
  sameAssigneeOrder,
  sameAssignees,
  sameBody,
  sameNotes,
  storedBody,
  withAssignees,
  withPriority,
} from './notes-line';
import type { Operation, Reason, TodoOps, WriteRequest } from './ops';
import type { TodoItem } from './store';
import { Zone } from './zone';

/** The feature bits a list reports (`supported_features`). */
export const FEATURE = {
  create: 1,
  delete: 2,
  update: 4,
  move: 8,
  date: 16,
  datetime: 32,
  notes: 64,
} as const;

/** What changes in an edit; absent members stay as they are. */
export interface Change {
  /** A new title, trimmed and not empty. */
  readonly summary?: string;
  /** A new due, or none to clear it. */
  readonly due?: Due;
  /** New notes, or null to clear them, written as they are: a card that reads no notes line. */
  readonly description?: string | null;
  /**
   * The parts of the notes it changes, on a card that reads the notes line (backlog item 817): in
   * place of `description`, never beside it.
   */
  readonly notes?: NotesChange;
}

/**
 * What an edit changes in a to-do's notes where the card reads its notes line: its notes as shown,
 * its assignees, its priority, each from what the edit opened on to what it sends. The notes are
 * built again from the latest snapshot right before they go, so a part another device changed
 * meanwhile and this edit left alone is kept; where a part this edit changes moved underneath it,
 * the edit stops (`changed`).
 */
export interface NotesChange {
  readonly body?: { readonly from: string | null; readonly to: string | null };
  readonly assignees?: { readonly from: readonly string[]; readonly to: readonly string[] };
  readonly priority?: { readonly from: Priority | undefined; readonly to: Priority | undefined };
}

/**
 * A to-do's notes with a change laid over the latest snapshot of them: what an edit sends. Stops
 * where a part it changes moved since it opened (`changed`), where a newer version's line holds
 * the assignees and priority (`newer`), and where the notes would outgrow what the list keeps
 * (`too_long`), rather than having the integration cut them short.
 *
 * @param description - The notes as the latest snapshot holds them
 * @param change - What changes
 * @param limit - The most characters the list keeps, where known
 * @returns The notes to send, null for none, or why not
 */
export function composeChange(
  description: string | null,
  change: NotesChange,
  limit?: number,
): { readonly description: string | null } | Reason {
  const read = parseNotes(description);
  const { body, line, newer } = read;
  if (newer && (change.assignees || change.priority)) return 'newer';
  const moved = <T>(now: T, { from, to }: { from: T; to: T }, same: (a: T, b: T) => boolean) =>
    !same(now, from) && !same(now, to);
  if (change.body && moved(body, change.body, sameBody)) return 'changed';
  if (change.assignees && moved(assigneesOf(line), change.assignees, sameAssignees)) {
    return 'changed';
  }
  if (change.priority && moved(priorityOf(line), change.priority, (a, b) => a === b)) {
    return 'changed';
  }
  const next = lineWith(line, {
    ...(change.assignees && { assignees: change.assignees.to }),
    ...(change.priority && { priority: change.priority.to ?? null }),
  });
  const written = composeNotes(storedBody(read, change.body?.to), next);
  if (limit !== undefined && written !== null && [...written].length > limit) return 'too_long';
  return { description: written };
}

/**
 * Whether notes show a change done: each part it changes reads as it sent it, whatever else the
 * integration did to spaces at the ends.
 *
 * @param description - The notes as a snapshot holds them
 * @param change - What changed
 * @returns Whether they do
 */
export function showsChange(description: string | null, change: NotesChange): boolean {
  const { body, line } = parseNotes(description);
  return (
    (!change.body || sameBody(body, parseNotes(change.body.to).body)) &&
    (!change.assignees || sameAssigneeOrder(assigneesOf(line), change.assignees.to)) &&
    (!change.priority || priorityOf(line) === change.priority.to)
  );
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * A local time with its offset, as Home Assistant reads a `due_datetime`.
 *
 * @param at - Epoch milliseconds
 * @returns `YYYY-MM-DDTHH:MM:SS+HH:MM`
 */
export function localIso(at: number): string {
  const date = new Date(at);
  const offset = -Zone.offset(date);
  const sign = offset < 0 ? '-' : '+';
  return (
    `${Zone.year(date)}-${pad(Zone.month(date) + 1)}-${pad(Zone.date(date))}` +
    `T${pad(Zone.hours(date))}:${pad(Zone.minutes(date))}:${pad(Zone.seconds(date))}` +
    `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`
  );
}

/**
 * A due as service data: one key, never both, not even one of them null. A date goes as
 * `due_date`, a date with a time as `due_datetime`; clearing uses `due_date: null` where the list
 * keeps dates and `due_datetime: null` where it keeps only times (spec §3.4, S28).
 *
 * @param due - The due
 * @param mask - The list's feature bits
 * @returns The data and the bits it needs
 */
export function dueData(due: Due, mask: number): { data: Record<string, unknown>; bits: number } {
  if (due.kind === 'date') {
    return { data: { due_date: `${due.y}-${pad(due.m)}-${pad(due.d)}` }, bits: FEATURE.date };
  }
  if (due.kind === 'datetime') {
    return { data: { due_datetime: localIso(due.at) }, bits: FEATURE.datetime };
  }
  return mask & FEATURE.date
    ? { data: { due_date: null }, bits: FEATURE.date }
    : { data: { due_datetime: null }, bits: FEATURE.datetime };
}

/**
 * Whether two dues are the same.
 *
 * @param a - A due
 * @param b - Another
 * @returns Whether they are equal
 */
export function sameDue(a: Due, b: Due): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * An edit as a write: an `update_item` with only what changed, which a snapshot confirms once the
 * item shows every changed value.
 *
 * @param listId - The list
 * @param uid - The item
 * @param change - What changes
 * @param mask - The list's feature bits
 * @param gate - The starting card's own gates
 * @param limit - The most characters the list keeps in notes, where known (`notesLimit`)
 * @returns The write
 */
export function editWrite(
  listId: string,
  uid: string,
  change: Change,
  mask: number,
  gate?: () => Reason | null,
  limit?: number,
): WriteRequest {
  let data: Record<string, unknown> = {};
  let bits = FEATURE.update;
  if (change.summary !== undefined) data.rename = change.summary;
  if (change.due !== undefined) {
    const due = dueData(change.due, mask);
    data = { ...data, ...due.data };
    bits |= due.bits;
  }
  const notes = change.notes;
  /** The notes its last gate built, which a snapshot must show whole, the line's other parts too. */
  let sent: { readonly description: string | null } | undefined;
  if (notes) bits |= FEATURE.notes;
  else if (change.description !== undefined) {
    data.description = change.description;
    bits |= FEATURE.notes;
  }
  return {
    listId,
    uid,
    service: 'update_item',
    data,
    bits,
    gate,
    // Built from the latest snapshot at each gate, the last right before it goes.
    ...(notes && {
      compose: (items: readonly TodoItem[]) => {
        const item = items.find((each) => each.uid === uid);
        if (!item) return 'missing';
        const built = composeChange(item.description, notes, limit);
        if (typeof built !== 'string') sent = built;
        return built;
      },
    }),
    confirms: (items) => {
      const item = items.find((each) => each.uid === uid);
      return (
        !!item &&
        (change.summary === undefined || item.summary === change.summary) &&
        (change.due === undefined || sameDue(item.due, change.due)) &&
        (notes
          ? sent
            ? sameNotes(item.description, sent.description)
            : showsChange(item.description, notes)
          : change.description === undefined || item.description === (change.description || null))
      );
    },
  };
}

/**
 * Assigns a to-do, or takes its assignees off (backlog item 817): an edit of its notes line alone.
 *
 * @param listId - The list
 * @param uid - The item
 * @param from - Its assignees as the control showed them
 * @param to - Its assignees now, in order; none to unassign it
 * @param mask - The list's feature bits
 * @param gate - The starting card's own gates
 * @param limit - The most characters the list keeps in notes, where known
 * @returns The write
 */
export function assignWrite(
  listId: string,
  uid: string,
  from: readonly string[],
  to: readonly string[],
  mask: number,
  gate?: () => Reason | null,
  limit?: number,
): WriteRequest {
  return editWrite(listId, uid, { notes: { assignees: { from, to } } }, mask, gate, limit);
}

/**
 * Sets a to-do's priority, or clears it (backlog item 817): an edit of its notes line alone.
 *
 * @param listId - The list
 * @param uid - The item
 * @param from - Its priority as the control showed it
 * @param to - Its priority now; undefined for none
 * @param mask - The list's feature bits
 * @param gate - The starting card's own gates
 * @param limit - The most characters the list keeps in notes, where known
 * @returns The write
 */
export function priorityWrite(
  listId: string,
  uid: string,
  from: Priority | undefined,
  to: Priority | undefined,
  mask: number,
  gate?: () => Reason | null,
  limit?: number,
): WriteRequest {
  return editWrite(listId, uid, { notes: { priority: { from, to } } }, mask, gate, limit);
}

/**
 * An edit's change in the form its card writes: new notes go as the notes shown, from those the
 * edit opened on, so the notes line is kept (backlog item 817, DESIGN A3). Every card reads the
 * line, so every edit, inline or in the details, keeps it.
 *
 * @param change - The change, its notes as shown
 * @param opened - The notes as shown when the edit opened
 * @returns The change to send
 */
export function editedNotes(change: Change, opened: string | null): Change {
  if (change.description === undefined) return change;
  const { description, ...rest } = change;
  return { ...rest, notes: { body: { from: opened, to: description } } };
}

/** What a write changes of a to-do's notes: its notes shown, its assignees, its priority. */
export interface NotesEdit {
  /** The notes shown, as drafted; undefined keeps them. */
  readonly body?: string | null;
  /** The assignees to give it, replacing its own; undefined keeps them. */
  readonly assignees?: readonly string[];
  /** The priority to give it; null takes it off, undefined keeps it. */
  readonly priority?: Priority | null;
}

/**
 * A line with an edit's assignees and priority laid over it: only the keys the edit names change,
 * every other key, and every token the card does not know, kept.
 *
 * @param line - The line, or null for none
 * @param edit - What changes
 * @returns The line
 */
function lineWith(line: NotesLine | null, edit: NotesEdit): NotesLine | null {
  let next = line;
  if (edit.assignees) next = withAssignees(next, edit.assignees);
  if (edit.priority !== undefined) next = withPriority(next, edit.priority ?? undefined);
  return next;
}

/**
 * The notes a move or an add sends, under the one contract for the notes line (DESIGN A3): the
 * to-do's notes as stored where nothing of them changes, line and all, written back as it was; an
 * edit changes only the parts it names. A list that keeps no notes is sent none: the details, and
 * a drop that opens them, say so first ({@link losesLine}).
 *
 * @param stored - The to-do's notes as stored, line and all; null for a new to-do
 * @param edit - What changes
 * @param keepsNotes - Whether the list it goes to keeps notes
 * @returns The notes to send; null for none
 */
export function notesToSend(
  stored: string | null,
  edit: NotesEdit = {},
  keepsNotes = true,
): string | null {
  if (!keepsNotes) return null;
  if (edit.body === undefined && !edit.assignees && edit.priority === undefined) {
    return stored || null;
  }
  const read = parseNotes(stored);
  return composeNotes(storedBody(read, edit.body), lineWith(read.line, edit));
}

/**
 * {@link notesToSend} for notes drafted in full: a to-do's notes to add or move with, the line
 * the to-do holds, or the one a new to-do is given (backlog item 817).
 *
 * @param notes - The notes shown, as drafted
 * @param stored - The to-do's notes as stored, whose line goes with it; null for a new to-do
 * @param set - Assignees and priority to give it, over its own; a null priority takes it off
 * @returns The notes to send; null for none
 */
export function notesWith(
  notes: string | null,
  stored: string | null,
  set: { readonly assignees?: readonly string[]; readonly priority?: Priority | null } = {},
): string | null {
  return notesToSend(stored, { ...set, body: notes });
}

/**
 * Whether moving a to-do to a list loses who it is assigned to, or its priority: its line says
 * either, and the list keeps no notes (DESIGN A3), which the move says before it goes.
 *
 * @param stored - The to-do's notes as stored
 * @param keepsNotes - Whether the list it goes to keeps notes
 * @returns Whether it does
 */
export function losesLine(stored: string | null, keepsNotes: boolean): boolean {
  if (keepsNotes) return false;
  const { line } = parseNotes(stored);
  return assigneesOf(line).length > 0 || priorityOf(line) !== undefined;
}

/**
 * Whether a to-do's notes hold a line of the notes line's shape that counts for nothing, so the
 * card shows nothing of it: a move to a list that keeps no notes loses it all the same, which it
 * says as it does of notes shown (backlog item 953).
 *
 * @param stored - The to-do's notes as stored
 * @returns Whether they do
 */
export function holdsUnshown(stored: string | null): boolean {
  return parseNotes(stored).stored !== undefined;
}

/**
 * A delete as a write: one `remove_item` with one uid, never several (spec §3.4).
 *
 * @param listId - The list
 * @param uid - The item
 * @param gate - The starting card's own gates
 * @param owner - The run whose hold it passes
 * @returns The write
 */
export function deleteWrite(
  listId: string,
  uid: string,
  gate?: () => Reason | null,
  owner?: object,
): WriteRequest {
  return {
    listId,
    uid,
    service: 'remove_item',
    bits: FEATURE.delete,
    gate,
    owner,
    confirms: (items) => !items.some((item) => item.uid === uid),
  };
}

/**
 * A reorder (backlog item 460): `todo/item/move`, placing the item right after `previous`, or
 * first where there is none. Gated on bit 8 and on `previous` standing once in the list as it is
 * when the write goes, and confirmed by a snapshot that shows the item right there.
 *
 * @param listId - The list
 * @param uid - The item
 * @param previous - The uid it follows, or null for first
 * @param items - The list's latest items, read at each gate
 * @param gate - The starting card's own gates
 * @returns The write
 */
export function reorderWrite(
  listId: string,
  uid: string,
  previous: string | null,
  items: () => readonly TodoItem[],
  gate: () => Reason | null,
): WriteRequest {
  return {
    listId,
    uid,
    service: 'move_item',
    data: previous === null ? {} : { previous_uid: previous },
    bits: FEATURE.move,
    gate: () =>
      previous !== null && items().filter((item) => item.uid === previous).length !== 1
        ? 'missing'
        : gate(),
    confirms: (now) => {
      const at = now.findIndex((item) => item.uid === uid);
      return previous === null ? at === 0 : at > 0 && now[at - 1].uid === previous;
    },
  };
}

/**
 * An add's fields as service data, beside its title: its due, through one key, and its notes.
 *
 * @param due - Its due
 * @param description - Its notes
 * @returns The data and the bits it needs, 1 included
 */
export function addData(
  due: Due,
  description: string | null,
): { data: Record<string, unknown>; bits: number } {
  let data: Record<string, unknown> = {};
  let bits: number = FEATURE.create;
  if (due.kind !== 'none') {
    const fields = dueData(due, 0);
    data = fields.data;
    bits |= fields.bits;
  }
  if (description) {
    data.description = description;
    bits |= FEATURE.notes;
  }
  return { data, bits };
}

/** How a Remove Completed Items run stands. */
export interface ClearProgress {
  /** Removals a later snapshot has shown. */
  readonly done: number;
  /** The items it set out to remove. */
  readonly total: number;
  readonly running: boolean;
  /** Items Home Assistant refused, with its message. */
  readonly failed: ReadonlyArray<{ readonly uid: string; readonly reason?: Reason }>;
  /** Items a check before their call kept back. */
  readonly skipped: readonly string[];
  /** Items Home Assistant took that no snapshot showed gone in time (spec §3.7 step 5). */
  readonly unconfirmed: readonly string[];
  /** The item whose call got no answer, which stopped the run. */
  readonly unknown?: string;
}

/**
 * Removes a list's completed items, one call at a time (spec §3.7). The candidates were frozen when
 * the confirmation opened; on confirm they are intersected with the latest snapshot, so an item no
 * longer completed, gone, ambiguous or reserved by another write is left out, and nothing completed
 * since is ever added. The rest are held at once, so no other write can start on one, and each is
 * checked again right before its own call. A refusal is recorded and the run goes on; no answer
 * within the coordinator's wait, or a dropped connection, stops it.
 *
 * @param ops - The list's coordinator
 * @param items - The list's latest items, read at each step
 * @param listId - The list
 * @param candidates - The uids shown when the confirmation opened
 * @param gate - The starting card's own gates
 * @param progress - Told as the run moves on
 * @returns How it ended
 */
export async function clearCompleted(
  ops: TodoOps,
  items: () => readonly TodoItem[],
  listId: string,
  candidates: readonly string[],
  gate: () => Reason | null,
  progress: (state: ClearProgress) => void,
): Promise<ClearProgress> {
  const completedOnce = (uid: string) => {
    const matches = items().filter((item) => item.uid === uid);
    return matches.length === 1 && matches[0].state === 'completed' && matches[0].identity;
  };
  const owner = {};
  const eligible = candidates.filter((uid) => completedOnce(uid) && !ops.busy(listId, uid));
  const hold = ops.reserve(listId, eligible, owner);
  const removed = new Set<string>();
  let state: ClearProgress = {
    done: 0,
    total: hold.held.length,
    running: true,
    failed: [],
    skipped: [],
    unconfirmed: [],
  };
  const tell = (next: Partial<ClearProgress>) => {
    state = { ...state, ...next };
    progress(state);
  };
  tell({});
  try {
    for (const uid of hold.held) {
      if (!completedOnce(uid)) {
        tell({ skipped: [...state.skipped, uid] });
        continue;
      }
      const op = await new Promise<Operation>((resolve) => {
        const answered = (write: Operation) =>
          write.outcome !== 'waiting' && write.outcome !== 'sending';
        const write = ops.start({
          ...deleteWrite(listId, uid, gate, owner),
          onChange: (each) => {
            if (each.outcome === 'confirmed' && !removed.has(uid)) {
              removed.add(uid);
              tell({ done: removed.size });
            }
            // After the run moved on, or ended: its item stays in the group, not shown removed.
            if (each.outcome === 'unconfirmed') tell({ unconfirmed: [...state.unconfirmed, uid] });
            if (answered(each)) resolve(each);
          },
        });
        if (answered(write)) resolve(write);
      });
      if (op.outcome === 'unknown') {
        tell({ unknown: uid });
        break;
      }
      if (op.outcome === 'rejected')
        tell({ failed: [...state.failed, { uid, reason: op.reason }] });
      else if (op.outcome === 'blocked' || op.outcome === 'busy') {
        tell({ skipped: [...state.skipped, uid] });
      }
    }
  } finally {
    hold.release();
    tell({ running: false });
  }
  return state;
}
