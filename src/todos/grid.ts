/**
 * Grid's to-dos (spec §4.4): date-only ones as pills in the all-day band, timed ones as one-line
 * markers at their due minute, and what is not drawn counted in the day's "+N more" in the band,
 * which the card draws with the banners it has no row for. Every part is drawn after one of the
 * grid's, in a layer of its own, and a press on any of them is its own (`todo-target`), never a
 * slot's.
 *
 * The card lays the markers out among the day's events, which share the width with them
 * (`marks`, `TodoGridInput.spots`). What it needs for that is their height in minutes, which a font,
 * a list's scale and the height of an hour decide: read off the page after each update (`measure`),
 * and estimated until then. What Grid draws of the to-dos moving (an item added, removed or
 * re-timed, that scale, or the day headers' second line) is the one to-do change Grid refits its
 * events for (`moved`): a check-off or a pending state is drawn as a class and refits nothing.
 */

import type { TemplateResult } from 'lit';

import type { CalendarDay } from './calendar';
import { layoutScale, placeDateMark } from './date-line';
import { canDrag, dueAt, dueStart, sendDue } from './grid-move';
import { type GridBandPlan, markerHeight, planGridBand } from './grid-plan';
import type { TodoGridMove, TodoKit } from './kit';
import { labelPartsOf } from './label-parts';
import { listAvatar } from './list-avatar';
import { assigneesShown, drawsPeople, priorityMarks, priorityShown, slotAvatar } from './people';
import type { DayTodo } from './project';
import { pressedRing, ringChecks, ringClicked, ringDown, ringHover } from './ring';
import type { Session } from './session';
import { countNumber } from './text';
import { Zone } from './zone';
import type {
  TodoGridHours,
  TodoGridInput,
  TodoGridMarks,
  TodoGridParts,
  TodoGridSpot,
} from '../rendering/todo-seam';

/** A day slot a press there never adds on, as every event's is (`activation.ts` › `COVERED`). */
const COVERED = Object.freeze({ kind: 'covered' });

/** What the measurement reads the markers' heights and the hour rule off. */
const PROBES = '.todo-grid-probe-box, .todo-grid-probe-rule';

/** What Grid's parts take of the calendar's words and presses (`calendar.ts`). */
export interface GridHelpers {
  open(session: Session, todo: DayTodo, anchor: Element, inPanel: boolean): void;
  /** A mouse click on a pill's or a marker's ring: its check-off (`ring.ts`). */
  checkRing(session: Session, todo: DayTodo, anchor: Element): void;
  pressEntry(day: CalendarDay, ev: Event): void;
  overdueWords(session: Session, count: number): string;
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
   * Those in the drawn hours, each with its lane's place, -1 for the whole day; on a laned grid none
   * whose list no lane drawn takes, which is drawn and counted nowhere (spec §5, amended).
   */
  readonly slotted: ReadonlyArray<{ readonly todo: DayTodo; readonly lane: number }>;
  /** How many are due outside them. */
  readonly outside: number;
}

/** What the markers' room among the events is worked out from, as last measured. */
interface Scale {
  /** Minutes one pixel of the hours stands for. */
  readonly minutesPerPx: number;
  /** An hour rule's thickness in pixels. */
  readonly rulePx: number;
  /** How wide a day is drawn, in whole pixels. */
  readonly dayPx: number;
  /** A marker's height in pixels, by its list's scale. */
  readonly heights: ReadonlyMap<number, number>;
}

/** The defaults' scale, until the page is measured: an hour of 48 px, a rule of one and a wide day. */
const ASSUMED: Scale = { minutesPerPx: 60 / 48, rulePx: 1, dayPx: Infinity, heights: new Map() };

/** The most a pixel reading may differ and be taken for the same. */
const SAME_PX = 0.05;

/** A Grid title's size until a marker is measured, in pixels: the default, or near it. */
const ASSUMED_FONT_PX = 13;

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
  scale: Scale;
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
  /** The band's plan the leaf last drew: which date-only to-dos have a pill there. */
  band?: GridBandPlan;
  /** Each day's "+N more" row as the leaf last planned it, and as the page last drew it. */
  moreRows?: string;
  moreRowsDrawn?: string;
  /** Whether the last plan moved a "+N more" from where the page drew it. */
  moreMoved?: boolean;
  sizes: WeakMap<Element, string>;
  observed: Set<Element>;
}

/** What Grid's to-dos hand the calendar's parts. */
export interface GridParts {
  /** The days' timed to-dos in the drawn hours, for the card to lay out among their events. */
  readonly marks: (days: TodoGridInput['days'], hours: TodoGridHours) => TodoGridMarks;
  readonly leaf: (input: TodoGridInput) => TodoGridParts;
  /** A card's composed days, as Grid will draw them: notes whether they moved. */
  composed(session: Session, days: Iterable<CalendarDay>): void;
  /** Whether what Grid draws of the to-dos moved since the card last asked. */
  moved(session: Session): boolean;
  /** After the card's update: where its markers and marks go, read off the page. */
  measure(session: Session): void;
  /**
   * Where Grid holds a to-do it draws no pill or marker of its own for: the day's "+N more" that
   * counts it, or the "+N" strip among its events. `wait` until the page has drawn its day; null where Grid draws it alone, or does not draw it.
   */
  holder(session: Session, key: string): { readonly anchor: HTMLElement } | 'wait' | null;
  /**
   * The to-do a press landed on, where it may drag it (`canDrag`): one with a pill or a marker of its
   * own, and not on its ring, where a mouse checks it off.
   */
  lift(session: Session, press: PointerEvent): TodoGridMove | undefined;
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
        scale: ASSUMED,
        head: NO_HEAD,
        sizes: new WeakMap(),
        observed: new Set(),
        entries: new Set(),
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
  };

  /** A day's timed to-dos, each in its lane where the grid draws lanes. */
  const timedOf = (session: Session, day: CalendarDay, input: TodoGridHours): Timed => {
    const slotted: Array<{ todo: DayTodo; lane: number }> = [];
    let outside = 0;
    for (const todo of day.todos) {
      if (todo.minute === null) continue;
      // On a laned grid a list draws in the lane it names, and nowhere across the others.
      const laned = input.lanes.length > 0;
      const lane = laned ? input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '') : -1;
      if (laned && lane < 0) continue;
      if (todo.minute < input.startMin || todo.minute >= input.endMin) outside += 1;
      else slotted.push({ todo, lane });
    }
    return { slotted, outside };
  };

  const marks = (days: TodoGridInput['days'], hours: TodoGridHours): TodoGridMarks => {
    const drawn = days as ReadonlyArray<CalendarDay | undefined>;
    const { minutesPerPx, rulePx, dayPx } = scaleOf(drawn.find(Boolean)?.session);
    return {
      minutesPerPx,
      rulePx,
      dayPx,
      days: drawn.map((day) => {
        const slotted = day ? timedOf(day.session, day, hours).slotted : [];
        return day && slotted.length
          ? slotted.map(({ todo, lane }) => ({
              key: todo.row.key,
              title: todo.row.item.summary,
              minute: todo.minute!,
              lane,
              height: heightOf(day.session, todo),
            }))
          : undefined;
      }),
    };
  };

  /** The scale a card's markers were last measured at. */
  const scaleOf = (session: Session | undefined): Scale =>
    (session && states.get(session)?.scale) ?? ASSUMED;

  /** A to-do's marker's height, estimated until one at its list's scale is measured. */
  const heightOf = (session: Session, todo: DayTodo): number =>
    scaleOf(session).heights.get(todo.list.scale) ??
    markerHeight(ASSUMED_FONT_PX * todo.list.scale);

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
  const face = (session: Session, todo: DayTodo, labeled: boolean) => {
    // An assigned shared to-do's faces take its list's label (backlog item 817, decision D11).
    const who = drawsPeople(session.model()) ? assigneesShown(session, todo.list, todo.row) : [];
    // The faces take the avatar's place, and the list's own label follows either.
    const unassigned = labeled ? listAvatar(session, todo.list.id) : undefined;
    const head = who.length
      ? (slotAvatar(session, who, todo.list.id, unassigned) ?? nothing)
      : (unassigned ?? nothing);
    const own = labeled ? session.label(todo.list) : nothing;
    const label = head === nothing ? own : own === nothing ? head : html`${head}${own}`;
    const priority = priorityShown(todo.list, todo.row);
    // No status mark: an overdue to-do says so in its title's ink, one due earlier today by its
    // place on the hours (decision A33).
    const lead = label === nothing ? nothing : html`<span class="todo-grid-label">${label}</span>`;
    // One binding after the ring, so a pill or marker without a label keeps its markup.
    return html`<span class=${todo.row.done ? 'todo-line-ring done' : 'todo-line-ring'}></span>${
        priority === undefined ? lead : html`${lead}${priorityMarks(session, priority)}`
      }<span class="todo-grid-title" dir="auto">${todo.row.item.summary}</span>`;
  };

  /**
   * Whether a pill leads with what gives way to its title (`utils/month-line-fit.ts` in the card):
   * its list's avatar, or the faces in its place, and its list's label, whose tags, icons and
   * pictures give way and whose words the card leaves be (A24).
   */
  const givesWay = (session: Session, todo: DayTodo, labeled: boolean) =>
    (drawsPeople(session.model()) && assigneesShown(session, todo.list, todo.row).length > 0) ||
    (labeled &&
      (listAvatar(session, todo.list.id) !== undefined ||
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
      data-todo-focus=${todo.row.adding ? nothing : 'grid'}
      data-key=${todo.row.key}
      data-add-draft=${todo.row.adding ? '' : nothing}
      aria-hidden=${todo.row.adding ? 'true' : nothing}
      ?inert=${todo.row.adding}
      data-gives-way=${givesWay(session, todo, input.showLabels) ? '' : nothing}
      @pointerdown=${ringDown}
      @pointermove=${ringHover}
      @pointerleave=${ringHover}
      @click=${(ev: MouseEvent) => pressOne(session, todo, ev)}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(session, todo, input.showLabels)}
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
   * Today's overdue entry beside the day number, where the band has no row for it (`measure`).
   */
  const mark = (day: CalendarDay, column: number, head: Head) => {
    const { session } = day;
    const block = head.block[column] ?? 0;
    const inline = head.inline[column] ?? 0;
    const below = head.place[column] === 'below';
    // Anchor from the row's start: a second line stretches the row, not the date slot.
    const style = `grid-column: ${column + 2}; grid-row: 2; margin-inline-start: ${inline}px; margin-block-start: ${block}px; ${
      below ? `max-inline-size: calc(100% - ${inline}px)` : ''
    }`;
    const count = (value: number) =>
      session.inDirection(countNumber(session.host.language(), value));
    // Keep the target's width and position until the last overdue check-off is confirmed.
    const part =
      day.overdue === 0
        ? html`<span class="todo-grid-overdue todo-grid-held" aria-hidden="true"
            >${h.glyph()}<span>${count(Math.max(day.settled, 1))}</span></span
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
            ${h.glyph()}<span>${count(day.overdue)}</span>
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

  /** A marker's place, and its height, which holds it above the end of the drawn hours. */
  const placeText = (session: Session, todo: DayTodo, style: Readonly<Record<string, string>>) =>
    styleText({
      ...style,
      '--calendar-card-grid-block-min-height': `${heightOf(session, todo)}px`,
    });

  /**
   * A marker at a to-do's minute, where the card laid it out: an event block's place at its minute,
   * in the font the day's event blocks have, so its top resolves as theirs does, the marker inside it
   * drawn in the events' own size.
   */
  const marker = (
    day: CalendarDay,
    todo: DayTodo,
    lane: number,
    spot: Extract<TodoGridSpot, { style: unknown }>,
    input: TodoGridInput,
  ) => {
    const { session } = day;
    const status = h.denseStatus(session, todo);
    return html`<div
      class="todo-grid-at"
      data-lane=${input.lanes[lane] ?? nothing}
      data-raised=${spot.raised ? '' : nothing}
      style=${placeText(session, todo, spot.style)}
    >
      <button
        type="button"
        class=${classesOf('todo-grid-marker', todo, true, !!status)}
        style=${`--calendar-card-todo-ring: ${todo.list.ring}${scaledText(todo, input)}`}
        title=${status || nothing}
        aria-label=${h.denseName(session, todo)}
        data-todo-day=${day.key}
        data-todo-focus=${todo.row.adding ? nothing : 'grid'}
        data-key=${todo.row.key}
        data-add-draft=${todo.row.adding ? '' : nothing}
        aria-hidden=${todo.row.adding ? 'true' : nothing}
        ?inert=${todo.row.adding}
        data-gives-way=${givesWay(session, todo, input.showLabels) ? '' : nothing}
        @pointerdown=${ringDown}
        @pointermove=${ringHover}
        @pointerleave=${ringHover}
        @click=${(ev: MouseEvent) => pressOne(session, todo, ev)}
        .calendarCardDaySlot=${COVERED}
      >
        ${face(session, todo, input.showLabels)}
      </button>
    </div>`;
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
   * A marker's box at each scale the lists drawn have, and an hour rule's thickness, unseen: what
   * the measurement reads, whether or not a marker of that scale is drawn.
   */
  const probes = (timed: ReadonlyArray<Timed | undefined>, input: TodoGridInput) => {
    const scales = new Map(
      timed
        .flatMap((day) => day?.slotted ?? [])
        .map(({ todo }) => [todo.list.scale, todo] as const),
    );
    return html`<div class="todo-grid-probes" aria-hidden="true">
      ${[...scales].map(
        ([scale, todo]) =>
          html`<span
            class="todo-grid-probe-box"
            data-scale=${scale}
            style=${scaledText(todo, input).slice(2) || nothing}
          ></span>`,
      )}<span class="todo-grid-probe-rule"></span>
    </div>`;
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
    const band = planGridBand(
      days.map(
        (day, column) =>
          day && {
            todos: day.todos.filter((todo) => todo.minute === null),
            entry: entryWanted(day) || (state.entries.has(day.key) && !day.sidebarOpen),
            extra: timed[column]!.outside,
          },
      ),
      input.banners,
      input.maxRows,
      input.reserved,
    );
    // A "+N more" that opens or leaves a band row moves the hours, as a pill does: told against
    // what the page last drew, so the last plan of a render decides.
    state.band = band;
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
      // The entry after the date where it has its place and no band row, drawn or held unseen.
      if (day.entryPlace && plan.entryRow === undefined) marks.push(mark(day, column, state.head));
      if (times.slotted.length === 0) return;
      layers.push([
        day.key,
        html`<div
          class="todo-grid-day"
          data-column=${column}
          style=${`grid-column: ${column + 2}; grid-row: 4`}
        >
          ${layers.length === 0 ? probes(timed, input) : nothing}
          ${repeat(
            times.slotted,
            ({ todo }) => todo.row.key,
            ({ todo, lane }) => {
              const spot = input.spots[column]?.get(todo.row.key);
              return spot && 'style' in spot ? marker(day, todo, lane, spot, input) : nothing;
            },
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

  /**
   * A to-do a drag carries, as a pill or a marker draws it, but nothing in it takes a press: the
   * card paints it over what is beneath, rings it and says its time (`.grid-new-event`).
   */
  const carried = (
    session: Session,
    base: 'todo-grid-pill' | 'todo-grid-marker',
    todo: DayTodo,
    input: TodoGridInput,
    place = '',
  ) =>
    html`<div
      class=${`${classesOf(base, todo, false)} grid-carried`}
      style=${`${place}--calendar-card-todo-ring: ${todo.list.ring}${scaledText(todo, input)}`}
    >
      ${face(session, todo, input.showLabels)}
    </div>`;

  const lift = (session: Session, press: PointerEvent): TodoGridMove | undefined => {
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
    const row = state.band?.columns[from]?.pills.find((pill) => pill.todo.row.key === key)?.row;
    return {
      key,
      ...due,
      draw(at, column) {
        const input = state.input;
        if (!input) return nothing;
        if (due.allDay) {
          const place = `grid-column: ${column + 2}; grid-row: ${row ?? 1}; `;
          return carried(session, 'todo-grid-pill', todo, input, place);
        }
        const lane = input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '');
        const place = input.place(column, Zone.hours(at) * 60 + Zone.minutes(at), lane);
        if (!place) return nothing;
        return html`<div class="todo-grid-at" style=${placeText(session, todo, place)}>
          ${carried(session, 'todo-grid-marker', todo, input)}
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
            sendDue(session, todo.row, to, was, (result) => {
              if (result !== 'moved') undone(result);
            }),
          );
      },
    };
  };

  //---------------------------------------------------------------------------
  // MEASURING
  //---------------------------------------------------------------------------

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
      // same, in case it moved in between.
      let moved = false;
      for (const entry of entries) {
        const size = `${entry.contentRect.width}x${entry.contentRect.height}`;
        const was = state.sizes.get(entry.target);
        if (was !== size) moved = true;
        state.sizes.set(entry.target, size);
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
    // The room a marker takes among the events, which the card lays out by: how tall it is drawn at
    // each list's scale, and how many minutes that is, where the hours stretch or shrink.
    const boxes = [...root.querySelectorAll<HTMLElement>('.todo-grid-probe-box')];
    const body = container.querySelector<HTMLElement>(':scope > .grid-day-body');
    const plane = body && laid(body.getBoundingClientRect());
    const hours = plane?.height ?? 0;
    if (body && boxes.length > 0 && hours > 0) {
      watched.push(body, ...root.querySelectorAll(PROBES));
      const tall = (element: Element) => laid(element.getBoundingClientRect()).height;
      const rule = root.querySelector('.todo-grid-probe-rule');
      const scaleNow: Scale = {
        minutesPerPx: (input.endMin - input.startMin) / hours,
        rulePx: rule ? tall(rule) : 0,
        dayPx: Math.round(plane!.width),
        heights: new Map(boxes.map((box) => [Number(box.dataset.scale), tall(box)])),
      };
      if (!sameScale(state.scale, scaleNow, hours)) {
        state.scale = scaleNow;
        state.moved = true;
        changed = true;
      }
    }
    // The overdue entry takes the slot beside today's number, or a second line under the dates.
    const marks = [...root.querySelectorAll<HTMLElement>('.todo-grid-mark')];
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
    observe(session, state, watched);
    if (changed) session.host.requestUpdate();
  };

  /** Whether two scales lay the markers out alike, a hair's breadth over the hours aside. */
  const sameScale = (was: Scale, now: Scale, hours: number) =>
    Math.abs(was.minutesPerPx / now.minutesPerPx - 1) * hours < SAME_PX &&
    Math.abs(was.rulePx - now.rulePx) < SAME_PX &&
    was.dayPx === now.dayPx &&
    [...now.heights].every(
      ([scale, height]) =>
        Math.abs((was.heights.get(scale) ?? markerHeight(ASSUMED_FONT_PX * scale)) - height) <
        SAME_PX,
    );

  return {
    marks,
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
    lift,
    holder(session, key) {
      const state = states.get(session);
      const root = session.host.root();
      if (session.host.calendar().view !== 'grid') return null;
      if (!state?.input || !state.band || !root) return 'wait';
      const column = state.days.findIndex((day) => day?.todos.some((todo) => todo.row.key === key));
      const day = state.days[column];
      if (!day) return 'wait';
      const todo = day.todos.find((each) => each.row.key === key)!;
      // The band's "+N more" in the day's column, after the hour axis (`renderBandMore`).
      const more = () => {
        const button = [...root.querySelectorAll<HTMLElement>('.grid-more')].find(
          (each) => each.style.gridColumn === String(column + 2),
        );
        return button ? { anchor: button } : 'wait';
      };
      if (todo.minute === null) {
        const pills = state.band.columns[column]?.pills ?? [];
        return pills.some((pill) => pill.todo.row.key === key) ? null : more();
      }
      const { startMin, endMin } = state.input;
      if (todo.minute < startMin || todo.minute >= endMin) return more();
      const spot = state.input.spots[column]?.get(key);
      if (!spot || !('strip' in spot)) return null;
      const body = [...root.querySelectorAll('.grid-day-body')][column];
      const strip = body?.querySelectorAll<HTMLElement>('.grid-event-overflow')[spot.strip];
      return strip ? { anchor: strip } : 'wait';
    },
  };
}
