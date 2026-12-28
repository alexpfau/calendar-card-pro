/**
 * Drag and drop for a surface's to-do rows (backlog items 460 and 551), shared by the To-dos view
 * and the sidebar: an undated open row reorders among the undated rows its list's group draws,
 * through `todo/item/move` where the list reports bit 8, and any row Move takes (spec §12.1) drops
 * onto a list the surface draws as somewhere to drop it. Alt+ArrowUp or Alt+ArrowDown picks a row
 * up for the keyboard.
 *
 * The pointer's half is `drag.ts`, the order's `reorder.ts`; this is what a surface decides with
 * them: which rows a press may lift, the reorder sent and shown before Home Assistant answers, a
 * drop onto a list, the keyboard's grab and what each step says, and focus kept on a row a render
 * moved. A surface hands it where its rows, its scroller and its lists are, and how it opens a
 * row's details.
 */

import { deepActive } from './checkoff';
import { type DragSource, type Drop, attachDrag, targetList } from './drag';
import { dueState } from './due';
import type { ListModel, Model, RowModel } from './model';
import { type MovePayload, matchesPayload, moveOffer, moveText, repeats } from './move';
import type { Operation } from './ops';
import { reasonText } from './popover';
import {
  type Grab,
  type PendingMove,
  applyMoves,
  canReorder,
  grabOrder,
  inOrder,
  losslessPayload,
  moveGrab,
  previousFor,
} from './reorder';
import { inFlight } from './row';
import { type HeldLink, ROW_BUTTON, bodyAt, heldLink, linkAgain } from './row-body';
import type { Session } from './session';
import { fill } from './text';
import { notesToSend, reorderWrite } from './writes';

/** Whether a list's drawn group allows a same-list reorder, and which rows can take part. */
export type RunMode = 'none' | 'undated' | 'all';

/** The controls of a row that can hold focus, as a render that moves the row gives it back. */
const ROW_CONTROLS = [ROW_BUTTON, 'input.todo-ring', '.todo-info'];

/** Where a surface draws its rows, and what it does for a drag. */
export interface RowDragOptions {
  /** The surface. */
  readonly root: () => HTMLElement | null;
  /** What scrolls its rows: a drag scrolls it near its edges, and lands only inside it. */
  readonly scroller: string;
  /** The lists it draws as somewhere to drop a row, each naming its list (`targetList`). */
  readonly targets: string;
  /** The reorder policy of a list's group; other surfaces reorder their undated rows. */
  readonly runMode?: (list: ListModel, group: string) => RunMode;
  /**
   * Opens a row's details beside its details button, a list already chosen in its List row, as a
   * drop onto a list that would lose something opens them; none chosen, as a drop onto a profile
   * with several lists that could take it opens them, to pick which (backlog item 821).
   */
  readonly openDetails: (row: RowModel, anchor: Element, moveTo?: string) => void;
  /**
   * A profile's lists, by the profile's id, where the surface draws a profile's block as somewhere
   * to drop a row (`targetList` reads `profile:` and the id, backlog item 821).
   */
  readonly profileLists?: (id: string) => readonly string[];
  /** A pointer lifted a row, or a pointer or keyboard drag ended. */
  readonly moved: (lifted: boolean) => void;
  /** A reorder sent from here went out or settled: the order its list draws changed. */
  readonly reordered?: (listId: string) => void;
  /**
   * A drop here started moving a row to another list, or that move ended (backlog item 606): from
   * the drop the surface draws the row in its new list (`project`), and once the move ends, what
   * both lists hold.
   */
  readonly landing?: (landing: Landing) => void;
}

/**
 * A row a drop here is moving to another list (backlog item 606): drawn there, and gone from its
 * own list, from the drop until its move ends, as a reorder on its way is drawn as it will be.
 */
export interface Landing {
  /** The row as it was dropped, in its own list. */
  readonly row: RowModel;
  /** The list it was dropped on. */
  readonly target: string;
  /** The key of the row that stands in for it there until its copy shows. */
  readonly key: string;
  /** Once the move ended: the copy's key, where the move confirmed one. */
  readonly ended?: { readonly copy?: string };
}

/** A landing under way: what its copy carries, and the uids its list held at the drop. */
interface LiveLanding extends Landing {
  readonly payload: MovePayload;
  readonly before: ReadonlySet<string>;
  /**
   * The copy an earlier move of the row left in that list, its delete refused or unconfirmed,
   * which this move takes up rather than adding one (`move.ts` › `reuse`): drawn as the move, and
   * nothing stands in for it.
   */
  readonly kept?: string;
}

/** What a surface asks of its rows' drag. */
export interface RowDrag {
  /** A list's own order as drawn: the snapshot's, with a reorder sent from here applied. */
  ownOrder(list: ListModel): readonly string[];
  /** A list's open rows in the order drawn: a reorder on its way shows before a snapshot does. */
  drawnOrder(list: ListModel, rows: RowModel[], includeDated?: boolean): RowModel[];
  /**
   * The model as the surface draws it: each row a drop here is moving gone from its own list and in
   * the list it was dropped on, until its move ends (backlog item 606).
   */
  project(model: Model): Model;
  /**
   * The key of the row a stand-in's slot draws: the copy's, once the list it was dropped on shows
   * it, else the stand-in's own.
   */
  landed(key: string, model: Model): string;
  /**
   * The key a row is drawn under: for a copy a drop here moved, its stand-in's, so a surface keeps
   * the row it drew from the drop rather than drawing it away and in again as the copy arrives.
   */
  drawKey(key: string): string;
  /** Whether a row can take a place of its own in its list from here. */
  reorderable(list: ListModel, row: RowModel, group?: string): boolean;
  /** Whether a pointer holds a row lifted, or the keyboard holds one. */
  busy(): boolean;
  /** Refuses the click from a gesture the surface just handled. */
  swallowClick(): void;
  /** What a drop that did not land says, until the next press. */
  notice(): string | undefined;
  /** Says nothing more about a drop. */
  clearNotice(): void;
  /**
   * Puts the row the keyboard holds back where it was picked up, writing nothing.
   *
   * @param say - Whether to say it: not where the surface it was in has gone
   */
  putBack(say: boolean): void;
  /** The surface's keydown: the keyboard's grab. */
  keydown(ev: KeyboardEvent): void;
  /** The surface's keyup: a Space that dropped the held row opens nothing. */
  keyup(ev: KeyboardEvent): void;
  /** The surface's focusout: focus leaving the held row puts it back. */
  focusout(ev: FocusEvent): void;
  /** Before the surface draws: which row's details button holds focus. */
  beforeRender(): void;
  /** Once the surface drew: the drag attached, the grab shown, focus kept on a moved row. */
  updated(): void;
  dispose(): void;
}

/**
 * Whether a row belongs to a reorder run: a row in the list with a UID and a due state the run allows.
 *
 * @param row - The row
 * @param listId - The list
 * @param mode - Which rows may be reordered
 * @returns Whether it does
 */
export function inRun(row: RowModel, listId: string, mode: RunMode = 'undated'): boolean {
  return (
    mode !== 'none' &&
    row.listId === listId &&
    !!row.item.uid &&
    (mode === 'all' || row.item.due.kind === 'none') &&
    !row.moving
  );
}

/**
 * Finds a row by its key, completed or not.
 *
 * @param model - The model
 * @param key - The row's key
 * @returns The row
 */
export function findRow(model: Model, key: string): RowModel | undefined {
  for (const list of model.lists) {
    const row = list.rows.find((each) => each.key === key);
    if (row) return row;
  }
  return undefined;
}

/**
 * A row's uid, read off its key.
 *
 * @param key - The key
 * @returns The uid, or undefined for a row named by its place
 */
const uidOf = (key: string): string | undefined =>
  key.startsWith('uid\n') ? key.slice(key.indexOf('\n', 4) + 1) : undefined;

/**
 * Makes the drag of a surface's rows.
 *
 * @param session - The host's session
 * @param options - Where the surface draws its rows, and what it does for a drag
 * @returns The drag
 */
export function createRowDrag(session: Session, options: RowDragOptions): RowDrag {
  const { host } = session;
  /**
   * The order a reorder on its way draws, by list, until a snapshot after Home Assistant's answer
   * shows the list as it is: the snapshot's sequence when the answer came.
   */
  const pendingMoves = new Map<string, PendingMove & { answeredAt?: number }>();
  /** The row the keyboard holds. */
  let grab: Grab | undefined;
  /** A Space that dropped the held row: its keyup would click the row open. */
  let spaceDropped = false;
  /**
   * The row one of whose controls held focus as the surface was last drawn: a render that moves
   * it in the DOM, as a drop or a snapshot reordering the list does, takes focus from it, which
   * goes back to the same control.
   */
  let focusedRow: string | undefined;
  /** Which of that row's controls held focus: its checkbox, its body or its details button. */
  let focusedPart = ROW_BUTTON;
  /** The link in its notes that held it instead, by its address. */
  let focusedLink: HeldLink | undefined;
  /** What a drop that did not land says, until the next press. */
  let notice: string | undefined;
  /** Whether a pointer holds a row lifted. */
  let dragging = false;
  /** The rows drops here are moving to other lists, by the row's key (backlog item 606). */
  const landings = new Map<string, LiveLanding>();
  /** Each copy a drop here moved, by its key, to its stand-in's (`drawKey`). */
  const aliases = new Map<string, string>();
  /** The drops made here, which give each stand-in a key of its own. */
  let drops = 0;
  /** The model last projected, and the landings it was projected with. */
  let projected: { from: Model; landings: number; model: Model } | undefined;
  let landingsMoved = 0;
  let drag:
    | {
        readonly surface: HTMLElement;
        readonly detach: () => void;
        readonly swallow: () => void;
      }
    | undefined;

  const watch = () => {
    // Answered, and a snapshot since: the list is drawn as Home Assistant has it.
    for (const [listId, drawn] of [...pendingMoves]) {
      if (
        drawn.answeredAt !== undefined &&
        (session.consumer.list(listId)?.seq ?? 0) > drawn.answeredAt
      ) {
        pendingMoves.delete(listId);
      }
    }
  };
  session.watchers.add(watch);

  const strings = () => session.strings();

  const ownOrder = (list: ListModel): readonly string[] => {
    const drawn = pendingMoves.get(list.id);
    return applyMoves(
      list.rows.flatMap((row) => (row.item.uid ? [row.item.uid] : [])),
      drawn ? [drawn] : [],
    );
  };

  const drawnOrder = (list: ListModel, rows: RowModel[], includeDated = false): RowModel[] =>
    pendingMoves.has(list.id) ? inOrder(rows, ownOrder(list), includeDated) : rows;

  /**
   * A landing's copy, once the list it was dropped on shows one: an item that list did not hold at
   * the drop, equal to what the move sends (`matchesPayload`), as the move itself tells its copy.
   *
   * @param model - The model
   * @param landing - The landing
   * @returns The copy's row
   */
  const copyOf = (model: Model, landing: LiveLanding): RowModel | undefined =>
    model.lists
      .find((list) => list.id === landing.target)
      ?.rows.find(
        (row) =>
          !!row.item.uid &&
          !landing.before.has(row.item.uid) &&
          matchesPayload(row.item, landing.payload),
      );

  const project = (model: Model): Model => {
    if (!landings.size) return model;
    if (projected?.from === model && projected.landings === landingsMoved) return projected.model;
    const lists = model.lists.map((list) => {
      let rows = list.rows;
      for (const landing of landings.values()) {
        if (landing.row.listId === list.id) {
          rows = rows.filter((row) => row.key !== landing.row.key);
        }
        if (landing.kept && landing.target === list.id) {
          rows = rows.map((row) => (row.key === landing.kept ? { ...row, moving: true } : row));
          continue;
        }
        const copy = landing.target === list.id ? copyOf(model, landing) : undefined;
        if (copy) aliases.set(copy.key, landing.key);
        if (landing.target === list.id && !copy) {
          // Last in the list's own order, where Home Assistant adds it.
          const last = Math.max(-1, ...list.rows.map((row) => row.item.providerIndex));
          rows = [
            ...rows,
            {
              ...landing.row,
              key: landing.key,
              listId: list.id,
              item: { ...landing.row.item, due: landing.payload.due, providerIndex: last + 1 },
              due: dueState(landing.payload.due, !landing.row.done, model.now),
              intent: undefined,
              checkable: landing.row.checkable && list.can.check,
              moving: true,
            },
          ];
        }
      }
      if (rows === list.rows) return list;
      const open = rows.filter((row) => !row.done);
      return {
        ...list,
        rows,
        openCount: list.available ? open.length : 0,
        overdueCount: list.available ? open.filter((row) => row.due.overdue).length : 0,
      };
    });
    projected = { from: model, landings: landingsMoved, model: { ...model, lists } };
    return projected.model;
  };

  const landed = (key: string, model: Model): string => {
    for (const landing of landings.values()) {
      if (landing.key === key) return copyOf(model, landing)?.key ?? key;
    }
    return key;
  };

  /**
   * Whether a run is drawn in its list's own order. A surface that holds its rows still while a
   * viewer works in it (the sidebar, spec §6.6) keeps a reorder from elsewhere back, so its run
   * can be drawn in an order the list no longer has, which a drop would be worked out from.
   *
   * @param list - The list
   * @param run - The run's uids, in the order drawn
   * @returns Whether it is
   */
  const inOwnOrder = (list: ListModel, run: readonly string[]): boolean => {
    const drawn = new Set(run);
    const own = ownOrder(list).filter((uid) => drawn.has(uid));
    return own.length === run.length && own.every((uid, index) => uid === run[index]);
  };

  const modeOf = (list: ListModel, group: string): RunMode =>
    options.runMode?.(list, group) ?? 'undated';

  /**
   * Whether a row can take a place of its own in its list from here: `canReorder`, with nothing
   * holding it, its check-off settled, and the card not edited.
   *
   * @param list - Its list
   * @param row - The row
   * @param group - The group drawing it
   * @returns Whether it can
   */
  const reorderable = (list: ListModel, row: RowModel, group = ''): boolean => {
    const mode = modeOf(list, group);
    return (
      mode !== 'none' &&
      !host.inert() &&
      !inFlight(row) &&
      canReorder(list, row, session.todos(), mode === 'all') &&
      !session.consumer.ops?.busy(list.id, row.item.uid!)
    );
  };

  /**
   * The rows in a group's reorder run, in the order drawn.
   *
   * @param container - The group's `.todo-rows`
   * @param list - The list
   * @returns The rows
   */
  const runRows = (container: HTMLElement, list: ListModel): HTMLElement[] => {
    const model = session.model();
    const mode = modeOf(list, container.dataset.group ?? '');
    return [...container.querySelectorAll<HTMLElement>(':scope > [data-key]')].filter((each) => {
      const row = findRow(model, each.dataset.key!);
      return !!row && inRun(row, list.id, mode);
    });
  };

  /**
   * A group's rows container.
   *
   * @param group - The group's key
   * @returns Its `.todo-rows`
   */
  const rowsOf = (group: string): HTMLElement | null =>
    options.root()?.querySelector<HTMLElement>(`.todo-rows[data-group="${CSS.escape(group)}"]`) ??
    null;

  /**
   * Says why a reorder or a move did not land, where it is announced and on the surface.
   *
   * @param text - The words
   */
  const sayNotice = (text: string) => {
    notice = text;
    session.announce(text);
    host.requestUpdate();
  };

  /**
   * Says a row went back where it was, at its place among the rows drawn in its group.
   *
   * @param row - The row
   * @param container - Its group's rows
   */
  const sayPutBack = (row: RowModel, container: Element) => {
    const rows = [...container.querySelectorAll<HTMLElement>(':scope > [data-key]')];
    session.announce(
      fill(strings().reorderPutBack, {
        title: row.item.summary,
        position: rows.findIndex((each) => each.dataset.key === row.key) + 1,
        total: rows.length,
      }),
    );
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
      options.reordered?.(list.id);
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
    options.reordered?.(list.id);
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
    // Onto a profile's block: the one of its lists that can take the row, or its details to pick
    // which, where several can (backlog item 821).
    if (targetId.startsWith('profile:')) {
      const members = new Set(options.profileLists?.(targetId.slice('profile:'.length)) ?? []);
      const takers =
        offer.kind === 'move' ? offer.targets.filter((each) => members.has(each.id)) : [];
      if (takers.length === 1) dropOnList(row, takers[0].id, anchor);
      else if (takers.length > 1) options.openDetails(row, anchor);
      return;
    }
    const target =
      offer.kind === 'move' ? offer.targets.find((each) => each.id === targetId) : undefined;
    if (!uid || !source || !target) return;
    const payload = losslessPayload(row, target);
    if (!payload || repeats(host.hass(), row.listId)) {
      options.openDetails(row, anchor, target.id);
      return;
    }
    const names = { source: source.name, target: target.name };
    // Its notes as every write sends them (DESIGN A3): the notes line carried whole to a list that
    // keeps notes; to one that does not, `lossless` has already sent it to its details, which say so.
    const { summary, due } = row.item;
    const description = notesToSend(row.item.description, {}, target.keeps.notes);
    const draft = { summary, due, description };
    // A copy an earlier move left there, which the move takes up as `move.ts` › `reuse` does: held
    // by the list exactly once, as it was sent.
    const ops = session.consumer.ops;
    const remembered = ops?.rememberedCopy(row.listId, uid, target.id);
    const there = target.rows.filter((each) => each.item.uid === remembered);
    const kept =
      remembered !== undefined &&
      !ops?.list(target.id)?.behind &&
      there.length === 1 &&
      there[0].item.identity &&
      matchesPayload(there[0].item, payload)
        ? there[0].key
        : undefined;
    // Drawn in its new list from the drop, not once the move has run (backlog item 606). Each drop's
    // stand-in has a key of its own, which no copy an earlier drop left there is drawn under.
    drops += 1;
    const landing: LiveLanding = {
      row,
      target: target.id,
      key: `moving\n${target.id}\n${uid}\n${drops}`,
      payload,
      before: new Set(target.rows.flatMap((each) => (each.item.uid ? [each.item.uid] : []))),
      kept,
    };
    landings.set(row.key, landing);
    landingsMoved += 1;
    const moving = session.move(row.listId, uid, target.id, draft, (each) => {
      if (each.step !== 'done') return;
      // Ended: each list draws what it holds, the copy and, where the move left it, the original.
      if (landings.get(row.key) === landing) {
        landings.delete(row.key);
        landingsMoved += 1;
        const copy = each.copy ? `uid\n${target.id}\n${each.copy}` : undefined;
        // A copy taken up keeps the key it was drawn under.
        if (copy && !aliases.has(copy)) aliases.set(copy, landing.key);
        options.landing?.({ row, target: target.id, key: landing.key, ended: { copy } });
      }
      const line = moveText(each.outcome, strings(), names);
      const said = each.error ? `${line} ${each.error}` : line;
      if (each.outcome === 'moved') session.announce(said);
      else sayNotice(said);
      host.requestUpdate();
    });
    if (!moving) {
      landings.delete(row.key);
      landingsMoved += 1;
      sayNotice(strings().moveNotStarted);
    } else if (landings.get(row.key) === landing) {
      options.landing?.({ row, target: target.id, key: landing.key });
    }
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
      reorderable(list, row, group)
    ) {
      const rows = runRows(container, list);
      // A run drawn in an order the list no longer has takes no place: it would land by it.
      if (
        rows.length > 1 &&
        rows.includes(element) &&
        inOwnOrder(
          list,
          rows.flatMap((each) => uidOf(each.dataset.key!) ?? []),
        )
      ) {
        run = { rows, container };
      }
    }
    // Only the lists drawn as somewhere to drop it.
    const offer = moveOffer(model, row, session.todos(), { busy: false, inert: false });
    const drawn = new Set(
      [...(options.root()?.querySelectorAll<HTMLElement>(options.targets) ?? [])].map(targetList),
    );
    const takers = new Set(offer.kind === 'move' ? offer.targets.map((each) => each.id) : []);
    const lists = new Set([
      ...[...takers].filter((id) => drawn.has(id)),
      // A profile's block takes the row where one of its lists can (backlog item 821).
      // Not the block it is in: a drop there reorders its run, or does nothing, as in a list's.
      ...[...drawn].filter((id) => {
        if (!id.startsWith('profile:')) return false;
        const members = options.profileLists?.(id.slice('profile:'.length)) ?? [];
        return !members.includes(list.id) && members.some((each) => takers.has(each));
      }),
    ]);
    return run || lists.size ? { key: row.key, listId: list.id, run, lists } : undefined;
  };

  /**
   * Whether a lifted row's run is drawn as it was when pressed (`drag.ts`): the same rows, in the
   * same order, still on the page, and in the order its list has.
   *
   * @param source - What the row was pressed with
   * @returns Whether it is
   */
  const dragCurrent = (source: DragSource): boolean => {
    if (!source.run) return true;
    const { rows, container } = source.run;
    const list = session.model().lists.find((each) => each.id === source.listId);
    const now = container.isConnected && list ? runRows(container, list) : [];
    return (
      !!list &&
      now.length === rows.length &&
      now.every((each, index) => each === rows[index]) &&
      inOwnOrder(
        list,
        now.flatMap((each) => uidOf(each.dataset.key ?? '') ?? []),
      )
    );
  };

  /** A row the pointer let go of (`drag.ts`). */
  const dragDrop = (source: DragSource, dropped: Drop) => {
    const model = session.model();
    const row = findRow(model, source.key);
    const list = row && model.lists.find((each) => each.id === row.listId);
    const uid = row?.item.uid;
    if (!row || !list || !uid) return;
    const element = options
      .root()
      ?.querySelector<HTMLElement>(`[data-key="${CSS.escape(source.key)}"] ${ROW_BUTTON}`);
    if (dropped.kind === 'list') {
      if (element) dropOnList(row, dropped.listId, element);
      return;
    }
    if (!source.run || !reorderable(list, row, source.run.container.dataset.group)) return;
    const run = source.run.rows.flatMap((each) => uidOf(each.dataset.key ?? '') ?? []);
    const previous = previousFor(ownOrder(list), uid, run, dropped.at);
    if (previous === undefined) return;
    // Another card's reorder of the list went out since this row was lifted: it goes back, and
    // says so, as the keyboard's does.
    if (session.consumer.ops?.reordering(list.id)) {
      sayPutBack(row, source.run.container);
      return;
    }
    reorder(list, row, previous);
  };

  /**
   * Draws the held row where the keyboard put it: by CSS `order`, so the focused button is never
   * taken out of the DOM, which would drop its focus. Everything else in the group keeps its place,
   * "+N more" and a row's placeholder included.
   */
  const showGrab = () => {
    if (!grab) return;
    const container = rowsOf(grab.group);
    if (!container) return;
    const children = [...container.children] as HTMLElement[];
    const member = (each: HTMLElement) =>
      each.dataset.key !== undefined && grab!.run.includes(uidOf(each.dataset.key) ?? '');
    const preview = grabOrder(grab);
    const slots = children.flatMap((each, index) => (member(each) ? [index] : []));
    children.forEach((each, index) => {
      each.style.order = String(
        member(each) ? slots[preview.indexOf(uidOf(each.dataset.key!)!)] : index,
      );
      if (each.dataset.key === grab!.key) each.setAttribute('data-grabbed', '');
      else each.removeAttribute('data-grabbed');
    });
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

  function putBack(say: boolean): void {
    const held = grab;
    if (!held) return;
    grab = undefined;
    clearGrab(held.group);
    options.moved(false);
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
    // A reorder of the list still on its way, or its run drawn in an order the list no longer has:
    // this one would be worked out from an order about to change, or already changed, so it goes
    // back.
    if (list && (session.consumer.ops?.reordering(list.id) || !inOwnOrder(list, held.run))) {
      grab = held;
      putBack(true);
      return;
    }
    options.moved(false);
    if (row && list && held.at !== held.from && reorderable(list, row, held.group)) {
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
  const keydown = (ev: KeyboardEvent) => {
    const body = bodyAt(ev.target);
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
      !reorderable(list, row, group)
    ) {
      return;
    }
    const run = runRows(container, list).flatMap((each) => uidOf(each.dataset.key!) ?? []);
    const from = run.indexOf(row.item.uid!);
    if (run.length < 2 || from < 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    // Drawn in an order the list no longer has, as a held sidebar draws a reorder from elsewhere:
    // it stays where it is, and says so.
    if (!inOwnOrder(list, run)) {
      sayPutBack(row, container);
      return;
    }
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

  return {
    ownOrder,
    drawnOrder,
    project,
    landed,
    drawKey: (key) => aliases.get(key) ?? key,
    reorderable,
    busy: () => dragging || !!grab,
    swallowClick: () => drag?.swallow(),
    notice: () => notice,
    clearNotice: () => {
      if (notice === undefined) return;
      notice = undefined;
      host.requestUpdate();
    },
    putBack,
    keydown,

    keyup(ev: KeyboardEvent): void {
      // The keyup of a Space that dropped the held row would click it open.
      if (spaceDropped && ev.key === ' ') {
        spaceDropped = false;
        ev.preventDefault();
        drag?.swallow();
      }
    },

    focusout(ev: FocusEvent): void {
      const held = grab;
      if (!held) return;
      // The grab's keys are its body's: focus leaving the body, for the row's own checkbox too,
      // puts it back.
      const rowOf = (element: EventTarget | null) =>
        bodyAt(element)?.closest<HTMLElement>('[data-key]');
      if (
        rowOf(ev.target)?.dataset.key === held.key &&
        rowOf(ev.relatedTarget)?.dataset.key !== held.key
      ) {
        putBack(true);
      }
    },

    beforeRender(): void {
      const active = deepActive();
      const part = ROW_CONTROLS.find((each) => active?.matches(each));
      focusedLink = heldLink(active);
      focusedRow =
        (part || focusedLink) && options.root()?.contains(active)
          ? (active!.closest<HTMLElement>('[data-key]')?.dataset.key ?? undefined)
          : undefined;
      if (part) focusedPart = part;
    },

    updated(): void {
      const surface = options.root();
      if (drag && drag.surface !== surface) {
        drag.detach();
        drag = undefined;
      }
      if (!surface) {
        if (grab) putBack(false);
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
              options.moved(lifted);
            },
            targets: options.targets,
            scroller: options.scroller,
          }),
        };
      }
      // A held row whose run changed under it, an item added or gone, or one the list now orders
      // otherwise, is put back; otherwise it stays where the keyboard put it, whatever the render
      // drew.
      if (grab) {
        const container = rowsOf(grab.group);
        const list = session.model().lists.find((each) => each.id === grab!.listId);
        const run =
          container && list
            ? runRows(container, list).flatMap((each) => uidOf(each.dataset.key!) ?? [])
            : [];
        if (run.join('\n') === grab.run.join('\n') && list && inOwnOrder(list, run)) showGrab();
        else putBack(true);
      }
      // A row that held focus and was moved by this render gets it back; focus that left the row
      // on its own stays where it went.
      const held = focusedRow;
      const link = focusedLink;
      focusedRow = focusedLink = undefined;
      if (held !== undefined && !grab) {
        const active = deepActive();
        const row = surface.querySelector<HTMLElement>(`[data-key="${CSS.escape(held)}"]`);
        const lost = !active || active === document.body || active === session.focusTarget();
        // A link keeps focus as its notes change, and may name another address by then.
        if (row && (lost || (link && heldLink(active) && row.contains(active)))) {
          const target = link ? linkAgain(row, link) : row.querySelector<HTMLElement>(focusedPart);
          if (target !== active) target?.focus({ preventScroll: true });
        }
      }
    },

    dispose(): void {
      drag?.detach();
      drag = undefined;
      session.watchers.delete(watch);
    },
  };
}
