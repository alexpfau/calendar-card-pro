/**
 * The deferred check-off (spec §13.1, D4, S6, R2-10): one intent per item and connection, shared
 * by every surface and card that draws the item, so a press on the To-dos view and one on its
 * overlay act on the same intent.
 *
 * A press shows the target state at once and holds the write for the cancel window: about 3 s,
 * held open while the initiating checkbox keeps **keyboard** focus, up to 30 s. "Keyboard focus" is
 * that checkbox being the focused element while the tracked input modality is the keyboard, the
 * last `keydown` having come after the last `pointerdown`; `:focus-visible` is not used, since it
 * can stay true after programmatic focus. A second press within the window cancels and sends
 * nothing. When the window ends the write goes through the coordinator (`ops.ts`), whose
 * reservation, taken at the press, blocks every competing write on the item meanwhile.
 *
 * A held intent belongs to the card that made it, which flushes it when it goes away
 * ({@link Checkoffs.flush}); `pagehide` and a hidden tab flush every one. Closing the overlay, the
 * Day Panel or a popover, or switching the card's body, flushes nothing.
 */

import type { Due } from './due';
import type { Operation, Reason, TodoOps } from './ops';
import { ROW_BUTTON } from './row-body';
import type { TodoItem } from './store';

/** The cancel window's least length. */
export const TODO_GRACE_MS = 3_000;
/** The longest keyboard focus may hold the window open, from the press. */
export const TODO_GRACE_MAX_MS = 30_000;
/** How long a failed or uncertain check-off says so before the row shows the snapshot alone. */
export const SETTLED_CLEAR_MS = 15_000;

/** Where a check-off stands; idle intents are not kept. */
export type IntentState =
  'held' | 'sending' | 'acknowledged' | 'failed' | 'unconfirmed' | 'unknown';

/** A check-off or reopen in progress, as rows draw it. */
export interface Intent {
  readonly listId: string;
  readonly uid: string;
  /** The state it writes: a completion or a reopen. */
  readonly target: 'completed' | 'open';
  /** The dashboard card that made it, which flushes it when it goes away. */
  readonly cardId: string;
  readonly state: IntentState;
  /** Home Assistant's message, or why a gate refused it. */
  readonly reason?: Reason;
}

/** What a press can come to. */
export type PressResult = 'held' | 'canceled' | 'busy' | 'blocked' | 'ignored';

/** A press on a checkbox. */
export interface Press {
  readonly listId: string;
  readonly uid: string;
  /** What the row shows now, the item's state with any intent laid over it. */
  readonly current: 'completed' | 'open';
  readonly cardId: string;
  /** The store consumer that pressed, whose held check-offs end if it leaves this connection. */
  readonly by?: object;
  /** The checkbox pressed, whose keyboard focus holds the window open. */
  readonly checkbox?: Element;
  /** The starting card's own gates (`WriteRequest.gate`). */
  readonly gate?: () => Reason | null;
  /** Told when the check-off fails or is left uncertain, for the pressing surface to say so. */
  readonly settled?: (intent: Intent) => void;
}

/** What the ledger reads of its connection. */
export interface CheckoffHost {
  readonly ops: TodoOps;
  /** A list's latest items. */
  items(listId: string): readonly TodoItem[] | undefined;
  /** Whether a list's provider drops an item once it is completed. */
  dropsCompleted(listId: string): boolean;
  /** Whether a list's provider repeats its items, closing one by moving its due date on. */
  repeats(listId: string): boolean;
  /** Tells every card holding the list to draw again. */
  changed(listId: string): void;
}

interface Live extends Intent {
  state: IntentState;
  reason?: Reason;
  readonly pressedAt: number;
  readonly by?: object;
  readonly checkbox?: Element;
  readonly settledBy?: (intent: Intent) => void;
  op?: Operation;
  /** Ends the window now, sending; set while it is held. */
  endWindow?: () => void;
  timers: Array<ReturnType<typeof setTimeout>>;
  /** Takes the window's focus and modality listeners off again. */
  stopWatching?: () => void;
  /** The item's due as the write went out, which a repeating list's rollover moves forward. */
  dueAtSend?: Due;
  /**
   * Refused unsent because its list had no snapshot of its own yet, as one drawn from what an
   * earlier page kept (`cache.ts`): it says so until the list's first snapshot arrives.
   */
  loading?: boolean;
}

/**
 * Whether a due falls after another of its own kind: a repeating list's rollover. A due cleared,
 * moved back or changed in kind can't be told from an edit, so it is none.
 *
 * @param due - The due now
 * @param before - The due as the write went out
 * @returns Whether it does
 */
function movedOn(due: Due, before: Due | undefined): boolean {
  if (due.kind === 'date' && before?.kind === 'date') {
    return due.y * 10_000 + due.m * 100 + due.d > before.y * 10_000 + before.m * 100 + before.d;
  }
  return due.kind === 'datetime' && before?.kind === 'datetime' && due.at > before.at;
}

//-----------------------------------------------------------------------------
// INPUT MODALITY
//-----------------------------------------------------------------------------

/** Whether the last input on the page was a key rather than a pointer, while anything asks. */
export const modality = { keyboard: false };

const modalityWatchers = new Set<() => void>();
let modalityUsers = 0;

const onKey = () => {
  if (modality.keyboard) return;
  modality.keyboard = true;
  for (const watcher of [...modalityWatchers]) watcher();
};
const onPointer = () => {
  if (!modality.keyboard) return;
  modality.keyboard = false;
  for (const watcher of [...modalityWatchers]) watcher();
};

/**
 * Tracks the page's input modality while a to-do surface that draws checkboxes exists: the
 * document's `keydown` and `pointerdown`, in the capture phase, so a key a control stops is still
 * heard.
 *
 * @returns Stops tracking for this caller; the last to stop takes the listeners off
 */
export function trackModality(): () => void {
  if (modalityUsers++ === 0) {
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--modalityUsers === 0) {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
      modality.keyboard = false;
    }
  };
}

/**
 * The focused element, through every shadow root.
 *
 * @returns The element, or null
 */
export function deepActive(): Element | null {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/**
 * Whether an element is inside a dialog that has closed, across shadow roots: nowhere to be.
 *
 * @param element - The element
 * @returns Whether it is
 */
export function inClosedDialog(element: Element): boolean {
  for (let at: Element | null = element; at;) {
    const dialog = at.closest('dialog');
    if (dialog) return !dialog.open;
    const root = at.getRootNode();
    at = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

/**
 * The checkbox focus is on, if any, for `handOnRing` to know it went.
 *
 * @param target - What took focus
 * @returns The checkbox
 */
export const ringIn = (target: HTMLElement): HTMLElement | undefined =>
  target.matches('input.todo-ring') ? target : undefined;

/**
 * Moves the focus a checkbox lost by leaving a row that stays, as its list turned read-only, to the
 * row's details button. Not where focus has a place of its own by then.
 *
 * @param memo - What had focus last, and its checkbox, if any (`ringIn`), let go of once it went
 * @param row - Its row as drawn now
 * @param home - What holds focus where nothing in it does: the card's own target, or the panel
 */
export function handOnRing(
  memo: { ring?: HTMLElement } | undefined,
  row: Element | null,
  home: Element,
): void {
  if (!memo?.ring || memo.ring.isConnected) return;
  memo.ring = undefined;
  const active = deepActive();
  const lost = !active || active === document.body || active === home || inClosedDialog(active);
  if (lost) row?.querySelector<HTMLElement>(ROW_BUTTON)?.focus({ preventScroll: true });
}

//-----------------------------------------------------------------------------
// THE LEDGER
//-----------------------------------------------------------------------------

/** Every check-off on one connection. */
export class Checkoffs {
  private readonly intents = new Map<string, Live>();
  private flushing: (() => void) | null = null;

  constructor(private readonly host: CheckoffHost) {}

  /**
   * The intent on an item, if one is in progress.
   *
   * @param listId - The list
   * @param uid - The item
   * @returns The intent
   */
  of(listId: string, uid: string): Intent | undefined {
    return this.intents.get(`${listId}\n${uid}`);
  }

  /** Whether any intent is in progress, held or settling. */
  get size(): number {
    return this.intents.size;
  }

  /**
   * A press on an item's checkbox: a completion or a reopen held for the window, or, within it,
   * the cancel of the one held.
   *
   * @param press - The press
   * @returns What it came to
   */
  press(press: Press): PressResult {
    const key = `${press.listId}\n${press.uid}`;
    const existing = this.intents.get(key);
    if (existing?.state === 'held') {
      existing.op?.cancel();
      return 'canceled';
    }
    if (existing && (existing.state === 'sending' || existing.state === 'acknowledged')) {
      return 'ignored';
    }
    if (existing) this.drop(existing);

    const target: Intent['target'] = press.current === 'completed' ? 'open' : 'completed';
    const live: Live = {
      listId: press.listId,
      uid: press.uid,
      target,
      cardId: press.cardId,
      state: 'held',
      pressedAt: Date.now(),
      by: press.by,
      checkbox: press.checkbox,
      settledBy: press.settled,
      timers: [],
    };
    const shows = (item: TodoItem | undefined) => item !== undefined && item.state === target;
    // A repeating item is closed by moving its due date on and leaving it open: back open with a
    // later due than it had as the write went out, it was checked off.
    const rolledOn = (item: TodoItem) =>
      target === 'completed' &&
      item.state === 'open' &&
      movedOn(item.due, live.dueAtSend) &&
      this.host.repeats(press.listId);
    this.intents.set(key, live);
    const op = this.host.ops.start({
      listId: press.listId,
      uid: press.uid,
      service: 'update_item',
      data: { status: target === 'completed' ? 'completed' : 'needs_action' },
      bits: 4,
      confirms: (items) => {
        const item = items.find((each) => each.uid === press.uid);
        if (item) return shows(item) || rolledOn(item);
        // Gone after a completion was sent, on a provider that drops completed items. Seen while
        // sending, it is kept and confirms only once the write is acknowledged (`TodoOps.send`).
        return target === 'completed' && this.host.dropsCompleted(press.listId);
      },
      gate: () => {
        const item = this.host.items(press.listId)?.find((each) => each.uid === press.uid);
        if (shows(item)) return 'superseded';
        return press.gate?.() ?? null;
      },
      wait: () => this.window(live),
      onChange: (operation) => this.follow(live, operation),
    });
    live.op = op;
    if (op.outcome === 'busy') return 'busy';
    if (op.outcome === 'blocked') return op.reason === 'superseded' ? 'ignored' : 'blocked';
    this.watchFlush();
    this.host.changed(press.listId);
    return 'held';
  }

  /**
   * A snapshot of a list: a held intent whose item is gone, or already shows its target, ends
   * quietly with nothing sent; a failed or uncertain one clears once its item changes, and one
   * refused because the list was still loading clears with the snapshot that loads it, which says
   * nothing changed where it only confirms what the row showed.
   *
   * @param listId - The list
   * @param items - The snapshot
   * @param changed - The uids it added, changed or removed
   */
  snapshot(listId: string, items: readonly TodoItem[], changed: ReadonlySet<string>): void {
    for (const live of [...this.intents.values()]) {
      if (live.listId !== listId) continue;
      if (live.state === 'held') {
        const item = items.find((each) => each.uid === live.uid);
        if (!item || item.state === live.target) live.op?.cancel();
      } else if (live.state === 'failed' && live.loading) {
        this.drop(live);
      } else if (
        (live.state === 'failed' || live.state === 'unconfirmed' || live.state === 'unknown') &&
        changed.has(live.uid)
      ) {
        this.drop(live);
      }
    }
  }

  /**
   * Sends every held intent a card made at once, once, ending its window early whatever holds
   * it: the card went away. Without a card, every held intent on the page, as on `pagehide`.
   *
   * @param cardId - The card, or every card
   */
  flush(cardId?: string): void {
    for (const live of [...this.intents.values()]) {
      if (live.state === 'held' && (cardId === undefined || live.cardId === cardId)) {
        live.endWindow?.();
      }
    }
  }

  /**
   * Ends, unsent, every check-off a consumer holds here, and every one its dashboard card owns: it
   * left this connection for another, and nothing it pressed, or its overlay pressed, may go out
   * through one it no longer uses. A closed overlay's consumer is gone, so its check-offs are found
   * by their card. Another card's stay held. The pressing surface is told it was not saved.
   *
   * @param by - The consumer
   * @param cardId - The dashboard card it is, where it owns its check-offs
   */
  abandon(by: object, cardId?: string): void {
    for (const live of [...this.intents.values()]) {
      if (live.state !== 'held') continue;
      if (live.by !== by && (cardId === undefined || live.cardId !== cardId)) continue;
      live.op?.cancel();
      live.settledBy?.({ ...live, state: 'failed', reason: 'connection' });
    }
  }

  /** Ends every intent's timers and listeners; nothing more is sent. */
  dispose(): void {
    for (const live of [...this.intents.values()]) {
      live.op?.cancel();
      this.drop(live);
    }
  }

  /**
   * The cancel window: it ends at the later of {@link TODO_GRACE_MS} after the press and the moment
   * its checkbox loses keyboard focus, and never after {@link TODO_GRACE_MAX_MS}.
   *
   * @param live - The intent
   * @returns Resolves when the window ends
   */
  private window(live: Live): Promise<void> {
    return new Promise<void>((resolve) => {
      const end = () => {
        if (!live.endWindow) return;
        live.endWindow = undefined;
        live.stopWatching?.();
        live.stopWatching = undefined;
        resolve();
      };
      live.endWindow = end;
      const keyboardHeld = () =>
        modality.keyboard && !!live.checkbox?.isConnected && deepActive() === live.checkbox;
      live.timers.push(
        setTimeout(() => {
          if (!keyboardHeld()) {
            end();
            return;
          }
          const check = () => {
            if (!keyboardHeld()) end();
          };
          const checkbox = live.checkbox!;
          modalityWatchers.add(check);
          checkbox.addEventListener('focusout', end);
          live.stopWatching = () => {
            modalityWatchers.delete(check);
            checkbox.removeEventListener('focusout', end);
          };
          live.timers.push(setTimeout(end, TODO_GRACE_MAX_MS - TODO_GRACE_MS));
        }, TODO_GRACE_MS),
      );
    });
  }

  /**
   * Follows the intent's write as the coordinator moves it.
   *
   * @param live - The intent
   * @param op - Its write
   */
  private follow(live: Live, op: Operation): void {
    switch (op.outcome) {
      case 'waiting':
        return;
      case 'sending':
      case 'acknowledged':
        if (op.outcome === 'sending') {
          live.dueAtSend = this.host.items(live.listId)?.find((each) => each.uid === live.uid)?.due;
        }
        live.state = op.outcome;
        this.watchFlush();
        break;
      case 'confirmed':
      case 'busy':
        this.drop(live);
        return;
      case 'canceled':
        // Canceled by a second press, or by its item gone or already as asked: nothing to say. By
        // the coordinator, as the connection came back or the list was subscribed afresh, it was
        // never sent, and the row says so as a failed one does (spec §3.4, §15.3).
        if (op.reason === 'canceled') {
          this.drop(live);
          return;
        }
        this.settle(live, 'failed', op.reason);
        break;
      case 'blocked':
        if (op.reason === 'superseded') {
          this.drop(live);
          return;
        }
        live.loading = op.reason === 'lease';
        this.settle(live, 'failed', op.reason);
        break;
      case 'rejected':
        this.settle(live, 'failed', op.reason);
        break;
      case 'unknown':
      case 'unconfirmed':
        this.settle(live, op.outcome, op.reason);
        break;
    }
    this.host.changed(live.listId);
  }

  /**
   * Leaves an intent failed or uncertain, saying so for {@link SETTLED_CLEAR_MS}.
   *
   * @param live - The intent
   * @param state - How it settled
   * @param reason - Why
   */
  private settle(live: Live, state: IntentState, reason?: Reason): void {
    live.state = state;
    live.reason = reason;
    live.endWindow = undefined;
    live.stopWatching?.();
    // A window still to end, ended by a reconnect or a reload, watches nothing more.
    for (const timer of live.timers) clearTimeout(timer);
    live.timers = [];
    this.watchFlush();
    live.timers.push(setTimeout(() => this.drop(live), SETTLED_CLEAR_MS));
    live.settledBy?.(live);
  }

  /**
   * Forgets an intent: the row shows the snapshot alone again.
   *
   * @param live - The intent
   */
  private drop(live: Live): void {
    const key = `${live.listId}\n${live.uid}`;
    if (this.intents.get(key) !== live) return;
    this.intents.delete(key);
    for (const timer of live.timers) clearTimeout(timer);
    live.stopWatching?.();
    live.endWindow = undefined;
    this.watchFlush();
    this.host.changed(live.listId);
  }

  /**
   * Listens for `pagehide` and a hidden tab while any intent is held, and only then.
   */
  private watchFlush(): void {
    const held = [...this.intents.values()].some((live) => live.state === 'held');
    if (held && !this.flushing) {
      const onHide = () => this.flush();
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') this.flush();
      };
      window.addEventListener('pagehide', onHide);
      document.addEventListener('visibilitychange', onVisibility);
      this.flushing = () => {
        window.removeEventListener('pagehide', onHide);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    } else if (!held && this.flushing) {
      this.flushing();
      this.flushing = null;
    }
  }
}
