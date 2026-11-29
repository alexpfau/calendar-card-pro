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
  private readonly reserved = new Map<string, Write>();
  private readonly active = new Set<Write>();

  constructor(private readonly host: OpsHost) {}

  /**
   * Starts a write. Its reservation is taken here, before anything waits; a write on an item
   * another write holds ends `busy` at once.
   *
   * @param request - The write
   * @returns The operation, already final where it could not start
   */
  start(request: WriteRequest): Operation {
    const write = new Write(request, (finished) => this.finish(finished));
    const key = keyOf(request.listId, request.uid);
    if (this.reserved.has(key)) {
      write.move('busy');
      return write;
    }
    this.reserved.set(key, write);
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
   * The write holding an item, if any: "busy" for every other write.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns The operation
   */
  holder(listId: string, uid: string): Operation | undefined {
    return this.reserved.get(keyOf(listId, uid));
  }

  /**
   * Shows the coordinator a snapshot the store accepted, to confirm the writes it proves.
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
  }

  /** The connection came back, or no card uses it any more: every reservation ends. */
  invalidate(): void {
    for (const write of [...this.active]) this.end(write, 'connection');
  }

  /** The connection dropped: a write waiting for its result will never learn it. */
  disconnected(): void {
    for (const write of [...this.active]) {
      if (write.outcome === 'sending') write.move('unknown', 'connection');
    }
  }

  /**
   * A list was subscribed afresh, or let go: every reservation on it ends, since the new lease's
   * first snapshot is a baseline and confirms nothing sent before it.
   *
   * @param listId - The list
   */
  endList(listId: string): void {
    for (const write of [...this.active]) if (write.listId === listId) this.end(write, 'lease');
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
    const hass = this.host.hass() as Hass;
    const list = this.host.list(listId);
    write.seqAtSend = list?.seq ?? 0;
    write.leaseAtSend = list?.lease ?? 0;
    write.move('sending');
    write.timer = setTimeout(() => write.move('unknown', 'timeout'), SEND_TIMEOUT);
    const message = {
      type: 'call_service',
      domain: 'todo',
      service,
      target: { entity_id: listId },
      service_data: { ...data, item: uid },
    };
    const sent =
      typeof hass.callWS === 'function'
        ? hass.callWS(message)
        : (hass.connection?.sendMessagePromise?.(message) ?? Promise.reject(new Error()));
    sent.then(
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
}
