/**
 * The Planner: twelve rows, a month each, on 31 columns of dates, which stay at the top while the
 * months scroll. Everything in it comes from numbers: the months (`months.ts`), what a weekday says
 * (`weekdays.ts`), how tall a month is (`heights.ts`) and where its events stand (`place.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import type { DaysPressed } from './grid-focus';
import {
  type DayHolds,
  type GridPress,
  type GridWords,
  dayName,
  eachOnce,
  isNameButton,
  markPress,
  monthName,
  renderMonthName,
  renderUnnamed,
} from './grid-parts';
import type { PlannerHeights } from './heights';
import { type YearMonth, firstOf, monthNumber } from './months';
import type {
  PlaceSizes,
  PlacedBar,
  PlacedIcons,
  PlacedMark,
  PlacedMonth,
  PlacedPill,
} from './place';
import type { MonthPlan, YearRun } from './plan';
import type { Sideways } from './sideways';
import { type Box, markTargets } from './targets';
import { COVERED, daySlot, eventTapTarget } from '../rendering/activation';
import { drawAvatar } from '../rendering/avatar';
import type { fadeEdges } from '../rendering/edge-fade';
import { stopCardGesture } from '../rendering/toolbar';
import type { AvatarData } from '../todos/avatar';
import { monthChoiceLabel, monthHeadingYear } from '../utils/paging';
import type { WeekdayForm } from '../utils/weekday-forms';
import * as Zone from '../utils/zone';

/** The dates over the months, whatever a month has of them. */
const DATES = Array.from({ length: 31 }, (_, at) => at + 1);

/** The line over each month, which is none of the room its events have. */
const MONTH_LINE = 1;

/** The dots of a pill, one for each calendar it hides something of. */
const DOTS = 4;

/** What a year of a Planner is drawn from. */
export interface PlannerDraw extends GridWords {
  readonly plan: ReadonlyArray<MonthPlan>;
  readonly placed: ReadonlyArray<PlacedMonth>;
  readonly heights: PlannerHeights;
  /** The sizes its events were placed with (`placeMonth`). */
  readonly sizes: PlaceSizes;
  /** Whether the days scroll sideways, for want of room for 31 of them. */
  readonly isSideways: boolean;
  readonly weekdays: WeekdayForm;
  /** The first day of the week, 0 for Sunday. */
  readonly firstDay: number;
  /** Which weekdays make a weekend, 0 for Sunday. */
  readonly weekend: ReadonlyArray<number>;
  readonly today: Date;
  /** What each day's list holds, month by month; undefined until it is counted. */
  readonly holds?: ReadonlyArray<ReadonlyArray<DayHolds>>;
  /** The day Tab goes to, by its first moment. */
  readonly stop: number;
  /** Whether a press on an event does anything. */
  readonly tappable: boolean;
  /** What a key and a press on the grid's own parts run. */
  readonly press: GridPress;
}

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

const faces = (data: ReadonlyArray<AvatarData>, count: number) =>
  html`<span class="year-faces">${data.slice(0, count).map((each) => drawAvatar(each))}</span>`;

/** What a Planner's lines and faces are sized by, for its stylesheet. */
export const plannerLines = ({ size, dates }: PlannerHeights, { face, barFace }: PlaceSizes) => ({
  '--year-dates': px(dates),
  '--year-weekday': px(size.weekday),
  '--year-icons': px(size.icons),
  '--year-marks': px(size.marks),
  '--year-bar': px(size.bar),
  '--year-title': px(size.text),
  '--year-face': px(face),
  '--year-bar-face': px(barFace),
});

/**
 * Draws the dates over the months.
 *
 * @param today - Today's date, or null where its month isn't among them
 * @param row - Which row of a longer grid it is
 * @param fades - What fades their edges where they scroll sideways
 * @returns The row
 */
export const renderDates = (
  today: number | null,
  row?: number,
  fades?: ReturnType<typeof fadeEdges>,
): TemplateResult => {
  const dates = DATES.map(
    (day) =>
      html`<span class=${day === today ? 'year-date today' : 'year-date'} role="columnheader"
        ><b>${day}</b></span
      >`,
  );
  return html`<div class="year-dates" role="row" aria-rowindex=${row ?? nothing}>
    <span role="columnheader"></span>
    ${
      fades
        ? html`<div class="year-strip" role="presentation" ${fades}>
            <div class="year-strip-days" role="presentation">${dates}</div>
          </div>`
        : // In a template of its own: Lit lets no directive go where an array takes its place.
          html`${dates}`
    }
  </div>`;
};

/** What a year says over its days. */
export const renderSays = (says: unknown) =>
  says === undefined
    ? nothing
    : html`<div class="year-says"><span role="status">${says}</span></div>`;

/** What a month is drawn with besides its year. */
interface MonthOwn {
  /** Which row of a longer grid it is. */
  readonly row?: number;
  /** What stands under its name: its year, or nothing. */
  readonly under: string | undefined;
}

/** How many months from today's a month is, less than 0 for one before it. */
const monthsFrom = (today: Date, month: YearMonth): number =>
  monthNumber(month) - monthNumber({ year: Zone.year(today), month: Zone.month(today) });

/** The element that holds a month's days where they scroll sideways, for the row its name is in. */
const daysId = ({ month }: MonthPlan) => `year-days-${monthNumber(month)}`;

/**
 * Draws a month: its row, but its days alone where they scroll sideways, beside {@link renderMonthHead}.
 *
 * @param draw - The year it is in
 * @param at - Which of its months
 * @param own - What it has of its own
 * @returns The row
 */
export function renderMonthRow(draw: PlannerDraw, at: number, own: MonthOwn): TemplateResult {
  const { month } = draw.plan[at];
  const { today, isSideways } = draw;
  const from = monthsFrom(today, month);
  // The days that are over: all of an earlier month, and none of a later one.
  const over = from < 0 ? month.days : from === 0 ? Zone.date(today) - 1 : 0;
  return html`<div
    class=${from === 0 ? 'year-month current' : 'year-month'}
    role=${isSideways ? 'presentation' : 'row'}
    id=${isSideways ? daysId(draw.plan[at]) : nothing}
    aria-rowindex=${isSideways ? nothing : (own.row ?? nothing)}
    style=${styleMap({ height: `${draw.heights.months[at]}px` })}
  >
    ${isSideways ? nothing : renderName(draw, at, own)}
    ${renderDays(draw, at, from === 0 ? Zone.date(today) : null, over)}${renderItems(draw, at, over)}
  </div>`;
}

/**
 * Draws the start of a month's row where its days scroll sideways: its name, which stays, in a row that
 * takes the days from where they are drawn.
 *
 * @param draw - The year it is in
 * @param at - Which of its months
 * @param own - What it has of its own
 * @returns The row
 */
export const renderMonthHead = (draw: PlannerDraw, at: number, own: MonthOwn): TemplateResult =>
  html`<div
    class=${monthsFrom(draw.today, draw.plan[at].month) === 0 ? 'year-head current' : 'year-head'}
    role="row"
    aria-rowindex=${own.row ?? nothing}
    aria-owns=${daysId(draw.plan[at])}
    style=${styleMap({ height: `${draw.heights.months[at]}px` })}
  >
    ${renderName(draw, at, own)}
  </div>`;

/**
 * Sets the months' names beside their days, which scroll sideways by themselves.
 *
 * @param heads - The names, each in its row
 * @param months - The days, month by month
 * @param sideways - What scrolls them
 * @returns Both
 */
export const renderBeside = (heads: unknown, months: unknown, sideways: Sideways): TemplateResult =>
  html`<div class="year-beside" role="presentation">
    <div class="year-heads" role="presentation">${heads}</div>
    <div class="year-across" role="presentation" @scroll=${sideways.scrolled} ${sideways.fades()}>
      ${months}
    </div>
  </div>`;

/** A month's name, with what stands under it. */
function renderName(draw: PlannerDraw, at: number, { under }: MonthOwn) {
  const { month } = draw.plan[at];
  const first = Zone.at(month.year, month.month, 1);
  const name = monthName(month, monthChoiceLabel(first, draw.language), draw.placed[at]);
  const isCurrent = monthsFrom(draw.today, month) === 0;
  // Said once, by what a reader stops at.
  const isSaid = isCurrent && !isNameButton(draw, name);
  return html`<div class="year-name" role="rowheader" aria-current=${isSaid ? 'date' : nothing}>
    ${renderMonthName(draw, name, isCurrent)}${
      under === undefined
        ? renderUnnamed(draw, name)
        : html`<span aria-hidden=${isNameButton(draw, name) ? 'true' : nothing}
            >${under}${renderUnnamed(draw, name)}</span
          >`
    }
  </div>`;
}

/** What a year alone is drawn from. */
export interface YearDraw extends PlannerDraw {
  /** What the year is called. */
  readonly name: string;
  /** Whether events are still on their way. */
  readonly busy: boolean;
  /** What the year says over its days, where it holds nothing. */
  readonly says?: unknown;
  /** What scrolls its days, where they scroll sideways ({@link PlannerDraw.isSideways}). */
  readonly sideways: Sideways;
}

/**
 * Draws a year alone.
 *
 * @param draw - What from
 * @returns The Planner
 */
export function renderPlanner(draw: YearDraw): TemplateResult {
  const { plan, language, today, isSideways, sideways } = draw;
  const now = monthNumber({ year: Zone.year(today), month: Zone.month(today) });
  const hasToday = plan.some(({ month }) => monthNumber(month) === now);
  const each = (render: typeof renderMonthRow) =>
    repeat(
      plan,
      ({ month }) => monthNumber(month),
      ({ month }, at) =>
        render(draw, at, {
          under:
            at === 0 || month.month === 0 ? monthHeadingYear(firstOf(month), language) : undefined,
        }),
    );
  const months = each(renderMonthRow);
  return html`<div
    class=${isSideways ? 'year-planner sideways' : 'year-planner'}
    role="grid"
    aria-label=${draw.name}
    aria-busy=${draw.busy ? 'true' : 'false'}
    style=${styleMap(plannerLines(draw.heights, draw.sizes))}
    @keydown=${draw.press.key}
    @focusin=${draw.press.focus}
  >
    ${renderDates(
      hasToday ? Zone.date(today) : null,
      undefined,
      isSideways ? sideways.fades() : undefined,
    )}${renderSays(draw.says)}${
      isSideways ? renderBeside(each(renderMonthHead), months, sideways) : html`${months}`
    }
  </div>`;
}

function renderDays(draw: PlannerDraw, at: number, today: number | null, over: number) {
  const {
    weekdays,
    sizes: { icons: iconsAt },
  } = draw;
  const { month } = draw.plan[at];
  const icons = new Map(draw.placed[at].icons.map((each) => [each.day, each]));
  return DATES.slice(0, month.days).map((day) => {
    const weekday = (month.startsOn + day - 1) % 7;
    const classes = [
      'year-day',
      draw.weekend.includes(weekday) && 'weekend',
      day === today && 'today',
    ];
    const first = weekdays.marksFirst && weekday === draw.firstDay;
    const name = html`<span class=${first ? 'year-weekday first' : 'year-weekday'}
      >${weekdays.names[weekday]}</span
    >`;
    const own = icons.get(day);
    const drawn =
      own && own.x === undefined
        ? renderIcons(draw, own, day <= over || draw.looks.areOver(own.events))
        : nothing;
    const midnight = Zone.at(month.year, month.month, day).getTime();
    return html`<div
      class=${classes.filter(Boolean).join(' ') + washed(draw.plan[at], day)}
      role="gridcell"
      tabindex=${midnight === draw.stop ? '0' : '-1'}
      .calendarCardDaySlot=${daySlot(midnight)}
      .calendarCardMonthCell=${midnight}
      aria-current=${day === today ? 'date' : nothing}
      aria-label=${dayName(draw, draw.plan[at], draw.holds?.[at], day)}
    >
      <div
        class="year-day-head"
        style=${own?.gap === undefined ? nothing : `--year-beside:${own.gap.toFixed(1)}px`}
      >
        ${iconsAt === 'line' && drawn !== nothing ? nothing : name}${iconsAt === 'below' ? nothing : drawn}
      </div>
      ${iconsAt === 'below' ? drawn : nothing}
    </div>`;
  });
}

/** What repeats on a day, its icons side by side. */
function renderIcons({ looks }: PlannerDraw, icons: PlacedIcons, over: boolean) {
  const lap = icons.size - icons.step;
  return html`<span
    class=${over ? 'year-icons over' : 'year-icons'}
    style=${styleMap({
      '--ccp-avatar-size': px(icons.size),
      '--year-lap': lap > 0 ? px(-lap) : undefined,
      'inset-inline-start': icons.x === undefined ? undefined : px(icons.x),
    })}
    >${icons.events.map((event) => drawAvatar(looks.of(event).icon))}</span
  >`;
}

/** Everything that stands across days: trips and their titles, marks and names. */
function renderItems(draw: PlannerDraw, at: number, over: number) {
  const { size, months } = draw.heights;
  const { bars, pills, marks, names, icons, tints } = draw.placed[at];
  const { looks } = draw;
  const rows = Math.max(
    1,
    ...bars.map(({ row }) => row + 1),
    ...tints.map(({ name }) => (name?.row ?? 0) + 1),
    pills.length > 0 ? draw.heights.rows : 1,
  );
  // The rows stand at the month's foot, with what a stretched month has left above them.
  const spare = months[at] - size.month - (rows - 1) * size.bars;
  const foot = Math.max(size.foot, Math.min(2, Math.max(0, spare)) + (size.bars - size.bar) / 2);
  const above = (row: number) => foot + (rows - 1 - row) * size.bars;
  // Written as `inset-block-end` beside `inset-inline-start`, never `bottom`: CSSOM moves a declaration
  // to the end of its style when that holds another of its group with a different mapping, so a
  // physical one beside a logical one reads in another order once Lit updates it, and the Year
  // aperture could not tell a bar updated so from the same bar drawn afresh (`sameStyle`).
  const bottom = (row: number) => px(above(row));
  const start = (x: number) => ({ 'inset-inline-start': px(x) });
  // A press on a mark reaches past it, up to what stands beside it and in the rows under it.
  const line = { y: size.weekday + size.icons, height: size.marks };
  const named = tints.flatMap(({ name }) => (name ? [{ ...name, width: name.takes }] : []));
  const inRow = (row: number) => ({
    y: months[at] - MONTH_LINE - above(row) - size.bar,
    height: size.bar,
  });
  const targets = markTargets(
    marks.map(({ x, width }) => ({ x, width, ...line })),
    named.filter(({ row }) => row === undefined).map(({ x, width }) => ({ x, width, ...line })),
    [
      ...bars.map(({ x, width, row }) => ({ x, width, ...inRow(row) })),
      ...pills.map(({ x, width }) => ({ x, width, ...inRow(rows - 1) })),
      ...named.flatMap(({ x, width, row }) =>
        row === undefined ? [] : [{ x, width, ...inRow(row) }],
      ),
    ],
    draw.sizes.day * DATES.length,
    months[at] - MONTH_LINE,
  );
  return html`<div class="year-items" aria-hidden="true">
    ${tints.map((each) => renderTint(draw, each, tints, over, bottom))}${bars.map((bar) => renderBar(draw, bar, bar.run.to <= over || looks.areOver([bar.run.event]), bottom(bar.row)))}${pills.map(
      (pill) =>
        renderPill(draw, at, pill, pill.to <= over || looks.areOver(pill.events), bottom(rows - 1)),
    )}${marks.map((mark, each) =>
      renderMark(draw, at, mark, mark.day <= over || looks.areOver(mark.events), {
        ...line,
        target: targets[each],
      }),
    )}${icons.map((each) =>
      each.x === undefined
        ? nothing
        : renderIcons(draw, each, each.day <= over || looks.areOver(each.events)),
    )}${names.map(
      ({ text, x, day, event }) =>
        html`<span
          class=${`year-repeat${washed(draw.plan[at], day)}${day <= over || looks.areOver([event]) ? ' over' : ''}`}
          .calendarCardDaySlot=${daySlot(midnightOf(draw, at, day))}
          style=${styleMap(start(x))}
          >${text}</span
        >`,
    )}
  </div>`;
}

/** How a day under one wash, or more of them, is told apart: what is gray elsewhere is darker on it. */
const washed = ({ tints }: MonthPlan, day: number): string => {
  const count = tints.filter(({ from, to }) => from <= day && day <= to).length;
  return ['', ' washed', ' washed twice'][Math.min(2, count)];
};

/** The most lines at a day's foot, and how strong each wash on a day is: the more of them, the less. */
const LINES = 2;
const WASHES = [13, 9, 6];

/** How much of its wash is left to a range that is over. */
const PAST_WASH = 0.5;

/** The days a thing drawn over a month's days is on, for focus: its title may run on past them. */
const onDays = ({ from, to }: YearRun): DaysPressed => [from, to];

/**
 * Days a calendar shades: a wash behind them, a line at their foot, which forced colors keep, and their
 * name. The wash is the days' own ground, so a press on it is a press on the day.
 */
function renderTint(
  { looks, tappable, heights: { size }, sizes }: PlannerDraw,
  { tint, name }: PlacedMonth['tints'][number],
  all: PlacedMonth['tints'],
  over: number,
  bottom: (row: number) => string,
) {
  const look = looks.of(tint.event);
  const color = { '--year-color': look.color };
  const line = size.foot / (all.some((each) => each.tint.shared) ? LINES : 1);
  const tap = eventTapTarget(tint.event, look.color, tappable);
  const past = tint.to <= over || looks.areOver([tint.event]);
  const more = `${tint.shared ? ' shared' : ''}${past ? ' over' : ''}`;
  // A cut between two stretches is no end of the range, so it leaves no gap.
  const start = (day: number) => (day - 1) * sizes.day + (day > tint.from || tint.before ? 0 : 1);
  const end = (day: number) => day * sizes.day - (day < tint.to || tint.after ? 0 : 1);
  return html`${tint.stretches
    .filter(({ place }) => place < WASHES.length)
    .map(
      ({ from, to, place, count }) =>
        html`<i
          class=${`year-wash${more}`}
          style=${styleMap({
            ...color,
            '--year-wash': `${WASHES[Math.min(count, WASHES.length) - 1] * (past ? PAST_WASH : 1)}%`,
            'inset-inline-start': px(start(from)),
            width: px(end(to) - start(from)),
            ...(place < LINES && { '--year-line': px(line) }),
            'inset-block-end': px(Math.min(place, LINES - 1) * line),
          })}
        ></i>`,
    )}${
    name
      ? html`<span
          class=${`year-wash-name${name.row === undefined ? ' beside' : ''}${more}`}
          .calendarCardEventTap=${tap}
          .calendarCardSource=${tint.event._entityId}
          .calendarCardDaySlot=${COVERED}
          .calendarCardYearDays=${onDays(tint)}
          style=${styleMap({
            ...color,
            'inset-inline-start': px(name.x),
            ...(name.row !== undefined && { 'inset-block-end': bottom(name.row) }),
          })}
          >${faces(look.faces, name.faces)}<span
            class="year-title"
            dir="auto"
            style=${styleMap({ 'max-width': px(name.width) })}
            >${name.text}</span
          ></span
        >`
      : nothing
  }`;
}

/**
 * How many days a bar runs on past its title for that to go along in it. A browser lays out each title
 * that does on its own in every frame of a scroll, and most bars end soon after theirs.
 */
const RUNS_ON = 3;

/** A day's first moment, which it is known by. */
const midnightOf = ({ plan }: PlannerDraw, at: number, day: number): number =>
  Zone.at(plan[at].month.year, plan[at].month.month, day).getTime();

/** What a trip's bar declares inline, every inset logical (see `bottom` in `renderItems`). */
export const barStyle = (color: string, bottom: string, x: number, width: number, pad: number) => ({
  '--year-color': color,
  'inset-block-end': bottom,
  'inset-inline-start': px(x),
  width: px(width),
  'padding-inline': px(pad),
});

function renderBar(
  { looks, tappable, isSideways, sizes }: PlannerDraw,
  bar: PlacedBar,
  over: boolean,
  bottom: string,
) {
  const { run, x, width, inside, arrows, pad } = bar;
  const look = looks.of(run.event);
  const tap = eventTapTarget(run.event, look.color, tappable);
  const classes = [
    'year-bar',
    tap && 'opens',
    run.before && 'before',
    run.after && 'after',
    arrows && 'arrows',
    over && 'over',
  ];
  const says = html`${bar.faces > 0 ? faces(look.faces, bar.faces) : nothing}${
    inside
      ? html`<span
          class="year-title"
          dir="auto"
          style=${isSideways ? styleMap({ 'max-width': px(inside.width) }) : nothing}
          >${inside.text}</span
        >`
      : nothing
  }`;
  return html`<span
    class=${classes.filter(Boolean).join(' ')}
    style=${styleMap(barStyle(look.color, bottom, x, width, pad))}
    .calendarCardEventTap=${tap}
    .calendarCardSource=${run.event._entityId}
    .calendarCardDaySlot=${COVERED}
    .calendarCardYearDays=${onDays(run)}
    >${
      isSideways && inside && inside.past > RUNS_ON * sizes.day
        ? html`<span class="year-run"><span class="year-label">${says}</span></span>`
        : says
    }</span
  >`;
}

/** What had no row: how many, over the days it covers, and a dot for each calendar. */
function renderPill(
  draw: PlannerDraw,
  at: number,
  pill: PlacedPill,
  over: boolean,
  bottom: string,
) {
  const { looks, more, press } = draw;
  const from = new Date(midnightOf(draw, at, pill.from));
  const events = eachOnce(pill.events);
  const colors = [...new Set(events.map((event) => looks.of(event).color))].slice(0, DOTS);
  const count = events.length;
  return html`<span
    class=${over ? 'year-pill over' : 'year-pill'}
    style=${styleMap({
      'inset-block-end': bottom,
      'inset-inline-start': px(pill.x),
      width: px(pill.width),
    })}
    .calendarCardYearDays=${[pill.from, pill.to] satisfies DaysPressed}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      press.more(events, from, pill.to - pill.from + 1, ev.currentTarget as HTMLElement, ev);
    }}
    ><span>${pill.words ? more(count) : `+${count}`}</span>${
      pill.dots
        ? colors.map((color) => html`<i style=${styleMap({ background: color })}></i>`)
        : nothing
    }</span
  >`;
}

/** What happens once on a day: its face and its title, or how many things there are and what. */
function renderMark(
  draw: PlannerDraw,
  at: number,
  mark: PlacedMark,
  over: boolean,
  { y, height, target }: { y: number; height: number; target: Box },
) {
  const { looks } = draw;
  const { events, x, width, title, day } = mark;
  const midnight = midnightOf(draw, at, day);
  const { several, tap, source, down, click } = markPress(draw, events, midnight);
  const side = (start: number, end: number) => `${px(start)} ${px(end)}`;
  const classes = ['year-mark', (several || tap) && 'opens', over && 'over'];
  return html`<span
    class=${classes.filter(Boolean).join(' ')}
    style=${styleMap({
      'inset-inline-start': px(x),
      '--year-press-across': side(target.x - x, x + width - target.x - target.width),
      '--year-press-down': side(target.y - y, y + height - target.y - target.height),
    })}
    .calendarCardEventTap=${tap}
    .calendarCardSource=${source}
    .calendarCardDaySlot=${COVERED}
    .calendarCardYearDays=${[day, day] satisfies DaysPressed}
    @pointerdown=${down}
    @click=${click}
    >${
      several
        ? html`<b class="year-count">${events.length}</b>`
        : faces(looks.of(events[0]).faces, mark.faces)
    }${
      title
        ? html`<span
            class="year-title"
            dir="auto"
            style=${styleMap({ 'max-width': px(title.width) })}
            >${title.text}</span
          >`
        : nothing
    }</span
  >`;
}
