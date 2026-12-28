/**
 * The card's own event popover: an event's details, editable in place, and a new event.
 *
 * Opened through Home Assistant's dialog manager (`show-dialog` with this element's tag), which
 * gives it Back to close and puts focus back where it was, and drawn as a native modal
 * `<dialog>` in the top layer, beside the press that opened it, or as a sheet from the bottom
 * of a narrow screen. That shell, its placing, its beak, its glass and how it opens and closes,
 * is shared with the search panel (`popover-shell.ts`). Every field is a cell that edits in
 * place where the event may change. Nothing is written while it is open: the changes are saved
 * once, when it closes, and Escape closes it without saving them. Every word it shows is Home
 * Assistant's own (`hass.localize`), so it needs no translation of its own.
 */

import {
  mdiCakeVariantOutline,
  mdiCalendarBlankOutline,
  mdiCalendarEnd,
  mdiCalendarStart,
  mdiChevronLeft,
  mdiChevronRight,
  mdiChevronUp,
  mdiClockOutline,
  mdiClose,
  mdiMapMarkerOutline,
  mdiRepeat,
  mdiUnfoldMoreHorizontal,
  mdiWeatherSunny,
} from '@mdi/js';
import { PropertyValues, TemplateResult, css, html, nothing, svg } from 'lit';
import { state } from 'lit/decorators.js';

import { drawAvatarRun } from './avatar';
import { type ChoiceOption, choiceStyles, renderChoice } from './choice-menu';
import { type OpenDateField, renderDateField } from './date-field';
import { openDateFieldPicker } from './date-field-picker';
import type { DatePicker } from './date-picker';
import { EVENT_POPOVER_TAG } from './dialog-names';
import { FADE, fadeEdges } from './edge-fade';
import { syncIdentityStyles } from './identity-styles';
import { renderPicture } from './picture';
import { FULL_FEEDBACK, type PointerFeedback, originalOf } from './pointer-feedback';
import * as Shell from './popover-shell';
import * as PrivateLock from './private-lock';
import { SWITCH_KNOB, SWITCH_ON, SWITCH_TRACK } from './switch-look';
import { fieldStep } from '../config/minute-step';
import * as Types from '../config/types';
import * as Writes from '../interaction/calendar-writes';
import * as EventMap from '../interaction/event-map';
import * as Times from '../interaction/event-times';
import * as Model from '../interaction/popover-model';
import { type FoundEvent, eventWindow, findEvent, readEvents } from '../interaction/read-events';
import * as RRule from '../interaction/rrule';
import { ANSWER_WAIT, SaveAnswers, refusal } from '../interaction/save-answers';
import type { AvatarData } from '../todos/avatar';
import {
  caretOffset,
  editAt,
  keepLineBreaks,
  oneBreakEach,
  placeInField,
} from '../todos/field-text';
import * as Localize from '../translations/localize';
import { getLocalDateKey } from '../utils/dates';
import * as EventAge from '../utils/event-age';
import { formatNameList, isolateClockReadings } from '../utils/format';
import * as Links from '../utils/links';
import * as Logger from '../utils/logger';
import { inLanguageDirection, languageMark } from '../utils/text-direction';
import { titleDirection } from '../utils/title-words';
import { connectionLost } from '../utils/websocket-errors';
import { getFirstDayOfWeek, isWeekendDate } from '../utils/week';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

export { BEAK_EDGE } from './popover-shell';
export { EVENT_POPOVER_TAG } from './dialog-names';

/**
 * The title's row of avatars (A43): a sheet of its own, adopted beside the profiles' only while the
 * title draws one (`syncTitlePeopleStyles`), so an event nobody's avatar leads adopts exactly the
 * sheets it always did.
 */
const titlePeopleStyles = css`
  /* Who the event is for, before its title as its row draws them (A43): one avatar or the stack,
     24px and centered on the title's first line, its 21px at the panel's 1.35. The title keeps its
     field beside them, and the row takes the field's focus ring, so the ring holds the avatars too. */
  .popover-title-row {
    display: flex;
    align-items: flex-start;
    border-radius: 11px;
  }

  .popover-title-row > .ccp-avatar.row-avatar,
  .popover-title-row > .ccp-avatar-stack {
    --ccp-avatar-size: 24px;
    flex: none;
    margin-block: calc(12px + (21px * 1.35 - 24px) / 2) 0;
    margin-inline: 14px 0;
  }

  .popover-title-row > .cell.title {
    flex: 1 1 0;
    width: auto;
    padding-inline-start: 8px;
    background: transparent;
  }

  .popover-title-row.editable {
    cursor: text;
  }

  .popover-title-row:focus-within {
    outline: 2px solid var(--accent-ink);
    outline-offset: -1px;
  }

  .popover-title-row > textarea.title:focus-visible {
    outline: none;
  }
`;

/** The popover's width beside a press. */
const POPOVER_WIDTH = 340;

type DateField = 'start' | 'end' | 'until';

/** The map preview's size: the popover's width inside its padding, and a strip's height. */
const MAP_WIDTH = POPOVER_WIDTH - 28;
const MAP_HEIGHT = 120;

/** Home Assistant's strings, and the English each falls back to where a key is missing. */
const T = {
  location: ['ui.components.calendar.event.location', 'Location'],
  allDay: ['ui.components.calendar.event.all_day', 'All day'],
  start: ['ui.components.calendar.event.start', 'Start'],
  end: ['ui.components.calendar.event.end', 'End'],
  calendar: ['ui.components.calendar.label', 'Calendar'],
  tentative: ['ui.components.calendar.event.tentative', 'Tentative'],
  repeat: ['ui.components.calendar.event.repeat.label', 'Repeat'],
  interval: ['ui.components.calendar.event.repeat.interval.label', 'Repeat interval'],
  monthly: ['ui.components.calendar.event.repeat.monthly.label', 'Repeat monthly'],
  endLabel: ['ui.components.calendar.event.repeat.end.label', 'End'],
  never: ['ui.components.calendar.event.repeat.end.never', 'Never'],
  after: ['ui.components.calendar.event.repeat.end.after', 'After'],
  on: ['ui.components.calendar.event.repeat.end.on', 'On'],
  occurrences: ['ui.components.calendar.event.repeat.end_after.ocurrences', 'occurrences'],
  thisEvent: ['ui.components.calendar.event.recurrence_range.this_event', 'Only this event'],
  future: [
    'ui.components.calendar.event.recurrence_range.this_and_future',
    'This and all future events',
  ],
  deletePrompt: [
    'ui.components.calendar.event.confirm_delete.prompt',
    'Do you want to delete this event?',
  ],
  deleteRecurring: [
    'ui.components.calendar.event.confirm_delete.recurring_prompt',
    'Which events do you want to delete?',
  ],
  updateRecurring: [
    'ui.components.calendar.event.confirm_update.recurring_prompt',
    'Which events do you want to update?',
  ],
  missing: [
    'ui.components.calendar.event.not_all_required_fields',
    'Not all required fields are filled in',
  ],
  delete: ['ui.common.delete', 'Delete'],
  save: ['ui.common.save', 'Save'],
  add: ['ui.common.add', 'Add'],
  edit: ['ui.common.edit', 'Edit'],
  cancel: ['ui.common.cancel', 'Cancel'],
  close: ['ui.common.close', 'Close'],
  back: ['ui.common.back', 'Back'],
} as const;

type StringKey = keyof typeof T;

/**
 * What a failed write says when Home Assistant gives no reason. Its own event dialogs show
 * these words, in English in every language, so the popover does too.
 */
/** What a calendar the popover may write to is called. */
const nameIn = ({ calendars }: Model.PopoverParams, id: string): string =>
  calendars.find((calendar) => calendar.id === id)?.name ?? id;

/** How long a save waits to read an event as it stands now, in milliseconds. */

/** Why a change is not saved, by the sentence that says so. */
type SaveProblem =
  | 'eventSeriesChanged'
  | 'eventSeriesUnchecked'
  | 'eventSeriesBound'
  | 'eventSeriesMoveBound'
  | 'eventUnchecked'
  | 'eventGone';

const FREQUENCIES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const;
const WEEKDAYS: RRule.Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** A cell being edited; the rest show their values. */
type Cell = 'title' | 'time' | 'location' | 'description' | 'year';

/**
 * What the popover is doing: editing, asking which occurrences or whether to write over what was
 * changed elsewhere (`both`), or waiting on a write.
 */
type Phase = 'edit' | 'delete' | 'update' | 'both' | 'saving' | 'unconfirmed';

/** A line break, or a run of them, which the title holds as one space. */
const LINE_BREAKS = /[\r\n]+/g;

/**
 * Makes a field as tall as its words, where the browser cannot size a field so itself
 * (`field-sizing: content`). A field not laid out yet keeps its own height.
 *
 * @param box - The field, if it is drawn
 */
function fitHeight(box: HTMLTextAreaElement | null): void {
  if (!box || globalThis.CSS?.supports?.('field-sizing', 'content')) return;
  box.style.height = 'auto';
  const height = box.scrollHeight;
  box.style.height = height > 0 ? `${height}px` : '';
}

/**
 * The `dir` of a field someone writes in: its text's own, as a to-do's fields have it; an empty one
 * holds the card's own words, which run as the panel does.
 */
const ownDirection = (text: string) => (text ? 'auto' : nothing);

/**
 * Whether a text reads otherwise than it is written: markup in it is taken out, and its character
 * references are read.
 *
 * @param text - The text
 * @param read - What it reads as (`linkText`)
 * @returns Whether it does
 */
const holdsMarkup = (text: string, read: ReadonlyArray<{ text: string }>): boolean =>
  read
    .map((piece) => piece.text)
    .join('')
    .replace(/\s/g, '') !== text.replace(/\s/g, '');

/** What makes a text more than its punctuation. */
const WORD = /[\p{L}\p{N}]/u;

/**
 * The title's words on one line, as Home Assistant keeps an event's summary: a line break pasted
 * in becomes a space, in the field too, with the caret after what was put in; the field then grows
 * to fit.
 *
 * @param box - The title
 * @returns Its words
 */
function oneLine(box: HTMLTextAreaElement): string {
  const flat = box.value.replace(LINE_BREAKS, ' ');
  if (flat !== box.value) {
    const caret = box.value.slice(0, box.selectionEnd).replace(LINE_BREAKS, ' ').length;
    box.value = flat;
    box.setSelectionRange(caret, caret);
  }
  fitHeight(box);
  return flat;
}

/**
 * A field row's leading icon (backlog item 827), hidden from assistive technology, which reads the
 * row's label; without a path, an empty slot of the same size, so a sub-row's label lines up.
 *
 * @param path - The icon's path data
 * @returns The icon
 */
function fieldIcon(path?: string): TemplateResult {
  return path
    ? html`<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        ${svg`<path d=${path}></path>`}
      </svg>`
    : html`<span class="field-icon blank" aria-hidden="true"></span>`;
}

/**
 * A field row's end: the chevron of a row that opens something, or the up-and-down mark of one
 * that opens a choice.
 *
 * @param path - The mark's path data
 * @returns The mark
 */
function fieldEnd(path: string): TemplateResult {
  return html`<svg class="field-end" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    ${svg`<path d=${path}></path>`}
  </svg>`;
}

/**
 * The options a monthly repeat offers: each preset for its start, the one its rule holds checked.
 * A rule that names no mode repeats on its start's day, the first preset, as the browser's list
 * showed it; one whose mode is none of the presets is shown first as it is, and picking it changes
 * nothing.
 *
 * @param labels - Each preset's words
 * @param held - The preset the rule holds, or -1
 * @param own - The rule's own mode in words, where it names one
 * @returns The options
 */
export function monthlyChoices(
  labels: readonly string[],
  held: number,
  own: string | undefined,
): ChoiceOption[] {
  const at = held >= 0 || own ? held : 0;
  return [
    ...(at < 0 && own ? [{ key: '', label: own, selected: true }] : []),
    ...labels.map((label, index) => ({ key: String(index), label, selected: index === at })),
  ];
}

/** What asks something before a write (`_ask`). */
const QUESTIONS: ReadonlySet<Phase> = new Set<Phase>(['update', 'delete', 'both']);

const spinner = (style?: string) =>
  html`<span class="spinner" role="progressbar" style=${style ?? nothing}></span>`;

/**
 * While a save asks the calendar, every button but Cancel is unseen and out of reach but keeps its
 * room, so Cancel doesn't move. The spinner takes none: it lies where it stands once the write is
 * sent, over Delete's room, or in the middle of the answer pressed. Written on what is drawn then,
 * since the stylesheet is every popover's.
 */
const UNSEEN = 'visibility:hidden';
const UNSEEN_ANSWER = `${UNSEEN};position:relative`;
const OVER_ROW = 'position:absolute';
const OVER_ANSWER = `${OVER_ROW};inset:0;margin:auto;visibility:visible`;

/**
 * The repeat rows: its choice, then the rows a rule adds. One template whatever the repeat is, so
 * the choice keeps its button, and the focus a pick leaves on it, as the rows after it change.
 *
 * @param picker - The repeat row
 * @param rest - The rows after it
 * @returns The rows
 */
function repeatRows(picker: TemplateResult, rest: TemplateResult | typeof nothing): TemplateResult {
  return html`${picker}${rest}`;
}

//-----------------------------------------------------------------------------
// ELEMENT
//-----------------------------------------------------------------------------

/**
 * The event popover. Home Assistant's dialog manager creates it, hands it `hass`, calls
 * `showDialog` before attaching it; the shell it shares with
 * the search panel opens, places and closes it (`PopoverShell`).
 */
export class EventPopover extends Shell.PopoverShell {
  @state() private _params?: Model.PopoverParams;
  @state() private _draft?: Model.Draft;
  @state() private _editing?: Cell;
  @state() private _phase: Phase = 'edit';
  /**
   * The occurrences chosen in a repeating event's question, undefined until one is. Kept through a
   * delete that failed, so trying again takes one press.
   */
  @state() private _scope?: Writes.RecurrenceRange;
  @state() private _error?: string;
  @state() private _map?: {
    tiles: EventMap.MapTile[];
    tileSize: number;
    href: string;
    label: string;
    /** Who placed the marker, whose credit the map shows beside OpenStreetMap's. */
    source: EventMap.MapPlace['source'];
  };

  /**
   * While Save asks the calendar for the event before it writes (`_asItStands`): what stops it, what
   * Save was pressed in, which stays drawn, and what had the focus. None once the write is sent.
   */
  @state() private _checking?: { stop: AbortController; from: Phase; focused: HTMLElement | null };

  private _original?: Model.Draft;
  /** The last press that raised or answered a question, or saved (`_once`). */
  private _pressed?: MouseEvent;
  /** What `both` asks about: the fields, by what stands in each elsewhere, and what Save covered. */
  private _conflict?: { there: Map<Model.EventField, string>; range?: Writes.RecurrenceRange };
  /**
   * The times the event had before All day was last switched on, which switching it off gives
   * back (`_setAllDay`): a slot tapped in a grid, or an event's own. None for a draft that has
   * not been timed since it opened, which starts at the hour it is now.
   */
  private _timedBefore?: Times.EventTimes;
  /**
   * The times and repeat as they stood when a Start field took focus (`_holdStart`).
   * Choosing Dec 3 and then Dec 31 without leaving Start still moves "last Friday" on Dec 25
   * to "last Thursday", rather than inheriting the intermediate "day 3" rule.
   */
  private _startHeld?: Pick<Model.Draft, 'times' | 'repeat'>;
  private _fieldPicker?: { field: HTMLButtonElement; picker: DatePicker };
  /**
   * The `step` a time field had as it took focus, which it keeps until it is left (`fieldStep`).
   * A step changed under Chromium's two-digit entry starts the minutes over: from 19:05, "4" made
   * 19:04, off the step, and the "7" after it 19:07 rather than 19:47.
   */
  private _stepHeld?: { bound: 'start' | 'end'; step: number };
  /** Whether a finger or a pen opened it, which leaves even a new event's title unfocused. */
  private _touched = false;
  /**
   * The press under way in the popover, by its pointer, and whether that pointer has lifted: from
   * its pointer-down to the click that follows its lifting, or its pointer-cancel. A cell its field
   * leaves meanwhile keeps its shape until then (`_leaveCell`).
   */
  private _press?: { id: number; lifted: boolean };
  /**
   * What the popover waited for (`_waitsFor`) as the last press of a pointer went down, and as
   * Space did on a button it still holds (`_noteSpace`): all that its click may stop (`_onClick`).
   */
  private _pointerIn: unknown;
  private _spaceIn?: { during: unknown };
  /** The cell a field left during the press under way, which stops being edited as it ends. */
  private _leftDuringPress?: Cell;
  /**
   * The buttons the keyboard had revealed (`.reveal`) when a press began, which keep their room
   * until a press ends with its click (`_holdReveal`).
   */
  private readonly _heldReveals = new Set<HTMLElement>();
  /** Whether a key, or a press no pointer made, came since it opened: a field focused may be its. */
  private _keyed = false;
  /** Whether the popover is moving the focus into a field itself (`_focusOnPurpose`). */
  private _focusing = false;
  /** Whether the write under way is a delete's. */
  private _deleting = false;
  /** Counts opens, so a write that finishes after the popover was opened again leaves it be. */
  private _openId = 0;

  protected readonly _logName = 'Event popover';

  protected readonly _panelWidth = POPOVER_WIDTH;

  /** The to-do session this popover owns until it ends it (`_endTodo`). */
  private _todo: Model.PopoverParams['todo'];

  /** What the Day Panel below calls once the popover has closed (`PopoverParams.attach`). */
  private _detachAbove?: () => void;

  /**
   * The calendars a new event on several was added to, or may have been as the connection
   * dropped, since it opened (`_addToSeveral`): never offered again, so a retry writes no second
   * copy.
   */
  private _written: ReadonlySet<string> = new Set();

  /** Of `_written`, the calendars whose write went unanswered, named until the popover closes. */
  private _unanswered: readonly string[] = [];

  /** The `attach` that `_detachAbove` came from, which a copy opened in place keeps. */
  private _attachedWith?: Model.PopoverParams['attach'];

  /** The session handed this popover's root, so it is handed it once. */
  private _todoAttached: Model.PopoverParams['todo'];

  /** The half a shared add form shows (`PopoverParams.shared`). */
  @state() private _addMode: Model.AddMode = 'event';

  /** Whether the event's time was open as the form turned to its to-do half (`_switchMode`). */
  private _timeLeftOpen = false;
  /** The event's day when the halves of a shared add form last agreed on it (`_switchMode`). */
  private _carriedDay?: string;

  protected get _opener(): Element | undefined {
    return this._params?.opener;
  }

  protected get _anchor(): Model.PopoverAnchor | undefined {
    return this._params?.anchor;
  }

  protected get _feedback(): PointerFeedback {
    return this._params?.feedback ?? FULL_FEEDBACK;
  }

  protected override _focusAround(): void {
    // Closed by the card, whose viewer did nothing to lose their place; the event is gone from it.
    if (this._outdated) this._params?.focusCard?.();
  }

  protected _clear(): void {
    this._removeFieldPicker();
    this._endTodo();
    this._letGoBelow();
    this._watchEvent();
    this._params = undefined;
    this._draft = undefined;
    this._original = undefined;
    this._timedBefore = undefined;
    this._startHeld = undefined;
    this._stepHeld = undefined;
    this._stopMidnight();
  }

  /** The timer for the next midnight, while the popover is open. */
  private _midnight?: number;

  /**
   * Draws the popover again at midnight, an event's and a to-do's alike: its closed date row says
   * Today and Tomorrow, which are then another day's.
   */
  private _watchMidnight(): void {
    if (this._midnight !== undefined || !this._params || !this.isConnected) return;
    const now = new Date();
    const next = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + 1);
    this._midnight = window.setTimeout(() => {
      this._midnight = undefined;
      this.requestUpdate();
    }, next.getTime() - now.getTime());
  }

  private _stopMidnight(): void {
    window.clearTimeout(this._midnight);
    this._midnight = undefined;
  }

  //---------------------------------------------------------------------------
  // HOME ASSISTANT'S DIALOG CONTRACT
  //---------------------------------------------------------------------------

  /**
   * Opens the popover on an event, or on a new one.
   *
   * Called before the element is attached, so the modal opens once it is (`updated`).
   *
   * @param params - What the card handed over
   */
  public showDialog(params: Model.PopoverParams): void {
    // Opened again while still playing its way out: gone at once, so it opens afresh.
    if (this._closing) this._closeNow();
    this._removeFieldPicker();
    // A session it held already ends here, as closing would end it.
    if (this._todo !== params.todo) this._endTodo();
    // Hidden between the press and Home Assistant opening this, or a copy's own calendar is.
    if (!this._watchEvent(params)) {
      if (this._params) this._requestClose('discard');
      else this._fireClosed();
      return;
    }
    // A to-do's session draws its content and keeps its own state; the popover frames, places
    // and closes it, as it does an event.
    if (params.todo) {
      this._todo = params.todo;
      this._params = params;
      this._stepHeld = undefined;
      this._draft = undefined;
      this._original = undefined;
      this._onClosed = params.closed;
      this._followPress(false);
      this._press = undefined;
      this._releaseReveal();
      this._keyed = false;
      const pressedWith = params.anchor?.pointerType;
      this._touched = pressedWith === 'touch' || pressedWith === 'pen';
      this._ghostPossible = this._touched;
      this._phase = 'edit';
      this._checking = undefined;
      this._outdated = false;
      this._error = undefined;
      this._place = undefined;
      this._openId++;
      this._opens();
      this._holdBelow(params);
      return;
    }
    const draft = Model.draftFromParams(params);
    if (!draft) {
      Logger.warn('Event popover: the event has no readable start');
      params.shared?.todo.dispose();
      this._fireClosed();
      return;
    }
    this._params = params;
    // A shared add keeps its to-do half for the whole showing, ended as a to-do's session is.
    this._todo = params.shared?.todo;
    this._addMode = params.shared?.mode ?? 'event';
    this._timeLeftOpen = false;
    this._carriedDay = undefined;
    this._original = { ...draft, times: { ...draft.times } };
    this._conflict = undefined;
    // Dropped by a drag: the move is the change, and the only question left is which
    // occurrences it covers (`_requestClose` asks it for a repeating event).
    this._draft =
      params.mode === 'event' && params.moved ? Model.moveDraft(draft, params.moved) : draft;
    this._timedBefore = undefined;
    this._startHeld = undefined;
    this._stepHeld = undefined;
    this._onClosed = params.closed;
    // Nothing is being edited when it opens. A new event opened by mouse or key starts in its
    // title, as macOS does; by finger or pen it does not, since a field taking the focus raises
    // a phone's keyboard over the popover before anyone asked to type.
    this._editing = undefined;
    this._yearNotes = undefined;
    this._yearTyped = undefined;
    this._settled = undefined;
    this._notesHeight = undefined;
    this._followPress(false);
    this._press = undefined;
    this._leftDuringPress = undefined;
    this._releaseReveal();
    this._keyed = false;
    // Only a finger or a pen leaves derived events behind: a mouse's click goes where its press
    // began, and the keyboard and assistive technology click what they mean to.
    const pressedWith = params.anchor?.pointerType;
    this._touched = pressedWith === 'touch' || pressedWith === 'pen';
    this._ghostPossible = this._touched;
    this._scope = undefined;
    this._deleting = false;
    this._phase = this._recurring && this._dropped ? 'update' : 'edit';
    this._checking = undefined;
    this._outdated = false;
    this._error = undefined;
    this._written = new Set();
    this._unanswered = [];
    this._map = undefined;
    this._place = undefined;
    this._openId++;
    this._opens();
    // A copy opened from a merged row (`_openCopy`) stays above the Day Panel the row was in.
    if (params.attach === undefined || params.attach !== this._attachedWith)
      this._holdBelow(params);
    void this._loadMap();
  }

  /**
   * Tells the Day Panel below, where the popover opened above one, that it is open, so the panel
   * takes it along as it closes, throwing away what changed as Back does (backlog item 604).
   *
   * @param params - What the card handed over
   */
  private _holdBelow(params: Model.PopoverParams): void {
    this._letGoBelow();
    this._attachedWith = params.attach;
    this._detachAbove = params.attach?.(() => void this._requestClose('discard'));
  }

  /** Tells the Day Panel below, if any, that the popover has closed. */
  private _letGoBelow(): void {
    const detach = this._detachAbove;
    this._detachAbove = undefined;
    this._attachedWith = undefined;
    detach?.();
  }

  /**
   * Opens one calendar's own copy of a merged duplicate in place (backlog item 861), beside the
   * same press and above the same Day Panel, where it can be changed or deleted as its calendar
   * allows. Its changes are its alone: a copy changed apart from the others is no longer merged
   * with them, and one deleted leaves the row to the calendars that still hold it.
   *
   * @param calendarId - The calendar whose copy to open
   */
  private _openCopy(calendarId: string): void {
    const params = this._params;
    const next = params?.copy?.(calendarId);
    if (!params || !next || this._busy) return;
    this.showDialog({ ...next, anchor: params.anchor, attach: params.attach });
  }

  /**
   * Closes the popover for Home Assistant's Back, as Cancel and Escape do: what changed is thrown
   * away, since Save is a button of its own and Back is no answer to it. While it asks which
   * occurrences, Back backs out of the question, as Escape does, and out of a save not yet written.
   *
   * Home Assistant reads the answer at once rather than waiting on it, so it is a boolean.
   *
   * @returns True once the popover is gone. False keeps it open: backed out of a question or a
   *   save to the event, or while a write is under way, which closes it when done
   */
  public closeDialog(): boolean {
    // One playing its way out is closed already, for a Back pressed right after the one it had.
    const picker = this._fieldPicker?.picker;
    if (picker && !picker.isClosing) {
      picker.closeDialog();
      return false;
    }
    if (this._asks) return this._backOut();
    return this._leaveNow();
  }

  /**
   * Closed over a page that is gone, with whatever was changed and not saved. A save or a delete
   * already pressed was asked for: its check goes on and the write follows, once, as one does whose
   * popover another event has opened in. Only what goes wrong with it is said, in Home Assistant's own
   * notice (`SaveAnswers`).
   */
  protected override _abandon(): void {
    if (this._busy) this._answers?.left(this._cardLanguage);
    this._answers = undefined;
    this._openId++;
    this._checking = undefined;
    this._phase = 'edit';
    this._requestClose('discard');
  }

  /** What the calendars answer to the save or the delete last pressed. */
  private _answers?: SaveAnswers;

  /** Starts keeping what the calendars answer to a save or a delete. */
  private _startAnswers(): SaveAnswers {
    return (this._answers = new SaveAnswers(
      Localize.getTranslations,
      (detail) =>
        this.dispatchEvent(
          new CustomEvent('hass-notification', { bubbles: true, composed: true, detail }),
        ),
      () => this.hass?.config?.version,
    ));
  }

  //---------------------------------------------------------------------------
  // LIFECYCLE
  //---------------------------------------------------------------------------

  protected updated(changed: PropertyValues): void {
    if (this._fieldPicker && !this._fieldPicker.field.isConnected) this._removeFieldPicker();
    if (this._outdated && this._params && !this._busy && !this._closing) {
      this._requestClose('discard');
    }
    // The profiles' stylesheet while the title draws who the event is for, before the shell draws
    // every sheet with the card's answers to the pointer, as the search panel takes it on; an
    // event nobody's avatar leads adopts nothing.
    if (this.shadowRoot) {
      const people = (this._titlePeople?.length ?? 0) > 0;
      syncIdentityStyles(this.shadowRoot, people, people && this._params?.dark === true);
      syncTitlePeopleStyles(this.shadowRoot, people);
    }
    // Opens the modal once it is attached and drawn (`PopoverShell`).
    super.updated(changed);
    this._watchMidnight();
    // Once open, so the title is laid out: as tall as its words, which the panel is placed by.
    this._fitContent();

    // Only what stops a save may be pressed while it asks the calendar.
    if (this._checking || changed.has('_checking')) {
      for (const part of this._panelBody?.children ?? []) {
        const stops = part.matches('.details-exit') || part.querySelector('.cancel');
        part.toggleAttribute('inert', !!this._checking && !stops);
      }
    }

    // A question takes focus, so the keyboard and a screen reader land on its choices; backing
    // out of it puts focus back where the popover started.
    const phases = changed as Map<string, unknown>;
    const drew = phases.get('_draft') as Model.Draft | undefined;
    const picked = drew !== undefined && drew.calendarId !== this._draft?.calendarId;
    if (picked || (phases.has('_scope') && this._scope)) this._showReturning();
    if (phases.has('_phase')) {
      const before = phases.get('_phase');
      if (this._asks) {
        this._focusAnswer();
      } else if (this._phase === 'edit' && before !== 'saving' && before !== undefined) {
        this._focusStart();
      }
    }
  }

  /**
   * Brings the question into sight and focuses the answer chosen, else the first; Cancel where the
   * first would delete, or write over someone's change, so Return alone never does, as in a to-do's details. On a panel that
   * scrolls, the foot stays over the last rows, so the panel scrolls until the question starts at
   * its top, clear of the fade there, or its foot has come to rest under the answers, with a
   * refusal above it in sight too.
   */
  private _focusAnswer(): void {
    const ask = this.renderRoot.querySelector('.ask');
    const body = this._panelBody;
    const from = this.renderRoot.querySelector('.error') ?? ask;
    if (!ask || !body || !from) return;
    body.scrollTop += from.getBoundingClientRect().top - body.getBoundingClientRect().top - FADE;
    this._focusOnPurpose(
      ask.querySelector<HTMLElement>('input:checked') ??
        ask.querySelector<HTMLElement>(
          this._phase === 'update' ? 'input, button' : 'input, .cancel',
        ),
    );
  }

  /**
   * Brings what a moved series brings back out from under the foot as it is said, where large text
   * on a small phone puts it. The foot stays where it is, and Save with it. Not for its room alone:
   * that would push the calendar just picked out of sight.
   */
  private _showReturning(): void {
    const line = this.renderRoot.querySelector('.returning');
    const said = line?.querySelector('span:not([style])');
    const foot = this.renderRoot.querySelector('.foot');
    const body = this._panelBody;
    if (!line || !said || !foot || !body) return;
    const under = line.getBoundingClientRect().bottom - foot.getBoundingClientRect().top;
    if (under > 0) body.scrollTop += under + FADE;
  }

  /** The title, and a place of several lines, as tall as its words, drawn or rewrapped at a new width (`fitHeight`). */
  protected _fitContent(): void {
    fitHeight(this.renderRoot.querySelector('textarea.title'));
    fitHeight(this.renderRoot.querySelector('textarea.plain:not(.under)'));
  }

  /**
   * Whether it opens in the title field: a new event's, opened by mouse or key, so the title can
   * be typed at once as in macOS. Otherwise focus starts on its title heading (`_focusStart`),
   * so a screen reader announces it while no field starts editing and no phone raises its
   * keyboard unasked.
   */
  private get _titleFirst(): boolean {
    return this._params?.mode === 'new' && !this._touched;
  }

  //---------------------------------------------------------------------------
  // CLOSING & SAVING
  //---------------------------------------------------------------------------

  /** Whether the event may be changed here. */
  private get _editable(): boolean {
    return (
      this._phase !== 'unconfirmed' &&
      (this._params?.mode === 'new' || Boolean(this._params?.canEdit))
    );
  }

  /** Whether anything was changed that would be written. */
  private get _dirty(): boolean {
    if (!this._draft || !this._original) return false;
    return this._yearWrong || Model.isDirty(this._draft, this._original);
  }

  /** Whether the event pressed repeats, so a change or a delete asks which occurrences. */
  private get _recurring(): boolean {
    return Boolean(this._params?.entry?.recurrence_id);
  }

  /** Whether the popover opened on an event a drag dropped at new times (`moved`). */
  private get _dropped(): boolean {
    return this._params?.mode === 'event' && this._params.moved !== undefined;
  }

  /**
   * Backs out of a question: back to the event, or, for the question a drop asks, out of the
   * popover with the move thrown away, since the move was all there was to answer for.
   *
   * @returns Whether the popover closed
   */
  private _backOut(): boolean {
    if (this._checking) return this._leaveNow();
    if (this._phase !== 'delete' && this._dropped) return this._requestClose('discard');
    this._phase = 'edit';
    return false;
  }

  /**
   * Asks which occurrences a change or a delete covers, whether to delete a single event, or whether
   * to write over what was changed elsewhere, with nothing chosen yet.
   *
   * @param phase - What is asked about
   */
  private _ask(phase: 'update' | 'delete' | 'both'): void {
    this._scope = undefined;
    this._phase = phase;
  }

  /**
   * Whether the question is a choice confirmed by its own Save or Delete: a repeating event's,
   * where both answers apply. A move to another calendar takes the series' future along only where
   * it can do so whole; elsewhere it moves the occurrence pressed alone, the one answer left.
   */
  private get _choosesScope(): boolean {
    if (!this._recurring) return false;
    if (this._drawn === 'delete') return true;
    if (this._drawn !== 'update') return false;
    return this._draft?.calendarId === this._params?.calendarId || this._seriesMovable;
  }

  /** Whether it asks something before it writes (`_ask`). */
  private get _asks(): boolean {
    return QUESTIONS.has(this._phase);
  }

  /** What is drawn: while a save asks the calendar, what it was pressed in, so Cancel stays put. */
  private get _drawn(): Phase {
    return this._checking?.from ?? this._phase;
  }

  /**
   * Runs a button that raises or answers a question, and drops the rest of the same press. What it
   * does may change what lies under the pointer: a panel growing downward as it asks puts an
   * answer where Save was, a write that fails at once puts the same button back, and going back
   * puts the form's Cancel, which discards, where the question's was. A save that asks the calendar
   * first leaves Cancel alone beside where Save was, to stop it. The keyboard and a press
   * elsewhere go through at once, but on the backdrop or a button marked `data-guard-press`, which
   * writes or dismisses (`_guardRepeatPress`). A new event's Add holds nothing.
   *
   * @param run - What the button does
   * @returns The button's click
   */
  private _once(run: () => void): (ev: MouseEvent) => void {
    return (ev) => {
      const asks = () => this._asks || this._checking !== undefined;
      const asked = asks();
      this._pressed = ev;
      run();
      if (asked || asks()) this._guardRepeatPress(ev);
    };
  }

  /** Saves or deletes the occurrences chosen; nothing while none are. */
  private _confirmScope(): void {
    const range = this._scope;
    if (range === undefined || !this._choosesScope) return;
    if (this._phase === 'delete') void this._delete(range);
    else this._requestClose('save', range);
  }

  /** Whether a save or a delete is waiting on Home Assistant. */
  private get _busy(): boolean {
    return this._phase === 'saving';
  }

  /** What it waits for: a save's answer from the calendar, that one alone, or a write; or false. */
  private get _waitsFor(): unknown {
    return this._checking ?? this._busy;
  }

  /**
   * A write under way keeps the popover open, to show how it went (`PopoverShell`). So does a save
   * still asking the calendar, which the browser closing the modal stops, as Escape does.
   */
  protected _holdsOpen(): boolean {
    const busy = this._busy;
    if (this._checking) this._leaveNow();
    return busy;
  }

  /**
   * What Cancel, Escape, Back and a press outside do: close, dropping what changed; or, while a save
   * still asks the calendar, stop it. Nothing of it is written then, whatever is answered yet, and
   * the draft is back as after a save that failed. Not for what closes the popover unasked, such as
   * the Day Panel below closing: that drops no save.
   *
   * @returns Whether the popover closed
   */
  private _leaveNow(): boolean {
    const checking = this._checking;
    if (!checking) return this._requestClose('discard');
    this._checking = undefined;
    checking.stop.abort();
    this._phase = 'edit';
    this._refocusAfterFailure(checking.focused, this._openId);
    return false;
  }

  /** `_leaveNow` for a press, the rest of which doesn't close what it stopped a save of. */
  private readonly _pressToLeave = (ev: MouseEvent): void => {
    const stops = this._checking !== undefined;
    this._leaveNow();
    if (stops) this._guardRepeatPress(ev);
  };

  /**
   * Closes the popover, saving first unless asked to discard.
   *
   * Nothing changed, or nothing that may be changed, closes at once; so does an untouched new
   * event. A change Home Assistant would refuse, such as a new event given a date but no title,
   * keeps the popover open and says why. A change to a repeating event asks first which
   * occurrences it covers. Anything else is saved, and the popover closes once it is. Nothing
   * closes it while a write is under way.
   *
   * @param mode - Save what changed, or throw it away
   * @param range - For a repeating event, the occurrences already chosen
   * @param over - What this save may write over (`_save`)
   * @returns Whether the popover closed now
   */
  private _requestClose(
    mode: 'save' | 'discard',
    range?: Writes.RecurrenceRange,
    over?: ReadonlyMap<Model.EventField, string>,
  ): boolean {
    if (this._closing) return true;
    if (this._busy) return false;
    if (mode === 'discard') this._removeFieldPicker();
    const params = this._params;
    const draft = this._draft;
    if (!params || !draft) return this._finish();

    if (mode === 'discard' || !this._editable) return this._finish();
    if (this._yearWrong) {
      this._sayYearWrong();
      return false;
    }
    if (!this._dirty) return this._finish();

    const problem = Model.draftProblem(draft);
    if (problem) {
      this._error =
        problem === 'missing' ? this._t('missing') : Writes.invalidDurationMessage(this.hass);
      return false;
    }
    if (params.mode === 'event' && this._recurring && range === undefined) {
      this._ask('update');
      this._editing = undefined;
      return false;
    }

    void this._save(range, over);
    return false;
  }

  protected override _dismiss(): boolean {
    return this._requestClose('discard');
  }

  /** What was typed in a cell stays in the draft once the cell is left and its field gone. */
  protected override _holdsInput(): boolean {
    return (
      super._holdsInput() || (this._dirty && [...this._typed].some((field) => !field.isConnected))
    );
  }

  /**
   * Writes the draft, and closes once Home Assistant has saved it. The popover takes no input
   * meanwhile, so nothing typed during the save is silently left out of it. Until it writes, it can
   * be stopped (`_leaveNow`).
   *
   * @param range - For a repeating event, which occurrences
   * @param over - What was changed elsewhere in fields changed here too, by field, that this save
   *   may write over: what the viewer was asked about, and nothing that stands there since
   */
  private async _save(
    range?: Writes.RecurrenceRange,
    over?: ReadonlyMap<Model.EventField, string>,
  ): Promise<void> {
    const params = this._params;
    const draft = this._draft;
    const original = this._original;
    const hass = this.hass;
    if (!params || !draft || !hass) return;

    const openId = this._openId;
    const answers = this._startAnswers();
    const focused = this._focused;
    const from = this._phase;
    this._phase = 'saving';
    this._editing = undefined;
    this._error = undefined;
    let saved = draft;
    if (original && params.entry?.uid) {
      const revision = Zone.currentRevision();
      const stop = new AbortController();
      this._checking = { stop, from, focused };
      const { now, problem } = await this._asItStands(
        hass,
        params,
        draft,
        original,
        range,
        stop.signal,
      ).catch((error: unknown): Awaited<ReturnType<typeof this._asItStands>> => {
        Logger.warn('Event popover: reading failed', error);
        return { problem: 'eventUnchecked' };
      });
      if (stop.signal.aborted) return;
      const held = openId === this._openId;
      if (held) this._checking = undefined;
      // Outdated meanwhile, it closes without writing, as it would have before Save (`updated`). Left
      // behind it can't be, but its times, read in another zone, would move the event all the same.
      const moved = Zone.currentRevision() !== revision;
      if (moved || (held && this._outdated)) {
        if (held) this._phase = 'edit';
        else answers.notWritten((words) => words.eventUnchecked);
        return;
      }
      if (problem) {
        // The card may not know either, and would open the event as it was once more.
        if (problem === 'eventSeriesChanged' || problem === 'eventGone') {
          params.updated(params.calendarId);
        }
        if (!held) {
          answers.notWritten((words) =>
            words[problem].replace('{choice}', () => this._t('thisEvent')),
          );
          return;
        }
        this._phase = 'edit';
        this._error = this._card(problem).replace('{choice}', () => this._t('thisEvent'));
        this._refocusAfterFailure(focused, openId);
        return;
      }
      if (now) {
        const merged = Model.overNow(draft, original, now);
        const there = new Map(
          merged.both.map((field) => [field, Model.fieldValue(now, field)] as const),
        );
        if ([...there].some(([field, value]) => over?.get(field) !== value)) {
          if (!held) {
            answers.notWritten((words) => words.eventGone);
            return;
          }
          this._conflict = { there, range };
          this._ask('both');
          // The press that saved may be long over by its answer; one meant for Save is not for this.
          if (this._pressed) this._guardRepeatPress(this._pressed);
          return;
        }
        saved = merged.draft;
      }
    }
    if (params.mode === 'event' && draft.calendarId !== params.calendarId) {
      await this._move(hass, params, saved, original, range, openId, focused, answers);
      return;
    }
    // A retry after an add to several goes the same way, so it still names what went unanswered.
    if (params.mode === 'new' && (draft.alsoIn?.length || this._written.size)) {
      await this._addToSeveral(hass, params, draft, openId, focused, answers);
      return;
    }
    try {
      if (params.mode === 'new') {
        const event = Model.eventWrite(draft, undefined);
        await answers.write(nameIn(params, draft.calendarId), 'add', () =>
          Writes.createEvent(hass, draft.calendarId, event),
        );
      } else {
        const entry = params.entry;
        if (!entry?.uid) throw new Error('The event has no identifier to save it by');
        const { uid, recurrence_id: recurrenceId } = entry;
        const event = Model.eventWrite(saved, original, recurrenceId ? range : undefined);
        await answers.write(nameIn(params, params.calendarId), 'change', () =>
          Writes.updateEvent(
            hass,
            { entityId: params.calendarId, uid, recurrenceId, range },
            event,
          ),
        );
      }
    } catch (error) {
      Logger.warn('Event popover: saving failed', error);
      if (params.mode === 'new' && connectionLost(error)) {
        params.unconfirmed?.(draft.calendarId);
        if (openId !== this._openId) return;
        this._phase = 'unconfirmed';
        this._error = 'Not confirmed yet';
        await this.updateComplete;
        if (openId === this._openId && !this._closing) {
          this.renderRoot.querySelector<HTMLButtonElement>('.foot button')?.focus();
        }
        return;
      }
      if (openId !== this._openId) return;
      this._phase = 'edit';
      this._error = refusal(error);
      this._refocusAfterFailure(focused, openId);
      return;
    }
    params.updated(draft.calendarId);
    if (openId === this._openId) this._finish();
  }

  /**
   * Reads an event as its calendar holds it now, before it is written over (backlog item 983): it
   * may have been changed elsewhere since the popover opened, or since the card last heard. Without
   * an answer nothing is written: what it was opened with may be a date of a series by now.
   *
   * A write over more than one occurrence needs more than that. The series has to
   * repeat as it did: changed from a later day on elsewhere, it ends its rule there. Written over
   * with the rule it had, those days came twice; written with the rule it has now, from its first
   * day on, they were erased. Nor may it be written from a day that would take others along
   * (`Model.losesDays`), as a day lost this way can't be brought back; nor moved to another calendar
   * with a day changed alone, which would stand in both (`Model.doublesDays`). A day anybody said was
   * changed alone while the calendar was read counts as well.
   *
   * @param hass - Home Assistant
   * @param params - What the popover opened with
   * @param draft - The draft
   * @param original - The draft the popover opened with
   * @param range - For a repeating event, which occurrences the change covers
   * @param stop - Ends the reading at once
   * @returns The draft it would open with now, or why nothing may be written
   */
  private async _asItStands(
    hass: Types.Hass,
    { entry, calendarId }: Model.PopoverParams,
    draft: Model.Draft,
    original: Model.Draft,
    range: Writes.RecurrenceRange | undefined,
    stop: AbortSignal,
  ): Promise<{ now?: Model.Draft; problem?: SaveProblem }> {
    const series = Model.changesSeries(entry, range);
    const parts = series && entry?.recurrence_id;
    const until = Date.now() + ANSWER_WAIT;
    const rows: Types.CalendarEventData[] = [];
    const alone: Types.CalendarEventData[] = [];
    let found: FoundEvent | undefined;
    // An integration may answer for fewer days than it is asked, from the first on. So a long
    // answer without the event at its time says nothing of it, and the days around it are asked for alone.
    for (const long of parts ? [true, false] : [false]) {
      const near = series ? Model.seriesWindow(original) : eventWindow(original.times);
      const span = long ? Model.partsWindow(original) : near;
      const wait = until - Date.now();
      const reach = long ? 'cut' : series ? 'whole' : undefined;
      const read = await readEvents(hass, calendarId, span, wait, entry ?? {}, reach, stop);
      if (stop.aborted || !read.rows) {
        return { problem: series ? 'eventSeriesUnchecked' : 'eventUnchecked' };
      }
      rows.push(...read.rows);
      alone.push(...read.said.filter((row) => row.recurrence_id && !row.rrule));
      // All that was read counts: a day named as the event is stays another one in a short answer.
      // And a day only the long one holds isn't the event, which the short one would hold too.
      found = findEvent(rows, entry, original.times) && findEvent(read.rows, entry, original.times);
      if (found && Times.sameTimes(found.times, original.times)) break;
    }
    const changed = (found?.entry.rrule || undefined) !== original.storedRule;
    // An occurrence changed alone has no rule, and is still that occurrence. An event with no
    // occurrence named is another one once it repeats otherwise.
    if (!found || (changed && !entry?.recurrence_id)) {
      return { problem: series ? 'eventSeriesChanged' : 'eventGone' };
    }
    const { summary, description = '', location = '' } = found.entry;
    const now = { ...original, summary, description, location, times: found.times };
    if (series && changed) return { problem: 'eventSeriesChanged' };
    if (!parts) return { now };
    rows.push(...alone);
    if (draft.calendarId === calendarId) {
      return { now, ...(Model.losesDays(rows, found.row) && { problem: 'eventSeriesBound' }) };
    }
    const doubles = Model.doublesDays(rows, found.row, draft, original);
    return { now, ...(doubles && { problem: 'eventSeriesMoveBound' }) };
  }

  /** Names the fields changed both here and elsewhere, for the question about them. */
  private get _bothChanged(): string {
    const names: Record<Model.EventField, string> = {
      summary: this._card('eventTitle'),
      times: this._card('eventDateTime'),
      location: this._t('location'),
      description: this._card('eventNotes'),
    };
    const fields = [...(this._conflict?.there.keys() ?? [])].map((field) => names[field]);
    const list = formatNameList(fields, this._cardLanguage);
    return this._card('eventBothChanged').replace('{fields}', () => list);
  }

  /**
   * Adds a new event to every calendar picked (backlog item 861): one write each, all at once, each
   * landing or failing on its own, since Home Assistant has no command that adds to several.
   *
   * Every calendar written to is refreshed. Where some were refused, the popover stays open on
   * those alone and names them with Home Assistant's reason, so Add tries them again without
   * writing a second copy where one landed: Home Assistant hands no identifier back to tell a copy
   * already there. A calendar whose write went unanswered as the connection dropped is refreshed
   * and left out of a retry, as a single add's is (`unconfirmed`), and named as not confirmed until
   * the popover closes, a later try's success included; where nothing was refused, the popover
   * then stays as a single add's does once unconfirmed.
   *
   * @param hass - Home Assistant
   * @param params - What the popover opened with
   * @param draft - The draft, naming its calendars
   * @param openId - The open this add belongs to
   * @param focused - What had the focus as the save began (`_refocusAfterFailure`)
   * @param answers - Keeps what the calendars answer
   */
  private async _addToSeveral(
    hass: Types.Hass,
    params: Model.PopoverParams,
    draft: Model.Draft,
    openId: number,
    focused: HTMLElement | null,
    answers: SaveAnswers,
  ): Promise<void> {
    const ids = Model.draftCalendars(draft).filter((id) => !this._written.has(id));
    const before = this._unanswered;
    const event = Model.eventWrite(draft, undefined);
    before.forEach((id) => answers.doubt(nameIn(params, id)));
    const results = await Promise.allSettled(
      ids.map((id) =>
        answers.write(nameIn(params, id), 'addAmong', () => Writes.createEvent(hass, id, event)),
      ),
    );
    const added: string[] = [];
    const unanswered: string[] = [];
    const refused = new Map<string, string[]>();
    results.forEach((result, at) => {
      const id = ids[at];
      if (result.status === 'fulfilled') {
        added.push(id);
        return;
      }
      Logger.warn(`Event popover: adding to ${id} failed`, result.reason);
      if (connectionLost(result.reason)) {
        unanswered.push(id);
        return;
      }
      const reason = refusal(result.reason);
      refused.set(reason, [...(refused.get(reason) ?? []), id]);
    });
    const unsure = [...before, ...unanswered];
    // Another event may have opened in it since, whose own add hasn't been written.
    if (openId === this._openId) {
      this._written = new Set([...this._written, ...added, ...unanswered]);
      this._unanswered = unsure;
    }
    if (added.length) params.updated(...added);
    unanswered.forEach((id) => params.unconfirmed?.(id));
    // A calendar an earlier try left unanswered is still named once the rest are added.
    const doubts = params.calendars.map(({ id }) => id).filter((id) => unsure.includes(id));
    if (!doubts.length && !refused.size) {
      if (openId === this._openId) this._finish();
      return;
    }
    if (openId !== this._openId) return;
    const uncertain = doubts.length
      ? this._card('notConfirmedIn').replace('{calendars}', () => this._calendarNames(doubts))
      : undefined;
    if (!refused.size) {
      this._phase = 'unconfirmed';
      this._error = uncertain;
      await this.updateComplete;
      if (openId === this._openId && !this._closing) {
        this.renderRoot.querySelector<HTMLButtonElement>('.foot button')?.focus();
      }
      return;
    }
    const left = ids.filter((id) => [...refused.values()].some((each) => each.includes(id)));
    this._draft = { ...draft, calendarId: left[0], alsoIn: left.slice(1) };
    this._phase = 'edit';
    this._error = [
      ...[...refused].map(([reason, each]) =>
        this._card('notAddedTo')
          .replace('{calendars}', () => this._calendarNames(each))
          .replace('{reason}', () => reason),
      ),
      // A calendar whose write went unanswered may hold the event already, so it is named too.
      ...(uncertain ? [uncertain] : []),
    ].join(' ');
    this._refocusAfterFailure(focused, openId);
  }

  /**
   * Moves the event to the calendar picked: adds it there, then deletes it from its own. In that
   * order, so a failure part way leaves it in both calendars rather than in neither.
   *
   * A repeating event moves as the occurrences chosen do: the one pressed alone, as a single
   * event, or, where `_seriesMovable`, the series from it on. Occurrences deleted from that
   * part come back as plain occurrences of the series, as would those changed on their own, for
   * which it isn't moved (`Model.doublesDays`): Home Assistant's commands cannot carry either to
   * another calendar. Nor can they carry anything
   * but the fields the popover shows, so a status, guests or reminders an integration keeps of
   * its own stay behind.
   *
   * @param hass - Home Assistant
   * @param params - What the popover opened with
   * @param draft - The draft, naming the calendar to move to
   * @param original - The draft the popover opened with
   * @param range - For a repeating event, which occurrences
   * @param openId - The open this move belongs to
   * @param focused - What had the focus as the save began (`_refocusAfterFailure`)
   * @param answers - Keeps what the calendars answer
   */
  private async _move(
    hass: Types.Hass,
    params: Model.PopoverParams,
    draft: Model.Draft,
    original: Model.Draft | undefined,
    range: Writes.RecurrenceRange | undefined,
    openId: number,
    focused: HTMLElement | null,
    answers: SaveAnswers,
  ): Promise<void> {
    const entry = params.entry;
    const from = params.calendarId;
    let added = false;
    try {
      if (!entry?.uid) throw new Error('The event has no identifier to move it by');
      const scoped = entry.recurrence_id ? (range ?? '') : undefined;
      const event = Model.eventWrite(draft, original, scoped);
      // Offered only where it is safe (`_seriesMovable`); checked again before anything is
      // written, because the delete below would take the series' future with it.
      if (scoped === 'THISANDFUTURE' && !Model.seriesMovable(event.rrule)) {
        throw new Error('This series cannot be moved from here on');
      }
      await answers.write(nameIn(params, draft.calendarId), 'add', () =>
        Writes.createEvent(hass, draft.calendarId, event),
      );
      added = true;
      const { uid, recurrence_id: recurrenceId } = entry;
      await answers.write(nameIn(params, from), 'change', () =>
        Writes.deleteEvent(hass, { entityId: from, uid, recurrenceId, range: scoped }),
      );
    } catch (error) {
      Logger.warn('Event popover: moving failed', error);
      if (added) params.updated(draft.calendarId);
      if (openId !== this._openId) return;
      this._phase = 'edit';
      this._error = refusal(error);
      // Added but not deleted: the event is in both calendars, and the copy added cannot be
      // reached from here, so nothing more is offered that would write it a third time.
      if (added) this._settle(draft);
      this._refocusAfterFailure(focused, openId);
      return;
    }
    params.updated(draft.calendarId, from);
    if (openId === this._openId) this._finish();
  }

  /**
   * Whether a move may take the series from the occurrence pressed on: the occurrence carries
   * its series' rule, and the rule ends never or on a date (`Model.seriesMovable`). Anywhere
   * else only the occurrence pressed moves.
   */
  private get _seriesMovable(): boolean {
    const draft = this._draft;
    if (!draft) return false;
    return Model.seriesMovable(Model.eventWrite(draft, this._original, 'THISANDFUTURE').rrule);
  }

  /**
   * Leaves the popover showing a draft that was written in part, with nothing more to save or
   * delete: it closes as it is.
   *
   * @param draft - The draft as written
   */
  private _settle(draft: Model.Draft): void {
    const params = this._params;
    if (!params) return;
    this._params = { ...params, display: undefined, canEdit: false, canDelete: false };
    this._map = this._mapForLocation();
    this._original = { ...draft, times: { ...draft.times } };
  }

  /**
   * Deletes the event, or the occurrences chosen, and closes.
   *
   * @param range - For a repeating event, which occurrences
   */
  private async _delete(range: Writes.RecurrenceRange): Promise<void> {
    const params = this._params;
    const entry = params?.entry;
    const hass = this.hass;
    if (this._busy || !params || !entry?.uid || !hass) return;

    const openId = this._openId;
    const answers = this._startAnswers();
    this._deleting = true;
    this._phase = 'saving';
    this._error = undefined;
    try {
      const { uid, recurrence_id: recurrenceId } = entry;
      await answers.write(nameIn(params, params.calendarId), 'change', () =>
        Writes.deleteEvent(hass, {
          entityId: params.calendarId,
          uid,
          recurrenceId,
          range: recurrenceId ? range : undefined,
        }),
      );
    } catch (error) {
      Logger.warn('Event popover: deleting failed', error);
      if (openId !== this._openId) return;
      this._deleting = false;
      this._phase = 'delete';
      this._error = refusal(error);
      return;
    }
    params.updated(params.calendarId);
    if (openId === this._openId) this._finish();
  }

  //---------------------------------------------------------------------------
  // INPUT
  //---------------------------------------------------------------------------

  /**
   * Escape throws the changes away, the one undo the popover has, or backs out of a question, or of
   * a save not yet written. While a write is under way it does nothing, as `_requestClose` refuses
   * then.
   */
  private readonly _onCancel = (ev: Event): void => {
    ev.preventDefault();
    if (this._asks) {
      this._backOut();
      return;
    }
    this._leaveNow();
  };

  /**
   * A press that starts and ends on the backdrop closes the popover, as Cancel does. Both ends
   * count, so the click a press on the card derives from the gesture that opened it cannot close
   * it. A press of the main button is followed to its end, which a cell left during it waits for
   * (`_leaveCell`), as does a button the keyboard revealed (`_holdReveal`); the middle or the
   * right button, or a second finger, ends in no click. One pointer's press under way is not
   * taken over by another's.
   */
  private readonly _onPointerDown = (ev: PointerEvent): void => {
    this._backdropDown = ev.target === this._dialog;
    if (ev.isPrimary === false || (typeof ev.button === 'number' && ev.button !== 0)) return;
    this._pointerIn = this._waitsFor;
    const press = this._press;
    if (press && !press.lifted && press.id !== ev.pointerId) return;
    this._press = { id: ev.pointerId, lifted: false };
    this._followPress(true);
    this._holdReveal();
  };

  /**
   * Keeps an Add form's Close or Edit Description where the keyboard revealed it for the press. It
   * takes its room only while it has the keyboard's focus (`.reveal` in popover-shell.ts), and a
   * mouse's press moves the focus as it goes down: whatever was under it moved up by its height
   * before the press came up, the browser looked again for what was pressed and found the panel,
   * and the click went nowhere, a press on the calendar, the description or Delete among them.
   * Released as a press ends (`_endPress`), once its click has found what it was meant for.
   *
   * A hold still in place when a press begins is kept, not released: it is left by a press no
   * click followed, a finger or a pen held long or a Control-click in Chromium on a Mac, whose
   * focus has moved on. Released here, the button gave its room back as this press went down, and
   * the same 37px moved under it a press later. This press's end releases it with the rest. Nor
   * does the context menu such a press opens release it: WebKit sends a Control-click's click
   * after its context menu, which then went to the panel.
   */
  private _holdReveal(): void {
    const active = this.shadowRoot?.activeElement;
    if (!(active instanceof HTMLElement) || !active.classList.contains('reveal')) return;
    try {
      if (!active.matches(':focus-visible')) return;
    } catch {
      // A browser that cannot read :focus-visible drops the rule that hides the button as well.
      return;
    }
    active.setAttribute('data-held', '');
    this._heldReveals.add(active);
  }

  /** Gives every held button its room back (`_holdReveal`). */
  private _releaseReveal(): void {
    for (const reveal of this._heldReveals) reveal.removeAttribute('data-held');
    this._heldReveals.clear();
  }

  /**
   * Follows the press under way to its end, wherever it ends: its pointer lifting, then the click
   * that follows, or its pointer-cancel. Heard on the window in the capture phase, before
   * anything else, since a press that began in the popover may end outside it, over a dialog
   * opened above it meanwhile.
   */
  private readonly _pressEnd = {
    handleEvent: (ev: Event): void => {
      const press = this._press;
      if (!press) return;
      if (ev.type === 'click') {
        if (press.lifted) this._endPress();
        return;
      }
      if ((ev as PointerEvent).pointerId !== press.id) return;
      if (ev.type === 'pointerup') press.lifted = true;
      else this._endPress();
    },
    capture: true,
  };

  /**
   * Starts or stops following a press to its end (`_pressEnd`).
   *
   * @param on - Whether a press is under way
   */
  private _followPress(on: boolean): void {
    for (const type of ['pointerup', 'pointercancel', 'click']) {
      if (on) window.addEventListener(type, this._pressEnd, true);
      else window.removeEventListener(type, this._pressEnd, true);
    }
  }

  /** Stops closing the popover when the card's zone changes. */
  private _stopZoneWatch?: () => void;

  /** Whether the card's zone changed, or its event was hidden, since the popover opened. */
  private _outdated = false;

  /** What the card's watch over the event is told once the popover has closed (`PopoverParams.watch`). */
  private _unwatch?: () => void;

  /**
   * Has the card watch over the event the popover shows, and closes it once that is hidden.
   *
   * @param params - What the card handed over; none as the popover closes
   * @returns False where it is hidden already
   */
  private _watchEvent(params?: Model.PopoverParams): boolean {
    this._unwatch?.();
    this._unwatch = params?.watch?.(() => {
      this._outdated = true;
      this._requestClose('discard');
    });
    return !params?.watch || this._unwatch !== undefined;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._watchMidnight();
    // Its fields hold wall times read in the zone it opened in; saved in another they would move
    // the event. So a change of zone closes it without writing, a question about which events to
    // change included. A write under way finishes; should it fail, the popover closes then
    // rather than offer its fields again (`updated`).
    this._stopZoneWatch ??= Zone.onChange(() => {
      if (!this._params) return;
      this._outdated = true;
      this._requestClose('discard');
    });
  }

  disconnectedCallback(): void {
    this._removeFieldPicker();
    super.disconnectedCallback();
    this._stopZoneWatch?.();
    this._stopZoneWatch = undefined;
    this._followPress(false);
    this._stopMidnight();
    this._endTodo();
  }

  /** Ends the to-do session this popover still owns, once: on close, detach or another's open. */
  private _endTodo(): void {
    const todo = this._todo;
    this._todo = undefined;
    this._todoAttached = undefined;
    todo?.dispose();
  }

  /**
   * The press under way has ended, the element its click goes to already chosen, or it never
   * will: a cell its field left during it stops being edited now. The click that follows its
   * lifting ends it, or its pointer-cancel; and a key once it has lifted, since a press no click
   * followed, such as a finger held long, would otherwise keep a cell the keyboard leaves open.
   */
  private _endPress(): void {
    this._followPress(false);
    this._press = undefined;
    this._releaseReveal();
    const left = this._leftDuringPress;
    this._leftDuringPress = undefined;
    if (left && this._editing === left) this._editing = undefined;
    // What it says moves the rows of a sheet as well.
    if (left === 'year' && this._yearWrong) this._sayYearWrong();
  }

  /**
   * Starts editing a cell its field has the focus of, and keeps it: a press that left it and came
   * back to it, as one into the description's text, has nothing to close once it ends.
   *
   * @param cell - The cell the focus came to
   */
  private _enterCell(cell: Cell): void {
    this._editing = cell;
    if (this._leftDuringPress === cell) this._leftDuringPress = undefined;
  }

  /**
   * Stops editing a cell whose field the focus has left: a description becomes its text again, and
   * a location gives its map back. Left during a press in the popover, it keeps its shape until
   * the press ends (`_endPress`). The focus moves as a press goes down, a mouse's or a trackpad's
   * at its pointer-down and a finger's just before its click, and the browser looks for what was
   * pressed again as the press comes up. A cell changing height in between moved it out from under
   * the press: the foot under a popover that opened below its press, the time above in one that
   * grew up from it or in a sheet. The press then ended somewhere else and its button heard no
   * click, so Add or Save needed a second press.
   *
   * @param cell - The cell the focus left
   */
  private _leaveCell(cell: Cell): void {
    if (this._editing !== cell) return;
    if (this._press) {
      this._leftDuringPress = cell;
      return;
    }
    this._editing = undefined;
  }

  /**
   * A field the derived events focused anyway leaves the focus where the popover put it. Not one
   * the keyboard or a screen reader's press may have focused, nor one the popover focuses itself,
   * as Edit Description does.
   */
  private readonly _ghostFocus = {
    handleEvent: (ev: FocusEvent): void => {
      if (this._keyed || this._focusing) return;
      if (!this._ghostPossible || Date.now() - this._openedAt > Shell.GHOST_MS) return;
      const target = ev.target as HTMLElement | null;
      if (!target || target.id === 'popover-title') return;
      if (!target.matches('input, textarea, select')) return;
      target.blur();
      this._focusStart();
    },
    capture: true,
  };

  /**
   * Puts focus where the panel starts, on purpose (`_focusOnPurpose`): `_ghostFocus` never takes
   * it for a derived event's. A to-do's add form starts in its title field however it opened, and
   * opened by a finger, that guard blurred the title only to focus it again, over and over. Opened
   * on a question, as by a drop in a grid, it starts on the answers.
   */
  protected _focusStart(): void {
    if (this._asks) {
      this._focusAnswer();
      return;
    }
    this._focusing = true;
    try {
      super._focusStart();
    } finally {
      this._focusing = false;
    }
  }

  /**
   * A click: the derived one of the opening touch, swallowed (`_ghostGuard`), or one on the
   * backdrop, which does as Cancel does (`_pressToLeave`). One whose press went down while the
   * popover waited for something is for that alone: once that is over, by a read that failed under
   * the finger, it does nothing, where Cancel would throw the draft away. In the capture phase, so
   * both run before any button's own click.
   */
  private readonly _onClick = {
    handleEvent: (ev: MouseEvent): void => {
      this._ghostGuard.handleEvent(ev);
      if (ev.defaultPrevented) return;
      // No pointer made it: what it focuses is meant, as what a key does (`_ghostFocus`).
      if (!ev.detail) this._keyed = true;
      const during = ev.detail ? this._pointerIn : this._spaceIn?.during;
      if (ev.detail) this._pointerIn = undefined;
      else this._spaceIn = undefined;
      if (during && during !== this._waitsFor) {
        ev.preventDefault();
        ev.stopPropagation();
        this._guardRepeatPress(ev);
        return;
      }
      if (this._isBackdropPress(ev)) this._pressToLeave(ev);
    },
    capture: true,
  };

  /**
   * A key: what is focused from now on may be the keyboard's (`_ghostFocus`), and a press that
   * has lifted and no click followed is over (`_endPress`). It stays in the popover
   * (`_keepKeys`). Escape held down does what it did once, and so does Return on a button that
   * writes or dismisses: what it went back to stays.
   */
  private readonly _onKeyDown = (ev: KeyboardEvent): void => {
    this._keyed = true;
    const { key, repeat, target } = ev;
    const dismisses = target instanceof Element && target.closest('[data-guard-press]') !== null;
    if (repeat && (key === 'Escape' || (key === 'Enter' && dismisses))) ev.preventDefault();
    // Return presses a button as it goes down, so nothing can come between the two.
    if (!repeat && key === ' ') this._noteSpace(target);
    if (this._press?.lifted) this._endPress();
    this._keepKeys(ev);
  };

  /**
   * Notes what the popover waits for as Space goes down on a button, which it presses as it comes
   * up. Only until that click could have come: no later than a task after the key is up, since the
   * click follows keyup's listeners, or than the focus leaves the button, which it then never
   * presses. Kept longer it would take the next click without a pointer, a screen reader's, for its.
   *
   * @param target - What Space went down on
   */
  private _noteSpace(target: EventTarget | null): void {
    const button = target instanceof Element ? target.closest('button') : null;
    const space = { during: this._waitsFor };
    this._spaceIn = undefined;
    if (!button || !space.during) return;
    this._spaceIn = space;
    const forget = (): void => {
      button.removeEventListener('blur', forget);
      window.removeEventListener('keyup', up, true);
      if (this._spaceIn === space) this._spaceIn = undefined;
    };
    const up = (ev: KeyboardEvent): void => {
      if (ev.key === ' ') setTimeout(forget);
    };
    button.addEventListener('blur', forget);
    window.addEventListener('keyup', up, true);
  }

  /**
   * Moves the focus into a field itself, which `_ghostFocus` leaves be: the popover means it,
   * whatever press or click asked for it.
   *
   * @param field - The field, if it is drawn
   */
  private _focusOnPurpose(field: HTMLElement | null): void {
    this._focusing = true;
    try {
      field?.focus();
    } finally {
      this._focusing = false;
    }
  }

  /**
   * Opens the time's editor, and takes the focus into it: the button pressed is drawn no more, and
   * the focus would fall to the page with it.
   */
  private _openTime(): void {
    this._editing = 'time';
    void this.updateComplete.then(() => {
      if (this._editing !== 'time') return;
      this._focusOnPurpose(
        this.renderRoot.querySelector<HTMLElement>(
          '.cell.time.open input, .cell.time.open .row-choice',
        ),
      );
    });
  }

  /** Closes the time's editor with Done, and puts the focus back on the time, as on opening. */
  private _closeTime(): void {
    this._editing = undefined;
    this._stepHeld = undefined;
    void this.updateComplete.then(() => {
      if (this._editing !== undefined) return;
      this._focusOnPurpose(this.renderRoot.querySelector<HTMLElement>('button.cell.time'));
    });
  }

  /** The control in the popover that has the focus, if any. */
  private get _focused(): HTMLElement | null {
    const active = (this.renderRoot as ShadowRoot).activeElement;
    return active instanceof HTMLElement ? active : null;
  }

  /**
   * Gives the focus back after a save that failed. The panel took no input while it saved, which
   * dropped the focus to the page, and the control pressed may be drawn anew or gone: Save, or a
   * choice of the question. So it goes back to that control where it is still there, else to Save,
   * else where the popover starts.
   *
   * @param from - What had the focus as the save began
   * @param openId - The open the save belongs to
   */
  private _refocusAfterFailure(from: HTMLElement | null, openId: number): void {
    void this.updateComplete.then(() => {
      if (openId !== this._openId || this._busy) return;
      this.renderRoot.querySelector('.error')?.scrollIntoView({ block: 'nearest' });
      const now = this._focused;
      // A press on the backdrop leaves it on the dialog, as one on a button does in WebKit, and
      // that is no control.
      if (now?.isConnected && now !== this._dialog) return;
      const back =
        from?.isConnected && from !== this._dialog
          ? from
          : this.renderRoot.querySelector<HTMLElement>('.foot .btn.primary');
      if (back) this._focusOnPurpose(back);
      else this._focusStart();
    });
  }

  private _update(changes: Partial<Model.Draft>): void {
    if (!this._draft || this._busy) return;
    const chose = this._choosesScope;
    const calendar = this._draft.calendarId;
    this._draft = { ...this._draft, ...changes };
    // A year refused until now that the event's new date counts from: the notes take it at once.
    if (changes.times && this._yearTyped !== undefined && !this._yearWrong) {
      this._takeYear(this._yearTyped);
      this._yearTyped = undefined;
    }
    // Changed under its question so that one answer is left, or both are again: chosen afresh. So is
    // what to move, whose answer says what it brings back, once another calendar is picked.
    const picked = this._drawn === 'update' && this._draft.calendarId !== calendar;
    if (picked || chose !== this._choosesScope) this._scope = undefined;
    this._error = undefined;
    this._params?.changed?.(this._draft);
  }

  /**
   * Moves the event, and its repeat with it, so the series stays on the day it moved to.
   *
   * @param times - The new times
   * @param from - What the repeat was chosen for: the draft, or the start held while it is typed
   */
  private _setTimes(
    times: Times.EventTimes,
    from: Pick<Model.Draft, 'times' | 'repeat'> | undefined = this._draft,
  ): void {
    if (!this._draft || !from) return;
    this._update({
      times,
      repeat: Model.rebaseRepeat(from.repeat, from.times.start, times.start),
    });
  }

  /** Holds the start across edits until focus leaves its field, not while the picker borrows it. */
  private readonly _holdStart = (): void => {
    if (this._fieldPicker?.field === this._focused) return;
    const draft = this._draft;
    if (draft) this._startHeld = { times: draft.times, repeat: draft.repeat };
  };

  private _removeFieldPicker(): void {
    const opened = this._fieldPicker;
    this._fieldPicker = undefined;
    opened?.picker.remove();
  }

  private readonly _openFieldPicker: OpenDateField = (field, pick) => {
    const params = this._params;
    if (!params || this._busy || this._fieldPicker) return;
    const picker = openDateFieldPicker(field, field.value, {
      dark: params.dark,
      feedback: params.feedback,
      language: this._cardLanguage,
      keyboard: !this._pressedLast,
      calendar: params.datePickerCalendar?.() ?? {
        firstDay: getFirstDayOfWeek('system', this.hass?.locale),
        todayColor: 'var(--primary-color, #03a9f4)',
        tints: {},
        isWeekend: (day: Date) => isWeekendDate(day, this.hass),
      },
      focus: (button) => this._focusOnPurpose(button),
      pick: (day) => {
        if (day !== field.value) pick(day);
      },
      didClose: () => {
        this._fieldPicker = undefined;
      },
    });
    if (picker) this._fieldPicker = { field, picker };
  };

  private _setStartDate(value: string): void {
    const from = this._startHeld ?? this._draft;
    const start = from && Times.withDate(from.times.start, value);
    if (from && start) this._setTimes(Times.moveStart(from.times, start, 'date'), from);
  }

  private _setStartTime(value: string): void {
    const from = this._startHeld ?? this._draft;
    const start = from && Times.withTime(from.times.start, value);
    if (from && start) this._setTimes(Times.moveStart(from.times, start), from);
  }

  private _setEndDate(value: string): void {
    const draft = this._draft;
    const end = draft && Times.withDate(draft.times.end, value);
    if (draft && end) this._setTimes({ ...draft.times, end });
  }

  private _setEndTime(value: string): void {
    const draft = this._draft;
    const end = draft && Times.withTime(draft.times.end, value);
    if (draft && end) this._setTimes({ ...draft.times, end });
  }

  private _setAllDay(allDay: boolean): void {
    const draft = this._draft;
    if (!draft) return;
    this._stepHeld = undefined;
    if (allDay && !draft.times.allDay) this._timedBefore = draft.times;
    const before = this._timedBefore;
    this._setTimes(
      !allDay && draft.times.allDay && before
        ? Times.restoreTimes(draft.times, before)
        : Times.setAllDay(draft.times, allDay, Zone.hours(new Date())),
    );
  }

  private _setFrequency(freq: (typeof FREQUENCIES)[number]): void {
    const draft = this._draft;
    if (!draft) return;
    this._update({
      repeat:
        freq === 'none'
          ? { kind: 'none' }
          : { kind: 'rule', rule: RRule.defaultRule(freq, draft.times.start) },
    });
  }

  private _setRule(changes: Partial<RRule.RepeatRule>): void {
    const repeat = this._draft?.repeat;
    if (repeat?.kind !== 'rule') return;
    this._update({ repeat: { kind: 'rule', rule: { ...repeat.rule, ...changes } } });
  }

  private _toggleWeekday(day: RRule.Weekday): void {
    const repeat = this._draft?.repeat;
    if (repeat?.kind !== 'rule') return;
    const has = repeat.rule.weekdays.includes(day);
    const weekdays = has
      ? repeat.rule.weekdays.filter((value) => value !== day)
      : WEEKDAYS.filter((value) => value === day || repeat.rule.weekdays.includes(value));
    if (weekdays.length) this._setRule({ weekdays });
  }

  /** Switches how the rule ends, starting from the count or date Home Assistant's editor fills in. */
  private _setEnd(kind: RRule.RepeatEnd['kind']): void {
    const repeat = this._draft?.repeat;
    if (repeat?.kind !== 'rule') return;
    this._setRule({ end: RRule.defaultEnd(kind, repeat.rule.freq) });
  }

  //---------------------------------------------------------------------------
  // MAP
  //---------------------------------------------------------------------------

  /**
   * Draws the map under the location, when the location is a place Home Assistant knows. Not for
   * a private event, whose place is neither shown nor looked up, nor for a location listing
   * several places (`severalPlaces`).
   */
  private async _loadMap(): Promise<void> {
    const params = this._params;
    const location = (params?.display?.location ?? params?.entry?.location ?? '').trim();
    if (!params || params.mode !== 'event' || !location || params.private) return;
    if (params.severalPlaces) return;

    const place = await EventMap.resolveLocation(location, this.hass, MAP_WIDTH);
    if (!place || this._params !== params) return;
    const token = await EventMap.mapTilesToken(this.hass);
    if (!token || this._params !== params) return;

    const density = (window.devicePixelRatio ?? 1) >= 1.5 ? 2 : 1;
    const { tiles, tileSize } = EventMap.mapTiles(
      place,
      { width: MAP_WIDTH, height: MAP_HEIGHT },
      token,
      density,
      place.zoom,
    );
    this._map = {
      tiles,
      tileSize,
      href: EventMap.mapsSearchUrl(location),
      label: location,
      source: place.source,
    };
  }

  //---------------------------------------------------------------------------
  // WORDS
  //---------------------------------------------------------------------------

  private _t(key: StringKey): string {
    const [id, fallback] = T[key];
    const value = this.hass?.localize?.(id);
    return value && value !== id ? value : fallback;
  }

  /**
   * The card's own words for the title and the notes fields: Title and Notes, as a to-do's
   * fields are named, where Home Assistant's own event dialog says Summary and Description. In the
   * card's language, as the to-do half's are.
   */
  private _card(
    key:
      | 'eventTitle'
      | 'eventNotes'
      | 'eventSince'
      | 'eventSinceRange'
      | 'datePickerYear'
      | 'addEvent'
      | 'notAddedTo'
      | 'notConfirmedIn'
      | 'eventBothChanged'
      | 'eventSaveMine'
      | 'eventDateTime'
      | 'eventSeriesReturns'
      | SaveProblem,
  ): string {
    return Localize.getTranslations(this._cardLanguage)[key];
  }

  protected override get _spokenLanguage(): string {
    return this._cardLanguage;
  }

  protected override get _namedAsGiven(): boolean {
    return !!this._draft && !!this._displayed('title');
  }

  /** The card's language, for its own words and the lists of names it joins. */
  private get _cardLanguage(): string {
    const params = this._params;
    return params?.cardLanguage ?? params?.language ?? '';
  }

  /**
   * Calendars' names joined as a list in the card's language, "Anna and Ben".
   *
   * @param ids - The calendars, in order
   * @returns Their names
   */
  private _calendarNames(ids: readonly string[]): string {
    return formatNameList(
      ids.map((id) => this._calendar(id)?.name ?? id),
      this._cardLanguage,
    );
  }

  /**
   * The title field's name while it is empty, which also names the dialog: "Add event" for a new
   * event, as the add form's to-do half says "Add to-do", and Title for an event that exists.
   */
  private get _titleName(): string {
    return this._card(this._params?.mode === 'new' ? 'addEvent' : 'eventTitle');
  }

  private _haKey(key: string, fallback: string): string {
    const value = this.hass?.localize?.(key);
    return value && value !== key ? value : fallback;
  }

  private _ruleText(rrule: string | undefined): string | undefined {
    if (!rrule) return undefined;
    return (
      RRule.describeRRule(
        rrule,
        (key) => this.hass?.localize?.(key) ?? '',
        this._params?.language ?? 'en',
      ) ?? rrule
    );
  }

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  protected render(): TemplateResult | typeof nothing {
    const params = this._params;
    // A session already ended is never drawn again, as after a detach.
    if (params?.todo) {
      return this._todo === params.todo ? this._renderTodo(params) : html`<dialog></dialog>`;
    }
    const draft = this._draft;
    if (!params || !draft) return html`<dialog></dialog>`;
    if (params.shared) return this._renderShared(params, params.shared, draft);

    const color = this._calendar(draft.calendarId)?.color ?? params.color ?? 'var(--primary-color)';
    const place = this._place;
    const titleText = this._displayed('title');
    const details = params.mode !== 'new';
    const back = details && !!params.attach;
    const exitLabel = this._t(back ? 'back' : 'close');

    return html`
      <dialog
        class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${this._lifted ? ' lifted' : ''}"
        ?data-placed=${this._sheet || !!place}
        style=${Shell.placedStyle(this._sheet, place, this._lift)}
        aria-labelledby="popover-title"
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @mousedown=${this._ghostGuard}
        @mouseup=${this._ghostGuard}
        @focusin=${this._ghostFocus}
        @keydown=${this._onKeyDown}
      >
        <div
          class=${this._scrolls ? 'panel scrolls' : 'panel'}
          style="--event-color:${color};${this._roomStyle}${place?.arrow ? `transform-origin:${Shell.arrowPoint(place.arrow)}` : ''}"
          ?inert=${(this._busy && !this._checking) || this._closing}
        >
          <div class="panel-body" ${fadeEdges(Shell.BODY_FADES)}>
            ${Shell.renderGrabber(this._sheet)}
            <h2
              id="popover-title"
              class="visually-hidden"
              tabindex="-1"
              ?autofocus=${!this._titleFirst}
            >
              ${titleText || this._titleName}
            </h2>
            <button
              class=${details ? this._detailsExitClass(back) : 'btn reveal'}
              data-guard-press
              type=${details ? 'button' : nothing}
              aria-label=${details ? exitLabel : nothing}
              title=${details ? exitLabel : nothing}
              @click=${this._pressToLeave}
            >
              ${details ? this._renderDetailsExitContent(back, exitLabel) : exitLabel}
            </button>
            ${this._renderFields()} ${this._renderMap()} ${this._renderError()}
            ${this._renderQuestion()} ${this._renderFoot()}
          </div>
        </div>
        ${Shell.renderBeak(place?.arrow)}
      </dialog>
    `;
  }

  /**
   * A to-do's session in the popover's own frame: the same dialog, glass, beak and handlers as an
   * event's, around the content the session draws.
   *
   * @param params - What the card handed over, a session among it
   * @returns The dialog
   */
  private _renderTodo(params: Model.PopoverParams): TemplateResult {
    const session = params.todo!;
    if (this._todoAttached !== session) {
      this._todoAttached = session;
      session.attach?.(
        this.renderRoot as ShadowRoot,
        () => this.requestUpdate(),
        this._openFieldPicker,
      );
    }
    const place = this._place;
    return html`
      <dialog
        class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${this._lifted ? ' lifted' : ''}"
        ?data-placed=${this._sheet || !!place}
        style=${Shell.placedStyle(this._sheet, place, this._lift)}
        aria-label=${session.label ?? nothing}
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @mousedown=${this._ghostGuard}
        @mouseup=${this._ghostGuard}
        @focusin=${this._ghostFocus}
        @keydown=${this._onKeyDown}
      >
        <div
          class=${this._scrolls ? 'panel scrolls todo-panel' : 'panel todo-panel'}
          style="--event-color:${session.color ?? 'var(--primary-color)'};${this._roomStyle}${place?.arrow ? `transform-origin:${Shell.arrowPoint(place.arrow)}` : ''}"
        >
          <div class="panel-body" ${fadeEdges(Shell.BODY_FADES)}>
            ${Shell.renderGrabber(this._sheet)}${session.render(
              this._closer(),
              session.carry ? undefined : this._renderDetailsExit(params),
            )}
          </div>
        </div>
        ${Shell.renderBeak(place?.arrow)}
      </dialog>
    `;
  }

  private _renderDetailsExit(params: Model.PopoverParams): TemplateResult {
    const back = !!params.attach || params.todoAboveDay === true;
    const label = this._t(back ? 'back' : 'close');
    return html`<button
      type="button"
      class=${this._detailsExitClass(back)}
      data-guard-press
      aria-label=${label}
      title=${label}
      @click=${() => this._requestClose('discard')}
    >
      ${this._renderDetailsExitContent(back, label)}
    </button>`;
  }

  private _detailsExitClass(back: boolean): string {
    return back ? 'btn details-exit details-back' : 'btn details-exit';
  }

  private _renderDetailsExitContent(back: boolean, label: string): TemplateResult {
    return html`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${back ? mdiChevronLeft : mdiClose}></path>
      </svg>
      ${back ? label : nothing}`;
  }

  /**
   * Closes this showing as Cancel does, for a to-do's session, whose writes finish on their own
   * time: once the popover has closed or opened again, a late call closes nothing (spec §10.1).
   *
   * @returns The closer
   */
  private _closer(): () => void {
    const openId = this._openId;
    return () => {
      if (openId === this._openId) this._requestClose('discard');
    };
  }

  /**
   * A new event's form shared with a to-do's (spec §10.1): one dialog, its switch over the half it
   * shows, so changing modes keeps the dialog, its place and the focus on the switch. The event
   * half is today's form; the to-do half is the session's.
   *
   * @param params - What the card handed over
   * @param shared - The to-do half and the switch
   * @param draft - The event half's draft
   * @returns The dialog
   */
  private _renderShared(
    params: Model.PopoverParams,
    shared: Model.SharedAdd,
    draft: Model.Draft,
  ): TemplateResult {
    if (this._todoAttached !== shared.todo) {
      this._todoAttached = shared.todo;
      shared.todo.attach?.(
        this.renderRoot as ShadowRoot,
        () => this.requestUpdate(),
        this._openFieldPicker,
      );
    }
    const todo = this._addMode === 'todo' && this._todo === shared.todo ? shared.todo : undefined;
    const color = todo
      ? (todo.color ?? 'var(--primary-color)')
      : (this._calendar(draft.calendarId)?.color ?? params.color ?? 'var(--primary-color)');
    const place = this._place;
    const titleText = this._displayed('title');
    return html`
      <dialog
        class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${this._lifted ? ' lifted' : ''}"
        ?data-placed=${this._sheet || !!place}
        style=${Shell.placedStyle(this._sheet, place, this._lift)}
        aria-labelledby="popover-title"
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @mousedown=${this._ghostGuard}
        @mouseup=${this._ghostGuard}
        @focusin=${this._ghostFocus}
        @keydown=${this._onKeyDown}
      >
        <div
          class=${`${this._scrolls ? 'panel scrolls' : 'panel'}${todo ? ' todo-panel' : ''}`}
          style="--event-color:${color};${this._roomStyle}${place?.arrow ? `transform-origin:${Shell.arrowPoint(place.arrow)}` : ''}"
          ?inert=${this._busy || this._closing}
        >
          <div class="panel-body" ${fadeEdges(Shell.BODY_FADES)}>
            ${Shell.renderGrabber(this._sheet)}${
              this._phase === 'unconfirmed'
                ? nothing
                : shared.renderSwitch?.(
                    this._addMode,
                    (mode) => this._switchMode(mode),
                    this._busy || !!shared.todo.busy,
                  )
            }${
              todo
                ? todo.render(this._closer())
                : html`<h2
                      id="popover-title"
                      class="visually-hidden"
                      tabindex="-1"
                      ?autofocus=${!this._titleFirst}
                    >
                      ${titleText || this._titleName}
                    </h2>
                    <button
                      class="btn reveal"
                      data-guard-press
                      @click=${() => this._requestClose('discard')}
                    >
                      ${this._t('close')}
                    </button>
                    ${this._renderFields()} ${this._renderMap()} ${this._renderError()}
                    ${this._renderQuestion()} ${this._renderFoot()}`
            }
          </div>
        </div>
        ${Shell.renderBeak(place?.arrow)}
      </dialog>
    `;
  }

  /**
   * Shows the other half of a shared add form, carrying the title, the notes and a day the viewer
   * chose: the event's start day becomes the to-do's due day and back, the times staying the
   * event's own (spec §10.2). A day neither moved stays each half's seed, as + leaves the to-do
   * undated where the event starts on the page shown (backlog item 844). Each half keeps the rest
   * of its draft.
   *
   * @param mode - The half to show
   */
  private _switchMode(mode: Model.AddMode): void {
    const shared = this._params?.shared;
    const draft = this._draft;
    if (
      !shared ||
      !draft ||
      mode === this._addMode ||
      this._busy ||
      this._phase === 'unconfirmed' ||
      shared.todo.busy
    )
      return;
    this._stepHeld = undefined;
    const carry = shared.todo.carry;
    // The day only where the viewer moved the event since the halves last agreed on it, as the
    // form opened or as To-do last handed it over: each half keeps its own seed otherwise, and a
    // due date turned off in the to-do stays off.
    const agreed =
      this._carriedDay ?? (this._original && getLocalDateKey(this._original.times.start));
    if (mode === 'todo') {
      const day = getLocalDateKey(draft.times.start);
      carry?.write({
        title: draft.summary,
        notes: draft.description,
        ...(day !== agreed && { date: day }),
      });
    } else if (carry) {
      const carried = carry.read();
      this._yearTyped = undefined;
      this._update({ summary: carried.title, description: carried.notes });
      if (carried.date) this._setStartDate(carried.date);
      const now = this._draft;
      this._carriedDay = now ? getLocalDateKey(now.times.start) : agreed;
    }
    if (mode === 'todo') this._timeLeftOpen = this._editing === 'time';
    this._editing = mode === 'event' && this._timeLeftOpen ? 'time' : undefined;
    this._error = undefined;
    this._addMode = mode;
    this._params?.modeShown?.(mode);
  }

  /**
   * A field as shown: the card's text, its replacement applied, until it is edited or
   * changed, then what is stored.
   *
   * @param field - Which field
   * @returns The text to show
   */
  private _displayed(field: 'title' | 'location' | 'description'): string {
    const draft = this._draft;
    const original = this._original;
    if (!draft) return '';
    const key = field === 'title' ? 'summary' : field;
    const changed = original && draft[key] !== original[key];
    const display = this._params?.display;
    const editing = this._editing === field;
    const text = !display || changed || editing ? draft[key] : (display[field] ?? draft[key]);
    // In its field stands what is stored, marker and all: what is seen there is what is saved.
    if (field === 'description' && !editing) return EventAge.splitNotes(text).body;
    return field === 'title' && !editing ? this._counted(text, draft) : text;
  }

  /**
   * A title with the count of years its row draws after it, counted anew as the event is edited.
   *
   * @param title - The title
   * @param draft - The draft
   * @returns The title, with its count where the event has one
   */
  private _counted(title: string, draft: Model.Draft): string {
    // An empty title field shows what it is for, not a number alone.
    if (this._editable && !title.trim()) return title;
    const countsFrom = this._params?.countsFrom;
    const from = countsFrom
      ? countsFrom(draft.calendarId, draft.summary, this._settledNotes)
      : EventAge.splitNotes(this._settledNotes).year;
    const count =
      from === null ? null : EventAge.resolveAgeCount(Zone.year(draft.times.start), from);
    return count === null ? title : EventAge.appendAgeCount(title, count);
  }

  private _calendar(id: string): Model.PopoverCalendar | undefined {
    return this._params?.calendars.find((calendar) => calendar.id === id);
  }

  /**
   * A private event's lock before a field that shows Private (`PopoverParams.private`).
   *
   * @param field - Which field
   * @returns The lock, or nothing
   */
  private _lock(field: 'title' | 'location' | 'description'): TemplateResult | typeof nothing {
    return this._params?.private?.[field] ? PrivateLock.renderInlineLock() : nothing;
  }

  /**
   * The event's fields in a to-do's order: the title and the notes in one tile beside the
   * calendar's color, a hairline between them, then the time, the calendar and the location, each
   * a tile of its own. Calendar comes before Location as List does on a to-do, so switching the add
   * form between Event and To-do keeps the rows in place. Notes the event lacks and cannot take
   * leave the tile with its title alone.
   */
  private _renderFields(): TemplateResult {
    const notes = this._renderDescription();
    const row = this._renderCalendar();
    const returning = this._renderReturning();
    const calendar = returning === nothing ? row : html`${row}${returning}`;
    return html`<div class="group">
        <span class="bar"></span>
        <div class="stack">
          <div class="cell joined">
            ${this._renderTitle()}${
              notes === nothing
                ? nothing
                : html`<div class="joined-rule"></div>
                    ${notes}`
            }
          </div>
        </div>
      </div>
      ${this._renderTime()}${this._renderYear()} ${calendar} ${this._renderLocation()}`;
  }

  /**
   * The year in the notes' marker (`event-age.ts`): at rest the notes are shown without it, so here
   * is where it is read, changed and, emptied, taken out. Read aloud it is "Since, Year", which says
   * what the field takes. Emptied it stays until it is left. In notes that hold markup it is only read.
   *
   * @returns The row, or nothing for an event without a marker
   */
  private _renderYear(): TemplateResult | typeof nothing {
    const notes = this._settledNotes;
    const { markers, at } = EventAge.splitNotes(notes);
    const typed = this._yearTyped;
    if (markers.length === 0 && typed === undefined && this._editing !== 'year') return nothing;
    const digits = Model.yearOf(notes) ?? '';
    const name = this._card('eventSince');
    if (!this._editable || (markers.length > 0 && at === undefined)) {
      return html`<div class="cell since field">
        ${fieldIcon(mdiCakeVariantOutline)}<span class="field-label">${name}</span
        ><span class="field-value"><span>${digits}</span></span>
      </div>`;
    }
    return html`<label class="cell since field">
      ${fieldIcon(mdiCakeVariantOutline)}<span class="field-label">${name}</span
      ><input
        class="plain year"
        inputmode="numeric"
        autocomplete="off"
        placeholder="–"
        aria-label=${`${name}, ${this._card('datePickerYear')}`}
        .value=${typed ?? digits}
        @focus=${() => {
          this._yearNotes = this._draft?.description;
          this._enterCell('year');
        }}
        @input=${this._onYearInput}
        @blur=${this._onYearLeft}
      />
    </label>`;
  }

  /**
   * The notes the year is read from: the draft's, or while they are edited, as they were before. So
   * the row and the title's count stand still under the field, and follow once it is left.
   */
  private get _settledNotes(): string {
    const { description } = this._draft!;
    if (this._editing !== 'description') this._settled = description;
    return this._settled ?? description;
  }

  private _settled?: string;

  /** The notes as they stood when the focus came to the year, which every input starts from. */
  private _yearNotes?: string;

  /** What the year's field holds while it isn't what the notes say: as it is typed, or refused. */
  @state() private _yearTyped?: string;

  /**
   * The year its field holds: empty for none, or undefined where it is no year to count from, from
   * 1000 to the event's own, or the one that stands in the notes already.
   */
  private _yearIn(typed: string, notes: string): string | undefined {
    const year = Model.yearDigits(typed);
    const counts =
      /^\d{4}$/.test(year) &&
      Number(year) >= 1000 &&
      Number(year) <= Zone.year(this._draft!.times.start);
    return typed === '' || counts || year === Model.yearOf(notes) ? year : undefined;
  }

  /** Whether the year's field holds no year, which keeps the event from being saved. */
  private get _yearWrong(): boolean {
    const typed = this._yearTyped;
    return (
      typed !== undefined &&
      this._draft !== undefined &&
      this._yearIn(typed, this._draft.description) === undefined
    );
  }

  private _sayYearWrong(): void {
    const latest = String(Zone.year(this._draft!.times.start));
    this._error = this._card('eventSinceRange').replace('{year}', () => latest);
  }

  /** Takes what the year's field holds, a year or none, into the notes it was typed over. */
  private _takeYear(typed: string): void {
    const notes = this._yearNotes ?? this._draft!.description;
    const year = this._yearIn(typed, notes);
    this._update({ description: year === undefined ? notes : Model.changeYear(notes, year) });
  }

  private readonly _onYearInput = (ev: Event): void => {
    this._yearNotes ??= this._draft!.description;
    this._yearTyped = (ev.target as HTMLInputElement).value;
    this._takeYear(this._yearTyped);
  };

  private readonly _onYearLeft = (): void => {
    this._yearNotes = undefined;
    if (!this._yearWrong) this._yearTyped = undefined;
    else if (!this._press) this._sayYearWrong();
    this._leaveCell('year');
  };

  /**
   * Who the event is for, as the title draws them: its row's (`PopoverParams.people`), or once
   * it is moved to another calendar, that calendar's row's (`PopoverCalendar.people`).
   */
  private get _titlePeople(): readonly AvatarData[] | undefined {
    const params = this._params;
    if (params?.mode !== 'event' || params.todo) return undefined;
    const calendarId = this._draft?.calendarId ?? params.calendarId;
    return calendarId === params.calendarId ? params.people : this._calendar(calendarId)?.people;
  }

  /**
   * The title, after who the event is for where its row draws them (`PopoverParams.people`, A43):
   * the avatar run, stacked where there are several, in a row of its own with the title, which
   * keeps its field. A tentative event's tag stays under them.
   */
  private _renderTitle(): TemplateResult {
    const text = this._displayed('title');
    const people = this._titlePeople;
    const who = people?.length ? drawAvatarRun(people, { className: 'row-avatar' }) : undefined;
    if (!this._editable) {
      const tentative =
        this._params?.entry?.status === 'tentative'
          ? html`<span class="badge">${this._t('tentative')}</span>`
          : nothing;
      if (who) {
        return html`<div class="popover-title-row">
            ${who}
            <div class="cell title" dir="auto">${this._lock('title')}${text}</div>
          </div>
          ${tentative}`;
      }
      return html`<div class="cell title" dir="auto">${this._lock('title')}${text}</div>
        ${tentative}`;
    }
    const field = this._renderTitleField(text);
    // A press beside the field, on the avatars, goes into it, as it did on the field's own padding.
    return who
      ? html`<div class="popover-title-row editable" @click=${this._onTitleRowClick}>
          ${who}${field}
        </div>`
      : field;
  }

  /** Takes a press beside the editable title, on its avatars, into its field. */
  private readonly _onTitleRowClick = (ev: MouseEvent): void => {
    const field = this.renderRoot.querySelector<HTMLElement>('textarea.title');
    if (field && ev.target !== field) this._focusOnPurpose(field);
  };

  /**
   * The editable title's field.
   *
   * @param text - The title it shows
   * @returns The field
   */
  private _renderTitleField(text: string): TemplateResult {
    // A field of several lines, so a long title wraps and the field grows with it rather than
    // hiding its end, as a to-do's title does; it still holds one line of words (`oneLine`).
    return html`<textarea
      class="cell title"
      dir=${ownDirection(text)}
      rows="1"
      ?autofocus=${this._titleFirst}
      .value=${text}
      placeholder=${this._titleName}
      aria-label=${this._titleName}
      @focus=${() => this._enterCell('title')}
      @blur=${() => this._leaveCell('title')}
      @beforeinput=${(ev: InputEvent) => {
        // A line break a keyboard sends as input rather than as a key, as a phone's may, confirms
        // as Return does, where a one-line field would have dropped it.
        const linebreak = ev.inputType === 'insertLineBreak' || ev.inputType === 'insertParagraph';
        if (linebreak && !ev.isComposing) {
          ev.preventDefault();
          this._requestClose('save');
        }
      }}
      @input=${(ev: Event) => this._update({ summary: oneLine(ev.target as HTMLTextAreaElement) })}
      @keydown=${(ev: KeyboardEvent) => {
        // Return confirms, as it does in a macOS popover; not while an input method composes or commits.
        // Consumed, because a repeating event then asks which occurrences, which focuses the
        // first answer, and the browser would hand this key's keypress to it and pick it.
        if (ev.key === 'Enter' && !Shell.isComposing(ev)) {
          ev.preventDefault();
          if (!ev.repeat) this._requestClose('save');
        }
      }}
    ></textarea>`;
  }

  private _renderTime(): TemplateResult {
    const params = this._params!;
    const draft = this._draft!;
    const language = this._cardLanguage;
    const [first, gap = '', last] = Model.spanParts(draft.times, {
      language,
      hour24: params.hour24,
      twoDigitHours: params.twoDigitHours === true,
      now: new Date(),
      separator: Localize.getTranslations(language).separator,
    });
    // In the card's language, so in its direction where the dashboard runs the other way: each part
    // between two of its marks, and the two parts between two more, which order them on the line.
    const mark = languageMark(language, this.hass);
    const own = (text: string): string => inLanguageDirection(text, mark);
    const parts = html`<span class="time-part">${own(isolateClockReadings(first))}</span>${
        last
          ? html`${gap}<span class="time-part"
                >${own(isolateClockReadings(last, first + gap))}</span
              >`
          : nothing
      }`;
    const words = mark ? html`${mark}${parts}${mark}` : parts;
    const rule = Model.writtenRule(draft);
    const ruleText =
      draft.repeat.kind === 'custom' ? this._ruleText(draft.repeat.raw) : this._ruleText(rule);

    if (this._editing !== 'time') {
      const summary = html`<div class="when">${words}</div>
        ${draft.times.allDay ? html`<div class="sub">${this._t('allDay')}</div>` : nothing}
        ${ruleText ? html`<div class="sub">${ruleText}</div>` : nothing}`;
      return this._editable
        ? html`<button
            class="cell time field"
            aria-expanded="false"
            @click=${() => this._openTime()}
          >
            ${fieldIcon(mdiClockOutline)}<span class="field-label">${summary}</span>${fieldEnd(
              mdiChevronRight,
            )}
          </button>`
        : html`<div class="cell time field">
            ${fieldIcon(mdiClockOutline)}<span class="field-label">${summary}</span>
          </div>`;
    }

    const times = draft.times;
    // A time a clock change skips moves to the first one that exists, and given back to the field
    // while it was still being typed in, the next key went into the hour it moved to: "2" then "P"
    // on a spring day read 3 PM. Such a time is taken once the field is left; any other as typed.
    const time =
      (bound: 'start' | 'end') =>
      (ev: Event): void => {
        const value = (ev.target as HTMLInputElement).value;
        const at = Times.withTime(times[bound], value);
        if (!at || (Times.timeValue(at) === value) === (ev.type === 'blur')) return;
        if (bound === 'start') this._setStartTime(value);
        else this._setEndTime(value);
      };
    const startTime = time('start');
    const endTime = time('end');
    // The picker's minute column moves by `minute_step`; a time off it steps by single minutes, so
    // it shows and saves as it is (`fieldStep`). A field keeps the step it took focus with until it
    // is left (`_stepHeld`).
    const step = (bound: 'start' | 'end'): number =>
      this._stepHeld?.bound === bound
        ? this._stepHeld.step
        : fieldStep(Times.timeValue(times[bound]), this._params?.minuteStep);
    // Read from the draft, not the field: a time a clock change skips is taken as the start is
    // left, which moves the end, and the end takes focus before Lit draws the step that follows.
    const holdStep = (bound: 'start' | 'end') => (): void => {
      const draft = this._draft;
      if (!draft) return;
      this._stepHeld = {
        bound,
        step: fieldStep(Times.timeValue(draft.times[bound]), this._params?.minuteStep),
      };
    };
    const letStepGo = (): void => {
      this._stepHeld = undefined;
      this.requestUpdate();
    };
    const startTimeLeft = (ev: Event): void => {
      startTime(ev);
      this._startHeld = undefined;
      letStepGo();
    };
    const endTimeLeft = (ev: Event): void => {
      endTime(ev);
      letStepGo();
    };
    return html`<div class="cell time open" role="group" aria-label=${first + gap + (last ?? '')}>
      <label class="row">
        ${fieldIcon(mdiWeatherSunny)}<span class="key">${this._t('allDay')}</span>
        <input
          type="checkbox"
          role="switch"
          class="switch"
          .checked=${times.allDay}
          @change=${(ev: Event) => this._setAllDay((ev.target as HTMLInputElement).checked)}
        />
      </label>
      <div class="bounds">
        <div class="row">
          ${fieldIcon(mdiCalendarStart)}<span class="key">${this._t('start')}</span>
          <span class="fields">
            ${this._dateField('start', Times.dateValue(times.start))}
            ${
              times.allDay
                ? nothing
                : html`<input
                    class="clock-field"
                    type="time"
                    step=${step('start')}
                    aria-label=${this._t('start')}
                    .value=${Times.timeValue(times.start)}
                    @focus=${() => {
                      this._holdStart();
                      holdStep('start')();
                    }}
                    @input=${startTime}
                    @change=${startTime}
                    @blur=${startTimeLeft}
                  />`
            }
          </span>
        </div>
        <div class="row">
          ${fieldIcon(mdiCalendarEnd)}<span class="key">${this._t('end')}</span>
          <span class="fields">
            ${this._dateField('end', Times.dateValue(times.end))}
            ${
              times.allDay
                ? nothing
                : html`<input
                    class="clock-field"
                    type="time"
                    step=${step('end')}
                    aria-label=${this._t('end')}
                    .value=${Times.timeValue(times.end)}
                    @focus=${holdStep('end')}
                    @input=${endTime}
                    @change=${endTime}
                    @blur=${endTimeLeft}
                  />`
            }
          </span>
        </div>
      </div>
      <div class="divider"></div>
      ${this._renderRepeat()}
      <button class="done" aria-expanded="true" @click=${() => this._closeTime()}>
        <span>${words}</span>${fieldEnd(mdiChevronUp)}
      </button>
    </div>`;
  }

  private _dateField(kind: DateField, value: string): TemplateResult {
    const locale = this.hass?.locale;
    return renderDateField({
      ids: [`event-date-label-${kind}`, `event-date-value-${kind}`],
      label: kind === 'until' ? `${this._t('repeat')}, ${this._t('endLabel')}` : this._t(kind),
      value,
      language: this._cardLanguage,
      numericLanguage: locale?.language ?? this._params!.language,
      format: locale?.date_format,
      customFormat: locale?.date_format_custom,
      ...(kind === 'start' && {
        onFocus: this._holdStart,
        onBlur: (ev: FocusEvent) => {
          if (this._fieldPicker?.field !== ev.currentTarget) this._startHeld = undefined;
        },
      }),
      onOpen: (field) => {
        if (!this._editable) return;
        this._openFieldPicker(field, (picked) => {
          if (kind === 'start') this._setStartDate(picked);
          else if (kind === 'end') this._setEndDate(picked);
          else this._setRule({ end: { kind: 'on', until: picked } });
        });
      },
    });
  }

  /**
   * A repeat row's choice (backlog item 843): the value as a small button that opens the card's
   * menu, in place of the browser's select.
   *
   * @param id - The menu's id
   * @param name - What the row chooses
   * @param options - Its options
   * @param pick - Takes the option picked
   * @returns The button and its menu
   */
  private _rowChoice(
    id: string,
    name: string,
    options: readonly ChoiceOption[],
    pick: (key: string) => void,
  ): TemplateResult {
    const held = options.find((option) => option.selected)?.label ?? '';
    return renderChoice({
      id,
      name,
      options,
      pick,
      align: 'end',
      trigger: {
        className: 'row-choice',
        label: `${name}, ${held}`,
        content: html`<span class="row-choice-value">${held}</span>${fieldEnd(
            mdiUnfoldMoreHorizontal,
          )}`,
      },
    });
  }

  private _renderRepeat(): TemplateResult {
    const draft = this._draft!;
    const repeat = draft.repeat;
    const freq = repeat.kind === 'rule' ? repeat.rule.freq : repeat.kind === 'none' ? 'none' : '';
    const freqLabel = (value: string) =>
      this._haKey(`ui.components.calendar.event.repeat.freq.${value}`, value);

    const picker = html`<div class="row">
      ${fieldIcon(mdiRepeat)}<span class="key">${this._t('repeat')}</span>
      <span class="fields"
        >${this._rowChoice(
          'event-repeat-menu',
          this._t('repeat'),
          [
            ...(repeat.kind === 'custom'
              ? [{ key: '', label: this._ruleText(repeat.raw) ?? '', selected: true }]
              : []),
            ...FREQUENCIES.map((value) => ({
              key: value,
              label: freqLabel(value),
              selected: value === freq,
            })),
          ],
          (key) => {
            if (key) this._setFrequency(key as (typeof FREQUENCIES)[number]);
          },
        )}</span
      >
    </div>`;
    if (repeat.kind !== 'rule') return repeatRows(picker, nothing);

    const rule = repeat.rule;
    const unit =
      rule.freq === 'yearly'
        ? undefined
        : this._haKey(`ui.components.calendar.event.repeat.interval.${rule.freq}`, rule.freq);
    const monthly = rule.freq === 'monthly' ? RRule.monthlyOptions(draft.times.start) : [];
    const monthlyLabel = (mode: RRule.MonthlyMode) =>
      this._ruleText(
        RRule.buildRRule(
          {
            freq: 'monthly',
            interval: rule.interval,
            weekdays: [],
            monthly: mode,
            end: { kind: 'never' },
          },
          { allDay: draft.times.allDay, start: draft.times.start },
        ),
      );
    const sameMode = (a?: RRule.MonthlyMode, b?: RRule.MonthlyMode) =>
      JSON.stringify(a) === JSON.stringify(b);

    return repeatRows(
      picker,
      html` ${
          unit
            ? html`<label class="row">
                ${fieldIcon()}<span class="key">${this._t('interval')}</span>
                <span class="fields">
                  <input
                    type="number"
                    min="1"
                    class="short"
                    aria-label=${this._t('interval')}
                    .value=${String(rule.interval)}
                    @change=${(ev: Event) => {
                      const value = Math.max(
                        1,
                        Math.round(Number((ev.target as HTMLInputElement).value) || 1),
                      );
                      this._setRule({ interval: value });
                    }}
                  />
                  ${unit}
                </span>
              </label>`
            : nothing
        }
        ${
          rule.freq === 'weekly'
            ? html`<div class="days" role="group" aria-label=${this._t('repeat')}>
                ${WEEKDAYS.map(
                  (day) =>
                    html`<button
                      class="day ${rule.weekdays.includes(day) ? 'on' : ''}"
                      aria-pressed=${rule.weekdays.includes(day) ? 'true' : 'false'}
                      @click=${() => this._toggleWeekday(day)}
                    >
                      ${this._haKey(`ui.components.calendar.event.repeat.weekly.weekday.${day.toLowerCase()}`, day)}
                    </button>`,
                )}
              </div>`
            : nothing
        }
        ${
          monthly.length
            ? html`<div class="row">
                ${fieldIcon()}<span class="key">${this._t('monthly')}</span>
                <span class="fields"
                  >${this._rowChoice(
                    'event-monthly-menu',
                    this._t('monthly'),
                    monthlyChoices(
                      monthly.map((mode) => monthlyLabel(mode) ?? ''),
                      monthly.findIndex((mode) => sameMode(mode, rule.monthly)),
                      rule.monthly && (monthlyLabel(rule.monthly) ?? ''),
                    ),
                    (key) => {
                      if (key) this._setRule({ monthly: monthly[Number(key)] });
                    },
                  )}</span
                >
              </div>`
            : nothing
        }
        <div class="row">
          ${fieldIcon()}<span class="key">${this._t('endLabel')}</span>
          <span class="fields">
            ${this._rowChoice(
              'event-repeat-end-menu',
              this._t('endLabel'),
              (['never', 'after', 'on'] as const).map((kind) => ({
                key: kind,
                label: this._t(kind),
                selected: rule.end.kind === kind,
              })),
              (key) => this._setEnd(key as RRule.RepeatEnd['kind']),
            )}
            ${
              rule.end.kind === 'after'
                ? html`<input
                      type="number"
                      min="1"
                      class="short"
                      aria-label=${this._t('occurrences')}
                      .value=${String(rule.end.count)}
                      @change=${(ev: Event) =>
                        this._setRule({
                          end: {
                            kind: 'after',
                            count: Math.max(
                              1,
                              Math.round(Number((ev.target as HTMLInputElement).value) || 1),
                            ),
                          },
                        })}
                    />
                    ${this._t('occurrences')}`
                : rule.end.kind === 'on'
                  ? this._dateField('until', rule.end.until)
                  : nothing
            }
          </span>
        </div>`,
    );
  }

  private _renderLocation(): TemplateResult | typeof nothing {
    const text = this._displayed('location');
    const pieces = Links.linkPlainText(text);
    const linked = pieces.some((piece) => 'href' in piece);
    // Its own link says where a place that is only a web address is, and a map can't.
    const only = linked && !pieces.some((piece) => !('href' in piece) && WORD.test(piece.text));
    // A private event's place is not looked up on a map either, nor a list of several places.
    const pin =
      text &&
      !only &&
      !this._mapForLocation() &&
      !this._params?.private &&
      !this._params?.severalPlaces
        ? html`<a
            class="pin"
            href=${EventMap.mapsSearchUrl(text)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label=${`${this._t('location')}: ${text}`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${mdiMapMarkerOutline}></path></svg>
          </a>`
        : nothing;
    if (!this._editable) {
      return text
        ? html`<div class="cell with-pin field">
            ${fieldIcon(mdiMapMarkerOutline)}<span class="text" dir="auto"
              >${this._lock('location')}${this._pieces(pieces)}</span
            >${pin}
          </div>`
        : nothing;
    }
    // A web address in it is a link while it is only read, as in the notes. Its field stays under
    // it, so that Undo in it still takes back what was typed there; and so does the pin, for the
    // keyboard's focus to go on to it from the field.
    const read = linked && this._editing !== 'location';
    const enter = () => this._enterCell('location');
    const leave = () => this._leaveCell('location');
    const type = (ev: Event) => {
      const { value } = ev.target as HTMLInputElement | HTMLTextAreaElement;
      this._update({ location: this._asStored('location', value) });
    };
    const written = oneBreakEach(text);
    // A field of one line would drop the line breaks a place came with.
    const field = /[\r\n]/.test(this._original?.location ?? '')
      ? html`<textarea
          class=${read ? 'plain under' : 'plain'}
          rows=${written.split('\n').length}
          dir=${ownDirection(text)}
          tabindex=${read ? '-1' : nothing}
          aria-hidden=${read ? 'true' : nothing}
          .value=${read ? oneBreakEach(this._draft?.location ?? '') : written}
          placeholder=${this._t('location')}
          aria-label=${this._t('location')}
          @focus=${enter}
          @blur=${leave}
          @input=${type}
        ></textarea>`
      : html`<input
          class=${read ? 'plain under' : 'plain'}
          dir=${ownDirection(text)}
          tabindex=${read ? '-1' : nothing}
          aria-hidden=${read ? 'true' : nothing}
          .value=${read ? (this._draft?.location ?? '') : text}
          placeholder=${this._t('location')}
          aria-label=${this._t('location')}
          @focus=${enter}
          @blur=${leave}
          @input=${type}
        />`;
    return html`<div
      class="cell with-pin field"
      @click=${read ? (ev: MouseEvent) => this._editBeside(ev, 'location', '.with-pin > .plain') : nothing}
    >
      ${fieldIcon(mdiMapMarkerOutline)}${
        read
          ? html`<div class="text">
              <button class="btn reveal" aria-label=${`${this._t('edit')}: ${this._t('location')}`}>
                ${this._t('edit')}
              </button>
              <span class="lines" dir=${ownDirection(text)}>${this._pieces(pieces)}</span>
            </div>`
          : nothing
      }${field}
      ${pin}
    </div>`;
  }

  /**
   * A press beside a link in the place or the notes, or the button the keyboard reaches: edits
   * them, with the caret where the press fell, and the text where it was.
   *
   * @param ev - The click
   * @param cell - Which of the two
   * @param selector - Its field
   */
  private _editBeside(ev: MouseEvent, cell: 'location' | 'description', selector: string): void {
    const pressed = ev.target as Element;
    if (pressed.closest('a')) return;
    const read = ev.currentTarget as Element;
    const text = read.querySelector('.lines');
    const stored = oneBreakEach(this._draft?.[cell] ?? '');
    const at =
      ev.detail > 0 && !pressed.closest('button') && text
        ? caretOffset(text, ev.clientX, ev.clientY, titleDirection)
        : undefined;
    // Shown other than stored, as with a replacement or markup, a place in it is none in the field.
    const caret = at === undefined ? at : placeInField(text!.textContent!, at, stored);
    const was = {
      top: read.scrollTop,
      pressed: ev.clientY - read.getBoundingClientRect().top,
    };
    this._editing = cell;
    void this.updateComplete.then(() => {
      const field = this.renderRoot.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
      if (!field) return;
      editAt(
        field,
        caret ?? stored.length,
        () => this._focusOnPurpose(field),
        caret === undefined ? undefined : was,
      );
    });
  }

  /** What a field of the place or the notes holds, with its line breaks as they are stored. */
  private _asStored(cell: 'location' | 'description', value: string): string {
    return keepLineBreaks(this._original?.[cell] ?? '', this._draft?.[cell] ?? '', value);
  }

  private _renderCalendar(): TemplateResult {
    const params = this._params!;
    const draft = this._draft!;
    const current = this._calendar(draft.calendarId);
    const dot = (color: string) => html`<span class="dot" style="background:${color}"></span>`;
    // A merged duplicate is never editable as one. Each calendar it names opens that calendar's
    // own copy, which is (backlog item 861).
    if (params.merged && params.merged.length > 1) {
      const opens = params.copy !== undefined && !this._busy;
      return html`<div class="cell calendar merged field">
        ${fieldIcon(mdiCalendarBlankOutline)}<span class="field-label">${this._t('calendar')}</span
        ><span class="field-value"
          >${params.merged.map((calendar) =>
            opens
              ? html`<button
                  type="button"
                  class="one copy"
                  @click=${() => this._openCopy(calendar.id)}
                >
                  ${dot(calendar.color)}<span>${calendar.name}</span
                  ><svg class="copy-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    ${svg`<path d=${mdiChevronRight}></path>`}
                  </svg>
                </button>`
              : html`<span class="one">${dot(calendar.color)}<span>${calendar.name}</span></span>`,
          )}</span
        >
      </div>`;
    }
    if (!this._editable || params.calendars.length < 2) {
      return html`<div class="cell calendar field">
        ${fieldIcon(mdiCalendarBlankOutline)}<span class="field-label">${this._t('calendar')}</span
        ><span class="field-value"
          >${dot(current?.color ?? params.color ?? 'var(--primary-color)')}<span
            >${current?.name ?? draft.calendarId}</span
          ></span
        >
      </div>`;
    }
    const name = current?.name ?? draft.calendarId;
    if (params.mode === 'new') return this._renderNewCalendars(dot);
    return renderChoice({
      id: 'event-calendar-menu',
      name: this._t('calendar'),
      align: 'end',
      options: params.calendars.map((calendar) => ({
        key: calendar.id,
        label: calendar.name,
        lead: dot(calendar.color),
        selected: calendar.id === draft.calendarId,
      })),
      pick: (calendarId) => this._update({ calendarId }),
      trigger: {
        className: 'cell calendar popup field',
        label: `${this._t('calendar')}, ${name}`,
        content: html`${fieldIcon(mdiCalendarBlankOutline)}<span class="field-label"
            >${this._t('calendar')}</span
          ><span class="field-value"
            >${dot(current?.color ?? 'var(--primary-color)')}<span>${name}</span></span
          >${fieldEnd(mdiUnfoldMoreHorizontal)}`,
      },
    });
  }

  /**
   * A new event's Calendar (backlog item 861): a choice of several, as a to-do's Assigned to is.
   * It opens on the calendar preselected, so Add writes to that one alone, and a press on another
   * adds it, the menu staying open, as a press on one held takes it off. The last calendar held
   * cannot be taken off, since an event goes somewhere: a press on it closes the menu, as a pick
   * of the one held does in a choice of one. Closed, it shows each calendar's dot and their names.
   * A calendar the event was already added to (`_written`) stays checked and cannot be pressed.
   *
   * @param dot - Draws a calendar's dot
   * @returns The row
   */
  private _renderNewCalendars(dot: (color: string) => TemplateResult): TemplateResult {
    const params = this._params!;
    const draft = this._draft!;
    const held = Model.draftCalendars(draft);
    const offered = params.calendars.map((calendar) => calendar.id);
    const picked = params.calendars.filter((calendar) => held.includes(calendar.id));
    const names = this._calendarNames(picked.map((calendar) => calendar.id));
    const alone = held.length === 1;
    return renderChoice({
      id: 'event-calendar-menu',
      name: this._t('calendar'),
      align: 'end',
      multiple: true,
      options: params.calendars.map((calendar) => ({
        key: calendar.id,
        label: calendar.name,
        lead: dot(calendar.color),
        selected: held.includes(calendar.id) || this._written.has(calendar.id),
        ...(this._written.has(calendar.id) && { disabled: true }),
        ...(alone && held[0] === calendar.id && { closes: true }),
      })),
      pick: (calendarId) => {
        const next = Model.toggleCalendar(draft, calendarId, offered);
        if (next) this._update(next);
      },
      trigger: {
        className: 'cell calendar popup field',
        label: `${this._t('calendar')}, ${names}`,
        ...(picked.length > 1 && { title: names }),
        content: html`${fieldIcon(mdiCalendarBlankOutline)}<span class="field-label"
            >${this._t('calendar')}</span
          ><span class="field-value"
            >${
              picked.length > 1
                ? html`<span class="dots">${picked.map((calendar) => dot(calendar.color))}</span>`
                : dot(picked[0]?.color ?? 'var(--primary-color)')
            }<span>${names}</span></span
          >${fieldEnd(mdiUnfoldMoreHorizontal)}`,
      },
    });
  }

  /**
   * How tall the notes' field was when it was left. Their text comes back no taller, and scrolls for
   * the rest, so what stands below stays where the press that left the field found it.
   */
  private _notesHeight?: number;

  /**
   * Whether the notes shown were typed here, so they are read as written: what looks like markup is
   * what somebody wrote. Notes stored with markup are read without it, edited too.
   */
  private get _notesTyped(): boolean {
    const [now, stored] = [this._draft, this._original].map(
      (each) => EventAge.splitNotes(each?.description ?? '').body,
    );
    return now !== stored && !holdsMarkup(stored, Links.linkText(stored));
  }

  private _renderDescription(): TemplateResult | typeof nothing {
    const text = this._displayed('description');
    const read = this._editing !== 'description';
    const name = this._card('eventNotes');
    if (!this._editable) {
      return text
        ? html`<div class="cell notes">
            <span class="lines" dir="auto"
              >${this._lock('description')}${this._pieces(Links.linkText(text))}</span
            >
          </div>`
        : nothing;
    }
    const pieces = () => (this._notesTyped ? Links.linkPlainText(text) : Links.linkText(text));
    const stored = this._draft?.description ?? '';
    // The text stays text, so its links are links to every reader. A press beside them edits it;
    // the keyboard reaches the same through a button that shows once it has focus. Its field stays
    // under it, so that Undo in it still takes back what was typed there.
    return html`${
        read
          ? html`<div
              class="cell notes ${text ? '' : 'dim'}"
              style=${this._notesHeight ? `max-height:${this._notesHeight}px;overflow-y:auto` : nothing}
              ${this._notesHeight ? fadeEdges({ axis: 'y', name }) : nothing}
              @click=${(ev: MouseEvent) => this._editBeside(ev, 'description', 'textarea.notes')}
            >
              <button class="btn reveal" aria-label=${`${this._t('edit')}: ${name}`}>
                ${this._t('edit')}
              </button>
              <span class="lines" dir=${ownDirection(text)}
                >${text ? this._pieces(pieces()) : name}</span
              >
            </div>`
          : nothing
      }<textarea
        class=${read ? 'cell notes under' : 'cell notes'}
        dir=${ownDirection(stored)}
        rows="3"
        tabindex=${read ? '-1' : nothing}
        aria-hidden=${read ? 'true' : nothing}
        aria-label=${name}
        .value=${oneBreakEach(stored)}
        placeholder=${name}
        @focus=${() => this._enterCell('description')}
        @blur=${(ev: Event) => {
          this._notesHeight = (ev.target as HTMLElement).offsetHeight;
          this._leaveCell('description');
        }}
        @input=${(ev: Event) => {
          // The year says what stands here from now on, whatever its field held.
          this._yearNotes = undefined;
          this._yearTyped = undefined;
          const { value } = ev.target as HTMLTextAreaElement;
          this._update({
            description: this._asStored('description', value),
          });
        }}
      ></textarea>`;
  }

  private _pieces(pieces: Links.TextPiece[]): TemplateResult {
    return html`${pieces.map((piece) =>
      'href' in piece
        ? html`<a href=${piece.href} target="_blank" rel="noopener noreferrer">${piece.text}</a>`
        : piece.text,
    )}`;
  }

  /** The opening map stays valid until the stored location is edited. */
  private _mapForLocation() {
    return this._draft?.location === this._original?.location ? this._map : undefined;
  }

  private _renderMap(): TemplateResult | typeof nothing {
    const map = this._mapForLocation();
    if (!map || this._editing === 'location') return nothing;
    // The credit is a sibling of the map's link, not inside it: a link may not hold links, and
    // both sources ask for one (OpenStreetMap's copyright page, Open-Meteo's site).
    const credit = (href: string, text: string) =>
      html`<a href=${href} target="_blank" rel="noopener noreferrer">${text}</a>`;
    return html`<div class="map">
      <a
        class="map-link"
        href=${map.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label=${`${this._t('location')}: ${map.label}`}
      >
        ${map.tiles.map((tile) =>
          renderPicture(tile.url, {
            alt: '',
            draggable: false,
            style: `left:${tile.left}px;top:${tile.top}px;width:${map.tileSize}px;height:${map.tileSize}px`,
          }),
        )}
        <span class="marker" aria-hidden="true"></span>
      </a>
      <span class="attribution"
        >©
        ${credit('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}${
          map.source === 'open-meteo'
            ? html` · ${credit('https://open-meteo.com/', 'Open-Meteo')}`
            : nothing
        }</span
      >
    </div>`;
  }

  private _renderError(): TemplateResult | typeof nothing {
    return this._error ? html`<div class="error" role="alert">${this._error}</div>` : nothing;
  }

  /**
   * The question a change or a delete asks before anything is written. A repeating event's is a
   * choice of occurrences, neither chosen for the viewer, that the foot's Save or Delete confirms
   * (`_renderFoot`): a slip only changes the choice, and a second press or Return meant for the
   * form answers nothing. Where one answer is left, that answer is the button, as it is where
   * something was changed elsewhere too; a Return still held from the save doesn't press it.
   */
  private _renderQuestion(): TemplateResult | typeof nothing {
    const asksDelete = this._phase === 'delete';
    if (!QUESTIONS.has(this._drawn)) return nothing;
    if (this._choosesScope) {
      const question = this._t(asksDelete ? 'deleteRecurring' : 'updateRecurring');
      const answer = (range: Writes.RecurrenceRange, text: string) =>
        html`<label class="btn scope">
          <input
            type="radio"
            name="scope"
            .checked=${this._scope === range}
            @change=${() => (this._scope = range)}
          />
          <span>${text}</span>
        </label>`;
      return html`<div class="ask" role="radiogroup" aria-label=${question}>
        <b>${question}</b>
        ${answer('', this._t('thisEvent'))} ${answer('THISANDFUTURE', this._t('future'))}
        ${asksDelete ? nothing : this._renderReturning(true)}
      </div>`;
    }
    const conflict = this._drawn === 'both' ? this._conflict : undefined;
    const [question, answer, run] = conflict
      ? [
          this._bothChanged,
          this._card('eventSaveMine'),
          () => this._requestClose('save', conflict.range, conflict.there),
        ]
      : asksDelete
        ? [this._t('deletePrompt'), this._t('delete'), () => void this._delete('')]
        : [this._t('updateRecurring'), this._t('thisEvent'), () => this._requestClose('save', '')];
    return html`<div class="ask" role="group" aria-label=${question}>
      <b>${question}</b>
      <button
        class=${asksDelete ? 'btn danger' : 'btn'}
        style=${this._checking ? UNSEEN_ANSWER : nothing}
        data-guard-press
        @click=${this._once(run)}
      >
        ${answer}${this._checking ? spinner(OVER_ANSWER) : nothing}
      </button>
      <button class="btn words cancel" data-guard-press @click=${this._once(() => this._backOut())}>
        ${this._t('cancel')}
      </button>
    </div>`;
  }

  /**
   * What moving a series to another calendar brings back, said before Save (backlog item 985): it is
   * added there from its rule, which knows nothing of a date deleted from it. Always said, since the
   * days a calendar answers with never tell that none was; the sentence is true then too.
   *
   * Under the answers of the question it says so for all future events alone, in room kept from the
   * start, so neither answer moves Save. A series its integration names as a whole moves without a
   * question, so for one it is said under the calendar picked, but not while it is deleted. What
   * says it is there before the words are, which a screen reader then hears; without words, out of
   * the rows and their gaps.
   *
   * @param asked - Whether it stands with the question
   * @returns The line; nothing for what moves no series
   */
  private _renderReturning(asked = false): TemplateResult | typeof nothing {
    const params = this._params!;
    const draft = this._draft!;
    const moves = draft.calendarId !== params.calendarId;
    if (asked ? !moves : this._recurring || !this._editable || !Model.changesSeries(params.entry)) {
      return nothing;
    }
    const deletes = this._phase === 'delete' || this._deleting;
    const said = asked
      ? this._scope === 'THISANDFUTURE'
      : moves && !deletes && Model.writtenRule(draft);
    const words = this._card('eventSeriesReturns');
    const kept = asked ? html`<span style=${UNSEEN}>${words}</span>` : nothing;
    return html`<p class="returning" role="status" style=${said || asked ? nothing : OVER_ROW}>
      ${said ? html`<span>${words}</span>` : kept}
    </p>`;
  }

  /**
   * The row under the cells: Delete for a stored event, on the left, and once anything was
   * changed Cancel and Save on the right, Add for a new event. Cancel throws the changes away
   * and closes, as Escape, Back, Close and a press on the backdrop do; Save, or Return in the
   * title, is the one way to write a change. A new event has nothing to delete. Under a repeating
   * event's question, Cancel goes back to the form, and Save or Delete waits for a choice. While a
   * save asks the calendar, a spinner and Cancel, which stops it; the rest keeps its room, unseen, so
   * Cancel stays where it was. The write itself leaves the spinner alone.
   */
  private _renderFoot(): TemplateResult | typeof nothing {
    const params = this._params!;
    const checking = this._checking !== undefined;
    if (this._phase === 'saving' && !checking) return html`<div class="foot">${spinner()}</div>`;
    const waits = checking ? spinner(OVER_ROW) : nothing;
    const unseen = checking ? UNSEEN : nothing;
    if (this._phase === 'unconfirmed') {
      return html`<div class="foot">
        <button class="btn end words finish" @click=${() => this._requestClose('discard')}>
          ${this._t('close')}
        </button>
      </div>`;
    }
    if (this._choosesScope) {
      const asksDelete = this._phase === 'delete';
      return html`<div class="foot">
        ${waits}<button
          class="btn end words cancel"
          data-guard-press
          @click=${this._once(() => this._backOut())}
        >
          ${this._t('cancel')}
        </button>
        <button
          class="btn ${asksDelete ? 'danger' : 'primary'} confirm"
          style=${unseen}
          data-guard-press
          ?disabled=${this._scope === undefined}
          @click=${this._once(() => this._confirmScope())}
        >
          ${this._t(asksDelete ? 'delete' : 'save')}
        </button>
      </div>`;
    }
    if (this._drawn !== 'edit') return nothing;
    const canDelete = params.mode === 'event' && params.canDelete;
    const changed = this._editable && this._dirty;
    if (!canDelete && !changed) return nothing;
    return html`<div class="foot">
      ${
        canDelete
          ? html`<button
              class="btn words"
              style=${unseen}
              data-guard-press
              @click=${this._once(() => this._ask('delete'))}
            >
              ${this._t('delete')}
            </button>`
          : nothing
      }${waits}
      ${
        changed
          ? html`<button class="btn end words cancel" data-guard-press @click=${this._pressToLeave}>
                ${this._t('cancel')}
              </button>
              <button
                class="btn primary"
                style=${unseen}
                data-guard-press
                @click=${this._once(() => this._requestClose('save'))}
              >
                ${this._t(params.mode === 'new' ? 'add' : 'save')}
              </button>`
          : nothing
      }
    </div>`;
  }

  static styles = css`
    ${Shell.shellStyles}
    ${Shell.cellStyles}
    ${Shell.bodyStyles}
    ${choiceStyles}
    /* The panel scrolls once its rows run past its height; no row shrinks to fit instead. A flex
       row keeps its content's height only through its automatic minimum, which .notes replaces
       with its own min-height and .map and the sheet's grabber do not have, so a long
       description was squeezed and spilled out of its cell under the foot, and a short screen
       squeezed the map. The search panel shares the shell and its results do shrink, so this
       stays here rather than in it. */
    .panel-body > * {
      flex-shrink: 0;
    }
    /* Every field tile in the popover is one height, whatever it holds (backlog item 843): a
       value, a choice, a switch. 44px, a finger's press. A long name is cut short on its one line
       rather than growing the tile; it is still read whole, and a choice's menu shows it whole.
       The label keeps its room up to most of the row. The time tile, whose label is its summary
       of several lines, keeps its own. Here, not in the shell's cells, which the search panel's
       field shares. */
    .cell.field {
      min-block-size: 44px;
    }
    .cell.field:not(.time) > .field-label {
      flex-shrink: 0;
      max-inline-size: 60%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .cell.field:not(.merged, .time) > .field-value {
      white-space: nowrap;
    }
    /* The label stops at 60%, so the value takes what is left before it: its chevron then ends
       every row in one column, however short the value (a plain "None" left a gap after it). */
    .cell.field:not(.time) > .field-value {
      margin-inline-start: auto;
    }
    .cell.field:not(.merged, .time) > .field-value > span:last-child:not(.dot) {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .btn.details-exit {
      align-self: flex-end;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 28px;
      min-block-size: 28px;
      padding: 0;
      border-radius: 50%;
    }
    .btn.details-back {
      align-self: flex-start;
      inline-size: auto;
      padding-inline: 5px 10px;
      gap: 2px;
      border-radius: 14px;
    }
    .details-exit svg {
      inline-size: 16px;
      block-size: 16px;
      fill: currentColor;
    }
    .details-back:dir(rtl) svg {
      transform: scaleX(-1);
    }
    .title {
      font-size: 21px;
      font-weight: 500;
      padding: 12px 14px;
    }
    /* The title wraps and grows with its words, so a long one is never cut off; nothing to drag,
       and nothing to scroll. Where the browser cannot size a field to its text, the popover sets
       its height (fitHeight). */
    textarea.title {
      display: block;
      resize: none;
      overflow: hidden;
      field-sizing: content;
    }
    /* A prompt and a tag are words that step back: the shell's --dim-text, which holds
       4.5:1 on a field (popover-shell.ts). */
    .title::placeholder,
    input::placeholder,
    textarea::placeholder,
    .dim {
      color: var(--dim-text);
    }
    .badge {
      align-self: flex-start;
      padding: 1px 10px;
      border-radius: 10px;
      border: 1px solid var(--pop-edge);
      font-size: 12px;
      color: var(--dim-text);
    }
    /* A date and time on a closed row: an event's, and a to-do's due (todos/popover.ts, dueRow). */
    .when {
      font-weight: 600;
      font-size: 16px;
    }
    /* The closed row's chevron points to the row's end, an undated to-do's as well. */
    :is(.cell.time, .todo-due-summary) > .field-end:dir(rtl) {
      transform: scaleX(-1);
    }
    .time-part {
      display: inline-block;
      white-space: pre-wrap;
    }
    .sub {
      margin-top: 5px;
    }
    .open {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    /* An open editor's row is a field row too (backlog item 827): its icon, its label at the
       start, and its control toward the end. A label is the panel's text in every row, open or
       closed, so neither this rule nor any other sets its size (backlog item 1027); only the
       fields' own are a step smaller. */
    .row {
      display: grid;
      grid-template-columns: 20px minmax(0, auto) minmax(0, 1fr);
      align-items: center;
      gap: 10px;
    }
    .row > :last-child {
      justify-self: end;
    }
    /* A switch's row is 24px, so its icon and label stand where the closed row's do as the tile
       opens, and a tile holding it alone is 44px, as every other is (backlog item 843). */
    .row:has(> .switch) {
      min-block-size: 24px;
    }
    /* A label is in the text's ink, as a closed row's is, and a switch's whether it is on or off:
       the switch says which (DESIGN A27). */
    .key {
      text-align: start;
    }
    .fields {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 6px 4px;
      font-size: 14px;
    }
    /* Start and End share their columns, so their fields have the same room: a date and its time
       stand on one line in both or in neither. The label's column is as wide as the longer label,
       nearer its fields than a row's to its control, which with the fields' own spacing leaves
       room for "Beginn", "Début" and "Początek" at the popover's width (backlog item 934). */
    .bounds {
      display: grid;
      grid-template-columns: 28px minmax(0, auto) minmax(0, 1fr);
      align-items: center;
      gap: 8px 2px;
    }
    .bounds > .row {
      display: contents;
    }
    .open input:not(.switch),
    .date-field,
    .row-choice {
      height: 28px;
      padding: 0 7px;
      border: 0;
      border-radius: 6px;
      background: var(--button);
      color: var(--text);
      font: inherit;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
      min-width: 0;
    }
    /* A repeat row's choice (choice-menu.ts): its value and the up-and-down mark, in the field
       a select drew here, opening the card's menu rather than the browser's. */
    .row-choice,
    .date-field {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-inline-size: 100%;
      padding-inline: 8px 4px;
      cursor: pointer;
    }
    .row-choice-value {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .row-choice > .field-end {
      inline-size: 16px;
      block-size: 16px;
    }
    .open input.clock-field,
    .date-field {
      height: auto;
      min-height: 28px;
    }
    .date-field {
      justify-content: space-between;
      gap: 4px;
      padding-inline: 7px;
    }
    /* Chromium sets its clock well off the time. */
    .clock-field::-webkit-calendar-picker-indicator {
      margin-inline-start: 0;
    }
    /* A format of someone's own may hold several spaces in a row. */
    .date-value {
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .date-field > .field-end {
      inline-size: 18px;
      block-size: 18px;
      flex: none;
      fill: CanvasText;
    }
    @media (hover: hover) {
      .row-choice:hover,
      .date-field:hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }
    .row-choice:active,
    .date-field:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    .short {
      width: 56px;
    }
    .switch {
      justify-self: start;
      appearance: none;
      ${SWITCH_TRACK}
      margin: 0;
      background: var(--button);
      position: relative;
      cursor: pointer;
    }
    .switch::after {
      ${SWITCH_KNOB}
    }
    .switch:checked {
      background: ${SWITCH_ON};
    }
    .switch:checked::after {
      left: 16px;
    }
    .divider {
      height: 1px;
      background: var(--pop-edge);
    }
    .days {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding-inline-start: 30px;
    }
    .day {
      min-width: 32px;
      height: 26px;
      padding: 0 6px;
      border: 0;
      border-radius: 13px;
      background: var(--button);
      color: var(--text);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .day.on {
      background: var(--accent);
      color: var(--accent-on);
    }
    /* The open time editor's fold: the range it folds back to, with a chevron pointing up, in the
       dim ink of a field's label rather than a link's, since it closes the editor and saves
       nothing. */
    button.done {
      align-self: flex-end;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-inline-size: 100%;
      padding-inline: 0;
      border: 0;
      background: transparent;
      color: var(--dim-text);
      font: inherit;
      font-size: 13px;
      text-align: end;
      cursor: pointer;
    }
    .with-pin {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    /* One line stands in the middle of its tile, as every other row's; a longer place starts there,
       its icon beside its first line. */
    .with-pin > :is(.field-icon, .text, .plain) {
      margin-block: 2px;
    }
    .with-pin .text,
    .plain {
      flex: 1;
      min-width: 0;
    }
    /* A place that came with line breaks, as tall as its lines. */
    textarea.plain {
      field-sizing: content;
      resize: none;
      overflow: hidden;
    }
    .plain {
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
    }
    .since {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .since .field-value,
    .plain.year {
      color: var(--text);
      font-variant-numeric: tabular-nums;
    }
    /* As wide as a year, so its ring is; a press anywhere on the row reaches it. */
    .plain.year {
      flex: 0 1 6ch;
      margin-inline-start: auto;
      text-align: end;
    }
    .pin {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 26px;
      border-radius: 7px;
      background: var(--button);
      color: var(--text);
    }
    .pin svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
    /* A private event's lock, at the size of the word it leads. */
    .private-lock {
      width: 1em;
      height: 1em;
      margin-inline-end: 0.3em;
      vertical-align: -0.125em;
      fill: currentColor;
    }
    .calendar {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .calendar .field-value {
      color: var(--text);
    }
    /* A merged duplicate's calendars, each with its own dot, wrapping as a row of names does. */
    .calendar.merged .field-value {
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px 16px;
    }
    .calendar .one {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    /* A merged duplicate's calendar that opens its own copy (backlog item 861): its name and a
       small chevron, as a button that keeps the row's look until pointed at, then washes as a
       repeat row's button does. */
    .calendar .one.copy {
      gap: 8px;
      margin: -6px -8px;
      padding: 6px 4px 6px 8px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    @media (hover: hover) {
      .calendar .one.copy:hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }
    .calendar .one.copy:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    .copy-mark {
      flex: none;
      width: 16px;
      height: 16px;
      margin-inline-start: -4px;
      fill: var(--dim-text);
    }
    /* A new event's calendars, each one's dot overlapping the one before it. The dot under the next
       is cut away round it, rather than ringed in a color, since the cell it sits on is
       translucent. */
    .calendar .dots {
      display: inline-flex;
      flex: none;
    }
    .calendar .dots .dot + .dot {
      margin-inline-start: -4px;
    }
    .calendar .dots .dot:not(:last-child) {
      -webkit-mask: radial-gradient(circle at calc(100% + 2px) 50%, transparent 7.5px, #000 8px);
      mask: radial-gradient(circle at calc(100% + 2px) 50%, transparent 7.5px, #000 8px);
    }
    .calendar .dots .dot:not(:last-child):dir(rtl) {
      -webkit-mask: radial-gradient(circle at -2px 50%, transparent 7.5px, #000 8px);
      mask: radial-gradient(circle at -2px 50%, transparent 7.5px, #000 8px);
    }
    .dot {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }
    /* Forced colors drop a calendar's or list's dot with its fill, which its markup sets, leaving
       a gap before its name: a disc in the system's text color stands in, as a list's dot does on
       the card. */
    @media (forced-colors: active) {
      .dot {
        position: relative;
      }
      .dot::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 50%;
        forced-color-adjust: none;
        background: CanvasText;
      }
    }
    .notes {
      min-height: 2.6em;
    }
    textarea.notes {
      resize: vertical;
    }
    /* A field whose text is read instead (this form's and a to-do's), under that text: seen
       and reached by nobody, but laid out, since Chromium's Undo in a field that isn't changes
       nothing, and Redo then writes twice. */
    .under {
      position: absolute;
      inline-size: 1px !important;
      block-size: 1px !important;
      min-block-size: 0 !important;
      padding: 0;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
    }
    /* The title and the notes in one tile, a hairline between them that runs from the tile's own
       padding to its far edge, as a to-do's are drawn. Each keeps its own field; only the tile's
       fill is theirs. */
    .joined {
      display: flex;
      flex-direction: column;
      padding: 0;
    }
    .joined > * {
      flex-shrink: 0;
    }
    .joined > .cell {
      background: transparent;
    }
    .joined > .cell.notes {
      min-height: 0;
    }
    .joined > .badge {
      margin-block: 0 10px;
      margin-inline: 14px 0;
    }
    .joined-rule {
      margin-inline-start: 14px;
      border-block-start: 1px solid var(--divider-color, rgba(127, 127, 127, 0.25));
    }
    /* A box of its own, so notes in the other direction start at their own side. */
    .lines {
      display: block;
      white-space: pre-line;
    }
    a {
      color: var(--accent-ink);
      text-decoration: none;
    }
    @media (hover: hover) {
      a:hover {
        text-decoration: underline;
      }
      button.done:hover {
        color: var(--text);
      }
    }
    .map {
      position: relative;
      display: block;
      height: 120px;
      border-radius: 11px;
      overflow: hidden;
      background: var(--cell);
    }
    .map img {
      position: absolute;
      max-width: none;
      user-select: none;
    }
    .dark .map img {
      filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9) saturate(0.6);
    }
    .marker {
      position: absolute;
      left: calc(50% - 12px);
      top: calc(50% - 28px);
      width: 24px;
      height: 24px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      background: #ff453a;
      border: 2px solid #fff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
    }
    .map-link {
      position: absolute;
      inset: 0;
      display: block;
    }
    .attribution {
      position: absolute;
      right: 6px;
      bottom: 4px;
      padding: 0 4px;
      border-radius: 3px;
      font-size: 9px;
      color: #333;
      background: rgba(255, 255, 255, 0.7);
    }
    .attribution a {
      color: inherit;
    }
    .error {
      padding: 8px 12px;
      border-radius: 9px;
      font-size: 13px;
      color: var(--danger);
      background: color-mix(in srgb, var(--danger) 12%, transparent);
    }
    /* Without color-mix() (Safari before 16.2) the wash above is invalid and the message
       would sit bare on the panel; it takes a cell's neutral background there, so it still
       reads as a box, and its red text carries the alarm on its own. */
    @supports not (color: color-mix(in srgb, red, blue)) {
      .error {
        background: var(--cell);
      }
    }
    /* A destructive answer is a solid red pill with white text, the same in light and dark: a
       theme's error color, and the red the card drew before (#ff3b30, #ff453a), reach only 3.4 to
       4.3:1 with white, and the pale tints that held 4.5:1 on the gray pill read as pink (backlog
       item 758). #c62828 holds 5.62:1. The red is fixed rather than the theme's so it reads as red
       on every theme. The error line keeps its words as text in a red that holds 4.5:1 on its own
       tint, #b00000 in light and #ff7e6e in dark. The search panel keeps the shell's red. */
    .light {
      --danger: #b00000;
    }
    .dark {
      --danger: #ff7e6e;
    }
    .ask {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 4px 2px;
      text-align: center;
    }
    .ask b {
      margin-bottom: 4px;
      font-size: 15px;
    }
    /* The row under the cells reaches across the panel's sides and the space under it, which
       its margins give back, so it sits where it would without. While the panel scrolls, on a
       short screen or over a keyboard, it stays at the panel's foot, so Cancel and Add stay in
       sight, on a solid band: the rows fade out above it and none shows through it. */
    .foot {
      position: sticky;
      bottom: calc(-1 * var(--panel-end));
      display: flex;
      align-items: center;
      gap: 8px;
      margin: -3px -14px calc(-1 * var(--panel-end));
      padding: 6px 14px var(--panel-end);
    }
    /* The band reaches a little up into the clear end of the fade: the two are rounded to the screen's
       pixels apart, and a row would show between them. */
    .scrolls .foot {
      background: var(--pop-solid);
      box-shadow:
        inset 0 0.5px 0 var(--pop-edge),
        0 -2px 0 var(--pop-solid);
    }
    .foot .end {
      margin-inline-start: auto;
    }
    .btn {
      height: 28px;
      padding: 0 14px;
      border: 0;
      border-radius: 7px;
      background: var(--button);
      color: var(--text);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
    /* The foot's and a question's buttons are the To-dos view's add row's (backlog item 757):
       pills 36px tall, 44px where a finger presses them, the filled one with Add's wider sides.
       The rest keep the rule above: the round close and back, and what the keyboard reveals. */
    .foot .btn,
    .ask .btn {
      height: auto;
      min-height: 36px;
      padding: 0 12px;
      border-radius: 18px;
    }
    .foot .btn.primary,
    .foot .btn.danger {
      padding: 0 16px;
    }
    .ask .btn {
      width: 100%;
    }
    @media (pointer: coarse) {
      .foot .btn,
      .ask .btn {
        min-height: 44px;
        border-radius: 22px;
      }
    }
    /* Only the button a dialog is for keeps a fill; Cancel, Close and the foot's Delete are their
       words alone, as the add row's Cancel and the edit row's Done are. Cancel steps back in the
       dim ink, Close finishes in the accent's ink as Done does, and Delete, which only asks,
       keeps the text's. Their wash still answers the pointer behind the words. */
    .btn.words {
      background-color: transparent;
    }
    .btn.words.cancel {
      color: var(--dim-text);
    }
    .btn.words.finish {
      color: var(--accent-ink);
      font-weight: 600;
    }
    /* A question's Cancel, its words alone under the filled answers, takes back the gap between
       answers: without a fill to show where it starts, the gap read as Cancel standing apart.
       Its box still meets the answer's above without reaching into it. */
    .ask .btn.words {
      margin-top: -6px;
    }
    /* A repeating event's answers are choices, not buttons that act: a ring at the start of each,
       filled once chosen, and the row outlined in the accent's ink, as "Which list?" outlines its
       choice. The radio button covers its row, so the row is the press, the ring drawn round the
       row the focus's, and its state is read without color. Its size is written out: WebKit on iOS
       gives every radio button and checkbox 16px each way of its own, which inset: 0 does not
       stretch, so the ring stood at the row's top edge there. */
    .ask .btn.scope {
      position: relative;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      padding-block: 6px;
      padding-inline: 42px 14px;
      text-align: start;
    }
    .scope input {
      appearance: none;
      position: absolute;
      inset: 0;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      margin: 0;
      border: 1.5px solid transparent;
      border-radius: inherit;
      cursor: pointer;
    }
    .scope input::before {
      content: '';
      position: absolute;
      inset-block-start: 50%;
      inset-inline-start: 12.5px;
      box-sizing: border-box;
      width: 18px;
      height: 18px;
      margin-block-start: -9px;
      border: 2px solid var(--dim-text);
      border-radius: 50%;
    }
    .scope input:checked {
      border-color: var(--accent-ink);
    }
    .scope input:checked::before {
      border: 5.5px solid var(--accent-ink);
    }
    /* What a series moved to another calendar brings back: under the answer it belongs to, from
       where that answer's words start, or under the calendar picked. */
    .returning {
      margin: 0;
      padding-inline: 14px;
      font-size: 13px;
      color: var(--dim-text);
      text-align: start;
    }
    .ask .returning {
      padding-inline-start: 42px;
    }
    .foot .confirm:disabled {
      pointer-events: none;
    }
    .foot .btn:is(.primary, .confirm):disabled {
      background-image: none;
      cursor: default;
      opacity: 0.5;
    }
    .btn.primary {
      background: var(--accent);
      color: var(--accent-on);
    }
    .btn.danger {
      background-color: #c62828;
      color: #fff;
      --danger-hover: rgba(0, 0, 0, 0.1);
      --danger-press: rgba(0, 0, 0, 0.2);
    }
    /* A button answers the pointer and a press as the card's controls do (backlog item 558): the
       accent's wash laid over its own fill; one filled with the accent or with red with black
       laid over it, so the white words keep their contrast, which only grows. */
    @media (hover: hover) {
      .btn:hover,
      .day:hover,
      .pin:hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
      .btn.primary:hover,
      .day.on:hover {
        background-image: linear-gradient(var(--accent-hover), var(--accent-hover));
      }
      .btn.danger:hover {
        background-image: linear-gradient(var(--danger-hover), var(--danger-hover));
      }
    }
    .btn:active,
    .day:active,
    .pin:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    .btn.primary:active,
    .day.on:active {
      background-image: linear-gradient(var(--accent-press), var(--accent-press));
    }
    .btn.danger:active {
      background-image: linear-gradient(var(--danger-press), var(--danger-press));
    }
    /* Done, a word that is a button, and a link take the wash behind their words. */
    button.done:active,
    a:not(.pin):not(.map-link):active {
      border-radius: 4px;
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    /* The map's link is covered by its own tiles, positioned and opaque, so a wash on its
       background would be painted under them and never seen. It lays one over the whole map
       instead, after the tiles and the marker. */
    .map-link:active::after {
      content: '';
      position: absolute;
      inset: 0;
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    @media (prefers-reduced-motion: reduce) {
      .switch::after {
        transition: none;
      }
    }
  `;
}

if (!customElements.get(EVENT_POPOVER_TAG)) {
  customElements.define(EVENT_POPOVER_TAG, EventPopover);
}

/**
 * Adds the title's row of avatars' stylesheet to the popover's root while it draws one, after the
 * profiles' sheet, and takes it off again once it does not; as a `<style>` element where
 * constructable style sheets are missing. The root may hold the pointer answers' copy of it
 * (`pointer-feedback.ts`), which counts as it.
 *
 * @param root - The popover's shadow root
 * @param wanted - Whether its title draws avatars
 */
function syncTitlePeopleStyles(root: ShadowRoot, wanted: boolean): void {
  const sheet = titlePeopleStyles.styleSheet;
  if (sheet) {
    const held = root.adoptedStyleSheets.some((each) => originalOf(each) === sheet);
    if (wanted && !held) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    if (!wanted && held) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
        (each) => originalOf(each) !== sheet,
      );
    }
    return;
  }
  const style = root.querySelector('style[data-title-people]');
  if (wanted && !style) {
    const added = document.createElement('style');
    added.textContent = titlePeopleStyles.cssText;
    added.dataset.titlePeople = '';
    root.appendChild(added);
  } else if (!wanted) {
    style?.remove();
  }
}
