/**
 * The to-do sessions of the card's popover (spec §10, §11): an existing item's details, editable
 * in place as an event's are, and the add form in To-do mode. The popover frames, places and
 * closes them (`rendering/event-popover.ts`); a session draws the content with the popover's own
 * cells and buttons, keeps its draft and talks to the coordinator.
 *
 * Every input is gated by the list's live feature bits and the lock (spec §14, §3.9); every field
 * that arrives is drawn. A field the lock withholds is plain text with no tag, as an event drawn
 * under `allow_event_edit: false` is; one the list cannot write says "Read only".
 */

import type { TemplateResult } from 'lit';

import {
  assigneesSent,
  canonicalToken,
  limitedGate,
  notesLimit,
  toggleAssignee,
} from './assignees';
import type { Intent, Press } from './checkoff';
import { isComposing } from './composition';
import { type Due, type DueState, NO_DUE, dueState, timeFieldStep } from './due';
import { caretOffset, editAt, keepLineBreaks, oneBreakEach, placeInField } from './field-text';
import {
  ICON_CHEVRON,
  ICON_CLOCK,
  ICON_DUE,
  ICON_FOLD,
  ICON_LIST,
  ICON_PERSON,
  ICON_PRIORITY,
  ICON_UPDOWN,
} from './icons';
import type { TodoKit } from './kit';
import { type ListModel, type Model, type RowModel, metaOf, notesOf } from './model';
import {
  type MoveDraft,
  type MoveOffer,
  type MoveOperation,
  moveOffer,
  moveText,
  placeholderTime,
  repeats,
} from './move';
import { type Priority, sameAssigneeOrder, sameAssignees } from './notes-line';
import { type AddOperation, type Operation, type Outcome, type Reason, folded } from './ops';
import { faces, peopleNames, personTile, priorityMarks } from './people';
import type { Session } from './session';
import type { TodoItem } from './store';
import type { TodoStrings } from './strings';
import { completedWhen, dueLong, fill, laidOut, relativeDay, timePassedText } from './text';
import {
  type Change,
  FEATURE,
  addData,
  deleteWrite,
  editWrite,
  editedNotes,
  holdsUnshown,
  losesLine,
  notesToSend,
  sameDue,
} from './writes';
import { Zone } from './zone';
import type { TodoPopoverSession } from '../interaction/popover-model';
import type { ChoiceOption } from '../rendering/choice-menu';
import type { OpenDateField } from '../rendering/date-field';

/** A due as the form edits it: a switch for the date, its value, and the time's. */
export interface DueDraft {
  readonly on: boolean;
  readonly date: string;
  readonly timeOn: boolean;
  readonly time: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A local date as an input holds it.
 *
 * @param at - A moment
 * @returns `YYYY-MM-DD`
 */
export const dateValue = (at: Date) =>
  `${Zone.year(at)}-${pad(Zone.month(at) + 1)}-${pad(Zone.date(at))}`;

/**
 * A due as the form's draft.
 *
 * @param due - The due
 * @param fallback - The day a switched-on date starts at
 * @returns The draft
 */
export function draftOf(due: Due, fallback: Date): DueDraft {
  if (due.kind === 'date') {
    return { on: true, date: `${due.y}-${pad(due.m)}-${pad(due.d)}`, timeOn: false, time: '' };
  }
  if (due.kind === 'datetime') {
    const at = new Date(due.at);
    return {
      on: true,
      date: dateValue(at),
      timeOn: true,
      time: `${pad(Zone.hours(at))}:${pad(Zone.minutes(at))}`,
    };
  }
  return { on: false, date: dateValue(fallback), timeOn: false, time: '' };
}

/**
 * The time Time starts at once switched on, a time a list requires once it is asked for, and the
 * time the add row's Pick a Time… opens on, which amends spec L3, S18 and 12.2, where none was ever
 * seeded (backlog items 552 and 562): the next full hour where that is still on the due day, so a
 * to-do due today is not overdue the moment it gets a time; otherwise the current hour, as an event
 * switched off All day starts at. So a to-do due today after 23:00 keeps its day, at 23:00, and one
 * due tomorrow gets midnight. An hour a clock change skips moves to the first one that exists.
 *
 * @param date - The due day, `YYYY-MM-DD`
 * @param now - The moment, in epoch milliseconds
 * @returns `HH:mm`, or empty without a due day
 */
export function startTime(date: string, now: number): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return '';
  const next = new Date(now);
  Zone.setMinutes(next, 60, 0, 0);
  const at = dateValue(next) === date ? next : Zone.at(y, m - 1, d, Zone.hours(new Date(now)));
  return `${pad(Zone.hours(at))}:${pad(Zone.minutes(at))}`;
}

/**
 * Whether a list takes a due only with a time (mask 103): it keeps no date alone, so its form has
 * no Time switch and asks for the time instead.
 *
 * @param list - The list
 * @returns Whether it requires a time
 */
/** Whether the list can keep a due time but not a date on its own. */
export const requiresTime = (list: ListModel): boolean =>
  list.keeps.time && !(list.mask & FEATURE.date);

/**
 * A due draft with the time a list requires started where its date is on and it has no time yet,
 * at the hour Time starts at (`startTime`). Safari's time field holds no value until every part is
 * set, AM or PM included, so a blank one reached Save only once all of them were typed; started
 * whole, every key typed over it does. It is called only as the time comes to be required, never
 * as the form is drawn, so a time cleared by hand stays cleared.
 *
 * @param draft - The draft
 * @param list - The list it goes to
 * @param now - The moment, in epoch milliseconds
 * @returns The draft, with the time started where it is required and missing
 */
export function withRequiredTime(draft: DueDraft, list: ListModel, now: number): DueDraft {
  return requiresTime(list) && draft.on && !draft.time
    ? { ...draft, time: startTime(draft.date, now) }
    : draft;
}

/**
 * The due a draft names for a list: none, a date, or a date and time. A time inside a clock
 * change's gap resolves forward, as JavaScript does.
 *
 * @param draft - The draft
 * @param list - The list it goes to
 * @returns The due, or null where a date or a time is switched on or required and still empty,
 *   which is not yet a due rather than none (RV1 finding 25)
 */
export function dueFrom(draft: DueDraft, list: ListModel): Due | null {
  if (!draft.on || !list.keeps.date) return NO_DUE;
  const [y, m, d] = draft.date.split('-').map(Number);
  if (!y || !m || !d) return null;
  const needsTime = requiresTime(list);
  const timed = (draft.timeOn || needsTime) && list.keeps.time;
  if (!timed) return { kind: 'date', y, m, d };
  if (!/^\d{2}:\d{2}$/.test(draft.time)) return null;
  const [hh, mm] = draft.time.split(':').map(Number);
  return { kind: 'datetime', at: Zone.at(y, m - 1, d, hh, mm).getTime() };
}

/**
 * A list's mark beside its name in a popover, its List row and the add form's list picker among
 * them: its dot in its color, never its label, as a calendar's row and picker draw a calendar's
 * dot (backlog item 523).
 *
 * @param session - The host's session
 * @param list - The list, or undefined while none is chosen
 * @param blank - The dot's color while there is no list
 * @returns The mark
 */
function listDot(session: Session, list: ListModel | undefined, blank?: string): unknown {
  const { html } = session.kit.lit;
  return html`<span class="dot" style="background:${list?.color ?? blank}"></span>`;
}

/**
 * A field row's leading icon (backlog item 827), hidden from assistive technology, which reads the
 * row's label; without a path, an empty slot of the same size, so a sub-row's label lines up.
 *
 * @param lit - The kit's Lit
 * @param path - The icon's path data
 * @returns The icon
 */
function fieldIcon({ html, svg }: TodoKit['lit'], path?: string): TemplateResult {
  return path
    ? html`<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        ${svg`<path d=${path}></path>`}
      </svg>`
    : html`<span class="field-icon blank" aria-hidden="true"></span>`;
}

/**
 * A field row's end: the chevron of a row that opens something, the up-and-down mark of one that
 * opens a choice.
 *
 * @param lit - The kit's Lit
 * @param path - The mark's path data
 * @returns The mark
 */
function fieldEnd({ html, svg }: TodoKit['lit'], path: string): TemplateResult {
  return html`<svg class="field-end" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    ${svg`<path d=${path}></path>`}
  </svg>`;
}

/**
 * A list as a choice's option: its dot and its name.
 *
 * @param session - The surface's session
 * @param list - The list, its id and name, and whether it cannot be picked now
 * @param selected - Whether it is the list held
 * @returns The option
 */
function listOption(
  session: Session,
  list: { readonly id: string; readonly name: string; readonly disabled?: boolean },
  selected: boolean,
): ChoiceOption {
  const color = session.model().lists.find((each) => each.id === list.id)?.color;
  return {
    key: list.id,
    label: list.name,
    lead: session.kit.lit
      .html`<span class="dot" style="background:${color ?? 'transparent'}"></span>`,
    selected,
    ...(list.disabled && { disabled: true }),
  };
}

/** A reason that is a token rather than words: the card's own, or Home Assistant's error code. */
const TOKEN = /^[a-z][a-z0-9_]*$/;

/**
 * Why a write was not made, in the card's words for each reason the card gives itself, Home
 * Assistant's message as it sent it, and otherwise that no reason was given. A token, the card's
 * own or an error code Home Assistant sent without a message, never reaches the viewer as it is.
 *
 * @param reason - The reason
 * @param strings - The to-do strings
 * @returns The words
 */
export function reasonText(reason: Reason | undefined, strings: TodoStrings): string {
  switch (reason) {
    case 'unavailable':
      return strings.unavailable;
    case 'version':
      return fill(strings.needsVersion, { version: '2024.1' });
    case 'unsupported':
    case 'locked':
      return strings.readOnly;
    case 'missing':
      return strings.itemGone;
    case 'connection':
    case 'offline':
      return strings.reasonConnection;
    case 'lease':
      return strings.reasonLoading;
    case 'busy':
    case 'claim':
      return strings.reasonBusy;
    case 'edited':
      return strings.reasonEditing;
    case 'unconfigured':
      return strings.reasonNotOnCard;
    case 'changed':
      return strings.reasonChanged;
    case 'newer':
      return strings.reasonNewer;
    case 'too_long':
      return strings.reasonTooLong;
    default:
      return reason && !TOKEN.test(reason) ? reason : strings.reasonUnknown;
  }
}

/**
 * What a check-off that ended without its change says: why it was not saved, or that nothing
 * confirmed it. Nothing while it is held, sending or confirmed.
 *
 * @param intent - The check-off
 * @param strings - The to-do strings
 * @returns The words, or empty
 */
export function checkoffText(intent: Intent | undefined, strings: TodoStrings): string {
  return intent?.state === 'failed'
    ? fill(strings.saveFailed, { reason: reasonText(intent.reason, strings) })
    : intent?.state === 'unconfirmed' || intent?.state === 'unknown'
      ? strings.notConfirmed
      : '';
}

/**
 * The check-off a press on a row asks for, as every surface sends it: the row's list and item,
 * what it shows now, and its outcome said in the session's direction where the press was.
 *
 * @param session - The surface's session
 * @param row - The row, whose item has a `uid`
 * @param checkbox - The checkbox pressed, where there is one
 * @returns The request
 */
export function checkoffPress(session: Session, row: RowModel, checkbox?: Element): Press {
  const announce = checkbox && session.host.panelAnnouncement?.(checkbox);
  return {
    listId: row.listId,
    uid: row.item.uid!,
    current: row.done ? 'completed' : 'open',
    cardId: session.host.cardId,
    by: session.consumer,
    ...(checkbox ? { checkbox } : {}),
    gate: session.gate(row.listId),
    settled: (intent) =>
      session.announce(`${row.item.summary}: ${checkoffText(intent, session.strings())}`, announce),
  };
}

/** What a write's later outcomes are told to, once its popover may have gone ({@link laterOutcome}). */
interface LaterOutcome {
  /** Says an outcome in the card, unless it is nothing to say or was said already. */
  tell(outcome: Outcome, reason?: Reason): void;
  /** The popover said it in place: never say it again in the card. */
  shown(): void;
}

function writeSettlement(outcome: Outcome, current: boolean, visible: boolean) {
  if (outcome === 'waiting' || outcome === 'sending') return 'pending';
  if (!current) return 'late';
  if (outcome === 'acknowledged' || outcome === 'confirmed') return 'saved';
  if (!visible) return 'late';
  return outcome === 'unknown' || outcome === 'unconfirmed' ? 'uncertain' : 'refused';
}

/**
 * Says how a write ended once its popover has gone, closed on Home Assistant's result or by the
 * viewer while it was sent (spec §11.1, §16): in the status region of the card it was opened from,
 * "{title}: Not saved: {reason}" for a refusal and "{title}: Not confirmed yet" for an outcome
 * nothing confirmed, as a move says its own (spec §12.4). Nothing for a write that landed, and once
 * only, whether said here or by the popover in place: an add nothing confirmed in time is told
 * again when a snapshot shows it, still with that outcome.
 *
 * @param session - The host's session
 * @param title - The to-do's title as the viewer knew it
 * @returns What to tell each later outcome
 */
function laterOutcome(session: Session, title: string): LaterOutcome {
  let said = false;
  return {
    tell(outcome, reason) {
      if (said) return;
      const strings = session.strings();
      const words =
        outcome === 'unknown' || outcome === 'unconfirmed'
          ? strings.notConfirmed
          : outcome === 'rejected' || outcome === 'blocked' || outcome === 'busy'
            ? fill(strings.saveFailed, { reason: reasonText(reason, strings) })
            : '';
      if (!words) return;
      said = true;
      session.announce(`${title}: ${words}`);
    },
    shown() {
      said = true;
    },
  };
}

/**
 * Makes a field as tall as its text, where the browser cannot size it so itself
 * (`field-sizing: content`); the stylesheet's maximum still caps it, and it scrolls past that. A
 * field not laid out yet keeps its own height.
 *
 * @param box - The field
 */
export function grow(box: HTMLTextAreaElement): void {
  if (globalThis.CSS?.supports?.('field-sizing', 'content')) return;
  box.style.height = 'auto';
  const height = box.scrollHeight;
  box.style.height = height > 0 ? `${height}px` : '';
}

/**
 * Every growing field in a popover, sized to its text.
 *
 * @param root - The popover's root
 */
function growAll(root: ParentNode | undefined): void {
  root?.querySelectorAll<HTMLTextAreaElement>('textarea.todo-grow').forEach(grow);
}

/**
 * A title's words on one line, as Home Assistant keeps a to-do's summary: a line break pasted in
 * becomes a space, in the field too, which then grows to fit.
 *
 * @param box - The title field
 * @returns Its words
 */
export function oneLine(box: HTMLTextAreaElement): string {
  const flat = box.value.replace(/[\r\n]+/g, ' ');
  if (flat !== box.value) box.value = flat;
  grow(box);
  return flat;
}

/**
 * The `step` a popover's due time had as it took focus, which it keeps until it is left
 * (`timeFieldStep`): a step changed under Chromium's two-digit entry starts the minutes over, so
 * "4" then "7" from 19:05 made 19:07, by way of 19:04, off the step. Each popover holds its own,
 * which `dispose` lets go, and it holds only while the field it was taken from is on the page: a
 * field removed while it has focus sends no `blur`.
 */
interface HeldStep {
  input?: HTMLInputElement;
  step?: number;
}

/** What a session draws its rows with. */
interface Parts {
  readonly session: Session;
  readonly update: () => void;
  readonly held: HeldStep;
  readonly openDate?: OpenDateField;
}

/**
 * A due in a popover's words: "Today, 18:00", as an event says its time, whether it has gone by or
 * not. Its name adds that: "Due date, Today · 18:00 has passed".
 *
 * @param session - The host's session
 * @param due - The due
 * @param state - Its flags
 * @returns What is drawn, "No date" where undated, and the row's accessible name
 */
function dueInWords(session: Session, due: Due, state: DueState): { words: string; name: string } {
  const clock = session.clock();
  const strings = session.strings();
  const words = dueLong(due, clock) || strings.noDate;
  const passed = timePassedText(due, state, clock, strings.timePassed);
  const said = passed ? `${relativeDay(clock.language, 0)} · ${passed}` : words;
  return { words, name: `${session.ha('ui.components.todo.item.due', 'Due date')}, ${said}` };
}

/**
 * A due as one row and, where it can be changed, a chevron and a press that opens its editor
 * (`dueEditor`), as an event's time row opens its own. A date and time are drawn as the event's
 * are, by the popover's own rules for both (`.time`, `.when`) and behind the same clock: they lead
 * the row, and Due date is only its name. "No date" follows its label, as quiet as any "None". Open,
 * Due date's own line has a calendar, since Time under it has the clock.
 *
 * @param session - The host's session
 * @param due - The due
 * @param state - Its flags
 * @param open - Opens the editor; absent on a row that only says it
 * @param tag - What follows the label
 * @returns The row
 */
function dueRow(
  session: Session,
  due: Due,
  state: DueState,
  open?: () => void,
  tag?: unknown,
): TemplateResult {
  const { lit } = session.kit;
  const { html, nothing } = lit;
  const label = session.ha('ui.components.todo.item.due', 'Due date');
  const { words, name } = dueInWords(session, due, state);
  const dated = due.kind !== 'none';
  const look = `cell${dated ? ' time' : ''} todo-due-summary field`;
  const inner = html`${fieldIcon(lit, ICON_CLOCK)}${
    dated
      ? html`<span class="field-label"
          >${open ? nothing : html`<span class="visually-hidden">${name}</span>`}<span
            class=${`when${state.overdue ? ' todo-overdue' : ''}`}
            aria-hidden=${open ? nothing : 'true'}
            ><span class="time-part">${session.inDirection(laidOut(words))}</span></span
          >${tag ?? nothing}</span
        >`
      : html`<span class="key field-label">${label}${tag ?? nothing}</span>
          <span class="field-value"><span>${words}</span></span>`
  }`;
  return open
    ? html`<button class=${look} aria-expanded="false" aria-label=${name} @click=${open}>
        ${inner}${fieldEnd(lit, ICON_CHEVRON)}
      </button>`
    : html`<div class=${look}>${inner}</div>`;
}

/**
 * The due editor: the date's switch and value, the time's where the list keeps it, and a required
 * time on a list that keeps no date alone (mask 103). At its foot stands the due it holds, which
 * folds it again as an event's time does, once that can be saved: until then it stays open.
 *
 * @param parts - The session
 * @param list - The list it writes to
 * @param draft - The due as drafted
 * @param set - Takes a new draft
 * @param touched - Marks a field left empty while it is required or switched on, for its error ink
 * @param wasTouched - Whether one was
 * @param fold - Folds it to its row; absent where no row stands for it, as in the add form undated
 * @returns The rows
 */
function dueEditor(
  parts: Parts,
  list: ListModel,
  draft: DueDraft,
  set: (change: (current: DueDraft) => DueDraft) => void,
  touched: () => void,
  wasTouched: boolean,
  fold?: () => void,
): TemplateResult {
  const { html, nothing } = parts.session.kit.lit;
  const held = dueFrom(draft, list);
  const label = parts.session.ha('ui.components.todo.item.due', 'Due date');
  const needsTime = requiresTime(list);
  const timeShown = draft.on && ((draft.timeOn && list.keeps.time) || needsTime);
  // A field that left the page, or a time no longer drawn, lets its step go.
  if (!timeShown || !parts.held.input?.isConnected) {
    parts.held.input = undefined;
    parts.held.step = undefined;
  }
  const strings = parts.session.strings();
  const resolve = (time: string) => {
    // The field shows a time a clock change moved, before it is added. Anything but a whole time,
    // a blank field above all, is left as it is: `''` reads as hour 0 and no minute.
    const [y, m, d] = draft.date.split('-').map(Number);
    if (!y || !/^\d{2}:\d{2}$/.test(time)) return time;
    const [hh, mm] = time.split(':').map(Number);
    const at = Zone.at(y, m - 1, d, hh, mm);
    return `${pad(Zone.hours(at))}:${pad(Zone.minutes(at))}`;
  };
  // Time is read as it is typed into (`input`) and as the browser commits it
  // (`change`, with every key in Chromium, only once the field is left in Safari): read on `change`
  // alone, Safari showed no Save while the viewer was still in the field, and a press outside, which
  // leaves the field and closes the popover in one gesture, threw it away. The draft holds what the
  // field holds, so drawing it again never moves what is being typed.
  const setTime = (ev: Event) =>
    set((current) => ({ ...current, time: (ev.target as HTMLInputElement).value }));
  // Safari's empty time reads as one already set on the popover's translucent field.
  const look = (value: string) => (value ? 'clock-field' : 'clock-field todo-blank');
  const lit = parts.session.kit.lit;
  const language = parts.session.host.language();
  const locale = parts.session.host.hass()?.locale;
  return html`<div class="cell todo-due open" role="group" aria-label=${label}>
    <label class="row">
      ${fieldIcon(lit, ICON_DUE)}<span class="key">${label}</span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        .checked=${draft.on}
        @change=${(ev: Event) =>
          set((current) =>
            withRequiredTime(
              { ...current, on: (ev.target as HTMLInputElement).checked },
              list,
              parts.session.clock().now,
            ),
          )}
      />
    </label>
    ${
      draft.on
        ? html`<div class="row">
              ${fieldIcon(lit)}<span class="key"></span>
              <span class="fields">
                ${parts.session.kit.dateField({
                  ids: ['todo-due-label', 'todo-due-value'],
                  label,
                  value: draft.date,
                  language,
                  numericLanguage: locale?.language ?? language,
                  format: locale?.date_format,
                  customFormat: locale?.date_format_custom,
                  onOpen: (field) => {
                    if (!parts.openDate) {
                      parts.session.kit.Logger.warn('To-do due date: no attached popover');
                      return;
                    }
                    parts.openDate(field, (date) => set((current) => ({ ...current, date })));
                  },
                })}
                ${
                  (draft.timeOn && list.keeps.time) || needsTime
                    ? html`<input
                        type="time"
                        step=${
                          parts.held.step ??
                          timeFieldStep(draft.time, parts.session.host.config().minute_step)
                        }
                        class=${look(draft.time)}
                        aria-label=${strings.time}
                        aria-required=${needsTime ? 'true' : nothing}
                        .value=${draft.time}
                        @focus=${(ev: Event) => {
                          parts.held.input = ev.target as HTMLInputElement;
                          parts.held.step = timeFieldStep(
                            draft.time,
                            parts.session.host.config().minute_step,
                          );
                        }}
                        @input=${setTime}
                        @change=${setTime}
                        @blur=${(ev: Event) => {
                          parts.held.input = undefined;
                          parts.held.step = undefined;
                          // A time a clock change skips shows as it resolves once the field is
                          // left, before it is added. Given back while the field was still being
                          // typed in, the next key went into the hour it moved to: "2" then "P"
                          // on a spring day read 3 PM.
                          const shown = resolve((ev.target as HTMLInputElement).value);
                          if (shown !== draft.time) set((current) => ({ ...current, time: shown }));
                          if (!draft.time) touched();
                          parts.update();
                        }}
                      />`
                    : nothing
                }
              </span>
            </div>
            ${
              list.keeps.time && !needsTime
                ? html`<label class="row">
                    ${fieldIcon(lit, ICON_CLOCK)}<span class="key">${strings.time}</span>
                    <input
                      type="checkbox"
                      role="switch"
                      class="switch"
                      .checked=${draft.timeOn}
                      @change=${(ev: Event) => {
                        const on = (ev.target as HTMLInputElement).checked;
                        // A time already drafted, typed before Time was turned off, comes back.
                        const time =
                          on && !draft.time
                            ? startTime(draft.date, parts.session.clock().now)
                            : draft.time;
                        set((current) => ({ ...current, timeOn: on, time }));
                      }}
                    />
                  </label>`
                : nothing
            }
            ${
              held === null
                ? html`<div
                    class=${wasTouched ? 'sub todo-required todo-error' : 'sub todo-required'}
                  >
                    ${parts.session.ha('ui.common.error_required', 'Required')}
                  </div>`
                : nothing
            }`
        : nothing
    }
    ${fold && held ? foldButton(parts.session, held, fold) : nothing}
  </div>`;
}

/** The due at the foot of its open editor, which folds it: an event's (`button.done`), its own. */
function foldButton(session: Session, due: Due, fold: () => void): TemplateResult {
  const { lit } = session.kit;
  const { words, name } = dueInWords(session, due, dueState(due, true, session.clock().now));
  return lit.html`<button class="done" aria-expanded="true" aria-label=${name} @click=${fold}>
    <span>${session.inDirection(laidOut(words))}</span>${fieldEnd(lit, ICON_FOLD)}
  </button>`;
}

//-----------------------------------------------------------------------------
// AN ITEM
//-----------------------------------------------------------------------------

/**
 * Where the details popover stands (spec §11.1, §12.3): a move under way is read-only with Close
 * alone, and once it ends without moving, `settled` stays read-only, except where nothing was sent.
 */
type Phase = 'edit' | 'sending' | 'delete' | 'unknown' | 'moving' | 'settled';

/**
 * Whether two items read alike in every field the popover shows: two that do are drawn the same,
 * so neither can be told from the other, and one that does not is another item.
 *
 * @param a - An item
 * @param b - Another
 * @returns Whether they read alike
 */
function sameRecord(a: TodoItem, b: TodoItem): boolean {
  return (
    a.uid === b.uid &&
    a.summary === b.summary &&
    a.description === b.description &&
    a.state === b.state &&
    a.noStatus === b.noStatus &&
    a.completedAt === b.completedAt &&
    sameDue(a.due, b.due)
  );
}

/** What the details' Assigned to and Priority show, and how they change the draft. */
interface Picks {
  /** What the to-do holds now: its assignees as its line names them, and its priority. */
  readonly held: { readonly assignees: readonly string[]; readonly priority?: Priority };
  /** The people picked, where they differ from the to-do's. */
  readonly assignees?: readonly string[];
  /** The priority picked; null for none. */
  readonly priority?: Priority | null;
  /** Whether they can be changed here. */
  readonly editable: boolean;
  /** Whether Assigned To is offered: the list assigns and the card has two or more profiles. */
  readonly offersAssignees: boolean;
  /** Whether Priority is offered. */
  readonly offersPriority: boolean;
  set(next: { assignees?: readonly string[]; priority?: Priority | null }): void;
}

/**
 * The details' Assigned To and Priority (backlog item 817, DESIGN §3) as dropdown rows, as
 * Reminders draws its own: a field row with its icon, its label, its value and the up-and-down
 * mark, which opens a menu under it. Assigned To's menu is None, a line, then every profile with
 * its face and name, in the card's order; Priority's is None, a line, then Low, Medium and High.
 *
 * Assigned To takes any number of profiles (backlog item 849): a press on a profile adds or takes
 * it off and the menu stays open, the line keeping the order they were picked in; None takes
 * everyone off and closes it. Its value is one face and name, or the faces of several, every name
 * in its accessible name and tooltip. Tokens the card does not know are never shown and are kept
 * on every write. The menus are the card's one dropdown (`kit.menu.choice`).
 *
 * @param session - The surface's session
 * @param picks - What is held and picked, and how a pick changes it
 * @returns The rows, or nothing where neither is offered
 */
function pickers(session: Session, picks: Picks): TemplateResult | typeof nothing {
  const { html, nothing } = session.kit.lit;
  const lit = session.kit.lit;
  const s = session.strings();
  if (!picks.offersAssignees && !picks.offersPriority) return nothing;
  const roster = session.model().notesLine?.roster;
  const tokens = roster?.people.map((person) => person.token) ?? [];
  const raw = picks.assignees ?? picks.held.assignees;
  const canonical = (token: string) => (roster ? canonicalToken(roster, token) : token);
  // Recognized: by the roster's token, once, in the order the line names them.
  const held = [...new Set(raw.map(canonical).filter((token) => tokens.includes(token)))];
  // Kept on every write, never shown (DESIGN §3).
  const unknown = raw.filter((token) => !tokens.includes(canonical(token)));
  const level = picks.priority !== undefined ? (picks.priority ?? undefined) : picks.held.priority;

  /** A dropdown row: its icon, its label, its value and the up-and-down mark, opening its menu. */
  const dropdownRow = (
    menu: 'assignees' | 'priority',
    icon: string,
    label: string,
    value: TemplateResult | string,
    words: string,
    options: readonly ChoiceOption[],
    pick: (key: string) => void,
    title?: string,
  ) =>
    html`<div class="todo-pick" data-pick=${menu}>
      ${session.kit.menu.choice({
        id: `todo-pick-${menu}-menu`,
        name: label,
        align: 'end',
        options,
        pick,
        ...(menu === 'assignees' && { multiple: true }),
        trigger: {
          className: 'cell field todo-pick-row',
          label: `${label}, ${words}`,
          ...(title !== undefined && { title }),
          disabled: !picks.editable,
          content: html`${fieldIcon(lit, icon)}<span class="field-label">${label}</span
            ><span class="field-value">${value}</span>${fieldEnd(lit, ICON_UPDOWN)}`,
        },
      })}
    </div>`;

  // One assignee reads as her face and name; several as their faces, every name in the words.
  const names = held.length ? peopleNames(session, held) : '';
  const assigned = picks.offersAssignees
    ? dropdownRow(
        'assignees',
        ICON_PERSON,
        s.assignedTo,
        held.length > 1
          ? faces(session, held, 'tile', 3)
          : held.length
            ? html`${faces(session, held, 'tile', 3)}<span dir="auto">${names}</span>`
            : s.assigneeNone,
        held.length ? names : s.assigneeNone,
        [
          { key: '', label: s.assigneeNone, selected: held.length === 0, closes: true },
          ...tokens.map((token, index) => {
            const tile = personTile(session, token);
            return {
              key: token,
              label: tile.name,
              lead: html`<span class="todo-pick-face">${tile.face}</span>`,
              selected: held.includes(token),
              lineBefore: index === 0,
            };
          }),
        ],
        (token) =>
          picks.set({ assignees: token ? [...toggleAssignee(held, token), ...unknown] : unknown }),
        held.length > 1 ? session.inDirection(`${s.assignedTo}, ${names}`) : undefined,
      )
    : nothing;
  if (!picks.offersPriority) return assigned as TemplateResult;
  const words = [s.priorityLow, s.priorityMedium, s.priorityHigh];
  const levels: readonly Priority[] = [1, 2, 3];
  const prioritized = dropdownRow(
    'priority',
    ICON_PRIORITY,
    s.priority,
    level === undefined
      ? s.priorityNone
      : html`${priorityMarks(session, level)}<span>${words[level - 1]}</span>`,
    level === undefined ? s.priorityNone : words[level - 1],
    [
      { key: '', label: s.priorityNone, selected: level === undefined },
      ...levels.map((each, index) => ({
        key: String(each),
        label: words[each - 1],
        lead: priorityMarks(session, each),
        selected: each === level,
        lineBefore: index === 0,
      })),
    ],
    (key) => picks.set({ priority: key ? (Number(key) as Priority) : null }),
  );
  return html`${prioritized}${assigned}`;
}

/** What a row edited in place hands its details: the fields it changed, as it holds them. */
export interface ItemSeed {
  readonly summary?: string;
  readonly description?: string | null;
  /**
   * The notes as shown when the row's edit opened, beside `description` on a card that reads the
   * notes line: what a save checks they still are (backlog item 817).
   */
  readonly notesFrom?: string | null;
  readonly due?: DueDraft;
  /** Whom the row assigned it to, every token it goes with (backlog item 847). */
  readonly assignees?: readonly string[];
  /** The priority the row picked; null for none. */
  readonly priority?: Priority | null;
  /**
   * The assignees and the priority the row opened on, for each it changed: what Save checks the
   * to-do still holds, as an inline save does.
   */
  readonly pickedFrom?: {
    readonly assignees?: readonly string[];
    readonly priority?: Priority | undefined;
  };
}

/** What ends a press in the details, heard on the window in the capture phase. */
const PRESS_ENDS = ['click', 'pointercancel', 'keydown'] as const;

/**
 * The details popover of one item (spec §11): its ring, title, notes, completion, due, list and
 * Delete, edited in place, Cancel and Save once something changed. Where the item can move (spec
 * §12.1), its list is a select: choosing another re-gates the draft by that list, and Save moves
 * the to-do there, through the card's session (`Session.move`).
 *
 * @param session - The host's session
 * @param listId - The item's list
 * @param uid - The item, by uid; an item without one opens read-only, by its place
 * @param key - The row's key, for an item without a uid
 * @param done - Told when it closes after a write, for focus to move as the row leaves
 * @param moveTo - A list already chosen in its List row, as a drop onto that list opens it
 *   (backlog item 460), so Save moves the to-do there once its lines are read
 * @param seed - What a row edited in place held as its (i) was pressed (backlog item 755): the
 *   details open on it, unsaved, so Save or Cancel decides
 * @returns The popover's session
 */
export function itemSession(
  session: Session,
  listId: string,
  key: string,
  done?: (deleted: boolean) => void,
  moveTo?: string,
  seed?: ItemSeed,
): TodoPopoverSession {
  let update = () => {};
  let openDate: OpenDateField | undefined;
  const held: HeldStep = {};
  /** The popover's root, once attached, where its growing fields are measured. */
  let drawnIn: ShadowRoot | undefined;
  /** Draws again, then does something with what was drawn. */
  const updateThen = (then: (root: ShadowRoot) => void) => {
    update();
    const root = drawnIn;
    if (!root) return;
    void (root.host as { updateComplete?: Promise<unknown> }).updateComplete?.then(() =>
      then(root),
    );
  };
  /**
   * Draws again, then focuses what took the pressed control's place: a control swapped for another
   * takes focus with it, never leaving it on the page (spec §13.3).
   *
   * @param selector - The control to focus, in the popover
   * @param then - What to do with it once focused
   */
  const updateFocusing = (selector: string, then?: (control: HTMLElement) => void) =>
    updateThen((root) => {
      const control = root.querySelector<HTMLElement>(selector);
      control?.focus();
      if (control) then?.(control);
    });
  let phase: Phase = 'edit';
  let error = '';
  const { notesFrom: seededFrom, pickedFrom: seededPicks, ...seeded }: ItemSeed = seed ?? {};
  let draft: {
    summary?: string;
    description?: string | null;
    due?: DueDraft;
    /** The list chosen in the List row, which Save moves the to-do to. */
    list?: string;
    /** Who it is assigned to, as picked in Assigned to (backlog item 817). */
    assignees?: readonly string[];
    /** Its priority as picked; null for none. */
    priority?: Priority | null;
  } = { ...seeded, ...(moveTo !== undefined && { list: moveTo }) };
  /**
   * The notes as shown when typing in them began, on a card that reads the notes line: what a save
   * checks they still are before it sends the new ones (backlog item 817).
   */
  let draftedFrom: string | null | undefined =
    seeded.description !== undefined ? seededFrom : undefined;
  /**
   * The people and priority as Assigned to and Priority showed them when each was first picked: what
   * a save checks they still are, so a change made elsewhere meanwhile stops it (backlog item 817).
   */
  let pickedFrom: { assignees?: readonly string[]; priority?: Priority | undefined } = {
    ...seededPicks,
  };
  /** The move this popover started, while it runs and after it moved the item. */
  let moving: MoveOperation | undefined;
  /** What that move carries, which the popover shows while it runs and once it settled. */
  let submitted: MoveDraft | undefined;
  /** The list a drop chose (`moveTo`), until it is offered and its required time is started. */
  let droppedOn = moveTo;
  /**
   * What was drafted while another list was chosen that the item's own list cannot take, set
   * aside as that list is chosen again, so Save neither shows for it nor sends it, and drafted
   * again as another list is chosen.
   */
  let setAside: { summary?: string; description?: string | null; due?: DueDraft } = {};
  /** The item's list as last seen, drawn while a configuration that drops it is read-only. */
  let lastList: ListModel | undefined;
  let dueOpen = false;
  let touched = false;
  let gone = false;
  let last: RowModel | undefined;
  let open = false;
  /** Every change to the lists is read as it comes, so none can slip past between two draws. */
  const watch = () => {
    follow();
    update();
  };
  session.watchers.add(watch);
  session.filterWatchers.add(watch);

  /** Whether the title was cleared, which is never written: Save waits for a title again. */
  const blank = () => draft.summary !== undefined && !draft.summary.trim();

  /**
   * A to-do without an identity as it was pressed, and the places of every item of its list that
   * reads exactly as it does. Its key names a place, which the next item takes once it goes, so the
   * item there is still taken for it only while it reads as this one did and no copy of it came,
   * went or moved, which would leave which one is which unknown: anything else freezes the popover
   * (spec §11.3, RV1 finding 57).
   */
  let pinned: { readonly item: TodoItem; readonly places: string } | undefined;
  const placesOf = (list: ListModel, item: TodoItem) =>
    list.rows
      .filter((each) => sameRecord(each.item, item))
      .map((each) => each.item.providerIndex)
      .join();

  /**
   * The item's list, and its row while the popover is still on it: never once it froze, so no
   * item that takes its key later is shown or written to in its place (spec §11.3).
   */
  const find = (): { list?: ListModel; row?: RowModel } => {
    const list = session.model().lists.find((each) => each.id === listId);
    const row = gone ? undefined : list?.rows.find((each) => each.key === key);
    if (!list || !row || row.item.identity) return { list, row };
    pinned ??= { item: row.item, places: placesOf(list, row.item) };
    const still = sameRecord(row.item, pinned.item) && placesOf(list, row.item) === pinned.places;
    return { list, row: still ? row : undefined };
  };

  /**
   * Reads the lists now: the item and its list as last seen, and whether the popover froze. Its
   * uid left the list, or the list left the card: frozen, never rebound to another item (spec
   * §11.3). A popover that moved the item is exempt: the uid leaving is its own step (spec §12.3),
   * and it keeps saying how its move went.
   *
   * @returns The item's list and row, while the popover is on it
   */
  const follow = (): { list?: ListModel; row?: RowModel } => {
    const found = find();
    if (found.row) last = found.row;
    if (found.list) lastList = found.list;
    if (!found.row && last && !moving) {
      gone = true;
      // A delete asked about the item no longer has one to delete. Focus on the ask goes where
      // the details start, as nothing takes the ask's place (spec §13.3).
      if (phase === 'delete') {
        phase = 'edit';
        if (drawnIn?.activeElement?.closest('.ask')) updateFocusing('#popover-title');
      }
    }
    return found;
  };
  const notesCell = notesIn(session, () => drawnIn, updateThen);

  // Taken as it is pressed, so a change before the popover first draws freezes it on this item
  // rather than opening it on the one that took its place.
  follow();

  /**
   * The lists a move reads: the item's own and those the filter shows, so a list it hides is never
   * a target (backlog item 670).
   *
   * @returns The model, narrowed
   */
  const movable = (): Model => {
    const model = session.model();
    const shown = session.shown();
    // By id: a list the people filter took rows of is a copy (backlog item 823).
    const ids = new Set(shown.lists.map((list) => list.id));
    return shown === model
      ? model
      : {
          ...model,
          lists: model.lists.filter((list) => list.id === listId || ids.has(list.id)),
        };
  };

  const close = (closeIt: () => void) => {
    draft = {};
    setAside = {};
    pickedFrom = {};
    closeIt();
  };

  /**
   * What the List row offers now (spec §12.1).
   *
   * @param row - The item's row
   * @returns The offer
   */
  const offerFor = (row: RowModel): MoveOffer =>
    phase !== 'edit' || gone || !row.item.uid
      ? { kind: 'none' }
      : moveOffer(movable(), row, session.todos(), {
          busy: !!session.consumer.ops?.busy(listId, row.item.uid),
          inert: session.host.inert(),
        });

  /**
   * The lists a move can take the item to now, as the List row's menu offers them.
   *
   * @param row - The item's row
   * @returns The lists
   */
  const moveTargetsNow = (row: RowModel): readonly ListModel[] => {
    const offer = offerFor(row);
    return offer.kind === 'move' ? offer.targets : [];
  };

  /**
   * The list the draft moves to, where one other than the item's is chosen and still offered.
   *
   * @param offer - What the List row offers
   * @returns The list
   */
  const targetOf = (offer: MoveOffer): ListModel | undefined =>
    offer.kind === 'move' && draft.list && draft.list !== listId
      ? offer.targets.find((each) => each.id === draft.list)
      : undefined;

  /**
   * Says how a move ended (spec §12.4, §12.3 step 10): in the popover while it is open, otherwise
   * in the card's status region. A move closes the popover and says so in the card; one that sent
   * nothing leaves the form editable again, and any other end leaves it read-only with Close.
   *
   * @param move - The move
   * @param names - The lists' names
   * @param closeIt - Closes the popover
   */
  const moved = (
    move: MoveOperation,
    names: { source: string; target: string },
    closeIt: () => void,
  ) => {
    if (move.step !== 'done') return;
    const strings = session.strings();
    const line = moveText(move.outcome, strings, names);
    if (move.outcome === 'moved') {
      if (open) {
        phase = 'edit';
        close(closeIt);
        done?.(true);
      }
      session.announce(line);
      return;
    }
    const said = move.error ? `${line} ${move.error}` : line;
    if (move.outcome === 'notStarted') {
      phase = 'edit';
      moving = undefined;
    } else phase = 'settled';
    if (open) {
      error = said;
      update();
    } else session.announce(said);
  };

  /**
   * The people and priority picked that differ from what the to-do holds, where the list they go
   * to takes them (backlog item 817).
   *
   * @param row - Its row
   * @param to - The list it is saved on
   * @returns What changes; empty where nothing does
   */
  const picked = (
    row: RowModel,
    to: ListModel,
  ): { assignees?: readonly string[]; priority?: Priority | null } => {
    const held = row.meta?.assignees ?? [];
    const level = row.meta?.priority;
    const people =
      draft.assignees && assigneesSent(session.model().notesLine?.roster, draft.assignees, held);
    return {
      ...(people && to.assigns && !sameAssigneeOrder(people, held) && { assignees: people }),
      ...(draft.priority !== undefined &&
        to.prioritizes &&
        (draft.priority ?? undefined) !== level && { priority: draft.priority }),
    };
  };

  /**
   * Moves the to-do to the list chosen, with the draft's edits (spec §12.2, decision 27).
   *
   * @param list - Its list
   * @param row - Its row
   * @param target - The list chosen
   * @param closeIt - Closes the popover
   */
  const move = (list: ListModel, row: RowModel, target: ListModel, closeIt: () => void) => {
    const uid = row.item.uid;
    const summary = (draft.summary ?? row.item.summary).trim();
    const gated = dueFrom(
      draft.due ?? draftOf(placeholderTime(row.item.due, target.mask) ?? row.item.due, new Date()),
      target,
    );
    if (!uid || !summary) return;
    if (gated === null) {
      touched = true;
      dueOpen = true;
      update();
      return;
    }
    // An untouched due goes as the instant it is, which the move shapes for the list: rebuilt from
    // the form's wall time, a time in a clock change's repeated hour could land an hour off.
    const due = draft.due !== undefined ? gated : row.item.due;
    // Its notes as stored, line and all, where none were drafted; drafted notes take its line along
    // on a card that reads one, and so do the people and priority picked (backlog item 817).
    const set = picked(row, target);
    // People or a priority picked that changed elsewhere since stop the move, as they stop an edit.
    if (
      (set.assignees &&
        pickedFrom.assignees &&
        !sameAssignees(row.meta?.assignees ?? [], pickedFrom.assignees)) ||
      (set.priority !== undefined &&
        'priority' in pickedFrom &&
        row.meta?.priority !== pickedFrom.priority)
    ) {
      error = fill(session.strings().saveFailed, {
        reason: reasonText('changed', session.strings()),
      });
      update();
      return;
    }
    const written = (changed: ReturnType<typeof picked>) =>
      notesToSend(row.item.description, {
        ...changed,
        ...(draft.description !== undefined && { body: draft.description || null }),
      });
    const sending = { summary, due, description: written(set) };
    submitted = sending;
    phase = 'moving';
    error = '';
    update();
    const names = { source: list.name, target: target.name };
    moving = session.move(
      listId,
      uid,
      target.id,
      sending,
      (each) => moved(each, names, closeIt),
      () => {
        session.seeNow();
        const description = written(picked(row, target));
        submitted = { ...sending, description };
        return description;
      },
    );
    if (!moving) {
      phase = 'edit';
      error = session.strings().moveNotStarted;
      update();
    }
  };

  const save = (closeIt: () => void) => {
    // Only from the form as edited: never twice, never from a phase that sent already, and never
    // with the title cleared.
    if (phase !== 'edit' || blank()) return;
    session.seeNow();
    const { list, row } = find();
    if (!list || !row || !row.item.uid) return;
    // A list chosen means a move: to it where it can still take the to-do, otherwise nothing, and
    // never an edit of the to-do where it is.
    if (draft.list && draft.list !== listId) {
      const target = targetOf(offerFor(row));
      if (target) move(list, row, target, closeIt);
      return;
    }
    const change: { -readonly [K in keyof Change]: Change[K] } = {};
    if (
      draft.summary !== undefined &&
      draft.summary.trim() &&
      draft.summary.trim() !== row.item.summary
    ) {
      change.summary = draft.summary.trim();
    }
    if (
      (list.mask & FEATURE.notes) !== 0 &&
      draft.description !== undefined &&
      (draft.description || null) !== notesOf(row)
    ) {
      change.description = draft.description || null;
    }
    if (draft.due !== undefined) {
      const due = dueFrom(draft.due, list);
      if (due === null) {
        touched = true;
        update();
        return;
      }
      if (!sameDue(due, row.item.due)) change.due = due;
    }
    const set = picked(row, list);
    if (!Object.keys(change).length && !Object.keys(set).length) {
      close(closeIt);
      return;
    }
    const ops = session.consumer.ops;
    if (!ops) return;
    phase = 'sending';
    error = '';
    update();
    const later = laterOutcome(session, row.item.summary);
    const edited = editedNotes(change, draftedFrom !== undefined ? draftedFrom : notesOf(row));
    // People and priority are parts of the notes line, each from what it showed (backlog item 817).
    const sent: Change = Object.keys(set).length
      ? {
          ...edited,
          notes: {
            ...edited.notes,
            ...(set.assignees && {
              assignees: {
                from: pickedFrom.assignees ?? row.meta?.assignees ?? [],
                to: set.assignees,
              },
            }),
            ...(set.priority !== undefined && {
              priority: {
                from: 'priority' in pickedFrom ? pickedFrom.priority : row.meta?.priority,
                to: set.priority ?? undefined,
              },
            }),
          },
        }
      : edited;
    ops.start({
      ...editWrite(
        listId,
        row.item.uid,
        sent,
        list.mask,
        session.gate(listId, 'allow_edit'),
        notesLimit(session.host.hass(), listId),
      ),
      onChange: (write) => settle(write, closeIt, later, false),
    });
  };

  const settle = (op: Operation, closeIt: () => void, later: LaterOutcome, deleted: boolean) => {
    const result = writeSettlement(op.outcome, phase === 'sending', open);
    if (result === 'pending') return;
    // Closed on its result or by the viewer: what comes after is said in the card.
    if (result === 'late') {
      if (phase === 'sending') phase = 'edit';
      later.tell(op.outcome, op.reason);
      return;
    }
    if (result === 'saved') {
      phase = 'edit';
      close(closeIt);
      done?.(deleted);
      return;
    }
    if (result === 'uncertain') {
      phase = 'unknown';
    } else {
      phase = 'edit';
      error = fill(session.strings().saveFailed, {
        reason: reasonText(op.reason, session.strings()),
      });
    }
    update();
  };

  const remove = (closeIt: () => void) => {
    if (phase !== 'delete') return;
    const { row } = find();
    const ops = session.consumer.ops;
    if (!row?.item.uid || !ops) return;
    phase = 'sending';
    update();
    const later = laterOutcome(session, row.item.summary);
    ops.start({
      ...deleteWrite(listId, row.item.uid, session.gate(listId, 'allow_delete')),
      onChange: (op) => settle(op, closeIt, later, true),
    });
  };

  return {
    attach(root, redraw, picker) {
      update = redraw;
      openDate = picker;
      open = true;
      drawnIn = root;
      session.attach(root);
      notesCell.follow(root);
    },
    get label() {
      const { row } = find();
      const strings = session.strings();
      return `${strings.todo}: ${row?.item.summary ?? last?.item.summary ?? ''}`;
    },
    get color() {
      return find().list?.color;
    },
    get busy() {
      return phase === 'sending' || phase === 'moving';
    },
    dispose() {
      session.watchers.delete(watch);
      session.filterWatchers.delete(watch);
      update = () => {};
      openDate = undefined;
      open = false;
      notesCell.follow(undefined);
      held.input = undefined;
      held.step = undefined;
    },
    render(closeIt, detailsExit) {
      const { html, nothing } = session.kit.lit;
      const strings = session.strings();
      const clock = session.clock();
      const { list: foundList, row: found } = follow();
      const row = found ?? last;
      const list = foundList ?? lastList;
      if (!list || !row) return html``;
      const item = row.item;
      const offer = offerFor(row);
      const target = targetOf(offer);
      // The list the draft is shaped by: the one chosen, else the item's own (spec §12.2).
      const shape = target ?? list;
      const settledMove = phase === 'moving' || phase === 'settled';
      // A list chosen that can no longer take the to-do holds Save until another is picked.
      const moveIntent = !!draft.list && draft.list !== listId;
      const chosenGone = moveIntent && !target && !settledMove;
      const chosenName =
        session.model().lists.find((each) => each.id === draft.list)?.name ?? draft.list;
      const writable =
        list.writable && item.identity && !gone && phase !== 'unknown' && !settledMove;
      const updates = writable && (list.mask & FEATURE.update) !== 0;
      // While a move is drafted, what can be edited is what the copy can carry: the list chosen
      // keeps it and the lock allows edits, whatever the item's own list updates (spec §12.2).
      const editable = (bit = 0) =>
        target
          ? writable &&
            session.todos().allow_edit &&
            (bit === FEATURE.update || (target.mask & bit) === bit)
          : updates && session.todos().allow_edit && (list.mask & bit) === bit;
      const readOnlyTag = (bit = 0) =>
        list.writable && !gone && !(list.mask & FEATURE.update && (list.mask & bit) === bit)
          ? html`<span class="todo-tag"> · ${strings.readOnly}</span>`
          : nothing;
      const busy = phase === 'sending';
      /**
       * Starts the time a list requires where the due has a date and no time (`withRequiredTime`),
       * and opens the field to show it: as the due is opened, as such a list is chosen, and as a
       * drop onto one opens the popover with it chosen.
       *
       * @param to - The list the due goes to
       */
      const requireTime = (to: ListModel | undefined): void => {
        // The list the due goes to can take it, as the field `canDue` opens for it would.
        if (!to || busy || !to.keeps.date || !session.todos().allow_edit) return;
        if (!(to.id === listId ? updates : writable)) return;
        const current =
          draft.due ?? draftOf(placeholderTime(item.due, to.mask) ?? item.due, new Date(clock.now));
        const started = withRequiredTime(current, to, clock.now);
        if (started === current) return;
        draft = { ...draft, due: started };
        dueOpen = true;
      };
      // A list a drop chose, once it is offered, is chosen as the select chooses one.
      if (droppedOn !== undefined && target?.id === droppedOn) {
        droppedOn = undefined;
        requireTime(target);
      }
      const draftedNotes = (shape.mask & FEATURE.notes) !== 0 ? draft.description : undefined;
      const shown = {
        summary: draft.summary ?? item.summary,
        description: draftedNotes !== undefined ? draftedNotes : notesOf(row),
      };
      const restored =
        target && draft.due === undefined ? placeholderTime(item.due, target.mask) : undefined;
      const dueDraft = draft.due ?? draftOf(restored ?? item.due, new Date(clock.now));
      const moveDue = target ? (restored ?? dueFrom(dueDraft, target)) : undefined;
      const typedNotes = draftedNotes !== undefined && (draftedNotes || null) !== notesOf(row);
      const dirty =
        Object.keys(picked(row, shape)).length > 0 ||
        (draft.summary !== undefined && draft.summary.trim() !== item.summary) ||
        typedNotes ||
        (draft.due !== undefined && !sameDue(dueFrom(draft.due, list) ?? NO_DUE, item.due)) ||
        !!target ||
        chosenGone;
      // Save waits for a title, as the add form's Add does; Cancel takes back a cleared one.
      const saves = dirty && !blank();
      // What the chosen list cannot keep, then what a move is, and a repeating list's warning.
      const moveLines: string[] = [];
      if (target || chosenGone) {
        const notes = draft.description !== undefined ? draft.description : notesOf(row);
        if (target && (notes || holdsUnshown(row.item.description)) && !target.keeps.notes) {
          moveLines.push(fill(strings.descriptionNotKept, { list: target.name }));
        }
        // Assignees and priority are kept in the notes, and lost with them (DESIGN A3).
        // Its line as it would go, the assignee and priority picked here included.
        const sent = notesToSend(row.item.description, {
          ...(draft.assignees !== undefined && {
            assignees: assigneesSent(
              session.model().notesLine?.roster,
              draft.assignees,
              row.meta?.assignees,
            ),
          }),
          ...(draft.priority !== undefined && { priority: draft.priority }),
        });
        if (target && losesLine(sent, target.keeps.notes)) {
          moveLines.push(fill(strings.lineNotKept, { list: target.name }));
        }
        if (target && dueDraft.on && !target.keeps.date) {
          moveLines.push(fill(strings.dateNotKept, { list: target.name }));
        } else if (target && dueDraft.on && dueDraft.timeOn && !target.keeps.time) {
          moveLines.push(fill(strings.timeNotKept, { list: target.name }));
        }
        moveLines.push(strings.moveDisclosure);
        if (repeats(session.host.hass(), listId)) {
          moveLines.push(fill(strings.mayStopRepeating, { list: list.name }));
        }
      }
      const editsNotes = editable(FEATURE.notes) && !busy;
      if (!editsNotes) notesCell.close();
      const intent = row.intent;
      const check = (ev: Event) => {
        const box = ev.target as HTMLInputElement;
        const result = item.uid
          ? session.consumer.checkoffs?.press({
              listId,
              uid: item.uid,
              current: row.done ? 'completed' : 'open',
              cardId: session.host.cardId,
              by: session.consumer,
              checkbox: box,
              gate: session.gate(listId),
              // Said here while the popover is open, where the viewer is; in the card once closed.
              settled: (intent) => {
                const said = checkoffText(intent, session.strings());
                if (open) {
                  error = said;
                  update();
                } else session.announce(`${item.summary}: ${said}`);
              },
            })
          : 'ignored';
        if (result === 'held') error = '';
        if (result !== 'held' && result !== 'canceled') box.checked = row.done;
        update();
      };
      // When it was completed, where the list says: the ring's name, and a line under the title
      // and notes, which a touch screen can read without pointing at anything. Else the ring is
      // named "Completed".
      const completedTime =
        row.done && item.completedAt !== undefined
          ? session.ha('ui.components.todo.item.completed_time', 'Completed {datetime}', {
              datetime: completedWhen(item.completedAt, clock),
            })
          : undefined;
      const doneWords = completedTime ?? strings.completed;
      const shownDue =
        settledMove && submitted
          ? submitted.due
          : target
            ? (moveDue ?? dueFrom({ ...dueDraft, timeOn: false }, target) ?? NO_DUE)
            : // Folded over a change, the row says the change (`dueEditor`'s fold).
              ((draft.due && dueFrom(draft.due, shape)) ?? item.due);
      const shownState = dueState(shownDue, !row.done, clock.now);
      const canDue = editable(FEATURE.update) && shape.keeps.date && !busy;
      // A time the chosen list requires and the due lacks: its field is open, and Save waits.
      if (target && moveDue === null && canDue) dueOpen = true;
      /**
       * Sets aside, as the item's own list is chosen again, what was drafted that it cannot take: a
       * title, notes or a due where it updates nothing, notes where it keeps none, a due where it
       * keeps no dates. Chosen again, another list drafts it once more, where nothing has been
       * drafted in its place.
       *
       * @param own - Whether the item's own list is chosen
       */
      const shapeFor = (own: boolean): void => {
        if (!own) {
          draft = { ...setAside, ...draft };
          setAside = {};
          return;
        }
        const takes = (list.mask & FEATURE.update) !== 0;
        const { summary, description, due, ...rest } = draft;
        const out = {
          ...(summary !== undefined && !takes && { summary }),
          ...(description !== undefined && !(takes && list.keeps.notes) && { description }),
          ...(due !== undefined && !(takes && list.keeps.date) && { due }),
        };
        setAside = { ...setAside, ...out };
        draft = {
          ...rest,
          ...(summary !== undefined && !('summary' in out) && { summary }),
          ...(description !== undefined && !('description' in out) && { description }),
          ...(due !== undefined && !('due' in out) && { due }),
        };
      };

      // Each growing field as tall as its text once drawn, where the browser cannot size it.
      queueMicrotask(() => growAll(drawnIn));
      return html`
        <h2 id="popover-title" class="visually-hidden" tabindex="-1" autofocus>
          ${strings.todo}: ${shown.summary}
        </h2>
        ${detailsExit}${gone ? html`<div class="error" role="alert">${strings.itemGone}</div>` : nothing}
        <div class="group todo-pop-head">
          <span class="bar"></span>
          <div class="stack">
            <div class="cell todo-joined">
              <div class="todo-joined-head">
                ${
                  // Completed is the ring beside the title, as a row draws it; its name says when it
                  // was completed where that is known.
                  row.checkable && !gone && !settledMove
                    ? html`<label class="todo-check"
                        ><input
                          type="checkbox"
                          aria-label=${doneWords}
                          class="todo-ring"
                          style="--calendar-card-todo-ring:${list.ring}"
                          .checked=${row.done}
                          aria-disabled=${intent?.state === 'sending' || intent?.state === 'acknowledged' ? 'true' : nothing}
                          @click=${check}
                      /></label>`
                    : row.done
                      ? html`<span class="todo-check"
                          ><span
                            class="todo-ring thin done locked"
                            role="img"
                            aria-label=${doneWords}
                            style="--calendar-card-todo-ring:${list.ring}"
                          ></span
                        ></span>`
                      : nothing
                }
                ${
                  editable() && !busy
                    ? html`<textarea
                        class="cell title todo-grow"
                        dir=${shown.summary ? 'auto' : nothing}
                        rows="1"
                        .value=${shown.summary}
                        aria-label=${strings.todo}
                        @input=${(ev: Event) => {
                          draft = { ...draft, summary: oneLine(ev.target as HTMLTextAreaElement) };
                          update();
                        }}
                        @keydown=${(ev: KeyboardEvent) => {
                          if (ev.key === 'Enter' && !isComposing(ev)) {
                            ev.preventDefault();
                            save(closeIt);
                          }
                        }}
                      ></textarea>`
                    : html`<div class="cell title" dir="auto">
                        ${shown.summary}${readOnlyTag()}
                      </div>`
                }
              </div>
              ${
                (target && !target.keeps.notes) || (!editsNotes && !shown.description)
                  ? nothing
                  : html`<div class="todo-joined-rule"></div>`
              }
              ${
                target && !target.keeps.notes
                  ? nothing
                  : editsNotes
                    ? notesCell.draw(
                        shown.description ?? '',
                        (value) => {
                          if (draft.description === undefined) draftedFrom = shown.description;
                          draft = { ...draft, description: value };
                        },
                        {
                          stored: notesOf(row) ?? '',
                          typed: typedNotes && !holdsMarkup(session, notesOf(row) ?? ''),
                        },
                      )
                    : shown.description
                      ? html`<div class="cell notes" dir="auto">
                          <span class="lines">${links(session, shown.description)}</span>
                        </div>`
                      : nothing
              }
            </div>
          </div>
        </div>
        ${
          // The ring's name already says it, so a screen reader is not told twice.
          completedTime
            ? html`<div class="todo-done-line" aria-hidden="true">${laidOut(completedTime)}</div>`
            : nothing
        }
        ${
          target && !target.keeps.date
            ? nothing
            : canDue && dueOpen
              ? dueEditor(
                  { session, update, held, openDate },
                  shape,
                  dueDraft,
                  (change) => {
                    draft = { ...draft, due: change(draft.due ?? dueDraft) };
                    update();
                  },
                  () => {
                    touched = true;
                    update();
                  },
                  touched,
                  () => {
                    dueOpen = false;
                    updateFocusing('button.todo-due-summary');
                  },
                )
              : canDue
                ? dueRow(session, shownDue, shownState, () => {
                    requireTime(shape);
                    dueOpen = true;
                    updateFocusing('.todo-due.open input');
                  })
                : dueRow(
                    session,
                    shownDue,
                    shownState,
                    undefined,
                    list.keeps.date ? nothing : readOnlyTag(FEATURE.date),
                  )
        }
        ${item.noStatus ? html`<div class="sub todo-status-line">${strings.noStatus}</div>` : nothing}
        ${
          offer.kind === 'move' || chosenGone
            ? session.kit.menu.choice({
                id: 'todo-list-menu',
                name: strings.list,
                align: 'end',
                options: [
                  list,
                  ...(chosenGone && draft.list
                    ? [
                        {
                          id: draft.list,
                          name: `${session.model().lists.find((each) => each.id === draft.list)?.name ?? draft.list} · ${strings.unavailable}`,
                          disabled: true,
                        },
                      ]
                    : []),
                  ...(offer.kind === 'move' ? offer.targets : []),
                ].map((each) => listOption(session, each, each.id === (draft.list ?? listId))),
                pick: (chosen) => {
                  // A list the filter hid since the menu was drawn is no target (backlog item 670).
                  if (chosen !== listId && !moveTargetsNow(row).some((each) => each.id === chosen))
                    return;
                  draft = { ...draft, list: chosen };
                  droppedOn = undefined;
                  shapeFor(chosen === listId);
                  requireTime(session.model().lists.find((each) => each.id === chosen));
                  update();
                },
                trigger: {
                  className: 'cell calendar popup field',
                  label: `${strings.list}, ${chosenGone ? `${chosenName} · ${strings.unavailable}` : shape.name}`,
                  ...(moveLines.length && { describedBy: 'todo-move-lines' }),
                  content: html`${fieldIcon(session.kit.lit, ICON_LIST)}<span class="field-label"
                      >${strings.list}</span
                    ><span class="field-value"
                      >${listDot(session, shape)}<span dir="auto"
                        >${chosenGone ? `${chosenName} · ${strings.unavailable}` : shape.name}</span
                      ></span
                    >${fieldEnd(session.kit.lit, ICON_UPDOWN)}`,
                },
              })
            : html`<div class="cell calendar field">
                ${fieldIcon(session.kit.lit, ICON_LIST)}<span class="field-label"
                  >${strings.list}</span
                ><span class="field-value"
                  >${listDot(session, list)}<span dir="auto">${list.name}</span></span
                >
              </div>`
        }
        ${
          offer.kind === 'reopen'
            ? html`<div class="sub todo-move-line">${strings.reopenToMove}</div>`
            : nothing
        }
        ${((lines) =>
          shape.assigns || shape.prioritizes
            ? html`${lines}${pickers(session, {
                held: { assignees: row.meta?.assignees ?? [], priority: row.meta?.priority },
                assignees: draft.assignees,
                priority: draft.priority,
                editable: editable(FEATURE.notes) && !busy && !row.meta?.newer,
                offersAssignees: !!shape.assigns && !!session.model().notesLine?.offersAssignees,
                offersPriority: !!shape.prioritizes,
                set: (next) => {
                  if (next.assignees && draft.assignees === undefined) {
                    pickedFrom = { ...pickedFrom, assignees: row.meta?.assignees ?? [] };
                  }
                  if (next.priority !== undefined && draft.priority === undefined) {
                    pickedFrom = { ...pickedFrom, priority: row.meta?.priority };
                  }
                  draft = { ...draft, ...next };
                  update();
                },
              })}`
            : lines)(
          moveLines.length
            ? html`<div class="sub todo-move-line" id="todo-move-lines">
                ${moveLines.join(' ')}
              </div>`
            : nothing,
        )}
        ${!list.available ? html`<div class="sub">${list.name} · ${strings.unavailable}</div>` : nothing}
        ${
          !list.writable && list.available && !gone
            ? html`<div class="sub">${fill(strings.needsVersion, { version: '2024.1' })}</div>`
            : nothing
        }
        ${error ? html`<div class="error" role="alert">${error}</div>` : nothing}
        ${
          phase === 'delete'
            ? html`<div
                class="ask"
                role="group"
                aria-label=${session.ha('ui.components.todo.item.confirm_delete.prompt', 'Do you want to delete this item?')}
              >
                <b
                  >${session.ha('ui.components.todo.item.confirm_delete.prompt', 'Do you want to delete this item?')}</b
                >
                <span dir="auto">${item.summary}</span>
                <button class="btn danger" data-guard-press @click=${() => remove(closeIt)}>
                  ${session.ha('ui.components.todo.item.confirm_delete.delete', 'Delete item')}
                </button>
                <button
                  class="btn words cancel"
                  autofocus
                  @click=${() => {
                    phase = 'edit';
                    // Delete is the foot's one plain button.
                    updateFocusing('.foot .btn:not(.end):not(.primary)');
                  }}
                >
                  ${session.ha('ui.common.cancel', 'Cancel')}
                </button>
              </div>`
            : phase === 'moving'
              ? html`<div class="foot">
                  <span class="sub" role="status">${strings.moving}</span>
                  <button class="btn end words finish" @click=${() => close(closeIt)}>
                    ${session.ha('ui.common.close', 'Close')}
                  </button>
                </div>`
              : phase === 'settled'
                ? html`<div class="foot">
                    <button class="btn end words finish" @click=${() => close(closeIt)}>
                      ${session.ha('ui.common.close', 'Close')}
                    </button>
                  </div>`
                : phase === 'unknown'
                  ? html`<div class="foot">
                      <span class="sub">${strings.notConfirmed}</span>
                      <button class="btn end words finish" @click=${() => close(closeIt)}>
                        ${session.ha('ui.common.close', 'Close')}
                      </button>
                    </div>`
                  : busy
                    ? html`<div class="foot">
                        <span class="spinner" role="progressbar"></span>
                        <button class="btn end words finish" @click=${() => close(closeIt)}>
                          ${session.ha('ui.common.close', 'Close')}
                        </button>
                      </div>`
                    : (list.can.delete && item.identity && !gone) || dirty
                      ? html`<div class="foot">
                          ${
                            list.can.delete && item.identity && !gone
                              ? html`<button
                                  class="btn words"
                                  data-guard-press
                                  @click=${() => {
                                    phase = 'delete';
                                    // Cancel, which the question draws last as the event's do
                                    // (backlog item 757), so Return keeps the to-do.
                                    updateFocusing('.ask .btn.cancel');
                                  }}
                                >
                                  ${session.ha('ui.common.delete', 'Delete')}
                                </button>`
                              : nothing
                          }
                          ${
                            dirty && !gone
                              ? html`<button
                                  class="btn end words cancel"
                                  data-guard-press
                                  @click=${() => close(closeIt)}
                                >
                                  ${session.ha('ui.common.cancel', 'Cancel')}
                                </button>`
                              : nothing
                          }${
                            saves && !gone
                              ? html`<button
                                  class="btn primary"
                                  data-guard-press
                                  ?disabled=${chosenGone || (!!target && moveDue === null)}
                                  @click=${() => save(closeIt)}
                                >
                                  ${session.ha('ui.common.save', 'Save')}
                                </button>`
                              : nothing
                          }
                        </div>`
                      : nothing
        }
      `;
    },
  };
}

//-----------------------------------------------------------------------------
// THE ADD FORM
//-----------------------------------------------------------------------------

/** Where the add form starts (spec §10.3). */
export interface AddSeed {
  /**
   * The list it opens on; none, with `choices`, for "Which list?" (RD8 §3), where nothing is
   * chosen until the viewer picks one.
   */
  readonly listId?: string;
  /**
   * The lists "Which list?" offers, in order: a profile's own, from its block's + (backlog item
   * 821). Only these are offered, as one-tap choices, and Add waits until one is picked.
   */
  readonly choices?: readonly string[];
  /** Its due, or none. */
  readonly due: Due;
  /** A title already typed, as an add row's draft carries it. */
  readonly title?: string;
  /** Notes already typed, as an add row's draft carries them. */
  readonly notes?: string;
  /** Whom an add row's draft assigned it to (backlog item 847). */
  readonly assignees?: readonly string[];
  /** The priority an add row's draft picked. */
  readonly priority?: Priority;
  /** Whether the due came from the press or the destination, so a list without dates says so. */
  readonly seeded: boolean;
  /**
   * The time pressed, `HH:MM`, as Grid's quarter hour: the due's time on each list chosen that
   * keeps times, until the viewer sets the time themselves (backlog item 503).
   */
  readonly time?: string;
}

/**
 * "Which list?" (RD8 §3): the lists a profile's + offers, as one-tap choices, each its mark (its
 * label, else its dot) and its name, none chosen until one is pressed. A radio group, so arrows
 * move the choice and Tab leaves it, as the add form's other choices do.
 *
 * @param session - The host's session
 * @param choices - The lists offered, in order
 * @param chosen - The list chosen, if any
 * @param disabled - Whether nothing can be chosen now, while an add is sent
 * @param choose - Takes a list chosen
 * @returns The choices
 */
function whichList(
  session: Session,
  choices: readonly ListModel[],
  chosen: string | undefined,
  disabled: boolean,
  choose: (id: string) => void,
): TemplateResult {
  const { html } = session.kit.lit;
  const strings = session.strings();
  const at = choices.findIndex((list) => list.id === chosen);
  const keydown = (ev: KeyboardEvent) => {
    const rtl = getComputedStyle(ev.currentTarget as Element).direction === 'rtl';
    const step =
      ev.key === 'ArrowDown' || ev.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
        ? 1
        : ev.key === 'ArrowUp' || ev.key === (rtl ? 'ArrowRight' : 'ArrowLeft')
          ? -1
          : 0;
    if (!step || disabled || !choices.length) return;
    ev.preventDefault();
    const from = Math.max(
      0,
      choices.findIndex((list) => list.id === (ev.target as HTMLElement).dataset.list),
    );
    choose(choices[(from + step + choices.length) % choices.length].id);
  };
  return html`<div
    class="cell todo-which"
    role="radiogroup"
    aria-labelledby="todo-which-label"
    @keydown=${keydown}
  >
    <span class="todo-which-label" id="todo-which-label">${strings.whichList}</span>
    <div class="todo-which-choices">
      ${choices.map(
        (list, index) =>
          html`<button
            type="button"
            role="radio"
            class="todo-which-choice"
            data-list=${list.id}
            aria-checked=${list.id === chosen ? 'true' : 'false'}
            tabindex=${index === (at < 0 ? 0 : at) ? '0' : '-1'}
            ?disabled=${disabled}
            @click=${() => choose(list.id)}
          >
            ${session.mark(list)}<span class="todo-which-name" dir="auto">${list.name}</span>
          </button>`,
      )}
    </div>
  </div>`;
}

/**
 * The add form in To-do mode (spec §10.1, §10.2): the title, notes, the due with its time, and the
 * list, every field gated by the list chosen. A value the list cannot keep stays in the draft,
 * unsent, and a sentence under the list says so; switching back restores it. Beside an event's
 * form it shares the title, the notes and the date with it (`carry`); its time stays its own.
 *
 * @param session - The host's session
 * @param seed - Where it starts
 * @param added - Told when an add was sent and Home Assistant took it
 * @returns The popover's session
 */
export function addSession(
  session: Session,
  seed: AddSeed,
  added?: (add: AddOperation) => void,
): TodoPopoverSession {
  let update = () => {};
  let openDate: OpenDateField | undefined;
  const held: HeldStep = {};
  /** The popover's root, once attached, where its growing fields are measured. */
  let drawnIn: ShadowRoot | undefined;
  let listId: string | undefined = seed.listId;
  /** Draws again, then does something with what was drawn. */
  const updateThen = (then: (root: ShadowRoot) => void) => {
    update();
    const root = drawnIn;
    void (root?.host as { updateComplete?: Promise<unknown> } | undefined)?.updateComplete?.then(
      () => root && then(root),
    );
  };
  /**
   * Draws again, then focuses what took the pressed control's place (spec §13.3).
   *
   * @param selector - The control to focus, in the popover
   */
  const updateFocusing = (selector: string) =>
    updateThen((root) => root.querySelector<HTMLElement>(selector)?.focus());
  const notesCell = notesIn(session, () => drawnIn, updateThen);
  // "Which list?": the lists offered as choices, and none chosen yet (RD8 §3).
  const asks = seed.listId === undefined && !!seed.choices?.length;
  let assignees: readonly string[] = seed.assignees ?? [];
  let priority: Priority | undefined = seed.priority;
  let title = seed.title ?? '';
  let notes = seed.notes ?? '';
  let due: DueDraft = draftOf(seed.due, new Date());
  let dueSet = seed.seeded;
  // Whether the due's fields are open. One already set as it is first shown, pressed or taken over
  // from the event's half, is one row, as the event's time is (backlog item 932).
  let dueOpen = false;
  // The time pressed follows the list chosen until the viewer sets a time of their own.
  let timeSet = false;
  const followTime = () => {
    if (seed.time === undefined || timeSet) return;
    const keeps = session.model().lists.find((each) => each.id === listId)?.keeps.time === true;
    due = { ...due, timeOn: keeps, time: seed.time };
  };
  let phase: 'edit' | 'sending' | 'unknown' = 'edit';
  let error = '';
  let touched = false;
  // Once its showing ends, a write still finishing closes nothing and remembers nothing.
  let disposed = false;
  // Once the list picker is drawn it stays, even with one list left to pick: replacing it with a
  // label under the viewer's focus would drop that focus out of the open dialog.
  let picker = false;
  const watch = () => update();
  session.watchers.add(watch);
  session.filterWatchers.add(watch);

  // The lists the filter shows (backlog item 670), and the one chosen, which a filter changed by
  // another card or tab while the form is open leaves chosen rather than moving the to-do unasked.
  const lists = () => {
    // By id: a list the people filter took rows of is a copy (backlog item 823).
    const shown = new Set(session.shown().lists.map((list) => list.id));
    return session
      .model()
      .lists.filter(
        (list) =>
          list.can.add &&
          (list.id === listId || shown.has(list.id)) &&
          (!asks || seed.choices!.includes(list.id)),
      );
  };
  // A list that requires a time starts it as Time does (`withRequiredTime`), as the form opens on
  // one and as one is picked, with the fields open to show a time nobody chose, as in the details.
  const requireTime = () => {
    const list = session.model().lists.find((each) => each.id === listId);
    if (!list) return;
    const started = withRequiredTime(due, list, session.clock().now);
    if (started !== due) dueOpen = true;
    due = started;
  };
  followTime();
  requireTime();

  /** Whom it is given to as it goes, by whom the viewer sees then. */
  const givenTo = () => assigneesSent(session.model().notesLine?.roster, assignees);

  // The notes it is added with. A line typed into new notes stays notes; the assignee and priority
  // picked go in the notes line, on a list that takes them (backlog item 817, DESIGN A3).
  const notesFor = (list: ListModel) =>
    notesToSend(
      null,
      {
        body: list.keeps.notes && notes.trim() ? notes.trim() : null,
        ...(list.assigns && { assignees: givenTo() }),
        ...(list.prioritizes && priority !== undefined && { priority }),
      },
      list.keeps.notes,
    );

  // Grid's preview (backlog item 930): the to-do as it will read once added, for Grid to draw as
  // one of its list's own (`Session.previewed`), as the event's half shows its block there.
  let previews = false;
  let sent: AddOperation | undefined;
  /** The uids its list held as it was sent, and how many of its title there had none. */
  let before: { readonly uids: ReadonlySet<string | null>; readonly unnamed: number } | undefined;
  const titled = (list: ListModel, text: string) =>
    list.rows.filter(({ item }) => folded(item.summary) === folded(text)).map(({ item }) => item);
  const unnamed = (items: readonly TodoItem[]) => items.filter((item) => !item.uid).length;
  /** Whether a to-do of the title sent stands in its list that was not there as it was sent. */
  const landed = (list: ListModel): boolean => {
    if (!sent || !before) return false;
    const { uids, unnamed: were } = before;
    const items = titled(list, sent.title);
    return items.some((item) => item.uid && !uids.has(item.uid)) || unnamed(items) > were;
  };
  /** The last whole time, which stands in while the time field is typed in. */
  let wholeTime = due.time;
  const previewed = (): RowModel | undefined => {
    // Its list shows the real one from the moment an item is known as this add's, or a new one of
    // its title stands there: an item without a uid, or two of a title at once, is never given to
    // an add (`TodoOps`). Closed, it waits for that only where Home Assistant took the add.
    if (!previews || sent?.uid !== undefined) return undefined;
    if (disposed && sent?.outcome !== 'acknowledged') return undefined;
    const model = session.model();
    const list = model.lists.find((each) => each.id === listId);
    if (list && landed(list)) return undefined;
    const value = list && dueFrom(due.time ? due : { ...due, time: wholeTime }, list);
    if (!list || !value || value.kind === 'none') return undefined;
    const description = notesFor(list);
    return {
      key: `add\n${list.id}`,
      listId: list.id,
      item: {
        listId: list.id,
        uid: null,
        identity: false,
        // After every other of its list, where Home Assistant puts a new one.
        providerIndex: Infinity,
        summary: title.trim() || session.strings().newTodo,
        description,
        state: 'open',
        noStatus: false,
        due: value,
        seq: 0,
      },
      done: false,
      due: dueState(value, true, model.now),
      checkable: false,
      meta: metaOf(description),
      adding: true,
    };
  };
  let painted = '';
  /** Has the card draw its Grid again where what it draws of the to-do changed: never its notes. */
  const repaint = () => {
    if (due.time) wholeTime = due.time;
    if (session.adding !== previewed) return;
    const row = previewed();
    const next = row
      ? JSON.stringify([
          row.listId,
          row.item.summary,
          row.item.due,
          row.meta?.assignees,
          row.meta?.priority,
        ])
      : '';
    if (disposed && !row) session.adding = undefined;
    if (next === painted) return;
    painted = next;
    session.host.requestUpdate();
  };

  const submit = (closeIt: () => void) => {
    // Once sent, never again from this form: an uncertain add may have landed (spec §3.5).
    if (phase !== 'edit') return;
    session.seeNow();
    const list = lists().find((each) => each.id === listId);
    const ops = session.consumer.ops;
    if (!list || !ops || !title.trim()) return;
    const value = dueFrom(due, list);
    if (value === null) {
      touched = true;
      update();
      return;
    }
    let fields = addData(value, notesFor(list));
    before = {
      uids: new Set(list.rows.map(({ item }) => item.uid)),
      unnamed: unnamed(titled(list, title)),
    };
    phase = 'sending';
    error = '';
    update();
    const later = laterOutcome(session, title.trim());
    const follow = (add: AddOperation) => {
      sent = add;
      repaint();
      const result = writeSettlement(add.outcome, !disposed && phase === 'sending', true);
      if (result === 'pending') return;
      // Closed, on Home Assistant's result or by the viewer: a later refusal or an add nothing
      // attributed is said in the card. It still closes nothing and remembers nothing.
      if (result === 'late') {
        later.tell(add.outcome, add.reason);
        return;
      }
      if (result === 'saved') {
        phase = 'edit';
        added?.(add);
        closeIt();
        return;
      }
      // The add form already showed the outcome; don't repeat it in the card.
      later.shown();
      if (result === 'uncertain') phase = 'unknown';
      else {
        phase = 'edit';
        sent = undefined;
        error = fill(session.strings().saveFailed, {
          reason: reasonText(add.reason, session.strings()),
        });
      }
      update();
    };
    follow(
      ops.add({
        listId: list.id,
        title: title.trim(),
        ...fields,
        compose: () => {
          session.seeNow();
          return (fields = addData(value, notesFor(list)));
        },
        gate: limitedGate(
          session.host.hass(),
          list.id,
          () => fields.data.description,
          session.gate(list.id),
        ),
        onChange: follow,
      }),
    );
  };

  return {
    attach(root, redraw, picker) {
      update = () => {
        redraw();
        repaint();
      };
      openDate = picker;
      drawnIn = root;
      session.attach(root);
      notesCell.follow(root);
    },
    preview(shown) {
      previews = shown;
      if (shown) session.adding = previewed;
      repaint();
    },
    get label() {
      return session.strings().addTodo;
    },
    get color() {
      return session.model().lists.find((each) => each.id === listId)?.color;
    },
    get busy() {
      return phase === 'sending';
    },
    carry: {
      // The due day where it is on and was set here or pressed, never the toolbar's today seed.
      read: () => ({ title, notes, ...(due.on && dueSet && { date: due.date }) }),
      write(next) {
        title = next.title;
        notes = next.notes;
        // A day chosen in the event's form dates the to-do, even one that started undated.
        if (next.date) {
          due = { ...due, on: true, date: next.date };
          dueSet = true;
          requireTime();
        }
        update();
      },
    },
    dispose() {
      disposed = true;
      session.watchers.delete(watch);
      session.filterWatchers.delete(watch);
      notesCell.follow(undefined);
      update = () => {};
      repaint();
      openDate = undefined;
      held.input = undefined;
      held.step = undefined;
    },
    render(closeIt) {
      const { html, nothing } = session.kit.lit;
      const strings = session.strings();
      const choices = lists();
      // The list chosen stays chosen while it cannot take a to-do, and says so; Add waits until it
      // can again or another is picked, never moving the to-do elsewhere unasked (spec §10.2).
      const list = session.model().lists.find((each) => each.id === listId);
      const addable = choices.some((each) => each.id === listId);
      picker ||= choices.length > 1 || !addable;
      if (!list && !choices.length) return html`<div class="cell">${strings.readOnly}</div>`;
      // Until "Which list?" is answered, the fields are those of the first list offered.
      const form = list ?? choices[0];
      const busy = phase === 'sending';
      const editing = phase === 'edit';
      const kept: string[] = [];
      if (list && notes.trim() && !list.keeps.notes)
        kept.push(fill(strings.descriptionNotKept, { list: list.name }));
      if (list && (givenTo().length > 0 || priority !== undefined) && !list.keeps.notes)
        kept.push(fill(strings.lineNotKept, { list: list.name }));
      if (list && due.on && dueSet && !list.keeps.date)
        kept.push(fill(strings.dateNotKept, { list: list.name }));
      else if (list && due.on && due.timeOn && list.keeps.date && !list.keeps.time) {
        kept.push(fill(strings.timeNotKept, { list: list.name }));
      }
      const ready = editing && addable && !!list && !!title.trim() && dueFrom(due, list) !== null;
      const formDue = form?.keeps.date ? dueFrom(due, form) : undefined;
      queueMicrotask(() => growAll(drawnIn));
      return html`
        <h2 id="popover-title" class="visually-hidden" tabindex="-1">${strings.addTodo}</h2>
        <button class="btn reveal" data-guard-press @click=${() => closeIt()}>
          ${session.ha('ui.common.close', 'Close')}
        </button>
        <div class="group todo-pop-head">
          <span class="bar"></span>
          <div class="stack">
            <div class="cell todo-joined">
              <textarea
                class="cell title todo-grow"
                dir=${title ? 'auto' : nothing}
                rows="1"
                autofocus
                .value=${title}
                ?disabled=${!editing}
                placeholder=${strings.addTodo}
                aria-label=${strings.addTodo}
                @input=${(ev: Event) => {
                  title = oneLine(ev.target as HTMLTextAreaElement);
                  update();
                }}
                @keydown=${(ev: KeyboardEvent) => {
                  if (ev.key === 'Enter' && !isComposing(ev)) {
                    ev.preventDefault();
                    submit(closeIt);
                  }
                }}
              ></textarea>
              ${form?.keeps.notes ? html`<div class="todo-joined-rule"></div>` : nothing}
              ${
                form?.keeps.notes
                  ? notesCell.draw(
                      notes,
                      (value) => {
                        notes = value;
                      },
                      { stored: '', typed: true, field: true, locked: !editing },
                    )
                  : nothing
              }
            </div>
          </div>
        </div>
        ${
          form && formDue && formDue.kind !== 'none' && !dueOpen
            ? dueRow(session, formDue, dueState(formDue, true, session.clock().now), () => {
                dueOpen = true;
                updateFocusing('.todo-due.open input');
              })
            : form?.keeps.date
              ? dueEditor(
                  { session, update, held, openDate },
                  form,
                  due,
                  (change) => {
                    dueOpen = true;
                    const next = change(due);
                    timeSet ||= next.timeOn !== due.timeOn || next.time !== due.time;
                    due = next;
                    dueSet = true;
                    update();
                  },
                  () => {
                    touched = true;
                    update();
                  },
                  touched,
                  due.on
                    ? () => {
                        dueOpen = false;
                        updateFocusing('button.todo-due-summary');
                      }
                    : undefined,
                )
              : nothing
        }
        ${
          asks
            ? whichList(session, choices, listId, !editing, (id) => {
                listId = id;
                followTime();
                requireTime();
                updateFocusing(`.todo-which-choice[data-list="${CSS.escape(id)}"]`);
              })
            : picker
              ? session.kit.menu.choice({
                  id: 'todo-add-list-menu',
                  name: strings.list,
                  align: 'end',
                  options: (addable
                    ? choices
                    : [
                        {
                          id: listId ?? '',
                          name: `${list?.name ?? listId} · ${strings.unavailable}`,
                          disabled: true,
                        },
                        ...choices,
                      ]
                  ).map((each) => listOption(session, each, each.id === listId)),
                  pick: (chosen) => {
                    // A list the filter hid since the menu was drawn is not taken; the one chosen
                    // before stays (backlog item 670).
                    if (!lists().some((each) => each.id === chosen)) return;
                    listId = chosen;
                    followTime();
                    requireTime();
                    update();
                  },
                  trigger: {
                    className: 'cell calendar popup field',
                    label: `${strings.list}, ${addable ? list?.name : `${list?.name ?? listId} · ${strings.unavailable}`}`,
                    disabled: !editing,
                    ...(kept.length && { describedBy: 'todo-kept' }),
                    content: html`${fieldIcon(session.kit.lit, ICON_LIST)}<span class="field-label"
                        >${strings.list}</span
                      ><span class="field-value"
                        >${listDot(session, list, 'transparent')}<span dir="auto"
                          >${addable ? list?.name : `${list?.name ?? listId} · ${strings.unavailable}`}</span
                        ></span
                      >${fieldEnd(session.kit.lit, ICON_UPDOWN)}`,
                  },
                })
              : html`<div class="cell calendar field">
                  ${fieldIcon(session.kit.lit, ICON_LIST)}<span class="field-label"
                    >${strings.list}</span
                  ><span class="field-value"
                    >${listDot(session, list)}<span dir="auto">${list?.name}</span></span
                  >
                </div>`
        }
        ${kept.length ? html`<div class="sub" id="todo-kept">${kept.join(' ')}</div>` : nothing}
        ${
          list && (list.assigns || list.prioritizes)
            ? pickers(session, {
                held: { assignees: [] },
                assignees,
                ...(priority !== undefined && { priority }),
                editable: editing,
                offersAssignees: !!list.assigns && !!session.model().notesLine?.offersAssignees,
                offersPriority: !!list.prioritizes,
                set: (next) => {
                  if (next.assignees) assignees = next.assignees;
                  if (next.priority !== undefined) priority = next.priority ?? undefined;
                  update();
                },
              })
            : nothing
        }
        ${error ? html`<div class="error" role="alert">${error}</div>` : nothing}
        ${
          phase === 'unknown'
            ? html`<div class="foot">
                <span class="sub">${strings.notConfirmed}</span>
                <button class="btn end words finish" @click=${() => closeIt()}>
                  ${session.ha('ui.common.close', 'Close')}
                </button>
              </div>`
            : // Cancel and Add wait for a title, as the event's form waits for a change.
              busy || title.trim()
              ? html`<div class="foot">
                  ${busy ? html`<span class="spinner" role="progressbar"></span>` : nothing}
                  <button class="btn end words cancel" data-guard-press @click=${() => closeIt()}>
                    ${session.ha('ui.common.cancel', 'Cancel')}
                  </button>
                  <button
                    class="btn primary"
                    data-guard-press
                    ?disabled=${!ready}
                    @click=${() => submit(closeIt)}
                  >
                    ${session.ha('ui.common.add', 'Add')}
                  </button>
                </div>`
              : nothing
        }
      `;
    },
  };
}

/** A to-do's notes in a popover: read as text whose web addresses are links, edited in their field. */
interface NotesCell {
  /** Follows the presses in the popover's root from now on, or, without one, no longer. */
  follow(root: ShadowRoot | undefined): void;
  /** Has the notes read, not edited, from the next draw on. */
  close(): void;
  /**
   * The notes as they stand: their field while they are edited or have nothing to read, else their
   * text. The field stays under it, so that Undo still takes back what was typed there.
   *
   * @param text - The notes
   * @param change - Takes what is typed
   * @param how - How they are drawn
   * @returns The cell
   */
  draw(text: string, change: (value: string) => void, how: NotesDrawn): TemplateResult;
}

/** How a to-do's notes are drawn in a popover. */
interface NotesDrawn {
  /** The notes as stored, whose line breaks stay as they are. */
  readonly stored: string;
  /** Whether they were typed here, so they are read as written: no markup, no character reference. */
  readonly typed: boolean;
  /** Whether they stay their field unless they hold a web address. */
  readonly field?: boolean;
  /** Whether they can't be edited now. */
  readonly locked?: boolean;
}

/**
 * The notes of a to-do's details and of its add form.
 *
 * @param session - The host's session
 * @param drawnIn - The popover's root, once attached
 * @param updateThen - Draws the popover again, then does something with what was drawn
 * @returns Their cell
 */
function notesIn(
  session: Session,
  drawnIn: () => ShadowRoot | undefined,
  updateThen: (then: (root: ShadowRoot) => void) => void,
): NotesCell {
  /** Whether they are edited, in their field; else they are read, as text with its links. */
  let open = false;
  /** Whether a press in the popover is under way, and whether they were left during it. */
  let pressing = false;
  let left = false;
  let followed: ShadowRoot | undefined;
  /** Draws them as text again, scrolled to where their field was. */
  const read = () => {
    left = false;
    open = false;
    const top = drawnIn()?.querySelector('textarea.notes')?.scrollTop ?? 0;
    updateThen((root) => {
      const text = root.querySelector('.todo-notes-read');
      if (text) text.scrollTop = top;
    });
  };
  /**
   * Follows a press in the popover until its click, its pointer-cancel or the next key. Notes left
   * during one stay a field until it ends, as an event's do: the field and the text can differ in
   * height, and a press on Save would end beside a button that moved under it.
   */
  const followPress = (ev: Event) => {
    pressing = ev.type === 'pointerdown';
    if (!pressing && left) read();
  };
  /** Their field has the focus: they are edited until it leaves. */
  const enter = () => {
    left = false;
    if (open) return;
    open = true;
    updateThen(() => {});
  };
  /** Their field lost the focus: they are read again, once any press under way has ended. */
  const leave = (ev: Event) => {
    // The window lost it, not the field, which has it back with the window.
    if (drawnIn()?.activeElement === ev.target) return;
    if (pressing) left = true;
    else read();
  };
  /**
   * A press beside a link in them, or the button the keyboard reaches: edits them, with the caret
   * where the press fell, as a row edited in place takes it, and the text where it was.
   *
   * @param ev - The click
   * @param stored - The notes as their field will hold them
   */
  const edit = (ev: MouseEvent, stored: string) => {
    const pressed = ev.target as Element;
    if (pressed.closest('a')) return;
    const cell = ev.currentTarget as HTMLElement;
    const lines = cell.querySelector('.lines');
    const text = oneBreakEach(stored);
    const at =
      ev.detail > 0 && !pressed.closest('button') && lines
        ? caretOffset(lines, ev.clientX, ev.clientY, session.kit.titleDirection)
        : undefined;
    // Markup shows as its words alone, so a place in them is none in the notes as written.
    const caret = at === undefined ? at : placeInField(lines!.textContent!, at, text);
    const was = { top: cell.scrollTop, pressed: ev.clientY - cell.getBoundingClientRect().top };
    open = true;
    updateThen((root) => {
      const field = root.querySelector<HTMLTextAreaElement>('textarea.notes');
      if (!field) return;
      grow(field);
      editAt(
        field,
        caret ?? text.length,
        () => field.focus(),
        caret === undefined ? undefined : was,
      );
    });
  };
  return {
    follow(root) {
      followed?.removeEventListener('pointerdown', followPress, true);
      for (const type of PRESS_ENDS) window.removeEventListener(type, followPress, true);
      followed = root;
      if (!root) return;
      root.addEventListener('pointerdown', followPress, true);
      for (const type of PRESS_ENDS) window.addEventListener(type, followPress, true);
    },
    close() {
      open = false;
    },
    draw(text, change, { stored, typed, field = false, locked = false }) {
      const { html, nothing } = session.kit.lit;
      const { notes: name } = session.strings();
      const says = session.ha('ui.common.edit', 'Edit');
      const pieces = typed ? session.kit.linkPlainText(text) : session.kit.linkText(text);
      const reading =
        !open && pieces.some((piece) => (field ? piece.href : piece.text.trim() !== ''));
      return html`${
          reading
            ? html`<div
                class="cell notes todo-notes-read"
                dir="auto"
                ${session.kit.fade.edges({ axis: 'y', name })}
                @click=${(ev: MouseEvent) => {
                  if (!locked) edit(ev, text);
                }}
              >
                <button
                  class="btn reveal"
                  dir="auto"
                  ?disabled=${locked}
                  aria-label=${`${says}: ${name}`}
                >
                  ${says}
                </button>
                <span class="lines"
                  >${typed ? linksAsTyped(session, text) : linksAsWritten(session, text)}</span
                >
              </div>`
            : nothing
        }<textarea
          class=${reading ? 'cell notes todo-grow under' : 'cell notes todo-grow'}
          dir=${text ? 'auto' : nothing}
          tabindex=${reading ? '-1' : nothing}
          aria-hidden=${reading ? 'true' : nothing}
          .value=${oneBreakEach(text)}
          ?disabled=${locked}
          placeholder=${name}
          aria-label=${name}
          @focus=${enter}
          @blur=${leave}
          @input=${(ev: Event) => {
            const box = ev.target as HTMLTextAreaElement;
            change(keepLineBreaks(stored, text, box.value));
            grow(box);
            updateThen(() => {});
          }}
        ></textarea>`;
    },
  };
}

/**
 * A note's text and links, through the card's guarded link path.
 *
 * @param session - The host's session
 * @param text - The notes
 * @returns Their pieces
 */
function links(session: Session, text: string): TemplateResult {
  return drawPieces(session, session.kit.linkText(text));
}

/**
 * Pieces of text and links.
 *
 * @param session - The host's session
 * @param pieces - The pieces
 * @returns Them, each web address a link
 */
function drawPieces(
  session: Session,
  pieces: ReadonlyArray<{ readonly text: string; readonly href?: string }>,
): TemplateResult {
  const { html } = session.kit.lit;
  return html`${pieces.map((piece) =>
    piece.href
      ? html`<a href=${piece.href} target="_blank" rel="noopener noreferrer">${piece.text}</a>`
      : html`${piece.text}`,
  )}`;
}

/**
 * Whether notes read otherwise than they are written: markup in them is taken out, and their
 * character references are read. Such notes are read so while they are edited, too.
 *
 * @param session - The host's session
 * @param text - The notes as stored
 * @returns Whether they do
 */
function holdsMarkup(session: Session, text: string): boolean {
  const read = session.kit
    .linkText(text)
    .map((piece) => piece.text)
    .join('');
  return read.replace(/\s/g, '') !== text.replace(/\s/g, '');
}

/**
 * Notes typed here and their links, as their field shows them: what looks like markup or a
 * character reference is what somebody wrote, and an address opens as it will be saved.
 *
 * @param session - The host's session
 * @param text - The notes
 * @returns Their pieces
 */
function linksAsTyped(session: Session, text: string): TemplateResult {
  const { html, nothing } = session.kit.lit;
  // A line break at the very end opens a line in a field, but none in text.
  return html`${drawPieces(session, session.kit.linkPlainText(text))}${
    text.endsWith('\n') ? html`<br />` : nothing
  }`;
}

/**
 * A note's text and links with every space and line break its field shows, so the two are as tall:
 * `linkText` trims what it reads and folds blank lines. Notes with markup are read whole, since a
 * tag may run over lines.
 *
 * @param session - The host's session
 * @param text - The notes
 * @returns Their pieces
 */
function linksAsWritten(session: Session, text: string): TemplateResult {
  const { html, nothing } = session.kit.lit;
  if (text.includes('<')) return links(session, text);
  const line = (written: string) => {
    const words = written.trim();
    if (!words) return written;
    const at = written.indexOf(words);
    return html`${written.slice(0, at)}${links(session, words)}${written.slice(at + words.length)}`;
  };
  const lines = text.split(/\r\n?|\n/);
  // A line break at the very end opens a line in a field, but none in text.
  return html`${lines.map((each, i) => html`${i ? '\n' : ''}${line(each)}`)}${
    lines[lines.length - 1] === '' ? html`<br />` : nothing
  }`;
}
