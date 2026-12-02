/**
 * The writes the to-do surfaces send beyond a check-off (spec §3.4, §3.7): a rename, a due set,
 * changed or cleared through the one key Home Assistant takes for it, notes, a delete, a reorder,
 * an add's fields, and Remove Completed Items, which removes a list's completed items one at a time.
 *
 * Every write patches only what changed and goes through the coordinator (`ops.ts`), which
 * reserves the item, runs the gates again right before sending and decides the outcome.
 */

import type { Due } from './due';
import type { Operation, Reason, TodoOps, WriteRequest } from './ops';
import type { TodoItem } from './store';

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
  /** New notes, or null to clear them. */
  readonly description?: string | null;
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
  const offset = -date.getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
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
 * @returns The write
 */
export function editWrite(
  listId: string,
  uid: string,
  change: Change,
  mask: number,
  gate?: () => Reason | null,
): WriteRequest {
  let data: Record<string, unknown> = {};
  let bits = FEATURE.update;
  if (change.summary !== undefined) data.rename = change.summary;
  if (change.due !== undefined) {
    const due = dueData(change.due, mask);
    data = { ...data, ...due.data };
    bits |= due.bits;
  }
  if (change.description !== undefined) {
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
    confirms: (items) => {
      const item = items.find((each) => each.uid === uid);
      return (
        !!item &&
        (change.summary === undefined || item.summary === change.summary) &&
        (change.due === undefined || sameDue(item.due, change.due)) &&
        (change.description === undefined || item.description === (change.description || null))
      );
    },
  };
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
