/**
 * What an opened day may say beside its month, drawn out of sight in the heading for the card to measure:
 * every forecast it holds, the widest week number, and the widest dates of a second calendar. So the
 * filter's chips stand where they stay from day to day, whether or not a day has a forecast.
 */
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';

import * as Leaves from './leaves';
import * as MonthRender from './month';
import type * as Types from '../config/types';
import { secondaryCalendarOf } from '../utils/secondary-date';
import * as Zone from '../utils/zone';

/** Three years of days, which hold a second calendar's leap month whichever year it falls in. */
const SECONDARY_DAYS = 1130;
/** How many of their dates are measured, the widest in another font, since each font ranks them anew. */
const SECONDARY_KEPT = 8;

const widestDates = new Map<string, ReadonlyArray<string>>();

/** The widest dates of a second calendar, worked out once for a language. */
function widestSecondary(day: Date, language: string, config: Types.Config): ReadonlyArray<string> {
  const calendar = secondaryCalendarOf(config);
  if (calendar === null) return [];
  const key = `${language} ${calendar}`;
  const held = widestDates.get(key);
  if (held) return held;
  // Some browsers take ten times as long over a lunar calendar, whose days are all about as wide.
  const step = calendar === 'chinese' || calendar === 'dangi' ? 5 : 1;
  const texts = new Set<string>();
  for (let on = 0; on < SECONDARY_DAYS; on += step) {
    const date = Zone.at(Zone.year(day), 0, 1 + on);
    const text = MonthRender.monthDaySecondary(date, language, config)?.text;
    // The heading's figures are all as wide as each other.
    if (text) texts.add(text.replace(/\d/g, '0'));
  }
  const pen = document.createElement('canvas').getContext('2d');
  const width = (text: string) => pen?.measureText(text).width ?? text.length;
  const widest = [...texts]
    .map((text) => [width(text), text] as const)
    .sort(([a], [b]) => b - a)
    .slice(0, SECONDARY_KEPT)
    .map(([, text]) => text);
  widestDates.set(key, widest);
  return widest;
}

/**
 * Render all an opened day may say beside its month.
 *
 * @param day - The day opened
 * @param config - The configuration it is drawn with
 * @param forecasts - The forecasts the card holds
 * @param language - The card's language
 * @returns The copies, or undefined where no day says anything there
 */
export function renderFactsProbe(
  day: Date,
  config: Types.Config,
  forecasts: Types.WeatherForecasts,
  language: string,
): TemplateResult | undefined {
  const weather = Object.keys(forecasts.daily ?? {})
    .map((key) => {
      const [year, month, date] = key.split('-').map(Number);
      return Leaves.renderDateWeather(Zone.at(year, month - 1, date), config, forecasts, true);
    })
    .filter((each) => each !== nothing);
  const week = config.show_week_numbers !== null && config.show_current_week_number;
  const dates = widestSecondary(day, language, config);
  if (weather.length === 0 && !week && dates.length === 0) return undefined;
  return html`<span class="toolbar-month-measure" aria-hidden="true"
    ><span class="day-facts facts-probe"
      >${weather}${week ? html`<span class="week-number">53</span>` : nothing}${dates.map(
        (text) => html`<span class="day-facts-date">${text}</span>`,
      )}</span
    ></span
  >`;
}

/**
 * The room all that takes: of each kind the widest, and the gap before it.
 *
 * @param probe - The copies, laid out
 * @param widthOf - Reads a width in the card's own pixels
 * @param gap - The gap before each
 * @returns The width in CSS pixels
 */
export function factsRoom(probe: Element, widthOf: (part: Element) => number, gap: number): number {
  return ['weather', 'week-number', 'day-facts-date'].reduce((sum, kind) => {
    const each = [...probe.getElementsByClassName(kind)].map(widthOf);
    return each.length === 0 ? sum : sum + Math.max(...each) + gap;
  }, 0);
}
