/**
 * The Planner: twelve rows, a month each, on 31 columns of dates, which stay at the top while the
 * months scroll. Everything in it comes from numbers: the months (`months.ts`), what a weekday says
 * (`weekdays.ts`), how tall a month is (`heights.ts`) and where its events stand (`place.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { PlannerHeights } from './heights';
import type { YearLooks } from './looks';
import type {
  PlaceSizes,
  PlacedBar,
  PlacedIcons,
  PlacedMark,
  PlacedMonth,
  PlacedPill,
} from './place';
import type { MonthPlan } from './plan';
import type { WeekdayForm } from './weekdays';
import type { CalendarEventData } from '../config/types';
import { drawAvatar } from '../rendering/avatar';
import { monthDayTitle } from '../rendering/month';
import type { AvatarData } from '../todos/avatar';
import { monthChoiceLabel, monthHeadingYear } from '../utils/paging';
import * as Zone from '../utils/zone';

/** The dates over the months, whatever a month has of them. */
const DATES = Array.from({ length: 31 }, (_, at) => at + 1);

/** The dots of a pill, one for each calendar it hides something of. */
const DOTS = 4;

/** What a Planner is drawn from. */
export interface PlannerDraw {
  readonly plan: ReadonlyArray<MonthPlan>;
  readonly placed: ReadonlyArray<PlacedMonth>;
  readonly looks: YearLooks;
  readonly heights: PlannerHeights;
  /** The sizes its events were placed with (`placeMonth`). */
  readonly sizes: PlaceSizes;
  readonly weekdays: WeekdayForm;
  /** The first day of the week, 0 for Sunday. */
  readonly firstDay: number;
  /** Which weekdays make a weekend, 0 for Sunday. */
  readonly weekend: ReadonlyArray<number>;
  readonly today: Date;
  readonly language: string;
  /** What the year is called. */
  readonly name: string;
  /** What stands between two things a day is read with. */
  readonly separator: string;
  /** What a pill says of so many events. */
  readonly more: (count: number) => string;
  /** Whether events are still on their way. */
  readonly loading: boolean;
  /** What the year says over its days, where it holds nothing. */
  readonly says?: unknown;
}

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

const faces = (data: ReadonlyArray<AvatarData>, count: number) =>
  html`<span class="year-faces">${data.slice(0, count).map((each) => drawAvatar(each))}</span>`;

/**
 * Draws it.
 *
 * @param draw - What from
 * @returns The Planner
 */
export function renderPlanner(draw: PlannerDraw): TemplateResult {
  const { plan, heights, language, today } = draw;
  const now = { year: Zone.year(today), month: Zone.month(today), day: Zone.date(today) };
  const thisMonth = plan.findIndex(
    ({ month: { year, month } }) => year === now.year && month === now.month,
  );
  const { size, dates } = heights;
  const lines = {
    '--year-dates': px(dates),
    '--year-weekday': px(size.weekday),
    '--year-icons': px(size.icons),
    '--year-marks': px(size.marks),
    '--year-bar': px(size.bar),
    '--year-title': px(size.title),
    '--year-face': px(draw.sizes.face),
    '--year-bar-face': px(draw.sizes.barFace),
  };
  return html`<div
    class="year-planner"
    role="table"
    aria-label=${draw.name}
    aria-busy=${draw.loading ? 'true' : 'false'}
    style=${styleMap(lines)}
  >
    <div class="year-dates" role="row">
      <span role="columnheader"></span>
      ${DATES.map(
        (day) =>
          html`<span
            class=${thisMonth >= 0 && day === now.day ? 'year-date today' : 'year-date'}
            role="columnheader"
            ><b>${day}</b></span
          >`,
      )}
    </div>
    ${
      draw.says === undefined
        ? nothing
        : html`<div class="year-says"><span role="status">${draw.says}</span></div>`
    }${plan.map(({ month }, at) => {
      const first = Zone.at(month.year, month.month, 1);
      // The days that are over: all of an earlier month, none where today isn't in the year.
      const over = at < thisMonth ? month.days : at === thisMonth ? now.day - 1 : 0;
      return html`<div
        class=${at === thisMonth ? 'year-month current' : 'year-month'}
        role="row"
        style=${styleMap({ height: `${heights.months[at]}px` })}
      >
        <div class="year-name" role="rowheader">
          <b>${monthChoiceLabel(first, language)}</b>${
            at === 0 || month.month === 0
              ? html`<span>${monthHeadingYear(first, language)}</span>`
              : nothing
          }
        </div>
        ${renderDays(draw, at, at === thisMonth ? now.day : null, over)}${renderItems(draw, at, over)}
      </div>`;
    })}
  </div>`;
}

/** What a day is read with: its date, and what it holds of the year. */
function dayName({ plan, language, separator }: PlannerDraw, at: number, day: number): string {
  const { month, runs, days } = plan[at];
  const { once, repeats } = days[day - 1];
  const events: CalendarEventData[] = [
    ...runs.filter(({ from, to }) => from <= day && day <= to).map(({ event }) => event),
    ...once,
    ...repeats,
  ];
  return [
    monthDayTitle(Zone.at(month.year, month.month, day), language),
    ...events.map(({ summary }) => summary ?? ''),
  ]
    .filter(Boolean)
    .join(separator);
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
    const drawn = own && own.x === undefined ? renderIcons(draw, own, day <= over) : nothing;
    return html`<div
      class=${classes.filter(Boolean).join(' ')}
      role="cell"
      aria-current=${day === today ? 'date' : nothing}
      aria-label=${dayName(draw, at, day)}
    >
      <div class="year-day-head">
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
  const { bars, pills, marks, names, icons } = draw.placed[at];
  const rows = Math.max(
    1,
    ...bars.map(({ row }) => row + 1),
    pills.length > 0 ? draw.heights.rows : 1,
  );
  // The rows stand at the month's foot, with what a stretched month has left above them.
  const spare = months[at] - size.month - (rows - 1) * size.bars;
  const foot = Math.min(2, Math.max(0, spare)) + (size.bars - size.bar) / 2;
  const bottom = (row: number) => px(foot + (rows - 1 - row) * size.bars);
  const start = (x: number) => ({ 'inset-inline-start': px(x) });
  return html`<div class="year-items" aria-hidden="true">
    ${bars.map((bar) => renderBar(draw, bar, bar.run.to <= over, bottom(bar.row)))}${pills.map(
      (pill) => renderPill(draw, pill, pill.to <= over, bottom(rows - 1)),
    )}${marks.map((mark) => renderMark(draw, mark, mark.day <= over))}${icons.map((each) =>
      each.x === undefined ? nothing : renderIcons(draw, each, each.day <= over),
    )}${names.map(
      ({ text, x, day }) =>
        html`<span
          class=${day <= over ? 'year-repeat over' : 'year-repeat'}
          style=${styleMap(start(x))}
          >${text}</span
        >`,
    )}
  </div>`;
}

function renderBar({ looks }: PlannerDraw, bar: PlacedBar, over: boolean, bottom: string) {
  const { run, x, width, inside, after, arrows, pad } = bar;
  const look = looks.of(run.event);
  const classes = [
    'year-bar',
    run.before && 'before',
    run.after && 'after',
    arrows && 'arrows',
    over && 'over',
  ];
  const color = { '--year-color': look.color, bottom };
  return html`<span
      class=${classes.filter(Boolean).join(' ')}
      style=${styleMap({
        ...color,
        'inset-inline-start': px(x),
        width: px(width),
        'padding-inline': px(pad),
      })}
      >${faces(look.faces, bar.faces)}${
        inside ? html`<span class="year-title" dir="auto">${inside.text}</span>` : nothing
      }</span
    >${
      after
        ? html`<span
            class=${over ? 'year-bar-title over' : 'year-bar-title'}
            style=${styleMap({
              ...color,
              'inset-inline-start': px(x + width),
              'max-width': px(after.width),
            })}
            ><span class="year-title" dir="auto">${after.text}</span></span
          >`
        : nothing
    }`;
}

/** What had no row: how many, over the days it covers, and a dot for each calendar. */
function renderPill({ looks, more }: PlannerDraw, pill: PlacedPill, over: boolean, bottom: string) {
  const colors = [...new Set(pill.events.map((event) => looks.of(event).color))].slice(0, DOTS);
  const count = pill.events.length;
  return html`<span
    class=${over ? 'year-pill over' : 'year-pill'}
    style=${styleMap({ bottom, 'inset-inline-start': px(pill.x), width: px(pill.width) })}
    ><span>${pill.words ? more(count) : `+${count}`}</span>${
      pill.dots
        ? colors.map((color) => html`<i style=${styleMap({ background: color })}></i>`)
        : nothing
    }</span
  >`;
}

function renderMark({ looks }: PlannerDraw, mark: PlacedMark, over: boolean) {
  const { event, x, title } = mark;
  return html`<span
    class=${over ? 'year-mark over' : 'year-mark'}
    style=${styleMap({ 'inset-inline-start': px(x) })}
    >${faces(looks.of(event).faces, mark.faces)}${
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
