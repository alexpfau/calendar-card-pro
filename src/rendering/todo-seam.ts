/**
 * Where the layouts hand a day holding to-dos to `todos.js` (spec §4.1). The card composes its
 * days with the runtime's `composeTodoDays`, which only ever adds a `todos` member and days that
 * hold nothing else, and each renderer hands such a day to the leaves at a binding it already
 * has: the leaves draw the day's rows with the layout's own event rows among them, in the day's
 * order. A day without to-dos, or any day before `todos.js` arrives, takes the renderer's own
 * path, untouched.
 */

import type { TemplateResult } from 'lit';

import type { CalendarEventData, DayRun } from '../config/types';
import type { LabelType } from '../utils/helpers';
import type { MonthWeekLayout } from '../utils/month-layout';

/**
 * Where an event row starts or ends a run of events touching it, at a row that is not a day's
 * first or last: a to-do's row or "+N more" beside it ends the run, as a day's edge does.
 */
export interface EventRun {
  /** The row before it is no event's. */
  readonly start: boolean;
  /** The row after it is no event's. */
  readonly end: boolean;
}

/** What a layout hands the leaves to draw a day's rows, its events among them. */
export interface TodoRows {
  /** The events the day draws, whose times place its to-dos among them. */
  readonly events: ReadonlyArray<CalendarEventData>;
  /** Whether the layout drawing these rows shows calendar and list labels. */
  readonly showLabels: boolean;
  /**
   * Whether it keeps its titles to one line and scrolls the long ones (`scroll_long_titles`), by the
   * configuration the event rows are drawn with: a Month that gives way to its Day List draws both
   * by the Day List's.
   */
  readonly scrolls: boolean;
  /**
   * What a list's to-do here writes on its element at its scale (`ListModel.scale`), as an event of
   * the linked calendar drawn here writes (`TextScale.scalerFor` over this layout's configuration):
   * nothing at 1 (backlog item 680).
   */
  readonly scaled: (scale: number) => Readonly<Record<string, string>>;
  /**
   * An event's row, by its index among the day's events, at its place among `rows` rows, and where
   * it starts or ends a run of events inside the day (List and Columns).
   */
  event(index: number, at: number, rows: number, run?: EventRun): TemplateResult;
  /** The date cell a list's first row holds, spanning the rows. */
  date?(rows: number): TemplateResult;
  /** Whether a gap row sets each row apart from the one before. */
  readonly gap?: boolean;
  /** The run of the day's rows drawn here, where List's columns divide it; absent for all. */
  readonly part?: DayRun;
  /** How many to-do rows a fitted Day List draws; the rest are its "+N more"'s. */
  readonly todos?: number;
  /** Events first, then to-dos: the order a Day List's fit measures them in. */
  readonly staged?: boolean;
  /**
   * Whether these are the Day Panel's rows, which leave the panel open on a press and announce in
   * its own region; a Day List's are the card's.
   */
  readonly panel?: boolean;
  /**
   * How the Day Panel's and the Day List's events write their time, which their timed to-dos
   * follow as a List day's do (`TodoCalendar.time`): beside the title, by the configuration those
   * rows are drawn with (`MonthDay.monthRowsConfig`). Absent in List and Columns, whose days read
   * the layout's own.
   */
  readonly time?: {
    readonly show: boolean;
    readonly beside: boolean;
    readonly twoDigitHours: boolean;
  };
  /**
   * On a day drawn in lanes, the lane these rows are, by its key: its list's to-dos among its events
   * (spec §5). A to-do of a list in no drawn lane is drawn nowhere. Absent for a day without lanes.
   */
  readonly lane?: string;
  /** The lanes drawn, by key, in order, beside `lane`. */
  readonly lanes?: ReadonlyArray<string>;
  /**
   * The label a lane's header shows alone, and how, which a list's label leaves out in that lane's
   * rows as an event's does (`Presentation.withoutLaneLabel`); absent where it shows none or several.
   */
  readonly laneLabel?: { readonly value: string; readonly type: LabelType };
}

/** What Agenda's Summary hands the leaves to draw a day's snippets, its events among them. */
export interface TodoSnippets {
  /** The events the day draws, whose times place its to-dos among them. */
  readonly events: ReadonlyArray<CalendarEventData>;
  /** Whether the Summary shows calendar and list labels. */
  readonly showLabels: boolean;
  /** What a list's to-do here writes on its element at its scale, as in {@link TodoRows}. */
  readonly scaled: (scale: number) => Readonly<Record<string, string>>;
  /** An event's snippet, by its index among the day's events. */
  event(index: number): TemplateResult;
}

/** What a wide month's week tells the leaves about a day holding to-dos. */
export interface TodoMonthDay {
  readonly column: number;
  readonly date: Date;
  /** The line tracks under a date. */
  readonly capacity: number;
  readonly layout: MonthWeekLayout;
  /**
   * Whether the grid is a short one, whose busy days end their last line's item with "+N" rather
   * than keep a line for "+N more" (`MonthLayout.isShortGrid`).
   */
  readonly short: boolean;
  /** The timed track yielded to the first open timed to-do, where the week promoted one. */
  readonly promotedTrack?: number;
  /** Whether wide Month shows calendar and list labels. */
  readonly showLabels: boolean;
  /** The number the week's row is marked with in its first cell's corner, or null for none. */
  readonly weekNumber: number | null;
  /** The text the day's date draws beside its number, a 1st's month name; empty for none. */
  readonly monthText: string;
  /** Opens the day's panel from a "+N more" beside a button. */
  readonly more?: (date: Date, button: HTMLElement) => void;
  /**
   * What a list's to-do here writes on its element at its scale (`ListModel.scale`), as an event of
   * the linked calendar drawn in these weeks writes (`TextScale.scalerFor` over this layout's configuration):
   * nothing at 1 (backlog item 680).
   */
  readonly scaled: (scale: number) => Readonly<Record<string, string>>;
  /**
   * The lines a to-do set at a scale takes, as an event of its linked calendar does
   * (`monthLinesAt`): a line set larger holds as many tracks as it is tall (backlog item 680).
   */
  readonly linesAt: (scale: number) => number;
  /**
   * Events of the day drawn without a name, which its own "+N more" counts beside its to-dos: a
   * range its calendar tints, whose name found no room (`day_tint`, backlog item 781).
   */
  readonly unnamed?: number;
}

/** What a wide month day's to-dos hold of its room. */
export interface TodoMonthHold {
  /** The line tracks they and their "+N more" take. */
  readonly tracks: ReadonlySet<number>;
  /** Whether they draw a "+N more" of their own, no event of the day being hidden. */
  readonly more: boolean;
  /** Whether the overdue mark stands beside the date. */
  readonly mark: boolean;
}

/** What the leaves add to a wide month day. */
export interface TodoMonthCell {
  /** The ids of what the day's cell owns besides its events. */
  readonly owns: readonly string[];
  /** The cell's name after its events' count: ", 3 to-dos, 2 overdue". */
  readonly name: string;
  /** To-dos the day's own "+N more" counts beside its hidden events. */
  readonly onMore: number;
  /**
   * The lines, the date-row mark and any "+N more" of the day's own, each placed on the week's
   * grid; drawn after the week's disclosures, never in the day cell's place.
   */
  readonly items: unknown;
}

/** A timed to-do for Grid to lay out among its day's events (backlog item 1160). */
export interface TodoGridMark {
  /** Its to-do, by its row's key. */
  readonly key: string;
  readonly title: string;
  /** Its minute of the day, inside the drawn hours. */
  readonly minute: number;
  /** Its lane's place among the grid's, -1 for the whole day. */
  readonly lane: number;
  /** Its marker's height in pixels, as measured or, before that, as estimated. */
  readonly height: number;
}

/** The hours Grid draws, as minutes of the day, and its lanes: see {@link TodoGridInput}. */
export type TodoGridHours = Pick<TodoGridInput, 'startMin' | 'endMin' | 'lanes'>;

/** Every drawn day's timed to-dos, and the scale their heights are measured at. */
export interface TodoGridMarks {
  /** By column; undefined where a day holds none in the drawn hours. */
  readonly days: ReadonlyArray<ReadonlyArray<TodoGridMark> | undefined>;
  /** Minutes one pixel of the hours stands for. */
  readonly minutesPerPx: number;
  /** An hour rule's thickness in pixels, which what starts on a rule is drawn below. */
  readonly rulePx: number;
  /** How wide a day is drawn, in pixels; infinite until it is measured. */
  readonly dayPx: number;
}

/** Where Grid's layout put a timed to-do. */
export type TodoGridSpot =
  | {
      /** Its marker's place, as {@link TodoGridInput.place} writes one. */
      readonly style: Readonly<Record<string, string>>;
      /** Whether it lies over part of an event, whose ground the card draws beneath it. */
      readonly raised: boolean;
    }
  /** Counted in the day's "+N" strip at this place among the day's strips. */
  | { readonly strip: number }
  /** In the band: its list has no lane, and the lanes leave it no room across them all. */
  | { readonly band: true };

/** What Grid tells the leaves about its days (spec §4.4). */
export interface TodoGridInput {
  /**
   * Whether the band of its one day is divided among the lanes, by place, in place of the days:
   * `banners` and `reserved` count lanes, and so do the parts handed back (backlog item 773).
   */
  readonly bandInLanes?: boolean;
  /** The lanes' names, by place, beside `bandInLanes`. */
  readonly laneNames?: ReadonlyArray<string>;
  /** Each drawn day's `todos`, by column; undefined where a day holds none. */
  readonly days: ReadonlyArray<unknown>;
  /** Whether Grid shows calendar and list labels. */
  readonly showLabels: boolean;
  /** Whether its timed events scroll a title too long for its line, as in {@link TodoRows}. */
  readonly scrolls: boolean;
  /** The banners as the band placed them: first column, columns spanned, row from 1. */
  readonly banners: ReadonlyArray<{
    readonly column: number;
    readonly span: number;
    readonly row: number;
  }>;
  /** `allday_band_max_rows`, or 0 where each day's band items are a count beside its date. */
  readonly maxRows: number;
  /**
   * By column, whether the band keeps its last row for the day's "+N more", which counts the
   * all-day events it has no row for: the day's to-dos are drawn above it.
   */
  readonly reserved: ReadonlyArray<boolean>;
  /**
   * By column, whether its "+N more" counts events that are over though no row is kept for it
   * (backlog item 1035): it then goes under the day's to-dos, on the lowest row they leave.
   */
  readonly folded?: ReadonlyArray<boolean>;
  /** The drawn hours, as minutes of the day. */
  readonly startMin: number;
  readonly endMin: number;
  /** How many minutes a day's plane is tall: of the whole day where the hours scroll through it. */
  readonly drawnMin: number;
  /** The lanes each day is divided among, by key, in order; empty for none. */
  readonly lanes: ReadonlyArray<string>;
  /**
   * What each lane's header shows alone, by place, while headers are drawn: a to-do in the lane
   * leaves that out, and its profile's avatar, as in {@link TodoRows}.
   */
  readonly laneHeads?: ReadonlyArray<{ readonly label?: TodoRows['laneLabel'] }>;
  /**
   * What a list's to-do here writes on its element at its scale (`ListModel.scale`), as an event of
   * the linked calendar drawn here writes (`TextScale.scalerFor` over this layout's configuration):
   * nothing at 1 (backlog item 680).
   */
  readonly scaled: (scale: number) => Readonly<Record<string, string>>;
  /** By column, where each timed to-do in the drawn hours was laid out among the day's events. */
  readonly spots: ReadonlyArray<ReadonlyMap<string, TodoGridSpot>>;
  /**
   * Where a to-do a drag carries goes, across its lane or the whole day, as an event block starting
   * at its minute would be drawn: its top and inline edges as a style's declarations by CSS property
   * name, by its day's column, its minute and its lane's place among `lanes` (-1 for the whole day).
   * The element they are written on keeps the font of the day's event blocks, so a length in `em`
   * resolves as theirs does, and declares `--calendar-card-grid-block-min-height`. Undefined outside
   * the drawn hours.
   */
  place(column: number, minute: number, lane: number): Readonly<Record<string, string>> | undefined;
}

/**
 * What Grid draws of its to-dos, each after an existing part of its own, never in one's place:
 * band pills after the banners, today's overdue entry after its header where the band has no row
 * for it, the markers after the day rules, each where the card laid it out among the events.
 */
export interface TodoGridParts {
  /** The band rows the to-dos need, the highest used, a "+N more"'s included; 0 for none. */
  readonly bandRows: number;
  /**
   * By column, the day's "+N more" where it counts to-dos or the band keeps a row for it: the
   * to-dos it counts and its band row. The card draws it, counting its hidden events too.
   */
  readonly more: ReadonlyArray<{ readonly todos: number; readonly row: number } | undefined>;
  /** Columns that ask the card to keep their band's last row for "+N more", a banner holding it. */
  readonly reserve: ReadonlyArray<number>;
  readonly band: unknown;
  readonly head: unknown;
  readonly plane: unknown;
  /** By lane, what its header says of its lists' overdue to-dos, where the band is in lanes. */
  readonly laneMarks?: ReadonlyArray<unknown>;
}

/**
 * One segment of a narrow month day's capsule: an event, by its index among the day's events, or a
 * to-do, in its list's color, as though the list were a calendar.
 */
export type TodoNarrowMark = { readonly event: number } | { readonly color: string };

/** What the layouts draw a day holding to-dos with. */
export interface TodoLeaves {
  /** The drawn days' timed to-dos, for Grid to lay out among their events. */
  gridMarks(days: TodoGridInput['days'], hours: TodoGridHours): TodoGridMarks;
  /** Grid's to-dos, drawn where its layout put them (spec §4.4). */
  grid(input: TodoGridInput): TodoGridParts;
  /** A day's rows, its events among them, in the day's order (spec §4.1). */
  rows(layout: 'list' | 'column' | 'day-rows', todos: unknown, rows: TodoRows): unknown;
  /** A Summary day's snippets, its events among them, in the day's order (backlog item 769). */
  summary(todos: unknown, snippets: TodoSnippets): unknown;
  /**
   * Whether a day drawn in lanes draws any of its to-dos in a lane, by its key (spec §5), or by '' any
   * across them all, whose list has no lane.
   */
  inLane(todos: unknown, lane: string, lanes: ReadonlyArray<string>): boolean;
  /** What one of a List day's rows draws: which of its events, or a to-do's key. */
  rowAt(
    todos: unknown,
    events: ReadonlyArray<CalendarEventData>,
    row: number,
  ): number | string | undefined;
  /** The text scale one of a List day's rows, or of a lane's, is drawn at where it is a to-do. */
  scaleAt(
    todos: unknown,
    rows: Pick<TodoRows, 'events' | 'lane' | 'lanes'>,
    row: number,
  ): number | undefined;
  /** How many rows a day's to-dos take in a Day List, or how many of them have a date alone. */
  count(todos: unknown, dated?: boolean): number;
  /** "+N more"'s name between its words and the day: ", 2 events, 6 to-dos". */
  more(todos: unknown, events: number, hidden: number): string;
  /** A wide month day's to-dos, placed on the tracks its events leave free or yield. */
  month(todos: unknown, day: TodoMonthDay): TodoMonthCell;
  /**
   * Whether a wide month day asks its week to keep its last line for "+N more": its to-dos have no
   * free track and nothing else counts them. Asked before `month`, of the week laid out without it.
   */
  monthKeeps(
    todos: unknown,
    day: Pick<TodoMonthDay, 'column' | 'capacity' | 'layout' | 'linesAt'>,
  ): boolean;
  /** What a wide month day's to-dos hold once its events are placed, for what takes the rest. */
  monthHolds(
    todos: unknown,
    day: Pick<TodoMonthDay, 'column' | 'capacity' | 'layout' | 'linesAt' | 'promotedTrack'>,
  ): TodoMonthHold;
  /** Whether the first open timed to-do fits on one line and is earlier than the first timed line. */
  monthPromotes(
    todos: unknown,
    day: Pick<TodoMonthDay, 'column' | 'capacity' | 'layout' | 'linesAt'>,
    firstStart: number,
  ): boolean;
  /**
   * A narrow month day's capsule, its events and its to-dos in its Day List's order, and its
   * name's to-dos (spec §4.6), with each to-do and whose it is for a name that says them.
   */
  narrow(
    todos: unknown,
    events: ReadonlyArray<CalendarEventData>,
  ): {
    readonly name: string;
    readonly marks: ReadonlyArray<TodoNarrowMark>;
    readonly items: ReadonlyArray<{
      readonly owner: string;
      readonly source: string;
      readonly title: string;
    }>;
  };
  /**
   * What a Day List draws beside its header (spec §4.6): today's overdue entry, today's after its
   * word where another day is selected, or `nothing`. Drawn by the card after the header, not
   * around it, so its coming and going replaces nothing of the header (backlog item 507).
   */
  beside(todos: unknown): unknown;
  /**
   * Today's overdue entry on its date (backlog item 493), as "⊙ N" whose name keeps its words, or
   * `nothing` on any other day: drawn by the card in a part of its own after a List day's date or a
   * Columns day's header, or on a Summary day's line before "+N", so its coming and going replaces
   * nothing of the date.
   */
  dated(todos: unknown): unknown;
}

let leaves: TodoLeaves | undefined;

/**
 * Sets the leaves, once `todos.js` is installed; every card on the page shares them.
 *
 * @param value - The runtime's leaves
 */
export function setTodoLeaves(value: TodoLeaves | undefined): void {
  leaves = value;
}

/**
 * The leaves where a day holds to-dos and they are here.
 *
 * @param todos - The day's `todos`, as `composeTodoDays` attached them
 * @returns The leaves, or undefined for the layout's own path
 */
export function todoLeaves(todos: unknown): TodoLeaves | undefined {
  return todos ? leaves : undefined;
}

/**
 * The leaves where any of a layout's days holds to-dos and they are here.
 *
 * @param days - The days drawn
 * @returns The leaves, or undefined for the layout's own path
 */
export function todoLeavesOf(
  days: ReadonlyArray<{ readonly todos?: unknown }>,
): TodoLeaves | undefined {
  return leaves && days.some((day) => day.todos) ? leaves : undefined;
}
