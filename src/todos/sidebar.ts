/**
 * The sidebar (spec §6): the glance beside the calendar. A mode control, Today then Lists, as the
 * To-dos view starts with Today top left; a block per list or per section, each with a header
 * that routes into the To-dos view; rows filling the room the sidebar has (`fill.ts`); and a foot
 * that opens the To-dos view. It docks at the inline start; the card decides where it fits and
 * whether it shows, and draws its region before this file arrives.
 *
 * It never moves under a finger (spec §6.6): while a viewer works in it, every block keeps its
 * rows by key, a row that leaves its list leaves a placeholder in its slot, and anything new waits;
 * 5 s after the last press, keyboard focus or popover, the room is shared out again, once.
 *
 * In Lists mode its rows drag as the To-dos view's do (backlog item 551, `row-drag.ts`): an undated
 * open row reorders among the undated rows its list's block draws, which its block shows at once,
 * and a row Move takes drops onto another list's block, where it shows at once as well, its own
 * block closing up (backlog item 606). Today mode's sections follow due dates and hold no list to
 * drop on, so nothing drags there.
 *
 * Its rows are never measured to plan them: the scroller and a hidden probe of each kind of header
 * and row are, by a `ResizeObserver`, read together in one frame and committed once.
 */

import type { TemplateResult } from 'lit';

import { type PressResult, deepActive, inClosedDialog, modality } from './checkoff';
import { SIDEBAR_GROWTH, densityOf, densityStyle } from './density';
import { NO_DUE } from './due';
import { type Fit, NO_FIT, fillLists, fillWithMore, fit as fitRoom, room } from './fill';
import { ICON_CHEVRON, ICON_PLUS } from './icons';
import type { TodoHost, TodoPeek, TodoSurfaceHandle } from './kit';
import type { ListModel, Model, RowModel } from './model';
import { createRowMotion, leaving } from './motion';
import { addSession, checkoffText, itemSession } from './popover';
import { inFlight, rowTemplate, whenEnded } from './row';
import { type Landing, createRowDrag, findRow, inRun } from './row-drag';
import type { Session } from './session';
import {
  type BlockStatus,
  type SidebarBlock,
  type SidebarMode,
  listBlocks,
  offersToday,
  shownLists,
  todayBlocks,
  todayCount,
} from './sidebar-model';
import {
  countText,
  dueDay,
  dueText,
  fill,
  relativeDay,
  shortDue,
  timeText,
  weekdayDay,
} from './text';
import { WRITES_FROM, atLeast, parseVersion } from './version';
import type { TodoPopoverSession } from '../interaction/popover-model';

/**
 * How long after the overdue entry's press the sidebar may still move focus to its Overdue heading,
 * once it is drawn (backlog item 559).
 */
export const OVERDUE_FOCUS_MS = 2_000;
/** How long the sidebar stays held after the last press, keyboard focus or popover (spec §6.6). */
export const HOLD_IDLE_MS = 5_000;
/** How long after its send a check-off made here still holds the sidebar (spec §6.6). */
export const HOLD_SENT_MS = 15_000;
/** The title room below which every row of Lists mode takes two lines (spec §6.4). */
export const TWO_LINE_BELOW = 110;
/** How far past that line the title room must come back before rows take one line again. */
const TWO_LINE_HYSTERESIS = 8;
/** The gap between a one-line row's title and its due word. */
const DUE_GAP = 8;
/** The sidebar width below which another year's date is written numerically (spec §6.4). */
export const COMPACT_BELOW = 280;
/** How recently a row must have moved for a press on it to be ignored (R3-02). */
const MOVED_GUARD_MS = 500;

/** What the sidebar measures, from its probes and its scroller. */
interface Readings {
  /** The scroller's content height. */
  readonly height: number;
  /** A block's header, with the block's own padding and border. */
  readonly header: number;
  /** A one-line row, a two-line row and a status row. */
  readonly row: number;
  readonly row2: number;
  readonly status: number;
  /** A "+N more" line under a block cut short. */
  readonly more: number;
  /** A one-line row's room for its title with no due word beside it. */
  readonly room: number;
  /** The widest due word Lists mode would draw. */
  readonly due: number;
  /** The sidebar's own width. */
  readonly width: number;
}

/**
 * What each card's sidebar last measured, and whether its rows took two lines: a sidebar made
 * again for the card starts from them. It is made again on the way back from the To-dos view, and
 * after a reset or a reconnect; starting unmeasured, it drew its blocks unseen for a frame beside
 * a calendar already whole, its pictures and names gone and back (backlog item 547). Kept by the
 * card's host, which outlives the session a disconnect releases; a reading that has gone stale is
 * corrected by the observer's first report.
 */
const lastReadings = new WeakMap<TodoHost, { readings: Readings; twoLine: boolean }>();

/**
 * Whether two fits draw alike.
 *
 * @param a - One fit
 * @param b - The other
 * @returns `true` where every growth and the panel's end are the same
 */
const sameFit = (a: Fit, b: Fit): boolean =>
  a.panelEnd === b.panelEnd &&
  a.give.row === b.give.row &&
  a.give.head === b.give.head &&
  a.give.gap === b.give.gap &&
  a.give.foot === b.give.foot;

/** A block as last planned: its rows by key, kept while the sidebar is held. */
interface PlannedBlock {
  readonly key: string;
  readonly slots: readonly string[];
  readonly status?: BlockStatus;
  readonly list?: ListModel;
  readonly tomorrow?: boolean;
  /** Whether it draws a "+N more" line, held with the plan so the line never comes or goes. */
  readonly more: boolean;
}

/** The plan the sidebar last drew. */
interface Plan {
  readonly mode: SidebarMode;
  /** The shown lists, which a change of the filter's releases the hold for. */
  readonly shown: string;
  readonly blocks: readonly PlannedBlock[];
  /** Drawn before anything was measured, at each list's minimum; never held. */
  readonly provisional: boolean;
  /** Whether its rows are one line each, and how tall they are: held with the plan. */
  readonly one: boolean;
  readonly rowPx?: number;
  /** What its rows, headers and gaps grow by, and where its panel ends: held with it (605). */
  readonly fit: Fit;
  /** The reading it was made from, so a fit that changed with the to-dos eases and one a new
      measurement changed does not. */
  readonly measuredBy?: Readings;
}

/** The sidebar's handle, with what the card's Reset and the overlay read. */
export interface SidebarSurface extends TodoSurfaceHandle {
  /** The mode it draws. */
  mode(): SidebarMode;
  /** Whether that mode is other than the one the author's `sidebar_mode` would draw now. */
  differs(): boolean;
  /**
   * Today mode, chosen as a press chooses it, with focus on its Overdue heading once drawn: where
   * the overdue entry on a calendar day leads (spec §4.1, §8.7).
   */
  showOverdue(): void;
}

/**
 * Makes the sidebar for a host.
 *
 * @param session - The host's session
 * @param handoff - Opens the To-dos view on a destination, focus to its pane's title (spec §8.7)
 * @returns The sidebar
 */
export function createSidebar(
  session: Session,
  handoff: (destination: string) => void,
  overdue = false,
): SidebarSurface {
  const { host, kit } = session;
  const { html, nothing, repeat, styleMap } = kit.lit;
  // A viewer's mode, else none, which follows the author's: the card holds it, so it outlives this
  // sidebar and follows a new configuration (spec §6.3, §8.6).
  const chosen = (): SidebarMode | undefined => session.sidebarMode();
  let readings: Readings | undefined = lastReadings.get(host)?.readings;
  let twoLine = lastReadings.get(host)?.twoLine ?? false;
  /**
   * Whether this sidebar has taken a reading of its own. Until then a plan drawn from the card's
   * last reading is provisional, so the first reading always replaces it, held or not: opened on
   * the overdue entry's heading, the focus holds it at once, and the dashboard may have changed
   * size while it was closed.
   */
  let measuredHere = false;
  let plan: Plan | undefined;
  /** Whether the last plan's fit changed with the to-dos rather than with a measurement. */
  let easeFit = false;
  /** How many plans have been made fresh: a landing puts back only what it changed in its own. */
  let generation = 0;
  /**
   * What a drop's move changed in the held plan, by the moved row's key, and the plan it changed
   * (backlog item 606): the block it left and the block it joined, each with how many slots it drew
   * before the drop. Its end undoes this drop alone, by the lists' order as it is then, since
   * another drop may have changed the same blocks since.
   */
  const landingsHeld = new Map<
    string,
    {
      readonly plan: number;
      source?: { readonly key: string; readonly size: number };
      target?: { readonly key: string; readonly size: number };
    }
  >();
  let pointerDown = false;
  /**
   * Popovers of the sidebar's open now, each holding it: a to-do's details, an add, a block's peek,
   * and a to-do's details opened from that peek, above it.
   */
  let popovers = 0;
  let idleUntil = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  /** Check-offs pressed here that hold the sidebar, by row key, with when they were first seen sent. */
  const pressed = new Map<string, number | undefined>();
  /** Rows checked here, which keep their slots until the hold releases (spec §6.7). */
  const checkedHere = new Set<string>();
  /** The heights rows had when they left their slots, which their placeholders keep (spec §6.6). */
  const goneHeights = new Map<string, number>();
  const sentTimers = new Set<ReturnType<typeof setTimeout>>();
  const positions = new Map<string, string>();
  const movedAt = new Map<string, number>();
  /** The sizes the observer last reported, by what each element measures. */
  const sizes = new Map<Element, { inline: number; block: number }>();
  let observer: ResizeObserver | undefined;
  const observed = new Set<Element>();
  /** Cancels the reading asked for in the next frame, by the API that asked for it. */
  let cancelFrame: (() => void) | undefined;
  let focusMemo: { key: string; block: string; order: string[] } | undefined;
  /** The block whose "+N more" has focus, which hands it to the block's route if it goes. */
  let moreFocus: string | undefined;
  /**
   * The block whose "+N more" a peek opened from, and the count it last showed: the line stays that
   * button while the peek is open and the sidebar held after it, though nothing is left hidden, so
   * the peek keeps its anchor and focus can come back to it (`moreLine`).
   */
  let peekLine: { key: string; count: number } | undefined;
  let dues: string[] = [];
  let disposed = false;
  /** Whether focus goes to the Overdue heading once it is drawn. */
  let toOverdue = false;
  /** Until when the overdue entry's press may still move focus to the Overdue heading. */
  let toOverdueUntil = 0;
  const stopModality = session.trackModality();
  const stopPointer = () => {
    if (!pointerDown) return;
    pointerDown = false;
    document.removeEventListener('pointerup', stopPointer, true);
    document.removeEventListener('pointercancel', stopPointer, true);
    touch();
  };

  const strings = () => session.strings();
  const root = () => host.root()?.querySelector<HTMLElement>('.todo-sb') ?? null;
  /** The scroller, whose rows leave and arrive in place once a hold ends (backlog item 459). */
  const scroller = () => root()?.querySelector<HTMLElement>('.todo-sb-scroll') ?? null;
  const motion = createRowMotion(() => host.inert());

  // Lists mode's rows drag (backlog item 551): each list's block is somewhere to drop a row.
  const rowDrag = createRowDrag(session, {
    root,
    scroller: '.todo-sb-scroll',
    targets: '.todo-sb-block[data-block-key^="list:"]',
    openDetails: (row, anchor, moveTo) =>
      openPopover(
        itemSession(session, row.listId, row.key, () => host.requestUpdate(), moveTo),
        anchor,
      ),
    moved: () => touch(),
    reordered: (listId) => {
      resorts.add(listId);
      host.requestUpdate();
    },
    landing: (landing) => {
      if (disposed) return;
      if (landing.ended) settleLanding(landing);
      else land(landing);
      host.requestUpdate();
    },
  });

  /** What a mode draws: Lists where Today is not offered (spec §6.5). */
  const drawnAs = (wanted: SidebarMode, model: Model): SidebarMode =>
    wanted === 'today' && offersToday(model) ? 'today' : 'lists';

  /** The mode drawn: the author's while the card is edited, else the viewer's, else the author's. */
  const modeOf = (model: Model): SidebarMode =>
    drawnAs(
      host.inert() ? host.setup().sidebarMode : (chosen() ?? host.setup().sidebarMode),
      model,
    );

  //---------------------------------------------------------------------------
  // THE HOLD (spec §6.6)
  //---------------------------------------------------------------------------

  /** Something the viewer did here ended: the sidebar stays as it is for 5 s more. */
  function touch(): void {
    if (disposed) return;
    idleUntil = Date.now() + HOLD_IDLE_MS;
    clearTimeout(idle);
    idle = setTimeout(() => {
      idle = undefined;
      host.requestUpdate();
    }, HOLD_IDLE_MS);
  }

  /** Lets go at once: a mode switched, the filter changed what it shows. */
  const release = () => {
    plan = undefined;
    idleUntil = 0;
    pressed.clear();
    checkedHere.clear();
    goneHeights.clear();
  };

  /**
   * The lists a reorder made here went out for or settled in, whose blocks the next draw sorts
   * again (`resort`). Not at once: a reorder settles while the store is still taking the snapshot
   * that confirms it, before the session's model shows it.
   */
  const resorts = new Set<string>();

  /** Whether focus that arrived by keyboard is inside the sidebar; a tap's focus is not. */
  const keyboardInside = () => {
    const surface = root();
    const active = deepActive();
    return modality.keyboard && !!surface && !!active && surface.contains(active);
  };

  /**
   * Whether a check-off made here still holds the sidebar: held, or sent and not yet confirmed, at
   * most 15 s after its send. One that has settled starts the 5 s of quiet.
   *
   * @param model - The model
   * @returns Whether one does
   */
  const pending = (model: Model) => {
    const now = Date.now();
    for (const [key, sentAt] of pressed) {
      const row = findRow(model, key);
      if (row && inFlight(row)) {
        if (row.intent!.state === 'held') continue;
        if (sentAt === undefined) {
          pressed.set(key, now);
          const timer = setTimeout(() => {
            sentTimers.delete(timer);
            host.requestUpdate();
          }, HOLD_SENT_MS);
          sentTimers.add(timer);
          continue;
        }
        if (now - sentAt < HOLD_SENT_MS) continue;
      }
      pressed.delete(key);
      touch();
    }
    return pressed.size > 0;
  };

  /**
   * Whether the sidebar is held now: a press, keyboard focus or a popover of its own, a check-off
   * on its way, or less than 5 s since the last of them ended.
   *
   * @param model - The model
   * @returns Whether it is
   */
  const held = (model: Model) =>
    pending(model) || pointerDown || popovers > 0 || keyboardInside() || Date.now() < idleUntil;

  /**
   * A reorder made here went out or settled: its list's block draws its undated rows in the order
   * the list now has, the reorder on its way applied, though the sidebar is held, since the viewer
   * moved them. Every other slot keeps its place, a placeholder or a checked row included, and
   * nothing new comes in.
   *
   * @param held - The plan held
   * @param model - The model the draw uses
   * @param listId - The list
   * @returns The plan, its list's block sorted again
   */
  const resort = (held: Plan, model: Model, listId: string): Plan => {
    const list = model.lists.find((each) => each.id === listId);
    if (!list) return held;
    const place = new Map(rowDrag.ownOrder(list).map((uid, index) => [uid, index]));
    const at = (key: string) => place.get(findRow(model, key)?.item.uid ?? '') ?? Infinity;
    return {
      ...held,
      blocks: held.blocks.map((block) => {
        if (block.key !== `list:${listId}`) return block;
        const runAt: number[] = [];
        const run: string[] = [];
        block.slots.forEach((key, index) => {
          const row = findRow(model, key);
          if (row && inRun(row, listId)) {
            runAt.push(index);
            run.push(key);
          }
        });
        run.sort((a, b) => at(a) - at(b));
        const slots = [...block.slots];
        runAt.forEach((index, n) => (slots[index] = run[n]));
        return { ...block, slots };
      }),
    };
  };

  /**
   * Each list's rows in the order Lists mode draws them, as they are now, a drop on its way
   * included (`row-drag.ts` › `project`).
   *
   * @returns The rows' keys, by block
   */
  const listOrders = (): ReadonlyMap<string, string[]> => {
    const model = rowDrag.project(session.model());
    const fresh = freshBlocks(model, 'lists', shownLists(model, new Set(host.hiddenLists())));
    return new Map(fresh.map((block) => [block.key, block.rows.map((row) => row.key)]));
  };

  /**
   * Slots a row among a block's slots where its list draws it: before the first slot drawn after
   * it, else last.
   *
   * @param slots - The block's slots
   * @param order - Its list's rows in the order drawn
   * @param key - The row
   * @returns The slots, the row among them
   */
  const slotIn = (slots: readonly string[], order: readonly string[], key: string): string[] => {
    const at = order.indexOf(key);
    const before = slots.findIndex((each) => order.indexOf(each) > at);
    const next = [...slots];
    next.splice(before < 0 ? next.length : before, 0, key);
    return next;
  };

  /**
   * Takes a block's slots down to a count, the rows its list draws last going first; a slot whose
   * row left keeps its place.
   *
   * @param slots - The slots, changed in place
   * @param order - The list's rows in the order drawn
   * @param size - The count
   */
  const trimTo = (slots: string[], order: readonly string[], size: number) => {
    while (slots.length > size) {
      const at = slots.reduce(
        (last, key, index) =>
          order.indexOf(key) > (last < 0 ? -1 : order.indexOf(slots[last])) ? index : last,
        -1,
      );
      if (at < 0) return;
      slots.splice(at, 1);
    }
  };

  /**
   * Brings a block's slots up to a count, each time with the first of its list's rows it holds no
   * slot for, where its list draws it.
   *
   * @param slots - The slots
   * @param order - The list's rows in the order drawn
   * @param size - The count
   * @returns The slots
   */
  const fillTo = (slots: string[], order: readonly string[], size: number): string[] => {
    let next = slots;
    while (next.length < size) {
      const key = order.find((each) => !next.includes(each));
      if (key === undefined) break;
      next = slotIn(next, order, key);
    }
    return next;
  };

  /**
   * A drop here started moving a row to another list (backlog item 606): though the sidebar is
   * held, since the viewer moved it, the row leaves its block at once, the next of its list's rows
   * taking its place where the block is cut short, and it joins the block of the list it was
   * dropped on where that list will draw it, that block's last row going under its "+N more" to
   * make room. Every other slot keeps its place.
   *
   * @param landing - The landing
   */
  const land = (landing: Landing) => {
    if (!plan || plan.mode !== 'lists') return;
    const orders = listOrders();
    const saved: NonNullable<ReturnType<typeof landingsHeld.get>> = { plan: generation };
    plan = {
      ...plan,
      blocks: plan.blocks.map((block) => {
        const order = orders.get(block.key) ?? [];
        if (block.key === `list:${landing.row.listId}` && block.slots.includes(landing.row.key)) {
          const slots = block.slots.filter((key) => key !== landing.row.key);
          const next = block.more && order.find((key) => !slots.includes(key));
          if (next) slots.push(next);
          saved.source = { key: block.key, size: block.slots.length };
          return { ...block, slots, status: slots.length || block.more ? block.status : 'allDone' };
        }
        if (block.key === `list:${landing.target}` && order.includes(landing.key)) {
          const slots = slotIn(block.slots, order, landing.key);
          // Past the last row a block cut short draws, it is under the block's "+N more".
          if (block.more && slots[slots.length - 1] === landing.key) return block;
          if (block.more) slots.pop();
          saved.target = { key: block.key, size: block.slots.length };
          return { ...block, slots, status: block.status === 'allDone' ? undefined : block.status };
        }
        return block;
      }),
    };
    landingsHeld.set(landing.row.key, saved);
  };

  /**
   * A drop's move ended (backlog item 606): the held plan draws what each list holds, undoing what
   * that drop changed and nothing another drop did since. The copy takes its stand-in's slot where
   * the move confirmed one, else the stand-in leaves; and where the move left the original, it
   * comes back where its list draws it. A block cut short then draws as many slots as it did before
   * the drop, the first of its list's rows it holds no slot for coming up from under "+N more", or
   * the last of those it does going back under it, whichever drop brought them.
   *
   * @param landing - The landing, ended
   */
  const settleLanding = (landing: Landing) => {
    const saved = landingsHeld.get(landing.row.key);
    landingsHeld.delete(landing.row.key);
    if (!plan || !saved || saved.plan !== generation) return;
    const model = session.model();
    const original = findRow(model, landing.row.key);
    const copy = landing.ended?.copy;
    const landed = copy && findRow(model, copy) ? copy : undefined;
    const orders = listOrders();
    plan = {
      ...plan,
      blocks: plan.blocks.map((block) => {
        const order = orders.get(block.key) ?? [];
        if (
          block.key === saved.source?.key &&
          original &&
          !original.done &&
          !block.slots.includes(landing.row.key)
        ) {
          const slots = slotIn(block.slots, order, landing.row.key);
          if (block.more) trimTo(slots, order, saved.source.size);
          return { ...block, slots, status: block.status === 'allDone' ? undefined : block.status };
        }
        if (block.key !== saved.target?.key || !block.slots.includes(landing.key)) return block;
        // A copy the block already draws, as one the move took up that this drop did not expect,
        // is not drawn twice.
        if (landed && !block.slots.includes(landed)) {
          return {
            ...block,
            slots: block.slots.map((key) => (key === landing.key ? landed : key)),
          };
        }
        let slots = block.slots.filter((key) => key !== landing.key);
        if (block.more) slots = fillTo(slots, order, saved.target.size);
        return { ...block, slots, status: slots.length || block.more ? block.status : 'allDone' };
      }),
    };
  };

  //---------------------------------------------------------------------------
  // THE PLAN (spec §6.6)
  //---------------------------------------------------------------------------

  /**
   * How many item rows each block draws: at each list's minimum until the sidebar is measured,
   * then the fill, one rule in both modes: Today's sections share the room as Lists' lists do,
   * each keeping its minimum and the longer ones the rest, so either mode fits without scrolling
   * and every section cut short says "+N more" (backlog item 559).
   *
   * @param blocks - The blocks
   * @param mode - The mode
   * @returns Each block's rows
   */
  const share = (blocks: readonly SidebarBlock[], mode: SidebarMode): number[] => {
    const minimum = session.todos().sidebar_min_rows;
    if (!readings) return blocks.map((block) => Math.min(minimum, block.rows.length));
    const measured = readings;
    const counts = blocks.map((block) => block.rows.length);
    const fit = (taken: number): number[] => {
      const space = room(
        measured.height - taken,
        blocks.map(() => measured.header),
        blocks.filter((block) => block.status).length,
        mode === 'today' || twoLine ? measured.row2 : measured.row,
        measured.status,
      );
      return [...fillLists(counts, minimum, space.rows, space.over).rows];
    };
    // Every block cut short draws "+N more" under its rows, which the room has to hold too.
    return fillWithMore(counts, fit, measured.more);
  };

  /**
   * The room the fill left, shared out to the rows, headers and gaps it drew (backlog item 605,
   * `fill.ts` › `fill`), from the same readings the fill counted with: each block's header, its
   * rows, its status row and its "+N more" line. A row height the author set keeps its rows as
   * they are; the rest still grows.
   *
   * @param blocks - The blocks drawn
   * @param counts - The rows each draws
   * @param one - Whether its rows are one line each
   * @param fitted - Whether the panel ended early last time
   * @returns The fit
   */
  const fitOf = (
    blocks: readonly SidebarBlock[],
    counts: readonly number[],
    one: boolean,
    fitted: boolean,
  ): Fit => {
    if (!readings || !measuredHere || blocks.length === 0) return NO_FIT;
    const todos = session.todos();
    const growth = SIDEBAR_GROWTH[densityOf(todos)];
    const rowPx = one ? readings.row : readings.row2;
    const rows = counts.reduce((sum, count) => sum + count, 0);
    const used =
      blocks.length * readings.header +
      rows * rowPx +
      blocks.filter((block) => block.status).length * readings.status +
      counts.filter((count, at) => count < blocks[at].rows.length).length * readings.more;
    return fitRoom(
      readings.height,
      used,
      blocks.length,
      rows,
      {
        row: todos.sidebar_row_height ? 0 : one ? growth.row : growth.row2,
        head: growth.head,
        gap: growth.gap,
        foot: growth.foot,
      },
      fitted,
    );
  };

  /**
   * The blocks to draw, and the rows of each: a fresh plan, or the held one with each row's
   * values as they are now and a placeholder where one left.
   *
   * @param model - The model
   * @param mode - The mode
   * @param lists - The shown lists
   * @returns The blocks
   */
  /** A mode's blocks as they are now, each with every row it holds, before any plan. */
  const freshBlocks = (model: Model, mode: SidebarMode, lists: readonly ListModel[]) =>
    mode === 'today'
      ? todayBlocks(lists, model.now)
      : // A reorder made here and still on its way draws as it will be (`row-drag.ts`).
        listBlocks(lists).map((block) =>
          block.list ? { ...block, rows: rowDrag.drawnOrder(block.list, [...block.rows]) } : block,
        );

  const blocksToDraw = (model: Model, mode: SidebarMode, lists: readonly ListModel[]) => {
    const fresh = freshBlocks(model, mode, lists);
    const shown = lists.map((list) => list.id).join('\n');
    if (plan && (plan.mode !== mode || plan.shown !== shown)) release();
    if (!plan || plan.provisional || !held(model)) {
      const counts = share(fresh, mode);
      const one = mode === 'lists' && !twoLine;
      const next = fitOf(fresh, counts, one, plan?.fit.fitted ?? false);
      easeFit =
        !!plan && !plan.provisional && plan.measuredBy === readings && !sameFit(plan.fit, next);
      goneHeights.clear();
      landingsHeld.clear();
      generation += 1;
      if (!popovers) peekLine = undefined;
      plan = {
        mode,
        shown,
        provisional: !readings || !measuredHere,
        one,
        rowPx: readings && (one ? readings.row : readings.row2),
        fit: next,
        measuredBy: readings,
        blocks: fresh.map((block, at) => ({
          key: block.key,
          slots: block.rows.slice(0, counts[at]).map((row) => row.key),
          status: block.status,
          list: block.list,
          tomorrow: block.tomorrow,
          more: counts[at] < block.rows.length,
        })),
      };
    } else {
      for (const listId of resorts) plan = resort(plan, model, listId);
    }
    resorts.clear();
    return plan.blocks.map((planned) => {
      const now = fresh.find((block) => block.key === planned.key);
      // A row checked here keeps its slot; one completed elsewhere leaves it, as a deleted one
      // does (spec §6.6). A stand-in's slot draws the copy once its list shows it (backlog item
      // 606).
      const slots = planned.slots.map((key) => {
        const row = findRow(model, rowDrag.landed(key, model));
        return row && (!row.done || checkedHere.has(row.key) || inFlight(row)) ? row : key;
      });
      const drawn = new Set(slots.map((slot) => (typeof slot === 'string' ? slot : slot.key)));
      return {
        key: planned.key,
        // Counts change at once (spec §3.6); the rows wait.
        count: now?.count ?? 0,
        total: now?.rows.length ?? 0,
        list: now?.list ?? planned.list,
        status: planned.status,
        tomorrow: now ? now.tomorrow : planned.tomorrow,
        more: planned.more,
        // What its "+N more" counts: the block's rows now that no slot draws, so a row checked
        // here, one that left or one rescheduled into another section never reads as hidden.
        hidden: now ? now.rows.filter((row) => !drawn.has(row.key)).length : 0,
        slots,
      };
    });
  };

  //---------------------------------------------------------------------------
  // PRESSES
  //---------------------------------------------------------------------------

  /**
   * A press on a row's checkbox: the deferred check-off of §13.1, the row keeping its slot.
   *
   * @param ev - The click
   * @param row - The row
   * @param say - Where its outcome is said: the card's status region, or a peek's of its own
   */
  const press = (ev: MouseEvent, row: RowModel, say = (text: string) => host.announce(text)) => {
    const box = ev.currentTarget as HTMLInputElement;
    const intent = row.intent;
    const moved =
      Date.now() - (movedAt.get(row.key) ?? -Infinity) < MOVED_GUARD_MS || motion.moving(box, ev);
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
    const result: PressResult =
      session.consumer.checkoffs?.press({
        listId: row.listId,
        uid: row.item.uid,
        current: row.done ? 'completed' : 'open',
        cardId: host.cardId,
        by: session.consumer,
        checkbox: box,
        gate: session.gate(row.listId),
        settled: (settledIntent) =>
          say(
            session.inDirection(`${row.item.summary}: ${checkoffText(settledIntent, strings())}`),
          ),
      }) ?? 'ignored';
    if (result === 'held') {
      pressed.set(row.key, undefined);
      checkedHere.add(row.key);
    }
    if (result !== 'held' && result !== 'canceled') box.checked = row.done;
    touch();
    host.requestUpdate();
  };

  /**
   * Opens a popover of the sidebar's, which holds it while open.
   *
   * @param inner - The session
   * @param anchor - What opened it
   */
  const openPopover = (inner: TodoPopoverSession, anchor: Element) => {
    if (host.inert()) return;
    popovers += 1;
    host.openPopover(
      whenEnded(inner, () => {
        popovers -= 1;
        touch();
        host.requestUpdate();
      }),
      anchor,
    );
  };

  /**
   * Opens a block's peek beside its "+N more" (backlog item 559): the Day Panel fed every to-do the
   * block held as it opened, each read as it is now, so nothing in it moves; a to-do completed or
   * deleted elsewhere leaves it. Its rows are a list's page's, two lines each, a section's naming
   * their list under the title as its rows here do. A row checks off in place and opens its details
   * above the peek, as a to-do does from a day's Day Panel; checked off, it stays through its
   * cancel window and leaves as its check-off is sent, as it does from a day's (`onDays` in
   * project.ts), and comes back in its place where Home Assistant refuses it. The peek says each
   * check-off's outcome in a status line of its own, since the card behind it is inert. It holds
   * the sidebar while it is open, and its name, where the To-dos view is reachable, opens the block
   * there. Its "+N more" stays drawn while it is open, though nothing is left hidden (`moreLine`).
   * A row that leaves with focus hands it down the Day Panel's chain (spec §13.3): the next row's
   * details, the previous row's, Close; under its details, once they have closed.
   *
   * @param key - The block's key
   * @param anchor - Its "+N more"
   * @param count - What it says is hidden
   */
  const openPeek = (key: string, anchor: HTMLElement, count: number) => {
    if (host.inert()) return;
    const model = session.model();
    const block = freshBlocks(
      model,
      modeOf(model),
      shownLists(model, new Set(host.hiddenLists())),
    ).find((each) => each.key === key);
    if (!block) return;
    const keys = block.rows.map((row) => row.key);
    const { list, tomorrow = false } = block;
    let status = '';
    /** The row focus was last on in the peek, in the order drawn then, and the panel's root. */
    let focused: { key: string; order: string[]; root: ShadowRoot } | undefined;
    /**
     * The details open from its rows, until their session ends, once they have closed: focus can
     * leave them for the page while they are still open, as a confirm group gives way to a spinner
     * or the panel goes inert on its way out, and the peek under them takes none.
     */
    let details = 0;
    const noteFocus = (ev: FocusEvent) => {
      const peek = ev.currentTarget as HTMLElement;
      const row = (ev.target as HTMLElement).closest<HTMLElement>('[data-key]');
      const root = peek.getRootNode();
      if (!row || !(root instanceof ShadowRoot)) return;
      focused = {
        key: row.dataset.key!,
        order: [...peek.querySelectorAll<HTMLElement>('.todo-rows > [data-key]')].map(
          (each) => each.dataset.key!,
        ),
        root,
      };
    };
    // Run once the rows are drawn: where the row focus was on has gone and taken focus with it, or
    // its details closed with their opener gone, the next row's details, the previous one's, Close;
    // never while details are open over the peek, and again on the next draw where focus could not
    // move.
    const handOn = () => {
      const was = focused;
      if (!was || details > 0) return;
      const { root } = was;
      const drawn = (key: string | undefined) =>
        key
          ? root.querySelector<HTMLElement>(`.todo-peek [data-key="${CSS.escape(key)}"] .todo-body`)
          : null;
      if (drawn(was.key)) return;
      const active = deepActive();
      if (
        active &&
        active.isConnected &&
        active !== document.body &&
        active !== root.host &&
        !inClosedDialog(active)
      ) {
        focused = undefined;
        return;
      }
      const at = was.order.indexOf(was.key);
      const target =
        drawn(was.order.slice(at + 1).find((each) => drawn(each))) ??
        drawn([...was.order.slice(0, at)].reverse().find((each) => drawn(each))) ??
        root.querySelector<HTMLElement>('.day-panel-close');
      target?.focus({ preventScroll: true });
      // Done where focus moved, unless it moved to a row, which noted itself as it took it.
      if (target && deepActive() === target && focused === was) focused = undefined;
    };
    const say = (text: string) => {
      status = text;
      host.requestUpdate();
    };
    const live = () =>
      list ? session.model().lists.find((each) => each.id === list.id) : undefined;
    const peek: TodoPeek = {
      title: () => live()?.name ?? (list ? list.name : sectionWord(key, tomorrow)),
      // As its header names it, in the heading ink the to-do stylesheet mixes on the panel's title
      // from `ring`: a list's from its color, Today's from the primary, Overdue's from the warning
      // color, which a theme's overdue color overrides; Coming Up in the panel's own.
      titleColor: () =>
        list || key === 'today'
          ? 'var(--todo-heading-ink)'
          : key === 'overdue'
            ? 'var(--calendar-card-todo-overdue, var(--todo-heading-ink))'
            : undefined,
      ring: () =>
        list
          ? (live()?.color ?? list.color)
          : key === 'overdue'
            ? 'var(--warning-color, #ffa600)'
            : undefined,
      head: () => {
        const s = strings();
        const language = host.language();
        const now = session.model();
        const at = live();
        const overdue = at ? at.overdueCount : 0;
        const count = at
          ? at.available
            ? at.openCount
            : 0
          : (todayBlocks(shownLists(now, new Set(host.hiddenLists())), now.now).find(
              (each) => each.key === key,
            )?.count ?? 0);
        const said = [
          countText(s.todoCount, language, count),
          overdue ? countText(s.overdueCount, language, overdue) : '',
        ].filter(Boolean);
        return html`${countsOf(overdue, count, true)}<span class="todo-visually-hidden"
            >${session.inDirection(said.join(', '))}</span
          >`;
      },
      rows: () => {
        const now = session.model();
        const rows = keys
          .map((each) => findRow(now, each))
          .filter((row): row is RowModel => !!row && (!row.done || row.intent?.state === 'held'));
        const clock = session.clock();
        queueMicrotask(handOn);
        const meta = (row: RowModel) =>
          list
            ? row.item.due.kind === 'none'
              ? ''
              : html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : nothing}
                  >${dueText(row.item.due, row.due, clock, strings().overdue)}</bdi
                >`
            : todayMeta(now, row, key, tomorrow);
        return html`<div class="todo-surface todo-peek" @focusin=${noteFocus}>
          <span hidden id="todo-peek-edit"
            >${session.ha('ui.components.todo.item.edit', 'Edit item')}</span
          >
          <div class="todo-rows">
            ${repeat(
              rows,
              (row) => row.key,
              (row) => {
                const owner = now.lists.find((each) => each.id === row.listId)!;
                return rowTemplate(session, owner, row, meta(row), {
                  label: list ? undefined : session.label(owner),
                  labelInMeta: true,
                  press: (ev) => press(ev, row, say),
                  open: (opener, ev) => {
                    if (motion.moving(opener, ev) || host.inert()) return;
                    details += 1;
                    openPopover(
                      whenEnded(
                        itemSession(session, row.listId, row.key, () => host.requestUpdate()),
                        () => (details -= 1),
                      ),
                      opener,
                    );
                  },
                  prefix: 'todo-peek',
                });
              },
            )}
          </div>
          <span class="todo-visually-hidden" role="status">${status}</span>
        </div>`;
      },
      ...(host.setup().reachable && {
        route: () => route(list ? `list:${list.id}` : sectionRoute(key)),
      }),
      closed: () => {
        popovers -= 1;
        touch();
        host.requestUpdate();
      },
    };
    popovers += 1;
    peekLine = { key, count };
    host.openPeek(peek, anchor);
  };

  /**
   * Switches the mode, remembered on the device; the sidebar is shared out again at once.
   *
   * @param next - The mode
   */
  const chooseMode = (next: SidebarMode) => {
    if (host.inert() || next === (chosen() ?? host.setup().sidebarMode)) return;
    host.store({ sidebarMode: next });
    motion.skip();
    release();
    host.requestUpdate();
  };

  /**
   * A Today-mode section's word: Overdue, Today, and Coming Up, or Tomorrow when every to-do in
   * it is due tomorrow.
   *
   * @param key - The section
   * @param tomorrow - Whether every to-do in Coming Up is due tomorrow
   * @returns The word
   */
  const sectionWord = (key: string, tomorrow: boolean) => {
    const s = strings();
    const language = host.language();
    return key === 'overdue'
      ? s.overdue
      : key === 'today'
        ? relativeDay(language, 0)
        : tomorrow
          ? relativeDay(language, 1)
          : s.comingUp;
  };

  /**
   * The ink class a Today-mode section's word and chevron share: Overdue's own, Today's a
   * heading ink of the primary color (`.todo-list-heading` with no list color), Coming Up none.
   *
   * @param key - The section
   * @returns The class, with its leading space, or none
   */
  const sectionInk = (key: string) =>
    key === 'overdue' ? ' todo-sb-section-overdue' : key === 'today' ? ' todo-list-heading' : '';

  /** Where a Today-mode section's heading and its "+N more" open: Coming Up to Scheduled. */
  const sectionRoute = (key: string) => (key === 'coming' ? 'scheduled' : 'today');

  /**
   * A route into the To-dos view (spec §8.7).
   *
   * @param destination - Where it opens
   */
  const route = (destination: string) => {
    if (!host.inert()) handoff(destination);
  };

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  const svg = (path: string, cls = 'todo-icon') =>
    html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${path}></path>
    </svg>`;

  /** A route's chevron: in a header the ink of the title it follows, at the foot the secondary. */
  const chevron = (ink = '') => svg(ICON_CHEVRON, `todo-icon todo-chevron${ink && ` ${ink}`}`);

  /**
   * A header's counts, plain text at its inline end beside its +, opening nothing of their own:
   * the overdue count in the overdue ink, then the total; none for a zero. A route's label already
   * says them, so they are hidden from assistive technology where the header is one.
   *
   * @param overdue - Its overdue to-dos
   * @param count - Its open to-dos
   * @param reachable - Whether the header is a route
   * @returns The counts
   */
  const countsOf = (overdue: number, count: number, reachable: boolean) =>
    overdue || count
      ? html`<span class="todo-counts" aria-hidden=${reachable ? 'true' : nothing}
          >${overdue ? html`<span class="todo-badge">⊙ ${overdue}</span>` : nothing}${
            count ? html`<span class="todo-count">${count}</span>` : nothing
          }</span
        >`
      : nothing;

  /**
   * The line under a block cut short (spec §6.4): how many more it holds, in the calendar's quiet
   * "+N more", which opens the block's peek beside it as a day's opens its Day Panel (backlog item
   * 559). While the sidebar is held a block keeps its line, empty if nothing is left hidden, so
   * nothing under it moves; the line a peek opened from stays its button, saying the count it last
   * said, until the sidebar lets go after the peek, so the peek keeps its anchor and focus comes
   * back to it.
   *
   * @param more - The rows it holds and does not draw
   * @param title - Its list's name or its section's word, which names the line
   * @param key - Its block's key
   * @returns The line
   */
  const moreLine = (more: number, title: string, key: string) => {
    const anchor = peekLine?.key === key ? peekLine : undefined;
    if (anchor && more > 0) anchor.count = more;
    const count = more > 0 ? more : (anchor?.count ?? 0);
    if (count <= 0) return html`<div class="todo-sb-more" aria-hidden="true"></div>`;
    const text = session.inDirection(fill(session.t().moreEvents, { count }));
    return html`<button
      type="button"
      class="todo-sb-more"
      aria-haspopup="dialog"
      aria-label=${session.inDirection(`${title}: ${text}`)}
      @click=${(ev: Event) => openPeek(key, ev.currentTarget as HTMLElement, count)}
    >
      ${text}
    </button>`;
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

  /**
   * A block's status row (spec §6.8): a spinner while loading, else one line.
   *
   * @param status - Why it draws one
   * @param list - Its list, in Lists mode
   * @returns The row
   */
  const statusRow = (status: BlockStatus, list?: ListModel): TemplateResult => {
    const s = strings();
    if (status === 'loading') {
      return html`<div class="todo-sb-status" role="status">
        <span class="todo-spinner" aria-hidden="true"></span>
        <span class="todo-visually-hidden">${session.ha('ui.common.loading', 'Loading')}</span>
      </div>`;
    }
    const text =
      status === 'allDone'
        ? s.allDone
        : status === 'nothingToday'
          ? s.nothingToday
          : status === 'needsVersion'
            ? fill(s.needsVersion, { version: '2023.12' })
            : status === 'notSetUp'
              ? s.notSetUp
              : status === 'failed'
                ? `${session.t().loadFailed} ${list?.name ?? ''}`
                : s.unavailable;
    return html`<div class="todo-sb-status">${text}</div>`;
  };

  /**
   * A list block's header (spec §6.4): its route into the list, then its +.
   *
   * @param list - The list
   * @param drawn - Rows it draws
   * @param total - Rows it holds
   * @param reachable - Whether the To-dos view is reachable, which makes the header a route
   * @returns The header
   */
  const listHeader = (
    list: ListModel,
    drawn: number,
    total: number,
    reachable: boolean,
  ): TemplateResult => {
    const s = strings();
    const language = host.language();
    const tag = listTag(list);
    const hiding = drawn < total;
    const count = list.available ? list.openCount : 0;
    const ring = `--calendar-card-todo-ring:${list.color}`;
    const name = [
      list.name,
      countText(s.todoCount, language, count),
      list.overdueCount ? countText(s.overdueCount, language, list.overdueCount) : '',
      hiding ? countText(s.shownCount, language, drawn) : '',
      tag,
    ]
      .filter(Boolean)
      .join(', ');
    const inside = html`${session.mark(list)}<span
        class="todo-list-name todo-list-heading"
        style=${ring}
        dir="auto"
        >${list.name}</span
      >${tag ? html`<span class="todo-tag">· ${tag}</span>` : nothing}`;
    return html`<div class="todo-sb-head">
      <h3 class="todo-sb-heading">
        ${
          reachable
            ? html`<button
                type="button"
                class="todo-route"
                style=${ring}
                aria-label=${session.inDirection(name)}
                @click=${() => route(`list:${list.id}`)}
              >
                ${inside}${chevron('todo-list-heading')}
              </button>`
            : html`<span class="todo-route todo-sb-plain">${inside}</span>`
        }${countsOf(list.overdueCount, count, reachable)}
      </h3>
      ${
        list.can.add
          ? html`<button
              type="button"
              class="todo-add-to"
              aria-label=${session.inDirection(fill(s.addToList, { list: list.name }))}
              @click=${(ev: Event) =>
                openPopover(
                  addSession(session, { listId: list.id, due: NO_DUE, seeded: false }),
                  ev.currentTarget as Element,
                )}
            >
              ${svg(ICON_PLUS)}
            </button>`
          : nothing
      }
    </div>`;
  };

  /**
   * A Today-mode section's heading (spec §6.5): Overdue and Today route to Today, Coming Up, or
   * Tomorrow, to Scheduled.
   *
   * @param key - The section
   * @param count - Its open to-dos
   * @param drawn - Rows it draws
   * @param tomorrow - Whether every to-do in Coming Up is due tomorrow
   * @param reachable - Whether the To-dos view is reachable, which makes the heading a route
   * @returns The heading
   */
  const sectionHeader = (
    key: string,
    count: number,
    drawn: number,
    tomorrow: boolean,
    reachable: boolean,
  ): TemplateResult => {
    const s = strings();
    const language = host.language();
    const word = sectionWord(key, tomorrow);
    const hiding = drawn < count;
    const name = [
      word,
      countText(s.todoCount, language, count),
      hiding ? countText(s.shownCount, language, drawn) : '',
    ]
      .filter(Boolean)
      .join(', ');
    const inside = html`<span class=${`todo-list-name todo-sb-section-${key}${sectionInk(key)}`}
      >${word}</span
    >`;
    return html`<div class="todo-sb-head">
      <h3 class="todo-sb-heading">
        ${
          reachable
            ? html`<button
                type="button"
                class="todo-route"
                aria-label=${session.inDirection(name)}
                @click=${() => route(sectionRoute(key))}
              >
                ${inside}${chevron(sectionInk(key).trim())}
              </button>`
            : html`<span class="todo-route todo-sb-plain">${inside}</span>`
        }${countsOf(0, count, reachable)}
      </h3>
    </div>`;
  };

  /**
   * The line under a Today-mode row's title (spec §6.5): the list, and what its heading does not
   * already say.
   *
   * @param model - The model
   * @param row - The row
   * @param key - Its section
   * @param tomorrow - Whether Coming Up reads Tomorrow
   * @returns The line
   */
  const todayMeta = (model: Model, row: RowModel, key: string, tomorrow: boolean) => {
    const name = model.lists.find((list) => list.id === row.listId)?.name ?? '';
    const due = row.item.due;
    const clock = session.clock();
    const time = due.kind === 'datetime' ? timeText(due.at, clock) : '';
    let word: TemplateResult | string = '';
    if (key === 'overdue') {
      // Every to-do here is from an earlier day (todayBlocks), so its day says when.
      const day = dueDay(due);
      word = html`<bdi class="todo-overdue-word"
        >${day ? weekdayDay(day, clock.language) : ''}</bdi
      >`;
    } else if (key === 'today' || tomorrow) {
      // A time passed today says so under Today, in the overdue ink, as a period of the To-dos
      // view's Today says it: "Overdue, 14:00" (backlog item 559). Not by ink alone.
      word = row.due.overdue
        ? html`<bdi class="todo-overdue-word"
            >${dueText(due, row.due, clock, strings().overdue)}</bdi
          >`
        : time
          ? html`<bdi>${time}</bdi>`
          : '';
    } else {
      word = html`<bdi>${dueText(due, row.due, clock, strings().overdue)}</bdi>`;
    }
    return word
      ? html`<bdi dir="auto">${name}</bdi> · ${word}`
      : html`<bdi dir="auto">${name}</bdi>`;
  };

  /**
   * A Lists-mode row's due word, beside its title or under it (spec §6.4).
   *
   * @param row - The row
   * @returns The word
   */
  const listDue = (row: RowModel): TemplateResult | string => {
    const word = dueWord(row);
    if (!word) return '';
    return html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : ''}
      >${word}</bdi
    >`;
  };

  const dueWord = (row: RowModel) =>
    shortDue(
      row.item.due,
      row.due,
      session.clock(),
      strings().overdue,
      !!readings && readings.width < COMPACT_BELOW,
    );

  /**
   * A placeholder's height: the height its row was drawn at, read once as it leaves, else the
   * plan's row height (spec §6.6), so nothing below it moves.
   *
   * @param key - The row that left
   * @param rowPx - The plan's row height
   * @returns Its style
   */
  const placeholderHeight = (key: string, rowPx: number | undefined): string => {
    let px = goneHeights.get(key);
    if (px === undefined) {
      const row = root()?.querySelector(`.todo-rows > [data-key="${CSS.escape(key)}"]`);
      const drawn = row?.getBoundingClientRect().height;
      px = drawn || rowPx;
      if (px) goneHeights.set(key, px);
    }
    return px ? `block-size:${px}px` : '';
  };

  /**
   * A block's rows, keyed by item, each remembered where it was drawn, a placeholder in a slot
   * whose item left.
   *
   * @param model - The model
   * @param blockKey - Its block
   * @param slots - Its rows, or the keys of those that left
   * @param meta - A row's line
   * @param rowPx - A row's measured height, which a placeholder keeps
   * @param labeled - Whether each row names its list, as Today mode's do
   * @param list - The block's list in Lists mode, whose undated rows drag among themselves
   * @returns The rows
   */
  const renderRows = (
    model: Model,
    blockKey: string,
    slots: ReadonlyArray<RowModel | string>,
    meta: (row: RowModel) => TemplateResult | string,
    rowPx: number | undefined,
    labeled = false,
    list?: ListModel,
  ): TemplateResult => {
    const now = Date.now();
    // Its undated rows, two or more of them, reorder (backlog item 551).
    const run = list
      ? slots.filter((slot) => typeof slot !== 'string' && inRun(slot, list.id)).length
      : 0;
    slots.forEach((slot, index) => {
      if (typeof slot === 'string') return;
      const place = `${blockKey}\n${index}`;
      const was = positions.get(slot.key);
      if (was !== undefined && was !== place) movedAt.set(slot.key, now);
      positions.set(slot.key, place);
    });
    return html`<div class="todo-rows" data-group=${list ? `list:${list.id}` : nothing}>
      ${repeat(
        slots,
        // A copy a drop here moved keeps the row its stand-in drew (backlog item 606).
        (slot) => (typeof slot === 'string' ? `gone\n${slot}` : rowDrag.drawKey(slot.key)),
        (slot) =>
          typeof slot === 'string'
            ? html`<div
                class="todo-row todo-sb-placeholder"
                data-slot=${slot}
                aria-hidden="true"
                style=${placeholderHeight(slot, rowPx)}
              ></div>`
            : rowTemplate(
                session,
                model.lists.find((list) => list.id === slot.listId)!,
                slot,
                meta(slot),
                {
                  label: labeled
                    ? session.label(model.lists.find((list) => list.id === slot.listId)!)
                    : undefined,
                  labelInMeta: true,
                  press: (ev) => press(ev, slot),
                  open: (anchor, ev) => {
                    if (motion.moving(anchor, ev)) return;
                    openPopover(
                      itemSession(session, slot.listId, slot.key, () => host.requestUpdate()),
                      anchor,
                    );
                  },
                  prefix: 'todo-sb',
                  keys:
                    list && run > 1 && rowDrag.reorderable(list, slot)
                      ? 'Alt+ArrowUp Alt+ArrowDown'
                      : undefined,
                },
              ),
      )}
    </div>`;
  };

  /**
   * The hidden probes the sidebar is measured by: a header, in a block whole with the gap under it
   * (a block's chrome), each kind of row, and every due word Lists mode would draw, laid out as the
   * real ones are and never planned. A one-line row is
   * measured with a due word beside its title, which a large time size makes the taller, and its
   * title's room on a row of its own, with none. Each is built of the
   * elements the real one is, buttons included: a button is drawn border-box, so a span in its
   * place would add its padding to its least height.
   *
   * @returns The probes
   */
  const probes = (model: Model) => {
    // A list with a label draws it in its header and, in Today's two-line rows, before each title,
    // so those probes carry one where any list has one: a picture may stand taller than its text.
    const labeled = model.lists.find((list) => session.label(list) !== nothing);
    const head = labeled ? session.mark(labeled) : nothing;
    const lead = labeled ? session.label(labeled) : nothing;
    return html`<div class="todo-sb-probes" aria-hidden="true" inert>
      <div class="todo-sb-measure" data-measure="head">
        <section class="todo-sb-block">
          <div class="todo-sb-head">
            <h3 class="todo-sb-heading">
              <button type="button" class="todo-route">${head}M</button>
            </h3>
          </div>
        </section>
      </div>
      <div class="todo-sb-block">
        <div class="todo-row todo-sb-one" data-measure="row">
          <span class="todo-check"></span
          ><button type="button" class="todo-body">
            <span class="todo-text"
              ><span class="todo-title">M</span><span class="todo-meta">M</span></span
            >
          </button>
        </div>
        <div class="todo-row todo-sb-one">
          <span class="todo-check"></span
          ><button type="button" class="todo-body">
            <span class="todo-text"><span class="todo-title" data-measure="room">M</span></span>
          </button>
        </div>
        <div class="todo-row todo-sb-two" data-measure="row2">
          <span class="todo-check"></span
          ><button type="button" class="todo-body">
            <span class="todo-text"
              ><span class="todo-title">${lead}M</span><span class="todo-meta">M</span></span
            >
          </button>
        </div>
        <div class="todo-sb-status" data-measure="status">M</div>
        <button type="button" class="todo-sb-more" data-measure="more">M</button>
      </div>
      ${repeat(
        dues,
        (word) => word,
        (word) => html`<span class="todo-meta todo-sb-due" data-measure="due">${word}</span>`,
      )}
    </div>`;
  };

  /** Reads what the observer reported, together, and commits a changed reading once. */
  const commit = () => {
    cancelFrame = undefined;
    if (disposed) return;
    const surface = root();
    if (!surface) return;
    const size = (selector: string, side: 'inline' | 'block') => {
      const element = surface.querySelector(selector);
      return element ? sizes.get(element)?.[side] : undefined;
    };
    const values = [
      size('.todo-sb-scroll', 'block'),
      size('[data-measure="head"]', 'block'),
      size('[data-measure="row"]', 'block'),
      size('[data-measure="row2"]', 'block'),
      size('[data-measure="status"]', 'block'),
      size('[data-measure="more"]', 'block'),
      size('[data-measure="room"]', 'inline'),
      sizes.get(surface)?.inline,
    ];
    if (values.some((value) => value === undefined || !(value > 0))) return;
    const [height, header, row, row2, status, more, roomPx, width] = values as number[];
    const due = Math.max(
      0,
      ...[...surface.querySelectorAll('.todo-sb-due')].map(
        (element) => sizes.get(element)?.inline ?? 0,
      ),
    );
    const next: Readings = { height, header, row, row2, status, more, room: roomPx, due, width };
    // This sidebar's first reading is drawn even where it is the one it was made with, so the plan
    // stops being provisional and a hold keeps it from here on.
    const first = !measuredHere;
    measuredHere = true;
    if (
      !first &&
      readings &&
      (Object.keys(next) as Array<keyof Readings>).every((key) => next[key] === readings![key])
    ) {
      return;
    }
    readings = next;
    const titleRoom = next.room - next.due - DUE_GAP;
    twoLine = twoLine
      ? titleRoom < TWO_LINE_BELOW + TWO_LINE_HYSTERESIS
      : titleRoom < TWO_LINE_BELOW;
    lastReadings.set(host, { readings, twoLine });
    // A new measurement shares the room out afresh, which is drawn at once.
    motion.skip();
    host.requestUpdate();
  };

  /** Asks for one reading in the next frame. */
  const schedule = () => {
    if (cancelFrame || disposed) return;
    // A frame and a timer are numbered apart, so each is canceled only by its own API: the
    // other's would cancel whatever else holds that number, another card's clock included.
    if (typeof requestAnimationFrame === 'function') {
      const id = requestAnimationFrame(commit);
      cancelFrame = () => cancelAnimationFrame(id);
    } else {
      const id = setTimeout(commit, 0);
      cancelFrame = () => clearTimeout(id);
    }
  };

  /**
   * Today mode from the overdue entry, a press, and focus on its Overdue heading, drawn by then:
   * only for a moment after the press, so a heading that comes later, as at midnight, never takes
   * focus from whatever holds it then (backlog item 559).
   */
  const showOverdue = () => {
    if (host.inert()) return;
    if (modeOf(session.model()) !== 'today') {
      host.store({ sidebarMode: 'today' });
      motion.skip();
      release();
    }
    toOverdue = true;
    toOverdueUntil = Date.now() + OVERDUE_FOCUS_MS;
    host.requestUpdate();
  };
  if (overdue) showOverdue();

  return {
    mode: () => modeOf(session.model()),
    showOverdue,

    differs: () => {
      const model = session.model();
      return modeOf(model) !== drawnAs(host.setup().sidebarMode, model);
    },

    render(): TemplateResult {
      motion.before(scroller());
      rowDrag.beforeRender();
      const s = strings();
      // A row a drop here is moving draws in its new list from the drop (backlog item 606).
      const model = rowDrag.project(session.model());
      const language = host.language();
      const lists = shownLists(model, new Set(host.hiddenLists()));
      const today = offersToday(model);
      const mode = modeOf(model);
      const reachable = host.setup().reachable;
      const blocks = lists.length ? blocksToDraw(model, mode, lists) : [];
      if (!lists.length) plan = undefined;
      // The line mode and row height the plan was made with, held with it (spec §6.6).
      const one = plan ? plan.one : mode === 'lists' && !twoLine;
      const rowPx = plan ? plan.rowPx : readings && (one ? readings.row : readings.row2);
      // What the room left gives each part, and where the panel ends, held with the plan (605).
      const { give, panelEnd } = plan ? plan.fit : NO_FIT;
      const todos = session.todos();
      const px = (value: number) => (value ? `${value}px` : undefined);
      // Every due word Lists mode could draw, measured apart from the rows (spec §6.4).
      dues =
        mode === 'lists'
          ? [
              ...new Set(
                lists.flatMap((list) => list.rows.filter((row) => !row.done).map(dueWord)),
              ),
            ].filter(Boolean)
          : [];
      const version = parseVersion(host.hass()?.config?.version);
      const old = version !== null && !atLeast(version, WRITES_FROM);
      const n = todayCount(lists);
      return html`<div
        class=${`todo-surface todo-sb ${one ? 'one-line' : 'two-line'}${densityOf(todos) === 'compact' ? ' density-compact' : ''}${easeFit ? ' todo-sb-ease' : ''}${readings ? '' : ' unmeasured'}`}
        style=${styleMap({
          '--todo-sb-row': px(rowPx ?? 0),
          '--todo-sb-give-row': px(give.row),
          '--todo-sb-give-head': px(give.head),
          '--todo-sb-give-gap': px(give.gap),
          '--todo-sb-give-foot': px(give.foot),
          '--todo-sb-panel-end': px(panelEnd),
          ...densityStyle(todos, host.config()),
        })}
        ?inert=${host.inert()}
        @pointerdown=${(ev: Event) => {
          ev.stopPropagation();
          rowDrag.clearNotice();
          if (!pointerDown) {
            pointerDown = true;
            document.addEventListener('pointerup', stopPointer, true);
            document.addEventListener('pointercancel', stopPointer, true);
          }
        }}
        @click=${(ev: Event) => ev.stopPropagation()}
        @keydown=${(ev: KeyboardEvent) => {
          touch();
          rowDrag.keydown(ev);
        }}
        @keyup=${rowDrag.keyup}
        @focusout=${(ev: FocusEvent) => {
          touch();
          rowDrag.focusout(ev);
        }}
        @focusin=${(ev: FocusEvent) => {
          const target = ev.target as HTMLElement;
          moreFocus = target.classList.contains('todo-sb-more')
            ? target.closest<HTMLElement>('[data-block-key]')?.dataset.blockKey
            : undefined;
          const row = target.closest<HTMLElement>('[data-key]');
          const block = target.closest<HTMLElement>('[data-block-key]');
          focusMemo =
            row && block
              ? {
                  key: row.dataset.key!,
                  block: block.dataset.blockKey!,
                  order: [...block.querySelectorAll<HTMLElement>('.todo-rows > [data-key]')].map(
                    (each) => each.dataset.key!,
                  ),
                }
              : undefined;
          touch();
        }}
      >
        <span hidden id="todo-sb-edit"
          >${session.ha('ui.components.todo.item.edit', 'Edit item')}</span
        >
        ${
          today
            ? html`<div class="todo-sb-mode" role="group" aria-label=${s.sidebarShows}>
                <button
                  type="button"
                  class="todo-sb-segment"
                  data-mode="today"
                  aria-pressed=${mode === 'today' ? 'true' : 'false'}
                  @click=${() => chooseMode('today')}
                >
                  ${relativeDay(language, 0)}${n ? html` <span class="todo-count">${n}</span>` : nothing}
                </button>
                <button
                  type="button"
                  class="todo-sb-segment"
                  data-mode="lists"
                  aria-pressed=${mode === 'lists' ? 'true' : 'false'}
                  @click=${() => chooseMode('lists')}
                >
                  ${s.lists}
                </button>
              </div>`
            : html`<h2 class="todo-sb-title">${s.lists}</h2>`
        }
        <div class="todo-sb-scroll">
          ${probes(model)}
          ${
            lists.length
              ? repeat(
                  blocks,
                  (block) => block.key,
                  (block) => {
                    const rows = block.slots;
                    return html`<section class="todo-sb-block" data-block-key=${block.key}>
                      ${
                        mode === 'lists'
                          ? listHeader(block.list!, rows.length, block.total, reachable)
                          : sectionHeader(
                              block.key,
                              block.count,
                              rows.length,
                              !!block.tomorrow,
                              reachable,
                            )
                      }
                      ${block.status ? statusRow(block.status, block.list) : nothing}
                      ${
                        rows.length
                          ? renderRows(
                              model,
                              block.key,
                              rows,
                              (row) =>
                                mode === 'lists'
                                  ? listDue(row)
                                  : todayMeta(model, row, block.key, !!block.tomorrow),
                              rowPx,
                              mode !== 'lists',
                              mode === 'lists' ? block.list : undefined,
                            )
                          : nothing
                      }
                      ${
                        block.more
                          ? moreLine(
                              block.hidden,
                              mode === 'lists'
                                ? block.list!.name
                                : sectionWord(block.key, !!block.tomorrow),
                              block.key,
                            )
                          : nothing
                      }
                    </section>`;
                  },
                )
              : html`<div class="todo-sb-hidden">
                  <p>${s.listsHidden}</p>
                  <button type="button" class="todo-button" @click=${() => host.showLists()}>
                    ${s.showLists}
                  </button>
                </div>`
          }
        </div>
        ${old ? html`<p class="todo-notice">${fill(s.needsVersion, { version: '2024.1' })}</p>` : nothing}
        ${rowDrag.notice() !== undefined ? html`<p class="todo-notice todo-drop-notice">${rowDrag.notice()}</p>` : nothing}
      </div>`;
    },

    updated(): void {
      rowDrag.updated();
      const surface = root();
      motion.after(scroller());
      if (!surface) return;
      if (toOverdue && Date.now() > toOverdueUntil) toOverdue = false;
      if (toOverdue) {
        const heading = [...surface.querySelectorAll<HTMLElement>('.todo-sb-section-overdue')].find(
          (each) => !leaving(each),
        );
        if (heading) {
          toOverdue = false;
          const target =
            heading.closest<HTMLElement>('button') ?? heading.closest<HTMLElement>('h3');
          if (target?.localName === 'h3') target.tabIndex = -1;
          target?.focus({ preventScroll: true });
        }
      }
      // What the observer watches: the sidebar, its scroller and every probe.
      const watched = [surface, ...surface.querySelectorAll('.todo-sb-scroll, [data-measure]')];
      if (!observer && typeof ResizeObserver === 'function') {
        observer = new ResizeObserver((entries) => {
          for (const entry of entries) {
            const box = entry.borderBoxSize?.[0];
            sizes.set(entry.target, {
              inline: entry.target.classList.contains('todo-sb-scroll')
                ? entry.contentRect.width
                : (box?.inlineSize ?? entry.contentRect.width),
              block: entry.target.classList.contains('todo-sb-scroll')
                ? entry.contentRect.height
                : (box?.blockSize ?? entry.contentRect.height),
            });
          }
          schedule();
        });
      }
      for (const element of observed) {
        if (!element.isConnected) {
          observer?.unobserve(element);
          observed.delete(element);
          sizes.delete(element);
        }
      }
      for (const element of watched) {
        if (observed.has(element)) continue;
        observed.add(element);
        observer?.observe(element);
      }
      // A "+N more" that had focus and is a route no more hands it to its block's route, else
      // its heading, as a row's leaving does.
      if (moreFocus) {
        const block = surface.querySelector<HTMLElement>(
          `[data-block-key="${CSS.escape(moreFocus)}"]`,
        );
        const more = [...(block?.querySelectorAll(':scope > button.todo-sb-more') ?? [])];
        if (!more.some((each) => !leaving(each))) {
          const active = deepActive();
          if (!active || active === document.body || active === session.focusTarget()) {
            const target =
              block?.querySelector<HTMLElement>('h3 button') ??
              block?.querySelector<HTMLElement>('h3') ??
              surface.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]') ??
              session.focusTarget();
            if (target.tagName === 'H3') target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
          moreFocus = undefined;
        }
      }
      // Focus after a row leaves (spec §13.3): the next row's details in its block, the
      // previous one's, the block's route, the pressed mode, then the card's. A row that left
      // under its details, moved or deleted, is handed on once they close.
      const memo = focusMemo;
      if (memo && !popovers && !surface.querySelector(`[data-key="${CSS.escape(memo.key)}"]`)) {
        const active = deepActive();
        if (
          !active ||
          active === document.body ||
          active === session.focusTarget() ||
          inClosedDialog(active)
        ) {
          const at = memo.order.indexOf(memo.key);
          const block = surface.querySelector<HTMLElement>(
            `[data-block-key="${CSS.escape(memo.block)}"]`,
          );
          const button = (key: string | undefined) =>
            key && block
              ? block.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] .todo-body`)
              : null;
          const target =
            button(memo.order.slice(at + 1).find((key) => button(key))) ??
            button([...memo.order.slice(0, at)].reverse().find((key) => button(key))) ??
            block?.querySelector<HTMLElement>('h3 button') ??
            block?.querySelector<HTMLElement>('h3') ??
            surface.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]') ??
            host.root()?.querySelector<HTMLElement>('.todos-button') ??
            session.focusTarget();
          if (target.tagName === 'H3') target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
        focusMemo = undefined;
      }
    },

    dispose(): void {
      disposed = true;
      motion.dispose();
      clearTimeout(idle);
      for (const timer of sentTimers) clearTimeout(timer);
      sentTimers.clear();
      cancelFrame?.();
      cancelFrame = undefined;
      observer?.disconnect();
      observer = undefined;
      observed.clear();
      stopPointer();
      stopModality();
      rowDrag.dispose();
    },
  };
}
