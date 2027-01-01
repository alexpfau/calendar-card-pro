/**
 * Grid's to-dos (spec §4.4): date-only ones as pills in the all-day band, timed ones as one-line
 * markers at their due minute, and what is not drawn counted in the day's "+N more" in the band,
 * which the card draws with the banners it has no row for. Events are the grid's own and move only
 * into that "+N more", where a day needs its last band row for one: every part is drawn after one
 * of the grid's, in a layer of its own, and a press on any of them is its own (`todo-target`),
 * never a slot's.
 *
 * Where a marker may go is read off the page after each update (`measure`): the plane's height,
 * hence its pitch, and every event's drawn box. Until then no marker is drawn, so none is ever
 * drawn over an event on a guess, and none is counted hidden either; the measurement asks for a
 * status update when what it finds moved. What Grid draws of the to-dos moving (an item added, removed or
 * re-timed, or the day headers' second line) is the one to-do change Grid refits its events for
 * (`moved`): a check-off or a pending state is drawn as a class and refits nothing.
 */

import type { TemplateResult } from 'lit';

import type { CalendarDay } from './calendar';
import {
  DATE_PARTS,
  type DateButton,
  fitDateButtons,
  layoutScale,
  placeDateMark,
} from './date-line';
import { canDrag, dueAt, dueStart, sendDue } from './grid-move';
import {
  type AcrossPlan,
  type Box,
  type GridBandColumn,
  type GridBandPlan,
  type MarkerPlan,
  type PlacedMarker,
  markerHeight,
  placeMarkers,
  planAcross,
  planGridBand,
  samePlan,
} from './grid-plan';
import type { LaneLabel, TodoGridMove, TodoKit } from './kit';
import { labelPartsOf } from './label-parts';
import { listAvatar } from './list-avatar';
import { fitMarkers } from './marker-fit';
import { assigneesShown, drawsPeople, priorityMarks, priorityShown, slotAvatar } from './people';
import type { DayTodo } from './project';
import { isAnew, measureSoon, watchSizes } from './rests';
import { pressedRing, ringChecks, ringClicked, ringDown, ringHover, ringMarks } from './ring';
import type { Session } from './session';
import { countNumber, dayName, timePassedText, timeText } from './text';
import { Zone } from './zone';
import type { TodoGridInput, TodoGridParts } from '../rendering/todo-seam';

/** A day slot a press there never adds on, as every event's is (`activation.ts` › `COVERED`). */
const COVERED = Object.freeze({ kind: 'covered' });

/**
 * What holds the block of a new event, or of one a drag moves, until Home Assistant has taken it. No
 * marker makes room for it: one that did could open a band row for its "+N more", which moves the
 * hours under the press drawing it, and that ends the press (backlog item 1128). Once taken, it
 * stands for the event until that arrives (`data-written`), and what a drag took it from for none.
 */
const DRAWN_EVENT = '.grid-new-event:not([data-written])';

/** What of a probe the measurement watches: its box, the marker's, and its clearance. */
const PROBE_PARTS = '.todo-grid-probe-box, .todo-grid-probe-gap';

/** A day's mark and its parts, watched for a size a font or a theme changes. */
const MARK_PARTS = '.todo-grid-mark, .todo-grid-mark > *';

/** What Grid's parts take of the calendar's words and presses (`calendar.ts`). */
export interface GridHelpers {
  open(session: Session, todo: DayTodo, anchor: Element, inPanel: boolean): void;
  /** A mouse click on a pill's or a marker's ring: its check-off (`ring.ts`). */
  checkRing(session: Session, todo: DayTodo, anchor: Element): void;
  pressEntry(day: CalendarDay, ev: Event, holds?: (listId: string) => boolean): void;
  /** What the day's lists a test takes have overdue, and whether their mark has its place. */
  overdueIn(
    day: CalendarDay,
    holds: (listId: string) => boolean,
  ): { readonly overdue: number; readonly settled: number; readonly place: boolean };
  overdueWords(session: Session, count: number): string;
  separator(session: Session): string;
  moreText(session: Session, count: number): string;
  moreParts(session: Session, events: number, todos: number): string;
  denseName(session: Session, todo: DayTodo): string;
  /** What a to-do's check-off ended with, unsaved or unconfirmed; empty while nothing. */
  denseStatus(session: Session, todo: DayTodo): string;
  glyph(): unknown;
  /** The lane a list's to-dos are drawn in, by its key, where the list names one (spec §5). */
  laneOf(session: Session, listId: string): string | undefined;
}

/** A day's timed to-dos as one render found them. */
interface Timed {
  /** Those a marker may draw, each with its lane's place, -1 for the whole day. */
  readonly slotted: ReadonlyArray<{ readonly todo: DayTodo; readonly lane: number }>;
  /** What a measurement of them is good for: the hours, the lanes, every to-do's minute and lane. */
  readonly sig: string;
}

/**
 * Where the overdue entry sits in today's header: after its date's line, the weather giving way for
 * it, or, where the number and the month alone leave it no room, on a second line under the dates.
 */
type MarkPlace = 'date' | 'below';

/** The lane a to-do is in while its header is drawn, and the label the header shows alone. */
interface LaneHead {
  readonly lane: string;
  readonly label?: LaneLabel;
}

/**
 * The days drawn by the grid's column each is in, from 0, as to-dos are placed: the grid may have some
 * before the first day drawn.
 *
 * @param days - Their dates or their hours, in order
 * @returns Each by its column
 */
export const byColumn = (days: Element[]): Map<number, Element> =>
  new Map(
    days.map((day, at) => {
      const column = Number.parseInt((day as HTMLElement).style.gridColumn, 10);
      return [Number.isNaN(column) ? at : column - 2, day] as const;
    }),
  );

/** The day headers' marks, as last measured. */
interface Head {
  /** Each column's place for its mark. */
  readonly place: readonly MarkPlace[];
  /** Each column's offset from its header's top for a second line, else up from its bottom. */
  readonly block: readonly number[];
  /** Each column's offset from its header's inline start: after its line, else under it. */
  readonly inline: readonly number[];
}

/** A band column that draws nothing. */
const NO_COLUMN: GridBandColumn = { pills: [], left: 0, reserve: false };

/** No mark measured yet: each on its date's line. */
const NO_HEAD: Head = { place: [], block: [], inline: [] };

/** A day's markers as last measured, and what they were measured for. */
interface Placed {
  readonly sig: string;
  /** Where the day's events stood, by their styles, whatever the plane's height. */
  readonly events: string;
  /** The size of the area the grid scrolls in. */
  readonly area: string;
  readonly plan: MarkerPlan;
}

/** One card's Grid, between its render and its measurement. */
interface GridState {
  input?: TodoGridInput;
  /** The days composed last, whether or not Grid has drawn and measured them yet. */
  shown: ReadonlyArray<CalendarDay>;
  days: ReadonlyArray<CalendarDay | undefined>;
  timed: ReadonlyArray<Timed | undefined>;
  /** What was composed last, and whether it moved since the card asked. */
  key?: string;
  moved: boolean;
  placed: Map<string, Placed>;
  head: Head;
  observer?: ResizeObserver;
  /** A measurement waiting for the next frame (`observe`). */
  frame?: () => void;
  /** Stops listening for fonts that load, which change a date's width and no size observed. */
  fonts?: () => void;
  /**
   * The days whose overdue entry keeps its band row while no to-do moves: the last overdue one
   * checked off is a status, which never moves the band (spec §4.4).
   */
  entries: ReadonlySet<string>;
  /** The band's plan the leaf last drew: which date-only to-dos have a pill there. */
  band?: GridBandPlan;
  /** Those with one across every lane of one day, whose lists have none. */
  across?: AcrossPlan;
  /** Each day's timed to-dos that stand in the band for want of room among the events. */
  lifted?: ReadonlyArray<readonly DayTodo[]>;
  /**
   * Each day's "+N more" row and the timed to-dos in the band, as the leaf last planned them, and as
   * the page last drew them.
   */
  moreRows?: string;
  moreRowsDrawn?: string;
  /** Whether the last plan moved a "+N more" from where the page drew it. */
  moreMoved?: boolean;
  sizes: WeakMap<Element, string>;
  observed: Set<Element>;
}

/** What Grid's to-dos hand the calendar's parts. */
export interface GridParts {
  readonly leaf: (input: TodoGridInput) => TodoGridParts;
  /** A card's composed days, as Grid will draw them: notes whether they moved. */
  composed(session: Session, days: Iterable<CalendarDay>): void;
  /** Whether what Grid draws of the to-dos moved since the card last asked. */
  moved(session: Session): boolean;
  /** After the card's update: where its markers and marks go, read off the page. */
  measure(session: Session): void;
  /**
   * Where Grid holds a to-do it draws no pill or marker of its own for: the day's "+N more" that
   * counts it, or the collapsed marker it joined. `wait` until the page has drawn and measured its
   * days, and where Grid draws it alone; null in another layout, and where no day drawn has it.
   */
  holder(session: Session, key: string): { readonly anchor: HTMLElement } | 'wait' | null;
  /**
   * The to-do a press landed on, where it may drag it (`canDrag`): one with a pill or a marker of its
   * own, and not on its ring, where a mouse checks it off. `writer` is the session Undo writes through:
   * this one, or, once its full size has closed, that of the card that opened it.
   */
  lift(
    session: Session,
    press: PointerEvent,
    writer: () => Session | undefined,
  ): TodoGridMove | undefined;
}

/**
 * Grid's to-dos, for one runtime.
 *
 * @param kit - The card's kit
 * @param h - The calendar's words and presses
 * @returns The parts
 */
export function createGrid(kit: TodoKit, h: GridHelpers): GridParts {
  const { html, nothing, repeat } = kit.lit;
  const states = new WeakMap<Session, GridState>();

  const stateOf = (session: Session): GridState => {
    let state = states.get(session);
    if (!state) {
      state = {
        days: [],
        timed: [],
        moved: false,
        placed: new Map(),
        head: NO_HEAD,
        sizes: new WeakMap(),
        observed: new Set(),
        shown: [],
        entries: new Set(),
      };
      states.set(session, state);
      session.onRelease(() => stop(state!));
    }
    return state;
  };

  /** Lets go of a card's observer. */
  const stop = (state: GridState) => {
    state.frame?.();
    state.frame = undefined;
    state.fonts?.();
    state.fonts = undefined;
    state.observer?.disconnect();
    state.observer = undefined;
    state.observed.clear();
    state.sizes = new WeakMap();
  };

  /** A day's timed to-dos, each in its lane where the grid draws lanes. */
  const timedOf = (session: Session, day: CalendarDay, input: TodoGridInput): Timed => {
    const slotted: Array<{ todo: DayTodo; lane: number }> = [];
    for (const todo of day.todos) {
      if (todo.minute === null) continue;
      // Across the lanes where its list has none.
      slotted.push({ todo, lane: input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '') });
    }
    const sig = [
      input.startMin,
      input.endMin,
      input.lanes.join(','),
      ...slotted.map(({ todo, lane }) => `${todo.row.key}@${todo.minute}@${lane}`),
    ].join('|');
    return { slotted, sig };
  };

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /** A style's declarations as its attribute's text, as every part here writes its style. */
  const styleText = (style: Readonly<Record<string, string>> | undefined) =>
    Object.entries(style ?? {})
      .map(([property, value]) => `${property}: ${value}`)
      .join('; ');

  /**
   * A to-do's own sizes at its list's scale, as an event of its linked calendar writes them in Grid
   * (backlog item 680), each after a `; `; empty at 1, so a to-do at the card's size keeps its markup.
   */
  const scaledText = (todo: DayTodo, input: TodoGridInput) =>
    todo.list.scale === 1
      ? ''
      : Object.entries(input.scaled(todo.list.scale))
          .map(([property, value]) => `; ${property}: ${value}`)
          .join('');

  /**
   * " · +1 more" after a collapsed marker's title, and "+1" ready for where that is too long, which
   * the stylesheet writes in its place (`marker-fit.ts`).
   */
  const extraOf = (session: Session, more: number) =>
    html`<span class="todo-grid-extra" data-few=${`+${more}`}
      ><span class="todo-grid-more">${` · ${h.moreText(session, more)}`}</span></span
    >`;

  /**
   * A to-do's ring and title, as a pill and a marker draw them, its list's label between them as an
   * event's calendar label leads its title. A marker that stands for several has a list's lines for a
   * ring, since a press on it opens them all and checks none off. In a lane whose header is drawn, what the header shows is
   * left out, as an event there leaves it out. A marker's title that scrolls is drawn in the classes of
   * an event's, by which the card measures and moves it; a pill's stays still, as a banner's does.
   * After the title comes how many more it stands for, or the time a drag has it at.
   */
  const face = (
    session: Session,
    todo: DayTodo,
    labeled: boolean,
    more: number | TemplateResult = 0,
    single = true,
    head?: LaneHead,
    time?: TemplateResult,
    scrolls = false,
  ) => {
    // An assigned shared to-do's faces take its list's label (backlog item 817, decision D11); a
    // collapsed marker, which names its first to-do for several, keeps the label rule.
    const who =
      single && drawsPeople(session.model()) ? assigneesShown(session, todo.list, todo.row) : [];
    // The faces take the avatar's place, and the list's own label follows either.
    const unassigned = labeled
      ? listAvatar(session, todo.list.id, { lane: head?.lane })
      : undefined;
    const avatar = who.length
      ? (slotAvatar(session, who, todo.list.id, unassigned) ?? nothing)
      : (unassigned ?? nothing);
    const own = labeled ? session.label(todo.list, head?.label) : nothing;
    const label = avatar === nothing ? own : own === nothing ? avatar : html`${avatar}${own}`;
    const priority = single ? priorityShown(todo.list, todo.row) : undefined;
    // No status mark: an overdue to-do says so in its title's ink, one due earlier today by its
    // place on the hours (decision A33).
    const worn = label === nothing ? nothing : html`<span class="todo-grid-label">${label}</span>`;
    const lead = time ? html`${time}${worn}` : worn;
    // One binding after the ring, so a pill or marker without a label keeps its markup.
    const mark = single ? ringMarks(todo.row) : ' group';
    const { summary } = todo.row.item;
    const title =
      scrolls && !todo.row.adding
        ? html`<span
            class="todo-grid-title todo-title-text event-title title-scrollable"
            dir=${session.kit.titleDirection(summary) ?? nothing}
            ><span class="event-title-scroll">${summary}</span></span
          >`
        : html`<span class="todo-grid-title" dir="auto">${summary}</span>`;
    return html`<span class=${`todo-line-ring${mark}`}></span>${
        priority === undefined ? lead : html`${lead}${priorityMarks(session, priority)}`
      }${title}${typeof more === 'number' ? (more ? extraOf(session, more) : nothing) : more}`;
  };

  /**
   * Whether a pill leads with what gives way to its title (`utils/month-line-fit.ts` in the card):
   * its list's avatar, or the faces in its place, and its list's label, whose tags, icons and
   * pictures give way and whose words the card leaves be (A24).
   */
  const givesWay = (session: Session, todo: DayTodo, labeled: boolean, lane?: string) =>
    (drawsPeople(session.model()) && assigneesShown(session, todo.list, todo.row).length > 0) ||
    (labeled &&
      (listAvatar(session, todo.list.id, { lane }) !== undefined ||
        labelPartsOf(todo.list.label?.label, todo.list.label?.label_type).length > 0));

  const classesOf = (base: string, todo: DayTodo, one = true, unsaved = false) =>
    `${base} todo-cal todo-target${todo.row.due.overdue && !todo.row.done ? ' todo-overdue' : ''}${
      todo.row.done ? ' todo-completed' : ''
    }${one && ringChecks(todo.row) ? ' todo-checkable' : ''}${unsaved ? ' todo-unsaved' : ''}`;

  /** A click on one to-do's pill or marker: its check-off from a mouse on the ring, else details. */
  const pressOne = (session: Session, todo: DayTodo, ev: MouseEvent) => {
    ev.stopPropagation();
    const anchor = ev.currentTarget as Element;
    if (ringClicked(ev)) h.checkRing(session, todo, anchor);
    else h.open(session, todo, anchor, false);
  };

  /** The band's first column: its first lane's, or its first day's, after the hour axis. */
  const firstOf = (input: TodoGridInput) => (input.bandInLanes ? 1 : 2);

  /** A lane by its place, and what its header shows, where headers are drawn. */
  const headOf = (input: TodoGridInput, at: number): LaneHead | undefined => {
    const lane = input.lanes[at];
    return input.laneHeads && lane ? { lane, ...input.laneHeads[at] } : undefined;
  };

  /** A to-do's pill in the band, a timed one's time ahead of its title, opening its details. */
  const pill = (
    day: CalendarDay,
    todo: DayTodo,
    column: number,
    row: number,
    input: TodoGridInput,
    head?: LaneHead,
    span = 1,
  ) => {
    const { session } = day;
    const status = h.denseStatus(session, todo);
    const { due } = todo.row.item;
    const time =
      due.kind === 'datetime' && todo.minute !== null
        ? html`<span class="todo-grid-time"
            >${session.inDirection(timeText(due.at, session.clock()))}</span
          >`
        : undefined;
    return html`<button
      type="button"
      class=${classesOf(span > 1 ? 'todo-grid-pill grid-band-whole' : 'todo-grid-pill', todo, true, !!status)}
      style=${`grid-column: ${column + firstOf(input)}${span > 1 ? ` / span ${span}` : ''}; grid-row: ${row}; --calendar-card-todo-ring: ${todo.list.ring}${scaledText(todo, input)}`}
      title=${status || nothing}
      aria-label=${h.denseName(session, todo)}
      data-todo-day=${day.key}
      data-todo-focus=${todo.row.adding ? nothing : 'grid'}
      data-key=${todo.row.key}
      data-add-draft=${todo.row.adding ? '' : nothing}
      aria-hidden=${todo.row.adding ? 'true' : nothing}
      ?inert=${todo.row.adding}
      data-gives-way=${givesWay(session, todo, input.showLabels, head?.lane) ? '' : nothing}
      @pointerdown=${ringDown}
      @pointermove=${ringHover}
      @pointerleave=${ringHover}
      @click=${(ev: MouseEvent) => pressOne(session, todo, ev)}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(session, todo, input.showLabels, 0, true, head, time)}
    </button>`;
  };

  /**
   * Today's overdue entry in the band's first free row: a button that opens Overdue's peek
   * (backlog item 602; spec §4.1).
   */
  const entryPill = (day: CalendarDay, column: number, row: number) => {
    const { session } = day;
    const words = h.overdueWords(session, day.overdue);
    const style = `grid-column: ${column + 2}; grid-row: ${row}`;
    const inner = html`${h.glyph()}<span class="todo-grid-title"
        >${session.inDirection(words)}</span
      >`;
    return html`<button
      type="button"
      class="todo-grid-pill todo-grid-entry todo-cal todo-target"
      style=${style}
      aria-haspopup="dialog"
      aria-label=${session.inDirection(words)}
      data-todo-day=${day.key}
      data-todo-focus="entry"
      @click=${(ev: Event) => h.pressEntry(day, ev)}
      .calendarCardDaySlot=${COVERED}
    >
      ${inner}
    </button>`;
  };

  /**
   * "⊙ N": the overdue number as a compact button, which opens the to-dos it counts.
   *
   * @param day - The day, its `overdue` and `settled` the mark's own
   * @param holds - Which lists it counts, where not all
   * @param lane - The lane it counts for, which its name says
   */
  const overdueMark = (day: CalendarDay, holds?: (listId: string) => boolean, lane?: string) => {
    const { session } = day;
    const count = (value: number) =>
      session.inDirection(countNumber(session.host.language(), value));
    const words = h.overdueWords(session, day.overdue);
    // Keep the target's width and position until the last overdue check-off is confirmed.
    return day.overdue === 0
      ? html`<span class="todo-grid-overdue todo-grid-held" aria-hidden="true"
          >${h.glyph()}<span>${count(Math.max(day.settled, 1))}</span></span
        >`
      : html`<button
          type="button"
          class="todo-grid-overdue todo-target"
          aria-haspopup="dialog"
          aria-label=${session.inDirection(lane ? `${words}${h.separator(session)}${lane}` : words)}
          data-todo-focus="entry"
          @click=${(ev: Event) => h.pressEntry(day, ev, holds)}
          .calendarCardDaySlot=${COVERED}
        >
          ${h.glyph()}<span>${count(day.overdue)}</span>
        </button>`;
  };

  /**
   * Today's overdue entry beside the day number, where the band has no row for it (`measure`).
   */
  const mark = (
    day: CalendarDay,
    column: number,
    head: Head,
    holds?: (listId: string) => boolean,
  ) => {
    const block = head.block[column] ?? 0;
    const inline = head.inline[column] ?? 0;
    const below = head.place[column] === 'below';
    // Anchor from the row's start: a second line stretches the row, not the date slot.
    const style = `grid-column: ${column + 2}; grid-row: 2; margin-inline-start: ${inline}px; margin-block-start: ${block}px; --todo-mark-inline: ${inline}px; ${
      below ? `max-inline-size: calc(100% - ${inline}px)` : ''
    }`;
    return html`<div
      class=${below ? 'todo-grid-mark todo-cal below' : 'todo-grid-mark todo-cal'}
      data-column=${column}
      data-todo-day=${day.key}
      style=${style}
    >
      ${overdueMark(day, holds)}
    </div>`;
  };

  /**
   * A marker at a to-do's minute, or a collapsed one opening the day's Day Panel, in its place: an
   * event block's at its minute, in its lane or across the day, in the font the day's event blocks
   * have, so its top resolves as theirs does, the marker inside it drawn in the events' own size.
   */
  const marker = (
    day: CalendarDay,
    column: number,
    placed: PlacedMarker,
    todos: ReadonlyMap<string, { readonly todo: DayTodo; readonly lane: number }>,
    input: TodoGridInput,
  ) => {
    const first = todos.get(placed.ids[0])!;
    return html`<div
      class=${first.lane < 0 && input.lanes.length > 0 ? 'todo-grid-at todo-grid-across' : 'todo-grid-at'}
      data-lane=${input.lanes[first.lane] ?? nothing}
      style=${styleText(input.place(column, placed.minute, first.lane))}
    >
      ${markerButton(day, placed, todos, input)}
    </div>`;
  };

  /** A marker's classes; one whose title scrolls says so. */
  const markerClass = (input: TodoGridInput, todo: DayTodo) =>
    input.scrolls && !todo.row.adding ? 'todo-grid-marker todo-grid-scrolls' : 'todo-grid-marker';

  /** A marker's button: one to-do's, or a collapsed one's. */
  const markerButton = (
    day: CalendarDay,
    placed: PlacedMarker,
    todos: ReadonlyMap<string, { readonly todo: DayTodo; readonly lane: number }>,
    input: TodoGridInput,
  ) => {
    const { session } = day;
    const first = todos.get(placed.ids[0])!;
    const head = headOf(input, first.lane);
    // A collapsed marker is its first to-do's box, as its probe measured it.
    const style = `--calendar-card-todo-ring: ${first.todo.list.ring}${scaledText(first.todo, input)}`;
    if (placed.ids.length === 1) {
      const status = h.denseStatus(session, first.todo);
      return html`<button
        type="button"
        class=${classesOf(markerClass(input, first.todo), first.todo, true, !!status)}
        style=${style}
        title=${status || nothing}
        aria-label=${h.denseName(session, first.todo)}
        data-todo-day=${day.key}
        data-todo-focus=${first.todo.row.adding ? nothing : 'grid'}
        data-key=${first.todo.row.key}
        data-add-draft=${first.todo.row.adding ? '' : nothing}
        aria-hidden=${first.todo.row.adding ? 'true' : nothing}
        ?inert=${first.todo.row.adding}
        data-gives-way=${givesWay(session, first.todo, input.showLabels, head?.lane) ? '' : nothing}
        @pointerdown=${ringDown}
        @pointermove=${ringHover}
        @pointerleave=${ringHover}
        @click=${(ev: MouseEvent) => pressOne(session, first.todo, ev)}
        .calendarCardDaySlot=${COVERED}
      >
        ${face(session, first.todo, input.showLabels, 0, true, head, undefined, input.scrolls)}
      </button>`;
    }
    // "Title · +1 more" (spec §4.4), opening the day's Day Panel.
    const more = h.moreText(session, placed.ids.length - 1);
    const { row } = first.todo;
    const passed = timePassedText(
      row.item.due,
      row.due,
      session.clock(),
      session.strings().timePassed,
    );
    const title = passed ? `${row.item.summary} · ${passed}` : row.item.summary;
    // A collapsed marker names its first to-do and counts the rest, so a label would claim all of
    // them for one list; it carries one only where they all are that list's.
    const labeled =
      input.showLabels &&
      placed.ids.every((id) => todos.get(id)?.todo.list.id === first.todo.list.id);
    return html`<button
      type="button"
      class=${classesOf(`${markerClass(input, first.todo)} todo-grid-group`, first.todo, false)}
      style=${style}
      aria-haspopup="dialog"
      aria-label=${`${title} · ${more}${h.moreParts(session, 0, placed.ids.length)}${h.separator(session)}${dayName(day.date, session.host.language())}${h.separator(session)}${session.t().showAll}`}
      data-todo-day=${day.key}
      data-todo-focus="grid"
      data-gives-way=${givesWay(session, first.todo, labeled, head?.lane) ? '' : nothing}
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        if (!session.host.inert()) session.host.openDay(day.date, ev.currentTarget as HTMLElement);
      }}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(session, first.todo, labeled, placed.ids.length - 1, false, head, undefined, input.scrolls)}
    </button>`;
  };

  /**
   * The row of an entry that left with its last overdue to-do, held by what the entry drew, unseen:
   * the band keeps its height until a to-do moves, since a status never moves Grid (spec §4.4).
   */
  const strut = (column: number, row: number) =>
    html`<span
      class="todo-grid-strut"
      aria-hidden="true"
      style=${`grid-column: ${column + 2}; grid-row: ${row}`}
      >${h.glyph()}<span class="todo-grid-title">${'\u00a0'}</span></span
    >`;

  /**
   * Where a to-do's marker would be drawn, unseen: placed as the marker is, so the browser's box for
   * it is the marker's, read before any marker is drawn (`measure`). One for every timed to-do in
   * the drawn hours, drawn or not; none outside them. Its clearance is drawn too, as a height, so a
   * font that changes it without changing any size else is observed (`observe`).
   */
  const probe = (column: number, todo: DayTodo, lane: number, input: TodoGridInput) => {
    const at = input.place(column, todo.minute!, lane);
    return at
      ? html`<span
          class="todo-grid-at todo-grid-probe"
          data-key=${todo.row.key}
          style=${styleText(at)}
          ><span
            class="todo-grid-probe-box"
            style=${scaledText(todo, input).slice(2) || nothing}
          ></span
          ><span class="todo-grid-probe-gap"></span
        ></span>`
      : nothing;
  };

  /** Whether a day draws today's overdue entry: it holds one, and no open sidebar shows it. */
  const entryShown = (day: CalendarDay) => day.overdue > 0 && !day.sidebarOpen;

  /**
   * Whether a day's entry asks for a band row: it has its place (`CalendarDay.entryPlace`), and no
   * open sidebar shows it. A reopen not yet confirmed asks for none, so the band never moves
   * within its window (spec §4.4).
   */
  const entryWanted = (day: CalendarDay) => day.entryPlace && !day.sidebarOpen;

  const leaf = (input: TodoGridInput): TodoGridParts => {
    const days = input.days as ReadonlyArray<CalendarDay | undefined>;
    const first = days.find(Boolean);
    if (!first) {
      return { bandRows: 0, band: nothing, head: nothing, plane: nothing, more: [], reserve: [] };
    }
    // The column of the one day a band in lanes is of.
    const at = days.indexOf(first);
    const { session } = first;
    const state = stateOf(session);
    const timed = days.map((day) => (day ? timedOf(session, day, input) : undefined));
    // Days in lanes that slide are asked for one by one, each with a band of its own, and measured together.
    const { days: before, timed: timedBefore } = input.bandInLanes
      ? state
      : { days: [], timed: [] };
    const joined = <T>(own: readonly T[], others: readonly T[]) =>
      Array.from(
        { length: Math.max(own.length, others.length) },
        (_day, index) => own[index] ?? others[index],
      );
    state.input = input;
    state.days = joined(days, before);
    state.timed = joined(timed, timedBefore);
    // Each day's markers, measured for these to-dos, these hours and these lanes, or none yet.
    const measured = days.map((day, column) => {
      const placed = day && state.placed.get(day.key);
      return placed && placed.sig === timed[column]!.sig ? placed.plan : undefined;
    });
    // One across the lanes that has no room there among the events stands in the band, its time with
    // it, as an event without a lane does (backlog item 970).
    const lifted = timed.map((times, column) =>
      input.lanes.length === 0 || input.maxRows === 0
        ? []
        : (times?.slotted ?? [])
            .filter(
              ({ todo, lane }) =>
                lane < 0 &&
                todo.minute! >= input.startMin &&
                todo.minute! < input.endMin &&
                measured[column]?.hidden.includes(todo.row.key),
            )
            .map(({ todo }) => todo),
    );
    state.lifted = lifted;
    // Too low a card for a band: each day's are counted beside its date, today's overdue ones too.
    const low = input.maxRows === 0;
    const laneAt = (todo: DayTodo) => input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '');
    // One day whose lanes share the band out has those of a list without one across them all, as an
    // event of everyone is, each on a row free in every lane.
    const across = input.bandInLanes
      ? planAcross(
          [
            ...first.todos.filter((todo) => todo.minute === null && laneAt(todo) < 0),
            ...lifted[at],
          ],
          input.banners,
          input.maxRows,
          input.reserved.includes(true),
        )
      : undefined;
    state.across = across;
    // It asks a column a lane, and no row for its overdue to-dos: each lane's header counts its own.
    // What of the others is not drawn, every lane counts, as it does an event of everyone.
    const asks = across
      ? input.lanes.map((_lane, index) => ({
          todos: first.todos.filter((todo) => todo.minute === null && laneAt(todo) === index),
          entry: false,
          extra:
            across.left +
            (timed[at]?.slotted ?? []).filter(
              ({ todo, lane }) =>
                (lane === index || lane < 0) &&
                measured[at]?.hidden.includes(todo.row.key) &&
                !lifted[at].includes(todo),
            ).length,
        }))
      : days.map(
          (day, column) =>
            day && {
              todos: [...day.todos.filter((todo) => todo.minute === null), ...lifted[column]],
              entry: !low && (entryWanted(day) || (state.entries.has(day.key) && !day.sidebarOpen)),
              // What the plane does not draw, once it is measured: until then none is known hidden.
              extra:
                (measured[column]?.hidden.length ?? 0) -
                lifted[column].length +
                (low && !day.sidebarOpen ? day.overdue : 0),
            },
        );
    const lanes = input.lanes.length;
    const band = planGridBand(
      asks,
      across
        ? [...input.banners, ...across.pills.map(({ row }) => ({ column: 0, span: lanes, row }))]
        : input.banners,
      input.maxRows,
      input.reserved,
      input.folded,
    );
    // A "+N more" that opens or leaves a band row moves the hours, as a pill does: told against
    // what the page last drew, so the last plan of a render decides.
    state.band = band;
    state.moreRows = [
      ...band.columns.map((column) => column?.more?.row ?? 0),
      ...lifted.flat().map(({ row }) => row.key),
    ].join();
    state.moreMoved = state.moreRowsDrawn !== undefined && state.moreRows !== state.moreRowsDrawn;
    const bandItems: Array<readonly [string, TemplateResult]> = [];
    const marks: TemplateResult[] = [];
    const layers: Array<readonly [string, TemplateResult]> = [];
    let laneMarks: unknown[] | undefined;
    if (across) {
      for (const { todo, row } of across.pills) {
        bandItems.push([todo.row.key, pill(first, todo, 0, row, input, undefined, lanes)]);
      }
      band.columns.forEach((plan, at) => {
        for (const { todo, row } of plan!.pills) {
          bandItems.push([todo.row.key, pill(first, todo, at, row, input, headOf(input, at))]);
        }
      });
      const counted = (holds: (listId: string) => boolean) => {
        const found = h.overdueIn(first, holds);
        return found.place && !first.sidebarOpen ? { ...first, ...found } : undefined;
      };
      laneMarks = input.lanes.map((lane, at) => {
        const holds = (listId: string) => h.laneOf(session, listId) === lane;
        const day = counted(holds);
        return day
          ? html`<span class="todo-lane-mark todo-cal" data-todo-day=${day.key}
              >${overdueMark(day, holds, input.laneNames?.[at])}</span
            >`
          : nothing;
      });
      // A list in no lane drawn has no header to count it: its own stay beside the date.
      const rest = (listId: string) => !input.lanes.includes(h.laneOf(session, listId) ?? '');
      const day = counted(rest);
      if (day) marks.push(mark(day, at, state.head, rest));
    }
    days.forEach((day, column) => {
      if (!day) return;
      const plan: GridBandColumn = input.bandInLanes ? NO_COLUMN : band.columns[column]!;
      if (plan.entryRow !== undefined) {
        bandItems.push(
          entryShown(day)
            ? [`entry-${day.key}`, entryPill(day, column, plan.entryRow)]
            : [`strut-${day.key}`, strut(column, plan.entryRow)],
        );
      }
      for (const { todo, row } of plan.pills) {
        bandItems.push([todo.row.key, pill(day, todo, column, row, input)]);
      }
      const times = timed[column]!;
      const markers = measured[column];
      // The entry after the date where it has its place and no band row, drawn or held unseen.
      if (day.entryPlace && plan.entryRow === undefined && !input.bandInLanes && !low)
        marks.push(mark(day, column, state.head));
      if (times.slotted.length === 0) return;
      const byId = new Map(times.slotted.map((slot) => [slot.todo.row.key, slot] as const));
      layers.push([
        day.key,
        html`<div
          class="todo-grid-day"
          data-column=${column}
          style=${`grid-column: ${column + 2}; grid-row: 4`}
        >
          <div class="todo-grid-probes" aria-hidden="true">
            ${repeat(
              times.slotted,
              ({ todo }) => todo.row.key,
              ({ todo, lane }) => probe(column, todo, lane, input),
            )}
          </div>
          ${repeat(
            markers?.markers ?? [],
            (each) => each.ids[0],
            (each) => marker(day, column, each, byId, input),
          )}
        </div>`,
      ]);
    });
    return {
      bandRows: Math.max(band.rows, ...(across?.pills ?? []).map(({ row }) => row)),
      band: repeat(
        bandItems,
        ([key]) => key,
        ([, item]) => item,
      ),
      head: marks,
      ...(laneMarks && { laneMarks }),
      // By day: by place, a day gaining or losing its timed to-dos handed every later day's layer,
      // markers and pictures with it, to another day (backlog item 547).
      plane: repeat(
        layers,
        ([key]) => key,
        ([, layer]) => layer,
      ),
      more: band.columns.map((column) => column?.more),
      reserve: band.columns.flatMap((column, index) => (column?.reserve ? [index] : [])),
    };
  };

  /**
   * A to-do a drag carries, as a pill or a marker draws it, but nothing in it takes a press: the
   * card paints it over what is beneath (`.grid-new-event`).
   */
  const carried = (
    session: Session,
    base: 'todo-grid-pill' | 'todo-grid-marker',
    todo: DayTodo,
    input: TodoGridInput,
    lane: number,
    place = '',
    time?: TemplateResult,
  ) =>
    html`<div
      class=${classesOf(base, todo, false)}
      style=${`${place}--calendar-card-todo-ring: ${todo.list.ring}${scaledText(todo, input)}`}
    >
      ${face(session, todo, input.showLabels, time, true, headOf(input, lane))}
    </div>`;

  /** A to-do's lane among those Grid draws, -1 for none. */
  const laneIn = (session: Session, todo: DayTodo, input: TodoGridInput) =>
    input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '');

  const lift: GridParts['lift'] = (session, press, writer) => {
    const state = states.get(session);
    const element = press
      .composedPath?.()
      .find(
        (node): node is HTMLElement =>
          node instanceof HTMLElement &&
          node.matches('.todo-grid-pill[data-key], .todo-grid-marker[data-key]'),
      );
    if (!state || !element || pressedRing(element)) return undefined;
    // A finger beside it, which Chromium hands to the nearest target, never lifts it, as it lifts no
    // event (`_pressPath`).
    const under =
      press.pointerType === 'touch'
        ? session.host.root()?.elementFromPoint?.(press.clientX, press.clientY)
        : undefined;
    if (under && !element.contains(under)) return undefined;
    const key = element.dataset.key!;
    const from = state.days.findIndex((day) => day?.todos.some((todo) => todo.row.key === key));
    const todo = state.days[from]?.todos.find((each) => each.row.key === key);
    const due = todo && dueStart(todo.row.item.due);
    if (!todo || !due || !canDrag(session, todo)) return undefined;
    // Read off the pill: days in lanes each have a band of their own, planned one after another.
    const row = Number.parseInt(element.style.gridRow, 10) || 1;
    const day = state.days[from]!.key;
    let asked = state.input;
    return {
      key,
      ...due,
      title: todo.row.item.summary,
      color: todo.list.ring,
      draw(at, column) {
        // Days without a to-do have Grid ask for none, and leave what it last asked with.
        const input = (asked = state.input ?? asked);
        if (!input) return nothing;
        const lane = laneIn(session, todo, input);
        if (due.allDay) {
          // The row it was lifted from, where the band it is over has as many.
          const own = input.bandInLanes ? state.days[column]?.key === day : true;
          const rows = Math.max(1, (state.input && state.band?.rows) ?? 1);
          const at = own ? (input.bandInLanes ? row : Math.min(row, rows)) : 1;
          const across = input.bandInLanes
            ? lane < 0
              ? `1 / span ${input.lanes.length}`
              : `${lane + 1}`
            : `${column + 2}`;
          const place = `grid-column: ${across}; grid-row: ${at}; `;
          return carried(
            session,
            'todo-grid-pill',
            todo,
            input,
            input.bandInLanes ? lane : -1,
            place,
          );
        }
        const place = input.place(column, Zone.hours(at) * 60 + Zone.minutes(at), lane);
        if (!place) return nothing;
        const time = html`<span class="todo-grid-extra"
          >${` · ${session.inDirection(timeText(at.getTime(), session.clock()))}`}</span
        >`;
        return html`<div
          class=${lane < 0 && input.lanes.length > 0 ? 'todo-grid-at todo-grid-across' : 'todo-grid-at'}
          style=${styleText(place)}
        >
          ${carried(session, 'todo-grid-marker', todo, input, lane, '', time)}
        </div>`;
      },
      open: () => h.open(session, todo, element, false),
      drop(at, told) {
        const was = todo.row.item.due;
        const to = dueAt(due.allDay, at);
        const sent = sendDue(session, todo.row, was, to, told);
        return (undone) =>
          // Not before the first write has its answer, which holds the to-do until then.
          void Promise.resolve(sent?.settled).then(() =>
            sendDue(writer() ?? session, todo.row, to, was, (result) => {
              if (result !== 'moved') undone(result);
            }),
          );
      },
    };
  };

  //---------------------------------------------------------------------------
  // MEASURING
  //---------------------------------------------------------------------------

  /** A box relative to another, in its own pixels. */
  const within = (box: DOMRect, frame: DOMRect): Box => ({
    top: box.top - frame.top,
    bottom: box.bottom - frame.top,
    left: box.left - frame.left,
    right: box.right - frame.left,
  });

  /** Watches what a measurement read, so a size that changes is measured again. */
  const observe = (session: Session, state: GridState, elements: readonly Element[]) => {
    if (typeof ResizeObserver === 'undefined') return;
    const wanted = new Set(elements);
    for (const element of state.observed) {
      if (!wanted.has(element)) {
        state.observer?.unobserve(element);
        state.observed.delete(element);
        state.sizes.delete(element);
      }
    }
    if (wanted.size === 0) {
      stop(state);
      return;
    }
    state.observer ??= watchSizes((entries) => {
      // An element's first report, which comes as it is first watched, is its size to compare
      // with: the measurement that began watching it has just read it. Measured again all the
      // same, in case it moved in between, but nothing is hidden for it.
      let moved = false;
      let resized = false;
      for (const entry of entries) {
        const size = `${entry.contentRect.width}x${entry.contentRect.height}`;
        const was = state.sizes.get(entry.target);
        if (was !== size || isAnew(entry.target)) moved = true;
        // A probe's size, which a font changes, moves the markers with it as drawn; measured again,
        // they are not hidden for it, which would take the focus from one. Nor for a date's part
        // or a mark's, which move only a day's mark.
        if (
          was !== undefined &&
          was !== size &&
          !entry.target.matches(PROBE_PARTS) &&
          !entry.target.matches(DATE_PARTS) &&
          !entry.target.matches(MARK_PARTS)
        ) {
          resized = true;
        }
        state.sizes.set(entry.target, size);
      }
      // Until the measurement the markers are not shown, since their places were read at the old
      // pitch; a hidden layer keeps every size, so the observer reports nothing more (spec §4.4).
      if (resized) {
        for (const layer of layersIn(session)) layer.toggleAttribute('data-stale', true);
      }
      // In the next frame, never inside this delivery: the redraw a measurement asks for changes
      // sizes this observer watches, which the browser reports as a loop it could not finish.
      if (moved) later(session, state);
    });
    for (const element of wanted) {
      if (state.observed.has(element)) continue;
      state.observed.add(element);
      state.observer.observe(element);
    }
    state.fonts ??= watchFonts(session, state);
  };

  /** Measures in the next frame, once however often it is asked. */
  const later = (session: Session, state: GridState) => {
    if (state.frame !== undefined) return;
    state.frame = measureSoon(session.host.root(), () => {
      state.frame = undefined;
      measure(session);
    });
  };

  /**
   * Measures again once fonts load, as Grid's own fitting does: a font that lands widens a date
   * without changing a size the observer watches, and the marks after it would overlap it.
   *
   * @returns Stops listening
   */
  const watchFonts = (session: Session, state: GridState): (() => void) => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (!fonts) return () => {};
    // `ready` is a promise, which nothing cancels: a late one finds the listener stopped.
    let active = true;
    const loaded = () => {
      if (active) later(session, state);
    };
    void fonts.ready?.then(loaded);
    fonts.addEventListener?.('loadingdone', loaded);
    return () => {
      active = false;
      fonts.removeEventListener?.('loadingdone', loaded);
    };
  };

  const measure = (session: Session) => {
    const state = states.get(session);
    if (!state) return;
    state.moreRowsDrawn = state.moreRows;
    const root = session.host.root();
    const input = state.input;
    const container = root?.querySelector('.grid-container');
    if (!root || !input || !container || session.host.calendar().view !== 'grid') {
      stop(state);
      return;
    }
    const bodies = byColumn(
      [...container.children].filter((element) => element.classList.contains('grid-day-body')),
    );
    // Every box below in layout pixels, whatever transform draws the card scaled.
    const scale = layoutScale(container as HTMLElement);
    const laid = (box: DOMRect) =>
      scale === 1
        ? box
        : new DOMRect(box.x / scale, box.y / scale, box.width / scale, box.height / scale);
    const headers = byColumn([...container.querySelectorAll('.grid-head .grid-day-header')]);
    const watched: Element[] = [];
    let changed = false;
    const drawing = container.querySelector(DRAWN_EVENT) !== null;
    const scroller = root.querySelector<HTMLElement>('.content-container');
    const area = `${scroller?.offsetWidth}x${scroller?.offsetHeight}`;
    state.days.forEach((day, column) => {
      const times = state.timed[column];
      const body = bodies.get(column);
      if (!day || !times || times.slotted.length === 0 || !body) return;
      watched.push(body);
      const frame = laid(body.getBoundingClientRect());
      const layer = root.querySelector(`.todo-grid-day[data-column="${column}"]`);
      const blocks = [...body.querySelectorAll('.event')].filter((element) =>
        drawing ? !element.closest(DRAWN_EVENT) : !element.matches('[data-move-origin]'),
      );
      // A new event that opens a band row squeezes the hours of a card with a height of its own, and
      // a marker that no longer fits for that would open another under the press. The card's area
      // keeps its size then, so what else makes the hours shorter, as a phone turned under the add
      // form, is measured.
      const events = blocks.map((element) => element.getAttribute('style')).join('|');
      const was = state.placed.get(day.key);
      const held = drawing && was?.sig === times.sig && was.events === events && was.area === area;
      const obstacles = blocks
        .map((element) => within(laid(element.getBoundingClientRect()), frame))
        .filter((box) => box.bottom > box.top && box.right > box.left);
      // Each marker's box as the browser draws it, off its probe: its top an event block's at its
      // minute, its edges its lane's, whichever way the day runs, its height the marker's own.
      const boxes = [...(layer?.querySelectorAll<HTMLElement>('.todo-grid-probe') ?? [])].map(
        (element) => {
          const box = element.firstElementChild ?? element;
          return {
            key: element.dataset.key,
            box,
            at: within(laid(box.getBoundingClientRect()), frame),
          };
        },
      );
      const probes = new Map(boxes.map(({ key, at }) => [key, at] as const));
      const heightOf = (at: { top: number; bottom: number } | undefined) =>
        at && at.bottom > at.top ? at.bottom - at.top : undefined;
      // A size that changes what the browser draws them at, the font's through an em, is measured
      // again: the marker's height, and its clearance's.
      for (const element of layer?.querySelectorAll(PROBE_PARTS) ?? []) {
        watched.push(element);
      }
      const drawn = boxes[0];
      const height = heightOf(drawn?.at) ?? 0;
      const plan = placeMarkers({
        height: frame.height,
        width: frame.width,
        startMin: input.startMin,
        endMin: input.endMin,
        markerHeight:
          height > 0
            ? height
            : markerHeight(drawn ? parseFloat(getComputedStyle(drawn.box).fontSize) : NaN),
        obstacles,
        todos: times.slotted.map(({ todo, lane }) => {
          const box = probes.get(todo.row.key);
          return {
            id: todo.row.key,
            minute: todo.minute!,
            top: box?.top ?? NaN,
            left: box?.left ?? 0,
            right: box?.right ?? 0,
            // Its own, which its list's scale sets (backlog item 680), not the first probe's.
            height: heightOf(box),
            across: lane < 0 && input.lanes.length > 0,
          };
        }),
      });
      if (held) return;
      const same = was?.sig === times.sig && samePlan(was.plan, plan);
      state.placed.set(day.key, { sig: times.sig, events, area, plan });
      if (!same) changed = true;
    });
    // The overdue entry takes the slot beside today's number, or a second line under the dates.
    const marks = [...root.querySelectorAll<HTMLElement>('.todo-grid-mark')];
    const buttons = new Map<Element, DateButton>();
    if (marks.length > 0) {
      const place: MarkPlace[] = [];
      const inline: number[] = [];
      const block: number[] = [];
      let under = 0;
      for (const element of marks) {
        const column = Number(element.dataset.column);
        const header = headers.get(column);
        const date = header?.querySelector<HTMLElement>('.column-date-content');
        if (!header || !date) continue;
        watched.push(header);
        // Its width on one line: on the second line it wraps within its column, and its narrower
        // box there must not bring it back up. Watched, since a font or a theme can widen it with
        // nothing redrawn.
        watched.push(element, ...element.children);
        const pieces = [...element.children].map(
          (part) => laid(part.getBoundingClientRect()).width,
        );
        const box = laid(element.getBoundingClientRect());
        const width = Math.max(
          box.width,
          element.scrollWidth,
          pieces.reduce((sum, piece) => sum + piece, 0),
        );
        const cell = laid(header.getBoundingClientRect());
        const rtl = getComputedStyle(header).direction === 'rtl';
        const found = placeDateMark(cell, date, width, box.height, rtl, laid);
        watched.push(...found.parts);
        if (found.button !== undefined) buttons.set(date, found.button);
        if (found.place === 'date') {
          place[column] = 'date';
          inline[column] = found.inline;
          block[column] = found.block;
        } else {
          place[column] = 'below';
          inline[column] = found.inline;
          under = Math.max(
            under,
            laid((header.firstElementChild ?? header).getBoundingClientRect()).height,
          );
        }
      }
      // Every second line at one height: the tallest header's, which the row takes anyway.
      place.forEach((each, column) => {
        if (each === 'below') block[column] = Math.round(under);
      });
      const head: Head = { place, block, inline };
      const same = <T>(a: readonly T[], b: readonly T[]) =>
        a.length === b.length && a.every((value, index) => value === b[index]);
      if (
        !same(head.place, state.head.place) ||
        !same(head.block, state.head.block) ||
        !same(head.inline, state.head.inline)
      ) {
        // A second line, come or gone, moves the band and the hours under the headers.
        const lower = (each: Head) => each.place.some((at) => at === 'below');
        if (lower(head) !== lower(state.head)) state.moved = true;
        state.head = head;
        changed = true;
      }
    } else if (state.head.place.length > 0) {
      if (state.head.place.some((at) => at === 'below')) state.moved = true;
      state.head = NO_HEAD;
      changed = true;
    }
    fitDateButtons(root, buttons);
    observe(session, state, watched);
    for (const layer of layersIn(session)) layer.removeAttribute('data-stale');
    // Drawn anew, they are measured again, and fitted then. A title that comes to stand still, or
    // may move again, is told to the card, which moves them all on one clock.
    if (changed || fitMarkers(layersIn(session))) session.host.requestUpdate();
  };

  /** Each day's marker layer the card draws now. */
  const layersIn = (session: Session) => [
    ...(session.host.root()?.querySelectorAll('.todo-grid-day') ?? []),
  ];

  return {
    leaf,
    composed(session, days) {
      const state = stateOf(session);
      // What the grid draws now is the leaf's to say, where it is asked; nothing is measured else.
      state.input = undefined;
      state.days = [];
      state.timed = [];
      // What moves the band and the plane: the to-dos drawn and their minutes, and a sidebar that
      // takes the entry. An entry that leaves with its last overdue to-do is a status and keeps
      // its row until something moves; one that comes where no row is kept moves the band, once
      // Home Assistant holds its overdue to-do (`entryWanted`). The
      // card hands only the days Grid draws, so a to-do leaving a day before them moves nothing.
      const shown = (state.shown = [...days]);
      const key = shown
        .map(
          (day) =>
            `${day.key}:${day.sidebarOpen ? 's' : ''}:${day.todos
              .map((todo) => `${todo.row.key}@${todo.minute ?? 'd'}`)
              .join(',')}`,
        )
        .join(';');
      const entries = shown.filter(entryWanted).map((day) => day.key);
      if (key !== state.key) {
        state.key = key;
        state.entries = new Set(entries);
        state.moved = true;
      } else if (entries.some((day) => !state.entries.has(day))) {
        state.entries = new Set([...state.entries, ...entries]);
        state.moved = true;
      }
    },
    moved(session) {
      const state = states.get(session);
      if (!state?.moved && !state?.moreMoved) return false;
      state.moved = false;
      state.moreMoved = false;
      return true;
    },
    measure,
    lift,
    holder(session, key) {
      const state = states.get(session);
      const root = session.host.root();
      if (session.host.calendar().view !== 'grid') return null;
      const on = (day: CalendarDay | undefined) => day?.todos.find((todo) => todo.row.key === key);
      if (!state?.shown.some(on)) return null;
      if (!state.input || !state.band || !root) return 'wait';
      const column = state.days.findIndex(on);
      const day = state.days[column];
      const todo = on(day);
      if (!day || !todo) return 'wait';
      const { input } = state;
      // Those across every lane are counted in each, so the first says it.
      const inBand = input.bandInLanes
        ? Math.max(0, input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? ''))
        : column;
      // The band's "+N more" in the day's column, or its lane's (`renderBandMore`).
      const more = () => {
        const button = [...root.querySelectorAll<HTMLElement>('.grid-more')].find(
          (each) =>
            each.style.gridColumn === String(inBand + firstOf(input)) &&
            !each.closest('[aria-hidden]'),
        );
        return button ? { anchor: button } : 'wait';
      };
      if (todo.minute === null || state.lifted?.[column]?.includes(todo)) {
        const pills = [
          ...(state.across?.pills ?? []),
          ...(state.band.columns[inBand]?.pills ?? []),
        ];
        return pills.some((pill) => pill.todo.row.key === key) ? 'wait' : more();
      }
      const times = state.timed[column];
      if (!times?.slotted.some((slot) => slot.todo.row.key === key)) return null;
      const placed = state.placed.get(day.key);
      if (!placed || placed.sig !== times.sig) return 'wait';
      if (placed.plan.hidden.includes(key)) return more();
      const groups = placed.plan.markers.filter((marker) => marker.ids.length > 1);
      const at = groups.findIndex((marker) => marker.ids.includes(key));
      if (at < 0) return 'wait';
      // Drawn in the plan's order, one layer a day.
      const group = root.querySelectorAll<HTMLElement>(
        `.todo-grid-day[data-column="${column}"] .todo-grid-group`,
      )[at];
      return group ? { anchor: group } : 'wait';
    },
  };
}
