/**
 * The sidebar (spec §6): the glance beside the calendar. A mode control, Today then Lists, as the
 * To-dos view starts with Today top left; a block per list or per section, each with a header
 * that routes into the To-dos view; rows filling the room the sidebar has (`fill.ts`); and a foot
 * that opens the To-dos view. It docks at the inline start; the card decides where it fits and
 * whether it shows, and draws its region before this file arrives.
 *
 * It never moves under a finger (spec §6.6): while a viewer works in it, every block keeps its
 * rows by key, a row that leaves its list leaves a placeholder in its slot, and anything new waits;
 * 5 s after the last press, keyboard focus or popover, the room is shared out again, once. The one
 * exception is a block's peek (backlog item 611): the card behind it is inert, so nothing in the
 * sidebar is under a finger, and a row that leaves the peek leaves its slot with it
 * (`leaveUnderPeek`).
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

import {
  type PressResult,
  deepActive,
  handOnRing,
  inClosedDialog,
  modality,
  ringIn,
} from './checkoff';
import { SIDEBAR_GROWTH, densityOf, densityStyle } from './density';
import { TOUCH_SLOP } from './drag';
import {
  type Fit,
  NO_FIT,
  fillFloors,
  fillWithMore,
  fit as fitRoom,
  room,
  showLoneRows,
  todayFloors,
} from './fill';
import { ICON_CHEVRON, ICON_DOWN, ICON_PLUS } from './icons';
import { intlLocales } from './intl-locales';
import type { TodoHost, TodoSurfaceHandle } from './kit';
import {
  SWITCHER_ITEM,
  type SwitcherItem,
  createRowHold,
  cutCounts,
  pressedInView,
  renderSwitcher,
  revealPressed,
  switcherItems,
  switcherWords,
} from './list-switcher';
import { loadFailure } from './load-failure';
import type { ListModel, Model, RowModel } from './model';
import { createRowMotion, leaving } from './motion';
import { createPeek, leftPeek, peekWords, sectionRoute } from './peek';
import { type RowPeople, assigneesShown, drawsPeople, faces, whoseRow } from './people';
import { addSession, checkoffPress, itemSession } from './popover';
import {
  type GroupProfile,
  avatarOf,
  groupOf,
  groupsOf,
  profileInk,
  sourceOf,
  whichList,
} from './profile-groups';
import { watchSizes } from './rests';
import { inFlight, rowTemplate, whenEnded } from './row';
import { type Landing, createRowDrag, findRow, inRun } from './row-drag';
import type { Session } from './session';
import {
  type BlockStatus,
  type SidebarBlock,
  type SidebarMode,
  floorOf,
  listBlocks,
  listStatus,
  offersToday,
  pickRows,
  profileTotals,
  shownLists,
  todayBlocks,
  todayCount,
} from './sidebar-model';
import { countText, fill, laidOut, relativeDay, shortDue } from './text';
import { WRITES_FROM, atLeast, parseVersion } from './version';
import type { TodoPopoverSession } from '../interaction/popover-model';
import type { FadePins } from '../rendering/edge-fade';

/** How long the sidebar stays held after the last press, keyboard focus or popover (spec §6.6). */
export const HOLD_IDLE_MS = 5_000;
/** How long after its send a check-off made here still holds the sidebar (spec §6.6). */
export const HOLD_SENT_MS = 15_000;
/** The title room below which every row of Lists mode takes two lines (spec §6.4). */
export const TWO_LINE_BELOW = 110;
/** How far past that line the title room must come back before rows take one line again. */
const TWO_LINE_HYSTERESIS = 8;
/** What the sidebar follows the size of without measuring its rows by it: a font arriving, say. */
const FOLLOWED = '.todo-sb-block, .todo-sb-hidden, .todo-sb-choice-count';
/** The gap between a one-line row's title and its due word. */
const DUE_GAP = 8;
/** The gap between a row's title and the source it names (backlog item 821). */
const SOURCE_GAP = 6;
/** The gap a one-line row's faces keep before its due (`.todo-text`'s column gap). */
const FACES_GAP = 8;
/** The sidebar width below which another year's date is written numerically (spec §6.4). */
export const COMPACT_BELOW = 280;
/** How recently a row must have moved for a press on it to be ignored (R3-02). */
const MOVED_GUARD_MS = 500;

/** The patch that shows Lists mode, stored with a choice made from Today. */
const LISTS = { sidebarMode: 'lists' } as const;

/** What the sidebar measures, from its probes and its scroller. */
interface Readings {
  /** The scroller's content height. */
  readonly height: number;
  /** A block's header, with the block's own padding and border. */
  readonly header: number;
  /** The same block with no header, as the List Switcher shows one alone; 0 without a switcher. */
  readonly bare: number;
  /** The same block under a tile's title, as a profile shown alone draws each of its lists. */
  readonly tile: number;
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
  /** The widest overdue word with its day, "Overdue, Wed 2", beside which no title is guaranteed room. */
  readonly dueLong: number;
  /** The sidebar's own width. */
  readonly width: number;
  /** The widest source a row names, its list's label and name (backlog item 821); 0 for none. */
  readonly source: number;
  /** The widest run of faces a one-line row draws before its due (backlog item 817); 0 for none. */
  readonly faces: number;
}

/**
 * What each card's sidebar last measured, and whether its rows took two lines: a sidebar made
 * again for the card starts from them. It is made again on the way back from the To-dos view, and
 * after a reset or a reconnect; starting unmeasured, it drew its blocks unseen for a frame beside
 * a calendar already whole, its pictures and names gone and back (backlog item 547). Kept by the
 * card's host, which outlives the session a disconnect releases; a reading that has gone stale is
 * corrected by the observer's first report.
 */
const lastReadings = new WeakMap<
  TodoHost,
  { readings: Readings; twoLine: boolean; naming: boolean }
>();

/** A place in the sidebar, Today, All or a block, or the mode without the switcher, and how far
 *  down it was left. */
interface Spot {
  readonly place: string;
  /** The mode a viewer had chosen: a reset puts the author's in its place, and starts at the top. */
  readonly chosen?: SidebarMode;
  readonly top: number;
}

/**
 * Where a card's sidebar was left as it closed, so opening it again brings the to-dos back where
 * they were, whoever closed it: ◧, or a mode picked that needed its room. For as long as the page
 * lives, as `lastReadings`.
 */
const lastSpots = new WeakMap<TodoHost, Spot>();

/**
 * An element's size read from the layout at once, as the sidebar's observer would report it: the
 * scroller's content box, which its rows share out and which, without padding or a border, is its
 * client box, a scrollbar left out as the observer leaves it out; any other element's border box.
 * Rounded to whole pixels for the scroller, or scaled with a transformed card: the observer's
 * first report, in the same frame, corrects either.
 *
 * @param element - The sidebar, its scroller or a probe
 * @returns Its inline and block size
 */
function boxOf(element: Element): { inline: number; block: number } {
  if (element.classList.contains('todo-sb-scroll')) {
    return { inline: element.clientWidth, block: element.clientHeight };
  }
  const rect = element.getBoundingClientRect();
  return { inline: rect.width, block: rect.height };
}

/**
 * Whether two fits draw alike.
 *
 * @param a - One fit
 * @param b - The other
 * @returns `true` where every growth is the same
 */
const sameFit = (a: Fit, b: Fit): boolean =>
  a.row === b.row && a.head === b.head && a.gap === b.gap && a.foot === b.foot && a.tail === b.tail;

/** A block as last planned: its rows by key, kept while the sidebar is held. */
interface PlannedBlock {
  readonly key: string;
  readonly slots: readonly string[];
  /** Every row it held when planned, drawn or not: the rows that may take a slot under a peek. */
  readonly holds: readonly string[];
  readonly status?: BlockStatus;
  readonly failureCount: number;
  readonly list?: ListModel;
  /** A profile's block's profile and lists (backlog item 821). */
  readonly profile?: GroupProfile;
  readonly lists?: readonly ListModel[];
  readonly tomorrow?: boolean;
  /** Whether it draws a "+N more" line, held with the plan so the line never comes or goes. */
  readonly more: boolean;
}

/** The status lines that take vertical room in the plan. */
const statusCount = (blocks: readonly SidebarBlock[]) =>
  blocks.reduce((sum, block) => sum + Number(!!block.status) + (block.failures?.length ?? 0), 0);

/**
 * Whether a tile's title says its status, which then takes no row of its own (backlog item 912): All
 * done, or Unavailable. A list still loading, or that failed, says so under its title.
 *
 * @param block - The tile's block
 * @returns Whether it does
 */
const titleSays = (block: { readonly status?: BlockStatus }): boolean =>
  block.status === 'allDone' || block.status === 'unavailable';

/**
 * Whether a Lists-mode block draws a list's rows: its own block, or its profile's.
 *
 * @param block - The block
 * @param listId - The list
 * @returns Whether it does
 */
const holdsList = (
  block: { readonly key: string; readonly lists?: readonly ListModel[] },
  listId: string,
): boolean => block.key === `list:${listId}` || !!block.lists?.some((list) => list.id === listId);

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
  /** What its rows, headers and gaps grow by: held with it (605). */
  readonly fit: Fit;
  /** The reading it was made from, so a fit that changed with the to-dos eases and one a new
      measurement changed does not. */
  readonly measuredBy?: Readings;
}

/** The sidebar's handle, with what the card's Reset and the overlay read. */
export interface SidebarSurface extends TodoSurfaceHandle {
  /** Temporarily shows a picked result in its list, even if it is completed or beyond the fit. */
  reveal(row: RowModel): void;
  /** Restores the list's usual rows when the search highlight ends or is canceled. */
  clearReveal(): void;
  /** The mode it draws. */
  mode(): SidebarMode;
  /** Whether that mode is other than the one the author's `sidebar_mode` would draw now. */
  differs(): boolean;
}

/**
 * Makes the sidebar for a host.
 *
 * @param session - The host's session
 * @param handoff - Opens the To-dos view on a destination, focus to its pane's title (spec §8.7),
 *   or to the part of it named by the section the handoff started from
 * @returns The sidebar
 */
export function createSidebar(
  session: Session,
  handoff: (destination: string, anchor?: string) => void,
): SidebarSurface {
  const { host, kit } = session;
  const { distance, ratio, edge } = kit.swipe;
  const { html, nothing, repeat, styleMap } = kit.lit;
  const { sectionWord, countsOf, todayMeta } = peekWords(session);
  let revealKey: string | undefined;
  let modeArrival: ReturnType<typeof kit.switchSide>;
  let modeMotion: Animation | undefined;
  /** The List Switcher's strip (backlog item 904), which scrolls as the filter's chips do. */
  const strip = kit.strip.make(SWITCHER_ITEM);
  /**
   * The block a search result shows in place of the viewer's choice, until the next choice, and
   * the configuration it ends with.
   */
  let revealed: { readonly key: string; readonly config: string | null } | undefined;
  /** Whether a viewer is moving the row, by hand or by wheel. */
  const rowHold = createRowHold();
  /**
   * Whether an avatar that joins or leaves in this draw, or whose name changes, may bring
   * the pressed one back into view.
   */
  let follows = false;
  /** What the row's widths follow from, as last drawn. */
  let rowWords = '';
  /** The block drawn alone, every to-do in it, or none under All. */
  let alone: SwitcherItem | undefined;
  /**
   * Whether the block shown alone is a profile's: each of its lists then draws a tile of its own,
   * under a title of its own, rather than one queue (backlog item 912).
   */
  const tiled = () => !!alone?.key.startsWith('profile:');
  /** What the row last brought into view, and the scroller last started at the top for. */
  let settledRow:
    { row: Element; key?: string; width: number; count: number; words: string } | undefined;
  /**
   * With the switcher, the place drawn, Today, All or a block, the one the scroller stands at with
   * how far down, and the one before it: a place starts at its top, but a step straight back undoes
   * a step made by accident, where the to-dos were left.
   */
  let place: string | undefined;
  let stands: { place: string; top: number } | undefined;
  let left: typeof stands;
  /** Where the to-dos drawn now stand, for the sidebar's next opening. */
  let spot: Spot | undefined;
  /** Where the sidebar was last left, until its rows are measured and it stands there again. */
  let back = lastSpots.get(host);
  if (back && back.chosen !== session.sidebarMode()) back = undefined;
  // A viewer's mode, else none, which follows the author's: the card holds it, so it outlives this
  // sidebar and follows a new configuration (spec §6.3, §8.6).
  const chosen = (): SidebarMode | undefined => session.sidebarMode();
  let readings: Readings | undefined = lastReadings.get(host)?.readings;
  let twoLine = lastReadings.get(host)?.twoLine ?? false;
  /**
   * Whether the blocks drawn may name their rows' lists, as every one does but a list shown alone
   * and a profile's tiles: only then do the lines count on room for a name (backlog item 912).
   */
  let naming = lastReadings.get(host)?.naming ?? true;
  /**
   * Whether this sidebar has taken a reading of its own. Until then a plan drawn from the card's
   * last reading is provisional, so the first reading always replaces it, held or not: opened with
   * the keyboard on a heading, the focus holds it at once, and the dashboard may have changed size
   * while it was closed.
   */
  let measuredHere = false;
  /** Whether the observer has reported since this sidebar was made. */
  let reported = false;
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
  let pointerDown: { id: number; type: string } | undefined;
  let swipe:
    | {
        x: number;
        y: number;
        /** Where the swipe leads between the two tabs; absent where it steps along the switcher. */
        tabs?: { side: -1 | 1; from: HTMLElement; to: HTMLElement };
      }
    | undefined;
  /**
   * Popovers of the sidebar's open now, each holding it: a to-do's details, an add, a block's peek,
   * and a to-do's details opened from that peek, above it.
   */
  let popovers = 0;
  /** Whether a block's peek is open, under which a row that leaves leaves its slot at once. */
  let peeking = false;
  let idleUntil = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  /** Check-offs pressed here that hold the sidebar, by row key, with when they were first seen sent. */
  const pressed = new Map<string, number | undefined>();
  /**
   * Rows checked in the sidebar itself, which keep their slots until the hold releases (spec
   * §6.7); one checked in a peek leaves its slot as it leaves the peek (`leaveUnderPeek`).
   */
  const checkedHere = new Set<string>();
  /**
   * Rows checked off in the peek open now. One whose check-off is still on its way as the peek
   * closes becomes the sidebar's own then, keeping its slot as one checked here does.
   */
  const checkedInPeek = new Set<string>();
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
  let focusMemo: { key: string; block: string; order: string[]; ring?: HTMLElement } | undefined;
  /** The block whose "+N more" has focus, which hands it to the block's route if it goes. */
  let moreFocus: string | undefined;
  /** The tile whose title, or whose line at the foot, has focus: what is left of it takes it. */
  let tileFocus: { readonly key: string; readonly line: boolean } | undefined;
  /**
   * The choice in the List Switcher that has focus, or whose + or way into its page has, which All
   * takes if it goes.
   */
  let choiceFocus: string | undefined;
  /**
   * The block whose "+N more" a peek opened from, and the count it last showed: the line stays that
   * button while the peek is open and the sidebar held after it, though nothing is left hidden, so
   * the peek keeps its anchor and focus can come back to it (`moreLine`).
   */
  let peekLine: { key: string; count: number } | undefined;
  let dues: string[] = [];
  /** Whom the row with the widest run of faces is for, which Lists mode measures beside its due. */
  let widestFaces: readonly string[] = [];
  /** The overdue words with their days, measured apart from the due words that decide the rows' lines. */
  let duesLong: string[] = [];
  let disposed = false;
  const stopModality = session.trackModality();
  const strings = () => session.strings();
  const root = () => host.root()?.querySelector<HTMLElement>('.todo-sb') ?? null;
  /** The scroller, whose rows leave and arrive in place once a hold ends (backlog item 459). */
  const scroller = () => root()?.querySelector<HTMLElement>('.todo-sb-scroll') ?? null;
  /** The tile whose title stands at the scroller's top, there by itself or kept there. */
  let topTile: HTMLElement | undefined;
  /**
   * Keeps a profile's tiles in step with the scroller: the tile scrolled under its top, whose title
   * stays there, is marked, and only that title takes a ground, so none is drawn where nothing passes
   * under it; and of the lines that name a list with something overdue (`aheadLines`), the one for
   * the nearest tile out of view below shows, none once the scroller's end is in view. Marked here
   * rather than drawn again, since it changes as the viewer scrolls.
   *
   * @param scroll - The scroller
   */
  const syncTiles = (scroll: HTMLElement) => {
    const line = scroll.querySelector<HTMLElement>(':scope > .todo-sb-ahead');
    const lines = scroll.parentElement?.querySelector(':scope > .todo-sb-ahead-lines');
    const end = scroll.scrollTop + scroll.clientHeight;
    const edge = end - (line?.offsetHeight ?? 0);
    const more = scroll.scrollHeight - end > 1;
    let ahead: string | undefined;
    let under: HTMLElement | undefined;
    for (const tile of scroll.querySelectorAll<HTMLElement>(':scope > [data-tile]')) {
      const top = tile.offsetTop - scroll.scrollTop;
      tile.toggleAttribute('data-pinned', top < 0 && top + tile.offsetHeight > 0);
      if (scroll.scrollTop > 0 && top <= 0 && top + tile.offsetHeight > 0) under = tile;
      if (line && more && ahead === undefined && tile.offsetTop > edge) {
        const key = tile.dataset.blockKey!;
        if (lines?.querySelector(`[data-ahead="${CSS.escape(key)}"]`)) ahead = key;
      }
    }
    let left: string | undefined;
    for (const button of lines?.querySelectorAll<HTMLElement>('[data-ahead]') ?? []) {
      const shown = button.dataset.ahead === ahead;
      if (!shown && deepActive() === button) left = button.dataset.ahead;
      button.toggleAttribute('data-shown', shown);
    }
    const frame = scroll.parentElement;
    const moved = under !== topTile || frame?.hasAttribute('data-ahead') !== (ahead !== undefined);
    topTile = under;
    frame?.toggleAttribute('data-ahead', ahead !== undefined);
    // The title at the top and the line at the foot never fade, so the fades keep clear of them.
    if (moved) kit.fade.measure(scroll);
    // A line gone from under the keyboard, its list in view or another nearer, hands its focus on.
    if (left !== undefined) handOn(scroll, left);
  };
  /**
   * Hands focus to a tile's title, where what follows is that list.
   *
   * @param scroll - The scroller
   * @param key - The tile's key
   * @returns The tile
   */
  const focusTile = (scroll: HTMLElement, key: string): HTMLElement | null => {
    const tile = scroll.querySelector<HTMLElement>(
      `:scope > [data-block-key="${CSS.escape(key)}"]`,
    );
    const title = tile?.querySelector<HTMLElement>('.todo-sb-tile');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
    return tile;
  };
  /**
   * Hands on the focus a tile's line or title had when it went: to that list's title where it is in
   * view and clear of the line shown now, else to that line, else to the choice shown, brought into
   * its row's view, so it never lands out of sight.
   *
   * @param scroll - The scroller
   * @param key - The tile's key
   */
  const handOn = (scroll: HTMLElement, key: string) => {
    const tile = scroll.querySelector<HTMLElement>(
      `:scope > [data-block-key="${CSS.escape(key)}"]`,
    );
    const title = tile?.querySelector<HTMLElement>('.todo-sb-tile');
    const line = root()?.querySelector<HTMLElement>('.todo-sb-ahead-lines > [data-shown]');
    const top = (tile?.offsetTop ?? 0) - scroll.scrollTop;
    if (
      tile &&
      title &&
      top + tile.offsetHeight > title.offsetHeight &&
      (line
        ? top + title.offsetHeight <= scroll.clientHeight - line.parentElement!.offsetHeight
        : top + title.offsetHeight / 2 < scroll.clientHeight)
    ) {
      focusTile(scroll, key);
      return;
    }
    const choice = root()?.querySelector<HTMLElement>(`.${SWITCHER_ITEM}[aria-pressed="true"]`);
    (line ?? choice ?? session.focusTarget()).focus({ preventScroll: true });
    const row = choice?.closest<HTMLElement>('.todo-sb-switcher');
    if (!line && row) {
      revealPressed(row);
      rowHold.placed(row);
    }
  };
  const followScroll = () => {
    const scroll = scroller();
    if (!scroll) return;
    // Without tiles nothing stays over the rows, so a scroll reads nothing of the layout.
    if (scroll.hasAttribute('data-tiles') || scroll.parentElement?.hasAttribute('data-ahead')) {
      syncTiles(scroll);
    }
    if (stands && stands.place === place) stands.top = scroll.scrollTop;
    if (!back && spot) spot = { ...spot, top: scroll.scrollTop };
  };
  /**
   * Puts the to-dos back where the sidebar was closed on them. Until it has measured itself it may
   * draw too few of them to reach that far, so the draw after the first reading does it again.
   */
  const comeBack = () => {
    if (!back) return;
    const scroll = scroller();
    if (back.place !== spot?.place || revealKey !== undefined) back = undefined;
    else if (scroll) {
      scroll.scrollTop = back.top;
      if (!measuredHere) return;
      back = undefined;
      followScroll();
    }
  };
  /**
   * What stays in place over the scroller: a profile's tile's title at its top, and at its foot the
   * line that names a list further down, which says itself that more waits.
   *
   * @param scroll - The scroller
   * @returns What its fade leaves alone
   */
  const pins = (scroll: HTMLElement): FadePins => {
    // To the fraction, as laid out: rounded, the fade would start off the edge of what stays.
    const height = (selector: string, within: HTMLElement = scroll) => {
      const box = within.querySelector(selector);
      return (box && parseFloat(getComputedStyle(box).blockSize)) || 0;
    };
    const ahead = scroll.parentElement?.hasAttribute('data-ahead');
    return {
      top: topTile?.isConnected ? height(':scope > .todo-sb-tile', topTile) : 0,
      clearTop: height(':scope > [data-tile] > .todo-sb-tile'),
      bottom: ahead ? height(':scope > .todo-sb-ahead') : 0,
      footSays: ahead,
    };
  };
  /**
   * Keeps the List Switcher's row in step: its pressed avatar in view once it changes or the row's
   * width does, and as another joins or leaves or a name changes, where it was in view and
   * nobody moves the row; its fades with it, and the to-dos where the place shown was left.
   *
   * @param surface - The sidebar
   */
  const settle = (surface: HTMLElement) => {
    const row = surface.querySelector<HTMLElement>('.todo-sb-switcher');
    if (row) {
      const now = {
        row,
        key: alone?.key,
        width: row.clientWidth,
        count: row.childElementCount,
        words: rowWords,
      };
      const was = settledRow;
      // Never from under the keyboard: a second press on an avatar shows All, and focus stays there.
      const at = modality.keyboard ? deepActive() : null;
      const kept = row.contains(at) && at?.getAttribute('aria-pressed') !== 'true';
      const reveals =
        was?.row !== row ||
        (was.count !== now.count
          ? follows
          : was.key !== now.key || was.width !== now.width || (was.words !== now.words && follows));
      if (reveals && !kept) {
        revealPressed(row);
        rowHold.placed(row);
      }
      settledRow = now;
      cutCounts(row);
    }
    if (place === undefined || stands?.place === place) return;
    const top = left?.place === place ? left.top : 0;
    left = stands;
    stands = { place, top };
    const scroll = scroller();
    if (scroll && left && revealKey === undefined) scroll.scrollTop = top;
  };
  const motion = createRowMotion(() => host.inert());

  // Lists mode's rows drag (backlog item 551): each list's block is somewhere to drop a row.
  const rowDrag = createRowDrag(session, {
    root,
    scroller: '.todo-sb-scroll',
    targets: '.todo-sb-block[data-block-key^="list:"], .todo-sb-block[data-block-key^="profile:"]',
    profileLists: (id) => groupsOf(session).grouped.get(id) ?? [],
    openDetails: (row, anchor, moveTo) =>
      openPopover(
        itemSession(session, row.listId, row.key, () => host.requestUpdate(), moveTo),
        anchor,
      ),
    moved: (lifted) => {
      if (lifted) clearSwipe();
      touch(true);
    },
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

  /**
   * The List Switcher's choices, and the block shown alone: the viewer's, while the row offers it,
   * or a search result's; none under All, while the card is edited, or without a row.
   *
   * @param mode - The mode
   * @param lists - The shown lists
   * @returns The choices, none where no row is drawn, and the one shown
   */
  const switcherOf = (mode: SidebarMode, lists: readonly ListModel[]) => {
    // First, so one that draws no row ends it too, and it is gone should this one come back.
    if (revealed && revealed.config !== host.configKey()) revealed = undefined;
    if (mode !== 'lists' || !session.todos().sidebar_list_switcher) return { items: [] };
    const groups = groupsOf(session);
    const items = switcherItems(
      session,
      listBlocks(lists, (listId) => groupOf(groups, listId)),
    );
    if (items.length < 2) return { items: [] };
    const wanted = host.inert() ? undefined : (revealed?.key ?? session.sidebarList());
    return { items, shown: items.find((item) => item.key === wanted) };
  };

  /** Whether Lists mode draws the switcher's row, whichever mode is drawn: a swipe then steps along it. */
  const switched = () =>
    switcherOf('lists', shownLists(session.filtered(), new Set(session.screened()))).items.length >
    0;

  //---------------------------------------------------------------------------
  // THE HOLD (spec §6.6)
  //---------------------------------------------------------------------------

  let keepSlotsUntil = 0;
  let deferredCount = false;
  let savedAdd: { anchor: Element; block: string } | undefined;
  let countFrame: number | undefined;

  /** Let the click following a release establish its own hold before retrying the fit. */
  function retryCount(): void {
    if (disposed || !deferredCount || countFrame !== undefined) return;
    countFrame = requestAnimationFrame(() => {
      countFrame = undefined;
      if (deferredCount) host.requestUpdate();
    });
  }

  /** The two windows can end separately when a plain interaction follows a protected one. */
  function scheduleIdle(): void {
    clearTimeout(idle);
    const next = keepSlotsUntil || idleUntil;
    if (!next) return;
    idle = setTimeout(() => {
      idle = undefined;
      const now = Date.now();
      if (keepSlotsUntil <= now) keepSlotsUntil = 0;
      if (idleUntil <= now) {
        idleUntil = 0;
        savedAdd = undefined;
      }
      scheduleIdle();
      host.requestUpdate();
    }, next - Date.now());
  }

  /** Starts the quiet window, optionally protecting the slots of an interaction. */
  function touch(preserveSlots = false): void {
    if (disposed) return;
    idleUntil = Date.now() + HOLD_IDLE_MS;
    if (preserveSlots) keepSlotsUntil = idleUntil;
    scheduleIdle();
  }

  /** Lets go at once: a mode switched, the filter changed what it shows. */
  const release = () => {
    plan = undefined;
    idleUntil = 0;
    keepSlotsUntil = 0;
    clearTimeout(idle);
    idle = undefined;
    deferredCount = false;
    savedAdd = undefined;
    pressed.clear();
    checkedHere.clear();
    checkedInPeek.clear();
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
      touch(true);
    }
    return pressed.size > 0;
  };

  /**
   * Whether the sidebar is held now: a press, keyboard focus or a popover of its own, a check-off
   * on its way, or a quiet window that still applies to this change.
   *
   * @param model - The model
   * @param countChanged - Whether a block gained or lost rows
   * @param addGrew - Whether the destination of a saved Add gained a row
   * @param recovered - Whether a list it says could not be loaded has loaded since
   * @returns Whether it is
   */
  const held = (model: Model, countChanged: boolean, addGrew: boolean, recovered: boolean) => {
    if (pending(model) || pointerDown !== undefined || popovers > 0 || rowDrag.busy()) return true;
    // Focus on a Retry waits for just that: held, it would stay on a button with nothing left to do,
    // under words that are no longer true.
    if (recovered && deepActive()?.matches('.fetch-error-retry')) return false;
    // The Add form returns focus to its button, which keeps its place in the block. Do not let
    // that focus or the quiet window keep a newly saved item out of both the block and its peek.
    // Nor does an avatar in the List Switcher hold them: it is no row, and the list it has just
    // shown may still be loading.
    const working = keyboardInside() && !deepActive()!.classList.contains(SWITCHER_ITEM);
    if (working && !(addGrew && deepActive() === savedAdd?.anchor)) return true;
    const now = Date.now();
    if (!countChanged) return now < idleUntil;
    if (now >= keepSlotsUntil) return false;
    return (
      !addGrew || !!plan?.blocks.some((block) => block.slots.some((key) => checkedHere.has(key)))
    );
  };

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
        if (!holdsList(block, listId)) return block;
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
    const model = rowDrag.project(session.filtered());
    const fresh = freshBlocks(model, 'lists', shownLists(model, new Set(session.screened())));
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
        if (holdsList(block, landing.row.listId) && block.slots.includes(landing.row.key)) {
          const slots = block.slots.filter((key) => key !== landing.row.key);
          const next = block.more && order.find((key) => !slots.includes(key));
          if (next) slots.push(next);
          saved.source = { key: block.key, size: block.slots.length };
          return { ...block, slots, status: slots.length || block.more ? block.status : 'allDone' };
        }
        if (holdsList(block, landing.target) && order.includes(landing.key)) {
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

  /**
   * A block's peek is open (backlog item 611). The card behind it is inert, so nothing in the
   * sidebar is under a finger, and a row that leaves the peek leaves its slot at the same time
   * rather than once the hold lets go (`leftPeek`). The first of its block's rows as they are now
   * that the block held when planned and draws no slot for takes the slot; nothing new comes in,
   * and a row checked off in the sidebar itself keeps its slot (spec §6.7). What this takes out
   * stays out until the plan is made again.
   *
   * @param held - The plan held
   * @param model - The model the draw uses
   * @param fresh - The blocks as they are now
   * @returns The plan, every row that left out of its slot
   */
  const leaveUnderPeek = (held: Plan, model: Model, fresh: readonly SidebarBlock[]): Plan => {
    // A slot a drop here moved a row into names its stand-in, which draws the copy once the copy
    // has landed (backlog item 606).
    const drawnAs = (key: string) => rowDrag.landed(key, model);
    const leaves = (key: string) => {
      const row = findRow(model, drawnAs(key));
      return leftPeek(row) && !(row && checkedHere.has(row.key));
    };
    let changed = false;
    const blocks = held.blocks.map((block) => {
      if (!block.slots.some(leaves)) return block;
      changed = true;
      const slots = block.slots.filter((key) => !leaves(key));
      // Read from the slots as they are, so a row a drop moved into them, or brought up from
      // under "+N more", is never drawn twice.
      const drawn = new Set([...slots, ...slots.map(drawnAs)]);
      const holds = new Set(block.holds);
      const now = fresh.find((each) => each.key === block.key);
      const candidates = (now?.rows ?? []).filter(
        (row) => holds.has(row.key) && !drawn.has(row.key) && !leaves(row.key),
      );
      // A profile's block brings up a row of a list left under its floor first, so every one of its
      // lists stays in view (backlog item 821); a list's block, its next row.
      const floor = block.lists ? session.todos().sidebar_min_rows : 0;
      const kept = new Map<string, number>();
      for (const key of slots) {
        const row = findRow(model, drawnAs(key));
        if (row) kept.set(row.listId, (kept.get(row.listId) ?? 0) + 1);
      }
      while (slots.length < block.slots.length && candidates.length) {
        const short = candidates.findIndex((row) => (kept.get(row.listId) ?? 0) < floor);
        const [row] = candidates.splice(short < 0 ? 0 : short, 1);
        slots.push(row.key);
        kept.set(row.listId, (kept.get(row.listId) ?? 0) + 1);
      }
      // Emptied, it says so as a block planned empty does, and as a drop's (`land`): All done, or
      // Nothing due today.
      const empty = now?.status ?? (block.key === 'today' ? 'nothingToday' : 'allDone');
      return { ...block, slots, status: slots.length || block.more ? block.status : empty };
    });
    return changed ? { ...held, blocks } : held;
  };

  //---------------------------------------------------------------------------
  // THE PLAN (spec §6.6)
  //---------------------------------------------------------------------------

  /**
   * How many item rows each block draws: at each block's floor until the sidebar is measured,
   * then the fill (backlog item 559). Lists mode's lists each keep their minimum and the longer
   * ones share the rest. Today mode keeps every row due today, never cut for height, and a floor
   * of Overdue and Coming Up (`fill.ts` › `todayFloors`, backlog item 595), which share the rest;
   * only where those floors do not fit does the sidebar scroll. Every block cut short says
   * "+N more". A block a "+1 more" would cut by one row draws that row in its place where it fits,
   * never taking a row from a block at its floor (backlog item 625).
   *
   * @param blocks - The blocks
   * @param mode - The mode
   * @returns Each block's rows
   */
  const share = (blocks: readonly SidebarBlock[], mode: SidebarMode): number[] => {
    const minimum = session.todos().sidebar_min_rows;
    const counts = blocks.map((block) => block.rows.length);
    const floors =
      mode === 'today'
        ? todayFloors(
            blocks.map((block) => block.key),
            counts,
            minimum,
          )
        : blocks.map((block) => floorOf(block, minimum));
    // Shown alone by the List Switcher, a block draws every row, and the sidebar scrolls.
    if (alone && mode === 'lists') return counts;
    if (!readings) return floors;
    const measured = readings;
    const rowPx = mode === 'today' || twoLine ? measured.row2 : measured.row;
    const statuses = statusCount(blocks);
    const fit = (taken: number): number[] => {
      const space = room(
        measured.height - taken,
        blocks.map(() => measured.header),
        statuses,
        rowPx,
        measured.status,
      );
      return [...fillFloors(counts, floors, space.rows, space.over).rows];
    };
    // Every block cut short draws "+N more" under its rows, which the room has to hold too.
    const rows = fillWithMore(counts, fit, measured.more);
    const drawn = rows.reduce((sum, count) => sum + count, 0);
    const cut = rows.filter((count, block) => count < counts[block]).length;
    const spare =
      measured.height -
      blocks.length * measured.header -
      statuses * measured.status -
      drawn * rowPx -
      cut * measured.more;
    return showLoneRows(counts, rows, spare, rowPx, measured.more, floors);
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
   * @returns The fit
   */
  const fitOf = (blocks: readonly SidebarBlock[], counts: readonly number[], one: boolean): Fit => {
    if (!readings || !measuredHere || blocks.length === 0) return NO_FIT;
    const todos = session.todos();
    const growth = SIDEBAR_GROWTH[densityOf(todos)];
    const rowPx = one ? readings.row : readings.row2;
    const rows = counts.reduce((sum, count) => sum + count, 0);
    const used =
      blocks.length *
        (tiled() ? readings.tile || readings.bare : alone ? readings.bare : readings.header) +
      rows * rowPx +
      (statusCount(blocks) - (tiled() ? blocks.filter(titleSays).length : 0)) * readings.status +
      counts.filter((count, at) => count < blocks[at].rows.length).length * readings.more +
      // The line that ends a block shown alone.
      (alone && host.setup().reachable ? readings.more : 0);
    return fitRoom(readings.height, used, blocks.length, rows, {
      row: todos.sidebar_row_height ? 0 : one ? growth.row : growth.row2,
      head: alone ? 0 : growth.head,
      gap: growth.gap,
      foot: growth.foot,
    });
  };

  /** A mode's blocks as they are now, each with every row it holds, before any plan. */
  const freshBlocks = (model: Model, mode: SidebarMode, lists: readonly ListModel[]) => {
    if (mode === 'today') return todayBlocks(lists, model.now);
    const groups = groupsOf(session);
    // A reorder made here and still on its way draws as it will be (`row-drag.ts`); a profile's
    // lists group into one block (backlog item 821), but for the profile shown alone, each of whose
    // lists has one of its own (backlog item 912).
    const apart = new Set(tiled() ? alone!.lists.map((list) => list.id) : []);
    return listBlocks(
      lists,
      (listId) => (apart.has(listId) ? undefined : groupOf(groups, listId)),
      (list, rows) => rowDrag.drawnOrder(list, rows),
    ).map((block) => {
      const members = block.lists ?? (block.list ? [block.list] : []);
      const row = revealKey
        ? members.flatMap((list) => list.rows).find((item) => item.key === revealKey && item.done)
        : undefined;
      const rows = block.rows;
      return row
        ? {
            ...block,
            rows: [...rows, row],
            status: block.status === 'allDone' ? undefined : block.status,
          }
        : { ...block, rows };
    });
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
  const blocksToDraw = (model: Model, mode: SidebarMode, lists: readonly ListModel[]) => {
    const fresh = freshBlocks(model, mode, lists);
    // A row checked here that is gone, or open again with no check-off of its own still live
    // (taken back, or reopened elsewhere), is no longer one the sidebar checked: completed later,
    // it leaves under a peek as any other row does (backlog item 611). One reopened here, its
    // reopen held, refused or taken back, is still the sidebar's, and keeps drawing in its slot.
    for (const key of checkedHere) {
      const row = findRow(model, key);
      if (!row || (!row.done && !row.intent)) checkedHere.delete(key);
    }
    // The profiles whose lists group, which a change in what the viewer may see moves (821).
    const grouped = [...groupsOf(session).grouped.keys()].join('\n');
    // And whether they are drawn apart: the same lists may be all there is under All.
    const shown = `${lists.map((list) => list.id).join('\n')}\u0000${grouped}\u0000${tiled()}`;
    if (plan && (plan.mode !== mode || plan.shown !== shown)) release();
    const previous = plan;
    const countChanged =
      !!previous &&
      (fresh.length !== previous.blocks.length ||
        fresh.some(
          (block, at) =>
            block.key !== previous.blocks[at].key ||
            block.rows.length !== previous.blocks[at].holds.length ||
            (block.failures?.length ?? 0) !== previous.blocks[at].failureCount,
        ));
    const addGrew =
      !!savedAdd &&
      fresh.some(
        (block, at) =>
          block.key === savedAdd?.block &&
          block.rows.length > (previous?.blocks[at]?.holds.length ?? 0),
      );
    const recovered = !!previous?.blocks.some(
      (block) =>
        block.status === 'failed' &&
        fresh.find((each) => each.key === block.key)?.status !== 'failed',
    );
    if (!plan || plan.provisional || !held(model, countChanged, addGrew, recovered)) {
      deferredCount = false;
      if (addGrew) savedAdd = undefined;
      const counts = share(fresh, mode);
      const one = mode === 'lists' && !twoLine;
      const next = fitOf(fresh, counts, one);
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
        blocks: fresh.map((block, at) => {
          // A profile's block keeps every one of its lists in view (backlog item 821).
          const slots = (
            block.lists
              ? pickRows(block.rows, session.todos().sidebar_min_rows, counts[at])
              : block.rows.slice(0, counts[at])
          ).map((row) => row.key);
          if (
            revealKey &&
            !slots.includes(revealKey) &&
            block.rows.some((row) => row.key === revealKey)
          ) {
            if (slots.length) slots.pop();
            slots.push(revealKey);
          }
          return {
            key: block.key,
            slots,
            holds: block.rows.map((row) => row.key),
            status: block.status,
            failureCount: block.failures?.length ?? 0,
            list: block.list,
            profile: block.profile,
            lists: block.lists,
            tomorrow: block.tomorrow,
            more: slots.length < block.rows.length,
          };
        }),
      };
    } else {
      deferredCount = countChanged;
      for (const listId of resorts) plan = resort(plan, model, listId);
      if (peeking) plan = leaveUnderPeek(plan, model, fresh);
    }
    resorts.clear();
    return plan.blocks.map((planned) => {
      const now = fresh.find((block) => block.key === planned.key);
      // A row checked here keeps its slot; one completed elsewhere leaves it, as a deleted one
      // does (spec §6.6). A row with a check-off still live draws, held, on its way, or ended
      // without a confirmation, so it says how it ended, as a peek's row does (`leftPeek`). A
      // stand-in's slot draws the copy once its list shows it (backlog item 606).
      const slots = planned.slots.map((key) => {
        const row = findRow(model, rowDrag.landed(key, model));
        return row && (!row.done || row.key === revealKey || checkedHere.has(row.key) || row.intent)
          ? row
          : key;
      });
      const drawn = new Set(slots.map((slot) => (typeof slot === 'string' ? slot : slot.key)));
      return {
        key: planned.key,
        // Counts change at once (spec §3.6); the rows wait.
        count: now?.count ?? 0,
        total: now?.rows.length ?? 0,
        list: now?.list ?? planned.list,
        profile: now?.profile ?? planned.profile,
        lists: now?.lists ?? planned.lists,
        partial: now?.partial ?? false,
        status:
          planned.status === 'nothingToday' && now?.failures?.length ? undefined : planned.status,
        failures: now?.failures,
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
   * @param inSidebar - Whether it was pressed in the sidebar itself, where it keeps its slot, or in
   *   a peek, where it leaves its slot as it leaves the peek (`leaveUnderPeek`)
   */
  const press = (ev: MouseEvent, row: RowModel, inSidebar = true) => {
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
      session.consumer.checkoffs?.press(checkoffPress(session, row, box)) ?? 'ignored';
    if (result === 'held') {
      pressed.set(row.key, undefined);
      // Pressed in a peek, it is the peek's check-off from now on, whatever the sidebar did before,
      // and the other way round.
      if (inSidebar) {
        checkedHere.add(row.key);
        checkedInPeek.delete(row.key);
      } else {
        checkedInPeek.add(row.key);
        checkedHere.delete(row.key);
      }
    }
    if (result !== 'held' && result !== 'canceled') box.checked = row.done;
    touch(true);
    host.requestUpdate();
  };

  /**
   * Opens a popover of the sidebar's, which holds it while open.
   *
   * @param inner - The session
   * @param anchor - What opened it
   */
  const openPopover = (inner: TodoPopoverSession, anchor: Element) => {
    if (host.inert()) {
      inner.dispose();
      return;
    }
    popovers += 1;
    let ended = false;
    const endHold = () => {
      if (ended) return;
      ended = true;
      popovers -= 1;
      touch();
      host.requestUpdate();
    };
    host.openPopover(whenEnded(inner, endHold), anchor);
    return endHold;
  };

  /**
   * A saved Add releases its own hold before the closing animation. Given several lists, a
   * profile's header's, it asks which of them (backlog item 821).
   */
  const openAdd = (lists: string | readonly string[], anchor: Element) => {
    savedAdd = undefined;
    const choices = typeof lists === 'string' ? [lists] : lists;
    const inner = addSession(session, whichList(choices), (add) => {
      const model = session.model();
      const block = freshBlocks(
        model,
        'lists',
        shownLists(model, new Set(session.screened())),
      ).find((each) => holdsList(each, add.listId))?.key;
      savedAdd = { anchor, block: block ?? `list:${add.listId}` };
      endHold?.();
    });
    const endHold = openPopover(inner, anchor);
  };

  /**
   * Opens a block's peek beside its "+N more" (backlog item 559; `peek.ts`), every to-do the block
   * held as it opened. It holds the sidebar while it is open, and a row that leaves the peek leaves
   * its sidebar slot with it (`leaveUnderPeek`, backlog item 611); a check-off made in it that is
   * still on its way as it closes becomes the sidebar's own. Its "+N more" stays drawn, though
   * nothing is left hidden (`moreLine`).
   *
   * @param key - The block's key
   * @param anchor - Its "+N more"
   * @param count - What it says is hidden
   */
  const openPeek = (key: string, anchor: HTMLElement, count: number) => {
    if (host.inert()) return;
    // The rows the people filter shows (backlog item 823); the mode is judged over every row.
    const model = session.filtered();
    const block = freshBlocks(
      model,
      modeOf(session.model()),
      shownLists(model, new Set(session.screened())),
    ).find((each) => each.key === key);
    if (!block) return;
    const peek = createPeek(session, {
      key,
      keys: block.rows.map((row) => row.key),
      list: block.list,
      ...(block.profile && {
        profile: {
          id: block.profile.id,
          name: block.profile.name,
          lists: (block.lists ?? []).map((list) => list.id),
        },
      }),
      ...(sourceFor(model, block) && {
        source: sourceFor(model, block),
        ownerInSource: !block.profile && groupsOf(session).meets,
      }),
      tomorrow: block.tomorrow,
      press: (ev, row) => press(ev, row, false),
      moving: (opener, ev) => motion.moving(opener, ev),
      openDetails: (inner, opener) => openPopover(inner, opener),
      ...(host.setup().reachable && { route }),
      closed: () => {
        popovers -= 1;
        peeking = false;
        // Closed within its cancel window, which closing does not end (spec §13.1), a check-off
        // made in it goes on, and the viewer may be working in the sidebar again by the time it
        // lands: its row is the sidebar's from now, keeping its slot, checked, until the hold lets
        // go (spec §6.6, §6.7). One already saved has left with the peek.
        const now = session.model();
        for (const each of checkedInPeek) {
          const row = findRow(now, each);
          if (row && inFlight(row)) checkedHere.add(each);
        }
        checkedInPeek.clear();
        touch(true);
        host.requestUpdate();
      },
    });
    popovers += 1;
    peeking = true;
    peekLine = { key, count };
    host.openPeek(peek, anchor);
  };

  /**
   * Switches the mode, remembered on the device; the sidebar is shared out again at once.
   *
   * @param next - The mode
   * @param button - The visible switcher button, absent on a search reveal
   */
  const chooseMode = (next: SidebarMode, button?: HTMLElement) => {
    if (!button) {
      modeArrival = undefined;
      modeMotion?.cancel();
    }
    if (host.inert() || next === (chosen() ?? host.setup().sidebarMode)) return;
    if (button) {
      modeArrival = kit.switchSide(
        button.parentElement?.querySelector('[aria-pressed="true"]') ?? null,
        button,
      );
    }
    if (next !== 'lists') revealKey = undefined;
    // A search's result is found, not chosen: held for the card's life, never remembered.
    if (button) host.store({ sidebarMode: next });
    else host.holdSidebarMode(next);
    // Row changes within a mode never play on top of a switch between modes.
    motion.skip();
    release();
    host.requestUpdate();
  };

  /**
   * Shows a block alone, or every block, remembered on the device, its rows arriving from the side
   * it lies on.
   *
   * @param next - The block's key, or undefined for All
   * @param side - The side it lies on
   */
  const showList = (next: string | undefined, side: ReturnType<typeof kit.switchSide>) => {
    if (host.inert()) return;
    modeMotion?.cancel();
    modeArrival = side;
    revealed = undefined;
    revealKey = undefined;
    // Lists too, unless it is the mode already: it may be drawn only while Today has nothing to
    // show, and a list chosen then stays once Today is back.
    const wanted = chosen() ?? host.setup().sidebarMode;
    host.store({ sidebarList: next, ...(wanted !== 'lists' && LISTS) });
    motion.skip();
    release();
    host.requestUpdate();
  };

  /** What a press in the List Switcher shows: a block, or All for the one already shown. */
  const chooseList = (next: string | undefined, button: HTMLElement) => {
    if (next === alone?.key) return;
    const row = button.parentElement!;
    showList(
      next,
      kit.switchSide(
        row.querySelector('[aria-pressed="true"]'),
        next === undefined ? row.firstElementChild! : button,
      ),
    );
  };

  /**
   * With the List Switcher, a swipe moves one step along a single line: Today, where it is offered,
   * All, then each block, in the order they read, stopping at either end. From Today it reaches
   * All, the next step, whatever was last shown alone, so the way back is always the way it came.
   *
   * @param dx - How far the finger moved, to the right
   */
  const stepAlong = (dx: number) => {
    const surface = root();
    const model = session.model();
    const { items, shown } = switcherOf(
      'lists',
      shownLists(session.filtered(), new Set(session.screened())),
    );
    if (!surface || !items.length) return;
    const keys = [undefined, ...items.map((item) => item.key)];
    const today = modeOf(model) === 'today';
    const rtl = getComputedStyle(surface).direction === 'rtl';
    const toward = dx < 0 !== rtl ? 1 : -1;
    const at = (today ? -1 : keys.indexOf(shown?.key)) + toward;
    if (at === -1) {
      const tab = surface.querySelector<HTMLElement>('.todo-sb-segment[data-mode="today"]');
      if (tab) chooseMode('today', tab);
    } else if (at >= 0 && at < keys.length) {
      showList(keys[at], rtl === toward > 0 ? -1 : 1);
      // A press says what it pressed; a swipe has no button to say it.
      const item = at > 0 ? items[at - 1] : undefined;
      const count = item && countText(strings().todoCount, host.language(), item.count);
      session.announce(item ? `${item.name}, ${count}` : strings().all);
    }
  };

  function clearSwipe(): void {
    if (!swipe) return;
    swipe = undefined;
    document.removeEventListener('pointerdown', secondContact, true);
    document.removeEventListener('pointermove', trackSwipe, true);
  }

  function secondContact(ev: PointerEvent): void {
    if (ev.pointerId !== pointerDown?.id && ev.pointerType === 'touch') clearSwipe();
  }

  function trackSwipe(ev: PointerEvent): void {
    if (!swipe || ev.pointerId !== pointerDown?.id) return;
    const x = ev.clientX - swipe.x;
    const y = ev.clientY - swipe.y;
    // A scroll or a move toward the already selected tab cannot turn into a swipe mid-gesture.
    const across = swipe.tabs ? -swipe.tabs.side * x : Math.abs(x);
    if (Math.hypot(x, y) > TOUCH_SLOP && across < ratio * Math.abs(y)) {
      clearSwipe();
    }
  }

  function stopPointer(ev?: PointerEvent): void {
    if (pointerDown === undefined || (ev && ev.pointerId !== pointerDown.id)) return;
    const gesture = swipe;
    clearSwipe();
    pointerDown = undefined;
    document.removeEventListener('pointerup', stopPointer, true);
    document.removeEventListener('pointercancel', stopPointer, true);
    const canceled = ev?.type === 'pointercancel';
    touch(canceled);
    // Native scrolling cancels pointer tracking before the gesture has finished.
    if (!canceled) retryCount();
    if (ev?.type === 'pointerup' && gesture && !host.inert() && !rowDrag.busy()) {
      const { x, y, tabs } = gesture;
      const dx = ev.clientX - x;
      const across = tabs ? -tabs.side * dx : Math.abs(dx);
      if (across < distance || across < ratio * Math.abs(ev.clientY - y)) return;
      if (!tabs) {
        rowDrag.swallowClick();
        stepAlong(dx);
      } else if (tabs.from.getAttribute('aria-pressed') === 'true' && root()?.contains(tabs.to)) {
        rowDrag.swallowClick();
        chooseMode(tabs.to.dataset.mode === 'today' ? 'today' : 'lists', tabs.to);
      }
    }
  }

  function follow(ev: PointerEvent, tabs?: NonNullable<typeof swipe>['tabs']): void {
    swipe = { x: ev.clientX, y: ev.clientY, ...(tabs && { tabs }) };
    document.addEventListener('pointerdown', secondContact, true);
    document.addEventListener('pointermove', trackSwipe, true);
  }

  function startPointer(ev: PointerEvent): void {
    ev.stopPropagation();
    rowDrag.clearNotice();
    if (pointerDown) {
      // A new primary press of the same kind recovers a release lost outside this document.
      if (!ev.isPrimary || ev.button !== 0 || ev.pointerType !== pointerDown.type) return;
      stopPointer();
    }
    pointerDown = { id: ev.pointerId, type: ev.pointerType };
    document.addEventListener('pointerup', stopPointer, true);
    document.addEventListener('pointercancel', stopPointer, true);

    if (
      (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') ||
      !ev.isPrimary ||
      ev.button !== 0 ||
      host.inert() ||
      rowDrag.busy() ||
      ev.clientX < edge ||
      ev.clientX > window.innerWidth - edge
    ) {
      return;
    }
    if (switched()) {
      follow(ev);
      return;
    }
    const surface = root();
    const from = surface?.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]');
    const to = surface?.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="false"]');
    if (!from || !to) return;
    const side = kit.switchSide(from, to);
    if (side) follow(ev, { side, from, to });
  }

  /**
   * The ink class a Today-mode section's word and chevron share: Overdue's own, Today's a
   * heading ink of the primary color (`.todo-list-heading` with no list color), Coming Up none.
   *
   * @param key - The section
   * @returns The class, with its leading space, or none
   */
  const sectionInk = (key: string) =>
    key === 'overdue' ? ' todo-sb-section-overdue' : key === 'today' ? ' todo-list-heading' : '';

  /**
   * A route into the To-dos view (spec §8.7).
   *
   * @param destination - Where it opens
   * @param anchor - The section it started from, where the destination holds several
   */
  const route = (destination: string, anchor?: string) => {
    if (!host.inert()) handoff(destination, anchor);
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
   * @param color - Its list's or its profile's color, passed on as the ring; none for a section
   * @returns The line
   */
  const moreLine = (more: number, title: string, key: string, color?: string) => {
    const anchor = peekLine?.key === key ? peekLine : undefined;
    if (anchor && more > 0) anchor.count = more;
    const count = more > 0 ? more : (anchor?.count ?? 0);
    if (count <= 0) return html`<div class="todo-sb-more" aria-hidden="true"></div>`;
    const language = host.language();
    const pattern = session.t().moreEvents;
    const text = session.inDirection(
      language === 'he'
        ? fill(pattern.replace('+{count}', '{count}'), {
            count: count.toLocaleString(intlLocales(language), { signDisplay: 'always' }),
          })
        : fill(pattern, { count }),
    );
    return html`<button
      type="button"
      class="todo-sb-more"
      style=${color ? `--calendar-card-todo-ring:${color}` : nothing}
      aria-haspopup="dialog"
      aria-label=${session.inDirection(`${title}: ${text}`)}
      @click=${(ev: Event) => openPeek(key, ev.currentTarget as HTMLElement, count)}
    >
      ${text}
    </button>`;
  };

  /**
   * What ends a block the List Switcher shows alone: a quiet line into its own page in the To-dos
   * view, where its unseen header would lead.
   *
   * @param item - The block
   * @returns The line
   */
  const openLine = (item: SwitcherItem) => {
    const text = strings().openInTodos;
    return html`<button
      type="button"
      class="todo-sb-more todo-sb-open"
      style=${item.color ? `--calendar-card-todo-ring:${item.color}` : nothing}
      aria-label=${session.inDirection(`${item.name}: ${text}`)}
      @click=${() => route(item.key)}
    >
      <span class="todo-sb-open-words">${session.inDirection(text)}</span>${chevron()}
    </button>`;
  };

  /**
   * A tile's title (backlog item 912): the list's own label where it has one, its name, what the
   * list withholds or that nothing is left to do, and its open to-dos. Drawn as the To-dos view's
   * gray headings are, with no avatar, color or way in, so it never reads as a block's header under
   * All; what is overdue it only says, since those rows come first.
   *
   * @param list - The list
   * @param status - The tile's status
   * @returns The title
   */
  const tileTitle = (list: ListModel, status: BlockStatus | undefined): TemplateResult => {
    const s = strings();
    const language = host.language();
    const count = list.available ? list.openCount : 0;
    const says = [listTag(list), status === 'allDone' && !count ? s.allDone : '']
      .filter(Boolean)
      .join(' · ');
    const said = [
      ...(count ? [countText(s.todoCount, language, count)] : []),
      ...(count && list.overdueCount
        ? [countText(s.overdueCount, language, list.overdueCount)]
        : []),
    ];
    return html`<h4 class="todo-sb-tile" style=${`--calendar-card-todo-ring:${list.color}`}>
      ${session.label(list)}<span class="todo-sb-tile-name" dir="auto">${list.name}</span>${
        says ? html`<span class="todo-tag">· ${says}</span>` : nothing
      }${
        count
          ? html`<span class="todo-count" aria-hidden="true">${count}</span>${spoken(said)}`
          : nothing
      }
    </h4>`;
  };

  /**
   * The lines at the foot of the view that name a list with something overdue further down (backlog
   * item 912), "School ⊙ 1 ↓": one for each such tile but the first, which stands at the top, and
   * at most one shown, the nearest below (`syncTiles`). A press scrolls to its tile. They stand
   * before what scrolls, so a keyboard and a screen reader meet them before every to-do above that
   * list, and outside it, so the focus one takes never scrolls the rows: a browser may bring what
   * is focused in a scroller away from its edge. Their ground scrolls with the rows
   * (`.todo-sb-ahead`), so a finger beside the words still moves them.
   *
   * @param blocks - The tiles
   * @returns The lines, none where none could show
   */
  const aheadLines = (blocks: ReadonlyArray<{ key: string; list?: ListModel }>) => {
    const late = blocks.slice(1).filter(({ list }) => list?.available && list.overdueCount);
    if (!late.length) return nothing;
    const language = host.language();
    return html`<div
      class="todo-sb-ahead-lines"
      @wheel=${(ev: WheelEvent) => {
        const scroll = scroller();
        if (!scroll || ev.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
        ev.preventDefault();
        scroll.scrollTop += ev.deltaY;
      }}
    >
      ${repeat(
        late,
        ({ key }) => key,
        ({ key, list }) =>
          html`<button
            type="button"
            class="todo-sb-more"
            data-ahead=${key}
            style=${`--calendar-card-todo-ring:${list!.color}`}
            aria-label=${session.inDirection(
              `${list!.name}, ${countText(strings().overdueCount, language, list!.overdueCount)}`,
            )}
            @click=${() => {
              const scroll = scroller();
              const tile = scroll && focusTile(scroll, key);
              if (tile) scroll.scrollTop = tile.offsetTop;
            }}
          >
            <span class="todo-sb-open-words" dir="auto">${list!.name}</span
            ><span class="todo-badge">⊙ ${list!.overdueCount}</span>${svg(ICON_DOWN)}
          </button>`,
      )}
    </div>`;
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
   * @param among - Whether it stands for one list of a profile's block, over the others' rows
   *   (backlog item 821), at their size (backlog item 913), and names its list first
   * @returns The row
   */
  const statusRow = (status: BlockStatus, list?: ListModel, among = false): TemplateResult => {
    const s = strings();
    if (status === 'loading') {
      return html`<div class="todo-sb-status" role="status">
        <span class="todo-spinner" aria-hidden="true"></span>
        <span class="todo-visually-hidden">${session.ha('ui.common.loading', 'Loading')}</span>
      </div>`;
    }
    const cls = among ? 'todo-sb-status todo-sb-status-among' : 'todo-sb-status';
    if (status === 'failed' && list) return loadFailure(session, list, cls);
    const text =
      status === 'allDone'
        ? s.allDone
        : status === 'nothingToday'
          ? s.nothingToday
          : status === 'needsVersion'
            ? fill(s.needsVersion, { version: '2023.12' })
            : status === 'notSetUp'
              ? s.notSetUp
              : s.unavailable;
    const named = among && list ? session.inDirection(`${list.name} · ${text}`) : text;
    return html`<div class=${cls}>${named}</div>`;
  };

  /**
   * A header's counts in words, read with its heading and never seen, where the header is no
   * route whose label says them (backlog item 627).
   *
   * @param said - Each count in words
   * @returns The words
   */
  const spoken = (said: readonly string[]) =>
    html`<span class="todo-visually-hidden">${session.inDirection(`, ${said.join(', ')}`)}</span>`;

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
    // What the counts say, for a header that is no route and so has no label to say them.
    const said = [
      countText(s.todoCount, language, count),
      list.overdueCount ? countText(s.overdueCount, language, list.overdueCount) : '',
      hiding ? countText(s.shownCount, language, drawn) : '',
    ].filter(Boolean);
    const inside = html`${session.mark(list)}<span
        class="todo-list-name todo-list-heading"
        style=${ring}
        dir="auto"
        >${list.name}</span
      >${tag ? html`<span class="todo-tag">· ${tag}</span>` : nothing}`;
    return html`<div class="todo-sb-head" data-list-head ?data-can-add=${list.can.add}>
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
        }${countsOf(list.overdueCount, count)}${reachable ? nothing : spoken(said)}
      </h3>
      ${
        list.can.add
          ? html`<button
              type="button"
              class="todo-add-to"
              style=${ring}
              aria-label=${session.inDirection(fill(s.addToList, { list: list.name }))}
              @click=${(ev: Event) => openAdd(list.id, ev.currentTarget as Element)}
            >
              ${svg(ICON_PLUS)}
            </button>`
          : nothing
      }
    </div>`;
  };

  /**
   * A profile's block's header (backlog item 821): its avatar and name, a route into its overview
   * in the To-dos view, its lists' counts together, "12+" while one of them is loading or failed,
   * and one + that asks which of its lists, where more than one of them takes a to-do.
   *
   * @param profile - The profile
   * @param lists - Its shown lists
   * @param drawn - Rows it draws
   * @param total - Rows it holds
   * @param partial - Whether a list still loading or failed is left out of its count
   * @param reachable - Whether the To-dos view is reachable, which makes the header a route
   * @returns The header
   */
  const profileHeader = (
    profile: GroupProfile,
    lists: readonly ListModel[],
    drawn: number,
    total: number,
    partial: boolean,
    reachable: boolean,
  ): TemplateResult => {
    const s = strings();
    const language = host.language();
    const hiding = drawn < total;
    const { count, overdue } = profileTotals(lists);
    const counted = partial
      ? `${countText(s.todoCount, language, count)}+`
      : countText(s.todoCount, language, count);
    const said = [
      counted,
      overdue ? countText(s.overdueCount, language, overdue) : '',
      hiding ? countText(s.shownCount, language, drawn) : '',
    ].filter(Boolean);
    const name = [profile.name, ...said].join(', ');
    const adds = lists.filter((list) => list.can.add);
    // Named in its color, as a list's header names it in the list's (DESIGN A22).
    const color = profileInk(profile);
    const ring = color ? `--calendar-card-todo-ring:${color}` : nothing;
    const inside = html`${avatarOf(session, profile, 'todo-head-avatar')}<span
        class="todo-list-name todo-list-heading"
        style=${ring}
        dir="auto"
        >${profile.name}</span
      >`;
    return html`<div class="todo-sb-head" data-list-head ?data-can-add=${adds.length > 0}>
      <h3 class="todo-sb-heading">
        ${
          reachable
            ? html`<button
                type="button"
                class="todo-route"
                style=${ring}
                aria-label=${session.inDirection(name)}
                @click=${() => route(`profile:${profile.id}`)}
              >
                ${inside}${chevron('todo-list-heading')}
              </button>`
            : html`<span class="todo-route todo-sb-plain">${inside}</span>`
        }${countsOf(overdue, count, partial)}${reachable ? nothing : spoken(said)}
      </h3>
      ${
        adds.length
          ? html`<button
              type="button"
              class="todo-add-to"
              style=${ring}
              aria-label=${session.inDirection(fill(s.addToList, { list: profile.name }))}
              @click=${(ev: Event) =>
                openAdd(
                  adds.map((list) => list.id),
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
   * What heads a block the List Switcher shows alone: its name and counts, read and never seen,
   * since its avatar in the row says them.
   *
   * @param item - The block
   * @returns The heading
   */
  const aloneHeader = (item: SwitcherItem): TemplateResult => {
    const s = strings();
    const language = host.language();
    return html`<h3 class="todo-visually-hidden">
      ${session.inDirection(
        [
          item.name,
          `${countText(s.todoCount, language, item.count)}${item.partial ? '+' : ''}`,
          item.overdue ? countText(s.overdueCount, language, item.overdue) : '',
        ]
          .filter(Boolean)
          .join(', '),
      )}
    </h3>`;
  };

  /** What focus falls back on in a block: its route, else its title. */
  const headingOf = (block: Element | null) =>
    block?.querySelector<HTMLElement>('h3 button') ?? block?.querySelector<HTMLElement>('h3, h4');

  /**
   * What a block's header holds at its end, in the tab row while the List Switcher shows the block
   * alone: what the list withholds, and its +, which asks which of a profile's lists.
   *
   * @param item - The block
   * @returns The end of the row
   */
  const aloneEnd = (item: SwitcherItem): TemplateResult => {
    const adds = item.lists.filter((list) => list.can.add);
    const tag = item.lists.length === 1 && !tiled() ? listTag(item.lists[0]) : '';
    return html`<div
      class="todo-sb-head todo-sb-top-end"
      style=${item.color ? `--calendar-card-todo-ring:${item.color}` : nothing}
    >
      ${tag ? html`<span class="todo-tag">${tag}</span>` : nothing}${
        adds.length
          ? html`<button
              type="button"
              class="todo-add-to"
              aria-label=${session.inDirection(fill(strings().addToList, { list: item.name }))}
              @click=${(ev: Event) =>
                openAdd(
                  adds.map((list) => list.id),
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
    const said = [
      countText(s.todoCount, language, count),
      hiding ? countText(s.shownCount, language, drawn) : '',
    ].filter(Boolean);
    const inside = html`<span class=${`todo-list-name todo-sb-section-${key}${sectionInk(key)}`}
      >${word}</span
    >`;
    return html`<div class="todo-sb-head">
      <h3 class="todo-sb-heading">
        ${
          reachable
            ? html`<button
                type="button"
                class=${key === 'overdue' ? 'todo-route todo-route-overdue' : 'todo-route'}
                aria-label=${session.inDirection(name)}
                @click=${() => route(sectionRoute(key), key)}
              >
                ${inside}${chevron(sectionInk(key).trim())}
              </button>`
            : html`<span class="todo-route todo-sb-plain">${inside}</span>`
        }${countsOf(0, count)}${reachable ? nothing : spoken(said)}
      </h3>
    </div>`;
  };

  /**
   * A Lists-mode row's due word, beside its title or under it (spec §6.4).
   *
   * @param row - The row
   * @param withDate - Whether an overdue one says its day too
   * @returns The word
   */
  const listDue = (row: RowModel, withDate: boolean): TemplateResult | string => {
    const word = dueWord(row, withDate);
    if (!word) return '';
    return html`<bdi class=${row.due.overdue && !row.done ? 'todo-overdue-word' : ''}
      >${laidOut(word)}</bdi
    >`;
  };

  const dueWord = (row: RowModel, withDate = false) =>
    shortDue(
      row.item.due,
      row.due,
      session.clock(),
      strings(),
      !!readings && readings.width < COMPACT_BELOW,
      withDate,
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
   * whose item left. A profile's block draws its dated rows together and each list's undated rows
   * as a run of their own, so a run reorders as a list's block's does (backlog item 821).
   *
   * @param model - The model
   * @param blockKey - Its block
   * @param slots - Its rows, or the keys of those that left
   * @param meta - A row's line
   * @param rowPx - A row's measured height, which a placeholder keeps
   * @param labeled - Whether each row names its list, as Today mode's do
   * @param list - The block's list in Lists mode, whose undated rows drag among themselves
   * @param oneLine - Whether its rows hold their due beside their title
   * @param source - The source each row names, where several lists share its queue: after its
   *   title in a profile's block, under it, after its due, in Today mode
   * @param lists - A profile's block's lists, each of whose undated rows drag among themselves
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
    oneLine = false,
    source?: (row: RowModel) => unknown,
    lists?: readonly ListModel[],
  ): TemplateResult => {
    // Who each row is for (backlog item 817): in Today mode, whose it is, a person's own to-dos
    // showing her face, at the row's end, where the line under the title then names the list
    // alone; under a list's header, a shared list's assigned rows only, before a one-line row's due
    // or first on the line under a two-line row's title.
    // A row naming its source names its owner there, so it shows its assignees alone.
    const people = drawsPeople(model);
    // Where profiles meet, a source names the owner by its avatar; elsewhere her face still does.
    const whose = labeled && !(source && groupsOf(session).meets);
    const peopleOf = (row: RowModel, of: ListModel): RowPeople | undefined => {
      if (!people) return undefined;
      const tokens = whose ? whoseRow(session, model, of, row) : assigneesShown(session, of, row);
      // In Lists mode a row's faces stay off its title's line once rows take two lines (N5).
      const at = labeled ? 'end' : oneLine ? 'due' : 'below';
      return tokens.length ? { tokens, at } : undefined;
    };
    const now = Date.now();
    slots.forEach((slot, index) => {
      if (typeof slot === 'string') return;
      const place = `${blockKey}\n${index}`;
      const was = positions.get(slot.key);
      if (was !== undefined && was !== place) movedAt.set(slot.key, now);
      positions.set(slot.key, place);
    });
    const container = (
      part: ReadonlyArray<RowModel | string>,
      owner?: ListModel,
      group = owner ? `list:${owner.id}` : undefined,
    ) => {
      // Its undated rows, two or more of them, reorder (backlog item 551).
      const run = owner
        ? part.filter((slot) => typeof slot !== 'string' && inRun(slot, owner.id)).length
        : 0;
      return html`<div class="todo-rows" data-group=${group ?? nothing}>
        ${repeat(
          part,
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
                    label:
                      labeled && !source
                        ? session.label(model.lists.find((list) => list.id === slot.listId)!)
                        : undefined,
                    labelInMeta: true,
                    people: peopleOf(
                      slot,
                      model.lists.find((list) => list.id === slot.listId)!,
                    ),
                    // Today mode's rows and two-line rows name it under the title, after the due.
                    ...(source && { source: source(slot), sourceInMeta: labeled || !oneLine }),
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
                      owner && run > 1 && rowDrag.reorderable(owner, slot)
                        ? 'Alt+ArrowUp Alt+ArrowDown'
                        : undefined,
                  },
                ),
        )}
      </div>`;
    };
    if (!lists) return container(slots, list);
    // Each part a run of one list's undated rows, or the dated rows before them; a placeholder
    // stays with the part it was drawn in.
    const parts: Array<{ owner?: ListModel; slots: Array<RowModel | string> }> = [];
    for (const slot of slots) {
      const last = parts[parts.length - 1];
      const owner =
        typeof slot === 'string'
          ? last?.owner
          : slot.item.due.kind === 'none'
            ? lists.find((each) => each.id === slot.listId)
            : undefined;
      if (last && last.owner === owner) last.slots.push(slot);
      else parts.push({ owner, slots: [slot] });
    }
    // The dated part is its block's group, so its rows drag onto another list as a list's do.
    return html`${parts.map((part) => container(part.slots, part.owner, part.owner ? undefined : blockKey))}`;
  };

  /**
   * Whether the sources rows name say their lists' names (backlog item 821, A11). Under the title,
   * where Today mode and two-line rows set them, they always do. Beside a one-line row's title they
   * do where the title keeps the room a two-line sidebar row would give it, the widest source, the
   * widest run of faces and the row's due beside it; otherwise a label stands in for the name, which the row's description
   * still says. A sidebar too narrow for all of them takes two lines instead (`commit`), so that
   * leaves only the few pixels its hysteresis holds one line through. Named until the sidebar is
   * measured.
   *
   * @returns Whether they do
   */
  const sourcesNamed = (): boolean => {
    if (!readings || !readings.source) return true;
    if (!(plan?.mode === 'lists' && plan.one)) return true;
    return (
      readings.room -
        readings.due -
        DUE_GAP -
        readings.source -
        SOURCE_GAP -
        (readings.faces ? readings.faces + FACES_GAP : 0) >=
      TWO_LINE_BELOW
    );
  };

  /**
   * What a block's rows name (backlog item 821, A11): in a profile's block, after each title,
   * each row's list, by its own label; in a Today-mode section, which gathers the rows of every
   * list shown, under each title after its due, each row's list, after its profile's avatar where
   * the lists of several profiles meet. Undefined where the rows name none: a list's block, or a
   * section of one list's rows.
   *
   * @param model - The model
   * @param block - The block
   * @param named - Whether a source says its list's name
   * @returns A row's source
   */
  const sourceFor = (
    model: Model,
    block: { readonly key: string; readonly profile?: GroupProfile },
    named = true,
  ): ((row: RowModel) => unknown) | undefined => {
    const listOf = (row: RowModel) => model.lists.find((list) => list.id === row.listId)!;
    if (block.profile) return (row) => sourceOf(session, listOf(row), undefined, named);
    if (block.key.startsWith('list:') || !severalShown(model)) return undefined;
    const groups = groupsOf(session);
    return (row) =>
      sourceOf(
        session,
        listOf(row),
        groups.meets ? groups.ownerOf.get(row.listId) : undefined,
        named,
      );
  };

  /**
   * Whether Today mode's sections gather the rows of two or more lists, whose rows then name their
   * list under the title, after its due (backlog item 821).
   *
   * @param model - The model
   * @returns Whether they do
   */
  const severalShown = (model: Model): boolean =>
    shownLists(model, new Set(session.screened())).length >= 2;

  /** The sources the probes measure: every one a profile's block could name, by its list. */
  let sources: Array<{ key: string; source: unknown }> = [];

  /**
   * The hidden probes the sidebar is measured by: a header, in a block whole with the gap under it
   * (a block's chrome), each kind of row, and every due word Lists mode would draw, laid out as the
   * real ones are and never planned. The count measures a header whose secondary text is taller
   * than its title. A one-line row is
   * measured with a due word beside its title, which a large time size makes the taller, and its
   * title's room on a row of its own, with none. Each is built of the
   * elements the real one is, buttons included: a button is drawn border-box, so a span in its
   * place would add its padding to its least height.
   *
   * @returns The probes
   */
  const probes = (model: Model, mode: SidebarMode) => {
    // A list with a label draws it in its header and, in Today's two-line rows, before each title,
    // so those probes carry one where any list has one: a picture may stand taller than its text.
    const labeled = model.lists.find((list) => session.label(list) !== nothing);
    const head = labeled ? session.mark(labeled) : nothing;
    const lead = labeled ? session.label(labeled) : nothing;
    return html`<div class="todo-sb-probes" aria-hidden="true" inert>
      <div class="todo-sb-measure" data-measure="head">
        <section class="todo-sb-block">
          <div class="todo-sb-head" ?data-list-head=${mode === 'lists'}>
            <h3 class="todo-sb-heading">
              <button type="button" class="todo-route">${head}M</button>${countsOf(0, 1)}
            </h3>
          </div>
        </section>
      </div>
      ${
        session.todos().sidebar_list_switcher
          ? html`<div class="todo-sb-measure" data-measure="bare">
                <section class="todo-sb-block"></section>
              </div>
              <div class="todo-sb-measure" data-measure="tile">
                <section class="todo-sb-block">
                  <h4 class="todo-sb-tile"><span class="todo-sb-tile-name">M</span></h4>
                </section>
              </div>`
          : nothing
      }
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
        // Laid out as drawn (`listDue`), so each is measured as it is drawn.
        (word) =>
          html`<span class="todo-meta todo-sb-due" data-measure="due">${laidOut(word)}</span>`,
      )}
      ${repeat(
        duesLong,
        (word) => word,
        (word) =>
          html`<span class="todo-meta todo-sb-due-long" data-measure="due-long"
            >${laidOut(word)}</span
          >`,
      )}
      ${
        // Every source a profile's block would name beside a title, each measured with its list's
        // name (backlog item 821).
        sources.length
          ? repeat(
              sources,
              (each) => each.key,
              (each) =>
                html`<span class="todo-meta todo-sb-source" data-measure="source"
                  >${each.source}</span
                >`,
            )
          : nothing
      }
      ${
        // The widest run of faces a one-line row draws before its due (backlog item 817).
        widestFaces.length
          ? html`<span class="todo-sb-faces" data-measure="faces"
              >${faces(session, widestFaces, 'due')}</span
            >`
          : nothing
      }
    </div>`;
  };

  /**
   * Whether every row takes two lines (spec §6.4, backlog items 817 and 821): below the room a title
   * needs beside its source, its faces and its due, which share its line, the source and the due go
   * under the title and the faces to the row's end.
   *
   * @param at - The readings
   * @param below - The title room below which they do
   * @returns Whether they do
   */
  const needsTwo = (at: Readings, below: number): boolean =>
    at.room -
      at.due -
      DUE_GAP -
      (naming && at.source ? at.source + SOURCE_GAP : 0) -
      (at.faces ? at.faces + FACES_GAP : 0) <
    below;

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
    const dueLong = Math.max(
      0,
      ...[...surface.querySelectorAll('.todo-sb-due-long')].map(
        (element) => sizes.get(element)?.inline ?? 0,
      ),
    );
    const source = Math.max(
      0,
      ...[...surface.querySelectorAll('.todo-sb-source')].map(
        (element) => sizes.get(element)?.inline ?? 0,
      ),
    );
    const facesPx = size('[data-measure="faces"]', 'inline') ?? 0;
    const next: Readings = {
      height,
      header,
      bare: size('[data-measure="bare"]', 'block') ?? 0,
      tile: size('[data-measure="tile"]', 'block') ?? 0,
      row,
      row2,
      status,
      more,
      room: roomPx,
      due,
      dueLong,
      width,
      source,
      faces: facesPx,
    };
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
    twoLine = needsTwo(next, TWO_LINE_BELOW + (twoLine ? TWO_LINE_HYSTERESIS : 0));
    lastReadings.set(host, { readings, twoLine, naming });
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

  return {
    mode: () => modeOf(session.model()),
    reveal(row) {
      revealKey = row.key;
      chooseMode('lists');
      // A block shown alone gives way to the result's own, without changing what is remembered.
      const model = session.model();
      const { items, shown } = switcherOf('lists', shownLists(model, new Set(session.screened())));
      const holds = (item: SwitcherItem) => item.lists.some((list) => list.id === row.listId);
      const own = items.find(holds);
      if (shown && own && own !== shown) {
        revealed = { key: own.key, config: host.configKey() };
      }
      // A pick arrives at its row, which is ringed and focused: nothing under it fades in.
      release();
      host.requestUpdate();
    },
    clearReveal() {
      if (revealKey === undefined) return;
      revealKey = undefined;
      plan = undefined;
      host.requestUpdate();
    },

    differs: () => {
      const model = session.model();
      return (
        modeOf(model) !== drawnAs(host.setup().sidebarMode, model) ||
        // Under Today too, where Lists would bring the list back.
        switcherOf('lists', shownLists(model, new Set(session.screened()))).shown !== undefined
      );
    },

    render(): TemplateResult {
      motion.before(scroller());
      rowDrag.beforeRender();
      const s = strings();
      // A row a drop here is moving draws in its new list from the drop (backlog item 606). Its rows
      // are those the people filter shows (backlog item 823); Today and the mode are judged over
      // every row, so the filter never takes the segment away.
      const whole = session.model();
      const filtered = session.filtered();
      const model = rowDrag.project(filtered);
      const language = host.language();
      const lists = shownLists(model, new Set(session.screened()));
      const today = offersToday(filtered === whole ? model : whole);
      const mode = modeOf(filtered === whole ? model : whole);
      const reachable = host.setup().reachable;
      const { items, shown } = switcherOf(mode, lists);
      alone = shown;
      // Decided as the list is chosen rather than once its rows are measured, so they never draw at
      // one height and then at another.
      if (naming !== !shown) {
        naming = !shown;
        if (readings) {
          twoLine = needsTwo(readings, TWO_LINE_BELOW);
          lastReadings.set(host, { readings, twoLine, naming });
        }
      }
      // Read while the row still stands as it was drawn before.
      const row = root()?.querySelector<HTMLElement>('.todo-sb-switcher');
      const words = switcherWords(items);
      if (row && (words !== rowWords || row.childElementCount !== items.length + 1)) {
        follows = !rowHold.held(row) && pressedInView(row);
      }
      rowWords = words;
      place = session.todos().sidebar_list_switcher
        ? mode === 'today'
          ? 'today'
          : (shown?.key ?? 'all')
        : undefined;
      if (spot?.place !== (place ?? mode)) spot = { place: place ?? mode, top: 0 };
      const blocks = lists.length ? blocksToDraw(model, mode, shown?.lists ?? lists) : [];
      const ahead = shown && tiled() ? aheadLines(blocks) : nothing;
      if (!lists.length) plan = undefined;
      // The line mode and row height the plan was made with, held with it (spec §6.6).
      const one = plan ? plan.one : mode === 'lists' && !twoLine;
      const rowPx = plan ? plan.rowPx : readings && (one ? readings.row : readings.row2);
      // What the room left gives each part, held with the plan (605).
      const give = plan?.fit ?? NO_FIT;
      const todos = session.todos();
      const px = (value: number) => (value ? `${value}px` : undefined);
      // Every due word Lists mode could draw, measured apart from the rows (spec §6.4).
      dues =
        mode === 'lists'
          ? [
              ...new Set(
                lists.flatMap((list) =>
                  list.rows.filter((row) => !row.done).map((row) => dueWord(row)),
                ),
              ),
            ].filter(Boolean)
          : [];
      duesLong =
        mode === 'lists'
          ? [
              ...new Set(
                lists.flatMap((list) =>
                  list.rows
                    .filter((row) => !row.done && row.due.overdue)
                    .map((row) => dueWord(row, true)),
                ),
              ),
            ].filter(Boolean)
          : [];
      // Every source a profile's block could name beside a title, measured apart from the rows
      // (backlog item 821). Today mode names its sources under the title, where they keep their
      // names, so it measures none.
      const groups = groupsOf(session);
      const sourced = mode === 'lists' ? lists.filter((list) => groupOf(groups, list.id)) : [];
      sources = sourced.map((list) => ({
        key: list.id,
        source: sourceOf(session, list, undefined),
      }));
      // The run of faces a one-line row draws widest before its due, measured apart from the rows
      // (backlog item 817): the most faces, up to the three and "+N" a run draws, then the longest
      // "+N".
      const run = (tokens: readonly string[]) => [Math.min(tokens.length, 4), tokens.length];
      widestFaces = [];
      if (mode === 'lists' && drawsPeople(model)) {
        for (const list of lists) {
          for (const row of list.rows) {
            if (row.done) continue;
            const tokens = assigneesShown(session, list, row);
            const [slots, count] = run(tokens);
            const [widest, widestCount] = run(widestFaces);
            if (slots > widest || (slots === widest && count > widestCount)) widestFaces = tokens;
          }
        }
      }
      const named = sourcesNamed();
      // An overdue to-do says its day too in Default, under its title in two lines, and beside it
      // where the title keeps its room with the longer word and the faces beside it; Compact, and
      // a sidebar not yet read, keep "Overdue" alone.
      const facesRoom = readings?.faces ? readings.faces + FACES_GAP : 0;
      const datesShown =
        densityOf(todos) !== 'compact' &&
        !!readings &&
        (!one || readings.room - readings.dueLong - DUE_GAP - facesRoom >= TWO_LINE_BELOW);
      // A row naming its source gives way in turn (backlog item 821): its overdue day first, so
      // it keeps its source's name, then that name to its label (`sourcesNamed`). Under a two-line
      // row's title the day stays only where the whole line holds it beside the faces and the
      // name.
      const datesSourced =
        datesShown &&
        readings!.room - readings!.dueLong - DUE_GAP - readings!.source - SOURCE_GAP - facesRoom >=
          (one ? TWO_LINE_BELOW : 0);
      const version = parseVersion(host.hass()?.config?.version);
      const old = version !== null && !atLeast(version, WRITES_FROM);
      const n = todayCount(lists);
      const tabs = today
        ? html`<div class="todo-sb-mode" role="group" aria-label=${s.sidebarShows}>
            <button
              type="button"
              class="todo-sb-segment"
              data-mode="today"
              aria-pressed=${mode === 'today' ? 'true' : 'false'}
              @click=${(ev: MouseEvent) => chooseMode('today', ev.currentTarget as HTMLElement)}
            >
              ${relativeDay(language, 0)}${n ? html` <span class="todo-count">${n}</span>` : nothing}
            </button>
            <button
              type="button"
              class="todo-sb-segment"
              data-mode="lists"
              aria-pressed=${mode === 'lists' ? 'true' : 'false'}
              @click=${(ev: MouseEvent) => chooseMode('lists', ev.currentTarget as HTMLElement)}
            >
              ${s.lists}
            </button>
          </div>`
        : html`<h2 class="todo-sb-title">${s.lists}</h2>`;
      return html`<div
        class=${`todo-surface todo-sb ${one ? 'one-line' : 'two-line'}${densityOf(todos) === 'compact' ? ' density-compact' : ''}${easeFit ? ' todo-sb-ease' : ''}${readings ? '' : ' unmeasured'}${(today || items.length) && !host.inert() ? ' swipe-modes' : ''}`}
        style=${styleMap({
          '--todo-sb-row': px(rowPx ?? 0),
          '--todo-sb-give-row': px(give.row),
          '--todo-sb-give-head': px(give.head),
          '--todo-sb-give-gap': px(give.gap),
          '--todo-sb-give-foot': px(give.foot),
          '--todo-sb-fit-tail': px(give.tail),
          ...densityStyle(todos, host.config()),
        })}
        ?inert=${host.inert()}
        @pointerdown=${startPointer}
        @click=${(ev: Event) => ev.stopPropagation()}
        @keydown=${(ev: KeyboardEvent) => {
          touch();
          rowDrag.keydown(ev);
        }}
        @keyup=${rowDrag.keyup}
        @focusout=${(ev: FocusEvent) => {
          touch();
          rowDrag.focusout(ev);
          if (ev.target === savedAdd?.anchor) savedAdd = undefined;
          retryCount();
        }}
        @focusin=${(ev: FocusEvent) => {
          const target = ev.target as HTMLElement;
          moreFocus = target.classList.contains('todo-sb-more')
            ? target.closest<HTMLElement>('[data-block-key]')?.dataset.blockKey
            : undefined;
          choiceFocus = target.closest('.todo-sb-top-end, .todo-sb-end')
            ? alone?.key
            : target.dataset.choice;
          const ahead = target.dataset.ahead;
          const tile = target.classList.contains('todo-sb-tile')
            ? target.closest<HTMLElement>('[data-block-key]')?.dataset.blockKey
            : undefined;
          const key = ahead ?? tile;
          tileFocus = key === undefined ? undefined : { key, line: ahead !== undefined };
          const row = target.closest<HTMLElement>('[data-key]');
          const block = target.closest<HTMLElement>('[data-block-key]');
          focusMemo =
            row && block
              ? {
                  key: row.dataset.key!,
                  block: block.dataset.blockKey!,
                  ring: ringIn(target),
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
          todos.sidebar_list_switcher
            ? html`<div class="todo-sb-top">${tabs}${shown ? aloneEnd(shown) : nothing}</div>
                ${items.length ? renderSwitcher(session, items, shown, strip, rowHold, chooseList) : nothing}`
            : tabs
        }
        <div class="todo-sb-scroll-frame">
          ${shown && tiled() ? html`${aloneHeader(shown)}${ahead}` : nothing}
          <div
            class="todo-sb-scroll"
            ?data-tiles=${tiled()}
            @scroll=${followScroll}
            ${kit.fade.edges({ axis: 'y', pins, says: '.todo-sidebar' })}
          >
            ${probes(model, mode)}
            ${
              lists.length
                ? html`${repeat(
                    blocks,
                    (block) => block.key,
                    (block) => {
                      const rows = block.slots;
                      const tile = shown && tiled() ? block.list : undefined;
                      return html`<section
                        class="todo-sb-block"
                        data-block-key=${block.key}
                        data-tile=${tile ? (rows.length || !titleSays(block) ? '' : 'bare') : nothing}
                      >
                        ${
                          tile
                            ? tileTitle(tile, block.status)
                            : shown
                              ? aloneHeader(shown)
                              : mode === 'lists'
                                ? block.profile
                                  ? profileHeader(
                                      block.profile,
                                      block.lists ?? [],
                                      rows.length,
                                      block.total,
                                      block.partial,
                                      reachable,
                                    )
                                  : listHeader(block.list!, rows.length, block.total, reachable)
                                : sectionHeader(
                                    block.key,
                                    block.count,
                                    rows.length,
                                    !!block.tomorrow,
                                    reachable,
                                  )
                        }
                        ${
                          // By list, so a Retry whose list recovers takes its focus with it.
                          repeat(
                            block.failures ?? [],
                            (list) => list.id,
                            (list) => {
                              const why = listStatus(list);
                              return !block.lists || why === 'failed' || why === undefined
                                ? statusRow('failed', list, !!block.lists)
                                : statusRow(why, list, true);
                            },
                          )
                        }
                        ${block.status && !(tile && titleSays(block)) ? statusRow(block.status, block.list) : nothing}
                        ${
                          rows.length
                            ? renderRows(
                                model,
                                block.key,
                                rows,
                                (row) =>
                                  mode === 'lists'
                                    ? listDue(row, block.profile ? datesSourced : datesShown)
                                    : todayMeta(
                                        model,
                                        row,
                                        block.key,
                                        !!block.tomorrow,
                                        lists.length < 2,
                                      ),
                                rowPx,
                                mode !== 'lists',
                                mode === 'lists' ? block.list : undefined,
                                one,
                                sourceFor(model, block, mode === 'lists' ? named : true),
                                block.lists,
                              )
                            : nothing
                        }
                        ${
                          block.more
                            ? moreLine(
                                block.hidden,
                                mode === 'lists'
                                  ? (block.profile?.name ?? block.list!.name)
                                  : sectionWord(block.key, !!block.tomorrow),
                                block.key,
                                mode !== 'lists'
                                  ? undefined
                                  : block.profile
                                    ? profileInk(block.profile)
                                    : block.list!.color,
                              )
                            : nothing
                        }
                        ${shown && reachable && !tile ? openLine(shown) : nothing}
                      </section>`;
                    },
                  )}${
                    // One way in for all of them, under the last: it opens the profile's own page.
                    shown && tiled() && reachable
                      ? html`<div class="todo-sb-end">${openLine(shown)}</div>`
                      : nothing
                  }`
                : session.allVeiled(lists.length)
                  ? html`<div class="todo-sb-hidden"><p>${s.allDone}</p></div>`
                  : html`<div class="todo-sb-hidden">
                      <p>${s.listsHidden}</p>
                      <button type="button" class="todo-button" @click=${() => host.showLists()}>
                        ${s.showLists}
                      </button>
                    </div>`
            }
            ${ahead === nothing ? nothing : html`<div class="todo-sb-ahead"></div>`}
          </div>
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
      followScroll();
      settle(surface);
      comeBack();
      if (modeArrival !== undefined) {
        const side = modeArrival;
        modeArrival = undefined;
        const scroll = scroller();
        modeMotion?.cancel();
        modeMotion = scroll && !host.inert() ? kit.arriveFrom(scroll, side) : undefined;
      }
      // What the observer watches: the sidebar, its scroller and every probe.
      const watched = [
        surface,
        ...surface.querySelectorAll(`.todo-sb-scroll, ${FOLLOWED}, [data-measure]`),
      ];
      if (!observer && typeof ResizeObserver === 'function') {
        observer = watchSizes((entries) => {
          followScroll();
          settle(surface);
          if (entries.every(({ target }) => target.matches(FOLLOWED))) {
            return;
          }
          for (const entry of entries) {
            if (entry.target.matches(FOLLOWED)) continue;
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
          // Committed as reported, after layout and before this frame is painted, until the
          // sidebar is measured and once more for the observer's first report, so it shows its
          // rows in the frame that first lays it out and a reading taken at once (`boxOf`) is
          // corrected in that frame where the observer reads the layout otherwise; later ones
          // wait for the next frame, together.
          if (measuredHere && reported) {
            schedule();
          } else {
            reported = true;
            cancelFrame?.();
            cancelFrame = undefined;
            commit();
          }
        });
      }
      for (const element of observed) {
        if (!element.isConnected) {
          observer?.unobserve(element);
          observed.delete(element);
          if (
            sizes.delete(element) &&
            measuredHere &&
            element.matches('.todo-sb-due, .todo-sb-due-long, .todo-sb-source, .todo-sb-faces')
          ) {
            schedule();
          }
        }
      }
      for (const element of watched) {
        if (observed.has(element)) continue;
        observed.add(element);
        observer?.observe(element);
      }
      // The first reading taken at once where the sidebar is laid out already, before this frame
      // is painted, so it shows its rows in its first frame rather than one frame unseen and the
      // next whole (backlog item 690). The observer's own first report follows and corrects it
      // where the layout reads otherwise, a scaled card's among them; a sidebar Home Assistant
      // has not laid out yet reads nothing here, and its first report is committed at once.
      if (!measuredHere) {
        for (const element of watched) if (!sizes.has(element)) sizes.set(element, boxOf(element));
        cancelFrame?.();
        cancelFrame = undefined;
        commit();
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
              headingOf(block) ??
              surface.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]') ??
              session.focusTarget();
            if (/^H[34]$/.test(target.tagName)) target.tabIndex = -1;
            target.focus({ preventScroll: true });
          }
          moreFocus = undefined;
        }
      }
      // A choice that left with focus, its last to-do checked off elsewhere, hands it to All.
      if (choiceFocus && !surface.querySelector(`[data-choice="${CSS.escape(choiceFocus)}"]`)) {
        choiceFocus = undefined;
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          (
            surface.querySelector<HTMLElement>(`.${SWITCHER_ITEM}`) ??
            surface.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]') ??
            session.focusTarget()
          ).focus({ preventScroll: true });
        }
      }
      // A line at the foot whose list has nothing overdue any more, or a tile that left, hands focus
      // on to what is in view.
      if (
        tileFocus &&
        !surface.querySelector(
          `[${tileFocus.line ? 'data-ahead' : 'data-block-key'}="${CSS.escape(tileFocus.key)}"]`,
        )
      ) {
        const { key } = tileFocus;
        tileFocus = undefined;
        const active = deepActive();
        if (!active || active === document.body || active === session.focusTarget()) {
          const scroll = scroller();
          if (scroll) handOn(scroll, key);
        }
      }
      // Focus after a row leaves (spec §13.3): the next row's details in its block, the
      // previous one's, the block's route, the pressed mode, then the card's. A row that left
      // under its details, moved or deleted, is handed on once they close.
      const memo = focusMemo;
      const memoRow = memo ? surface.querySelector(`[data-key="${CSS.escape(memo.key)}"]`) : null;
      handOnRing(memo, memoRow, session.focusTarget());
      if (memo && !popovers && !memoRow) {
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
            headingOf(block) ??
            surface.querySelector<HTMLElement>('.todo-sb-segment[aria-pressed="true"]') ??
            host.root()?.querySelector<HTMLElement>('.todos-button') ??
            session.focusTarget();
          if (/^H[34]$/.test(target.tagName)) target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
        focusMemo = undefined;
      }
    },

    dispose(): void {
      disposed = true;
      // Still on the card, it was not closed: made again by a reset, it stays where it stands.
      if (spot && !back && !root()) {
        lastSpots.set(host, { ...spot, chosen: session.sidebarMode() });
      } else if (root()) lastSpots.delete(host);
      motion.dispose();
      modeMotion?.cancel();
      clearTimeout(idle);
      if (countFrame !== undefined) cancelAnimationFrame(countFrame);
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
