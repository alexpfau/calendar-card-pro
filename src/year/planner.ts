/**
 * The Planner: twelve rows, a month each, on 31 columns of dates, which stay at the top while the
 * months scroll. Everything in it comes from numbers: the months (`months.ts`), what a weekday says
 * (`weekdays.ts`) and how tall a month is (`heights.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { PlannerHeights } from './heights';
import type { YearMonth } from './months';
import type { WeekdayForm } from './weekdays';
import { monthDayTitle } from '../rendering/month';
import { monthChoiceLabel, monthHeadingYear } from '../utils/paging';
import * as Zone from '../utils/zone';

/** The dates over the months, whatever a month has of them. */
const DATES = Array.from({ length: 31 }, (_, at) => at + 1);

/** What a Planner is drawn from. */
export interface PlannerDraw {
  readonly months: ReadonlyArray<YearMonth>;
  readonly heights: PlannerHeights;
  readonly weekdays: WeekdayForm;
  /** The first day of the week, 0 for Sunday. */
  readonly firstDay: number;
  /** Which weekdays make a weekend, 0 for Sunday. */
  readonly weekend: ReadonlyArray<number>;
  readonly today: Date;
  readonly language: string;
  /** What the year is called. */
  readonly name: string;
  /** Whether events are still on their way. */
  readonly loading: boolean;
  /** What the year says over its days, where it holds nothing. */
  readonly says?: unknown;
}

/**
 * Draws it.
 *
 * @param draw - What from
 * @returns The Planner
 */
export function renderPlanner(draw: PlannerDraw): TemplateResult {
  const { months, heights, weekdays, language, today } = draw;
  const now = { year: Zone.year(today), month: Zone.month(today), day: Zone.date(today) };
  const thisMonth = months.findIndex(({ year, month }) => year === now.year && month === now.month);
  const { size, dates } = heights;
  const lines = {
    '--year-dates': `${dates}px`,
    '--year-weekday': `${size.weekday}px`,
    '--year-marks': `${size.marks}px`,
    '--year-bars': `${size.bars}px`,
  };

  const dayOf = (month: YearMonth, day: number, isThisMonth: boolean) => {
    const weekday = (month.startsOn + day - 1) % 7;
    const classes = [
      'year-day',
      draw.weekend.includes(weekday) && 'weekend',
      isThisMonth && day === now.day && 'today',
    ];
    const first = weekdays.marksFirst && weekday === draw.firstDay;
    return html`<div
      class=${classes.filter(Boolean).join(' ')}
      role="cell"
      aria-current=${isThisMonth && day === now.day ? 'date' : nothing}
      aria-label=${monthDayTitle(Zone.at(month.year, month.month, day), language)}
    >
      <span class=${first ? 'year-weekday first' : 'year-weekday'}>${weekdays.names[weekday]}</span>
    </div>`;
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
    }${months.map(
      (month, at) =>
        html`<div
          class=${at === thisMonth ? 'year-month current' : 'year-month'}
          role="row"
          style=${styleMap({ height: `${heights.months[at]}px` })}
        >
          <div class="year-name" role="rowheader">
            <b>${monthChoiceLabel(Zone.at(month.year, month.month, 1), language)}</b>${
              at === 0 || month.month === 0
                ? html`<span
                    >${monthHeadingYear(Zone.at(month.year, month.month, 1), language)}</span
                  >`
                : nothing
            }
          </div>
          ${DATES.slice(0, month.days).map((day) => dayOf(month, day, at === thisMonth))}
        </div>`,
    )}
  </div>`;
}
