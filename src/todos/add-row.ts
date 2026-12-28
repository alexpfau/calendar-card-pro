/**
 * The To-dos view's inline editor, one for adding and editing (backlog item 755). Its rows look
 * alike: a soft shade with rounded corners, the title, the notes under it, the date and time
 * buttons and the (i) at the title's end.
 *
 * A list's add row in the To-dos view (spec §7.6, backlog items 502 and 543): a field that opens
 * into a small inline form while it has focus or holds a draft. Under the title, which wraps and
 * grows as the notes do, it offers what the list keeps and nothing else: a Notes line (bit 64), and
 * on one line a date button (bit 16 or 32) and, once a day is set where the list keeps times (bit
 * 32), a time button, each opening the card's own menu of presets; then Cancel and Add. The draft's
 * (i), which carries the draft into the full add form, ends the title's line.
 *
 * Only Return in the title, Ctrl or Cmd+Return anywhere in the row, or Add sends; Return in the
 * notes starts a line. A press elsewhere neither sends nor discards: a draft stays in view, its
 * outline quieter, and an empty row closes. Cancel discards the draft and closes the row. After
 * Return in the title the row stays open, emptied, its title focused, for the next one; Add and
 * Ctrl or Cmd+Return close it, as Cancel does. Escape steps back: a picker first, then the
 * draft, then the row; an open menu closes itself first.
 *
 * Drafts outlive the view: they are kept by card and row for as long as the card, so a draft
 * survives switching list, destination or layout, and the card leaving the page and coming back;
 * the overlay's card, which writes into its opener's, hands its drafts back to the card when it
 * closes (backlog item 543).
 *
 * A to-do's row opens in place for editing (backlog item 755), one row at a time, its ring its
 * own checkbox and its fields the to-do's: the title, the notes where the view draws them, and the
 * date and time buttons with the add row's menus. Leaving it saves: a press elsewhere, once that
 * press has ended so nothing moves under it, focus leaving, Return in the title, Ctrl or Cmd+Return,
 * Done on a touch screen, opening another row, switching destination, and the view going away.
 * Escape steps back and then discards. Only what differs from the to-do as the row opened is
 * written, in one `update_item`; a cleared title keeps the title it had. The (i) hands what the row
 * holds to the details, unsaved. Once closed, the row says how the write went: Saving… past
 * {@link SAVING_SHOW_MS}, Not saved with the reason, which a press opens again on, or Not confirmed
 * yet until the list next changes.
 */

import type { TemplateResult } from 'lit';

import {
  assigneesSent,
  canonicalToken,
  limitedGate,
  notesLimit,
  toggleAssignee,
} from './assignees';
import { modality } from './checkoff';
import { isComposing } from './composition';
import { type Due, NO_DUE, dueState, timeFieldStep } from './due';
import { type EditValues, editChange, pressedPart } from './edit';
import {
  ICON_CHECK,
  ICON_CLOCK,
  ICON_CLOSE,
  ICON_DATE,
  ICON_DAY,
  ICON_DOTS,
  ICON_INFO,
  ICON_PERSON,
  ICON_PRIORITY,
} from './icons';
import { type ListModel, type RowModel, notesOf } from './model';
import { GLIDE_EASING, GLIDE_MS, leaving, motionAllowed } from './motion';
import { matcherFor } from './move';
import { type Priority, sameAssigneeOrder } from './notes-line';
import type { AddOperation, Operation } from './ops';
import { drawsPeople, faces, peopleNames, personTile, priorityMarks } from './people';
import {
  type AddSeed,
  type DueDraft,
  type ItemSeed,
  dateValue,
  draftOf,
  dueFrom,
  grow,
  oneLine,
  reasonText,
  requiresTime,
  startTime,
} from './popover';
import { encodeId } from './row';
import { ROW_BUTTON } from './row-body';
import type { Session } from './session';
import type { TodoItem } from './store';
import type { TodoStrings } from './strings';
import {
  dayName,
  daysFrom,
  dueText,
  fill,
  laidOut,
  relativeDay,
  shortDate,
  timeText,
  weekdayDay,
} from './text';
import { type NotesChange, addData, editWrite, editedNotes, notesToSend } from './writes';
import { Zone } from './zone';
import type { MenuParts } from '../rendering/menu';

/** A send from an add row, drawn under its field until it lands (spec §3.5). */
interface Pending {
  readonly title: string;
  readonly notes: string;
  readonly due: DueDraft;
  /** The list it was sent to, which a refused one is taken back onto. */
  readonly listId: string;
  readonly timeChosen?: boolean;
  readonly assignees?: readonly string[];
  readonly priority?: Priority | null;
  /** Set once it was refused: its row says why and stays until pressed. */
  failed?: string;
  /** Set once its outcome was left uncertain: the row goes once the list next changes. */
  uncertainAt?: number;
  /** Whether an item, as it stands, is this send's by every field sent. */
  readonly own: (item: TodoItem) => boolean;
  /** The add itself, which knows the item that landed as it. */
  add?: AddOperation;
}

/** What a draft holds: what was typed and chosen. */
interface Draft {
  readonly title: string;
  readonly notes: string;
  readonly due: DueDraft;
  /**
   * A Today section's draft: the list it was begun on, so nothing it holds goes to another list
   * unless the viewer chooses one (backlog item 546).
   */
  readonly listId?: string;
  /** Whether the viewer chose its time, which a time passing never makes stale. */
  readonly timeChosen?: boolean;
  /**
   * Who it is assigned to, as picked in its Assigned to pill (backlog items 847, 849): the profiles
   * picked, in the order they were, or none; undefined where nothing was picked, which leaves an edited to-do's as they were. The
   * tokens the card does not know are added from the to-do's line as it stands when the pick is
   * written (`assigneesTo`), so one that arrived meanwhile is kept too.
   */
  readonly assignees?: readonly string[];
  /** Its priority as picked in its Priority pill; null for none, undefined where nothing was. */
  readonly priority?: Priority | null;
}

/** How a row is drawn in one view, which no other view shares. */
interface RowState {
  /** Whether the row is open: it took focus and was not closed since. */
  open: boolean;
  /** Whether Pick a Time opened the native field, until it is set or left. */
  picking?: boolean;
  /** What that field opened holding, fixed as it opened, so a draw never writes over typing. */
  start?: string;
  /** Whether that field was typed in or picked from since it opened (backlog item 562). */
  edited?: boolean;
  /**
   * The press on an enabled Add under way, begun while that field was open: the press blurs the
   * field before its click, toward Add or, in WebKit, toward nothing, and Add takes the field as it
   * shows.
   */
  pressingAdd?: object;
  /**
   * What leaving that field does, held while such a press is under way: run once the press ends
   * without Add's click (released away from it, taken for a scroll, or a tap whose click never
   * came), dropped where Add sent.
   */
  leave?: () => void;
  /** Whether a send was tried while a required time was empty, which shows its error ink. */
  touched: boolean;
  /** Whether the last draw drew it open; undefined before its first. */
  drawn?: boolean;
}

/** A to-do's row open for editing in place (backlog item 755). */
interface Edit {
  readonly listId: string;
  /** The row's key. */
  readonly key: string;
  readonly uid: string;
  /** The to-do as the row opened: only what differs from it is written. */
  readonly opened: EditValues;
  readonly openedDue: Due;
  /** Its assignees and priority as its notes line held them when the row opened. */
  readonly held: { readonly assignees: readonly string[]; readonly priority?: Priority };
  draft: Draft;
}

/** An edit sent from a row that has closed, until it settles or the list next changes. */
interface Sent {
  state: 'sending' | 'failed' | 'uncertain';
  readonly since: number;
  /** What the row held, which a press on a refused one opens it on again. */
  readonly values: Draft;
  /** What the row shows in the to-do's place while the write is out. */
  readonly shown: EditShown;
  reason?: string;
  uncertainAt?: number;
}

/** A to-do's values as a row shows them while an edit of it is sent. */
export interface EditShown {
  readonly summary: string;
  readonly description: string | null;
  readonly due: Due;
  /** Its assignees as the edit sent them, where it changed them. */
  readonly assignees?: readonly string[];
  /** Its priority as the edit sent it, where it changed it; undefined inside for none. */
  readonly priority?: { readonly to: Priority | undefined };
}

/** How an edit sent from a row stands, for the row to say once it closed. */
export interface EditStatus {
  /** Its words, or empty while a send is young enough to say nothing. */
  readonly text: string;
  readonly error: boolean;
  /** What the row shows in place of the to-do's own values, while the write is out. */
  readonly shown?: EditShown;
}

/** What the view hands an open row. */
export interface EditRowOptions {
  /** A press on its ring: the view's check-off, which the row saves before. */
  readonly press: (ev: MouseEvent) => void;
  /** Whether the view draws the to-do's notes, and the row its notes field. */
  readonly notes: boolean;
  /** The line under the title at rest, drawn where the list keeps no dates. */
  readonly meta: TemplateResult | string;
}

/** How long a send goes unsaid before its row says Saving…, in ms. */
export const SAVING_SHOW_MS = 600;

/** Where a view draws an add row, for a view that draws more than one for a list. */
export interface AddRowPlace {
  /** Tells two rows of one list in one view apart; the list's id where omitted. */
  readonly key?: string;
  /** The due a fresh draft starts with, which counts as nothing chosen; none where omitted. */
  readonly due?: Due;
}

/** A list a Today section's row offers, and why it cannot take the section's to-dos. */
export interface SectionList {
  readonly list: ListModel;
  /** Why not, in words ("Groceries doesn't keep dates."); undefined where it can. */
  readonly reason?: string;
}

/**
 * A Today section's add row (backlog item 546): the section sets the day, and a chip the list,
 * which the card remembers for every section's row for as long as the page.
 */
export interface SectionPlace {
  /** Tells the row apart from the view's others. */
  readonly key: string;
  /** The section's name, which ends the field's: "Add to-do, Afternoon". */
  readonly name: string;
  /**
   * Today, at the period's next time or with no time for Any Time; none once a period has no full
   * hour left, where the row starts today and asks for a time (backlog item 575).
   */
  readonly due?: Due;
  /** Whether its to-dos have a time: Any Time's have none, and its row offers no time. */
  readonly timed: boolean;
  /** Every list that can add, in the rail's order, each with why it cannot take the section's. */
  readonly lists: readonly SectionList[];
}

/** A row's pill that opens one of the row's own menus. */
type Pill = 'date' | 'time' | 'list';

/** Why a section's draft is not sent as it stands: its time or day passed, or its list left. */
type Stale = 'time' | 'day' | 'list';

/** The days the date menu names, as local dates. */
export interface Presets {
  readonly today: Date;
  readonly tomorrow: Date;
  readonly weekend: Date;
  readonly nextWeek: Date;
}

/**
 * How long a press released with no click waits for one, in ms (`followPress`). A tap's click
 * comes a task or more after its release, with no delay where the page cannot zoom, as Home
 * Assistant's cannot.
 */
export const PRESS_CLICK_WAIT = 500;

/** The hours the time menu names, with the word for each (Apple Reminders' set). */
export const TIME_PRESETS = [
  [9, 'morning'],
  [12, 'noon'],
  [15, 'afternoon'],
  [18, 'evening'],
  [21, 'night'],
] as const satisfies ReadonlyArray<readonly [number, keyof TodoStrings]>;

/** The card's menus, which the add row's date and time menus are. */
const MENU_PARTS: MenuParts = {
  kind: 'todos',
  surface: 'layout-menu-surface',
  page: 'layout-menu-page',
};

/** What a card keeps of its add rows for as long as it is on the page, or put back on it. */
interface Book {
  /** Its drafts, by row. */
  readonly drafts: Map<string, Draft>;
  /**
   * The list its Today section rows last chose or sent to: the list every section's row starts on
   * where it takes the section's to-dos.
   */
  remembered?: string;
}

/**
 * Every card's book, by its token (`TodoHost.draftOwner`): the overlay's card writes into its
 * opener's, so a draft typed in either is the other's too. Held weakly, so a card's drafts go with
 * the card and its overlay rather than with any one view of it (RV1 finding 60); nothing is
 * stored, so a reload ends them.
 */
const books = new WeakMap<object, Book>();
/** What draws each card's add rows again, by card id, so a draft typed in one shows in the other. */
const redraws = new Map<string, Set<() => void>>();

/**
 * The days the date menu names on a day (Apple Reminders' set): today, tomorrow, the weekend's
 * first day, or today within it, and the first day of next week. Days are counted on the
 * calendar, so a clock change between them moves nothing.
 *
 * @param now - The moment
 * @param firstDay - The day weeks start on, 0 for Sunday
 * @param weekend - The weekend's days, 0 for Sunday, in any order (`TodoHost.weekendDays`)
 * @returns The days
 */
export function presets(now: Date, firstDay: number, weekend: readonly number[]): Presets {
  const y = Zone.year(now);
  const m = Zone.month(now);
  const d = Zone.date(now);
  const day = Zone.day(now);
  const ahead = (offset: number) => Zone.at(y, m, d + offset);
  // Today within the weekend, else the nearest weekend day ahead, which is the weekend's first
  // however the list is ordered: Saturday and Sunday come as `[0, 6]`.
  const toWeekend = weekend.length
    ? Math.min(...weekend.map((weekendDay) => (((weekendDay - day) % 7) + 7) % 7))
    : 0;
  return {
    today: ahead(0),
    tomorrow: ahead(1),
    weekend: ahead(toWeekend),
    nextWeek: ahead((firstDay - day + 7) % 7 || 7),
  };
}

/**
 * Follows a press on a control of the row to its end, and calls `ended` once then: the task after
 * its click, wherever the click lands; at once where the browser takes it for a scroll
 * (`pointercancel`); and `PRESS_CLICK_WAIT` after a release that brings no click. A press cannot
 * be taken to end with its release: in iOS WebKit, and often in Android Chromium, a tap's
 * `mousedown`, the blur it brings and its click come a task or more after its `pointerup`.
 *
 * @param pointerId - The pressing pointer
 * @param ended - What the end of the press does
 */
export function followPress(pointerId: number, ended: () => void): void {
  let wait: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(wait);
    document.removeEventListener('pointerup', released, true);
    document.removeEventListener('pointercancel', canceled, true);
    document.removeEventListener('click', clicked, true);
    ended();
  };
  const released = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    document.removeEventListener('pointerup', released, true);
    wait = setTimeout(end, PRESS_CLICK_WAIT);
  };
  const canceled = (ev: PointerEvent) => {
    if (ev.pointerId === pointerId) end();
  };
  // Heard on its way to its target, so the press ends a task later, after the target's handler.
  const clicked = () => {
    document.removeEventListener('click', clicked, true);
    clearTimeout(wait);
    wait = setTimeout(end, 0);
  };
  document.addEventListener('pointerup', released, true);
  document.addEventListener('pointercancel', canceled, true);
  document.addEventListener('click', clicked, true);
}

/**
 * Brings a pill a key reached wholly into its bar's view, clear of the fade: a browser scrolls a
 * focused element only out of hiding, and one half under the fade it leaves where it is. A pill a
 * pointer pressed stays where it is.
 *
 * @param ev - Focus arriving in the bar
 */
const revealPill = (ev: FocusEvent) => {
  const pill = ev.target as HTMLElement;
  if (pill === ev.currentTarget) return;
  // A press is left where it landed: scrolled under the pointer, its click would miss the pill.
  try {
    if (!pill.matches(':focus-visible')) return;
  } catch {
    // A browser that cannot tell keys from presses reveals every pill.
  }
  pill.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
};

/** Whether two drafts of a due say the same: both undated, or the same day and time. */
function sameDraft(a: DueDraft, b: DueDraft): boolean {
  if (!a.on || !b.on) return a.on === b.on;
  return a.date === b.date && a.timeOn === b.timeOn && (!a.timeOn || a.time === b.time);
}

/** What the row needs of the view it sits in. */
export interface AddRowParts {
  readonly session: Session;
  /** Opens the add form, seeded, beside a control; `added` is told once Home Assistant took it. */
  readonly openAdd: (seed: AddSeed, anchor: Element, added: (add: AddOperation) => void) => void;
  /** Opens a to-do's details on what its open row changed, unsaved, once the view drew it closed. */
  readonly openDetails?: (row: RowModel, seed: ItemSeed) => void;
  /**
   * A row is about to be drawn open or closed for editing, a new element in its place: the view's
   * rows play nothing for that draw, which is the row's own glide rather than a row leaving.
   */
  readonly swapping?: () => void;
  /**
   * Checks a to-do off by its row's key, as a press on its ring does: one whose ring was pressed
   * on its open row while its edit was sent, once the edit is confirmed.
   */
  readonly checkOff?: (key: string) => void;
  /** How many changes of the lists the view has seen, which a row left uncertain waits past. */
  readonly changes: () => number;
}

/** An add row, drawn with the rows its block draws above it. */
export type DrawAddRow = (drawn: readonly RowModel[]) => TemplateResult;

/** A view's add rows. */
export interface AddRows {
  /** A list's add row, with its pending rows under it. */
  render(list: ListModel, place?: AddRowPlace): DrawAddRow;
  /**
   * A Today section's add row, on the list its draft was begun on, else the one the card's
   * section rows last chose, else the first that takes the section's; none where no list can.
   */
  section(place: SectionPlace): DrawAddRow | undefined;
  /**
   * Whether a row holds a draft, a pending add or focus, which keeps it drawn past its section's
   * last hour.
   */
  busy(rowKey: string): boolean;
  /** Drops the pending rows left uncertain once the lists changed past them (spec §3.5). */
  prune(changes: number): void;
  /** Sizes the rows' fields to their words, where the browser cannot (`grow`). */
  updated(): void;
  /** A to-do's row open for editing, or undefined where it is not the one open. */
  edit(list: ListModel, row: RowModel, options: EditRowOptions): TemplateResult | undefined;
  /**
   * Opens a to-do's row for editing, the caret where the press was: in the title or the notes, the
   * date menu for the due line, the title's end otherwise. The row open before is saved first.
   */
  openEdit(list: ListModel, row: RowModel, ev: MouseEvent | undefined, notes: boolean): void;
  /** Whether a to-do's row is open for editing. */
  editing(): boolean;
  /** Saves the row open for editing and closes it, focus left where it is. */
  commitEdit(): void;
  /** How an edit sent from a to-do's row stands, by the row's key. */
  editStatus(key: string): EditStatus | undefined;
  /** Whether a press on a to-do's row opens it on an edit that was refused. */
  refused(key: string): boolean;
  /** Stops drawing again for the card's other views. */
  dispose(): void;
}

/**
 * Makes the add rows of one To-dos view.
 *
 * @param parts - The view's session and what the row reaches of it
 * @returns The rows
 */
export function createAddRows(parts: AddRowParts): AddRows {
  const { session } = parts;
  const { host, kit } = session;
  const { html, nothing } = kit.lit;
  const states = new Map<string, RowState>();
  let datePicker: { rowKey: string; field: HTMLButtonElement; discard: () => void } | undefined;
  const discardDatePicker = (rowKey: string) => {
    if (datePicker?.rowKey !== rowKey) return;
    datePicker.discard();
    datePicker = undefined;
  };
  const seeds = new Map<string, DueDraft>();
  /** The list each section's row was last drawn on, by row, which a draft begun there keeps. */
  const sectionLists = new Map<string, string>();
  /** Each section's row as last drawn, which a send reads its draft against. */
  const sectionPlaces = new Map<string, SectionPlace>();
  const pending = new Map<string, Pending[]>();
  /** The to-do rows open for editing, by row key (`editKey`); one at a time. */
  const edits = new Map<string, Edit>();
  /** The row open for editing, if one is. */
  let openKey: string | undefined;
  /** Edits sent from rows that closed, by the to-do's row key. */
  const sent = new Map<string, Sent>();
  const savingTimers = new Set<ReturnType<typeof setTimeout>>();
  /**
   * To-dos whose ring was pressed on their open row as its edit was sent: checked off once the edit
   * is confirmed (`AddRowParts.checkOff`), since the write holds the to-do until then.
   */
  const checkAfter = new Set<string>();
  /** Where a to-do's row stood before it opened or closed for editing, by its key: its glide. */
  const editGlides = new Map<string, { readonly height: number; readonly margin: string }>();
  /**
   * Presses under way outside the row open for editing: it is saved and closed once the last has
   * ended, so a row it would shrink never moves out from under the press.
   */
  let outside = 0;
  /** Where a row opening or closing in this draw stood before it, its glide's start. */
  const glideFrom = new Map<string, { readonly height: number; readonly margin: string }>();
  /** The glide each row plays, which a later one replaces. */
  const glides = new WeakMap<Element, Animation>();
  /** Set while the row puts focus back itself after closing, which must not open it again. */
  let quietFocus = false;
  /**
   * The presses under way in a row, each from its pointerdown until just after its click
   * (`followPress`). WebKit focuses no button pressed, so a press on a button blurs the title with
   * nothing named to take focus; a row closed then would draw the button away before its click
   * lands.
   */
  let pressing = 0;
  /** A row that opened, to bring clear of its pane's fade once no press is under way (`reveal`). */
  let opened: HTMLElement | undefined;
  /**
   * Set while a key is handled in the time field, until the task after it. Chromium fires
   * `change` inside the key's own handling: typing 09:30 reads 09:03 after its third key.
   * A value with no key behind it is one the browser's picker chose.
   */
  let typing = false;
  let typingTimer: ReturnType<typeof setTimeout> | undefined;
  /** Notes a key in a native field, in the capture phase, before the field handles it. */
  const keyed = () => {
    typing = true;
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      typing = false;
    }, 0);
  };

  const cardId = host.cardId;
  const redraw = () => host.requestUpdate();
  if (!redraws.has(cardId)) redraws.set(cardId, new Set());
  redraws.get(cardId)!.add(redraw);

  const empty = (): DueDraft => draftOf(NO_DUE, new Date());
  const seedOf = (rowKey: string) => seeds.get(rowKey) ?? empty();
  /** The book of the card that owns these rows, read anew as the overlay's frame may change. */
  const book = (): Book => {
    const owner = host.draftOwner;
    let kept = books.get(owner);
    if (!kept) {
      kept = { drafts: new Map() };
      books.set(owner, kept);
    }
    return kept;
  };
  const draftOfRow = (rowKey: string): Draft =>
    edits.get(rowKey)?.draft ??
    book().drafts.get(rowKey) ?? { title: '', notes: '', due: seedOf(rowKey) };
  const stateOf = (rowKey: string): RowState => {
    let state = states.get(rowKey);
    if (!state) {
      state = { open: false, touched: false };
      states.set(rowKey, state);
    }
    return state;
  };
  /** Whether a draft holds anything a viewer typed or chose. */
  const holds = (rowKey: string, draft = draftOfRow(rowKey)) =>
    !!(
      draft.title ||
      draft.notes ||
      !sameDraft(draft.due, seedOf(rowKey)) ||
      draft.assignees?.length ||
      (draft.priority !== undefined && draft.priority !== null)
    );

  /** Draws the card's add rows again, here and in its other views. */
  const redrawAll = () => {
    host.requestUpdate();
    for (const other of redraws.get(host.cardId) ?? []) if (other !== redraw) other();
  };

  /**
   * Changes a row's draft and draws it again, here and in the card's other views; a draft back to
   * nothing is let go.
   *
   * @param rowKey - The row
   * @param change - What changes
   */
  const write = (rowKey: string, change: Partial<Draft>) => {
    const edit = edits.get(rowKey);
    if (edit) {
      edit.draft = { ...edit.draft, ...change };
      host.requestUpdate();
      return;
    }
    let next: Draft = { ...draftOfRow(rowKey), ...change };
    const begunOn = sectionLists.get(rowKey);
    if (begunOn && !next.listId) next = { ...next, listId: begunOn };
    if (holds(rowKey, next)) book().drafts.set(rowKey, next);
    else book().drafts.delete(rowKey);
    redrawAll();
  };
  const clear = (rowKey: string) => {
    discardDatePicker(rowKey);
    write(rowKey, {
      title: '',
      notes: '',
      due: seedOf(rowKey),
      assignees: undefined,
      priority: undefined,
    });
    const state = stateOf(rowKey);
    state.picking = undefined;
    state.touched = false;
    state.pressingAdd = undefined;
    state.leave = undefined;
  };

  /**
   * Follows a press on Add that began while a native field was open, to its end (`followPress`).
   * Where Add's click sent, the field was taken; otherwise what leaving the field held runs then,
   * as it would have on the blur.
   *
   * @param rowKey - The row
   * @param pointerId - The pressing pointer
   */
  const followAddPress = (rowKey: string, pointerId: number) => {
    const state = stateOf(rowKey);
    const press = {};
    state.pressingAdd = press;
    followPress(pointerId, () => {
      if (state.pressingAdd !== press) return;
      state.pressingAdd = undefined;
      const leave = state.leave;
      state.leave = undefined;
      leave?.();
    });
  };

  /** An icon; one standing alone for a pill's words carries them as its tooltip. */
  const svg = (path: string, cls = 'todo-icon', tip?: string) =>
    html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      ${tip === undefined ? nothing : kit.lit.svg`<title>${tip}</title>`}
      <path d=${path}></path>
    </svg>`;
  /** A date menu row's calendar, the day of the month written in it. */
  const dayIcon = (day: number) =>
    html`<svg
      class="todo-icon todo-add-day"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d=${ICON_DAY}></path>
      <text x="12" y="17.6" text-anchor="middle">${day}</text>
    </svg>`;
  /** A time menu row's clock, its hour hand on the hour. */
  const clockIcon = (hour: number) => {
    const angle = ((hour % 12) / 12) * 2 * Math.PI;
    const x = (12 + 4.6 * Math.sin(angle)).toFixed(1);
    const y = (12 - 4.6 * Math.cos(angle)).toFixed(1);
    return html`<svg
      class="todo-icon todo-add-clock"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="8.6"></circle>
      <path d=${`M12 12V5.8M12 12L${x} ${y}`}></path>
    </svg>`;
  };

  /** The row's element for a key, once drawn, never a copy of it playing its way out. */
  const rowOf = (rowKey: string) =>
    [
      ...(host
        .root()
        ?.querySelectorAll<HTMLElement>(`.todo-add-row[data-row="${CSS.escape(rowKey)}"]`) ?? []),
    ].find((row) => !leaving(row)) ?? null;

  /**
   * Writes a draft's title and notes into the row's fields, where they are drawn. Lit sets a field
   * only when the value it drew last changes, and text typed and sent before the card drew again
   * never was drawn, so emptying the draft alone would leave it in the field.
   *
   * @param rowKey - The row
   */
  const fillFields = (rowKey: string) => {
    const draft = draftOfRow(rowKey);
    const row = rowOf(rowKey);
    const title = row?.querySelector<HTMLTextAreaElement>('.todo-add-field');
    const notes = row?.querySelector<HTMLTextAreaElement>('.todo-add-notes');
    if (title) {
      title.value = draft.title;
      grow(title);
    }
    if (notes) {
      notes.value = draft.notes;
      grow(notes);
    }
  };

  /**
   * Puts focus on a part of a row once the card drew: its title field by default.
   *
   * @param rowKey - The row
   * @param selector - The part
   * @param picker - Whether to open the field's picker too, where the browser offers one
   * @param quiet - Whether the row stays closed as focus lands, as after Escape or Cancel
   * @param at - Where the caret goes in a text field; its end where omitted
   */
  const focusLater = (
    rowKey: string,
    selector = '.todo-add-field',
    picker = false,
    quiet = false,
    at?: number,
  ) => {
    void Promise.resolve().then(() => {
      const target = rowOf(rowKey)?.querySelector<HTMLInputElement>(selector);
      quietFocus = quiet;
      target?.focus();
      quietFocus = false;
      if (at !== undefined && target instanceof HTMLTextAreaElement) {
        const caret = Math.min(at, target.value.length);
        target.setSelectionRange(caret, caret);
      }
      if (!picker) return;
      try {
        target?.showPicker?.();
      } catch {
        // Without a user's press or support, the field alone takes the value.
      }
    });
  };

  /** Opens a row's date, time or list menu once the card drew, as a key on its button does. */
  const openLater = (rowKey: string, which: Pill) => {
    void Promise.resolve().then(() =>
      rowOf(rowKey)?.querySelector<HTMLElement>(`.todo-picker[data-picker="${which}"]`)?.click(),
    );
  };

  /**
   * A row's due with a time chosen, or none; a Today section's row sets the day, so its draft moves
   * onto today, where one left from an earlier day would otherwise go there (backlog item 546).
   *
   * @param rowKey - The row
   * @param timeOn - Whether it has a time
   * @param time - The time, `HH:MM`, or empty
   * @returns The due
   */
  const timedOn = (rowKey: string, timeOn: boolean, time: string): DueDraft => ({
    ...draftOfRow(rowKey).due,
    timeOn,
    time,
    ...(sectionPlaces.has(rowKey) && { on: true, date: dateValue(new Date()) }),
  });

  /** Whether a list keeps a date only with a time (mask 103). */

  /**
   * Whether a row is a Today period's past the period's last full hour, which has no time of its
   * own to start at, so its to-do needs one chosen or it would land under Any Time (backlog item
   * 575).
   *
   * @param rowKey - The row
   * @returns Whether it is
   */
  const pastLastHour = (rowKey: string) => {
    const place = sectionPlaces.get(rowKey);
    return !!place?.timed && place.due === undefined;
  };

  /**
   * Whether a dated draft's time menu asks for a time, offering no "No time", and says so with
   * Required: its list keeps a date only with a time, or the row is past its last full hour.
   *
   * @param list - The row's list
   * @param rowKey - The row
   * @returns Whether it does
   */
  const asksTime = (list: ListModel, rowKey: string) => requiresTime(list) || pastLastHour(rowKey);

  /** A draft's time as set, `HH:MM`, or empty. */
  const setTime = (due: DueDraft, list: ListModel) =>
    list.keeps.time && (due.timeOn || requiresTime(list)) && /^\d{2}:\d{2}$/.test(due.time)
      ? due.time
      : '';

  /** Whether the time input's value is whole, as its type gives it. */
  const wholeTime = (value: string) => /^\d{2}:\d{2}$/.test(value);

  /**
   * What the time input opens holding: the draft's time where it has one, else the hour
   * `startTime` gives on the draft's day. WebKit keeps a field's value empty, with no `input`,
   * until every part of it is set, and draws the parts not set as a placeholder: a time typed into
   * an empty field read "09:30 PM" with its PM never set, and was never taken (measured in Safari
   * 27.2). A field that opens whole stays whole whatever is typed into it.
   *
   * @param list - The list
   * @param rowKey - The row
   * @returns Its value, whole
   */
  const startOf = (list: ListModel, rowKey: string) => {
    const due = draftOfRow(rowKey).due;
    const now = Date.now();
    const day = due.on && due.date ? due.date : dateValue(new Date(now));
    return setTime(due, list) || startTime(day, now);
  };

  /** A draft's due as the list keeps it, dated whatever its time, for the form it carries into. */
  const shownDue = (draft: Draft, list: ListModel): Due => {
    const [y, m, d] = draft.due.date.split('-').map(Number);
    if (!y || !draft.due.on) return NO_DUE;
    const time = setTime(draft.due, list);
    if (time) {
      const [hh, mm] = time.split(':').map(Number);
      return { kind: 'datetime', at: Zone.at(y, m - 1, d, hh, mm).getTime() };
    }
    return { kind: 'date', y, m, d };
  };

  /** A day's words on the date button: Today, Tomorrow, "Sat, Dec 5", or Overdue and the day. */
  const dateWords = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    const due: Due = { kind: 'date', y, m, d };
    const clock = session.clock();
    const state = dueState(due, true, clock.now);
    if (state.overdue) {
      return { text: dueText(due, state, clock, session.strings()), overdue: true };
    }
    const day = Zone.at(y, m - 1, d);
    const days = daysFrom(day, clock.now);
    const text =
      days === 0 || days === 1
        ? relativeDay(clock.language, days)
        : shortDate(day, clock.language, clock.now);
    return { text, overdue: false };
  };

  /** A time of day, `HH:MM`, in the card's hour cycle. */
  const timeWords = (time: string) => {
    const [hh, mm] = time.split(':').map(Number);
    return timeText(Zone.at(2026, 0, 1, hh, mm).getTime(), session.clock());
  };

  /**
   * Sends a row's draft (spec §7.6): the title, and its notes and due where the list keeps them,
   * a pending row under the field until the item lands. Return in the title keeps the row open,
   * emptied, its title focused, for the next one; Add and Ctrl or Cmd+Return close it, as Cancel
   * does, focus going back to the closed title for a key and staying where a press put it. Nothing
   * where the title is empty; where a required time is, its menu opens instead.
   *
   * @param list - The list
   * @param rowKey - The row
   * @param close - How Add or Ctrl+Return asked to close the row; it stays open where omitted
   */
  const send = (list: ListModel, rowKey: string, close?: 'key' | 'press') => {
    // A native field still open is sent as it shows, whether or not anything was typed in it; a
    // press that blurred it ends here, what leaving it held with it.
    const pressed = stateOf(rowKey);
    pressed.pressingAdd = undefined;
    pressed.leave = undefined;
    session.seeNow();
    takeTyped(rowKey);
    const draft = draftOfRow(rowKey);
    const state = stateOf(rowKey);
    const title = draft.title.trim();
    const ops = session.consumer.ops;
    if (!ops || host.inert() || !list.can.add) return;
    if (!title) {
      focusLater(rowKey);
      return;
    }
    // A section's draft whose time or day passed, or whose list stopped taking it, waits for the
    // viewer to choose again: its note says why, and its chip opens (backlog item 546).
    const place = sectionPlaces.get(rowKey);
    const stale = place && staleFor(list, rowKey, draft, place)?.kind;
    if (stale) {
      state.touched = true;
      host.requestUpdate();
      if (stale === 'day') focusLater(rowKey, '.todo-add-info');
      else openLater(rowKey, stale);
      return;
    }
    // A list that keeps a date only with a time asks for one only once a day is set (`dueFrom`
    // returns null); undated, its to-do is sent with no due, as any list's is.
    const due = dueFrom(draft.due, list);
    if (due === null || (pastLastHour(rowKey) && due.kind !== 'datetime')) {
      state.touched = true;
      host.requestUpdate();
      openLater(rowKey, 'time');
      return;
    }
    if (sectionLists.has(rowKey)) book().remembered = list.id;
    const notes = list.keeps.notes ? draft.notes.trim() : '';
    // On a card that reads the notes line, a line typed into new notes stays notes (backlog item
    // 817); the assignee and priority picked go in the line, on a list that takes them (847).
    const written = () =>
      addData(
        due,
        notesToSend(
          null,
          {
            body: notes || null,
            ...(list.assigns && { assignees: assigneesTo(draft.assignees) }),
            ...(list.prioritizes && draft.priority && { priority: draft.priority }),
          },
          list.keeps.notes,
        ),
      );
    let fields = written();
    const sent = { summary: title, due, description: null as string | null };
    const own = matcherFor(sent);
    const s = session.strings();
    // The row first: the coordinator tells of the add before `add` returns, a refusal included.
    const entry: Pending = {
      title,
      notes: draft.notes,
      due: draft.due,
      listId: list.id,
      timeChosen: draft.timeChosen,
      assignees: draft.assignees,
      priority: draft.priority,
      own,
    };
    pending.set(rowKey, [...(pending.get(rowKey) ?? []), entry]);
    entry.add = ops.add({
      listId: list.id,
      title,
      ...fields,
      compose: () => {
        session.seeNow();
        fields = written();
        sent.description = (fields.data.description as string | undefined) ?? null;
        return fields;
      },
      matches: own,
      gate: limitedGate(
        session.host.hass(),
        list.id,
        () => fields.data.description,
        session.gate(list.id),
      ),
      onChange: (add) => {
        const left = (pending.get(rowKey) ?? []).filter((each) => each !== entry);
        // Home Assistant's yes ends it, or once its wait is over its item, as that stands now.
        const over = add.outcome === 'unknown' || add.outcome === 'unconfirmed';
        const landed = () =>
          ops.list(list.id)?.items.some((item) => item.uid === add.uid && own(item));
        if (add.outcome === 'confirmed' || (over && landed())) {
          pending.set(rowKey, left);
        } else if (add.outcome === 'rejected' || add.outcome === 'blocked') {
          entry.failed = reasonText(add.reason, session.strings());
          // Said on the opener once the full-size card that sent it has closed.
          session.announce(
            `${title}: ${fill(session.strings().saveFailed, { reason: entry.failed })}`,
          );
        } else if (over && entry.uncertainAt === undefined) {
          entry.uncertainAt = parts.changes() + 1;
          session.announce(`${title}: ${session.strings().notConfirmed}`);
        }
        host.requestUpdate();
      },
    });
    if (entry.failed === undefined) host.announce(session.inDirection(`${title}: ${s.adding}`));
    clear(rowKey);
    state.open = !close;
    fillFields(rowKey);
    if (close !== 'press') focusLater(rowKey, undefined, false, !!close);
  };

  /**
   * Closes a row and lets its draft go, as Cancel does. Focus goes back to the closed title for a
   * key, quietly; a press leaves it where the press put it.
   *
   * @param rowKey - The row
   * @param keyed - Whether a key rather than a press asked for it
   */
  const cancel = (rowKey: string, keyed: boolean) => {
    clear(rowKey);
    stateOf(rowKey).open = false;
    fillFields(rowKey);
    if (keyed) focusLater(rowKey, undefined, false, true);
  };

  /**
   * Keys anywhere in the row but its menus: Ctrl or Cmd+Return sends, and Escape steps back one
   * level, a native picker first, then the draft, then the row; past that it goes on to whatever
   * holds the row. A menu's keys are its own (`menuKeys`).
   *
   * @param list - The list
   * @param rowKey - The row
   * @param ev - The key
   */
  const rowKeys = (list: ListModel, rowKey: string, ev: KeyboardEvent) => {
    if ((ev.target as Element).closest?.('dialog')) return;
    const edit = edits.get(rowKey);
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) {
      ev.preventDefault();
      if (edit) commitEdit('key');
      else send(list, rowKey, 'key');
      return;
    }
    if (ev.key !== 'Escape') return;
    const state = stateOf(rowKey);
    if (edit) {
      // A native picker first, then the whole edit, which is let go.
      ev.preventDefault();
      ev.stopPropagation();
      if (state.picking) {
        state.picking = undefined;
        host.requestUpdate();
        focusLater(rowKey);
        return;
      }
      closeEdit(rowKey);
      focusBody(edit.key);
      return;
    }
    let closed = false;
    if (state.picking) {
      state.picking = undefined;
    } else if (holds(rowKey)) {
      clear(rowKey);
      fillFields(rowKey);
    } else if (state.open) {
      state.open = false;
      closed = true;
    } else return;
    ev.preventDefault();
    ev.stopPropagation();
    host.requestUpdate();
    focusLater(rowKey, undefined, false, closed);
  };

  /**
   * A menu's keys: the arrows, Home and End move between its rows, wrapping, as the card's layout
   * menu does; Escape is the dialog's own, and goes no further, so nothing around the row also
   * steps back.
   *
   * @param ev - The key
   */
  const menuKeys = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      return;
    }
    const rows = [
      ...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.layout-menu-row'),
    ];
    const at = rows.indexOf(ev.target as HTMLElement);
    let next: number;
    switch (ev.key) {
      case 'ArrowDown':
        next = at < 0 ? 0 : (at + 1) % rows.length;
        break;
      case 'ArrowUp':
        next = at < 0 ? rows.length - 1 : (at - 1 + rows.length) % rows.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = rows.length - 1;
        break;
      default:
        return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    rows[next]?.focus();
  };

  /**
   * Closes a row focus has left, unless a pointer is still pressing in it or one of its menus is
   * open. A draft is drawn open whatever this says, so leaving one keeps it in view.
   *
   * @param row - The row
   * @param state - How it is drawn
   */
  const leave = (row: HTMLElement, state: RowState) => {
    const rowKey = row.dataset.row;
    if (datePicker && datePicker.rowKey === rowKey) return;
    if (rowKey !== undefined && edits.has(rowKey)) {
      if (pressing > 0 || outside > 0) return;
      if (row.contains((row.getRootNode() as ShadowRoot).activeElement)) return;
      if (row.querySelector('dialog[open]')) return;
      if (openKey === rowKey) commitEdit('leave');
      return;
    }
    if (pressing > 0 || !state.open) return;
    if (row.contains((row.getRootNode() as ShadowRoot).activeElement)) return;
    // A menu of the row's own is open, whatever focus says.
    if (row.querySelector('dialog[open]')) return;
    state.open = false;
    host.requestUpdate();
  };

  /**
   * Heard as a Priority or Assigned to menu closes (`kit.menu.choice`), whose close does not
   * bubble: once the menu put focus back, the row closes if focus is elsewhere, as after its own
   * menus (`menu`).
   *
   * @param state - How the row is drawn
   * @returns The listener, heard on the way down
   */
  const choiceClosed = (state: RowState) => ({
    capture: true,
    handleEvent: (ev: Event) => {
      if (!(ev.target as Element).classList?.contains('choice-menu')) return;
      const row = ev.currentTarget as HTMLElement;
      setTimeout(() => leave(row, state), 0);
    },
  });

  /**
   * Picks a menu's row: the menu closes as the card's do, and a key's pick puts focus back on the
   * button that opened it once the card drew.
   *
   * @param ev - The row's click
   * @param rowKey - The add row
   * @param which - Which menu
   * @param run - What the row does
   */
  const pick = (ev: MouseEvent, rowKey: string, which: Pill, run: () => void) => {
    ev.stopPropagation();
    const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
    if (dialog) kit.menu.closeMenu(dialog, 'picked', ev.detail > 0);
    run();
    if (ev.detail === 0 && !stateOf(rowKey).picking && datePicker?.rowKey !== rowKey) {
      focusLater(rowKey, `.todo-picker[data-picker="${which}"]`);
    }
  };

  /** A menu's row: its icon, its word, what it means at its end, and a check where chosen. */
  const choice = (
    chosen: boolean,
    icon: TemplateResult | typeof nothing,
    word: string,
    hint: string,
    onPick: (ev: MouseEvent) => void,
    name = word,
  ) =>
    html`<button
      type="button"
      class=${chosen ? 'layout-menu-row todo-add-choice selected' : 'layout-menu-row todo-add-choice'}
      aria-pressed=${chosen ? 'true' : 'false'}
      aria-label=${name}
      ?autofocus=${chosen}
      @click=${onPick}
    >
      ${icon}<span class="layout-menu-label">${word}</span><span class="todo-add-hint">${hint}</span
      ><span class="todo-add-mark">${chosen ? svg(ICON_CHECK, 'layout-menu-check') : nothing}</span>
    </button>`;

  /**
   * A menu around its rows: a native `<dialog>`, as the card's toolbar menus are. Once it closed,
   * and the card's menus put focus where it goes after one, the row closes if focus is elsewhere.
   */
  const menu = (rowKey: string, which: Pill, label: string, rows: TemplateResult) =>
    html`<dialog
      class="layout-menu todo-add-menu"
      data-menu=${which}
      tabindex="-1"
      aria-label=${label}
      @pointerdown=${(ev: Event) => ev.stopPropagation()}
      @click=${kit.menu.closeOnPressOutside}
      @keydown=${menuKeys}
      @close=${() => {
        // After the card's own close listener, which this one is drawn before.
        setTimeout(() => {
          const row = rowOf(rowKey);
          if (row) leave(row, stateOf(rowKey));
        }, 0);
      }}
    >
      <div
        class="layout-menu-list"
        role="group"
        aria-label=${label}
        ${kit.fade.edges({ axis: 'y' })}
      >
        ${rows}
      </div>
      <span class="layout-menu-surface" aria-hidden="true"></span>
      <span class="layout-menu-page" aria-hidden="true"></span>
    </dialog>`;

  /**
   * Sets a draft's date, its time kept; a list that needs a time opens its time menu next.
   *
   * @param list - The list
   * @param rowKey - The row
   * @param date - The date, `YYYY-MM-DD`
   */
  const setDate = (list: ListModel, rowKey: string, date: string) => {
    const draft = draftOfRow(rowKey);
    stateOf(rowKey).picking = undefined;
    write(rowKey, { due: { ...draft.due, on: true, date } });
    if (requiresTime(list) && !setTime(draft.due, list)) openLater(rowKey, 'time');
  };

  const dateFieldOf = (rowKey: string) =>
    rowOf(rowKey)?.querySelector<HTMLButtonElement>('.todo-picker[data-picker="date"]');

  /** The date pill stays mounted as the picker borrows focus, even on an empty row. */
  const openDatePicker = (
    list: ListModel,
    rowKey: string,
    value: string,
    openerRect: DOMRectReadOnly,
  ) => {
    const field = dateFieldOf(rowKey);
    if (!field || datePicker) return;
    let chosen: string | undefined;
    const discard = host.openDatePicker(
      field,
      value,
      (day) => {
        chosen = day;
      },
      () => {
        datePicker = undefined;
        // The next menu must not take focus until the picker has finished closing.
        if (chosen && field.isConnected) setDate(list, rowKey, chosen);
      },
      openerRect,
      modality.keyboard,
    );
    if (discard) datePicker = { rowKey, field, discard };
  };

  /** The date menu: No date, the four days, then Pick a Date…, the chosen one checked. */
  const dateMenu = (list: ListModel, rowKey: string, draft: Draft) => {
    const s = session.strings();
    const language = host.language();
    const now = Date.now();
    const days = presets(new Date(now), host.firstDayOfWeek(), host.weekendDays());
    const named = [
      [relativeDay(language, 0), days.today],
      [relativeDay(language, 1), days.tomorrow],
      [s.thisWeekend, days.weekend],
      [s.nextWeek, days.nextWeek],
    ] as const;
    const chosen = draft.due.on ? draft.due.date : '';
    const own = !!chosen && !named.some(([, day]) => dateValue(day) === chosen);
    const [y, m, d] = chosen.split('-').map(Number);
    return menu(
      rowKey,
      'date',
      session.ha('ui.components.todo.item.due', 'Due date'),
      html`${choice(!chosen, nothing, s.noDate, '', (ev) =>
          pick(ev, rowKey, 'date', () =>
            write(rowKey, {
              due: { ...draftOfRow(rowKey).due, on: false, timeOn: false, time: '' },
            }),
          ),
        )}<span class="todo-add-sep" role="separator"></span>${named.map(([word, day]) =>
          choice(
            dateValue(day) === chosen,
            dayIcon(Zone.date(day)),
            word,
            shortDate(day, language, now),
            (ev) => pick(ev, rowKey, 'date', () => setDate(list, rowKey, dateValue(day))),
            session.inDirection(`${word}, ${dayName(day, language)}`),
          ),
        )}<span class="todo-add-sep" role="separator"></span>${choice(
          own,
          svg(ICON_DOTS),
          s.pickDate,
          own ? shortDate(Zone.at(y, m - 1, d), language, now) : '',
          (ev) => {
            const openerRect = (ev.currentTarget as HTMLButtonElement).getBoundingClientRect();
            pick(ev, rowKey, 'date', () => openDatePicker(list, rowKey, chosen, openerRect));
          },
        )}`,
    );
  };

  /** The time menu: No time where the time may go, the five hours, then Pick a Time…. */
  const timeMenu = (list: ListModel, rowKey: string, draft: Draft) => {
    const s = session.strings();
    const chosen = setTime(draft.due, list);
    const hours = TIME_PRESETS.map(([hour, word]) => ({
      value: `${String(hour).padStart(2, '0')}:00`,
      hour,
      word: s[word] as string,
    }));
    const own = !!chosen && !hours.some((each) => each.value === chosen);
    const set = (time: string) => () => {
      stateOf(rowKey).touched = false;
      write(rowKey, { due: timedOn(rowKey, true, time), timeChosen: true });
    };
    return menu(
      rowKey,
      'time',
      s.time,
      html`${
          asksTime(list, rowKey)
            ? nothing
            : html`${choice(!chosen, nothing, s.noTime, '', (ev) =>
                  pick(ev, rowKey, 'time', () =>
                    write(rowKey, { due: timedOn(rowKey, false, ''), timeChosen: true }),
                  ),
                )}<span class="todo-add-sep" role="separator"></span>`
        }${hours.map(({ value, hour, word }) =>
          choice(
            value === chosen,
            clockIcon(hour),
            word,
            laidOut(timeWords(value)),
            (ev) => pick(ev, rowKey, 'time', set(value)),
            session.inDirection(`${word}, ${timeWords(value)}`),
          ),
        )}<span class="todo-add-sep" role="separator"></span>${choice(
          own,
          svg(ICON_DOTS),
          s.pickTime,
          own ? laidOut(timeWords(chosen)) : '',
          (ev) =>
            pick(ev, rowKey, 'time', () => {
              const state = stateOf(rowKey);
              state.picking = true;
              state.start = startOf(list, rowKey);
              state.edited = false;
              host.requestUpdate();
              focusLater(rowKey, '.todo-add-time', true);
            }),
        )}`,
    );
  };

  /**
   * A pill that opens one of the row's menus (backlog item 847): its icon, then its words where it
   * holds a value, or where it is Add Date. Any other pill holding nothing is its icon alone, named
   * and titled by what it offers.
   *
   * @param rowKey - The row
   * @param which - Which menu it opens
   * @param cls - Its classes
   * @param icon - Its icon's path, or what stands in its place, as an assignee's face does
   * @param words - Its words; none for an icon alone
   * @param extra - Its name, its title, and how it stands
   * @returns The pill
   */
  const pickerButton = (
    rowKey: string,
    which: Pill,
    cls: string,
    icon: string | TemplateResult,
    words: TemplateResult | string | undefined,
    extra: { label?: string; title?: string; invalid?: boolean; describedBy?: string } = {},
  ) =>
    html`<button
      type="button"
      class=${words === undefined ? `${cls} todo-picker-bare` : cls}
      data-picker=${which}
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-label=${extra.label ?? nothing}
      aria-invalid=${extra.invalid ? 'true' : nothing}
      aria-describedby=${extra.describedBy ?? nothing}
      title=${extra.title ?? nothing}
      @click=${(ev: MouseEvent) => {
        const dialog = rowOf(rowKey)?.querySelector<HTMLDialogElement>(
          `dialog[data-menu="${which}"]`,
        );
        if (dialog) kit.menu.press(ev, dialog, host.inert(), MENU_PARTS);
      }}
    >
      ${typeof icon === 'string' ? svg(icon) : icon}${
        words === undefined ? nothing : html`<span class="todo-picker-words">${words}</span>`
      }${cls.includes('todo-picker-clears') ? pillX() : nothing}
    </button>`;

  /** A set pill's ×, drawn at its end in its ink; the button over it takes the press. */
  const pillX = () => svg(ICON_CLOSE, 'todo-pill-x');

  /**
   * A pill that can be cleared, and its × while it holds a value (DESIGN A29): the pill draws the
   * × at its end, in its own ink (`pillX`), and a button of its own, named Clear and the pill's
   * field, lies over it and takes the pill back to unset as the menu's first row does, focus going
   * back to the pill. The button follows the pill in the bar, so the pill stays the element focus
   * is on as its value comes and goes, and the bar keeps one child per pill.
   *
   * @param rowKey - The row
   * @param pill - The pill
   * @param clears - What its × clears, or nothing while it holds nothing that can be cleared
   * @returns The pill, and its × where it has one
   */
  const clearable = (
    rowKey: string,
    pill: TemplateResult | typeof nothing,
    clears?: { readonly field: string; readonly focus: string; readonly run: () => void },
  ) => {
    if (pill === nothing) return nothing;
    const name = clears
      ? session.inDirection(`${session.ha('ui.common.clear', 'Clear')}, ${clears.field}`)
      : '';
    // One template whether the × is drawn or not, so the pill is never drawn anew.
    return html`${pill}${
      clears
        ? html`<button
            type="button"
            class="todo-pill-clear"
            aria-label=${name}
            title=${name}
            @click=${() => {
              clears.run();
              focusLater(rowKey, clears.focus);
            }}
          ></button>`
        : nothing
    }`;
  };

  /**
   * What a row's Priority and Assigned to pills show and offer (backlog item 847), as the details'
   * Assigned to and Priority do (DESIGN §3, backlog item 849): whom it holds that the card
   * recognizes, once each in the order the line names them; its priority; and which of the two its
   * list offers here.
   *
   * @param list - The row's list
   * @param draft - What the row holds
   * @param held - What the to-do held as the row opened; nothing for a new one
   * @param locked - Whether a newer version's line stands in its notes, which is left alone
   * @returns What the pills need
   */
  const rosterTokens = () => {
    const roster = session.model().notesLine?.roster;
    return {
      tokens: roster?.people.map((person) => person.token) ?? [],
      canonical: (token: string) => (roster ? canonicalToken(roster, token) : token),
    };
  };

  /**
   * Whom an edit gives a to-do ({@link assigneesSent}); undefined where nothing was picked.
   *
   * @param picked - The draft's pick
   * @param held - The to-do's assignees as its line names them
   * @returns The assignees to write
   */
  const assigneesTo = (
    picked: readonly string[] | undefined,
    held: readonly string[] = [],
  ): readonly string[] | undefined => {
    if (picked === undefined) return undefined;
    return assigneesSent(session.model().notesLine?.roster, picked, held);
  };

  const picksOf = (
    list: ListModel,
    draft: Draft,
    held: Edit['held'] = { assignees: [] },
    locked = false,
  ) => {
    const { tokens, canonical } = rosterTokens();
    const raw = draft.assignees ?? held.assignees;
    return {
      tokens,
      people: [...new Set(raw.map(canonical).filter((token) => tokens.includes(token)))],
      // Kept with every pick, so one hidden from this viewer stays even if they see them by the time
      // the row is sent.
      unknown: raw.filter((token) => !tokens.includes(canonical(token))),
      level: draft.priority !== undefined ? (draft.priority ?? undefined) : held.priority,
      offersAssignees: !locked && !!list.assigns && !!session.model().notesLine?.offersAssignees,
      offersPriority: !locked && !!list.prioritizes,
    };
  };

  /**
   * A row's Priority and Assigned to pills, in the details' order (backlog item 847), each the
   * card's one dropdown (`kit.menu.choice`, backlog item 843): its icon alone while nothing is
   * picked, and its value once something is, the priority's marks or an assignee's face standing
   * in for its icon. Priority offers None, a line, then Low, Medium and High; Assigned to None, a
   * line, then every profile with its face and name in the card's order. Assigned to takes any
   * number (backlog item 849): a press adds or takes off a profile, the menu staying open and the
   * order they were picked in kept, and None takes everyone off; one shows her face and name, several
   * their faces, every name in the pill's name and tooltip.
   *
   * @param rowKey - The row
   * @param picks - What they show
   * @returns The pills, each with its menu
   */
  const pickPills = (rowKey: string, picks: ReturnType<typeof picksOf>) => {
    const s = session.strings();
    const words = [s.priorityLow, s.priorityMedium, s.priorityHigh];
    const levels: readonly Priority[] = [1, 2, 3];
    const id = `todo-pill-${encodeId(rowKey)}`;
    const pill = (which: 'priority' | 'assignees', set: boolean, more = '') =>
      [
        'todo-picker',
        `todo-picker-${which}`,
        set ? 'is-set todo-picker-clears' : 'todo-picker-bare',
        more,
      ]
        .filter(Boolean)
        .join(' ');
    const level = picks.level;
    const priority = !picks.offersPriority
      ? nothing
      : kit.menu.choice({
          id: `${id}-priority`,
          name: s.priority,
          options: [
            { key: '', label: s.priorityNone, selected: level === undefined },
            ...levels.map((each, at) => ({
              key: String(each),
              label: words[each - 1],
              lead: html`<span class="todo-add-marks">${priorityMarks(session, each)}</span>`,
              selected: level === each,
              lineBefore: at === 0,
            })),
          ],
          pick: (key) => write(rowKey, { priority: key ? (Number(key) as Priority) : null }),
          trigger:
            level === undefined
              ? {
                  className: pill('priority', false),
                  content: svg(ICON_PRIORITY, 'todo-icon', s.priority),
                  label: `${s.priority}, ${s.priorityNone}`,
                }
              : {
                  className: pill('priority', true),
                  content: html`${priorityMarks(session, level)}<span class="todo-picker-words"
                      >${words[level - 1]}</span
                    >${pillX()}`,
                  label: `${s.priority}, ${words[level - 1]}`,
                },
        });
    const names = picks.people.length ? peopleNames(session, picks.people) : '';
    const assigned = !picks.offersAssignees
      ? nothing
      : kit.menu.choice({
          id: `${id}-assignees`,
          name: s.assignedTo,
          options: [
            { key: '', label: s.assigneeNone, selected: picks.people.length === 0, closes: true },
            ...picks.tokens.map((token, at) => {
              const tile = personTile(session, token);
              return {
                key: token,
                label: tile.name,
                lead: tile.face,
                selected: picks.people.includes(token),
                lineBefore: at === 0,
              };
            }),
          ],
          multiple: true,
          pick: (key) =>
            write(rowKey, {
              assignees: [...(key ? toggleAssignee(picks.people, key) : []), ...picks.unknown],
            }),
          trigger: picks.people.length
            ? {
                className: pill(
                  'assignees',
                  true,
                  picks.people.length > 1
                    ? 'todo-picker-people todo-picker-faces'
                    : 'todo-picker-people',
                ),
                content:
                  picks.people.length > 1
                    ? html`${faces(session, picks.people, 'tile', 3)}${pillX()}`
                    : html`${faces(session, picks.people, 'tile', 3)}<span
                          class="todo-picker-words"
                          dir="auto"
                          >${names}</span
                        >${pillX()}`,
                label: session.inDirection(`${s.assignedTo}, ${names}`),
                ...(picks.people.length > 1 && {
                  title: session.inDirection(`${s.assignedTo}, ${names}`),
                }),
              }
            : {
                className: pill('assignees', false),
                content: svg(ICON_PERSON, 'todo-icon', s.assignedTo),
                label: `${s.assignedTo}, ${s.assigneeNone}`,
              },
        });
    return html`${clearable(
      rowKey,
      priority,
      level === undefined
        ? undefined
        : {
            field: s.priority,
            focus: '.todo-picker-priority',
            run: () => write(rowKey, { priority: null }),
          },
    )}${clearable(
      rowKey,
      assigned,
      picks.people.length
        ? {
            field: s.assignedTo,
            focus: '.todo-picker-assignees',
            run: () => write(rowKey, { assignees: picks.unknown }),
          }
        : undefined,
    )}`;
  };

  /**
   * Whom a row holds, as a closed row draws them at its end (`row.ts`), so the row keeps them as it
   * opens: none on a card that draws no people or a list that takes no assignees here.
   *
   * @param list - The row's list
   * @param picks - What the pills show
   * @returns The faces, or nothing
   */
  const rowFaces = (list: ListModel, picks: ReturnType<typeof picksOf>) =>
    drawsPeople(session.model()) && list.assigns && picks.people.length
      ? html`<span class="todo-faces-hold">${faces(session, picks.people, 'end')}</span>`
      : nothing;

  /**
   * Takes a native field's value into the draft and draws its button again.
   *
   * @param rowKey - The row
   * @param value - Its value, whole
   */
  const take = (rowKey: string, value: string) => {
    const state = stateOf(rowKey);
    state.picking = undefined;
    state.touched = false;
    write(rowKey, { due: timedOn(rowKey, true, value), timeChosen: true });
  };

  /**
   * Takes what a native field still open holds, as leaving it would, where it is whole.
   *
   * @param rowKey - The row
   */
  const takeTyped = (rowKey: string) => {
    if (!stateOf(rowKey).picking) return;
    const value = rowOf(rowKey)?.querySelector<HTMLInputElement>('input.todo-add-time')?.value;
    if (value && wholeTime(value)) take(rowKey, value);
  };

  /**
   * A native field a menu's last row opened, in its button's place. What keys type in it stays in
   * it until Return or until focus leaves it, then is taken; a value the browser's picker chose is
   * taken at once, its button focused, as a menu's row is. WebKit fires `change` only as focus
   * leaves, which leaving takes anyway.
   *
   * It opens whole (`startOf`), on a value nobody chose yet: Return takes it, and Add or Ctrl+Return
   * sends what it shows, but focus leaving a field nobody typed in or picked from backs out of it,
   * so a press elsewhere never gives a draft a time it was not meant to have (backlog item
   * 562).
   *
   * It is marked blank while its value is not whole: WebKit draws an empty field with a time in a
   * gray derived from the text color, which on the field's see-through fill reads
   * as the text color, so a part cleared would look set. The mark is the field's own, set as it
   * changes; Lit leaves a class it drew once alone, and the value it opened with, which does not
   * change while it is open.
   */
  const nativeTime = (rowKey: string, label: string) => {
    const start = stateOf(rowKey).start ?? '';
    const blank = wholeTime(start) ? '' : ' todo-blank';
    return html`<input
      type="time"
      step=${timeFieldStep(start, host.config().minute_step)}
      class=${`todo-picker todo-add-time${blank}`}
      .value=${start}
      aria-label=${label}
      @input=${(ev: Event) => {
        const field = ev.currentTarget as HTMLInputElement;
        stateOf(rowKey).edited = true;
        field.classList.toggle('todo-blank', !wholeTime(field.value));
      }}
      @keydown=${{
        capture: true,
        handleEvent: (ev: KeyboardEvent) => {
          keyed();
          if (ev.key !== 'Enter' || isComposing(ev) || ev.ctrlKey || ev.metaKey || ev.altKey) {
            return;
          }
          const value = (ev.currentTarget as HTMLInputElement).value;
          if (!wholeTime(value)) return;
          ev.preventDefault();
          take(rowKey, value);
          focusLater(rowKey, '.todo-picker[data-picker="time"]');
        },
      }}
      @keypress=${{ capture: true, handleEvent: keyed }}
      @change=${(ev: Event) => {
        if (typing) return;
        const field = ev.currentTarget as HTMLInputElement;
        // A task later, once a change that came as focus left has been followed by its blur, which
        // takes the value or closes the field itself: a field still open is the picker's.
        setTimeout(() => {
          if (!stateOf(rowKey).picking || !wholeTime(field.value)) return;
          take(rowKey, field.value);
          focusLater(rowKey, '.todo-picker[data-picker="time"]');
        }, 0);
      }}
      @blur=${(ev: FocusEvent) => {
        const state = stateOf(rowKey);
        if (!state.picking) return;
        const value = (ev.currentTarget as HTMLInputElement).value;
        const leave = () => {
          if (!state.picking) return;
          if (wholeTime(value) && (state.edited || value !== state.start)) {
            take(rowKey, value);
            return;
          }
          state.picking = undefined;
          host.requestUpdate();
        };
        // Left for Add, which sends what the field shows (`send`): what leaving does waits for the
        // press to end, and is done then only where Add did not send (`followAddPress`).
        if (state.pressingAdd) {
          state.leave = leave;
          return;
        }
        leave();
      }}
    />`;
  };

  /**
   * The date and time buttons, and "Required" while a list that needs a time has none. A Today
   * section's row draws no date button, since the section sets the day, and Any Time's no time
   * button (backlog item 546).
   */
  const pickers = (
    list: ListModel,
    rowKey: string,
    draft: Draft,
    state: RowState,
    section?: SectionPlace,
    stale?: Stale,
  ) => {
    const s = session.strings();
    const dueLabel = session.ha('ui.components.todo.item.due', 'Due date');
    const dated = draft.due.on;
    const date = dated ? dateWords(draft.due.date) : undefined;
    const dateButton = section
      ? nothing
      : pickerButton(
          rowKey,
          'date',
          date
            ? `todo-picker is-set todo-picker-clears${date.overdue ? ' todo-overdue' : ''}`
            : 'todo-picker',
          ICON_DATE,
          date?.text ?? s.addDate,
          date ? { label: session.inDirection(`${dueLabel}, ${date.text}`) } : {},
        );
    // One template whatever is drawn, so the date button stays the element a menu it opened gives
    // focus back to, as its first date is picked or cleared.
    const timed = dated && list.keeps.time && (!section || section.timed);
    const required = timed && asksTime(list, rowKey);
    const time = timed ? setTime(draft.due, list) : '';
    const error = required && !time && state.touched;
    const describe = `todo-add-req-${encodeId(rowKey)}`;
    // A time clears only where its menu offers No time.
    const timeClears = !!time && !required && !state.picking;
    const timeButton = !timed
      ? nothing
      : state.picking
        ? nativeTime(rowKey, s.time)
        : pickerButton(
            rowKey,
            'time',
            time
              ? `todo-picker is-set${timeClears ? ' todo-picker-clears' : ''}${stale === 'time' ? ' is-error' : ''}`
              : error
                ? 'todo-picker is-error'
                : 'todo-picker',
            ICON_CLOCK,
            time ? laidOut(timeWords(time)) : undefined,
            {
              ...(time
                ? { label: session.inDirection(`${s.time}, ${timeWords(time)}`) }
                : { label: s.addTime, title: s.addTime }),
              invalid: error,
              ...(required && !time && { describedBy: describe }),
            },
          );
    return html`${clearable(
      rowKey,
      dateButton,
      date
        ? {
            field: dueLabel,
            focus: '.todo-picker[data-picker="date"]',
            run: () =>
              write(rowKey, {
                due: { ...draftOfRow(rowKey).due, on: false, timeOn: false, time: '' },
              }),
          }
        : undefined,
    )}${clearable(
      rowKey,
      timeButton,
      timeClears
        ? {
            field: s.time,
            focus: '.todo-picker[data-picker="time"]',
            run: () => write(rowKey, { due: timedOn(rowKey, false, ''), timeChosen: true }),
          }
        : undefined,
    )}${
      required && !time
        ? html`<span
            class=${error ? 'todo-add-required todo-error' : 'todo-add-required'}
            id=${describe}
            >${session.ha('ui.common.error_required', 'Required')}</span
          >`
        : nothing
    }`;
  };

  /** Home Assistant's name for a to-do list, which names the list chip and its menu. */
  const listWord = () => session.ha('ui.panel.lovelace.editor.card.todo-list.name', 'To-do list');

  /** A list's dot in its color, as the add form's list picker draws one. */
  const dot = (list: ListModel) =>
    html`<span class="todo-add-dot" style="background:${list.color}" aria-hidden="true"></span>`;

  /**
   * Chooses a section row's list: every section's row starts on it from now on, where it takes the
   * section's to-dos, and a draft goes to it.
   *
   * @param rowKey - The row
   * @param listId - The list
   */
  const chooseList = (rowKey: string, listId: string) => {
    book().remembered = listId;
    stateOf(rowKey).touched = false;
    if (holds(rowKey)) write(rowKey, { listId });
    else redrawAll();
  };

  /**
   * A section row's list chip: the list's dot and name, opening a menu of every list that can add
   * where there is more than one (backlog item 546).
   */
  const listChip = (list: ListModel, rowKey: string, section: SectionPlace, stale?: Stale) => {
    const words = html`${dot(list)}<span class="todo-picker-words" dir="auto">${list.name}</span>`;
    if (section.lists.length < 2 && stale !== 'list') {
      return html`<span class="todo-picker is-set todo-add-list">${words}</span>`;
    }
    return html`<button
      type="button"
      class=${stale === 'list' ? 'todo-picker is-error todo-add-list' : 'todo-picker is-set todo-add-list'}
      data-picker="list"
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-label=${session.inDirection(`${listWord()}, ${list.name}`)}
      @click=${(ev: MouseEvent) => {
        const dialog = rowOf(rowKey)?.querySelector<HTMLDialogElement>('dialog[data-menu="list"]');
        if (dialog) kit.menu.press(ev, dialog, host.inert(), MENU_PARTS);
      }}
    >
      ${words}
    </button>`;
  };

  /**
   * A section row's list menu: every list that can add, in the rail's order; one that cannot take
   * the section's to-dos is listed but cannot be chosen, and says why.
   */
  const listMenu = (list: ListModel, rowKey: string, section: SectionPlace) =>
    menu(
      rowKey,
      'list',
      listWord(),
      html`${section.lists.map(({ list: each, reason }) =>
        reason
          ? html`<button
              type="button"
              class="layout-menu-row todo-add-choice"
              aria-disabled="true"
              aria-label=${reason}
              @click=${(ev: Event) => ev.stopPropagation()}
            >
              ${dot(each)}<span class="layout-menu-label">${reason}</span
              ><span class="todo-add-mark"></span>
            </button>`
          : choice(each.id === list.id, dot(each), each.name, '', (ev) =>
              pick(ev, rowKey, 'list', () => chooseList(rowKey, each.id)),
            ),
      )}`,
    );

  /**
   * Why a section's draft is not sent as it stands, and the words that say so beside it: the list
   * it was begun on no longer takes the section's to-dos, or a time or day it did not choose has
   * passed. Nothing is sent to another list, or at a past time, unless the viewer chooses it.
   */
  const staleFor = (
    list: ListModel,
    rowKey: string,
    draft: Draft,
    section: SectionPlace,
  ): { readonly kind: Stale; readonly text: string } | undefined => {
    if (!holds(rowKey, draft)) return undefined;
    const s = session.strings();
    const begunOn = draft.listId;
    if (begunOn && !section.lists.some((each) => each.list.id === begunOn && !each.reason)) {
      const listed = section.lists.find((each) => each.list.id === begunOn)?.reason;
      const left = session.model().lists.find((each) => each.id === begunOn);
      const text =
        listed ??
        (left
          ? session.inDirection(`${left.name} · ${left.available ? s.readOnly : s.unavailable}`)
          : s.unavailable);
      return { kind: 'list', text };
    }
    const clock = session.clock();
    // The section sets the day: a draft begun on an earlier one waits whatever its time, until a
    // time chosen moves it onto today (`timedOn`).
    if (draft.due.on && draft.due.date !== dateValue(new Date(clock.now))) {
      const [y, m, d] = draft.due.date.split('-').map(Number);
      return {
        kind: section.timed ? 'time' : 'day',
        text: fill(s.timePassed, { when: weekdayDay(Zone.at(y, m - 1, d), clock.language) }),
      };
    }
    const due = dueFrom(draft.due, list);
    if (
      due?.kind !== 'datetime' ||
      draft.timeChosen ||
      !dueState(due, true, clock.now).timePassed
    ) {
      return undefined;
    }
    return { kind: 'time', text: fill(s.timePassed, { when: timeText(due.at, clock) }) };
  };

  /**
   * A row's sends still to draw. Home Assistant's own lists show a new item before they answer, and
   * from then on the item is drawn alone: only while one of the rows drawn above is it, as it
   * stands on this draw, since a send must never go without its to-do in sight. Refused after all,
   * the add gives the item back.
   */
  const copiesOf = (rowKey: string, drawn: readonly RowModel[]): readonly Pending[] =>
    (pending.get(rowKey) ?? []).filter(
      ({ add, listId, own }) =>
        !drawn.some((row) => row.listId === listId && row.item.uid === add?.uid && own(row.item)),
    );

  /** A pending send's line: its due where it has one, then how it stands. */
  const pendingMeta = (list: ListModel, entry: Pending) => {
    const s = session.strings();
    const due = dueFrom(entry.due, list);
    const said =
      due && due.kind !== 'none'
        ? (() => {
            const clock = session.clock();
            const state = dueState(due, true, clock.now);
            return { text: dueText(due, state, clock, s), overdue: state.overdue };
          })()
        : undefined;
    const status =
      entry.failed !== undefined
        ? fill(s.saveFailed, { reason: entry.failed })
        : entry.uncertainAt !== undefined
          ? s.notConfirmed
          : s.adding;
    return {
      text: said ? session.inDirection(laidOut(`${said.text} · ${status}`)) : status,
      overdue: !!said?.overdue,
    };
  };

  // An empty field reads left to right under `dir="auto"`, its placeholder included, so each of
  // the row's fields takes the card's direction until it holds text, then the text's own.
  const draw = (
    list: ListModel,
    rowKey: string,
    drawn: readonly RowModel[],
    seedDue: Due | undefined,
    section?: SectionPlace,
  ): TemplateResult => {
    // A Today period's row past the period's last full hour starts today with a time to choose
    // (backlog item 575). One holding a draft keeps the time it last started at, so a title typed
    // before the hour passed is stale rather than sent at a time no one chose (backlog item 546).
    const seed = seedDue
      ? draftOf(seedDue, new Date())
      : section?.timed && !book().drafts.has(rowKey)
        ? { ...draftOf(NO_DUE, new Date()), on: true, timeOn: true }
        : undefined;
    if (seed) seeds.set(rowKey, seed);
    else if (!section) seeds.delete(rowKey);
    if (section) {
      sectionLists.set(rowKey, list.id);
      sectionPlaces.set(rowKey, section);
    } else {
      sectionLists.delete(rowKey);
      sectionPlaces.delete(rowKey);
    }
    const s = session.strings();
    const draft = draftOfRow(rowKey);
    const state = stateOf(rowKey);
    const open = state.open || holds(rowKey, draft);
    const stale = section ? staleFor(list, rowKey, draft, section) : undefined;
    // Its room glides open or closed as rows arriving and leaving do (backlog item 459), which the
    // rows' motion leaves to a grid such as this row: where it stood is read now, before the draw,
    // and only on a draw that opens or closes it.
    if (state.drawn !== undefined && state.drawn !== open && !host.inert()) {
      const row = rowOf(rowKey);
      if (row) {
        glideFrom.set(rowKey, {
          height: row.getBoundingClientRect().height,
          margin: getComputedStyle(row).marginBlockEnd,
        });
      }
    }
    state.drawn = open;
    const describe = `todo-add-${encodeId(rowKey)}`;
    const staleId = `todo-add-stale-${encodeId(rowKey)}`;
    const placeholder = s.addTodo;
    const more = s.moreOptions;
    // A section's row says where an add lands, its time, or today, and its list (backlog item 546),
    // in its description alone: drawn at its end it read as a to-do's own time (backlog item 599).
    const sent = section ? dueFrom(draft.due, list) : undefined;
    const when =
      sent?.kind === 'datetime'
        ? timeText(sent.at, session.clock())
        : relativeDay(host.language(), 0);
    const classes = ['todo-add-row', open && 'open', open && list.keeps.notes && 'has-notes'];
    const picks = picksOf(list, draft);
    // A draft's sent copies stand above its row, where the to-dos they become are drawn as the
    // row is last in its block (backlog item 848), so none moves across the row when it lands.
    return html`<div class="todo-pending">
        ${copiesOf(rowKey, drawn).map((entry) => {
          const meta = pendingMeta(list, entry);
          const ring = html`<span class="todo-check"
            ><span class="todo-ring pending" style="--calendar-card-todo-ring:${list.ring}"></span
          ></span>`;
          return entry.failed !== undefined
            ? html`<button
                type="button"
                class="todo-row todo-pending-row todo-failed"
                @click=${() => {
                  // Taken back into an empty field only: one holding another to-do keeps it, and
                  // the refused one stays until there is room for it, so neither is lost.
                  if (!holds(rowKey)) {
                    pending.set(
                      rowKey,
                      (pending.get(rowKey) ?? []).filter((each) => each !== entry),
                    );
                    const { title, notes, due, listId, timeChosen, assignees, priority } = entry;
                    write(rowKey, { title, notes, due, listId, timeChosen, assignees, priority });
                    state.open = true;
                    fillFields(rowKey);
                  }
                  host.requestUpdate();
                  focusLater(rowKey);
                }}
              >
                ${ring}
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-line-status">${meta.text}</span>
                </span>
              </button>`
            : html`<div
                class=${meta.overdue ? 'todo-row todo-pending-row todo-overdue' : 'todo-row todo-pending-row'}
              >
                ${ring}
                <span class="todo-text">
                  <span class="todo-title" dir="auto">${entry.title}</span>
                  <span class="todo-meta">${meta.text}</span>
                </span>
              </div>`;
        })}
      </div>
      <div
        class=${classes.filter(Boolean).join(' ')}
        data-list=${list.id}
        data-row=${rowKey}
        style="--calendar-card-todo-ring:${list.ring}"
        @keydown=${(ev: KeyboardEvent) => rowKeys(list, rowKey, ev)}
        @close=${choiceClosed(state)}
        @focusin=${() => {
          if (state.open || quietFocus || host.inert()) return;
          state.open = true;
          host.requestUpdate();
        }}
        @pointerdown=${(ev: PointerEvent) => {
          const row = ev.currentTarget as HTMLElement;
          pressing += 1;
          followPress(ev.pointerId, () => {
            pressing -= 1;
            leave(row, state);
            reveal();
          });
        }}
        @focusout=${(ev: FocusEvent) => {
          const row = ev.currentTarget as HTMLElement;
          const next = ev.relatedTarget as Node | null;
          if (next && row.contains(next)) return;
          // A menu closing puts focus back where it was before it opened, which WebKit and Firefox
          // on macOS leave on the card after a press; the menu's close asks once its button has
          // focus again.
          if ((ev.target as Element).closest?.('dialog')) return;
          // A part the row redraws away takes focus with it; the title gets it back meanwhile.
          void Promise.resolve().then(() => {
            leave(row, state);
            // A section's row drawn past its period's last hour for focus alone goes as focus does.
            if (section) host.requestUpdate();
          });
        }}
      >
        <span class="todo-check"
          ><span
            class="todo-ring dotted"
            aria-hidden="true"
            style="--calendar-card-todo-ring:${list.ring}"
          ></span
        ></span>
        <textarea
          class="todo-add-field"
          rows="1"
          enterkeyhint="enter"
          dir=${draft.title ? 'auto' : nothing}
          .value=${draft.title}
          placeholder=${placeholder}
          aria-label=${section ? session.inDirection(`${placeholder}, ${section.name}`) : placeholder}
          aria-describedby=${stale ? `${describe} ${staleId}` : describe}
          @input=${(ev: Event) => {
            state.open = true;
            write(rowKey, { title: oneLine(ev.target as HTMLTextAreaElement) });
          }}
          @keydown=${(ev: KeyboardEvent) => {
            if (ev.key !== 'Enter' || isComposing(ev) || ev.ctrlKey || ev.metaKey) return;
            // A title holds no line breaks, so Shift+Return sends too.
            ev.preventDefault();
            send(list, rowKey);
          }}
        ></textarea>
        <span class="todo-visually-hidden" id=${describe}
          >${session.inDirection(`${section ? when : placeholder}, ${list.name}`)}</span
        >
        ${
          open
            ? html`${
                  list.keeps.notes
                    ? html`<textarea
                        class="todo-add-notes"
                        rows="1"
                        dir=${draft.notes ? 'auto' : nothing}
                        enterkeyhint="enter"
                        .value=${draft.notes}
                        placeholder=${s.notes}
                        aria-label=${s.notes}
                        @input=${(ev: Event) => {
                          const box = ev.target as HTMLTextAreaElement;
                          grow(box);
                          write(rowKey, { notes: box.value });
                        }}
                      ></textarea>`
                    : nothing
                }
                <div class="todo-add-controls">
                  <div
                    class="todo-add-pickers"
                    @focusin=${revealPill}
                    ${kit.fade.edges({ axis: 'x', small: true, name: placeholder })}
                  >
                    ${
                      list.keeps.date
                        ? pickers(list, rowKey, draft, state, section, stale?.kind)
                        : nothing
                    }${section ? listChip(list, rowKey, section, stale?.kind) : nothing}${pickPills(rowKey, picks)}${
                      stale
                        ? // Drawn laid out, described plain, as what is announced stays.
                          html`<span class="todo-add-stale todo-error" aria-hidden="true"
                              >${laidOut(stale.text)}</span
                            ><span hidden id=${staleId}>${stale.text}</span>`
                        : nothing
                    }
                  </div>
                  <div class="todo-add-actions">
                    <button
                      type="button"
                      class="todo-add-cancel"
                      @click=${(ev: MouseEvent) => cancel(rowKey, ev.detail === 0)}
                    >
                      ${session.ha('ui.common.cancel', 'Cancel')}</button
                    ><button
                      type="button"
                      class="todo-add-send"
                      ?disabled=${!draft.title.trim()}
                      @pointerdown=${(ev: PointerEvent) => {
                        // A disabled Add takes the press and never clicks.
                        const add = ev.currentTarget as HTMLButtonElement;
                        if (!add.disabled && state.picking !== undefined) {
                          followAddPress(rowKey, ev.pointerId);
                        }
                      }}
                      @click=${(ev: MouseEvent) => send(list, rowKey, ev.detail === 0 ? 'key' : 'press')}
                    >
                      ${session.ha('ui.common.add', 'Add')}
                    </button>
                  </div>
                </div>
                ${rowFaces(list, picks)}<button
                  type="button"
                  class="todo-add-info"
                  aria-label=${more}
                  title=${more}
                  @click=${(ev: Event) => {
                    const due = dueFrom(draft.due, list);
                    parts.openAdd(
                      {
                        listId: list.id,
                        // A day picked on a list that needs a time goes with it; the form asks for
                        // the time.
                        due: due ?? shownDue(draft, list),
                        title: draft.title,
                        notes: draft.notes,
                        seeded: draft.due.on,
                        ...(draft.assignees?.length && {
                          assignees: assigneesTo(draft.assignees),
                        }),
                        ...(draft.priority && { priority: draft.priority }),
                      },
                      ev.currentTarget as Element,
                      () => {
                        clear(rowKey);
                        fillFields(rowKey);
                      },
                    );
                  }}
                >
                  ${svg(ICON_INFO)}
                </button>
                ${
                  section
                    ? section.lists.length > 1 || stale?.kind === 'list'
                      ? listMenu(list, rowKey, section)
                      : nothing
                    : list.keeps.date
                      ? dateMenu(list, rowKey, draft)
                      : nothing
                }
                ${list.keeps.date && list.keeps.time && draft.due.on && (!section || section.timed) ? timeMenu(list, rowKey, draft) : nothing} `
            : nothing
        }
      </div>`;
  };

  //---------------------------------------------------------------------------
  // EDITING IN PLACE (backlog item 755)
  //---------------------------------------------------------------------------

  /** An open row's key, apart from every add row's: a list's id or a Today section's. */
  const editKey = (key: string) => `edit\n${key}`;

  /** A to-do's row in this view as last drawn, open or not, never a copy playing its way out. */
  const rowByKey = (key: string) =>
    [...(host.root()?.querySelectorAll<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) ?? [])].find(
      (element) => !leaving(element),
    ) ?? null;

  /** Puts focus on a to-do's row once the card drew it closed. */
  const focusBody = (key: string) => {
    void Promise.resolve().then(() =>
      rowByKey(key)?.querySelector<HTMLElement>(ROW_BUTTON)?.focus(),
    );
  };

  /** Notes where a to-do's row glides from, as it opens or closes. */
  const noteGlide = (key: string) => {
    if (host.inert()) return;
    const element = rowByKey(key);
    if (!element) return;
    editGlides.set(key, {
      height: element.getBoundingClientRect().height,
      margin: getComputedStyle(element).marginBlockEnd,
    });
  };

  /**
   * A press that began outside the open row: the row is saved once the press has ended, after its
   * click, so the press lands on what was under it (`followPress`).
   *
   * @param ev - The press
   */
  const pressOutside = (ev: PointerEvent) => {
    if (!openKey || datePicker?.rowKey === openKey) return;
    const row = rowOf(openKey);
    if (row && ev.composedPath().includes(row)) return;
    outside += 1;
    followPress(ev.pointerId, () => {
      outside -= 1;
      if (!openKey) return;
      const open = rowOf(openKey);
      if (open) leave(open, stateOf(openKey));
      else commitEdit('leave');
    });
  };

  /** Listens for presses outside while a row is open, and no longer once none is. */
  const watchOutside = (on: boolean) => {
    if (on) document.addEventListener('pointerdown', pressOutside, true);
    else document.removeEventListener('pointerdown', pressOutside, true);
  };

  /**
   * Closes a row open for editing, writing nothing: Escape, a save, or the (i).
   *
   * @param rowKey - The row
   */
  const closeEdit = (rowKey: string) => {
    const edit = edits.get(rowKey);
    if (!edit) return;
    discardDatePicker(rowKey);
    noteGlide(edit.key);
    parts.swapping?.();
    edits.delete(rowKey);
    states.delete(rowKey);
    if (openKey === rowKey) {
      openKey = undefined;
      watchOutside(false);
    }
    host.requestUpdate();
  };

  /**
   * Opens a to-do's row for editing (`AddRows.openEdit`).
   *
   * @param list - Its list
   * @param row - Its row
   * @param ev - The press, or none for a key
   * @param notes - Whether the view draws the to-do's notes
   */
  const openEdit = (list: ListModel, row: RowModel, ev: MouseEvent | undefined, notes: boolean) => {
    const uid = row.item.uid;
    if (host.inert() || !uid) return;
    const rowKey = editKey(row.key);
    if (openKey === rowKey) return;
    // Read before anything draws: where the press was, in the row as it stands.
    const part = pressedPart(ev, list.keeps.date, kit.titleDirection);
    commitEdit();
    const opened: EditValues = {
      title: row.item.summary,
      notes: notesOf(row) ?? '',
      due: draftOf(row.item.due, new Date()),
    };
    // A refused edit opens on what was sent, and says nothing more once it does.
    const refusal = sent.get(row.key);
    const draft = refusal?.state === 'failed' ? refusal.values : { ...opened };
    if (refusal?.state === 'failed') sent.delete(row.key);
    noteGlide(row.key);
    parts.swapping?.();
    edits.set(rowKey, {
      listId: list.id,
      key: row.key,
      uid,
      opened,
      openedDue: row.item.due,
      held: {
        assignees: row.meta?.assignees ?? [],
        ...(row.meta?.priority !== undefined && { priority: row.meta.priority }),
      },
      draft,
    });
    openKey = rowKey;
    const state = stateOf(rowKey);
    state.open = true;
    watchOutside(true);
    host.requestUpdate();
    if (part.kind === 'title') {
      focusLater(rowKey, '.todo-add-field', false, false, part.at);
    } else if (part.kind === 'notes' && notes && list.keeps.notes) {
      // The notes drawn at rest are the to-do's trimmed: the caret is counted in them.
      const lead = opened.notes.indexOf(opened.notes.trim());
      focusLater(rowKey, '.todo-add-notes', false, false, Math.max(lead, 0) + part.at);
    } else if (part.kind === 'due') {
      focusLater(rowKey, '.todo-picker[data-picker="date"]');
      openLater(rowKey, 'date');
    } else {
      focusLater(rowKey, '.todo-add-field', false, false, opened.title.length);
    }
  };

  /**
   * Settles an edit sent from a row that closed.
   *
   * @param key - The to-do's row key
   * @param entry - The send
   * @param op - The write as it moved on
   * @param title - The to-do's title, which an announcement names
   */
  const settleEdit = (key: string, entry: Sent, op: Operation, title: string) => {
    if (sent.get(key) !== entry) return;
    const s = session.strings();
    switch (op.outcome) {
      case 'confirmed':
        sent.delete(key);
        if (checkAfter.delete(key)) parts.checkOff?.(key);
        break;
      case 'rejected':
      case 'blocked':
      case 'busy':
      case 'canceled':
        checkAfter.delete(key);
        entry.state = 'failed';
        entry.reason = reasonText(op.reason, s);
        session.announce(`${title}: ${fill(s.saveFailed, { reason: entry.reason })}`);
        break;
      case 'unknown':
      case 'unconfirmed':
        checkAfter.delete(key);
        entry.state = 'uncertain';
        entry.uncertainAt = parts.changes() + 1;
        session.announce(`${title}: ${s.notConfirmed}`);
        break;
      default:
        return;
    }
    host.requestUpdate();
  };

  /**
   * Saves the row open for editing and closes it (`AddRows.commitEdit`): only what differs from
   * the to-do as it opened, in one `update_item`, unless the to-do left the list meanwhile.
   *
   * @param how - A key, which puts focus back on the row; a press or a leaving, which leave it
   */
  function commitEdit(how: 'key' | 'press' | 'leave' | 'quiet' = 'quiet'): void {
    const rowKey = openKey;
    const edit = rowKey === undefined ? undefined : edits.get(rowKey);
    if (!rowKey || !edit) return;
    const s = session.strings();
    const list = session.seeNow().lists.find((each) => each.id === edit.listId);
    const row = list?.rows.find((each) => each.key === edit.key);
    const state = stateOf(rowKey);
    state.pressingAdd = undefined;
    state.leave = undefined;
    if (list) takeTyped(rowKey);
    const draft = edit.draft;
    closeEdit(rowKey);
    if (how === 'key') focusBody(edit.key);
    if (!list || !row || row.item.uid !== edit.uid) {
      session.announce(`${edit.opened.title}: ${s.itemGone}`);
      return;
    }
    const dueEdited = !sameDraft(draft.due, edit.opened.due);
    const due = dueEdited ? dueFrom(draft.due, list) : undefined;
    const { change: edited, titleKept } = editChange(
      edit.opened,
      draft,
      due,
      edit.openedDue,
      list.keeps.notes,
    );
    if (titleKept) session.announce(fill(s.titleKept, { title: edit.opened.title }));
    // Whom it is assigned to and its priority are parts of its notes line, each from what the row
    // opened on, so a part changed elsewhere meanwhile stops the write (backlog item 847).
    const { held } = edit;
    const to = assigneesTo(draft.assignees, held.assignees);
    const assigned =
      to !== undefined &&
      !!list.assigns &&
      !row.meta?.newer &&
      !sameAssigneeOrder(to, held.assignees);
    const level = draft.priority === undefined ? held.priority : (draft.priority ?? undefined);
    const prioritized =
      draft.priority !== undefined &&
      !!list.prioritizes &&
      !row.meta?.newer &&
      level !== held.priority;
    const base = editedNotes(edited, edit.opened.notes || null);
    const parts: NotesChange = {
      ...base.notes,
      ...(assigned && { assignees: { from: held.assignees, to: to! } }),
      ...(prioritized && { priority: { from: held.priority, to: level } }),
    };
    const change = Object.keys(parts).length ? { ...base, notes: parts } : base;
    const ops = session.consumer.ops;
    if (!Object.keys(change).length || !ops) return;
    const entry: Sent = {
      state: 'sending',
      since: Date.now(),
      values: draft,
      shown: {
        summary: change.summary ?? row.item.summary,
        description: edited.description !== undefined ? edited.description : notesOf(row),
        due: change.due ?? row.item.due,
        ...(assigned && { assignees: to }),
        ...(prioritized && { priority: { to: level } }),
      },
    };
    sent.set(row.key, entry);
    const timer = setTimeout(() => {
      savingTimers.delete(timer);
      if (sent.get(row.key) === entry) host.requestUpdate();
    }, SAVING_SHOW_MS);
    savingTimers.add(timer);
    ops.start({
      ...editWrite(
        list.id,
        edit.uid,
        change,
        list.mask,
        session.gate(list.id, 'allow_edit'),
        notesLimit(session.host.hass(), list.id),
      ),
      onChange: (op) => settleEdit(row.key, entry, op, change.summary ?? row.item.summary),
    });
  }

  /**
   * Hands what an open row changed to the to-do's details, unsaved, and closes the row.
   *
   * @param list - The list
   * @param row - The row
   * @param rowKey - The open row
   */
  const carry = (list: ListModel, row: RowModel, rowKey: string) => {
    const edit = edits.get(rowKey);
    if (!edit) return;
    takeTyped(rowKey);
    const draft = edit.draft;
    const title = draft.title.trim();
    const seed: { -readonly [K in keyof ItemSeed]: ItemSeed[K] } = {};
    if (title && title !== edit.opened.title.trim()) seed.summary = title;
    if (list.keeps.notes && draft.notes.trim() !== edit.opened.notes.trim()) {
      seed.description = draft.notes.trim() || null;
      seed.notesFrom = edit.opened.notes || null;
    }
    if (!sameDraft(draft.due, edit.opened.due)) seed.due = draft.due;
    // Each from what the row opened on, which the details' Save checks the to-do still holds.
    const pickedFrom: { assignees?: readonly string[]; priority?: Priority | undefined } = {};
    const to = assigneesTo(draft.assignees, edit.held.assignees);
    if (to !== undefined && !sameAssigneeOrder(to, edit.held.assignees)) {
      seed.assignees = to;
      pickedFrom.assignees = edit.held.assignees;
    }
    if (draft.priority !== undefined && (draft.priority ?? undefined) !== edit.held.priority) {
      seed.priority = draft.priority;
      pickedFrom.priority = edit.held.priority;
    }
    if (Object.keys(pickedFrom).length) seed.pickedFrom = pickedFrom;
    closeEdit(rowKey);
    parts.openDetails?.(row, seed);
  };

  /** Whether a touch screen's Done is drawn: where the pointer is coarse. */
  const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  /** A to-do's row open for editing (`AddRows.edit`). */
  const drawEdit = (
    list: ListModel,
    row: RowModel,
    options: EditRowOptions,
  ): TemplateResult | undefined => {
    const rowKey = editKey(row.key);
    const edit = edits.get(rowKey);
    if (!edit || openKey !== rowKey) return undefined;
    const s = session.strings();
    const draft = edit.draft;
    const state = stateOf(rowKey);
    const notes = options.notes && list.keeps.notes;
    const done = coarse();
    const more = s.moreOptions;
    const classes = ['todo-add-row', 'open', 'todo-edit-row', notes && 'has-notes'];
    const picks = picksOf(list, draft, edit.held, !!row.meta?.newer);
    const picked = picks.offersPriority || picks.offersAssignees;
    return html`<div
      class=${classes.filter(Boolean).join(' ')}
      data-row=${rowKey}
      data-key=${row.key}
      role="group"
      aria-label=${session.inDirection(
        `${session.ha('ui.components.todo.item.edit', 'Edit item')}, ${edit.opened.title}`,
      )}
      style="--calendar-card-todo-ring:${list.ring}"
      @keydown=${(ev: KeyboardEvent) => rowKeys(list, rowKey, ev)}
      @close=${choiceClosed(state)}
      @pointerdown=${(ev: PointerEvent) => {
        const element = ev.currentTarget as HTMLElement;
        pressing += 1;
        followPress(ev.pointerId, () => {
          pressing -= 1;
          leave(element, state);
        });
      }}
      @focusout=${(ev: FocusEvent) => {
        const element = ev.currentTarget as HTMLElement;
        const next = ev.relatedTarget as Node | null;
        if (next && element.contains(next)) return;
        if ((ev.target as Element).closest?.('dialog')) return;
        void Promise.resolve().then(() => leave(element, state));
      }}
    >
      <label class="todo-check"
        ><input
          type="checkbox"
          class="todo-ring"
          .checked=${row.done}
          aria-label=${row.item.summary}
          @click=${(ev: MouseEvent) => {
            commitEdit();
            // An edit on its way holds the to-do: it is checked off once the edit is confirmed.
            if (sent.get(row.key)?.state === 'sending') {
              ev.preventDefault();
              checkAfter.add(row.key);
              return;
            }
            options.press(ev);
          }}
      /></label>
      <textarea
        class="todo-add-field"
        rows="1"
        enterkeyhint="done"
        dir="auto"
        .value=${draft.title}
        aria-label=${s.todo}
        @input=${(ev: Event) => write(rowKey, { title: oneLine(ev.target as HTMLTextAreaElement) })}
        @keydown=${(ev: KeyboardEvent) => {
          if (ev.key !== 'Enter' || isComposing(ev) || ev.ctrlKey || ev.metaKey) return;
          ev.preventDefault();
          commitEdit('key');
        }}
      ></textarea>
      ${
        notes
          ? html`<textarea
              class="todo-add-notes"
              rows="1"
              dir=${draft.notes ? 'auto' : nothing}
              enterkeyhint="enter"
              .value=${draft.notes}
              placeholder=${s.notes}
              aria-label=${s.notes}
              @input=${(ev: Event) => {
                const box = ev.target as HTMLTextAreaElement;
                grow(box);
                write(rowKey, { notes: box.value });
              }}
            ></textarea>`
          : nothing
      }
      ${
        list.keeps.date || picked || done || options.meta
          ? html`<div class="todo-add-controls">
              <div
                class="todo-add-pickers"
                @focusin=${revealPill}
                ${kit.fade.edges({ axis: 'x', small: true, name: row.item.summary })}
              >
                ${
                  list.keeps.date
                    ? pickers(list, rowKey, draft, state)
                    : options.meta && !picked
                      ? html`<span class="todo-meta">${options.meta}</span>`
                      : nothing
                }${pickPills(rowKey, picks)}
              </div>
              ${
                done
                  ? html`<div class="todo-add-actions">
                      <button
                        type="button"
                        class="todo-edit-done"
                        @pointerdown=${(ev: PointerEvent) => {
                          if (state.picking !== undefined) followAddPress(rowKey, ev.pointerId);
                        }}
                        @click=${(ev: MouseEvent) => commitEdit(ev.detail === 0 ? 'key' : 'press')}
                      >
                        ${s.done}
                      </button>
                    </div>`
                  : nothing
              }
            </div>`
          : nothing
      }
      ${rowFaces(list, picks)}<button
        type="button"
        class="todo-add-info"
        aria-label=${more}
        title=${more}
        @click=${() => carry(list, row, rowKey)}
      >
        ${svg(ICON_INFO)}
      </button>
      ${list.keeps.date ? dateMenu(list, rowKey, draft) : nothing}
      ${list.keeps.date && list.keeps.time && draft.due.on ? timeMenu(list, rowKey, draft) : nothing}
    </div>`;
  };

  /**
   * Scrolls the pane so the row that opened stands whole between its fades, Cancel and Add
   * included, or from its title down where it is taller; never while a press is on the row, which
   * would move out from under it.
   */
  const reveal = () => {
    const pane = opened?.closest('.todo-pane-body');
    if (!opened || pressing > 0) return;
    if (pane && opened.classList.contains('open')) {
      kit.fade.measure(pane as HTMLElement);
      const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(pane);
      const [room, row] = [pane.getBoundingClientRect(), opened.getBoundingClientRect()];
      const top = Math.min(
        row.bottom - room.bottom + (parseFloat(scrollPaddingBottom) || 0),
        row.top - room.top - (parseFloat(scrollPaddingTop) || 0),
      );
      if (top > 1) pane.scrollBy({ top, behavior: motionAllowed() ? 'smooth' : 'auto' });
    }
    opened = undefined;
  };

  /**
   * Plays a row's room from where it stood to where it stands, as it opens or closes.
   *
   * @param row - The row
   * @param from - Where it stood
   */
  const glide = (row: HTMLElement, from: { readonly height: number; readonly margin: string }) => {
    glides.get(row)?.cancel();
    const height = row.getBoundingClientRect().height;
    const margin = getComputedStyle(row).marginBlockEnd;
    const done = () => {
      opened = row;
      reveal();
    };
    if (!motionAllowed() || (Math.abs(height - from.height) < 1 && margin === from.margin)) {
      return done();
    }
    // Laid out as it ends, its tracks at their full size rather than squeezed into the height of
    // the moment, and clipped by its overflow.
    const frame = (at: number, end: string): Keyframe => ({
      height: `${at}px`,
      marginBlockEnd: end,
      minHeight: '0px',
      boxSizing: 'border-box',
      overflow: 'hidden',
      gridAutoRows: 'max-content',
      alignContent: 'start',
    });
    const played = row.animate([frame(from.height, from.margin), frame(height, margin)], {
      duration: GLIDE_MS,
      easing: GLIDE_EASING,
    });
    glides.set(row, played);
    played.finished.then(
      () => {
        if (glides.get(row) === played) glides.delete(row);
        done();
      },
      () => undefined,
    );
  };

  const render =
    (list: ListModel, place: AddRowPlace = {}): DrawAddRow =>
    (drawn) =>
      draw(list, place.key ?? list.id, drawn, place.due);

  const section = (place: SectionPlace): DrawAddRow | undefined => {
    const begunOn = book().drafts.get(place.key)?.listId;
    const takes = place.lists.filter((each) => !each.reason).map((each) => each.list);
    const list =
      (begunOn === undefined
        ? undefined
        : (place.lists.find((each) => each.list.id === begunOn)?.list ??
          session.model().lists.find((each) => each.id === begunOn))) ??
      takes.find((each) => each.id === book().remembered) ??
      takes[0];
    return list ? (drawn) => draw(list, place.key, drawn, place.due, place) : undefined;
  };

  return {
    render,
    section,
    busy(rowKey) {
      // Its pending rows too, a refused add's words among them, which are drawn under it alone.
      if (holds(rowKey) || pending.get(rowKey)?.length) return true;
      // Focus, open or not: Escape and Cancel close the row and leave focus in its title.
      const row = rowOf(rowKey);
      return !!row?.contains((row.getRootNode() as ShadowRoot).activeElement);
    },
    prune(changes: number) {
      for (const [key, entry] of sent) {
        if (entry.uncertainAt !== undefined && entry.uncertainAt < changes) sent.delete(key);
      }
      for (const [rowKey, rows] of pending) {
        const left = rows.filter(
          (row) => row.uncertainAt === undefined || row.uncertainAt >= changes,
        );
        if (left.length !== rows.length) pending.set(rowKey, left);
      }
    },
    updated() {
      if (datePicker && !datePicker.field.isConnected) {
        const { rowKey } = datePicker;
        discardDatePicker(rowKey);
        dateFieldOf(rowKey)?.focus({ preventScroll: true });
      }
      host
        .root()
        ?.querySelectorAll<HTMLTextAreaElement>('.todo-add-field, .todo-add-notes')
        .forEach(grow);
      for (const [rowKey, from] of glideFrom) {
        glideFrom.delete(rowKey);
        const row = rowOf(rowKey);
        if (row) glide(row, from);
      }
      for (const [key, from] of editGlides) {
        editGlides.delete(key);
        const row = rowByKey(key);
        if (row) glide(row, from);
      }
    },
    edit: drawEdit,
    openEdit,
    editing: () => openKey !== undefined,
    commitEdit: () => commitEdit(),
    editStatus(key) {
      const entry = sent.get(key);
      if (!entry) return undefined;
      const s = session.strings();
      if (entry.state === 'failed') {
        return { text: fill(s.saveFailed, { reason: entry.reason ?? '' }), error: true };
      }
      if (entry.state === 'uncertain') return { text: s.notConfirmed, error: true };
      return {
        text: Date.now() - entry.since >= SAVING_SHOW_MS ? s.saving : '',
        error: false,
        shown: entry.shown,
      };
    },
    refused: (key) => sent.get(key)?.state === 'failed',
    dispose() {
      if (datePicker) discardDatePicker(datePicker.rowKey);
      // The view going away saves the row open in it, as leaving it does.
      commitEdit();
      watchOutside(false);
      for (const timer of savingTimers) clearTimeout(timer);
      savingTimers.clear();
      clearTimeout(typingTimer);
      const own = redraws.get(cardId);
      own?.delete(redraw);
      if (own?.size === 0) redraws.delete(cardId);
    },
  };
}
