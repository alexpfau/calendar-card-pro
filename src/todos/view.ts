/**
 * The To-dos view (spec §7): Reminders for a card, the card's whole body. Where the card is at
 * least 720 px wide and its body at least 360 px tall, a rail of Today, Scheduled, All and
 * Completed above My Lists, and a pane; elsewhere, or with the rail folded, one pane whose title
 * opens the same choices as a menu. All is a board of list cards; a list has its add row, its open
 * items and its Completed fold.
 *
 * It opens on All the first time on a device, then where a viewer last chose (spec §7.8), and never
 * changes destination by itself. A row checked here keeps its place, dimmed, until its write has
 * settled and the pane has been idle for 5 s (spec §7.7).
 *
 * Rows drag (backlog item 460, `drag.ts`, `reorder.ts`): an undated open row reorders among the
 * undated rows of its list's pane or board card, through `todo/item/move` where the list reports
 * bit 8, and any row Move takes (spec §12.1) drops onto a rail list or another list's board card.
 * Alt+ArrowUp or Alt+ArrowDown picks a row up for the keyboard. The sidebar and the calendar's
 * layouts draw no drag.
 */

import type { TemplateResult } from 'lit';

import { sharedAdd } from './add';
import { createAddRows } from './add-row';
import { type BoardMetrics, boardColumns, boardFloor, columnsFit, planBoard } from './board-plan';
import { type PressResult, deepActive, inClosedDialog, modality } from './checkoff';
import { type DragSource, type Drop, attachDrag } from './drag';
import {
  ICON_ALL,
  ICON_CHEVRON,
  ICON_COMPLETED,
  ICON_MENU,
  ICON_PLUS,
  ICON_SCHEDULED,
  ICON_TODAY,
} from './icons';
import type { TodoSurfaceHandle } from './kit';
import {
  type Destination,
  type KeptRow,
  type ListModel,
  type Model,
  type RowModel,
  boardRows,
  completedRows,
  defaultList,
  offersDates,
  openRows,
  railCounts,
  scheduledRows,
  settled,
  todayRows,
} from './model';
import { moveOffer, moveText, repeats } from './move';
import type { AddOperation, Operation } from './ops';
import { type AddSeed, addSession, checkoffText, itemSession, reasonText } from './popover';
import {
  type Grab,
  type PendingMove,
  applyMoves,
  canReorder,
  grabOrder,
  inOrder,
  lossless,
  moveGrab,
  previousFor,
} from './reorder';
import { encodeId, inFlight, rowTemplate, whenEnded } from './row';
import type { Session } from './session';
import {
  countText,
  dueText,
  fill,
  monthDay,
  relativeDay,
  scheduledGroup,
  scheduledHeading,
  timeText,
} from './text';
import { WRITES_FROM, atLeast, parseVersion } from './version';
import { type ClearProgress, clearCompleted, reorderWrite } from './writes';
import type { TodoPopoverSession } from '../interaction/popover-model';
import type { MenuParts } from '../rendering/menu';

/** The width from which the rail can show (spec §7.2). */
export const RAIL_MIN_WIDTH = 720;
/** The body height from which two panes show; below it, one scroller (spec §7.9). */
export const RAIL_MIN_HEIGHT = 360;
/** How long the pane stays idle before a settled checked row folds (spec §7.7). */
export const FOLD_IDLE_MS = 5_000;
/** How recently a row must have moved for a press on it to be ignored (R3-02). */
export const MOVED_GUARD_MS = 500;
/** How many rows a destination or group mounts at a time (spec §7.6). */
export const PAGE_ROWS = 30;

/** The title menu's parts for the card's menu controller. */
const MENU_PARTS: MenuParts = {
  kind: 'todos',
  surface: 'layout-menu-surface',
  page: 'layout-menu-page',
};

/** What the All board measures, from its pane and its probes (backlog item 545). */
interface BoardReadings extends BoardMetrics {
  /** The pane's height, which the board has where the card's height is its own. */
  readonly room: number;
  /** The pane's width, its scrollbar included, so one appearing never changes the columns. */
  readonly width: number;
  /** The board's gap between columns. */
  readonly columnGap: number;
  /** A row of one line, of two (its due), and of three (a status line under them). */
  readonly row1: number;
  readonly row2: number;
  readonly row3: number;
}

/** The To-dos view's handle, with what `◧` and the toolbar's + reach. */
export interface ViewSurface extends TodoSurfaceHandle {
  /** Where the pane is. */
  destination(): Destination;
  /** Whether the rail can show: wide enough, and a body tall enough where measured. */
  railFits(): boolean;
  railOpen(): boolean;
  toggleRail(): void;
  /** The toolbar's + while the view shows: the add form seeded by the destination. */
  add(anchor?: Element): void;
  /**
   * A handoff from the sidebar (spec §8.7): this destination, focus to the pane's title; the card
   * remembers it with the body, in one write.
   */
  handoff(destination: string): void;
  /** Whether a list can take a new to-do. */
  canAdd(): boolean;
}

/**
 * Makes the To-dos view for a host.
 *
 * @param session - The host's session
 * @returns The view
 */
export function createView(session: Session, handedTo?: string): ViewSurface {
  const { host, kit } = session;
  const { html, nothing, repeat } = kit.lit;
  const stored = session.stored();
  const known = (value: unknown): value is Destination =>
    value === 'today' ||
    value === 'scheduled' ||
    value === 'all' ||
    value === 'completed' ||
    (typeof value === 'string' && value.startsWith('list:'));
  // The first time on a device, and in the editor's preview, All (spec §7.8, R2-4).
  let destination: Destination =
    !host.inert() && known(stored.destination) ? stored.destination : 'all';
  let bodyHeight: number | null = null;
  let observer: ResizeObserver | undefined;
  let observed: Element | undefined;
  /** The frame that draws once the body's height moved the choice of panes. */
  let redrawFrame: number | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let popoverOpen = false;
  /** What the All board last measured: kept across bodies, so a return draws its plan at once. */
  let boardReadings: BoardReadings | undefined;
  /** The board's plan as last drawn, held while the viewer works in the pane (backlog item 545). */
  let boardPlan:
    | {
        readonly lists: string;
        readonly columns: number;
        readonly counts: ReadonlyMap<string, number>;
      }
    | undefined;
  /** The sizes the board's observer last reported, by what each element measures. */
  const boardSizes = new Map<Element, { inline: number; block: number }>();
  let boardObserver: ResizeObserver | undefined;
  const boardObserved = new Set<Element>();
  /** Cancels the board's reading asked for in the next frame, by the API that asked for it. */
  let cancelBoardFrame: (() => void) | undefined;
  /** Whether a pointer is down in the view, which holds the board's plan. */
  let pointerDown = false;
  /** Until when the board's plan stays held after the viewer last pressed, typed or dragged. */
  let quietUntil = 0;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  /** The rail's one Tab stop where the arrows left it; the selected choice until they move it. */
  let railStop: Destination | undefined;
  let confirming: { listId: string; uids: string[] } | undefined;
  let focusMemo: { key: string; group: string; order: string[] } | undefined;
  /** Whether focus was in the rail, which hands it to the title menu when the rail goes. */
  let railFocused = false;
  /** Whether a handoff asked for the pane's title to take focus once drawn (spec §8.7). */
  let focusTitle = false;
  let restoreScroll = true;
  let changes = 0;
  const kept = new Map<string, KeptRow>();
  const unfolded = new Set<string>();
  const pages = new Map<string, number>();
  const clears = new Map<string, ClearProgress>();
  const positions = new Map<string, string>();
  const movedAt = new Map<string, number>();
  const scroll = new Map<string, number>();
  /**
   * The order a reorder on its way draws, by list, until a snapshot after Home Assistant's answer
   * shows the list as it is: the snapshot's sequence when the answer came.
   */
  const pendingMoves = new Map<string, PendingMove & { answeredAt?: number }>();
  /** The row the keyboard holds (backlog item 460). */
  let grab: Grab | undefined;
  /** A Space that dropped the held row: its keyup would click the row open. */
  let spaceDropped = false;
  /**
   * The row whose details button held focus as the pane was last drawn: a render that moves it in
   * the DOM, as a drop or a snapshot reordering the list does, takes focus from it, which goes back.
   */
  let focusedRow: string | undefined;
  /** What a drop that did not land says under the pane's title, until the next press. */
  let notice: string | undefined;
  /** Whether a pointer holds a row lifted. */
  let dragging = false;
  let drag:
    | {
        readonly surface: HTMLElement;
        readonly detach: () => void;
        readonly swallow: () => void;
      }
    | undefined;
  const stopModality = session.trackModality();
  // Its sends reach the add form, which `openAdd` below opens.
  const addRows = createAddRows({
    session,
    openAdd: (seed, anchor, added) => openAdd(seed, anchor, added),
    changes: () => changes,
  });

  const watch = () => {
    changes += 1;
    // Answered, and a snapshot since: the list is drawn as Home Assistant has it.
    for (const [listId, drawn] of [...pendingMoves]) {
      if (
        drawn.answeredAt !== undefined &&
        (session.consumer.list(listId)?.seq ?? 0) > drawn.answeredAt
      ) {
        pendingMoves.delete(listId);
      }
    }
    // A pending row left uncertain goes once the list next changes (spec §3.5).
    addRows.prune(changes);
  };
  session.watchers.add(watch);

  const strings = () => session.strings();
  const root = () => host.root()?.querySelector<HTMLElement>('.todo-view-surface') ?? null;

  const railFits = () =>
    (host.width() ?? 0) >= RAIL_MIN_WIDTH && (bodyHeight === null || bodyHeight >= RAIL_MIN_HEIGHT);

  /** Draws in the next frame, once however often it is asked (the body's observer). */
  const redrawSoon = () => {
    if (redrawFrame !== undefined) return;
    redrawFrame = requestAnimationFrame(() => {
      redrawFrame = undefined;
      host.requestUpdate();
    });
  };
  /** Lets go of that frame: a draw since has drawn the panes, or the view went. */
  const cancelRedraw = () => {
    if (redrawFrame !== undefined) cancelAnimationFrame(redrawFrame);
    redrawFrame = undefined;
  };

  /** Lets go of every settled kept row: leaving a destination, folding the rail, switching body. */
  const releaseSettled = (model: Model) => {
    for (const key of [...kept.keys()]) {
      const row = findRow(model, key);
      if (!row || !inFlight(row)) kept.delete(key);
    }
  };

  /**
   * Chooses a destination: a viewer's choice or a handoff, remembered on the device.
   *
   * @param next - The destination
   * @param announce - Whether to say it in the status region
   * @param remember - Whether to remember it here; a handoff's is remembered with the body
   */
  const choose = (next: Destination, announce = true, remember = true) => {
    if (host.inert()) return;
    const model = session.model();
    railStop = undefined;
    if (next !== destination) {
      releaseSettled(model);
      destination = next;
      boardPlan = undefined;
      restoreScroll = true;
      notice = undefined;
      if (grab) putBack(false);
      // A new pane is drawn where the viewer looked, not shifted under a press (R3-02).
      positions.clear();
      movedAt.clear();
    }
    if (remember) host.store({ destination: next });
    if (announce) {
      const count = paneCount(model, next);
      host.announce(
        session.inDirection(
          `${destinationName(model, next)}, ${countText(strings().todoCount, host.language(), count ?? 0)}`,
        ),
      );
    }
    host.requestUpdate();
  };

  /**
   * A handoff into a destination (spec §8.7): chosen and remembered, focus to the pane's title.
   * One naming a Today or Scheduled the card does not offer draws All (`render`).
   *
   * @param next - The destination
   * @param remember - Whether to remember it here
   */
  const handoff = (next: Destination, remember = true) => {
    focusTitle = true;
    choose(next, false, remember);
  };
  // Made by a handoff from the sidebar: its destination, focus to the pane's title.
  if (handedTo !== undefined && known(handedTo) && !host.inert()) {
    destination = handedTo;
    focusTitle = true;
  }

  /** `◧` in this body: the card's left column, the calendar's sidebar with it (spec §7.2). */
  const toggleRail = () => {
    if (host.inert()) return;
    releaseSettled(session.model());
    host.toggleLeft();
  };

  const destinationName = (model: Model, at: Destination): string => {
    const s = strings();
    if (at === 'today') return relativeDay(host.language(), 0);
    if (at === 'scheduled') return s.scheduled;
    if (at === 'all') return s.all;
    if (at === 'completed') return s.completed;
    return model.lists.find((list) => `list:${list.id}` === at)?.name ?? '';
  };

  const paneCount = (model: Model, at: Destination): number | undefined => {
    const counts = railCounts(model);
    if (at === 'today') return counts.today;
    if (at === 'scheduled') return counts.scheduled;
    if (at === 'all') return counts.all;
    if (at === 'completed') return undefined;
    const list = model.lists.find((each) => `list:${each.id}` === at);
    return list?.available ? list.openCount : undefined;
  };

  //---------------------------------------------------------------------------
  // WRITES AND POPOVERS
  //---------------------------------------------------------------------------

  /**
   * A press on a row's checkbox: the deferred check-off of §13.1, keeping the row in place.
   *
   * @param ev - The click
   * @param row - The row
   * @param side - Whether it was drawn among open or completed rows
   */
  const press = (ev: MouseEvent, row: RowModel, side: 'open' | 'done') => {
    const box = ev.currentTarget as HTMLInputElement;
    const intent = row.intent;
    // A row whose place changed a moment ago is not where the finger aimed (R3-02).
    const moved = Date.now() - (movedAt.get(row.key) ?? -Infinity) < MOVED_GUARD_MS;
    if (
      host.inert() ||
      moved ||
      !row.item.uid ||
      intent?.state === 'sending' ||
      intent?.state === 'acknowledged'
    ) {
      ev.preventDefault();
      return;
    }
    const checkoffs = session.consumer.checkoffs;
    const result: PressResult =
      checkoffs?.press({
        listId: row.listId,
        uid: row.item.uid,
        current: row.done ? 'completed' : 'open',
        cardId: host.cardId,
        by: session.consumer,
        checkbox: box,
        gate: session.gate(row.listId),
        settled: (settledIntent) =>
          host.announce(
            session.inDirection(`${row.item.summary}: ${checkoffText(settledIntent, strings())}`),
          ),
      }) ?? 'ignored';
    // Kept by what it was when first pressed, so a later press on it moves nothing either.
    if (result === 'held' && !kept.has(row.key)) {
      kept.set(
        row.key,
        side === 'open' ? { side, due: row.due } : { side, completedAt: row.item.completedAt },
      );
    }
    if (result !== 'held' && result !== 'canceled') box.checked = row.done;
    touch();
    host.requestUpdate();
  };

  /**
   * Opens a row's details popover beside its details button.
   *
   * @param row - The row
   * @param anchor - Its details button
   * @param moveTo - A list already chosen in its List row, as a drop onto that list opens it
   */
  const openItem = (row: RowModel, anchor: Element, moveTo?: string) => {
    if (host.inert()) return;
    popoverOpen = true;
    host.openPopover(
      ended(itemSession(session, row.listId, row.key, () => host.requestUpdate(), moveTo)),
      anchor,
    );
  };

  /**
   * A popover session that tells the pane when it ends, so the fold timer waits no longer.
   *
   * @param inner - The session
   * @returns The same session
   */
  const ended = (inner: TodoPopoverSession): TodoPopoverSession =>
    whenEnded(inner, () => {
      popoverOpen = false;
      touch();
      host.requestUpdate();
    });

  /**
   * Opens the add form, seeded.
   *
   * @param seed - Its list, due and title
   * @param anchor - What opened it
   * @param added - Told once Home Assistant took the add
   */
  const openAdd = (seed: AddSeed, anchor?: Element, added?: (add: AddOperation) => void) => {
    if (host.inert()) return;
    popoverOpen = true;
    host.openPopover(ended(addSession(session, seed, added)), anchor);
  };

  /**
   * The add form from the toolbar's +, seeded by the destination (spec §7.10): a list's own with
   * no due, today on Today, tomorrow on Scheduled, the default list otherwise. In To-do mode, with
   * the switch where the card can add an event too, which then starts on the due day or today,
   * and remembers no mode (spec §10.1, §10.3).
   *
   * @param anchor - What opened it
   */
  const addHere = (anchor?: Element) => {
    const model = session.model();
    const list = defaultList(model, destination);
    if (!list) return;
    const now = new Date();
    const day = (offset: number) => ({
      kind: 'date' as const,
      y: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getFullYear(),
      m: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getMonth() + 1,
      d: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getDate(),
    });
    const due =
      destination === 'today'
        ? day(0)
        : destination === 'scheduled'
          ? day(1)
          : ({ kind: 'none' } as const);
    if (host.inert()) return;
    const start = due.kind === 'date' ? new Date(due.y, due.m - 1, due.d) : now;
    const shared = host.addsEvents()
      ? sharedAdd(
          session,
          {
            day: start,
            seeded: due.kind !== 'none',
            events: true,
            list: list.id,
            due,
            mode: 'todo',
          },
          ended,
        )
      : undefined;
    if (shared) {
      popoverOpen = true;
      host.openShared(shared, start, anchor);
      return;
    }
    openAdd({ listId: list.id, due, seeded: due.kind !== 'none' }, anchor);
  };

  /**
   * Opens the confirmation of Remove Completed Items, freezing the candidates shown (spec §3.7).
   *
   * @param list - The list
   * @param rows - Its completed rows, the whole group
   */
  const askClear = (list: ListModel, rows: readonly RowModel[]) => {
    confirming = {
      listId: list.id,
      uids: rows.flatMap((row) => (row.item.uid && row.item.identity ? [row.item.uid] : [])),
    };
    host.requestUpdate();
    void Promise.resolve().then(() =>
      root()?.querySelector<HTMLElement>('.todo-confirm .todo-confirm-cancel')?.focus(),
    );
  };

  const runClear = (list: ListModel) => {
    const ops = session.consumer.ops;
    const frozen = confirming;
    confirming = undefined;
    if (!ops || !frozen || frozen.listId !== list.id) return;
    // The confirmation goes, Clear is disabled while the run lasts and its group may go with the
    // items: the pane's title is what stays, so focus goes there rather than to the page. In one
    // pane that is the title menu's button, inside the heading; in two, the heading itself.
    void Promise.resolve().then(() =>
      (
        root()?.querySelector<HTMLElement>('.todo-title-menu') ??
        root()?.querySelector<HTMLElement>('#todo-pane-title[tabindex]')
      )?.focus({ preventScroll: true }),
    );
    void clearCompleted(
      ops,
      () => session.consumer.list(list.id)?.items ?? [],
      list.id,
      frozen.uids,
      session.gate(list.id, 'allow_delete'),
      (progress) => {
        clears.set(list.id, progress);
        host.announce(
          session.inDirection(
            fill(strings().clearProgress, { done: progress.done, total: progress.total }),
          ),
        );
        host.requestUpdate();
      },
    );
  };

  //---------------------------------------------------------------------------
  // THE FOLD TIMER (spec §7.7)
  //---------------------------------------------------------------------------

  /**
   * Something happened in the pane: the fold waits for 5 s of quiet again, and so does the board's
   * plan, which is made anew once they pass.
   */
  function touch(): void {
    if (disposed) return;
    quietUntil = Date.now() + FOLD_IDLE_MS;
    clearTimeout(quiet);
    // Whatever the press chose, All included: the plan held until then is made anew after.
    quiet = setTimeout(() => {
      quiet = undefined;
      if (destination === 'all') host.requestUpdate();
    }, FOLD_IDLE_MS);
    clearTimeout(idle);
    if (!kept.size) return;
    idle = setTimeout(fold, FOLD_IDLE_MS);
  }

  /** The pointer down in the view is up: the board's plan waits 5 s more. */
  const stopPointer = () => {
    if (!pointerDown) return;
    pointerDown = false;
    document.removeEventListener('pointerup', stopPointer, true);
    document.removeEventListener('pointercancel', stopPointer, true);
    touch();
  };

  /**
   * Whether the board's plan is held, as the sidebar's is (spec §6.6): a pointer down, keyboard
   * focus in the pane, a popover, a drag, a row kept in place, or less than 5 s since the last of
   * them. Focus a tap left behind does not hold it.
   *
   * @returns Whether it is
   */
  const boardHeld = () => {
    const active = deepActive();
    const pane = root()?.querySelector('.todo-pane');
    return (
      pointerDown ||
      popoverOpen ||
      dragging ||
      !!grab ||
      kept.size > 0 ||
      (modality.keyboard && !!active && !!pane?.contains(active)) ||
      Date.now() < quietUntil
    );
  };

  /** The pane was quiet: settled kept rows fold, unless their group holds the viewer's work. */
  function fold(): void {
    idle = undefined;
    // A row held by a drag or the keyboard is the viewer's work: nothing moves under it.
    if (dragging || grab) {
      idle = setTimeout(fold, FOLD_IDLE_MS);
      return;
    }
    const model = session.model();
    const active = deepActive();
    const surface = root();
    const busyGroup =
      surface && active && surface.contains(active)
        ? active.closest<HTMLElement>('[data-group]')?.dataset.group
        : undefined;
    const working =
      popoverOpen ||
      (busyGroup !== undefined &&
        (modality.keyboard || active?.matches('input:not([type="checkbox"]), textarea')));
    let waiting = false;
    for (const key of [...kept.keys()]) {
      const row = findRow(model, key);
      if (row && inFlight(row)) {
        waiting = true;
        continue;
      }
      const group = surface
        ?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
        ?.closest<HTMLElement>('[data-group]')?.dataset.group;
      if (working && (popoverOpen || group === busyGroup)) {
        waiting = true;
        continue;
      }
      kept.delete(key);
    }
    if (waiting) idle = setTimeout(fold, FOLD_IDLE_MS);
    host.requestUpdate();
  }

  //---------------------------------------------------------------------------
  // DRAG AND DROP (backlog item 460)
  //---------------------------------------------------------------------------

  /**
   * A row's uid, read off its key.
   *
   * @param key - The key
   * @returns The uid, or undefined for a row named by its place
   */
  const uidOf = (key: string): string | undefined =>
    key.startsWith('uid\n') ? key.slice(key.indexOf('\n', 4) + 1) : undefined;

  /**
   * A list's own order as drawn: the snapshot's, with every reorder still on its way applied.
   *
   * @param list - The list
   * @returns Its items' uids
   */
  const ownOrder = (list: ListModel): readonly string[] => {
    const drawn = pendingMoves.get(list.id);
    return applyMoves(
      list.rows.flatMap((row) => (row.item.uid ? [row.item.uid] : [])),
      drawn ? [drawn] : [],
    );
  };

  /**
   * A list's open rows in the order drawn: a reorder on its way shows before a snapshot does.
   *
   * @param list - The list
   * @param rows - Its open rows, as `openRows` orders them
   * @returns The rows
   */
  const drawnOrder = (list: ListModel, rows: RowModel[]): RowModel[] =>
    pendingMoves.has(list.id) ? inOrder(rows, ownOrder(list)) : rows;

  /**
   * Whether a row can take a place of its own in its list from here: `canReorder`, with nothing
   * holding it, its check-off settled, and the card not edited.
   *
   * @param list - Its list
   * @param row - The row
   * @returns Whether it can
   */
  const reorderable = (list: ListModel, row: RowModel): boolean =>
    !host.inert() &&
    !inFlight(row) &&
    canReorder(list, row, session.todos()) &&
    !session.consumer.ops?.busy(list.id, row.item.uid!);

  /**
   * The rows of a run drawn in a group's rows: its undated ones, of one list, in the order drawn.
   *
   * @param container - The group's `.todo-rows`
   * @param listId - The list
   * @returns The rows
   */
  const runRows = (container: Element, listId: string): HTMLElement[] => {
    const model = session.model();
    return [...container.querySelectorAll<HTMLElement>(':scope > [data-key]')].filter((each) => {
      const row = findRow(model, each.dataset.key!);
      return !!row && row.listId === listId && !!row.item.uid && row.item.due.kind === 'none';
    });
  };

  /**
   * The rows of the group a key is drawn in, and the group's rows container.
   *
   * @param group - The group's key
   * @returns Its `.todo-rows`
   */
  const rowsOf = (group: string): HTMLElement | null =>
    root()?.querySelector<HTMLElement>(`.todo-rows[data-group="${CSS.escape(group)}"]`) ?? null;

  /**
   * Says why a reorder did not land, where it is announced and under the pane's title.
   *
   * @param text - The words
   */
  const sayNotice = (text: string) => {
    notice = text;
    session.announce(text);
    host.requestUpdate();
  };

  /**
   * Sends a reorder (`todo/item/move`), drawn at once until Home Assistant's answer and a snapshot
   * after it: a refusal, or no snapshot confirming it, puts the row back where the list has it,
   * and says so. A list takes one reorder at a time, from any card on the page
   * (`TodoOps.reordering`), a second only once the first has settled.
   *
   * @param list - The list
   * @param row - The row moved
   * @param previous - The uid it follows, or null for first
   */
  const reorder = (list: ListModel, row: RowModel, previous: string | null) => {
    const ops = session.consumer.ops;
    const uid = row.item.uid;
    if (!ops || !uid || ops.reordering(list.id)) return;
    const drawn: PendingMove & { answeredAt?: number } = { uid, previous };
    pendingMoves.set(list.id, drawn);
    let done = false;
    const settle = (op: Operation) => {
      if (done) return;
      if (op.outcome === 'acknowledged') {
        drawn.answeredAt ??= session.consumer.list(list.id)?.seq ?? 0;
        return;
      }
      if (op.outcome === 'waiting' || op.outcome === 'sending') return;
      done = true;
      if (pendingMoves.get(list.id) === drawn) pendingMoves.delete(list.id);
      if (op.outcome !== 'confirmed') {
        const s = strings();
        const why =
          op.outcome === 'unknown' || op.outcome === 'unconfirmed'
            ? s.notConfirmed
            : fill(s.saveFailed, { reason: reasonText(op.reason, s) }).trim();
        sayNotice(`${row.item.summary}: ${why}`);
      }
      host.requestUpdate();
    };
    const op = ops.start({
      ...reorderWrite(
        list.id,
        uid,
        previous,
        () => session.consumer.list(list.id)?.items ?? [],
        session.gate(list.id, 'allow_edit'),
      ),
      onChange: settle,
    });
    settle(op);
    host.requestUpdate();
  };

  /**
   * A row dropped onto another list: moved there at once where that list keeps all it holds and
   * its own does not repeat it; otherwise its details open with that list chosen, where what the
   * list cannot keep is said and Save confirms (spec §12.2).
   *
   * @param row - The row
   * @param targetId - The list it was dropped on
   * @param anchor - Its details button, beside which details open
   */
  const dropOnList = (row: RowModel, targetId: string, anchor: Element) => {
    const model = session.model();
    const uid = row.item.uid;
    const source = model.lists.find((each) => each.id === row.listId);
    const offer = moveOffer(model, row, session.todos(), {
      busy: !!uid && !!session.consumer.ops?.busy(row.listId, uid),
      inert: host.inert(),
    });
    const target =
      offer.kind === 'move' ? offer.targets.find((each) => each.id === targetId) : undefined;
    if (!uid || !source || !target) return;
    if (!lossless(row, target) || repeats(host.hass(), row.listId)) {
      openItem(row, anchor, target.id);
      return;
    }
    const names = { source: source.name, target: target.name };
    const { summary, due, description } = row.item;
    const moving = session.move(
      row.listId,
      uid,
      target.id,
      { summary, due, description },
      (each) => {
        if (each.step !== 'done') return;
        const line = moveText(each.outcome, strings(), names);
        const said = each.error ? `${line} ${each.error}` : line;
        if (each.outcome === 'moved') session.announce(said);
        else sayNotice(said);
        host.requestUpdate();
      },
    );
    if (!moving) sayNotice(strings().moveNotStarted);
    host.requestUpdate();
  };

  /** What the pointer may do with a row it presses (`drag.ts`). */
  const dragSource = (element: HTMLElement): DragSource | undefined => {
    if (host.inert() || grab) return undefined;
    const model = session.model();
    const row = findRow(model, element.dataset.key ?? '');
    const list = row && model.lists.find((each) => each.id === row.listId);
    const uid = row?.item.uid;
    if (!row || !list || !uid || inFlight(row) || session.consumer.ops?.busy(list.id, uid)) {
      return undefined;
    }
    const container = element.parentElement;
    const group = container?.dataset.group;
    // Completed rows go nowhere, one reopened there and kept in its place among them included.
    if (!group || group.startsWith('completed:') || group.startsWith('fold:')) return undefined;
    let run: DragSource['run'];
    if (
      container &&
      (group === `list:${list.id}` || group === `board:${list.id}`) &&
      !session.consumer.ops?.reordering(list.id) &&
      reorderable(list, row)
    ) {
      const rows = runRows(container, list.id);
      if (rows.length > 1 && rows.includes(element)) run = { rows, container };
    }
    // Only the lists drawn as somewhere to drop it: the rail's, and the board's other cards.
    const offer = moveOffer(model, row, session.todos(), { busy: false, inert: false });
    const drawn = new Set(
      [
        ...(root()?.querySelectorAll<HTMLElement>(
          '.todo-rail-row[data-at^="list:"], .todo-board-card[data-group^="board:"]',
        ) ?? []),
      ].map((each) => each.dataset.at?.slice(5) ?? each.dataset.group?.slice(6) ?? ''),
    );
    const lists = new Set(
      offer.kind === 'move'
        ? offer.targets.map((each) => each.id).filter((id) => drawn.has(id))
        : [],
    );
    return run || lists.size ? { key: row.key, listId: list.id, run, lists } : undefined;
  };

  /**
   * Whether a lifted row's run is drawn as it was when pressed (`drag.ts`): the same rows, in the
   * same order, still on the page.
   *
   * @param source - What the row was pressed with
   * @returns Whether it is
   */
  const dragCurrent = (source: DragSource): boolean => {
    if (!source.run) return true;
    const { rows, container } = source.run;
    const now = container.isConnected ? runRows(container, source.listId) : [];
    return now.length === rows.length && now.every((each, index) => each === rows[index]);
  };

  /** A row the pointer let go of (`drag.ts`). */
  const dragDrop = (source: DragSource, dropped: Drop) => {
    const model = session.model();
    const row = findRow(model, source.key);
    const list = row && model.lists.find((each) => each.id === row.listId);
    const uid = row?.item.uid;
    if (!row || !list || !uid) return;
    const element = root()?.querySelector<HTMLElement>(
      `[data-key="${CSS.escape(source.key)}"] .todo-body`,
    );
    if (dropped.kind === 'list') {
      if (element) dropOnList(row, dropped.listId, element);
      return;
    }
    if (!source.run || !reorderable(list, row)) return;
    const run = source.run.rows.flatMap((each) => uidOf(each.dataset.key ?? '') ?? []);
    const previous = previousFor(ownOrder(list), uid, run, dropped.at);
    if (previous === undefined) return;
    // Another card's reorder of the list went out since this row was lifted: it goes back, and
    // says so, as the keyboard's does.
    if (session.consumer.ops?.reordering(list.id)) {
      const rows = [...source.run.container.querySelectorAll<HTMLElement>(':scope > [data-key]')];
      session.announce(
        fill(strings().reorderPutBack, {
          title: row.item.summary,
          position: rows.findIndex((each) => each.dataset.key === row.key) + 1,
          total: rows.length,
        }),
      );
      return;
    }
    reorder(list, row, previous);
  };

  /**
   * Draws the held row where the keyboard put it: by CSS `order`, so the focused button is never
   * taken out of the DOM, which would drop its focus.
   */
  const showGrab = () => {
    if (!grab) return;
    const container = rowsOf(grab.group);
    if (!container) return;
    const children = [...container.children] as HTMLElement[];
    const rows = children.filter((each) => each.dataset.key !== undefined);
    const preview = grabOrder(grab);
    const slots = rows.flatMap((each, index) =>
      grab!.run.includes(uidOf(each.dataset.key!) ?? '') ? [index] : [],
    );
    rows.forEach((each, index) => {
      const uid = uidOf(each.dataset.key!) ?? '';
      const slot = grab!.run.includes(uid) ? slots[preview.indexOf(uid)] : index;
      each.style.order = String(slot);
      if (each.dataset.key === grab!.key) each.setAttribute('data-grabbed', '');
      else each.removeAttribute('data-grabbed');
    });
    // "+N more" stays last.
    for (const each of children)
      if (each.dataset.key === undefined) each.style.order = '2147483647';
  };

  /**
   * Draws a group's rows in their own order again.
   *
   * @param group - The group's key
   */
  const clearGrab = (group: string) => {
    for (const each of (rowsOf(group)?.children ?? []) as Iterable<HTMLElement>) {
      each.style.order = '';
      each.removeAttribute('data-grabbed');
    }
  };

  /**
   * Where a held row stands among the rows drawn in its group, counting from one.
   *
   * @param held - The grab
   * @param at - Its place in its run
   * @returns Its position and how many rows the group draws
   */
  const grabPlace = (held: Grab, at: number): { position: number; total: number } => {
    const container = rowsOf(held.group);
    const rows = [...(container?.querySelectorAll<HTMLElement>(':scope > [data-key]') ?? [])];
    const before = rows.findIndex((each) => held.run.includes(uidOf(each.dataset.key!) ?? ''));
    return { position: Math.max(0, before) + at + 1, total: rows.length };
  };

  /**
   * Where the held row stands: "Milk, position 3 of 8."
   *
   * @param held - The grab
   * @param at - Its place in its run
   * @returns The words
   */
  const grabPosition = (held: Grab, at: number): string =>
    fill(strings().reorderPosition, {
      title: findRow(session.model(), held.key)?.item.summary ?? '',
      ...grabPlace(held, at),
    });

  /**
   * Puts the held row back where it was picked up, writing nothing, and says so.
   *
   * @param say - Whether to say it: not where the pane it was in has gone
   */
  function putBack(say: boolean): void {
    const held = grab;
    if (!held) return;
    grab = undefined;
    clearGrab(held.group);
    if (say) {
      session.announce(
        fill(strings().reorderPutBack, {
          title: findRow(session.model(), held.key)?.item.summary ?? '',
          ...grabPlace(held, held.from),
        }),
      );
    }
    host.requestUpdate();
  }

  /** Drops the held row where the keyboard put it: one reorder, or nothing where it did not move. */
  const dropGrab = () => {
    const held = grab;
    if (!held) return;
    grab = undefined;
    clearGrab(held.group);
    const model = session.model();
    const row = findRow(model, held.key);
    const list = row && model.lists.find((each) => each.id === row.listId);
    // A reorder of the list still on its way: this one would be worked out from an order about to
    // change, so it goes back.
    if (list && session.consumer.ops?.reordering(list.id)) {
      grab = held;
      putBack(true);
      return;
    }
    if (row && list && held.at !== held.from && reorderable(list, row)) {
      const previous = previousFor(ownOrder(list), held.uid, held.run, held.at);
      if (previous !== undefined) reorder(list, row, previous);
    }
    session.announce(grabPosition(held, held.at));
    host.requestUpdate();
  };

  /**
   * The keyboard's grab (backlog item 460): Alt+ArrowUp or Alt+ArrowDown on a row picks it up and
   * moves it a place; while held, the arrows move it, Home and End to the ends of its run, Space
   * or Enter drops it, and Escape puts it back. Focus leaving it puts it back as well.
   *
   * @param ev - The key
   */
  const grabKeys = (ev: KeyboardEvent) => {
    const body = (ev.target as Element | null)?.closest?.<HTMLElement>('.todo-body');
    const element = body?.closest<HTMLElement>('[data-key]');
    if (grab) {
      if (element?.dataset.key !== grab.key) return;
      const to =
        ev.key === 'ArrowUp'
          ? -1
          : ev.key === 'ArrowDown'
            ? 1
            : ev.key === 'Home'
              ? 'first'
              : ev.key === 'End'
                ? 'last'
                : undefined;
      if (to !== undefined) {
        const next = moveGrab(grab, to);
        if (next !== grab) {
          grab = next;
          showGrab();
          session.announce(grabPosition(next, next.at));
          body!.scrollIntoView?.({ block: 'nearest' });
        }
      } else if (ev.key === ' ' || ev.key === 'Enter') {
        if (ev.repeat) {
          ev.preventDefault();
          return;
        }
        spaceDropped = ev.key === ' ';
        dropGrab();
      } else if (ev.key === 'Escape') {
        putBack(true);
      } else {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (
      !ev.altKey ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.shiftKey ||
      (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') ||
      !element ||
      dragging
    ) {
      return;
    }
    const model = session.model();
    const row = findRow(model, element.dataset.key!);
    const list = row && model.lists.find((each) => each.id === row.listId);
    const container = element.parentElement;
    const group = container?.dataset.group;
    if (
      !row ||
      !list ||
      !container ||
      (group !== `list:${list.id}` && group !== `board:${list.id}`) ||
      !reorderable(list, row)
    ) {
      return;
    }
    const run = runRows(container, list.id).flatMap((each) => uidOf(each.dataset.key!) ?? []);
    const from = run.indexOf(row.item.uid!);
    if (run.length < 2 || from < 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const held: Grab = {
      listId: list.id,
      group,
      key: row.key,
      uid: row.item.uid!,
      run,
      from,
      at: from,
    };
    grab = moveGrab(held, ev.key === 'ArrowUp' ? -1 : 1);
    showGrab();
    session.announce(`${grabPosition(grab, grab.at)} ${strings().reorderKeys}`);
    body!.scrollIntoView?.({ block: 'nearest' });
  };

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  const svg = (path: string, cls = 'todo-icon') =>
    html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${path}></path>
    </svg>`;

  const spinner = () =>
    html`<div class="todo-loading" role="status">
      <span class="todo-spinner" aria-hidden="true"></span>
      <span class="todo-visually-hidden">${session.ha('ui.common.loading', 'Loading')}</span>
    </div>`;

  /**
   * One row (`row.ts`), pressed here: a check-off keeps it in its place, and its details open
   * beside it.
   *
   * @param model - The model
   * @param row - The row
   * @param meta - The line under its title
   * @param side - Whether it is drawn among open or completed rows
   * @param moves - Whether Alt+ArrowUp and Alt+ArrowDown move it among its run (backlog item 460)
   * @returns The row
   */
  const renderRow = (
    model: Model,
    row: RowModel,
    meta: TemplateResult | string,
    side: 'open' | 'done',
    moves = false,
  ): TemplateResult =>
    rowTemplate(
      session,
      model.lists.find((each) => each.id === row.listId)!,
      row,
      meta,
      {
        press: (ev) => press(ev, row, side),
        open: (anchor) => openItem(row, anchor),
        prefix: 'todo',
        info: true,
        keys: moves ? 'Alt+ArrowUp Alt+ArrowDown' : undefined,
        // Today and Scheduled gather every list's rows, so each names its list as an event names its
        // calendar; a list's own page, a card on the board and Completed's groups are one list's.
        label:
          destination === 'today' || destination === 'scheduled'
            ? session.label(model.lists.find((each) => each.id === row.listId)!)
            : undefined,
      },
    );

  /**
   * Rows of one group, paged by {@link PAGE_ROWS}, keyed by item, each remembered where it was drawn
   * so a row that moved a moment ago is not pressed by mistake.
   *
   * @param model - The model
   * @param rows - The rows, in order
   * @param group - The group's key
   * @param meta - The meta line of a row
   * @param side - Open or completed rows
   * @returns The rows, and the line mounting more
   */
  const renderRows = (
    model: Model,
    rows: readonly RowModel[],
    group: string,
    meta: (row: RowModel) => TemplateResult | string,
    side: 'open' | 'done' = 'open',
  ): TemplateResult => {
    const shown = pages.get(group) ?? PAGE_ROWS;
    const drawn = rows.slice(0, shown);
    const now = Date.now();
    drawn.forEach((row, index) => {
      const place = `${group}\n${index}`;
      const was = positions.get(row.key);
      if (was !== undefined && was !== place) movedAt.set(row.key, now);
      positions.set(row.key, place);
    });
    const rest = rows.length - drawn.length;
    // A list's own page and its board card reorder their undated rows, two or more of them.
    const owner = model.lists.find(
      (list) => group === `list:${list.id}` || group === `board:${list.id}`,
    );
    const run =
      owner && side === 'open'
        ? drawn.filter((row) => row.item.uid && row.item.due.kind === 'none').length
        : 0;
    return html`<div class="todo-rows" data-group=${group}>
      ${repeat(
        drawn,
        (row) => row.key,
        (row) =>
          renderRow(model, row, meta(row), side, run > 1 && !!owner && reorderable(owner, row)),
      )}
      ${
        rest > 0
          ? html`<button
              type="button"
              class="todo-more"
              @click=${() => {
                pages.set(group, shown + PAGE_ROWS);
                host.requestUpdate();
              }}
            >
              ${session.inDirection(fill(session.t().moreEvents, { count: rest }))}
            </button>`
          : nothing
      }
    </div>`;
  };

  /** The due as a board or a list row says it: "Overdue, Mon 23", "Today", "Fri 17:30". */
  const dueMeta = (row: RowModel) =>
    row.item.due.kind === 'none'
      ? ''
      : html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : ''}
          >${dueText(row.item.due, row.due, session.clock(), strings().overdue)}</bdi
        >`;

  /** A list's name and, where it says something, the due: "Chores · Overdue, Mon 23". */
  const listMeta = (model: Model, row: RowModel, due: TemplateResult | string) => {
    const name = model.lists.find((list) => list.id === row.listId)?.name ?? '';
    return due ? html`<bdi dir="auto">${name}</bdi> · ${due}` : html`<bdi dir="auto">${name}</bdi>`;
  };

  /** Today (spec §7.4): overdue first with no heading, a hairline, then today's. */
  const renderToday = (model: Model): TemplateResult => {
    const s = strings();
    if (!offersDates(model)) return html`<p class="todo-empty">${s.noDueDates}</p>`;
    if (!settled(model)) return spinner();
    const { overdue, today } = todayRows(model, kept);
    if (!overdue.length && !today.length) return html`<p class="todo-empty">${s.nothingToday}</p>`;
    const clock = session.clock();
    const todayMeta = (row: RowModel) =>
      listMeta(
        model,
        row,
        row.item.due.kind === 'datetime'
          ? html`<bdi>${timeText(row.item.due.at, clock)}</bdi>`
          : '',
      );
    return html`${renderRows(model, overdue, 'today:overdue', (row) => listMeta(model, row, dueMeta(row)))}
    ${overdue.length && today.length ? html`<hr class="todo-hairline" />` : nothing}
    ${renderRows(model, today, 'today:today', todayMeta)}`;
  };

  /** Scheduled (spec §7.4): a group per day through 13 days ahead, then per month. */
  const renderScheduled = (model: Model): TemplateResult => {
    const s = strings();
    if (!offersDates(model)) return html`<p class="todo-empty">${s.noDueDates}</p>`;
    if (!settled(model)) return spinner();
    const rows = scheduledRows(model, kept);
    if (!rows.length) return html`<p class="todo-empty">${s.nothingScheduled}</p>`;
    const clock = session.clock();
    const groups = new Map<string, RowModel[]>();
    for (const row of rows) {
      const due = row.done ? { ...row.due, overdue: false } : row.due;
      const key = scheduledGroup(row.item.due, due.overdue, model.now);
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return html`${[...groups].map(
      ([key, members]) =>
        html`<section class="todo-group">
          <h3 class="todo-group-heading">${scheduledHeading(key, clock)}</h3>
          ${renderRows(model, members, `scheduled:${key}`, (row) =>
            listMeta(
              model,
              row,
              row.due.overdue && !row.done
                ? dueMeta(row)
                : key.startsWith('month:')
                  ? html`<bdi
                      >${monthDay(row.item.due, host.language())}${row.item.due.kind === 'datetime' ? ` ${timeText(row.item.due.at, clock)}` : ''}</bdi
                    >`
                  : row.item.due.kind === 'datetime'
                    ? html`<bdi>${timeText(row.item.due.at, clock)}</bdi>`
                    : '',
            ),
          )}
        </section>`,
    )}`;
  };

  /** A list's state where it shows no rows of its own (spec §7.11, §15.2). */
  const listState = (list: ListModel): TemplateResult | undefined => {
    const s = strings();
    if (list.status === 'loading') return spinner();
    if (list.status === 'needsVersion') {
      return html`<p class="todo-empty">${fill(s.needsVersion, { version: '2023.12' })}</p>`;
    }
    if (list.status === 'notSetUp') return html`<p class="todo-empty">${s.notSetUp}</p>`;
    if (list.status === 'notFound' || (list.status === 'unavailable' && !list.rows.length)) {
      return html`<p class="todo-empty">${s.unavailable}</p>`;
    }
    if (list.status === 'failed') {
      return html`<p class="todo-empty">${session.t().loadFailed} ${list.name}</p>`;
    }
    return undefined;
  };

  /** A list's tag after its name: Unavailable, Read only, or Add only (R1-10). */
  const listTag = (list: ListModel) => {
    const s = strings();
    if (!list.available) return s.unavailable;
    if (!list.writable) return '';
    if (!list.can.check && list.can.add) return s.addOnly;
    if (!list.can.check && !list.can.add) return s.readOnly;
    return '';
  };

  /** A Completed group's heading: its list's name, after its label where it has one. */
  const completedName = (list: ListModel) => {
    const label = session.label(list);
    return label === nothing ? list.name : html`${label}${list.name}`;
  };

  /** A list's header on the board: its route, its overdue badge and count, and its +. */
  const boardHeader = (list: ListModel): TemplateResult => {
    const s = strings();
    const tag = listTag(list);
    const route = `${list.name}, ${countText(s.todoCount, host.language(), list.openCount)}${list.overdueCount ? `, ${countText(s.overdueCount, host.language(), list.overdueCount)}` : ''}${tag ? `, ${tag}` : ''}`;
    return html`<header class="todo-card-head">
      <h3 class="todo-card-heading">
        <button
          type="button"
          class="todo-route"
          aria-label=${session.inDirection(route)}
          @click=${() => handoff(`list:${list.id}`)}
        >
          ${session.mark(list)}
          <span class="todo-list-name" dir="auto">${list.name}</span>
          ${tag ? html`<span class="todo-tag">· ${tag}</span>` : nothing}
          ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
        </button>
        ${
          // Its counts at the inline end beside its +, as the sidebar's headers draw them; the
          // route's label says them, and a zero draws nothing.
          list.overdueCount || (list.available && list.openCount)
            ? html`<span class="todo-counts" aria-hidden="true"
                >${list.overdueCount ? html`<span class="todo-badge">⊙ ${list.overdueCount}</span>` : nothing}${
                  list.available && list.openCount
                    ? html`<span class="todo-count">${list.openCount}</span>`
                    : nothing
                }</span
              >`
            : nothing
        }
      </h3>
      ${
        list.can.add
          ? html`<button
              type="button"
              class="todo-add-to"
              aria-label=${session.inDirection(fill(s.addToList, { list: list.name }))}
              @click=${(ev: Event) =>
                openAdd(
                  { listId: list.id, due: { kind: 'none' }, seeded: false },
                  ev.currentTarget as Element,
                )}
            >
              ${svg(ICON_PLUS)}
            </button>`
          : nothing
      }
    </header>`;
  };

  /**
   * Whether the card's height is its own, which the view fills, rather than its content's (spec
   * §7.9): the card says so by giving the view a flex basis of nothing (`--calendar-card-content-flex`).
   *
   * @returns Whether it is
   */
  const fillsHeight = () =>
    host
      .root()
      ?.querySelector<HTMLElement>('ha-card')
      ?.style.getPropertyValue('--calendar-card-content-flex')
      .trim() === '1 1 0';

  /**
   * A row's height on the board, as its probe measured it: one line, two with its due, three with
   * a status line under them.
   *
   * @param row - The row
   * @param measured - What the board measured
   * @returns Its height
   */
  const boardRowHeight = (row: RowModel, measured: BoardReadings) => {
    const lines =
      1 + (row.item.due.kind === 'none' ? 0 : 1) + (checkoffText(row.intent, strings()) ? 1 : 0);
    return lines === 1 ? measured.row1 : lines === 2 ? measured.row2 : measured.row3;
  };

  /**
   * The board's columns and each tile's rows (backlog item 545, `board-plan.ts`): the floor until
   * the board is measured; then the plan, held while the viewer works in the pane, and made anew
   * when the lists change, the hold ends, or the width can no longer keep its columns.
   *
   * @param model - The model
   * @param orders - Each list's open rows, as its tile orders them
   * @returns The columns, undefined for the stylesheet's, and each tile's rows
   */
  const planAll = (model: Model, orders: ReadonlyArray<readonly RowModel[]>) => {
    const measured = boardReadings;
    if (!measured) {
      return { columns: undefined, counts: orders.map((rows) => boardFloor(rows.length)) };
    }
    const lists = model.lists.map((list) => list.id).join('\n');
    const held = boardPlan;
    if (
      held?.lists === lists &&
      boardHeld() &&
      columnsFit(held.columns, measured.width, measured.columnGap)
    ) {
      // Never under the floor of the rows a list holds now: a to-do added to an empty list while
      // the plan is held is drawn, not counted under an "All done" that is no longer true.
      return {
        columns: held.columns,
        counts: model.lists.map((list, at) =>
          Math.max(held.counts.get(list.id) ?? 0, boardFloor(orders[at].length)),
        ),
      };
    }
    const fixed = fillsHeight();
    const columns = boardColumns(model.lists.length, measured.width, measured.columnGap, fixed);
    const counts = planBoard(
      model.lists.map((list, at) => ({
        rows: listState(list) ? [] : orders[at].map((row) => boardRowHeight(row, measured)),
      })),
      columns,
      fixed ? measured.room : null,
      measured,
      PAGE_ROWS,
    );
    boardPlan = {
      lists,
      columns,
      counts: new Map(model.lists.map((list, at) => [list.id, counts[at]])),
    };
    return { columns, counts };
  };

  /**
   * The hidden probes the board is measured by: a tile's header, a row of one, two and three
   * lines, a "+N more" line and a state line, built of the elements the real ones are and never
   * planned. A list with a label draws it in its header, so the header probe carries one where any
   * list has one: a picture may stand taller than its text.
   *
   * @param model - The model
   * @returns The probes
   */
  const boardProbes = (model: Model) => {
    const labeled = model.lists.find((list) => session.label(list) !== nothing);
    return html`<div class="todo-board-probes" aria-hidden="true" inert>
      <div class="todo-board-probe" data-measure="board-head">
        <header class="todo-card-head">
          <h3 class="todo-card-heading">
            <button type="button" class="todo-route" tabindex="-1">
              ${labeled ? session.mark(labeled) : nothing}<span class="todo-list-name">M</span>
            </button>
          </h3>
        </header>
      </div>
      <div class="todo-board-probe">
        <div class="todo-rows">
          ${[1, 2, 3].map(
            (lines) =>
              html`<div class="todo-row" data-measure=${`board-row${lines}`}>
                <label class="todo-check"
                  ><input type="checkbox" class="todo-ring" tabindex="-1"
                /></label>
                <button type="button" class="todo-body" tabindex="-1">
                  <span class="todo-text"
                    ><span class="todo-title">M</span
                    >${lines > 1 ? html`<span class="todo-meta">M</span>` : nothing}${lines > 2 ? html`<span class="todo-line-status">M</span>` : nothing}</span
                  >
                </button>
              </div>`,
          )}
        </div>
        <button type="button" class="todo-more todo-link" tabindex="-1" data-measure="board-more">
          M ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
        </button>
        <p class="todo-empty" data-measure="board-state">M</p>
      </div>
    </div>`;
  };

  /** All (spec §7.5): a board of list cards, in configuration order. */
  const renderAll = (model: Model): TemplateResult => {
    const s = strings();
    const orders = model.lists.map((list) => drawnOrder(list, openRows(list, kept)));
    const { columns, counts } = planAll(model, orders);
    return html`<div
        class="todo-board"
        style=${columns ? `grid-template-columns: repeat(${columns}, minmax(0, 1fr))` : nothing}
      >
        ${repeat(
          model.lists,
          (list) => list.id,
          (list, at) => {
            const state = listState(list);
            const { rows, more } = boardRows(orders[at], counts[at]);
            return html`<section
              class="todo-board-card"
              aria-label=${list.name}
              data-group=${`board:${list.id}`}
            >
              ${boardHeader(list)}
              ${
                state ??
                (rows.length
                  ? html`${renderRows(model, rows, `board:${list.id}`, dueMeta)}
                    ${
                      more
                        ? html`<button
                            type="button"
                            class="todo-more todo-link"
                            @click=${() => handoff(`list:${list.id}`)}
                          >
                            ${session.inDirection(fill(session.t().moreEvents, { count: more }))}
                            ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
                          </button>`
                        : nothing
                    }`
                  : html`<p class="todo-empty">${s.allDone}</p>`)
              }
            </section>`;
          },
        )}
      </div>
      ${boardProbes(model)}`;
  };

  /** Remove Completed Items, its confirmation and its progress, for one list (spec §3.7). */
  const renderClear = (
    list: ListModel,
    rows: readonly RowModel[],
  ): TemplateResult | typeof nothing => {
    const s = strings();
    const label = session.ha(
      'ui.panel.lovelace.cards.todo-list.clear_items',
      'Remove completed items',
    );
    const progress = clears.get(list.id);
    const progressLine = progress
      ? html`<p class="todo-progress" role="status">
          ${session.inDirection(fill(s.clearProgress, { done: progress.done, total: progress.total }))}
          ${
            progress.failed.length
              ? html`<span class="todo-error"
                  >${progress.failed
                    .map((each) => each.reason)
                    .filter(Boolean)
                    .join(' ')}</span
                >`
              : nothing
          }
          ${progress.unknown ? html`<span class="todo-error">${s.notConfirmed}</span>` : nothing}
        </p>`
      : nothing;
    if (!list.can.delete || !rows.length) return progressLine;
    if (confirming?.listId === list.id) {
      const id = `todo-confirm-${encodeId(list.id)}`;
      return html`<div
        class="todo-confirm"
        role="alertdialog"
        aria-labelledby=${`${id}-title`}
        aria-describedby=${`${id}-text`}
      >
        <b id=${`${id}-title`}
          >${session.ha('ui.panel.lovelace.cards.todo-list.delete_confirm_title', 'Remove completed items?')}
          <bdi dir="auto">${list.name}</bdi></b
        >
        <span id=${`${id}-text`}
          >${session.ha(
            'ui.panel.lovelace.cards.todo-list.delete_confirm_text',
            '{number} items will be permanently removed from the to-do list.',
            { number: confirming.uids.length },
          )}</span
        >
        <span class="todo-confirm-actions">
          <button
            type="button"
            class="todo-button todo-confirm-cancel"
            @click=${() => {
              confirming = undefined;
              host.requestUpdate();
              void Promise.resolve().then(() =>
                root()
                  ?.querySelector<HTMLElement>(`.todo-clear[data-list="${CSS.escape(list.id)}"]`)
                  ?.focus(),
              );
            }}
          >
            ${session.ha('ui.common.cancel', 'Cancel')}
          </button>
          <button type="button" class="todo-button todo-danger" @click=${() => runClear(list)}>
            ${label}
          </button>
        </span>
      </div>`;
    }
    return progressLine;
  };

  /**
   * Clear: Remove Completed Items as a text button at the end of a Completed heading's row, the
   * fold's in a list's pane or a list's on the Completed destination, so it never sits in the
   * rows' column (backlog item 516). Home Assistant's own "Clear", named with what it removes and,
   * on the destination, the list.
   *
   * @param list - The list
   * @param rows - Its completed rows, the whole group
   * @param named - Whether its name says the list, where several lists' are drawn
   * @returns The button, or nothing where the list cannot delete or holds none
   */
  const renderClearButton = (
    list: ListModel,
    rows: readonly RowModel[],
    named: boolean,
  ): TemplateResult | typeof nothing => {
    if (!list.can.delete || !rows.length) return nothing;
    const clear = session.ha('ui.common.clear', 'Clear');
    const what = session.ha(
      'ui.panel.lovelace.cards.todo-list.clear_items',
      'Remove completed items',
    );
    return html`<button
      type="button"
      class="todo-clear"
      data-list=${list.id}
      aria-label=${session.inDirection(`${clear}, ${what}${named ? `, ${list.name}` : ''}`)}
      ?disabled=${clears.get(list.id)?.running === true}
      @click=${() => askClear(list, rows)}
    >
      ${clear}
    </button>`;
  };

  /** A completed row's line: when it was completed, where the provider says (spec §7.6). */
  const completedMeta = (row: RowModel) =>
    row.item.completedAt === undefined
      ? ''
      : html`<bdi
          >${session.ha('ui.components.todo.item.completed_time', 'Completed {datetime}', {
            datetime: `${monthDay({ kind: 'datetime', at: row.item.completedAt }, host.language())}, ${timeText(row.item.completedAt, session.clock())}`,
          })}</bdi
        >`;

  /** Completed (spec §7.4): a group per list, each with its own Remove Completed Items. */
  const renderCompleted = (model: Model): TemplateResult => {
    const s = strings();
    const groups = model.lists
      .map((list) => ({ list, rows: completedRows(list, kept) }))
      .filter(({ rows }) => rows.length);
    if (!groups.length) {
      return model.lists.some((list) => list.status === 'loading')
        ? spinner()
        : html`<p class="todo-empty">${s.noCompleted}</p>`;
    }
    return html`${groups.map(
      ({ list, rows }) =>
        html`<section class="todo-group" data-group=${`completed:${list.id}`}>
          <div class="todo-group-head">
            <h3
              class="todo-group-heading todo-list-heading"
              style="--calendar-card-todo-ring:${list.color}"
              dir="auto"
            >
              ${completedName(list)}
            </h3>
            ${renderClearButton(list, rows, true)}
          </div>
          ${renderClear(list, rows)}
          ${renderRows(model, rows, `completed:${list.id}`, completedMeta, 'done')}
        </section>`,
    )}`;
  };

  /** A list (spec §7.6): its add row, its open items, and its Completed fold. */
  const renderList = (model: Model, list: ListModel): TemplateResult => {
    const s = strings();
    const state = listState(list);
    const open = drawnOrder(list, openRows(list, kept));
    const done = completedRows(list, kept);
    const unfoldedNow = unfolded.has(list.id);
    return html`${list.can.add ? addRows.render(list) : nothing}
    ${
      state ??
      (open.length
        ? renderRows(model, open, `list:${list.id}`, dueMeta)
        : html`<p class="todo-empty">${s.allDone}</p>`)
    }
    ${
      done.length
        ? html`<section class="todo-group" data-group=${`fold:${list.id}`}>
            <div class="todo-fold-row">
              <button
                type="button"
                class="todo-fold"
                aria-expanded=${unfoldedNow ? 'true' : 'false'}
                aria-label=${`${s.completed}, ${done.length}`}
                @click=${() => {
                  if (unfoldedNow) unfolded.delete(list.id);
                  else unfolded.add(list.id);
                  host.requestUpdate();
                }}
              >
                ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
                <span>${s.completed}</span>
                <span class="todo-count">${done.length}</span>
              </button>
              ${renderClearButton(list, done, false)}
            </div>
            ${renderClear(list, done)}
            ${unfoldedNow ? renderRows(model, done, `fold:${list.id}`, completedMeta, 'done') : nothing}
          </section>`
        : nothing
    }`;
  };

  /** The rail's tiles and My Lists, or the title menu's same choices. */
  const renderChoices = (model: Model, inMenu: boolean): TemplateResult => {
    const s = strings();
    const counts = railCounts(model);
    const language = host.language();
    const dates = offersDates(model);
    const tiles: Array<{
      at: Destination;
      name: string;
      icon: string;
      disc: string;
      count?: number;
      overdue?: boolean;
    }> = [
      ...(dates
        ? [
            {
              at: 'today' as const,
              name: relativeDay(language, 0),
              icon: ICON_TODAY,
              disc: 'var(--primary-color)',
              count: counts.today,
              overdue: counts.overdue,
            },
            {
              at: 'scheduled' as const,
              name: s.scheduled,
              icon: ICON_SCHEDULED,
              disc: 'var(--red-color, #f44336)',
              count: counts.scheduled,
            },
          ]
        : []),
      {
        at: 'all',
        name: s.all,
        icon: ICON_ALL,
        disc: 'var(--blue-grey-color, #607d8b)',
        count: counts.all,
      },
      {
        at: 'completed',
        name: s.completed,
        icon: ICON_COMPLETED,
        disc: 'var(--grey-color, #9e9e9e)',
      },
    ];
    const pick = (at: Destination) => (ev: Event) => {
      if (inMenu) {
        const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
        // A press's pick says the button is not to ring: in WebKit the menu's focus counts as the
        // keyboard's and carries over to it. Only a move carries the option, so it is left first.
        const pressed = (ev as MouseEvent).detail > 0;
        if (dialog) kit.menu.closeMenu(dialog, 'picked', pressed);
        choose(at);
        void Promise.resolve().then(() => {
          const button = root()?.querySelector<HTMLElement>('.todo-title-menu');
          if (!button) return;
          if (pressed && (button.getRootNode() as ShadowRoot).activeElement === button) {
            button.blur();
          }
          button.focus({ preventScroll: true, ...(pressed ? { focusVisible: false } : {}) });
        });
        return;
      }
      choose(at);
    };
    // Where the arrows left the stop while it is still drawn, else the selected choice.
    const stop =
      railStop &&
      [...tiles.map((tile) => tile.at), ...model.lists.map((list) => `list:${list.id}`)].includes(
        railStop,
      )
        ? railStop
        : destination;
    const selectedName = (name: string, count?: number, overdue?: boolean) =>
      session.inDirection(
        `${name}${count !== undefined ? `, ${count}` : ''}${overdue ? `, ${countText(s.overdueCount, language, counts.overdueCount)}` : ''}`,
      );
    return html`<div class="todo-tiles">
        ${tiles.map((tile) => {
          const selected = destination === tile.at;
          return html`<button
            type="button"
            class=${selected ? 'todo-tile selected' : 'todo-tile'}
            data-at=${tile.at}
            tabindex=${inMenu || tile.at === stop ? '0' : '-1'}
            aria-current=${selected ? 'true' : nothing}
            aria-label=${selectedName(tile.name, tile.count, tile.overdue)}
            ?autofocus=${inMenu && selected}
            @click=${pick(tile.at)}
          >
            <span class="todo-tile-disc" style="--todo-disc:${tile.disc}">${svg(tile.icon)}</span>
            <span class="todo-tile-count"
              >${tile.overdue ? html`<span class="todo-overdue-mark">⊙</span>` : nothing}${tile.count !== undefined ? tile.count : nothing}</span
            >
            <span class="todo-tile-name">${tile.name}</span>
          </button>`;
        })}
      </div>
      <h3 class="todo-rail-heading">${s.myLists}</h3>
      ${model.lists.map((list) => {
        const at: Destination = `list:${list.id}`;
        const selected = destination === at;
        return html`<button
          type="button"
          class=${selected ? 'todo-rail-row selected' : 'todo-rail-row'}
          data-at=${at}
          tabindex=${inMenu || at === stop ? '0' : '-1'}
          aria-current=${selected ? 'true' : nothing}
          aria-label=${session.inDirection(`${list.name}, ${list.available ? list.openCount : s.unavailable}`)}
          ?autofocus=${inMenu && selected}
          @click=${pick(at)}
        >
          ${session.mark(list)}
          <span class="todo-list-name" dir="auto">${list.name}</span>
          <span class="todo-count">${list.available ? list.openCount : s.unavailable}</span>
        </button>`;
      })}`;
  };

  /**
   * The rail's keys (spec §7.2): one Tab stop, the arrows between tiles in all four directions and
   * between rows up and down, Home and End to the ends.
   *
   * @param ev - The key
   */
  const railKeys = (ev: KeyboardEvent) => {
    const nav = ev.currentTarget as HTMLElement;
    const items = [...nav.querySelectorAll<HTMLElement>('.todo-tile, .todo-rail-row')];
    const tiles = nav.querySelectorAll('.todo-tile').length;
    const at = items.indexOf(ev.target as HTMLElement);
    if (at < 0) return;
    const rtl = getComputedStyle(nav).direction === 'rtl';
    const inTiles = at < tiles;
    let next = at;
    switch (ev.key) {
      case 'ArrowRight':
        if (inTiles) next = rtl ? at - 1 : at + 1;
        break;
      case 'ArrowLeft':
        if (inTiles) next = rtl ? at + 1 : at - 1;
        break;
      case 'ArrowDown':
        next = inTiles ? (at + 2 < tiles ? at + 2 : tiles) : at + 1;
        break;
      case 'ArrowUp':
        next = inTiles ? at - 2 : at === tiles ? Math.max(0, tiles - 2) : at - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    ev.preventDefault();
    const target = items[Math.min(items.length - 1, Math.max(0, next))];
    if (!target) return;
    // Drawn, not written here: a binding Lit did not write would keep its old stop beside the new.
    railStop = target.dataset.at as Destination;
    host.requestUpdate();
    target.focus();
  };

  //---------------------------------------------------------------------------
  // MEASURING THE BOARD (backlog item 545)
  //---------------------------------------------------------------------------

  /** Reads what the board's observer reported, together, and commits a changed reading once. */
  const commitBoard = () => {
    cancelBoardFrame = undefined;
    if (disposed) return;
    const surface = root();
    const probes = surface?.querySelector('.todo-board-probes');
    if (!surface || !probes) return;
    const pane = surface.querySelector('.todo-pane-body');
    const size = (element: Element | null | undefined, side: 'inline' | 'block') =>
      element ? boardSizes.get(element)?.[side] : undefined;
    const probe = (name: string) => size(probes.querySelector(`[data-measure="${name}"]`), 'block');
    const values = [
      size(pane, 'block'),
      size(pane, 'inline'),
      probe('board-head'),
      probe('board-row1'),
      probe('board-row2'),
      probe('board-row3'),
      probe('board-more'),
      probe('board-state'),
    ];
    if (values.some((value) => value === undefined || !(value > 0))) return;
    const [room, width, head, row1, row2, row3, more, state] = values as number[];
    const board = surface.querySelector('.todo-board');
    const style = board ? getComputedStyle(board) : undefined;
    const px = (value: string | undefined) => {
      const parsed = Number.parseFloat(value ?? '');
      return Number.isFinite(parsed) ? parsed : 12;
    };
    const next: BoardReadings = {
      room,
      width,
      head,
      row1,
      row2,
      row3,
      more,
      state,
      gap: px(style?.rowGap),
      columnGap: px(style?.columnGap),
    };
    const was = boardReadings;
    if (
      was &&
      (Object.keys(next) as Array<keyof BoardReadings>).every((at) => next[at] === was[at])
    ) {
      return;
    }
    boardReadings = next;
    host.requestUpdate();
  };

  /** Asks for one reading of the board in the next frame. */
  const scheduleBoard = () => {
    if (cancelBoardFrame || disposed) return;
    // A frame and a timer are numbered apart, so each is canceled only by its own API.
    if (typeof requestAnimationFrame === 'function') {
      const id = requestAnimationFrame(commitBoard);
      cancelBoardFrame = () => cancelAnimationFrame(id);
    } else {
      const id = setTimeout(commitBoard, 0);
      cancelBoardFrame = () => clearTimeout(id);
    }
  };

  /**
   * Watches what the board is measured by while it is drawn: the pane, for its height and its
   * width with the scrollbar, and every probe; nothing while another destination shows.
   *
   * @param surface - The view's surface, or null once the body switched away
   */
  const observeBoard = (surface: HTMLElement | null) => {
    const probes = surface?.querySelector('.todo-board-probes');
    const pane = surface?.querySelector('.todo-pane-body');
    const watched = probes && pane ? [pane, ...probes.querySelectorAll('[data-measure]')] : [];
    if (watched.length && !boardObserver && typeof ResizeObserver === 'function') {
      boardObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const box = entry.borderBoxSize?.[0];
          const isPane = entry.target.classList.contains('todo-pane-body');
          boardSizes.set(entry.target, {
            inline: box?.inlineSize ?? entry.contentRect.width,
            block: isPane ? entry.contentRect.height : (box?.blockSize ?? entry.contentRect.height),
          });
        }
        scheduleBoard();
      });
    }
    for (const element of [...boardObserved]) {
      if (element.isConnected && watched.includes(element)) continue;
      boardObserver?.unobserve(element);
      boardObserved.delete(element);
      boardSizes.delete(element);
    }
    for (const element of watched) {
      if (boardObserved.has(element)) continue;
      boardObserved.add(element);
      boardObserver?.observe(element);
    }
  };

  return {
    destination: () => destination,
    railFits,
    railOpen: () => host.leftOpen(),
    toggleRail,
    add: addHere,
    handoff: (next) => {
      if (known(next)) handoff(next, false);
    },
    canAdd: () => session.model().lists.some((list) => list.can.add),

    render(heading?: TemplateResult): TemplateResult {
      const s = strings();
      const model = session.model();
      const active = deepActive();
      focusedRow =
        active?.matches('.todo-body') && root()?.contains(active)
          ? (active.closest<HTMLElement>('[data-key]')?.dataset.key ?? undefined)
          : undefined;
      // A list gone from the card, or a Today or Scheduled it no longer offers, draws All; what
      // the device remembers stays until a viewer chooses (spec §7.8).
      if (
        (destination.startsWith('list:') &&
          !model.lists.some((list) => `list:${list.id}` === destination)) ||
        ((destination === 'today' || destination === 'scheduled') && !offersDates(model))
      ) {
        destination = 'all';
      }
      const two = railFits() && host.leftOpen();
      const list = model.lists.find((each) => `list:${each.id}` === destination);
      const name = destinationName(model, destination);
      const count = paneCount(model, destination);
      const tag = list ? listTag(list) : '';
      const version = parseVersion(host.hass()?.config?.version);
      const old = version !== null && !atLeast(version, WRITES_FROM);
      const titled = (host.config().title ?? '').trim().toLocaleLowerCase();
      // A one-list card titled as its list does not say the name twice (spec §8.5).
      const nameless =
        host.setup().kind === 'todo-only' &&
        !!list &&
        titled === list.name.trim().toLocaleLowerCase();
      const content =
        destination === 'today'
          ? renderToday(model)
          : destination === 'scheduled'
            ? renderScheduled(model)
            : destination === 'completed'
              ? renderCompleted(model)
              : list
                ? renderList(model, list)
                : renderAll(model);
      // A list's own pane names it as its rail row does: after its label, where it has one. Its rows
      // carry none, so the pane is where the label stays while the rail is folded.
      const paneLabel = list && !nameless ? session.label(list) : nothing;
      const headingName = html`${nameless ? nothing : paneLabel === nothing ? html`<span class=${list ? 'todo-pane-name todo-list-heading' : 'todo-pane-name'} style=${list ? `--calendar-card-todo-ring:${list.color}` : ''} dir="auto">${name}</span>${tag ? html`<span class="todo-tag"> · ${tag}</span>` : nothing}` : html`<span class="todo-head-label" style=${`--calendar-card-todo-ring:${list!.color}`}>${paneLabel}</span><span class="todo-pane-name todo-list-heading" style=${`--calendar-card-todo-ring:${list!.color}`} dir="auto">${name}</span>${tag ? html`<span class="todo-tag"> · ${tag}</span>` : nothing}`}${count !== undefined ? html`<span class="todo-count">${count}</span>` : nothing}`;
      return html`<div
        class=${two ? 'todo-surface todo-view-surface two-panes' : 'todo-surface todo-view-surface'}
        @pointerdown=${(ev: Event) => {
          if (!onHeading(ev)) ev.stopPropagation();
          if (notice !== undefined) {
            notice = undefined;
            host.requestUpdate();
          }
          // A pointer down holds the board's plan until it is up (backlog item 545).
          if (!pointerDown) {
            pointerDown = true;
            document.addEventListener('pointerup', stopPointer, true);
            document.addEventListener('pointercancel', stopPointer, true);
          }
          touch();
        }}
        @click=${(ev: Event) => {
          if (!onHeading(ev)) ev.stopPropagation();
        }}
        @keydown=${(ev: KeyboardEvent) => {
          touch();
          grabKeys(ev);
        }}
        @keyup=${(ev: KeyboardEvent) => {
          // The keyup of a Space that dropped the held row would click it open.
          if (spaceDropped && ev.key === ' ') {
            spaceDropped = false;
            ev.preventDefault();
            drag?.swallow();
          }
        }}
        @focusout=${(ev: FocusEvent) => {
          const held = grab;
          if (!held) return;
          const from = (ev.target as Element | null)?.closest?.<HTMLElement>('[data-key]');
          const to = (ev.relatedTarget as Element | null)?.closest?.<HTMLElement>('[data-key]');
          if (from?.dataset.key === held.key && to?.dataset.key !== held.key) putBack(true);
        }}
        @input=${touch}
        @focusin=${(ev: FocusEvent) => {
          const target = ev.target as HTMLElement;
          railFocused = !!target.closest('.todo-rail');
          const row = target.closest<HTMLElement>('[data-key]');
          const group = target.closest<HTMLElement>('[data-group]');
          focusMemo =
            row && group
              ? {
                  key: row.dataset.key!,
                  group: group.dataset.group!,
                  order: [...group.querySelectorAll<HTMLElement>(':scope [data-key]')].map(
                    (each) => each.dataset.key!,
                  ),
                }
              : undefined;
        }}
      >
        <span hidden id="todo-edit"
          >${session.ha('ui.components.todo.item.edit', 'Edit item')}</span
        >
        ${
          two
            ? html`<nav
                class="todo-rail"
                ?inert=${host.inert()}
                id="todo-rail"
                aria-label=${session.t().viewTodos}
                @keydown=${railKeys}
              >
                ${renderChoices(model, false)}
              </nav>`
            : nothing
        }
        <section class="todo-pane" aria-labelledby="todo-pane-title">
          ${heading ?? nothing}
          <div class="todo-pane-title" ?inert=${host.inert()}>
            <h2
              class=${two ? 'todo-pane-heading' : 'todo-pane-heading with-menu'}
              id="todo-pane-title"
              tabindex=${two ? '-1' : nothing}
            >
              ${
                two
                  ? headingName
                  : html`<button
                      type="button"
                      class="todo-title-menu toolbar-month-button"
                      aria-haspopup="dialog"
                      aria-expanded="false"
                      aria-label=${session.inDirection(`${name}${count !== undefined ? `, ${count}` : ''}`)}
                      @click=${(ev: MouseEvent) => {
                        const dialog = (ev.currentTarget as HTMLElement)
                          .closest('.todo-pane-title')
                          ?.querySelector('dialog');
                        if (dialog) kit.menu.press(ev, dialog, host.inert(), MENU_PARTS);
                      }}
                    >
                      <span class="todo-title-words">${headingName}</span>${svg(
                        ICON_MENU,
                        'toolbar-month-icon',
                      )}
                    </button>`
              }
            </h2>
            ${
              two
                ? nothing
                : html`<dialog
                    class="layout-menu todo-menu"
                    tabindex="-1"
                    aria-label=${session.t().viewTodos}
                    @pointerdown=${(ev: Event) => ev.stopPropagation()}
                    @click=${kit.menu.closeOnPressOutside}
                  >
                    <div class="todo-menu-choices">${renderChoices(model, true)}</div>
                    <span class="layout-menu-surface" aria-hidden="true"></span>
                    <span class="layout-menu-page" aria-hidden="true"></span>
                  </dialog>`
            }
          </div>
          ${old ? html`<p class="todo-notice" ?inert=${host.inert()}>${fill(s.needsVersion, { version: '2024.1' })}</p>` : nothing}
          ${notice !== undefined ? html`<p class="todo-notice todo-drop-notice">${notice}</p>` : nothing}
          <div
            class="todo-pane-body"
            ?inert=${host.inert()}
            @scroll=${(ev: Event) => scroll.set(destination, (ev.target as HTMLElement).scrollTop)}
          >
            ${content}
          </div>
        </section>
      </div>`;
    },

    updated(): void {
      cancelRedraw();
      const surface = root();
      if (drag && drag.surface !== surface) {
        drag.detach();
        drag = undefined;
      }
      if (!surface) {
        // The body switched away: the observer goes, and settled kept rows with it (spec §7.7).
        observer?.disconnect();
        observer = undefined;
        observed = undefined;
        if (kept.size) releaseSettled(session.model());
        if (grab) putBack(false);
        boardPlan = undefined;
        observeBoard(null);
        kit.menu.closeMenus(host.root() ?? document, 'todos');
        restoreScroll = true;
        return;
      }
      if (!drag) {
        drag = {
          surface,
          ...attachDrag(surface, {
            source: dragSource,
            drop: dragDrop,
            current: dragCurrent,
            moved: (lifted) => {
              dragging = lifted;
              touch();
            },
          }),
        };
      }
      observeBoard(surface);
      // A held row whose run changed under it, an item added or gone, is put back; otherwise it
      // stays where the keyboard put it, whatever the render drew.
      if (grab) {
        const container = rowsOf(grab.group);
        const run = container
          ? runRows(container, grab.listId).flatMap((each) => uidOf(each.dataset.key!) ?? [])
          : [];
        if (run.join('\n') === grab.run.join('\n')) showGrab();
        else putBack(true);
      }
      // A row that held focus and was moved by this render gets it back; focus that left the row
      // on its own stays where it went.
      const held = focusedRow;
      focusedRow = undefined;
      if (held !== undefined && !grab) {
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          surface
            .querySelector<HTMLElement>(`[data-key="${CSS.escape(held)}"] > .todo-body`)
            ?.focus({ preventScroll: true });
        }
      }
      // The body's height, which decides two panes or one (spec §7.9). Drawn again in the next
      // frame, never inside this delivery: the draw changes the card's own height, which the card
      // watches above this body, and the browser holds that to the next frame with a
      // "ResizeObserver loop" error.
      const body = surface.parentElement ?? surface;
      if (observed !== body && typeof ResizeObserver === 'function') {
        observer?.disconnect();
        observed = body;
        observer = new ResizeObserver(() => {
          const height = body.getBoundingClientRect().height;
          const next = height > 0 ? height : null;
          const fitsBefore = railFits();
          bodyHeight = next;
          if (fitsBefore !== railFits()) redrawSoon();
        });
        observer.observe(body);
      }
      if (restoreScroll) {
        restoreScroll = false;
        const pane = surface.querySelector<HTMLElement>('.todo-pane-body');
        if (pane) pane.scrollTop = scroll.get(destination) ?? 0;
      }
      // Focus after a row leaves (spec §13.3): never to the page, a checkbox or a field. A row
      // that left under its details, moved or deleted, is handed on once they close.
      const memo = focusMemo;
      if (memo && !popoverOpen && !surface.querySelector(`[data-key="${CSS.escape(memo.key)}"]`)) {
        const active = deepActive();
        if (
          !active ||
          active === document.body ||
          active === session.focusTarget() ||
          inClosedDialog(active)
        ) {
          const at = memo.order.indexOf(memo.key);
          const group = surface.querySelector<HTMLElement>(
            `[data-group="${CSS.escape(memo.group)}"]`,
          );
          const button = (key: string | undefined) =>
            key
              ? surface.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] .todo-body`)
              : null;
          const target =
            button(memo.order.slice(at + 1).find((key) => button(key))) ??
            button([...memo.order.slice(0, at)].reverse().find((key) => button(key))) ??
            group?.closest('section')?.querySelector<HTMLElement>('h3 button, h3') ??
            // The pane's title: in one pane the title menu's button, inside the heading, which a
            // selector list naming both would pass over for the heading; in two, the heading.
            surface.querySelector<HTMLElement>('.todo-title-menu') ??
            surface.querySelector<HTMLElement>('#todo-pane-title[tabindex]');
          if (target) {
            if (target.tagName === 'H3') target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
        }
        focusMemo = undefined;
      }
      // A handoff's focus: the pane's title, else the card's own (spec §8.7).
      if (focusTitle) {
        focusTitle = false;
        (
          surface.querySelector<HTMLElement>('.todo-title-menu, #todo-pane-title[tabindex]') ??
          session.focusTarget()
        ).focus({ preventScroll: true });
      }
      // The rail went while it held focus: to the title menu button (spec §7.2).
      if (railFocused && !surface.querySelector('.todo-rail')) {
        railFocused = false;
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          surface.querySelector<HTMLElement>('.todo-title-menu')?.focus({ preventScroll: true });
        }
      }
    },

    dispose(): void {
      disposed = true;
      clearTimeout(idle);
      clearTimeout(quiet);
      cancelBoardFrame?.();
      cancelBoardFrame = undefined;
      boardObserver?.disconnect();
      boardObserver = undefined;
      boardObserved.clear();
      document.removeEventListener('pointerup', stopPointer, true);
      document.removeEventListener('pointercancel', stopPointer, true);
      observer?.disconnect();
      observer = undefined;
      cancelRedraw();
      drag?.detach();
      drag = undefined;
      session.watchers.delete(watch);
      stopModality();
    },
  };
}

/**
 * Finds a row by its key.
 *
 * @param model - The model
 * @param key - The row's key
 * @returns The row
 */
function findRow(model: Model, key: string): RowModel | undefined {
  for (const list of model.lists) {
    const row = list.rows.find((each) => each.key === key);
    if (row) return row;
  }
  return undefined;
}

/**
 * Whether a press is on the card's heading row, the title drawn over the pane, which runs the
 * card's own tap and hold as it does over the calendar; the view keeps every other press.
 *
 * @param ev - The press
 * @returns Whether it is
 */
function onHeading(ev: Event): boolean {
  return !!(ev.target as Element | null)?.closest?.('.toolbar-heading');
}
