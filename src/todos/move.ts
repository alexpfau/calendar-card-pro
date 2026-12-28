/**
 * Moving a to-do to another list (spec §12): a copy added to the target, then the original deleted
 * from the source, as one operation of the coordinator (`ops.ts`) from the press of Save to its
 * last step. Home Assistant gives an added item no uid and no correlation token, and `remove_item`
 * removes the first item whose uid **or** title matches, so this reduces the risk of deleting the
 * wrong item, or deleting without a copy; it cannot remove it (spec §12.5).
 *
 * The ten steps of spec §12.3, every wait bounded:
 *
 * 1. reserve the source item, and note it as it is: the item the draft was made from, since nothing
 *    has waited yet; or end with nothing sent;
 * 2. claim the target, and once the claim is held, end with nothing sent while any add to the
 *    target is unresolved, whatever its title, timed out or not;
 * 3. freeze the payload from the draft and the target's current feature bits;
 * 4. run every gate again for both lists, and end with nothing sent where the source item is no
 *    longer as step 1 noted it;
 * 5. take the target's baseline (its sequence and uids) immediately before sending;
 * 6. send `add_item`;
 * 7. confirm the copy: the result succeeded, and a snapshot after the baseline, received after the
 *    send in either order, holds exactly one new item equal to the payload; two ever, and nothing
 *    is deleted;
 * 8. check again before deleting: every gate, a fresh `todo/item/list` and the subscription's
 *    snapshot agreeing on the source as step 1 noted it, and the copy still there, alone,
 *    unchanged and reserved;
 * 9. send `remove_item` with the one uid;
 * 10. confirm the removal.
 *
 * Nothing is retried, and a confirmed copy is never deleted again: two copies are the safe end.
 * Reservations and the claim end with the operation, whatever its outcome. Move is a function of
 * a source, an item and a target, so any surface can start one: the popover's List row today, a
 * drop onto a list later.
 *
 * Against another writer at the same moment (spec §12.5): a change to the source seen in any
 * snapshot before the delete stops it, even once undone; the source and the copy are held from
 * every connection to the Home Assistant, not only this one; a copy confirmed where nothing was
 * deleted is remembered by the connection, so moving the item there again uses it rather than
 * adding a second; and a
 * removal is not reported done while the source holds the item again. What stays open needs Home
 * Assistant itself: an added item's uid, a delete by uid alone, or a move of its own.
 */

import { type Due, placeholderInstant } from './due';
import type { ListModel, Model, RowModel } from './model';
import {
  type AddOperation,
  CLAIM_TIMEOUT,
  CONFIRM_TIMEOUT,
  type Operation,
  type Reason,
  SEND_TIMEOUT,
  type TodoOps,
} from './ops';
import type { TodoItem } from './store';
import type { TodoStrings } from './strings';
import { fill } from './text';
import { FEATURE, addData, deleteWrite, sameDue } from './writes';
import { Zone } from './zone';
import type { Hass } from '../config/types';

/** How long a move waits for a confirming snapshot of its copy after the add's result. */
export const COPY_TIMEOUT = 15_000;
/** How long a move waits for the fresh read of its source before it deletes nothing. */
export const READ_TIMEOUT = 15_000;

/** Integrations whose to-dos repeat, where removing one may end its series (spec §12.5). */
export const REPEATING_PLATFORMS: readonly string[] = ['todoist', 'habitica'];

/** What the copy carries: the draft as Save found it, edits included (spec §12.2). */
export interface MoveDraft {
  readonly summary: string;
  readonly due: Due;
  readonly description: string | null;
}

/** The payload frozen after the claim (spec §12.3 step 3), and what sending it needs. */
export interface MovePayload extends MoveDraft {
  /** `add_item`'s data beside `item`. */
  readonly data: Readonly<Record<string, unknown>>;
  /** The target's feature bits it needs: 1, and each field's. */
  readonly bits: number;
  /** A restored placeholder must match to the second before the source can be removed. */
  readonly exactDue?: boolean;
}

/** What of a payload an item is compared with. */
type Sent = Pick<MovePayload, 'summary' | 'due' | 'description' | 'exactDue'>;

/** How a move ended, or that it is running (spec §12.4). */
export type MoveOutcome =
  | 'moving'
  | 'moved'
  | 'notStarted'
  | 'notConfirmed'
  | 'targetConflict'
  | 'sourceChanged'
  | 'sourceMissing'
  | 'notDeleted'
  | 'removeNotConfirmed';

/** The step a move is at. */
export type MoveStep =
  'reserving' | 'claiming' | 'adding' | 'confirming' | 'checking' | 'removing' | 'done';

/** A move to start. */
export interface MoveRequest {
  /** The coordinator of the connection both lists are on. */
  readonly ops: TodoOps;
  /** The source list. */
  readonly source: string;
  /** The item, by uid. */
  readonly uid: string;
  /** The target list. */
  readonly target: string;
  /** What the copy carries. */
  readonly draft: MoveDraft;
  /**
   * The draft's notes read again as the payload is frozen, in place of its `description`: the move
   * may wait long for its claim, and whom the to-do is given to is read by whom the viewer sees then
   * (backlog item 953).
   */
  readonly describe?: () => string | null;
  /** One `todo/item/list` of a list, independent of the subscription (`TodoConsumer.readFresh`). */
  readonly readFresh: (listId: string) => Promise<readonly TodoItem[]>;
  /**
   * The starting card's own gates for both lists, read again before every send: the connection it
   * started on, both lists configured on it and its opener, the lock allowing an edit **and** a
   * delete, not edited, not in preview.
   */
  readonly gate: () => Reason | null;
  /** Told each time the move moves on. */
  readonly onChange?: (move: MoveOperation) => void;
}

/** A move under way, or ended. */
export interface MoveOperation {
  readonly source: string;
  readonly uid: string;
  readonly target: string;
  readonly outcome: MoveOutcome;
  readonly step: MoveStep;
  /** Why it ended where it did: a gate's reason, or what the evidence lacked. */
  readonly reason?: Reason;
  /** Home Assistant's message, where it refused the add or the delete. */
  readonly error?: string;
  /** The copy's uid, once a snapshot confirmed it. */
  readonly copy?: string;
  /** Resolves once the move has ended. */
  readonly settled: Promise<MoveOperation>;
}

//-----------------------------------------------------------------------------
// THE PAYLOAD AND ITS MATCH
//-----------------------------------------------------------------------------

/**
 * The original time of a placeholder, restored only when the target requires a time.
 *
 * @param due - The source due
 * @param mask - The target's feature bits
 * @returns The original datetime when the target needs it
 */
export function placeholderTime(
  due: Due,
  mask: number,
): Extract<Due, { kind: 'datetime' }> | undefined {
  if ((mask & (FEATURE.date | FEATURE.datetime)) !== FEATURE.datetime) return undefined;
  const at = placeholderInstant(due);
  return at === undefined ? undefined : { kind: 'datetime', at };
}

/**
 * The payload a target keeps of a draft (spec §12.2, §12.3 step 3): a timed due becomes its local
 * date on a list that keeps dates but no times; a list requiring time accepts a placeholder's
 * original instant but not a plain date. A list keeping neither drops the due, and one without
 * notes drops them.
 *
 * @param draft - The draft
 * @param mask - The target's feature bits now
 * @returns The payload, or null where the target cannot take it
 */
export function freezePayload(draft: MoveDraft, mask: number): MovePayload | null {
  const summary = draft.summary.trim();
  if (!summary) return null;
  const has = (bit: number) => (mask & bit) === bit;
  const restored = placeholderTime(draft.due, mask);
  let due: Due = { kind: 'none' };
  if (restored) due = restored;
  else if (draft.due.kind === 'date') {
    if (has(FEATURE.date)) due = draft.due;
    else if (has(FEATURE.datetime)) return null;
  } else if (draft.due.kind === 'datetime') {
    if (has(FEATURE.datetime)) due = draft.due;
    else if (has(FEATURE.date)) {
      const at = new Date(draft.due.at);
      due = { kind: 'date', y: Zone.year(at), m: Zone.month(at) + 1, d: Zone.date(at) };
    }
  }
  const description = has(FEATURE.notes) && draft.description ? draft.description : null;
  const { data, bits } = addData(due, description);
  return { summary, due, description, data, bits, ...(restored && { exactDue: true }) };
}

/**
 * Text as a copy's title compares with the payload's: trimmed and Unicode-normalized, case kept.
 *
 * @param text - The text
 * @returns It, normalized
 */
const normal = (text: string) => text.trim().normalize('NFC');

/**
 * Whether an item's due equals the payload's: the same civil date, or the same minute for
 * ordinary times. A restored placeholder must keep its exact instant.
 *
 * @param a - The item's due
 * @param b - The payload's
 * @param exact - Whether to compare the original instant exactly
 * @returns Whether they are equal
 */
function sameDueAsSent(a: Due, b: Due, exact = false): boolean {
  if (b.kind === 'datetime') {
    const at = a.kind === 'datetime' ? a.at : placeholderInstant(a);
    return (
      at !== undefined &&
      (exact ? at === b.at : Math.floor(at / 60_000) === Math.floor(b.at / 60_000))
    );
  }
  return sameDue(a, b);
}

/**
 * Whether an item is the copy a payload describes, exactly (spec §12.3 step 7): open, its title
 * equal after trimming and normalization, its due and its notes equal.
 *
 * @param item - The item
 * @param payload - The payload
 * @returns Whether it is
 */
export function matchesPayload(item: TodoItem, payload: Sent): boolean {
  return (
    item.state === 'open' &&
    !item.noStatus &&
    normal(item.summary) === normal(payload.summary) &&
    sameDueAsSent(item.due, payload.due, payload.exactDue) &&
    item.description === (payload.description || null)
  );
}

/**
 * An add's match for the coordinator, which may keep it past what sent it: it holds the payload and
 * nothing of a move, its card or its session.
 *
 * @param payload - The payload
 * @returns Whether an item is the add's
 */
export function matcherFor(payload: Sent): (item: TodoItem) => boolean {
  return (item) => matchesPayload(item, payload);
}

/**
 * Whether an item says what it said when the move noted it, at its start (spec §12.3 steps 4
 * and 8).
 *
 * @param a - The item then
 * @param b - The item now
 * @returns Whether it is unchanged
 */
function unchanged(a: TodoItem, b: TodoItem): boolean {
  return (
    a.summary === b.summary &&
    a.state === b.state &&
    a.noStatus === b.noStatus &&
    a.description === b.description &&
    sameDue(a.due, b.due) &&
    placeholderInstant(a.due) === placeholderInstant(b.due)
  );
}

//-----------------------------------------------------------------------------
// WHERE IT IS OFFERED
//-----------------------------------------------------------------------------

/** What the popover's List row offers for an item (spec §12.1). */
export type MoveOffer =
  | { readonly kind: 'move'; readonly targets: readonly ListModel[] }
  | { readonly kind: 'reopen' }
  | { readonly kind: 'none' };

/**
 * The lists a to-do can move to (spec §12.1): every other list in the model that is available,
 * writable and can create, in configuration order. The popover hands it the lists the filter shows
 * (backlog item 670).
 *
 * @param model - The card's model
 * @param sourceId - The item's list
 * @returns The lists
 */
export function moveTargets(model: Model, sourceId: string): ListModel[] {
  return model.lists.filter(
    (list) =>
      list.id !== sourceId &&
      list.available &&
      list.writable &&
      (list.mask & FEATURE.create) === FEATURE.create,
  );
}

/**
 * What a row's List row offers (spec §12.1): the move control where every condition holds;
 * "Reopen it to move it" for a completed item that would otherwise qualify; nothing otherwise, a
 * null status included (spec decision 26). Offered whatever the integration, an unknown one too.
 *
 * @param model - The card's model
 * @param row - The item's row
 * @param lock - The opener's effective lock
 * @param state - Whether an operation holds the item, and whether the card is edited or a preview
 * @returns The offer
 */
export function moveOffer(
  model: Model,
  row: RowModel,
  lock: { readonly allow_edit: boolean; readonly allow_delete: boolean },
  state: { readonly busy: boolean; readonly inert: boolean },
): MoveOffer {
  const list = model.lists.find((each) => each.id === row.listId);
  const uid = row.item.uid;
  if (!list || !uid || !row.item.identity || row.item.noStatus) return { kind: 'none' };
  if (!list.writable || (list.mask & FEATURE.delete) !== FEATURE.delete) return { kind: 'none' };
  if (!lock.allow_edit || !lock.allow_delete || state.busy || state.inert) return { kind: 'none' };
  if (list.rows.some((each) => each.item.summary === uid)) return { kind: 'none' };
  const targets = moveTargets(model, list.id);
  if (!targets.length) return { kind: 'none' };
  if (row.done || row.item.state === 'completed') return { kind: 'reopen' };
  return { kind: 'move', targets };
}

/**
 * Whether a list's integration repeats its to-dos, which draws "may stop repeating it" before
 * Save (spec §12.5). A list whose integration the registry doesn't give draws no line.
 *
 * @param hass - Home Assistant
 * @param listId - The list
 * @returns Whether it does
 */
export function repeats(hass: Hass | undefined, listId: string): boolean {
  return REPEATING_PLATFORMS.includes(hass?.entities?.[listId]?.platform ?? '');
}

/**
 * What a move's outcome says (spec §12.4), naming only what the card knows.
 *
 * @param outcome - The outcome
 * @param strings - The to-do strings
 * @param names - The lists' names
 * @returns The line, or empty while it runs
 */
export function moveText(
  outcome: MoveOutcome,
  strings: TodoStrings,
  names: { readonly source: string; readonly target: string },
): string {
  const values = { source: names.source, target: names.target, list: names.target };
  switch (outcome) {
    case 'moving':
      return strings.moving;
    case 'moved':
      return fill(strings.movedToList, values);
    case 'notStarted':
      return strings.moveNotStarted;
    case 'notConfirmed':
      return fill(strings.moveNotConfirmed, values);
    case 'targetConflict':
      return fill(strings.moveTargetConflict, values);
    case 'sourceChanged':
      return fill(strings.moveSourceChanged, values);
    case 'sourceMissing':
      return fill(strings.moveSourceMissing, values);
    case 'notDeleted':
      return fill(strings.moveNotDeleted, values);
    case 'removeNotConfirmed':
      return fill(strings.removeNotConfirmed, values);
  }
}

//-----------------------------------------------------------------------------
// THE SEQUENCE
//-----------------------------------------------------------------------------

/** How a promise a move waited for settled (`Move.within`). */
type Settled<T> = { readonly value: T } | { readonly error: unknown };

/** A write's outcomes that end it. */
const FINAL: ReadonlySet<string> = new Set([
  'confirmed',
  'rejected',
  'unknown',
  'unconfirmed',
  'busy',
  'blocked',
  'canceled',
]);

/** How a move ends with its copy confirmed and the source item perhaps still there. */
const LEFT_COPY: ReadonlySet<MoveOutcome> = new Set([
  'notDeleted',
  'sourceChanged',
  'removeNotConfirmed',
]);

/** A move under way. */
class Move implements MoveOperation {
  outcome: MoveOutcome = 'moving';
  step: MoveStep = 'reserving';
  reason?: Reason;
  error?: string;
  copy?: string;
  readonly settled: Promise<MoveOperation>;
  private resolve!: (move: MoveOperation) => void;
  /** The hold every reservation of this move is taken under. */
  private readonly owner = {};
  private readonly releases: Array<() => void> = [];
  private readonly waiters = new Set<() => void>();
  /** Why the connection or a list's lease can no longer back this move. */
  private broken?: Reason;
  /** The connection or the target's lease moved: no later snapshot can confirm the copy. */
  private targetBroken = false;
  /** Whether the add was sent. */
  private sent = false;
  /** The copy candidate this move holds, once it holds one. */
  private held?: string;
  /** The add went out: from here a snapshot of the target can be evidence. */
  private armed = false;
  private payload?: MovePayload;
  /** The target's baseline, taken immediately before the send. */
  private base?: {
    readonly seq: number;
    readonly lease: number;
    readonly uids: ReadonlySet<string>;
    readonly unnamed: number;
  };
  /** Every uid a snapshot after the send showed as a copy: two, and nothing is deleted. */
  private readonly matched = new Set<string>();
  /** A matching item without an identity of its own appeared after the send. */
  private unnamed = false;
  /** The one copy the latest snapshot after the send showed, if it showed exactly one. */
  private candidate?: string;
  /** The source item as the move noted it at its start. */
  private noted?: TodoItem;
  /**
   * A snapshot of the source showed the item other than as noted, or not exactly once, or an item
   * titled with its uid. Sticky, so a change undone before the next look still stops the delete:
   * another writer is at the item. Read only before the delete, which itself changes the source.
   */
  private stirred = false;

  constructor(private readonly request: MoveRequest) {
    this.settled = new Promise((resolve) => (this.resolve = resolve));
  }

  get source(): string {
    return this.request.source;
  }

  get uid(): string {
    return this.request.uid;
  }

  get target(): string {
    return this.request.target;
  }

  /** Runs the move to its end, then lets every reservation go before saying how it ended. */
  async start(): Promise<void> {
    const { ops, source, uid, target } = this.request;
    const stop = ops.watch({
      snapshot: (listId, items, seq, lease) => {
        if (listId === source) this.seeSource(items);
        if (listId === target) this.seeTarget(items, seq, lease);
        this.wake();
      },
      ended: (listId, reason) => {
        if (listId === undefined || listId === source || listId === target) {
          this.broken ??= reason;
          if (listId !== source) this.targetBroken = true;
          this.wake();
        }
      },
    });
    let end: { outcome: MoveOutcome; reason?: Reason; error?: string };
    try {
      end = await this.run();
    } catch (error) {
      end = {
        outcome: this.copy ? 'notDeleted' : this.sent ? 'notConfirmed' : 'notStarted',
        reason: String(error),
      };
    } finally {
      stop();
      for (const release of this.releases.splice(0)) release();
      this.waiters.clear();
    }
    // A copy left beside the item is used by the next move of it there; once the item has gone
    // from the source, there is nothing left to move.
    if (this.copy && !this.ambiguous && LEFT_COPY.has(end.outcome)) {
      ops.rememberCopy(source, uid, target, this.copy);
    } else if (end.outcome === 'moved' || end.outcome === 'sourceMissing') {
      ops.forgetCopy(source, uid);
    }
    this.outcome = end.outcome;
    this.reason = end.reason;
    this.error = end.error;
    this.step = 'done';
    this.resolve(this);
    this.request.onChange?.(this);
  }

  /**
   * Moves the step on, and tells the starter.
   *
   * @param step - The step
   */
  private at(step: MoveStep): void {
    this.step = step;
    this.request.onChange?.(this);
  }

  /** Wakes every wait, to look again. */
  private wake(): void {
    for (const waiter of [...this.waiters]) waiter();
  }

  /**
   * Waits until a check answers, looking again whenever anything the move follows moves, at most
   * a bounded time.
   *
   * @param check - What to look at: undefined while there is nothing to answer yet
   * @param ms - The bound
   * @returns The answer, or undefined at the bound
   */
  private wait<T>(check: () => T | undefined, ms: number): Promise<T | undefined> {
    return new Promise((resolve) => {
      const first = check();
      if (first !== undefined) {
        resolve(first);
        return;
      }
      const look = () => {
        const answer = check();
        if (answer === undefined) return;
        clearTimeout(timer);
        this.waiters.delete(look);
        resolve(answer);
      };
      const timer = setTimeout(() => {
        this.waiters.delete(look);
        resolve(undefined);
      }, ms);
      this.waiters.add(look);
    });
  }

  /**
   * Waits for a promise, at most a bounded time, or until the move's backing breaks.
   *
   * @param promise - The promise
   * @param ms - The bound
   * @returns How it settled, or undefined at the bound or once broken
   */
  private async within<T>(promise: Promise<T>, ms: number): Promise<Settled<T> | undefined> {
    let settled: Settled<T> | undefined;
    promise.then(
      (value) => {
        settled = { value };
        this.wake();
      },
      (error: unknown) => {
        settled = { error };
        this.wake();
      },
    );
    const answer = await this.wait(() => settled ?? (this.broken ? null : undefined), ms);
    return answer ?? undefined;
  }

  /**
   * Looks at a snapshot of the target after the send (spec §12.3 step 7): its new items equal to
   * the payload. Every such uid is remembered, so a second one, ever, means nothing is deleted;
   * one alone is the candidate, and is reserved for this move at once.
   *
   * @param items - The snapshot
   * @param seq - Its sequence
   * @param lease - Its lease
   */
  private seeTarget(items: readonly TodoItem[], seq: number, lease: number): void {
    const base = this.base;
    const payload = this.payload;
    if (!this.armed || this.targetBroken || !base || !payload) return;
    if (seq <= base.seq || lease !== base.lease) return;
    const matching = items.filter(
      (item) => !(item.uid !== null && base.uids.has(item.uid)) && matchesPayload(item, payload),
    );
    const named = matching.filter((item) => item.identity);
    for (const item of named) this.matched.add(item.uid as string);
    // A new uid that appears twice is a copy nothing can tell apart; an item with no uid is set
    // against the ones the baseline already held.
    const repeated = matching.some((item) => item.uid !== null && !item.identity);
    const anonymous = matching.filter((item) => item.uid === null).length;
    if (repeated || anonymous > base.unnamed) this.unnamed = true;
    this.candidate = named.length === 1 && !this.ambiguous ? (named[0].uid as string) : undefined;
    if (this.candidate && this.held === undefined) {
      this.held = this.candidate;
      this.releases.push(
        this.request.ops.reserve(this.target, [this.candidate], this.owner, true).release,
      );
    }
  }

  /**
   * Looks at a snapshot of the source (spec §12.5): any that shows the item other than as the move
   * noted it, or not exactly once, or an item titled with its uid, stops the delete for good.
   *
   * @param items - The snapshot
   */
  private seeSource(items: readonly TodoItem[]): void {
    const { uid } = this.request;
    const noted = this.noted;
    if (!noted) return;
    const same = items.filter((item) => item.uid === uid);
    if (
      same.length !== 1 ||
      !unchanged(noted, same[0]) ||
      items.some((item) => item.summary === uid)
    ) {
      this.stirred = true;
    }
  }

  /**
   * The source item as its latest snapshot holds it, where its status is known to be open: a null
   * status cannot move (spec §12.1).
   *
   * @returns The item, or undefined
   */
  private open(): TodoItem | undefined {
    const { ops, source, uid } = this.request;
    const item = ops.list(source)?.items.find((each) => each.uid === uid);
    return item?.identity && item.state === 'open' && !item.noStatus ? item : undefined;
  }

  /**
   * Step 8's evidence, short of the fresh read's arrival (spec §12.3): every gate, both reads of
   * the source agreeing with what the move noted at its start, and the copy still there, alone,
   * unchanged and held by this move. Run once after the read, and again by the delete's own gate
   * right before it is sent.
   *
   * @param epoch - The generation the move began in
   * @param leases - The leases the add went under
   * @param before - The source item as the move noted it at its start
   * @param read - The fresh read's items
   * @returns How the move ends where the evidence fails, or null
   */
  private evidence(
    epoch: number,
    leases: { readonly source: number; readonly target: number },
    before: TodoItem,
    read: readonly TodoItem[],
  ): { outcome: MoveOutcome; reason: Reason } | null {
    const { ops, uid, source, target } = this.request;
    const gates = this.listGates(epoch, leases);
    if (gates) return { outcome: 'notDeleted', reason: gates };
    const latest = ops.list(source)?.items ?? [];
    const inRead = read.filter((item) => item.uid === uid);
    const inLatest = latest.filter((item) => item.uid === uid);
    if (!inRead.length && !inLatest.length) return { outcome: 'sourceMissing', reason: 'missing' };
    if (
      this.stirred ||
      inRead.length !== 1 ||
      inLatest.length !== 1 ||
      !unchanged(before, inRead[0]) ||
      !unchanged(before, inLatest[0]) ||
      read.some((item) => item.summary === uid) ||
      latest.some((item) => item.summary === uid)
    ) {
      return { outcome: 'sourceChanged', reason: 'changed' };
    }
    const copy = this.copy;
    const there = (ops.list(target)?.items ?? []).filter((item) => item.uid === copy);
    if (
      !copy ||
      !this.payload ||
      this.targetBroken ||
      this.ambiguous ||
      this.candidate !== copy ||
      there.length !== 1 ||
      !there[0].identity ||
      !matchesPayload(there[0], this.payload) ||
      !ops.heldBy(target, copy, this.owner)
    ) {
      return { outcome: 'targetConflict', reason: 'changed' };
    }
    return null;
  }

  /** Whether the evidence names more than one copy. */
  private get ambiguous(): boolean {
    return this.matched.size > 1 || this.unnamed;
  }

  /**
   * Takes up the copy an earlier move of the item confirmed in this target and left, its delete
   * refused or unconfirmed (spec §12.5), where the target holds it still, exactly once and equal to
   * the payload: held for this move, and the target's later snapshots evidence as after a send, so
   * a second item equal to it still stops the delete. One that changed or went is forgotten, and a
   * copy added as ever.
   *
   * @param payload - The payload
   * @returns Whether it was taken up, or why the move ends with nothing sent
   */
  private reuse(payload: MovePayload): boolean | Reason {
    const { ops, source, uid, target } = this.request;
    const kept = ops.rememberedCopy(source, uid, target);
    if (kept === undefined) return false;
    const list = ops.list(target);
    // Never against a target as it stood before a reconnect, which may lack a deletion meanwhile:
    // a copy is never added to one either. The copy stays remembered for a later move.
    if (list?.behind) return 'lease';
    const there = list?.items.filter((item) => item.uid === kept) ?? [];
    if (!list || there.length !== 1 || !there[0].identity || !matchesPayload(there[0], payload)) {
      ops.forgetCopy(source, uid, target);
      return false;
    }
    const hold = ops.reserve(target, [kept], this.owner, true);
    this.releases.push(hold.release);
    if (hold.held.length !== 1) return 'busy';
    this.base = {
      seq: list.seq,
      lease: list.lease,
      uids: new Set(
        list.items.flatMap((item) => (item.uid === null || item.uid === kept ? [] : [item.uid])),
      ),
      unnamed: list.items.filter((item) => item.uid === null && matchesPayload(item, payload))
        .length,
    };
    this.armed = true;
    this.matched.add(kept);
    this.candidate = this.held = this.copy = kept;
    return true;
  }

  /**
   * The gates both lists share before the add and before the delete (spec §3.4, §12.3 steps 4 and
   * 8), short of the source item's own: the same connection generation, neither list's lease
   * moved, the source item still held by this move alone, both lists open to writes with the bits
   * each needs, and the card's own gates.
   *
   * @param epoch - The generation the move began in
   * @param leases - The leases the add went under, once it did
   * @returns Why the move may not go on, or null
   */
  private listGates(
    epoch: number,
    leases?: { readonly source: number; readonly target: number },
  ): Reason | null {
    const { ops, source, uid, target, gate } = this.request;
    if (this.broken) return this.broken;
    if (ops.generation !== epoch) return 'connection';
    if (
      leases &&
      (ops.list(source)?.lease !== leases.source || ops.list(target)?.lease !== leases.target)
    ) {
      return 'lease';
    }
    if (!ops.heldBy(source, uid, this.owner)) return 'busy';
    return (
      ops.listGate(source, FEATURE.delete, gate) ??
      ops.listGate(target, this.payload?.bits ?? FEATURE.create, gate)
    );
  }

  /**
   * The ten steps.
   *
   * @returns How it ended
   */
  private async run(): Promise<{ outcome: MoveOutcome; reason?: Reason; error?: string }> {
    const { ops, source, uid, target, gate } = this.request;
    const epoch = ops.generation;
    const notStarted = (reason: Reason, error?: string) => ({
      outcome: 'notStarted' as const,
      reason,
      error,
    });

    // 1. The source item, reserved and noted before any wait: what the draft was made from. Held
    // from every connection to this Home Assistant, so no two moves of it can each add a copy.
    if (!uid || source === target) return notStarted('missing');
    const hold = ops.reserve(source, [uid], this.owner, true);
    this.releases.push(hold.release);
    if (hold.held.length !== 1) return notStarted('busy');
    const early = this.listGates(epoch) ?? ops.itemGate(source, uid, FEATURE.delete, gate);
    if (early) return notStarted(early);
    const before = this.open();
    if (!before) return notStarted('status');
    this.noted = before;

    // 2. The target, claimed; then any add to it still unresolved ends the move, once.
    this.at('claiming');
    const claim = ops.claim(target);
    this.releases.push(() => claim.release());
    const won = await this.within(claim.granted, CLAIM_TIMEOUT + 1_000);
    if (!won || !('value' in won) || !won.value) return notStarted(this.broken ?? 'claim');
    if (ops.unresolved(target) > 0) return notStarted('unresolved');
    // Told now, so nothing it does runs between the baseline and the send.
    this.at('adding');

    // 3. The payload, frozen from the draft and the target's bits now.
    const { draft, describe } = this.request;
    const payload = freezePayload(
      describe ? { ...draft, description: describe() } : draft,
      ops.mask(target),
    );
    if (!payload) return notStarted('unsupported');
    this.payload = payload;

    // 4. Every gate, after every wait, and the source item still as the draft was made from: an
    // edit made elsewhere while the claim waited would be lost to a copy of the draft, and one
    // undone meanwhile says another writer is at it.
    const blocked = this.listGates(epoch) ?? ops.itemGate(source, uid, FEATURE.delete, gate);
    if (blocked) return notStarted(blocked);
    const now = this.open();
    if (!now) return notStarted('status');
    if (!unchanged(before, now) || this.stirred) return notStarted('changed');
    const leases = { source: ops.list(source)!.lease, target: ops.list(target)!.lease };

    // A copy an earlier move of the item left in this target, its delete refused or unconfirmed
    // (spec §12.5): used again rather than added twice, where the target still holds it.
    const reused = this.reuse(payload);
    if (typeof reused === 'string') return notStarted(reused);
    if (!reused) {
      // 5. The target's baseline, immediately before the send.
      const list = ops.list(target)!;
      this.base = {
        seq: list.seq,
        lease: list.lease,
        uids: new Set(list.items.flatMap((item) => (item.uid === null ? [] : [item.uid]))),
        unnamed: list.items.filter((item) => item.uid === null && matchesPayload(item, payload))
          .length,
      };

      // 6. The copy.
      const add: AddOperation = ops.add({
        listId: target,
        title: payload.summary,
        data: payload.data,
        bits: payload.bits,
        gate,
        claim,
        matches: matcherFor(payload),
        onChange: () => this.wake(),
      });
      if (add.outcome === 'blocked') return notStarted(add.reason ?? 'blocked');
      this.sent = true;
      this.armed = true;

      // 7. Its confirmation: the result, then exactly one new item equal to the payload.
      this.at('confirming');
      const answered = await this.wait(
        () => (add.outcome === 'sending' ? undefined : add.outcome),
        SEND_TIMEOUT + 1_000,
      );
      if (answered === 'rejected') {
        return notStarted(add.code ?? 'rejected', add.reason);
      }
      if (answered !== 'acknowledged' && answered !== 'confirmed' && answered !== 'unconfirmed') {
        return { outcome: 'notConfirmed', reason: add.reason ?? 'unknown' };
      }
      const seen = await this.wait(
        () =>
          this.targetBroken
            ? 'broken'
            : this.ambiguous
              ? 'ambiguous'
              : this.candidate
                ? 'copy'
                : undefined,
        COPY_TIMEOUT,
      );
      if (seen !== 'copy' || !this.candidate) {
        return { outcome: 'notConfirmed', reason: seen ?? 'timeout' };
      }
      const copy = this.candidate;
      if (!ops.heldBy(target, copy, this.owner)) {
        return { outcome: 'targetConflict', reason: 'busy' };
      }
      this.copy = copy;
    }
    claim.release();

    // 8. Everything again, right before deleting: the gates, two agreeing reads of the source and
    // the copy, alone and unchanged.
    this.at('checking');
    const notDeleted = (reason: Reason, error?: string) => ({
      outcome: 'notDeleted' as const,
      reason,
      error,
    });
    const first = this.listGates(epoch, leases);
    if (first) return notDeleted(first);
    const read = await this.within(this.request.readFresh(source), READ_TIMEOUT);
    if (!read || !('value' in read)) return notDeleted(this.broken ?? 'read');
    const failed = this.evidence(epoch, leases, before, read.value);
    if (failed) return failed;

    // 9. The one uid, removed. Nothing is told between the evidence and the send, and the delete's
    // own gate, run right before it goes, asks for the same evidence again.
    this.step = 'removing';
    const removal: Operation = ops.start({
      ...deleteWrite(
        source,
        uid,
        () => gate() ?? this.evidence(epoch, leases, before, read.value)?.reason ?? null,
        this.owner,
      ),
      onChange: () => this.wake(),
    });
    if (removal.outcome === 'busy' || removal.outcome === 'blocked') {
      return notDeleted(removal.reason ?? removal.outcome);
    }
    this.request.onChange?.(this);

    // 10. Its confirmation: the result, and a snapshot without the uid. Waited out whatever else
    // moves, so the item stays held while the removal may still land; its own timers bound it.
    await this.wait(
      () => (FINAL.has(removal.outcome) ? true : undefined),
      SEND_TIMEOUT + CONFIRM_TIMEOUT + 1_000,
    );
    const done = removal;
    switch (done.outcome) {
      case 'confirmed':
        // Shown gone, then back by the result: removed and restored, or another item of its title
        // removed in its place (spec §12.5).
        if (ops.list(source)?.items.some((item) => item.uid === uid)) {
          return { outcome: 'removeNotConfirmed', reason: 'restored' };
        }
        return { outcome: 'moved' };
      case 'rejected':
        return notDeleted(done.code ?? 'rejected', done.reason);
      case 'blocked':
      case 'canceled':
      case 'busy':
        return notDeleted(done.reason ?? done.outcome);
      default:
        return { outcome: 'removeNotConfirmed', reason: done.reason ?? done.outcome };
    }
  }
}

/**
 * Starts a move (spec §12.3). It runs on whatever happens to the surface that started it: closing
 * the popover does not abort it, and nothing it does is retried.
 *
 * @param request - The move
 * @returns The move, under way
 */
export function startMove(request: MoveRequest): MoveOperation {
  const move = new Move(request);
  void move.start();
  return move;
}
