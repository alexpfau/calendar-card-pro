/**
 * The Planner: twelve rows, a month each, on 31 columns of dates, which stay at the top while the
 * months scroll. Everything in it comes from numbers: the months (`months.ts`), what a weekday says
 * (`weekdays.ts`), how tall a month is (`heights.ts`) and where its events stand (`place.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import type { DaysPressed } from './grid-focus';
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
import type { MonthPlan, YearRun } from './plan';
import { type Box, markTargets } from './targets';
import type { WeekdayForm } from './weekdays';
import type { CalendarEventData, Config } from '../config/types';
import { COVERED, daySlot, eventTapTarget } from '../rendering/activation';
import { drawAvatar } from '../rendering/avatar';
import { monthCellName } from '../rendering/month';
import { stopCardGesture } from '../rendering/toolbar';
import type { AvatarData } from '../todos/avatar';
import { monthChoiceLabel, monthHeading, monthHeadingYear } from '../utils/paging';
import * as Zone from '../utils/zone';

/** The dates over the months, whatever a month has of them. */
const DATES = Array.from({ length: 31 }, (_, at) => at + 1);

/** The line over each month, which is none of the room its events have. */
const MONTH_LINE = 1;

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
  /** The configuration its days are named with. */
  readonly config: Config;
  /** What each day's list holds, month by month; undefined until it is counted. */
  readonly holds?: ReadonlyArray<ReadonlyArray<DayHolds>>;
  /** Whether no calendar failed, so that a day without events has none. */
  readonly sure: boolean;
  /** The day Tab goes to, by its first moment. */
  readonly stop: number;
  /** Whether a press on an event does anything. */
  readonly tappable: boolean;
  /** What a key and a press on the grid's own parts run. */
  readonly press: PlannerPress;
}

/** What a day's list holds. */
export interface DayHolds {
  readonly events: number;
  readonly todos: number;
  /** Its to-dos as the day's name says them: ", 2 to-dos". */
  readonly name: string;
}

/** What the Planner's own parts run. */
export interface PlannerPress {
  key(ev: KeyboardEvent): void;
  focus(ev: FocusEvent): void;
  /** Opens a month in Month, or undefined where that isn't offered. */
  month?(first: Date): void;
  /** Lists what had no row, or what one mark stands for. */
  more(events: ReadonlyArray<CalendarEventData>, from: Date, days: number, pill: HTMLElement): void;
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
    '--year-title': px(size.text),
    '--year-face': px(draw.sizes.face),
    '--year-bar-face': px(draw.sizes.barFace),
  };
  return html`<div
    class="year-planner"
    role="grid"
    aria-label=${draw.name}
    aria-busy=${draw.loading ? 'true' : 'false'}
    style=${styleMap(lines)}
    @keydown=${draw.press.key}
    @focusin=${draw.press.focus}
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
    }${repeat(plan, monthKey, ({ month }, at) => {
      const first = Zone.at(month.year, month.month, 1);
      // The days that are over: all of an earlier month, none where today isn't in the year.
      const over = at < thisMonth ? month.days : at === thisMonth ? now.day - 1 : 0;
      return html`<div
        class=${at === thisMonth ? 'year-month current' : 'year-month'}
        role="row"
        style=${styleMap({ height: `${heights.months[at]}px` })}
      >
        <div class="year-name" role="rowheader">
          ${renderMonthName(draw, at, first)}${
            at === 0 || month.month === 0
              ? html`<span
                  >${monthHeadingYear(first, language)}${renderUnnamed(draw, at, first)}</span
                >`
              : renderUnnamed(draw, at, first)
          }
        </div>
        ${renderDays(draw, at, at === thisMonth ? now.day : null, over)}${renderItems(draw, at, over)}
      </div>`;
    })}
  </div>`;
}

/** What a month has no room to name: the events behind its "+N more", and shaded days without a name. */
const hiddenIn = ({ pills, tints }: PlacedMonth): CalendarEventData[] =>
  each([...pills.flatMap(({ events }) => events), ...unnamedIn(tints)]);

/** Events that shade days here and have their name on none of them, as where weekends are left out. */
const unnamedIn = (tints: PlacedMonth['tints']): CalendarEventData[] => {
  const named = new Set(tints.flatMap(({ tint, name }) => (name ? [sourceOf(tint.event)] : [])));
  return each(tints.map(({ tint }) => tint.event)).filter((event) => !named.has(sourceOf(event)));
};

/** What the pieces of one event share: an event with the same words and days is still another. */
const sourceOf = (event: CalendarEventData): object => event._source ?? event;

/** Each event once, in whatever pieces its calendar's days leave it. */
const each = (events: ReadonlyArray<CalendarEventData>): CalendarEventData[] =>
  [...new Map([...events].reverse().map((event) => [sourceOf(event), event])).values()].reverse();

/** A month keeps its elements as the year turns or a month ends, so what has focus stays its day. */
const monthKey = ({ month: { year, month } }: MonthPlan): number => year * 12 + month;

/** The names Space went down on. */
const spaceOn = new WeakSet<EventTarget>();

/**
 * A month's name, which opens the month where viewers can go to Month. Space on it lists what had no
 * row in the month, as each "+N more" does for its own days, which no key reaches.
 */
function renderMonthName(draw: PlannerDraw, at: number, first: Date) {
  const { press, language, separator, more } = draw;
  const name = monthChoiceLabel(first, language);
  const hidden = hiddenIn(draw.placed[at]);
  if (!press.month && !hidden.length) return html`<b>${name}</b>`;
  const list = (from: HTMLElement) => press.more(hidden, first, draw.plan[at].month.days, from);
  const space = (ev: KeyboardEvent, run: (on: HTMLElement) => void) => {
    if (ev.key !== ' ' || !hidden.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    run(ev.currentTarget as HTMLElement);
  };
  return html`<button
    class="year-month-name"
    type="button"
    tabindex="-1"
    aria-label=${[monthHeading(first, language), hidden.length ? more(hidden.length) : '']
      .filter(Boolean)
      .join(separator)}
    .calendarCardYearMonth=${first.getTime()}
    @pointerdown=${stopCardGesture}
    @keydown=${(ev: KeyboardEvent) => space(ev, (on) => spaceOn.add(on))}
    @keyup=${(ev: KeyboardEvent) => space(ev, (on) => spaceOn.delete(on) && list(on))}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      if (press.month) press.month(first);
      else list(ev.currentTarget as HTMLElement);
    }}
  >
    <b>${name}</b>
  </button>`;
}

/** "+1 more" under a month's name, for shaded days whose name found no room. A key lists them too. */
function renderUnnamed(draw: PlannerDraw, at: number, first: Date) {
  const events = unnamedIn(draw.placed[at].tints);
  if (!events.length) return nothing;
  return html`<span
    class="year-unnamed"
    aria-hidden="true"
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      const { month } = draw.plan[at];
      draw.press.more(events, first, month.days, ev.currentTarget as HTMLElement);
    }}
    >+${events.length}</span
  >`;
}

/**
 * What a day is read with: its date, how much its list holds, and what the year draws of it, each
 * calendar's after its name.
 */
function dayName(
  { plan, language, separator, config, holds, sure, looks }: PlannerDraw,
  at: number,
  day: number,
): string {
  const { month, runs, tints, days } = plan[at];
  const { once, repeats } = days[day - 1];
  const events: CalendarEventData[] = [
    ...[...tints, ...runs]
      .filter(({ from, to }) => from <= day && day <= to)
      .map(({ event }) => event),
    ...once,
    ...repeats,
  ];
  const listed = holds?.[at]?.[day - 1];
  const date = Zone.at(month.year, month.month, day);
  // That nothing is on a day can be said only where every calendar answered.
  const count = listed && (listed.events > 0 || sure) ? listed.events : undefined;
  let last: string | undefined;
  const said = events.map((event) => {
    const { whose } = looks.of(event);
    const named = whose && whose !== last ? `${whose}: ` : '';
    last = whose;
    return named + (event.summary ?? '');
  });
  return [monthCellName(date, count, language, config) + (listed?.name ?? ''), ...said]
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
    const midnight = Zone.at(month.year, month.month, day).getTime();
    return html`<div
      class=${classes.filter(Boolean).join(' ') + washed(draw.plan[at], day)}
      role="gridcell"
      tabindex=${midnight === draw.stop ? '0' : '-1'}
      .calendarCardDaySlot=${daySlot(midnight)}
      .calendarCardMonthCell=${midnight}
      aria-current=${day === today ? 'date' : nothing}
      aria-label=${dayName(draw, at, day)}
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
    ${tints.map((each) => renderTint(draw, each, tints, over, bottom))}${bars.map((bar) => renderBar(draw, bar, bar.run.to <= over, bottom(bar.row)))}${pills.map(
      (pill) => renderPill(draw, at, pill, pill.to <= over, bottom(rows - 1)),
    )}${marks.map((mark, each) =>
      renderMark(draw, at, mark, mark.day <= over, { ...line, target: targets[each] }),
    )}${icons.map((each) =>
      each.x === undefined ? nothing : renderIcons(draw, each, each.day <= over),
    )}${names.map(
      ({ text, x, day }) =>
        html`<span
          class=${`year-repeat${washed(draw.plan[at], day)}${day <= over ? ' over' : ''}`}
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
  const past = tint.to <= over;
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
          .calendarCardDaySlot=${COVERED}
          .calendarCardYearDays=${onDays(tint)}
          style=${styleMap({
            ...color,
            'inset-inline-start': px(name.x),
            ...(name.row !== undefined && { bottom: bottom(name.row) }),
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

/** A day's first moment, which it is known by. */
const midnightOf = ({ plan }: PlannerDraw, at: number, day: number): number =>
  Zone.at(plan[at].month.year, plan[at].month.month, day).getTime();

function renderBar(
  { looks, tappable }: PlannerDraw,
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
  const color = { '--year-color': look.color, bottom };
  return html`<span
    class=${classes.filter(Boolean).join(' ')}
    style=${styleMap({
      ...color,
      'inset-inline-start': px(x),
      width: px(width),
      'padding-inline': px(pad),
    })}
    .calendarCardEventTap=${tap}
    .calendarCardDaySlot=${COVERED}
    .calendarCardYearDays=${onDays(run)}
    >${bar.faces > 0 ? faces(look.faces, bar.faces) : nothing}${
      inside ? html`<span class="year-title" dir="auto">${inside.text}</span>` : nothing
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
  const events = each(pill.events);
  const colors = [...new Set(events.map((event) => looks.of(event).color))].slice(0, DOTS);
  const count = events.length;
  return html`<span
    class=${over ? 'year-pill over' : 'year-pill'}
    style=${styleMap({ bottom, 'inset-inline-start': px(pill.x), width: px(pill.width) })}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      press.more(events, from, pill.to - pill.from + 1, ev.currentTarget as HTMLElement);
    }}
    ><span>${pill.words ? more(count) : `+${count}`}</span>${
      pill.dots
        ? colors.map((color) => html`<i style=${styleMap({ background: color })}></i>`)
        : nothing
    }</span
  >`;
}

/**
 * What happens once on a day: the event, which a press on its face or its title opens, or how many
 * there are, which lists them.
 */
function renderMark(
  draw: PlannerDraw,
  at: number,
  mark: PlacedMark,
  over: boolean,
  { y, height, target }: { y: number; height: number; target: Box },
) {
  const { looks, tappable, press } = draw;
  const { events, x, width, title, day } = mark;
  const [event] = events;
  const several = events.length > 1;
  const midnight = midnightOf(draw, at, day);
  const tap = several ? undefined : eventTapTarget(event, looks.of(event).color, tappable);
  const side = (start: number, end: number) => `${px(start)} ${px(end)}`;
  const classes = ['year-mark', (several || tap) && 'opens', over && 'over'];
  const list = (ev: MouseEvent) => {
    if (!several) return;
    stopCardGesture(ev);
    press.more(events, new Date(midnight), 1, ev.currentTarget as HTMLElement);
  };
  return html`<span
    class=${classes.filter(Boolean).join(' ')}
    style=${styleMap({
      'inset-inline-start': px(x),
      '--year-press-across': side(target.x - x, x + width - target.x - target.width),
      '--year-press-down': side(target.y - y, y + height - target.y - target.height),
    })}
    .calendarCardEventTap=${tap}
    .calendarCardDaySlot=${several || tap ? COVERED : daySlot(midnight)}
    .calendarCardYearDays=${[day, day] satisfies DaysPressed}
    @pointerdown=${(ev: PointerEvent) => several && stopCardGesture(ev)}
    @click=${list}
    >${
      several
        ? html`<b class="year-count">${events.length}</b>`
        : faces(looks.of(event).faces, mark.faces)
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
