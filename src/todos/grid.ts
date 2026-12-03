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
  type Box,
  type MarkerPlan,
  type PlacedMarker,
  markerHeight,
  placeMarkers,
  planGridBand,
  samePlan,
} from './grid-plan';
import type { TodoKit } from './kit';
import type { DayTodo } from './project';
import { ringClicked, ringDown } from './ring';
import type { Session } from './session';
import { dayName } from './text';
import type { TodoGridInput, TodoGridParts } from '../rendering/todo-seam';

/** A day slot a press there never adds on, as every event's is (`activation.ts` › `COVERED`). */
const COVERED = Object.freeze({ kind: 'covered' });

/** What of a probe the measurement watches: its box, the marker's, and its clearance. */
const PROBE_PARTS = '.todo-grid-probe-box, .todo-grid-probe-gap';

/** The gap between the date's line and the overdue entry after it, and after the entry. */
const MARK_GAP = 4;

/** A day's mark and its parts, watched for a size a font or a theme changes. */
const MARK_PARTS = '.todo-grid-mark, .todo-grid-mark > *';

/**
 * Where a part of the date's line draws its text: its box inside its inline padding, which the
 * weather takes as room for its ink and hands back with a negative margin, so its box reaches past
 * its track by as much.
 *
 * @param part - The part
 * @param laid - Takes a box read off the page to layout pixels ({@link layoutScale})
 * @returns Its ink's box, in layout pixels
 */
const inkBox = (part: Element, laid: (box: DOMRect) => DOMRect): DOMRect => {
  const box = laid(part.getBoundingClientRect());
  const style = getComputedStyle(part);
  const left = parseFloat(style.paddingLeft) || 0;
  const right = parseFloat(style.paddingRight) || 0;
  return new DOMRect(box.left + left, box.top, Math.max(0, box.width - left - right), box.height);
};

/**
 * How much a transform on an ancestor scales an element as drawn: its box read off the page over its
 * laid-out width. The full-size overlay grows its frame from a tenth of its size (`overlay.ts` ›
 * `_position`), and no resize reports it, so a measurement taken during the grow, then written back
 * as a margin or a padding, which are layout pixels, would stay that much too small until something
 * else resized (backlog item 591). Every box `measure` reads is divided by it. 1 where nothing is
 * laid out to compare with.
 *
 * @param element - The element, wide enough that its rounded `offsetWidth` errs by a hair
 * @returns The scale
 */
const layoutScale = (element: HTMLElement): number => {
  const laid = element.offsetWidth;
  const drawn = element.getBoundingClientRect().width;
  return laid > 0 && drawn > 0 ? drawn / laid : 1;
};

/** What draws on a day header's date line: its number, its month and its weather. */
const DATE_LINE =
  '.column-date-content > .day, .column-date-content > .month, .column-date-content > .weather';

/** What Grid's parts take of the calendar's words and presses (`calendar.ts`). */
export interface GridHelpers {
  open(session: Session, todo: DayTodo, anchor: Element, inPanel: boolean): void;
  /** A mouse click on a pill's or a marker's ring: its check-off (`ring.ts`). */
  checkRing(session: Session, todo: DayTodo, anchor: Element): void;
  pressEntry(day: CalendarDay, ev: Event): void;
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
  /**
   * Those a marker may draw, each with its lane's place, -1 for the whole day; on a laned grid none
   * whose list no lane drawn takes, which is drawn and counted nowhere (spec §5, amended).
   */
  readonly slotted: ReadonlyArray<{ readonly todo: DayTodo; readonly lane: number }>;
  /** What a measurement of them is good for: the hours, the lanes, every to-do's minute and lane. */
  readonly sig: string;
}

/**
 * Where the overdue entry sits in today's header: after its date's line, the weather giving way for
 * it, or, where the number and the month alone leave it no room, on a second line under the dates.
 */
type MarkPlace = 'date' | 'below';

/** The day headers' marks, as last measured. */
interface Head {
  /** Each column's place for its mark. */
  readonly place: readonly MarkPlace[];
  /** Each column's offset from its header's top for a second line, else up from its bottom. */
  readonly block: readonly number[];
  /** Each column's offset from its header's inline start: after its line, else under it. */
  readonly inline: readonly number[];
}

/** No mark measured yet: each on its date's line. */
const NO_HEAD: Head = { place: [], block: [], inline: [] };

/** One card's Grid, between its render and its measurement. */
interface GridState {
  input?: TodoGridInput;
  days: ReadonlyArray<CalendarDay | undefined>;
  timed: ReadonlyArray<Timed | undefined>;
  /** What was composed last, and whether it moved since the card asked. */
  key?: string;
  moved: boolean;
  placed: Map<string, { readonly sig: string; readonly plan: MarkerPlan }>;
  head: Head;
  observer?: ResizeObserver;
  /** A measurement waiting for the next frame (`observe`). */
  frame?: number;
  /** Stops listening for fonts that load, which change a date's width and no size observed. */
  fonts?: () => void;
  /**
   * The days whose overdue entry keeps its band row while no to-do moves: the last overdue one
   * checked off is a status, which never moves the band (spec §4.4).
   */
  entries: ReadonlySet<string>;
  /** Each day's "+N more" row as the leaf last planned it, and as the page last drew it. */
  moreRows?: string;
  moreRowsDrawn?: string;
  /** Whether the last plan moved a "+N more" from where the page drew it. */
  moreMoved?: boolean;
  /** The dates that keep room at their end for the overdue entry (`measure`). */
  roomed: Set<HTMLElement>;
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
        entries: new Set(),
        roomed: new Set(),
      };
      states.set(session, state);
      session.onRelease(() => stop(state!));
    }
    return state;
  };

  /** Lets go of a card's observer. */
  const stop = (state: GridState) => {
    if (state.frame !== undefined) cancelAnimationFrame(state.frame);
    state.frame = undefined;
    state.fonts?.();
    state.fonts = undefined;
    state.observer?.disconnect();
    state.observer = undefined;
    state.observed.clear();
    state.sizes = new WeakMap();
    giveBack(state, new Set());
  };

  /** Takes the room kept for the overdue entry from every date but these. */
  const giveBack = (state: GridState, keep: ReadonlySet<HTMLElement>) => {
    for (const date of state.roomed) {
      if (keep.has(date)) continue;
      date.style.removeProperty('padding-inline-end');
      date.removeAttribute('data-todo-room');
      state.roomed.delete(date);
    }
  };

  /** A day's timed to-dos, each in its lane where the grid draws lanes. */
  const timedOf = (session: Session, day: CalendarDay, input: TodoGridInput): Timed => {
    const slotted: Array<{ todo: DayTodo; lane: number }> = [];
    for (const todo of day.todos) {
      if (todo.minute === null) continue;
      if (input.lanes.length === 0) {
        slotted.push({ todo, lane: -1 });
        continue;
      }
      // On a laned grid a list draws in the lane it names, and nowhere across the others.
      const lane = input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '');
      if (lane >= 0) slotted.push({ todo, lane });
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
   * A to-do's ring and title, as a pill and a marker draw them, its list's label between them as an
   * event's calendar label leads its title. Grid draws no lane header, so a lane keeps it.
   */
  const face = (session: Session, todo: DayTodo, extra?: string, labeled = true) => {
    const overdue = todo.row.due.overdue && !todo.row.done;
    const label = labeled ? session.label(todo.list) : nothing;
    const bang = overdue ? html`<span class="todo-line-bang" aria-hidden="true">!</span>` : nothing;
    // One binding after the ring, so a pill or marker without a label keeps its markup.
    return html`<span class=${todo.row.done ? 'todo-line-ring done' : 'todo-line-ring'}></span>${
        label === nothing ? bang : html`${bang}<span class="todo-grid-label">${label}</span>`
      }<span class="todo-grid-title" dir="auto">${todo.row.item.summary}</span
      >${extra ? html`<span class="todo-grid-extra">${extra}</span>` : nothing}`;
  };

  const classesOf = (base: string, todo: DayTodo, one = true, unsaved = false) =>
    `${base} todo-cal todo-target${todo.row.due.overdue && !todo.row.done ? ' todo-overdue' : ''}${
      todo.row.done ? ' todo-completed' : ''
    }${one && todo.row.checkable ? ' todo-checkable' : ''}${unsaved ? ' todo-unsaved' : ''}`;

  /** A click on one to-do's pill or marker: its check-off from a mouse on the ring, else details. */
  const pressOne = (session: Session, todo: DayTodo, ev: MouseEvent) => {
    ev.stopPropagation();
    const anchor = ev.currentTarget as Element;
    if (ringClicked(ev)) h.checkRing(session, todo, anchor);
    else h.open(session, todo, anchor, false);
  };

  /** A date-only to-do's pill in the band, opening its details. */
  const pill = (
    day: CalendarDay,
    todo: DayTodo,
    column: number,
    row: number,
    input: TodoGridInput,
  ) => {
    const { session } = day;
    const status = h.denseStatus(session, todo);
    return html`<button
      type="button"
      class=${classesOf('todo-grid-pill', todo, true, !!status)}
      style=${`grid-column: ${column + 2}; grid-row: ${row}; --calendar-card-todo-ring: ${todo.list.ring}${scaledText(todo, input)}`}
      title=${status || nothing}
      aria-label=${h.denseName(session, todo)}
      data-todo-day=${day.key}
      data-todo-focus="grid"
      data-key=${todo.row.key}
      @pointerdown=${(ev: PointerEvent) => ringDown(ev)}
      @click=${(ev: MouseEvent) => pressOne(session, todo, ev)}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(session, todo)}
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
   * Today's overdue entry after its date, where the band has no row for it: on the date's line,
   * after the weather, which gives way for it (`measure`).
   */
  const mark = (day: CalendarDay, column: number, head: Head) => {
    const { session } = day;
    const block = head.block[column] ?? 0;
    const inline = head.inline[column] ?? 0;
    const below = head.place[column] === 'below';
    // On the second line it wraps within its own column, never over the next day's.
    const style = `grid-column: ${column + 2}; grid-row: 2; margin-inline-start: ${inline}px; ${
      below
        ? `margin-block-start: ${block}px; max-inline-size: calc(100% - ${inline}px)`
        : `margin-block-end: ${block}px`
    }`;
    const overdueText = session.inDirection(String(day.overdue));
    // Its place held while its last overdue to-do's check-off is not yet confirmed: the mark keeps
    // its width, so the date's line keeps its room for it within the window.
    const part =
      day.overdue === 0
        ? html`<span class="todo-grid-overdue todo-grid-held" aria-hidden="true"
            >${h.glyph()}<span>${session.inDirection(String(Math.max(day.settled, 1)))}</span></span
          >`
        : html`<button
            type="button"
            class="todo-grid-overdue todo-target"
            aria-haspopup="dialog"
            aria-label=${session.inDirection(h.overdueWords(session, day.overdue))}
            data-todo-focus="entry"
            @click=${(ev: Event) => h.pressEntry(day, ev)}
            .calendarCardDaySlot=${COVERED}
          >
            ${h.glyph()}<span>${overdueText}</span>
          </button>`;
    return html`<div
      class=${below ? 'todo-grid-mark todo-cal below' : 'todo-grid-mark todo-cal'}
      data-column=${column}
      data-todo-day=${day.key}
      style=${style}
    >
      ${part}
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
      class="todo-grid-at"
      style=${styleText(input.place(column, placed.minute, first.lane))}
    >
      ${markerButton(day, placed, todos, input)}
    </div>`;
  };

  /** A marker's button: one to-do's, or a collapsed one's. */
  const markerButton = (
    day: CalendarDay,
    placed: PlacedMarker,
    todos: ReadonlyMap<string, { readonly todo: DayTodo; readonly lane: number }>,
    input: TodoGridInput,
  ) => {
    const { session } = day;
    const first = todos.get(placed.ids[0])!;
    // A collapsed marker is its first to-do's box, as its probe measured it.
    const style = `--calendar-card-todo-ring: ${first.todo.list.ring}${scaledText(first.todo, input)}`;
    if (placed.ids.length === 1) {
      const status = h.denseStatus(session, first.todo);
      return html`<button
        type="button"
        class=${classesOf('todo-grid-marker', first.todo, true, !!status)}
        style=${style}
        title=${status || nothing}
        aria-label=${h.denseName(session, first.todo)}
        data-todo-day=${day.key}
        data-todo-focus="grid"
        data-key=${first.todo.row.key}
        @pointerdown=${(ev: PointerEvent) => ringDown(ev)}
        @click=${(ev: MouseEvent) => pressOne(session, first.todo, ev)}
        .calendarCardDaySlot=${COVERED}
      >
        ${face(session, first.todo)}
      </button>`;
    }
    // "Title · +1 more" (spec §4.4), opening the day's Day Panel.
    const more = h.moreText(session, placed.ids.length - 1);
    return html`<button
      type="button"
      class=${classesOf('todo-grid-marker todo-grid-group', first.todo, false)}
      style=${style}
      aria-label=${`${first.todo.row.item.summary} · ${more}${h.moreParts(session, 0, placed.ids.length)}${h.separator(session)}${dayName(day.date, session.host.language())}`}
      data-todo-day=${day.key}
      data-todo-focus="grid"
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        if (!session.host.inert()) session.host.openDay(day.date, ev.currentTarget as HTMLElement);
      }}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(
        session,
        first.todo,
        ` · ${more}`,
        // A collapsed marker names its first to-do and counts the rest, so a label would claim all
        // of them for one list; it carries one only where they all are that list's.
        placed.ids.every((id) => todos.get(id)?.todo.list.id === first.todo.list.id),
      )}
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
    const { session } = first;
    const state = stateOf(session);
    const timed = days.map((day) => (day ? timedOf(session, day, input) : undefined));
    state.input = input;
    state.days = days;
    state.timed = timed;
    // Each day's markers, measured for these to-dos, these hours and these lanes, or none yet.
    const measured = days.map((day, column) => {
      const placed = day && state.placed.get(day.key);
      return placed && placed.sig === timed[column]!.sig ? placed.plan : undefined;
    });
    const band = planGridBand(
      days.map(
        (day, column) =>
          day && {
            todos: day.todos.filter((todo) => todo.minute === null),
            entry: entryWanted(day) || (state.entries.has(day.key) && !day.sidebarOpen),
            // What the plane does not draw, once it is measured: until then none is known hidden.
            extra: measured[column]?.hidden.length ?? 0,
          },
      ),
      input.banners,
      input.maxRows,
      input.reserved,
    );
    // A "+N more" that opens or leaves a band row moves the hours, as a pill does: told against
    // what the page last drew, so the last plan of a render decides.
    state.moreRows = band.columns.map((column) => column?.more?.row ?? 0).join();
    state.moreMoved = state.moreRowsDrawn !== undefined && state.moreRows !== state.moreRowsDrawn;
    const bandItems: Array<readonly [string, TemplateResult]> = [];
    const marks: TemplateResult[] = [];
    const layers: Array<readonly [string, TemplateResult]> = [];
    days.forEach((day, column) => {
      if (!day) return;
      const plan = band.columns[column]!;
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
      if (day.entryPlace && plan.entryRow === undefined) marks.push(mark(day, column, state.head));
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
      bandRows: band.rows,
      band: repeat(
        bandItems,
        ([key]) => key,
        ([, item]) => item,
      ),
      head: marks,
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
    state.observer ??= new ResizeObserver((entries) => {
      // An element's first report, which comes as it is first watched, is its size to compare
      // with: the measurement that began watching it has just read it. Measured again all the
      // same, in case it moved in between, but nothing is hidden for it.
      let moved = false;
      let resized = false;
      for (const entry of entries) {
        const size = `${entry.contentRect.width}x${entry.contentRect.height}`;
        const was = state.sizes.get(entry.target);
        if (was !== size) moved = true;
        // A probe's size, which a font changes, moves the markers with it as drawn; measured again,
        // they are not hidden for it, which would take the focus from one. Nor for a date's part
        // or a mark's, which move only a day's mark.
        if (
          was !== undefined &&
          was !== size &&
          !entry.target.matches(PROBE_PARTS) &&
          !entry.target.matches(DATE_LINE) &&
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
    state.frame = requestAnimationFrame(() => {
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
    const bodies = [...container.children].filter((element) =>
      element.classList.contains('grid-day-body'),
    );
    // Every box below in layout pixels, whatever transform draws the card scaled.
    const scale = layoutScale(container as HTMLElement);
    const laid = (box: DOMRect) =>
      scale === 1
        ? box
        : new DOMRect(box.x / scale, box.y / scale, box.width / scale, box.height / scale);
    const headers = [...(container.querySelector('.grid-head')?.children ?? [])].filter((element) =>
      element.classList.contains('grid-day-header'),
    );
    const watched: Element[] = [];
    let changed = false;
    state.days.forEach((day, column) => {
      const times = state.timed[column];
      const body = bodies[column];
      if (!day || !times || times.slotted.length === 0 || !body) return;
      watched.push(body);
      const frame = laid(body.getBoundingClientRect());
      const layer = root.querySelector(`.todo-grid-day[data-column="${column}"]`);
      const obstacles = [...body.querySelectorAll('.event')]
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
        todos: times.slotted.map(({ todo }) => {
          const box = probes.get(todo.row.key);
          return {
            id: todo.row.key,
            minute: todo.minute!,
            top: box?.top ?? NaN,
            left: box?.left ?? 0,
            right: box?.right ?? 0,
            // Its own, which its list's scale sets (backlog item 680), not the first probe's.
            height: heightOf(box),
          };
        }),
      });
      const was = state.placed.get(day.key);
      if (!was || was.sig !== times.sig || !samePlan(was.plan, plan)) {
        state.placed.set(day.key, { sig: times.sig, plan });
        changed = true;
      }
    });
    // The overdue entry goes after today's date's line, which keeps room for it at its end: the
    // weather, drawn in the line's flexible track, truncates rather than run under it. Only where the
    // number and the month alone leave it no room does it take a second line under the dates.
    const marks = [...root.querySelectorAll<HTMLElement>('.todo-grid-mark')];
    const roomed = new Set<HTMLElement>();
    if (marks.length > 0) {
      const place: MarkPlace[] = [];
      const inline: number[] = [];
      const block: number[] = [];
      let under = 0;
      for (const element of marks) {
        const column = Number(element.dataset.column);
        const header = headers[column];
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
        const width = Math.max(
          laid(element.getBoundingClientRect()).width,
          element.scrollWidth,
          pieces.reduce((sum, piece) => sum + piece, 0),
        );
        // Its width and a gap on either side, clear of the weather and of the next day.
        const room = `${Math.ceil(width + 2 * MARK_GAP)}px`;
        if (date.style.getPropertyValue('padding-inline-end') !== room) {
          date.style.setProperty('padding-inline-end', room);
        }
        // Which holds its weather to its track (todo styles), so it truncates there.
        date.toggleAttribute('data-todo-room', true);
        roomed.add(date);
        state.roomed.add(date);
        const cell = laid(header.getBoundingClientRect());
        const rtl = getComputedStyle(header).direction === 'rtl';
        // The date's line is its number, its month and its weather: a mark after the month alone
        // was drawn over the weather. A part drawn empty has no box and takes no room. Each is
        // watched, since the weather can widen in its track and leave the header's size alone.
        const elements = [...date.querySelectorAll(DATE_LINE)];
        watched.push(...elements);
        const parts = elements
          .map((part) => inkBox(part, laid))
          .filter((box) => box.width > 0 && box.height > 0);
        const line = parts.length ? parts : [laid(date.getBoundingClientRect())];
        const edge = rtl
          ? cell.right - Math.min(...line.map((box) => box.left))
          : Math.max(...line.map((box) => box.right)) - cell.left;
        const lead = rtl
          ? cell.right - Math.max(...line.map((box) => box.right))
          : Math.min(...line.map((box) => box.left)) - cell.left;
        if (cell.width - edge >= width + 2 * MARK_GAP) {
          place[column] = 'date';
          inline[column] = Math.round(edge + MARK_GAP);
          block[column] = Math.max(
            0,
            Math.round(cell.bottom - Math.max(...line.map((box) => box.bottom))),
          );
        } else {
          // Off the date's line, which keeps no room for it then.
          roomed.delete(date);
          place[column] = 'below';
          inline[column] = Math.max(0, Math.round(lead));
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
    giveBack(state, roomed);
    observe(session, state, watched);
    for (const layer of layersIn(session)) layer.removeAttribute('data-stale');
    if (changed) session.host.requestUpdate();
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
      const shown = [...days];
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
  };
}
