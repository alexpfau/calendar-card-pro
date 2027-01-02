/**
 * Grid view rendering for Calendar Card Pro.
 *
 * The list and column views share leaves and event presentation, and so does this one.
 * This file owns only the grid-view axis: an hour scale, day columns placed against it,
 * a band of all-day banners between the headers and the body, and the now line.
 *
 * The geometry itself lives in `utils/grid.ts` and is pure. Nothing here computes a
 * position; it asks for one and turns it into a style. That split is what lets the hard
 * part — DST, overlap packing, banner spans — be tested without a DOM.
 *
 * @see renderGroupedEvents in `render.ts` for the list-view counterpart
 * @see renderColumnGroupedEvents in `column.ts` for the day-column counterpart
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { type DaySeparator, computeDayBoundaries, resolveSeparator } from './day-separators';
import { gridBannerAccessibleName, gridEventAccessibleName } from './grid-accessibility';
import {
  GRID_BLOCK_FLOOR_PX,
  GRID_BLOCK_GAP_ABOVE,
  GRID_BLOCK_TOP,
  TODO_MARKER_REACH_PX,
} from './grid-block';
import * as Overlaps from './grid-overlaps';
import { renderPast } from './grid-past';
import type * as LaneRender from './lanes';
import * as Leaves from './leaves';
import * as Presentation from './presentation';
import * as PrivateLock from './private-lock';
import * as TextScale from './text-scale';
import {
  type TodoGridInput,
  type TodoGridMark,
  type TodoGridMarks,
  type TodoGridSpot,
  todoLeavesOf,
} from './todo-seam';
import { keepsMouse, stopCardGesture } from './toolbar';
import * as Config from '../config/config';
import * as Constants from '../config/constants';
import { NO_LANE } from '../config/profiles';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { languageDirection } from '../translations/language-codes';
import * as Localize from '../translations/localize';
import * as ColorMix from '../utils/color-mix';
import * as Dates from '../utils/dates';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as Grid from '../utils/grid';
import * as CascadeThreshold from '../utils/grid-cascade-threshold';
import { GRID_HOUR_PROPERTY } from '../utils/grid-hours';
import * as Lanes from '../utils/lanes';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// EVENT SORTING
//-----------------------------------------------------------------------------

/**
 * One day's events, separated into the two things the grid draws differently.
 */
interface DayParts {
  /** All-day events, which belong in the band above the axis. */
  allDay: Types.CalendarEventData[];

  /** Timed segments confined to this day, with their minute extents resolved. */
  timed: Array<Types.CalendarEventData & Grid.LaneInput>;
}

/**
 * The rows a column-long element spans: the all-day band (`3`), the time body (`4`), or both
 * (`3 / span 2`). The band's piece is drawn in the band's own box (`.grid-allday-row`) and the
 * body's below it; one element spans both only while there is no band, when row 3 is empty.
 */
type GridRows = '3' | '4' | '3 / span 2';

/** The column of Grid's first day, after the hour axis. */
const FIRST_DAY = 2;

/**
 * Which of the grid's columns for days one is in.
 *
 * @param element - A day's date or its hours
 * @returns The column, from 0, and 0 for none
 */
export const columnOf = (element: Element | undefined): number => {
  const [column] = /\d+/.exec((element as HTMLElement)?.style.gridColumn ?? '') ?? [];
  return column === undefined ? 0 : Number(column) - FIRST_DAY;
};

/**
 * Days drawn on either side of those in view, which slide through the events area (`grid-run.ts`). The
 * grid has columns for more of them than are drawn, so that one that comes or goes moves none of the
 * others, and the axis stays at their start while they begin before it.
 */
export interface GridStrip {
  /** Whether they go from right to left. */
  readonly isRtl: boolean;
  /** The column the first day drawn stands in, from 0, and how many there are. */
  readonly from: number;
  readonly columns: number;
  /** Which of the days drawn is the first in view at rest, and how many are. */
  readonly first: number;
  readonly inView: number;
  /** How wide a day is, and the hour axis, in pixels. */
  readonly dayPx: number;
  readonly gapPx: number;
  /** How wide what is in view is, with what stays before the days. */
  readonly widthPx: number;
  readonly axisPx: number;
  /** Where the columns begin, in pixels from where the axis does: before it by the days drawn there. */
  readonly startPx: number;
  /**
   * How many rows the days in view give the all-day band, which those that slide in keep to; and while days
   * give way to others (`comes`), the most either has, so that what leaves with a day is drawn until then.
   */
  readonly rows: { now: number; most: number; readonly comes: boolean };
  /** What a day drawn holds, as text (`GridDays.saysOf`), and what its elements are told by. */
  readonly says: ReadonlyArray<string>;
  readonly keys: ReadonlyArray<string>;
}

/** Where the strip begins, as its style says it: the grid stands out by its inset. */
export const stripStart = (px: number): string =>
  `calc(${px}px - var(--calendar-card-grid-inset, 0px))`;

/**
 * Split a day's events into the band and the body.
 *
 * A placeholder for an empty day is dropped outright: the grid already shows an empty
 * day as an empty column of axis, which says the same thing without occupying a row.
 *
 * `allDay` holds everything drawn in the band: all-day events, and a timed event's days
 * where `multiday_banners` draws it as a banner (`_gridBanner`).
 *
 * @param day - Grouped day whose events to sort
 * @returns The day's events, separated
 */
function sortDayEvents(day: Types.EventsByDay): DayParts {
  const allDay: Types.CalendarEventData[] = [];
  const timed: Array<Types.CalendarEventData & Grid.LaneInput> = [];

  for (const event of day.events) {
    if (event._isEmptyDay) {
      continue;
    }

    if (!event.start.dateTime || event._gridBanner) {
      allDay.push(event);
      continue;
    }

    const extent = Grid.segmentMinutes(event);

    if (extent) {
      timed.push({ ...event, ...extent });
    }
  }

  return { allDay, timed };
}

/**
 * A day's events that stand among the hours, with the minutes each covers on it.
 *
 * @param day - The day, grouped for Grid
 * @returns Its timed events, without those drawn as banners
 */
export function timedOn(day: Types.EventsByDay): ReadonlyArray<Grid.LaneInput> {
  return sortDayEvents(day).timed;
}

/**
 * Render one vertical separator, centered in the gutter before a day column.
 *
 * The rule overlays the outer grid and is pulled into the gap with a negative margin,
 * so enabling it paints the boundary without changing day-column widths.
 *
 * Grid has four rows: week numbers, day headers, all-day banners and the time body. The
 * rules run the last two, so a day column is ruled from under its date down to the foot
 * of the axis, as macOS Calendar draws it. Week numbers and dates stay clear — they are
 * labels, not ruled paper.
 *
 * 🚨 They used to stop at the band, on the reasoning that a rule crossing a spanning
 * all-day banner would make one event read as chopped into days. That reasoning was
 * sound and the remedy was wrong: the band now carries a `z-index` above the rules, so a
 * banner paints **over** them and reads as continuous, while the empty part of the band
 * shows the day columns it belongs to. Removing that `z-index` brings the original defect
 * straight back, which is why it is a declaration with a comment rather than a default.
 *
 * While there is a band, a rule is drawn as two pieces, one per row: the band's in its own
 * box (`.grid-allday-row`), which stays put while the hours scroll, and the body's below it.
 * One element spanning both rows would scroll away from under the band. The pieces meet on a
 * row line, so the two read as the one rule they replace.
 *
 * @param separator - The resolved rule for this gutter
 * @param columnIndex - Zero-based day column the rule precedes
 * @param gap - The grid's column gap, i.e. the resolved `day_spacing`
 * @param rows - The rows the rule spans: the band's, the body's, or both while there is no band
 * @returns Rendered separator
 */
function renderDaySeparator(
  separator: DaySeparator,
  columnIndex: number,
  gap: string,
  rows: GridRows,
): TemplateResult {
  return html`
    <div
      class="grid-separator grid-separator-${separator.kind}"
      style=${styleMap({
        gridColumn: String(columnIndex + FIRST_DAY),
        gridRow: rows,
        width: separator.width,
        '--calendar-card-grid-rule-paint': ColorMix.floorColor(separator.color),
        color: separator.ink,
        marginInlineStart: `calc(-0.5 * (${gap} + ${separator.width}))`,
      })}
    ></div>
  `;
}

/**
 * Render one horizontal rule across the day columns at an all-day band boundary.
 *
 * Unbroken, which is the whole point: the per-day header rule these replace was drawn
 * inside each day header, so `day_spacing` cut it into one dash per column and the row it
 * was supposed to close read as a row of ticks. One element spanning every day track
 * covers the gutters too, so the band sits in a frame rather than beside one.
 *
 * 🚨 It starts at the first day column, not at the card's edge, and both earlier answers
 * were wrong in opposite directions. `1 / -1` runs the rule across the hour axis as well,
 * which puts a horizontal line beside the hour labels where macOS Calendar has none;
 * canceling the card's inset on top of that ran it out to the card's own edges and made
 * the grid look framed by the card rather than ruled inside it. `2 / -1` is the range the
 * hourly rules already use — `renderRules` spans `2 / span columnCount`, which ends on the
 * same line — so the horizontal rules of the grid now all begin and end together, at the
 * left edge of the first day column and the right edge of the last.
 *
 * That also means `.grid-boundary` carries no inline margin. The negative one it used to
 * have existed only to escape the container's padding, and there is nothing left to
 * escape.
 *
 * 🚨 The two rules take **different options**, and that is the correctness fix rather than
 * a styling choice. Both used to come from `day_separator_*`, the lower one as
 * `scaleLength(day_separator_width, 2)` — so one option drove the rule between two days,
 * the rule under the date row, the rule under the band and the ink of every hour rule.
 * Four visually distinct rules, one key, and a long-standing option quietly meaning
 * something new in one view. The upper rule is now `day_header_separator_*`, which already
 * existed as a grid-only key and already named exactly this boundary; the lower is
 * `allday_band_line_*`, new, and a literal rather than a multiple of anything, because a
 * derivation across two independently settable options is a coupling the user cannot see.
 * `2px` is what the old derivation produced at the shipped width, so nothing moved.
 *
 * macOS Calendar still draws the lower boundary heavier than the hour rules — that is a
 * boundary between two kinds of row rather than between two hours — and the defaults keep
 * that proportion. What changed is that a user can now break it.
 *
 * An explicit height keeps a rule out of the row sizing, and `alignSelf` decides which
 * edge of its row it sits on, so turning the frame on cannot change how tall the band or
 * the axis is.
 *
 * 🚨 The lower rule grows **upward, into the band**, rather than downward into the time
 * body. Drawn at the top of row 4 it bled into the first events of the day and sat on the
 * body's own first hour rule; drawn at the end of row 3 it lands inside the band's bottom
 * padding, where it is the band's floor rather than the body's ceiling — and the padding
 * is sized from the rule so the banners above it keep the same clear space they keep under
 * the upper rule.
 *
 * With no banners there is no band to grow into: row 3 collapses, so the rule hangs from the
 * top of the empty row 3 into the top of the body, by a negative margin as deep as the rule.
 * That draws it on the same pixels as a rule at the top of row 4 while keeping it in the
 * band's box, which then stays with the day headers when the hours scroll; the margin is what
 * keeps the empty row at no height.
 *
 * @param kind - Which boundary this is, used for the class
 * @param width - Resolved CSS length for the rule
 * @param color - Resolved CSS color for the rule
 * @param alignSelf - Which edge of row 3 it sits on
 * @param overhang - Whether it hangs below the row rather than sitting inside it
 * @returns The rendered rule
 */
function renderGridBoundary(
  kind: 'band-top' | 'band-bottom',
  width: string,
  color: string,
  alignSelf: 'start' | 'end',
  overhang = false,
) {
  return html`
    <div
      class="grid-boundary grid-boundary-${kind}"
      aria-hidden="true"
      style=${styleMap({
        gridColumn: '2 / -1',
        gridRow: '3',
        alignSelf,
        height: width,
        ...(overhang ? { 'margin-block-end': `calc(-1 * ${width})` } : {}),
        '--calendar-card-grid-rule-paint': ColorMix.floorColor(color),
      })}
    ></div>
  `;
}

/**
 * Render the rule that closes the body at the band's configured end.
 *
 * The hour rules stop one hour short of the bottom edge, because a
 * `repeating-linear-gradient` paints each rule *downward* from its boundary and the
 * boundary at 100% is outside the box. So the body trailed off into the card's padding
 * with nothing under it, which reads worst where a block runs to the edge — a block
 * carrying the clipped-end marking said "this continues past the window" and then had
 * nothing to continue past.
 *
 * 🚨 It is drawn only where the ruling would have drawn one, which the caller decides
 * with `Grid.bandEndHasRule`. This element is the gradients' missing last rule, not a
 * frame around the body: `end_time: 21:30` on hourly rules gets no line, because no
 * interior 21:30 gets one either. Drawing it unconditionally put a rule at a time the
 * cadence never rules, which is a line the user cannot account for from their own config.
 *
 * Drawn as an element rather than as a third gradient stop for the same reason the band's
 * own rules are: it has to sit at the END of its row, and a gradient cannot be told to.
 * `alignSelf: 'end'` puts its lower edge on the band's lower edge, so it grows *upward*
 * into the last pixel of the body rather than downward into the card's padding — the same
 * direction the band's heavier rule grows, and the reason a block ending at `end_time`
 * terminates against a line instead of under one.
 *
 * It takes its width from `--calendar-card-grid-rule-width` in the stylesheet rather than
 * from an inline height, so "matching the hour rules that precede it" is one value read
 * twice rather than a literal repeated in two files.
 *
 * @param color - Resolved color for one hour rule
 * @returns The closing rule
 */
function renderGridEndRule(color: string): TemplateResult {
  return html`
    <div
      class="grid-boundary grid-boundary-body-end"
      aria-hidden="true"
      style=${styleMap({
        gridColumn: '2 / -1',
        gridRow: '4',
        alignSelf: 'end',
        '--calendar-card-grid-rule-paint': ColorMix.floorColor(color),
      })}
    ></div>
  `;
}

/**
 * Render the weekend tint, one element per run of adjacent weekend days.
 *
 * A stripe of its own rather than a background on `.grid-day-body`, because the tint has
 * to run further than the body does: from immediately under the date row, through the
 * all-day band, and down the time grid, so a weekend reads as one continuous column
 * rather than as a tinted rectangle with the band floating above it. Spanning rows 3 and
 * 4 is what buys that, and it costs nothing when the band is empty — row 3 is an `auto`
 * track and an empty stripe gives it no height to take.
 *
 * 🚨 A **run**, not a day, and that is what closes the gutter. One element per weekend day
 * left the `day_spacing` gutter between Saturday and Sunday untinted, so the weekend read
 * as two stripes where macOS Calendar has one block; a grid area spanning two tracks covers
 * the gutter between them, so the tint is continuous for free and cannot spill past the
 * ends of the run. That last part is the reason for spanning rather than for a negative
 * margin, which would have needed a rule about which side to bleed on and would have got
 * the outer edges wrong at some window.
 *
 * A run is grown from **adjacency**, never from a hardcoded Saturday and Sunday.
 * `WEEKEND_BY_COUNTRY` gives Israel a Friday–Saturday weekend and Afghanistan a
 * Thursday–Friday one, whose interior boundaries are somewhere else entirely, and Iran,
 * India and Uganda a single weekend day, which has no interior boundary at all and must
 * stay one column wide.
 *
 * Both halves of adjacency are required, and the second is not redundant. Two weekend days
 * can be neighboring **columns** without being neighboring **dates** — a card with
 * `show_empty_days: false` can drop every weekday between a Sunday and the next Saturday,
 * which would otherwise bleed a tint across a gutter six days wide.
 *
 * The date row is deliberately outside the span. It is a label, not part of the day's
 * field, and macOS Calendar leaves it clear too.
 *
 * Painted behind everything by being a plain grid item: banners, blocks and rules are
 * either positioned or carry a `z-index`, so they all paint later whatever the DOM order.
 *
 * While today's own tint paints, today leaves the run, and a run breaks there: today's tint
 * replaces the weekend one rather than stacking on it, which two translucent colors would
 * otherwise do. The gutter beside today then stays clear, as it does beside a weekday.
 *
 * While there is a band, each run is drawn twice, once per row, as the day separators are
 * (`renderDaySeparator`): the band's piece in the band's box, the body's below it.
 *
 * @param days - Days on screen, in order
 * @param hass - Home Assistant instance, whose country decides which days are the weekend,
 *   or its language when no country is set
 * @param todayIndex - Today's position in `days` when today carries a tint of its own, or -1
 * @param rows - The rows each stripe spans
 * @param from - The column of the first of them
 * @param cuts - The days a run is not to reach across, at the edges of what is in view
 * @returns One stripe per run of adjacent weekend days
 */
function renderWeekendStripes(
  days: Types.EventsByDay[],
  hass: Types.Hass | null | undefined,
  todayIndex: number,
  rows: GridRows,
  from: number,
  cuts: ReadonlySet<number>,
): TemplateResult[] {
  const runs: Array<{ start: number; span: number }> = [];

  days.forEach((day, index) => {
    const date = new Date(day.timestamp);

    if (!FormatUtils.isWeekendDate(date, hass)) {
      return;
    }

    if (index === todayIndex) {
      return;
    }

    const open = runs[runs.length - 1];
    const joins =
      open !== undefined &&
      !cuts.has(index) &&
      open.start + open.span === index &&
      FormatUtils.getCalendarDayDiff(new Date(days[index - 1].timestamp), date) === 1;

    if (joins) {
      open.span += 1;
    } else {
      runs.push({ start: index, span: 1 });
    }
  });

  return runs.map(
    ({ start, span }) => html`
      <div
        class="grid-weekend"
        aria-hidden="true"
        style=${styleMap({ gridColumn: `${start + from} / span ${span}`, gridRow: rows })}
      ></div>
    `,
  );
}

/**
 * Render today's tint: one stripe down today's column.
 *
 * The weekend stripe's twin, on the same rows and the same rung of the painting ladder, so
 * it runs from under the date row through the all-day band and down the hours, beneath the
 * rules, the now line and the blocks. One column wide by definition, so it never reaches
 * into a gutter.
 *
 * @param column - Today's column
 * @param rows - The rows the stripe spans
 * @returns Today's stripe
 */
function renderTodayStripe(column: number, rows: GridRows): TemplateResult {
  return html`
    <div
      class="grid-today"
      aria-hidden="true"
      style=${styleMap({ gridColumn: `${column} / span 1`, gridRow: rows })}
    ></div>
  `;
}

/**
 * Render the column tints the grid paints behind everything: the weekend's, then today's.
 *
 * One binding for both, so a card with today's tint off renders exactly the markup it
 * rendered before the option existed.
 *
 * Today is found once, here, and handed to both passes, so a render straddling midnight
 * cannot leave a day in a weekend run and under today's stripe at once. It is read from the
 * clock rather than from the render's `now`, as the `today` class on the day's header and
 * body is, because the raised blocks' backdrops repaint today's tint by that class: the
 * stripe and the class have to name the same day. The card's midnight repaint moves both.
 *
 * @param days - Days on screen, in order
 * @param hass - Home Assistant instance, which decides the weekend
 * @param weekendTint - Resolved `weekend_background_color`
 * @param todayTint - Resolved `today_background_color`
 * @param rows - The rows the stripes span
 * @param from - The column of the first of them
 * @param cuts - As `renderWeekendStripes` takes them
 * @returns The stripes, or `nothing` when neither tint paints
 */
function renderDayTints(
  days: Types.EventsByDay[],
  hass: Types.Hass | null | undefined,
  weekendTint: string,
  todayTint: string,
  rows: GridRows,
  from: number,
  cuts: ReadonlySet<number>,
): TemplateResult[] | typeof nothing {
  const weekend = ColorMix.paintsSomething(weekendTint);
  const today = ColorMix.paintsSomething(todayTint);

  if (!weekend && !today) {
    return nothing;
  }

  const todayIndex = today
    ? days.findIndex((day) => Leaves.classifyDay(day.timestamp).isToday)
    : -1;

  return [
    ...(weekend ? renderWeekendStripes(days, hass, todayIndex, rows, from, cuts) : []),
    ...(todayIndex === -1 ? [] : [renderTodayStripe(todayIndex + from, rows)]),
  ];
}

//-----------------------------------------------------------------------------
// TIME AXIS
//-----------------------------------------------------------------------------

/**
 * Render the hour labels down the left gutter.
 *
 * Each label is positioned by the same percentage arithmetic as the events, so the two
 * cannot drift apart — the misalignment that appears the moment a label is laid out by
 * one rule and a block by another.
 *
 * Labels are centered on their rule where their line box fits, then clamped inside the
 * axis so a short fixed-height grid cannot create scrollable overflow.
 *
 * 🚨 There is nothing special about the band's own end here, and there used to be. Every
 * label comes from `axisLabelMinutes`, which includes the closing boundary only when it
 * falls on the label cadence like any other; a band ending at `21:30` gets a label there
 * at a half-hourly cadence and none at an hourly one, because no interior `21:30` would
 * get one either. The label list is therefore one list, and the
 * clamp — not a second rule here — is what places its ends. The first label resolves to
 * `clamp(0px, -0.5em, …)` and lands flush at the top, entirely BELOW its rule, so it
 * cannot bleed up into the all-day band. A label at 100% resolves to
 * `clamp(0px, 100% - 0.5em, 100% - 1em)`, which the upper bound wins, so it lands flush at
 * the bottom, entirely ABOVE the closing rule. The treatment is symmetric with the first
 * by construction rather than by a second declaration, and it is why the label cannot
 * influence the card's height: it is absolutely positioned inside an `overflow: hidden`
 * axis whose height is the body row's, so there is no box for it to grow. Centering it on
 * the rule instead would need `overflow: visible` here, which is the one declaration
 * keeping a compressed axis from extending the card past its configured `height`.
 *
 * Labels and rules are deliberately independent: a half-hourly cadence against hourly
 * ruling draws `12:30` with no line beside it, which reads as a landmark in the gutter
 * rather than as a missing rule.
 *
 * The now pill is drawn in a track of its own laid over the axis's cell, not inside the axis: it
 * reaches past the axis into the card's padding, and a box that clips one axis and shows the other
 * does not hold in Safari. Once WebKit gives the axis a layer of its own, its clip cuts both ways,
 * and the pill was cut at the axis's start.
 *
 * @param band - The visible band
 * @param config - Card configuration
 * @param hass - Home Assistant instance, for locale-aware hour formatting
 * @param nowLine - Where the now pill goes, or `null` where none is drawn
 * @param showNowLine - Whether the now indicator is on, which lays the pill's widest reading into
 *   the axis's sizer even where none is drawn
 * @param width - How wide it is, where its column has a width measured from it (`GridStrip.axisPx`)
 * @returns Rendered axis labels, and the now pill's track after them
 */
function renderAxis(
  band: Grid.GridBand,
  config: Types.Config,
  hass: Types.Hass | null | undefined,
  nowLine: NowLine | null,
  showNowLine: boolean,
  width?: string,
): TemplateResult {
  const bandLength = band.endMin - band.startMin;
  const use24h = FormatUtils.resolveTimeFormat24h(config, hass);
  const pill = ViewConfig.axisHoldsNowPill(config);
  const cadence = Grid.axisCadenceMinutes(
    Number(ViewConfig.resolveTimeGridOption(config, 'axis_label_minutes')),
  );
  const withMinutes = cadence % 60 !== 0;
  const labels = Grid.axisLabelMinutes(band, cadence).map((minute) => ({
    // A 12-hour label read "AM 9" in a right-to-left card; isolated, it reads "9 AM".
    text: FormatUtils.isolateClockReadings(formatAxisLabel(minute, use24h, withMinutes)),
    topPct: ((minute - band.startMin) / bandLength) * 100,
  }));

  return html`
    <div
      class=${nowLine !== null && pill ? 'grid-axis grid-axis-pill' : 'grid-axis'}
      style=${styleMap({
        gridColumn: '1',
        gridRow: '4',
        ...(width !== undefined && { width }),
        ...(nowLine ? { '--calendar-card-grid-now-top': `${nowLine.pct}%` } : {}),
      })}
    >
      <div class="grid-axis-sizer" aria-hidden="true">
        ${labels.map(({ text }) => html`<span>${text}</span>`)}
        ${
          showNowLine && pill
            ? html`<span class="grid-now-pill-sample"><span>${NOW_PILL_SAMPLE}</span></span>`
            : nothing
        }
      </div>
      ${labels.map(
        ({ text, topPct }) =>
          html`<div
            class="grid-axis-label"
            style=${styleMap({
              '--calendar-card-grid-axis-label-top': `${topPct}%`,
            })}
          >
            ${text}
          </div>`,
      )}
    </div>
    ${
      nowLine && pill
        ? html`<div
            class="grid-now-pill-track"
            style=${styleMap({
              gridColumn: '1',
              gridRow: '4',
              '--calendar-card-grid-now-top': `${nowLine.pct}%`,
            })}
          >
            <div class="grid-now-pill-anchor">
              <div class="grid-now-pill" aria-hidden="true">
                ${nowPillReading(nowLine.at, use24h, config.time_two_digit_hours)}
              </div>
            </div>
          </div>`
        : nothing
    }
  `;
}

/**
 * Where the now indicator is drawn: the minute it shows and its place in the band.
 */
interface NowLine {
  /** The current minute, seconds dropped. */
  at: Date;
  /** Distance from the top of the band, as a percentage. */
  pct: number;
}

/**
 * The widest reading the now pill can show, laid into the axis's hidden sizer.
 *
 * The axis is as wide as its widest content. The pill reaches past it into the card's padding,
 * so the sizer counts the pill less that reach (`.grid-now-pill-sample`), which at the shipped
 * sizes leaves the hour labels the widest and the axis at their width. Where the reach falls short,
 * the pill widens the axis, and sized from this rather than from the pill shown, the axis holds one
 * width whatever the time and whichever days are shown. The pill's digits are tabular, so any
 * two-digit hour is the widest.
 */
const NOW_PILL_SAMPLE = '22:58';

/**
 * The time the now pill reads: hours and minutes, `14:50` or `2:50`.
 *
 * A 12-hour reading leaves out its day period. The hour labels beside it already say AM or PM, and
 * the period would make the pill half again as wide.
 *
 * @param at - The minute to read
 * @param use24h - Whether the card writes 24-hour times
 * @param twoDigitHours - Whether hours are padded to two digits
 * @returns The reading
 */
export function nowPillReading(at: Date, use24h: boolean, twoDigitHours: boolean): string {
  const hours = use24h ? Zone.hours(at) : Zone.hours(at) % 12 || 12;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${twoDigitHours ? pad(hours) : hours}:${pad(Zone.minutes(at))}`;
}

/**
 * Format one axis label.
 *
 * Hour-only at an hourly cadence or coarser, deliberately: `FormatUtils.formatTime`
 * always emits minutes, and `06:00` down the whole gutter spends width on three
 * characters that never change. Below the hour every label carries minutes instead —
 * `12:00, 12:30, 13:00`, not a bare `12` beside a `12:30` — because a gutter that mixes
 * the two reads as two different kinds of landmark. The decision is the cadence's, not
 * the individual label's, which is why `withMinutes` is passed in rather than derived
 * from `minutes % 60`.
 *
 * The 12-hour form is the wide one: `12:30 PM` against `12 AM`. `axis_width` defaults to
 * `max-content`, so the gutter absorbs that on its own — and the column-fit arithmetic in
 * `view.ts` reserves for it separately, since that runs before any gutter exists.
 *
 * 🚨 Hour 24 is wrapped to 0, and it is reachable straight from the editor: `end_time`
 * accepts `24:00`, the one bound that is a minute count rather than a clock reading, and
 * `axisLabelMinutes` emits it as a cadence boundary like any other. Unwrapped it would
 * label `24` in 24-hour mode and — worse, because it looks like a real time — `12 PM` in
 * 12-hour mode, since 24 is not less than 12 and 24 % 12 is 0.
 *
 * @param minutes - Minutes from midnight, 0-1440, where 1440 is midnight at the end
 * @param use24h - Whether to use 24-hour time
 * @param withMinutes - Whether the cadence puts minutes on every label
 * @returns The label
 */
function formatAxisLabel(minutes: number, use24h: boolean, withMinutes: boolean): string {
  const wrapped = Math.floor(minutes / 60) % 24;
  const minute = String(minutes % 60).padStart(2, '0');

  if (use24h) {
    return withMinutes ? `${wrapped}:${minute}` : String(wrapped);
  }

  const suffix = wrapped < 12 ? 'AM' : 'PM';
  const twelve = wrapped % 12 === 0 ? 12 : wrapped % 12;

  return withMinutes ? `${twelve}:${minute} ${suffix}` : `${twelve} ${suffix}`;
}

/**
 * Render the horizontal rules across the body.
 *
 * Drawn as a repeating gradient rather than as one element per slot, so a day at a
 * 15-minute resolution costs one painted layer instead of sixty elements per column.
 *
 * 🚨 The topmost line of the body is drawn once, by the band's own lower frame rule, and
 * this layer is masked so it cannot draw it a second time. A band opening on the hour puts
 * a gradient rule at 0% — exactly where that frame rule sits — and the two do not merge,
 * they composite: `var(--divider-color)` is translucent, so the overlap paints darker than
 * either. Measured on the deployed build at the band boundary: one row at
 * `rgb(173, 173, 173)` above a row at `rgb(224, 224, 224)`, which is three translucent
 * layers against one and reads as a thin rule stacked on a thicker one.
 *
 * Shifting the offset does NOT fix it, and that was measured too rather than reasoned
 * about. A `repeating-linear-gradient` tiles in **both** directions from its first stop, so
 * an offset of one whole period is the same phase as an offset of none: the deployed build
 * reported `hour-offset: 6.666667%` against a `6.666667%` period and still painted a rule
 * at the top of the body. The mask on `.grid-rules` is what removes it, and it is exact —
 * insetting the layer instead would leave every rule up to half a pixel out from the blocks
 * it is supposed to align with, because the percentages would resolve against a shorter box.
 *
 * 🚨 The slot gradient is painted in `transparent` when the slot IS the hour, and that is
 * not a tidy-up. Translucent ink composites rather than merging, so two identical patterns
 * are not one pattern drawn twice — they are one pattern drawn at nearly twice the ink.
 * Measured on the deployed build at the shipped `slot_minutes: 60`: an hour rule came back
 * `rgb(197, 197, 197)` where a vertical day rule of the same color and width came back
 * `rgb(224, 224, 224)`, which is 0.226 alpha against 0.12. The stylesheet claimed the two
 * families carried identical ink and they had not since the slot gradient arrived.
 *
 * Below the hour the doubling is left alone, because there it says something: a rule that
 * is both a slot boundary and an hour boundary paints darker than one that is only a slot
 * boundary, which is the hierarchy macOS Calendar draws by hand.
 *
 * The pattern itself is described by {@link ruleProperties}, written on the container
 * rather than here, because a stacked block repaints the same pattern inside itself.
 *
 * @param columnCount - Day columns to span
 * @param from - The first of them
 * @returns The ruled backdrop
 */
function renderRules(columnCount: number, from: number): TemplateResult {
  return html`
    <div
      class="grid-rules"
      aria-hidden="true"
      style=${styleMap({ gridColumn: `${from} / span ${columnCount}`, gridRow: '4' })}
    ></div>
  `;
}

/**
 * Describe the hour and slot rule pattern as custom properties.
 *
 * Written on `.grid-container` so two painters inherit one description: `.grid-rules`,
 * which draws the pattern behind every block, and a stacked block's backdrop, which repaints
 * it because the block hides whatever is beneath it. Two copies of these values
 * would be two chances for a stacked block's lines to drift off the grid's.
 *
 * Every offset and period is a percentage of the band, so either painter only has to
 * size its gradient to the band's height for the rules to land on the same rows.
 *
 * @param band - The visible band
 * @param slotMinutes - Configured rule spacing
 * @param ruleColor - Resolved `hour_line_color`
 * @returns Custom properties for the container's inline style
 */
function ruleProperties(
  band: Grid.GridBand,
  slotMinutes: number,
  ruleColor: string,
): Record<string, string> {
  const bandLength = band.endMin - band.startMin;
  const slotPct = (slotMinutes / bandLength) * 100;
  const hourPct = (60 / bandLength) * 100;
  const slotOffsetPct =
    (((slotMinutes - (band.startMin % slotMinutes)) % slotMinutes) / bandLength) * 100;
  const hourOffsetPct = (((60 - (band.startMin % 60)) % 60) / bandLength) * 100;
  const rule = ColorMix.floorColor(ruleColor);

  return {
    '--calendar-card-grid-rule-color': rule,
    '--calendar-card-grid-slot-color': slotMinutes < 60 ? rule : 'transparent',
    '--calendar-card-grid-slot-pct': `${slotPct}%`,
    '--calendar-card-grid-hour-pct': `${hourPct}%`,
    '--calendar-card-grid-slot-offset': `${slotOffsetPct}%`,
    '--calendar-card-grid-hour-offset': `${hourOffsetPct}%`,
  };
}

//-----------------------------------------------------------------------------
// EVENT BLOCKS
//-----------------------------------------------------------------------------

/**
 * Compose a block's vertical geometry from its placement.
 *
 * The percentages arrive from `computeEventPlacement`, which knows minutes and nothing
 * else — deliberately, so a fixed content height can compress the whole grid with no
 * arithmetic. The pixel of clearance is composed onto them in the stylesheet rather than
 * folded in here, because a percentage of a band whose height this card does not yet know
 * cannot express "one pixel". So this returns custom properties and `.grid-event` does the
 * `calc()`; `top` and `height` are never written from here.
 *
 * The gap the stylesheet reaches for is `--calendar-card-grid-event-gap`, the same
 * property that already holds a block a pixel clear of its column edges, so a block clears
 * its neighbors by one value on every side. A block starting at 13:00 used to draw its
 * top edge exactly on the 13:00 rule, which reads as the block hanging off the line rather
 * than sitting under it; macOS Calendar leaves the same small gap it leaves between
 * columns.
 *
 * 🚨 The upper edge additionally clears `--calendar-card-grid-rule-width`, and the lower
 * one must not. An hour rule paints downward from its boundary, so the gap alone puts a
 * block's top edge on the rule's underside with nothing between them — see the composition
 * comment on `.grid-event`, which carries the measurement.
 *
 * 🚨 Both clearances are owed to a rule, so both follow the ruling. A block starting off
 * every rule keeps the gap above and no rule allowance, or it would stand a pixel below its
 * own start time for a line that is not there. A block ending off every rule keeps nothing
 * below and runs to its end. Two blocks handing over at 12:30 are therefore one gap apart —
 * kept apart by both clearances they drew three pixels of empty grid, which reads as time
 * passing between them — and a block's height never depends on what starts beneath it, so
 * two lunches from 12:30 to 13:30 are the same height whether or not work resumes at 13:30.
 *
 * 🚨 On a rule, two blocks that touch in time — one ends at the instant the next starts,
 * directly above it — both meet the rule, which is then the line between them: the upper
 * runs to its end and the lower sits flush under the rule. That seam is never narrower than
 * the gap, which is what still tells two touching blocks from one calendar apart when
 * `hour_line_width` is `0`. The cost is that a block with a neighbor touching it on a rule
 * is a pixel taller at that edge than one standing alone, which keeps clear of the line.
 *
 * 🚨 Per edge, not per block, and the clipped ends are why. A block running past the band
 * edge is cut off there rather than ending there, so a gap at that edge would draw the one
 * thing the clipping marks exist to deny — it would say the event stops at the top of the
 * window. Only an edge the event genuinely owns gets the clearance, so an owned edge says
 * nothing and inherits the stylesheet's default while a clipped one writes `0px` over it.
 * The default is the lone block on a rule; every other case is written here.
 *
 * A block shorter than the two gaps computes a negative height, which CSS resolves to
 * zero, and `min-height` on `.grid-event` then floors it exactly as it already floors a
 * ten-minute event. The stylesheet also keeps that minimum-height marker inside the
 * band's end; nothing here needs a pixel scale.
 *
 * @param placement - Where the block sits in the band
 * @param edges - What lies against its two edges
 * @returns Custom properties for the block's inline style
 */
function verticalGeometry(
  placement: Grid.EventPlacement,
  edges: Grid.BlockEdges,
): Record<string, string> {
  return {
    '--calendar-card-grid-block-top': `${placement.topPct}%`,
    '--calendar-card-grid-block-height': `${placement.heightPct}%`,
    ...gapAbove(placement, edges),
    ...(placement.clippedBottom || edges.touchedBelow || !edges.ruledEnd
      ? { '--calendar-card-grid-block-gap-below': '0px' }
      : {}),
  };
}

/**
 * The upper edge's clearance, or nothing where the stylesheet's default already is it.
 *
 * @param placement - Where the block sits in the band
 * @param edges - What lies against its two edges
 * @returns At most one custom property
 */
function gapAbove(placement: Grid.EventPlacement, edges: Grid.BlockEdges): Record<string, string> {
  const property = '--calendar-card-grid-block-gap-above';

  if (placement.clippedTop) {
    return { [property]: '0px' };
  }

  if (!edges.ruledStart) {
    return { [property]: 'var(--calendar-card-grid-event-gap)' };
  }

  return edges.touchedAbove
    ? {
        [property]:
          'max(var(--calendar-card-grid-rule-width), var(--calendar-card-grid-event-gap))',
      }
    : {};
}

/**
 * Where something with no end of its own is drawn at a minute: exactly where an event block
 * starting then would put its top edge, clear of the rule it starts on by the same clearance, and
 * its inline edges as a block's. A to-do's marker is drawn here (`todo-seam.ts` ›
 * `TodoGridInput.spots`, and `place` for one a drag carries), so a to-do and an event at the same
 * minute share their top edge to the pixel. Under a block that ends at its minute it sits as a
 * block touching that one would, under the rule.
 *
 * Only what the top edge and the inline edges read, and the top composed from them as
 * `.grid-event` composes it (`grid-block.ts`), with the default clearance written out where an
 * event block's is the stylesheet's.
 *
 * @param minute - Its minute of the day
 * @param x0Pct - Its inline start, as a percentage of the day
 * @param x1Pct - Its inline end
 * @param band - The visible band
 * @param slotMinutes - Configured rule spacing
 * @param blocks - The day's drawn blocks
 * @returns Its style's declarations, by CSS property name, or undefined outside the band
 */
function placeAtMinute(
  minute: number,
  x0Pct: number,
  x1Pct: number,
  band: Grid.GridBand,
  slotMinutes: number,
  blocks: readonly Grid.BlockSpan[],
): Record<string, string> | undefined {
  const placement = Grid.computeEventPlacement(minute, minute, band);
  if (!placement) return undefined;
  const at = { startMin: minute, endMin: minute, x0Pct, x1Pct };
  const [edges] = Grid.resolveBlockEdges([at, ...blocks], band, slotMinutes);
  const { insetInlineStart, width } = spanHorizontal(x0Pct, x1Pct).style;
  return {
    '--calendar-card-grid-block-top': `${placement.topPct}%`,
    '--calendar-card-grid-block-gap-above': GRID_BLOCK_GAP_ABOVE,
    ...gapAbove(placement, edges),
    top: GRID_BLOCK_TOP,
    'inset-inline-start': insetInlineStart,
    width,
  };
}

/**
 * How a block sits across its day column, decided by whichever overlap layout drew it.
 */
interface BlockHorizontal {
  /** Inline geometry, and for a cascaded block the share of it its text may use. */
  style: Record<string, string>;

  /** Painted over part of an earlier block, so it must hide what is beneath it. */
  raised: boolean;

  /** A later block covers part of this one, so its text keeps to the rest. */
  contentLimited: boolean;

  /** How its text keeps clear of a to-do's circle, where it does. */
  clear?: TextClear;
}

/**
 * A block spanning part of its day column, keeping a gap from whatever is beside it. This
 * is all a side-by-side lane and a `+N` strip need; a cascaded block adds to it.
 *
 * @param x0Pct - Inline start, as a percentage of the column
 * @param x1Pct - Inline end, as a percentage of the column
 * @returns Inline geometry
 */
function spanHorizontal(x0Pct: number, x1Pct: number): BlockHorizontal {
  return {
    style: {
      insetInlineStart: `calc(${x0Pct}% + var(--calendar-card-grid-event-gap))`,
      width: `calc(${x1Pct - x0Pct}% - var(--calendar-card-grid-event-gap) * 2)`,
    },
    raised: false,
    contentLimited: false,
  };
}

/**
 * Cascaded geometry, plus the part of the block no later block covers.
 *
 * That part is handed over as two unitless ratios — of the block's displayed duration and
 * of its width — and nothing else. The stylesheet turns them into the disclosure's size,
 * because only it knows the pixels the conversion needs: the block's padding, the room its
 * accent bar takes and the gaps it keeps, none of which the geometry module may know. See
 * `.grid-event-content-limited`. A dimension nothing covers is left unwritten, so the
 * stylesheet's own default applies there.
 *
 * @param event - Cascaded event
 * @param band - The visible band
 * @returns Inline geometry
 */
function cascadeHorizontal(
  event: Omit<Grid.CascadePlacement<Grid.LaneInput>, 'depth'>,
  band: Grid.GridBand,
): BlockHorizontal {
  const width = event.x1Pct - event.x0Pct;
  const top = Math.max(event.startMin, band.startMin);
  const bottom = Math.min(event.endMin, band.endMin);
  const span = bottom - top;
  const blockRatio = span > 0 ? (event.contentEndMin - top) / span : 1;
  const inlineRatio = width > 0 ? (event.contentX1Pct - event.x0Pct) / width : 1;
  const limitedBlock = blockRatio < 1 - 1e-6;
  const limitedInline = inlineRatio < 1 - 1e-6;

  return {
    style: {
      ...spanHorizontal(event.x0Pct, event.x1Pct).style,
      ...(limitedBlock ? { '--calendar-card-grid-text-block-ratio': String(blockRatio) } : {}),
      ...(limitedInline ? { '--calendar-card-grid-text-inline-ratio': String(inlineRatio) } : {}),
    },
    raised: event.raised,
    contentLimited: limitedBlock || limitedInline,
  };
}

/**
 * What a raised block hides the block beneath it with; see `.grid-event-backdrop`.
 *
 * @param placement - Where the block sits in the band
 * @param style - The block's own geometry
 * @returns The backdrop, drawn just before the block
 */
function renderBackdrop(
  placement: Grid.EventPlacement,
  style: Record<string, string>,
): TemplateResult {
  // Its whitespace is part of what the card has always drawn, so it keeps the indentation it was
  // written at.
  // prettier-ignore
  return html`<div
        class=${classMap({
          'grid-event-backdrop': true,
          'clipped-top': placement.clippedTop,
          'clipped-bottom': placement.clippedBottom,
        })}
        aria-hidden="true"
        style=${styleMap({
          ...style,
          '--calendar-card-grid-raised-top': `${placement.topPct}cqh`,
        })}
        .calendarCardDaySlot=${Activation.COVERED}
      >
        <div class="grid-event-backdrop-ground">
          <div class="grid-event-backdrop-rules"></div>
        </div>
      </div>`;
}

/**
 * Render one timed event as a block positioned by its clock time.
 *
 * Lane geometry is expressed with `calc()` against a percentage width so a block keeps
 * a real gutter beside its neighbor at any column width. Vertical geometry is pure
 * percentage: nothing here knows the band's pixel height, which is what lets a fixed
 * content height compress the whole grid with no arithmetic.
 *
 * @param event - Event to render
 * @param placement - Where it sits in the band
 * @param edges - What lies against its upper and lower edges
 * @param horizontal - Where it sits across the column
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Weather forecasts for event badges
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether the block is a tap target of its own
 * @param dayLabelId - The id of the day's header, which describes a tappable block
 * @param nowMin - The minute its column draws the now line at, or `null` where it draws
 *   none. A block whose own time span holds that minute is under way (`.grid-event-now`)
 * @param lane - The lane it is drawn in, where the grid draws lanes: its key, which the block
 *   carries as `data-lane`, and its name, which its accessible name says where it has one
 * @returns Rendered block
 */
function renderTimedEvent(
  event: Types.CalendarEventData & Grid.LaneInput,
  placement: Grid.EventPlacement,
  edges: Grid.BlockEdges,
  horizontal: BlockHorizontal,
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  nowMin: number | null = null,
  lane?: { readonly key: string; readonly name?: string },
  header?: LaneRender.LaneOfEvent,
): TemplateResult {
  const presentation = Presentation.buildEventPresentation(event, config, language, hass);
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const drawn = underHeader(event, presentation, header);
  const contentParts = {
    ...gridTimedEventContentParts(event, drawn.contentParts, config, language, hass),
    // Beside a to-do's circle with no room for both, what leads the title goes before it does.
    ...(horizontal.clear && {
      avatar: undefined,
      moreAvatars: undefined,
      entityLabel: undefined,
      mergedLabels: undefined,
    }),
  };
  const under = typeof horizontal.clear === 'object' ? horizontal.clear : undefined;
  const tint = presentation.entityAccentBackgroundColor;
  // By its time span, not its drawn box: the 14px floor can stretch a block that has ended or
  // not yet begun across the line, and marking one of those as under way would say something
  // false. In minutes, the units both sides are made in: the same test in percentages rounds
  // differently on each side and kept some ended events marked for their last minute.
  const underWay = nowMin !== null && event.startMin <= nowMin && nowMin < event.endMin;

  // A raised block hides what is beneath it, and it does so with a backdrop of its own,
  // drawn just before it in the same box: the card, the weekend or today tint and the hour
  // rules, rebuilt so the block's ordinary translucent tint lands on what a block standing
  // alone would have under it. Same color, same lines, and nothing of the block beneath. The
  // block itself is then filled like any other, and its outline reads the accent bar's
  // color. See `.grid-event-backdrop`.
  const backdrop = horizontal.raised
    ? renderBackdrop(placement, { ...verticalGeometry(placement, edges), ...horizontal.style })
    : nothing;

  const content = Leaves.renderEventContent(event, config, contentParts, {
    weatherForecasts,
    weatherPlacement: 'row',
    progressPlacement: 'row',
    countdownPlacement: 'text',
    hass,
    splitTimeEnd: true,
    titleWords: true,
    smallAvatar: true,
    silent: true,
  });

  // Scope the accessible language to its own node. On a visual ancestor it selects a
  // hyphens:auto dictionary and can change prose labels' min-content width and wrapping.
  return html`
    ${backdrop}
    <div
      class=${classMap({
        event: true,
        'grid-event': true,
        'past-event': presentation.isPastEvent,
        'clipped-top': placement.clippedTop,
        'clipped-bottom': placement.clippedBottom,
        'grid-event-raised': horizontal.raised,
        'grid-event-content-limited': horizontal.contentLimited || under !== undefined,
        'grid-event-under-todo': under !== undefined,
        'grid-event-beside-todo': horizontal.clear === 'bare',
        'grid-event-now': underWay,
        'event-interactive': tap !== undefined,
        'search-ring': event._searchRing === true,
        [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
      })}
      style=${styleMap({
        ...verticalGeometry(placement, edges),
        ...horizontal.style,
        '--calendar-card-event-accent-bar-color': presentation.entityAccentColor,
        ...(under && {
          '--calendar-card-grid-text-under': `${under.under}px`,
          '--calendar-card-grid-todo-middle': `${under.middle}px`,
        }),
        backgroundColor: tint,
        ...presentation.accentTextProperties,
        ...presentation.textScaleProperties,
      })}
      role=${tap ? 'button' : nothing}
      tabindex=${tap ? '0' : nothing}
      aria-describedby=${tap && dayLabelId ? dayLabelId : nothing}
      data-lane=${lane?.key ?? nothing}
      .calendarCardEventTap=${tap}
      .calendarCardDaySlot=${Activation.COVERED}
    >
      ${Leaves.renderAccentBar()}
      <div
        class="grid-event-accessible"
        role="group"
        lang=${language}
        aria-label=${gridEventAccessibleName(
          event,
          presentation.contentParts,
          config,
          language,
          weatherForecasts,
          hass,
          lane?.name,
        )}
      ></div>
      <div class="grid-event-disclosure" aria-hidden="true">
        ${under ? [renderLead(event, drawn.contentParts, hass), content] : content}
      </div>
    </div>
  `;
}

/** What leads an event's title, beside a to-do's circle while the title is under it. */
function renderLead(
  event: Types.CalendarEventData,
  parts: Leaves.EventContentParts,
  hass?: Types.Hass | null,
): TemplateResult {
  return html`<div class="grid-event-lead">
    ${Leaves.renderLabelRun(parts, event._matchedConfig, hass)}
  </div>`;
}

/**
 * Adapt shared event content to the grid's per-day timed block convention.
 *
 * A timed event that runs into a later day is drawn as one block per day, and the block
 * that starts it says when, all of it: its start, its end, and how many days later the end
 * falls, "22:05 - 1:35 (+1)", or its start alone under `show_end_time: false`. The others
 * show title only, including the first one a card shows of an event that began before its
 * first day. Their top edge is the start of their day rather than of the event.
 *
 * That first block's bottom edge is midnight, not the event's end, so the end has to be in
 * its text. v5.0 left it out on the reasoning that the block's height already showed it,
 * which holds only where the next day's block is drawn too: on the last day a card shows, or
 * below the hours it draws, the end appeared nowhere (#768). List and column phrases ("ends
 * tomorrow at 1:35") would say it, but they count from today rather than from the block's
 * day, and they are too long to give up part of in a narrow block.
 *
 * The count is of local calendar days from the start to the date the end time falls on, so
 * the end and its count name one moment: "19:00 - 0:00 (+2)" ends as the second day after
 * its start begins. Counting to the last day the event fills would print "(+1)" there,
 * which reads as the start of the next day, a whole day early. The one exception is an
 * event that runs until the midnight after it starts, 22:00 to 0:00: one block, reading
 * "22:00 - 0:00" as any calendar writes it. Which ends count as that midnight, where the
 * clocks change at midnight, is `FormatUtils.endsAtNextMidnight`'s; the count is
 * `FormatUtils.endDayCount`'s.
 *
 * The end and its count are a single droppable end (`eventTimeEnd`). The fit ladder wraps
 * them onto a second line together and drops them together, so a narrow block falls back
 * to the start alone, never to an end without its day. The count sits in a left-to-right
 * isolate, because a right-to-left line would otherwise draw "(+1)" as "(1+)"; the no-break
 * space before it keeps it on the end's line.
 *
 * That block's count-up counts from the event's end too, as its time reads, rather than from
 * the midnight its segment ends at: an event still under way past midnight has none, and one
 * that ended days later counts from that day. Its countdown is the same either way, since the
 * block starts where the event does. Time left is drawn on whichever block is under way, the
 * first or a later one, as the bar is, and counts to the event's end.
 *
 * Under `show_duration` that block's whole length follows its end, "- 1:35 (+1) (3 hr, 30 min)",
 * the last piece of the droppable end, which the fit ladder keeps after the end time before it.
 * The later blocks draw no time, and carry the length alone, "(3 hr, 30 min total)".
 *
 * @param event - Timed grid event segment
 * @param presented - Shared presentation content
 * @param config - Card configuration
 * @param language - Language code
 * @param hass - Home Assistant instance
 * @returns Content parts with grid-specific time text
 */
function gridTimedEventContentParts(
  event: Types.CalendarEventData,
  presented: Leaves.EventContentParts,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): Leaves.EventContentParts {
  // Grid marks the present with its now line, which runs straight through the block that
  // is under way; a "Now" label inside that block would say it twice.
  // Nor does the body, which is for the eye alone, hold the names the block's own name says.
  const parts: Leaves.EventContentParts = {
    ...presented,
    nowLabel: null,
    hiddenLabelNames: undefined,
  };
  const untimed = {
    ...parts,
    eventTime: '',
    eventTimeEnd: undefined,
    eventTimeDuration: undefined,
    shouldShowTime: false,
    countdownStr: null,
    countUp: false,
    timeLeft: false,
  };

  if (event._isMultiDaySegment && !event._gridSegmentStartsEvent) {
    // A later block draws no time, since it starts at midnight rather than where the event does,
    // but it carries the whole event's length, marked as such, so it is there whichever of the
    // event's days is on screen. While it is the block under way it says how long the event has
    // left, as it draws its bar: the now line runs through it, and the first block may be a day
    // off screen.
    const lasts =
      config.show_duration && presented.shouldShowTime
        ? FormatUtils.formatEventDuration(event, language)
        : null;
    const left = presented.timeLeft ? { countdownStr: presented.countdownStr, timeLeft: true } : {};
    return lasts
      ? { ...untimed, ...left, eventTime: lasts, shouldShowTime: true }
      : { ...untimed, ...left };
  }

  // The event's own times. A split segment ends at midnight; `_gridSource` is what it was
  // split from, and an unsplit block is its own source.
  const source = event._gridSource ?? (event._isMultiDaySegment ? undefined : event);
  const start = source?.start.dateTime ? Zone.parse(source.start.dateTime) : undefined;
  const end = source?.end.dateTime ? Zone.parse(source.end.dateTime) : undefined;
  const spansDays =
    source !== undefined &&
    start !== undefined &&
    end !== undefined &&
    end.getTime() > start.getTime() &&
    FormatUtils.getCalendarDayDiff(start, end) > 0;

  if (!spansDays) {
    if (!event._isMultiDaySegment) return parts;

    // A segment whose source cannot be read keeps its start, as every first block did
    // before it could say more.
    const segmentStart = event.start.dateTime ? Zone.parse(event.start.dateTime) : undefined;
    if (!segmentStart || Number.isNaN(segmentStart.getTime())) return untimed;
    const use24h = FormatUtils.resolveTimeFormat24h(config, hass);
    return {
      ...parts,
      eventTime: FormatUtils.formatTime(
        segmentStart,
        use24h,
        config.time_two_digit_hours,
        language,
      ),
      eventTimeEnd: undefined,
    };
  }

  const whole = { ...event, start: source.start, end: source.end };
  const wholePast = Presentation.isEventPast(whole, config);
  // Time left is this block's own, drawn while it is the block under way, as its bar is; it
  // counts to the whole event's end all the same (`EventUtils.runningEventEnd`).
  const countdown = Presentation.eventCountdown(whole, config, language);
  const timeLeft = countdown === null ? Presentation.eventTimeLeft(event, config, language) : null;
  const countdownStr = countdown ?? timeLeft;
  const counted = {
    ...parts,
    countdownStr,
    countUp: countdown !== null && wholePast,
    timeLeft: timeLeft !== null,
  };

  const use24h = FormatUtils.resolveTimeFormat24h(config, hass);
  const startText = FormatUtils.formatTime(start, use24h, config.time_two_digit_hours, language);
  const duration = config.show_duration
    ? FormatUtils.formatEventDuration({ ...event, start: source.start, end: source.end }, language)
    : null;
  const lasts = duration ? `\u00a0${duration}` : '';

  if (!config.show_end_time) {
    return {
      ...counted,
      eventTime: `${startText}${lasts}`,
      eventTimeEnd: lasts || undefined,
      eventTimeDuration: lasts || undefined,
    };
  }

  const count = FormatUtils.endDayCount(start, end);
  const endText = ` - ${FormatUtils.formatTime(end, use24h, config.time_two_digit_hours, language)}${count}${lasts}`;

  return {
    ...counted,
    eventTime: `${startText}${endText}`,
    eventTimeEnd: endText,
    eventTimeDuration: lasts || undefined,
  };
}

/**
 * Render the block standing in for events a column had no room to draw.
 *
 * It reports how many it hides rather than hiding them silently — a cap that quietly
 * drops events is worse than no cap, because the card then lies about the day.
 *
 * @param overflow - The overflow block to draw
 * @param placement - Where it sits in the band
 * @param edges - What lies against its upper and lower edges
 * @param horizontal - Where it sits across the column
 * @param mark - The card language's mark, from `TextDirection.languageMark`
 * @param more - What the count opens, the day's panel, and what it is called; on a day with to-dos its
 *   key, by which the to-dos hand on the focus of a count that goes
 * @param size - How large the count is drawn, as a share of its own size
 * @returns Rendered overflow block
 */
function renderOverflow(
  overflow: DayStrip,
  placement: Grid.EventPlacement,
  edges: Grid.BlockEdges,
  horizontal: BlockHorizontal,
  mark: TextDirection.LanguageMark,
  more?: { readonly name: string; readonly day?: string; open(button: HTMLElement): void },
  size = 1,
): TemplateResult {
  const small =
    size < 1
      ? styleMap({ 'font-size': `calc(var(--calendar-card-font-size-time) * ${size.toFixed(3)})` })
      : nothing;
  // A bare numeral, deliberately: the strip is often a sliver too narrow for a word, and the card's
  // "+N more" (`moreEvents`) would ellipsize to nothing there. The hidden summaries are on the
  // title attribute. Its sign still sides with the line it is on, so a card whose language runs
  // against the dashboard marks it, or "+2" reads "2+".
  const count = overflow.hidden.length + overflow.todos.length;
  const label = TextDirection.inLanguageDirection(`+${count}`, mark);
  const title = [...overflow.hidden.map((event) => event.summary ?? ''), ...overflow.todos].join(
    '\n',
  );
  return html`
    <div
      class="event grid-event grid-event-overflow"
      title=${title}
      style=${styleMap({
        ...verticalGeometry(placement, edges),
        ...horizontal.style,
      })}
      .calendarCardDaySlot=${Activation.COVERED}
    >
      ${
        more
          ? html`<button
              class="grid-event-overflow-label"
              type="button"
              style=${small}
              aria-label=${more.name}
              data-todo-day=${more.day ?? nothing}
              data-todo-focus=${more.day ? 'strip' : nothing}
              data-search-ring=${overflow.hidden.some((event) => event._searchRing) ? '' : nothing}
              .calendarCardHidden=${overflow.hidden}
              @pointerdown=${keepsMouse}
              @click=${(ev: MouseEvent) => {
                stopCardGesture(ev);
                more.open(ev.currentTarget as HTMLElement);
              }}
            >
              ${label}
            </button>`
          : html`<div class="grid-event-overflow-label" style=${small}>${label}</div>`
      }
    </div>
  `;
}

//-----------------------------------------------------------------------------
// ALL-DAY BAND
//-----------------------------------------------------------------------------

/**
 * Render one all-day event as a banner spanning the columns it covers.
 *
 * One banner rather than one chip per day, because a multi-day event is one thing and
 * a run of separate chips never reads as one. The continuation marks say the event
 * carries on outside the window, which a clamped banner otherwise misreports as ending
 * exactly at the card's edge.
 *
 * The calendar's color arrives as the fill and nothing else. A banner has no accent bar,
 * where a timed block does — see the stylesheet comment on `.grid-banner` for why the two
 * differ, and note that leaving the bar off is what lets the pill ends read as ends rather
 * than as a shape with something stuck to one side of it.
 *
 * @param event - All-day event to render
 * @param placement - Columns it spans
 * @param row - Band row it occupies, 1-based, or undefined to take the first row free across
 *   its columns
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether the banner is a tap target of its own
 * @param dayLabelId - The id of the header of the first day the banner covers on screen,
 *   which describes a tappable banner
 * @param layout - Where its columns start and the class it adds, for a view that draws the
 *   banner in a grid of its own: Grid's first day column is its second, after the hour axis,
 *   and Month's is its first, with `month-bar`. Month also gives it an id, which its day's cell
 *   owns it by, and takes a tappable banner out of the Tab order (`tabIndex: '-1'`), since its
 *   day's panel is the keyboard's way to it, and the lines a bar set in larger text takes
 *   (`rows`), and keeps its calendar label at the row's start (`labelAtStart`); a tinted range's
 *   name on the last line stands at the end of what is under it (`toEnd`), and one whose days
 *   other ranges tint too says so (`overTints`). In one of a day's lanes, `header` is what the
 *   lane's name shows, which the banner leaves out
 * @returns Rendered banner
 */
export function renderBanner(
  event: Types.CalendarEventData,
  placement: Grid.BannerPlacement,
  row: number | undefined,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  layout: {
    firstColumn: number;
    className?: string;
    id?: string;
    tabIndex?: string;
    rows?: number;
    toEnd?: boolean;
    overTints?: boolean;
    labelAtStart?: boolean;
    header?: LaneRender.LaneOfEvent;
  } = {
    firstColumn: 2,
  },
): TemplateResult {
  const presentation = underHeader(
    event,
    Presentation.buildEventPresentation(event, config, language, hass),
    layout.header,
  );
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const timed = event.start.dateTime !== undefined;
  const times = timed
    ? bannerTimes(event, placement, presentation.contentParts, config, language, hass)
    : null;
  // The whole event's length, after the title, marked as such where the banner shows only part
  // of it. It goes with the time, as on every row. Only `show_duration` and the calendar's
  // `show_time` decide it: the all-day time-row switches are List's and Column's, and a bar has
  // no time row for them to hide.
  const lasts =
    config.show_duration && presentation.showsTime
      ? FormatUtils.formatEventDuration(event, language, bannerShowsPart(event, placement))
      : null;
  const duration = lasts ? html`<span class="grid-banner-duration">${lasts}</span>` : nothing;
  // A timed banner is named by the text beside its content, which is for the eye alone.
  const names = times ? undefined : Presentation.lineNames(event, presentation);
  const label = Leaves.renderLabelRun(
    presentation.contentParts,
    event._matchedConfig,
    hass,
    times !== null || names !== undefined,
  );
  const separateLabel = layout.labelAtStart === true && label !== nothing;
  // Keep the continuation marks in the row's direction, even when its title reads the other way.
  const titleDir =
    separateLabel || placement.continuesBefore || placement.continuesAfter
      ? nothing
      : (presentation.titleDir ?? nothing);
  const titleClassName = separateLabel
    ? `${titleClass(event)} month-bar-labeled-title`
    : titleClass(event);
  const ink = titleStyle(event);
  const startTime = bannerStartTime(times?.start);
  const rowLabel = separateLabel ? bannerLabel(label, ink) : nothing;
  const title = bannerTitle(event, label, separateLabel, presentation.titleDir);

  return html`
    <div
      class=${classMap({
        event: true,
        'grid-banner': true,
        'grid-banner-timed': timed,
        'grid-banner-lasts': lasts !== null,
        'past-event': presentation.isPastEvent,
        'continues-before': placement.continuesBefore,
        'continues-after': placement.continuesAfter,
        'event-interactive': tap !== undefined,
        'search-ring': event._searchRing === true,
        [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
        ...(layout.className ? { [layout.className]: true } : {}),
        ...(layout.toEnd ? { 'at-foot': true } : {}),
        ...(layout.overTints ? { 'over-tints': true } : {}),
      })}
      style=${styleMap({
        gridColumn: `${placement.columnIndex + layout.firstColumn} / span ${placement.span}`,
        ...(row === undefined
          ? {}
          : layout.toEnd
            ? { gridRow: `${row} / -1`, alignSelf: 'end' }
            : layout.rows && layout.rows > 1
              ? { gridRow: `${row} / span ${layout.rows}`, alignSelf: 'start' }
              : { gridRow: String(row) }),
        backgroundColor: presentation.entityAccentBackgroundColor,
        // A banner draws no bar, so it names the color its washes are in itself (OWN-COLOR
        // WASHES, backlog item 732); inline, it outweighs the bar's color an event takes them from.
        '--calendar-card-state-color': presentation.entityAccentColor,
        ...presentation.accentTextProperties,
        ...presentation.textScaleProperties,
      })}
      id=${layout.id ?? nothing}
      data-gives-way=${Leaves.givesWay(presentation.contentParts, event._matchedConfig) ? '' : nothing}
      role=${tap ? 'button' : nothing}
      tabindex=${tap ? (layout.tabIndex ?? '0') : nothing}
      aria-describedby=${tap && dayLabelId ? dayLabelId : nothing}
      .calendarCardEventTap=${tap}
      .calendarCardDaySlot=${Activation.COVERED}
    >
      ${
        times
          ? renderTimedBannerContent(
              event,
              times,
              presentation.contentParts,
              config,
              language,
              hass,
              duration,
              {
                title,
                titleDir,
                titleClassName,
                ink,
                start: separateLabel ? html`${rowLabel}${startTime}` : startTime,
              },
            )
          : Leaves.withHiddenLabelNames(
              names,
              separateLabel
                ? html`${rowLabel}<span class=${titleClassName} style=${ink}>${title}</span
                    >${duration}`
                : lasts
                  ? html`<span class=${titleClassName} dir=${titleDir} style=${ink}>${title}</span
                      >${duration}`
                  : html`<span class=${titleClassName} dir=${titleDir} style=${ink}
                      >${title}</span
                    >`,
            )
      }
    </div>
  `;
}

/**
 * The color a calendar sets on its own for its events' text, where it sets one the title can
 * take: not unset, and not the accent, which the banner already reads through the card's
 * Event Color and its accent ink.
 *
 * @param event - The banner's event
 * @returns The calendar's own color, or `undefined` where the card's Event Color applies
 */
function ownTitleColor(event: Types.CalendarEventData): string | undefined {
  const color = event._matchedConfig?.color;
  return color && !EntityColors.isAccentTextSentinel(color) ? color : undefined;
}

/**
 * The class of a banner's title: marked as in its calendar's own color where the calendar sets
 * one, so the stylesheet derives the title's ink from it as it derives the accent's.
 *
 * @param event - The banner's event
 * @returns The class attribute value
 */
function titleClass(event: Types.CalendarEventData): string {
  return ownTitleColor(event) ? 'grid-banner-title own-color' : 'grid-banner-title';
}

/**
 * The inline style of a banner's title: a calendar's own `color`, as the source its ink is
 * derived from rather than the ink itself. A banner sits on a tint of the calendar's accent, so
 * a color set for text on a row would not be legible there on every theme. Nothing where the
 * calendar sets none, so the title reads the card's Event Color through the stylesheet as it
 * always has.
 *
 * @param event - The banner's event
 * @returns The style attribute value, or `nothing`
 */
function titleStyle(event: Types.CalendarEventData): string | typeof nothing {
  const color = ownTitleColor(event);
  return color ? `--calendar-card-title-ink-source: ${color};` : nothing;
}

/**
 * The banner title, including its private-event lock. A visible
 * label reads with the title in Grid, and with the row in Wide Month.
 *
 * @param event - The banner's event
 * @param label - The rendered calendar labels, if any
 * @param separateLabel - Whether the title reads independently of its label
 * @param direction - The independent title's direction
 * @returns The title
 */
function bannerTitle(
  event: Types.CalendarEventData,
  label: ReturnType<typeof Leaves.renderLabelRun>,
  separateLabel: boolean,
  direction?: 'ltr' | 'rtl',
): TemplateResult | string {
  const title = event._privateTitle
    ? html`${PrivateLock.renderRowLock()}${event.summary ?? ''}`
    : (event.summary ?? '');
  if (label === nothing) return title;
  if (separateLabel) {
    return html`<span class="month-bar-title" dir=${direction ?? nothing}>${title}</span>`;
  }
  // Keep the inline label and title in one template for Grid.
  const run = Array.isArray(label) ? label : [label];
  // prettier-ignore
  return html`<span class="grid-banner-label">${run.map((part) => html`${part} `)}</span>${title}`;
}

/** Render the separate Month label; a real space keeps each label distinct in the accessible name. */
function bannerLabel(
  label: ReturnType<typeof Leaves.renderLabelRun>,
  ink: string | typeof nothing,
): TemplateResult {
  const run = Array.isArray(label) ? label : [label];
  const classes = `grid-banner-label month-bar-start-label${ink === nothing ? '' : ' own-color'}`;
  return html`<span class=${classes} style=${ink}>${run.map((part) => html`${part} `)}</span>`;
}

/**
 * Whether a banner covers fewer of its event's days than the event takes up: where it runs past
 * the window's edge, and as well where days the card does not draw, or a column the event's
 * calendar leaves out, take days out of its middle without cutting it at either end.
 *
 * @param event - The banner's event
 * @param placement - The columns it spans
 * @returns True where the banner shows only part of its event
 */
function bannerShowsPart(event: Types.CalendarEventData, placement: Grid.BannerPlacement): boolean {
  if (placement.continuesBefore || placement.continuesAfter) return true;
  const source = event._gridSource ?? event;
  const days =
    source.start.date && source.end.date
      ? FormatUtils.getCalendarDayDiff(
          FormatUtils.parseAllDayDate(source.start.date),
          FormatUtils.parseAllDayDate(source.end.date),
        )
      : (FormatUtils.fullDaySpan(source.start, source.end)?.days ?? 1);
  return placement.span < days;
}

/** The times a timed banner draws at its ends, and whether they are 12-hour readings. */
interface BannerTimes {
  start: string | null;
  end: string | null;
  long: boolean;
  /** Whether the event is shorter than a day, and so a banner only for want of a lane. */
  short: boolean;
}

/**
 * The times a timed banner draws at its ends, each `null` where it draws none.
 *
 * A time sits at an end only where that end is on screen; past the window's edge, or past a
 * day the banner skips, the continuation mark takes its place. An end at a day's first moment
 * draws no time, because the banner's edge already says it: that is 0:00 in most zones and 1:00
 * on a day the clocks go forward at midnight, while the second 0:00 of a day they go back at
 * midnight is an hour into that day and keeps its time. `show_time` off draws neither, and
 * `show_end_time` off draws the start alone.
 *
 * @param event - The banner's event, with its own start and end
 * @param placement - The days it spans on screen
 * @param parts - Its shared content, for whether it shows a time at all
 * @param config - Card configuration
 * @param language - Card language code, for a 12-hour day period
 * @param hass - Home Assistant instance
 * @returns The start and end texts, whether they are 12-hour readings, and the event's shortness
 */
function bannerTimes(
  event: Types.CalendarEventData,
  placement: Grid.BannerPlacement,
  parts: Leaves.EventContentParts,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): BannerTimes {
  const none = { start: null, end: null, long: false, short: false };
  if (!parts.shouldShowTime || !event.start.dateTime || !event.end.dateTime) return none;
  const start = Zone.parse(event.start.dateTime);
  const end = Zone.parse(event.end.dateTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return none;

  const use24h = FormatUtils.resolveTimeFormat24h(config, hass);
  const reading = (date: Date) =>
    date.getTime() === Dates.startOfDay(date).getTime()
      ? null
      : FormatUtils.isolateClockReadings(
          FormatUtils.formatTime(date, use24h, config.time_two_digit_hours, language),
        );
  return {
    start: placement.continuesBefore ? null : reading(start),
    // Within one day, as an event without a lane can be, the start alone says when.
    end:
      placement.continuesAfter || !config.show_end_time || Zone.sameDay(start, end)
        ? null
        : reading(end),
    long: !use24h,
    short: Dates.fullDaySpan(event.start, event.end) === null,
  };
}

/**
 * The start time of a timed banner, if it has one.
 *
 * @param start - The start time on this segment
 * @returns The visible start time
 */
function bannerStartTime(start: string | null | undefined): TemplateResult | typeof nothing {
  return start == null ? nothing : html`<span class="grid-banner-time">${start}</span>`;
}

/**
 * A timed banner's content: its start time, its title and its end time, drawn for the eye,
 * and a name of its own for assistive technology, as a timed block has (`grid-accessibility.ts`).
 *
 * @param event - The banner's event
 * @param times - The times at its ends
 * @param parts - Its shared content
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param hass - Home Assistant instance
 * @param duration - The event's length, drawn after the title (`show_duration`)
 * @param content - The title, plus the start time and any label that precede it
 * @returns The content
 */
function renderTimedBannerContent(
  event: Types.CalendarEventData,
  times: BannerTimes,
  parts: Leaves.EventContentParts,
  config: Types.Config,
  language: string,
  hass: Types.Hass | null | undefined,
  duration: TemplateResult | typeof nothing,
  content: {
    title: TemplateResult | string;
    titleDir: 'ltr' | 'rtl' | typeof nothing;
    titleClassName: string;
    ink: string | typeof nothing;
    start: TemplateResult | typeof nothing;
  },
): TemplateResult {
  return html`<div
      class="grid-event-accessible"
      role="group"
      lang=${language}
      aria-label=${gridBannerAccessibleName(event, parts, config, hass)}
    ></div>
    <div
      class=${classMap({
        'grid-banner-content': true,
        'grid-banner-two-times': times.start !== null && times.end !== null,
        'grid-banner-long-times': times.long,
        'grid-banner-short': times.short,
      })}
      aria-hidden="true"
    >
      ${content.start}
      <span class=${content.titleClassName} dir=${content.titleDir} style=${content.ink}
        >${content.title}</span
      >${duration}
      ${
        times.end === null
          ? nothing
          : html`<span class="grid-banner-time grid-banner-time-end">${times.end}</span>`
      }
    </div>`;
}

/**
 * The class of the element the card draws a new event into while adding it, in a day's plane
 * or the all-day band. It holds the block or banner and lays out as though it were not there.
 */
export const NEW_EVENT_HOST_CLASS = 'grid-new-event';

/**
 * A new event the card is adding, on one day, drawn as the block it will be once saved:
 * `renderTimedEvent`'s own markup, so every option that styles an event's block styles it too.
 * It spans its whole day, as an event alone there does, and is raised, with the backdrop and
 * outline of a block drawn over another, where it covers one.
 *
 * @param event - The new event as the day shows it, with its minutes on it
 * @param band - The day's visible band
 * @param raised - Whether it covers an event the day already draws
 * @param nowMin - The minute the day draws its now line at, or `null` for none
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Weather forecasts for event badges
 * @param hass - Home Assistant instance
 * @param lane - Where the grid draws lanes, the slice of its calendar's lane, which it spans
 *   in place of the whole day, and the lane's key, which it carries as a saved block does, so it
 *   is fitted as one: a block too narrow for its title shows its label, lifted or not
 * @returns The block, or nothing where it lies outside the band
 */
export function renderNewTimedEvent(
  event: Types.CalendarEventData & Grid.LaneInput,
  band: Grid.GridBand,
  raised: boolean,
  nowMin: number | null,
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  lane?: { readonly key: string; readonly index: number; readonly count: number },
): TemplateResult | typeof nothing {
  const placement = Grid.computeEventPlacement(event.startMin, event.endMin, band);
  if (!placement) return nothing;
  const x0Pct = lane ? Grid.intoLane(0, lane.index, lane.count) : 0;
  const x1Pct = lane ? Grid.intoLane(100, lane.index, lane.count) : 100;
  const [edges] = Grid.resolveBlockEdges(
    [{ ...event, x0Pct, x1Pct }],
    band,
    ViewConfig.resolveTimeGridOption(config, 'slot_minutes'),
  );
  const horizontal = { ...spanHorizontal(x0Pct, x1Pct), raised };
  return renderTimedEvent(
    event,
    placement,
    edges,
    horizontal,
    config,
    language,
    weatherForecasts,
    hass,
    false,
    undefined,
    nowMin,
    lane && { key: lane.key },
  );
}

/**
 * A new all-day event the card is adding, drawn as the banner it will be once saved, in the
 * first row free across its days.
 *
 * @param event - The new event
 * @param placement - The days it covers on screen, as `computeBannerPlacement` finds them
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param hass - Home Assistant instance
 * @param lanes - Where the band is divided among one day's lanes: how many there are, and the place
 *   of the one that holds its calendar; every one for a calendar in none
 * @returns The banner
 */
export function renderNewBanner(
  event: Types.CalendarEventData,
  placement: Grid.BannerPlacement,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  lanes?: { readonly count: number; readonly index?: number },
): TemplateResult {
  if (!lanes) return renderBanner(event, placement, undefined, config, language, hass);
  const { count, index } = lanes;
  const inLane = {
    ...placement,
    columnIndex: index ?? 0,
    span: index === undefined ? count : 1,
  };
  return renderBanner(event, inLane, undefined, config, language, hass, false, undefined, {
    firstColumn: 1,
  });
}

/** The all-day band as laid out: the banners it draws, and what each day cannot show. */
interface BandLayout {
  /** The banners drawn, each on its row from 1. */
  readonly banners: ReadonlyArray<{
    event: Types.CalendarEventData;
    placement: Grid.BannerPlacement;
    row: number;
  }>;
  /** By column, how many banners it does not draw. */
  readonly hidden: readonly number[];
  /** By column, whether its last row, `allday_band_max_rows`, is its "+N more". */
  readonly reserved: readonly boolean[];
  /**
   * By column, the row left for its "+N more" where it counts events that folded and none is kept
   * for it, 0 for any other column. Undefined on a card none can fold on.
   */
  readonly folded?: readonly number[];
}

/**
 * The lanes the all-day band is divided among (backlog item 773): those of one day drawn alone, each
 * with its own all-day items under its own name. Several days share one band, and so does a day
 * whose lanes `lane_headers: never` leaves unnamed.
 *
 * @param days - Days on screen
 * @param config - Card configuration, resolved for grid view
 * @param lanes - The lanes each day is divided among, or none
 * @returns The lanes, or undefined for one band across the day
 */
function bandLanes(
  days: ReadonlyArray<Types.EventsByDay>,
  config: Types.Config,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
): ReadonlyArray<LaneRender.LaneHead> | undefined {
  return days.length === 1 &&
    lanes.length > 1 &&
    ViewConfig.resolveTimeGridOption(config, 'lane_headers') !== 'never'
    ? lanes
    : undefined;
}

/** One day's own column, whose lanes a banner is placed over instead. */
const OWN_DAY: Grid.BannerPlacement = {
  columnIndex: 0,
  span: 1,
  continuesBefore: false,
  continuesAfter: false,
};

/**
 * A day's banner over the lanes of those who hold it: one piece where they stand side by side, and
 * one for each group of neighbors where others stand between. An event a calendar in no lane holds,
 * one that keeps all-day events alone (`event_type: all_day`), lies across every lane, whoever else
 * holds it: it is more than theirs.
 *
 * @param run - The banner on its day
 * @param lanes - The lanes drawn, in order
 * @param config - Card configuration, resolved for grid view
 * @returns The banner's pieces, their columns the lanes'
 */
function overLanes(
  { event, placement }: Grid.BannerRun,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
  config: Types.Config,
): Grid.BannerRun[] {
  const keys = lanesOf(event, config);
  const drawn = new Set(lanes.map(({ key }) => key));
  // A calendar whose profile has no lane says nothing against those of others who hold it too.
  const others = keys.filter((key) => key !== NO_LANE);
  const everyone = others.length === 0 || others.some((key) => !drawn.has(key));
  const held = lanes.map(({ key }) => everyone || keys.includes(key));
  const pieces: Array<{ columnIndex: number; span: number }> = [];
  held.forEach((holds, columnIndex) => {
    if (!holds) return;
    if (held[columnIndex - 1]) pieces[pieces.length - 1].span += 1;
    else pieces.push({ columnIndex, span: 1 });
  });
  return pieces.map((piece) => ({ event, placement: { ...placement, ...piece } }));
}

/**
 * Which of the band's events fold into "+N more" once there are several (backlog item 1035): an
 * all-day event of one day that its calendar's `allday_expires_at` has ended. One that is over by
 * midnight alone keeps its row, and so does one over several days, on its last as well, since
 * folding it would change the days before.
 *
 * @param config - Card configuration, resolved for grid view
 * @param at - The moment the rows are decided for (`GridController.bandAt`), or undefined on a card
 *   whose calendars set no such time, whose rows stay as they are packed
 * @returns What tells them, or undefined
 */
function foldsAt(
  config: Types.Config,
  at: number | undefined,
): ((event: Types.CalendarEventData) => boolean) | undefined {
  if (at === undefined) return undefined;
  return (event) => {
    const { start, end } = event;
    if (!start.date || !end.date) return false;
    const midnight = Dates.parseAllDayDate(end.date);
    if (Dates.getCalendarDayDiff(Dates.parseAllDayDate(start.date), midnight) !== 1) return false;
    const over = EventUtils.allDayOverAt(event, config);
    return over < midnight && over.getTime() <= at;
  };
}

/**
 * Lay every all-day banner out into rows, packing non-overlapping ones together, and keep each
 * day's last row for its "+N more" where it cannot show them all, as a month's week keeps a day's
 * last line (`layoutMonthWeek`).
 *
 * Greedy first-fit on columns, which is the same shape as the timed lane packing one
 * axis over; the runs and the first fit are `resolveBannerRuns` and `lowestFreeRows` in
 * `utils/grid.ts`, which Month's bars share. A banner is drawn only where every day it spans has
 * room for it, so a banner on a day that keeps its last row is counted in every day it spans.
 *
 * One day in lanes (`bandLanes`) is laid out the same way with its lanes for columns, so each fills
 * and overflows alone.
 *
 * What is over by its calendar's set time (`folds`) folds into a day's "+N more" where that saves a
 * row: with another one that does, whatever room there is, or where it would keep one still on out
 * of the band. Alone it keeps its row, which "+1 more" would take as well. One across several lanes
 * folds with others only where each of them has several.
 *
 * @param days - Days on screen, in order
 * @param maxRows - Rows the band may use
 * @param lanes - The lanes its columns are, or undefined for one column a day
 * @param keep - Columns that keep their last row whatever their banners, for to-dos it counts
 * @param folds - Which events may fold, where any can (`foldsAt`)
 * @param cuts - The days no banner reaches across, in order: the edges of what is in view, where one is
 *   cut as at a page's, so that it says there what it is and that it goes on
 * @returns The layout
 */
function layoutBand(
  days: Types.EventsByDay[],
  config: Types.Config,
  maxRows: number,
  lanes?: ReadonlyArray<LaneRender.LaneHead>,
  keep: ReadonlySet<number> = new Set(),
  folds?: ReturnType<typeof foldsAt>,
  cuts: ReadonlySet<number> = new Set(),
): BandLayout {
  const runs = [0, ...cuts].flatMap((from, at, starts) => {
    const part = days.slice(from, starts[at + 1]);
    const own = Grid.resolveBannerRuns(
      part.map((day) => sortDayEvents(day).allDay),
      part.map((day) => Dates.startOfDay(new Date(day.timestamp))),
    );
    if (from === 0) return own;
    return own.map(({ event, placement }) => ({
      event,
      placement: { ...placement, columnIndex: placement.columnIndex + from },
    }));
  });
  const all = lanes ? runs.flatMap((run) => overLanes(run, lanes, config)) : runs;
  const columns: readonly unknown[] = lanes ?? days;

  // Longest first, so a week-long banner takes the top row and the short ones tuck in
  // beneath it rather than the other way round.
  all.sort(
    (a, b) =>
      b.placement.span - a.placement.span || a.placement.columnIndex - b.placement.columnIndex,
  );
  const last = Math.max(1, Math.floor(maxRows));
  const covers = (placement: Grid.BannerPlacement, column: number) =>
    column >= placement.columnIndex && column < placement.columnIndex + placement.span;

  const across = ({ placement }: Grid.BannerRun, test: (column: number) => boolean) =>
    columns.every((_, column) => !covers(placement, column) || test(column));
  const countIn = (banners: ReadonlyArray<Grid.BannerRun>, column: number) =>
    banners.filter(({ placement }) => covers(placement, column)).length;

  const pack = (gone: ReadonlyArray<Grid.BannerRun>) => {
    const banners = gone.length > 0 ? all.filter((banner) => !gone.includes(banner)) : all;
    const rows = Grid.lowestFreeRows(
      banners.map(({ placement }) => ({
        start: placement.columnIndex,
        end: placement.columnIndex + placement.span,
      })),
    ).map((row) => row + 1);
    // Each round can only add days, since a day that keeps its last row shows fewer, so the loop
    // ends within one round per column.
    let reserved = columns.map((_, column) => keep.has(column));
    for (;;) {
      const drawn = banners.flatMap((banner, index) =>
        across(banner, (column) => rows[index] <= (reserved[column] ? last - 1 : last))
          ? [{ ...banner, row: rows[index] }]
          : [],
      );
      const hidden = banners.filter(
        (banner, index) =>
          !across(banner, (column) => rows[index] <= (reserved[column] ? last - 1 : last)),
      );
      const free = columns.map((_, column) => {
        if (countIn(gone, column) === 0) return 0;
        // Under everything the day draws, not in a row an event of the days before has left. Where
        // the band ends there, such a row is better than one a banner would have to give up.
        const held = drawn.filter((each) => covers(each.placement, column)).map(({ row }) => row);
        const under = Math.max(0, ...held) + 1;
        if (under <= last) return under;
        for (let row = last; row > 0; row -= 1) if (!held.includes(row)) return row;
        return under;
      });
      const next = reserved.map(
        (kept, column) => kept || countIn(hidden, column) > 0 || free[column] > last,
      );
      if (next.every((value, column) => value === reserved[column])) {
        return { drawn, hidden, reserved, free };
      }
      reserved = next;
    }
  };

  const may = folds ? all.filter(({ event }) => folds(event)) : [];
  let gone = may;
  for (let before = -1; before !== gone.length;) {
    before = gone.length;
    const several = gone;
    gone = several.filter((banner) => across(banner, (column) => countIn(several, column) > 1));
  }
  let packed = pack(gone);
  for (;;) {
    const { hidden } = packed;
    const waiting = hidden.filter((banner) => !may.includes(banner));
    const more = may.filter(
      (banner) =>
        !gone.includes(banner) && !across(banner, (column) => countIn(waiting, column) === 0),
    );
    if (more.length === 0) break;
    gone = [...gone, ...more];
    packed = pack(gone);
  }

  const { drawn, hidden, reserved, free } = packed;
  return {
    banners: drawn,
    hidden: columns.map((_, column) => countIn(hidden, column) + countIn(gone, column)),
    reserved,
    ...(folds && { folded: free.map((row, column) => (reserved[column] ? 0 : row)) }),
  };
}

/**
 * A day's "+N more" in the all-day band, on its row: the all-day events the band has no row for
 * and the to-dos the day does not draw, counted together, opening the day's panel, as a month's
 * day's "+N more" does.
 *
 * @param column - The day's column in the band
 * @param row - Its band row, from 1
 * @param date - The day
 * @param count - What it counts
 * @param parts - What its count holds, where it counts to-dos: ", 2 events, 6 to-dos"
 * @param language - Card language
 * @param hass - Home Assistant, which says which way the dashboard runs
 * @param openDay - Opens the day's panel, if the card opens one
 * @param lane - The lane whose all-day items it counts, where the band is divided among them
 * @param ends - Whether it ends the line of the day's date, as "+N"
 * @returns The button
 */
function renderBandMore(
  column: number,
  row: number,
  date: Date,
  count: number,
  parts: string,
  language: string,
  hass?: Types.Hass | null,
  openDay?: (date: Date, button: HTMLElement) => void,
  lane?: LaneRender.LaneHead,
  ends = false,
): TemplateResult {
  const drawn = `+${count}`;
  const phrase = Localize.getTranslations(language).moreEvents;
  const mark = TextDirection.languageMark(language, hass);
  const text = TextDirection.inLanguageDirection(
    phrase.replace('{count}', () => String(count)),
    mark,
  );
  // The number is a box of its own, which stays whole while the words around it are cut.
  const [, before, sign, after] = /^(.*?)(\+?)\{count\}(.*)$/.exec(phrase) ?? [];
  const words = (part?: string) =>
    part ? html`<span class="grid-more-words">${part}</span>` : nothing;
  // Boxes run the button's way rather than their text's, so it takes the language's, and keeps
  // them on the dashboard's side.
  const against =
    mark && !ends ? { direction: languageDirection(language), justifyContent: 'flex-end' } : {};
  return html`<button
    class="grid-more"
    ?data-ends=${ends}
    type="button"
    style=${styleMap({ gridColumn: String(column), gridRow: String(row), ...against })}
    aria-label=${`${ends && !text.includes(drawn) ? `${drawn} ` : ''}${text}${parts}, ${lane ? `${lane.name}, ` : ''}${Leaves.dayName(date, language)}`}
    @pointerdown=${keepsMouse}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      openDay?.(date, ev.currentTarget as HTMLElement);
    }}
    .calendarCardDaySlot=${Activation.COVERED}
  >
    ${ends ? html`<bdi dir="ltr">${drawn}</bdi>` : html`${words(before)}<span>${`${sign}${count}`}</span>${words(after)}`}
  </button>`;
}

/**
 * Whether grid view draws a "+N" that opens a day's panel for these days: "+N more" in its all-day
 * band, a day with more banners than the band has rows, or the "+N" of an overlap in the hours,
 * laid out as it is drawn. Asked before the content renders, as `gridDrawsEvent` is: a card drawing
 * one hosts a control, and may not present itself as a button. A card with to-do lists hosts controls
 * already, so the to-dos' own "+N more" are not asked about.
 *
 * @param gridDays - The days grid view renders, after any width-driven reduction
 * @param config - Card configuration, resolved for grid view
 * @param cascadeThresholdMin - As `renderGridGroupedEvents` takes it
 * @param overflowStripPct - As `renderGridGroupedEvents` takes it
 * @param lanes - As `renderGridGroupedEvents` takes them
 * @param bandAt - As `renderGridGroupedEvents` takes it
 * @returns True when at least one day draws one
 */
export function gridDrawsMore(
  gridDays: Types.EventsByDay[],
  config: Types.Config,
  cascadeThresholdMin:
    number | CascadeThreshold.CascadeThresholds = CascadeThreshold.CASCADE_THRESHOLD_FLOOR_MIN,
  overflowStripPct: number | Overlaps.OverlapMeasures = Infinity,
  lanes: ReadonlyArray<LaneRender.LaneHead> = [],
  bandAt?: number,
): boolean {
  if (gridDays.length === 0) return false;
  const maxRows = ViewConfig.resolveTimeGridOption(config, 'allday_band_max_rows');
  const across = bandLanes(gridDays, config, lanes);
  const folds = foldsAt(config, bandAt);
  const layout = layoutBand(gridDays, config, maxRows, across, undefined, folds);
  if (config._gridLow && layout.banners.length > 0) return true;
  if (layout.hidden.some((count) => count > 0)) return true;
  return layoutDays(gridDays, config, cascadeThresholdMin, overflowStripPct, lanes).some(
    ({ overflowBlocks }) => overflowBlocks.length > 0,
  );
}

/**
 * Whether grid view draws at least one event of its own for these days: a banner, or a
 * timed block inside the visible hours. The `+N` block does not count; it stands for
 * several events and opens their day's panel (`gridDrawsMore`).
 *
 * Grid view draws a subset of what its days hold, so the days alone cannot answer this.
 * It is built from the steps the renderer itself takes rather than a model of them.
 * `layoutBand` says which banners are drawn, a day keeping its last row for "+N more" included;
 * it is asked without the to-dos, which never draw an event, and without what folds, since the
 * "+N more" that then stands there alone is `gridDrawsMore`'s to tell. And every timed event inside the
 * band belongs to an overlapping group whose first lane is drawn, because both lane
 * layouts cap at one lane or more; the events past the cap become the `+N` block beside it.
 *
 * @param gridDays - The days grid view renders, after any width-driven reduction
 * @param config - Card configuration, resolved for grid view
 * @param lanes - The lanes each day is divided among, or none
 * @returns True when at least one banner or timed block is drawn
 */
export function gridDrawsEvent(
  gridDays: Types.EventsByDay[],
  config: Types.Config,
  lanes: ReadonlyArray<LaneRender.LaneHead> = [],
): boolean {
  if (gridDays.length === 0) return false;

  const maxRows = ViewConfig.resolveTimeGridOption(config, 'allday_band_max_rows');
  const layout = layoutBand(gridDays, config, maxRows, bandLanes(gridDays, config, lanes));
  if (!config._gridLow && layout.banners.length > 0) return true;

  const band = ViewConfig.gridHours(config).drawn;
  return gridDays.some((day) =>
    sortDayEvents(day).timed.some((event) =>
      Grid.intersectsBand(event.startMin, event.endMin, band),
    ),
  );
}

/**
 * Whether grid view draws the event a search rang (`_searchRing`): as a timed block the column
 * places, or, for an all-day event, in the band, whose own "+N more" the card hands the ring to
 * where the rows leave the event out. A timed event that only a `+N` strip stands for is drawn
 * nowhere, so there is nothing to ring or to focus, unless the strip opens its day's panel, as on a
 * day with to-dos. The blocks are the ones `renderDayBody`
 * draws, from the same layout.
 *
 * @param gridDays - The days grid view renders, after any width-driven reduction, with the pick
 *   marked
 * @param config - Card configuration, resolved for grid view
 * @param cascadeThresholdMin - As `renderGridGroupedEvents` takes it
 * @param overflowStripPct - As `renderGridGroupedEvents` takes it
 * @param lanes - The lanes each day is divided among, or none
 * @returns True when the ringed event is drawn
 */
export function gridDrawsRing(
  gridDays: Types.EventsByDay[],
  config: Types.Config,
  cascadeThresholdMin: number | CascadeThreshold.CascadeThresholds,
  overflowStripPct: number | Overlaps.OverlapMeasures,
  lanes: ReadonlyArray<LaneRender.LaneHead> = [],
): boolean {
  // An all-day event is the band's to judge: where its rows leave the event out, its day's "+N more"
  // stands for it and the card hands the ring to that day's panel.
  if (
    gridDays.some((day) => sortDayEvents(day).allDay.some((event) => event._searchRing === true))
  ) {
    return true;
  }

  const band = ViewConfig.gridHours(config).drawn;
  return layoutDays(gridDays, config, cascadeThresholdMin, overflowStripPct, lanes).some(
    ({ blocks, overflowBlocks }) =>
      blocks.some(
        ({ event }) =>
          event._searchRing === true &&
          Grid.computeEventPlacement(event.startMin, event.endMin, band) !== null,
      ) ||
      // A "+N" hands the ring to its day's panel, as the band's "+N more" does.
      overflowBlocks.some(({ overflow }) => overflow.hidden.some((event) => event._searchRing)),
  );
}

/**
 * The grid column of the "+N more" that counts a ringed all-day event the band has no row for: its
 * day's, after the hour axis, or its first lane's.
 *
 * @param gridDays - The days grid view renders
 * @param column - The event's day, from 0
 * @param config - Card configuration, resolved for grid view
 * @param lanes - The lanes each day is divided among, or none
 * @param strip - Where those days stand, among others they slide through
 * @returns The column, as the button's style writes it
 */
export function ringedMoreColumn(
  gridDays: Types.EventsByDay[],
  column: number,
  config: Types.Config,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
  strip?: GridStrip,
): string {
  // On one line with the dates a day has one count, whatever its lanes.
  const across = config._gridLow ? null : bandLanes(gridDays, config, lanes);
  const ringed = gridDays[column].events.find((event) => event._searchRing === true);
  if (!across || !ringed) {
    return String(column + FIRST_DAY + (strip ? strip.from + strip.first : 0));
  }
  const [first] = overLanes({ event: ringed, placement: OWN_DAY }, across, config);
  return String(first.placement.columnIndex + 1);
}

//-----------------------------------------------------------------------------
// GRID CONTAINER
//-----------------------------------------------------------------------------

/**
 * Render grouped events as day columns against an hour axis.
 *
 * The whole card is one grid sharing a single column template — an axis gutter, then
 * one track per day. Every row is placed against that same template, which is what
 * keeps the day headers, the all-day band and the body aligned. Laying the rows out
 * independently is the classic way for an axis to end up a few pixels out from the
 * columns it is supposed to be measuring.
 *
 * Rows, top to bottom: week numbers, day headers, the all-day band, the time body.
 *
 * @param gridDays - Daily Grid occurrences, already filtered, grouped, and sorted
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance, for locale-aware formatting
 * @param now - The instant to draw the now line at, injected so a whole render is
 *   evaluated against one clock reading
 * @param cascadeThresholdMin - Minutes a later event must start below an earlier one to be
 *   drawn over it, measured by the host for the scale the card is drawn at; the floor until
 *   a first measurement exists. Either one for every event, or one for each `text_scale`
 *   the card's calendars draw at, which each event drawn over takes by its own. See
 *   `grid-cascade-threshold.ts`
 * @param overflowStripPct - Width the `+N` strip prefers, as a percentage of a day column,
 *   measured by the host off a rendered label; `Infinity` until then, which leaves the strip
 *   as wide as its bounds allow. See `grid-overflow-strip.ts`
 * @param eventsTappable - Whether each timed block and banner is a tap target of its own; the
 *   `+N` strip stands for several events and opens the day's panel instead
 * @param dayAdd - How to draw each day's header as its add button, or undefined while a tap
 *   on a day adds nothing
 * @param bandOpenForNew - Whether the card draws a new all-day event it is adding into the
 *   band (`renderNewBanner`), which opens the band, one row, on days with no all-day event of
 *   their own
 * @param fillsCard - Whether the card has a height of its own the events area fills, a
 *   `card_height` or a Sections slot (`CardSize.fillsCard`), which compresses the hours as a
 *   fixed `height` does
 * @param lanes - The lanes each day is divided among (`lanes`), in order, or none: each takes
 *   an even slice of every day's hours
 * @param openDay - Opens a day's panel from its "+N more" in the all-day band, and from the "+N" of
 *   an overlap in its hours
 * @param scrollDayPx - The width each day keeps while the grid holds its days below
 *   `min_day_width` under `cramp`, or one day holds more lanes than fit (backlog item 773), and
 *   the events area scrolls them sideways, `0` while they fit
 * @param dayNote - What it draws of an opened day's date, or undefined while none is open
 * @param takesHours - Whether a press or a hold on an hour adds there or runs an action
 * @param named - How its lanes are named under each date, or undefined where they are not
 * @param bandAt - The moment what is over by its set time folds for in the all-day band
 *   (`GridController.bandAt`), or undefined where nothing does
 * @param dayDateAlone - Whether Grid's Day draws its date without the date's weather and week
 *   number: over lanes they would read as the first lane's, and without them they would take a row
 *   of their own. The card answers for both paths at once (`_dayDateAlone`)
 * @param first - The minutes of the day whose events are drawn now, the others right after, or
 *   undefined for all of them (`GridRoom.drawsFirst`)
 * @param strip - Where the days stand on their track, on a grid they slide through, or undefined
 * @returns Rendered grid
 */
export function renderGridGroupedEvents(
  gridDays: Types.EventsByDay[],
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  now: Date = new Date(),
  cascadeThresholdMin:
    number | CascadeThreshold.CascadeThresholds = CascadeThreshold.CASCADE_THRESHOLD_FLOOR_MIN,
  overflowStripPct: number | Overlaps.OverlapMeasures = Infinity,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
  bandOpenForNew = false,
  fillsCard = false,
  lanes: ReadonlyArray<LaneRender.LaneHead> = [],
  openDay?: (date: Date, button: HTMLElement) => void,
  scrollDayPx = 0,
  dayNote?: DayNote,
  takesHours = false,
  named?: NamedLanes,
  bandAt?: number,
  dayDateAlone = false,
  first?: readonly [number, number],
  strip?: GridStrip,
): TemplateResult {
  if (gridDays.length === 0) {
    return html`<div class="grid-container"></div>`;
  }

  const { set: setHours, drawn: band } = ViewConfig.gridHours(config);
  const slotMinutes = ViewConfig.resolveTimeGridOption(config, 'slot_minutes');
  const hourHeight = ViewConfig.resolveTimeGridOption(config, 'hour_height');
  const axisWidth = ViewConfig.resolveTimeGridOption(config, 'axis_width');
  const showNowLine = ViewConfig.resolveTimeGridOption(config, 'show_now_line');
  const showAxisLabels = ViewConfig.resolveTimeGridOption(config, 'show_axis_labels');
  // Too low for a band: what it would hold is a count beside each date.
  const low = config._gridLow === true;
  const maxRows = low ? 0 : ViewConfig.resolveTimeGridOption(config, 'allday_band_max_rows');
  const headerGap = ViewConfig.resolveTimeGridOption(config, 'day_header_gap');
  const weekendTint = ViewConfig.resolveTimeGridOption(config, 'weekend_background_color');
  const todayTint = ViewConfig.resolveTimeGridOption(config, 'today_background_color');
  const hourLineWidth = ViewConfig.resolveTimeGridOption(config, 'hour_line_width');
  const hourLineColor = ViewConfig.resolveTimeGridOption(config, 'hour_line_color');

  const bandHours = (band.endMin - band.startMin) / 60;
  const scrollsDay = config._gridWholeDay === true;
  const gutter = ViewConfig.sanitizeGutter(config.day_spacing);
  const boundaries = computeDayBoundaries(gridDays);
  // Each day's header names the day for its tappable events and its add button; ids only
  // while there are any.
  const dayLabelIds = gridDays.map((day) =>
    eventsTappable || dayAdd ? Activation.dayLabelId(day.timestamp) : undefined,
  );

  // A card's to-dos, where its days hold any (spec §4.4): each part drawn after one of the grid's
  // own, the band's after its banners, the overdue entry after the day headers, the markers after
  // the day rules, so nothing of a day without them changes but that its timed events share their
  // width with its timed to-dos. A day whose to-dos need its band's
  // last row for "+N more", which a banner holds, has the band laid out again keeping it; a kept
  // row only ever adds to the next, so this ends within one round per day.
  const seen = strip
    ? gridDays.slice(Math.max(0, strip.first), Math.max(0, strip.first + strip.inView))
    : gridDays;
  const across = low ? undefined : bandLanes(seen, config, lanes);
  const leaves = todoLeavesOf(gridDays);
  const folds = foldsAt(config, bandAt);
  const slot = strip?.from ?? 0;
  const firstDay = FIRST_DAY + slot;
  // Each day's timed events and to-dos, laid out together (backlog item 1160).
  const laid = layoutDays(gridDays, config, cascadeThresholdMin, overflowStripPct, lanes);
  const spots = Array.from({ length: slot }, () => new Map<string, TodoGridSpot>()).concat(
    laid.map(
      ({ marks, overflowBlocks, lifted }) =>
        new Map<string, TodoGridSpot>([
          ...marks.map((mark) => [mark.key, mark] as const),
          ...overflowBlocks.flatMap(({ keys }, strip) =>
            keys.map((key) => [key, { strip }] as const),
          ),
          ...lifted.map((key) => [key, { band: true }] as const),
        ]),
    ),
  );
  const layBand = (
    days: Types.EventsByDay[],
    most: number,
    cuts?: ReadonlySet<number>,
    column = slot,
  ) => {
    // To-dos are told of the grid's columns, of which those before the first day hold none. What a band
    // in lanes has by column it has by lane.
    const none = <T>(value: T, count = across ? 0 : column): T[] =>
      Array.from({ length: count }, () => value);
    const lead = across ? 0 : column;
    const todoInput = (layout: BandLayout): TodoGridInput => ({
      days: [...none(undefined, column), ...days.map((day) => day.todos)],
      showLabels: config.show_labels !== false,
      scrolls: Boolean(config.scroll_long_titles),
      banners: layout.banners.map(({ placement, row }) => ({
        column: placement.columnIndex + lead,
        span: placement.span,
        row,
      })),
      maxRows: most,
      reserved: [...none(false), ...layout.reserved],
      ...(layout.folded && { folded: [...none(false), ...layout.folded.map(Boolean)] }),
      // One due outside the set hours is counted in the band, wherever the hours are scrolled to.
      startMin: setHours.startMin,
      endMin: setHours.endMin,
      drawnMin: band.endMin - band.startMin,
      lanes: lanes.map((lane) => lane.key),
      ...(named?.of && { laneHeads: named.of }),
      ...(across && { bandInLanes: true, laneNames: across.map(({ name }) => name) }),
      scaled: TextScale.scalerFor(config),
      spots,
      place: (at, minute, lane) => {
        const laned = lane >= 0 && lanes.length > 1;
        const day = laid[at - slot];
        return placeAtMinute(
          minute,
          laned ? Grid.intoLane(0, lane, lanes.length) : 0,
          laned ? Grid.intoLane(100, lane, lanes.length) : 100,
          band,
          slotMinutes,
          day ? drawnSpans(day) : [],
        );
      },
    });
    const keep = new Set<number>(low ? days.keys() : []);
    let layout = layoutBand(days, config, most, across, keep, folds, cuts);
    let todos = leaves?.grid(todoInput(layout));
    for (let round = 0; leaves && todos && round < layout.hidden.length; round++) {
      const asks = todos.reserve.filter((at) => !layout.reserved[at - lead]);
      if (asks.length === 0) break;
      for (const at of asks) keep.add(at - lead);
      layout = layoutBand(days, config, most, across, keep, folds, cuts);
      todos = leaves.grid(todoInput(layout));
    }
    // Each column's "+N more", a day's or a lane's: the banners it has no row for and the to-dos it does not draw, on its
    // last row where it keeps one, else on the row its to-dos found for it, or its folded events left.
    const last = Math.max(1, Math.floor(most));
    const mores = layout.hidden.flatMap((hidden, column) => {
      const day = across ? days[0] : days[column];
      const own = todos?.more[column + lead];
      const count = hidden + (own?.todos ?? 0);
      const row = layout.reserved[column]
        ? last
        : (own?.row ?? (layout.folded?.[column] || undefined));
      return count > 0 && row !== undefined
        ? [{ day, column, row, count, todos: own?.todos ?? 0 }]
        : [];
    });
    const { banners } = layout;
    // The card draws a new all-day event it is adding into the band after this render, in the
    // same update and so before anything is laid out (`renderNewBanner`). On days with no all-day
    // event of their own the band opens one row for it, sized by that banner as every row here is
    // by its banners. A height written for the row instead would restate the banner's padding and
    // line height, a second copy of both for the band to drift from.
    const rows = Math.max(
      ...banners.map(({ row }) => row),
      low ? 0 : (todos?.bandRows ?? 0),
      low ? 0 : Math.max(0, ...mores.map(({ row }) => row)),
      bandOpenForNew ? 1 : 0,
    );
    return { banners, todos, mores, rows };
  };
  // The band is as high as the days in view need it, whatever comes in beside them: those that slide in
  // keep to its rows until they rest there, or every hour would move with each of them.
  if (strip && seen.length === strip.inView) {
    const { rows } = layBand(seen, maxRows, undefined, slot + strip.first);
    strip.rows.most = strip.rows.comes ? Math.max(strip.rows.most, rows) : rows;
    strip.rows.now = rows;
  }
  const cuts = strip && new Set([strip.first, strip.first + strip.inView].filter((at) => at > 0));
  const most = strip ? strip.rows.most : maxRows;
  // Each day of those that slide has its own band where it is in lanes; the one in view comes last, as
  // to-dos tell by the last band of a draw whether its rows have moved the hours.
  const apart = strip !== undefined && across !== undefined;
  const bands: Array<ReturnType<typeof layBand>> = [];
  if (apart) {
    const turns = gridDays.map((_day, index) => index).filter((index) => index !== strip.first);
    for (const index of [...turns, strip.first]) {
      bands[index] = layBand([gridDays[index]], most, undefined, slot + index);
    }
  } else bands.push(layBand(gridDays, most, cuts));
  const bandRows = strip ? strip.rows.now : bands[0].rows;
  // The all-day band below takes `grid-template-columns: subgrid` rather than repeating the
  // parent's own template. The two have to agree on where every day column starts, and
  // neither can be the authority: repeating `${axisWidth} repeat(N, 1fr)` inside the band
  // looked equivalent and was not, because the band's leading gutter cell holds nothing.
  // Its `max-content` track collapsed to zero while the body's stayed as wide as the hour
  // labels, so every banner drew shifted left of its own column by that difference and each
  // day span came out proportionally too wide. Subgrid removes the second opinion instead of
  // correcting it — there is no template here left to drift.
  //
  // An engine without subgrids (Safari before 16, Chrome before 117, every browser on iPadOS
  // 15) drops that declaration, and the subgrids of the head and the band's box with it, leaving
  // each a grid with no tracks: the band's box then stacks the band over the dates. There the
  // head, the band's box and the band each repeat the grid's columns (`boxTracks`), the day
  // tracks written once for all four, and the axis track as the card measures it on the grid
  // (`_readAxisTrack` in scroll-controller.ts), since a `max-content` track sizes to the axis
  // labels, which only the grid holds. Such an engine also predates container queries (Safari 16,
  // Chrome 105), so the event and banner rules behind Grid's `@container` blocks apply nowhere there.
  const banded = bandRows > 0;
  /** Whether nothing is left of it but what goes with the day that leaves. */
  const isSpent = !banded && strip !== undefined && most > 0;
  // What runs the length of a day column, the tints and the day rules, is drawn in two pieces
  // while there is a band: the band's in the band's box and the body's below it. With no band
  // row 3 is empty and one piece spanning both rows draws exactly what the body's would.
  const bodyRows: GridRows = banded ? '4' : '3 / span 2';
  const ruled = boundaries
    .map((boundary, index) => ({ separator: resolveSeparator(boundary, config), index }))
    .filter(
      (entry): entry is { separator: DaySeparator; index: number } =>
        entry.separator !== null && entry.index > 0 && entry.index !== strip?.first,
    );
  const withoutSubgrid = !Lanes.supportsSubgrid();
  // A gutter in plain pixels is the same length in every box. Any other is resolved once, in pixels,
  // for the grid, every box and the day rules (`_readGutter` in scroll-controller.ts). As written, a
  // percentage is lost on the way into a subgrid in WebKit, which put the dates and the banners
  // beside their hours; days that slide resolve it against all of them rather than those in view;
  // and a rule's margin takes it of its own day.
  const resolvesGutter = withoutSubgrid || !ViewConfig.isPlainPx(gutter);
  const gap = resolvesGutter ? `var(--calendar-card-grid-gap-px, ${gutter})` : gutter;
  const separators = (rows: GridRows) =>
    ruled.map(({ separator, index }) => renderDaySeparator(separator, index + slot, gap, rows));

  // The two horizontal rules framing the all-day band, each on its own option now.
  //
  // 🚨 They used to be one option — `day_separator_*`, which also drew the vertical rules
  // and colored the hour rules. `day_separator_*` has meant *the rule between two days*
  // since the card shipped, and driving four visually distinct rules from it made all four
  // impossible to configure apart. The upper rule is `day_header_separator_*`, a grid-only
  // key that already existed and already named this boundary and which the renderer never
  // read; the lower is the new `allday_band_line_*`.
  //
  // Using `day_header_separator_*` here also closes a live hazard rather than only tidying
  // one up. It used to be handed to the shared day-header leaf, which draws a rule inside
  // each day's own header — so a user switching it on got a second, `day_spacing`-broken
  // rule at the same boundary the frame rule was already drawn at. After this there is one
  // rule there and one key controlling it.
  //
  // The upper rule is only drawn when there is a band to close: with no band, row 3
  // collapses to nothing and the two rules would land on the same line, a hairline
  // stacked under a heavier one. The lower rule is the boundary either way.
  //
  // Which edge of row 3 the lower rule sits on is the band's presence, not a constant. With a
  // band it belongs at the END of row 3, growing up into the band's bottom padding rather than
  // down into the first events of the day; with no band there is no row 3 to grow into, and it
  // hangs from the empty row into the top of the body (`renderGridBoundary`), where it stays
  // in the sticky head with the day headers it closes.
  const bandTopWidth = ViewConfig.resolveTimeGridOption(config, 'day_header_separator_width');
  const bandTopColor = ViewConfig.resolveTimeGridOption(config, 'day_header_separator_color');
  const bandBottomWidth = ViewConfig.resolveTimeGridOption(config, 'allday_band_line_width');
  const bandBottomColor = ViewConfig.resolveTimeGridOption(config, 'allday_band_line_color');
  const bandBoundaries = [
    ...(banded && !ViewConfig.isZeroLength(bandTopWidth)
      ? [renderGridBoundary('band-top', bandTopWidth, bandTopColor, 'start')]
      : []),
    ...(!ViewConfig.isZeroLength(bandBottomWidth)
      ? [
          renderGridBoundary(
            'band-bottom',
            bandBottomWidth,
            bandBottomColor,
            banded ? 'end' : 'start',
            !banded,
          ),
        ]
      : []),
  ];

  // A fixed height turns the axis from a fixed scale into a share of the content area, as both
  // `docs/features/grid-view.md` and the `.grid-container` stylesheet comment promise: a
  // configured `height`, or a whole card with a height of its own (`card_height`, or a Sections
  // slot) whose content area fills what its header leaves (`fillsCard`). `max_height` and
  // `card_max_height` are deliberately excluded: they cap and scroll rather than compress, so the
  // body keeps its natural pixel height. `height` defaults to the string `'auto'`, so a truthy
  // check is not enough -- a fixed height is a real length, matching the editor's own
  // `heightMode` 'fixed' predicate.
  //
  // Only the hours compress. The day headers and the all-day band keep their height, the band at
  // most `allday_band_max_rows` rows of banners. The hours take what those leave, and never less
  // than `GRID_MIN_HOUR_HEIGHT` an hour, or the configured `hour_height` where that is smaller,
  // so an hour-long event keeps a line of title. Below that the container grows past the content
  // area, which scrolls, as a list does; the headers stay at its top while it does (`.grid-head`),
  // and the band with them while there is room (`.grid-allday-row`), so an all-day event stays in
  // sight on all but the shortest card.
  //
  // Fractional tracks only distribute space once the grid has a definite height, so the
  // container is at least `100%` of the content area it sits directly inside; `min-height` rather
  // than `height` is what lets it grow past it once the floor binds, and the fr track still fills
  // the content area while there is room. Measured in Chromium, since happy-dom computes no
  // layout: 15 hours on a 400px events area hold 24px each and scroll by 39px, the band intact.
  const fixedHeight = fillsCard || ViewConfig.fixedHeight(config);
  // A height nobody chose leaves the hours as they were set, what they don't fill of it staying free
  // (`default-height.ts` › `keepsHours`).
  const fitsHours = fixedHeight && config._gridKeepsHours !== true;
  const hourFloor = `min(${Constants.UI.GRID_MIN_HOUR_HEIGHT}, ${hourHeight})`;
  // Where the hours scroll through the whole day, the set ones take the room and the rest is past the
  // edge. In a height of its own the card measures what an hour gets of it (`GridRoom.fitHours`), the
  // same whatever all-day events stand over it. Without one it is as tall as its set hours: the margin
  // takes the others back out of what the area is sized by, while it scrolls through them all the same.
  const hour = fitsHours ? `max(${hourFloor}, var(${GRID_HOUR_PROPERTY}, 0px))` : hourHeight;
  const bodyHeight =
    fitsHours && !scrollsDay
      ? `minmax(calc(${bandHours} * ${hourFloor}), 1fr)`
      : `calc(${hour} * ${bandHours})`;
  const pastHours = bandHours - (setHours.endMin - setHours.startMin) / 60;
  // A grid holding its days below `min_day_width` under `cramp` keeps each at that width, lanes
  // included (`resolveMinDayWidth`), and the events area scrolls them sideways, as it scrolls
  // Columns', the hour axis staying put (`ha-card.days-scroll`, backlog item 663). The area, not
  // this container: one scroller for both directions keeps the head pinned, and WebKit leaves a
  // sticky axis behind in a right-to-left grid that scrolls itself. Only while it does: a cramp
  // grid with room for its days fits them as any grid does.
  // Its corners cover the axis only where one is drawn (`axis-pinned`): without labels the axis
  // track holds nothing, and scrolls away with the days.
  const scrolls = scrollDayPx > 0;
  const dayFloor = scrolls ? `${scrollDayPx}px` : '0';
  const dayTracks = strip
    ? `repeat(${strip.columns}, ${strip.dayPx}px)`
    : `repeat(${gridDays.length}, minmax(${dayFloor}, 1fr))`;
  // Only an axis sized to its labels is measured on the grid (`_readAxisTrack`).
  const boxAxis =
    strip || ViewConfig.isPlainPx(axisWidth)
      ? `${strip ? `${strip.axisPx}px` : axisWidth}`
      : `var(--calendar-card-grid-axis-px, ${axisWidth})`;
  const boxTracks = withoutSubgrid ? `${boxAxis} ${dayTracks}` : undefined;
  const boxStyle = boxTracks ? styleMap({ gridTemplateColumns: boxTracks }) : nothing;
  const shown = strip?.inView ?? gridDays.length;
  const acrossLanes = scrolls && shown === 1 && lanes.length > 1;

  // The now indicator, drawn only while the days shown hold today and the time is inside the
  // band: a pill on the axis, a faint line across every day, and today's own line and dot.
  // Placed to the minute, so the render that a state change causes rewrites nothing until the
  // minute does (`renderDayBody`).
  const nowMinute = new Date(now);
  Zone.setSeconds(nowMinute, 0, 0);
  const holdsToday = seen.some((day) => Leaves.classifyDay(day.timestamp).isToday);
  const nowPct = showNowLine && holdsToday ? Grid.computeNowLinePct(nowMinute, band) : null;
  const nowLine: NowLine | null = nowPct === null ? null : { at: nowMinute, pct: nowPct };
  const axis = showAxisLabels
    ? renderAxis(band, config, hass, nowLine, showNowLine, strip && axisWidth)
    : nothing;
  // The pill ends at the first day's leading rule, where today's line then starts, so a first
  // day that is today needs no dot to say where its line begins.
  const pillShown = showAxisLabels && nowLine !== null && ViewConfig.axisHoldsNowPill(config);

  // What the band holds, its counts keyed by their column, so a "+N more" that goes to another day
  // or lane is a new button, and a Day Panel it opened goes with the old one.
  const firstColumn = across ? 1 : firstDay;
  const drawBanner = ({ event, placement }: Grid.BannerRun, row: number, day: number) => {
    const { columnIndex, span } = placement;
    // A bar of one lane leaves out what the lane's name shows; one of several says whose it is.
    const header =
      across && span === 1 && lanesOf(event, config).length === 1
        ? named?.of?.[columnIndex]
        : undefined;
    return renderBanner(
      event,
      placement,
      row,
      config,
      language,
      hass,
      eventsTappable,
      dayLabelIds[across ? day : columnIndex],
      across
        ? {
            firstColumn,
            ...(span === across.length && { className: 'grid-band-whole' }),
            header,
          }
        : strip && { firstColumn },
    );
  };
  // Among days that slide a banner is told by its event, as others come before it with every day.
  const told = new Map<string, number>();
  const bannerKey = ({ event, placement }: Grid.BannerRun, index: number): string => {
    if (!strip) return String(index);
    const day = across
      ? ''
      : FormatUtils.getLocalDateKey(new Date(gridDays[placement.columnIndex].timestamp));
    const key = `${day} ${event._entityId} ${event._source?.uid ?? event.uid ?? event.summary}`;
    told.set(key, (told.get(key) ?? 0) + 1);
    return `${key} ${told.get(key)}`;
  };
  /** What one band holds: that of all days, or of the one it is told. */
  const drawBand = (own: ReturnType<typeof layBand>, at: number) => {
    // A band that isn't there has no row for what the days beside those in view would have in it.
    const isDrawn = banded || isSpent || low;
    const [banners, mores] = isDrawn ? [own.banners, own.mores] : [[], []];
    // Under its day's banners on a row of its own, so none is cut short for it, or beside its date
    // where there is no band.
    const counts = mores.map(({ day, column, row, count, todos }) =>
      renderBandMore(
        column + firstColumn,
        row,
        new Date(day.timestamp),
        count,
        todos ? (leaves?.more(day.todos, count - todos, todos) ?? '') : '',
        language,
        hass,
        openDay,
        across?.[column],
        low,
      ),
    );
    const parts = withTodoPart(
      low ? [] : [...banners.map((banner) => drawBanner(banner, banner.row, at)), ...counts],
      own.todos?.band,
    );
    // One that stays keeps its element, however many banners come before it, and the panel it opened.
    const countKeys = mores.map(
      ({ day, column }) =>
        `more ${across ? across[column].key : FormatUtils.getLocalDateKey(new Date(day.timestamp))}`,
    );
    told.clear();
    const keys = low ? [] : [...banners.map(bannerKey), ...countKeys];
    const items = repeat(
      parts,
      (_part, index) => keys[index] ?? 'todos',
      (part) => part,
    );
    return { items, mores, counts, countKeys };
  };
  const drawnBands = bands.map(drawBand);
  const [{ mores, counts, countKeys }] = drawnBands;
  // A day that slides keeps its elements, and the focus in them, whatever comes before it.
  const dayKeyOf = (_day: unknown, index: number): string =>
    index < gridDays.length ? (strip?.keys[index] ?? String(index)) : 'todos';
  /** The same for what lies over the hours, of which there is a rule for each day that comes or goes. */
  const planeKeyOf = (_part: unknown, index: number): string => {
    return index < ruled.length ? `rule ${index}` : 'todos';
  };
  /** Every part the to-dos have of one kind, each day's where each has a band. */
  const todoParts = (kind: 'head' | 'plane'): unknown =>
    apart
      ? repeat(bands, dayKeyOf, ({ todos }) => todos?.[kind] ?? nothing)
      : bands[0].todos?.[kind];
  const laneBand = (items: unknown, index?: number) =>
    html`<div
      class="grid-band-lanes"
      style=${styleMap({
        ...(index !== undefined && { gridColumn: String(index + firstDay) }),
        gridTemplateColumns: `repeat(${across!.length}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${bandRows}, auto)`,
      })}
    >
      ${items}
    </div>`;

  const drawBody = (day: Types.EventsByDay, index: number) =>
    renderDayBody(
      day,
      band,
      config,
      language,
      index + slot,
      laid[index],
      scale,
      showNowLine,
      now,
      weatherForecasts,
      hass,
      eventsTappable,
      dayLabelIds[index],
      lanes,
      !strip && index === gridDays.length - 1,
      index === (strip?.first ?? 0) && pillShown,
      openDay,
      named?.of,
      first,
      index === (strip?.first ?? 0),
    );
  // What a day's hours are drawn from. Days come and go beside it at every rest, and drawing each anew
  // for that would take a slow tablet longer than it has between two swipes.
  const { scale } = typeof overflowStripPct === 'number' ? { scale: null } : overflowStripPct;
  const bodySays = (day: Types.EventsByDay, index: number): unknown[] => [
    strip!.says[index],
    laid[index].todosBy,
    day.todos !== undefined,
    index + slot,
    config,
    language,
    typeof cascadeThresholdMin === 'number' ? cascadeThresholdMin : [...cascadeThresholdMin].join(),
    scale && JSON.stringify(scale),
    nowMinute.getTime(),
    Leaves.classifyDay(day.timestamp).isToday,
    weatherForecasts,
    hass,
    eventsTappable,
    dayLabelIds[index],
    index === strip!.first && pillShown,
    first?.join(),
    JSON.stringify(lanes.map(({ key, failed }) => [key, failed !== undefined])),
    // What a failed lane says there changes as it is tried again.
    index === strip!.first && lanes.some(({ failed }) => failed && !failed.quiet) ? {} : null,
    named?.of !== undefined,
  ];

  const dayBody = (day: Types.EventsByDay, index: number) =>
    strip ? guard(bodySays(day, index), () => drawBody(day, index)) : drawBody(day, index);

  return html`
    <div
      class=${`grid-container${(scrolls || strip) && showAxisLabels ? ' axis-pinned' : ''}${acrossLanes ? ' lanes-across' : ''}${takesHours ? ' takes-hours' : ''}${low ? ' grid-low' : ''}${scrollsDay ? ' whole-day' : ''}${strip ? ' slides' : ''}${strip?.isRtl ? ' from-right' : ''}`}
      style=${styleMap({
        gridTemplateColumns: `${strip ? `${strip.axisPx}px` : axisWidth} ${dayTracks}`,
        ...(strip && {
          width: 'max-content',
          'margin-inline-start': stripStart(strip.startPx),
        }),
        columnGap: gap,
        '--calendar-card-grid-gap': gap,
        ...(resolvesGutter && { '--calendar-card-grid-gutter': gutter }),
        ...(showNowLine
          ? {
              '--calendar-card-grid-now-color': config.now_color,
              // Where color-mix() is unknown the stylesheet cannot mix the ink, so it draws a
              // color the card sets as written, and the shipped emerald, too pale to draw raw,
              // in the theme's text color instead (.grid-container in the stylesheet). A blank
              // YAML value arrives as null and counts as none.
              ...(typeof config.now_color === 'string' &&
              config.now_color.trim() !== '' &&
              config.now_color.trim().toLowerCase() !== Config.DEFAULT_CONFIG.now_color
                ? { '--calendar-card-grid-now-own': config.now_color }
                : {}),
            }
          : {}),
        // The time band's height is the one place a configured length becomes the scale.
        // It is handed to CSS as a calc() rather than multiplied here, so `4em` and
        // `calc(3vh + 2px)` survive intact. Under a fixed content height it is a track
        // function instead of a length, and the block above stretches the container so the
        // `1fr` has room to fill.
        '--calendar-card-grid-body-height': bodyHeight,
        ...(fitsHours && !scrollsDay ? { minHeight: '100%' } : {}),
        ...(!fixedHeight && pastHours > 0
          ? { marginBottom: `calc(-1 * ${hour} * ${pastHours})` }
          : {}),
        '--calendar-card-column-header-gap': headerGap,
        // The band's padding is sized from the two rules it has to clear, one per edge, so
        // the banners keep the same clear space under the upper rule as above the lower one
        // at whatever widths a user picks. Two properties rather than one because the two
        // rules are separate options now — a single `frame-width` was only ever right while
        // the lower rule was a fixed multiple of the upper. Written unconditionally, `0px`
        // included: with a rule off there is nothing to clear and the padding falls back to
        // the bare inset.
        '--calendar-card-grid-band-top-width': bandTopWidth,
        '--calendar-card-grid-band-bottom-width': bandBottomWidth,
        // The thickness of one hour rule, read in three places a long way apart: the
        // gradients in `.grid-rules` paint it, the closing rule at the band's end matches
        // it, and a block's top clearance has to clear it. Written from here rather than
        // declared in the stylesheet so those three cannot disagree and so the option is
        // reachable at all.
        '--calendar-card-grid-rule-width': hourLineWidth,
        ...ruleProperties(band, slotMinutes, hourLineColor),
        // Both tints are written only when they paint something, so the stylesheet's
        // transparent fallback is the off state rather than a placeholder. `transparent` and
        // `none` are how a user turns either off, and both are cheaper to drop here than to
        // paint.
        ...(ColorMix.paintsSomething(weekendTint)
          ? { '--calendar-card-grid-weekend': ColorMix.floorColor(weekendTint) }
          : {}),
        ...(ColorMix.paintsSomething(todayTint)
          ? { '--calendar-card-grid-today': ColorMix.floorColor(todayTint) }
          : {}),
      })}
    >
      ${renderDayTints(gridDays, hass, weekendTint, todayTint, bodyRows, firstDay, cuts ?? new Set())}
      <div class="grid-head" style=${boxStyle}>
        ${dayNote?.headed || low || dayDateAlone ? nothing : renderWeekNumbers(gridDays, config, strip)}
        ${repeat(
          withTodoPart(
            gridDays.map((day, index) => {
              const end = low ? mores.findIndex(({ column }) => column === index) : -1;
              const note =
                end < 0
                  ? dayNote?.note(day)
                  : repeat(
                      [counts[end]],
                      () => countKeys[end],
                      (count) => count,
                    );
              const add = dayNote?.add?.(day);
              const header = dayNote?.headed
                ? renderUndated(
                    day,
                    add ? [add, note ?? nothing] : (note ?? nothing),
                    dayLabelIds[index],
                    language,
                    index + slot,
                  )
                : renderDayHeader(
                    day,
                    config,
                    language,
                    index + slot,
                    low || dayDateAlone ? undefined : weatherForecasts,
                    hass,
                    dayLabelIds[index],
                    dayAdd,
                    note,
                  );
              return named
                ? renderNamedDay(header, day, index + slot, lanes, (lane, at) =>
                    // One day alone says which lanes it leaves free, unless it says it is empty itself.
                    named.head(
                      at,
                      shown === 1 &&
                        (dayNote?.note(day) ?? nothing) === nothing &&
                        !laneHolds(day, lane, lanes, config),
                      (apart ? bands[index] : bands[0]).todos?.laneMarks?.[at],
                    ),
                  )
                : header;
            }),
            low ? undefined : todoParts('head'),
          ),
          dayKeyOf,
          (part) => part,
        )}
      </div>
      <div
        class=${across && (banded || isSpent) ? 'grid-allday-row band-in-lanes' : 'grid-allday-row'}
        style=${boxStyle}
      >
        ${banded ? renderDayTints(gridDays, hass, weekendTint, todayTint, '3', firstDay, cuts ?? new Set()) : nothing}
        ${
          banded || isSpent
            ? html`
                <div
                  class=${isSpent ? 'grid-allday-band leaves' : 'grid-allday-band'}
                  style=${styleMap({
                    gridColumn: strip ? '1 / -1' : `1 / span ${gridDays.length + 1}`,
                    gridRow: '3',
                    gridTemplateColumns: boxTracks ?? 'subgrid',
                    gridTemplateRows:
                      across || bandRows === 0 ? 'auto' : `repeat(${bandRows}, auto)`,
                  })}
                  .calendarCardDaySlot=${
                    across
                      ? Activation.lanesInHead(across.map(({ key }) => key))
                      : Activation.COLUMNS_IN_HEAD
                  }
                >
                  ${
                    across
                      ? apart
                        ? repeat(drawnBands, dayKeyOf, ({ items }, index) => laneBand(items, index))
                        : laneBand(drawnBands[0].items)
                      : drawnBands[0].items
                  }
                </div>
              `
            : nothing
        }
        ${banded ? separators('3') : nothing} ${bandBoundaries}
      </div>
      ${axis} ${renderRules(gridDays.length, firstDay)}
      ${Grid.bandEndHasRule(band, slotMinutes) ? renderGridEndRule(hourLineColor) : nothing}
      ${
        nowLine
          ? html`<div
              class="grid-now-rail"
              aria-hidden="true"
              style=${styleMap({ '--calendar-card-grid-now-top': `${nowLine.pct}%` })}
            ></div>`
          : nothing
      }
      ${repeat(gridDays, dayKeyOf, dayBody)}
      ${
        strip
          ? repeat(
              withTodoPart(separators(bodyRows), todoParts('plane')),
              planeKeyOf,
              (part) => part,
            )
          : withTodoPart(separators(bodyRows), todoParts('plane'))
      }
    </div>
  `;
}

/**
 * A part of the grid's own, with a part of a card's to-dos after it: the same array where there is
 * none, so a card without them draws exactly what it did.
 *
 * @param parts - The grid's own
 * @param todo - The to-dos' part, or undefined
 * @returns What the binding draws
 */
function withTodoPart(parts: unknown[], todo: unknown): unknown[] {
  return todo === undefined ? parts : [...parts, todo];
}

/**
 * Build one week-number cell per day column, following column view.
 *
 * Grid's first column is the hour axis, so day week-number cells are offset by one
 * track. They sit above their own dates, not in the gutter, so a window crossing a week
 * boundary can label the upcoming week too.
 *
 * @param days - Days on screen
 * @param config - Card configuration
 * @param strip - As `renderGridGroupedEvents` takes it: the first day in view has its week's number
 * @returns One cell per day, or one `nothing` per day when no row is warranted
 */
function renderWeekNumbers(
  days: Types.EventsByDay[],
  config: Types.Config,
  strip?: GridStrip,
): Array<TemplateResult | typeof nothing> {
  const first = strip?.first ?? 0;
  const visible = days.map((day, index) => {
    const prevDay = index > 0 ? days[index - 1] : undefined;
    const isNewWeek = index === first || !prevDay || day.weekNumber !== prevDay.weekNumber;

    return isNewWeek && !(index === first && !config.show_current_week_number);
  });

  if (config.show_week_numbers === null || !visible.some(Boolean)) {
    return days.map(() => nothing);
  }

  return days.map((day, index) =>
    Leaves.renderDayWeekNumber(
      day.weekNumber,
      visible[index],
      index + FIRST_DAY + (strip?.from ?? 0),
    ),
  );
}

/**
 * Render the place of an opened day's header, whose date the card's heading names: empty, or the
 * card's word for a day that holds nothing. Its events are still described by their date to a screen
 * reader, which finds it here.
 *
 * @param day - The day
 * @param note - What stands there
 * @param dayLabelId - The day's id, given only while its events are tap targets
 * @param language - The card's language
 * @param columnIndex - Its column among the days, from 0
 * @returns The cell
 */
function renderUndated(
  day: Types.EventsByDay,
  note: unknown,
  dayLabelId: string | undefined,
  language: string,
  columnIndex: number,
) {
  return html`<div
    class="grid-day-header grid-day-undated"
    style=${styleMap({ gridColumn: String(columnIndex + FIRST_DAY), gridRow: '2' })}
    .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
  >
    ${
      dayLabelId
        ? html`<span class="day-label" id=${dayLabelId} hidden
            >${Leaves.dayName(new Date(day.timestamp), language)}</span
          >`
        : nothing
    }${note}
  </div>`;
}

/**
 * Render one day's header cell.
 *
 * Uses the same date leaf as column view, so the two layouts label a day identically
 * and a change to date formatting reaches both.
 *
 * 🚨 `null` for the leaf's own separator, and that is the point rather than an omission.
 * Column view draws `day_header_separator_*` inside each day's header, which `day_spacing`
 * cuts into one dash per column; grid spends the same option on the unbroken rule between
 * the date row and the all-day band, drawn by `renderGridBoundary`. Passing it here as well
 * would put two rules at one boundary — a broken one on top of a whole one — which is
 * exactly what a user switching the option on used to get.
 *
 * @param day - Day to label
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param columnIndex - Zero-based day track
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance, whose country decides which days are the weekend,
 *   or its language when no country is set
 * @param dayLabelId - The day's id, given only while the day's events are tap targets or the
 *   header is the day's add button
 * @param dayAdd - How to draw the header as the day's add button, or undefined for none
 * @param note - What an opened day that holds nothing says under its date, or the count beside it
 * @returns Rendered header
 */
function renderDayHeader(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  columnIndex: number,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  dayLabelId?: string,
  dayAdd?: Activation.DayAddButtons,
  note?: unknown,
): TemplateResult {
  const dayDate = new Date(day.timestamp);
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(day.timestamp);
  const weatherContent = Leaves.renderDateWeather(dayDate, config, weatherForecasts);

  return html`
    <div
      class=${classMap({
        'grid-day-header': true,
        today: isToday,
        tomorrow: isTomorrow,
        'future-day': !isToday,
        'past-day': isPast,
        weekend: FormatUtils.isWeekendDate(dayDate, hass),
      })}
      style=${styleMap({ gridColumn: String(columnIndex + FIRST_DAY), gridRow: '2' })}
      .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
    >
      ${Leaves.renderSharedDayHeader(
        dayDate,
        config,
        language,
        isToday,
        weatherContent,
        null,
        hass,
        dayLabelId,
        dayAdd && { ...dayAdd, timestamp: day.timestamp },
        note,
      )}
    </div>
  `;
}

/**
 * A day's header over the names of its lanes, each over its own slice of the hours (backlog item
 * 773). The names stand at the foot, so they share one line whatever each day's date draws.
 *
 * @param header - The day's date
 * @param day - The day
 * @param columnIndex - Its column, from 0
 * @param lanes - The lanes, in order
 * @param head - Draws a lane's name, by its place
 * @returns The header cell
 */
function renderNamedDay(
  header: TemplateResult,
  day: Types.EventsByDay,
  columnIndex: number,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
  head: (lane: LaneRender.LaneHead, index: number) => TemplateResult,
): TemplateResult {
  return html`<div
    class="grid-day-named"
    style=${styleMap({ gridColumn: String(columnIndex + FIRST_DAY), gridRow: '2' })}
  >
    ${header}
    <div
      class="grid-lane-heads"
      style=${styleMap({ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` })}
      .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
    >
      ${lanes.map(head)}
    </div>
  </div>`;
}

/** An event's presentation without what its lane's header shows, where one stands over it. */
const underHeader = (
  event: Types.CalendarEventData,
  presentation: Presentation.EventPresentation,
  header: LaneRender.LaneOfEvent | undefined,
): Presentation.EventPresentation =>
  header
    ? Presentation.withoutLaneLabel(
        presentation,
        header.label,
        event._matchedConfig?.label_type,
        header.avatarProfile,
        event._matchedConfig?._ownerId,
        event,
      )
    : presentation;

/** The lanes an event is in: of one several calendars hold, every calendar's (`_mergedFrom`). */
const lanesOf = (event: Types.CalendarEventData, config: Types.Config): string[] =>
  event._mergedFrom?.map((copy) =>
    Lanes.eventLaneKey({ _entityId: copy.entityId, _matchedConfig: copy.config }, config),
  ) ?? [Lanes.eventLaneKey(event, config)];

/** Whether a day holds anything in a lane, a to-do as much as an event. */
function laneHolds(
  day: Types.EventsByDay,
  lane: LaneRender.LaneHead,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
  config: Types.Config,
): boolean {
  return (
    day.events.some((event) => !event._isEmptyDay && lanesOf(event, config).includes(lane.key)) ||
    (todoLeavesOf([day])?.inLane(
      day.todos,
      lane.key,
      lanes.map(({ key }) => key),
    ) ??
      false)
  );
}

/** How Grid names its lanes under each date (`lane_headers`, backlog item 773). */
export interface NamedLanes {
  /**
   * What each lane's header shows, by place, which an event in the lane then leaves out; undefined
   * where the headers scroll out of view, and each event says whose it is itself.
   */
  readonly of?: ReadonlyArray<LaneRender.LaneOfEvent>;
  /**
   * A lane's name, by place.
   *
   * @param index - The lane's place
   * @param empty - Whether the day drawn holds nothing in it
   * @param overdue - Its lists' overdue count, on one day alone
   */
  head(index: number, empty: boolean, overdue?: unknown): TemplateResult;
}

/** What Grid draws of an opened day's date (backlog item 772). */
export interface DayNote {
  /** Whether the card's heading names the day, so its own date is left out. */
  readonly headed: boolean;
  /** What a day says there: what its own date would have, or that it holds nothing. */
  note(day: Types.EventsByDay): TemplateResult | typeof nothing;
  /** The button that adds on a day for the keyboard, where no other control does. */
  add?(day: Types.EventsByDay): TemplateResult | undefined;
}

/** One day's timed blocks as the column draws them, and the `+N` strips for what does not fit. */
interface DayBlocks {
  blocks: Array<{
    event: Types.CalendarEventData & Grid.LaneInput;
    horizontal: BlockHorizontal;
    span: Grid.BlockSpan;
    lane?: { key: string; name: string };
  }>;
  overflowBlocks: Array<{
    overflow: DayStrip;
    /** The to-dos it counts, by their keys. */
    keys: string[];
    horizontal: BlockHorizontal;
    /** The strip's share of the column. */
    widthPct: number;
    span: Grid.BlockSpan;
  }>;
  /** The timed to-dos it draws, each where it shares the width with the events. */
  marks: PlacedMark[];
  /** Those of no lane a laned day has no room for across its lanes, which stand in its band. */
  lifted: string[];
  /** What of its to-dos it was laid out by, as text; empty without any. */
  todosBy: string;
}

/** A `+N` strip: the events it stands for, and the titles of the to-dos it counts with them. */
interface DayStrip {
  startMin: number;
  endMin: number;
  hidden: Types.CalendarEventData[];
  todos: string[];
}

/** A timed to-do's place across its day. */
interface PlacedMark extends TodoGridMark {
  x0Pct: number;
  x1Pct: number;
  /** Whether it lies over part of an event. */
  raised: boolean;
  /** Its marker's place (`placeAtMinute`). */
  style: Record<string, string>;
}

/** One day's timed to-dos with the room each takes, in minutes. */
interface DayMarks {
  readonly marks: ReadonlyArray<TodoGridMark & { readonly lasts: number }>;
  /** The minutes an event's block takes at least, for its floor. */
  readonly floorMin: number;
  /** Minutes one pixel of the hours stands for. */
  readonly minutesPerPx: number;
  /** How wide the day is drawn, in pixels. */
  readonly dayPx: number;
}

/** What one day's layout shares the width among: an event, or a timed to-do. */
type DayItem = Overlaps.OverlapItem;

/** What each day was last laid out into, and by what (`layoutDayBlocks`). */
const laidOut = new WeakMap<
  Types.EventsByDay,
  {
    readonly config: Types.Config;
    readonly by: string;
    readonly blocks: DayBlocks;
    readonly shares: boolean;
  }
>();

/**
 * How an event's text keeps clear of the to-do's circle at its end: under it, across the event, with
 * the avatar or the first label left beside it, or beside it without either. In pixels from the event's
 * top: where the circle ends, and its middle.
 */
type TextClear = { readonly under: number; readonly middle: number } | 'bare';

/** An event or a to-do as a layout placed it. */
type LaidItem = DayItem &
  Grid.BlockSpan & {
    contentX1Pct: number;
    contentEndMin: number;
    raised: boolean;
    clear?: TextClear;
  };

/** What one group of a day is laid out into. */
interface DayLayout {
  placed: Array<LaidItem & { depth?: number }>;
  overflows: Array<Grid.CascadeOverflow<DayItem>>;
}

/** The text of something nothing lies over. */
const wholeText = ({ x1Pct, endMin }: Grid.BlockSpan) => ({
  contentX1Pct: x1Pct,
  contentEndMin: endMin,
});

/** What an event's text may not use of its width, and the least that shows a title. */
const TEXT_AROUND_PX = 12;
const TITLE_PX = 40;

/** The events among a day's items, as long as they last. */
const eventsOf = (items: DayItem[]): DayItem[] =>
  items.flatMap(({ event }) => (event ? [{ ...event, event }] : []));

/** The events a layout only counts. */
const countedEvents = ({ overflows }: DayLayout): Array<NonNullable<DayItem['event']>> =>
  overflows.flatMap(({ hidden }) => hidden.flatMap(({ event }) => event ?? []));

/** Whether two things are drawn at one time. */
const meets = (a: Grid.LaneInput, b: Grid.LaneInput): boolean =>
  a.startMin < b.endMin && b.startMin < a.endMin;

/** Items by what is drawn together: each meets another of its own, and none of the others. */
const togetherIn = (items: DayItem[]): DayItem[][] =>
  Grid.overlappingRuns(
    [...items].sort((a, b) => a.startMin - b.startMin),
    (item) => item,
  );

/**
 * The layout of items drawn together where a to-do would take the room an event's title needs: the
 * events stand as without the to-dos, which lie over them as circles at their end, and the events' text
 * keeps clear of those. It goes beside the circles where that leaves a title's room, else under them
 * where the event is tall enough, else beside them without what leads the title. A to-do that starts a
 * line or more into the one event it lies over covers no title: it keeps its own, and ends the text
 * above it.
 *
 * @param members - The items
 * @param share - Lays them out with each to-do taking a share of the width, so many side by side
 * @param read - Lays out events alone
 * @param todos - The day's to-dos and its scale
 * @param width - How wide they are drawn together, in pixels
 * @param band - The visible band
 * @param most - How many circles may stand side by side (`max_simultaneous_events`)
 * @returns The layout, or undefined where the shared one stands: no event is the worse for a to-do, or
 *   its to-dos are more than fit
 */
function circledLayout(
  members: DayItem[],
  share: (most: number) => DayLayout,
  read: (items: DayItem[]) => DayLayout,
  { minutesPerPx }: DayMarks,
  width: number,
  band: Grid.GridBand,
  most: number,
): DayLayout | undefined {
  const shared = share(most);
  const roomTo = (item: Grid.BlockSpan, endPct: number) =>
    ((endPct - item.x0Pct) / 100) * width - TEXT_AROUND_PX;
  const room = (item: LaidItem) => roomTo(item, item.contentX1Pct);
  const tight = new Map<DayItem['event'], number>();
  const note = (item: LaidItem, has: number) =>
    item.event && room(item) < TITLE_PX && tight.set(item.event, has);
  shared.placed.forEach((item) => note(item, room(item)));
  // What only a count is left of has no room at all, where its share would have been too narrow.
  const counted = new Set<DayItem['event']>(countedEvents(shared));
  if (counted.size) {
    const all = share(Number.MAX_SAFE_INTEGER).placed;
    all.filter(({ event }) => counted.has(event)).forEach((item) => note(item, -Infinity));
  }
  if (!tight.size) return undefined;
  const alone = read(eventsOf(members));
  if (!alone.placed.some((item) => room(item) > (tight.get(item.event) ?? Infinity) + 1)) {
    return undefined;
  }

  // An event as it is drawn, which its floor makes longer than it lasts.
  const spans = new Map(members.map((item) => [item.event, item]));
  const drawn = (item: LaidItem) => spans.get(item.event) ?? item;
  const pxInto = (item: Grid.LaneInput, minute: number) =>
    (minute - Math.max(item.startMin, band.startMin)) / minutesPerPx;
  const circles: LaidItem[] = [];
  const todos = members.filter(({ mark }) => mark);
  for (const group of togetherIn(todos)) {
    const { placed } = Grid.layoutLanes(group, Number.MAX_SAFE_INTEGER);
    const circle = (100 * Math.max(...group.map(({ mark }) => Overlaps.circlePx(mark!)))) / width;
    const under = alone.placed.filter((each) => group.some((item) => meets(drawn(each), item)));
    const strips = alone.overflows.filter((each) => group.some((item) => meets(each, item)));
    const end = Math.min(100, ...strips.map(({ x0Pct }) => x0Pct));
    const isClear = placed.every(({ mark }) =>
      under.every((each) => pxInto(each, mark!.minute) >= mark!.height),
    );
    const from = under.length === 1 ? under[0].x0Pct + Grid.CASCADE_INDENT_PCT : 0;
    const count = placed[0].laneCount;
    const own = isClear && under.length < 2 ? Math.max(circle, (end - from) / count) : circle;
    const start = end - own * count;
    if (count > most || start < -Number.EPSILON) return undefined;
    for (const item of placed) {
      const x0Pct = start + own * item.laneIndex;
      const span = { ...item, x0Pct, x1Pct: x0Pct + own };
      const raised = under.some((each) => meets(drawn(each), item));
      circles.push({ ...span, ...wholeText(span), raised });
    }
  }

  const events = alone.placed.map((item): LaidItem => {
    const on = circles
      .filter((each) => meets(drawn(item), each) && each.x0Pct < item.contentX1Pct)
      .map(({ mark, x0Pct }) => ({ x0Pct, minute: mark!.minute, height: mark!.height }))
      .sort((a, b) => a.minute - b.minute);
    // The first a line or more down ends the text; those before it stand beside its first lines.
    const at = on.findIndex(({ minute, height }) => pxInto(item, minute) >= height);
    const beside = at < 0 ? on : on.slice(0, at);
    const contentEndMin = at < 0 ? item.contentEndMin : Math.min(item.contentEndMin, on[at].minute);
    if (!beside.length) return { ...item, contentEndMin };
    const contentX1Pct = Math.min(...beside.map(({ x0Pct }) => x0Pct));
    const text = { ...item, contentEndMin };
    if (roomTo(item, contentX1Pct) >= TITLE_PX) return { ...text, contentX1Pct };
    const [{ minute, height }] = beside;
    const under = Math.max(...beside.map((each) => pxInto(item, each.minute) + each.height)) + 1;
    return pxInto(item, contentEndMin) - under >= height
      ? { ...text, clear: { under, middle: Math.max(0, pxInto(item, minute)) + height / 2 } }
      : { ...text, contentX1Pct, clear: 'bare' };
  });
  return { placed: [...events, ...circles], overflows: alone.overflows };
}

/**
 * One day's timed to-dos, each with the minutes its marker takes as drawn, and as pressed: its
 * target reaches a pixel past its box (`TODO_MARKER_REACH_PX`), which would take presses meant for
 * an event there. A marker on an hour rule starts below it, and what starts on no rule does not, so
 * each is given the rule's thickness too: what the layout puts under it then never touches it.
 *
 * @param marks - Every day's
 * @param column - The day's column
 * @returns The day's, or undefined for none
 */
function dayMarks(marks: TodoGridMarks, column: number): DayMarks | undefined {
  const day = marks.days[column];
  if (!day?.length) return undefined;
  // Less half a pixel, which no press notices: at the default height a half hour holds a marker to
  // the pixel, and a fraction more would halve the width of what starts on the next half hour.
  const minutes = (px: number) => (px + marks.rulePx - 0.5) * marks.minutesPerPx;
  return {
    marks: day.map((mark) => ({ ...mark, lasts: minutes(mark.height + TODO_MARKER_REACH_PX) })),
    floorMin: minutes(GRID_BLOCK_FLOOR_PX),
    minutesPerPx: marks.minutesPerPx,
    dayPx: marks.dayPx,
  };
}

/**
 * The stretch of the day something at least so tall takes as drawn: moved up where it would cross
 * the band's end, as the stylesheet holds a short block there.
 *
 * @param startMin - Its start
 * @param endMin - Its end
 * @param least - The minutes it takes at least
 * @param band - The visible band
 * @returns Its extent
 */
function drawnExtent(
  startMin: number,
  endMin: number,
  least: number,
  band: Grid.GridBand,
): Grid.LaneInput {
  const top = Math.max(band.startMin, Math.min(startMin, band.endMin - least));
  return { startMin: Math.min(startMin, top), endMin: Math.max(endMin, top + least) };
}

/**
 * A group's events and to-dos as its layout shares the width among them. An event drawn taller than
 * it lasts is laid out as tall as it is drawn where that meets a to-do, and as long as it lasts
 * elsewhere, so events alone are laid out as they are on a day without to-dos.
 *
 * @param events - The group's events
 * @param marks - The group's to-dos, and the events' floor
 * @param band - The visible band
 * @returns The items
 */
function dayItems(
  events: Array<Types.CalendarEventData & Grid.LaneInput>,
  { marks, floorMin }: DayMarks,
  band: Grid.GridBand,
): DayItem[] {
  const todos = marks.map((mark): DayItem => ({
    ...drawnExtent(mark.minute, mark.minute, mark.lasts, band),
    mark,
  }));
  return [
    ...events.map((event): DayItem => {
      const drawn = drawnExtent(event.startMin, event.endMin, floorMin, band);
      const meets = todos.some(
        (todo) => todo.startMin < drawn.endMin && drawn.startMin < todo.endMin,
      );
      const { startMin, endMin } = meets ? drawn : event;
      return { startMin, endMin, event };
    }),
    ...todos,
  ];
}

/**
 * Lay one day's timed events out into the blocks the column draws and the `+N` strips for the
 * ones that do not fit, its timed to-dos among them: each takes its share of the width, as an event
 * as tall as its marker would. Once per day as grouped, whoever asks: the column that draws them, and
 * what the card asks of them before and after (`gridDrawsMore`, `gridDrawsRing`), so a search pick is
 * judged against the blocks that are drawn rather than against the events a day holds.
 *
 * @param day - Day whose events to place
 * @param band - The visible band
 * @param config - Card configuration
 * @param maxLanes - Overlap cap
 * @param cascadeThresholdMin - Minutes below an earlier event a later one must start to be
 *   drawn over it, under the cascade: one for every event, or one per `text_scale`
 * @param overflowStripPct - Width the `+N` strip prefers, as a percentage of the column, or what
 *   overlapping events are laid out by
 * @param lanes - The lanes the day is divided among, in order, or none
 * @param todos - The day's timed to-dos, or undefined for none
 * @returns The blocks, the strips and the to-dos' places
 */
function layoutDayBlocks(
  day: Types.EventsByDay,
  band: Grid.GridBand,
  config: Types.Config,
  maxLanes: number,
  cascadeThresholdMin: number | CascadeThreshold.CascadeThresholds,
  overflowStripPct: number | Overlaps.OverlapMeasures,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
  todos?: DayMarks,
): DayBlocks {
  const measures = typeof overflowStripPct === 'number' ? null : overflowStripPct;
  const scale = measures?.scale ?? null;
  const headed = ViewConfig.resolveTimeGridOption(config, 'lane_headers') !== 'never';
  const todosBy = todos ? JSON.stringify(todos) : '';
  const by = [
    band.startMin,
    band.endMin,
    maxLanes,
    typeof overflowStripPct === 'number' ? overflowStripPct : '',
    scale && Object.values(scale).join(),
    typeof cascadeThresholdMin === 'number' ? cascadeThresholdMin : [...cascadeThresholdMin].join(),
    ...lanes.map(({ key, name, avatar, labels }) =>
      [key, name, avatar?.profile, ...labels.map(({ value }) => value)].join('\n'),
    ),
    todosBy,
  ].join('\n');
  const known = laidOut.get(day);
  if (known?.config === config && known.by === by) {
    if (measures && known.shares) measures.shares = true;
    return known.blocks;
  }
  const { timed } = sortDayEvents(day);
  // Lanes are shared out among events that overlap, so the set they are computed over
  // decides how wide each drawn block is. Handing `layoutLanes` the whole day let an event
  // outside the visible hours claim a lane it would never draw into: a card showing 18:00
  // onward gave a lone evening event half its column because a lunchtime meeting, nowhere
  // on screen, was still counted as overlapping it. Narrow to what the band can actually
  // show first, so width is decided by what the reader can see.
  const visible = timed.filter((event) => Grid.intersectsBand(event.startMin, event.endMin, band));
  const cascade = ViewConfig.resolveTimeGridOption(config, 'overlap_layout') === 'cascade';
  const laid: DayBlocks = { blocks: [], overflowBlocks: [], marks: [], lifted: [], todosBy };
  const marks: Array<Omit<PlacedMark, 'style'>> = [];
  const widths = (shared: number, header?: LaneRender.LaneHead) =>
    typeof overflowStripPct === 'number'
      ? { stripPct: overflowStripPct * shared, readable: undefined }
      : Overlaps.overlapWidths(scale, band, config, shared, header);

  // With lanes, each lane is laid out alone, as though it were the whole day, and then moved
  // into its slice (`Grid.intoLane`). So every lane keeps its place on every day whatever the
  // others hold, and an overlap layout only ever shares a slice among its own lane's events.
  // Without them the day is one group, laid out exactly as it always was.
  const groups =
    lanes.length > 0
      ? lanes.map((lane) =>
          visible.filter((event) => Lanes.eventLaneKey(event, config) === lane.key),
        )
      : [visible];
  const count = groups.length;
  let shares = false;

  /** Lays items out over one width, a lane's or the day's. */
  const share = (
    items: DayItem[],
    { stripPct, readable }: Partial<ReturnType<typeof widths>>,
    most = maxLanes,
    leftOut?: ReadonlySet<DayItem>,
  ): DayLayout => {
    if (!cascade) {
      const { placed, overflows } = Grid.layoutLanes(items, most, stripPct, readable, leftOut);
      return {
        placed: placed.map((item) => ({ ...item, ...wholeText(item), raised: false })),
        overflows,
      };
    }
    return Grid.layoutCascade(items, band, {
      thresholdMin: CascadeThreshold.thresholdForScale(cascadeThresholdMin, 1),
      hostThresholdMin: ({ event }) =>
        event &&
        CascadeThreshold.thresholdForScale(
          cascadeThresholdMin,
          TextScale.textScaleOf(event, config),
        ),
      onTop: (item) => item.mark !== undefined,
      indentPct: Grid.CASCADE_INDENT_PCT,
      maxDepth: Grid.CASCADE_MAX_DEPTH,
      maxLanes: most,
      stripPct,
      readable,
      leftOut,
    });
  };
  /**
   * The same with the to-dos giving way to the events: as many are counted as leave each event drawn
   * that would be without them.
   */
  const spared = (
    items: DayItem[],
    room: Partial<ReturnType<typeof widths>>,
    most = maxLanes,
  ): DayLayout => {
    const layout = share(items, room, most);
    if (!items.some(({ mark }) => mark) || !countedEvents(layout).length) return layout;
    const own = new Set(countedEvents(share(eventsOf(items), room)));
    const costs = (each: DayLayout) => countedEvents(each).some((event) => !own.has(event));
    if (!costs(layout)) return layout;
    const out = new Set(items.filter(({ mark }) => mark));
    const without = [...eventsOf(items), ...out];
    let best = share(without, room, maxLanes, out);
    // Even the count may take the room a title needs: then the events are drawn narrower than that.
    if (costs(best)) best = share(without, { stripPct: room.stripPct }, maxLanes, out);
    for (const item of [...out]) {
      out.delete(item);
      const next = share(items, room, most, out);
      if (costs(next)) out.add(item);
      else best = next;
    }
    return best;
  };
  /** The same where a large ring is wider than its share: only as many as have room for theirs. */
  const fitted = (items: DayItem[], room: ReturnType<typeof widths>): DayLayout => {
    const layout = spared(items, room);
    const circle = Math.max(
      ...items.map((item) => (item.mark && room.readable?.lanePct(item)) || 0),
    );
    const isCut = ({ mark, x0Pct, x1Pct }: LaidItem) =>
      mark && (x1Pct - x0Pct) / circle < Overlaps.ringPx(mark) / Overlaps.circlePx(mark);
    return circle > 0 && layout.placed.some(isCut)
      ? spared(items, { stripPct: room.stripPct }, Math.min(maxLanes, Math.floor(100 / circle)))
      : layout;
  };
  /** Takes over what a layout placed, its shares moved by `at`. */
  const take = (
    { placed, overflows }: DayLayout,
    at: (pct: number) => number,
    lane?: { key: string; name: string },
  ) => {
    shares ||= placed.some(({ x0Pct, contentX1Pct }) => contentX1Pct - x0Pct < 100);
    for (const item of placed) {
      const x0Pct = at(item.x0Pct);
      const x1Pct = at(item.x1Pct);
      if (item.mark) marks.push({ ...item.mark, x0Pct, x1Pct, raised: item.raised });
      if (!item.event) continue;
      const { startMin, endMin } = item.event;
      const span = { startMin, endMin, x0Pct, x1Pct };
      const horizontal = cascadeHorizontal(
        {
          ...item,
          ...span,
          contentX1Pct: at(item.contentX1Pct),
          contentEndMin: Math.min(item.contentEndMin, Math.max(endMin, band.startMin)),
        },
        band,
      );
      laid.blocks.push({
        event: item.event,
        horizontal: { ...horizontal, clear: item.clear },
        span,
        lane,
      });
    }
    for (const strip of overflows) {
      const left = strip.hidden.flatMap(({ mark }) => (mark ? [mark] : []));
      const { startMin, endMin } = strip;
      const x0Pct = at(strip.x0Pct);
      const x1Pct = at(strip.x1Pct);
      laid.overflowBlocks.push({
        overflow: {
          startMin,
          endMin,
          hidden: strip.hidden.flatMap(({ event }) => (event ? [event] : [])),
          todos: left.map((mark) => mark.title),
        },
        keys: left.map((mark) => mark.key),
        horizontal: spanHorizontal(x0Pct, x1Pct),
        widthPct: x1Pct - x0Pct,
        span: { startMin, endMin, x0Pct, x1Pct },
      });
    }
  };

  const drawn: Grid.LaneInput[] = [];
  groups.forEach((events, laneIndex) => {
    const own = todos?.marks.filter((mark) => lanes.length === 0 || mark.lane === laneIndex) ?? [];
    const members: DayItem[] =
      todos && own.length
        ? dayItems(events, { ...todos, marks: own }, band)
        : events.map((event) => ({ startMin: event.startMin, endMin: event.endMin, event }));
    drawn.push(...members);
    // Both are shares of the whole day, and the layouts share out one lane as though it were the day.
    const room = widths(count, headed ? lanes[laneIndex] : undefined);
    const read = (items: DayItem[]) => share(items, room);
    const at = (pct: number) => (count === 1 ? pct : Grid.intoLane(pct, laneIndex, count));
    const lane = lanes[laneIndex] && { key: lanes[laneIndex].key, name: lanes[laneIndex].name };
    for (const items of todos && own.length ? togetherIn(members) : [members]) {
      // A to-do gives way as a circle before anything is left out for want of a title's room.
      const plain = (most: number) => share(items, { stripPct: room.stripPct }, most);
      const circled =
        todos &&
        own.length > 0 &&
        circledLayout(items, plain, read, todos, todos.dayPx / count, band, maxLanes);
      take(circled || fitted(items, room), at, lane);
    }
  });

  // A to-do whose list has no lane lies across them all, where no lane holds anything then; else it
  // stands in the band, as an event without a lane does (backlog item 970).
  const everyone = lanes.length ? (todos?.marks.filter((mark) => mark.lane < 0) ?? []) : [];
  if (todos && everyone.length) {
    const held = drawn.map(({ startMin, endMin }) =>
      drawnExtent(startMin, endMin, todos.floorMin, band),
    );
    const free = dayItems([], { ...todos, marks: everyone }, band).filter(
      (item) => !held.some((other) => item.startMin < other.endMin && other.startMin < item.endMin),
    );
    const across = new Set(free.map(({ mark }) => mark));
    laid.lifted = everyone.filter((mark) => !across.has(mark)).map(({ key }) => key);
    take(fitted(free, widths(1)), (pct) => pct);
  }

  // Once every block is placed, since what ends at a to-do's minute decides its clearance.
  const slotMinutes = ViewConfig.resolveTimeGridOption(config, 'slot_minutes');
  for (const mark of marks) {
    const { minute, x0Pct, x1Pct } = mark;
    const style = placeAtMinute(minute, x0Pct, x1Pct, band, slotMinutes, drawnSpans(laid));
    if (style) laid.marks.push({ ...mark, style });
  }

  laidOut.set(day, { config, by, blocks: laid, shares });
  if (measures && shares) measures.shares = true;
  return laid;
}

/** The stretches of its day a layout's blocks and `+N` strips are drawn across. */
function drawnSpans({ blocks, overflowBlocks }: DayBlocks): Grid.BlockSpan[] {
  return [...blocks, ...overflowBlocks].map(({ span }) => span);
}

/**
 * Days' timed events and to-dos, each day's laid out together (`layoutDayBlocks`).
 *
 * @param gridDays - The days drawn
 * @param config - Card configuration, resolved for grid view
 * @param cascadeThresholdMin - As `renderGridGroupedEvents` takes it
 * @param overflowStripPct - As `renderGridGroupedEvents` takes it
 * @param lanes - The lanes each day is divided among, or none
 * @returns Each day's
 */
function layoutDays(
  gridDays: Types.EventsByDay[],
  config: Types.Config,
  cascadeThresholdMin: number | CascadeThreshold.CascadeThresholds,
  overflowStripPct: number | Overlaps.OverlapMeasures,
  lanes: ReadonlyArray<LaneRender.LaneHead>,
): DayBlocks[] {
  const { set, drawn } = ViewConfig.gridHours(config);
  const maxLanes = ViewConfig.resolveTimeGridOption(config, 'max_simultaneous_events');
  // One due outside the set hours is counted in the band, wherever the hours are scrolled to.
  const marks = todoLeavesOf(gridDays)?.gridMarks(
    gridDays.map((day) => day.todos),
    { startMin: set.startMin, endMin: set.endMin, lanes: lanes.map((lane) => lane.key) },
  );
  return gridDays.map((day, column) =>
    layoutDayBlocks(
      day,
      drawn,
      config,
      maxLanes,
      cascadeThresholdMin,
      overflowStripPct,
      lanes,
      marks && dayMarks(marks, column),
    ),
  );
}

/**
 * The ground a to-do over an event is drawn on, as a raised block's (`renderBackdrop`): in the
 * day's plane, over its blocks and under the to-dos' own layer.
 *
 * @param mark - The to-do as placed
 * @param band - The visible band
 * @returns The ground, or nothing
 */
function renderMarkGround(mark: PlacedMark, band: Grid.GridBand): TemplateResult | typeof nothing {
  const placement = mark.raised && Grid.computeEventPlacement(mark.minute, mark.minute, band);
  if (!placement) return nothing;
  return renderBackdrop(placement, {
    ...mark.style,
    '--calendar-card-grid-block-height': '0%',
    '--calendar-card-grid-block-floor': `${mark.height}px`,
  });
}

/**
 * Render one day's column of the time body.
 *
 * @param day - Day whose events to place
 * @param band - The visible band
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param columnIndex - Zero-based day track
 * @param laid - The day's blocks, its `+N` strips and its to-dos' places
 * @param scale - The scale its overlaps are drawn at, null until it was measured
 * @param showNowLine - Whether the now line is enabled
 * @param now - Instant to draw the now line at
 * @param weatherForecasts - Weather forecasts for event badges
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each timed block is a tap target of its own
 * @param dayLabelId - The id of the day's header, which describes each tappable block
 * @param lanes - The lanes the day is divided among, in order, or none
 * @param lastDay - Whether the column is the grid's last, which has no day rule after it
 * @param fromPill - Whether the now pill ends at the column's leading rule, so today's line starts
 *   at the pill and draws no dot
 * @param openDay - Opens the day's panel from the "+N" of an overlap
 * @param ofLane - Whose lane each is, for its events' names
 * @param first - As `renderGridGroupedEvents` takes it
 * @param isFirst - Whether it is the first in view, where a lane that failed says so
 * @returns Rendered column
 */
function renderDayBody(
  day: Types.EventsByDay,
  band: Grid.GridBand,
  config: Types.Config,
  language: string,
  columnIndex: number,
  laid: DayBlocks,
  scale: Overlaps.OverlapMeasures['scale'],
  showNowLine: boolean,
  now: Date,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  lanes: ReadonlyArray<LaneRender.LaneHead> = [],
  lastDay = false,
  fromPill = false,
  openDay?: (date: Date, button: HTMLElement) => void,
  ofLane?: ReadonlyArray<LaneRender.LaneOfEvent>,
  first?: readonly [number, number],
  isFirst = true,
): TemplateResult {
  const dayDate = new Date(day.timestamp);
  const { isToday, isPast } = Leaves.classifyDay(day.timestamp);
  const { blocks, overflowBlocks, marks } = laid;

  // Over every block the column draws, `+N` strips included, because a strip touching a
  // block in time sits against it exactly as another event would.
  const edges = Grid.resolveBlockEdges(
    drawnSpans(laid),
    band,
    ViewConfig.resolveTimeGridOption(config, 'slot_minutes'),
  );

  // Only today's column carries the line, and only when the current time is inside the
  // band. A line drawn across every column would say nothing; one clamped to an edge
  // would say something false.
  //
  // Placed to the minute, not the millisecond. The line moves under a pixel a minute, and on
  // a busy Home Assistant every state change re-renders the card, several times a second, so
  // an unrounded position rewrote the line's and the dot's style on every one of those
  // renders: about 150 times a minute each, measured live. Rounded, the value only changes
  // when the minute does, and Lit leaves an unchanged style alone.
  const nowMinute = new Date(now);
  Zone.setSeconds(nowMinute, 0, 0);
  const nowPct = showNowLine && isToday ? Grid.computeNowLinePct(nowMinute, band) : null;
  const nowMin = nowPct === null ? null : Grid.minutesFromMidnight(nowMinute);
  const nowTop = styleMap({ top: `${nowPct}%` });
  // The last day has no day rule after it, so its line ends at its own edge with no cap.
  const lineStyle = lastDay
    ? styleMap({ top: `${nowPct}%`, '--calendar-card-grid-now-end': '0px' })
    : nowTop;

  // A lane whose calendar failed is shaded, under the to-dos a list put there, so the day never reads
  // as free, and says so once, on the first day (backlog item 773).
  const laneBox = (index: number) =>
    styleMap({ '--lane': String(index), '--lanes': String(lanes.length) });
  const untold = lanes.flatMap(({ failed }, index) =>
    failed
      ? [html`<div class="grid-lane-untold" data-lane=${index} style=${laneBox(index)}></div>`]
      : [],
  );
  const says = lanes.flatMap(({ failed, name }, index) =>
    failed && !failed.quiet && isFirst
      ? [
          html`<div class="grid-lane-says" data-lane=${index} style=${laneBox(index)}>
            <div>
              ${ofLane ? nothing : html`<span class="lane-name" aria-hidden="true">${name}</span>`}
              ${failed.note(true)}
            </div>
          </div>`,
        ]
      : [],
  );
  const line =
    nowPct === null
      ? nothing
      : html`<div
          class=${fromPill ? 'grid-now-line grid-now-line-from-pill' : 'grid-now-line'}
          aria-hidden="true"
          style=${lineStyle}
        ></div>`;
  const dot =
    nowPct === null || fromPill
      ? nothing
      : html`<div class="grid-now-dot" aria-hidden="true" style=${nowTop}></div>`;

  // What lies past the hours in view is counted at either end, in one day by its lanes. Where the set
  // hours alone are drawn, only a day they leave something out of has the counts.
  const { set } = ViewConfig.gridHours(config);
  const isWhole = config._gridWholeDay === true;
  const { timed } = sortDayEvents(day);
  const counted = (events: typeof timed) =>
    isWhole || events.some(({ startMin, endMin }) => !Grid.intersectsBand(startMin, endMin, set));
  const pastOf = (events: typeof timed, lane?: { index: number; of: number }) =>
    counted(events)
      ? [
          renderPast(
            {
              spans: events.map(({ startMin, endMin }) => ({ startMin, endMin })),
              band: isWhole ? null : set,
              language,
              day: `${lane ? `${lanes[lane.index].name}, ` : ''}${Leaves.dayName(dayDate, language)}`,
              open: openDay && ((button) => openDay(Dates.startOfDay(dayDate), button)),
            },
            lane,
          ),
        ]
      : [];
  const pasts =
    ofLane && lanes.length > 0
      ? lanes.flatMap(({ key }, index) =>
          pastOf(
            timed.filter((event) => Lanes.eventLaneKey(event, config) === key),
            { index, of: lanes.length },
          ),
        )
      : pastOf(timed);

  const last = says.length > 0 ? html`${says}${dot}` : dot;

  // The line and the dot are drawn over the blocks by a z-index. The line goes before the plane, so
  // an event a drag moves, on the same rung, is drawn over it. See `.grid-now-line` in the
  // stylesheet.
  return html`
    <div
      class=${classMap({
        'grid-day-body': true,
        today: isToday,
        'past-day': isPast,
        weekend: FormatUtils.isWeekendDate(dayDate, hass),
      })}
      style=${styleMap({ gridColumn: String(columnIndex + FIRST_DAY), gridRow: '4' })}
      .calendarCardDaySlot=${Activation.timeSlot(
        day.timestamp,
        band.startMin,
        band.endMin,
        lanes.length > 0 ? lanes.map((lane) => lane.key) : undefined,
      )}
    >
      ${untold.length > 0 ? html`${untold}${line}` : line}
      <div class="grid-day-plane">
        ${repeat(
          blocks,
          ({ event }, index) => `${event._entityId}-${event.summary}-${index}`,
          ({ event, horizontal, lane }, index) => {
            const waits = first && (event.startMin >= first[1] || event.endMin <= first[0]);
            const placement = waits
              ? null
              : Grid.computeEventPlacement(event.startMin, event.endMin, band);

            return placement
              ? renderTimedEvent(
                  event,
                  placement,
                  edges[index],
                  horizontal,
                  config,
                  language,
                  weatherForecasts,
                  hass,
                  eventsTappable,
                  dayLabelId,
                  nowMin,
                  lane,
                  lane && ofLane?.[lanes.findIndex(({ key }) => key === lane.key)],
                )
              : nothing;
          },
        )}
        ${withTodoPart(
          overflowBlocks.map(({ overflow, horizontal, widthPct }, index) => {
            const placement = Grid.computeEventPlacement(overflow.startMin, overflow.endMin, band);
            const events = overflow.hidden.length;
            const todos = overflow.todos.length;
            const count = events + todos;
            const leaves = day.todos === undefined ? undefined : todoLeavesOf([day]);

            return placement
              ? renderOverflow(
                  overflow,
                  placement,
                  edges[blocks.length + index],
                  horizontal,
                  TextDirection.languageMark(language, hass),
                  openDay && {
                    name: `${Localize.getTranslations(language).moreEvents.replace('{count}', () =>
                      String(count),
                    )}${todos ? (leaves?.more(day.todos, events, todos) ?? '') : ''}, ${Leaves.dayName(dayDate, language)}`,
                    day: leaves && FormatUtils.getLocalDateKey(dayDate),
                    open: (button) => openDay(Dates.startOfDay(dayDate), button),
                  },
                  Overlaps.countScale(scale, widthPct, count),
                )
              : nothing;
          }),
          marks.length ? marks.map((mark) => renderMarkGround(mark, band)) : undefined,
        )}
      </div>
      ${pasts.length > 0 ? html`${last}${pasts}` : last}
    </div>
  `;
}
