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
 * The concrete writes (check-off, rename, due, notes, delete, add and its attribution) are built
 * on this by the surfaces that offer them.
 */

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
   * A list's latest snapshot, its sequence, its lease, and whether that lease has delivered one
   * yet, if the store holds it.
   */
  list(
    listId: string,
  ): { items: readonly TodoItem[]; seq: number; lease: number; fresh: boolean } | undefined;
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
  | (string & {});

/** A write to one item: an `update_item` or a one-uid `remove_item`. */
export interface WriteRequest {
  readonly listId: string;
  /** The item, by uid; the coordinator sends it as `item`. */
  readonly uid: string;
  readonly service: 'update_item' | 'remove_item';
  /** The service data beside `item`: only what changed. */
  readonly data?: Readonly<Record<string, unknown>>;
  /** The feature bits the write needs, all of them. */
  readonly bits: number;
  /** Whether a snapshot shows the write done. */
  readonly confirms: (items: readonly TodoItem[]) => boolean;
  /**
   * The starting card's own gates, run with the coordinator's: its list still configured and
   * allowed by its lock, not edited, not in preview. A reason blocks the write.
   */
  readonly gate?: () => Reason | null;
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

/** An add (spec §3.5): `add_item` on a list, with no uid until a snapshot shows one. */
export interface AddRequest {
  readonly listId: string;
  /** The title, trimmed, non-empty. */
  readonly title: string;
  /** The fields beside `item`: one due key at most, and notes. */
  readonly data?: Readonly<Record<string, unknown>>;
  /** The feature bits it needs: 1, and each field's. */
  readonly bits: number;
  /** The starting card's own gates, as a write's. */
  readonly gate?: () => Reason | null;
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
   * It may stop showing as pending and show the item, but it confirms nothing that writes again.
   */
  readonly fallback: boolean;
  /**
   * Whether it may still land: sent, not refused and not attributed. A move to its list cannot
   * start while one is (spec §3.4).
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
  seqAtSend = 0;
  /** The uids the list held when it was sent: a new uid is one not among them. */
  uidsAtSend: ReadonlySet<string> = new Set();
  /** Attributed before its result arrived. */
  seen = false;
  timer?: ReturnType<typeof setTimeout>;
  readonly settled: Promise<AddOperation>;
  private resolve!: (add: AddOperation) => void;

  constructor(readonly request: AddRequest) {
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
  }

  /**
   * Gives it the uid a snapshot showed: it is resolved, confirmed once its result has arrived.
   *
   * @param uid - The new item's uid
   * @param fallback - Whether only the single-uid rule matched it
   */
  attribute(uid: string, fallback: boolean): void {
    this.uid = uid;
    this.fallback = fallback;
    this.unresolved = false;
    if (this.outcome === 'sending') this.seen = true;
    else if (this.outcome === 'acknowledged') this.move('confirmed');
    else this.request.onChange?.(this);
  }
}

/** A run's hold on items, which only its own writes pass (`TodoOps.reserve`). */
interface Hold {
  readonly owner: object;
}

/** Text as an add's title compares with an item's: trimmed and case-folded. */
const folded = (text: string) => text.trim().toLocaleLowerCase();

/**
 * The key of an item's reservation.
 *
 * @param listId - The list
 * @param uid - The item
 * @returns The key
 */
const keyOf = (listId: string, uid: string) => `${listId}\n${uid}`;

/** The coordinator of one connection's writes. */
export class TodoOps {
  private readonly reserved = new Map<string, Write | Hold>();
  private readonly active = new Set<Write>();
  /** Each list's adds that may still land, in send order. */
  private readonly adds = new Map<string, Add[]>();
  /** Each list's uids already given to an add, so no uid is given twice. */
  private readonly attributed = new Map<string, Set<string>>();

  constructor(private readonly host: OpsHost) {}

  /**
   * Starts a write. Its reservation is taken here, before anything waits; a write on an item
   * another write holds ends `busy` at once, as does one on an item a run holds, unless it is that
   * run's own.
   *
   * @param request - The write
   * @returns The operation, already final where it could not start
   */
  start(request: WriteRequest): Operation {
    const write = new Write(request, (finished) => this.finish(finished));
    const key = keyOf(request.listId, request.uid);
    const held = this.reserved.get(key);
    const own = held !== undefined && !(held instanceof Write) && held.owner === request.owner;
    if (held && !own) {
      write.move('busy');
      return write;
    }
    if (!own) this.reserved.set(key, write);
    this.active.add(write);
    const blocked = this.gate(write);
    if (blocked) {
      write.move('blocked', blocked);
      return write;
    }
    void this.run(write);
    return write;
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
   * Holds items for a run, atomically and before anything waits: every item not reserved already
   * is held, and only writes naming the same `owner` pass the hold until it is released.
   *
   * @param listId - The list
   * @param uids - The items
   * @param owner - The run
   * @returns The items it holds, and a release for them
   */
  reserve(
    listId: string,
    uids: readonly string[],
    owner: object,
  ): { held: string[]; release(): void } {
    const hold: Hold = { owner };
    const held = uids.filter((uid) => !this.reserved.has(keyOf(listId, uid)));
    for (const uid of held) this.reserved.set(keyOf(listId, uid), hold);
    return {
      held,
      release: () => {
        for (const uid of held) {
          const key = keyOf(listId, uid);
          if (this.reserved.get(key) === hold) this.reserved.delete(key);
        }
      },
    };
  }

  /**
   * Sends an add (spec §3.5). It has no uid until a snapshot shows one, so it holds no
   * reservation; what it holds is a place among its list's unresolved adds until a snapshot
   * attributes it, or it is refused.
   *
   * @param request - The add
   * @returns The add, already final where it could not be sent
   */
  add(request: AddRequest): AddOperation {
    const add = new Add(request);
    const blocked = this.addGate(add);
    if (blocked) {
      add.move('blocked', blocked);
      return add;
    }
    const list = this.host.list(request.listId);
    add.seqAtSend = list?.seq ?? 0;
    add.uidsAtSend = new Set(
      (list?.items ?? []).flatMap((item) => (item.uid === null ? [] : [item.uid])),
    );
    add.unresolved = true;
    const pending = this.adds.get(request.listId) ?? [];
    pending.push(add);
    this.adds.set(request.listId, pending);
    add.move('sending');
    add.timer = setTimeout(() => add.move('unknown', 'timeout'), SEND_TIMEOUT);
    this.call(request.listId, 'add_item', { ...request.data, item: request.title }).then(
      () => {
        if (add.outcome !== 'sending') return;
        if (add.seen) {
          add.move('confirmed');
          return;
        }
        add.move('acknowledged');
        add.timer = setTimeout(() => add.move('unconfirmed', 'timeout'), CONFIRM_TIMEOUT);
      },
      (error: { code?: string; message?: string }) => {
        if (add.outcome !== 'sending') return;
        add.code = error?.code;
        add.move('rejected', error?.message ?? error?.code);
        this.forgetAdd(add);
      },
    );
    return add;
  }

  /**
   * How many adds to a list may still land: a move to it cannot start while any does.
   *
   * @param listId - The list
   * @returns The count
   */
  unresolved(listId: string): number {
    return (this.adds.get(listId) ?? []).filter((add) => add.unresolved).length;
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
    for (const write of [...this.active]) {
      if (write.listId !== listId || seq <= write.seqAtSend || lease !== write.leaseAtSend) {
        continue;
      }
      if (write.outcome !== 'sending' && write.outcome !== 'acknowledged') continue;
      if (!write.request.confirms(items)) continue;
      if (write.outcome === 'acknowledged') write.move('confirmed');
      else write.seen = true;
    }
    this.attribute(listId, items, seq);
  }

  /**
   * Gives each new uid in a snapshot to at most one add (spec §3.5): adds of the same title in
   * send order take the new items of that title in provider order, as many as landed, and only
   * where no more landed than were sent and each item is new to the add it would go to, against
   * that add's own list at send; otherwise the title stays unresolved. Failing that, the one new
   * item goes to the list's one unmatched add, as a fallback.
   *
   * @param listId - The list
   * @param items - The snapshot
   * @param seq - Its sequence
   */
  private attribute(listId: string, items: readonly TodoItem[], seq: number): void {
    const pending = (this.adds.get(listId) ?? []).filter(
      (add) => add.unresolved && add.seqAtSend < seq,
    );
    if (!pending.length) return;
    const given = this.attributed.get(listId) ?? new Set<string>();
    this.attributed.set(listId, given);
    const fresh = (add: Add) =>
      items.filter(
        (item) =>
          item.identity &&
          !add.uidsAtSend.has(item.uid as string) &&
          !given.has(item.uid as string),
      );
    const titles = [...new Set(pending.map((add) => folded(add.title)))];
    for (const title of titles) {
      const same = pending.filter((add) => folded(add.title) === title);
      const matches = fresh(same[0]).filter((item) => folded(item.summary) === title);
      if (matches.length === 0 || matches.length > same.length) continue;
      // An item already on the list when a later add was sent cannot be that add's.
      if (matches.some((item, index) => same[index].uidsAtSend.has(item.uid as string))) continue;
      matches.forEach((item, index) => {
        given.add(item.uid as string);
        same[index].attribute(item.uid as string, false);
      });
    }
    const left = pending.filter((add) => add.unresolved);
    if (left.length === 1) {
      const candidates = fresh(left[0]);
      if (candidates.length === 1) {
        given.add(candidates[0].uid as string);
        left[0].attribute(candidates[0].uid as string, true);
      }
    }
    for (const add of pending) if (!add.unresolved) this.forgetAdd(add);
  }

  /** The connection came back, or no card uses it any more: every reservation ends. */
  invalidate(): void {
    for (const write of [...this.active]) this.end(write, 'connection');
    for (const pending of this.adds.values()) for (const add of pending) this.endAdd(add);
  }

  /** The connection dropped: a write waiting for its result will never learn it. */
  disconnected(): void {
    for (const write of [...this.active]) {
      if (write.outcome === 'sending') write.move('unknown', 'connection');
    }
    for (const pending of this.adds.values()) {
      for (const add of pending) if (add.outcome === 'sending') add.move('unknown', 'connection');
    }
  }

  /**
   * A list was subscribed afresh, or let go: every reservation on it ends, since the new lease's
   * first snapshot is a baseline and confirms nothing sent before it. Its unresolved adds stay
   * unresolved, since they may land later; once the list is let go for good (`gone`), they are
   * forgotten with it.
   *
   * @param listId - The list
   * @param gone - Whether the list was let go, rather than subscribed afresh
   */
  endList(listId: string, gone = false): void {
    for (const write of [...this.active]) if (write.listId === listId) this.end(write, 'lease');
    for (const add of this.adds.get(listId) ?? []) this.endAdd(add);
    if (gone) {
      this.adds.delete(listId);
      this.attributed.delete(listId);
    }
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
   * An add's gates: the connection open, the list available and holding a snapshot of its current
   * lease, writes allowed, every bit it needs, and the starter's own.
   *
   * @param add - The add
   * @returns Why it may not be sent, or null
   */
  private addGate(add: Add): Reason | null {
    const { listId, bits, gate } = add.request;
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
    const key = keyOf(write.listId, write.uid);
    if (this.reserved.get(key) === write) this.reserved.delete(key);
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
    const { listId, uid, bits, gate } = write.request;
    if (!this.host.online()) return 'offline';
    const hass = this.host.hass();
    const state = hass?.states?.[listId];
    if (!state || state.state === 'unavailable' || state.state === 'unknown') return 'unavailable';
    if (!canWrite(hass)) return 'version';
    const list = this.host.list(listId);
    // Items from before a new lease delivered may be gone, and nothing sent now could be confirmed.
    if (list && !list.fresh) return 'lease';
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
    const { listId, uid, service, data } = write.request;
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
      (error: { code?: string; message?: string }) => {
        if (write.outcome !== 'sending') return;
        write.code = error?.code;
        write.move('rejected', error?.message ?? error?.code);
      },
    );
  }

  /**
   * Calls a `todo` service on a list through `hass.callWS`, else the connection's
   * `sendMessagePromise`.
   *
   * @param listId - The list
   * @param service - The service
   * @param data - Its data, `item` included
   * @returns Its result
   */
  private call(listId: string, service: string, data: Record<string, unknown>): Promise<unknown> {
    const hass = this.host.hass() as Hass;
    const message = {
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
