/**
 * What the event popover edits, kept apart from how it draws it.
 *
 * The popover opens on one event, or on a new one, and keeps the changes as a draft: saving
 * happens once, on Save, never per keystroke, and closing it any other way throws the draft away
 * (see `event-popover.ts`). This
 * module builds the draft from what the card hands over, tells whether anything changed and
 * whether Home Assistant would accept it, and turns it into the write command's event. No DOM,
 * no Lit.
 */

import * as Writes from './calendar-writes';
import * as Times from './event-times';
import * as RRule from './rrule';
import type { DatePickerCalendar } from '../rendering/date-picker';
import type { PointerFeedback } from '../rendering/pointer-feedback';
import type { AvatarData } from '../todos/avatar';
import { addDaysKeepingTime, getLocalDateKey } from '../utils/dates';
import { cutMarker, digitsOf, splitNotes } from '../utils/event-age';
import { endsAtNextMidnight, formatTime } from '../utils/format';
import { dayTime } from '../utils/paging';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** A calendar the popover can name, and a new event can go to. */
export interface PopoverCalendar {
  id: string;
  name: string;
  /** Its accent color, resolved to a value that means something outside the card. */
  color: string;
  /**
   * For a calendar an existing event may move to, who the event would be for there, as its row
   * there would draw them ahead of its title (A43); absent where it would draw none.
   */
  people?: readonly AvatarData[];
}

/** An event as Home Assistant stores it, which the popover opens on. */
export interface StoredEvent {
  summary: string;
  dtstart: string;
  dtend: string;
  description?: string;
  location?: string;
  uid?: string;
  recurrence_id?: string;
  rrule?: string;
  status?: string;
}

/** A box in viewport coordinates. */
export interface PopoverBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the press was that opened the popover, which it opens beside. */
export interface PopoverAnchor {
  x: number;
  y: number;
  /**
   * What can be seen of the event pressed (`eventBox`), or the button pressed. A press with no
   * event under it, on a day or an empty slot, has none, and the popover opens at its point.
   */
  rect?: PopoverBox;
  /**
   * Where the pressed row's words lie, as far as they can be seen (`detailsBox`), which the popover
   * opens beside, on either side, where no side of `rect` has room for it.
   */
  words?: PopoverBox;
  /** Open below the box rather than beside it, as for a toolbar button. */
  below?: boolean;
  /** What pressed it: `mouse`, `touch` or `pen`, or nothing for the keyboard. */
  pointerType?: string;
}

/**
 * A to-do's session in the popover, from `todos.js` (spec §10, §11): it draws the panel's content
 * and keeps its own state; the popover places it, frames it and closes it.
 */
export interface TodoPopoverSession {
  /** The popover's root, how to draw it again, and how to open its nested date picker. */
  attach?(
    root: ShadowRoot,
    update: () => void,
    openDate: import('../rendering/date-field').OpenDateField,
  ): void;
  /**
   * The panel's content.
   *
   * @param close - Closes the popover, as Cancel does
   * @param detailsExit - The shell's exit button, drawn directly after the Details heading
   */
  render(
    close: () => void,
    detailsExit?: import('lit').TemplateResult,
  ): import('lit').TemplateResult;
  /** Ends the session: on close, on detach, or when another takes its place. */
  dispose(): void;
  /** The dialog's accessible name, "To-do: Water the plants". */
  readonly label?: string;
  /** Its list's color, which the panel's accents take. */
  readonly color?: string;
  /** Whether a write is under way, which leaves Escape and Back to close it all the same. */
  readonly busy?: boolean;
  /**
   * What an add form shares with the event form across the Event | To-do switch: the title, the
   * notes and the date (spec §10.2). Only the add form has it.
   */
  readonly carry?: {
    read(): AddCarry;
    write(carry: AddCarry): void;
  };
  /**
   * Shows the to-do being added on the card's Grid at its due, following the form, or takes it off
   * (backlog item 930): an event's block stands for the form's event half, and this for the other.
   * Added, it stays until its list shows the real one. Only the add form has it.
   *
   * @param shown - Whether Grid shows it
   */
  preview?(shown: boolean): void;
}

/** The fields the Event | To-do switch carries from one mode to the other (spec §10.2). */
export interface AddCarry {
  readonly title: string;
  readonly notes: string;
  /** The day, `YYYY-MM-DD`: the event's start day, or the to-do's due day while it has one. */
  readonly date?: string;
}

/** The add form's two modes (spec §10.1). */
export type AddMode = 'event' | 'todo';

/**
 * The add form shared between an event and a to-do (spec §10.1), from `todos.js`: the to-do half,
 * kept for the whole showing, the mode it opens in and the Event | To-do switch over both halves.
 */
export interface SharedAdd {
  readonly mode: AddMode;
  readonly todo: TodoPopoverSession;
  /**
   * The switch, where the card can add both kinds; absent, the to-do form stands alone.
   *
   * @param mode - The mode shown
   * @param choose - Shows a mode
   * @param busy - Whether an add is under way, which holds the mode
   */
  renderSwitch?(
    mode: AddMode,
    choose: (mode: AddMode) => void,
    busy: boolean,
  ): import('lit').TemplateResult;
  /** An Add in a mode succeeded, which remembers the mode where the form opened in the stored one. */
  added(mode: AddMode): void;
}

/** What the card hands the popover, through Home Assistant's `show-dialog`. */
export interface PopoverParams {
  /** The card that opens it (`utils/open-dialogs.ts`). */
  opener?: Element;
  /** An existing event, or a new one. */
  mode: 'event' | 'new';
  /** Reads the card's calendar conventions when an event date field opens its picker. */
  datePickerCalendar?: () => DatePickerCalendar;
  /**
   * A to-do's session, from `todos.js`, which the popover draws in place of an event's and
   * disposes when it closes (spec §11).
   */
  todo?: TodoPopoverSession;
  /** This to-do's Details returns to the Day Panel rather than to the card. */
  todoAboveDay?: boolean;
  /**
   * A new event's form shared with a to-do's, for a card that can add both (spec §10.1): the
   * popover draws the switch and the half it shows in one dialog, and disposes the to-do half
   * when it closes.
   */
  shared?: SharedAdd;
  /** The event's calendar, or for a new event the one preselected. */
  calendarId: string;
  /** The event as stored, for an existing one. */
  entry?: StoredEvent;
  /**
   * The title, location and description as the card shows them, its text replacements applied.
   * Shown while a field is not being edited; editing shows and saves what is stored.
   */
  display?: { title: string; location: string; description: string };
  /**
   * The year the card would count the event from in a calendar, with a title and notes as they would
   * be stored, or null. Left out, the notes' own marker says.
   */
  countsFrom?: (calendarId: string, title: string, notes: string) => number | null;
  /**
   * Set for a private entry's event (`EntityConfig.private`): which fields `display` shows as
   * Private, after a lock. Such an event is drawn as text, with no map and nothing to change.
   */
  private?: { title: boolean; location: boolean; description: boolean };
  /** Whether the event may be changed here, and deleted. */
  canEdit: boolean;
  canDelete: boolean;
  /** The event's color. */
  color?: string;
  /**
   * The calendars to name. For an event, its own first, then any it may be moved to; for a new
   * event, every one it may go to.
   */
  calendars: PopoverCalendar[];
  /**
   * Every calendar a `filter_duplicates` merge drew the event for, where there are two or more,
   * in the order the row names them: the popover names them all, as the row's labels do, rather
   * than only the calendar whose copy was kept. Such an event is never changed here
   * (`detailPermissions`).
   */
  merged?: PopoverCalendar[];
  /**
   * Who the event is for, as its row draws them ahead of its title (backlog item 821, A43): its
   * calendar's profile, then every other profile a merge drew it for, which the popover draws
   * before its title as the row does, stacked where there are several. Absent where the row
   * draws no avatar. Moved to another calendar, the popover draws that calendar's
   * (`PopoverCalendar.people`).
   */
  people?: readonly AvatarData[];
  /**
   * The details of one calendar's own copy of a merged duplicate (backlog item 861), ready to
   * open in this popover: a press on a calendar `merged` names opens them, to change or delete
   * that copy as its calendar allows. Undefined for a calendar whose copy the card no longer has.
   */
  copy?: (calendarId: string) => PopoverParams | undefined;
  /**
   * Set where `display` lists several places a `merge_locations` merge collected. The location is
   * drawn as text, with no map and no link to one, since a map search for the list finds none of
   * them.
   */
  severalPlaces?: boolean;
  /** Where a new event starts and ends. */
  times?: Times.EventTimes;
  /**
   * Where a drag in a grid dropped an existing repeating event. The popover opens with the event
   * moved there, its repeat moved with it. For an occurrence of a series it asks at once which
   * occurrences the move covers, and backing out of that question throws the move away; a series
   * stored with its rule shows Save and Cancel, as any change does.
   */
  moved?: Times.EventTimes;
  /** Home Assistant's language, for dates and day names. */
  language: string;
  /**
   * The card's language, for its own words (Title, Notes, Add event), so the event half reads as
   * the to-do half does; Home Assistant's `language` where unset.
   */
  cardLanguage?: string;
  /** Whether times read on a 24-hour clock, as the card's rows read them. */
  hour24: boolean;
  /** Whether hours have two digits, as in the card's rows (`time_two_digit_hours`). */
  twoDigitHours?: boolean;
  /** How many minutes a step of the time fields moves (`minute_step`); unset, its default. */
  minuteStep?: number;
  /** Whether the popover is drawn dark. */
  dark: boolean;
  /** Which answers to the pointer it draws, the card's (`hover_highlight`, `press_animation`). */
  feedback?: PointerFeedback;
  anchor?: PopoverAnchor;
  /**
   * Called once Home Assistant has saved a change, naming the calendars written to: one, or
   * for a move both. Returns nothing: the card refetches without the popover waiting on it.
   */
  updated: (...calendarIds: string[]) => undefined;
  /** Refreshes a calendar whose Add may have succeeded without a reply. */
  unconfirmed?: (calendarId: string) => undefined;
  /**
   * Called whenever the popover's draft changes, for a card that draws the new event being
   * added while the popover is open (a grid's "New event" block). Returns nothing.
   */
  changed?: (draft: Draft) => undefined;
  /** Called as a shared add form switches between its event and its to-do, for the same card. */
  modeShown?: (mode: AddMode) => void;
  /** Called once the popover has closed, however it closed. Returns nothing. */
  closed?: () => undefined;
  /** Focuses the card, for a popover the card closes as its event goes. */
  focusCard?: () => void;
  /**
   * Called as the popover opens, where it opens above a Day Panel that takes it along as it closes
   * (backlog item 604).
   *
   * @param close - Closes the popover as Back does, throwing away what changed; a write under way
   *   finishes first
   * @returns What the popover calls once it has closed
   */
  attach?: (close: () => void) => () => void;
  /**
   * Called as the popover opens on an event, which it must not go on showing once a visibility
   * condition hides it from this viewer.
   *
   * @param close - Closes the popover, as `attach`'s does
   * @returns What the popover calls once it has closed, or undefined where the event is hidden
   *   already, which it doesn't open on
   */
  watch?: (close: () => void) => (() => void) | undefined;
}

/** The repeat rule as the popover edits it. */
export type RepeatState = ReturnType<typeof RRule.parseRRule>;

/** Everything the popover lets you change. */
export interface Draft {
  calendarId: string;
  /**
   * A new event's further calendars (backlog item 861): it is added to each of them as well as to
   * `calendarId`, in the order the calendars are offered, `calendarId` first among them.
   */
  alsoIn?: readonly string[];
  summary: string;
  location: string;
  description: string;
  times: Times.EventTimes;
  repeat: RepeatState;
  /** The rule as stored, written back unchanged while the repeat is not touched. */
  storedRule?: string;
  /** Whether the title is its calendar's, taken as it stands there (`overNow`), spaces included. */
  storedTitle?: boolean;
}

//-----------------------------------------------------------------------------
// BUILDING
//-----------------------------------------------------------------------------

/**
 * The draft a popover opens with.
 *
 * @param params - What the card handed over
 * @param now - The current time, for a new event without times of its own
 * @returns The draft, or undefined for an event whose times cannot be read
 */
export function draftFromParams(params: PopoverParams, now: Date = new Date()): Draft | undefined {
  if (params.mode === 'new') {
    const start =
      params.times?.start ??
      Zone.at(Zone.year(now), Zone.month(now), Zone.date(now), Zone.hours(now));
    const times = params.times ?? {
      allDay: false,
      start,
      end: new Date(start.getTime() + 3600000),
    };
    return {
      calendarId: params.calendarId,
      summary: '',
      location: '',
      description: '',
      times,
      repeat: { kind: 'none' },
    };
  }

  const entry = params.entry;
  if (!entry) return undefined;
  const times = Times.timesFromEntry(entry.dtstart, entry.dtend);
  if (!times) return undefined;
  return {
    calendarId: params.calendarId,
    summary: entry.summary ?? '',
    location: entry.location ?? '',
    description: entry.description ?? '',
    times,
    repeat: RRule.parseRRule(entry.rrule),
    storedRule: entry.rrule || undefined,
  };
}

/**
 * A draft moved to new times, its repeat moved with it so the series stays on the day the event
 * moved to (`rebaseRepeat`), as changing the times in the popover moves it.
 *
 * @param draft - The draft
 * @param times - Its new span
 * @returns The moved draft
 */
export function moveDraft(draft: Draft, times: Times.EventTimes): Draft {
  return { ...draft, times, repeat: rebaseRepeat(draft.repeat, draft.times.start, times.start) };
}

/** RFC 5545's weekday for each `Date.getDay()`, Sunday first. */
const WEEKDAY_OF: readonly RRule.Weekday[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/**
 * Whether two monthly choices are the same kind of choice: both a day of the month, both an
 * nth weekday, both the last weekday, or both the last day.
 */
function sameMonthlyKind(a: RRule.MonthlyMode, b: RRule.MonthlyMode): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind !== 'weekday' || b.kind !== 'weekday' || Math.sign(a.nth) === Math.sign(b.nth);
}

function sameMonthly(a: RRule.MonthlyMode, b: RRule.MonthlyMode): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * A repeat rule moved with its event's start, so the series stays on the day the event moved
 * to: a weekly rule on the start's own weekday follows it to the new weekday, as Home
 * Assistant's editor does (`_computeWeekday`), and a monthly rule keeps the same choice among
 * the new start's, the day of the month, the nth weekday or the last. A rule tied to some other
 * day, such as weekly on Monday and Friday, stays as it is, and so does a custom one.
 *
 * @param repeat - The repeat as it stands
 * @param from - The start it was chosen for
 * @param to - The new start
 * @returns The repeat for the new start
 */
export function rebaseRepeat(repeat: RepeatState, from: Date, to: Date): RepeatState {
  if (repeat.kind !== 'rule') return repeat;
  const rule = repeat.rule;
  if (rule.freq === 'weekly') {
    const before = WEEKDAY_OF[Zone.day(from)];
    const after = WEEKDAY_OF[Zone.day(to)];
    return rule.weekdays.length === 1 && rule.weekdays[0] === before && before !== after
      ? { kind: 'rule', rule: { ...rule, weekdays: [after] } }
      : repeat;
  }
  if (rule.freq === 'monthly' && rule.monthly) {
    const chosen = RRule.monthlyOptions(from).find((mode) => sameMonthly(mode, rule.monthly!));
    if (!chosen) return repeat;
    const options = RRule.monthlyOptions(to);
    const monthly = options.find((mode) => sameMonthlyKind(mode, chosen)) ?? options[0];
    return sameMonthly(monthly, rule.monthly)
      ? repeat
      : { kind: 'rule', rule: { ...rule, monthly } };
  }
  return repeat;
}

/** The zero of each script a keyboard types digits in: Arabic, Persian, Hindi, Bengali, Thai, wide. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];

/**
 * What is typed as the year an event counts from: four digits, in any script a keyboard types them.
 *
 * @param typed - What the field holds
 * @returns The digits; anything else as it was typed
 */
export const yearDigits = (typed: string): string =>
  typed.trim().replace(/[\u0660-\uff19]/g, (unit) => {
    const zero = ZEROS.find((each) => unit.charCodeAt(0) >= each && unit.charCodeAt(0) < each + 10);
    return zero === undefined ? unit : String(unit.charCodeAt(0) - zero);
  });

/** The digits of the marker notes count from, or undefined for none. */
export function yearOf(notes: string): string | undefined {
  const [marker] = splitNotes(notes).markers;
  return marker && digitsOf(marker);
}

/**
 * An event's notes with another year in the marker that counts, or with that marker taken out.
 *
 * A year replaces its four digits and nothing else. Taken out, the marker goes with its line where
 * it stood alone; a further one stays, and counts then.
 *
 * @param notes - The notes as stored, in plain text
 * @param year - Four digits, or empty for none
 * @returns The notes to store
 */
export function changeYear(notes: string, year: string): string {
  const { at } = splitNotes(notes);
  if (at === undefined) return notes;
  return year === '' ? cutMarker(notes, at) : notes.slice(0, at + 5) + year + notes.slice(at + 9);
}

/**
 * Whether two drafts differ in anything the popover would write.
 *
 * @param draft - The draft now
 * @param original - The draft the popover opened with
 * @returns Whether saving would change anything
 */
export function isDirty(draft: Draft, original: Draft): boolean {
  return (
    draft.calendarId !== original.calendarId ||
    (draft.alsoIn ?? []).join('\n') !== (original.alsoIn ?? []).join('\n') ||
    draft.summary !== original.summary ||
    draft.location !== original.location ||
    draft.description !== original.description ||
    draft.times.allDay !== original.times.allDay ||
    draft.times.start.getTime() !== original.times.start.getTime() ||
    draft.times.end.getTime() !== original.times.end.getTime() ||
    repeatKey(draft) !== repeatKey(original)
  );
}

/**
 * Whether a series can be moved to another calendar from one of its occurrences on, written
 * with this rule. It must have a rule: an occurrence changed on its own comes without its
 * series' rule, and would arrive as a single event while the series' future left. And the rule
 * must end never or on a date: one ending after a count would start counting again from the
 * occurrence moved, and the card cannot tell how many are left without the series' start.
 *
 * @param rule - The rule the move would write
 * @returns Whether the series' future may move
 */
export function seriesMovable(rule: string | undefined): boolean {
  return Boolean(rule) && !/(?:^|;)COUNT=/i.test(rule ?? '');
}

/**
 * A repeat rule as the string it would be written as, for comparing two drafts.
 *
 * @param draft - A draft
 * @returns The rule, or an empty string for none
 */
function repeatKey(draft: Draft): string {
  return writtenRule(draft) ?? '';
}

/**
 * The rule a draft writes: a custom rule as it came, a rule the popover can show rebuilt from
 * its parts, nothing for none.
 *
 * @param draft - A draft
 * @returns The RRULE string, or undefined
 */
export function writtenRule(draft: Draft): string | undefined {
  if (draft.repeat.kind === 'custom') return draft.repeat.raw;
  if (draft.repeat.kind === 'rule') {
    return RRule.buildRRule(draft.repeat.rule, {
      allDay: draft.times.allDay,
      start: draft.times.start,
    });
  }
  return undefined;
}

/**
 * Whether a write covers more than one occurrence of a repeating event.
 *
 * @param entry - The event the popover opened on; none for a new one
 * @param range - For an occurrence of a repeating event, which occurrences the change covers
 * @returns True for this and all future ones, and for a series its integration names as a whole
 */
export function changesSeries(
  entry: PopoverParams['entry'],
  range?: Writes.RecurrenceRange,
): boolean {
  if (!entry?.uid) return false;
  return entry.recurrence_id ? range === 'THISANDFUTURE' : Boolean(entry.rrule);
}

/** What an event's details can change of it, each on its own. Its times are one, with its repeat. */
export const EVENT_FIELDS = ['summary', 'times', 'location', 'description'] as const;
export type EventField = (typeof EVENT_FIELDS)[number];

/** A field of a draft as text, for comparing it between two. */
export function fieldValue(draft: Draft, field: EventField): string {
  if (field !== 'times') return draft[field];
  const { allDay, start, end } = draft.times;
  return `${allDay} ${start.getTime()} ${end.getTime()}`;
}

/**
 * A draft over the event as it stands now (backlog item 983): each field as it was changed here,
 * and as its calendar holds it now where it wasn't. A field changed in both places, to something
 * else, is kept as it was changed here and named. A repeat chosen here belongs to the day it was
 * chosen for, so it counts as a change of the times: neither is fitted to the other quietly.
 *
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @param now - The draft it would open with now
 * @returns The draft to write, and the fields changed in both places
 */
export function overNow(
  draft: Draft,
  original: Draft,
  now: Draft,
): { draft: Draft; both: EventField[] } {
  const merged = { ...draft };
  const both: EventField[] = [];
  for (const field of EVENT_FIELDS) {
    const [here, opened, there] = [draft, original, now].map((each) => fieldValue(each, field));
    if (there === opened || there === here) continue;
    if (here !== opened || (field === 'times' && repeatKey(draft) !== repeatKey(original))) {
      both.push(field);
    } else {
      Object.assign(merged, { [field]: now[field] }, field === 'summary' && { storedTitle: true });
    }
  }
  return { draft: merged, both };
}

/**
 * The days a series is read over before it is written: a day around the event, since an all-day
 * event ends on its last day here, and at the next one there.
 *
 * @param original - The draft the popover opened with
 * @returns The span to ask Home Assistant for
 */
export function seriesWindow({ times }: Draft): { start: Date; end: Date } {
  return { start: addDaysKeepingTime(times.start, -1), end: addDaysKeepingTime(times.end, 2) };
}

/** How many days one repeat takes at most, by its frequency. */
const REPEAT_DAYS: Record<string, number> = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 };

/**
 * The days a series is read over before all its future events are changed (`losesDays`): a repeat
 * back and forward, at least 13 months, and forward past the end of its rule, where a part changed
 * earlier goes on. Never more than five years either way.
 *
 * @param original - The draft the popover opened with
 * @param counted - Whether every date of a series that ends after a count is to be among them
 *   (`futureRule`)
 * @returns The span to ask Home Assistant for
 */
export function partsWindow(
  { times, storedRule = '' }: Draft,
  counted = false,
): { start: Date; end: Date } {
  const part = (name: string) =>
    new RegExp(`(?:^|;)${name}=(\\w+)`, 'i').exec(storedRule)?.[1] ?? '';
  const repeat = (REPEAT_DAYS[part('FREQ').toUpperCase()] ?? 0) * (Number(part('INTERVAL')) || 1);
  const [, year, month, day] = /^(\d{4})(\d\d)(\d\d)/.exec(part('UNTIL')) ?? [];
  const toEnd = year
    ? (Date.UTC(+year, +month - 1, +day) - times.start.getTime()) / 86400000 + repeat
    : 0;
  const all = repeat * ((counted && Number(part('COUNT'))) || 1);
  const days = (count: number) => Math.min(Math.max(403, Math.ceil(count)), 1827);
  return {
    start: addDaysKeepingTime(times.start, -days(all)),
    end: addDaysKeepingTime(times.end, days(Math.max(all, toEnd))),
  };
}

/**
 * Whether a series that ends after a count is changed so that its dates have to be counted
 * (`futureRule`): in its rule, or in when it starts.
 *
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @returns Whether it is
 */
export function recounts(draft: Draft, original: Draft): boolean {
  return (
    draft.calendarId === original.calendarId &&
    [original.storedRule, writtenRule(draft)].every((rule) => /(?:^|;)COUNT=/i.test(rule ?? '')) &&
    (draft.times.allDay !== original.times.allDay ||
      draft.times.start.getTime() !== original.times.start.getTime() ||
      repeatKey(draft) !== repeatKey(original))
  );
}

/** The events of a calendar that stand, in part at least, within a span. */
export function within<Row extends SeriesRow>(
  rows: readonly Row[],
  span: { start: Date; end: Date },
): Row[] {
  return rows.filter(({ start, end }) => {
    const times = Times.timesFromEntry(
      start?.dateTime ?? start?.date ?? '',
      end?.dateTime ?? end?.date ?? '',
    );
    if (!times) return true;
    const until = times.allDay ? addDaysKeepingTime(times.end, 1) : times.end;
    return times.start < span.end && until > span.start;
  });
}

/**
 * Whether changing this and all future events of a series would lose days of it that the change
 * doesn't cover (backlog item 984). Home Assistant keeps a series in one record, and one more for
 * each part changed from a day on and each day changed alone, all under one identifier. In two
 * places its Local Calendar then replaces all of them by the one written, up to `ical` 14.4:
 *
 * - from the first day of a record, which every other record goes with;
 * - from a day changed alone, which has no rule to go on with.
 *
 * A row without a rule tells a day changed alone only beside others that have one: some
 * integrations name no rule at all.
 *
 * @param rows - The calendar's events over `partsWindow`
 * @param event - The one among them the popover is on
 * @returns True where days would be lost
 */
export function losesDays(rows: readonly SeriesRow[], event: SeriesRow): boolean {
  const start = (row: SeriesRow) =>
    Zone.parse(row.start?.dateTime ?? row.start?.date ?? '').getTime();
  const others = rows.filter((row) => row.uid === event.uid);
  if (!event.rrule) return others.some((row) => row.rrule);
  return (
    others.some((row) => row.rrule !== event.rrule) &&
    !others.some((row) => row.rrule === event.rrule && start(row) < start(event))
  );
}

/**
 * Whether moving this and all future events of a series to another calendar would leave a day of it
 * in both (backlog item 984). The series is added there from its rule, which knows nothing of a day
 * changed alone. Home Assistant's Local Calendar keeps such a day as the others are deleted, or
 * deletes it with its change from `ical` 14.5 on.
 *
 * Told by the day it stood on in the series, not by where it was moved, and only up to the end of
 * the rule: a part changed from a later day on isn't added there, and stays whole where it is. An end
 * changed for the move counts where it is later; one written anew for another time doesn't, since its
 * day is the stored one's.
 *
 * @param rows - The calendar's events over `partsWindow`
 * @param event - The one among them the popover is on
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @returns True where a day changed alone is among those moved
 */
export function doublesDays(
  rows: readonly SeriesRow[],
  event: SeriesRow,
  draft: Draft,
  original: Draft,
): boolean {
  const day = (text: string) =>
    Date.UTC(+text.slice(0, 4), +text.slice(4, 6) - 1, +text.slice(6, 8)) / 86400000;
  // An end in UTC may be the next day where the series is.
  const end = (rule: string | null | undefined) => {
    const [, until, utc] = /(?:^|;)UNTIL=(\d{8})(?:T\d+(Z))?/i.exec(rule ?? '') ?? [];
    return until ? day(until) + (utc ? 1 : 0) : Infinity;
  };
  const ends = ({ repeat }: Draft) =>
    JSON.stringify(repeat.kind === 'rule' ? repeat.rule.end : repeat);
  const last = Math.max(
    end(event.rrule),
    ends(draft) === ends(original) ? 0 : end(writtenRule(draft)),
  );
  return rows.some(({ uid, rrule, recurrence_id: slot }) => {
    if (uid !== event.uid || rrule || !slot || slot < (event.recurrence_id ?? '')) return false;
    return !/^\d{8}(?:T|$)/.test(slot) || day(slot) <= last;
  });
}

/** What is read of a calendar's event to tell what its series holds. */
export interface SeriesRow {
  readonly uid?: string | null;
  readonly recurrence_id?: string | null;
  readonly rrule?: string | null;
  readonly start: { readonly dateTime?: string; readonly date?: string };
  readonly end?: { readonly dateTime?: string; readonly date?: string };
}

/** Why Home Assistant would refuse a draft: no title, or an end that is not after the start. */
export type DraftProblem = 'missing' | 'duration';

/**
 * The calendars a new event is added to (backlog item 861): `calendarId`, then `alsoIn`.
 *
 * @param draft - The draft
 * @returns Their entity ids, in the order they are offered
 */
export function draftCalendars(draft: Draft): string[] {
  return [draft.calendarId, ...(draft.alsoIn ?? [])];
}

/**
 * A new event's calendars with one added, or taken off where it is held already, kept in the
 * order the calendars are offered, as the Calendar menu's choice of several makes them.
 *
 * @param draft - The draft
 * @param calendarId - The calendar pressed
 * @param offered - The calendars offered, in order
 * @returns The draft's new calendars, or undefined where taking it off would leave none
 */
export function toggleCalendar(
  draft: Draft,
  calendarId: string,
  offered: readonly string[],
): Pick<Draft, 'calendarId' | 'alsoIn'> | undefined {
  const held = draftCalendars(draft);
  const next = held.includes(calendarId)
    ? held.filter((id) => id !== calendarId)
    : [...held, calendarId];
  if (!next.length) return undefined;
  const at = (id: string) => {
    const index = offered.indexOf(id);
    return index < 0 ? offered.length : index;
  };
  next.sort((a, b) => at(a) - at(b));
  return { calendarId: next[0], alsoIn: next.slice(1) };
}

/**
 * Whether Home Assistant would accept a draft, and if not why.
 *
 * @param draft - The draft
 * @returns The problem, or undefined when there is none
 */
export function draftProblem(draft: Draft): DraftProblem | undefined {
  if (!draft.summary.trim() || !draft.calendarId) return 'missing';
  if (!Times.validTimes(draft.times)) return 'duration';
  return undefined;
}

/**
 * The event the write command sends for a draft.
 *
 * A change to one occurrence of a repeating event cannot change how it repeats, so its rule is
 * left out, as Home Assistant's own editor leaves it out. An unchanged rule is sent as it was
 * stored, so a rule the popover could not have written itself survives an edit of the title.
 *
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @param range - For an occurrence of a repeating event, which occurrences the change covers
 * @returns The event to write
 */
export function eventWrite(
  draft: Draft,
  original: Draft | undefined,
  range?: Writes.RecurrenceRange,
): Writes.EventWrite {
  const times = Times.writeTimes(draft.times);
  const rule =
    original && repeatKey(draft) === repeatKey(original) ? original.storedRule : writtenRule(draft);
  return {
    summary: draft.storedTitle ? draft.summary : draft.summary.trim(),
    dtstart: times.dtstart,
    dtend: times.dtend,
    description: draft.description,
    location: draft.location,
    ...(rule && range !== '' ? { rrule: rule } : {}),
  };
}

//-----------------------------------------------------------------------------
// WORDS
//-----------------------------------------------------------------------------

/** What the popover's time range is written with: the card's own language, clock and separator. */
export interface SpanClock {
  readonly language: string;
  readonly hour24: boolean;
  readonly twoDigitHours: boolean;
  readonly now: Date;
  /** What joins a day and a time, the card's own string. */
  readonly separator: string;
}

/**
 * The popover's time range in the parts it wraps between, whole ones as long as each fits a line:
 * the day and its time range for an event within one day, and either end for one over several. Its
 * days and times read as a to-do's due does (`dayTime`, backlog item 932).
 *
 * @param times - The span
 * @param clock - What to write it with
 * @returns The first part and, where there are two, the space between them and the second; joined,
 *   they are the range
 */
export function spanParts(
  times: Times.EventTimes,
  clock: SpanClock,
): [first: string, gap?: string, last?: string] {
  const { language, now, separator } = clock;
  const time = (at: Date) => formatTime(at, clock.hour24, clock.twoDigitHours, language);
  const day = (at: Date) => dayTime(at, times.allDay ? '' : time(at), language, now, separator);

  if (times.allDay) {
    return getLocalDateKey(times.start) === getLocalDateKey(times.end)
      ? [day(times.start)]
      : [`${day(times.start)} –`, ' ', day(times.end)];
  }
  // An end at the midnight after the start is the end of the day before, as a reader counts
  // days; one at 0:00:30, or at a 0:00 the clocks repeat, is not.
  const lastDay = endsAtNextMidnight(times.start, times.end)
    ? addDaysKeepingTime(times.end, -1)
    : times.end;
  if (getLocalDateKey(times.start) === getLocalDateKey(lastDay)) {
    const joint = separator.trimEnd();
    return [
      `${dayTime(times.start, '', language, now, separator)}${joint}`,
      separator.slice(joint.length),
      `${time(times.start)} – ${time(times.end)}`,
    ];
  }
  return [`${day(times.start)} –`, ' ', day(times.end)];
}
