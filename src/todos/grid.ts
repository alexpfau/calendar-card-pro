/**
 * Grid's to-dos (spec §4.4): date-only ones as pills in the all-day band, timed ones as one-line
 * markers at their due minute, and each day's mark after its date for what is not drawn. Events are
 * the grid's own and never move: every part is drawn after one of the grid's, in a layer of its
 * own, and a press on any of them is its own (`todo-target`), never a slot's.
 *
 * Where a marker may go is read off the page after each update (`measure`): the plane's height,
 * hence its pitch, and every event's drawn box. A day's timed to-dos are counted in its mark until
 * then, so no marker is ever drawn over an event on a guess, and the measurement asks for a status
 * update when what it finds moved. What Grid draws of the to-dos moving (an item added, removed or
 * re-timed, or the day headers' second line) is the one to-do change Grid refits its events for
 * (`moved`): a check-off or a pending state is drawn as a class and refits nothing.
 */

import type { TemplateResult } from 'lit';

import type { CalendarDay } from './calendar';
import {
  type Box,
  HIT_EXTRA,
  type MarkerPlan,
  type PlacedMarker,
  markerHeight,
  placeMarkers,
  planGridBand,
} from './grid-plan';
import type { TodoKit } from './kit';
import type { DayTodo } from './project';
import type { Session } from './session';
import { dayName } from './text';
import type { TodoGridInput, TodoGridParts } from '../rendering/todo-seam';

/** A day slot a press there never adds on, as every event's is (`activation.ts` › `COVERED`). */
const COVERED = Object.freeze({ kind: 'covered' });

/** The room the marks after a date need beside it: two 24px targets and the gaps around them. */
const MARK_GAP = 4;

/** What Grid's parts take of the calendar's words and presses (`calendar.ts`). */
export interface GridHelpers {
  open(session: Session, todo: DayTodo, anchor: Element, inPanel: boolean): void;
  pressEntry(day: CalendarDay, ev: Event): void;
  overdueWords(session: Session, count: number): string;
  todoPanelName(session: Session): string;
  separator(session: Session): string;
  moreText(session: Session, count: number): string;
  moreParts(session: Session, events: number, todos: number): string;
  denseName(session: Session, todo: DayTodo): string;
  glyph(): unknown;
  /** The lane a list's to-dos are drawn in, by its key, where the list names one (spec §5). */
  laneOf(session: Session, listId: string): string | undefined;
}

/** A day's timed to-dos as one render found them. */
interface Timed {
  /** Those a marker may draw, each with its lane's place, -1 for the whole day. */
  readonly slotted: ReadonlyArray<{ readonly todo: DayTodo; readonly lane: number }>;
  /** Those no lane takes on a laned grid: counted in the day's mark. */
  readonly laneless: number;
  /** What a measurement of them is good for: the hours, the lanes, every to-do's minute and lane. */
  readonly sig: string;
}

/** The day headers' marks, as last measured. */
interface Head {
  /** Whether the marks take a second line under the dates. */
  readonly below: boolean;
  /** Each column's offset from its header's top for a second line, else up from its bottom. */
  readonly block: readonly number[];
  /** Each column's offset from its header's inline start: after its date, else under it. */
  readonly inline: readonly number[];
}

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
        head: { below: false, block: [], inline: [] },
        sizes: new WeakMap(),
        observed: new Set(),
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
    state.observer?.disconnect();
    state.observer = undefined;
    state.observed.clear();
    state.sizes = new WeakMap();
  };

  /** A day's timed to-dos, each in its lane where the grid draws lanes. */
  const timedOf = (session: Session, day: CalendarDay, input: TodoGridInput): Timed => {
    const slotted: Array<{ todo: DayTodo; lane: number }> = [];
    let laneless = 0;
    for (const todo of day.todos) {
      if (todo.minute === null) continue;
      if (input.lanes.length === 0) {
        slotted.push({ todo, lane: -1 });
        continue;
      }
      // On a laned grid a list draws in the lane it names, and nowhere across the others.
      const lane = input.lanes.indexOf(h.laneOf(session, todo.list.id) ?? '');
      if (lane < 0) laneless += 1;
      else slotted.push({ todo, lane });
    }
    const sig = [
      input.startMin,
      input.endMin,
      input.lanes.join(','),
      ...slotted.map(({ todo, lane }) => `${todo.row.key}@${todo.minute}@${lane}`),
    ].join('|');
    return { slotted, laneless, sig };
  };

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /** A to-do's ring and title, as a pill and a marker draw them. */
  const face = (todo: DayTodo, extra?: string) => {
    const overdue = todo.row.due.overdue && !todo.row.done;
    return html`<span class=${todo.row.done ? 'todo-line-ring done' : 'todo-line-ring'}></span>${
        overdue ? html`<span class="todo-line-bang" aria-hidden="true">!</span>` : nothing
      }<span class="todo-grid-title" dir="auto">${todo.row.item.summary}</span>${
        extra ? html`<span class="todo-grid-extra">${extra}</span>` : nothing
      }`;
  };

  const classesOf = (base: string, todo: DayTodo) =>
    `${base} todo-cal todo-target${todo.row.due.overdue && !todo.row.done ? ' todo-overdue' : ''}${
      todo.row.done ? ' todo-completed' : ''
    }`;

  /** A date-only to-do's pill in the band, opening its details. */
  const pill = (day: CalendarDay, todo: DayTodo, column: number, row: number) => {
    const { session } = day;
    return html`<button
      type="button"
      class=${classesOf('todo-grid-pill', todo)}
      style=${`grid-column: ${column + 2}; grid-row: ${row}; --calendar-card-todo-ring: ${todo.list.color}`}
      aria-label=${h.denseName(session, todo)}
      data-todo-day=${day.key}
      data-todo-focus="grid"
      data-key=${todo.row.key}
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        h.open(session, todo, ev.currentTarget as Element, false);
      }}
      .calendarCardDaySlot=${COVERED}
    >
      ${face(todo)}
    </button>`;
  };

  /** Today's overdue entry in the band's first free row: a button where it routes (spec §4.1). */
  const entryPill = (day: CalendarDay, column: number, row: number) => {
    const { session } = day;
    const words = h.overdueWords(session, day.overdue);
    const style = `grid-column: ${column + 2}; grid-row: ${row}`;
    const inner = html`${h.glyph()}<span class="todo-grid-title"
        >${session.inDirection(words)}</span
      >`;
    return day.route
      ? html`<button
          type="button"
          class="todo-grid-pill todo-grid-entry todo-cal todo-target"
          style=${style}
          aria-label=${session.inDirection(`${words}${h.separator(session)}${h.todoPanelName(session)}`)}
          data-todo-day=${day.key}
          data-todo-focus="entry"
          @click=${(ev: Event) => h.pressEntry(day, ev)}
          .calendarCardDaySlot=${COVERED}
        >
          ${inner}
        </button>`
      : html`<span
          class="todo-grid-pill todo-grid-entry todo-cal"
          style=${style}
          data-todo-day=${day.key}
          >${inner}</span
        >`;
  };

  /** A day's mark after its date: today's overdue number, and what the day does not draw. */
  const mark = (day: CalendarDay, column: number, count: number, overdue: boolean, head: Head) => {
    const { session } = day;
    const language = session.host.language();
    const block = head.block[column] ?? 0;
    const style = `grid-column: ${column + 2}; grid-row: 2; margin-inline-start: ${
      head.inline[column] ?? 0
    }px; ${head.below ? `margin-block-start: ${block}px` : `margin-block-end: ${block}px`}`;
    const overdueText = session.inDirection(String(day.overdue));
    const overduePart = overdue
      ? day.route
        ? html`<button
            type="button"
            class="todo-grid-overdue todo-target"
            aria-label=${session.inDirection(
              `${h.overdueWords(session, day.overdue)}${h.separator(session)}${h.todoPanelName(session)}`,
            )}
            data-todo-focus="entry"
            @click=${(ev: Event) => h.pressEntry(day, ev)}
            .calendarCardDaySlot=${COVERED}
          >
            ${h.glyph()}<span>${overdueText}</span>
          </button>`
        : html`<span class="todo-grid-overdue"
            >${h.glyph()}<span aria-hidden="true">${overdueText}</span
            ><span class="todo-grid-words"
              >${session.inDirection(h.overdueWords(session, day.overdue))}</span
            ></span
          >`
      : nothing;
    const more = h.moreText(session, count);
    const countPart =
      count > 0
        ? html`<button
            type="button"
            class="todo-grid-more todo-target"
            aria-label=${`${more}${h.moreParts(session, 0, count)}${h.separator(session)}${dayName(day.date, language)}`}
            data-todo-focus="more"
            @click=${(ev: Event) => {
              ev.stopPropagation();
              if (!session.host.inert()) {
                session.host.openDay(day.date, ev.currentTarget as HTMLElement);
              }
            }}
            .calendarCardDaySlot=${COVERED}
          >
            <span class="todo-line-ring"></span><span>${session.inDirection(`+${count}`)}</span>
          </button>`
        : nothing;
    return html`<div
      class=${head.below ? 'todo-grid-mark todo-cal below' : 'todo-grid-mark todo-cal'}
      data-column=${column}
      data-todo-day=${day.key}
      style=${style}
    >
      ${overduePart}${countPart}
    </div>`;
  };

  /** A marker at a to-do's minute, or a collapsed one opening the day's Day Panel. */
  const marker = (
    day: CalendarDay,
    placed: PlacedMarker,
    todos: ReadonlyMap<string, { readonly todo: DayTodo; readonly lane: number }>,
    input: TodoGridInput,
  ) => {
    const { session } = day;
    const first = todos.get(placed.ids[0])!;
    const lanes = Math.max(1, input.lanes.length);
    const pct = ((placed.minute - input.startMin) / (input.endMin - input.startMin)) * 100;
    // As placed: a marker the planner moved down off the plane's top edge keeps that place.
    const top = placed.top <= HIT_EXTRA ? `max(${HIT_EXTRA}px, ${pct}%)` : `${pct}%`;
    const at =
      first.lane < 0
        ? `top: ${top}`
        : `top: ${top}; inset-inline-start: ${(first.lane * 100) / lanes}%; inline-size: ${100 / lanes}%`;
    const style = `${at}; --calendar-card-todo-ring: ${first.todo.list.color}`;
    if (placed.ids.length === 1) {
      return html`<button
        type="button"
        class=${classesOf('todo-grid-marker', first.todo)}
        style=${style}
        aria-label=${h.denseName(session, first.todo)}
        data-todo-day=${day.key}
        data-todo-focus="grid"
        data-key=${first.todo.row.key}
        @click=${(ev: MouseEvent) => {
          ev.stopPropagation();
          h.open(session, first.todo, ev.currentTarget as Element, false);
        }}
        .calendarCardDaySlot=${COVERED}
      >
        ${face(first.todo)}
      </button>`;
    }
    // "Title · +1 more" (spec §4.4), opening the day's Day Panel.
    const more = h.moreText(session, placed.ids.length - 1);
    return html`<button
      type="button"
      class=${classesOf('todo-grid-marker todo-grid-group', first.todo)}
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
      ${face(first.todo, ` · ${more}`)}
    </button>`;
  };

  const leaf = (input: TodoGridInput): TodoGridParts => {
    const days = input.days as ReadonlyArray<CalendarDay | undefined>;
    const first = days.find(Boolean);
    if (!first) return { bandRows: 0, band: nothing, head: nothing, plane: nothing };
    const { session } = first;
    const state = stateOf(session);
    const timed = days.map((day) => (day ? timedOf(session, day, input) : undefined));
    state.input = input;
    state.days = days;
    state.timed = timed;
    const band = planGridBand(
      days.map(
        (day) =>
          day && {
            todos: day.todos.filter((todo) => todo.minute === null),
            entry: day.overdue > 0 && !day.sidebarOpen,
          },
      ),
      input.banners,
      input.maxRows,
    );
    const bandItems: Array<readonly [string, TemplateResult]> = [];
    const marks: TemplateResult[] = [];
    const layers: TemplateResult[] = [];
    days.forEach((day, column) => {
      if (!day) return;
      const plan = band.columns[column]!;
      if (plan.entryRow !== undefined) {
        bandItems.push([`entry-${day.key}`, entryPill(day, column, plan.entryRow)]);
      }
      for (const { todo, row } of plan.pills) {
        bandItems.push([todo.row.key, pill(day, todo, column, row)]);
      }
      const times = timed[column]!;
      const placed = state.placed.get(day.key);
      // Measured for these to-dos, these hours and these lanes, or nothing is drawn yet.
      const markers = placed && placed.sig === times.sig ? placed.plan : undefined;
      const hidden = markers ? markers.hidden.length : times.slotted.length;
      const count = plan.left + times.laneless + hidden;
      const overdue = day.overdue > 0 && plan.entryRow === undefined;
      if (count > 0 || overdue) marks.push(mark(day, column, count, overdue, state.head));
      if (times.slotted.length === 0) return;
      const byId = new Map(times.slotted.map((slot) => [slot.todo.row.key, slot] as const));
      layers.push(
        html`<div
          class="todo-grid-day"
          data-column=${column}
          style=${`grid-column: ${column + 2}; grid-row: 4`}
        >
          ${repeat(
            markers?.markers ?? [],
            (each) => each.ids[0],
            (each) => marker(day, each, byId, input),
          )}
        </div>`,
      );
    });
    return {
      bandRows: band.rows,
      band: repeat(
        bandItems,
        ([key]) => key,
        ([, item]) => item,
      ),
      head: marks,
      plane: layers,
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

  const samePlan = (a: MarkerPlan, b: MarkerPlan) =>
    a.hidden.join() === b.hidden.join() &&
    a.markers.length === b.markers.length &&
    a.markers.every(
      (marker, index) =>
        marker.ids.join() === b.markers[index].ids.join() &&
        marker.minute === b.markers[index].minute,
    );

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
        if (was !== undefined && was !== size) resized = true;
        state.sizes.set(entry.target, size);
      }
      // Until the measurement the markers are not shown, since their places were read at the old
      // pitch; a hidden layer keeps every size, so the observer reports nothing more (spec §4.4).
      if (resized) {
        for (const layer of layersIn(session)) layer.toggleAttribute('data-stale', true);
      }
      // In the next frame, never inside this delivery: the redraw a measurement asks for changes
      // sizes this observer watches, which the browser reports as a loop it could not finish.
      if (moved && state.frame === undefined) {
        state.frame = requestAnimationFrame(() => {
          state.frame = undefined;
          measure(session);
        });
      }
    });
    for (const element of wanted) {
      if (state.observed.has(element)) continue;
      state.observed.add(element);
      state.observer.observe(element);
    }
  };

  const measure = (session: Session) => {
    const state = states.get(session);
    if (!state) return;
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
      const frame = body.getBoundingClientRect();
      const rtl = getComputedStyle(body).direction === 'rtl';
      const layer = root.querySelector(`.todo-grid-day[data-column="${column}"]`);
      const font = layer ? parseFloat(getComputedStyle(layer).fontSize) : NaN;
      const obstacles = [...body.querySelectorAll('.event')]
        .map((element) => within(element.getBoundingClientRect(), frame))
        .filter((box) => box.bottom > box.top && box.right > box.left);
      const lanes = Math.max(1, input.lanes.length);
      const slot = (lane: number) => {
        if (lane < 0) return { left: 0, right: frame.width };
        const start = (frame.width * lane) / lanes;
        const end = (frame.width * (lane + 1)) / lanes;
        return rtl
          ? { left: frame.width - end, right: frame.width - start }
          : { left: start, right: end };
      };
      const plan = placeMarkers({
        height: frame.height,
        width: frame.width,
        startMin: input.startMin,
        endMin: input.endMin,
        markerHeight: markerHeight(font),
        obstacles,
        todos: times.slotted.map(({ todo, lane }) => ({
          id: todo.row.key,
          minute: todo.minute!,
          ...slot(lane),
        })),
      });
      const was = state.placed.get(day.key);
      if (!was || was.sig !== times.sig || !samePlan(was.plan, plan)) {
        state.placed.set(day.key, { sig: times.sig, plan });
        changed = true;
      }
    });
    // The marks right after each date share its line where every column leaves them room, else all
    // take a second line under the dates, measured once for the whole row (spec decision 46).
    const marks = [...root.querySelectorAll<HTMLElement>('.todo-grid-mark')];
    if (marks.length > 0) {
      let below = false;
      const after: number[] = [];
      const start: number[] = [];
      const up: number[] = [];
      let under = 0;
      for (const element of marks) {
        const column = Number(element.dataset.column);
        const header = headers[column];
        const date = header?.querySelector('.column-date-content');
        if (!header || !date) continue;
        watched.push(header);
        const cell = header.getBoundingClientRect();
        const parts = [...date.querySelectorAll('.day, .month')].map((part) =>
          part.getBoundingClientRect(),
        );
        const line = parts.length ? parts : [date.getBoundingClientRect()];
        const rtl = getComputedStyle(header).direction === 'rtl';
        const edge = rtl
          ? cell.right - Math.min(...line.map((box) => box.left))
          : Math.max(...line.map((box) => box.right)) - cell.left;
        const lead = rtl
          ? cell.right - Math.max(...line.map((box) => box.right))
          : Math.min(...line.map((box) => box.left)) - cell.left;
        const width = Math.max(element.getBoundingClientRect().width, element.scrollWidth);
        if (cell.width - edge < width + MARK_GAP) below = true;
        after[column] = Math.round(edge + MARK_GAP);
        start[column] = Math.max(0, Math.round(lead));
        up[column] = Math.max(
          0,
          Math.round(cell.bottom - Math.max(...line.map((box) => box.bottom))),
        );
        under = Math.max(
          under,
          (header.firstElementChild ?? header).getBoundingClientRect().height,
        );
      }
      const head: Head = below
        ? { below, block: up.map(() => Math.round(under)), inline: start }
        : { below, block: up, inline: after };
      const same = (a: readonly number[], b: readonly number[]) =>
        a.length === b.length && a.every((value, index) => value === b[index]);
      if (
        head.below !== state.head.below ||
        !same(head.block, state.head.block) ||
        !same(head.inline, state.head.inline)
      ) {
        if (head.below !== state.head.below) state.moved = true;
        state.head = head;
        changed = true;
      }
    } else if (state.head.below) {
      state.head = { below: false, block: [], inline: [] };
      state.moved = true;
      changed = true;
    }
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
      const key = [...days]
        .map(
          (day) =>
            `${day.key}:${day.overdue > 0 && !day.sidebarOpen ? 'e' : ''}:${day.todos
              .map((todo) => `${todo.row.key}@${todo.minute ?? 'd'}`)
              .join(',')}`,
        )
        .join(';');
      if (key !== state.key) {
        state.key = key;
        state.moved = true;
      }
    },
    moved(session) {
      const state = states.get(session);
      if (!state?.moved) return false;
      state.moved = false;
      return true;
    },
    measure,
  };
}
