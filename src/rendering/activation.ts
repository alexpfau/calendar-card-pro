/**
 * Marks a rendered event as a tap target of the card's gesture recognizer.
 *
 * The card's gestures live on `ha-card`, which captures the pointer on `pointerdown` so a
 * hold survives the finger slipping past the card's edge. That capture also retargets the
 * `click` a browser derives from the gesture to `ha-card`, so an event cannot recognize its
 * own taps: the recognizer reads which event the pointer landed on from the pointer-down's
 * composed path, and decides at pointer-up whether the gesture was a tap on it, a tap on the
 * card or a hold. An event therefore stops nothing. It only carries what it is, under a
 * property the recognizer looks for, plus the role and tab stop that make it a button and
 * the reference to its day's header that describes it.
 *
 * Days are marked the same way, for adding an event where a press lands (`DaySlot`): each
 * view's day element says which day it is, a grid body which hours it spans, and every
 * event that it covers the day beneath it.
 */

import * as Constants from '../config/constants';
import * as Types from '../config/types';
import { getLocalDateKey } from '../utils/dates';

/** What a tap on one rendered event acts on. */
export interface EventTapTarget {
  /** The rendered event. */
  readonly event: Types.CalendarEventData;
  /** The accent color it is drawn in, which Home Assistant's detail dialog is handed. */
  readonly color: string | undefined;
}

/**
 * A rendered element that may carry a tap target.
 *
 * The property is set through a Lit property binding, so it leaves no trace in the markup:
 * with taps off the DOM is exactly what it was without the feature.
 */
export interface TappableEventElement extends Element {
  calendarCardEventTap?: EventTapTarget;
}

/** A row of List or an entry of Summary, with the event it draws, whether or not a press opens that. */
export interface DrawnEventElement extends Element {
  calendarCardEvent?: Types.CalendarEventData;
}

/**
 * The tap target one rendered event carries, or undefined to leave it inert.
 *
 * Undefined keeps the event's markup exactly as it is without the feature: every binding
 * that consumes this resolves to `nothing`, which Lit renders as no attribute at all.
 * Empty-day placeholders are never tap targets; they stand for no event.
 *
 * @param event - The rendered event
 * @param color - The accent color it is drawn in
 * @param tappable - Whether events are tap targets at all
 * @returns The tap target, or undefined
 */
export function eventTapTarget(
  event: Types.CalendarEventData,
  color: string | undefined,
  tappable: boolean,
): EventTapTarget | undefined {
  if (!tappable || event._isEmptyDay) return undefined;
  return { event, color };
}

/**
 * The id a day's header carries while events are tap targets, so each of the day's events
 * can name its day with `aria-describedby`.
 *
 * Two events with the same title and time on different days are otherwise announced
 * identically. The id is only ever drawn while events are tap targets, so the default
 * markup gains nothing. It is unique within the card's shadow root, which is the scope an
 * `aria-describedby` reference resolves in: every view draws one header per day, and the
 * id is the day's own local date.
 *
 * @param timestamp - The day's local midnight, as grouping stamps it
 * @returns The header's id
 */
export function dayLabelId(timestamp: number): string {
  return `calendar-card-day-${getLocalDateKey(new Date(timestamp))}`;
}

/**
 * The tap target a node carries, if it is a tappable event itself.
 *
 * @param node - Any event target
 * @returns Its tap target, or undefined
 */
export function tapTargetOn(node: EventTarget | null | undefined): EventTapTarget | undefined {
  return (node as TappableEventElement | null | undefined)?.calendarCardEventTap;
}

/**
 * The tappable event an input event started on: the element that carries it, and what a tap
 * on it acts on.
 */
export interface EventTapHit {
  /** The rendered event's element, which keeps its identity when the card re-renders. */
  readonly element: EventTarget;
  readonly target: EventTapTarget;
}

/**
 * The tappable event an input event started on, read from its composed path.
 *
 * The walk stops at `boundary`, the element the recognizer listens on, so nothing outside
 * the card can be mistaken for one of its events.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns The event's element and tap target, or undefined when it started on none
 */
export function findEventTap(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): EventTapHit | undefined {
  for (const node of path) {
    if (node === boundary) return undefined;
    const target = tapTargetOn(node);
    if (target) return { element: node, target };
  }
  return undefined;
}

/**
 * The element under a point in a root's tree: what a hit test there finds, which is what a press
 * at that point lands on unless the browser moves it. Chromium's touch adjustment does: it hands
 * a finger's pointer-down to a tap target near the finger while keeping the finger's own
 * position, so the two can disagree (see `_pressPath` in the card).
 *
 * @param root - The card's shadow root
 * @param point - The point, in viewport coordinates
 * @returns The element, null where there is none, or undefined where the root cannot tell
 */
export function elementUnder(root: Node, point: ViewportPoint): Element | null | undefined {
  const find = (root as Partial<DocumentOrShadowRoot>).elementFromPoint;
  if (typeof find !== 'function') return undefined;
  return find.call(root, point.x, point.y);
}

/**
 * The composed path a press on an element would carry, innermost first: the element, its
 * ancestors, and past each shadow root its host, as far as the document.
 *
 * @param element - The element pressed
 * @returns Its path
 */
export function composedPathOf(element: Element): EventTarget[] {
  const path: EventTarget[] = [];
  for (let node: Node | null = element; node;) {
    path.push(node);
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }
  return path;
}

/** The class every link drawn in an event row carries (`open_links`). */
export const ROW_LINK_CLASS = 'event-link';

/**
 * Whether an input event started on a link drawn in an event row, read from its composed path.
 *
 * Such a press is the link's: the browser follows it, and the card arms nothing for it, so a
 * tap on a link never runs the card's tap and a hold never its hold. Stops at `boundary`, like
 * `findEventTap`.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns True when the press began on a row's link
 */
export function startsOnRowLink(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): boolean {
  for (const node of path) {
    if (node === boundary) return false;
    if (
      ((node as Element).localName === 'a' &&
        (node as Element).classList?.contains(ROW_LINK_CLASS)) ||
      (node as Element).classList?.contains(TODO_TARGET_CLASS)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Whether an input event started on the week over a single day (`week-row.ts`), whose dates are
 * buttons of their own.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns True when the press began there
 */
export function startsOnWeek(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): boolean {
  const end = path.indexOf(boundary as EventTarget);
  return path
    .slice(0, end < 0 ? path.length : end)
    .some((node) => (node as Element).classList?.contains('week-row'));
}

/** The buttons among the days that stand for events or days, whose mouse press stays theirs (`keepsMouse`). */
export const STANDS_FOR_MORE =
  '.month-more, .month-day-list-more, .summary-more, .grid-more, .grid-event-overflow-label, ' +
  '.year-often, .year-earlier, .year-dates-open, .year-month-name, .year-unnamed, .year-pill, .columns-pill';

/**
 * Whether an input event started on a button as wide as the days it stands among, which a finger may swipe
 * over as over those: a month's "+N more", and what happens often in Year's Dates.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns True when the press began there
 */
export function startsOnMore(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): boolean {
  const end = path.indexOf(boundary as EventTarget);
  return path
    .slice(0, end < 0 ? path.length : end)
    .some((node) => (node as Element).matches?.(STANDS_FOR_MORE));
}

/**
 * The class every to-do target carries (a check cell, a details button, a dense line, a marker,
 * "+N more"), so a press on one is its own as a row link's is: it never falls through to a
 * day-add, Grid's drag or the card's action (spec §4.1).
 */
export const TODO_TARGET_CLASS = 'todo-target';

//-----------------------------------------------------------------------------
// DAYS
//-----------------------------------------------------------------------------

/**
 * What a press on one rendered element stands for, when a press there may add an event.
 *
 * - `day`: the element is one day's own, and its empty parts add on that day: a list day, a
 *   column-view day column, a grid day header. Where it is one lane's part of a day in a list or
 *   column view drawing lanes, `lane` names the lane, whose calendar a new event starts in.
 * - `time`: a grid day's time area, which adds at the quarter hour under the pointer.
 * - `columns`: space that belongs to no day element, under a short column-view column or in
 *   a grid's all-day band, whose day is the one whose column the pointer is in. `among`
 *   names where those columns are: the element's children, or the day headers in the grid's
 *   head, beside the box holding the band. `allDay` marks the grid's all-day band, where a new
 *   event is all-day.
 * - `covered`: an event, or a grid `+N` block standing for several. It covers the day
 *   beneath it, so a press on it never adds there.
 * - `off`: what names the days rather than being one, standing over them while they scroll
 *   sideways under it: Columns' lane names and the corner over the band (backlog item 663). It
 *   ends the walk even where events are walked past, so neither a day tap nor the card's own
 *   `add-event` reaches the day scrolled beneath.
 * - `rows`: a narrow month's Day List rows, the gaps between them and the room under them
 *   included. It covers the day as an event does, and where a tap on the day runs something, a
 *   press that starts there and misses every row runs nothing at all, not even the card's tap
 *   (`startsAmongRows`): a finger that just missed a row should not open a new event or leave the
 *   page (backlog item 603).
 *
 * Set through a Lit property binding like the tap target, so it leaves no trace in the markup.
 */
export type DaySlot =
  | { readonly kind: 'day'; readonly timestamp: number; readonly lane?: string }
  | {
      readonly kind: 'time';
      readonly timestamp: number;
      /** First minute of the day the area shows, from midnight. */
      readonly startMin: number;
      /** Minute the area ends at, from midnight, exclusive. */
      readonly endMin: number;
      /**
       * The lanes the area is divided among, each an even slice across it in this order, where
       * the grid draws lanes (`lanes`); a press reads which one it fell in (`laneAt`).
       */
      readonly lanes?: ReadonlyArray<string>;
    }
  | {
      readonly kind: 'columns';
      readonly among: 'children' | 'head';
      readonly allDay?: boolean;
      /** The lanes a grid's all-day band is divided among, each an even slice, as an hour's are. */
      readonly lanes?: ReadonlyArray<string>;
    }
  | { readonly kind: 'covered' }
  | { readonly kind: 'rows' }
  | { readonly kind: 'off' };

/** A rendered element that may carry a day slot. */
export interface DaySlotElement extends Element {
  calendarCardDaySlot?: DaySlot;
}

/** The slot every event and `+N` block carries. */
export const COVERED: DaySlot = Object.freeze({ kind: 'covered' });

/** The slot of what names the days, standing over them (`off`). */
export const OFF_DAYS: DaySlot = Object.freeze({ kind: 'off' });

/** The slot of a narrow month's Day List rows (`rows`). */
export const ROWS: DaySlot = Object.freeze({ kind: 'rows' });

/** The slot of a column-view grid, whose day columns are its children. */
export const COLUMNS_AMONG_CHILDREN: DaySlot = Object.freeze({
  kind: 'columns',
  among: 'children',
});

/**
 * The slot of a grid's all-day band, whose day headers are in the grid's head, beside the box
 * holding the band. A new event begun there is all-day.
 */
export const COLUMNS_IN_HEAD: DaySlot = Object.freeze({
  kind: 'columns',
  among: 'head',
  allDay: true,
});

/**
 * The slot of one day's all-day band divided among its lanes: {@link COLUMNS_IN_HEAD}, and a press
 * is in the lane under it.
 *
 * @param lanes - The lanes, in order
 * @returns The slot
 */
export function lanesInHead(lanes: ReadonlyArray<string>): DaySlot {
  return { kind: 'columns', among: 'head', allDay: true, lanes };
}

/**
 * One day's own slot, or one lane's part of it.
 *
 * @param timestamp - The day's local midnight, as grouping stamps it
 * @param lane - The lane's key, for one lane's part of a day in a layout drawing lanes
 * @returns The slot
 */
export function daySlot(timestamp: number, lane?: string): DaySlot {
  return lane === undefined ? { kind: 'day', timestamp } : { kind: 'day', timestamp, lane };
}

/**
 * The slot of one day's time area in a grid.
 *
 * @param timestamp - The day's local midnight
 * @param startMin - First minute the area shows, from midnight
 * @param endMin - Minute it ends at, exclusive
 * @param lanes - The lanes it is divided among, in order, where the grid draws lanes
 * @returns The slot
 */
export function timeSlot(
  timestamp: number,
  startMin: number,
  endMin: number,
  lanes?: ReadonlyArray<string>,
): DaySlot {
  return lanes
    ? { kind: 'time', timestamp, startMin, endMin, lanes }
    : { kind: 'time', timestamp, startMin, endMin };
}

/**
 * The slot a node carries, if any.
 *
 * @param node - Any event target
 * @returns Its slot, or undefined
 */
export function daySlotOn(node: EventTarget | null | undefined): DaySlot | undefined {
  return (node as DaySlotElement | null | undefined)?.calendarCardDaySlot;
}

/** Where a press landed, for adding an event there. */
export interface DayHit {
  /**
   * The day's element: a list day, a column-view day column, a grid header or time area.
   * What the recognizer marks while the press is down, so the day it would add on is washed.
   */
  readonly element: Element;
  /** The day's local midnight. */
  readonly timestamp: number;
  /**
   * The quarter hour under the pointer, in minutes from midnight, for a press in a grid's time
   * area; otherwise undefined. See `minuteAt`.
   */
  readonly minute?: number;
  /** The minutes the time area spans, for a press in one. */
  readonly band?: { readonly startMin: number; readonly endMin: number };
  /** Whether the press was in a grid's all-day band, which adds an all-day event. */
  readonly allDay?: boolean;
  /** Whether the press was on the day's date (`startsOnDate`), which can open the day. */
  readonly date?: boolean;
  /**
   * The lane under the pointer, for a press in a grid's time area divided among lanes, or in one
   * lane's part of a day in a list or column view drawing lanes.
   */
  readonly lane?: string;
}

/** A pointer position in viewport coordinates, as a pointer event carries it. */
export interface ViewportPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The slot a point in a grid's time area falls in: its first minute from midnight, rounded
 * down to the quarter hour (`UI.ADD_SLOT_MINUTES`) on the clock, which is where a new event
 * added there starts.
 *
 * The area's scale is linear in wall-clock minutes from `startMin` to `endMin`, as the
 * blocks in it are placed (`computeEventPlacement` in `utils/grid.ts`). A point on the
 * area's lower edge belongs to its last slot, so an area ending at `24:00` never answers
 * midnight. A point above or below the area is held to it, which is what a drag that leaves
 * the area while it draws an event wants.
 *
 * @param rect - The area's client rect
 * @param y - The pointer's viewport y
 * @param startMin - First minute the area shows
 * @param endMin - Minute it ends at, exclusive
 * @returns The slot's first minute, 0 to 1425
 */
export function minuteAt(
  rect: { top: number; height: number },
  y: number,
  startMin: number,
  endMin: number,
): number {
  const step = Constants.UI.ADD_SLOT_MINUTES;
  const span = endMin - startMin;
  const minute =
    !(rect.height > 0) || !(span > 0)
      ? startMin
      : Math.min(
          endMin - 1,
          startMin + Math.min(1, Math.max(0, (y - rect.top) / rect.height)) * span,
        );
  return Math.min(24 * 60 - step, Math.max(0, Math.floor(minute / step) * step));
}

/**
 * The lane a point in a time area divided among lanes falls in: the slice across the area that
 * holds it, counted from the inline start, so from the right on a right-to-left page.
 *
 * @param rect - The area's client rect
 * @param x - The pointer's viewport x
 * @param lanes - The lanes, in order
 * @param rtl - Whether the area runs right to left
 * @returns The lane's key, or undefined with no lanes
 */
export function laneAt(
  rect: { left: number; width: number },
  x: number,
  lanes: ReadonlyArray<string>,
  rtl: boolean,
): string | undefined {
  if (lanes.length === 0) return undefined;
  const across = rect.width > 0 ? Math.min(1, Math.max(0, (x - rect.left) / rect.width)) : 0;
  const share = rtl ? 1 - across : across;
  return lanes[Math.min(lanes.length - 1, Math.floor(share * lanes.length))];
}

/** The lane of an element divided among lanes that a viewport x falls in ({@link laneAt}). */
const laneUnder = (element: Element, x: number, lanes: ReadonlyArray<string>) =>
  laneAt(element.getBoundingClientRect(), x, lanes, getComputedStyle(element).direction === 'rtl');

/**
 * The day whose column holds a point, among a container's day elements.
 *
 * For space that belongs to no day element. Every view lays its days out as columns, so the
 * day is the one whose element spans the point across, read from the drawn rects rather
 * than from the order of the days, which right to left runs the other way. A day header is
 * preferred over a time area in the same column: a press in a grid's all-day band is on the
 * day, at no hour. Column view also asks the point to be level with or below the column's
 * top, so the row of week numbers above the columns stays the card's.
 *
 * @param candidates - Elements that may carry a day slot
 * @param point - The press
 * @param belowTop - Whether the point must not lie above the column
 * @returns The day's element and slot, or undefined in a gutter or outside every column
 */
function dayInColumnAt(
  candidates: Iterable<Element>,
  point: ViewportPoint,
  belowTop: boolean,
): { element: Element; timestamp: number } | undefined {
  let found: { element: Element; timestamp: number } | undefined;
  for (const element of candidates) {
    const slot = daySlotOn(element);
    if (!slot || (slot.kind !== 'day' && slot.kind !== 'time')) continue;

    const rect = element.getBoundingClientRect();
    if (point.x < rect.left || point.x >= rect.right) continue;
    if (belowTop && point.y < rect.top) continue;

    if (slot.kind === 'day') return { element, timestamp: slot.timestamp };
    found ??= { element, timestamp: slot.timestamp };
  }
  return found;
}

/**
 * The day an input event landed on, and in a grid's time area the hour, read from the
 * pointer-down's composed path and position.
 *
 * Innermost first, so an event, which covers its day, is met before the day around it, and
 * ends the walk with nothing: a press on an event never adds there. A tappable event ends it
 * the same way, carrying the tap marker even where no slot was drawn. With `throughEvents`
 * events are walked past instead, which is how the card's own `add-event` action reads which
 * day a hold on an event was on. Stops at `boundary`, like `findEventTap`.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @param point - The pointer's viewport position
 * @param throughEvents - Whether events are walked past rather than ending the walk
 * @returns Where the press landed, or undefined off the days
 */
export function findDayHit(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
  point: ViewportPoint,
  throughEvents = false,
): DayHit | undefined {
  for (const node of path) {
    if (node === boundary) return undefined;
    const slot = daySlotOn(node);
    if (slot?.kind === 'off') return undefined;
    if (
      !throughEvents &&
      (slot?.kind === 'covered' || slot?.kind === 'rows' || tapTargetOn(node))
    ) {
      return undefined;
    }
    if (!slot || slot.kind === 'covered' || slot.kind === 'rows') continue;

    let element = node as Element;
    if (slot.kind === 'day') {
      // The names of a day's lanes are its date's: the wash is drawn there.
      if (element.matches('.grid-lane-heads')) element = element.previousElementSibling ?? element;
      return slot.lane === undefined
        ? { element, timestamp: slot.timestamp }
        : { element, timestamp: slot.timestamp, lane: slot.lane };
    }

    if (slot.kind === 'time') {
      const rect = element.getBoundingClientRect();
      const lane = slot.lanes && laneUnder(element, point.x, slot.lanes);
      return {
        element,
        timestamp: slot.timestamp,
        minute: minuteAt(rect, point.y, slot.startMin, slot.endMin),
        band: { startMin: slot.startMin, endMin: slot.endMin },
        ...(lane === undefined ? {} : { lane }),
      };
    }

    const container =
      slot.among === 'children'
        ? element
        : element.parentElement?.parentElement?.querySelector(':scope > .grid-head');
    if (!container) return undefined;
    const days =
      slot.among === 'children'
        ? container.children
        : // A day whose lanes are named stands over their names in a box of its own.
          Array.from(container.children, (each) =>
            each.matches('.grid-day-named') ? (each.firstElementChild ?? each) : each,
          );
    const found = dayInColumnAt(days, point, slot.among === 'children');
    if (!found || !slot.allDay) return found;
    // The lanes are a grid inside the band, whose room around it is the nearest one's.
    const boxes = [...element.querySelectorAll(':scope > .grid-band-lanes')];
    const isUnder = (box: Element) => {
      const { left, right } = box.getBoundingClientRect();
      return point.x >= left && point.x < right;
    };
    const inner = boxes.find(isUnder) ?? boxes[0] ?? element;
    const lane = slot.lanes && laneUnder(inner, point.x, slot.lanes);
    return { ...found, allDay: true, ...(lane !== undefined && { lane }) };
  }
  return undefined;
}

/**
 * Whether an input event started among a narrow month's Day List rows without starting on one of
 * them: on a gap between two, or in the room under the last (`ROWS`). Innermost first, so an
 * event's own row, which covers the day, or an event's tap target ends the walk with false.
 * Stops at `boundary`, like `findDayHit`.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns True for a press among the rows that missed them
 */
export function startsAmongRows(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): boolean {
  for (const node of path) {
    if (node === boundary) return false;
    if (tapTargetOn(node)) return false;
    const slot = daySlotOn(node);
    if (slot) return slot.kind === 'rows';
  }
  return false;
}

/**
 * Where a span of minutes sits in a grid's time area, as percentages of its height, for the
 * wash a press there shows and the draft a drag draws. Clipped to the area, so an event from
 * 06:45 in a band starting at 07:00 shows from the band's top.
 *
 * @param fromMin - First minute of the span, from the day's midnight
 * @param untilMin - Minute it ends at, exclusive, which may run past midnight
 * @param band - The minutes the area spans
 * @returns Top and height, in percent
 */
export function spanPct(
  fromMin: number,
  untilMin: number,
  band: { readonly startMin: number; readonly endMin: number },
): { topPct: number; heightPct: number } {
  const span = band.endMin - band.startMin;
  if (!(span > 0)) return { topPct: 0, heightPct: 0 };

  const from = Math.min(band.endMin, Math.max(band.startMin, fromMin));
  const until = Math.min(band.endMin, Math.max(band.startMin, untilMin));
  return {
    topPct: ((from - band.startMin) / span) * 100,
    heightPct: (Math.max(0, until - from) / span) * 100,
  };
}

/** Narrower than this, a column's part in view is a sliver left by scrolling, in pixels. */
const SLIVER = 1;

/**
 * The day whose column is nearest a point, among a grid's day elements of one kind, and the
 * element: the one whose column holds it, else the nearest by its edges, so a drag past the
 * first or last column, or into a gutter, keeps to the closest day.
 *
 * Where days scroll sideways, only the part of a column in view counts: one scrolled out of
 * view, or under the pinned hour axis, is no day to drop on (`daysInView`).
 *
 * @param elements - One kind of day element: every time area, or every day header
 * @param x - The pointer's viewport x
 * @param inView - The viewport span the days are seen in; every column counts whole without it
 * @returns The element and its day, or undefined when there is none
 */
export function nearestDayAt(
  elements: Iterable<Element>,
  x: number,
  inView?: { readonly left: number; readonly right: number },
):
  { element: Element; timestamp: number; band?: { startMin: number; endMin: number } } | undefined {
  type Best = { element: Element; distance: number; slot: DaySlot };
  let best: Best | undefined;
  // A column scrolled all but out of view keeps a sliver at the edge, from a fractional scroll or
  // the browser's rounding of a layout to fractions of a pixel: it counts only where nothing else
  // is in view, or it would take every drop on the axis beside it.
  let sliver: Best | undefined;
  for (const element of elements) {
    const slot = daySlotOn(element);
    if (!slot || (slot.kind !== 'day' && slot.kind !== 'time')) continue;
    const box = element.getBoundingClientRect();
    const rect = inView
      ? { left: Math.max(box.left, inView.left), right: Math.min(box.right, inView.right) }
      : box;
    if (rect.right <= rect.left) continue;
    const distance = x < rect.left ? rect.left - x : x >= rect.right ? x - rect.right + 1 : 0;
    if (inView && rect.right - rect.left < SLIVER) {
      if (!sliver || distance < sliver.distance) sliver = { element, distance, slot };
    } else if (!best || distance < best.distance) {
      best = { element, distance, slot };
    }
  }
  best ??= sliver;
  if (!best) return undefined;
  const { element, slot } = best;
  if (slot.kind === 'time') {
    return {
      element,
      timestamp: slot.timestamp,
      band: { startMin: slot.startMin, endMin: slot.endMin },
    };
  }
  return slot.kind === 'day' ? { element, timestamp: slot.timestamp } : undefined;
}

/**
 * The viewport span a grid's days are seen in: the events area, less the hour axis where it
 * stands over the days. A crammed grid scrolls its days sideways under an axis pinned at the
 * area's start (backlog item 663), so a column can sit out of view or behind the axis; a grid
 * whose days fit sets the axis in a track of its own, beside the days, and loses nothing here.
 *
 * @param area - The events area, which scrolls the days
 * @param axis - The hour axis, if the grid draws one
 * @returns The span, or undefined without an area or before it is laid out
 */
export function daysInView(
  area: Element | null,
  axis: Element | null,
): { left: number; right: number } | undefined {
  // Its scrollport: inside its borders, and short of a vertical scrollbar that takes room. Those
  // are measured unscaled, and the box in the viewport, where a full-size card opening is scaled.
  if (!area || !(area.clientWidth > 0)) return undefined;
  const box = area.getBoundingClientRect();
  const width = (area as HTMLElement).offsetWidth;
  const scale = width > 0 ? box.width / width : 1;
  // Never past the box, which a fraction of a pixel in the arithmetic would reach.
  let left = Math.max(box.left, box.left + area.clientLeft * scale);
  let right = Math.min(box.right, left + area.clientWidth * scale);
  const hours = axis?.getBoundingClientRect();
  if (hours && hours.right > hours.left) {
    // Pinned at the area's start: its left edge in a left-to-right card, its right in a
    // right-to-left one.
    if (hours.left + hours.right < left + right) left = Math.max(left, hours.right);
    else right = Math.min(right, hours.left);
  }
  return { left, right };
}

/**
 * A day's add button: the element a keyboard and assistive technology reach a day by, while a
 * tap on a day runs something there (`day_tap_action`). The property names its day.
 */
export interface DayAddButtonElement extends Element {
  calendarCardDayAdd?: number;
}

/**
 * The day a node adds on, if it is a day's add button itself.
 *
 * @param node - Any event target
 * @returns The day's local midnight, or undefined
 */
export function dayAddOn(node: EventTarget | null | undefined): number | undefined {
  return (node as DayAddButtonElement | null | undefined)?.calendarCardDayAdd;
}

/** Where each view names a day, its padding included: what a finger takes for the day's date. */
const DAY_NAMES = '.date-column, .column-day-header, .grid-day-header, .month-day-list-header';

/** The same, with the names of a day's lanes under its date, which a press takes for the date. */
const DAY_DATES = `${DAY_NAMES}, .grid-lane-heads`;

/** Everything a view may name a day by, whether or not a press on it does anything. */
export const DAYS_NAMED = `[tabindex], ${DAY_NAMES}`;

/**
 * The day a date names, read from the day around it, for one that is no control (`dayControlOn`).
 *
 * @param element - Where a view names a day
 * @returns A moment of the day, or undefined for anything else
 */
export function dayNamedBy(element: Element): number | undefined {
  if (!element.matches(DAY_NAMES)) return undefined;
  for (let node: Element | null = element; node; node = node.parentElement) {
    const slot = daySlotOn(node);
    if (slot) return slot.kind === 'day' ? slot.timestamp : undefined;
  }
  return undefined;
}

/**
 * Whether an input event started on a day's date: on its button, or, where the date's surroundings
 * are the date's too, anywhere the view names the day.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @param around - Whether the date's surroundings count
 * @returns True on the date
 */
export function startsOnDate(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
  around: boolean,
): boolean {
  for (const node of path) {
    if (node === boundary) return false;
    if (dayAddOn(node) !== undefined) return true;
    if (around && (node as Partial<Element>).matches?.(DAY_DATES)) return true;
  }
  return false;
}

/**
 * The day's add button an input event started on: the element, and its day.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns The button and its day, or undefined
 */
export function findDayAdd(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): { element: EventTarget; timestamp: number } | undefined {
  for (const node of path) {
    if (node === boundary) return undefined;
    const timestamp = dayAddOn(node);
    if (timestamp !== undefined) return { element: node, timestamp };
  }
  return undefined;
}

/**
 * A narrow month's day, which a tap selects rather than adds on: the recognizer reads the day
 * off it as it reads an event's tap target, so a swipe that starts on it still pages. The
 * property names its day.
 */
export interface MonthPickElement extends Element {
  calendarCardMonthPick?: number;
}

/**
 * The narrow month day an input event started on: the element, and its day.
 *
 * @param path - The input event's composed path, innermost first
 * @param boundary - Where the walk ends, exclusive
 * @returns The day's element and its local midnight, or undefined
 */
export function findMonthPick(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
): { element: EventTarget; timestamp: number } | undefined {
  for (const node of path) {
    if (node === boundary) return undefined;
    const timestamp = (node as MonthPickElement | null)?.calendarCardMonthPick;
    if (timestamp !== undefined) return { element: node, timestamp };
  }
  return undefined;
}

/**
 * A month's day cell, in either form: the grid cell the keyboard moves between. The property
 * names its day, so a key on it is read without parsing its name.
 */
export interface MonthCellElement extends Element {
  calendarCardMonthCell?: number;
}

/**
 * The day a month's cell stands for, if a node is one.
 *
 * @param node - Any event target
 * @returns The day's local midnight, or undefined
 */
export function monthCellOn(node: EventTarget | null | undefined): number | undefined {
  return (node as MonthCellElement | null | undefined)?.calendarCardMonthCell;
}

/**
 * The day a control stands for: a day's own button in any view, or a month's cell. What a view
 * draws for a day is found by it, so a view joins by carrying either (`opened-day.ts`).
 *
 * @param node - Any event target
 * @returns A moment of the day, or undefined
 */
export function dayControlOn(node: EventTarget | null | undefined): number | undefined {
  return dayAddOn(node) ?? monthCellOn(node);
}

/**
 * The month day a press landed on: the cell on its path, as on a narrow month, or, for a press on
 * what a wide month lays across a week rather than inside a cell, such as an event's line, the
 * cell of that week under the pointer.
 *
 * @param path - The press's composed path, innermost first
 * @param boundary - Where to stop looking: the card
 * @param point - Where the press was, in viewport pixels
 * @returns The day's local midnight, or undefined off any month day
 */
export function monthDayAt(
  path: ReadonlyArray<EventTarget>,
  boundary: EventTarget | null,
  point: ViewportPoint,
): number | undefined {
  for (const node of path) {
    if (node === boundary) return undefined;
    const cell = monthCellOn(node);
    if (cell !== undefined) return cell;
    if (!(node instanceof Element) || !node.classList.contains('month-week')) continue;
    for (const child of node.children) {
      const day = monthCellOn(child);
      if (day === undefined) continue;
      const rect = child.getBoundingClientRect();
      if (point.x >= rect.left && point.x < rect.right) return day;
    }
    return undefined;
  }
  return undefined;
}

/**
 * What a render needs to draw each day as a button that runs `day_tap_action` on it, or
 * undefined while a tap on a day runs nothing.
 */
export interface DayAddButtons {
  /**
   * The buttons' accessible name where they add an event: Home Assistant's own "Add event", or
   * English, with the day as their description. Undefined where they run another action, and
   * each is named by its day.
   */
  readonly label?: string;
  /** The buttons' accessible name where they open their day, which it names, or says as `said`. */
  readonly name?: (timestamp: number, said?: string) => string;
  /**
   * Whether the rest of the day does something else when pressed, adding an event there, so the
   * date alone opens it and is bounded where the two meet (backlog item 772).
   */
  readonly apart?: boolean;
  /**
   * The day whose button is the one Tab stop, in Grid, whose arrow keys move among its dates; every
   * button is one where undefined.
   */
  readonly stop?: number;
}

/** The keys that run an event's hold where a tap on it runs something else (`aria-keyshortcuts`). */
export const HOLD_KEYS = 'Shift+Enter';

/**
 * Says on every event drawn under a root which keys hold it, or no longer does.
 *
 * @param root - What holds the events
 * @param says - Whether a hold runs something beside the tap
 */
export function sayHoldKeys(root: ParentNode, says: boolean): void {
  const runs = (node: Element) => says && tapTargetOn(node) !== undefined;
  // One that is no button for now keeps its element, and may be one again.
  for (const node of root.querySelectorAll(`[aria-keyshortcuts="${HOLD_KEYS}"]`)) {
    if (!runs(node)) node.removeAttribute('aria-keyshortcuts');
  }
  for (const button of root.querySelectorAll('[role="button"], button')) {
    if (runs(button)) button.setAttribute('aria-keyshortcuts', HOLD_KEYS);
  }
}

/**
 * A day's button's accessible name, or undefined where the date in it names it.
 *
 * @param button - How the buttons are drawn
 * @param timestamp - The day's local midnight
 * @returns The name
 */
export function dayButtonName(button: DayAddButtons, timestamp: number): string | undefined {
  return button.label ?? button.name?.(timestamp);
}
