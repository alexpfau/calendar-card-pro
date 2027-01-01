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
 * Rows drag (backlog item 460, `row-drag.ts`): an undated open row reorders among the undated rows
 * of its list's pane or board card, through `todo/item/move` where the list reports bit 8, and any
 * row Move takes (spec §12.1) drops onto a rail list or another list's board card. Alt+ArrowUp or
 * Alt+ArrowDown picks a row up for the keyboard. The sidebar's Lists mode drags alike
 * (`sidebar.ts`); the calendar's layouts draw no drag.
 */

import type { TemplateResult } from 'lit';

import { sharedAdd } from './add';
import { type DrawAddRow, type SectionList, createAddRows } from './add-row';
import { type BoardMetrics, boardColumns, boardFloor, columnsFit, planBoard } from './board-plan';
import {
  type PressResult,
  deepActive,
  handOnRing,
  inClosedDialog,
  modality,
  ringIn,
} from './checkoff';
import { TODO_SORT_ORDERS } from './config';
import { densityOf, densityStyle } from './density';
import { type Due, dueState } from './due';
import {
  ICON_ALL,
  ICON_CHECK,
  ICON_CHEVRON,
  ICON_COMPLETED,
  ICON_MENU,
  ICON_SCHEDULED,
  ICON_SORT,
  ICON_TODAY,
} from './icons';
import type { TodoHost, TodoSurfaceHandle } from './kit';
import { loadFailure } from './load-failure';
import {
  type Destination,
  type KeptRow,
  type ListModel,
  type Model,
  type RowModel,
  boardRows,
  completedAt,
  completedRows,
  defaultList,
  notesOf,
  offersDates,
  openRows,
  railCounts,
  scheduledRows,
  settled,
} from './model';
import { createRowMotion, leaving } from './motion';
import type { AddOperation } from './ops';
import { peekWords } from './peek';
import { assigneesShown, drawsPeople, whoseRow } from './people';
import {
  type AddSeed,
  type ItemSeed,
  addSession,
  checkoffPress,
  checkoffText,
  itemSession,
  reasonText,
} from './popover';
import {
  type GroupProfile,
  avatarOf,
  groupOf,
  groupsOf,
  ownMark,
  sourceOf,
  whichList,
} from './profile-groups';
import { watchSizes } from './rests';
import { encodeId, inFlight, rowTemplate, whenEnded } from './row';
import { ROW_BUTTON } from './row-body';
import { type RunMode, createRowDrag, findRow, inRun } from './row-drag';
import type { Session } from './session';
import { profileTotals } from './sidebar-model';
import {
  completedDay,
  completedSection,
  countNumber,
  countText,
  dayHeading,
  dayHeadingParts,
  dayKey,
  dueDay,
  dueText,
  fill,
  headingDate,
  laidOut,
  monthDay,
  relativeDay,
  scheduledSection,
  sectionHeading,
  timeText,
  weekdayDay,
} from './text';
import {
  OVERDUE_ROWS,
  PERIODS,
  type Period,
  presetAt,
  todaySections,
  untilNextHour,
} from './today';
import { WRITES_FROM, atLeast, parseVersion } from './version';
import { type ClearProgress, FEATURE, clearCompleted } from './writes';
import { Zone } from './zone';
import type { TodoSortOrder } from '../config/types';
import type { TodoPopoverSession } from '../interaction/popover-model';
import type { MenuParts } from '../rendering/menu';
import type { TodoListSorts } from '../utils/todo-choice';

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
  /**
   * A row of one line, of two (its due), of three (a status line under them), and of four and
   * five, where a card draws a to-do's notes under its title (backlog item 755).
   */
  readonly row1: number;
  readonly row2: number;
  readonly row3: number;
  readonly row4: number;
  readonly row5: number;
}

/** The most lines a to-do's notes take on All's list cards (backlog item 755). */
const BOARD_NOTE_LINES = 2;

/**
 * Whether Completed's day headings set the weekday apart in bold and drop the comma, "Wed Dec 9"
 * with "Wed" bold, as Reminders draws them (DESIGN A31), rather than Scheduled's "Wed, Dec 9". One
 * switch for both forms; the parts come from Intl in every language (`text.ts` ›
 * `dayHeadingParts`).
 */
export const BOLD_WEEKDAY_HEADINGS = true;

/** The To-dos view's handle, with what `◧` and the toolbar's + reach. */
export interface ViewSurface extends TodoSurfaceHandle {
  /** Where the pane is. */
  destination(): Destination;
  /** Explicit viewer sort choices, for Full Size to start with. */
  sortChoices(): TodoListSorts;
  /** Whether Reset would change a list page's sort order. */
  sortDiffers(): boolean;
  /** Whether the rail can show: wide enough, and a body tall enough where measured. */
  railFits(): boolean;
  railOpen(): boolean;
  toggleRail(): void;
  /** The toolbar's + while the view shows: the add form seeded by the destination. */
  add(anchor?: Element): void;
  /**
   * A handoff from the sidebar (spec §8.7): this destination, focus to the pane's title; the card
   * remembers it with the body, in one write. From Coming Up (`anchor` `coming`), Scheduled
   * brings its first group after today into view and focus goes to that group's heading.
   */
  handoff(destination: string, anchor?: string): void;
  /** Shows the picked row's list and unfolds Completed when needed. */
  reveal(row: RowModel): void;
  /** Whether a list can take a new to-do. */
  canAdd(): boolean;
}

/**
 * Whether a Remove Completed Items run left a removal it cannot vouch for: a call that got no
 * answer, or one Home Assistant took that no snapshot showed done (spec §3.7 step 5).
 *
 * @param progress - The run
 * @returns Whether it did
 */
const uncertain = (progress: ClearProgress) =>
  progress.unknown !== undefined || progress.unconfirmed.length > 0;

/**
 * The Sort by menu's keys: the arrows, Home and End move between its options, wrapping at either
 * end, as the switcher's menu's do. Escape is the dialog's own and goes no further, so nothing
 * around the heading also steps back; every other key keeps its meaning.
 *
 * @param ev - A key pressed in the menu
 */
function sortKeys(ev: KeyboardEvent): void {
  if (ev.key === 'Escape') {
    ev.stopPropagation();
    return;
  }
  const rows = [
    ...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.layout-menu-row'),
  ];
  if (rows.length === 0) return;
  const at = rows.indexOf(ev.target as HTMLElement);
  const next =
    ev.key === 'ArrowDown'
      ? at < 0
        ? 0
        : (at + 1) % rows.length
      : ev.key === 'ArrowUp'
        ? at < 0
          ? rows.length - 1
          : (at - 1 + rows.length) % rows.length
        : ev.key === 'Home'
          ? 0
          : ev.key === 'End'
            ? rows.length - 1
            : undefined;
  if (next === undefined) return;
  ev.preventDefault();
  ev.stopPropagation();
  rows[next].focus();
}

/**
 * The heading of Scheduled's first section after today, which a handoff from Coming Up brings
 * into view: the section of the first day past today, never Overdue nor today's own. Every row
 * group is a day's (`day:YYYY-MM-DD`), a near day's alone in its section and a later day's under
 * its small heading in a longer one (backlog item 720), so the section's own heading is the one.
 *
 * @param surface - The view's drawn surface
 * @param now - The moment
 * @returns The heading, or null where Scheduled holds nothing after today
 */
export function firstFutureHeading(surface: ParentNode, now: number): HTMLElement | null {
  const date = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${Zone.year(date)}-${pad(Zone.month(date) + 1)}-${pad(Zone.date(date))}`;
  for (const rows of surface.querySelectorAll<HTMLElement>('.todo-pane-body [data-group]')) {
    const key = (rows.dataset.group ?? '').replace(/^scheduled:/, '');
    if (key.startsWith('day:') && key.slice(4) > today) {
      return rows.closest('section')?.querySelector<HTMLElement>(':scope > h3') ?? null;
    }
  }
  return null;
}

/**
 * The profiles whose groups each card's rail has folded (backlog item 821), by profile id: kept by
 * the card's host, so a view made again for the card keeps them, and never stored.
 */
const railFolds = new WeakMap<TodoHost, Set<string>>();

/**
 * Makes the To-dos view for a host.
 *
 * @param session - The host's session
 * @param handedTo - The destination a handoff made before the view existed named
 * @param handedAnchor - The sidebar section that handoff started from
 * @returns The view
 */
export function createView(
  session: Session,
  handedTo?: string,
  handedAnchor?: string,
): ViewSurface {
  const { host, kit } = session;
  const { html, nothing, repeat, styleMap } = kit.lit;
  const stored = session.stored();
  let savedSorts = stored.listSorts;
  let pickedSorts: Partial<Record<string, TodoSortOrder>> = {};
  const supportsSort = (list: ListModel, order: TodoSortOrder) =>
    order !== 'custom' || (list.mask & FEATURE.move) !== 0;
  const defaultSort = (list: ListModel): TodoSortOrder => {
    const authored = session.todos().default_sort;
    return supportsSort(list, authored) ? authored : 'due_date';
  };
  const sortOf = (list: ListModel): TodoSortOrder => {
    const picked = !host.inert() && (pickedSorts[list.id] ?? savedSorts?.[list.id]);
    return picked && supportsSort(list, picked) ? picked : defaultSort(list);
  };
  const runMode = (list: ListModel, group: string): RunMode => {
    if (group !== `list:${list.id}`) return 'undated';
    const order = sortOf(list);
    return order === 'custom' ? 'all' : order === 'alphabetical' ? 'none' : 'undated';
  };
  const known = (value: unknown): value is Destination =>
    value === 'today' ||
    value === 'scheduled' ||
    value === 'all' ||
    value === 'completed' ||
    (typeof value === 'string' && (value.startsWith('list:') || value.startsWith('profile:')));
  // The first time on a device, and in the editor's preview, All (spec §7.8, R2-4).
  let destination: Destination =
    !host.inert() && known(stored.destination) ? stored.destination : 'all';
  let bodyHeight: number | null = null;
  let observer: ResizeObserver | undefined;
  let observed: Element | undefined;
  /** The frame that draws once the body's height moved the choice of panes. */
  let redrawFrame: number | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let popoverOpen: { readonly rowKey?: string } | undefined;
  let detailsAfterEdit: { readonly row: RowModel; readonly seed: ItemSeed } | undefined;
  /** What the All board last measured: kept across bodies, so a return draws its plan at once. */
  let boardReadings: BoardReadings | undefined;
  /** The board's plan as last drawn, held while the viewer works in the pane (backlog item 545). */
  let boardPlan:
    | {
        readonly lists: string;
        readonly columns: number;
        readonly counts: ReadonlyMap<string, number>;
        /** Each tile's add row as the plan counted it, undefined where closed and alone. */
        readonly adds: ReadonlyMap<string, number | undefined>;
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
  /** Draws Today again at the next full hour (backlog item 546). */
  let hourly: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  /** The profiles whose groups the rail has folded (backlog item 821). */
  const folds = railFolds.get(host) ?? new Set<string>();
  railFolds.set(host, folds);
  /**
   * Folds a profile's group in the rail, or opens it. Focus on one of its lists, which folding
   * takes away, goes to its fold control.
   *
   * @param id - The profile
   */
  const toggleFold = (id: string) => {
    const control = root()?.querySelector<HTMLElement>(`[data-fold="${CSS.escape(id)}"]`);
    const inside = !!control?.parentElement?.nextElementSibling?.contains(deepActive());
    if (folds.has(id)) folds.delete(id);
    else folds.add(id);
    if (inside) railStop = `fold:${id}` as Destination;
    host.requestUpdate();
    if (inside) {
      void Promise.resolve().then(() =>
        root()
          ?.querySelector<HTMLElement>(`[data-fold="${CSS.escape(id)}"]`)
          ?.focus(),
      );
    }
  };
  /** The rail's one Tab stop where the arrows left it; the selected choice until they move it. */
  let railStop: Destination | undefined;
  let confirming: { listId: string; uids: string[] } | undefined;
  /** Whether Completed draws its to-dos by date, and so names each row's list (backlog item 720). */
  let completedByDate = false;
  /** Whether Completed's Remove Completed Items fold is open, where it draws by date. */
  let clearMenuOpen = false;
  /**
   * Whether focus was on Remove Completed Items as it drew, Completed's fold, a Clear or a
   * confirmation: where what held it left, focus goes to a confirmation still drawn, else to a
   * fold's button, else to the pane's title, never to the page.
   */
  let clearFocusHeld = false;
  let focusMemo:
    | {
        key: string;
        group: string;
        order: string[];
        ring?: HTMLElement;
        /** Whether a key led there, or gave it focus for the details it opened. */
        keyed: boolean;
      }
    | undefined;
  /** Whether focus was in the rail, which hands it to the title menu when the rail goes. */
  let railFocused = false;
  /** Whether focus was on the title menu, which hands it to the rail when the rail is back. */
  let titleMenuFocused = false;
  /** Whether a handoff asked for the pane's title to take focus once drawn (spec §8.7). */
  let focusTitle = false;
  /** The section a handoff started from, brought into view once the pane draws its groups. */
  let anchor: string | undefined;
  /** The first row a "+N more" holding focus brought, which takes focus where the line goes. */
  let focusPaged: string | undefined;
  /**
   * A paging control holding focus, a "+N more" or Overdue's fold toggle, and the group it pages:
   * where a redraw takes it away, focus goes to the group's heading, else the pane's title.
   */
  let pagingFocus: { control: HTMLElement; group?: string } | undefined;
  /**
   * The add field that had focus and stood whole in the pane as a draw began: a draft's sent copies
   * grow above it, now that its row follows its rows (backlog item 848), and `updated` keeps it in
   * view.
   */
  let typingInView:
    { readonly field: HTMLElement; readonly whole: boolean; readonly copies: number } | undefined;
  let restoreScroll = true;
  /** Where the new pane arrives from; a sidebar handoff animates the whole body instead. */
  type PaneDirection = { side: -1 | 1; axis: 'X' | 'Y' };
  let paneArrival: { direction?: PaneDirection } | undefined;
  /** The arrival a quick second choice takes over from. */
  let paneMotion: Animation | undefined;
  let changes = 0;
  const kept = new Map<string, KeptRow>();
  /**
   * The lists the pane draws (#1365): those the filter shows, less those `hide_when_empty` takes
   * off, but for a list holding a row kept in place, which stays until the row folds, so checking
   * off its last to-do never takes the row away under the press.
   *
   * @returns The model on display
   */
  const display = (): Model =>
    session.displayed(
      kept.size ? new Set([...kept.keys()].map((key) => key.split('\n')[1])) : undefined,
    );
  const unfolded = new Set<string>();
  const pages = new Map<string, number>();
  /**
   * Whether Today's Overdue is folded to its first rows (backlog item 595): decided once Today
   * first draws an overdue to-do, folded where today holds to-dos of its own, then the viewer's
   * until they leave Today. Nothing else folds or unfolds it, a check-off or a resize included.
   */
  let overdueFolded: boolean | undefined;
  let revealKey: string | undefined;
  const clears = new Map<string, ClearProgress>();
  const visibleClears = new Set<string>();
  const positions = new Map<string, string>();
  const movedAt = new Map<string, number>();
  const scroll = new Map<string, number>();
  const stopModality = session.trackModality();
  // Its sends reach the add form, which `openAdd` below opens.
  const addRows = createAddRows({
    session,
    openAdd: (seed, anchor, added) => openAdd(seed, anchor, added),
    openDetails: (row, seed) => {
      detailsAfterEdit = { row, seed };
    },
    swapping: () => motion.skip(),
    checkOff: (key) => checkOffLater(key),
    changes: () => changes,
  });

  const watch = () => {
    changes += 1;
    // A pending row left uncertain goes once the list next changes (spec §3.5).
    addRows.prune(changes);
  };
  session.watchers.add(watch);

  const strings = () => session.strings();
  const { countsOf } = peekWords(session);
  const root = () => host.root()?.querySelector<HTMLElement>('.todo-view-surface') ?? null;
  /** Whether nothing holds focus by now, but the page or the card itself. */
  const focusLost = () => {
    const active = deepActive();
    return !active || active === document.body || active === session.focusTarget();
  };
  /** Whether focus is on this view's Remove Completed Items controls, never another card's. */
  const focusOnClear = (selector: string) => {
    const active = deepActive();
    return !!active && !!root()?.contains(active) && !!active.closest(selector);
  };
  /** The pane's scroller, whose rows leave and arrive in place (backlog item 459). */
  const paneBody = () => root()?.querySelector<HTMLElement>('.todo-pane-body') ?? null;

  /**
   * How many sent copies stand above a focused add field's row.
   *
   * @param field - The field
   * @returns The copies
   */
  const copiesAbove = (field: Element) =>
    field.closest('.todo-add-row')?.previousElementSibling?.querySelectorAll('.todo-pending-row')
      .length ?? 0;

  /**
   * The add field holding focus, where it stands whole in the pane, whether its row does too, and
   * how many sent copies stand above it.
   *
   * @returns The field, or undefined
   */
  const addFieldInView = (): { field: HTMLElement; whole: boolean; copies: number } | undefined => {
    const active = deepActive();
    const body = paneBody();
    if (!active?.classList.contains('todo-add-field') || !body?.contains(active)) return undefined;
    const pane = body.getBoundingClientRect();
    const inside = (at: DOMRect) => at.top >= pane.top - 1 && at.bottom <= pane.bottom + 1;
    if (!inside(active.getBoundingClientRect())) return undefined;
    const row = active.closest('.todo-add-row');
    return {
      field: active as HTMLElement,
      whole: !!row && inside(row.getBoundingClientRect()),
      copies: copiesAbove(active),
    };
  };
  const motion = createRowMotion(() => host.inert());

  /**
   * A box's height as its observer tells it: to the fraction, where `offsetHeight` rounds 359.75 up to
   * a height the rail fits in, and free of the scale full size comes in with.
   */
  const heightOf = (box: HTMLElement): number => {
    const style = getComputedStyle(box);
    const px = (value: string) => parseFloat(value) || 0;
    const height = px(style.height);
    if (height === 0) return box.offsetHeight;
    if (style.boxSizing === 'border-box') return height;
    return (
      height +
      px(style.paddingTop) +
      px(style.paddingBottom) +
      px(style.borderTopWidth) +
      px(style.borderBottomWidth)
    );
  };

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

  /** Leaves the confirmation and finished progress behind, but keeps in-flight runs disabled. */
  const leaveClear = () => {
    visibleClears.clear();
    confirming = undefined;
    for (const [id, progress] of clears) {
      if (!progress.running) clears.delete(id);
    }
  };

  /**
   * Chooses a destination: a viewer's choice or a handoff, remembered on the device.
   *
   * @param next - The destination
   * @param announce - Whether to say it in the status region
   * @param remember - Whether to remember it here; a handoff's is remembered with the body
   * @param direction - Where the chosen control sits relative to the selected one
   */
  const choose = (
    next: Destination,
    announce = true,
    remember = true,
    direction?: PaneDirection,
  ) => {
    if (host.inert()) return;
    const model = display();
    railStop = undefined;
    if (next !== destination) {
      releaseSettled(model);
      leaveClear();
      motion.skip();
      destination = next;
      overdueFolded = undefined;
      boardPlan = undefined;
      restoreScroll = true;
      // Leaving a destination saves the row open in it, as leaving the row does.
      addRows.commitEdit();
      rowDrag.clearNotice();
      rowDrag.putBack(false);
      // A new pane is drawn where the viewer looked, not shifted under a press (R3-02).
      positions.clear();
      movedAt.clear();
      paneArrival = { direction };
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
   * @param from - The sidebar section it started from, which the pane brings into view
   */
  const handoff = (next: Destination, remember = true, from?: string) => {
    focusTitle = true;
    anchor = from;
    choose(next, false, remember);
    // A handoff starts Today afresh; from the sidebar's Overdue, every overdue to-do is what the
    // viewer came for.
    overdueFolded = from === 'overdue' ? false : undefined;
  };
  // Made by a handoff from the sidebar: its destination, focus to the pane's title.
  if (handedTo !== undefined && known(handedTo) && !host.inert()) {
    destination = handedTo;
    focusTitle = true;
    anchor = handedAnchor;
    if (handedAnchor === 'overdue') overdueFolded = false;
  }

  /** `◧` in this body: the card's left column, the calendar's sidebar with it (spec §7.2). */
  const toggleRail = () => {
    if (host.inert()) return;
    releaseSettled(display());
    motion.skip();
    host.toggleLeft();
  };

  const destinationName = (model: Model, at: Destination): string => {
    const s = strings();
    if (at === 'today') return relativeDay(host.language(), 0);
    if (at === 'scheduled') return s.scheduled;
    if (at === 'all') return s.all;
    if (at === 'completed') return s.completed;
    const overview = overviewOf(model, at);
    if (overview) return overview.profile.name;
    return model.lists.find((list) => `list:${list.id}` === at)?.name ?? '';
  };

  /**
   * A profile's overview's profile and its lists drawn here (backlog item 821), where `at` names
   * one whose lists group.
   *
   * @param model - The model
   * @param at - The destination
   * @returns The profile and its lists, or undefined
   */
  const overviewOf = (
    model: Model,
    at: Destination,
  ): { readonly profile: GroupProfile; readonly lists: readonly ListModel[] } | undefined => {
    if (!at.startsWith('profile:')) return undefined;
    const groups = groupsOf(session);
    const ids = groups.grouped.get(at.slice('profile:'.length));
    if (!ids) return undefined;
    const profile = groups.ownerOf.get(ids[0])!;
    return { profile, lists: model.lists.filter((list) => ids.includes(list.id)) };
  };

  const paneCount = (model: Model, at: Destination): number | undefined => {
    const overview = overviewOf(model, at);
    if (overview) return profileTotals(overview.lists).count;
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
    // A row whose place changed a moment ago is not where the finger aimed (R3-02), nor one that
    // moves now under a pointer (backlog item 459).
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
    const checkoffs = session.consumer.checkoffs;
    const result: PressResult = checkoffs?.press(checkoffPress(session, row, box)) ?? 'ignored';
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
   * Checks off a to-do whose ring was pressed on its open row while its edit was sent, once the edit
   * is confirmed (backlog item 755): from the lists as they are now, wherever its row is drawn, and
   * kept in its place as a press keeps it. Not where it was checked off meanwhile.
   *
   * @param key - The row's key
   */
  const checkOffLater = (key: string) => {
    const row = findRow(session.model(), key);
    if (disposed || host.inert() || !row?.item.uid || row.done || inFlight(row)) return;
    const box =
      root()?.querySelector<HTMLInputElement>(`[data-key="${CSS.escape(key)}"] input.todo-ring`) ??
      undefined;
    const result = session.consumer.checkoffs?.press(checkoffPress(session, row, box)) ?? 'ignored';
    if (result === 'held' && !kept.has(row.key)) kept.set(row.key, { side: 'open', due: row.due });
    touch();
    host.requestUpdate();
  };

  /**
   * Opens a row's details popover beside its details button.
   *
   * @param row - The row
   * @param anchor - Its details button
   * @param moveTo - A list already chosen in its List row, as a drop onto that list opens it
   * @param seed - What a row open for editing changed, which the details open on, unsaved
   */
  const openItem = (row: RowModel, anchor?: Element, moveTo?: string, seed?: ItemSeed) => {
    if (disposed || host.inert()) return;
    host.openPopover(
      ended(
        itemSession(session, row.listId, row.key, () => host.requestUpdate(), moveTo, seed),
        row.key,
      ),
      anchor,
    );
    host.requestUpdate();
  };

  /**
   * A row as it is drawn while an edit sent from it is out: with what it was edited to (backlog
   * item 755), so it never flashes back to what it was before Home Assistant confirms it.
   *
   * @param model - The model
   * @param row - The row
   * @param side - Whether it is drawn among open or completed rows
   * @returns The row as drawn
   */
  const shownRow = (model: Model, row: RowModel, side: 'open' | 'done'): RowModel => {
    const list = model.lists.find((each) => each.id === row.listId);
    const shown =
      list && editsInPlace(list, row, side) ? addRows.editStatus(row.key)?.shown : undefined;
    return shown
      ? {
          ...row,
          // Its notes as stored stay, line and all; what it shows is what the edit sent.
          item: { ...row.item, ...shown, ...(row.meta && { description: row.item.description }) },
          // Whom it is assigned to and its priority too, as the edit sent them (backlog item 847).
          ...(row.meta && {
            meta: {
              ...row.meta,
              notes: shown.description,
              ...(shown.assignees && { assignees: shown.assignees }),
              ...(shown.priority && { priority: shown.priority.to }),
            },
          }),
          due: dueState(shown.due, !row.done, model.now),
        }
      : row;
  };

  /**
   * Whether a row opens in place for editing (backlog item 755): an open to-do of a list that takes
   * changes, the lock allowing them, with an identity to write to. Completed rows, read-only lists
   * and a to-do on its way elsewhere open their details, as everywhere else.
   *
   * @param list - Its list
   * @param row - The row
   * @param side - Whether it is drawn among open or completed rows
   * @returns Whether it does
   */
  const editsInPlace = (list: ListModel, row: RowModel, side: 'open' | 'done') =>
    side === 'open' &&
    !row.done &&
    !row.moving &&
    list.can.edit &&
    row.checkable &&
    !!row.item.uid &&
    row.item.identity;

  /**
   * A popover session that tells the pane when it ends, so the fold timer waits no longer.
   *
   * @param inner - The session
   * @param rowKey - The row whose info stays visible, for item details only
   * @returns The same session
   */
  const ended = (inner: TodoPopoverSession, rowKey?: string): TodoPopoverSession => {
    const current = { rowKey };
    popoverOpen = current;
    return whenEnded(inner, () => {
      if (popoverOpen !== current) return;
      popoverOpen = undefined;
      touch();
      host.requestUpdate();
    });
  };

  /**
   * Opens the add form, seeded.
   *
   * @param seed - Its list, due and title
   * @param anchor - What opened it
   * @param added - Told once Home Assistant took the add
   */
  const openAdd = (seed: AddSeed, anchor?: Element, added?: (add: AddOperation) => void) => {
    if (host.inert()) return;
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
    const model = session.shown();
    // A profile's overview asks which of its lists (backlog item 821).
    const overview = overviewOf(model, destination);
    const among = overview?.lists.filter((each) => each.can.add).map((each) => each.id) ?? [];
    if (overview && among.length !== 1) {
      if (among.length && !host.inert()) openAdd(whichList(among), anchor);
      return;
    }
    const list =
      (among.length ? model.lists.find((each) => each.id === among[0]) : undefined) ??
      defaultList(model, destination, session.veiled());
    if (!list) return;
    const now = new Date();
    const day = (offset: number) => ({
      kind: 'date' as const,
      y: Zone.year(Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + offset)),
      m: Zone.month(Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + offset)) + 1,
      d: Zone.date(Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + offset)),
    });
    const due =
      destination === 'today'
        ? day(0)
        : destination === 'scheduled'
          ? day(1)
          : ({ kind: 'none' } as const);
    if (host.inert()) return;
    const start = due.kind === 'date' ? Zone.at(due.y, due.m - 1, due.d) : now;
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
        if (progress.running || visibleClears.has(list.id)) clears.set(list.id, progress);
        else clears.delete(list.id);
        const counted = fill(strings().clearProgress, {
          done: progress.done,
          total: progress.total,
        });
        // Said on the opener once the full-size card that started it has closed.
        session.announce(uncertain(progress) ? `${counted} ${strings().notConfirmed}` : counted);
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
      if (destination === 'all' || overviewOf(session.shown(), destination)) host.requestUpdate();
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
      rowDrag.busy() ||
      addRows.editing() ||
      kept.size > 0 ||
      (modality.keyboard && !!active && !!pane?.contains(active)) ||
      Date.now() < quietUntil
    );
  };

  /** The pane was quiet: settled kept rows fold, unless their group holds the viewer's work. */
  function fold(): void {
    idle = undefined;
    // A row held by a drag or the keyboard is the viewer's work: nothing moves under it.
    if (rowDrag.busy()) {
      idle = setTimeout(fold, FOLD_IDLE_MS);
      return;
    }
    const model = display();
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
  // DRAG AND DROP (backlog item 460, `row-drag.ts`)
  //---------------------------------------------------------------------------

  const rowDrag = createRowDrag(session, {
    root,
    scroller: '.todo-pane-body',
    // The rail's lists, and the board's cards.
    targets: '.todo-rail-row[data-at^="list:"], .todo-board-card[data-group^="board:"]',
    runMode,
    openDetails: (row, anchor, moveTo) => openItem(row, anchor, moveTo),
    moved: () => touch(),
  });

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
  ): TemplateResult => {
    const list = model.lists.find((each) => each.id === row.listId)!;
    // A to-do's notes under its title (backlog item 720), wherever a destination draws it; on
    // All's list cards, which plan their rows' heights by their lines, in a line or two (backlog
    // item 755).
    const notes = session.todos().show_notes;
    const inPlace = editsInPlace(list, row, side);
    if (inPlace) {
      const open = addRows.edit(list, row, {
        press: (ev) => press(ev, row, side),
        notes,
        meta,
      });
      if (open) return open;
    }
    const status = inPlace ? addRows.editStatus(row.key) : undefined;
    // Today, Scheduled and Completed by date gather every list's rows; a list's own page, a card on
    // the board and Completed's groups by list are one list's.
    const gathered =
      destination === 'today' ||
      destination === 'scheduled' ||
      (destination === 'completed' && completedByDate);
    // Who each row is for (backlog item 817), as the sidebar draws them: where lists meet, whose it
    // is, the line under the title then naming the list alone; on one list's, a shared list's
    // assigned rows only.
    // Where the lists of several profiles meet, a row names its profile and list under its title
    // (backlog item 821), so its faces are its assignees alone.
    const groups = groupsOf(session);
    // Rows gathered from two or more lists name their list on the line under the title, after its
    // due (backlog item 821), and after its profile's avatar where profiles meet, which then names
    // the owner.
    const sourced = gathered && model.lists.length >= 2;
    const people = drawsPeople(model);
    // Drawn as an edit sent from it shows it, its assignees too (backlog item 847).
    const drawn = shownRow(model, row, side);
    const who = people
      ? gathered && !(sourced && groups.meets)
        ? whoseRow(session, model, list, drawn)
        : assigneesShown(session, list, drawn)
      : [];
    return rowTemplate(session, list, drawn, meta, {
      ...(sourced && {
        source: sourceOf(session, list, groups.meets ? groups.ownerOf.get(list.id) : undefined),
        sourceInMeta: true,
      }),
      press: (ev) => press(ev, row, side),
      open: (anchor, ev) => {
        if (motion.moving(anchor, ev)) return;
        // A press on a to-do's body edits it in place, the caret where it was pressed; a key
        // on the body does too, at the title's end. Its (i) opens its details.
        if (inPlace) {
          if (!session.consumer.ops?.busy(row.listId, row.item.uid!)) {
            addRows.openEdit(list, row, ev, notes);
          }
          return;
        }
        openItem(row, anchor);
      },
      details: (anchor, ev) => {
        if (!motion.moving(anchor, ev)) openItem(row, anchor);
      },
      prefix: 'todo',
      info: true,
      infoOpen: popoverOpen?.rowKey === row.key,
      keys: moves ? 'Alt+ArrowUp Alt+ArrowDown' : undefined,
      // Rows gathered from several lists each name their list, its label beside its name under the
      // title.
      label: gathered && !sourced ? session.label(list) : undefined,
      labelInMeta: true,
      people: who.length ? { tokens: who, at: 'end' } : undefined,
      notes,
      noteLines:
        destination === 'all' || overviewOf(model, destination) ? BOARD_NOTE_LINES : undefined,
      edit: status?.text ? status : undefined,
    });
  };

  /**
   * Rows of one group, paged by {@link PAGE_ROWS}, keyed by item, each remembered where it was drawn
   * so a row that moved a moment ago is not pressed by mistake.
   *
   * @param model - The model
   * @param rows - The rows, in order
   * @param group - The group's key
   * @param meta - The meta line of a row
   * @param side - Open or completed rows
   * @param add - The group's add row, drawn after the rows drawn and above the line mounting more
   *   (backlog item 848)
   * @returns The rows, and the line mounting more
   */
  const renderRows = (
    model: Model,
    rows: readonly RowModel[],
    group: string,
    meta: (row: RowModel) => TemplateResult | string,
    side: 'open' | 'done' = 'open',
    add?: DrawAddRow,
  ): TemplateResult => {
    let shown = pages.get(group) ?? PAGE_ROWS;
    if (revealKey !== undefined) {
      const at = rows.findIndex((row) => row.key === revealKey);
      if (at >= 0) {
        shown = Math.max(shown, (Math.floor(at / PAGE_ROWS) + 1) * PAGE_ROWS);
        pages.set(group, shown);
        revealKey = undefined;
      }
    }
    const drawn = rows.slice(0, shown);
    const now = Date.now();
    drawn.forEach((row, index) => {
      const place = `${group}\n${index}`;
      const was = positions.get(row.key);
      if (was !== undefined && was !== place) movedAt.set(row.key, now);
      positions.set(row.key, place);
    });
    const rest = rows.length - drawn.length;
    // The list page's order decides its reorder run; the board keeps its undated run.
    const owner = model.lists.find(
      (list) => group === `list:${list.id}` || group === `board:${list.id}`,
    );
    const moreOwner =
      owner ??
      model.lists.find((list) => group === `fold:${list.id}` || group === `completed:${list.id}`);
    const run =
      owner && side === 'open'
        ? drawn.filter((row) => inRun(row, owner.id, runMode(owner, group))).length
        : 0;
    return html`<div class="todo-rows" data-group=${group}>
      ${repeat(
        drawn,
        // A copy a drop here moved keeps the row its stand-in drew (backlog item 606).
        (row) => rowDrag.drawKey(row.key),
        (row) =>
          renderRow(
            model,
            row,
            meta(shownRow(model, row, side)),
            side,
            run > 1 && !!owner && rowDrag.reorderable(owner, row, group),
          ),
      )}${add?.(drawn) ?? nothing}
      ${
        rest > 0
          ? html`<button
              type="button"
              class="todo-more"
              style=${moreOwner ? `--calendar-card-todo-ring:${moreOwner.color}` : nothing}
              @click=${(ev: Event) => {
                // Its last page: the line goes, and focus on it moves to the first row it brought.
                if (rest <= PAGE_ROWS && deepActive() === ev.currentTarget) {
                  focusPaged = rows[shown]?.key;
                }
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
          >${laidOut(dueText(row.item.due, row.due, session.clock(), strings()))}</bdi
        >`;

  /** A list's name and, where it says something, the due: "Chores · Overdue, Mon 23". */
  const listMeta = (model: Model, row: RowModel, due: TemplateResult | string) => {
    // Its source names the list after the due where two or more lists meet (backlog item 821).
    if (model.lists.length >= 2) return due;
    const name = model.lists.find((list) => list.id === row.listId)?.name ?? '';
    return due ? html`<bdi dir="auto">${name}</bdi> · ${due}` : html`<bdi dir="auto">${name}</bdi>`;
  };

  /**
   * A row's line under an Overdue heading, Today's or Scheduled's: its list and its day alone, as
   * the heading says the rest.
   */
  const overdueDayMeta = (model: Model, row: RowModel) => {
    const day = dueDay(row.item.due);
    return listMeta(
      model,
      row,
      day
        ? html`<bdi class=${row.done ? '' : 'todo-overdue-word'}
            >${weekdayDay(day, host.language(), model.now)}</bdi
          >`
        : '',
    );
  };

  /**
   * Today (spec §7.4, backlog item 546), in sections (`today.ts`): Overdue, for earlier days; Any
   * Time, today's with no time; then Morning, Afternoon and Tonight, where a to-do timed earlier
   * today stays, with its passed time noted. Every section but Overdue ends with an add row
   * wherever a list takes its to-dos: Any Time's with no time, a period's at its next time, or
   * asking for one once it has no full hour left. A section is drawn with its rows or its add row,
   * empty or not, in one column as in a column per period from a wide pane (`styles.ts`), so no
   * section comes or goes as the clock passes 12:00 and 17:00 (backlog item 575).
   */
  const renderToday = (model: Model): TemplateResult => {
    const s = strings();
    const failures = model.lists.filter((list) => list.status === 'failed');
    // By list, so a Retry whose list recovers takes its focus with it rather than hand it to the next.
    const notices = repeat(
      failures,
      (list) => list.id,
      (list) => loadFailure(session, list, 'todo-empty'),
    );
    if (!offersDates(model)) {
      return failures.length ? html`${notices}` : html`<p class="todo-empty">${s.noDueDates}</p>`;
    }
    if (!settled(model)) return failures.length ? html`${notices}${spinner()}` : spinner();
    const now = model.now;
    const sections = todaySections(model, kept);
    const clock = session.clock();
    const adding = model.lists.filter((list) => list.can.add);
    /** A section's lists: every list that can add, each with why it cannot take the section's. */
    const offered = (timed: boolean): SectionList[] =>
      adding.flatMap((list): SectionList[] => {
        if (!list.keeps.date) return [{ list, reason: fill(s.dateNotKept, { list: list.name }) }];
        if (timed && !list.keeps.time) {
          return [{ list, reason: fill(s.timeNotKept, { list: list.name }) }];
        }
        // A list that keeps a day only with a time takes nothing Any Time adds.
        return timed || list.mask & FEATURE.date ? [{ list }] : [];
      });
    /**
     * A section's add row, while a list takes its to-dos or while it is in use; past a period's
     * last full hour it asks for a time (backlog item 575).
     */
    const addRow = (key: string, name: string, timed: boolean, due: Due | undefined) => {
      const lists = offered(timed);
      return lists.some((each) => !each.reason) || addRows.busy(key)
        ? addRows.section({ key, name, timed, due, lists })
        : undefined;
    };
    const today = new Date(now);
    const anyTimeAdd = addRow('today:anyTime', s.anyTime, false, {
      kind: 'date',
      y: Zone.year(today),
      m: Zone.month(today) + 1,
      d: Zone.date(today),
    });
    const periods = PERIODS.map(({ id }) => {
      const name = periodName(id);
      const preset = presetAt(id, now);
      const due: Due | undefined = preset === null ? undefined : { kind: 'datetime', at: preset };
      return { id, name, rows: sections[id], add: addRow(`today:${id}`, name, true, due) };
    });
    if (
      !sections.overdue.length &&
      !sections.anyTime.length &&
      !anyTimeAdd &&
      periods.every((period) => !period.rows.length && !period.add)
    ) {
      return failures.length ? html`${notices}` : html`<p class="todo-empty">${s.nothingToday}</p>`;
    }
    // Under Overdue's heading a row says its day alone; in a period, an earlier time says Overdue.
    const overdueMeta = (row: RowModel) => overdueDayMeta(model, row);
    const periodMeta = (row: RowModel) =>
      listMeta(
        model,
        row,
        row.due.timePassed || row.due.overdue
          ? dueMeta(row)
          : row.item.due.kind === 'datetime'
            ? html`<bdi>${laidOut(timeText(row.item.due.at, clock))}</bdi>`
            : '',
      );
    const section = (
      key: string,
      name: string,
      rows: readonly RowModel[],
      meta: (row: RowModel) => TemplateResult | string,
      add: DrawAddRow | undefined,
      heading = 'todo-group-heading',
      foot?: TemplateResult,
    ) =>
      html`<section class="todo-group todo-section" data-section=${key}>
        <h3 class=${heading}>${name}</h3>
        ${rows.length || add ? renderRows(model, rows, `today:${key}`, meta, 'open', add) : nothing}${foot ?? nothing}
      </section>`;
    // Overdue starts folded to its first rows where today holds to-dos of its own, read from
    // Today's rows rather than any count, so the day's sections reach the first screen; open
    // where it holds none (backlog item 595). A handoff from the sidebar's Overdue opens it.
    const todayHolds =
      sections.anyTime.length > 0 || periods.some((period) => period.rows.length > 0);
    if (overdueFolded === undefined && sections.overdue.length) {
      overdueFolded = todayHolds;
    }
    // One row more than the fold shows itself rather than a button for it, as a "+1 more" does.
    const foldable = sections.overdue.length > OVERDUE_ROWS + 1;
    const folded = foldable && overdueFolded === true;
    const hiddenOverdue = sections.overdue.length - OVERDUE_ROWS;
    const overdueToggle = foldable
      ? html`<button
          type="button"
          class="todo-more todo-overdue-toggle"
          aria-expanded=${folded ? 'false' : 'true'}
          @click=${(ev: Event) => {
            const button = ev.currentTarget as HTMLElement;
            // Unfolding draws the rest above the button, so focus on it moves to the first row it
            // brought, as a "+N more" line's does; folding moves the button up under the rows it
            // keeps, where it stays in view and focused.
            if (folded && deepActive() === button) focusPaged = sections.overdue[OVERDUE_ROWS]?.key;
            // Folding plays no leaving rows: their copies would hold the room the scroll reads,
            // then close it and carry the button out of view.
            if (!folded) motion.skip();
            overdueFolded = !folded;
            host.requestUpdate();
            if (!folded) requestAnimationFrame(() => button.scrollIntoView?.({ block: 'nearest' }));
          }}
        >
          ${session.inDirection(
            folded
              ? countText(s.overdueShowMore, host.language(), hiddenOverdue)
              : s.overdueShowLess,
          )}
        </button>`
      : undefined;
    const first = [
      ...(sections.overdue.length
        ? [
            {
              key: 'overdue',
              body: section(
                'overdue',
                s.overdue,
                folded ? sections.overdue.slice(0, OVERDUE_ROWS) : sections.overdue,
                overdueMeta,
                undefined,
                'todo-group-heading todo-overdue-heading',
                overdueToggle,
              ),
            },
          ]
        : []),
      ...(sections.anyTime.length || anyTimeAdd
        ? [
            {
              key: 'anyTime',
              body: section(
                'anyTime',
                s.anyTime,
                sections.anyTime,
                (row: RowModel) => listMeta(model, row, ''),
                anyTimeAdd,
              ),
            },
          ]
        : []),
    ];
    const columns = [
      ...(first.length
        ? [
            {
              key: 'first',
              body: html`${repeat(
                first,
                (each) => each.key,
                (each) => each.body,
              )}`,
            },
          ]
        : []),
      // A period nothing can be added to and nothing is in, as where no list keeps times, is left
      // out; the clock never leaves one so.
      ...periods
        .filter((period) => period.rows.length || period.add)
        .map((period) => ({
          key: period.id,
          body: section(period.id, period.name, period.rows, periodMeta, period.add),
        })),
    ];
    // Keyed by section, so a section coming or going leaves the others, their rows and the list
    // pictures those draw, where they are (backlog items 459, 547).
    return html`<div class="todo-today">
      ${notices}
      <div class="todo-today-columns">
        ${repeat(
          columns,
          (column) => column.key,
          (column) => html`<div class="todo-today-column">${column.body}</div>`,
        )}
      </div>
    </div>`;
  };

  /** A period's name, as its heading says it. */
  const periodName = (period: Period) => {
    const s = strings();
    return period === 'morning' ? s.morning : period === 'afternoon' ? s.afternoon : s.tonight;
  };

  /**
   * A section of Scheduled or Completed by date (backlog item 720): a near day's, its name with
   * its date beside it in quieter type, holding that day's rows; or a longer one's, its heading
   * over a small heading per day. Every row group is a day's, so paging, focus and Coming Up's
   * handoff find a day wherever it is drawn.
   *
   * @param model - The model
   * @param prefix - `scheduled` or `completed`, the groups' keys' start
   * @param key - The section's key
   * @param heading - Its heading
   * @param days - Its days' rows, in order
   * @param meta - A row's line under its title
   * @param side - Open or completed rows
   * @returns The section
   */
  const renderSection = (
    model: Model,
    prefix: string,
    key: string,
    heading: string,
    days: ReadonlyArray<readonly [string, readonly RowModel[]]>,
    meta: (row: RowModel) => TemplateResult | string,
    side: 'open' | 'done' = 'open',
  ): TemplateResult => {
    const language = host.language();
    // Completed's sections take Reminders' look: a larger heading, a rule above each section after
    // the first and above each day after a section's first (DESIGN A31).
    const done = prefix === 'completed';
    const group = done ? 'todo-group todo-done-group' : 'todo-group';
    if (key.startsWith('day:')) {
      return html`<section class=${group}>
        <h3 class="todo-group-heading">
          ${heading} <span class="todo-group-date">${headingDate(key, language)}</span>
        </h3>
        ${renderRows(model, days[0][1], `${prefix}:${key}`, meta, side)}
      </section>`;
    }
    if (days.length === 1 && days[0][0] === key) {
      return html`<section class=${group}>
        <h3 class="todo-group-heading">${heading}</h3>
        ${renderRows(model, days[0][1], `${prefix}:${key}`, meta, side)}
      </section>`;
    }
    return html`<section class=${group}>
      <h3 class="todo-group-heading">${heading}</h3>
      ${repeat(
        days,
        ([day]) => day,
        ([day, rows]) =>
          html`<div class="todo-day">
            ${done && BOLD_WEEKDAY_HEADINGS ? weekdayHeading(day, language) : html`<h4 class="todo-day-heading">${dayHeading(day, language)}</h4>`}
            ${renderRows(model, rows, `${prefix}:${day}`, meta, side)}
          </div>`,
      )}
    </section>`;
  };

  /**
   * A day's small heading with its weekday bold and its date regular, "Wed Dec 9", in the order
   * and words of the card's language (DESIGN A31).
   *
   * @param day - `day:YYYY-MM-DD`
   * @param language - The card's language
   * @returns The heading
   */
  const weekdayHeading = (day: string, language: string): TemplateResult => {
    const { before, weekday, after } = dayHeadingParts(day, language);
    // prettier-ignore
    return html`<h4 class="todo-day-heading todo-day-weekday">${before}<span class="todo-weekday">${weekday}</span>${after}</h4>`;
  };

  /**
   * Rows gathered into sections, each into its days, in the order the rows come.
   *
   * @param rows - The rows, in order
   * @param place - A row's section and day
   * @returns The sections
   */
  const sectionsOf = (
    rows: readonly RowModel[],
    place: (row: RowModel) => readonly [string, string],
  ): Map<string, Map<string, RowModel[]>> => {
    const sections = new Map<string, Map<string, RowModel[]>>();
    for (const row of rows) {
      const [section, day] = place(row);
      const days = sections.get(section) ?? new Map<string, RowModel[]>();
      sections.set(section, days);
      const rows = days.get(day);
      if (rows) rows.push(row);
      else days.set(day, [row]);
    }
    return sections;
  };

  /**
   * Scheduled (spec §7.4, backlog item 720): Overdue, for earlier days, as Today heads them
   * (backlog item 559); a section per day through six days ahead, each heading with its date;
   * then Later This Month, each month through next year and each year beyond, each with a small
   * heading per day. A week that runs into next month draws no Later This Month.
   */
  const renderScheduled = (model: Model): TemplateResult => {
    const s = strings();
    if (!offersDates(model)) return html`<p class="todo-empty">${s.noDueDates}</p>`;
    if (!settled(model)) return spinner();
    const rows = scheduledRows(model, kept);
    if (!rows.length) return html`<p class="todo-empty">${s.nothingScheduled}</p>`;
    const clock = session.clock();
    const sections = sectionsOf(rows, (row) => {
      const section = scheduledSection(row.item.due, model.now);
      return [section, section === 'overdue' ? section : dayKey(dueDay(row.item.due)!)];
    });
    // The day is the heading's, so a row says its list and, where it has one, its time.
    const meta = (row: RowModel) =>
      listMeta(
        model,
        row,
        row.due.timePassed || row.due.overdue
          ? dueMeta(row)
          : row.item.due.kind === 'datetime'
            ? html`<bdi>${laidOut(timeText(row.item.due.at, clock))}</bdi>`
            : '',
      );
    // Keyed by section, and each section's days by day, so one coming or going leaves the others,
    // and the list pictures their rows draw, where they are (backlog item 547), and plays out in
    // its own place (backlog item 459).
    return html`${repeat(
      [...sections],
      ([key]) => key,
      ([key, days]) =>
        key === 'overdue'
          ? html`<section class="todo-group">
              <h3 class="todo-group-heading todo-overdue-heading">${s.overdue}</h3>
              ${renderRows(model, days.get(key)!, `scheduled:${key}`, (row) =>
                overdueDayMeta(model, row),
              )}
            </section>`
          : renderSection(
              model,
              'scheduled',
              key,
              key.startsWith('rest:') ? s.laterThisMonth : sectionHeading(key, clock),
              [...days],
              meta,
            ),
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
    if (list.status === 'failed') return loadFailure(session, list, 'todo-empty');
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

  /**
   * A grouped list's name in its pane's title, after its profile's avatar: "Anna · Errands", the
   * list's label, else its dot, before its name. Where the title has no room for both names, the
   * profile's goes, with the separator and the dot, and the line reads as a tile's header on All
   * does, the avatar, the list's label and its name (`Session.mark`, DESIGN A25). The two parts
   * wrap onto a second line the title clips, so the profile's name goes whole rather than cut,
   * with nothing measured; it is still read.
   *
   * @param list - The list
   * @param profile - Its grouped profile
   * @param name - The list's name as the pane says it
   * @returns The names
   */
  const whoseList = (list: ListModel, profile: GroupProfile, name: string): TemplateResult => {
    const ring = `--calendar-card-todo-ring:${list.color}`;
    const label = session.label(list);
    // The list's dot goes with the profile's name, as a tile's header draws none after an avatar;
    // where the profile has no avatar and the list no label, the dot stays, as a tile's does.
    const dot = label === nothing ? html`<span class="todo-dot" style=${ring}></span>` : nothing;
    const bare = profile.avatar === undefined;
    return html`<span class="todo-pane-fit"
      ><span class="todo-pane-whose"
        ><span class="todo-pane-name todo-pane-profile" dir="auto">${profile.name}</span
        ><span class="todo-pane-sep" aria-hidden="true">·</span>${bare ? nothing : dot}</span
      ><span class="todo-pane-own"
        >${bare ? dot : nothing}${label === nothing ? nothing : html`<span class="todo-head-label" style=${ring}>${label}</span>`}<span
          class="todo-pane-name todo-list-heading"
          style=${ring}
          dir="auto"
          >${name}</span
        ></span
      ></span
    >`;
  };

  /** A Completed group's heading: its list's name, after its mark, its label or else its dot. */
  const completedName = (list: ListModel) => html`${session.mark(list)}${list.name}`;

  /**
   * A list's header on the board: its route, and its overdue badge and count at the header's end.
   * A list adds in its tile's add row (backlog item 848), so no + stands after the count (DESIGN
   * A30).
   */
  const boardHeader = (list: ListModel, grouped = false): TemplateResult => {
    const s = strings();
    const tag = listTag(list);
    const route = `${list.name}, ${countText(s.todoCount, host.language(), list.openCount)}${list.overdueCount ? `, ${countText(s.overdueCount, host.language(), list.overdueCount)}` : ''}${tag ? `, ${tag}` : ''}`;
    return html`<header class="todo-card-head">
      <h3 class="todo-card-heading">
        <button
          type="button"
          class="todo-route"
          style=${`--calendar-card-todo-ring:${list.color}`}
          aria-label=${session.inDirection(route)}
          @click=${() => handoff(`list:${list.id}`)}
        >
          ${grouped ? ownMark(session, list) : session.mark(list)}
          <span class="todo-list-name todo-list-heading" dir="auto">${list.name}</span>
          ${tag ? html`<span class="todo-tag">· ${tag}</span>` : nothing}
          ${svg(ICON_CHEVRON, 'todo-icon todo-chevron todo-list-heading')}
        </button>
        ${
          // Its counts at the header's end, as the sidebar's headers draw them, a dot between the
          // two (backlog item 627); the route's label says them, and a zero draws nothing.
          countsOf(list.overdueCount, list.available ? list.openCount : 0)
        }
      </h3>
    </header>`;
  };

  /**
   * A row's height on the board, as its probe measured it: one line, a line more for each of its
   * due, a status line and its notes' lines drawn (backlog item 755). A row open for editing grows
   * past it, which the plan, held while the row is open, does not count.
   *
   * @param row - The row
   * @param measured - What the board measured
   * @returns Its height
   */
  const boardRowHeight = (row: RowModel, measured: BoardReadings) => {
    const notes = session.todos().show_notes
      ? Math.min(
          BOARD_NOTE_LINES,
          (notesOf(row) ?? '').split('\n').filter((line) => line.trim()).length,
        )
      : 0;
    const lines =
      1 +
      (row.item.due.kind === 'none' ? 0 : 1) +
      (checkoffText(row.intent, strings()) || addRows.editStatus(row.key)?.text ? 1 : 0) +
      notes;
    return [measured.row1, measured.row2, measured.row3, measured.row4, measured.row5][
      Math.min(lines, 5) - 1
    ];
  };

  /**
   * A tile's add row as last drawn, where it is drawn otherwise than closed: open, holding a draft
   * it keeps open after focus leaves, or with sent copies above it (backlog item 848). The probe
   * measures a closed row alone. Read off the last frame, which a plan made after the viewer's
   * hold ends has settled.
   *
   * Layout sizes, as the probes' are, never a transform's: the Full Size overlay scales in.
   *
   * @param listId - The tile's list
   * @returns Its height, its sent copies' and an open row's margin included; undefined where closed
   *   and alone
   */
  const drawnAddHeight = (listId: string): number | undefined => {
    const row = root()?.querySelector<HTMLElement>(
      `.todo-add-row[data-row="${CSS.escape(`board:${listId}`)}"]`,
    );
    if (!row) return undefined;
    // Its live copies only: one on its way out, put back for its motion, goes by itself.
    const copies = row.previousElementSibling;
    const sent = copies?.classList.contains('todo-pending')
      ? [...copies.children]
          .filter((copy): copy is HTMLElement => copy instanceof HTMLElement && !leaving(copy))
          .reduce((sum, copy) => sum + copy.offsetHeight, 0)
      : 0;
    if (!row.classList.contains('open') && !sent) return undefined;
    const margin = Number.parseFloat(getComputedStyle(row).marginBlockEnd) || 0;
    return row.offsetHeight + margin + sent;
  };

  /**
   * Plans the board again where a tile's add row is drawn at another height than its plan counted,
   * as when an add Home Assistant confirmed took its sent copy away, once the plan may change.
   */
  const replanAdds = () => {
    const plan = boardPlan;
    // Only while the board it planned is drawn and measured, where the next draw plans it anew.
    if (!plan || !boardReadings || !root()?.querySelector('.todo-board') || boardHeld()) return;
    for (const [listId, counted] of plan.adds) {
      const drawn = drawnAddHeight(listId);
      if (Math.abs((drawn ?? 0) - (counted ?? 0)) > 1) {
        host.requestUpdate();
        return;
      }
    }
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
    const floor = session.todos().all_min_rows;
    const measured = boardReadings;
    if (!measured) {
      return { columns: undefined, counts: orders.map((rows) => boardFloor(rows.length, floor)) };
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
          Math.max(held.counts.get(list.id) ?? 0, boardFloor(orders[at].length, floor)),
        ),
      };
    }
    // The card's answer for this draw: the flex basis it writes is not committed until after it.
    const fixed = host.fillsHeight();
    const columns = boardColumns(model.lists.length, measured.width, measured.columnGap, fixed);
    const tiles = model.lists.map((list, at) => ({
      rows: listState(list) ? [] : orders[at].map((row) => boardRowHeight(row, measured)),
      add: list.can.add,
      addHeight: list.can.add ? drawnAddHeight(list.id) : undefined,
    }));
    const counts = planBoard(
      tiles,
      columns,
      fixed ? measured.room : null,
      measured,
      PAGE_ROWS,
      floor,
    );
    boardPlan = {
      lists,
      columns,
      counts: new Map(model.lists.map((list, at) => [list.id, counts[at]])),
      adds: new Map(tiles.map((tile, at) => [model.lists[at].id, tile.addHeight])),
    };
    return { columns, counts };
  };

  /**
   * The hidden probes the board is measured by: a tile's header, a row of one to five lines, a
   * closed add row, a "+N more" line and a state line, built of the elements the real ones are and
   * never planned. A list with a label draws it in its header, so the header probe carries one where any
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
          ${[1, 2, 3, 4, 5].map(
            (lines) =>
              html`<div class="todo-row" data-measure=${`board-row${lines}`}>
                <label class="todo-check"
                  ><input type="checkbox" class="todo-ring" tabindex="-1"
                /></label>
                <button type="button" class="todo-body" tabindex="-1">
                  <span class="todo-text"
                    ><span class="todo-title">M</span
                    >${lines > 4 ? html`<span class="todo-notes todo-note-lines"><span class="todo-note-line">M</span><span class="todo-note-line">M</span></span>` : lines > 3 ? html`<span class="todo-notes todo-note-lines"><span class="todo-note-line">M</span></span>` : nothing}${lines > 1 ? html`<span class="todo-meta">M</span>` : nothing}${lines > 2 ? html`<span class="todo-line-status">M</span>` : nothing}</span
                  >
                </button>
              </div>`,
          )}
        </div>
        <div class="todo-add-row" data-measure="board-add">
          <span class="todo-check"><span class="todo-ring dotted"></span></span>
          <textarea class="todo-add-field" rows="1" tabindex="-1" placeholder="M"></textarea>
        </div>
        <button type="button" class="todo-more todo-link" tabindex="-1" data-measure="board-more">
          M ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
        </button>
        <p class="todo-empty" data-measure="board-state">M</p>
      </div>
    </div>`;
  };

  /** All (spec §7.5): a board of list cards, in configuration order. */
  const renderAll = (model: Model, grouped = false): TemplateResult => {
    const s = strings();
    const orders = model.lists.map((list) => rowDrag.drawnOrder(list, openRows(list, kept)));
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
            // Its add row after its rows and above "+N more", else before its state line (backlog
            // item 848).
            const add = list.can.add
              ? addRows.render(list, { key: `board:${list.id}` })
              : undefined;
            return html`<section
              class="todo-board-card"
              aria-label=${list.name}
              data-group=${`board:${list.id}`}
            >
              ${boardHeader(list, grouped)}
              ${
                // One pager in every state, so the add row keeps its place, and its focus, when
                // the tile's first row arrives or its last one goes.
                add || (!state && rows.length)
                  ? renderRows(model, state ? [] : rows, `board:${list.id}`, dueMeta, 'open', add)
                  : nothing
              }
              ${
                state ??
                (rows.length
                  ? html`${
                      more
                        ? html`<button
                            type="button"
                            class="todo-more todo-link"
                            style=${`--calendar-card-todo-ring:${list.color}`}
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
    visibleClears.add(list.id);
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
                  >${[...new Set(progress.failed.map((each) => reasonText(each.reason, s)))].join(
                    ' ',
                  )}</span
                >`
              : nothing
          }
          ${uncertain(progress) ? html`<span class="todo-error">${s.notConfirmed}</span>` : nothing}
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

  /** A completion's date and time, joined by the card's separator. */
  const completedWhen = (at: number) => {
    const clock = session.clock();
    return `${monthDay({ kind: 'datetime', at }, host.language())}${clock.separator}${timeText(at, clock)}`;
  };

  /** A completed row's line: when it was completed, where the provider says (spec §7.6). */
  const completedMeta = (row: RowModel) =>
    row.item.completedAt === undefined
      ? ''
      : html`<bdi
          >${laidOut(
            session.ha('ui.components.todo.item.completed_time', 'Completed {datetime}', {
              datetime: completedWhen(row.item.completedAt),
            }),
          )}</bdi
        >`;

  /**
   * Completed (spec §7.4, backlog item 720): by when each to-do was completed, newest first, in
   * Reminders' sections (`completedSection`, drawn by `renderSection`): today's, Previous 7 Days,
   * Previous 30 Days, each month since last year and each year before, each but today's with a
   * small heading per day; then No Completion Date, for to-dos their provider gave no time, by list. Where no list gives a time at all, as many
   * providers never do, a group per list as before, each with its own Remove Completed Items.
   */
  const renderCompleted = (model: Model): TemplateResult => {
    const s = strings();
    const groups = model.lists
      .map((list) => ({ list, rows: completedRows(list, kept) }))
      .filter(({ rows }) => rows.length);
    completedByDate = false;
    // A confirmation whose list holds nothing it can remove any more asks no longer.
    if (
      confirming &&
      !groups.some(({ list }) => list.id === confirming!.listId && list.can.delete)
    ) {
      confirming = undefined;
    }
    if (!groups.length) {
      return model.lists.some((list) => list.status === 'loading')
        ? html`${clearReports(model, new Set())}${spinner()}`
        : html`${clearReports(model, new Set())}
            <p class="todo-empty">${s.noCompleted}</p>`;
    }
    const all = groups.flatMap(({ rows }) => rows);
    if (all.every((row) => completedAt(row, kept) === undefined)) {
      return html`${clearReports(model, new Set(groups.map(({ list }) => list.id)))}${renderCompletedByList(model, groups)}`;
    }
    completedByDate = true;
    const clock = session.clock();
    const now = model.now;
    // Newest first; one time shared keeps the lists' order and each list's own.
    const timed = all
      .filter((row) => completedAt(row, kept) !== undefined)
      .sort((a, b) => completedAt(b, kept)! - completedAt(a, kept)!);
    const sections = sectionsOf(
      [...timed, ...all.filter((row) => completedAt(row, kept) === undefined)],
      (row) => {
        const at = completedAt(row, kept);
        return at === undefined
          ? ['none', 'none']
          : [completedSection(at, now), completedDay(at, now)];
      },
    );
    // Its time under its day's heading; with its date where it is ahead of the device's clock on
    // another day, which counts as today's.
    const meta = (row: RowModel) => {
      const at = completedAt(row, kept);
      if (at === undefined) return listMeta(model, row, '');
      const ahead = completedDay(at, now) !== dayKey(new Date(at));
      const when = timeText(at, clock);
      return listMeta(
        model,
        row,
        html`<bdi
          >${laidOut(ahead ? `${monthDay({ kind: 'datetime', at }, host.language())}${clock.separator}${when}` : when)}</bdi
        >`,
      );
    };
    return html`${renderClearMenu(model, groups)}
    ${repeat(
      [...sections],
      ([key]) => key,
      ([key, days]) =>
        renderSection(
          model,
          'completed',
          key,
          key === 'none'
            ? s.noCompletionDate
            : key === 'previous7'
              ? s.previous7Days
              : key === 'previous30'
                ? s.previous30Days
                : sectionHeading(key, clock),
          [...days],
          meta,
          'done',
        ),
    )}`;
  };

  /**
   * Completed's Remove Completed Items where its to-dos are drawn by date (backlog item 720): a
   * fold naming each list that can remove, with its count and its own Clear, which asks for the
   * list's whole completed group whatever section each sits in. Opened by a list's confirmation, and
   * left open once it goes. A run's progress shows under the fold, open or not, and stays once its
   * list is empty.
   *
   * @param model - The model
   * @param groups - Each list's completed rows
   * @returns The fold, or nothing where no list can remove its completed to-dos or reports a run
   */
  const renderClearMenu = (
    model: Model,
    groups: ReadonlyArray<{ list: ListModel; rows: RowModel[] }>,
  ): TemplateResult | typeof nothing => {
    const entries = groups.filter(({ list }) => list.can.delete);
    // A confirmation drawn here keeps the fold open once it goes: Cancel puts focus on its Clear,
    // which an open fold draws, as one opened from the fold does.
    if (entries.some(({ list }) => confirming?.listId === list.id)) clearMenuOpen = true;
    const open = clearMenuOpen;
    const listed = new Set(open ? entries.map(({ list }) => list.id) : []);
    const reports = model.lists.filter((list) => clears.has(list.id) && !listed.has(list.id));
    if (!entries.length && !reports.length) return nothing;
    return html`<section class="todo-group todo-clear-menu">
      ${
        entries.length
          ? html`<div class="todo-fold-row">
              <button
                type="button"
                class="todo-fold"
                aria-expanded=${open ? 'true' : 'false'}
                @click=${() => {
                  // Closing it closes a confirmation in it too, which asks no longer.
                  clearMenuOpen = !open;
                  if (open) confirming = undefined;
                  host.requestUpdate();
                }}
              >
                ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
                <span
                  >${session.ha('ui.panel.lovelace.cards.todo-list.clear_items', 'Remove completed items')}</span
                >
              </button>
            </div>`
          : nothing
      }
      ${repeat(
        open ? entries : [],
        // Keyed by list, so a list leaving takes its Clear with it.
        ({ list }) => list.id,
        ({ list, rows }) =>
          html`<div class="todo-group-head" data-list=${list.id}>
              <span
                class="todo-group-heading todo-list-heading"
                style="--calendar-card-todo-ring:${list.color}"
                dir="auto"
                >${completedName(list)}
                <span class="todo-count">${countNumber(host.language(), rows.length)}</span></span
              >
              ${renderClearButton(list, rows, true)}
            </div>
            ${renderClear(list, rows)}`,
      )}
      ${repeat(
        reports,
        (list) => list.id,
        (list) => renderClear(list, []),
      )}
    </section>`;
  };

  /**
   * The progress of Remove Completed Items runs whose list draws no line of its own here, as one
   * that emptied its list, or the last list with completion times, has: it stays until the run is
   * read, wherever Completed draws its to-dos, by date, by list or none.
   *
   * @param model - The model
   * @param drawn - The lists that draw their own run's line here
   * @returns The lines, or nothing
   */
  const clearReports = (
    model: Model,
    drawn: ReadonlySet<string>,
  ): TemplateResult | typeof nothing => {
    const lists = model.lists.filter((list) => clears.has(list.id) && !drawn.has(list.id));
    return lists.length
      ? html`<section class="todo-group todo-clear-reports">
          ${repeat(
            lists,
            (list) => list.id,
            (list) => renderClear(list, []),
          )}
        </section>`
      : nothing;
  };

  /** Completed by list, where no list gives a completion time: each with its own Clear. */
  const renderCompletedByList = (
    model: Model,
    groups: ReadonlyArray<{ list: ListModel; rows: RowModel[] }>,
  ): TemplateResult =>
    // Keyed by list: by place, a list leaving the page handed its heading, picture and all, to the
    // next list's, its picture loaded again (backlog item 547).
    html`${repeat(
      groups,
      ({ list }) => list.id,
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

  /** A list (spec §7.6): its add row, its open items, and its Completed fold. */
  const renderList = (model: Model, list: ListModel): TemplateResult => {
    const s = strings();
    const state = listState(list);
    const order = sortOf(list);
    const sorted = openRows(list, kept, order, host.language());
    const open =
      order === 'alphabetical' ? sorted : rowDrag.drawnOrder(list, sorted, order === 'custom');
    const done = completedRows(list, kept);
    const unfoldedNow = unfolded.has(list.id);
    // A confirmation with nothing it can remove asks no longer.
    if (confirming?.listId === list.id && (!done.length || !list.can.delete)) {
      confirming = undefined;
    }
    // Its add row after its rows and above "+N more", else before its state line (backlog item
    // 848), in one pager in every state, so it keeps its place, and its focus, when the first row
    // arrives or the last one goes.
    const add = list.can.add ? addRows.render(list) : undefined;
    return html`${
      add || (!state && open.length)
        ? renderRows(model, state ? [] : open, `list:${list.id}`, dueMeta, 'open', add)
        : nothing
    }
    ${state ?? (open.length ? nothing : html`<p class="todo-empty">${s.allDone}</p>`)}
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
        : // A run that emptied Completed keeps its line until it is read, as on Completed.
          clears.has(list.id)
          ? html`<section class="todo-group todo-clear-reports">${renderClear(list, [])}</section>`
          : nothing
    }`;
  };

  /**
   * The list heading's independent sort dialog, with the active order named on its button: a list
   * of options, the active one selected, which the arrows, Home and End move through as the
   * switcher's do.
   */
  const renderSort = (list: ListModel): TemplateResult => {
    const s = strings();
    const labels: Record<TodoSortOrder, string> = {
      due_date: s.sortDue,
      custom: s.sortCustom,
      alphabetical: s.sortAlphabetical,
    };
    const current = sortOf(list);
    return html`<button
        type="button"
        class="todo-sort toolbar-month-button"
        aria-haspopup="dialog"
        aria-expanded="false"
        aria-label=${fill(s.sortCurrent, { order: labels[current] })}
        title=${fill(s.sortCurrent, { order: labels[current] })}
        @click=${(ev: MouseEvent) => {
          ev.stopPropagation();
          const dialog = (ev.currentTarget as HTMLElement).nextElementSibling;
          if (dialog instanceof HTMLDialogElement) {
            kit.menu.press(ev, dialog, host.inert() || rowDrag.busy(), MENU_PARTS);
          }
        }}
      >
        ${svg(ICON_SORT)}
        ${(host.width() ?? 0) >= RAIL_MIN_WIDTH ? html`<span>${s.sortBy}</span>` : nothing}
      </button>
      <dialog
        class="layout-menu todo-sort-menu"
        tabindex="-1"
        aria-label=${s.sortBy}
        @pointerdown=${(ev: Event) => ev.stopPropagation()}
        @click=${kit.menu.closeOnPressOutside}
        @keydown=${sortKeys}
      >
        <div
          class="layout-menu-list"
          role="listbox"
          aria-label=${s.sortBy}
          ${kit.fade.edges({ axis: 'y' })}
        >
          ${TODO_SORT_ORDERS.filter((order) => supportsSort(list, order)).map(
            (order) =>
              html`<button
                type="button"
                class=${order === current ? 'layout-menu-row selected' : 'layout-menu-row'}
                role="option"
                aria-selected=${order === current ? 'true' : 'false'}
                ?autofocus=${order === current}
                @click=${(ev: MouseEvent) => {
                  const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
                  if (!dialog || host.inert() || rowDrag.busy()) return;
                  const live = display().lists.find((each) => each.id === list.id);
                  if (!live || !supportsSort(live, order)) return;
                  kit.menu.closeMenu(dialog, 'picked', ev.detail > 0);
                  if (ev.detail === 0 && dialog.previousElementSibling instanceof HTMLElement) {
                    dialog.previousElementSibling.focus({ preventScroll: true });
                  }
                  pickedSorts[list.id] = order;
                  host.store({ listSorts: { ...session.stored().listSorts, [list.id]: order } });
                  session.announce(fill(s.sortChanged, { order: labels[order] }));
                  host.requestUpdate();
                }}
              >
                <span class="layout-menu-label">${labels[order]}</span>
                ${order === current ? svg(ICON_CHECK, 'todo-icon view-switcher-check') : nothing}
              </button>`,
          )}
        </div>
        <span class="layout-menu-surface" aria-hidden="true"></span>
        <span class="layout-menu-page" aria-hidden="true"></span>
      </dialog>`;
  };

  /** The rail's tiles and My Lists, or the title menu's same choices. */
  const renderChoices = (model: Model, inMenu: boolean): TemplateResult => {
    const s = strings();
    const counts = railCounts(model);
    const language = host.language();
    // Judged over every list, as the sidebar's Today is, so the filter never takes a tile away.
    const dates = offersDates(session.model());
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
        // en-us-ignore: Home Assistant theme variable.
        disc: 'var(--blue-grey-color, #607d8b)',
        count: counts.all,
      },
      {
        at: 'completed',
        name: s.completed,
        icon: ICON_COMPLETED,
        // en-us-ignore: Home Assistant theme variable.
        disc: 'var(--grey-color, #9e9e9e)',
      },
    ];
    const pick = (at: Destination) => (ev: Event) => {
      const button = ev.currentTarget as HTMLElement;
      const current = button
        .closest('.todo-rail, .todo-menu-choices')
        ?.querySelector<HTMLElement>('button[data-at][aria-current="true"]');
      let direction: PaneDirection | undefined;
      if (current && current !== button) {
        const from = current.getBoundingClientRect();
        const to = button.getBoundingClientRect();
        if (from.height && to.height) {
          // A different row wins over a column change; list rows and tiles need not share a parent.
          if (Math.abs(to.top - from.top) >= 1) {
            direction = { axis: 'Y', side: to.top > from.top ? 1 : -1 };
          } else if (Math.abs(to.left - from.left) >= 1) {
            const side = kit.switchSide(current, button);
            if (side !== undefined) direction = { axis: 'X', side };
          }
        }
      }
      if (inMenu) {
        const dialog = button.closest('dialog');
        // A press's pick says the button is not to ring: in WebKit the menu's focus counts as the
        // keyboard's and carries over to it. Only a move carries the option, so it is left first.
        const pressed = (ev as MouseEvent).detail > 0;
        if (dialog) kit.menu.closeMenu(dialog, 'picked', pressed);
        choose(at, true, true, direction);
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
      choose(at, true, true, direction);
    };
    // Where the arrows left the stop while it is still drawn, else the selected choice.
    const stop =
      railStop &&
      [
        ...tiles.map((tile) => tile.at),
        ...model.lists.map((list) => `list:${list.id}`),
        ...[...groupsOf(session).grouped.keys()].flatMap((id) => [`profile:${id}`, `fold:${id}`]),
      ].includes(railStop)
        ? railStop
        : destination;
    const selectedName = (name: string, count?: number, overdue?: boolean) =>
      session.inDirection(
        `${name}${count !== undefined ? `, ${count}` : ''}${overdue ? `, ${countText(s.overdueCount, language, counts.overdueCount)}` : ''}`,
      );
    // A row of My Lists names its list as the sidebar's header does: its mark, its name in the
    // list's ink, its overdue badge and its count (backlog items 559, 573). Under a profile's group
    // it is indented, its own label or dot naming it (backlog item 821).
    const listRow = (list: ListModel, child = false) => {
      const at: Destination = `list:${list.id}`;
      const selected = destination === at;
      const ring = `--calendar-card-todo-ring:${list.color}`;
      // A row names its list as the sidebar's header does: its mark, its name in the list's ink,
      // its overdue badge and its count (backlog items 559, 573).
      const failed = list.status === 'failed';
      const overdue = list.available && !failed ? list.overdueCount : 0;
      const label = failed
        ? `${session.t().loadFailed} ${list.name}`
        : [
            list.name,
            list.available ? String(list.openCount) : s.unavailable,
            overdue ? countText(s.overdueCount, language, overdue) : '',
          ]
            .filter(Boolean)
            .join(', ');
      return html`<button
        type="button"
        class=${`todo-rail-row${child ? ' todo-rail-child' : ''}${selected ? ' selected' : ''}`}
        style=${ring}
        data-at=${at}
        tabindex=${inMenu || at === stop ? '0' : '-1'}
        aria-current=${selected ? 'true' : nothing}
        aria-label=${session.inDirection(label)}
        ?autofocus=${inMenu && selected}
        @click=${pick(at)}
      >
        ${child ? ownMark(session, list) : session.mark(list)}
        <span class="todo-list-name todo-list-heading" dir="auto">${list.name}</span>
        ${
          failed
            ? nothing
            : html`<span class="todo-counts" aria-hidden="true"
                >${overdue ? html`<span class="todo-badge">⊙ ${overdue}</span><span class="todo-count-sep" aria-hidden="true">·</span>` : nothing}<span
                  class="todo-count"
                  >${list.available ? list.openCount : s.unavailable}</span
                ></span
              >`
        }
      </button>`;
    };
    /**
     * A profile's group in My Lists (backlog item 821): a row opening its overview, its avatar and
     * name and its lists' counts together; a fold control of its own beside it; and its lists,
     * indented under it while it is open.
     *
     * @param profile - The profile
     * @param lists - Its lists drawn here
     * @returns The group
     */
    const groupRow = (profile: GroupProfile, lists: readonly ListModel[]) => {
      const at: Destination = `profile:${profile.id}`;
      const selected = destination === at;
      const { count, overdue, partial } = profileTotals(lists);
      const open = !folds.has(profile.id);
      // Folded over the list shown, it says which, as holding it, never as the current place.
      const holding = open ? undefined : lists.find((list) => `list:${list.id}` === destination);
      const id = `todo-rail-lists-${encodeId(profile.id)}`;
      const label = [
        holding ? `${profile.name} · ${holding.name}` : profile.name,
        partial ? `${count}+` : String(count),
        overdue ? countText(s.overdueCount, language, overdue) : '',
      ]
        .filter(Boolean)
        .join(', ');
      return html`<div class="todo-rail-group">
          <button
            type="button"
            class=${selected ? 'todo-rail-row todo-rail-group-row selected' : 'todo-rail-row todo-rail-group-row'}
            data-at=${at}
            tabindex=${inMenu || at === stop || (!open && lists.some((list) => `list:${list.id}` === stop)) ? '0' : '-1'}
            aria-current=${selected ? 'true' : nothing}
            aria-label=${session.inDirection(label)}
            ?autofocus=${inMenu && selected}
            @click=${pick(at)}
          >
            ${avatarOf(session, profile, 'todo-head-avatar')}
            <span class="todo-list-name" dir="auto">${profile.name}</span>
            ${holding ? html`<span class="todo-rail-holding" dir="auto">· ${holding.name}</span>` : nothing}
            <span class="todo-counts" aria-hidden="true"
              >${overdue ? html`<span class="todo-badge">⊙ ${overdue}</span><span class="todo-count-sep" aria-hidden="true">·</span>` : nothing}<span
                class="todo-count"
                >${partial ? `${count}+` : count}</span
              ></span
            >
          </button>
          <button
            type="button"
            class="todo-rail-fold"
            data-fold=${profile.id}
            data-at=${`fold:${profile.id}`}
            tabindex=${inMenu || stop === `fold:${profile.id}` ? '0' : '-1'}
            aria-expanded=${open ? 'true' : 'false'}
            aria-controls=${open ? id : nothing}
            aria-label=${session.inDirection(profile.name)}
            @click=${() => toggleFold(profile.id)}
          >
            ${svg(ICON_CHEVRON, 'todo-icon todo-chevron')}
          </button>
        </div>
        ${
          open
            ? html`<div
                class="todo-rail-children"
                role="group"
                id=${id}
                aria-label=${session.inDirection(profile.name)}
              >
                ${lists.map((list) => listRow(list, true))}
              </div>`
            : nothing
        }`;
    };

    // My Lists in order, a profile whose lists group drawn as one group where its first list is.
    const groups = groupsOf(session);
    const myLists: Array<{ profile?: GroupProfile; lists: ListModel[] }> = [];
    for (const list of model.lists) {
      const profile = groupOf(groups, list.id);
      const entry = profile && myLists.find((each) => each.profile?.id === profile.id);
      if (entry) entry.lists.push(list);
      else myLists.push({ profile, lists: [list] });
    }
    return html`<div class="todo-tiles">
        ${tiles.map((tile) => {
          const selected = destination === tile.at;
          return html`<button
            type="button"
            class=${selected ? 'todo-tile selected' : 'todo-tile'}
            data-at=${tile.at}
            style="--todo-disc:${tile.disc}"
            tabindex=${inMenu || tile.at === stop ? '0' : '-1'}
            aria-current=${selected ? 'true' : nothing}
            aria-label=${selectedName(tile.name, tile.count, tile.overdue)}
            ?autofocus=${inMenu && selected}
            @click=${pick(tile.at)}
          >
            <span class="todo-tile-disc"
              >${svg(tile.icon)}${
                // "Has overdue" is a dot on the icon, as ◧ carries it, so "⊙ N" always counts
                // overdue to-dos where it shows (backlog item 559).
                tile.overdue ? html`<span class="todo-tile-dot"></span>` : nothing
              }</span
            >
            <span class="todo-tile-count">${tile.count !== undefined ? tile.count : nothing}</span>
            <span class="todo-tile-name" lang=${language}>${tile.name}</span>
          </button>`;
        })}
      </div>
      ${model.lists.length ? html`<h3 class="todo-rail-heading">${s.myLists}</h3>` : nothing}
      ${myLists.map((entry) => (entry.profile ? groupRow(entry.profile, entry.lists) : listRow(entry.lists[0])))}`;
  };

  /**
   * The rail's keys (spec §7.2): one Tab stop, the arrows between tiles in all four directions and
   * between rows up and down, Home and End to the ends.
   *
   * @param ev - The key
   */
  const railKeys = (ev: KeyboardEvent) => {
    const nav = ev.currentTarget as HTMLElement;
    const items = [
      ...nav.querySelectorAll<HTMLElement>('.todo-tile, .todo-rail-row, .todo-rail-fold'),
    ];
    const tiles = nav.querySelectorAll('.todo-tile').length;
    const at = items.indexOf(ev.target as HTMLElement);
    if (at < 0) return;
    const rtl = getComputedStyle(nav).direction === 'rtl';
    const inTiles = at < tiles;
    // The tiles' columns as laid out: two, or one where a larger font leaves room for one.
    const boxes = items.slice(0, tiles).map((tile) => tile.getBoundingClientRect());
    const columns = boxes.some((box) => box.height > 0)
      ? Math.max(1, boxes.filter((box) => Math.abs(box.top - boxes[0].top) < 1).length)
      : 2;
    let next = at;
    switch (ev.key) {
      case 'ArrowRight':
        if (inTiles) next = rtl ? at - 1 : at + 1;
        break;
      case 'ArrowLeft':
        if (inTiles) next = rtl ? at + 1 : at - 1;
        break;
      case 'ArrowDown':
        next = inTiles ? (at + columns < tiles ? at + columns : tiles) : at + 1;
        break;
      case 'ArrowUp':
        next = inTiles ? at - columns : at === tiles ? Math.max(0, tiles - columns) : at - 1;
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

  /**
   * Draws Today again at each full hour while it shows (backlog item 546): a period's next time
   * moves, a period ends at 12:00 or 17:00, and a draft's time can pass. Midnight and a due's own
   * moment reach the view through the store's boundary.
   *
   * @param today - Whether Today shows
   */
  const watchHours = (today: boolean) => {
    if (!today || disposed) {
      clearTimeout(hourly);
      hourly = undefined;
      return;
    }
    if (hourly !== undefined) return;
    hourly = setTimeout(() => {
      hourly = undefined;
      host.requestUpdate();
    }, untilNextHour(Date.now()));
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
      probe('board-row4'),
      probe('board-row5'),
      probe('board-add'),
      probe('board-more'),
      probe('board-state'),
    ];
    if (values.some((value) => value === undefined || !(value > 0))) return;
    const [room, width, head, row1, row2, row3, row4, row5, add, more, state] = values as number[];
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
      row4,
      row5,
      add,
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
      boardObserver = watchSizes((entries) => {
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
    sortChoices: () => ({ ...savedSorts, ...pickedSorts }),
    sortDiffers: () => display().lists.some((list) => sortOf(list) !== defaultSort(list)),
    resetSorts() {
      savedSorts = undefined;
      pickedSorts = {};
      rowDrag.putBack(false);
    },
    railFits,
    railOpen: () => host.leftOpen(),
    toggleRail,
    add: addHere,
    handoff: (next, from) => {
      if (!known(next)) return;
      handoff(next, false, from);
      paneArrival = undefined;
      paneMotion?.cancel();
    },
    reveal(row) {
      revealKey = row.key;
      if (row.done) unfolded.add(row.listId);
      choose(`list:${row.listId}`, false, false);
      focusTitle = false;
      paneArrival = undefined;
      paneMotion?.cancel();
    },
    canAdd: () => session.shown().lists.some((list) => list.can.add),

    render(heading?: TemplateResult, separator?: TemplateResult): TemplateResult {
      visibleClears.clear();
      // Focus on Remove Completed Items, its fold, a Clear or a confirmation, may lose what holds it
      // in this draw: a list empties or leaves the page, or the to-dos stop having times.
      // `updated` hands it on.
      if (focusOnClear('.todo-clear-menu, .todo-clear, .todo-confirm')) clearFocusHeld = true;
      // So may a paging control holding focus, a "+N more" or Overdue's fold toggle, once a push
      // leaves nothing to page. `updated` hands it on.
      pagingFocus = undefined;
      typingInView = addFieldInView();
      const active = deepActive();
      if (active && root()?.contains(active) && active.classList.contains('todo-more')) {
        const group = active.closest<HTMLElement>('[data-group], [data-section]');
        pagingFocus = {
          control: active as HTMLElement,
          group: !group
            ? undefined
            : group.dataset.group !== undefined
              ? `[data-group="${CSS.escape(group.dataset.group)}"]`
              : `[data-section="${CSS.escape(group.dataset.section!)}"]`,
        };
      }
      motion.before(paneBody());
      const s = strings();
      // A row a drop here is moving draws in its new list from the drop (backlog item 606).
      // The lists the filter shows, as the calendar draws them (backlog item 670).
      const model = rowDrag.project(display());
      rowDrag.beforeRender();
      // A list gone from the card, or a Today or Scheduled it no longer offers, draws All; what
      // the device remembers stays until a viewer chooses (spec §7.8).
      if (
        (destination.startsWith('list:') &&
          !model.lists.some((list) => `list:${list.id}` === destination)) ||
        (destination.startsWith('profile:') && !overviewOf(model, destination)?.lists.length) ||
        ((destination === 'today' || destination === 'scheduled') && !offersDates(session.model()))
      ) {
        leaveClear();
        destination = 'all';
      }
      const two = railFits() && host.leftOpen();
      // Completed keeps a list `hide_when_empty` takes off: it holds no open to-do, and its checked
      // ones are still the viewer's to find or remove there.
      const completedModel = destination === 'completed' ? rowDrag.project(session.shown()) : model;
      const list = model.lists.find((each) => `list:${each.id}` === destination);
      const overview = overviewOf(model, destination);
      // A list of a grouped profile names its profile before it (backlog item 821).
      const groupedUnder = list ? groupOf(groupsOf(session), list.id) : undefined;
      const name = destinationName(completedModel, destination);
      const count = paneCount(completedModel, destination);
      const tag = list ? listTag(list) : '';
      // A list's counts as its rail row draws them: its open count, a zero included, after its
      // overdue badge; none where it is unavailable, which its tag says, or failed.
      const counted = !!list && list.available && list.status !== 'failed';
      const listOverdue = counted ? list.overdueCount : 0;
      const listSaid = counted
        ? [
            countText(s.todoCount, host.language(), list.openCount),
            listOverdue ? countText(s.overdueCount, host.language(), listOverdue) : '',
          ]
            .filter(Boolean)
            .join(', ')
        : '';
      // Every page's counts stand at its title row's end, as its rail row draws them: a list's and a
      // profile's overdue badge and total, a tile's total (DESIGN A30, A44). Never beside the title,
      // which says them in words instead.
      const totals = overview ? profileTotals(overview.lists) : undefined;
      const ends = list
        ? counted
          ? { overdue: listOverdue, total: String(list.openCount) }
          : undefined
        : totals
          ? {
              overdue: totals.overdue,
              total: totals.partial ? `${totals.count}+` : String(totals.count),
            }
          : count !== undefined
            ? { overdue: 0, total: String(count) }
            : undefined;
      const said = list
        ? listSaid
        : totals
          ? [
              // "12 to-dos+" while a list is still loading or failed, as the sidebar's header says it.
              `${countText(s.todoCount, host.language(), totals.count)}${totals.partial ? '+' : ''}`,
              totals.overdue ? countText(s.overdueCount, host.language(), totals.overdue) : '',
            ]
              .filter(Boolean)
              .join(', ')
          : count !== undefined
            ? countText(s.todoCount, host.language(), count)
            : '';
      const version = parseVersion(host.hass()?.config?.version);
      const old = version !== null && !atLeast(version, WRITES_FROM);
      const titled = (host.config().title ?? '').trim().toLocaleLowerCase();
      // A one-list card titled as its list does not say the name twice (spec §8.5).
      const nameless =
        host.setup().kind === 'todo-only' &&
        !!list &&
        titled === list.name.trim().toLocaleLowerCase();
      // A confirmation whose list the filter hides asks no longer, every list hidden included.
      if (
        confirming &&
        !completedModel.lists.some((each) => each.id === confirming!.listId && each.can.delete)
      ) {
        confirming = undefined;
      }
      // Every list hidden by the filter: a line saying so and Show Lists, as the sidebar draws
      // (spec §6.8), never a blank pane (backlog item 670). Every list hidden for being empty
      // (#1365): All done, with nothing to bring back.
      const content = !completedModel.lists.length
        ? session.allVeiled(completedModel.lists.length)
          ? html`<div class="todo-sb-hidden"><p>${s.allDone}</p></div>`
          : html`<div class="todo-sb-hidden">
              <p>${s.listsHidden}</p>
              <button type="button" class="todo-button" @click=${() => host.showLists()}>
                ${s.showLists}
              </button>
            </div>`
        : destination === 'today'
          ? renderToday(model)
          : destination === 'scheduled'
            ? renderScheduled(model)
            : destination === 'completed'
              ? renderCompleted(completedModel)
              : list
                ? renderList(model, list)
                : overview
                  ? renderAll({ ...model, lists: overview.lists }, true)
                  : renderAll(model);
      // A list's own pane names it as its rail row does: after its mark, its label or else its dot
      // (backlog item 559). Its rows carry none, so the pane is where the mark stays while the rail
      // is folded.
      const headingName = html`${
        nameless
          ? nothing
          : overview
            ? html`${avatarOf(session, overview.profile, 'todo-head-avatar')}<span
                  class="todo-pane-name"
                  dir="auto"
                  >${name}</span
                >`
            : list && groupedUnder
              ? html`${avatarOf(session, groupedUnder, 'todo-head-avatar')}${whoseList(list, groupedUnder, name)}`
              : list
                ? html`${session.mark(list)}<span
                      class="todo-pane-name todo-list-heading"
                      style=${`--calendar-card-todo-ring:${list.color}`}
                      dir="auto"
                      >${name}</span
                    >`
                : html`<span class="todo-pane-name" dir="auto">${name}</span>`
      }${!nameless && tag ? html`<span class="todo-tag"> · ${tag}</span>` : nothing}${
        said
          ? html`<span class="todo-visually-hidden">${session.inDirection(`, ${said}`)}</span>`
          : nothing
      }`;
      return html`<div
        class=${two ? 'todo-surface todo-view-surface two-panes' : 'todo-surface todo-view-surface'}
        @pointerdown=${(ev: Event) => {
          if (!onHeading(ev)) ev.stopPropagation();
          rowDrag.clearNotice();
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
          rowDrag.keydown(ev);
        }}
        @keyup=${rowDrag.keyup}
        @focusout=${rowDrag.focusout}
        @input=${touch}
        @focusin=${(ev: FocusEvent) => {
          const target = ev.target as HTMLElement;
          // Its divider goes with it.
          railFocused = !!target.closest('.todo-rail, .todo-resize');
          titleMenuFocused = !!target.closest('.todo-title-menu, .todo-menu');
          const row = target.closest<HTMLElement>('[data-key]');
          const group = target.closest<HTMLElement>('[data-group]');
          focusMemo =
            row && group
              ? {
                  key: row.dataset.key!,
                  group: group.dataset.group!,
                  ring: ringIn(target),
                  keyed: modality.keyboard,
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
                class=${densityOf(session.todos()) === 'compact' ? 'todo-rail density-compact' : 'todo-rail'}
                style=${styleMap(densityStyle(session.todos(), host.config()))}
                ?inert=${host.inert()}
                id="todo-rail"
                aria-label=${session.t().viewTodos}
                @keydown=${railKeys}
              >
                <div class="todo-rail-scroll" ${kit.fade.edges({ axis: 'y', says: '.todo-rail' })}>
                  ${renderChoices(model, false)}
                </div>
              </nav>`
            : nothing
        }
        ${two ? (separator ?? nothing) : nothing}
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
                      style=${list ? `--calendar-card-todo-ring:${list.color}` : nothing}
                      aria-haspopup="dialog"
                      aria-expanded="false"
                      aria-label=${session.inDirection(`${name}${said ? `, ${said}` : ''}`)}
                      @click=${(ev: MouseEvent) => {
                        const dialog = (ev.currentTarget as HTMLElement)
                          .closest('.todo-pane-title')
                          ?.querySelector<HTMLDialogElement>('.todo-menu');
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
                    <div
                      class="todo-menu-choices"
                      ${kit.fade.edges({ axis: 'y', says: '.todo-menu' })}
                    >
                      ${renderChoices(model, true)}
                    </div>
                    <span class="layout-menu-surface" aria-hidden="true"></span>
                    <span class="layout-menu-page" aria-hidden="true"></span>
                  </dialog>`
            }
            ${
              ends
                ? html`<span class="todo-counts" aria-hidden="true"
                    >${ends.overdue ? html`<span class="todo-badge">⊙ ${ends.overdue}</span><span class="todo-count-sep">·</span>` : nothing}<span
                      class="todo-count"
                      >${ends.total}</span
                    ></span
                  >`
                : nothing
            }
            ${list ? renderSort(list) : nothing}
          </div>
          ${old ? html`<p class="todo-notice" ?inert=${host.inert()}>${fill(s.needsVersion, { version: '2024.1' })}</p>` : nothing}
          ${rowDrag.notice() !== undefined ? html`<p class="todo-notice todo-drop-notice">${rowDrag.notice()}</p>` : nothing}
          <div
            class="todo-pane-body"
            ?inert=${host.inert()}
            @scroll=${(ev: Event) => scroll.set(destination, (ev.target as HTMLElement).scrollTop)}
            ${kit.fade.edges({ axis: 'y', says: '.todo-pane' })}
          >
            ${content}
          </div>
        </section>
      </div>`;
    },

    updated(): void {
      cancelRedraw();
      const surface = root();
      const details = detailsAfterEdit;
      detailsAfterEdit = undefined;
      if (surface && details) {
        // Measure the closed row before addRows.updated gives it the editor's height to glide from.
        const rows = surface.querySelectorAll(
          `.todo-row[data-key="${CSS.escape(details.row.key)}"]`,
        );
        const row = [...rows].find((candidate) => !leaving(candidate));
        const info = row?.querySelector('.todo-info');
        const body = row?.querySelector<HTMLElement>(ROW_BUTTON);
        // The open row went with the button a key had pressed: the row's own button takes focus,
        // which the details give back to it once they close.
        if (modality.keyboard && focusLost()) body?.focus({ preventScroll: true });
        openItem(
          details.row,
          info && getComputedStyle(info).display !== 'none' ? info : (body ?? undefined),
          undefined,
          details.seed,
        );
      }
      rowDrag.updated();
      addRows.updated();
      // A field typed in stays in view as what it sent lands above it, its row whole where it was
      // whole: the pane scrolls by what they now stand past its end, never so far that the field
      // leaves at its top, and back by what the field rose past its top as a copy above it went,
      // in one step with the copy's room, which then does not glide under a field held still.
      const typed = typingInView;
      typingInView = undefined;
      const scroller = paneBody();
      if (typed?.field.isConnected && scroller && typed.field === deepActive()) {
        // A copy sent a moment before may still be opening its room, and would push the row on
        // after this is measured: on a draw that sends or lands one, what plays ends first.
        if (copiesAbove(typed.field) !== typed.copies) motion.settle();
        // The pane less its fades, which its scroll padding keeps clear of (`edge-fade.ts`).
        const box = scroller.getBoundingClientRect();
        const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(scroller);
        const pane = {
          top: box.top + (parseFloat(scrollPaddingTop) || 0),
          bottom: box.bottom - (parseFloat(scrollPaddingBottom) || 0),
        };
        const field = typed.field.getBoundingClientRect();
        const row = typed.field.closest('.todo-add-row')?.getBoundingClientRect() ?? field;
        const needed = field.bottom - pane.bottom;
        const past = Math.max(
          needed,
          typed.whole ? Math.min(row.bottom - pane.bottom, field.top - pane.top) : needed,
        );
        const risen = pane.top - field.top;
        if (risen > 1 || past > 1) {
          motion.skip();
          scroller.scrollTop += risen > 1 ? -risen : past;
        }
      }
      replanAdds();
      watchHours(!!surface && destination === 'today');
      motion.after(paneBody());
      if (paneArrival) {
        const { direction } = paneArrival;
        paneArrival = undefined;
        const pane = surface?.querySelector<HTMLElement>('.todo-pane');
        paneMotion?.cancel();
        paneMotion =
          pane && !host.inert()
            ? kit.arriveFrom(pane, direction?.side, direction?.axis)
            : undefined;
      }
      if (!surface) {
        paneMotion?.cancel();
        paneMotion = undefined;
        pagingFocus = undefined;
        // The body switched away: the observer goes, and settled kept rows with it (spec §7.7).
        observer?.disconnect();
        observer = undefined;
        observed = undefined;
        if (kept.size) releaseSettled(display());
        if (confirming || clears.size) leaveClear();
        boardPlan = undefined;
        observeBoard(null);
        kit.menu.closeMenus(host.root() ?? document, 'todos');
        restoreScroll = true;
        return;
      }
      observeBoard(surface);
      // The body's height, which decides two panes or one (spec §7.9). Read from the entry's
      // untransformed box rather than getBoundingClientRect(), which returns a fraction of the
      // layout height while the Full Size overlay is scaling in (backlog item 741). Drawn again
      // in the next frame, never inside this delivery: the draw changes the card's own height,
      // which the card watches above this body, and the browser holds that to the next frame
      // with a "ResizeObserver loop" error.
      const body = surface.parentElement ?? surface;
      if (observed !== body && typeof ResizeObserver === 'function') {
        observer?.disconnect();
        observed = body;
        // The height known is of the body this one replaced, which may have been another layout's:
        // the panes are settled before the first paint, not after it, or they jump as they arrive.
        const fits = railFits();
        bodyHeight = heightOf(body) || bodyHeight;
        if (fits !== railFits()) host.requestUpdate();
        observer = watchSizes((entries) => {
          const entry = entries[entries.length - 1];
          const height =
            entry?.borderBoxSize?.[0]?.blockSize ?? entry?.contentRect?.height ?? body.offsetHeight;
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
      const memoRow = memo ? surface.querySelector(`[data-key="${CSS.escape(memo.key)}"]`) : null;
      handOnRing(memo, memoRow, session.focusTarget());
      if (memo && !popoverOpen && !memoRow) {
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
              ? surface.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] ${ROW_BUTTON}`)
              : null;
          const target =
            button(memo.order.slice(at + 1).find((key) => button(key))) ??
            button([...memo.order.slice(0, at)].reverse().find((key) => button(key))) ??
            // A group's own section's heading; never the pane's, which a list's group, kept for its
            // add row once its last row left (backlog item 848), sits in directly.
            group
              ?.closest('section:not(.todo-pane)')
              ?.querySelector<HTMLElement>('h3 button, h3') ??
            // The pane's title: in one pane the title menu's button, inside the heading, which a
            // selector list naming both would pass over for the heading; in two, the heading.
            surface.querySelector<HTMLElement>('.todo-title-menu') ??
            surface.querySelector<HTMLElement>('#todo-pane-title[tabindex]');
          if (target) {
            if (target.tagName === 'H3') target.tabIndex = -1;
            target.focus({ preventScroll: true });
            // A keyboard's next key acts on it, so it is where it can be seen, also once a press
            // closed the details a key had opened.
            if (memo.keyed || modality.keyboard) target.scrollIntoView?.({ block: 'nearest' });
          }
        }
        focusMemo = undefined;
      }
      if (clearFocusHeld) {
        clearFocusHeld = false;
        const active = deepActive();
        if (
          !active ||
          active === document.body ||
          active === session.focusTarget() ||
          !surface.contains(active)
        ) {
          (
            surface.querySelector<HTMLElement>('.todo-confirm .todo-confirm-cancel') ??
            surface.querySelector<HTMLElement>('.todo-clear-menu .todo-fold') ??
            surface.querySelector<HTMLElement>('[data-group^="fold:"] .todo-fold') ??
            surface.querySelector<HTMLElement>('.todo-title-menu') ??
            surface.querySelector<HTMLElement>('#todo-pane-title[tabindex]')
          )?.focus({ preventScroll: true });
        }
      }
      if (focusPaged !== undefined) {
        surface
          .querySelector<HTMLElement>(`[data-key="${CSS.escape(focusPaged)}"] ${ROW_BUTTON}`)
          ?.focus({ preventScroll: true });
        focusPaged = undefined;
      }
      // A paging control that had focus and is drawn no more, as a push left nothing to page,
      // hands it to its group's heading, else the pane's title, as the sidebar's "+N more" does.
      const paging = pagingFocus;
      if (paging && (!paging.control.isConnected || leaving(paging.control))) {
        pagingFocus = undefined;
        const active = deepActive();
        if (
          !active ||
          active === document.body ||
          active === session.focusTarget() ||
          active === paging.control ||
          leaving(active)
        ) {
          // Past any copy of the group still playing its way out.
          const group = paging.group
            ? [...surface.querySelectorAll(paging.group)]
                .find((each) => !leaving(each))
                ?.closest<HTMLElement>('section.todo-group, section.todo-board-card')
            : undefined;
          const target =
            group?.querySelector<HTMLElement>('h3 button') ??
            group?.querySelector<HTMLElement>('h3') ??
            surface.querySelector<HTMLElement>('.todo-title-menu') ??
            surface.querySelector<HTMLElement>('#todo-pane-title[tabindex]');
          if (target) {
            if (target.tagName === 'H3') target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
        }
      }
      // A handoff from Coming Up brings Scheduled's first group after today to the top of the
      // pane once its lists have answered, and focus goes to that group's heading.
      let anchored: HTMLElement | null = null;
      let waiting = false;
      if (anchor !== undefined) {
        if (anchor !== 'coming' || destination !== 'scheduled') {
          anchor = undefined;
        } else if (!settled(display())) {
          waiting = true;
        } else {
          anchor = undefined;
          anchored = firstFutureHeading(surface, display().now);
          const body = surface.querySelector<HTMLElement>('.todo-pane-body');
          if (anchored && body) {
            // Clear of the fade the pane has at its top once it has scrolled.
            kit.fade.measure(body);
            const top =
              anchored.getBoundingClientRect().top -
              body.getBoundingClientRect().top +
              body.scrollTop -
              (parseFloat(getComputedStyle(body).scrollPaddingTop) || 0);
            body.scrollTop = top;
            scroll.set(destination, body.scrollTop);
          }
        }
      }
      // A handoff's focus: the pane's title, else the card's own (spec §8.7); the heading the
      // pane scrolled to, where it did.
      if (focusTitle && !waiting) {
        focusTitle = false;
        if (anchored) {
          anchored.tabIndex = -1;
          anchored.focus({ preventScroll: true });
        } else {
          (
            surface.querySelector<HTMLElement>('.todo-title-menu, #todo-pane-title[tabindex]') ??
            session.focusTarget()
          ).focus({ preventScroll: true });
        }
      }
      // The rail went while it held focus: to the title menu button (spec §7.2). Back again, it
      // takes the keyboard's focus from that button, which went for it, onto its one Tab stop.
      if (railFocused && !surface.querySelector('.todo-rail')) {
        railFocused = false;
        if (focusLost()) {
          surface.querySelector<HTMLElement>('.todo-title-menu')?.focus({
            preventScroll: true,
            // A divider somebody dragged showed no ring.
            ...(modality.keyboard ? {} : { focusVisible: false }),
          });
        }
      } else if (titleMenuFocused && !surface.querySelector('.todo-title-menu')) {
        titleMenuFocused = false;
        if (modality.keyboard && focusLost()) {
          surface
            .querySelector<HTMLElement>('.todo-rail [tabindex="0"]')
            ?.focus({ preventScroll: true });
        }
      }
    },

    dispose(): void {
      disposed = true;
      clearTimeout(idle);
      clearTimeout(quiet);
      watchHours(false);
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
      motion.dispose();
      paneMotion?.cancel();
      rowDrag.dispose();
      addRows.dispose();
      session.watchers.delete(watch);
      stopModality();
    },
  };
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
