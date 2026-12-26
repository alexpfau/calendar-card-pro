/**
 * Time-grid geometry for Calendar Card Pro.
 *
 * Pure functions only: no Lit, no DOM, no clock reads. Every function that needs the
 * current instant takes it as an argument, so a whole render can be evaluated against
 * one `now` and the module can be tested without faking timers.
 *
 * Two decisions in here are load-bearing and were each taken because the obvious
 * alternative is wrong in a way that no default-config test can see.
 *
 * **Vertical geometry is expressed in percent, not pixels.** Nothing in this module
 * knows how tall the band is on screen. A fixed calendar content height therefore
 * compresses the grid with no arithmetic anywhere, and there is no pixel scale for a
 * renderer, a host and a now-line to disagree about — a class of bug that only appears
 * once someone overrides the scale with card-mod. It also keeps configured lengths as
 * CSS strings, which `src/rendering/` is forbidden from turning into numbers.
 *
 * **Clock positions come from the local wall clock, not time elapsed since midnight.**
 * `date.getHours() * 60 + date.getMinutes()` and `(date - midnight) / 60000` agree on
 * 363 days a year and disagree by an hour on the two DST transitions, because a
 * spring-forward day is 23 hours long. The elapsed-milliseconds form places a 14:00
 * event at 13:00 on that day. See `tests/grid-geometry.dst.test.ts`.
 */

import { addDays, startOfDay } from './dates';
import * as FormatUtils from './format';
import * as Zone from './zone';
import * as Types from '../config/types';

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** Minutes in a day. A band may end here, meaning `24:00`. */
export const MINUTES_PER_DAY = 1440;

/** Fallback band, used when a configured bound cannot be parsed. */
export const DEFAULT_BAND_START = '07:00';

/** @see DEFAULT_BAND_START */
export const DEFAULT_BAND_END = '22:00';

//-----------------------------------------------------------------------------
// TIME OF DAY
//-----------------------------------------------------------------------------

/**
 * Two colon-separated pairs of digits, and nothing else.
 *
 * Shape only — the ranges are checked numerically below. Splitting the two concerns
 * keeps the `24:00` case an explicit branch that says what it is, rather than a third
 * alternative buried in the pattern where nothing explains why it exists. Anchored at
 * both ends so `"7:00am"` and `"09:00 "` are rejected outright instead of being
 * half-parsed into a plausible-looking wrong answer.
 */
const TIME_OF_DAY_SHAPE = /^(\d{2}):(\d{2})$/;

/**
 * Parse a `HH:mm` time of day into minutes from midnight.
 *
 * Minute precision rather than whole hours is close to free here and is strictly more
 * expressive: a band starting at `06:30` is a real thing to want, and an integer-hour
 * option cannot say it.
 *
 * `24:00` is accepted as the one time past the last clock reading of the day, because a
 * band has to be able to end at midnight. `24:30` is not — the exception exists to name
 * the end of the day, not to admit a 25th hour.
 *
 * @param value - Time of day as `HH:mm`, or `24:00` for the end of the day
 * @returns Minutes from midnight in `[0, 1440]`, or `null` when unparseable
 */
export function parseTimeOfDay(value: string): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  const shape = TIME_OF_DAY_SHAPE.exec(value);

  if (!shape) {
    return null;
  }

  const hours = Number(shape[1]);
  const minutes = Number(shape[2]);

  if (minutes > 59) {
    return null;
  }

  if (hours === 24) {
    return minutes === 0 ? MINUTES_PER_DAY : null;
  }

  return hours < 24 ? hours * 60 + minutes : null;
}

//-----------------------------------------------------------------------------
// BAND
//-----------------------------------------------------------------------------

/**
 * The slice of the day the grid draws, in minutes from midnight.
 */
export interface GridBand {
  /** Inclusive lower bound. */
  startMin: number;

  /** Exclusive upper bound; may be `1440`. */
  endMin: number;

  /** True when either configured bound was rejected and both fell back. */
  usedFallback: boolean;
}

/**
 * Resolve the visible band from two configured bounds.
 *
 * A bad bound resets **both**, rather than leaving one configured value paired with a
 * default. Half-honoring the config produces a band the user never asked for and
 * cannot recognize as a fallback — an unparseable start with a configured `23:00` end
 * would silently become a sixteen-hour band instead of the one they wrote.
 *
 * @param startTime - Configured start, as `HH:mm`
 * @param endTime - Configured end, as `HH:mm` or `24:00`
 * @returns The resolved band, flagged when it fell back
 */
export function resolveBand(startTime: string, endTime: string): GridBand {
  const startMin = parseTimeOfDay(startTime);
  const endMin = parseTimeOfDay(endTime);

  if (startMin === null || endMin === null || startMin >= endMin) {
    return {
      startMin: parseTimeOfDay(DEFAULT_BAND_START) as number,
      endMin: parseTimeOfDay(DEFAULT_BAND_END) as number,
      usedFallback: true,
    };
  }

  return { startMin, endMin, usedFallback: false };
}

/**
 * Coerces a configured label cadence to one the axis can be laid out with.
 *
 * Exposed rather than left inline because the cadence decides two things at once — which
 * minutes get a label, and whether those labels carry minutes at all. A caller deriving
 * one from the guarded value and the other from the raw one would generate labels at the
 * fallback and then format them for the raw cadence, so a gutter that should read `7, 8`
 * reads `07:00, 08:00`. Today `resolveTimeGridOption` admits only the offered cadences,
 * every one of them finite and positive, so the fallback is unreachable through
 * configuration; this keeps both derivations tied to one value regardless.
 *
 * @param cadenceMinutes - Configured `axis_label_minutes`
 * @returns The cadence to lay out with, or the hourly fallback
 */
export function axisCadenceMinutes(cadenceMinutes: number): number {
  return Number.isFinite(cadenceMinutes) && cadenceMinutes > 0 ? cadenceMinutes : 60;
}

/**
 * Minutes from midnight that get an axis label, one per cadence boundary on or inside
 * the band's bounds.
 *
 * 🚨 The predicate is "falls on the label cadence", and the band's end earns a label on
 * exactly those terms — it is not a rule of its own. `end_time: 21:30` is labeled at
 * `axis_label_minutes: 30` and unlabeled at `60` or coarser, the same answer an interior
 * `21:30` would get. `24:00` is `1440`, which every offered cadence divides, so a band
 * ending at midnight is always labeled; `formatAxisLabel` wraps it, which is the only
 * place the hour past 23 needs handling at all.
 *
 * 🚨 The phase is **midnight**, not the band's start, and the case that decided it is a
 * band opening at `06:30` at the shipped hourly cadence: phasing on the band would write
 * `6:30, 7:30, 8:30` into a gutter that reads `7, 8, 9` today, so the default would stop
 * being the default. It also keeps the labels in phase with the ruling — both rule
 * gradients tile from midnight, so a midnight-phased label always names a line the body
 * draws, where a band-phased one at a two-hourly cadence would not. The case *for* the
 * band's start does not survive either: a band phased on `07:00` at two-hourly runs
 * `7, 9, … 21` and leaves the shipped `22:00` end bare, so it buys the first boundary by
 * selling the last.
 *
 * An earlier version stopped one hour short and let `renderAxis` append a label at the
 * band end unconditionally, which is what put `21:30` in the gutter.
 *
 * @param band - Resolved band
 * @param cadenceMinutes - Configured `axis_label_minutes`
 * @returns Ascending minutes from midnight, each on or inside the band's bounds
 */
export function axisLabelMinutes(band: GridBand, cadenceMinutes: number): number[] {
  const cadence = axisCadenceMinutes(cadenceMinutes);
  const first = Math.ceil(band.startMin / cadence) * cadence;
  const minutes: number[] = [];

  for (let minute = first; minute <= band.endMin; minute += cadence) {
    minutes.push(minute);
  }

  return minutes;
}

/**
 * Whether the ruling already draws a line at the band's own end.
 *
 * The body's rules are two repeating gradients rather than one, so "the cadence puts a
 * rule here" has to be asked of both — and each tiles from midnight, not from the band's
 * start, which is what makes a plain modulo the right question. The hour gradient always
 * paints, so any whole hour closes the body. The slot gradient is painted in
 * `transparent` at `slot_minutes: 60`, precisely so it cannot double the hour rules, so it
 * only contributes a boundary of its own below the hour.
 *
 * The closing rule itself is a separate element because a gradient cannot paint a rule at
 * 100% — it paints downward from each boundary and that one falls outside the box — but
 * the element exists only where the gradients would have drawn one. A band ending at
 * `21:30` on hourly rules gets no line, because no interior 21:30 would have had one
 * either.
 *
 * @param band - Resolved band
 * @param slotMinutes - Configured rule spacing
 * @returns `true` when the band's end falls on a ruled boundary
 */
export function bandEndHasRule(band: GridBand, slotMinutes: number): boolean {
  return isRuledMinute(band.endMin, slotMinutes);
}

/**
 * Whether the body's ruling paints a line at a clock minute.
 *
 * The question {@link bandEndHasRule} asks of the band's end, asked of any minute: the hour
 * gradient always paints, the slot gradient only below the hour, and both tile from
 * midnight. A minute carrying seconds is not itself on a rule; see
 * {@link resolveBlockEdges} for why a block's edges ask about the minute either side.
 *
 * @param minute - Minutes from midnight
 * @param slotMinutes - Configured rule spacing
 * @returns `true` when a rule is painted at that minute
 */
export function isRuledMinute(minute: number, slotMinutes: number): boolean {
  const onHour = minute % 60 === 0;
  const onSlot = slotMinutes < 60 && slotMinutes > 0 && minute % slotMinutes === 0;

  return onHour || onSlot;
}

//-----------------------------------------------------------------------------
// WALL CLOCK
//-----------------------------------------------------------------------------

/**
 * Minutes from local midnight, read from the wall clock.
 *
 * 🚨 Do not "simplify" this to `(d - startOfDay(d)) / 60000`. That form measures
 * elapsed time, and a spring-forward day has 23 hours of it, so every event after the
 * transition is placed an hour early. The whole suite stays green under `TZ=UTC`,
 * which has no transitions.
 *
 * @param d - Any local-time Date
 * @returns Wall-clock minutes in `[0, 1440)`, including seconds and milliseconds
 */
export function minutesFromMidnight(d: Date): number {
  return Zone.hours(d) * 60 + Zone.minutes(d) + Zone.seconds(d) / 60 + Zone.milliseconds(d) / 60000;
}

//-----------------------------------------------------------------------------
// EVENT PLACEMENT
//-----------------------------------------------------------------------------

/**
 * Where one event sits in the band, as percentages of the band's height.
 */
export interface EventPlacement {
  /** Distance from the top of the band, as a percentage in `[0, 100)`. */
  topPct: number;

  /**
   * Height as a percentage of the band. Never negative, and zero only for an event with no
   * duration, which `min-height` on `.grid-event` then draws as a marker at its start.
   */
  heightPct: number;

  /** The event starts before the band; the block should show a continuation mark. */
  clippedTop: boolean;

  /** The event ends after the band. */
  clippedBottom: boolean;
}

/**
 * Whether any part of an event falls inside the band.
 *
 * Extracted so the renderer's lane pass and `computeEventPlacement` cannot disagree about
 * what "visible" means. They must answer identically: lanes are assigned before placement,
 * so an event this call admits but placement then rejects reserves a lane and draws
 * nothing, leaving a visible event at a fraction of its column beside an empty gap. That
 * is precisely the defect the filter exists to prevent, and duplicating the comparison is
 * how it would come back.
 *
 * Half-open, matching the lane packer: an event ending exactly at the band start is out,
 * and one starting exactly at the band end is out.
 *
 * An event with no duration — a reminder — has an instant rather than an interval, and is
 * in when that instant is: one at the band's start is drawn, one at its end is not. The
 * general test below would get the first of those wrong, because a zero-length interval
 * at the start does not end after it.
 *
 * @param startMin - Event start, minutes from midnight.
 * @param endMin - Event end, minutes from midnight.
 * @param band - The visible window.
 * @returns True when the event has any part inside the band.
 */
export function intersectsBand(startMin: number, endMin: number, band: GridBand): boolean {
  if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin < startMin) {
    return false;
  }

  if (endMin === startMin) {
    return startMin >= band.startMin && startMin < band.endMin;
  }

  return endMin > band.startMin && startMin < band.endMin;
}

/**
 * Place an event within the band.
 *
 * There is deliberately no minimum-height argument. A floor belongs in CSS, where
 * `min-height` already wins over a percentage `height` at layout time and composes
 * with whatever the band's real pixel height turns out to be. Applying one here would
 * mean clamping in percent against a band whose height this module does not know, and
 * would then have to be re-clamped so a floored block did not overflow the bottom.
 *
 * @param startMin - Event start, in minutes from midnight
 * @param endMin - Event end, in minutes from midnight; `1440` means midnight tonight
 * @param band - The visible band
 * @returns Placement, or `null` when the event falls wholly outside the band
 */
export function computeEventPlacement(
  startMin: number,
  endMin: number,
  band: GridBand,
): EventPlacement | null {
  if (!intersectsBand(startMin, endMin, band)) {
    return null;
  }

  const bandLength = band.endMin - band.startMin;
  const visibleStart = Math.max(startMin, band.startMin);
  const visibleEnd = Math.min(endMin, band.endMin);

  return {
    topPct: ((visibleStart - band.startMin) / bandLength) * 100,
    heightPct: ((visibleEnd - visibleStart) / bandLength) * 100,
    clippedTop: startMin < band.startMin,
    clippedBottom: endMin > band.endMin,
  };
}

/**
 * What a drawn block needs to know to place its upper and lower edges, in minutes only.
 */
export interface BlockSpan extends LaneInput {
  /** Inline start of the block, as a percentage of the day column. */
  x0Pct: number;

  /** Inline end of the block, as a percentage of the day column. */
  x1Pct: number;
}

/**
 * What lies against each edge of a block, which decides how much clear space that edge keeps.
 */
export interface BlockEdges {
  /**
   * A rule is painted where the block starts: on the hour, on a slot below the hour, or at
   * the top of the band, where the band's own frame rule sits.
   */
  ruledStart: boolean;

  /** A rule is painted where the block ends, on the hour or on a slot below it. */
  ruledEnd: boolean;

  /** A block drawn directly above this one ends at the instant this one starts. */
  touchedAbove: boolean;

  /** A block drawn directly below this one starts at the instant this one ends. */
  touchedBelow: boolean;
}

/**
 * Decide, for every block drawn in one day column, what lies against its two edges.
 *
 * A block keeps one pixel clear on every side, and above that it also clears the rule it
 * starts on. Kept between two blocks that touch in time — one ends at 12:30, the next
 * starts at 12:30 — those clearances added up to a three-pixel gap the reader takes for
 * time passing, and the rule allowance in it stood guard over a rule that, off the hour,
 * is not drawn at all.
 *
 * So the clearance follows the ruling. Off every rule a block keeps one gap above its start
 * and none below its end, so two touching blocks are one gap apart and a block's height
 * does not depend on whether anything starts beneath it: two lunches from 12:30 to 13:30
 * are the same height whether or not work resumes at 13:30. On a rule, two touching blocks
 * are told so and both meet the rule, which is then the line between them.
 *
 * "Touching" is the same instant in time AND an overlap across the column, because a block
 * in the next lane that happens to start at that minute is beside the earlier one, not
 * under it. Exact equality is right for the minutes: both ends are read from the same kind
 * of wall-clock instant, so 12:30 is 750 on both sides or the two do not touch.
 *
 * A block with no duration has no lower edge of its own — `min-height` draws it as a
 * marker — so it touches nothing below. It can still be touched from above.
 *
 * 🚨 An edge counts as ruled when it falls within the minute either side of a rule, not only
 * exactly on one. A rule is painted downward from its boundary, so an event at 10:00:30
 * starts a fraction of a pixel below the 10:00 line and still inside it, and one ending at
 * 13:59:30 stops a fraction above the 14:00 line. Given the bare gap, or no clearance at
 * all, either would draw its edge on the line rather than clear of it. A start a whole minute
 * or more past a rule keeps the bare gap, so with a rule thicker than the gap a block
 * starting within that thickness of the line still meets it.
 *
 * @param blocks - Every block drawn in the column, overflow blocks included
 * @param band - The visible band
 * @param slotMinutes - Configured rule spacing
 * @returns One entry per block, in the same order
 */
export function resolveBlockEdges(
  blocks: readonly BlockSpan[],
  band: GridBand,
  slotMinutes: number,
): BlockEdges[] {
  const nearRule = (minute: number) =>
    isRuledMinute(Math.floor(minute), slotMinutes) || isRuledMinute(Math.ceil(minute), slotMinutes);
  const touches = (upper: BlockSpan, lower: BlockSpan) =>
    upper !== lower &&
    upper.endMin > upper.startMin &&
    upper.endMin === lower.startMin &&
    upper.x0Pct < lower.x1Pct &&
    lower.x0Pct < upper.x1Pct;

  return blocks.map((block) => ({
    ruledStart: block.startMin <= band.startMin || nearRule(block.startMin),
    ruledEnd: nearRule(block.endMin),
    touchedAbove: blocks.some((other) => touches(other, block)),
    touchedBelow: blocks.some((other) => touches(block, other)),
  }));
}

/**
 * Moves an inline position laid out across a whole day into one lane's slice of it.
 *
 * With lanes, each lane's events are laid out as though the lane were the whole day, in
 * percentages of its width, and then moved here into the lane's slice, the day divided evenly
 * among the lanes. The map is linear, so whatever held between a lane's blocks still holds in
 * its slice: which one is indented over which, and how much of each its text may use.
 *
 * @param pct - Inline position across the whole day, 0 to 100
 * @param laneIndex - The lane's place among the lanes, from 0
 * @param laneCount - How many lanes share the day
 * @returns The position across the day, inside the lane's slice
 */
export function intoLane(pct: number, laneIndex: number, laneCount: number): number {
  return (laneIndex * 100 + pct) / laneCount;
}

/**
 * Place the now-line within the band.
 *
 * Returns `null` rather than a clamped value when the current time is outside the
 * band, so the caller draws no line at all. A line pinned to the top edge would be a
 * false statement about where the day has got to.
 *
 * @param now - The instant to place
 * @param band - The visible band
 * @returns Distance from the top of the band as a percentage, or `null` when outside
 */
export function computeNowLinePct(now: Date, band: GridBand): number | null {
  const nowMin = minutesFromMidnight(now);

  if (nowMin < band.startMin || nowMin >= band.endMin) {
    return null;
  }

  return ((nowMin - band.startMin) / (band.endMin - band.startMin)) * 100;
}

//-----------------------------------------------------------------------------
// OVERLAP LANES
//-----------------------------------------------------------------------------

/**
 * The minimum an event must expose to be laid out into lanes.
 */
export interface LaneInput {
  startMin: number;

  endMin: number;
}

/**
 * An event with its lane assigned.
 */
export type LanePlacement<T> = T & {
  /** Zero-based lane within the cluster. */
  laneIndex: number;

  /**
   * Lanes the cluster draws, the `+N` strip counted as one when it has one; every member
   * shares it, so widths line up.
   */
  laneCount: number;

  /** Inline start of the lane, as a percentage of the day column. */
  x0Pct: number;

  /** Inline end of the lane, as a percentage of the day column. */
  x1Pct: number;
};

/**
 * A stand-in for a run of overlapping events a cluster had no room to draw.
 */
export interface LaneOverflow<T> {
  startMin: number;

  endMin: number;

  laneIndex: number;

  laneCount: number;

  /** Inline start of the strip, as a percentage of the day column. */
  x0Pct: number;

  /** Inline end of the strip, as a percentage of the day column. */
  x1Pct: number;

  /** The events this block stands for, in start order. */
  hidden: T[];
}

export interface LaneLayout<T> {
  placed: LanePlacement<T>[];

  overflows: LaneOverflow<T>[];
}

/**
 * The point from which a lane, or a cluster, is free again.
 *
 * Intervals are half-open, so an event ending at 10:00 releases 10:00 to the next one.
 * An event with no duration cannot: it is drawn as a marker at its instant, so it holds
 * that instant, and a second one at the same minute — two reminders at 9:00 — has to take
 * the next lane. Released like an interval, both would share one lane at one height, the
 * second covering the first exactly, and the day would lose an event without counting it.
 */
interface LaneRelease {
  /** Minutes from midnight. */
  at: number;

  /** True when `at` itself is still held, which only an event with no duration does. */
  held: boolean;
}

/** Nothing placed yet, so free at every start. */
const RELEASED: LaneRelease = { at: -Infinity, held: false };

/**
 * Where one event stops holding its lane.
 *
 * @param event - The occupant
 * @returns Its release point
 */
function releaseOf(event: LaneInput): LaneRelease {
  return { at: event.endMin, held: event.endMin === event.startMin };
}

/**
 * Whether an event starting at `startMin` fits after an occupant released at `release`.
 *
 * @param release - When the lane or cluster frees up
 * @param startMin - The candidate's start
 * @returns True when the candidate does not share an instant with the occupant
 */
function isFreeAt(release: LaneRelease, startMin: number): boolean {
  return release.held ? release.at < startMin : release.at <= startMin;
}

/**
 * The later of two release points, where a held instant outlasts a released one.
 *
 * @param a - One release point
 * @param b - The other
 * @returns Whichever frees up last
 */
function laterRelease(a: LaneRelease, b: LaneRelease): LaneRelease {
  if (a.at !== b.at) {
    return a.at > b.at ? a : b;
  }

  return { at: a.at, held: a.held || b.held };
}

/**
 * Split hidden events into runs that overlap one another, one overflow block per run.
 *
 * Not one block per cluster: a cluster is held together by whatever overlaps all of it,
 * often an event that stays visible, and the events hidden beside it can be hours apart.
 * One block across all of them would claim the gaps between them, where nothing is
 * hidden, and count three separate events as `+3` as though they happened at once.
 * FullCalendar groups the `+more` links of its time grid the same way.
 *
 * Every event hidden at a given moment overlaps every other one hidden at that moment,
 * so they always share a block. A run is joined transitively, like a cluster.
 *
 * @param items - Hidden items, in start order
 * @param eventOf - The event an item stands for
 * @returns The runs, in start order
 */
function overlappingRuns<I>(items: I[], eventOf: (item: I) => LaneInput): I[][] {
  const runs: I[][] = [];
  let release = RELEASED;

  for (const item of items) {
    const event = eventOf(item);

    if (isFreeAt(release, event.startMin)) {
      runs.push([]);
      release = RELEASED;
    }

    runs[runs.length - 1].push(item);
    release = laterRelease(release, releaseOf(event));
  }

  return runs;
}

/** Most of its region the `+N` strip may take, however wide its label asks to be. */
export const OVERFLOW_STRIP_MAX_SHARE = 0.25;

/**
 * Width of the strip a group's hidden events collapse into, in the units of its region.
 *
 * The strip only has to say how many events it stands for, so it is given the width a
 * count such as `+3` needs, and every visible lane shares the rest. A lane's worth of
 * width spent on a count was width each visible event lost: at a cap of one, the event
 * the reader could see got half the column. That width is a length in pixels, which this
 * module does not know, so the caller measures it and passes it in as a percentage; see
 * `grid-overflow-strip.ts`.
 *
 * Two bounds keep it a strip. It never takes more than {@link OVERFLOW_STRIP_MAX_SHARE}
 * of its region, so a narrow column keeps most of its width for events. And it is never
 * wider than an equal share would be: that is the strip drawn as one more lane, so the
 * visible lanes can come out wider than an equal split, and never narrower. Before the
 * column has been measured, the bounds are all there is.
 *
 * @param regionPct - Width of the region the group's lanes share
 * @param cap - Resolved lane cap
 * @param preferredPct - Width the label needs, as a percentage of the day column;
 *   `Infinity` when it has not been measured
 * @returns The strip's width
 */
export function overflowStripWidth(regionPct: number, cap: number, preferredPct: number): number {
  const bound = Math.min(regionPct * OVERFLOW_STRIP_MAX_SHARE, regionPct / (cap + 1));

  // Also refuses NaN and zero: a strip with no width would hide events without counting them.
  return preferredPct > 0 ? Math.min(preferredPct, bound) : bound;
}

/** What overlapping events need to be read, as percentages of the day column. */
export interface ReadableWidths<T = LaneInput> {
  /** The narrowest block that still shows any of an event's title, from the event alone. */
  lanePct(event: T): number;
  /** The narrowest `+N` strip that holds its whole count. */
  stripPct(count: number): number;
}

/**
 * How many of a group's lanes to draw: as many as its cap allows while every event drawn can still
 * show a title, else as many as can, the rest going into the `+N` strip. Where not even one could
 * beside a strip, the group is drawn as its cap says, since hiding events would show no more of any.
 *
 * Every number of lanes is tried with the events it would draw, and asks nothing of the ones drawn
 * now.
 *
 * @param members - The group's events, in start order
 * @param regionPct - Width of the region the group's lanes share
 * @param needed - Lanes the group needs
 * @param cap - Resolved lane cap
 * @param stripPct - The strip's preferred width; see {@link overflowStripWidth}
 * @param readable - What is needed to read a block and the strip, once measured
 * @returns The group's own cap
 */
function readableLanes<T extends LaneInput>(
  members: T[],
  regionPct: number,
  needed: number,
  cap: number,
  stripPct: number,
  readable: ReadableWidths<T> | undefined,
): number {
  if (!readable || needed < 2) return cap;
  for (let lanes = Math.min(needed, cap); lanes > 0; lanes--) {
    const assigned = assignLanes(members, lanes);
    const hidden = assigned.filter(({ laneIndex }) => laneIndex >= lanes);
    const { share } = shareRegion(
      0,
      regionPct,
      hidden.length > 0 ? lanes + 1 : lanes,
      lanes,
      stripPct,
      leastStripPct(hidden, ({ event }) => event, readable),
    );
    const reads = assigned.every(
      ({ event, laneIndex }) => laneIndex >= lanes || share >= readable.lanePct(event),
    );
    if (reads) return lanes < needed ? lanes : cap;
  }
  return cap;
}

/**
 * What a group's strip needs for the longest count in it.
 *
 * @param hidden - The group's hidden items, in start order
 * @param eventOf - The event an item stands for
 * @param readable - What is needed to read it, once measured
 * @returns The width, `0` without a strip or a measurement
 */
function leastStripPct<I, T extends LaneInput>(
  hidden: I[],
  eventOf: (item: I) => T,
  readable: ReadableWidths<T> | undefined,
): number {
  if (!readable || hidden.length === 0) return 0;
  return readable.stripPct(Math.max(...overlappingRuns(hidden, eventOf).map((run) => run.length)));
}

/** Most of its region a strip takes for a count that needs more, which is then drawn smaller. */
const COUNT_MAX_SHARE = 0.5;

/** How one group's region is shared out; see {@link shareRegion}. */
interface RegionShares {
  start: number;

  end: number;

  /** Width of each visible lane. */
  share: number;

  /** Where the `+N` strip begins; `end` when the group has none. */
  overflowStart: number;
}

/**
 * Share a region among the lanes one group needs, with a `+N` strip at its end when the
 * group needs more than the cap allows.
 *
 * The single place lane widths are computed, for side-by-side columns and for the cascade
 * alike, so the two cannot drift apart: in the limit where nothing nests, the cascade is
 * required to draw exactly the lanes `layoutLanes` does.
 *
 * @param start - Inline start of the region
 * @param end - Inline end of the region
 * @param needed - Lanes the group needs, at least one
 * @param cap - Resolved lane cap
 * @param stripPct - The strip's preferred width; see {@link overflowStripWidth}
 * @param least - What the strip needs for its count, which it gets up to half of the region
 * @returns The region, the width of each lane and where the strip begins
 */
function shareRegion(
  start: number,
  end: number,
  needed: number,
  cap: number,
  stripPct: number,
  least = 0,
): RegionShares {
  const strip = Math.max(
    Math.min(least, (end - start) * COUNT_MAX_SHARE),
    overflowStripWidth(end - start, cap, stripPct),
  );
  const overflowStart = needed > cap ? end - strip : end;

  return { start, end, share: (overflowStart - start) / Math.min(needed, cap), overflowStart };
}

/**
 * Assign overlapping events to side-by-side lanes, capped.
 *
 * Events are grouped into clusters of transitively-overlapping events, and each
 * cluster is packed greedily into the lowest free lane. Intervals are half-open, so an
 * event ending at 10:00 does not overlap one starting at 10:00. An event with no duration
 * holds its own instant, so it does overlap another one at that instant — see
 * `LaneRelease`.
 *
 * `laneCount` is shared across a cluster so its members are the same width. It is the
 * lanes the cluster actually needed, not its size: three events where only two are
 * ever simultaneous take two lanes, not three.
 *
 * Above `maxLanes`, events assigned to lanes beyond the cap collapse into overflow blocks,
 * one for each run of hidden events that overlap one another (see `overlappingRuns`). An
 * uncapped grid answers a busy day with seven unreadable slivers; the block at least says
 * how many were hidden. The cap is never allowed to drop an event silently — at
 * `maxLanes: 1` the first lane remains visible and every hidden event is counted by the
 * block standing in for its run. The blocks share a narrow strip at the column's inline
 * end rather than a lane of their own, so the visible lanes keep the rest of the width;
 * see {@link overflowStripWidth}.
 *
 * @param events - Events to lay out; not mutated, and need not be sorted
 * @param maxLanes - Most lanes a cluster may use; values below 1 are treated as 1
 * @param stripPct - The `+N` strip's preferred width, as a percentage of the day column;
 *   the default leaves it as wide as its bounds allow
 * @param readable - What a block and the strip need to be read; see {@link readableLanes}
 * @returns Placed events and any overflow blocks
 */
export function layoutLanes<T extends LaneInput>(
  events: T[],
  maxLanes: number,
  stripPct = Infinity,
  readable?: ReadableWidths<T>,
): LaneLayout<T> {
  const most = Number.isFinite(maxLanes) ? Math.max(1, Math.floor(maxLanes)) : 1;

  // Longest-first on ties keeps the enclosing event in the leftmost lane, which reads
  // as containment rather than as an arbitrary interleave.
  const sorted = [...events].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const clusters: T[][] = [];
  let cluster: T[] = [];
  let clusterRelease = RELEASED;

  for (const event of sorted) {
    if (cluster.length > 0 && isFreeAt(clusterRelease, event.startMin)) {
      clusters.push(cluster);
      cluster = [];
      clusterRelease = RELEASED;
    }

    cluster.push(event);
    clusterRelease = laterRelease(clusterRelease, releaseOf(event));
  }

  if (cluster.length > 0) {
    clusters.push(cluster);
  }

  const placed: LanePlacement<T>[] = [];
  const overflows: LaneOverflow<T>[] = [];

  for (const members of clusters) {
    let assigned = assignLanes(members, most);
    const lanesOf = () => assigned.reduce((max, entry) => Math.max(max, entry.laneIndex + 1), 0);
    const cap = readableLanes(members, 100, lanesOf(), most, stripPct, readable);
    if (cap < most) assigned = assignLanes(members, cap);
    const needed = lanesOf();
    const hidden = assigned.filter((entry) => entry.laneIndex >= cap).map((entry) => entry.event);
    const least = leastStripPct(hidden, (event) => event, readable);
    const { share, overflowStart } = shareRegion(0, 100, needed, cap, stripPct, least);
    const lane = (laneIndex: number) => ({
      laneIndex,
      x0Pct: laneIndex * share,
      x1Pct: (laneIndex + 1) * share,
    });

    if (needed <= cap) {
      for (const entry of assigned) {
        placed.push({ ...entry.event, ...lane(entry.laneIndex), laneCount: needed });
      }

      continue;
    }

    // Keep whole lanes rather than the first events in the cluster. Otherwise a
    // transitively joined cluster can hide lane 0's later event while showing lane 2's
    // first one, leaving an empty gutter beside the overflow block.
    const visible = assigned.filter((entry) => entry.laneIndex < cap);
    const laneCount = cap + 1;

    for (const entry of visible) {
      placed.push({ ...entry.event, ...lane(entry.laneIndex), laneCount });
    }

    for (const run of overlappingRuns(hidden, (event) => event)) {
      overflows.push({
        startMin: Math.min(...run.map((event) => event.startMin)),
        endMin: Math.max(...run.map((event) => event.endMin)),
        laneIndex: cap,
        laneCount,
        x0Pct: overflowStart,
        x1Pct: 100,
        hidden: run,
      });
    }
  }

  return { placed, overflows };
}

/**
 * Greedy lowest-free-lane assignment within one cluster.
 *
 * Hidden lanes never affect the availability of a lower, visible lane. Once the cap
 * is full, use its index as an overflow sentinel instead of allocating and searching
 * more lanes nobody will draw. This bounds the scan by the cap, even in a dense cluster.
 *
 * @param members - Cluster members, already in start order
 * @param cap - Number of visible lanes to track
 * @returns Each member with the lane it was given
 */
function assignLanes<T extends LaneInput>(
  members: T[],
  cap: number,
): Array<{ event: T; laneIndex: number }> {
  const laneReleases: LaneRelease[] = [];

  return members.map((event) => {
    let laneIndex = laneReleases.findIndex((release) => isFreeAt(release, event.startMin));

    if (laneIndex < 0) {
      laneIndex = laneReleases.length;
    }

    if (laneIndex < cap) {
      laneReleases[laneIndex] = releaseOf(event);
    }

    return { event, laneIndex };
  });
}

//-----------------------------------------------------------------------------
// CASCADED OVERLAPS
//-----------------------------------------------------------------------------

/**
 * Inline offset of one nesting level, as a percentage of the day column.
 *
 * A share of the column rather than a pixel length, like every other horizontal value in
 * this module, and that is what keeps the layout exact. Positions here are compared with
 * each other — is that block to the left or the right of this one — and `50%` against
 * "three indents of 9px" has no answer until the column has a width. Six percent is what
 * macOS Calendar's 9pt indent comes to in a typical week column, and what Google Calendar
 * draws in a narrow one.
 */
export const CASCADE_INDENT_PCT = 6;

/**
 * Deepest a block may be nested. A later event that could nest deeper goes beside its
 * would-be host instead, so a chain of overlapping meetings becomes at most a three-step
 * staircase rather than one that walks off the column.
 */
export const CASCADE_MAX_DEPTH = 3;

/** Tuning for {@link layoutCascade}. */
export interface CascadeOptions<T extends LaneInput = LaneInput> {
  /**
   * Minutes a later event has to start below an earlier event's visible top before it may
   * be drawn over it. Closer than that, both need the same header rows, so they share the
   * width side by side instead.
   */
  thresholdMin: number;

  /**
   * The threshold for one would-be host, where hosts differ: the minutes protect the host's
   * header rows, and a host whose calendar draws its text larger needs more of them. Omitted,
   * or answering `undefined`, every host takes {@link CascadeOptions.thresholdMin}.
   */
  hostThresholdMin?: (host: T) => number | undefined;

  /** Inline offset of one nesting level, as a percentage of the day column. */
  indentPct: number;

  /** Deepest level an event may be nested at. */
  maxDepth: number;

  /** Side-by-side lanes one group of siblings may use before the rest collapse. */
  maxLanes: number;

  /**
   * The `+N` strip's preferred width, as a percentage of the day column; see
   * {@link overflowStripWidth}. Omitted, it is as wide as its bounds allow.
   */
  stripPct?: number;

  /** What a block and the strip need to be read; see {@link readableLanes}. */
  readable?: ReadableWidths<T>;
}

/** An event with cascaded geometry: percentages of the day column, minutes of the day. */
export type CascadePlacement<T> = T & {
  /** Inline start of the block. */
  x0Pct: number;

  /** Inline end of the block. */
  x1Pct: number;

  /** Inline end of the part of the block no later block covers, where its text goes. */
  contentX1Pct: number;

  /** Minute at which that uncovered part ends. */
  contentEndMin: number;

  /** 1 for a block nested in nothing. */
  depth: number;

  /** True when the block is painted over part of an earlier block. */
  raised: boolean;
};

/** The block standing in for a run of overlapping siblings a group had no lane for. */
export interface CascadeOverflow<T> {
  startMin: number;

  endMin: number;

  x0Pct: number;

  x1Pct: number;

  /** The events this block stands for, in start order. */
  hidden: T[];
}

export interface CascadeLayout<T> {
  /** Visible events, in paint order: a later entry may cover part of an earlier one. */
  placed: CascadePlacement<T>[];

  overflows: CascadeOverflow<T>[];
}

/** One group of siblings that overlap in time, sharing a host's region as lanes. */
interface CascadeCluster<T> {
  /** Its lanes, fewer than the layout's cap where its region has no room to read as many. */
  cap: number;
  release: LaneRelease;
  laneReleases: LaneRelease[];
  needed: number;
  members: CascadeNode<T>[];
  region: RegionShares | null;
}

interface CascadeNode<T> {
  event: T;
  order: number;
  top: number;
  bottom: number;
  release: LaneRelease;
  host: CascadeNode<T> | null;
  depth: number;
  children: CascadeNode<T>[];
  cluster: CascadeCluster<T>;
  laneIndex: number;
  hidden: boolean;
  x0: number;
  x1: number;
  contentX1: number;
  contentEnd: number;
  raised: boolean;
}

/** Percentages are compared exactly up to float noise. */
const CASCADE_EPSILON = 1e-6;

/**
 * Whether `candidate` is a better host than `current`: deeper wins, and among equals the
 * one painted last, which is the one on top at the new event's start.
 *
 * @param candidate - Proposed host, `null` for the day column itself
 * @param current - Host chosen so far
 * @returns True when the candidate should replace the current host
 */
function isPreferredHost<T>(
  candidate: CascadeNode<T> | null,
  current: CascadeNode<T> | null,
): boolean {
  const candidateDepth = candidate?.depth ?? 0;
  const currentDepth = current?.depth ?? 0;

  if (candidateDepth !== currentDepth) {
    return candidateDepth > currentDepth;
  }

  return (candidate?.order ?? -1) > (current?.order ?? -1);
}

/**
 * Whether `ancestor` hosts `node`, directly or through other hosts.
 *
 * @param ancestor - Possible ancestor
 * @param node - Possible descendant
 * @returns True when `ancestor` is on `node`'s host chain
 */
function isHostOf<T>(ancestor: CascadeNode<T>, node: CascadeNode<T>): boolean {
  for (let host = node.host; host; host = host.host) {
    if (host === ancestor) {
      return true;
    }
  }

  return false;
}

/**
 * Whether an earlier node is still on screen when a later one starts.
 *
 * Only meaningful for `earlier` placed before `later`, which the sort guarantees, and
 * reuses the lane packer's release rules, so an event ending at 10:00 has left by 10:00
 * and two reminders at the same minute do meet.
 *
 * @param earlier - Node placed first
 * @param later - Node placed after it
 * @returns True when the two overlap in time
 */
function isRunningAt<T extends LaneInput>(earlier: CascadeNode<T>, later: CascadeNode<T>): boolean {
  return !isFreeAt(earlier.release, later.event.startMin);
}

/**
 * Lay a day's events out the way macOS and Google Calendar do: a later event that starts
 * clearly below an earlier one is drawn over it, indented so the earlier one's leading edge
 * stays visible, instead of both narrowing to side-by-side lanes for their whole length.
 *
 * Three passes, each with one job:
 *
 * 1. **Structure.** Events are taken in start order, longest first on ties. Each picks a
 *    host among the events still on screen at its start. An event it starts at least that
 *    event's threshold below (`hostThresholdMin`, else `thresholdMin`) may host it: it nests
 *    over that event's body, never its header.
 *    An event it starts closer to than that may not, so it joins that event as a sibling
 *    instead, under the same host. The deepest candidate wins, the one painted last on
 *    ties. Siblings that overlap in time get side-by-side lanes exactly as `layoutLanes`
 *    assigns them, overflow cap included.
 * 2. **Geometry.** A host's children share the region from one indent inside it to its
 *    inline end, less a `+N` strip at that end when they need more lanes than the cap
 *    allows. A lane starts where its share starts and extends under the lanes after it, but
 *    never over an earlier, still-running block that is not one of its hosts, and never
 *    under the strip.
 * 3. **Text.** A block's text may use only what no later block covers: the rows above its
 *    first nested child, and the columns before the first later block to its right. This
 *    is the rule that keeps one block's text from ever sitting under another block. The
 *    renderer hands that region to the disclosure ladder, which decides what fits in it.
 *
 * A dense day can nest so deep, or split a nested region so many ways, that a block would
 * end up narrower than the column split evenly among one lane more than the cap: the floor
 * the `+N` strip's bounds keep every side-by-side lane at or above. Each
 * such block's host is then barred from hosting, so its would-be children go beside it
 * instead, and the layout runs again. Every round bars at least one more event, so this
 * ends, and in the limit it is exactly `layoutLanes`: with nesting impossible, the lanes
 * are the same lanes. `tests/grid-cascade.test.ts` holds both claims over generated days.
 *
 * Once nothing more is barred, a group whose region has no room to read all its lanes draws fewer
 * ({@link readableLanes}), and the layout runs again. That only ever hides events, so it ends too.
 *
 * @param events - Visible events of one day; not mutated, need not be sorted
 * @param band - The visible band, which decides where a clipped block's header sits
 * @param options - Threshold, indent, depth, lane cap and `+N` strip
 * @returns Visible blocks in paint order, and overflow blocks
 */
export function layoutCascade<T extends LaneInput>(
  events: T[],
  band: GridBand,
  options: CascadeOptions<T>,
): CascadeLayout<T> {
  const cap = Number.isFinite(options.maxLanes) ? Math.max(1, Math.floor(options.maxLanes)) : 1;
  const minWidth = 100 / (cap + 1);
  const sorted = [...events].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const barred = new Set<number>();
  /** A group's own cap, by the place of its first event. */
  const caps = new Map<number, number>();

  for (;;) {
    const nodes = runCascade(sorted, band, options, cap, barred, caps);
    const newlyBarred = nodes
      .filter(
        (node) =>
          !node.hidden &&
          node.host !== null &&
          (node.x1 - node.x0 < minWidth - CASCADE_EPSILON ||
            node.contentX1 - node.x0 < minWidth - CASCADE_EPSILON),
      )
      .map((node) => (node.host as CascadeNode<T>).order)
      .filter((order) => !barred.has(order));

    if (newlyBarred.length === 0) {
      let narrowed = false;
      for (const cluster of new Set(nodes.map((node) => node.cluster))) {
        const { start, end } = cluster.region as RegionShares;
        const own = readableLanes(
          cluster.members.map((node) => node.event),
          end - start,
          cluster.needed,
          cluster.cap,
          options.stripPct ?? Infinity,
          options.readable,
        );
        if (own < cluster.cap) {
          caps.set(cluster.members[0].order, own);
          narrowed = true;
        }
      }
      if (narrowed) continue;
      return toCascadeLayout(nodes);
    }

    newlyBarred.forEach((order) => barred.add(order));
  }
}

/**
 * One layout run; see {@link layoutCascade}.
 *
 * @param sorted - Events in start order, longest first on ties
 * @param band - The visible band
 * @param options - Threshold, indent, depth and `+N` strip
 * @param cap - Resolved lane cap
 * @param barred - Positions in `sorted` of events that may not host others
 * @param caps - The cap of each group that has less room than its lanes need, by its first event
 * @returns Every node, hidden ones included, in paint order
 */
function runCascade<T extends LaneInput>(
  sorted: T[],
  band: GridBand,
  options: CascadeOptions<T>,
  cap: number,
  barred: ReadonlySet<number>,
  caps: ReadonlyMap<number, number>,
): CascadeNode<T>[] {
  const nodes: CascadeNode<T>[] = [];
  const openClusters = new Map<CascadeNode<T> | null, CascadeCluster<T>>();

  // Pass 1: structure, and lanes among each host's children.
  for (const event of sorted) {
    const top = Math.max(event.startMin, band.startMin);
    let host: CascadeNode<T> | null = null;

    for (const other of nodes) {
      if (isFreeAt(other.release, event.startMin)) {
        continue;
      }

      const nests =
        !other.hidden &&
        !barred.has(other.order) &&
        other.depth < options.maxDepth &&
        top - other.top >= (options.hostThresholdMin?.(other.event) ?? options.thresholdMin);
      const candidate = nests ? other : other.host;

      if (isPreferredHost(candidate, host)) {
        host = candidate;
      }
    }

    let cluster = openClusters.get(host);

    if (!cluster || isFreeAt(cluster.release, event.startMin)) {
      cluster = {
        cap: caps.get(nodes.length) ?? cap,
        release: RELEASED,
        laneReleases: [],
        needed: 0,
        members: [],
        region: null,
      };
      openClusters.set(host, cluster);
    }

    // Mirrors `assignLanes`: a hidden lane never blocks a visible one.
    let lane = cluster.laneReleases.findIndex((release) => isFreeAt(release, event.startMin));

    if (lane < 0) {
      lane = cluster.laneReleases.length;
    }

    if (lane < cluster.cap) {
      cluster.laneReleases[lane] = releaseOf(event);
    }

    cluster.release = laterRelease(cluster.release, releaseOf(event));
    cluster.needed = Math.max(cluster.needed, lane + 1);

    const node: CascadeNode<T> = {
      event,
      order: nodes.length,
      top,
      bottom: Math.max(top, Math.min(event.endMin, band.endMin)),
      release: releaseOf(event),
      host,
      depth: (host?.depth ?? 0) + 1,
      children: [],
      cluster,
      laneIndex: Math.min(lane, cluster.cap),
      hidden: lane >= cluster.cap,
      x0: 0,
      x1: 100,
      contentX1: 100,
      contentEnd: top,
      raised: false,
    };

    host?.children.push(node);
    cluster.members.push(node);
    nodes.push(node);
  }

  // Pass 2: geometry, in paint order, so every earlier block is already placed.
  for (const node of nodes) {
    const cluster = node.cluster;

    // A sibling group shares one region, decided when its first member is placed: the
    // host's span minus anything already painted to its right that is on screen while the
    // group is. A host extends under its own later siblings, and its children must not
    // inherit that extension while those siblings are there.
    if (!cluster.region) {
      const start = node.host ? node.host.x0 + options.indentPct : 0;
      let end = node.host ? node.host.x1 : 100;

      for (const earlier of nodes) {
        if (earlier.order >= node.order) {
          break;
        }

        const onScreen = cluster.members.some((member) => isRunningAt(earlier, member));

        if (onScreen && !isHostOf(earlier, node) && earlier.x0 > start + CASCADE_EPSILON) {
          end = Math.min(end, earlier.x0);
        }
      }

      cluster.region = shareRegion(
        start,
        end,
        cluster.needed,
        cluster.cap,
        options.stripPct ?? Infinity,
        leastStripPct(
          cluster.members.filter((member) => member.hidden),
          (member) => member.event,
          options.readable,
        ),
      );
    }

    const { start, end, share, overflowStart } = cluster.region;

    node.x0 = node.hidden ? overflowStart : start + node.laneIndex * share;
    // A lane extends under the lanes after it, never under the `+N` strip: the strip is
    // painted last, over everything, and must not sit on anyone's text.
    node.x1 = node.hidden || cluster.needed <= cluster.cap ? end : overflowStart;

    for (const earlier of nodes) {
      if (earlier.order >= node.order) {
        break;
      }

      if (!isRunningAt(earlier, node)) {
        continue;
      }

      if (isHostOf(earlier, node)) {
        node.raised = true;
        continue;
      }

      if (earlier.x0 > node.x0 + CASCADE_EPSILON) {
        node.x1 = Math.min(node.x1, earlier.x0);
      }

      if (earlier.x0 < node.x1 - CASCADE_EPSILON && node.x0 < earlier.x1 - CASCADE_EPSILON) {
        node.raised = true;
      }
    }
  }

  const overflows = overflowRects(nodes);

  // Pass 3: the part of each block no later block covers.
  for (const node of nodes) {
    node.contentEnd = node.children.reduce((end, child) => Math.min(end, child.top), node.bottom);
    node.contentX1 = node.x1;

    const coverers = [
      ...nodes
        .filter((later) => later.order > node.order && !later.hidden && !isHostOf(node, later))
        .map((later) => ({ x0: later.x0, top: later.top, bottom: later.bottom })),
      ...overflows.map((overflow) => ({
        x0: overflow.x0Pct,
        top: Math.max(overflow.startMin, band.startMin),
        bottom: Math.min(overflow.endMin, band.endMin),
      })),
    ];

    // An instant is drawn as a marker with height, so it owns at least its own row.
    const textEnd = node.contentEnd > node.top ? node.contentEnd : node.top + CASCADE_EPSILON;

    for (const cover of coverers) {
      const coverBottom = cover.bottom > cover.top ? cover.bottom : cover.top + CASCADE_EPSILON;
      const overlapsText = cover.top < textEnd && coverBottom > node.top;

      if (overlapsText && cover.x0 > node.x0 + CASCADE_EPSILON) {
        node.contentX1 = Math.min(node.contentX1, cover.x0);
      }
    }
  }

  return nodes;
}

/**
 * The overflow blocks, as the rectangles they paint over everything else.
 *
 * @param nodes - Every node of a run
 * @returns One block per run of overlapping siblings a group had no lane for
 */
function overflowRects<T extends LaneInput>(nodes: CascadeNode<T>[]): CascadeOverflow<T>[] {
  const groups = new Map<CascadeCluster<T>, CascadeNode<T>[]>();

  for (const node of nodes) {
    if (node.hidden) {
      groups.set(node.cluster, [...(groups.get(node.cluster) ?? []), node]);
    }
  }

  return Array.from(groups.values()).flatMap((group) =>
    overlappingRuns(group, (node) => node.event).map((run) => ({
      startMin: Math.min(...run.map((node) => node.event.startMin)),
      endMin: Math.max(...run.map((node) => node.event.endMin)),
      x0Pct: run[0].x0,
      x1Pct: Math.min(...run.map((node) => node.x1)),
      hidden: run.map((node) => node.event),
    })),
  );
}

/**
 * The public shape of a finished run.
 *
 * @param nodes - Every node of the final run
 * @returns Visible blocks in paint order, and overflow blocks
 */
function toCascadeLayout<T extends LaneInput>(nodes: CascadeNode<T>[]): CascadeLayout<T> {
  return {
    placed: nodes
      .filter((node) => !node.hidden)
      .map((node) => ({
        ...node.event,
        x0Pct: node.x0,
        x1Pct: node.x1,
        contentX1Pct: node.contentX1,
        contentEndMin: node.contentEnd,
        depth: node.depth,
        raised: node.raised,
      })),
    overflows: overflowRects(nodes),
  };
}

//-----------------------------------------------------------------------------
// SPLITTING TIMED EVENTS
//-----------------------------------------------------------------------------

/**
 * Derives every occupied Grid date before per-day filtering and empty-day omission.
 *
 * Timed occurrences stay timed. All-day occurrences share their original interval so
 * the renderer can join admitted columns into banners without merging distinct events.
 *
 * @param event - One source event
 * @param windowStart - First configured local midnight
 * @param windowEnd - Local midnight after the configured window
 * @returns Daily occurrences inside the window, with source identity preserved
 */
export function splitGridEventByDay(
  event: Types.CalendarEventData,
  windowStart: Date,
  windowEnd: Date,
): Types.CalendarEventData[] {
  const source = { start: event.start, end: event.end };
  if (event.start.dateTime) {
    return splitTimedEventByDay(event, windowStart, windowEnd)
      .filter((segment) => segment.end.dateTime !== undefined)
      .map((segment) => ({ ...segment, _gridSource: source }));
  }

  if (!event.start.date || !event.end.date) return [];
  const start = FormatUtils.parseAllDayDate(event.start.date);
  const end = FormatUtils.parseAllDayDate(event.end.date);
  if (
    FormatUtils.getLocalDateKey(start) !== event.start.date ||
    FormatUtils.getLocalDateKey(end) !== event.end.date ||
    end <= start
  ) {
    return [];
  }

  const segments: Types.CalendarEventData[] = [];
  for (
    let day = start < windowStart ? startOfDay(windowStart) : start;
    day < end && day < windowEnd;
    day = addDays(day, 1)
  ) {
    segments.push({
      ...event,
      start: { date: FormatUtils.getLocalDateKey(day) },
      end: { date: FormatUtils.getLocalDateKey(addDays(day, 1)) },
      _gridSource: source,
    });
  }
  return segments;
}

/**
 * Split a timed event at local day boundaries, keeping every segment timed.
 *
 * 🚨 This exists because `events.ts:splitMultiDayEvent` cannot be used here. That
 * splitter rewrites a timed event's middle days as `start: { date }`, which is right
 * for a list — a middle day genuinely occupies the whole day and draws no time — and
 * wrong for a grid, where it makes the middle day of a three-day conference read as
 * all-day to everything downstream and land in the all-day band instead of drawing as
 * a full-height block in its own column. The event silently changes class.
 *
 * Segments carry `dateTime` on both ends, always. A segment covering a whole middle
 * day runs `00:00`–`24:00` in local time rather than being reshaped into a date.
 *
 * A segment of zero length is dropped, which is what keeps an event ending exactly at
 * midnight from producing an empty second day.
 *
 * An event of zero length is a different thing and is kept. A reminder has no stretch of
 * any day to cut, so the loop below would drop it, but it does happen at an instant: it
 * becomes the one segment for the day of that instant, provided the instant is inside the
 * window, and the block's minimum height draws it as a marker there (#625).
 *
 * @param event - A timed event; one with no `start.dateTime` is returned untouched
 * @param windowStart - Local midnight of the first visible day
 * @param windowEnd - Local midnight after the last visible day, exclusive
 * @returns One segment per local day the event touches inside the window
 */
export function splitTimedEventByDay(
  event: Types.CalendarEventData,
  windowStart: Date,
  windowEnd: Date,
): Types.CalendarEventData[] {
  if (!event.start.dateTime || !event.end.dateTime) {
    return [event];
  }

  const start = Zone.parse(event.start.dateTime);
  const end = Zone.parse(event.end.dateTime);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }

  if (end.getTime() === start.getTime()) {
    return start >= windowStart && start < windowEnd
      ? [
          {
            ...event,
            start: { dateTime: start.toISOString() },
            end: { dateTime: end.toISOString() },
            _isMultiDaySegment: false,
            _gridSegmentStartsEvent: true,
          },
        ]
      : [];
  }

  const firstDay = startOfDay(start < windowStart ? windowStart : start);
  const lastMoment = end > windowEnd ? windowEnd : end;
  const segments: Types.CalendarEventData[] = [];

  for (let day = firstDay; day < lastMoment && day < windowEnd; day = addDays(day, 1)) {
    const dayEnd = addDays(day, 1);
    const segmentStart = start > day ? start : day;
    const segmentEnd = end < dayEnd ? end : dayEnd;

    if (segmentEnd <= segmentStart) {
      continue;
    }

    segments.push({
      ...event,
      start: { dateTime: segmentStart.toISOString() },
      end: { dateTime: segmentEnd.toISOString() },
      _isMultiDaySegment: segments.length > 0 || segmentStart > start || segmentEnd < end,
      _gridSegmentStartsEvent: segmentStart.getTime() === start.getTime(),
    });
  }

  return segments;
}

/**
 * The minutes an already-split segment occupies on its own day.
 *
 * A segment running to the following local midnight reports `1440` rather than `0`, so
 * a block ending at midnight is drawn to the bottom of the band instead of collapsing.
 * When a backward clock change makes a positive-duration segment's displayed end minute
 * equal to or earlier than its start minute, draw its elapsed duration from that precise
 * local start. The axis has only one copy of the repeated hour; the event's actual
 * instants remain unchanged.
 *
 * An event with no duration reports the same minute twice. That is an instant, not an
 * empty interval, and the band and lane tests downstream treat it as one.
 *
 * A segment carried over from the day before starts at minute 0, even where that day has no
 * 00:00. In a zone whose clocks spring forward at midnight, such as the Azores, the day opens
 * at 01:00, and its wall clock would start the block an hour down, leaving the top row empty
 * on one day a year. A zone changing at 02:00 draws its block through the missing hour, so
 * this draws the two alike. A segment that begins its event keeps its own wall-clock start,
 * so an event starting at 01:00 that day still draws from 01:00.
 *
 * @param segment - A timed segment confined to one local day
 * @returns Start and end in minutes from that day's midnight
 */
export function segmentMinutes(segment: Types.CalendarEventData): LaneInput | null {
  if (!segment.start.dateTime || !segment.end.dateTime) {
    return null;
  }

  const start = Zone.parse(segment.start.dateTime);
  const end = Zone.parse(segment.end.dateTime);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return null;
  }

  const continues =
    segment._gridSegmentStartsEvent === false && start.getTime() === startOfDay(start).getTime();
  const startMin = continues ? 0 : minutesFromMidnight(start);
  const rawEndMin = minutesFromMidnight(end);

  // Midnight reads as 0 on the *following* day, which would invert the interval.
  let endMin = FormatUtils.getCalendarDayDiff(start, end) > 0 ? MINUTES_PER_DAY : rawEndMin;

  if (Math.floor(endMin) <= Math.floor(startMin) && Zone.offset(end) > Zone.offset(start)) {
    endMin = startMin + (end.getTime() - start.getTime()) / 60000;
  }

  return { startMin, endMin };
}

//-----------------------------------------------------------------------------
// ALL-DAY BANNERS
//-----------------------------------------------------------------------------

/**
 * Where an all-day event sits in the band above the grid.
 */
export interface BannerPlacement {
  /** Zero-based day column the banner starts in. */
  columnIndex: number;

  /** Columns it spans, at least 1. */
  span: number;

  /** The event began before the window; the banner should show a leading mark. */
  continuesBefore: boolean;

  /** The event runs past the window. */
  continuesAfter: boolean;
}

/**
 * Place an all-day event as a single banner spanning the columns it covers.
 *
 * One banner spanning its days, rather than one chip per day, is what makes a
 * multi-day event read as one thing. The alternative draws a five-day holiday as five
 * separate chips that never visually join.
 *
 * iCal end dates are exclusive, so the last covered day is the day before `end.date`.
 * An event whose start and end are equal covers no days at all; that is malformed
 * rather than empty, and returning `null` keeps a `span: 0` out of the CSS.
 *
 * A timed event drawn as a banner (`multiday_banners`) covers the dates it takes up time on:
 * from its start's to that of the moment before its end, so an end at a day's first moment
 * leaves that day out, where a midnight is missing or repeats as well.
 *
 * @param event - An all-day event, i.e. one carrying `start.date`, or a timed one drawn as a
 *   banner
 * @param visibleDayStarts - Local midnights for the day columns on screen, in render order
 * @returns The banner's placement, or `null` when it does not intersect the window
 */
export function computeBannerPlacement(
  event: Types.CalendarEventData,
  visibleDayStarts: readonly Date[],
): BannerPlacement | null {
  if (visibleDayStarts.length < 1) {
    return null;
  }

  let start: Date;
  let lastDay: Date;
  if (event.start.date) {
    start = FormatUtils.parseAllDayDate(event.start.date);
    // A missing end is a one-day event. Otherwise the iCal end is exclusive, so step back
    // one day to reach the last day the event actually covers.
    lastDay = event.end.date ? addDays(FormatUtils.parseAllDayDate(event.end.date), -1) : start;
  } else if (event.start.dateTime && event.end.dateTime) {
    const startInstant = Zone.parse(event.start.dateTime);
    const endInstant = Zone.parse(event.end.dateTime);
    start = startOfDay(startInstant);
    lastDay = startOfDay(
      endInstant > startInstant ? new Date(endInstant.getTime() - 1) : startInstant,
    );
  } else {
    return null;
  }

  if (Number.isNaN(start.getTime()) || Number.isNaN(lastDay.getTime()) || lastDay < start) {
    return null;
  }

  const normalizedDays = visibleDayStarts.map((day) => startOfDay(day));
  const coveredIndices = normalizedDays
    .map((day, index) => ({ day, index }))
    .filter(({ day }) => day >= start && day <= lastDay)
    .map(({ index }) => index);

  if (coveredIndices.length === 0) {
    return null;
  }

  const columnIndex = coveredIndices[0];
  const lastVisible = coveredIndices[coveredIndices.length - 1];

  return {
    columnIndex,
    span: lastVisible - columnIndex + 1,
    continuesBefore: start < normalizedDays[columnIndex],
    continuesAfter: lastDay > normalizedDays[lastVisible],
  };
}

/** One banner as it is drawn: an event and the run of day columns it spans. */
export interface BannerRun {
  /** The banner's event: its first day's copy, carrying its whole event's start and end. */
  readonly event: Types.CalendarEventData;

  /** The columns it spans, among all the columns passed in. */
  readonly placement: BannerPlacement;
}

/**
 * Join each banner's days into runs of consecutive columns, one banner per run.
 *
 * A day's copies of one event are joined by their whole event (`_gridSource`), and kept apart
 * where the calendars a deduplicated copy stands for change from one day to the next
 * (`_mergedFrom`), since a per-day filter can change which calendars contribute while the
 * winning event stays the same. A day the event is missing from, such as one `days_of_week`
 * leaves out, ends a run, so the banner breaks there.
 *
 * Shared by Grid's all-day band and Month's bars, so a run means the same thing in both.
 *
 * @param columns - Each day column's banner events, in column order
 * @param visibleDayStarts - Local midnights of the same columns
 * @returns One banner per run, grouped by event in the order each was first met
 */
export function resolveBannerRuns(
  columns: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>,
  visibleDayStarts: readonly Date[],
): BannerRun[] {
  const banners: BannerRun[] = [];
  const sources = new Map<
    Pick<Types.CalendarEventData, 'start' | 'end'>,
    Map<string, { event: Types.CalendarEventData; columns: number[] }>
  >();
  columns.forEach((events, column) => {
    for (const event of events) {
      const source = event._gridSource ?? event;
      let variants = sources.get(source);
      if (!variants) {
        variants = new Map();
        sources.set(source, variants);
      }
      // Per-day filters can change which calendars contribute while the winning
      // source stays the same. Keep their shared-color boundaries in the banner band.
      const contributors = contributorsOf(event);
      const existing = variants.get(contributors);
      if (existing) {
        existing.columns.push(column);
      } else {
        variants.set(contributors, { event: { ...event, ...source }, columns: [column] });
      }
    }
  });

  const bannerRuns = [...sources.values()].flatMap((variants) => [...variants.values()]);
  for (const { event, columns: covered } of bannerRuns) {
    const runs: Array<{ first: number; last: number }> = [];
    for (const column of covered) {
      const previous = runs[runs.length - 1];
      if (previous && previous.last + 1 === column) previous.last = column;
      else runs.push({ first: column, last: column });
    }
    for (const { first, last } of runs) {
      const placement = computeBannerPlacement(event, visibleDayStarts.slice(first, last + 1));
      if (placement) {
        banners.push({
          event,
          placement: { ...placement, columnIndex: placement.columnIndex + first },
        });
      }
    }
  }
  return banners;
}

/**
 * Which calendars a merged event stands for, as one value to compare: a run of it breaks where they
 * change, since they give it its color.
 *
 * @param event - The event
 * @returns The calendars
 */
export function contributorsOf(event: Types.CalendarEventData): string {
  return JSON.stringify(event._mergedFrom?.map((entry) => entry.entityId) ?? []);
}

/**
 * Put each span on the lowest row free across all its columns, in the order given.
 *
 * Greedy first fit, the same shape as the timed lane packing: a span takes the first row in
 * which nothing placed before it overlaps its columns, or opens a row below the others. Shared
 * by Grid's all-day band and Month's lines. A span `rows` tall, as Month's line of larger text
 * is, takes the first run of that many rows all free across its columns.
 *
 * @param spans - Column ranges, each from `start` up to `end`, exclusive, and how many rows
 *   each takes, 1 where it does not say
 * @param maxRows - Rows that may be opened; a span finding none free past them gets none
 * @returns Each span's first row, from 0, index-aligned with `spans`; -1 for a span left out
 */
export function lowestFreeRows(
  spans: ReadonlyArray<{ readonly start: number; readonly end: number; readonly rows?: number }>,
  maxRows = Infinity,
): number[] {
  const rowSpans: Array<Array<[number, number]>> = [];
  const free = (row: number, start: number, end: number) =>
    (rowSpans[row] ?? []).every(([from, to]) => end <= from || start >= to);
  return spans.map(({ start, end, rows = 1 }) => {
    let row = 0;
    while (
      Array.from({ length: rows }, (_, offset) => row + offset).some((at) => !free(at, start, end))
    ) {
      row++;
    }

    if (row + rows > maxRows) return -1;
    for (let at = row; at < row + rows; at++) {
      while (rowSpans.length <= at) rowSpans.push([]);
      rowSpans[at].push([start, end]);
    }
    return row;
  });
}

/**
 * Where a timed block was drawn, read back from the properties its template wrote.
 *
 * @param block - The block's element
 * @returns Its top and height in percent of its day, NaN where it was given none
 */
export function blockSpanPct(block: HTMLElement): { top: number; height: number } {
  const read = (edge: string) =>
    Number.parseFloat(block.style.getPropertyValue(`--calendar-card-grid-block-${edge}`));
  return { top: read('top'), height: read('height') };
}
