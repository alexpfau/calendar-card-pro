/**
 * Shared leaf renderers for Calendar Card Pro.
 *
 * These functions own content, not layout. Keep whitespace inside `html` templates exact:
 * Lit preserves text-node whitespace and DOM snapshots pin it.
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { drawAvatarRun } from './avatar';
import { holdPicture, renderPicture } from './picture';
import * as PrivateLock from './private-lock';
import * as Config from '../config/config';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import type { AvatarData } from '../todos/avatar';
import { intlCache, intlLocales, utcCalendarDay } from '../translations/intl-locales';
import * as Localize from '../translations/localize';
import * as ColorMix from '../utils/color-mix';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as Links from '../utils/links';
import { longDayName } from '../utils/paging';
import * as PersonPictures from '../utils/person-pictures';
import * as Secondary from '../utils/secondary-date';
import * as TemplateValues from '../utils/template-values';
import * as TextDirection from '../utils/text-direction';
import { keepEmojiWithWord, splitTitleWords, titleDirection } from '../utils/title-words';
import * as Weather from '../utils/weather';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// WEATHER LEAVES
//-----------------------------------------------------------------------------

/** A button that stands for something: its name, and what it runs. */
export interface KeyControl {
  /** Its accessible name: the action's own word where it has one, else the card's name. */
  label: string;
  /** What it is called in full, where that is more than it shows. */
  name?: string;
  /** Runs it, from the control. */
  activate: (control: HTMLElement) => void;
}

/** Keeps a held Enter from pressing a native button again and again. */
export const pressOnce = (ev: KeyboardEvent): void => {
  if (ev.repeat && ev.key === 'Enter') ev.preventDefault();
};

/** Keeps a press on a button off the card's own tap and hold. */
const keepPress = (ev: PointerEvent): void => ev.stopPropagation();

/** Leaves focus where it is as a pointer presses a button seen only while it has it. */
const keepFocus = (ev: MouseEvent): void => ev.preventDefault();

/**
 * A button for the keyboard and assistive technology alone, standing for something only a pointer
 * could do otherwise, or for a way past what is long to tab through: seen while the keyboard is on
 * it, over what it covers.
 *
 * @param control - Its name and what it runs
 * @param place - A class of its own, for one placed or found apart
 * @returns The button
 */
export function renderKeyControl(
  { label, name, activate }: KeyControl,
  place?: string,
): TemplateResult {
  return html`<button
    class=${place ? `key-control ${place}` : 'key-control'}
    type="button"
    aria-label=${name ?? nothing}
    @keydown=${pressOnce}
    @pointerdown=${keepPress}
    @mousedown=${keepFocus}
    @click=${(ev: MouseEvent) => {
      ev.stopPropagation();
      activate(ev.currentTarget as HTMLElement);
    }}
  >
    ${label}
  </button>`;
}

/** The id of a day's weather badge, by which a heading without a button in it says it (`dayTitle`). */
const dateWeatherId = (date: Date): string => `${Activation.dayLabelId(date.getTime())}-weather`;

/** What makes an element a day's heading, named by the full date. */
export interface DayTitle {
  /** Its name: the whole date, "Wednesday, June 17". */
  readonly name: string;
  /** Its own id and the weather's, which name it together; undefined around a button. */
  readonly ids?: string;
  /** Its id where nothing in it has it. */
  readonly id?: string;
}

/**
 * What names the heading over a day's events (backlog item 784): the whole date rather than the
 * short one it shows. Around a date that is a button the name is all, as a button's own name is;
 * around one that is not, the weather drawn beside the date is said after it. An id refers to a
 * heading named so by the whole date, so an event it describes says that too.
 *
 * @param date - The day
 * @param language - Language code for translations
 * @param button - Whether the date is a button
 * @returns The attributes' values
 */
export function dayTitle(date: Date, language: string, button: boolean): DayTitle {
  const name = longDayName(date, language);
  if (button) return { name };
  const id = Activation.dayLabelId(date.getTime());
  return { name, id, ids: `${id} ${dateWeatherId(date)}` };
}

/**
 * Render the weather badge that belongs to a date block.
 *
 * @param date Date the badge describes
 * @param config Card configuration
 * @param weatherForecasts Fetched forecasts, if any
 * @param measured Whether it is a copy to measure: without an id, and the icon's room in its place, since
 *   an icon has no width until it has loaded
 * @returns Rendered badge, or `nothing`
 */
export function renderDateWeather(
  date: Date,
  config: Types.Config,
  weatherForecasts?: Types.WeatherForecasts,
  measured = false,
): TemplateResult | typeof nothing {
  const position = Weather.resolveWeatherPosition(config.weather);
  const showDateWeather = (position === 'date' || position === 'both') && config.weather?.entity;

  if (!showDateWeather || !weatherForecasts?.daily) {
    return nothing;
  }

  const dailyForecast = Weather.findDailyForecast(date, weatherForecasts.daily);

  if (!dailyForecast) {
    return nothing;
  }

  const dateConfig = config.weather?.date || {};
  const showConditions = dateConfig.show_conditions !== false;
  const showHighTemp = dateConfig.show_high_temp !== false;
  const showUvIndex =
    dateConfig.show_uv_index === true &&
    dailyForecast.uv_index !== undefined &&
    dailyForecast.uv_index >= (dateConfig.uv_index_threshold ?? 0);
  const showLowTemp =
    dateConfig.show_low_temp === true && !showUvIndex && dailyForecast.templow !== undefined;

  // Keep the rendered parts adjacent; whitespace here becomes text nodes in column headers.
  // prettier-ignore
  return html`
    <div class="weather" id=${measured ? nothing : dateWeatherId(date)}>${
      showConditions
        ? measured
          ? html`<span class="weather-icon-room"></span>`
          : html`<ha-icon .icon=${dailyForecast.icon}></ha-icon>`
        : nothing
    }${
      showHighTemp
        ? html`<span class="weather-temp-high">${dailyForecast.temperature}°</span>`
        : nothing
    }${
      showLowTemp
        ? html`<span class="weather-temp-low">/${dailyForecast.templow}°</span>`
        : nothing
    }${
      showUvIndex
        ? html`<span class="weather-uv-index">UV${dailyForecast.uv_index}</span>`
        : nothing
    }</div>
  `;
}

/**
 * Classify a day's start-of-day timestamp as today, tomorrow or past.
 *
 * Past is decided on the local calendar date, so a day becomes past at local midnight
 * whatever its length; the clock repaint (`_nextClockRepaint`) redraws every view then.
 *
 * @param timestamp Start-of-day timestamp for the day
 * @returns Whether the day is today, whether it is tomorrow, and whether it is before today
 */
export function classifyDay(timestamp: number): {
  isToday: boolean;
  isTomorrow: boolean;
  isPast: boolean;
} {
  const now = new Date();
  const todayStart = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
  const day = new Date(timestamp);

  const tomorrowStart = new Date(todayStart);
  Zone.setDate(tomorrowStart, Zone.date(tomorrowStart) + 1);

  return {
    isToday: Zone.sameDay(day, todayStart),
    isTomorrow: Zone.sameDay(day, tomorrowStart),
    isPast: Zone.at(Zone.year(day), Zone.month(day), Zone.date(day)) < todayStart,
  };
}

/**
 * The scale a day's date is drawn at: `today_date_scale` for today, `past_date_scale` for a
 * past day, and 1 for every other day.
 *
 * @param config Card configuration, already resolved for the view
 * @param isToday Whether the day is today
 * @param isPast Whether the day is before today
 * @returns The multiplier
 */
export function dateScale(config: Types.Config, isToday: boolean, isPast: boolean): number {
  const scale = isToday ? config.today_date_scale : isPast ? config.past_date_scale : 1;
  // A configuration that skipped normalization draws at the card's size rather than at NaN.
  return typeof scale === 'number' && scale > 0 ? scale : 1;
}

/**
 * A date size multiplied by a scale, for a size the card writes inline on the date.
 *
 * `scaleTextSize` takes a CSS-wide keyword as the size the text inherits, which is what one
 * means in a custom property. Written inline, `initial` is the browser's initial size, `medium`,
 * so it is read as that first; every other CSS-wide keyword still means the inherited size.
 *
 * @param value A date's font size option, as `toValidFontSize` leaves it
 * @param scale The multiplier
 * @returns The scaled size, flagged `!important` where the option was
 */
export function scaleDateSize(value: string, scale: number): string {
  return ViewConfig.scaleTextSize(
    value.replace(/^\s*initial(?=\s*(?:!\s*important\s*)?$)/i, 'medium'),
    scale,
  );
}

/**
 * The largest scale any day's date is drawn at, never below 1: what the list's date column
 * and the column and grid headers are sized for, so every day lines up with the largest.
 *
 * @param config Card configuration, already resolved for the view
 * @returns The multiplier
 */
export function maxDateScale(config: Types.Config): number {
  return Math.max(1, dateScale(config, true, false), dateScale(config, false, true));
}

// Read in UTC, from `utcCalendarDay`, so a format made before the device's zone changed names the
// same day after it.
const dayNameFormats = intlCache<string, Intl.DateTimeFormat>();

/**
 * A day named in full, for what "+N more" is spoken as: "Wednesday, November 18".
 *
 * @param date - The day
 * @param language - Card language
 * @returns Its name
 */
export function dayName(date: Date, language: string): string {
  let format = dayNameFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(intlLocales(language), {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    dayNameFormats.set(language, format);
  }
  return format.format(utcCalendarDay(date));
}

//-----------------------------------------------------------------------------
// DATE LEAVES
//-----------------------------------------------------------------------------

/**
 * Render the shared column-style day header.
 *
 * On a Columns card drawing the day line (backlog item 493) the date is a heading naming the
 * day's column, unless the header is a button, whose content assistive technology reads as its
 * name alone.
 *
 * The class names are the shared day-header classes now, even though they still say
 * `column`. They predate grid view, and renaming them would be a separate mechanical
 * change that should not be bundled with a behavior fix.
 *
 * @param date Date to display
 * @param config Card configuration
 * @param language Language code for translations
 * @param isToday Whether the date is today
 * @param weatherContent Already-rendered weather badge, or `nothing`
 * @param separator Optional rule under the header
 * @param hass Home Assistant instance, whose country decides which days are the weekend,
 *   or its language when no country is set
 * @param id The day's id, given only while the day's events are tap targets or the header is
 *   the day's add button; see `dayLabelId` in `activation.ts`
 * @param dayAdd The header as the day's add button: its name where it adds an event, and its
 *   day. While it is one, the id moves from the header to the date inside it, which describes
 *   the button and the day's events alike; on the header it would describe both by the button's
 *   name. Without a name, the button runs another action and the date names it. Where the rest of
 *   the day does something else (`apart`), the button is the date's own box.
 * @param after What a layout draws after the header and its rule, today's overdue entry on a
 *   card with to-do lists (backlog item 493); in the rule's part, so its coming and going
 *   replaces nothing of the header, a focused add button included. Nothing for none.
 * @param title What names it as a heading, in a layout whose days are headings (`dayTitle`); a
 *   header that is a button stands in a heading of its own
 * @returns Rendered shared day header
 */
export function renderSharedDayHeader(
  date: Date,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherContent: TemplateResult | typeof nothing = nothing,
  separator?: { width: string; color: string } | null,
  hass?: Types.Hass | null,
  id?: string,
  dayAdd?: Activation.DayAddButtons & { timestamp: number },
  after: unknown = nothing,
  title?: DayTitle,
): TemplateResult {
  const headerSeparator = separator
    ? html`<div
        class="column-header-separator"
        style=${styleMap({
          borderTopWidth: separator.width,
          '--calendar-card-column-header-separator-width': separator.width,
          borderTopColor: ColorMix.floorColor(separator.color),
          borderTopStyle: 'solid',
        })}
      ></div>`
    : nothing;

  // No box of its own (display: contents), so the header is laid out as the day's own child.
  if (title && dayAdd) {
    return html`
      <div class="column-day-heading" role="heading" aria-level="2" aria-label=${title.name}>
        ${renderSharedDayHeader(
          date,
          config,
          language,
          isToday,
          weatherContent,
          null,
          hass,
          id,
          dayAdd,
        )}
      </div>
      ${after === nothing ? headerSeparator : html`${headerSeparator}${after}`}
    `;
  }

  const todayIndicator = renderTodayIndicator(config, isToday, 'inline');
  const hasInlineIndicator = todayIndicator !== nothing;
  const heading = dayAdd ? undefined : title;
  const button = dayAdd && {
    name: Activation.dayButtonName(dayAdd, dayAdd.timestamp) ?? nothing,
    describedBy: dayAdd.label && id ? id : nothing,
  };
  const stop = dayAdd?.stop === undefined || dayAdd.stop === dayAdd.timestamp ? '0' : '-1';
  const whole = dayAdd?.apart ? undefined : button;
  const apart = dayAdd?.apart ? button : undefined;
  const dateContent = renderDateContent(
    date,
    config,
    language,
    isToday,
    weatherContent,
    hass,
    'header',
  );

  return html`
    <div
      class=${whole ? 'column-day-header day-add-button' : 'column-day-header'}
      id=${dayAdd || heading ? nothing : (id ?? nothing)}
      role=${whole ? 'button' : nothing}
      tabindex=${whole ? stop : nothing}
      aria-label=${whole?.name ?? nothing}
      aria-describedby=${whole?.describedBy ?? nothing}
      .calendarCardDayAdd=${whole && dayAdd?.timestamp}
    >
      <div
        class=${classMap({
          'column-date-content': true,
          'with-today-indicator': hasInlineIndicator,
          'with-today-tile': isTileIndicator(config),
          'day-opens-apart': apart !== undefined,
        })}
        id=${heading?.id ?? (whole && id ? id : nothing)}
        role=${heading ? 'heading' : apart ? 'button' : nothing}
        tabindex=${apart ? stop : nothing}
        aria-label=${heading?.name ?? apart?.name ?? nothing}
        aria-labelledby=${heading?.ids ?? nothing}
        aria-level=${heading ? '2' : nothing}
        .calendarCardDayAdd=${apart && dayAdd?.timestamp}
      >
        ${todayIndicator}
        ${
          // The date alone describes the day's events, not the button's name around it.
          apart
            ? html`<div class="day-date-words" id=${id ?? nothing}>${dateContent}</div>`
            : dateContent
        }
      </div>
    </div>
    ${after === nothing ? headerSeparator : html`${headerSeparator}${after}`}
  `;
}

/**
 * Render one day's week-number cell.
 *
 * The class name is shared with column view for the same reason as the day-header
 * classes in {@link renderSharedDayHeader}: it was named before grid view reused it.
 *
 * @param weekNumber Week number for this day, or null when unavailable
 * @param visible Whether this column is the one that shows the number
 * @param gridColumn One-based CSS grid column line for the cell
 * @returns Rendered week-number cell
 */
export function renderDayWeekNumber(
  weekNumber: number | null | undefined,
  visible: boolean,
  gridColumn: number,
): TemplateResult {
  return html`
    <div
      class="column-week-number"
      style=${styleMap({
        gridColumn: String(gridColumn),
        gridRow: '1',
        ...(visible ? {} : { visibility: 'hidden' }),
      })}
    >
      <div class="week-number">${weekNumber ?? ''}</div>
    </div>
  `;
}

/**
 * The color a week separator is drawn in while `week_separator_color` is unset: the week-number
 * pill's background, so a separator and the pill beside it are one color in every view.
 *
 * That background is the one set for the pill or, unset, today's tile's wash, which the
 * stylesheet declares on `ha-card` as `--calendar-card-today-indicator-wash` wherever it can mix
 * one. Without color-mix() neither is there, and the separator takes the pill's gray floor.
 */
export const WEEK_MARK_COLOR =
  'var(--calendar-card-week-number-bg-color, var(--calendar-card-today-indicator-wash, rgba(128, 128, 128, 0.31)))';

/**
 * The week-number pill's number color, the chain `.week-number` reads in the stylesheet, given
 * to a separator drawn in {@link WEEK_MARK_COLOR} as its own color. A background written with
 * currentColor resolves it where it is drawn, so without this a separator would mix the text
 * color where the pill beside it mixes its number's. A separator has no text of its own.
 */
export const WEEK_MARK_INK =
  'var(--calendar-card-week-number-color, var(--calendar-card-week-number-fill-ink, var(--calendar-card-week-number-ink-floor, var(--calendar-card-today-indicator-ink, var(--primary-text-color)))))';

/**
 * The color to draw a week separator in.
 *
 * @param config Card configuration, already resolved for the view
 * @returns `week_separator_color`, or the pill's background where that is unset or not text
 */
export function weekSeparatorColor(config: Types.Config): string {
  return Config.weekMarkColor(config.week_separator_color) ?? WEEK_MARK_COLOR;
}

/**
 * The color property a week separator takes, so that it resolves currentColor as the pill does.
 *
 * @param config Card configuration, already resolved for the view
 * @returns {@link WEEK_MARK_INK} while `week_separator_color` is unset, otherwise `undefined`
 */
export function weekSeparatorInk(config: Types.Config): string | undefined {
  return Config.weekMarkColor(config.week_separator_color) === undefined
    ? WEEK_MARK_INK
    : undefined;
}

/**
 * Whether today's indicator is the tile drawn behind the day number itself.
 *
 * The tile is the one style that is not an element of its own: it restyles the day number,
 * so `renderDateContent` draws it and {@link renderTodayIndicator} draws nothing.
 *
 * @param config Card configuration, already resolved for the view
 * @returns `true` when the configured indicator is `tile`
 */
export function isTileIndicator(config: Types.Config): boolean {
  return (
    Boolean(config.today_indicator) &&
    Helpers.getTodayIndicatorType(config.today_indicator) === 'tile'
  );
}

/**
 * The colors a date's weekday, day number and month take on their own, each `undefined` where the
 * card-wide option applies: a weekend's on a weekend, today's on today, and on today's tile a
 * deeper shade of the tile's own color for the number, unless one is named for it.
 *
 * These are written on the part itself, and the card-wide options reach it through the
 * stylesheet's custom properties (`.weekday`, `.day` and `.month`), where a theme can set them.
 * Which is which is decided by the option a color came from rather than by its value, so a
 * weekend color that names the card's own default still wins over a theme's.
 *
 * @param config Card configuration, already resolved for the view
 * @param isWeekendDay Whether the day is a weekend day
 * @param isToday Whether the day is today
 * @param todayTile Whether today's number sits on the tile
 * @returns The three colors, `undefined` where the day takes the card's own
 */
export function ownDateColors(
  config: Types.Config,
  isWeekendDay: boolean,
  isToday: boolean,
  todayTile: boolean,
): { weekday?: string; day?: string; month?: string } {
  let weekdayColor: string | undefined;
  let dayColor: string | undefined;
  let monthColor: string | undefined;

  if (isWeekendDay) {
    weekdayColor = config.weekend_weekday_color || undefined;
    dayColor = config.weekend_day_color || undefined;
    monthColor = config.weekend_month_color || undefined;
  }

  if (isToday) {
    weekdayColor = config.today_weekday_color || weekdayColor;
    // On the tile the digits take a deeper shade of the tile's own color (see
    // `.day.today-tile` in the stylesheet), unless the user named a color for them: today's,
    // or on a weekend the weekend one, which today's falls back to everywhere else too.
    const namedDayColor = config.today_day_color || (isWeekendDay && config.weekend_day_color);
    dayColor = namedDayColor || (todayTile ? 'var(--calendar-card-today-indicator-ink)' : dayColor);
    monthColor = config.today_month_color || monthColor;
  }

  return { weekday: weekdayColor, day: dayColor, month: monthColor };
}

/** A CSS-wide keyword, which a custom property takes for itself rather than passing it on. */
const CSS_WIDE_KEYWORD =
  /^\s*(?:inherit|initial|unset|revert|revert-layer)\s*(?:!\s*important\s*)?$/i;

/**
 * Whether a value is a CSS-wide keyword, alone or flagged `!important`.
 *
 * @param value An option's value
 * @returns `true` for `inherit`, `initial`, `unset`, `revert` and `revert-layer`
 */
export function isCssWideKeyword(value: unknown): boolean {
  return typeof value === 'string' && CSS_WIDE_KEYWORD.test(value);
}

/**
 * A card-wide date or title option, where it still has to be written on the part itself; every
 * other value reaches the part through its custom property, and this returns `undefined`.
 *
 * Two kinds cannot travel through a custom property as written. A CSS-wide keyword is taken by
 * the property itself rather than passed on, so `initial` would leave the part unset where
 * written on it, it is the initial value (a `medium` font). And `!important` belongs to the
 * part's own declaration, where it has always been.
 *
 * @param value The option's value
 * @returns The value where it has to be written inline, otherwise `undefined`
 */
export function inlineCardValue(value: string | undefined): string | undefined {
  return typeof value === 'string' && (isCssWideKeyword(value) || /!\s*important\s*$/i.test(value))
    ? value
    : undefined;
}

/**
 * Today's and past days' own weight and fade for a date, each undefined where it sets none.
 *
 * @param config Card configuration, already resolved for the view
 * @param isToday Whether the day is today
 * @param isPast Whether the day is before today
 * @returns The weight and the opacity
 */
export function dateEmphasis(
  config: Types.Config,
  isToday: boolean,
  isPast: boolean,
): { weight: string | undefined; opacity: string | undefined } {
  return {
    weight:
      Config.toFontWeightCss(
        isToday ? config.today_date_font_weight : isPast ? config.past_date_font_weight : 'default',
      ) || undefined,
    opacity:
      isPast && config.past_date_opacity >= 0 && config.past_date_opacity < 100
        ? String(config.past_date_opacity / 100)
        : undefined,
  };
}

/**
 * A date part's inline style, holding only the declarations given a value, or no attribute at
 * all where it has none, so a day that departs from nothing carries no style of its own.
 *
 * @param declarations Property names mapped to values, `undefined` for none
 * @returns A style map, or `nothing`
 */
export function datePartStyle(declarations: Record<string, string | undefined>) {
  return Object.values(declarations).some((value) => value !== undefined)
    ? styleMap(declarations)
    : nothing;
}

function pairedMarker(config: Types.Config): 'dot' | 'pulse' | 'glow' | null {
  if (
    !config.today_indicator ||
    (config.date_vertical_alignment !== 'middle' && !config._dayLine?.anchorToday)
  ) {
    return null;
  }
  const type = Helpers.getTodayIndicatorType(config.today_indicator);
  if (type !== 'dot' && type !== 'pulse' && type !== 'glow') return null;
  const position = parseIndicatorPosition(config.today_indicator_position);
  if (
    !/^\+?0*15(?:\.0+)?%$/.test(position['inset-inline-start']) ||
    !/^\+?0*50(?:\.0+)?%$/.test(position.top)
  ) {
    return null;
  }

  return type;
}

/**
 * Render the contents of a date block: weekday, day number, optional month, and the already-rendered weather badge.
 *
 * @param date Date to display
 * @param config Card configuration
 * @param language Language code for translations
 * @param isToday Whether the date is today
 * @param weatherContent Already-rendered weather badge, or `nothing`
 * @param hass Home Assistant instance, whose country decides which days are the weekend,
 *   or its language when no country is set
 * @param place Where the block is drawn: the List's date column, or a Columns or Grid header
 * @returns Rendered date block contents
 */
export function renderDateContent(
  date: Date,
  config: Types.Config,
  language: string,
  isToday: boolean,
  weatherContent: TemplateResult | typeof nothing = nothing,
  hass?: Types.Hass | null,
  place: 'list' | 'header' = 'list',
): TemplateResult {
  const isWeekendDay = FormatUtils.isWeekendDate(date, hass);
  const { isPast } = classifyDay(date.getTime());

  // Today's and past days' own size, weight and fade. Sizes are scaled as text, as a calendar's
  // `text_scale` scales its events, so a keyword size scales from the size it is drawn at.
  // Unscaled, a part takes its size from the stylesheet, as it takes the card's own colors
  // (`ownDateColors`, `inlineCardValue`).
  const scale = dateScale(config, isToday, isPast);
  const size = (value: string): string | undefined =>
    scale === 1 ? inlineCardValue(value) : scaleDateSize(value, scale);
  const { weight, opacity } = dateEmphasis(config, isToday, isPast);

  const todayTile = isToday && isTileIndicator(config);
  const own = ownDateColors(config, isWeekendDay, isToday, todayTile);
  const weekdayColor = own.weekday ?? inlineCardValue(config.weekday_color);
  const dayColor = own.day ?? inlineCardValue(config.day_color);
  const monthColor = own.month ?? inlineCardValue(config.month_color);

  const translations = Localize.getTranslations(language);

  // In the language's own direction where the dashboard runs the other way: an abbreviation
  // ends in punctuation in several languages ("пон.", "ม.ค.", "ג'"), which a line running the
  // other way moves to the word's start.
  const mark = TextDirection.languageMark(language, hass);
  const weekday = TextDirection.inLanguageDirection(translations.daysOfWeek[Zone.day(date)], mark);
  const day = Zone.date(date);
  const month = TextDirection.inLanguageDirection(translations.months[Zone.month(date)], mark);
  const dayClass = todayTile ? 'day today-tile' : 'day';
  const dayStyle = {
    'font-size': size(config.day_font_size),
    color: dayColor,
    'font-weight': weight,
    opacity,
  };
  const calendar = Secondary.secondaryCalendarOf(config);
  const alternate =
    place === 'list' && calendar ? Secondary.secondaryDate(date, calendar, language, 'day') : null;
  const full =
    alternate && calendar ? Secondary.secondaryDate(date, calendar, language, 'full') : null;
  const inline = alternate && full ? { day: alternate.text, full } : null;
  const marker = inline && isToday ? pairedMarker(config) : null;

  // Prettier 3.9 would put the `${…}` below on lines of its own and re-indent the month
  // template inside it, which moves the whitespace beside its text node and with it the
  // list and column DOM snapshots.
  // prettier-ignore
  return html`
    <div
      class="weekday"
      style=${datePartStyle({
        'font-size': size(config.weekday_font_size),
        color: weekdayColor,
        'font-weight': weight,
        opacity,
      })}
    >
      ${weekday}
    </div>
    <div
      class=${inline ? `list-date-line${marker ? ' paired-marker' : ''}${marker === 'pulse' ? ' paired-pulse' : ''}` : dayClass}
      style=${inline ? 'position:relative' : datePartStyle(dayStyle)}
    >
      ${inline
        ? renderListDay(day, dayClass, dayStyle, todayTile, inline.day, inline.full.text, size(config.month_font_size), marker !== null)
        : day}
    </div>
    ${config.show_month
      ? html`
          <div
            class="month"
            style=${datePartStyle({
              'font-size': size(config.month_font_size),
              color: monthColor,
              'font-weight': weight,
              opacity,
            })}
          >
            ${month}
          </div>
        `
      : nothing}
    ${inline
      ? html`<span class="label-name">${inline.full.spoken ?? inline.full.text}</span>${weatherContent}`
      : place === 'header'
        ? withSecondaryDate(weatherContent, date, calendar, language, mark, opacity, () => size(config.month_font_size))
        : weatherContent}
  `;
}

function renderListDay(
  day: number,
  dayClass: string,
  dayStyle: Record<string, string | undefined>,
  todayTile: boolean,
  alternate: string,
  title: string,
  fontSize: string | undefined,
  besideMarker: boolean,
): TemplateResult {
  // The strut sizes the block from the Gregorian day, so the flex line's two font sizes
  // resolve independently. An alternate that wraps is clipped a line below the visible one.
  return html`<div
      style=${styleMap({
        position: 'absolute',
        inset: besideMarker ? undefined : '0',
        'inset-inline': besideMarker ? undefined : '-3px',
        display: 'flex',
        'flex-wrap': 'wrap',
        'align-items': 'baseline',
        'align-content': 'flex-start',
        'justify-content': 'center',
        'white-space': 'nowrap',
        'column-gap': '2px',
        'row-gap': '1em',
        overflow:
          typeof CSS !== 'undefined' && CSS.supports?.('overflow', 'visible clip')
            ? 'visible clip'
            : 'hidden',
      })}
    >
      <div
        class=${dayClass}
        style=${styleMap({
          ...dayStyle,
          // Start at the tile's ink width, growing back to its normal width where there is room.
          ...(todayTile
            ? {
                'margin-inline': '0',
                'inline-size': 'max-content',
                'min-inline-size': '1.1em',
                'max-inline-size': '1.45em',
                'padding-inline': '0.025em',
                flex: '1 0 auto',
              }
            : { flex: 'none' }),
        })}
      >
        <bdi>${day}</bdi>
      </div>
      <span
        class="secondary-date"
        aria-hidden="true"
        title=${title}
        style=${styleMap({
          flex: 'none',
          color: 'var(--secondary-text-color)',
          'font-size': fontSize ?? 'var(--calendar-card-font-size-month)',
          'font-weight': '400',
          'line-height': '1',
          opacity: dayStyle.opacity,
        })}
        >· <bdi>${alternate}</bdi></span
      >
    </div>
    <div
      aria-hidden="true"
      class="day"
      style=${styleMap({
        'font-size': dayStyle['font-size'],
        'line-height': todayTile ? '1.5' : '1',
        visibility: 'hidden',
      })}
    >
      &#8203;
    </div>`;
}

/**
 * A second date's text: drawn as written, and where assistive technology reads it otherwise (a
 * Hebrew date drawn in letters, read in digits), drawn hidden from it with the spoken form beside,
 * in the card's visually hidden `label-name`.
 *
 * @param secondary - The date as `Secondary.secondaryDate` writes it
 * @param mark - The card language's direction mark, where the dashboard runs the other way
 * @returns The text
 */
export function secondaryDateText(
  secondary: Secondary.SecondaryText,
  mark: TextDirection.LanguageMark,
): TemplateResult | string {
  const text = TextDirection.inLanguageDirection(secondary.text, mark);
  return secondary.spoken === undefined
    ? text
    : html`<span aria-hidden="true">${text}</span
        ><span class="label-name">${secondary.spoken}</span>`;
}

/**
 * The second date on the weekday's line of a Columns or Grid header, followed by its weather badge.
 * For a card that does not draw a second date, this returns the
 * badge it was handed, the very value the binding had before the option existed, so the date's
 * markup is the same node for node, Lit's own markers included. Its styles are its own, so the
 * card's stylesheet is the same with the option set or not.
 *
 * It starts the weekday's line's third track, above the weather badge, so it stays with its
 * own date rather than drift against the next column's weekday, and is cut short with an ellipsis
 * rather than wrap, so the header keeps its height.
 *
 * @param weatherContent - The date's weather badge, or `nothing`
 * @param date - The day
 * @param calendar - The second calendar, or `null` for none
 * @param language - Card language
 * @param mark - The card language's direction mark
 * @param opacity - The date's own fade, a past day's
 * @param fontSize - The month name's size where this day draws it at a scale of its own, asked only
 *   once a second date is drawn
 * @returns What the date's last binding draws
 */
export function withSecondaryDate(
  weatherContent: TemplateResult | typeof nothing,
  date: Date,
  calendar: ReturnType<typeof Secondary.secondaryCalendarOf>,
  language: string,
  mark: TextDirection.LanguageMark,
  opacity: string | undefined,
  fontSize: () => string | undefined,
): TemplateResult | typeof nothing {
  if (calendar === null) return weatherContent;
  const secondary = Secondary.secondaryDate(date, calendar, language, 'short');
  if (secondary === null) return weatherContent;
  const style = {
    color: 'var(--secondary-text-color)',
    'font-size': fontSize() ?? 'var(--calendar-card-font-size-month)',
    'font-weight': '400',
    opacity,
    'grid-row': '1',
    'grid-column': '3',
    'justify-self': 'start',
    'align-self': 'baseline',
    'min-width': '0',
    'max-width': '100%',
    overflow: 'hidden',
    'text-overflow': 'ellipsis',
    'white-space': 'nowrap',
    'line-height': '1',
  };
  return html`<div class="secondary-date" style=${styleMap(style)}>
      ${secondaryDateText(secondary, mark)}
    </div>
    ${weatherContent}`;
}

//-----------------------------------------------------------------------------
// EVENT LEAVES
//-----------------------------------------------------------------------------
/**
 * Render calendar label with support for text, emojis, images, and icons
 *
 * @param label - Label content from entity configuration
 * @param labelIconColor - Optional color for icon labels
 * @param labelType - Shape the entity configuration names, if it names one
 * @param alt - Text alternative for a picture label; `''` marks it as decorative
 * @param person - The Home Assistant person whose picture a picture label is, where it is one
 * @param quiet - Whether something beside it says its words, so it is read as decoration
 * @returns TemplateResult for the appropriate label type
 */
export function renderLabel(
  label: string | undefined,
  labelIconColor?: string,
  labelType?: Helpers.LabelType,
  alt = '',
  person?: string,
  quiet = false,
): TemplateResult | typeof nothing {
  if (!label) return nothing;

  const type = Helpers.resolveLabelType(label, labelType);
  if (type === 'none') return nothing;

  const styleAttr = labelIconColor ? `color: ${labelIconColor};` : nothing;

  if (type === 'icon') {
    return html`<ha-icon icon="${label}" class="label-icon" style=${styleAttr}></ha-icon>`;
  }

  if (type === 'image') {
    // Held as an avatar's picture is, so a view or a panel drawn anew finds it ready (backlog
    // item 850).
    holdPicture(label, person);
    return renderPicture(label, {
      className: 'label-image',
      alt,
      quiet,
      onError: markPictureFailed,
      onLoad: markPictureLoaded,
    });
  }

  const glyphClass = Helpers.isGlyphLabel(label)
    ? ' label-emoji'
    : type === 'tag'
      ? ' label-tag'
      : '';
  return html`<span class="calendar-label${glyphClass}" aria-hidden=${quiet ? 'true' : nothing}
    >${label}</span
  >`;
}

/**
 * Marks a picture label that could not load, which then gives up the square it is held in while
 * it loads (`.label-image` in the stylesheet) and is drawn as the browser draws a broken picture.
 * Held to the square, Chromium squeezed a person's name, the picture's alt text, into it in a
 * flex row.
 *
 * @param ev - The picture's `error` event
 */
function markPictureFailed(ev: Event): void {
  (ev.currentTarget as Element).setAttribute(PICTURE_FAILED, '');
}

/**
 * Clears the mark once a picture loads, as one given a new address may.
 *
 * @param ev - The picture's `load` event
 */
function markPictureLoaded(ev: Event): void {
  (ev.currentTarget as Element).removeAttribute(PICTURE_FAILED);
}

/**
 * The person a calendar's one label is the picture of, where it is written as one: the label
 * {@link renderLabel} draws from `entityLabel`, which `resolveEntityLabel` turned into the
 * person's picture, a list naming one person among other parts included. A list naming two
 * cannot say whose the drawn one is, and its picture is held as written.
 *
 * @param matched - The calendar's entry
 * @returns The person's entity id, or undefined
 */
function labelPerson(matched: Types.EntityConfig | undefined): string | undefined {
  const people = Helpers.labelParts(matched?.label).filter(PersonPictures.isPersonEntityId);
  return people.length === 1 ? people[0] : undefined;
}

/** Set on a picture label that failed to load (`markPictureFailed`). */
export const PICTURE_FAILED = 'data-label-failed';

/**
 * An event's label run on a line one line of text high, a Month line's or a banner's: every
 * contributing calendar's label for a merged duplicate, and a label written as a list, as a row
 * draws them (`renderEventTitle`), else its calendar's one label; `nothing` where none draws.
 * `mergedLabels` is set only where there are two to draw.
 *
 * @param parts - The event's shared content
 * @param matched - Its calendar's entry, for the label's icon color and shape
 * @param hass - Connection whose template values are drawn
 * @param quiet - Whether `Presentation.lineNames` says its names, so the run is decoration
 * @returns The run, an array where it is several labels
 */
export function renderLabelRun(
  parts: Pick<
    EventContentParts,
    'mergedLabels' | 'entityLabel' | 'entityLabelAlt' | 'avatar' | 'moreAvatars'
  >,
  matched: Types.EntityConfig | undefined,
  hass?: Types.Hass | null,
  quiet = false,
): TemplateResult | TemplateResult[] | typeof nothing {
  const own = renderOwnLabelRun(parts, matched, hass, quiet);
  if (parts.avatar === undefined) return own;
  const avatars = drawAvatarRun(
    [parts.avatar, ...(parts.moreAvatars ?? [])],
    { className: 'row-avatar' },
    quiet,
  );
  return own === nothing ? avatars : [avatars, ...(Array.isArray(own) ? own : [own])];
}

/**
 * The calendar's own label run of {@link renderLabelRun}, without the avatar.
 *
 * @param parts - The event's shared content
 * @param matched - Its calendar's entry
 * @param hass - Connection whose template values are drawn
 * @param quiet - Whether something beside it says its words
 * @returns The run
 */
function renderOwnLabelRun(
  parts: Pick<EventContentParts, 'mergedLabels' | 'entityLabel' | 'entityLabelAlt'>,
  matched: Types.EntityConfig | undefined,
  hass: Types.Hass | null | undefined,
  quiet: boolean,
): TemplateResult | TemplateResult[] | typeof nothing {
  if (parts.mergedLabels) {
    const drawn = parts.mergedLabels
      .map((entry) =>
        renderLabel(entry.value, entry.iconColor, entry.type, entry.alt, entry.person, quiet),
      )
      .filter((label): label is TemplateResult => label !== nothing);
    return drawn.length > 0 ? drawn : nothing;
  }
  return renderLabel(
    parts.entityLabel,
    TemplateValues.colorOf(matched?.label_icon_color, hass),
    matched?.label_type,
    parts.entityLabelAlt,
    labelPerson(matched),
    quiet,
  );
}

/** Label shapes that give way to a one-line entry's title, after its tags (A24). */
const GIVING_SHAPES: ReadonlySet<Helpers.LabelType> = new Set(['tag', 'icon', 'image']);

/**
 * Whether a one-line entry leads with what gives way to its title (`utils/month-line-fit.ts`): an
 * avatar, a tag, or an icon or picture label.
 *
 * @param parts - The line's content
 * @param matched - Its calendar's entry, for its own label's shape
 * @returns True where it does
 */
export function givesWay(
  parts: EventContentParts,
  matched?: Pick<Types.EntityConfig, 'label_type'>,
): boolean {
  if (parts.avatar !== undefined) return true;
  if (parts.mergedLabels) {
    return parts.mergedLabels.some((label) =>
      GIVING_SHAPES.has(Helpers.resolveLabelType(label.value, label.type)),
    );
  }
  return (
    parts.entityLabel !== undefined &&
    GIVING_SHAPES.has(Helpers.resolveLabelType(parts.entityLabel, matched?.label_type))
  );
}

/**
 * The names a row says of whose it is that nothing it draws says, for a screen reader: text nothing
 * shows, ahead of its labels and its title, worded as Grid's accessible names are, each name
 * isolated for direction, joined by a comma.
 *
 * @param names - The names, from `EventContentParts.hiddenLabelNames` or `Presentation.lineNames`
 * @returns The hidden text, or `nothing` where there is none
 */
export function renderHiddenLabelNames(names?: string[]): TemplateResult | typeof nothing {
  if (!names?.length) return nothing;
  const words = `${names.map((name) => `\u2068${name}\u2069`).join(', ')}, `;
  return html`<span class="label-name">${words}</span>`;
}

/**
 * Content with the hidden names ahead of it, or the content itself where there are none, so a row
 * that draws every name keeps the very markup it had.
 *
 * @param names - The names, from `EventContentParts.hiddenLabelNames` or `Presentation.lineNames`
 * @param content - What the names go ahead of
 * @returns The content, with the names ahead of it where there are any
 */
export function withHiddenLabelNames<T>(
  names: string[] | undefined,
  content: T,
): T | TemplateResult {
  return names?.length ? html`${renderHiddenLabelNames(names)}${content}` : content;
}

/**
 * A calendar's label inside an all-day title pill, every part in the order it is written, ahead
 * of the title: an icon cut out of a circle in the pill's ink, a picture cropped to the same
 * circle, and an emoji or words as text of the pill. `label_icon_color` and `label_image_size`
 * do not reach it; the pill's own colors and size decide every part.
 *
 * @param run - The label parts, in drawing order
 * @param quiet - Whether something beside the title says their words
 * @returns The parts, or `nothing` for a run that draws none
 */
function renderPillLabels(
  run: readonly Types.ResolvedLabel[],
  quiet: boolean,
): TemplateResult | typeof nothing {
  const parts = run.flatMap((entry): TemplateResult[] => {
    const type = Helpers.resolveLabelType(entry.value, entry.type);
    if (type === 'none') return [];
    if (type === 'icon') {
      // Drawn twice, one over the other: underneath in the page's color, which is opaque, and on
      // top in the pill's ground, which need not be. See .pill-label-icon in styles.ts.
      return [
        html`<span class="pill-label-icon"
          ><ha-icon icon=${entry.value} class="pill-label-under" aria-hidden="true"></ha-icon
          ><ha-icon icon=${entry.value} class="label-icon"></ha-icon
        ></span>`,
      ];
    }
    if (type === 'image') {
      holdPicture(entry.value, entry.person);
      return [
        renderPicture(entry.value, {
          className: 'label-image pill-label-picture',
          alt: entry.alt ?? '',
          quiet,
        }),
      ];
    }
    const glyphClass = Helpers.isGlyphLabel(entry.value)
      ? ' label-emoji'
      : type === 'tag'
        ? ' label-tag'
        : '';
    return [
      html`<span class="calendar-label${glyphClass}" aria-hidden=${quiet ? 'true' : nothing}
        >${entry.value}</span
      >`,
    ];
  });
  if (parts.length === 0) return nothing;
  // One real space after the label, so a screen reader reads it and the title as two words; the
  // margins in styles.ts give the rest of the gap.
  // prettier-ignore
  return html`<span class="pill-labels">${parts} </span>`;
}

/**
 * Render an event title with optional label and weather data
 *
 * `aside` is `time_position: title`'s time row. Given one, the row draws the time after the title
 * in `.title-aside`, after list view's weather badge: at the end of the title's last line, which
 * wraps across the row, or, with `title_max_lines: 1` or `scroll_long_titles`, beside a title
 * kept to its line, where it scrolls with `scroll_long_titles` and otherwise ends in "…". Without
 * one the row is the markup every view drew before the option existed.
 */
function renderEventTitle(
  event: Types.CalendarEventData,
  config: Types.Config,
  entityLabel: string | undefined,
  weatherForecasts?: Types.WeatherForecasts,
  titlePill?: { accent: string; mode: Helpers.AlldayBadgeStyle; inheritsText: boolean },
  mergedLabels?: Types.ResolvedLabel[],
  titleWords = false,
  entityLabelAlt = '',
  hass?: Types.Hass | null,
  aside?: TemplateResult,
  avatar?: TemplateResult,
  avatarSize?: string,
  quiet = false,
): TemplateResult {
  const isEmptyDay = !!event._isEmptyDay;
  const showEmptyDayCheckmark = isEmptyDay && !event._isCustomEmptyText;
  // A calendar's own color is a governed field the card colors inline on the title rather than
  // through its custom property, so the sentinel has to be resolved here as well. Resolving it to
  // `undefined` drops the attribute, which hands the question back to `.event-title`'s own
  // `var(--calendar-card-color-event)` — and that is the property the event element has
  // just set to this calendar's accent. Emitting the literal string would work only by
  // accident, through the browser discarding an invalid declaration.
  const configuredTitleColor = event._matchedConfig?.color || config.event_color;
  const entityColor = isEmptyDay
    ? 'var(--calendar-card-empty-day-color)'
    : EntityColors.isAccentTextSentinel(configuredTitleColor)
      ? undefined
      : configuredTitleColor;
  // What the title is colored in inline: a calendar's own color, or the empty day's. `event_color`
  // reaches `.event-title` through `--calendar-card-color-event`; written inline as well, it hid
  // that property, and a rule on the title needed `!important`. It is written inline only where it
  // cannot travel through the property as written (`inlineCardValue`).
  const ownTitleColor = !isEmptyDay && Boolean(event._matchedConfig?.color);
  const titleInk = isEmptyDay || ownTitleColor ? entityColor : inlineCardValue(entityColor);

  const labelIconColor = TemplateValues.colorOf(event._matchedConfig?.label_icon_color, hass);
  const labelType = event._matchedConfig?.label_type;

  const titleString = showEmptyDayCheckmark ? `✓ ${event.summary}` : event.summary;
  // A title with a time beside it wraps across the row, and the time ends its last line; see
  // `Helpers.titleBesideTimeLayout`. With `title_max_lines: 1` it is kept to one line instead:
  // the time takes the line's end and the title has the rest, cut with "…" where it is too long,
  // as a scrolling title is under reduced motion. Only `scroll_long_titles` moves it.
  const besideLayout = aside !== undefined ? Helpers.titleBesideTimeLayout(config) : undefined;
  const oneLineTitle = Boolean(config.scroll_long_titles) || besideLayout === 'line';
  const titleMoves = Boolean(config.scroll_long_titles);
  // No whitespace inside the word spans, and the spaces between them stay text: joined, the
  // pieces are the title exactly, so its text content does not change.
  //
  // 🚨 The one inline wrapper is what keeps those spaces on screen. `.event-title` is a
  // `-webkit-box`, and with no line clamp in force Chrome lays that out as the legacy
  // flexbox, which drops whitespace between its children: words sitting directly inside it
  // rendered as "Homeoffice" on every unlabeled title. Inside one inline child they are
  // ordinary inline content again. A labeled title hid this, because the label makes the
  // title itself inline.
  //
  // The words take the title's own direction from `.event-title`, below. Inline-blocks
  // are ordered by the direction of the line around them, so on a right-to-left dashboard
  // an English title read "landlord with Call" until something said which way its words
  // run.
  //
  // A run in a script written without spaces gets an inline element of its own. It breaks
  // between characters exactly as bare text does, and the element is what lets the title
  // cut hide it: a cut on the word before such a run has to take the run out too, or the
  // run's text keeps the line going after the ellipsis. See cutGridTitleLines.
  const titleText =
    titleWords && !oneLineTitle
      ? html`<span class="title-words"
          >${splitTitleWords(titleString ?? '').map((segment) =>
            segment.kind === 'word'
              ? html`<span class="title-word">${segment.text}</span>`
              : segment.kind === 'text'
                ? html`<span class="title-run">${segment.text}</span>`
                : segment.text,
          )}</span
        >`
      : titleString === undefined
        ? titleString
        : keepEmojiWithWord(titleString);

  // The pill is nested INSIDE `.event-title` rather than replacing it, and that placement is
  // what makes the `neutral` treatment mean the right thing here.
  //
  // `neutral` is defined as `color: inherit`, so what it resolves to is decided entirely by
  // what it is nested in -- and its wash is currentColor at 14% alpha, so the ground follows
  // the ink. In the time row it inherits the time color, which is the whole point of that
  // treatment: the row's own ink in a capsule of itself. Put the pill inside `.event-title` and
  // it inherits the TITLE color -- `event_color`, or this calendar's own `color` override -- so
  // the treatment keeps its meaning at both positions without either needing a rule of its own.
  //
  // Nesting is also the only arrangement that works at all. `.event-title` carries a calendar's
  // own color as an inline style, and an inline style beats any class selector -- so putting the
  // pill classes ON that element would let the inline color override `--badge-ink` and every
  // treatment but the text source would silently render in the title color.
  //
  // 🚨 The text source publishes the title's color as `--badge-source` rather than letting
  // the stylesheet read `currentColor`, and that is not redundant with inheriting it. The
  // pill's own `color` is what the treatments SET, so a `currentColor` inside any other
  // property reads the color the treatment just wrote instead of the one the row had.
  // Three treatments get away with it because they set `color` to the inherited value
  // anyway; `filled` deliberately does not, and its ground would come out as its own ink.
  // A token settled before the treatment runs has no such ordering.
  const pillClass = titlePill
    ? `allday-title-pill allday-pill-${titlePill.mode}` +
      (titlePill.inheritsText ? ' allday-source-text' : '')
    : '';
  const pillStyle = titlePill
    ? `--calendar-card-event-accent: ${titlePill.accent};` +
      (titlePill.inheritsText ? ` --badge-source: ${entityColor};` : '')
    : '';

  // A merged row answers for every calendar that contributed a copy, so it draws each of
  // their labels, in `entities` order, with nothing inserted between them — the 4px gap is
  // the inline-end margin every label kind already carries. A label written as a list draws
  // its parts the same way. The branch is behavioral rather than defensive: `mergedLabels` is
  // undefined unless there are two labels to draw, so a merge whose winner carries none
  // renders as it always has.
  //
  // A title pill takes the whole run inside it instead, ahead of the title; see
  // `renderPillLabels`. Nothing is drawn before such a title, so it takes the unlabeled markup
  // below, as a pilled title without a label always has.
  const ownLabels = titlePill
    ? nothing
    : mergedLabels
      ? mergedLabels.map((entry) =>
          renderLabel(entry.value, entry.iconColor, entry.type, entry.alt, entry.person, quiet),
        )
      : entityLabel
        ? renderLabel(
            entityLabel,
            labelIconColor,
            labelType,
            entityLabelAlt,
            labelPerson(event._matchedConfig),
            quiet,
          )
        : nothing;
  // The profile's avatar leads the calendar's own label (backlog item 821); a row without one
  // keeps the very binding it had.
  const labels =
    avatar === undefined || titlePill
      ? ownLabels
      : [avatar, ...(Array.isArray(ownLabels) ? ownLabels : [ownLabels])];
  // Asked of what renders rather than of the configuration: a label whose type resolves to
  // `none` draws nothing, and its title takes the unlabeled markup below.
  const hasCalendarLabel = Array.isArray(labels)
    ? labels.some((label) => label !== nothing)
    : labels !== nothing;
  // A private event's Private follows a lock, drawn last in the label run, beside the title, so
  // every view lays it out as it does an icon label. In the title's color, which the label run
  // around it does not take. In a title pill it follows the label inside the pill, in the pill's
  // own ink.
  const lock =
    event._privateTitle && !titlePill
      ? PrivateLock.renderRowLock(titleInk ?? 'var(--calendar-card-color-event)')
      : nothing;
  const hasLabel = hasCalendarLabel || lock !== nothing;

  const pillRun: Types.ResolvedLabel[] =
    mergedLabels ??
    (entityLabel ? [{ value: entityLabel, type: labelType, alt: entityLabelAlt }] : []);
  const pillLead = titlePill
    ? [
        avatar ?? nothing,
        renderPillLabels(pillRun, quiet),
        event._privateTitle ? PrivateLock.renderRowLock() : nothing,
      ]
    : nothing;

  // prettier-ignore
  const titleContent = titlePill
    ? html`<span
        class=${pillClass}
        style=${pillStyle}
        >${pillLead}${titleText}</span
      >`
    : titleText;

  // `scroll_long_titles` forces the title onto a single line so it can scroll horizontally
  // when it overflows. That mode and `title_max_lines` are mutually exclusive by nature —
  // you cannot scroll one line horizontally and wrap it to N lines at once — so scrolling
  // wins: the extra classes here switch `.event-title` from the wrapping/-webkit-box clamp
  // (see the note on --calendar-card-title-display in styles.ts) to a single-line clip, and
  // whatever `title_max_lines` is set to is ignored for that event. When the option is off,
  // both branches below are byte-identical to the historical markup so no snapshot moves.
  //
  // The text is wrapped in `.event-title-scroll` only when the title can move: `.event-title`
  // is the fixed-width clip viewport and the inner span is the full-width element the
  // measurement step (in calendar-card-pro.ts) animates once it confirms real overflow. A title
  // kept to one line beside the time without `scroll_long_titles` has the viewport and no inner
  // span, so nothing in it can move and its ellipsis is all it ever shows. The span is inline
  // while still, so its absence draws the same title.
  const titleInner = titleMoves
    ? html`<span class="event-title-scroll">${titleContent}</span>`
    : titleContent;

  const titleClass = `event-title ${isEmptyDay ? 'empty-day-title' : ''}${
    oneLineTitle ? `${isEmptyDay ? ' ' : ''}title-scrollable` : ''
  }`;
  const titleStyle = titleInk === undefined ? nothing : `color: ${titleInk}`;

  // 🚨 On `.event-title`, not on `.title-words` inside it, and never on both. A grid title
  // cut to one line ends where its *block* ends, so a title running against the dashboard
  // (Hebrew on an English one, English on a Hebrew one) lost its beginning: Chromium showed
  // "… הצוות", the end of the title, and WebKit, measuring the first letter at zero width,
  // blanked it. Giving the block the title's direction moves the cut to the title's own
  // end. It has to move rather than be copied, because `dir="auto"` skips any descendant
  // carrying a `dir` of its own: with both set the outer element finds no letters, resolves
  // to left-to-right, and blanks Hebrew on a Hebrew dashboard instead. Alignment stays on
  // the dashboard's side; see the matching rule in styles.ts.
  //
  // A title kept to one line takes its own direction as well, for the same reason: the crop and
  // the ellipsis fall at the end of the box's direction, so on a right-to-left dashboard an
  // English title showed its last words, and a Hebrew title on an English one its end. Named
  // by the card, as the capped title's line below is, rather than `auto`: `auto` reads a title
  // with no letter in it, a time or an emoji, as left-to-right, where this leaves it the
  // dashboard's. The empty-day line is left as it was.
  const titleDir = oneLineTitle
    ? isEmptyDay
      ? nothing
      : (titleDirection(event.summary ?? '') ?? nothing)
    : titleWords
      ? 'auto'
      : nothing;

  // A list or column title cut by `title_max_lines` lays out its whole line, labels included,
  // in its own direction. The clamp puts its "…" at the end of the line in the direction of
  // the box it clamps, so a title running against the dashboard (English on a Hebrew one,
  // Hebrew on an English one) ended in "…" at its own start and lost its first letters, in
  // Chromium, WebKit and Firefox alike, at one line and at three. Only the whole line's
  // direction moves the "…": the title's own, through `dir="auto"` as grid has it, does not
  // once a label shares the line. So the label leads the title in the title's own reading
  // order on such a line, and the stylesheet keeps the line on the dashboard's side.
  // Unclamped titles, the empty-day line and grid, which cuts its titles itself, are left as
  // they were; so is the dir attribute on a title in the dashboard's direction, which moves
  // nothing. A title beside the time cut at a limit of two or more takes it as well, and the
  // stylesheet keeps the time on the dashboard's side of it.
  const summaryDir =
    !titleWords && !oneLineTitle && !isEmptyDay && config.title_max_lines > 0
      ? (titleDirection(event.summary ?? '') ?? nothing)
      : nothing;

  // `label_image_size`, written only where the calendar sets it: a picture label's height and its
  // hanging indent read it, and fall back to the text's height without it (see `.label-image` in
  // styles.ts). From the row's own entry, so a merged row's pictures take the size of the calendar
  // listed first among them, as its `text_scale` does.
  const labelImageSize = hasCalendarLabel
    ? EventUtils.getEntitySetting(event._entityId, 'label_image_size', config, event)
    : undefined;
  // The profile's `avatar_size` the same way, on the summary, so the avatar and the title's hanging
  // indent after it read one size (identity-styles.ts).
  const summaryStyle =
    labelImageSize || avatarSize
      ? [
          labelImageSize && `--calendar-card-label-image-size: ${labelImageSize}`,
          avatarSize && `--ccp-avatar-size: ${avatarSize}`,
        ]
          .filter(Boolean)
          .join('; ')
      : nothing;

  // 🚨 No whitespace between the last label and the title, and none inside the title before
  // its text, wherever a label is drawn. Lit keeps both as text nodes, and inline layout
  // collapses them into one visible word space after the label: about 3px on top of the
  // label's own 4px margin, so the title sat 7px from a picture or icon while the time sat
  // 4px from its clock. The list and column hanging indent budgets the label plus exactly
  // that 4px, so the same space also left every wrapped line 3px short of the first glyph.
  //
  // An unlabeled title keeps the historical shape, byte for byte. Nothing sits before it,
  // so its leading space starts a line and collapses to nothing, and the list and column
  // DOM snapshots pin the whitespace inside the title as text.
  //
  // The directive guards that second branch. Without it Prettier folds the template onto
  // one line, turning its whitespace into single spaces that the snapshots then disagree
  // with; delete it, run npm run format and then npm test to see it.
  // prettier-ignore
  const title = hasLabel
    ? html`${lock === nothing ? labels : [labels, lock]}<span class=${titleClass} style=${titleStyle} dir=${titleDir}>${titleInner}</span>`
    : html`<span
          class=${titleClass}
          style=${titleStyle}
          dir=${titleDir}
        >
          ${titleInner}
        </span>`;

  // The title line of `time_position: title` kept to one line: the title, then the badge and the
  // time together in `.title-aside`, which the stylesheet caps so the title keeps the rest. No
  // directive here: every element in this template is a flex container, which draws none of the
  // whitespace between its children, so Prettier may lay the template out as it likes.
  if (aside && oneLineTitle) {
    return html`
      <div class="summary-row">
        <div class="summary summary-scroll" style=${summaryStyle}>${title}</div>
        <div class="title-aside">
          ${renderEventWeather(event, config, weatherForecasts)}${aside}
        </div>
      </div>
    `;
  }

  // A wrapping title beside the time: the title wraps across the row, and `.title-room`, an empty
  // float the size of the time, ends its text, on its last line where it fits there and on a line
  // of its own where it does not. The badge and the time are placed over it, from `.title-aside`
  // beside `.summary`, so their sizes are measured against the card's text as they are on one
  // line, rather than against the title's. The card measures the time and sizes the room to it;
  // see `TitleFit.fitTitlesBesideTime`. `title-capped` marks a `title_max_lines` of two or more,
  // which the card cuts the same way. Nothing between the title and the room: a space there is
  // text on the title's last line. `.title-strut` opens the time's box with a word joiner at the
  // title's size, which puts the box's baseline where the title's is and lets the card measure
  // whether the time moved it.
  // prettier-ignore
  if (aside) {
    return html`
      <div class="summary-row title-wrap${besideLayout === 'cap' ? ' title-capped' : ''}">
        <div class="summary" dir=${summaryDir} style=${summaryStyle}>${title}<span class="title-room"></span></div>
        <div class="title-aside">
          <span class="title-strut" aria-hidden="true">\u2060</span>${renderEventWeather(event, config, weatherForecasts)}${aside}
        </div>
      </div>
    `;
  }

  // Prettier pulls `${title}` up beside the tags around it, and the list and column DOM
  // snapshots record the whitespace that separates the summary from its title. The same
  // experiment as above shows it.
  // prettier-ignore
  return html`
    <div class="summary-row">
      <div class="summary${oneLineTitle ? ' summary-scroll' : ''}" dir=${summaryDir} style=${summaryStyle}>
        ${title}
      </div>
      ${renderEventWeather(event, config, weatherForecasts)}
    </div>
  `;
}

/**
 * Whether this event gets a weather badge: the card draws weather beside events, and the
 * calendar the event came from has not turned it off with `show_weather: false`. A merged
 * duplicate answers for the calendar listed first among its sources, whose block it carries.
 */
function hasEventWeather(config: Types.Config, event: Types.CalendarEventData): boolean {
  return (
    Weather.showsEventWeather(config.weather) &&
    EventUtils.getEntitySetting(event._entityId, 'show_weather', config, event) !== false
  );
}

/**
 * Render weather information for an event
 *
 * @param event Event the badge describes
 * @param config Card configuration
 * @param weatherForecasts Fetched forecasts, if any
 * @param placement Where the badge is being placed. `'title'` is the list view's inline
 *   badge inside the summary row; `'row'` is the line of its own Columns and Grid draw, and List
 *   with `weather.event.own_line`, which always shows the icon and localizes the condition text.
 * @param hass Home Assistant instance, used only to localize the condition text
 * @returns Rendered badge, or an empty template when there is nothing to show
 */
export function renderEventWeather(
  event: Types.CalendarEventData,
  config: Types.Config,
  weatherForecasts?: Types.WeatherForecasts,
  placement: 'title' | 'row' = 'title',
  hass?: Types.Hass | null,
): TemplateResult {
  const content = eventWeatherContent(event, config, weatherForecasts, placement, hass);
  if (!content) return html``;
  const { forecast, showIcon, showTemp, showUvIndex, conditionText } = content;

  // prettier-ignore
  return html`
    <div class="event-weather">${
      showIcon ? html`<ha-icon .icon=${forecast.icon}></ha-icon>` : nothing
    }<span class="event-weather-text">${
      showTemp
        ? html`<span>${forecast.temperature}°</span>`
        : nothing
    }${
      showUvIndex
        ? html`<span class="weather-uv-index">UV${forecast.uv_index}</span>`
        : nothing
    }${
      conditionText
        ? html`<span class="weather-condition">${conditionText}</span>`
        : nothing
    }</span></div>
  `;
}

/** Resolve shared weather content for the badge and Grid's unclipped accessible event name. */
export function eventWeatherContent(
  event: Types.CalendarEventData,
  config: Types.Config,
  weatherForecasts?: Types.WeatherForecasts,
  placement: 'title' | 'row' = 'title',
  hass?: Types.Hass | null,
) {
  const showEventWeather = hasEventWeather(config, event);

  if (!showEventWeather || !weatherForecasts?.hourly) {
    return null;
  }

  if (event.end?.dateTime) {
    const now = new Date();
    const eventEndTime = Zone.parse(event.end.dateTime);

    if (eventEndTime < now) {
      return null;
    }
  }

  const eventConfig = config.weather?.event || {};

  const forecast = Weather.findForecastForEvent(
    event,
    weatherForecasts.hourly,
    weatherForecasts.daily,
    eventConfig.daily_forecast_fallback !== false,
  );

  if (!forecast) {
    return null;
  }

  const showConditions = eventConfig.show_conditions !== false;
  const showTemp = eventConfig.show_temp !== false;
  const showUvIndex =
    eventConfig.show_uv_index === true &&
    forecast.uv_index !== undefined &&
    forecast.uv_index >= (eventConfig.uv_index_threshold ?? 0);

  const ownRow = placement === 'row';
  const showIcon = ownRow || showConditions;
  const conditionText =
    ownRow && showConditions
      ? Weather.formatCondition(hass, config.weather?.entity, forecast.condition, config.language)
      : undefined;

  return { forecast, showIcon, showTemp, showUvIndex, conditionText };
}

/**
 * Locals that `renderEventContent` needs but must not recompute.
 */
export interface EventContentParts {
  eventTime: string;

  /**
   * The droppable trailing end time of `eventTime`, straight from
   * `FormatUtils.EventTimeParts.end` — see there for which shapes have one and why.
   * Rendered as its own element only where a view asks for it via `splitTimeEnd`.
   */
  eventTimeEnd?: string;

  /**
   * The duration that ends `eventTimeEnd` (`show_duration`), where grid keeps it after giving up
   * the end time before it (`grid-time-fit.ts`). Drawn as a span of its own inside the end only
   * where the end holds more than the duration.
   */
  eventTimeDuration?: string;

  /**
   * The all-day label to draw as its own badge, present only when `allday_badge` names a
   * treatment and the event is all-day. When set, `eventTime` holds only what follows the
   * label, which is empty for a single-day all-day event.
   *
   * Carries its own `lang` because the badge uppercases in CSS, and only a declared language
   * gets that right — Greek must lose its tonos in capitals.
   *
   * Carries its own `accent` because the badge's accent is not always the calendar's: a
   * custom `allday_badge_color` stands in for it. The row does hand the calendar's color down,
   * as `--calendar-card-event-accent-bar-color` for its accent bar, but that would be the
   * wrong color then. The badge republishes its own as a custom property on itself and the
   * stylesheet derives every color from it, so the derivation stays themeable and no event
   * that has no badge pays for the property.
   *
   * `inheritsText` is `allday_badge_color: text` — the one source whose color this side of
   * the render cannot name, because it differs per position. A custom color needs no flag:
   * it arrives as `accent` and is indistinguishable from one by the time it gets here.
   */
  allDayBadge?: {
    label: string;
    lang: string;
    accent: string;
    mode: Helpers.AlldayBadgeStyle;
    inheritsText: boolean;
    /** Whether the day of a trip follows it, which wraps before the badge is cut. */
    namesDay?: boolean;
  };

  /**
   * The pill to draw around the event title, present only when `allday_badge` names the
   * title position and the event is all-day.
   *
   * Carries no label: the pill wraps the title the row was going to draw anyway, so unlike
   * the time-row badge there is no text to hand it and no language to declare — the title is
   * the user's own words and is never uppercased.
   *
   * Carries its own `accent` for the same reason the time badge does: a custom
   * `allday_badge_color` stands in for the calendar's color, which the row hands its bar.
   */
  titlePill?: {
    accent: string;
    mode: Helpers.AlldayBadgeStyle;
    inheritsText: boolean;
  };

  eventLocation: string;

  /**
   * Icon for the location row: this calendar's `location_icon`, the Teams icon where the
   * location names a Teams meeting, or the default marker.
   *
   * Resolved by the container rather than here, so both views draw one answer — and so
   * that `renderEventContent` stays free of per-calendar config reads.
   */
  locationIcon: string;

  eventDescription: string;

  /**
   * The label drawn before the event title: this calendar's own, or the icon Home Assistant
   * holds for it where the label defers to Home Assistant. A label of one part only; a list of
   * two or more draws through `mergedLabels` instead.
   *
   * Resolved by the container for the same reason as `locationIcon` above — one answer for
   * both views, and no per-calendar config reads down here — and for one more that is
   * specific to it: substituting the icon needs `hass`, which the list view does not pass
   * into `renderEventContent` at all.
   */
  entityLabel: string | undefined;

  /**
   * Text alternative for `entityLabel` when it draws as a picture: the person's name for a
   * `person.…` label, `''` for any other picture. See `resolveLabelAlt`.
   */
  entityLabelAlt?: string;

  /**
   * Every label of a row that has two or more to draw: one run of the labels of each calendar
   * that contributed a copy of a merged duplicate, on a row `filter_duplicates` collapsed across
   * calendars that carry them, or each part of a label written as a list. See
   * `EventUtils.resolveMergedLabels`.
   *
   * 🚨 Kept beside `entityLabel` rather than replacing it, and **not** because an iterable
   * binding would disturb the DOM. That was the original justification here and it is
   * false: routing every single-label row through a one-element list was measured to leave
   * the whole unit suite green, snapshots included. What `undefined` buys is behavioral.
   * It is how a row says "no merge to draw", which sends it down the branch below and
   * leaves a merge involving an unlabeled winner rendering exactly as it does today,
   * rather than promoting the label of a calendar that lost.
   */
  mergedLabels?: Types.ResolvedLabel[];

  /**
   * The avatar of the profile whose calendar admitted the event, drawn ahead of its labels
   * (backlog item 821); absent where it has none, where `show_avatar: false` turns it off, and
   * on a row whose lane's header draws it.
   */
  avatar?: AvatarData;

  /** The profile's `avatar_size`, which a row's avatar is drawn at; a one-line entry ignores it. */
  avatarSize?: string;

  /**
   * The other profiles' avatars on a row that several calendars hold (`filter_duplicates`), after
   * the first, so the row shows every face it stands for, as its labels name every calendar.
   */
  moreAvatars?: AvatarData[];

  /**
   * Whose the event is, where the row draws no face or label that says it, and the words of a label
   * `show_labels: false` left out: for a screen reader only, so every event says whose it is.
   * `undefined` where the row says it all. Where it is set, it holds every name, and the row's
   * faces and labels are read as decoration. See `LabelNames.announce`.
   */
  hiddenLabelNames?: string[];

  shouldShowTime: boolean;

  countdownStr: string | null;

  /**
   * "Day 2 of 3", the progress bar's form on an event a day or more long, drawn in the
   * countdown's place wherever the row has no countdown, and exactly as the countdown is, in
   * every placement it has. Absent everywhere the card draws no counter, grid included.
   */
  dayCounter?: string | null;
  /**
   * Whether `countdownStr` counts up from a finished event, "13 days ago", rather than down to
   * one still to come. Drawn exactly as a countdown is, in every placement, with `count-up`
   * beside `time-countdown` so a theme can tell the two apart.
   */
  countUp?: boolean;
  /**
   * Whether `countdownStr` says how long an event under way has left, "47 min left"
   * (`show_time_left`). Drawn as a countdown is, in every placement, with `time-left` beside
   * `time-countdown`. Where the progress bar shares the time row with it, the two are drawn in
   * one box, so they move to the next line together.
   */
  timeLeft?: boolean;

  progressPercentage: number | null;

  /**
   * The localized "Now" drawn before the time of an event that is under way, or `null`.
   *
   * Set by `buildEventPresentation` from `show_now_indicator`; grid clears it in
   * `gridTimedEventContentParts`, because its now line already says the same thing.
   */
  nowLabel?: string | null;

  /**
   * The mark the row's own words are drawn between: its time and its countdown, where the card's
   * language runs against the dashboard. `''` or absent everywhere else, which draws them as they
   * always were. See `TextDirection.languageMark`.
   */
  languageMark?: TextDirection.LanguageMark;
}

/**
 * Per-view choices `renderEventContent` cannot derive for itself.
 */
export interface EventContentOptions {
  weatherForecasts?: Types.WeatherForecasts;
  /** Whether the row is one line of text high, a Grid block's, whose avatar takes the line's size. */
  smallAvatar?: boolean;
  /**
   * Where the event weather badge goes. `'title'` uses the summary row; `'row'`
   * gives the badge its own row beneath the time, as Columns and Grid always do and List does
   * with `weather.event.own_line`.
   */
  weatherPlacement?: 'title' | 'row';
  /**
   * Where the progress bar goes. `'inline'` keeps it on the time row; `'row'`
   * gives it a dedicated row.
   */
  progressPlacement?: 'inline' | 'row';
  /**
   * Where the countdown goes. `'trailing'` keeps it at the end of the time row;
   * `'text'` folds it into the time text.
   */
  countdownPlacement?: 'trailing' | 'text';
  /** Move a folded countdown to the next line whole whenever the phrase fits there. */
  keepCountdownTogether?: boolean;
  /**
   * Home Assistant instance, used only to localize the condition text the own-row weather placement can carry. Absent for the title placement, which has no words.
   */
  hass?: Types.Hass | null;
  /**
   * Whether the row is drawn for the eye alone, its name said beside it, as a Grid block's is: its
   * faces and its labels say nothing then. Hidden with the row, they were still read
   * after the name in Chromium, which looks for names inside what is hidden.
   */
  silent?: boolean;
  /**
   * Whether the droppable end time is drawn as its own element rather than as part of one
   * text node. Grid only, and not a styling preference: the grid measures this row and
   * degrades it, and CSS cannot hide half of a text node.
   *
   * The two views that leave it off get byte-identical markup to before, which is the
   * point — a list row has no bottom edge standing in for the end time, so there the end
   * is not droppable and the element would be dead weight.
   */
  splitTimeEnd?: boolean;
  /**
   * Draw each word of the title as its own element, so the title wraps only at spaces and a
   * word too wide for the block is cut with an ellipsis instead of broken. Grid sets this for
   * its timed blocks, which can be narrower than one word; list and column rows are never
   * that narrow, so their markup stays a single text node. Ignored while
   * `scroll_long_titles` is on, because a scrolling title is one line that moves rather
   * than wraps. See `splitTitleWords`.
   */
  titleWords?: boolean;
  /**
   * Draw the web addresses in the location and the description as links (`open_links`). List
   * and column set it from `rowLinksOn`; grid never does, because its blocks draw their words
   * for the eye only. Rows holding no link draw their text exactly as they do without it.
   */
  links?: boolean;
  /**
   * Where the time row goes (`time_position`): `'below'` under the title, which is the markup
   * every view drew before the option existed, or `'title'` at the end of the title's line, on a
   * row with a time or a countdown, where it stays at any width. In that mode the countdown folds
   * into the time text and the progress bar takes a row of its own, whatever the two placements
   * above ask for. List and column pass their resolved value; grid never does, because its blocks
   * fit their own rows, and this function never reads the option from `config`.
   */
  timePosition?: Helpers.TimePosition;
}

/**
 * Text and links for a location or a description: each link a real `<a>` through Lit
 * bindings, so no event text becomes markup, opening in a new tab with no opener and no
 * referrer. The words stay exactly as the row shows them.
 *
 * @param pieces - The row's text as pieces
 * @returns The pieces, drawn
 */
function renderLinkedText(pieces: ReadonlyArray<Links.TextPiece>): unknown[] {
  return pieces.map((piece) =>
    'href' in piece
      ? html`<a class="event-link" href=${piece.href} target="_blank" rel="noopener noreferrer"
          >${piece.text}</a
        >`
      : piece.text,
  );
}

/**
 * Render the body of a single event: title row, time, location and description.
 *
 * @param event Event to render
 * @param config Card configuration
 * @param parts Pre-computed locals from the container - see `EventContentParts`
 * @param options Per-view placement choices - see `EventContentOptions`
 * @returns Rendered event body
 */
export function renderEventContent(
  event: Types.CalendarEventData,
  config: Types.Config,
  parts: EventContentParts,
  options: EventContentOptions = {},
): TemplateResult {
  const {
    weatherForecasts,
    weatherPlacement = 'title',
    progressPlacement: requestedProgressPlacement = 'inline',
    countdownPlacement: requestedCountdownPlacement = 'trailing',
    keepCountdownTogether = false,
    hass,
    splitTimeEnd = false,
    titleWords = false,
    links = false,
    timePosition = 'below',
    smallAvatar = false,
    silent = false,
  } = options;
  // Beside the title nothing trails the time: the countdown folds into its text and the bar
  // takes a row of its own, in list view as column view always draws them.
  const besideTitle = timePosition === 'title';
  const progressPlacement = besideTitle ? 'row' : requestedProgressPlacement;
  const countdownPlacement = besideTitle ? 'text' : requestedCountdownPlacement;
  const {
    eventTime,
    eventTimeEnd,
    eventTimeDuration,
    allDayBadge,
    titlePill,
    eventLocation,
    locationIcon,
    eventDescription,
    shouldShowTime,
    countdownStr: countdownOnly,
    dayCounter = null,
    countUp = false,
    timeLeft = false,
    progressPercentage,
    entityLabel,
    entityLabelAlt,
    mergedLabels,
    hiddenLabelNames,
    nowLabel,
    languageMark = '',
    avatar,
    avatarSize,
    moreAvatars,
  } = parts;
  // Its faces and labels are read by their names, or as decoration where the names are said beside
  // them: in the row's own text nothing shows, or in a Grid block's name.
  const quiet = silent || hiddenLabelNames !== undefined;
  const avatarEl =
    avatar === undefined
      ? undefined
      : drawAvatarRun([avatar, ...(moreAvatars ?? [])], { className: 'row-avatar' }, quiet);
  // A one-line entry draws its avatar at the line's own size, whatever the profile writes.
  const rowAvatarSize = avatarEl !== undefined && !smallAvatar ? avatarSize : undefined;

  // The row's own words, in their language's direction where the dashboard runs the other way.
  const own = (text: string): string => TextDirection.inLanguageDirection(text, languageMark);

  // The day counter takes the countdown's place where the row has none, so from here on it is
  // the countdown, and every placement below draws it as one. A count-up is drawn as a countdown
  // is, and so is time left. Their own classes are what tell the four apart, for a theme.
  const countdownStr = countdownOnly ?? dayCounter;
  const countdownClass =
    countdownOnly === null && dayCounter !== null
      ? 'time-countdown day-counter'
      : countUp
        ? 'time-countdown count-up'
        : timeLeft
          ? 'time-countdown time-left'
          : 'time-countdown';

  // Pieces only where a field holds a link, so every other row binds its plain string as before.
  const linked = links
    ? Links.rowLinks({ location: eventLocation, description: eventDescription }, event._source)
    : undefined;
  const locationText = linked?.location ? renderLinkedText(linked.location) : eventLocation;
  const descriptionText = linked?.description
    ? renderLinkedText(linked.description)
    : eventDescription;

  const hasProgressBar = progressPercentage !== null && config.show_progress_bar;
  const showInlineProgress = hasProgressBar && progressPlacement === 'inline';

  const progressRow =
    hasProgressBar && progressPlacement === 'row'
      ? html`
          <div class="progress-bar progress-bar-row">
            <div class="progress-bar-filled" style="width: ${progressPercentage}%"></div>
          </div>
        `
      : nothing;

  const titleForecasts = weatherPlacement === 'title' ? weatherForecasts : undefined;

  const weatherRow =
    weatherPlacement === 'row' && hasEventWeather(config, event)
      ? renderEventWeather(event, config, weatherForecasts, 'row', hass)
      : nothing;

  const foldCountdown = countdownPlacement === 'text' && countdownStr !== null;

  // Drawn rather than compared from here on, so marked once for every placement below.
  const countdownText = countdownStr === null ? null : own(countdownStr);

  const trailingCountdown = foldCountdown ? null : countdownText;

  // A single-day all-day event has nothing left to say once the badge has the label, so
  // there is no empty span to lay out beside it.
  //
  // `endsWith` here is a guard rather than a parse. `eventTimeEnd` was built as a suffix by
  // the same formatter that built the string, so there is no separator to find and no
  // locale assumption; the only thing that can come between them is `joinEventTimeParts`
  // capitalizing index 0, which a droppable end never reaches because a start time is
  // always in front of it. Should the two ever disagree the row falls back to one text
  // node, which is what every view drew before the split existed.
  const splitEnd =
    splitTimeEnd && eventTimeEnd && eventTime.endsWith(eventTimeEnd) && eventTime !== eventTimeEnd
      ? eventTimeEnd
      : null;

  // The text before a droppable end, which the end's own layout depends on (see below).
  const timeHead = splitEnd ? eventTime.slice(0, -splitEnd.length) : eventTime;

  // A duration ending the end is a piece grid keeps after the end time before it, so the two
  // are spans of their own inside the end. Only where both are there: an end that is the
  // duration alone, as under `show_end_time: false`, stays one span, as does every end without.
  const splitDuration =
    splitEnd &&
    eventTimeDuration &&
    splitEnd.endsWith(eventTimeDuration) &&
    splitEnd !== eventTimeDuration
      ? eventTimeDuration
      : null;
  const endReading = splitDuration && splitEnd ? splitEnd.slice(0, -splitDuration.length) : null;

  // No whitespace inside the split: a text node between the two spans would put a second
  // space in the middle of "10:00 - 12:00".
  //
  // The directive is documentation here rather than a guard, and that was measured rather
  // than assumed: deleting it, running `npm run format` and running the suite leaves every
  // test green. Prettier does reformat this line, but it breaks INSIDE the tag -- `<span\n
  // >` -- so no text node appears and the DOM is identical. What it buys is that the source
  // reads as the single line the browser sees, instead of the `>`-on-its-own-line form that
  // is exactly what the two lines above are warning about.
  //
  // Each piece goes through `isolateClockReadings`, so a 12-hour reading reads as one unit in a
  // right-to-left card. The end is handed the text before it, because how each reading
  // is laid out depends on the letter that precedes it. Then `own`, so a card whose language
  // runs against the dashboard reads start first; each piece is marked on its own, so the end
  // the grid hides leaves a whole start behind.
  // prettier-ignore
  const timeValue = eventTime
    ? splitDuration && endReading !== null
      ? html`<span>${own(FormatUtils.isolateClockReadings(timeHead))}<span class="time-end"><span class="time-end-reading">${own(FormatUtils.isolateClockReadings(endReading, timeHead))}</span><span class="time-duration">${own(splitDuration)}</span></span></span>`
      : splitEnd
      ? html`<span>${own(FormatUtils.isolateClockReadings(timeHead))}<span class="time-end">${own(FormatUtils.isolateClockReadings(splitEnd, timeHead))}</span></span>`
      : html`<span>${own(FormatUtils.isolateClockReadings(eventTime))}</span>`
    : nothing;

  // The badge is a direct child of `.time-actual`, never of `.time-text`: inside the latter
  // it would match the `time_max_lines` clamp selector and be truncated like body text.
  //
  // No whitespace between the badge and what follows it. Today that is belt and braces
  // rather than the fix it looks like: `.time-actual` is a flex row, and flex drops a
  // whitespace-only text node between two items, so the space this used to carry was never
  // rendering. The real double gap was two margins — the badge's own and the countdown's
  // lead-in — and the stylesheet drops the second when it follows a badge. Written tightly
  // anyway so the markup does not quietly depend on the container staying a flex row.
  // `--calendar-card-color-time` is the property `.time` sets its own color from, so naming
  // it here hands the pill exactly the color it is sitting in -- the shipped gray, or the
  // user's `time_color`. See the note at the title pill for why this is published as a token
  // rather than read as `currentColor`: a treatment that sets `color` would otherwise be
  // read back by its own ground.
  const allDayBadgeEl = allDayBadge
    ? // prettier-ignore
      html`<span
        class=${'allday-badge allday-pill-' + allDayBadge.mode + (allDayBadge.inheritsText ? ' allday-source-text' : '') + (allDayBadge.namesDay ? ' allday-badge-day' : '')}
        lang=${allDayBadge.lang}
        style=${`--calendar-card-event-accent: ${allDayBadge.accent};` + (allDayBadge.inheritsText ? ' --badge-source: var(--calendar-card-color-time);' : '')}
        >${allDayBadge.label}</span
      >`
    : nothing;

  // Keep the phrase whole after the dot where requested, as beside the title: "Day" / "12 of 45"
  // and "in" / "2 days" read as separate things even when the phrase fits a line of its own.
  const countdownWords =
    (besideTitle || keepCountdownTogether) && countdownText !== null
      ? html`<span class="time-countdown-words">${countdownText}</span>`
      : countdownText;

  // Keep folded time/countdown spans adjacent; whitespace would render before the separator.
  // prettier-ignore
  const timeText = foldCountdown
    ? html`<span class="time-text">${timeValue}<span class=${countdownClass}>${countdownWords}</span></span>`
    : timeValue;

  // Time left and an inline bar both end the time row only on a row under way, the one row that
  // can have both. One box there, the words first, so on a narrow card they move to the next line
  // together rather than leave the bar under nothing. A row with one of the two draws it as it
  // always did, on its own.
  const countdownWithBar = (text: unknown): TemplateResult =>
    html`<div class="time-left-run">
      <div class=${countdownClass}>${text}</div>
      <div class="progress-bar">
        <div class="progress-bar-filled" style="width: ${progressPercentage}%"></div>
      </div>
    </div>`;

  // A running event's row keeps its clock where every row has it, filled rather than outlined,
  // and reads "Now · 22:30 - 23:59" after it as one run of inline text, so it wraps as a
  // sentence on a narrow card instead of squeezing the time beside a label that holds its
  // width. Composed into the time's own binding, so a row that is not under way renders
  // exactly the markup it always did. No whitespace inside: the spacing is the stylesheet's.
  // prettier-ignore
  const timeContent = nowLabel
    ? html`<span class="now-time"><span class="now-indicator">${nowLabel}</span>${timeText}</span>`
    : timeText;

  // `time_position: title`, on a row with a time or a countdown to put beside the title. Every
  // other row, an empty day's included, keeps the template below, with the placements above.
  // The title-line markup is a function of its own, after this one, so the template below stays
  // the markup every view drew before the option existed.
  if (besideTitle && (shouldShowTime || countdownStr)) {
    return renderTimeBesideTitle({
      title: (aside) =>
        renderEventTitle(
          event,
          config,
          entityLabel,
          titleForecasts,
          titlePill,
          mergedLabels,
          titleWords,
          entityLabelAlt,
          hass,
          aside,
          avatarEl,
          rowAvatarSize,
          quiet,
        ),
      hiddenLabelNames,
      shouldShowTime,
      allDayBadgeEl,
      timeContent,
      countdownStr: countdownText,
      countdownClass,
      progressRow,
      weatherRow,
      eventLocation,
      locationIcon,
      locationText,
      eventDescription,
      descriptionText,
    });
  }

  // Prettier 3.9 would put each multi-line `${…}` below on lines of its own, which breaks
  // the source-shape guard on the `: ''` idiom here ("preserves no-output idioms at
  // extraction seams" in tests/list-dom.test.ts).
  // prettier-ignore
  return html`
    <div class="event-content">
      ${withHiddenLabelNames(hiddenLabelNames, renderEventTitle(event, config, entityLabel, titleForecasts, titlePill, mergedLabels, titleWords, entityLabelAlt, hass, undefined, avatarEl, rowAvatarSize, quiet))}
      <div class="time-location">
        ${progressRow}
        ${shouldShowTime
          ? html`
              <div class="time">
                <div class="time-actual">
                  <ha-icon icon=${nowLabel ? 'mdi:clock' : 'mdi:clock-outline'}></ha-icon>
                  ${allDayBadgeEl}${timeContent}
                </div>
                ${trailingCountdown
                  ? showInlineProgress
                    ? countdownWithBar(trailingCountdown)
                    : html`<div class=${countdownClass}>${trailingCountdown}</div>`
                  : showInlineProgress
                    ? html`
                        <div class="progress-bar">
                          <div
                            class="progress-bar-filled"
                            style="width: ${progressPercentage}%"
                          ></div>
                        </div>
                      `
                    : nothing}
              </div>
            `
          : // No text placement here: with `show_time: false` there is no time text to
            // fold the countdown into, so it always renders on its own.
            countdownStr
            ? showInlineProgress
              ? html`<div class="time"><div class="time-actual"></div>${countdownWithBar(countdownText)}</div>`
              : html`
                <div class="time">
                  <div class="time-actual"></div>
                  <div class=${countdownClass}>${countdownText}</div>
                </div>
              `
            : showInlineProgress
              ? html`
                  <div class="time">
                    <div class="time-actual"></div>
                    <div class="progress-bar">
                      <div class="progress-bar-filled" style="width: ${progressPercentage}%"></div>
                    </div>
                  </div>
                `
              : nothing}
        ${weatherRow}
        ${eventLocation
          ? html`
              <div class="location">
                <ha-icon icon="${locationIcon}"></ha-icon>
                <span>${locationText}</span>
              </div>
            `
          : ''}
        ${eventDescription
          ? html`
              <div class="description">
                <ha-icon icon="mdi:information-outline"></ha-icon>
                <span>${descriptionText}</span>
              </div>
            `
          : ''}
      </div>
    </div>
  `;
}

/**
 * What `renderTimeBesideTitle` lays out, computed once by `renderEventContent` so that neither
 * function derives a piece of the row the other already has.
 */
interface TimeBesideTitlePieces {
  /** The title line, drawn with the given time row after the title. */
  title: (aside: TemplateResult) => TemplateResult;
  /** The calendar names kept for assistive technology while `show_labels: false` hides the label. */
  hiddenLabelNames?: string[];
  shouldShowTime: boolean;
  allDayBadgeEl: TemplateResult | typeof nothing;
  timeContent: TemplateResult | typeof nothing;
  countdownStr: string | null;
  countdownClass: string;
  progressRow: TemplateResult | typeof nothing;
  weatherRow: TemplateResult | typeof nothing;
  eventLocation: string;
  locationIcon: string;
  locationText: unknown;
  eventDescription: string;
  descriptionText: unknown;
}

/**
 * An event body with its time at the end of the title's line (`time_position: title`).
 *
 * The time keeps the classes and rules it has below the title, so its "Now" run, an all-day
 * badge, a clamp and the folded countdown look as they do there. It drops its clock, since the
 * title already leads the line, and anything that would trail it: the countdown is folded into
 * the time text and the progress bar is the row of its own `renderEventContent` passes here,
 * in list view as in column view. With times off, the countdown alone takes the time's place.
 *
 * The title wraps across the row by default, and the time ends its last line where it fits and
 * takes a line of its own, at the end, where it does not; `title_max_lines` of two or more cuts
 * a longer title on its last line, with the time at the end of that line. With
 * `title_max_lines: 1` or `scroll_long_titles` the title is one line instead: the time takes
 * what it needs, normally up to a cap the stylesheet sets, and the title has the rest of the
 * line, scrolling there with `scroll_long_titles` and otherwise ending in "…". Everything else
 * stays below in its usual order: the progress row, column view's weather row, the location
 * and the description. tests/time-position.test.ts holds those, and the title, to the markup
 * the card draws without the option.
 *
 * `time-beside-title` on `.event-content` is what the stylesheet keys on; see the block of rules
 * under that name.
 *
 * @param pieces - The row's parts, as `renderEventContent` computed them
 * @returns Rendered event body
 */
function renderTimeBesideTitle(pieces: TimeBesideTitlePieces): TemplateResult {
  const { shouldShowTime, allDayBadgeEl, timeContent, countdownStr, countdownClass } = pieces;

  const timeRow = shouldShowTime
    ? html`<div class="time"><div class="time-actual">${allDayBadgeEl}${timeContent}</div></div>`
    : html`<div class="time"><div class=${countdownClass}>${countdownStr}</div></div>`;

  return html`
    <div class="event-content time-beside-title">
      ${withHiddenLabelNames(pieces.hiddenLabelNames, pieces.title(timeRow))}
      <div class="time-location">
        ${pieces.progressRow} ${pieces.weatherRow}
        ${
          pieces.eventLocation
            ? html`<div class="location">
                <ha-icon icon="${pieces.locationIcon}"></ha-icon>
                <span>${pieces.locationText}</span>
              </div>`
            : nothing
        }
        ${
          pieces.eventDescription
            ? html`<div class="description">
                <ha-icon icon="mdi:information-outline"></ha-icon>
                <span>${pieces.descriptionText}</span>
              </div>`
            : nothing
        }
      </div>
    </div>
  `;
}

/**
 * The row that holds two of a day's events apart while `event_gap` is set, in list view and in a
 * month's day list.
 *
 * A table row takes no margin, and spacing the rows with `border-spacing` also pads above
 * the first row and below the last, which moves the day itself and every separator whose
 * distance is derived from `day_spacing`. A row of its own keeps the gap inside the day. It
 * fills the event column only, because the day's date cell spans it, and it is hidden from
 * assistive technology because it holds nothing to read.
 *
 * @returns The gap row
 */
export function renderEventGapRow(): TemplateResult {
  return html`<tr class="event-gap-row" aria-hidden="true">
    <td class="event-gap-cell"></td>
  </tr>`;
}

/**
 * The accent bar beside an event, in every view that draws one.
 *
 * An element of its own rather than a border on the event, because a border can neither have
 * rounded ends nor sit inside the event's tinted box. It carries no color: the event element
 * writes `--calendar-card-event-accent-bar-color`, and the stylesheet places and paints the
 * bar (see `.event-accent-bar`). Grid all-day banners and the `+N` block draw none.
 *
 * @returns The bar
 */
export function renderAccentBar(): TemplateResult {
  return html`<span class="event-accent-bar"></span>`;
}

//-----------------------------------------------------------------------------
// TODAY-INDICATOR LEAVES
//-----------------------------------------------------------------------------

/**
 * Parse position from CSS-like syntax (e.g., "10% 50%") and convert to absolute positioning styles with centering transform
 *
 * The first value is measured from the inline start, so the indicator mirrors in a
 * right-to-left card, and the translation that centers it on that point reads its horizontal
 * half from `--calendar-card-today-indicator-shift`, which the stylesheet turns around there.
 * Unset, as in every left-to-right card, it is the -50% this always was.
 *
 * @param written Position in CSS-like syntax ("x y" format), as configured
 * @returns Style object with positioning properties
 */
function parseIndicatorPosition(written: unknown): Record<string, string> {
  // YAML's `today_indicator_position:` with nothing after it is no position.
  const position =
    typeof written === 'string' ? written : Config.DEFAULT_CONFIG.today_indicator_position;
  const positionStyles: Record<string, string> = {
    position: 'absolute',
    transform: 'translate(var(--calendar-card-today-indicator-shift, -50%), -50%)',
  };

  const parts = position.trim().split(/\s+/);

  if (parts.length >= 1) {
    positionStyles['inset-inline-start'] = parts[0];
  }

  if (parts.length >= 2) {
    positionStyles.top = parts[1];
  } else {
    positionStyles.top = '50%';
  }

  return positionStyles;
}

/**
 * Render the today indicator based on configuration
 *
 * @param config Calendar card configuration
 * @param isToday Whether the current day is today
 * @param layout Placement strategy — `absolute` positions by percentage from
 *   `today_indicator_position` (list view), `inline` ignores that option and lets the
 *   indicator flow inside the column-view day header.
 * @returns TemplateResult or nothing
 */
export function renderTodayIndicator(
  config: Types.Config,
  isToday: boolean,
  layout: 'absolute' | 'inline' = 'absolute',
): TemplateResult | typeof nothing {
  if (!config.today_indicator || !isToday) {
    return nothing;
  }

  const indicatorValue = config.today_indicator;
  const indicatorType = Helpers.getTodayIndicatorType(indicatorValue);

  // The tile is drawn on the day number itself, by `renderDateContent`.
  if (indicatorType === 'none' || indicatorType === 'tile') {
    return nothing;
  }

  const positionStyles =
    layout === 'inline' ? {} : parseIndicatorPosition(config.today_indicator_position);

  return html`
    <div class="today-indicator-container${layout === 'inline' ? ' inline' : ''}">
      ${renderIndicatorByType(indicatorType, indicatorValue, positionStyles)}
    </div>
  `;
}

/**
 * Render specific indicator based on type
 */
function renderIndicatorByType(
  type: string,
  value: string | boolean,
  positionStyles: Record<string, string>,
): TemplateResult | typeof nothing {
  let icon = '';

  switch (type) {
    case 'dot':
      icon = 'mdi:circle';
      break;
    case 'pulse':
      icon = 'mdi:circle';
      break;
    case 'glow':
      icon = 'mdi:circle';
      break;
    case 'mdi':
      icon = typeof value === 'string' ? value : 'mdi:circle';
      break;
    case 'image':
      if (typeof value === 'string') {
        return html` ${renderPicture(value, {
          className: 'today-indicator image',
          style: styleMap(positionStyles),
          alt: 'Today',
        })}`;
      }
      return nothing;
    case 'emoji':
      if (typeof value === 'string') {
        return html` <span class="today-indicator emoji" style=${styleMap(positionStyles)}>
          ${value}
        </span>`;
      }
      return nothing;
    default:
      return nothing;
  }

  if (icon) {
    return html` <ha-icon
      icon="${icon}"
      class="today-indicator ${type}"
      style=${styleMap(positionStyles)}
    >
    </ha-icon>`;
  }

  return nothing;
}
