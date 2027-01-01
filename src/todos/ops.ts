/**
 * The write coordinator (spec §3.4): one per connection, in the shared store, owning every to-do
 * write from every card on the page, the overlay's included, apart from any UI session.
 *
 * Each write gets an operation id and a reservation on the item it touches, taken before any
 * wait. A competing write on a reserved item is rejected as busy, never queued. The gates run
 * when the write starts, again after its wait, and immediately before it is sent; a failed gate
 * sends nothing and says why. A sent write ends in one of four outcomes:
 *
 * - **acknowledged**: Home Assistant's result arrived, and the write awaits a snapshot;
 * - **confirmed**: the result succeeded **and** a snapshot received after the send, under the
 *   same lease, shows the expected values, in either order of arrival. A lease's first snapshot,
 *   and the first after the connection comes back, are baselines: they answer a request sent
 *   before the write, so the store never shows them here;
 * - **rejected**: the service returned an error;
 * - **unknown**: no result within {@link SEND_TIMEOUT}, or the connection dropped while waiting.
 *
 * An acknowledged write that no snapshot confirms within {@link CONFIRM_TIMEOUT} ends
 * `unconfirmed`, and the latest snapshot wins. Nothing is retried, an unknown outcome least of
 * all. A connection change, or a list's new lease, ends every reservation it touches: work still
 * waiting is canceled, a write in flight ends unknown, and an acknowledged one unconfirmed.
 *
 * A move claims its target list ({@link TodoOps.claim}, spec §3.4, §12.3): at most one claim per
 * list, won once no add to it is in flight, and while one is held or waiting every other add to
 * that list waits behind it, in send order, its gates run again when it goes. An add to a list no
 * claim names goes at once.
 *
 * The concrete writes (check-off, rename, due, notes, delete, add and its attribution, a move) are
 * built on this by the surfaces that offer them.
 */

import type { Due } from './due';
import type { TodoItem } from './store';
import { canWrite } from './version';
import type { Hass } from '../config/types';

/**
 * What the coordinator reads of the store and connection it belongs to. The connection's
 * generation is not among it: the store calls {@link TodoOps.invalidate} whenever it moves, which
 * ends every write begun before, so none can outlive the generation it began in.
 */
export interface OpsHost {
  /** The latest `hass` seen on this connection. */
  hass(): Hass | undefined;
  /** Whether the websocket is open. */
  online(): boolean;
  /**
   * A list's latest snapshot, its sequence, its lease, whether that lease has delivered one yet,
   * and whether the snapshot may predate a reconnect, its subscription not yet answered since,
   * if the store holds it.
   */
  list(listId: string):
    | {
        items: readonly TodoItem[];
        seq: number;
        lease: number;
        fresh: boolean;
        behind?: boolean;
      }
    | undefined;
  /** Has every card holding a list draw it again: what a write shows of it came or went. */
  changed?(listId: string): void;
}

/** Where a write stands. The last seven are final. */
export type Outcome =
  | 'waiting'
  | 'sending'
  | 'acknowledged'
  | 'confirmed'
  | 'rejected'
  | 'unknown'
  | 'unconfirmed'
  | 'busy'
  | 'blocked'
  | 'canceled';

/** Why a write was blocked, canceled or ended without a result. */
export type Reason =
  | 'connection'
  | 'offline'
  | 'lease'
  | 'unavailable'
  | 'version'
  | 'missing'
  | 'ambiguous'
  | 'unsupported'
  | 'timeout'
  | 'canceled'
  | 'busy'
  // A part of a to-do's notes an edit changes moved underneath it (backlog item 817).
  | 'changed'
  // A newer version's notes line holds the to-do's assignees and priority.
  | 'newer'
  // The notes would outgrow what the list's integration keeps.
  | 'too_long'
  | (string & {});

/**
 * A write to one item: an `update_item`, a one-uid `remove_item`, or a `move_item`, which is Home
 * Assistant's `todo/item/move` command rather than a service: it places the item right after
 * `data.previous_uid`, or first without one, matching both by uid alone.
 */
export interface WriteRequest {
  readonly listId: string;
  /** The item, by uid; the coordinator sends it as `item`, or as `uid` for a `move_item`. */
  readonly uid: string;
  readonly service: 'update_item' | 'remove_item' | 'move_item';
  /** The service data beside `item`: only what changed. */
  readonly data?: Readonly<Record<string, unknown>>;
  /**
   * More service data, built from the list's latest items at each gate, the last right before the
   * write goes: a to-do's notes laid over what another device changed meanwhile (backlog item
   * 817). A reason blocks the write.
   */
  readonly compose?: (items: readonly TodoItem[]) => Readonly<Record<string, unknown>> | Reason;
  /** The feature bits the write needs, all of them. */
  readonly bits: number;
  /** Whether a snapshot shows the write done. */
  readonly confirms: (items: readonly TodoItem[]) => boolean;
  /**
   * The starting card's own gates, run with the coordinator's: its list still configured and
   * allowed by its lock, not edited, not in preview. A reason blocks the write.
   */
  readonly gate?: () => Reason | null;
  /**
   * The due the item is drawn with everywhere while the write is under way (`TodoOps.dueShown`), for
   * one dropped on a day, which would otherwise go back until Home Assistant answers.
   */
  readonly due?: Due;
  /** A wait between taking the reservation and sending, as a held check-off's window. */
  readonly wait?: () => Promise<void>;
  /**
   * The run whose hold on the item this write may pass (`TodoOps.reserve`), as one Remove
   * Completed Items run removes the items it holds one at a time.
   */
  readonly owner?: object;
  /** Told each time the write moves on. */
  readonly onChange?: (operation: Operation) => void;
}

/** A write the coordinator started. */
export interface Operation {
  readonly id: number;
  readonly listId: string;
  readonly uid: string;
  readonly outcome: Outcome;
  /** Why it was blocked, canceled or ended unknown; Home Assistant's message when rejected. */
  readonly reason?: Reason;
  /** Home Assistant's error code, when rejected. */
  readonly code?: string;
  /** Resolves once the outcome is final. */
  readonly settled: Promise<Operation>;
  /** Ends a write still waiting, with nothing sent; a write already sent is not called back. */
  cancel(): void;
}

/** How long a sent write may wait for its result before its outcome is unknown. */
export const SEND_TIMEOUT = 15_000;
/** How long an acknowledged write may wait for a snapshot to confirm it. */
export const CONFIRM_TIMEOUT = 15_000;
/** How long a move may wait to claim its target before it ends with nothing sent. */
export const CLAIM_TIMEOUT = 15_000;

/**
 * A move's claim on its target list (spec §3.4, §12.3 step 2): won once no add to the list is in
 * flight and no earlier claim holds it, and while it is held or waiting, every other add to the
 * list waits behind it.
 */
export interface Claim {
  readonly listId: string;
  /** Resolves true once it is held, false when it is not won in time or the connection moved. */
  readonly granted: Promise<boolean>;
  /** Whether it is held now. */
  readonly held: boolean;
  /** Lets it go, held or not: the adds waiting behind it go, in send order. */
  release(): void;
}

/** What a move follows of the coordinator while it runs. */
export interface OpsWatcher {
  /** A snapshot the store accepted under a list's current lease, a baseline never. */
  snapshot?(listId: string, items: readonly TodoItem[], seq: number, lease: number): void;
  /**
   * What a running write can no longer rely on: a list subscribed afresh or let go (its id), or
   * the connection dropped or came back (undefined).
   */
  ended?(listId: string | undefined, reason: Reason): void;
}

/** An add (spec §3.5): `add_item` on a list, with no uid until a snapshot shows one. */
export interface AddRequest {
  readonly listId: string;
  /** The title, trimmed, non-empty. */
  readonly title: string;
  /** The fields beside `item`: one due key at most, and notes. */
  readonly data?: Readonly<Record<string, unknown>>;
  /**
   * The same fields and the bits they need read again right before it goes, in place of `data` and
   * `bits`: an add may wait long for its turn, and whom it is given to is read by whom the viewer
   * sees then (backlog item 953).
   */
  readonly compose?: () => {
    readonly data: Readonly<Record<string, unknown>>;
    readonly bits: number;
  };
  /** The feature bits it needs: 1, and each field's. */
  readonly bits: number;
  /** The starting card's own gates, as a write's. */
  readonly gate?: () => Reason | null;
  /**
   * The held claim a move sends its copy under: the add goes past the adds waiting behind it,
   * and a snapshot attributes it only by `matches`, never by its title or the single-uid fallback
   * (spec §3.5, §12.3).
   */
  readonly claim?: Claim;
  /**
   * Whether an item is the add's own, by every field it sent: all a move's copy is attributed by.
   * An ordinary add is attributed without it, and with it, which of two adds of one title an item
   * is.
   */
  readonly matches?: (item: TodoItem) => boolean;
  /** Told each time the add moves on, or is attributed. */
  readonly onChange?: (add: AddOperation) => void;
}

/** An add the coordinator sent, or refused. */
export interface AddOperation {
  readonly id: number;
  readonly listId: string;
  readonly title: string;
  readonly outcome: Outcome;
  readonly reason?: Reason;
  readonly code?: string;
  /** The uid a snapshot attributed to it, once one has. */
  readonly uid?: string;
  /**
   * Attributed only because it was the one new item while this was the list's one unmatched add.
   * It may stop showing as pending and show the item, but it confirms nothing that writes again,
   * and leaves the add unresolved.
   */
  readonly fallback: boolean;
  /**
   * Whether it may still land: sent, not refused, and not attributed by its title or its exact
   * payload. One the fallback attributed stays unresolved until an item of its title lands, since
   * the item it shows may be another's and its own still to come. A move to its list cannot start
   * while one is (spec §3.4).
   */
  readonly unresolved: boolean;
  readonly settled: Promise<AddOperation>;
}

const FINAL: ReadonlySet<Outcome> = new Set([
  'confirmed',
  'rejected',
  'unknown',
  'unconfirmed',
  'busy',
  'blocked',
  'canceled',
]);

let operations = 0;

/** A write in progress. */
class Write implements Operation {
  readonly id = (operations += 1);
  outcome: Outcome = 'waiting';
  reason?: Reason;
  code?: string;
  seqAtSend = 0;
  leaseAtSend = 0;
  /** A snapshot after the send showed the write done before its result arrived. */
  seen = false;
  /** Whether it is its list's one reorder in flight (`TodoOps.reordering`). */
  reorders = false;
  /** What its `compose` built at its last gate, which goes with its data. */
  composed?: Readonly<Record<string, unknown>>;
  timer?: ReturnType<typeof setTimeout>;
  readonly settled: Promise<Operation>;
  private resolve!: (operation: Operation) => void;

  constructor(
    readonly request: WriteRequest,
    private readonly done: (write: Write) => void,
  ) {
    this.settled = new Promise((resolve) => (this.resolve = resolve));
  }

  get listId(): string {
    return this.request.listId;
  }

  get uid(): string {
    return this.request.uid;
  }

  get final(): boolean {
    return FINAL.has(this.outcome);
  }

  /**
   * Moves the write on, and tells its starter.
   *
   * @param outcome - Where it stands now
   * @param reason - Why, where that matters
   */
  move(outcome: Outcome, reason?: Reason): void {
    if (this.final) return;
    clearTimeout(this.timer);
    this.outcome = outcome;
    if (reason !== undefined) this.reason = reason;
    if (this.final) {
      this.done(this);
      this.resolve(this);
    }
    this.request.onChange?.(this);
  }

  cancel(): void {
    if (this.outcome === 'waiting') this.move('canceled', 'canceled');
  }
}

/** An add in progress, and after, while it is unresolved. */
class Add implements AddOperation {
  readonly id = (operations += 1);
  outcome: Outcome = 'waiting';
  reason?: Reason;
  code?: string;
  uid?: string;
  fallback = false;
  unresolved = false;
  /**
   * The ledger's clock when it went to the transport: only a snapshot shown later can attribute
   * it. Unarmed until then, so a snapshot shown from a callback before the call attributes nothing.
   */
  sentAt = Infinity;
  /** The uids the list held when it was sent: a new uid is one not among them. */
  uidsAtSend: ReadonlySet<string> = new Set();
  /** Attributed before its result arrived. */
  seen = false;
  timer?: ReturnType<typeof setTimeout>;
  readonly settled: Promise<AddOperation>;
  private resolve!: (add: AddOperation) => void;

  /**
   * @param request - The add; what its starter is told through is let go once nothing more can
   * change what it shows, though the add may stay in the ledger for the page's life
   * @param owner - The coordinator that sent it, the one whose connection ends its waits and whose
   * snapshots attribute it; none once that connection was replaced (`TodoOps.detach`)
   * @param moved - Told each time it moves on
   */
  constructor(
    public request: AddRequest,
    public owner: TodoOps | null,
    private moved: (add: Add) => void,
  ) {
    this.settled = new Promise((resolve) => (this.resolve = resolve));
  }

  get listId(): string {
    return this.request.listId;
  }

  get title(): string {
    return this.request.title;
  }

  /**
   * Moves the add on, and tells its starter.
   *
   * @param outcome - Where it stands now
   * @param reason - Why, where that matters
   */
  move(outcome: Outcome, reason?: Reason): void {
    if (FINAL.has(this.outcome)) return;
    clearTimeout(this.timer);
    this.outcome = outcome;
    if (reason !== undefined) this.reason = reason;
    if (outcome === 'rejected' || outcome === 'blocked' || outcome === 'canceled') {
      this.unresolved = false;
    }
    if (FINAL.has(outcome)) this.resolve(this);
    this.request.onChange?.(this);
    this.letGo();
    this.moved(this);
  }

  /**
   * Gives it the uid a snapshot showed, confirmed once its result has arrived. It is resolved
   * unless only the fallback matched it: shown, that proves nothing about where its own item is.
   *
   * @param uid - The new item's uid
   * @param fallback - Whether only the single-uid rule matched it
   */
  attribute(uid: string, fallback: boolean): void {
    this.uid = uid;
    this.fallback = fallback;
    if (!fallback) this.unresolved = false;
    if (this.outcome === 'sending') this.seen = true;
    if (this.outcome === 'acknowledged') this.move('confirmed');
    else this.request.onChange?.(this);
    this.letGo();
    this.moved(this);
  }

  /**
   * Lets go of its starter once nothing more can change what it shows: its result is in, and it
   * shows an item or was refused; or at once, where nothing can show it any more. What attribution
   * still needs stays; the starter's callback and gates go, so an add kept unresolved holds nothing
   * of the surface that made it.
   *
   * @param now - Whether to let go whatever it shows
   */
  letGo(now = false): void {
    if (!now && (!FINAL.has(this.outcome) || (this.uid === undefined && this.unresolved))) return;
    const { listId, title, bits, claim, matches } = this.request;
    this.request = { listId, title, bits, claim, matches };
  }

  /**
   * Keeps only what blocks a move: its coordinator's connection was replaced, so nothing will
   * attribute it, and it holds nothing of that connection or of the surface that made it.
   */
  detach(): void {
    clearTimeout(this.timer);
    this.letGo(true);
    const { listId, title, bits } = this.request;
    this.request = { listId, title, bits };
    this.owner = null;
    this.moved = () => {};
    this.uidsAtSend = new Set();
  }
}

/** A run's hold on items, which only its own writes pass (`TodoOps.reserve`). */
interface Hold {
  readonly owner: object;
}

/** A claim on a list's adds, in its list's line (`TodoOps.claim`). */
class ClaimEntry implements Claim {
  held = false;
  done = false;
  timer?: ReturnType<typeof setTimeout>;
  readonly granted: Promise<boolean>;
  resolve!: (held: boolean) => void;

  constructor(
    readonly listId: string,
    readonly owner: TodoOps,
    private readonly drop: (claim: ClaimEntry) => void,
  ) {
    this.granted = new Promise((resolve) => (this.resolve = resolve));
  }

  release(): void {
    this.drop(this);
  }
}

/** Text as an add's title compares with an item's: trimmed and case-folded. */
export const folded = (text: string) => text.trim().toLocaleLowerCase();

/**
 * The key of an item's reservation.
 *
 * @param listId - The list
 * @param uid - The item
 * @returns The key
 */
const keyOf = (listId: string, uid: string) => `${listId}\n${uid}`;

/** The code a websocket command fails with when its connection was lost before its answer. */
const CONNECTION_LOST = 3;

/**
 * The adds that may still land and the claims that stand, kept for a Home Assistant rather than
 * for one connection's coordinator (spec §3.4): a connection replaced, or a list let go and taken
 * again, forgets none, so a move to a list cannot start while an add to it may land. So are the
 * items moves hold. Every coordinator of a store's connections to one Home Assistant shares one.
 */
export class AddLedger {
  /**
   * Each list's adds that may still land, in send order, whichever coordinator sent them. Each is
   * attributed only by its own coordinator, against the list as that coordinator saw it.
   */
  readonly adds = new Map<string, Add[]>();
  /**
   * Each list's uids already given to an add, so no uid is given twice, whichever connection's
   * add took it. Kept for the page's life: a few bytes an add.
   */
  readonly attributed = new Map<string, Set<string>>();
  /**
   * Each list's claims, waiting or held, whichever coordinator made them: an add to the list
   * through another coordinator is refused while one stands, since that coordinator's line can't
   * hold it back.
   */
  readonly claims = new Map<string, Set<ClaimEntry>>();
  /**
   * The items a move holds, its source and its copy, by list and uid, whichever coordinator holds
   * them: no other coordinator's write or move may take them while it runs (spec §12.5).
   */
  readonly holds = new Map<string, Hold>();
  /**
   * Ticks with each snapshot a coordinator is shown, so "shown after the send" compares across
   * connections and subscriptions, whose own sequences don't.
   */
  clock = 0;
}

/** The coordinator of one connection's writes. */
export class TodoOps {
  private readonly reserved = new Map<string, Write | Hold>();
  private readonly active = new Set<Write>();
  /** Lists with a reorder in flight, from any card on this connection: one at a time per list. */
  private readonly reordered = new Set<string>();
  /** Each list's adds that may still land, and the uids given to them, for the whole page. */
  private readonly adds: Map<string, Add[]>;
  private readonly attributed: Map<string, Set<string>>;
  /** Each list's line of claims and the adds waiting behind one, in order. */
  private readonly lines = new Map<string, Array<ClaimEntry | Add>>();
  private readonly watchers = new Set<OpsWatcher>();
  private pumping = false;
  private pumpAgain = new Set<string>();
  /** Moves each time the connection comes back or is let go (`invalidate`). */
  private epoch = 0;
  /**
   * The copies moves confirmed and left beside their item, by source list and uid, then target
   * (spec §12.5). Kept for this connection alone: it is the one known to reach the Home Assistant
   * each copy is in, where a ledger may be shared with, or overlap, another's.
   */
  private readonly copies = new Map<string, Map<string, string>>();

  /**
   * @param host - The store and connection it belongs to
   * @param ledger - The adds that may still land and the claims that stand, shared by every
   * coordinator of a connection to its Home Assistant
   * @param overlap - The ledgers of other connections that may be to that Home Assistant too,
   * whose adds and claims count here as well
   */
  constructor(
    private readonly host: OpsHost,
    private readonly ledger: AddLedger = new AddLedger(),
    private readonly overlap: () => readonly AddLedger[] = () => [],
  ) {
    this.adds = ledger.adds;
    this.attributed = ledger.attributed;
  }

  /**
   * The coordinator's generation: it moves whenever every write begun before ends with the
   * connection (`invalidate`), so a move can tell it began on one that has since come back.
   */
  get generation(): number {
    return this.epoch;
  }

  /**
   * Starts a write. Its reservation is taken here, before anything waits; a write on an item
   * another write holds ends `busy` at once, as does one on an item a run holds, unless it is that
   * run's own, and one on an item another coordinator's move holds.
   *
   * @param request - The write
   * @returns The operation, already final where it could not start
   */
  start(request: WriteRequest): Operation {
    const write = new Write(request, (finished) => this.finish(finished));
    // A list takes one reorder at a time, from whichever card: a second, worked out from an order
    // the first is changing, could land by an order Home Assistant does not have, and keep the
    // first from being confirmed.
    if (request.service === 'move_item') {
      if (this.reordered.has(request.listId)) {
        write.move('busy', 'busy');
        return write;
      }
      this.reordered.add(request.listId);
      write.reorders = true;
    }
    const key = keyOf(request.listId, request.uid);
    const held = this.reserved.get(key);
    const own = held !== undefined && !(held instanceof Write) && held.owner === request.owner;
    if ((held && !own) || this.heldElsewhere(request.listId, request.uid)) {
      write.move('busy', 'busy');
      return write;
    }
    if (!own) this.reserved.set(key, write);
    this.active.add(write);
    const blocked = this.gate(write);
    if (blocked) {
      write.move('blocked', blocked);
      return write;
    }
    if (request.due) this.host.changed?.(request.listId);
    void this.run(write);
    return write;
  }

  /**
   * The due an item is drawn with in place of its own while a write setting it is under way.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns The due, or undefined where none is
   */
  dueShown(listId: string, uid: string): Due | undefined {
    const held = this.reserved.get(keyOf(listId, uid));
    return held instanceof Write ? held.request.due : undefined;
  }

  /**
   * The write holding an item, if a write does: "busy" for every other write.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns The operation
   */
  holder(listId: string, uid: string): Operation | undefined {
    const held = this.reserved.get(keyOf(listId, uid));
    return held instanceof Write ? held : undefined;
  }

  /**
   * Whether a reorder of a list is in flight from any card on this connection, which every other
   * reorder of it waits for: it ends `busy` if started meanwhile.
   *
   * @param listId - The list
   * @returns Whether one is
   */
  reordering(listId: string): boolean {
    return this.reordered.has(listId);
  }

  /**
   * Whether an item is reserved, by a write or by a run's hold: "busy" for every other write.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns Whether it is
   */
  busy(listId: string, uid: string): boolean {
    return this.reserved.has(keyOf(listId, uid));
  }

  /**
   * Whether an item is held by a run's hold (`reserve`) under this owner, and by nothing else.
   *
   * @param listId - The list
   * @param uid - The item
   * @param owner - The run
   * @returns Whether it is
   */
  heldBy(listId: string, uid: string, owner: object): boolean {
    const held = this.reserved.get(keyOf(listId, uid));
    return held !== undefined && !(held instanceof Write) && held.owner === owner;
  }

  /**
   * Holds items for a run, atomically and before anything waits: every item not reserved already,
   * here or by another coordinator's move, is held, and only writes naming the same `owner` pass
   * the hold until it is released.
   *
   * @param listId - The list
   * @param uids - The items
   * @param owner - The run
   * @param shared - Whether every coordinator of a connection to this Home Assistant refuses them
   * too, as a move's source and copy (spec §12.5)
   * @returns The items it holds, and a release for them
   */
  reserve(
    listId: string,
    uids: readonly string[],
    owner: object,
    shared = false,
  ): { held: string[]; release(): void } {
    const hold: Hold = { owner };
    const held = uids.filter(
      (uid) => !this.reserved.has(keyOf(listId, uid)) && !this.heldElsewhere(listId, uid),
    );
    for (const uid of held) {
      this.reserved.set(keyOf(listId, uid), hold);
      if (shared) this.ledger.holds.set(keyOf(listId, uid), hold);
    }
    return {
      held,
      release: () => {
        for (const uid of held) {
          const key = keyOf(listId, uid);
          if (this.reserved.get(key) === hold) {
            // A write the run started on the item and still awaits holds it until it ends.
            const own = [...this.active].find(
              (write) =>
                write.listId === listId && write.uid === uid && write.request.owner === owner,
            );
            if (own) this.reserved.set(key, own);
            else this.reserved.delete(key);
          }
          if (this.ledger.holds.get(key) === hold) this.ledger.holds.delete(key);
        }
      },
    };
  }

  /**
   * Whether another coordinator's move holds an item: a connection to the same Home Assistant, or
   * one that may be. Not counted by {@link busy}, which draws a row: nothing tells this one's
   * cards when that move ends.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns Whether one does
   */
  private heldElsewhere(listId: string, uid: string): boolean {
    const key = keyOf(listId, uid);
    return [this.ledger, ...this.overlap()].some((ledger) => {
      const hold = ledger.holds.get(key);
      return hold !== undefined && this.reserved.get(key) !== hold;
    });
  }

  /**
   * Remembers the copy a move confirmed where it deleted nothing: moving the item to that target
   * again, through this connection, uses it rather than adding a second (spec §12.5).
   *
   * @param listId - The source list
   * @param uid - The item
   * @param target - The target list
   * @param copy - The copy's uid
   */
  rememberCopy(listId: string, uid: string, target: string, copy: string): void {
    const key = keyOf(listId, uid);
    const kept = this.copies.get(key) ?? new Map<string, string>();
    kept.set(target, copy);
    this.copies.set(key, kept);
  }

  /**
   * The copy an earlier move of an item to a target confirmed and left, if one did.
   *
   * @param listId - The source list
   * @param uid - The item
   * @param target - The target list
   * @returns The copy's uid
   */
  rememberedCopy(listId: string, uid: string, target: string): string | undefined {
    return this.copies.get(keyOf(listId, uid))?.get(target);
  }

  /**
   * Forgets an item's copy in one target, which can no longer be used, or in every target, once
   * the item has gone from its source.
   *
   * @param listId - The source list
   * @param uid - The item
   * @param target - The target, or every one
   */
  forgetCopy(listId: string, uid: string, target?: string): void {
    const key = keyOf(listId, uid);
    const kept = this.copies.get(key);
    if (target !== undefined) kept?.delete(target);
    if (target === undefined || !kept?.size) this.copies.delete(key);
  }

  /**
   * Sends an add (spec §3.5). It has no uid until a snapshot shows one, so it holds no
   * reservation; what it holds is a place among its list's unresolved adds until a snapshot
   * attributes it, or it is refused. While a claim on its list is held or waiting it waits
   * behind it, in send order, and its gates run again when it goes (spec §3.4).
   *
   * @param request - The add
   * @returns The add, already final where it could not be sent
   */
  add(request: AddRequest): AddOperation {
    const add = new Add(request, this, (each) => this.addMoved(each));
    const blocked = this.addGate(add);
    if (blocked) {
      add.move('blocked', blocked);
      return add;
    }
    const line = this.lines.get(request.listId);
    if (request.claim) {
      // Only the held claim at the head of its list's line sends past the adds behind it.
      if (line?.[0] !== request.claim || !request.claim.held) add.move('blocked', 'claim');
      else this.sendAdd(add);
      return add;
    }
    if (line?.length) line.push(add);
    else if (this.behind(request.listId)) this.lines.set(request.listId, [add]);
    else this.sendAdd(add);
    return add;
  }

  /**
   * Claims a list for a move (spec §3.4, §12.3 step 2): held once no add to the list is in flight
   * and every claim before it has gone, within {@link CLAIM_TIMEOUT}. While it is held or waiting,
   * every other add to the list waits behind it.
   *
   * @param listId - The target list
   * @returns The claim
   */
  claim(listId: string): Claim {
    const claim = new ClaimEntry(listId, this, (each) => this.dropClaim(each));
    const claims = this.ledger.claims.get(listId) ?? new Set<ClaimEntry>();
    claims.add(claim);
    this.ledger.claims.set(listId, claims);
    const line = this.lines.get(listId) ?? [];
    line.push(claim);
    this.lines.set(listId, line);
    claim.timer = setTimeout(() => {
      if (!claim.held) this.dropClaim(claim);
    }, CLAIM_TIMEOUT);
    this.pump(listId);
    return claim;
  }

  /**
   * Whether a claim holds a list or waits for it: every add to the list waits until none does.
   *
   * @param listId - The list
   * @returns Whether one does
   */
  claimed(listId: string): boolean {
    return (this.lines.get(listId) ?? []).some((entry) => entry instanceof ClaimEntry);
  }

  /**
   * Follows the coordinator while a move runs.
   *
   * @param watcher - What to tell
   * @returns Stops following
   */
  watch(watcher: OpsWatcher): () => void {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  }

  /**
   * A list's latest snapshot, its sequence and lease, as the store holds it.
   *
   * @param listId - The list
   * @returns It, if the store holds the list
   */
  list(listId: string): ReturnType<OpsHost['list']> {
    return this.host.list(listId);
  }

  /**
   * A list's feature bits, read from its state now.
   *
   * @param listId - The list
   * @returns The bits; 0 where Home Assistant has no state for it
   */
  mask(listId: string): number {
    return Number(this.host.hass()?.states?.[listId]?.attributes?.supported_features) || 0;
  }

  /**
   * Sends an add whose turn came: its gates run again, then `add_item`.
   *
   * @param add - The add
   */
  private sendAdd(add: Add): void {
    const { request } = add;
    // Before its gates, as what it reads may take a list away.
    const { data, bits } = request.compose?.() ?? request;
    // Never against a list as it stood before a reconnect, which lacks what changed meanwhile: an
    // ordinary add waits for it in the list's line, and a move's copy is refused.
    const blocked = this.addGate(add, bits) ?? (this.behind(request.listId) ? 'lease' : null);
    if (blocked) {
      add.move('blocked', blocked);
      return;
    }
    add.unresolved = true;
    const pending = this.adds.get(request.listId) ?? [];
    pending.push(add);
    this.adds.set(request.listId, pending);
    add.move('sending');
    if (add.outcome !== 'sending') {
      // Its starter's callback ended it: never sent, it cannot land.
      add.unresolved = false;
      this.forgetAdd(add);
      return;
    }
    // Armed at the call, after its starter was told: new is against the list as it stands now, and
    // only a snapshot shown from here on attributes it.
    const list = this.host.list(request.listId);
    add.uidsAtSend = new Set(
      (list?.items ?? []).flatMap((item) => (item.uid === null ? [] : [item.uid])),
    );
    add.sentAt = this.ledger.clock;
    add.timer = setTimeout(() => add.move('unknown', 'timeout'), SEND_TIMEOUT);
    this.call(request.listId, 'add_item', { ...data, item: request.title }).then(
      () => {
        if (add.outcome !== 'sending') return;
        if (add.seen) {
          add.move('confirmed');
          return;
        }
        add.move('acknowledged');
        add.timer = setTimeout(() => add.move('unconfirmed', 'timeout'), CONFIRM_TIMEOUT);
      },
      (error: { code?: unknown; message?: string; error?: { code?: unknown } }) => {
        // A lost connection says nothing of whether Home Assistant added it.
        const lost = error?.code === CONNECTION_LOST || error?.error?.code === CONNECTION_LOST;
        if (add.outcome === 'sending') {
          if (lost) {
            add.move('unknown', 'connection');
            return;
          }
          add.code = typeof error?.code === 'string' ? error.code : undefined;
          const freed = this.freeUid(add);
          add.move('rejected', error?.message ?? add.code);
          this.forgetAdd(add);
          if (freed) this.reattribute(request.listId);
          return;
        }
        if (lost) return;
        // Refused after its wait ended: it will never land, and is not sent again.
        const freed = this.freeUid(add);
        if (add.unresolved) {
          add.unresolved = false;
          this.forgetAdd(add);
          this.addMoved(add);
        }
        if (freed) this.reattribute(request.listId);
      },
    );
  }

  /**
   * Takes back the uid a snapshot gave a refused add: that item was another add's, landed first.
   *
   * @param add - The refused add
   * @returns Whether it had one
   */
  private freeUid(add: Add): boolean {
    const given = add.uid;
    if (given === undefined) return false;
    add.uid = undefined;
    this.attributed.get(add.listId)?.delete(given);
    return true;
  }

  /**
   * Attributes a list's latest items again, as a uid freed may be the item of an add still open.
   *
   * @param listId - The list
   */
  private reattribute(listId: string): void {
    const items = this.host.list(listId)?.items;
    if (items) this.attribute(listId, items, (this.ledger.clock += 1));
  }

  /**
   * An add moved on: a claim waiting for its list's adds to land may be won now.
   *
   * @param add - The add
   */
  private addMoved(add: Add): void {
    if (this.lines.has(add.listId)) this.pump(add.listId);
  }

  /**
   * Whether an add this coordinator sent to a list is in flight: sent, and neither answered nor
   * attributed. Another connection's add is not waited for here: a move that wins the claim finds
   * it unresolved instead.
   *
   * @param listId - The list
   * @returns Whether one is
   */
  private inFlight(listId: string): boolean {
    return this.own(listId).some(
      (add) => add.unresolved && (add.outcome === 'sending' || add.outcome === 'acknowledged'),
    );
  }

  /**
   * Moves a list's line on: adds at its head go, in order, and a claim at its head is held once
   * no add to the list is in flight. Re-entered from an add it sends, it only notes the list.
   *
   * @param listId - The list
   */
  private pump(listId: string): void {
    if (this.pumping) {
      this.pumpAgain.add(listId);
      return;
    }
    this.pumping = true;
    try {
      let next: string | undefined = listId;
      while (next !== undefined) {
        this.pumpAgain.delete(next);
        this.pumpLine(next);
        next = this.pumpAgain.values().next().value;
      }
    } finally {
      this.pumping = false;
    }
  }

  /**
   * One pass over a list's line (`pump`).
   *
   * @param listId - The list
   */
  private pumpLine(listId: string): void {
    const line = this.lines.get(listId);
    if (!line) return;
    // An add sent here can call back into the coordinator, which may clear this line and start
    // another for the list: that one is never touched from here.
    while (line.length && this.lines.get(listId) === line) {
      const head = line[0];
      if (head instanceof Add) {
        // Its list may predate a reconnect: it goes once the subscription answers (`baseline`).
        if (this.behind(listId)) return;
        line.shift();
        this.sendAdd(head);
        continue;
      }
      if (head.held || this.inFlight(listId)) return;
      head.held = true;
      clearTimeout(head.timer);
      head.resolve(true);
      return;
    }
    if (!line.length && this.lines.get(listId) === line) this.lines.delete(listId);
  }

  /**
   * Lets a claim go, held or not, and the adds behind it on.
   *
   * @param claim - The claim
   */
  private dropClaim(claim: ClaimEntry): void {
    if (claim.done) return;
    claim.done = true;
    clearTimeout(claim.timer);
    const claims = this.ledger.claims.get(claim.listId);
    claims?.delete(claim);
    if (claims && !claims.size) this.ledger.claims.delete(claim.listId);
    const line = this.lines.get(claim.listId);
    if (line) {
      const at = line.indexOf(claim);
      if (at >= 0) line.splice(at, 1);
    }
    if (!claim.held) claim.resolve(false);
    claim.held = false;
    this.pump(claim.listId);
  }

  /**
   * Ends what waits in a list's line: claims not yet held are refused, and adds waiting behind
   * one end blocked with nothing sent. A held claim stays until its move lets it go.
   *
   * @param listId - The list
   * @param reason - Why
   */
  private clearLine(listId: string, reason: Reason): void {
    const line = this.lines.get(listId);
    if (!line) return;
    // Every add out of the line before any is ended, so none goes out as another's end moves the
    // line on, and each ends for the same reason.
    const adds = line.filter((entry): entry is Add => entry instanceof Add);
    for (const add of adds) line.splice(line.indexOf(add), 1);
    for (const entry of [...line]) {
      if (entry instanceof ClaimEntry && !entry.held) this.dropClaim(entry);
    }
    if (!line.length && this.lines.get(listId) === line) this.lines.delete(listId);
    for (const add of adds) add.move('blocked', reason);
  }

  /**
   * How many adds to a list may still land, sent through any connection since the page loaded: a
   * move to it cannot start while any does.
   *
   * @param listId - The list
   * @returns The count
   */
  unresolved(listId: string): number {
    return [this.ledger, ...this.overlap()]
      .flatMap((ledger) => ledger.adds.get(listId) ?? [])
      .filter((add) => add.unresolved).length;
  }

  /**
   * Shows the coordinator a snapshot the store accepted, to confirm the writes it proves and to
   * attribute the adds it shows.
   *
   * @param listId - The list
   * @param items - The snapshot
   * @param seq - Its sequence
   * @param lease - The lease it arrived under
   */
  snapshot(listId: string, items: readonly TodoItem[], seq: number, lease: number): void {
    // Stamped before anything it confirms is told, so an add sent from that news is not its.
    const now = (this.ledger.clock += 1);
    for (const write of [...this.active]) {
      if (write.listId !== listId || seq <= write.seqAtSend || lease !== write.leaseAtSend) {
        continue;
      }
      if (write.outcome !== 'sending' && write.outcome !== 'acknowledged') continue;
      if (!write.request.confirms(items)) continue;
      if (write.outcome === 'acknowledged') write.move('confirmed');
      else write.seen = true;
    }
    this.attribute(listId, items, now);
    for (const watcher of [...this.watchers]) watcher.snapshot?.(listId, items, seq, lease);
  }

  /**
   * Shows the coordinator a new subscription's first snapshot. It confirms no write sent before it,
   * but an add is only sent once its list's subscription has delivered, and waits while one sent
   * again on a reconnect has not, so one this coordinator sent before it is attributed from it: one
   * that landed while its list was let go shows here, and nowhere later on a quiet list.
   *
   * @param listId - The list
   * @param items - The snapshot
   */
  baseline(listId: string, items: readonly TodoItem[]): void {
    this.attribute(listId, items, (this.ledger.clock += 1));
    // Adds that waited for it, its list current again, go now.
    if (this.lines.has(listId)) this.pump(listId);
  }

  /**
   * Gives each new uid in a snapshot to at most one add (spec §3.5): adds of the same title take
   * the new items of that title, as many as landed, each the first sent whose every field it has,
   * and what is left over in send and provider order; only where no more landed than were sent and each item is new to the add it would go to, against
   * that add's own list at send; otherwise the title stays unresolved. Failing that, the one new
   * item goes to the list's one unmatched add, as a fallback: shown as its, and never resolving
   * it, so an item of its title landing later still does, the one it showed included. Only this
   * coordinator's adds are looked at, against the list as it saw it: another connection's view of
   * the list can hold items this one hadn't seen when it sent.
   *
   * @param listId - The list
   * @param items - The snapshot
   * @param now - The ledger's clock for it
   */
  private attribute(listId: string, items: readonly TodoItem[], now: number): void {
    const pending = (this.adds.get(listId) ?? []).filter(
      (add) => add.owner === this && add.unresolved && add.sentAt < now,
    );
    if (!pending.length) return;
    const given = this.attributed.get(listId) ?? new Set<string>();
    this.attributed.set(listId, given);
    // Given in a ledger this one overlaps counts as given here too, read as it is now: a callback
    // of an attribution may show another connection the same item.
    const taken = (uid: string) =>
      given.has(uid) ||
      this.overlap().some((ledger) => ledger.attributed.get(listId)?.has(uid) ?? false);
    // Each uid given only where no ledger has given it since the pass began, to an add still open.
    const give = (add: Add, item: TodoItem, fallback: boolean) => {
      const uid = item.uid as string;
      if (!add.unresolved || (taken(uid) && !(add.fallback && add.uid === uid))) return;
      given.add(uid);
      add.attribute(uid, fallback);
    };
    // New to the first add, and given to none, unless only by the fallback to one of `adds`.
    const fresh = (adds: readonly Add[]) =>
      items.filter(
        (item) =>
          item.identity &&
          !adds[0].uidsAtSend.has(item.uid as string) &&
          (!taken(item.uid as string) || adds.some((add) => add.fallback && add.uid === item.uid)),
      );
    // A move's copy first, and only by its exact payload: exactly one new item that is it, in this
    // snapshot or a later one; a title alone never resolves it, since a move to the list may start
    // once it is resolved.
    for (const add of pending.filter((each) => each.request.claim)) {
      const exact = fresh([add]).filter((item) => add.request.matches?.(item) ?? false);
      if (exact.length !== 1) continue;
      give(add, exact[0], false);
    }
    const ordinary = pending.filter((add) => !add.request.claim);
    const titles = [...new Set(ordinary.map((add) => folded(add.title)))];
    for (const title of titles) {
      const same = ordinary.filter((add) => folded(add.title) === title);
      const matches = fresh(same).filter((item) => folded(item.summary) === title);
      if (matches.length === 0 || matches.length > same.length) continue;
      const known = (add: Add, item: TodoItem) => add.uidsAtSend.has(item.uid as string);
      const open = [...same];
      const others: TodoItem[] = [];
      const pairs = matches.flatMap((item): Array<[Add, TodoItem]> => {
        const at = open.findIndex((add) => !known(add, item) && add.request.matches?.(item));
        if (at >= 0) return [[open.splice(at, 1)[0], item]];
        others.push(item);
        return [];
      });
      others.forEach((item, index) => pairs.push([open[index], item]));
      // An item already on the list when a later add was sent cannot be that add's.
      if (pairs.some(([add, item]) => known(add, item))) continue;
      for (const [add, item] of pairs) give(add, item, false);
    }
    // An add the fallback already showed an item for is matched for this rule, and keeps the item
    // it showed.
    const left = pending.filter((add) => add.uid === undefined);
    // A move's copy is never taken by the fallback: only its own exact match confirms it.
    if (left.length === 1 && !left[0].request.claim) {
      const candidates = fresh(left);
      if (candidates.length === 1) give(left[0], candidates[0], true);
    }
    for (const add of pending) if (!add.unresolved) this.forgetAdd(add);
  }

  /**
   * The connection came back, or no card uses it any more: every reservation ends, and the waits
   * of the adds it sent, which stay in the ledger while they may land.
   */
  invalidate(): void {
    this.epoch += 1;
    for (const write of [...this.active]) this.end(write, 'connection');
    for (const add of this.own()) this.endAdd(add);
    for (const listId of [...this.lines.keys()]) this.clearLine(listId, 'connection');
    for (const watcher of [...this.watchers]) watcher.ended?.(undefined, 'connection');
  }

  /** The connection dropped: a write waiting for its result will never learn it. */
  disconnected(): void {
    for (const write of [...this.active]) {
      if (write.outcome === 'sending') write.move('unknown', 'connection');
    }
    for (const add of this.own()) if (add.outcome === 'sending') add.move('unknown', 'connection');
    for (const watcher of [...this.watchers]) watcher.ended?.(undefined, 'offline');
  }

  /**
   * A list was subscribed afresh, or let go: every reservation on it ends, since the new lease's
   * first snapshot is a baseline and confirms nothing sent before it. Its unresolved adds stay
   * unresolved, since they may land later, and stay in the ledger when the list is let go for good
   * (`gone`), so a move to it, taken again or on another connection, still waits for them. A claim
   * waiting on it is refused; adds waiting behind a claim on a list let go end blocked, and on one
   * subscribed afresh go once the claim does, their gates run again.
   *
   * @param listId - The list
   * @param gone - Whether the list was let go, rather than subscribed afresh
   */
  endList(listId: string, gone = false): void {
    for (const write of [...this.active]) if (write.listId === listId) this.end(write, 'lease');
    for (const add of this.own(listId)) this.endAdd(add);
    for (const claim of [...(this.lines.get(listId) ?? [])]) {
      if (claim instanceof ClaimEntry && !claim.held) this.dropClaim(claim);
    }
    if (gone) {
      this.clearLine(listId, 'lease');
      // No card on this connection shows the list now: its adds keep blocking, and tell no one.
      for (const add of this.own(listId)) add.letGo(true);
    }
    for (const watcher of [...this.watchers]) watcher.ended?.(listId, 'lease');
  }

  /**
   * Ends a write early: canceled if it was waiting, unknown if it was sent, unconfirmed if it was
   * acknowledged.
   *
   * @param write - The write
   * @param reason - Why
   */
  private end(write: Write, reason: Reason): void {
    write.move(
      write.outcome === 'sending'
        ? 'unknown'
        : write.outcome === 'acknowledged'
          ? 'unconfirmed'
          : 'canceled',
      reason,
    );
  }

  /**
   * Ends an add's wait early, leaving it unresolved.
   *
   * @param add - The add
   */
  private endAdd(add: Add): void {
    if (add.outcome === 'sending') add.move('unknown', 'lease');
    else if (add.outcome === 'acknowledged') add.move('unconfirmed', 'lease');
  }

  /**
   * The adds in the ledger this coordinator sent: its connection ends their waits, and their moves
   * move its lines on.
   *
   * @param listId - One list's only
   * @returns The adds
   */
  private own(listId?: string): Add[] {
    const lists = listId === undefined ? [...this.adds.values()] : [this.adds.get(listId) ?? []];
    return lists.flat().filter((add) => add.owner === this);
  }

  /**
   * Takes a resolved add off its list's unresolved ones.
   *
   * @param add - The add
   */
  private forgetAdd(add: Add): void {
    const pending = this.adds.get(add.listId);
    if (!pending) return;
    const left = pending.filter((each) => each !== add);
    if (left.length) this.adds.set(add.listId, left);
    else this.adds.delete(add.listId);
  }

  /**
   * A list's subscription was refused: the adds waiting for it to answer a reconnect are never
   * sent, and say it is unavailable.
   *
   * @param listId - The list
   */
  refused(listId: string): void {
    this.clearLine(listId, 'unavailable');
  }

  /**
   * Its connection was replaced, and no card uses it: the adds it sent stay in the ledger,
   * blocking moves to their lists until the page reloads, since nothing will attribute them, and
   * hold nothing of it.
   */
  detach(): void {
    for (const add of this.own()) add.detach();
  }

  /**
   * An add's gates: the connection open, the list available and holding a snapshot of its current
   * lease, writes allowed, every bit it needs, the starter's own, and no claim on the list through
   * another connection.
   *
   * @param add - The add
   * @param bits - The feature bits it needs, those it was made with unless given
   * @returns Why it may not be sent, or null
   */
  private addGate(add: Add, bits = add.request.bits): Reason | null {
    const { listId, gate } = add.request;
    const blocked = this.listGate(listId, bits, gate);
    if (blocked) return blocked;
    // A claim through another connection to this Home Assistant: its line can't hold this back.
    const claims = [this.ledger, ...this.overlap()].flatMap((ledger) => [
      ...(ledger.claims.get(listId) ?? []),
    ]);
    return claims.some((claim) => claim.owner !== this) ? 'busy' : null;
  }

  /**
   * Whether a list's snapshot may predate a reconnect: an add to it waits until it is answered.
   *
   * @param listId - The list
   * @returns Whether it may
   */
  private behind(listId: string): boolean {
    return this.host.list(listId)?.behind === true;
  }

  /**
   * A list's gates (spec §3.4): the connection open, the list available and holding a snapshot of
   * its current lease, writes allowed by version and transport, every bit asked for, and the
   * starter's own gates.
   *
   * @param listId - The list
   * @param bits - The feature bits needed
   * @param gate - The starter's own gates
   * @returns Why nothing may be sent to it, or null
   */
  listGate(listId: string, bits: number, gate?: () => Reason | null): Reason | null {
    if (!this.host.online()) return 'offline';
    const hass = this.host.hass();
    const state = hass?.states?.[listId];
    if (!state || state.state === 'unavailable' || state.state === 'unknown') return 'unavailable';
    if (!canWrite(hass)) return 'version';
    if (!this.host.list(listId)?.fresh) return 'lease';
    if ((Number(state.attributes?.supported_features) & bits) !== bits) return 'unsupported';
    return gate?.() ?? null;
  }

  /**
   * Forgets a final write and lets its item go.
   *
   * @param write - The write
   */
  private finish(write: Write): void {
    this.active.delete(write);
    if (write.reorders) this.reordered.delete(write.listId);
    const key = keyOf(write.listId, write.uid);
    if (this.reserved.get(key) === write) this.reserved.delete(key);
    if (write.request.due) this.host.changed?.(write.listId);
  }

  /**
   * Waits, re-runs the gates and sends.
   *
   * @param write - The write
   */
  private async run(write: Write): Promise<void> {
    if (write.request.wait) {
      try {
        await write.request.wait();
      } catch {
        write.move('canceled', 'canceled');
      }
    }
    if (write.final) return;
    const blocked = this.gate(write);
    if (blocked) write.move('blocked', blocked);
    else this.send(write);
  }

  /**
   * The gates (spec §3.4): the connection open, the list available, writes allowed by
   * version and transport, the list's current lease delivered a snapshot, the uid present exactly
   * once in it, no item titled with that uid (Home Assistant finds an item by uid **or** title),
   * every needed bit, and the starter's own gates.
   *
   * @param write - The write
   * @returns Why it may not be sent, or null
   */
  private gate(write: Write): Reason | null {
    const { listId, uid, bits, gate, compose } = write.request;
    const blocked = this.itemGate(listId, uid, bits, gate);
    if (blocked || !compose) return blocked;
    const composed = compose(this.host.list(listId)?.items ?? []);
    if (typeof composed === 'string') return composed;
    write.composed = composed;
    return null;
  }

  /**
   * An item's gates (spec §3.4): the connection open, the list available, writes allowed by
   * version and transport, the list's current lease delivered a snapshot and, since the connection
   * last came back, answered again, the uid present exactly once in it, no item titled with that
   * uid (Home Assistant finds an item by uid **or** title), every needed bit, and the starter's own
   * gates.
   *
   * @param listId - The list
   * @param uid - The item
   * @param bits - The feature bits needed
   * @param gate - The starter's own gates
   * @returns Why nothing may be sent for it, or null
   */
  itemGate(listId: string, uid: string, bits: number, gate?: () => Reason | null): Reason | null {
    if (!this.host.online()) return 'offline';
    const hass = this.host.hass();
    const state = hass?.states?.[listId];
    if (!state || state.state === 'unavailable' || state.state === 'unknown') return 'unavailable';
    if (!canWrite(hass)) return 'version';
    const list = this.host.list(listId);
    // Items from before a new lease delivered may be gone, and nothing sent now could be confirmed;
    // nor from before the connection came back, which may lack a change made meanwhile, and whose
    // next push is a baseline that confirms nothing sent before it. An add waits for it instead.
    if (list && (!list.fresh || list.behind)) return 'lease';
    const items = list?.items ?? [];
    if (!uid || items.filter((item) => item.uid === uid).length !== 1) return 'missing';
    if (items.some((item) => item.summary === uid)) return 'ambiguous';
    if ((Number(state.attributes?.supported_features) & bits) !== bits) return 'unsupported';
    return gate?.() ?? null;
  }

  /**
   * Sends a write through `hass.callWS`, else the connection's `sendMessagePromise`.
   *
   * @param write - The write
   */
  private send(write: Write): void {
    const { listId, uid, service } = write.request;
    const data = { ...write.request.data, ...write.composed };
    const list = this.host.list(listId);
    write.seqAtSend = list?.seq ?? 0;
    write.leaseAtSend = list?.lease ?? 0;
    write.move('sending');
    write.timer = setTimeout(() => write.move('unknown', 'timeout'), SEND_TIMEOUT);
    this.call(listId, service, { ...data, item: uid }).then(
      () => {
        if (write.outcome !== 'sending') return;
        if (write.seen) {
          write.move('confirmed');
          return;
        }
        write.move('acknowledged');
        write.timer = setTimeout(() => write.move('unconfirmed', 'timeout'), CONFIRM_TIMEOUT);
      },
      (error: { code?: unknown; message?: string; error?: { code?: unknown } }) => {
        if (write.outcome !== 'sending') return;
        // A lost connection says nothing of whether Home Assistant took it, as for an add.
        if (error?.code === CONNECTION_LOST || error?.error?.code === CONNECTION_LOST) {
          write.move('unknown', 'connection');
          return;
        }
        write.code = typeof error?.code === 'string' ? error.code : undefined;
        write.move('rejected', error?.message ?? write.code);
      },
    );
  }

  /**
   * Calls a `todo` service on a list, or sends `todo/item/move` for a `move_item`, through
   * `hass.callWS`, else the connection's `sendMessagePromise`.
   *
   * @param listId - The list
   * @param service - The service, or `move_item`
   * @param data - Its data, `item` included
   * @returns Its result
   */
  private call(listId: string, service: string, data: Record<string, unknown>): Promise<unknown> {
    const hass = this.host.hass() as Hass;
    const message =
      service === 'move_item'
        ? {
            type: 'todo/item/move',
            entity_id: listId,
            uid: data.item,
            ...(typeof data.previous_uid === 'string' ? { previous_uid: data.previous_uid } : {}),
          }
        : {
            type: 'call_service',
            domain: 'todo',
            service,
            target: { entity_id: listId },
            service_data: data,
          };
    return typeof hass.callWS === 'function'
      ? hass.callWS(message)
      : (hass.connection?.sendMessagePromise?.(message) ?? Promise.reject(new Error()));
  }
}
