/**
 * The card's stylesheet and the custom properties its configuration writes: the rules every view
 * shares, and the order in which each view's own (`styles/list.ts`, `styles/list-columns.ts`, `styles/column.ts`,
 * `styles/lanes.ts`, `styles/grid.ts`, `styles/month.ts`, and `styles/day-press.ts` for a day that
 * answers a tap) join them (`cardStyles`).
 */

import { type CSSResult, css, unsafeCSS } from 'lit';

import { ACCENT_TEXT_OPTIONS } from './accent-text';
import * as Leaves from './leaves';
import { MENU_CHECK_INK, MENU_CHECK_TINT, MENU_EDGE, MENU_RADIUS, MENU_SHADOW } from './menu-look';
import {
  columnEdgeStyles,
  columnReachStyles,
  columnStyles,
  columnWashStyles,
} from './styles/column';
import { dayButtonStyles, dayPressStyles } from './styles/day-press';
import { gridDraftStyles, gridStyles } from './styles/grid';
import { gridSlideStyles } from './styles/grid-slide';
import { laneReachStyles, laneStyles } from './styles/lanes';
import { listDateWashStyles, listStyles, listWashStyles } from './styles/list';
import { listColumnsStyles } from './styles/list-columns';
import { modeMenuStyles } from './styles/mode-menu';
import { monthOverlayStyles, monthStyles } from './styles/month';
import { nowNextStyles } from './styles/now-next';
import { openedDayStyles } from './styles/opened-day';
import { PINNED_GROUND, PINNED_REACH, pinnedGroundStyles } from './styles/pinned';
import { summaryStyles } from './styles/summary';
import {
  EVENT_FOCUS_RING,
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
  STATE_INK,
  WASHED_INK,
} from './styles/wash';
import { weekRowStyles } from './styles/week-row';
import { weekendDateStyles } from './styles/weekend-dates';
import * as Config from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as ColorMix from '../utils/color-mix';
import * as EntityColors from '../utils/entity-colors';

/**
 * The grid disclosure ladder can reveal one, two, or three title lines as the block grows.
 * `title_max_lines` is a count, not a CSS length, so capping the ladder in TypeScript keeps
 * the user's configured ceiling without relying on unsupported CSS math in line-clamp.
 *
 * @param configured - User-configured maximum title lines, where 0 means unlimited
 * @param ladderMaximum - Lines the grid block's current height can support
 * @returns The safe line count for that rung, or `none` when titles are unlimited
 */
function gridTitleLineRung(configured: number, ladderMaximum: number): string {
  return configured > 0 ? String(Math.min(configured, ladderMaximum)) : 'none';
}

/**
 * The card's own accent, resolved to a color: what it answers the pointer and the keyboard in.
 *
 * `home-assistant` is not a color. It asks each calendar for the color Home Assistant holds
 * for it, and the card itself is no calendar, so the shipped accent stands in, as it does for
 * a calendar without a color. Written through, the word is no color to any rule that reads
 * it: the focus rings vanished, the ripple was handed it as its hover color, and with the
 * washes mixing it a toolbar control would lose its fill on hover rather than gain one.
 *
 * @param config Card configuration.
 * @returns `accent_color`, or the shipped accent where that is the `home-assistant`
 *   sentinel or empty.
 */
export function cardAccentColor(config: Types.Config): string {
  return config.accent_color && !EntityColors.isEntityColorSentinel(config.accent_color)
    ? config.accent_color
    : String(Config.DEFAULT_CONFIG.accent_color);
}

/** A value that names an attribute, which no multiplication can follow. */
const ATTRIBUTE = /(?:^|[^\w-])attr\(/i;

/**
 * The share of `size` a box keeps as room at its inline edges for text set in that size, as a
 * length in the font of the text's parent: 0.125em of the text ("Marks above and below the line"
 * in the stylesheet), which the stylesheet rounds up to a whole pixel.
 *
 * Every size the card accepts is rewritten as a length first, as the date column's is: a
 * percentage anywhere in it as the em it is, a keyword as the length it stands for, and an
 * !important dropped. A size that names a custom property is multiplied as it is, so the room is
 * the same length on every element, the title's own and the event around it: 0.125em of the box's
 * own font was a share of the wrong font wherever the property holds a length in another size
 * than the box's, and left the box that clips a scrolling title 1px outside its event. What it
 * cannot follow is a property holding a percentage or a keyword, which its own font-size reads
 * and padding does not: there the room is a share of the box's width.
 *
 * @param size - A font size option, as `toValidFontSize` leaves it
 * @returns A length for padding and positioning
 */
function inlineRoom(size: string): string {
  return ATTRIBUTE.test(size) ? '0.125em' : ViewConfig.scaleFontSize(size, 0.125);
}

/** The fonts a grid block's rows are set in, which the room of the part a covering block leaves follows. */
const GRID_TEXT_FONTS = ['event', 'time', 'location', 'description'] as const;

/**
 * One font's term of the room for a grid block's rows. A size naming a custom property is
 * written to a property of its own and read with a fallback: one holding a value the multiplication
 * cannot take, or not set at all, is invalid where it is used, and in the `max()` beside the other
 * terms it would have taken them with it.
 *
 * @param name - The font, as its option names it
 * @param size - Its size
 * @param extra - Where the property of a size naming a custom property is written
 * @returns The term
 */
function sizeRoom(name: string, size: string, extra: Record<string, string>): string {
  const room = inlineRoom(size);
  if (!/var\(/i.test(size)) return room;
  extra[`--calendar-card-${name}-room`] = room;
  return `var(--calendar-card-${name}-room, 0.125em)`;
}

/**
 * The custom properties that size the invisible struts in a column or grid day header, so every
 * header is as tall as the tallest a day can be drawn at (see "Struts" in the stylesheet).
 *
 * Empty while no day is drawn at a scale of its own, so a card without `today_date_scale` or
 * `past_date_scale` writes nothing new and draws exactly as it did.
 *
 * @param config Card configuration, already resolved for the view
 * @returns Properties to write on `ha-card`
 */
function dateStrutProperties(config: Types.Config): Record<string, string> {
  if (Leaves.dateScale(config, true, false) === 1 && Leaves.dateScale(config, false, true) === 1) {
    return {};
  }

  // A size's `!important` belongs to the declaration on the date. Inside max() or minmax() it
  // would make the whole value invalid, and the strut would fall back to the inherited size.
  const scale = Leaves.maxDateScale(config);
  const size = (value: string): string =>
    Leaves.scaleDateSize(value, scale).replace(/\s*!\s*important\s*$/i, '');
  const day = size(config.day_font_size);

  return {
    // A zero-width space: a line of text with nothing to see in it.
    '--calendar-card-date-strut': '"\\200b"',
    '--calendar-card-date-weekday-row': size(config.weekday_font_size),
    '--calendar-card-date-weekday-align': 'end',
    '--calendar-card-date-day-strut-size': day,
    '--calendar-card-date-text-strut-size': config.show_month
      ? `max(${day}, ${size(config.month_font_size)})`
      : day,
  };
}

/** The date's three color options, each with the custom property the stylesheet reads it from. */
const DATE_COLOR_OPTIONS = [
  ['weekday_color', '--calendar-card-color-weekday'],
  ['day_color', '--calendar-card-color-day'],
  ['month_color', '--calendar-card-color-month'],
] as const;

/**
 * The date's colors, each written only where its option sets one other than the default.
 *
 * Unwritten, every rule that reads one falls back to the default itself, the theme's text color,
 * so a card that sets none draws exactly as one that writes the default. What that leaves open is
 * the property: a theme, or a rule on `ha-card`, can set `--calendar-card-color-day` for every
 * card that leaves `day_color` alone, where a value the card wrote on `ha-card` would have hidden
 * it. A color option still wins, written here as before.
 *
 * The sizes are not treated this way. The date column's width, the struts and the month's
 * geometry are computed from the size options, so a size the card did not know would be drawn in
 * a box sized for another.
 *
 * A CSS-wide keyword is written as `currentColor`. A custom property takes the keyword for itself,
 * which left it with no value, so a rule reading it without a fallback drew the color its element
 * inherits; with the fallback it would draw the default instead. `currentColor` is that inherited
 * color. The date's own parts carry the keyword inline (`Leaves.inlineCardValue`), where it means
 * what it says, so this reaches only the month's weekday names and its day list's heading.
 *
 * @param config Card configuration, already resolved for the view
 * @returns Properties to write on `ha-card`
 */
function dateColorProperties(config: Types.Config): Record<string, string> {
  const props: Record<string, string> = {};
  for (const [key, property] of DATE_COLOR_OPTIONS) {
    const value = config[key];
    if (value === Config.DEFAULT_CONFIG[key]) continue;
    props[property] = Leaves.isCssWideKeyword(value) ? 'currentColor' : value;
  }
  return props;
}

/** The shares a tinted event's washes take, light and dark (OWN-COLOR WASHES in the stylesheet). */
const TINTED_SHARES = { hover: '13%', pressed: '24%' } as const;
const TINTED_SHARES_DARK = { hover: '17%', pressed: '30%' } as const;

/**
 * The shares every wash and the to-do checkbox's disc take in a dark theme, where a translucent step
 * shifts a dark ground less than a light one (OWN-COLOR WASHES in the stylesheet, backlog item 732).
 * The card writes them where Home Assistant is dark, beside its other custom properties; unwritten,
 * the stylesheet takes the light shares. A tinted card's events take their own.
 *
 * @param config - The card's configuration
 * @param dark - Whether Home Assistant draws dark
 * @returns The shares to write, none in a light theme
 */
export function darkStrengths(config: Types.Config, dark: boolean): Record<string, string> {
  if (!dark) return {};
  return {
    '--calendar-card-wash-hover-share': '13%',
    '--calendar-card-wash-pressed-share': '25%',
    '--calendar-card-disc-hover-share': '24%',
    '--calendar-card-disc-pressed-share': '34%',
    ...(config.event_background_opacity > 0 && {
      '--calendar-card-event-hover-share': TINTED_SHARES_DARK.hover,
      '--calendar-card-event-pressed-share': TINTED_SHARES_DARK.pressed,
    }),
  };
}

/** The color behind Agenda's weekend dates, which marks the card where it is set (`weekend-dates`). */
export const WEEKEND_DATES = '--calendar-card-weekend-date-background';

/**
 * The inset a tint writes for its events' bars (generateCustomPropertiesObject), only while
 * `event_background_opacity` is above 0, which the card reads to say its events are tinted
 * (`events-tinted`, renderMainCardStructure).
 */
export const TINTED_BAR_INSET = '--calendar-card-event-accent-bar-inset';

/** Where a List's date stands in its cell (`date_vertical_alignment`). */
export const DATE_ALIGNMENT = '--calendar-card-date-column-vertical-alignment';

/**
 * The color behind a weekend's dates where Agenda draws the card and has one.
 *
 * @param config - Card configuration, resolved for the view
 * @param view - The view drawn
 * @returns The property, or none
 */
export function weekendDates(
  config: Types.Config,
  view: Types.EffectiveView,
): Record<string, string> {
  const color =
    view === 'list' || view === 'column' ? ViewConfig.weekendDateColor(config, view) : undefined;
  return color === undefined ? {} : { [WEEKEND_DATES]: color };
}

/**
 * Generate CSS custom properties from card configuration.
 * @param config Card configuration.
 * @returns CSS custom property names mapped to values.
 */
export function generateCustomPropertiesObject(config: Types.Config): Record<string, string> {
  // The rooms of a size naming a custom property, each in a property of its own (`sizeRoom`).
  const extra: Record<string, string> = {};
  const props: Record<string, string> = {
    '--calendar-card-background-color': config.background_color,
    '--calendar-card-font-size-weekday': config.weekday_font_size,
    '--calendar-card-font-size-day': config.day_font_size,
    '--calendar-card-font-size-month': config.month_font_size,
    '--calendar-card-font-size-event': config.event_font_size,
    '--calendar-card-font-size-time': config.time_font_size,
    '--calendar-card-font-size-location': config.location_font_size,
    '--calendar-card-font-size-description': config.description_font_size,
    ...dateColorProperties(config),
    '--calendar-card-color-event': config.event_color,
    '--calendar-card-color-time': config.time_color,
    '--calendar-card-color-location': config.location_color,
    '--calendar-card-color-description': config.description_color,
    // The card's focus rings, card and events alike.
    '--calendar-card-line-color-vertical': cardAccentColor(config),
    '--calendar-card-line-width-vertical': config.vertical_line_width,
    '--calendar-card-day-spacing': config.day_spacing,
    '--calendar-card-event-spacing': config.event_spacing,
    '--calendar-card-past-event-opacity': String(config.past_event_opacity / 100),
    '--calendar-card-spacing-additional': config.additional_card_spacing,
    '--calendar-card-height': config.height || 'auto',
    '--calendar-card-max-height': config.max_height,
    '--calendar-card-progress-bar-color': config.progress_bar_color,
    '--calendar-card-now-color': config.now_color,
    '--calendar-card-progress-bar-height': config.progress_bar_height,
    '--calendar-card-icon-size-time': config.time_icon_size || '14px',
    '--calendar-card-icon-size-location': config.location_icon_size || '14px',
    '--calendar-card-icon-size-description': config.description_icon_size || '14px',
    '--calendar-card-description-max-lines':
      config.description_max_lines > 0 ? String(config.description_max_lines) : 'none',
    '--calendar-card-title-max-lines':
      config.title_max_lines > 0 ? String(config.title_max_lines) : 'none',
    '--calendar-card-grid-title-lines-compact': gridTitleLineRung(config.title_max_lines, 1),
    '--calendar-card-grid-title-lines-medium': gridTitleLineRung(config.title_max_lines, 2),
    '--calendar-card-grid-title-lines-expanded': gridTitleLineRung(config.title_max_lines, 3),
    '--calendar-card-time-max-lines':
      config.time_max_lines > 0 ? String(config.time_max_lines) : 'none',
    '--calendar-card-location-max-lines':
      config.location_max_lines > 0 ? String(config.location_max_lines) : 'none',
    // An unlimited title keeps inline flow. A labeled summary reuses this value:
    // it is a flex item, so `inline` blockifies the summary without blockifying its
    // children. Only a positive limit needs the shared line's WebKit clamp.
    '--calendar-card-title-display': config.title_max_lines > 0 ? '-webkit-box' : 'inline',
    // In countdown text placement, an inline time can share a line with the countdown.
    // Clamping switches it to -webkit-box and accepts that trade-off explicitly.
    '--calendar-card-time-display': config.time_max_lines > 0 ? '-webkit-box' : 'inline',
    // Whether a field's clamping box cuts at its top and bottom edges. Only a limit has lines to
    // hide there; without one, the marks Thai, Vietnamese and other scripts stack above and below
    // a line reach past it and are drawn. See "Marks above and below the line" in the stylesheet.
    '--calendar-card-title-overflow': config.title_max_lines > 0 ? 'hidden' : 'visible',
    '--calendar-card-time-overflow': config.time_max_lines > 0 ? 'hidden' : 'visible',
    '--calendar-card-location-overflow': config.location_max_lines > 0 ? 'hidden' : 'visible',
    '--calendar-card-description-overflow': config.description_max_lines > 0 ? 'hidden' : 'visible',
    // The room a clamped title, or a clamped time beside its countdown, keeps above its first line
    // for those marks, inside its cut. Either is inline without a limit, where padding takes no
    // room but still moved where Chromium put the glyphs on the pixel grid.
    '--calendar-card-title-ink-room': config.title_max_lines > 0 ? '0.375em' : '0px',
    '--calendar-card-time-ink-room': config.time_max_lines > 0 ? '0.375em' : '0px',
    // The room either keeps at its inline edges while it clamps, given back by a negative margin.
    // None while it is inline, for the same reason.
    '--calendar-card-title-inline-room':
      config.title_max_lines > 0 ? 'var(--calendar-card-inline-room)' : '0px',
    '--calendar-card-time-inline-room':
      config.time_max_lines > 0 ? 'var(--calendar-card-inline-room)' : '0px',
    // The same room, for a box that cuts text set in a size of its own: the title's, for the row
    // that holds it, and the largest of the four a grid block's rows are set in, for the part of
    // the block a block covering it leaves. Each is a length in the parent's font, as the size is.
    '--calendar-card-event-inline-room': inlineRoom(config.event_font_size),
    '--calendar-card-grid-text-inline-room': `max(${GRID_TEXT_FONTS.map((name) => sizeRoom(name, config[`${name}_font_size` as const], extra)).join(', ')})`,
    // How much of the 0.2em under a labeled title is a margin, outside the cut, rather than
    // padding inside it. All of it with a limit, so no piece of a hidden line shows there; none
    // without one, where nothing is hidden and a mark below the line keeps the room.
    '--calendar-card-summary-end-margin': config.title_max_lines > 0 ? '0.2em' : '0px',
    // The same for the 2px under an unlabeled title, which clamps itself.
    '--calendar-card-title-end-margin': config.title_max_lines > 0 ? '2px' : '0px',
    // The date column is sized from the day number it holds. `day_font_size` is a CSS font
    // size, which need not be a length (`150%`, `large`), so it is rewritten as one before it
    // is scaled, in the author's own unit where it has one. Parsing it to a number would size
    // an `em` font's column in `px`, reduce `calc(...)` to `NaN`, and lose a keyword entirely.
    //
    // It is sized for the largest date a day is drawn at, so a larger today widens the column
    // for every day and the events beside them stay in one line.
    '--calendar-card-date-column-width': ViewConfig.scaleFontSize(
      config.day_font_size,
      1.75 * Leaves.maxDateScale(config),
    ),
    ...dateStrutProperties(config),
    [DATE_ALIGNMENT]: config.date_vertical_alignment,
    '--calendar-card-event-icon-vertical-alignment':
      config.event_icon_vertical_alignment === 'top'
        ? 'flex-start'
        : config.event_icon_vertical_alignment === 'bottom'
          ? 'flex-end'
          : 'center',
    '--calendar-card-event-border-radius': 'calc(var(--ha-card-border-radius, 10px) / 2)',
    // The card's own hover color, which the ripple, the wash on an untinted event and the
    // toolbar's hover and press all draw in. The ripple's strengths are its only reading of
    // `hover_highlight` and `press_animation`: its rules are in a shadow root of its own, which
    // the card's copies of its stylesheets do not reach (`pointer-feedback.ts`).
    '--ha-ripple-hover-opacity': config.hover_highlight === false ? '0' : '0.04',
    '--ha-ripple-hover-color': cardAccentColor(config),
    '--ha-ripple-pressed-opacity': config.press_animation === false ? '0' : '0.12',
    '--ha-ripple-pressed-color': cardAccentColor(config),

    '--calendar-card-today-indicator-color': config.today_indicator_color,
    '--calendar-card-today-indicator-size': config.today_indicator_size,

    '--calendar-card-week-number-font-size': config.week_number_font_size,
    '--calendar-card-month-separator-label-font-size': config.month_separator_label_font_size,

    '--calendar-card-empty-day-color':
      config.empty_day_color === Config.DEFAULT_CONFIG.empty_day_color
        ? 'color-mix(in srgb, var(--primary-text-color) 60%, transparent)'
        : config.empty_day_color,

    // Weather host properties mirror the nested weather presentation options.
    // Date badges and event badges keep separate fallbacks because they sit beside
    // different text colors; the event icon size also drives the row hanging indent.
    '--calendar-card-weather-date-icon-size': config.weather?.date?.icon_size || '14px',
    '--calendar-card-weather-date-font-size': config.weather?.date?.font_size || '12px',
    '--calendar-card-weather-date-color':
      config.weather?.date?.color || 'var(--primary-text-color)',
    '--calendar-card-weather-event-icon-size': config.weather?.event?.icon_size || '14px',
    '--calendar-card-weather-event-font-size': config.weather?.event?.font_size || '12px',
    // Read with a fallback because a `weather:` block can arrive without `event`, in
    // which case `max_lines` is absent rather than 0. That is a defensive read rather
    // than a live one: the single production caller is `getCustomStyles`, which passes
    // the post-`setConfig` effective config, and `mergeConfig` fills the nested weather
    // defaults in. Nothing in the editor reaches this function. Tests are what exercise
    // the fallbacks today — see the note on WEATHER_FALLBACKS in
    // `tests/custom-property-mapping.test.ts`, which measured that.
    '--calendar-card-weather-event-max-lines':
      (config.weather?.event?.max_lines ?? 0) > 0
        ? String(config.weather?.event?.max_lines)
        : 'none',
    '--calendar-card-weather-event-condition-display':
      (config.weather?.event?.max_lines ?? 0) > 0 ? '-webkit-inline-box' : 'inline',
    // The room at its inline edges while it is a box; none while it is inline, as the title's.
    '--calendar-card-weather-condition-inline-room':
      (config.weather?.event?.max_lines ?? 0) > 0 ? 'var(--calendar-card-inline-room)' : '0px',
  };

  // The sentinel is not a color, so writing it here would make every rule that substitutes
  // one of these properties invalid at computed-value time — and those rules are read by
  // more than events: an empty-day row and the grid's `+N` block draw from the same
  // properties and belong to no calendar. The shipped default stands in at card level, and
  // the event element writes the accent over it for its own subtree.
  for (const [key, property] of ACCENT_TEXT_OPTIONS) {
    if (EntityColors.isAccentTextSentinel(config[key])) {
      props[property] = String(Config.DEFAULT_CONFIG[key]);
    }
  }

  // Emit optional properties only when the user set them, so placement-specific
  // stylesheet fallbacks remain distinguishable from explicit choices.
  if (config.progress_bar_width) {
    props['--calendar-card-progress-bar-width'] = config.progress_bar_width;
  }

  if (config.title_font_size) {
    props['--calendar-card-font-size-title'] = config.title_font_size;
  }

  // The week-number pill's colors, only where set: unset, the stylesheet draws the pill as
  // today's tile (`.week-number`). A background set without a number color gives its number the
  // text color, and a light wash, by the tile's rule, a shade of itself where the browser can mix
  // one: the background is handed on as the source of that shade only then. Behind a stronger
  // background the shade fails as text, and the text color comes through exactly.
  // A value that is not text is drawn as unset (Config.validateWeekMarkColor reports it).
  const weekNumberColor = Config.weekMarkColor(config.week_number_color);
  const weekNumberBackground = Config.weekMarkColor(config.week_number_background_color);
  if (weekNumberColor) {
    props['--calendar-card-week-number-color'] = weekNumberColor;
  }
  if (weekNumberBackground) {
    props['--calendar-card-week-number-bg-color'] = weekNumberBackground;
    if (!weekNumberColor) {
      props['--calendar-card-week-number-ink-floor'] = 'var(--primary-text-color)';
      if (ColorMix.isLightWash(weekNumberBackground)) {
        props['--calendar-card-week-number-fill-source'] = weekNumberBackground;
      }
    }
  }

  // As a length, since the strip measures it against its own width, where a keyword such as
  // large would be no size at all.
  if (config.now_next_font_size) {
    props['--calendar-card-font-size-now-next'] = ViewConfig.scaleFontSize(
      config.now_next_font_size,
      1,
    );
  }

  if (config.title_color) {
    props['--calendar-card-color-title'] = config.title_color;
  }

  // Only while there is a gap to draw. The two rules that read it select the gap row and the
  // gapped column stack, which exist only then, so a card without a gap keeps exactly the
  // inline style it carried before the option existed.
  if (ViewConfig.hasEventGap(config)) {
    props['--calendar-card-event-gap'] = config.event_gap;
  }

  // Only while events are tinted. The box rounds the accent bar's side then, and keeps it
  // square otherwise, where the bar sits flush on that edge; and each event's bar moves
  // inside the tint, 4px from the edge and from its ends, where untinted the bars of touching
  // events fall back to joining into one line. See .event-accent-bar and .event-first in the
  // stylesheet. Unwritten, every rule falls back to its untinted value, so an untinted card
  // keeps exactly the inline style it carried before either existed.
  //
  // The washes follow the same switch: a tinted event under the pointer or pressed steps its own
  // color further than an untinted one, 13% and 24% where the card's washes take 9% and 18%, as its
  // tint is already under it (OWN-COLOR WASHES in the stylesheet). A share, not a color, so the
  // event's own color is mixed where the event is; a dark theme raises it (darkStrengths).
  if (config.event_background_opacity > 0) {
    props['--calendar-card-event-accent-side-radius'] = 'var(--calendar-card-event-border-radius)';
    props[TINTED_BAR_INSET] = '4px';
    // A list or column event's text stops this far short of the tint's end, as it starts 12px past the
    // bar; see `.column-events > .event` in the stylesheet.
    props['--calendar-card-event-text-end'] = '12px';
    props['--calendar-card-event-hover-share'] = TINTED_SHARES.hover;
    props['--calendar-card-event-pressed-share'] = TINTED_SHARES.pressed;
  }

  // Weather event color has no default. If absent, both placements use their
  // stylesheet fallback, matching the existing per-event badge color.
  //
  // 🚨 The sentinel is excluded here for the reason the loop above exists: it is not a
  // color, so writing it would make every rule substituting this property invalid at
  // computed-value time — and the badge in the day-header position reads a different
  // property but a card can carry both. Absence IS this option's shipped default, so
  // leaving it unwritten is the same substitution the five governed options get, and the
  // stylesheet's own fallback stands. The event element then writes the accent over it for
  // its own subtree.
  if (
    config.weather?.event?.color &&
    !EntityColors.isAccentTextSentinel(config.weather.event.color)
  ) {
    props['--calendar-card-weather-event-color'] = config.weather.event.color;
  }

  // Without color-mix() (Safari before 16.2) a mix the card ships is invalid wherever it is
  // read: the week number's pill had no fill and an empty day's text took the full text color.
  // Each is written there as its floor instead; see `ColorMix.floorColor`.
  for (const [property, value] of Object.entries(props)) {
    props[property] = ColorMix.floorColor(value);
  }

  Object.assign(props, extra);
  return props;
}

/**
 * The toolbar's fills, described where `.card-toolbar` sets them (below), and shared with the
 * sidebar and the To-dos view, which are drawn outside the toolbar (`todo-styles.ts`). The inside of
 * a rule, written as it is indented in the rule that interpolates it; Prettier would reindent it.
 *
 * A control with a fill answers by the wash's step laid over its gray, the same shares of the
 * accent's ink an event and a to-do's row take over nothing, so every control steps alike (backlog item
 * 558). The two steps are the wash itself: a segment of a switcher lays them over its track, which
 * is the gray already, so it draws what a button beside it draws rather than the gray twice. Mixing
 * into transparent composes as laying over, so a step over the gray is exactly the fill. Their
 * shares must stay the fills' (`tests/hover-harmony.test.ts`).
 */
// prettier-ignore
export const TOOLBAR_FILLS = css`--calendar-card-toolbar-fill: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    --calendar-card-toolbar-fill-hover: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-hover-share, 9%),
      var(--calendar-card-toolbar-fill)
    );
    --calendar-card-toolbar-fill-pressed: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-pressed-share, 18%),
      var(--calendar-card-toolbar-fill)
    );
    --calendar-card-toolbar-step-hover: ${EVENT_WASH_HOVER};
    --calendar-card-toolbar-step-pressed: ${EVENT_WASH_PRESSED};`;

/**
 * The fills' gray floor, for a browser without color-mix(). The steps are the wash's gray, which
 * laid over the resting gray draws the hover's and the press's: 1 − 0.85 × 0.92 ≈ 0.22,
 * 1 − 0.85 × 0.84 ≈ 0.29.
 */
// prettier-ignore
export const TOOLBAR_FILLS_WITHOUT_COLOR_MIX = css`--calendar-card-toolbar-fill: rgba(128, 128, 128, 0.15);
      --calendar-card-toolbar-fill-hover: rgba(128, 128, 128, 0.22);
      --calendar-card-toolbar-fill-pressed: rgba(128, 128, 128, 0.29);
      --calendar-card-toolbar-step-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      --calendar-card-toolbar-step-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};`;

/**
 * The view switcher's selected segment's color, described where `.card-toolbar` sets it (below),
 * and the color it takes in a dark color scheme where light-dark() is known. Written as
 * `TOOLBAR_FILLS` is, so the card's stylesheet keeps the bytes it had.
 */
// prettier-ignore
const TOOLBAR_SELECTED = css`--calendar-card-toolbar-selected: var(
      --calendar-card-background-color,
      var(--card-background-color)
    );`;

// prettier-ignore
const TOOLBAR_SELECTED_LIGHT_DARK = css`--calendar-card-toolbar-selected: light-dark(
        var(--calendar-card-background-color, var(--card-background-color)),
        color-mix(
          in srgb,
          var(--primary-text-color) 22%,
          var(--calendar-card-background-color, var(--card-background-color))
        )
      );`;

/** The shadow a selected segment is raised out of its track with, a value alone. */
export const SELECTED_SEGMENT_SHADOW = css`0 1px 3px rgba(0, 0, 0, 0.25)`;

/** The card's own element. */
const hostStyles = css`
  /* ===== CORE CONTAINER STYLES ===== */

  :host {
    display: block;
    height: 100%;
    /* The room a box keeps at the inline edges where it cuts its text, resolved in each box's
       own font; see "Marks above and below the line". */
    --calendar-card-inline-room: 1px;
    /* Each card's own: one inside another's events area would take that one's. Unset rather than 0,
       so what a rule falls back to holds. */
    --calendar-card-pinned-head-height: initial;
  }

  /* Every gate admitting round() or overflow: clip for the marks also asks for
     contain-intrinsic-size, which leaves out Safari before 17; see "Marks above and below the
     line" for why. */
  @supports (width: round(1px, 1px)) and (contain-intrinsic-size: 1px) {
    :host {
      --calendar-card-inline-room: round(up, 0.125em, 1px);
    }
  }

  /* The overlay's card (IN_OVERLAY_ATTRIBUTE) takes the device's home indicator into its own foot
     room where the overlay fills the screen, which hands it in as --calendar-card-safe-area-bottom:
     the larger of its bottom padding and the indicator's room, rather than the overlay padding
     the indicator's room away below the card's. A narrow month's list that scrolls runs to the
     card's foot instead, under the indicator, and keeps that room inside its scroll. */
  :host([in-overlay]) ha-card {
    --calendar-card-overlay-foot: max(
      calc(var(--calendar-card-spacing-additional) + 16px),
      var(--calendar-card-safe-area-bottom, 0px)
    );
    padding-bottom: var(--calendar-card-overlay-foot);
  }
`;

/** The card's box, its washes and motion, the header and its toolbar, the filter and the separators. */
const frameStyles = css`
  ha-card {
    display: flex;
    flex-direction: column;
    height: 100%;
    position: relative;
    overflow: hidden;

    box-sizing: border-box;
    padding: calc(var(--calendar-card-spacing-additional) + 16px) 16px
      calc(var(--calendar-card-spacing-additional) + 16px) 8px;

    background: var(--calendar-card-background-color, var(--card-background-color));
    cursor: default;

    /* Home Assistant's card transitions all of its properties, the padding included, and the
       padding is what the view sets: list starts 8px in, column and grid 16px. So a switch
       between list and either of the others slid everything 8px over 300ms, and one between
       column and grid did not. A switch is a change of layout and is drawn at once; the
       card's colors and shadow keep their transition. */
    transition-property: background-color, border-color, box-shadow, color;

    /* The room for a box that cuts text set in a size of its own, from that size's share the
       card writes on this element; see "Marks above and below the line". */
    --calendar-card-event-row-room: 1px;
    --calendar-card-grid-block-room: 1px;
  }

  /* Declared again on an event drawn at its calendar's text_scale, which writes its own sizes
     and with them its own share (text-scale.ts). A custom property substitutes the variables it
     names where it is declared, so inherited from ha-card these two kept the card's share: a
     title at twice the card's size cut its marks with the room of one. Only on a scaled event:
     every other inherits them from ha-card, a theme's own value for them included. */
  @supports (width: round(1px, 1px)) and (contain-intrinsic-size: 1px) {
    ha-card,
    .event-text-scaled {
      --calendar-card-event-row-room: round(
        up,
        var(--calendar-card-event-inline-room, 0.125em),
        1px
      );
      --calendar-card-grid-block-room: round(
        up,
        var(--calendar-card-grid-text-inline-room, 0.125em),
        1px
      );
    }
  }

  /* The narrow 8px side is the start, half of the inset the date column completes, and the
     16px side faces the events, so a right-to-left card turns the pair around: as written above,
     its dates sat 28px in from its right edge against 16px from a left-to-right card's left.
     A mirrored shorthand rather than padding-inline, so the four sides still stand or fall
     together on additional_card_spacing: a var() that resolves to nothing invalidates the whole
     declaration, which leaves no padding on any side, and split into two declarations it would
     have left 8px and 16px on a left-to-right card that has always had none. Column and grid
     view set their own inline padding over either. */
  ha-card:dir(rtl) {
    padding: calc(var(--calendar-card-spacing-additional) + 16px) 8px
      calc(var(--calendar-card-spacing-additional) + 16px) 16px;
  }

  /* Each control answers a press with a wash or a ripple of its own, so the card takes no tap
     highlight at all, and every control inherits that. A touch browser paints its highlight
     over the element a press lands on, in that element's highlight color: Chromium the largest
     element under the finger that still shows a hand cursor, WebKit on iOS the nearest one that
     answers a click. Without a color of the card's own that is the page's, Home Assistant's
     faint gray on a dashboard, and every press drew a gray box with square corners under the
     control's own rounded wash.

     Everything in a card with a tap of its own inherits the pointer, so there the highlighted
     element is ha-card from any control inside, a toolbar button as much as a day: each tap on
     a control washed the whole card in the browser's gray, as though the card had been tapped,
     and a tap on the card drew the gray under its ripple. The controls' own transparent
     highlight never applied, because the color is the highlighted element's. The panels the
     card opens over the page take none either (shellStyles in popover-shell.ts, and the
     overlay). */
  /* A card far out of the window keeps its height, its heading and its toolbar, and its body has no boxes,
     which Safari would go through for each step of any scroll on the page (far-cards.ts, backlog item 1090).
     Over any rule that lays a body out, the to-do file's included, and on a screen alone: a page printed
     has them all. */
  @media screen {
    ha-card[data-rests] {
      height: var(--calendar-card-rest-height) !important;
      min-height: 0 !important;
      max-height: none !important;
    }

    ha-card[data-rests] > :not(.header-container) {
      display: none !important;
    }
  }

  ha-card {
    -webkit-tap-highlight-color: transparent;
  }

  ha-card.card-interactive {
    cursor: pointer;
  }

  /* A card a swipe pages hands the browser only vertical panning where a swipe can start, which
     is anywhere on it but a toolbar control: the body, the title, and the toolbar's rows around
     their controls. So a sideways finger there reaches the card rather than starting a scroll the
     browser would claim with a pointercancel. Declared on the card, which the header and its
     controls take, and again on the body and everything in it, because a scroll container hands
     its own axis back over a restriction it inherits; declared on each, the restrictions
     intersect. The controls lose only a sideways pan nothing in the toolbar has. Pinch zoom
     stays, double-tap zoom goes. The first declaration is the fallback for a browser that does
     not know pinch-zoom, which drops the second whole. A crammed grid, whose days scroll
     sideways, never gets the class. */
  ha-card.swipe-paging,
  ha-card.swipe-paging .content-container,
  ha-card.swipe-paging .content-container * {
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
  }

  /* Full Month on a card that scrolls on its own turns up and down as well (backlog item 1066): its
     weeks hand the browser no panning at all, so a finger up or down reaches the card there too. The
     heading and the toolbar keep vertical panning. */
  ha-card.swipe-down .month-container,
  ha-card.swipe-down .month-container * {
    touch-action: none;
    touch-action: pinch-zoom;
  }

  /* A grid whose lanes scroll sideways under one day (backlog item 773) turns the day from its
     date, a band its lanes share and the card's heading, and leaves the lanes to the browser: the
     events area hands its own axis back over what the card restricts, the head's rows take it
     again, but for a band drawn in lanes, which the card marks (band-in-lanes) rather than the
     stylesheet asking what it holds: that had a browser style whole days anew in every view. Days
     that slide take a finger across them everywhere (styles/grid-slide.ts). */
  ha-card.swipe-head,
  ha-card.swipe-head:not(.days-slide) .grid-head,
  ha-card.swipe-head:not(.days-slide) .grid-head * {
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
  }

  ha-card.swipe-head:not(.days-slide) .grid-allday-row:not(.band-in-lanes) * {
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
  }

  ha-card:focus {
    outline: none;
  }

  /* The keyboard's focus ring, wherever the card draws one: its accent mixed 40% into the theme's
     text color, which clears 3:1 on every ground the card paints, tinted events and the sidebar's
     gray included, where the accent alone fell to 2.2:1 in a light theme (backlog item 732). Set
     where the accent is written inline, on the card and on the Day Panel's rows; a popover sets
     its own. Without color-mix() (Safari before 16.2) the text color alone. */
  ha-card,
  .day-panel-rows {
    --calendar-card-focus-ring-color: color-mix(
      in srgb,
      var(--ha-ripple-hover-color) 40%,
      var(--primary-text-color)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    ha-card,
    .day-panel-rows {
      --calendar-card-focus-ring-color: var(--primary-text-color);
    }
  }

  /* ===== OWN-COLOR WASHES =====
     Everything that answers the pointer washes in the color of what it is (backlog item 732): an
     event in its calendar's color, tinted or not, a to-do's row, line and pill in its list's
     (todos.js), and every control that is the card's own, the toolbar, a day that adds, a "+N more"
     or a menu's row, in the card's accent. Each sets the color it answers in,
     --calendar-card-state-color, and the two washes from it, so every rule that paints a hover or a
     press reads the wash of the element it paints, inherited from the card where that sets none.

     The color is mixed 72% into the text color first (STATE_INK), so a very light or a very dark
     calendar still shows on any ground. The shares are 9% hovered and 18% pressed; a tinted event
     steps further, 13% and 24%, as its own color is already under it. In a dark theme every share is
     raised (13% and 25%, a tinted event 17% and 30%), because a translucent step shifts a dark ground
     less: the card writes the shares from Home Assistant's dark mode (darkStrengths), and a tinted
     card its events' shares (generateCustomPropertiesObject). Without color-mix() (Safari before
     16.2) every wash is the neutral gray it always was.

     A press on a whole day or an hour (a wide month's day, Grid's hour, a lane's part of a day)
     washes under all that stands on it, to-dos' rings among them, whose colors are held to 3:1
     over 16% of the accent as it is. That ground wash keeps that strength, unmixed and not raised
     in a dark theme, where the item washes' strength would take a ring under 3:1. */
  ha-card,
  .day-panel-head,
  .day-panel-rows,
  .day-panel-open {
    --calendar-card-state-color: var(--ha-ripple-hover-color);
    --calendar-card-wash-hover: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-hover-share, 9%),
      transparent
    );
    --calendar-card-wash-pressed: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-pressed-share, 18%),
      transparent
    );
    --calendar-card-wash-ground: color-mix(
      in srgb,
      var(--calendar-card-state-color) 16%,
      transparent
    );
  }

  .event-interactive {
    --calendar-card-state-color: var(
      --calendar-card-event-accent-bar-color,
      var(--ha-ripple-hover-color)
    );
    --calendar-card-wash-hover: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-event-hover-share, var(--calendar-card-wash-hover-share, 9%)),
      transparent
    );
    --calendar-card-wash-pressed: color-mix(
      in srgb,
      ${STATE_INK}
        var(--calendar-card-event-pressed-share, var(--calendar-card-wash-pressed-share, 18%)),
      transparent
    );
  }

  /* A filter menu's row answers in its calendar's or its list's color, the color of its check box,
     as its chip on the toolbar does (backlog item 756). Show all and Hide all are the card's own
     and keep its accent. */
  .legend-menu-row {
    --calendar-card-state-color: var(--calendar-card-legend-color, var(--ha-ripple-hover-color));
    --calendar-card-wash-hover: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-hover-share, 9%),
      transparent
    );
    --calendar-card-wash-pressed: color-mix(
      in srgb,
      ${STATE_INK} var(--calendar-card-wash-pressed-share, 18%),
      transparent
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    ha-card,
    .day-panel-head,
    .day-panel-rows,
    .day-panel-open,
    .event-interactive,
    .legend-menu-row {
      --calendar-card-wash-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      --calendar-card-wash-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
      --calendar-card-wash-ground: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  /* ===== HOVER MOTION =====
     Every wash, in, out and on a press, crosses in 15 ms, linearly (backlog items 732 and 752): one
     frame at 60 Hz, Home Assistant's own ripple hover duration, so the wash is on the row under the
     pointer and nowhere else however fast it sweeps. A longer fade lagged it: 90 ms in and 150 ms
     out on easing curves left the rows a quick sweep had passed still lit, the brightest behind the
     pointer, and each fade is a color animation restyled and repainted every frame for every row
     still fading. Color only, nothing moves. Under reduced motion every one is at once. The
     durations are custom properties, so a later layout takes the same motion by reading them. A
     to-do's controls fade the same way (todos.js). A step laid over a fill as a gradient, as a
     popover's buttons and the add row's do, snaps, as no browser interpolates a gradient. */
  ha-card,
  .day-panel-head,
  .day-panel-rows,
  .day-panel-open {
    --calendar-card-motion-in: 15ms;
    --calendar-card-motion-out: 15ms;
    --calendar-card-motion-press: 15ms;
  }

  @media (prefers-reduced-motion: reduce) {
    ha-card,
    .day-panel-head,
    .day-panel-rows,
    .day-panel-open {
      --calendar-card-motion-in: 0s;
      --calendar-card-motion-out: 0s;
      --calendar-card-motion-press: 0s;
    }
  }

  .event-interactive,
  .event-button::before,
  .event-link,
  .toolbar-button,
  .date-navigation-segment,
  .mode-control,
  .view-switcher-segment,
  .toolbar-month-button,
  .day-way-back,
  .legend-chip,
  .custom-menu-row,
  .layout-menu-row,
  .legend-menu-row,
  .legend-menu-action,
  .legend-menu-disclose,
  .column-day-header.day-add-button::after,
  .month-day-list-header.day-add-button::before,
  .grid-day-header::before,
  .grid-lane-heads::before,
  .grid-more,
  button.grid-event-overflow-label,
  .month-more,
  .month-day-list-more,
  .summary-more {
    transition-property: background-color, box-shadow;
    transition-duration: var(--calendar-card-motion-out, 15ms);
    transition-timing-function: linear;
  }

  .day-table td.date-column:has(.day-add-button)::before,
  .lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before {
    transition-property: background-color, box-shadow;
    transition-duration: var(--calendar-card-motion-out, 15ms);
    transition-timing-function: linear;
  }

  @media (hover: hover) {
    .event-interactive:hover,
    .event-button:hover::before,
    .event-link:hover,
    .toolbar-button:hover,
    .date-navigation-segment:hover,
    .mode-control:hover,
    .view-switcher-segment:hover,
    .toolbar-month-button:hover,
    .day-way-back:hover,
    .legend-chip:hover,
    .custom-menu-row:hover,
    .layout-menu-row:hover,
    .legend-menu-row:hover,
    .legend-menu-action:hover,
    .legend-menu-disclose:hover,
    .column-day-header.day-add-button:hover::after,
    .month-day-list-header.day-add-button:hover::before,
    .grid-day-header:hover::before,
    .grid-day-named:hover > .grid-day-header::before,
    .grid-day-named:hover > .grid-lane-heads::before,
    .grid-more:hover,
    button.grid-event-overflow-label:hover,
    .month-more:hover,
    .month-day-list-more:hover,
    .summary-more:hover {
      transition-duration: var(--calendar-card-motion-in, 15ms);
    }

    .day-table td.date-column:has(.day-add-button):hover::before,
    .lane-matrix:not(.lane-matrix-scrolls)
      > .lane-day
      > .date-column:has(.day-add-button):hover::before {
      transition-duration: var(--calendar-card-motion-in, 15ms);
    }
  }

  .event-interactive:active,
  .event-button:active::before,
  .event-link:active,
  .toolbar-button:active,
  .date-navigation-segment:active,
  .mode-control:active,
  .view-switcher-segment:active,
  .toolbar-month-button:active,
  .day-way-back:active,
  .legend-chip:active,
  .custom-menu-row:active,
  .layout-menu-row:active,
  .legend-menu-row:active,
  .legend-menu-action:active,
  .legend-menu-disclose:active,
  .grid-more:active,
  button.grid-event-overflow-label:active,
  .month-more:active,
  .month-day-list-more:active,
  .summary-more:active {
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }

  /* A day's wash is pressed by the recognizer's attribute, which a press anywhere in the day
     sets (DAYS THAT ADD AN EVENT). */
  .day-table[data-add-pressed] td.date-column::before,
  .lane-day[data-add-pressed] > .date-column::before,
  .day-column[data-add-pressed] .column-day-header.day-add-button::after,
  .grid-day-header[data-add-pressed] > .column-day-header.day-add-button::after,
  .grid-day-header[data-add-pressed]::before,
  .grid-day-header[data-add-pressed] + .grid-lane-heads::before,
  .month-day-list[data-add-pressed] .month-day-list-header.day-add-button::before {
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }

  /* In forced colors (Windows' high contrast) a wash is discarded with every background and
     shadow, and hover and press drew nothing. There they draw an outline in the system's highlight
     instead: dashed under the pointer and doubled while pressed, never over the keyboard's ring,
     which is solid (backlog item 732). */
  @media (forced-colors: active) {
    @media (hover: hover) {
      .event-interactive:hover:not(:focus-visible),
      .event-link:hover:not(:focus-visible),
      .toolbar-button:hover:not(:focus-visible),
      .date-navigation-segment:hover:not(:focus-visible),
      .mode-control:hover:not(:focus-visible),
      .view-switcher-segment:hover:not(:focus-visible),
      .toolbar-month-button:hover:not(:focus-visible),
      .day-way-back:hover:not(:focus-visible),
      .legend-chip:hover:not(:focus-visible),
      .custom-menu-row:hover:not(:focus-visible),
      .layout-menu-row:hover:not(:focus-visible),
      .legend-menu-row:hover:not(:focus-visible),
      .legend-menu-action:hover:not(:focus-visible),
      .legend-menu-disclose:hover:not(:focus-visible),
      .column-day-header.day-add-button:hover:not(:focus-visible),
      .month-day-list-header.day-add-button:hover:not(:focus-visible),
      .grid-more:hover:not(:focus-visible),
      .grid-past-mark:hover:not(:focus-visible),
      button.grid-event-overflow-label:hover:not(:focus-visible),
      .month-more:hover:not(:focus-visible),
      .month-day-list-more:hover:not(:focus-visible),
      .summary-more:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }

      .date-column:has(.day-add-button):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }

      .grid-day-named:has(> .grid-day-header > .day-add-button):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .event-interactive:active:not(:focus-visible),
    .event-link:active:not(:focus-visible),
    .toolbar-button:active:not(:focus-visible),
    .date-navigation-segment:active:not(:focus-visible),
    .mode-control:active:not(:focus-visible),
    .view-switcher-segment:active:not(:focus-visible),
    .toolbar-month-button:active:not(:focus-visible),
    .day-way-back:active:not(:focus-visible),
    .legend-chip:active:not(:focus-visible),
    .custom-menu-row:active:not(:focus-visible),
    .layout-menu-row:active:not(:focus-visible),
    .legend-menu-row:active:not(:focus-visible),
    .legend-menu-action:active:not(:focus-visible),
    .legend-menu-disclose:active:not(:focus-visible),
    .column-day-header.day-add-button:active:not(:focus-visible),
    .month-day-list-header.day-add-button:active:not(:focus-visible),
    .grid-more:active:not(:focus-visible),
    .grid-past-mark:active:not(:focus-visible),
    button.grid-event-overflow-label:active:not(:focus-visible),
    .month-more:active:not(:focus-visible),
    .month-day-list-more:active:not(:focus-visible),
    .summary-more:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .date-column:has(.day-add-button):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .grid-day-named:has(> .grid-day-header > .day-add-button):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    /* The day and its lanes' names share one outline. */
    .grid-day-named > .grid-day-header > .day-add-button:not(:focus-visible) {
      outline: none;
    }
  }

  ha-card:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
  }

  ha-card:has(> .card-tap-control:focus-visible) {
    outline: 2px solid var(--calendar-card-focus-ring-color);
  }

  /* The control that runs the card's tap while the card hosts controls of its own (render.ts,
     TapControl). It covers the card, so a screen reader's highlight and the focus ring above
     both show the card, and draws nothing itself. It takes no pointer input: a tap on the card
     lands on whatever is under it, as it always did. */
  .card-tap-control {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    opacity: 0;
    pointer-events: none;
  }

  /* What only a pointer could reach otherwise, a hold on the card or a day's empty space, as a
     button for the keyboard: seen only while the keyboard is on it, over what it covers, so it moves
     nothing (render.ts, KeyControl). */
  .key-control {
    position: absolute;
    z-index: 10;
    inset-block-start: 6px;
    inset-inline-start: 6px;
    box-sizing: border-box;
    max-width: calc(100% - 12px);
    min-height: 32px;
    margin: 0;
    padding: 4px 14px;
    border: none;
    border-radius: 999px;
    outline: 2px solid var(--calendar-card-focus-ring-color);
    background: var(--card-background-color, Canvas);
    color: var(--primary-text-color);
    font: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .key-control:not(:focus-visible) {
    width: 1px;
    height: 1px;
    min-height: 0;
    padding: 0;
    overflow: hidden;
    outline: none;
    clip-path: inset(50%);
    white-space: nowrap;
    pointer-events: none;
  }

  /* One drawn among the days stands over the header, where the days' own fade would take it too, and
     what is pinned at their top would have the browser scroll them out from under it. */
  .content-container:has(.key-control:focus-visible) {
    scroll-padding-block: 0 !important;
  }

  :is(.content-container, .month-days):has(.key-control:focus-visible) {
    -webkit-mask-image: none !important;
    mask-image: none !important;
  }

  .header-container,
  .content-container {
    width: 100%;
  }

  /* A card with a height of its own, a card_height or a Sections slot, gives the events area what
     its header leaves: 1 1 0, which the card writes as --calendar-card-content-flex with the
     events area's own height set aside (card-size.ts). Otherwise it keeps a flex item's initial
     0 1 auto, its own height, and shrinks only under a card_max_height, where it scrolls. */
  .content-container {
    flex: var(--calendar-card-content-flex, 0 1 auto);
    max-height: var(--calendar-card-max-height, none);
    height: var(--calendar-card-height, auto);
    overflow-x: hidden;
    overflow-y: auto;
    padding-bottom: 1px;
    hyphens: auto;

    scrollbar-width: none;
  }

  /* A mouse has a bar to drag while it is over the days. A finger scrolls them itself and gets none:
     a touch screen keeps :hover on what was tapped last, so without the query a tap would leave the
     bar on for every scroll after it. */
  @media (hover: hover) and (pointer: fine) {
    .content-container:hover {
      scrollbar-width: thin;
      scrollbar-color: var(--secondary-text-color) transparent;
    }
  }

  /* Safari before 18.2 knows no scrollbar-width. */
  @media (hover: none), (pointer: coarse) {
    .content-container::-webkit-scrollbar {
      display: none;
    }
  }

  /* ----- Pinned rows -----

     The rows that stay at the top of the scrolling events area while what is under them scrolls:
     a grid's head and all-day band, a column view's day headers, a wide month's weekday names and
     the day names of the list beside a small month, pinned in that list whatever it holds. The card
     pins the others only while the area scrolls and they leave it room (headPin in
     utils/head-pin.ts), so a card that never scrolls has no sticky box and is drawn as before.

     Their ground goes on once the area has scrolled (Pinned ground). A column view's header lays
     it on ::before, below its own wash (see Column view); with lanes the band under the headers
     takes it instead, below its gray (see Columns' band). */
  .grid-head[data-pinned='alone'],
  .grid-allday-row[data-pinned],
  .column-grid[data-pinned] > .day-column .column-day-header::before,
  .column-grid.with-lanes[data-pinned] > .lane-band,
  .month-day-list-heading,
  .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
    ${PINNED_GROUND}
  }

  /* No fade begins under a day's name in that list, and a month's weekdays draw a rule there. */
  .grid-head[data-pinned='alone'],
  .grid-allday-row[data-pinned],
  .column-grid[data-pinned] > .day-column .column-day-header::before,
  .column-grid.with-lanes[data-pinned] > .lane-band {
    ${PINNED_REACH}
  }

  .card-header-placeholder {
    height: 0;
  }

  /* ===== HEADER STYLES ===== */

  /* At the start of the line, so a right-to-left card puts its title over its dates on the
     right, as it puts the dates themselves. The left float stays first as the fallback for a
     browser without inline-start, which then draws the title on the left as it always did. */
  .card-header {
    float: left;
    float: inline-start;

    margin: 0 0 16px;
    margin-inline-start: 8px;
    padding: 0;

    /* Literal fallbacks are load-bearing: undefined Home Assistant font
     * variables invalidate the whole var() without them. */
    color: var(--calendar-card-color-title, var(--primary-text-color));
    font-size: var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px));
    font-weight: var(--ha-font-weight-normal, 400);
    letter-spacing: -0.012em;
    line-height: 1.33;
  }

  /* ===== HEADER TOOLBAR ===== */

  /* Drawn only while it holds a control; without one none of these rules match and the header
     is exactly the floated title above. With one, the header holds two rows, the action row and
     then the heading row, which takes the title in as a small label over the month.

     The title in the heading row is in the secondary text color: the month is the card's
     headline then, and takes the title's size and color from title_font_size and title_color.
     Held one line tall while a templated title has no value yet, so the month does not move when
     it arrives; a title that resolves to nothing is the placeholder instead, and takes no room.
     A long title wraps within the block it shares with the month, and adds nothing to that
     block's width (contain: inline-size), so it never pushes the chips away. A flex item simply
     ignores the title's float. */
  .toolbar-identity > .card-header {
    float: none;
    contain: inline-size;
    min-height: 1.2em;
    margin: 0;
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    letter-spacing: normal;
    line-height: 1.2;
  }

  /* Without a month under it, where the overlay's Close is all the toolbar holds, the title is the
     card's headline again, as it is with no toolbar at all. */
  .toolbar-heading.no-month > .toolbar-identity > .card-header {
    color: var(--calendar-card-color-title, var(--primary-text-color));
    font-size: var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px));
    font-weight: var(--ha-font-weight-normal, 400);
    letter-spacing: -0.012em;
    line-height: 1.33;
  }

  /* No inline-end padding anywhere in the toolbar, so its end edge is the content box's in
     every view: list pads the card 16px on that side, column and grid 16px on both. The 8px
     inline start lines the rows up with the title's margin, and column and grid drop both. */
  .card-toolbar {
    box-sizing: border-box;
    min-width: 0;
    padding-inline-start: 8px;
  }

  /* The action row. Its start and its end are groups that share the room the switcher leaves
     equally, so the switcher sits in the middle of the card while both fit in half of it, and
     between them where one does not. Each group is at least as wide as its controls, so the row
     wraps rather than squeezes them: only a card too narrow for every icon on one line puts the
     end group on a line of its own, still at the end. */
  .card-toolbar.toolbar-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  .toolbar-start,
  .toolbar-end {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    gap: 8px;
    min-width: max-content;
  }

  .toolbar-end {
    justify-content: flex-end;
  }

  /* The heading row, last above the days: the title over the month at its start, the date
     navigation at its end, in every layout, so a press on next lands on the same spot page after
     page.

     Where the chips do not show, the title's block takes what the arrows leave, and the month may
     shrink: to its short form, then cut short. While they show, they sit between the two by the
     action row's own rule, the block and the arrows' group sharing the room beside them equally,
     so the chips are centered under the view switcher while there is room for that. The block
     then keeps the room of the month's widest name, so paging never moves the chips either.

     The arrows and the chips are smaller than the action row's controls, 24px against 36px, in
     proportion to the month beside them, and centered on its capitals: a pill much taller than
     the letters, its bottom edge on their baseline, rose far above them and read as misaligned.
     The row aligns its items' feet, and the card measures how far the middle of the month's
     capitals stands above that foot (_syncHeadingMiddle) and writes it here; each control is
     raised so its own middle sits there. They reach up beside the title rather than make the row
     taller. Until the card has measured, 15px stands in, what the default title size measures in
     most fonts; never a share of the title's size, which may be a keyword or a percentage rather
     than a length. */
  .card-toolbar.toolbar-heading {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    margin-bottom: 12px;
  }

  /* One height for all that can be pressed in the row but the month itself: the arrows, home, the mode
     button, the way back and the chips. The row's own, 24px, and as tall as a line of their words where
     text is larger, whether a theme or the device enlarged it. An em, so it is read in each control's own
     text size, whatever unit or keyword a theme gives that in; and since only they have that size, what
     a control is taller than the row's it reaches past it on both sides (margin-block), and nothing
     around them has to know. */
  .toolbar-heading,
  .header-container > .day-way-back {
    --calendar-card-heading-line: 24px;
    --calendar-card-heading-control: max(
      var(--calendar-card-heading-line),
      calc(1.2 * var(--calendar-card-text-em, 1em))
    );
  }

  .toolbar-heading.large-controls {
    --calendar-card-heading-line: 32px;
  }

  /* Beside Close alone, or in a title's row, which hold the action row's buttons, it is theirs. */
  .toolbar-heading.no-month,
  .todo-title-end {
    --calendar-card-heading-line: 36px;
    --calendar-card-heading-control: max(
      var(--calendar-card-heading-line),
      calc(1.2 * var(--calendar-card-text-em, 1em))
    );
  }

  /* Without the chips it takes everything the arrows leave, so a long title has that much room
     to wrap in; with them, its share of the room beside them. The title and the month stretch
     across it, the month's words keeping to its start. */
  .toolbar-identity {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
  }

  .toolbar-heading.chips-shown > .toolbar-identity {
    flex: 1 1 0;
    min-width: max-content;
  }

  .toolbar-heading > .toolbar-heading-end {
    margin-block-end: calc(
      var(--calendar-card-heading-middle, 15px) - var(--calendar-card-heading-line, 24px) / 2
    );
  }

  .toolbar-heading-end {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: flex-end;
    margin-inline-start: auto;
  }

  .toolbar-heading.chips-shown > .toolbar-heading-end {
    flex: 1 1 0;
    min-width: max-content;
  }

  /* The month, in the title's type: the card's headline while the toolbar is drawn. Behind it,
     in the same grid cell, every month in the form drawn keeps the room of the widest. The cell
     can shrink below that, and the month below its words, so on a card too narrow for the
     month and the arrows together it is cut short rather than pushed past the card's edge.
     Tabular figures, so every year is as wide as the one the reserve was written with. */
  .toolbar-month {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, max-content);
    align-items: center;
    align-self: stretch;
    min-width: 0;
    color: var(--calendar-card-color-title, var(--primary-text-color));
    font-size: var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px));
    font-weight: var(--ha-font-weight-normal, 400);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.012em;
    line-height: 1.2;
  }

  /* As a control the month is a button, padded so a press around its words lands on it; it is
     pulled back by as much, so its words still line up with the title above them. */
  .toolbar-month.with-picker {
    margin-inline-start: -8px;
  }

  .toolbar-month-reserve,
  .toolbar-month-probe {
    display: grid;
    white-space: nowrap;
  }

  .toolbar-month-reserve > span,
  .toolbar-month-probe > span {
    grid-area: 1 / 1;
  }

  /* The button's own padding and caret, so each copy is as wide as the button would be holding
     its widest month. */
  .toolbar-month.with-picker .toolbar-month-reserve,
  .toolbar-month.with-picker .toolbar-month-probe {
    padding-inline: 8px 28px;
  }

  .toolbar-month-reserve {
    grid-area: 1 / 1;
    overflow: hidden;
    visibility: hidden;
  }

  /* The months in full, laid over one another out of the flow, for the card to measure whichever
     form is drawn (_syncMonthFit). Inside a box of no size, so they never widen anything. */
  .toolbar-month-measure {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    width: 0;
    height: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  .toolbar-month-probe {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    justify-items: start;
  }

  /* Holds the button and the input that lends it the picker, so the input covers the button
     alone and the picker opens under the month. */
  .toolbar-month-slot {
    position: relative;
    display: flex;
    grid-area: 1 / 1;
    justify-self: start;
    min-width: 0;
    max-width: 100%;
  }

  /* The title stands right over the month, as in every other heading row, so a card moves nothing
     as it changes into Month or a day and back. */
  .toolbar-heading.shared-title-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 0;
  }

  /* The month stands in full beside the chips, as everywhere else: the strip takes what it leaves. */
  .toolbar-heading.shared-title-row.chips-shown {
    grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) auto;
  }

  .shared-title-row .toolbar-identity {
    display: contents;
  }

  /* A line of its own, and an empty one without a title: in the first cell, the placeholder would
     move the month to the row's end and the arrows under it. */
  .shared-title-row .toolbar-identity > :is(.card-header, .card-header-placeholder) {
    grid-column: 1 / -1;
  }

  .shared-title-row .toolbar-identity > .card-header {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* The card's title on one line, cut along the inline axis alone, so marks above and below its
     letters are drawn whole; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .shared-title-row .toolbar-identity > .card-header {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .shared-title-row .toolbar-title {
    align-self: start;
  }

  .toolbar-heading.shared-title-row > .day-way-back {
    grid-column: 1 / -1;
    justify-self: end;
    margin-block-start: calc(
      8px + (var(--calendar-card-heading-line, 24px) - var(--calendar-card-heading-control, 24px)) /
        2
    );
  }

  .toolbar-title {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .toolbar-facts {
    min-width: 0;
    overflow: hidden;
  }

  .shared-month-title {
    max-inline-size: calc(var(--month-title-budget, 100%) + 24px);
  }

  .shared-month-title .toolbar-month-slot {
    padding-inline-end: 24px;
    box-sizing: border-box;
  }

  /* On one baseline, on which the box that measures the capitals stands (.toolbar-month-cap). */
  .shared-month-title .toolbar-month-text {
    display: flex;
    align-items: baseline;
    min-inline-size: 0;
    overflow: visible;
    white-space: pre;
  }

  .shared-month-title .toolbar-month-text > :not(.toolbar-month-name) {
    flex: none;
  }

  .shared-month-title .toolbar-month-name {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* In a shared title the month's name is what is cut, never the year beside it, so it cuts along
     the inline axis alone, as the whole month does elsewhere, and Thai's marks are drawn whole. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .shared-month-title .toolbar-month-name {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .shared-month-title .toolbar-month-button {
    position: absolute;
    inset-block: 0;
    inset-inline: -8px 0;
    justify-content: flex-end;
    max-width: none;
    padding-inline-end: 0;
  }

  .shared-month-title .toolbar-month-label::after {
    content: none;
  }

  .title-arrow-probe {
    position: absolute;
    width: var(--calendar-card-heading-control, 24px);
  }

  /* A pill exactly the month's line tall, close around its words, so the month sits close under
     the title and its hover never reaches the title above it; the touch target reaches beyond it
     (below). */
  .toolbar-month-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    margin: 0;
    padding-block: 0;
    padding-inline: 8px 4px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* The caret follows the month, so it marks the words rather than the far end of the room
     kept for them. */
  .toolbar-month-label {
    display: flex;
    align-items: center;
    min-width: 0;
    white-space: nowrap;
  }

  .toolbar-month-text {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* It hides only a month too long for the row, so it cuts along the inline axis alone, and the
     marks Thai sets above and below a month are drawn whole; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .toolbar-month-text {
      overflow-x: clip;
      overflow-y: visible;
      min-width: 0;
    }
  }

  /* The month's own name, bold, with the year beside it at the heading's regular weight, so the
     month reads first, as a desktop calendar sets it. Home Assistant's bold, the weight its own
     headings take. Every copy of the heading marks its month so, the reserve and the months the
     card measures too, so the room kept and the width measured are those of the words drawn; a
     rule on this class reaches them all at once. */
  .toolbar-month-name {
    font-weight: var(--ha-font-weight-bold, 700);
  }

  .toolbar-month-icon {
    flex: none;
    width: 24px;
    height: 24px;
    fill: currentColor;
    color: var(--secondary-text-color);
  }

  /* An empty box one capital tall, standing on the month's baseline, which the card reads to
     center the controls beside the month on its capitals. A browser without the cap unit takes
     0.7em, near enough for most fonts. */
  .toolbar-month-cap {
    display: inline-block;
    width: 0;
    height: 0.7em;
    height: 1cap;
    vertical-align: baseline;
  }

  /* Read out rather than shown: the dates on screen, which the month names the page for, and whose
     an event is where its row draws no face or label that says so, for assistive technology. */
  .toolbar-range-text,
  .month-days-status,
  .lane-failed-status,
  .label-name {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
    /* Never in what someone selects and copies of a row, since they never saw it. */
    -webkit-user-select: none;
    user-select: none;
  }

  /* Previous, home and next: three round buttons close together, each a pill of its own like the
     action row's, smaller, beside the month rather than among the actions. */
  .date-navigation {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: var(--calendar-card-heading-line, 24px);
  }

  .date-navigation-segment,
  .mode-control {
    width: var(--calendar-card-heading-control, 24px);
    height: var(--calendar-card-heading-control, 24px);
    padding: 0;
    border-radius: 999px;
    background: var(--calendar-card-toolbar-fill);
  }

  /* The arrows fill as much of the smaller button as they would of a larger one: a chevron is
     drawn half as tall as its icon box, so 21px in 24 makes it 44% of the button's height. The house
     fills more of its box, and at 15px stands as tall as they do. */
  .date-navigation-segment .toolbar-button-icon,
  .mode-control .toolbar-button-icon {
    width: calc(0.625 * var(--calendar-card-heading-control, 24px));
    height: calc(0.625 * var(--calendar-card-heading-control, 24px));
  }

  .date-navigation-segment .date-navigation-direction {
    width: calc(0.875 * var(--calendar-card-heading-control, 24px));
    height: calc(0.875 * var(--calendar-card-heading-control, 24px));
  }

  /* Drawn for left-to-right reading. Where the card reads right to left, previous is the
     arrow pointing right. */
  .date-navigation-direction:dir(rtl) {
    transform: scaleX(-1);
  }

  /* Days about to give way to another page's. The delay keeps a page that loads quickly from
     flickering; leaving the state is immediate. */
  .content-container.page-pending {
    opacity: 0.5;
    transition: opacity 120ms ease 150ms;
  }

  /* Every control in the bar shares one look, so they read as one family and none of them
     competes with the events: a neutral pill, the text color washed into the card at 8%,
     36px tall, with a 44px touch target around it (below). The wash is mixed into transparent
     rather than named, so it follows any card background a theme sets.

     A control with a fill under the pointer or pressed takes the card's own hover color, the
     accent its ripple and an untinted event wash in, laid over the gray at the wash's 8% and 16%
     so the control stays at least as solid as its neighbors. Mixed into transparent instead, the
     add button would turn paler than the bar on hover in a light theme. A control without a
     fill washes as an event does instead (Hover only where there is a real pointer, below).
     Resting, the bar stays neutral, and the selected view stays raised rather than tinted.

     The toolbar's own custom properties are set here rather than on the card, and only
     while there is a toolbar: none of this costs a card without one anything. Both rows are
     .card-toolbar, so the chips and the filter's menu, inside them, take them too. */
  .card-toolbar,
  .day-way-back,
  .month-fold,
  .calendars-hidden,
  .fetch-error,
  .lane-failed,
  .summary-line,
  .now-next,
  .week-tray,
  .week-row.over-lanes {
    ${TOOLBAR_FILLS}
    ${TOOLBAR_SELECTED}
  }

  /* Without color-mix() (Safari before 16.2) the three fills above are invalid wherever they are
     read, and every control in the bar loses its pill. A color cannot be made translucent there,
     so they are a neutral gray, which darkens a light card and lightens a dark one alike. Gray is
     about half as far from either default card as the text color is, so the resting fill takes
     it at about twice the text's 8%, and hover and press step it deeper rather than toward the
     accent. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .card-toolbar,
    .day-way-back,
    .month-fold,
    .calendars-hidden,
    .fetch-error,
    .lane-failed,
    .summary-line,
    .now-next,
    .week-tray,
    .week-row.over-lanes {
      ${TOOLBAR_FILLS_WITHOUT_COLOR_MIX}
    }
  }

  /* The selected segment is raised out of the track, so it must be lighter than the track in
     both color schemes. The card's own background is, in a light one. In a dark one it is
     darker than a track washed with light text, which reads as pressed in rather than
     raised, so there the segment takes more of the text color instead. Home Assistant sets
     the page's color-scheme from its dark mode, which is what light-dark() follows. Behind
     @supports because a var() inside a function the browser does not know invalidates the
     whole declaration instead of falling back to the one above it. */
  @supports (color: light-dark(#000, #fff)) {
    .card-toolbar {
      ${TOOLBAR_SELECTED_LIGHT_DARK}
    }
  }

  .toolbar-button,
  .view-switcher-segment,
  .date-navigation-segment,
  .mode-control {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    box-sizing: border-box;
    margin: 0;
    border: none;
    color: var(--primary-text-color);
    font-family: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .date-navigation-segment,
  .mode-control {
    margin-block: calc(
      (var(--calendar-card-heading-line, 24px) - var(--calendar-card-heading-control, 24px)) / 2
    );
  }

  /* The commands are icons, never words: a round button, named by its tooltip. */
  .toolbar-button {
    width: 36px;
    height: 36px;
    padding: 0;
    border-radius: 18px;
    background: var(--calendar-card-toolbar-fill);
  }

  .toolbar-button-icon {
    flex: none;
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  /* A button of the configuration's own, and its row in the start group's menu, draws its icon
     with Home Assistant's ha-icon: 20px, the size every other command's icon is drawn at, set as
     the icon's own font size and taken up in em, so the icon follows nothing an option sizes; in
     the text color as theirs is, whatever icon color a theme gives Home Assistant's own icons;
     and without the gap the card gives an icon that leads text. Add's row draws the add button's
     own plus, which keeps its own size. */
  .custom-button-icon,
  .custom-menu-icon {
    --mdc-icon-size: 1em;
    --icon-primary-color: currentColor;
    flex: none;
    margin: 0;
    font-size: 20px;
  }

  /* The view switcher: segments on one track, the selected one raised out of it. The track
     is the same wash as a button, so the switcher and the add button beside it are the same
     height and the same gray. */
  .view-switcher,
  .view-switcher-pill {
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
  }

  .view-switcher {
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    height: 36px;
    padding: 3px;
    border-radius: 18px;
    background: var(--calendar-card-toolbar-fill);
  }

  /* Each view is its word, or, where the card is too narrow for the words, its pictogram. */
  .view-switcher-segment {
    height: 30px;
    padding: 0 14px;
    border-radius: 15px;
    background: transparent;
    color: var(--secondary-text-color);
  }

  .view-switcher-segment.icon-only {
    width: 34px;
    padding: 0;
  }

  /* Under a see-through card background, paintSelectedView in rendering/toolbar.ts hands the
     background color an opaque one in its own custom property, beneath any image the selected
     color draws. Where the selected color is no background color, an image or a shorthand such
     as #1c1c1c no-repeat, it hands back the color the background drew, which the fallback below
     could not take from such a value. Everywhere else the property is unset and the color is the
     selected color again, so nothing changes. */
  .view-switcher-segment.selected {
    background: var(--calendar-card-toolbar-selected);
    background-color: var(
      --calendar-card-toolbar-selected-surface,
      var(--calendar-card-toolbar-selected)
    );
    color: var(--primary-text-color);
    box-shadow: ${SELECTED_SEGMENT_SHADOW};
  }

  /* Forced colors drop the fill and the shadow that raise the selected segment, the To-dos entry
     included, so an outline in the system's selection color says which layout is shown instead,
     except while the keyboard's ring is drawn there. Under the pointer and pressed it answers as
     every control does there (HOVER MOTION, backlog item 732). */
  @media (forced-colors: active) {
    .view-switcher-segment.selected:not(:focus-visible) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    @media (hover: hover) {
      .view-switcher-segment.selected:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .view-switcher-segment.selected:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }

  /* The selected segment's colors and the theme's page color, as paintSelectedView in
     rendering/toolbar.ts reads them. Never shown. The value the selected color is written in is
     kept beside it in --calendar-card-surface-value, so the reader can tell a background
     shorthand, which the segment's background color cannot fall back to, from a color. */
  .view-switcher-probe {
    display: none;
    --calendar-card-surface-value: var(--calendar-card-toolbar-selected);
    background: var(--calendar-card-toolbar-selected);
  }

  .view-switcher-probe.view-switcher-page {
    background: none;
    background-color: var(--primary-background-color);
  }

  /* The pictogram is drawn in a 48 by 32 frame; this keeps its proportions at icon size. */
  .view-switcher-icon {
    flex: none;
    width: 24px;
    height: 16px;
  }

  /* The switcher collapsed into one button on a narrow card (utils/toolbar-fold.ts): a pill
     rather than a round command, the selected view's pictogram and a caret, 10 + 24 + 2 + 20 + 4
     = 60px, the width the plan's numbers in toolbar-fold.test.ts rest on. The caret is the
     month's, the toolbar's sign for a control that opens a picker, and sits close to the
     pictogram, its own padding giving the end its room. Padded by inline side, so a right-to-left
     card puts the caret first. */
  .view-switcher-collapsed {
    display: inline-flex;
  }

  .toolbar-button.view-switcher-pill {
    width: 60px;
    gap: 2px;
    padding-block: 0;
    padding-inline: 10px 4px;
  }

  .view-switcher-caret {
    flex: none;
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  /* A row of the collapsed switcher's menu: the view's pictogram in the secondary color, as an
     unselected segment draws it, and its word. The selected view's pictogram takes the text color,
     as the raised segment's does, and its row a check ahead of the pictogram (THE CARD'S MENUS),
     so it is marked by more than color. */
  .layout-menu-row .view-switcher-icon {
    color: var(--secondary-text-color);
  }

  .layout-menu-row.selected .view-switcher-icon {
    color: var(--primary-text-color);
  }

  .layout-menu-label {
    flex: 1 1 auto;
  }

  /* Touch targets. Every control answers a press 44px tall, as touch guidelines ask, through an
     invisible box around it that never overlaps a neighbor's, so a press between two goes to the
     nearer. A button in the action row, 36px, grows 4px each way, which the 8px gaps hold. A chip
     or an arrow, 24px, grows 10px up and down, and 2px across, for their 5px and 4px gaps; the
     first and last arrows 6px outward, where the row's 8px gap holds that and a chip's 2px. A
     segment on the switcher's track grows 7px up and down, and across only at the track's two
     ends, 7px: inside the track the segments touch, and stay as wide as they are drawn. The
     month button grows mostly downward (below). */
  .toolbar-button::before,
  .view-switcher-segment::before,
  .date-navigation-segment::before,
  .mode-control::before,
  .legend-chip::before {
    content: '';
    position: absolute;
    inset: -4px;
  }

  .view-switcher-segment::before {
    inset-block: -7px;
    inset-inline: 0;
  }

  .view-switcher-segment:first-child::before {
    inset-inline-start: -7px;
  }

  .view-switcher-segment:last-child::before {
    inset-inline-end: -7px;
  }

  .legend-chip::before,
  .date-navigation-segment::before,
  .mode-control::before {
    inset-block: -10px;
    inset-inline: -2px;
  }

  .date-navigation-segment:first-child::before {
    inset-inline-start: -6px;
  }

  .date-navigation-segment:last-child::before {
    inset-inline-end: -6px;
  }

  /* The month button: 10px down, into the gap above the days, and only 2px up, so the title
     above it, which runs the card's own tap action, keeps nearly all of its line; nothing across,
     where its padding already reaches. */
  .toolbar-month-button::before {
    content: '';
    position: absolute;
    inset-block: -2px -10px;
    inset-inline: 0;
  }

  /* toolbar.size: large, for a finger on a touch screen: the arrows, home and the chips are drawn
     32px, between their usual 24px and the action row's 36px, the month and the action row as
     they always are. Spaced and drawn by the action row's own rules, so the bar reads as one:
     8px gaps, icons at the action row's 20px, whose lines are as heavy as search's and refresh's,
     and chips with their text size. Each is centered on the month's capitals by half its own
     height, as at 24px, so the header is no taller beside a title over the month. Their touch
     targets reach 4px across, as the action row's do, inside the 8px gaps, and 6px up and down,
     so they answer a press 44px tall as every control in the bar does. The chips' box pads
     itself by as much, so it clips none of them. */
  .large-controls .date-navigation {
    gap: 8px;
  }

  .large-controls .date-navigation-segment .date-navigation-direction {
    width: calc(0.625 * var(--calendar-card-heading-control, 24px));
    height: calc(0.625 * var(--calendar-card-heading-control, 24px));
  }

  .large-controls .toolbar-legend {
    margin: -6px -4px;
    margin-block-end: calc(
      var(--calendar-card-heading-middle, 15px) - var(--calendar-card-heading-line, 24px) / 2 - 6px
    );
    padding: 6px 4px;
  }

  .large-controls .legend-chips {
    gap: 8px;
  }

  .large-controls .legend-chip {
    padding: 0 14px;
  }

  .large-controls .legend-chip::before,
  .large-controls .date-navigation-segment::before,
  .large-controls .mode-control::before,
  .large-controls .date-navigation-segment:first-child::before,
  .large-controls .date-navigation-segment:last-child::before {
    inset-block: -6px;
    inset-inline: -4px;
  }

  /* While the card loads, the refresh button's icon turns, as the corner spinner it stands in
     for does. */
  .refresh-button.busy .toolbar-button-icon {
    animation: ccp-spin 1s linear infinite;
  }

  /* A load the card started itself, such as a page not loaded yet, turns the icon only once it
     has lasted as long as the dimmed days wait (.page-pending): one that ends at once, as most
     do, never flickers it, and where the days dim the icon turns with them. A refresh someone
     asked for turns at once. */
  .refresh-button.busy.unasked .toolbar-button-icon {
    animation-delay: 150ms;
  }

  /* WebKit can leave the old SVG animation running after its name is removed. */
  .refresh-button:not(.busy) .toolbar-button-icon {
    animation-play-state: paused;
  }

  /* A refresh someone asked for then shows how it ended, for a moment: a check where it went
     well, an alert where a calendar could not be loaded. Reset shows its check the same way, and
     home a filled house after a press that brought the card back. The button takes the color as
     a wash as strong as a press, and the icon takes its ink. Specific enough to hold over the
     hover and press rules, since the pointer that pressed it is usually still on it. */
  .toolbar-button.refresh-button.refresh-done,
  .toolbar-button.reset-button.reset-done,
  .date-navigation .date-navigation-segment.home-done {
    --calendar-card-accent-ink-source: var(--success-color, #4caf50);
    background: color-mix(
      in srgb,
      var(--success-color, #4caf50) 20%,
      var(--calendar-card-toolbar-fill)
    );
  }

  .toolbar-button.refresh-button.refresh-failed {
    --calendar-card-accent-ink-source: var(--error-color, #db4437);
    background: color-mix(
      in srgb,
      var(--error-color, #db4437) 20%,
      var(--calendar-card-toolbar-fill)
    );
  }

  /* Without color-mix() the button keeps its resting gray, and the icon alone carries the
     color, as it does in full above. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .toolbar-button.refresh-button.refresh-done,
    .toolbar-button.reset-button.reset-done,
    .date-navigation .date-navigation-segment.home-done,
    .toolbar-button.refresh-button.refresh-failed {
      background: var(--calendar-card-toolbar-fill);
    }
  }

  .refresh-done .toolbar-button-icon,
  .reset-done .toolbar-button-icon,
  .home-done .toolbar-button-icon,
  .refresh-failed .toolbar-button-icon,
  .loading-indicator-icon {
    fill: ${WASHED_INK};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .refresh-done .toolbar-button-icon,
    .reset-done .toolbar-button-icon,
    .home-done .toolbar-button-icon,
    .refresh-failed .toolbar-button-icon,
    .loading-indicator-icon {
      fill: var(--calendar-card-accent-ink);
    }
  }

  .loading-indicator.refresh-done {
    --calendar-card-accent-ink-source: var(--success-color, #4caf50);
  }

  .loading-indicator.refresh-failed {
    --calendar-card-accent-ink-source: var(--error-color, #db4437);
  }

  /* The overlay's Close: the pill every command is, washed with the theme's error color so it
     reads as the way out at a glance, and its cross in that color's ink. It deepens under the pointer
     and while pressed as the others do, from its own wash. Specific enough to hold over the hover
     and press rules. Without color-mix() the wash is a fixed translucent red, which reads on a
     light card and a dark one alike. */
  .toolbar-button.close-button {
    --calendar-card-accent-ink-source: var(--error-color, #db4437);
    color: ${WASHED_INK};
    background: color-mix(
      in srgb,
      var(--error-color, #db4437) 16%,
      var(--calendar-card-toolbar-fill)
    );
  }

  @media (hover: hover) {
    .toolbar-button.close-button:hover {
      background: color-mix(
        in srgb,
        var(--error-color, #db4437) 24%,
        var(--calendar-card-toolbar-fill)
      );
    }
  }

  .toolbar-button.close-button:active {
    background: color-mix(
      in srgb,
      var(--error-color, #db4437) 32%,
      var(--calendar-card-toolbar-fill)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .toolbar-button.close-button {
      color: var(--primary-text-color);
      background: rgba(219, 68, 55, 0.18);
    }
    @media (hover: hover) {
      .toolbar-button.close-button:hover {
        background: rgba(219, 68, 55, 0.24);
      }
    }
    .toolbar-button.close-button:active {
      background: rgba(219, 68, 55, 0.3);
    }
  }

  /* Alone at the heading row's end, where the action row would hold nothing else, it keeps the
     action row's size and is centered where the date navigation's smaller pills are, on the
     month's capitals, by taking back the 12px it stands taller than they do. */
  .toolbar-heading-end > .close-button {
    margin-block: -6px;
  }

  .toolbar-heading-end > .date-navigation + .close-button {
    margin-inline-start: 8px;
  }

  /* Reset with nothing to undo: hidden, and out of the tab order and away from assistive
     technology with it, but keeping its room, so nothing in the row moves when it appears. A
     button a keyboard holds, after a press that did its work, stays until focus moves on,
     dimmed as a layout too wide for the card is and with no hover or press wash, so a keyboard
     is never left on nothing. Specific enough to hold over the hover and press rules, as the
     refresh outcomes are. */
  .toolbar-button.reset-button.unavailable:not(.reset-done) {
    background: var(--calendar-card-toolbar-fill);
    opacity: 0.38;
    cursor: default;
  }

  /* It fades out rather than vanishing, after the check a press shows (.reset-done), still
     showing the check and its wash, and the visibility follows once the fade is over; the card
     gives it its U-turn back only then (RESET_FADE). Appearing is immediate. Only a keyboard's
     focus keeps it, since a pointer press focuses a button in some browsers and would otherwise
     hold it there until the next press elsewhere. Alone in its row it is never hidden, only
     dimmed, so the row is never an empty strip over the month. */
  .toolbar-button.reset-button.unavailable:not(.alone):not(:focus-visible) {
    visibility: hidden;
    opacity: 0;
    transition:
      opacity 200ms ease,
      visibility 0s linear 200ms;
  }

  @media (prefers-reduced-motion: reduce) {
    .toolbar-button.reset-button.unavailable:not(.alone):not(:focus-visible) {
      transition: none;
    }
  }

  /* The folded legend carries a dot in the theme's primary color while this device hides a
     calendar the configuration does not start hidden, so a card filtered behind a closed menu
     still says so; beside chips, which show it, it carries none. Ringed in the card's background,
     so it reads on the gray pill and off it. */
  .legend-button {
    position: relative;
  }

  .legend-button.filtered::after {
    content: '';
    position: absolute;
    top: 5px;
    inset-inline-end: 5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary-color);
    box-shadow: 0 0 0 2px var(--calendar-card-background-color, var(--card-background-color));
  }

  /* Forced colors drop the dot's fill and its ring, so an outline in the system's selection color
     draws it instead. */
  @media (forced-colors: active) {
    .legend-button.filtered::after {
      outline: 2px solid Highlight;
    }
  }

  /* ===== CALENDAR LEGEND ===== */

  /* The legend's chips, in the middle of the heading row. All of them, or a strip that scrolls
     while three of them fit (below), or none: below three they fold into the filter button in the
     action row instead (syncLegendFit in filter-controller.ts), so chips that fit never move under a finger.
     The box leaves the month and the arrows their room and shrinks itself. Padded all round and
     pulled back by as much, so a focus ring and the touch target around a chip are not clipped
     with it. */
  .toolbar-legend {
    flex: 0 1 auto;
    box-sizing: border-box;
    min-width: 0;
    overflow: hidden;
    margin: -10px -4px;
    margin-block-end: calc(
      var(--calendar-card-heading-middle, 15px) - var(--calendar-card-heading-line, 24px) / 2 - 10px
    );
    padding: 10px 4px;
    cursor: default;
  }

  .legend-chips {
    display: flex;
    gap: 5px;
    width: max-content;
  }

  /* A pill tinted in its calendar's accent, so the legend is the key to the colors on the
     events below; a hidden calendar's turns the toolbar's gray. Mixed into transparent, so the
     tint follows any card background a theme sets. */
  .legend-chip {
    position: relative;
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--calendar-card-heading-control, 24px);
    margin: 0;
    margin-block: calc(
      (var(--calendar-card-heading-line, 24px) - var(--calendar-card-heading-control, 24px)) / 2
    );
    padding: 0 12px;
    border: none;
    border-radius: 999px;
    background: color-mix(in srgb, var(--calendar-card-legend-color) 24%, transparent);
    color: var(--primary-text-color);
    font-family: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-chip.hidden-calendar {
    background: var(--calendar-card-toolbar-fill);
    color: var(--secondary-text-color);
  }

  /* Forced colors drop the tint that tells a shown calendar's chip from a hidden one's, and set
     both names in the same color. Each keeps a shape of its own in system colors, as a person's
     chip does: shown, a solid edge; hidden, a dashed one, with the name grayed in the system's
     color for it. An edge rather than an outline, which the pointer and the keyboard draw. The
     edge takes 1px from inside the chip, so its 44px target reaches 1px further, and the pointer's
     and the press's outlines are drawn 1px further in, inside the edge rather than on it. */
  @media (forced-colors: active) {
    .legend-chip {
      border: 1px solid ButtonText;
    }

    .legend-chip.hidden-calendar {
      border-style: dashed;
      border-color: GrayText;
      color: GrayText;
    }

    .legend-chip::before {
      inset-block: -11px;
      inset-inline: -3px;
    }

    .large-controls .legend-chip::before {
      inset-block: -7px;
      inset-inline: -5px;
    }

    @media (hover: hover) {
      .legend-chip:hover:not(:focus-visible) {
        outline-offset: -2px;
      }
    }

    .legend-chip:active:not(:focus-visible) {
      outline-offset: -4px;
    }
  }

  /* Chips that do not all fit, while three of them do, scroll sideways in their own box
     (rendering/chip-strip.ts). The strip stands 16px from the title's block and from the arrows,
     the header's next step above the row's 8px, and keeps its 4px gutter at the end for a focus
     ring rather than giving it back. No scrollbar: the strip fades on a side with more chips
     beyond it (edge-fade.ts). The strip owns its sideways scroll, so a swipe that reaches an end
     stops there rather than moving the page. */
  .card-toolbar.toolbar-heading.chips-scroll {
    column-gap: 16px;
  }

  .toolbar-heading .toolbar-legend.scrolls {
    margin-inline-end: 0;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    -webkit-user-select: none;
    user-select: none;
  }

  .toolbar-legend.scrolls::-webkit-scrollbar {
    display: none;
  }

  /* While a mouse drags the strip, the chip it started on keeps its tint rather than reading as
     pressed: the drag toggles nothing. */
  .toolbar-legend.scrolls[data-dragging],
  .toolbar-legend.scrolls[data-dragging] .legend-chip {
    cursor: grabbing;
  }

  .toolbar-legend.scrolls[data-dragging] .legend-chip:not(.hidden-calendar) {
    background: color-mix(in srgb, var(--calendar-card-legend-color) 24%, transparent);
  }

  .toolbar-legend.scrolls[data-dragging] .legend-chip.hidden-calendar {
    background: var(--calendar-card-toolbar-fill);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .toolbar-legend.scrolls[data-dragging] .legend-chip:not(.hidden-calendar) {
      background: rgba(128, 128, 128, 0.24);
    }
  }

  /* A long name is cut short with an ellipsis, so one calendar cannot take the whole row; its
     full name is the chip's tooltip then (markShortenedChips in rendering/legend.ts). */
  .legend-chip-label {
    min-width: 0;
    max-width: 14em;
    overflow: hidden;
    text-overflow: ellipsis;
    /* Room above and below its line, for descenders and marks; see "Marks above and below the
       line". */
    padding-block: 0.5em;
    margin-block: -0.5em;
  }

  /* The month, a chip's name, a day's weather in column and grid view, a month day list's name and
     a lane's name cut their text at their inline edges too, and keep the room event text keeps
     there, so a mark or a letter leaning past the first or last letter is drawn whole; see "Marks
     above and below the line". */
  .toolbar-month-text,
  .shared-month-title .toolbar-month-name,
  .legend-chip-label,
  .column-date-content .weather,
  .month-day-list-fit,
  .lane-name {
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The menu a folded legend opens, and the one the configuration's own buttons fold into: a
     list floating over the events, drawn by the browser on its top layer, which is why the
     card's clipping does not reach it. Placed beside its button by placeMenu in
     rendering/menu.ts, and given a height there when it is taller than the room. Its font is set for itself, so nothing it sits inside can change it. Its
     surface is the theme's card background rather than this card's own, which
     background_color may have made transparent. A menu has to be opaque to be read over the
     events, and a theme made for a wallpaper makes its card background see-through, so where
     it is, paintMenu in rendering/menu.ts hands the background color an opaque one, that
     background laid over the theme's page color, in its own custom property, beneath any image
     the card background draws. Everywhere else it hands the card background's own color back, so
     nothing changes; the fallback here is only what a closed menu holds before its first paint. */
  .legend-menu,
  .custom-menu,
  .layout-menu {
    position: fixed;
    inset: auto;
    box-sizing: border-box;
    min-width: 200px;
    max-width: calc(100vw - 16px);
    margin: 0;
    padding: 4px;
    overflow: hidden;
    border: ${MENU_EDGE};
    border-radius: ${MENU_RADIUS};
    background: var(--ha-card-background, var(--card-background-color, #fff));
    background-color: var(
      --calendar-card-legend-menu-surface,
      var(--ha-card-background, var(--card-background-color, #fff))
    );
    color: var(--primary-text-color);
    box-shadow: ${MENU_SHADOW};
    font-family: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-normal, 400);
    line-height: 1.3;
  }

  /* Forced colors drop the shadow, and the hairline is what keeps the menu apart from the card. */
  @media (forced-colors: active) {
    .legend-menu,
    .custom-menu,
    .layout-menu {
      border-color: CanvasText;
    }
  }

  /* Nothing dims behind it: it is a menu, not a dialog asking for an answer. A press out there
     closes it. */
  .legend-menu::backdrop,
  .custom-menu::backdrop,
  .layout-menu::backdrop {
    background: transparent;
  }

  /* The menu's own background and the theme's page color, as paintMenu in rendering/menu.ts
     reads them. Never shown. The value is kept beside the background in
     --calendar-card-surface-value, as the view switcher's is, for the reader they share. */
  .legend-menu-surface,
  .custom-menu-surface,
  .layout-menu-surface {
    display: none;
    --calendar-card-surface-value: var(--ha-card-background, var(--card-background-color, #fff));
    background: var(--ha-card-background, var(--card-background-color, #fff));
  }

  /* The check's tinted ink and a row's press wash, which paintMenu reads off the stand-in to test
     the check on the surface. */
  .legend-menu-surface,
  .custom-menu-surface,
  .layout-menu-surface {
    color: ${MENU_CHECK_TINT};
    outline-color: ${EVENT_WASH_PRESSED};
  }

  .legend-menu-page,
  .custom-menu-page,
  .layout-menu-page {
    display: none;
    background-color: var(--primary-background-color);
  }

  /* A menu's rows scroll inside its frame, which stays whole where they fade (edge-fade.ts). */
  .legend-menu[open],
  .custom-menu[open],
  .layout-menu[open] {
    display: flex;
    flex-direction: column;
  }

  .legend-menu-list,
  .custom-menu-list,
  .layout-menu-list {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .legend-menu-list > *,
  .custom-menu-list > *,
  .layout-menu-list > * {
    flex-shrink: 0;
  }

  /* The filter's menu (backlog item 571): rows on the menu's own surface, 2px apart, a calendar's
     color carried by its checkbox alone, so the rows read as one list rather than a stack of
     colored slabs. It takes the menus' frame, and keeps its own padding and line height. */
  .legend-menu {
    min-width: 248px;
    padding: 8px;
    line-height: 1.4;
  }

  /* A profile whose calendars and lists unfold under it gives its row a chevron, and its name
     what is left between its avatar, the chevron and Only: about 120 px in a menu 320 px wide,
     room for a name of about fifteen letters, where the 259 px the rows asked for left 59. A
     longer name still widens the menu, as before. On a screen narrower than 336 px it keeps the
     16 px the menu leaves the screen's edges, as max-width does, which a min-width would
     otherwise outweigh. */
  .legend-menu:has(.legend-menu-disclose) {
    min-width: min(320px, calc(100vw - 16px));
  }

  .legend-menu-list {
    gap: 2px;
  }

  /* How far the filter reaches, at the menu's foot, over a hairline as its buttons are above the
     rows. It takes the width the rows gave the menu and wraps in it, rather than widening it. */
  .legend-menu-scope {
    contain: inline-size;
    margin: 6px 0 0;
    padding: 8px 10px 4px;
    border-block-start: 1px solid var(--divider-color);
    color: var(--secondary-text-color);
    font-size: 12px;
  }

  /* What Show all, Hide all and Only did, for a screen reader alone. */
  .legend-menu-status,
  .legend-status {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* Show all and Hide all, side by side above the calendars and as wide as each other: text
     buttons in the theme's accent, as a menu's commands are, over a hairline that sets them apart
     from the calendars. The accent is drawn as an event's title draws its calendar's color, by the
     event ink further down, which holds it to 4.5:1 or more on the default themes for every
     Material primary. A name too long for half the menu wraps rather than widening the menu past
     the screen. */
  .legend-menu-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin-block-end: 6px;
    padding-block-end: 4px;
    border-block-end: 1px solid var(--divider-color);
  }

  .legend-menu-action {
    box-sizing: border-box;
    min-width: 0;
    min-height: 44px;
    margin: 0;
    padding-block: 4px;
    padding-inline: 12px;
    border: none;
    border-radius: 8px;
    --calendar-card-accent-ink-source: var(--primary-color);
    background: transparent;
    color: var(--calendar-card-accent-ink);
    font-family: inherit;
    font-size: inherit;
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* With nothing to change, Show all with every calendar shown or Hide all with every one
     hidden: dimmed as a view too wide for the card is, with no hover or press wash. */
  .legend-menu-action.unavailable {
    opacity: 0.38;
    cursor: default;
  }

  /* Padded by inline side, so a right-to-left menu mirrors its rows: the check sits as far
     from the right edge there as from the left one in left-to-right. A hidden calendar dims its
     name as well as emptying its box, so it never rests on color alone, and keeps its weight: the
     menu sizes to its rows and is placed again after every change, so a name drawn narrower
     would resize or move the menu under the next press. */
  .legend-menu-row {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    min-height: 44px;
    padding-block: 4px;
    padding-inline: 10px 12px;
    border-radius: 8px;
    font-weight: var(--ha-font-weight-medium, 500);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-menu-row.hidden-calendar {
    color: var(--secondary-text-color);
  }

  /* The checkbox carries the calendar's color. Shown, it is filled in the color and checked;
     a person partly shown takes a dash instead. A faint gray rim keeps a pale or a dark fill apart
     from the surface. Hidden, it is an empty box outlined in the color mixed half and half with
     the text color, which holds 3:1 on the menu for any color on the default themes (at least
     3.4:1 in a sweep of the sRGB cube, light and dark); without color-mix() it is the color itself.
     The check and the dash are black or white, whichever holds more contrast on the fill (below).
     All three draw --calendar-card-legend-solid, the color made opaque where relative colors are
     known (below): a translucent color would let the menu show through the box, so the fill would
     not be the color the ink was picked for. */
  .legend-menu-check {
    --calendar-card-legend-solid: var(--calendar-card-legend-color);
    --calendar-card-legend-ink: #fff;
    display: grid;
    flex: none;
    place-content: center;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    margin: 0;
    border: 1.5px solid var(--calendar-card-legend-solid);
    border-radius: 4px;
    background: transparent;
    color: var(--calendar-card-legend-ink);
    appearance: none;
    cursor: pointer;
  }

  .legend-menu-check:checked,
  .legend-menu-check:indeterminate {
    border: 1px solid rgba(128, 128, 128, 0.4);
    background: var(--calendar-card-legend-solid);
  }

  .legend-menu-check:checked::before,
  .legend-menu-check:indeterminate::before {
    content: '';
    width: 10px;
  }

  /* A check drawn as two borders turned a quarter, which stays a check in a right-to-left menu. */
  .legend-menu-check:checked::before {
    box-sizing: border-box;
    height: 6px;
    border-block-end: 2px solid;
    border-inline-start: 2px solid;
    transform: translateY(-1px) rotate(-45deg);
    direction: ltr;
  }

  .legend-menu-check:indeterminate::before {
    height: 2px;
    border: none;
    border-radius: 1px;
    background: currentColor;
    transform: none;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .legend-menu-check {
      border-color: color-mix(
        in srgb,
        var(--calendar-card-legend-solid) 50%,
        var(--primary-text-color)
      );
    }
  }

  /* The ink, by WCAG 2's own rule, as the popover picks Save's (popover-shell.ts): in XYZ, y is
     the relative luminance WCAG 2 reads, and 0.179 is where black and white hold the same
     contrast, so below it the ink is D65's white and above it black. CSS lab() reads the same
     lightness in one channel but in D50, which picks the weaker ink for some saturated blues.
     Gated as the card's relative colors are (#731, #742); elsewhere the ink stays white, as the
     popover's does, and a translucent color stays translucent. The ink is read from the opaque
     color and is opaque itself, so a translucent calendar's check holds as an opaque one's does. */
  @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .legend-menu-check {
      --calendar-card-legend-solid: rgb(from var(--calendar-card-legend-color) r g b / 1);
      --calendar-card-legend-ink: color(
        from var(--calendar-card-legend-solid) xyz-d65
          calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1)) clamp(0, (0.179 - y) * 100000, 1)
          calc(1.089 * clamp(0, (0.179 - y) * 100000, 1)) / 1
      );
    }
  }

  /* The filter's menu as the other menus draw a choice (A37), where FILTER_MENU_CHECK
     (filter-menu-check.ts) asks for it (A40, pending): a check first and no box or fill, nothing
     while hidden, a dash while partly shown. Under checks, the check is tinted toward the theme's primary, through
     --calendar-card-menu-check-ink, the menus' ink (THE CARD'S MENUS); under accent checks, toward
     each profile's color. A row's press wash is its profile's, so each check carries its tint in
     text-decoration-color and that wash in column-rule-color, neither of which a checkbox draws,
     and paintMenu hands a check the menu's text color where the tint would not hold 3:1 on the
     row (--calendar-card-menu-row-check-fallback). Without color-mix() it is the text color. The
     avatar and the dimmed name say the rest, as they do under the boxes. */
  .legend-menu.checks .legend-menu-check,
  .legend-menu.checks .legend-menu-check:checked,
  .legend-menu.checks .legend-menu-check:indeterminate {
    border: none;
    background: transparent;
  }

  .legend-menu.checks .legend-menu-check {
    color: var(--primary-text-color);
  }

  .legend-menu.checks .legend-menu-check:checked::before {
    width: 13px;
    height: 7px;
    border-block-end-width: 2.25px;
    border-inline-start-width: 2.25px;
  }

  .legend-menu.checks .legend-menu-check:indeterminate::before {
    width: 12px;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .legend-menu.checks .legend-menu-check {
      --calendar-card-filter-check-tint: var(
        --calendar-card-menu-check-ink,
        color-mix(in srgb, var(--primary-color) 70%, var(--primary-text-color))
      );
      color: var(--calendar-card-menu-row-check-fallback, var(--calendar-card-filter-check-tint));
      text-decoration-color: var(--calendar-card-filter-check-tint);
      column-rule-color: ${EVENT_WASH_PRESSED};
    }

    .legend-menu.checks.accent .legend-menu-check {
      --calendar-card-filter-check-tint: color-mix(
        in srgb,
        var(--calendar-card-legend-solid) 70%,
        var(--primary-text-color)
      );
    }
  }

  /* Under the checks a profile's name is bold (A41), and every other row, the calendars and lists
     in its split among them, regular, all in the text color: a profile's color is the ring on its
     avatar (A42, identity-styles.ts), never its name's. */
  .legend-menu.checks .legend-menu-row {
    font-weight: var(--ha-font-weight-normal, 400);
  }

  .legend-menu.checks .legend-menu-name {
    font-weight: var(--ha-font-weight-bold, 700);
  }

  /* Forced colors drop the fill, so the system's own checkbox comes back: checked, unchecked and
     mixed in system colors. */
  @media (forced-colors: active) {
    .legend-menu-check {
      appearance: auto;
    }

    .legend-menu-check::before {
      display: none;
    }
  }

  /* A group's second line: the calendars it joins, smaller and quieter than its name. */
  .legend-menu-sources {
    display: block;
    font-size: 0.85em;
    font-weight: normal;
    color: var(--secondary-text-color);
  }

  .legend-menu-label,
  .custom-menu-label,
  .layout-menu-label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* THE CARD'S MENUS. A row of the start group's menu: a folded control's icon and its name in
     words, across the menu, on the menu's own surface rather than tinted as a calendar's row is,
     and washed under the pointer and while pressed as every control is. A row of a menu that
     picks, the switcher's, Sort by's and the add row's, is the choice menu's (choice-menu.ts): no
     fill on the chosen row, which washes as any row does, and a check ahead of everything else in
     it, in a column of its own, so the words line up whichever is chosen. 36px under a mouse, 44px
     where a finger presses it, in regular weight. Padded by inline side, so a right-to-left menu
     mirrors it, and the check moves by order, which follows the reading direction. */
  .custom-menu-row,
  .layout-menu-row {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    min-height: 36px;
    margin: 0;
    padding-block: 4px;
    padding-inline: 8px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--primary-text-color);
    font-family: inherit;
    font-size: inherit;
    font-weight: var(--ha-font-weight-normal, 400);
    line-height: inherit;
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  @media (pointer: coarse) {
    .custom-menu-row,
    .layout-menu-row {
      min-height: 44px;
    }
  }

  /* The check, and the empty column where a row draws none: the switcher's and Sort by's draw it
     on the chosen row alone, the add row's in a holder on every row (.todo-add-mark). */
  .layout-menu-check,
  .layout-menu-row .view-switcher-check {
    order: -1;
    flex: none;
    width: 18px;
    height: 18px;
    color: ${MENU_CHECK_INK};
    fill: ${MENU_CHECK_INK};
  }

  .layout-menu-row:not(.selected):not(.todo-add-choice)::before {
    content: '';
    order: -1;
    flex: none;
    width: 18px;
    height: 18px;
  }

  /* The check's ink, as an event's title takes it (the event ink below), with the theme's primary
     color as its source: 3:1 or more on the menu, resting or washed, for every Home Assistant
     color on the default themes. */
  .legend-menu,
  .custom-menu,
  .layout-menu,
  .choice-menu {
    --calendar-card-accent-ink-source: var(--primary-color);
  }

  /* The filter's check, where FILTER_MENU_CHECK draws one, reads the menus' tint through this,
     before any fallback: each of its rows washes in its own color, so each check is tested on its
     own row (paintMenu), not on the wash the menu-wide test assumes. */
  .legend-menu {
    --calendar-card-menu-check-ink: ${MENU_CHECK_TINT};
  }

  @media (forced-colors: active) {
    .layout-menu-check,
    .layout-menu-row .view-switcher-check {
      color: CanvasText;
      fill: CanvasText;
    }
  }

  /* Hover only where there is a real pointer: on touch a hover state sticks after the
     tap. Pressed applies everywhere, and only for as long as the press lasts.

     Every control answers with one step of the accent over what it rests on, so neighbors
     answer alike (backlog item 558). A control with a fill of its own takes the fills above; a
     segment takes the step over its track, which is the gray already; and the month's button
     and a menu's row, which rest on nothing, wash as an event does. Given the fill instead, they
     jumped from nothing to the gray and the accent at once, about three times an event's step. */
  @media (hover: hover) {
    .toolbar-button:hover,
    .date-navigation-segment:hover,
    .mode-control:hover {
      background: var(--calendar-card-toolbar-fill-hover);
    }

    .view-switcher-segment:not(.selected):hover {
      background: var(--calendar-card-toolbar-step-hover);
    }

    .custom-menu-row:hover,
    .layout-menu-row:hover,
    .legend-menu-row:hover,
    .legend-menu-action:not(.unavailable):hover,
    .toolbar-month-button:hover {
      background: ${EVENT_WASH_HOVER};
    }
  }

  .toolbar-button:active,
  .date-navigation-segment:active,
  .mode-control:active {
    background: var(--calendar-card-toolbar-fill-pressed);
  }

  .view-switcher-segment:not(.selected):active {
    background: var(--calendar-card-toolbar-step-pressed);
  }

  .custom-menu-row:active,
  .layout-menu-row:active,
  .legend-menu-row:active,
  .legend-menu-action:not(.unavailable):active,
  .toolbar-month-button:active {
    background: ${EVENT_WASH_PRESSED};
  }

  /* Without color-mix() the wash is invalid, and its gray stands in at the same strengths. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .custom-menu-row:hover,
      .layout-menu-row:hover,
      .legend-menu-row:hover,
      .legend-menu-action:not(.unavailable):hover,
      .toolbar-month-button:hover {
        background: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }
    }

    .custom-menu-row:active,
    .layout-menu-row:active,
    .legend-menu-row:active,
    .legend-menu-action:not(.unavailable):active,
    .toolbar-month-button:active {
      background: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  /* A shown calendar's chip deepens its own tint under the pointer and while pressed; a hidden
     one's takes the toolbar's hover and press over its gray, as every control does. */
  @media (hover: hover) {
    .legend-chip:hover {
      background: color-mix(in srgb, var(--calendar-card-legend-color) 34%, transparent);
    }

    .legend-chip.hidden-calendar:hover {
      background: var(--calendar-card-toolbar-fill-hover);
    }
  }

  .legend-chip:active {
    background: color-mix(in srgb, var(--calendar-card-legend-color) 44%, transparent);
  }

  .legend-chip.hidden-calendar:active {
    background: var(--calendar-card-toolbar-fill-pressed);
  }

  /* Without color-mix() a shown calendar's tint is invalid and its chip or row would draw no
     pill at all. Its accent cannot be made translucent there, so the pill is a neutral gray at
     the tint's strengths and is ringed in the accent, which keeps the legend the key to the
     colors below. A hidden one keeps the toolbar's gray, without the ring. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-chip {
      background: rgba(128, 128, 128, 0.24);
      box-shadow: inset 0 0 0 2px var(--calendar-card-legend-color);
    }

    .legend-chip.hidden-calendar {
      box-shadow: none;
    }

    @media (hover: hover) {
      .legend-chip:hover {
        background: rgba(128, 128, 128, 0.34);
      }
    }

    .legend-chip:active {
      background: rgba(128, 128, 128, 0.44);
    }
  }

  /* A toolbar control answers the pointer for itself, as an event does, so the card's ripple
     stays still while the pointer is on one: a button, the month's date picker, the switcher's
     track, the arrows, the chips, the filter's menu or the start group's menu. Each keeps its
     presses from the card, near misses on a track's rim or between two arrows or chips included
     (stopCardGesture), and left to it the card washed blue behind a control washing blue. The rest of both rows is the
     card's, the title and the space between the controls included, and ripples as the card
     does: when the rows kept that space too, the card's hover flickered on and off in stripes
     as the pointer crossed them. A press needs no rule here, because the ripple never sees one
     on a control. Where :has is not supported the rule is dropped and both hover at once. */
  ha-card:has(.toolbar-button:hover) > ha-ripple,
  ha-card:has(.toolbar-month-button:hover) > ha-ripple,
  ha-card:has(.day-way-back:hover) > ha-ripple,
  ha-card:has(.view-switcher:hover) > ha-ripple,
  ha-card:has(.date-navigation:hover) > ha-ripple,
  ha-card:has(.toolbar-legend:hover) > ha-ripple,
  ha-card:has(.legend-menu:hover) > ha-ripple,
  ha-card:has(.custom-menu:hover) > ha-ripple,
  ha-card:has(.layout-menu:hover) > ha-ripple {
    --ha-ripple-hover-opacity: 0;
  }

  .toolbar-button:focus,
  .view-switcher-segment:focus,
  .date-navigation-segment:focus,
  .mode-control:focus,
  .toolbar-month-button:focus,
  .day-way-back:focus,
  .legend-chip:focus,
  .legend-menu:focus,
  .legend-menu-action:focus,
  .custom-menu:focus,
  .custom-menu-row:focus,
  .layout-menu:focus,
  .layout-menu-row:focus {
    outline: none;
  }

  .toolbar-button:focus-visible,
  .view-switcher-segment:focus-visible,
  .date-navigation-segment:focus-visible,
  .mode-control:focus-visible,
  .toolbar-month-button:focus-visible,
  .day-way-back:focus-visible,
  .legend-chip:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 2px;
  }

  /* The row rings, not the box inside it, so the whole calendar reads as the focused one. A ring
     inside its own edge, as Show all's and Hide all's are, never crosses into the next control. */
  .legend-menu-action:focus-visible,
  .custom-menu-row:focus-visible,
  .layout-menu-row:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  .legend-menu-row:has(.legend-menu-check:focus-visible) {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* The row draws the ring, so the box inside it does not draw a second one. Where :has is not
     supported this never matches, and the box keeps the browser's own ring. */
  .legend-menu-row:has(.legend-menu-check:focus-visible) > .legend-menu-check {
    outline: none;
  }

  /* ===== WEEK NUMBER & SEPARATOR STYLES ===== */

  /* The week row, the separators and the date column below hold their insets by inline side,
     and the card's own padding turns around with them (ha-card:dir(rtl)), so a right-to-left
     list is the mirror of a left-to-right one: dates on the right, 8px in from the card's padding, their 12px toward the events, and
     each separator starting where the dates do. Written left and right, a right-to-left card
     kept the left-to-right insets: its dates sat further from the card's edge than they do on
     a left-to-right card, and its separators ran past them toward that edge instead of
     starting level with them. */

  /* No height of its own. It used to declare 1.5x the week-number font size, which is what the
     pill below is tall, but the table's own font is the card's, so that height had to be
     computed from the option's value -- and a percentage or a keyword is a valid font size and
     no height at all. 150% made it 225% of the content's height, which the height option
     sets: a 900px week row on a card set to 400px. The pill is this table's content, so the
     row was never shorter than the declaration anyway. */
  .week-row-table {
    width: 100%;
    table-layout: fixed;
    padding-inline-start: 8px;
    border-spacing: 0;
    border: none !important;
  }

  .week-number-cell,
  .separator-cell {
    height: 100%;
  }

  .week-number-cell {
    width: calc(var(--calendar-card-date-column-width) * var(--calendar-card-text-zoom, 1));
    position: relative;
    text-align: center;
    vertical-align: middle;
    padding-inline-end: 12px; /* Match date column padding */
  }

  /* Sized in em because the pill carries the week-number font size itself, so em measures
     that font whatever form the option takes. Multiplying the option's value instead broke on
     every valid font size that is not a length: 150% drew the pill 171px wide across the
     separator, and a keyword dropped the pill shape.

     Its colors are today's tile's unless set: the tile's wash and the tile's ink, declared on
     ha-card below the tile, so a pill and the tile above it never disagree. Without color-mix()
     neither is declared, and the pill is a neutral gray with the text color, as it always was
     there; the solid tile is too loud to repeat at every week.

     A background set without a number color gets the number the tile's rule gives a light wash:
     a shade of that background, --calendar-card-week-number-fill-ink, declared below the tile
     in the relative-color tier, from the source the card writes only for a light wash. With no
     such source it is invalid and falls through. Otherwise the number of a set background is the
     text color, which the card writes as --calendar-card-week-number-ink-floor. The week
     separators repeat this chain as their own color (WEEK_MARK_INK in leaves.ts), so a
     background written with currentColor means the same color on a pill and a separator. */
  .week-number {
    width: 2.5em;
    height: 1.5em;
    display: inline-flex; /* Centering */
    align-items: center;
    justify-content: center;
    font-size: var(--calendar-card-week-number-font-size);
    font-weight: 500;
    color: var(
      --calendar-card-week-number-color,
      var(
        --calendar-card-week-number-fill-ink,
        var(
          --calendar-card-week-number-ink-floor,
          var(--calendar-card-today-indicator-ink, var(--primary-text-color))
        )
      )
    );
    background-color: var(
      --calendar-card-week-number-bg-color,
      var(--calendar-card-today-indicator-wash, rgba(128, 128, 128, 0.31))
    );
    border-radius: 999px;
    box-sizing: border-box;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }

  /* iOS Safari needs a small optical vertical-alignment adjustment. */
  @supports (-webkit-touch-callout: none) {
    .week-number {
      padding-top: 0.1em;
    }
  }

  .separator-cell {
    vertical-align: middle;
  }

  .separator-line {
    width: 100%;
    height: var(--separator-border-width, 0);
    background-color: var(--separator-border-color, transparent);
    display: var(--separator-display, none);
  }

  /* As wide as the days from there on: a width of 100% would run past them by that margin. */
  .separator {
    margin-inline-start: 8px;
  }

  .week-separator {
    margin-inline-start: 8px;
    border-top-style: solid; /* Ensure line is visible */
  }

  .month-separator {
    margin-inline-start: 8px;
    border-top-style: solid; /* Ensure line is visible */
  }

  /* month_separator_label: the month's name at the start of a month rule, and the rule after it,
     on the plain month separator and in the week row alike. The rule is the line's top border at
     the month width, so a border-width keyword such as thin works as it does on the plain rule,
     and the container draws no border of its own, which its solid style would otherwise draw at
     the browser's medium width. Logical layout only, so a right-to-left card puts the name on
     the right, where its rule starts. */
  .month-separator-labeled {
    display: flex;
    align-items: center;
    column-gap: 8px;
  }

  :is(.month-separator, .week-separator).month-separator-labeled {
    border-top-style: none;
  }

  /* Weight 500, as the week number beside it, at month_separator_label_font_size, 12px unless
     set; its color is written inline, as the rule's is. A name too long for a narrow card wraps
     rather than widening the card: min-width 0 lets it shrink, and overflow-wrap lets a word
     break. */
  .month-separator-label {
    flex: 0 1 auto;
    min-width: 0;
    font-size: var(--calendar-card-month-separator-label-font-size);
    font-weight: 500;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  /* A week's dates keep one line, whatever a narrow column leaves of them. */
  .month-separator-label:has(+ .week-dates) {
    flex: none;
  }

  /* Said over an earlier day in view already (said-once.ts). The row keeps its height, so no day
     moves: all of it hidden, or one of two names gone from beside the other. */
  [data-said-above][data-again='all'] > :is(.week-row-table, .month-separator-labeled) {
    visibility: hidden;
  }

  [data-said-above][data-again='month'] .month-separator-label:not(.week-dates),
  [data-said-above][data-again='week'] .week-dates {
    display: none;
  }

  /* Its number goes with a week's dates, and keeps its room, as the month's name beside it stays put. */
  [data-said-above][data-again='week'] .week-number {
    visibility: hidden;
  }

  .week-dates {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Never shorter than a stub, so a wrapped name still stands on a rule. */
  .month-separator-line {
    flex: 1 0 1.5em;
    border-top: var(--separator-border-width) solid var(--separator-border-color);
  }
`;

/** What a day and an event draw in every view: dates, marks, titles, times, colors, rings and washes. */
const contentStyles = css`
  /* line-height 1 rather than the font-size custom property read a second time: a unitless
     line height is a multiple of the element's own font size, so it stays equal to it for any
     font size. Read as a line height, 150% and 1.5em were 1.5x the font they had just set, and
     a keyword was no line height at all, so the date's lines spread apart or fell back to the
     inherited one.

     These rules are the one path a date's color and size take. The renderer writes a part's
     color or size inline only where that day departs from them (a weekend's or today's own
     color, today's tile, a today or past scale), so a theme setting the color properties, or a
     card-mod rule on the parts, applies without !important. The colors fall back to the
     theme's text color, which the card writes on ha-card only where an option names another
     (dateColorProperties). */
  .weekday {
    font-size: var(--calendar-card-font-size-weekday);
    line-height: 1;
    color: var(--calendar-card-color-weekday, var(--primary-text-color));
  }

  .day {
    font-size: var(--calendar-card-font-size-day);
    line-height: 1;
    font-weight: 500;
    color: var(--calendar-card-color-day, var(--primary-text-color));
  }

  .month {
    font-size: var(--calendar-card-font-size-month);
    line-height: 1;
    text-transform: uppercase;
    color: var(--calendar-card-color-month, var(--primary-text-color));
  }

  /* ===== The today tile: a tinted rounded rectangle behind today's day number =====
     A little wider than tall, so two digits have room at their sides, with the corners of
     an iOS app icon, which Apple draws continuous ("squircle") and publishes no number for.
     The community fit for that mask is a 22.37% radius with 60% corner smoothing; scored
     against it pixel by pixel in Chromium, a plain 22.5% radius had the smallest area error
     and corner-shape: squircle at 38% the closest curvature where the corner begins, so the
     first is the floor and the second the upgrade below. Both are written in em, as those
     shares of the tile's height: on a tile that is not square a percentage radius is a share
     of the width across and of the height down, which would make every corner an ellipse.

     The tile takes layout space rather than being painted behind the digits, so it cannot
     overlap the weekday above it (no gap in the list cell) or stick out past a column's
     left edge, where the date is flush left. In the list its footprint is 1.5em of
     day_font_size: the tile is 1.2em tall, with 0.15em of air to the weekday above and the
     month below, and its 1.45em width stays inside the date cell, which is 1.75 times the
     same font size. The column and grid headers drop that air and reserve the tile's own
     height on every day instead (below).

     The digits are centered on their ink rather than on their boxes, as far as CSS reaches.
     Home Assistant's Roboto draws tabular figures, every digit as wide as a 0, so a 1 sits in
     a slot wider than itself, and a 21 or a 31 hung about 2px left of center at the default
     size. Proportional figures halve that. Measuring each number's ink on a canvas would
     close the last pixel, and was weighed against its cost and declined. The vertical half
     is the text-box rule below. */
  .day.today-tile {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: calc(1.45 * var(--calendar-card-text-em, 1em));
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
    margin: 0.15em auto;
    border-radius: calc(0.27 * var(--calendar-card-text-em, 1em));
    font-variant-numeric: proportional-nums;
  }

  .day.today-tile {
    background: var(
      --calendar-card-today-indicator-wash,
      var(--calendar-card-today-indicator-color)
    );
    /* Home Assistant's own "text on the primary color" token, for the solid floor. */
    --calendar-card-today-indicator-ink: var(--text-primary-color, #fff);
  }

  @supports (corner-shape: squircle) {
    .day.today-tile {
      border-radius: calc(0.456 * var(--calendar-card-text-em, 1em));
      corner-shape: squircle;
    }
  }

  /* Centered as a line, the digits sat about a pixel high: a line box spans the font's
     ascent and descent, which sit unevenly around the digits, so its middle is not theirs.
     Trimmed to the cap height above and the baseline below, the line is as tall as the
     digits themselves (lining figures are cap height), and centering the line centers them.
     Only a block container can be trimmed, and the flex item holding the digits is
     anonymous, so here the tile is a block that centers its one line with align-content. A
     browser without text-box keeps the flex centering above. */
  @supports (text-box: trim-both cap alphabetic) {
    .day.today-tile {
      display: block;
      text-align: center;
      align-content: center;
      text-box: trim-both cap alphabetic;
    }
  }

  /* The tile is a wash, not a fill: a quarter of the indicator color over the card, with the
     digits in a deeper shade of the same color -- the all-day pill's recipe, at a wash strong
     enough to read as a mark across a room. The solid tile above is the floor for a browser
     without color-mix(), and it was the shipped look until the maintainer found it too loud.
     Measured contrast of the digits on the tile: 4.7 to 6.7 to 1 across stock HA light and
     dark, a terracotta theme and a dark theme with a pale pink primary; the tile itself
     stays at 1.3 to 1.7 to 1 against the card, which is what makes it soft.

     Mixed into the card's own background and text colors, both theme tokens, so the wash
     darkens on a dark theme and the digits lighten, with no question asked of the OS (see
     the all-day pill's ink for why light-dark() is not used).

     Both are declared on ha-card as well, which the week-number pills and the week separators
     read them from, and again on the tile, so a card-mod rule setting the indicator color on
     the tile itself still recolors it: a custom property resolves where it is declared. */
  @supports (color: color-mix(in oklab, red, blue)) {
    ha-card,
    .day.today-tile {
      --calendar-card-today-indicator-wash: color-mix(
        in oklab,
        var(--calendar-card-today-indicator-color) 25%,
        var(--calendar-card-background-color, var(--card-background-color))
      );
      --calendar-card-today-indicator-ink: color-mix(
        in oklab,
        var(--calendar-card-today-indicator-color) 45%,
        var(--primary-text-color)
      );
    }
  }

  /* Chroma restored, as for the all-day pill: a mix spends the color's chroma along with its
     lightness, so each half takes its lightness from the mix and its chroma back up toward
     the color's own, 1.8 times for the wash and 2.2 for the digits (the pill's reasoning for
     the two numbers holds here unchanged). Gated as the pill's relative-color tier is (#731,
     #742).

     The chroma is scaled as Oklab's a and b rather than as OKLCH's c, which is the same
     scaling wherever the color has a hue. Below a chroma of about 0.02 Chromium converts the
     mix to OKLCH with no hue at all, and scaling c then paints hue 0: a wash of a muted blue
     came out pink. Oklab has no hue to lose.

     The digits take the indicator color at full opacity, as the digits of a set pill
     background do (below): mixed with its transparency in, a half-transparent color drew a
     number close to the text color, while a pill in that color drew the full shade. They are
     opaque whatever the color's alpha. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    ha-card,
    .day.today-tile {
      --calendar-card-today-indicator-wash: oklab(
        from
          color-mix(
            in oklab,
            var(--calendar-card-today-indicator-color) 25%,
            var(--calendar-card-background-color, var(--card-background-color))
          )
          l calc(a * 1.8) calc(b * 1.8)
      );
      --calendar-card-today-indicator-ink: oklab(
        from
          color-mix(
            in oklab,
            oklab(from var(--calendar-card-today-indicator-color) l a b / 1) 45%,
            var(--primary-text-color)
          )
          l calc(a * 2.2) calc(b * 2.2) / 1
      );
    }

    /* The number of a set pill background, by the tile's rule: the background's own color at
       full opacity, mixed as the tile's digits are. The card writes the source only while the
       background is a light wash, at most about a third opaque (ColorMix.isLightWash); behind a
       stronger one the shade fails as text, so there this is invalid and the number is the text
       color exactly, as it is with no background set, where the pill takes the tile's ink. */
    ha-card {
      --calendar-card-week-number-fill-ink: oklab(
        from
          color-mix(
            in oklab,
            oklab(from var(--calendar-card-week-number-fill-source) l a b / 1) 45%,
            var(--primary-text-color)
          )
          l calc(a * 2.2) calc(b * 2.2) / 1
      );
    }
  }

  /* Shared today-indicator values. Positioning stays out of this rule so the
   * inline column-view indicator is not forced absolute by equal specificity. */
  .today-indicator-container {
    color: var(--calendar-card-today-indicator-color);
    pointer-events: none;
    z-index: 1;
  }

  /* Column-view inline indicator; flex centers icon, image, or emoji boxes
   * consistently beside the weekday. */
  .today-indicator-container.inline {
    display: flex;
    align-items: center;
    justify-content: flex-start;
  }

  ha-icon.today-indicator {
    --mdc-icon-size: var(--calendar-card-today-indicator-size);
  }

  /* The position's first value is measured from the date cell's inline start, the right edge
     in a right-to-left card, so the indicator mirrors with the dates it marks (leaves.ts,
     parseIndicatorPosition). It is centered on that point by a translation, and a translation
     has no inline side: pulling it back by half its width is toward the start only in
     left-to-right, so a right-to-left card pushes it the other way. A custom property rather
     than a transform of its own, because the transform is the element's inline style, and a
     rule here could only beat it with !important, which would also beat the pulse animation
     and stop it. The pulse's own keyframes replace the transform while they run, so the list's
     pulse runs keyframes that repeat this translation before their scale (below). ha-icon's
     4px inline-end gap needs no
     reset here: placed from its inline start, the indicator has that margin on its far side in
     either direction, where it moves nothing. Placed by a left offset, it was the left margin
     in right-to-left and moved the indicator 4px. */
  .today-indicator-container:not(.inline):dir(rtl) {
    --calendar-card-today-indicator-shift: 50%;
  }

  img.today-indicator.image {
    width: var(--calendar-card-today-indicator-size);
    height: auto;
    max-height: var(--calendar-card-today-indicator-size);
    object-fit: contain;
  }

  span.today-indicator.emoji {
    font-size: var(--calendar-card-today-indicator-size);
    line-height: 1;
  }

  ha-icon.today-indicator.pulse {
    animation: pulse-animation 2s infinite ease-in-out;
  }

  /* The list's pulse is placed by its inline style, whose transform centers it on the
     position (parseIndicatorPosition in leaves.ts), and keyframes that set a transform replace
     that one while they run. With only a scale in them, the pulse sat half its size down and
     toward the inline end of where the dot and the glow sit, in either direction, since it was
     first drawn. These repeat the centering before the scale, reading the same custom property,
     so the pulse scales about the point the other indicators are centered on and still mirrors
     in right-to-left. The translation comes first: after the scale, the scale would apply to it
     too, and the pulse would drift by a twentieth of its size as it breathes. Column view's
     pulse flows in its header with no transform to keep, and runs the plain keyframes. */
  .today-indicator-container:not(.inline) ha-icon.today-indicator.pulse {
    animation-name: pulse-animation-placed;
  }

  /* Under reduced motion the pulse holds still, at full size and opacity, where the dot sits.
     The list's placed selector is named again so its animation-name cannot outrank the reset
     and run a zero-length animation, which still fires its events. */
  @media (prefers-reduced-motion: reduce) {
    ha-icon.today-indicator.pulse,
    .today-indicator-container:not(.inline) ha-icon.today-indicator.pulse {
      animation: none;
    }
  }

  ha-icon.today-indicator.glow {
    filter: drop-shadow(
      0 0 calc(var(--calendar-card-today-indicator-size) * 0.5)
        var(--calendar-card-today-indicator-color)
    );
  }

  @keyframes pulse-animation {
    0% {
      transform: scale(0.95);
      opacity: 0.7;
    }
    50% {
      transform: scale(1.1);
      opacity: 1;
    }
    100% {
      transform: scale(0.95);
      opacity: 0.7;
    }
  }

  @keyframes pulse-animation-placed {
    0% {
      transform: translate(var(--calendar-card-today-indicator-shift, -50%), -50%) scale(0.95);
      opacity: 0.7;
    }
    50% {
      transform: translate(var(--calendar-card-today-indicator-shift, -50%), -50%) scale(1.1);
      opacity: 1;
    }
    100% {
      transform: translate(var(--calendar-card-today-indicator-shift, -50%), -50%) scale(0.95);
      opacity: 0.7;
    }
  }

  .date-column .weather,
  .column-date-content .weather {
    font-size: var(--calendar-card-weather-date-font-size, 12px);
    color: var(--calendar-card-weather-date-color, var(--primary-text-color));
  }

  /* Among the badge's shared rules, which it completes for List's date column. */
  .date-column .weather {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .weather ha-icon {
    margin-inline-end: 1px;
  }

  .date-column .weather ha-icon,
  .column-date-content .weather ha-icon {
    --mdc-icon-size: var(--calendar-card-weather-date-icon-size, 14px);
  }

  .weather-temp-high,
  .weather-temp-low {
    line-height: 1;
    vertical-align: middle;
  }

  .weather-temp-high {
    font-weight: 500;
  }

  .weather-temp-low {
    opacity: 0.8;
  }

  /* The UV index's gap faces what precedes it. Wherever the badge's parts are flex items, as in
     the list's date badge, a right-to-left card mirrors them, and where the index is the first
     text after the icon, the icon is at its start in either direction: in both, that is its
     inline start. As a left margin the list's index ran into the temperature in right-to-left,
     and one with no temperature before it kept only the icon's own gap. */
  .weather .weather-uv-index {
    line-height: 1;
    vertical-align: middle;
    font-weight: 500;
    margin-inline-start: 2px;
  }

  /* Left, not inline-start, where the index follows the temperature inline: here in the day
     header of column and grid view, and in the list's title-row badge below. The two are digits
     and Latin letters, which a right-to-left line lays out left to right like any other such
     run, so the temperature is on the index's left on either line, and so is the gap. */
  .column-date-content .weather .weather-temp-high + .weather-uv-index {
    margin-inline-start: 0;
    margin-left: 2px;
  }

  .event-weather .weather-uv-index {
    font-weight: 500;
    margin-inline-start: 2px;
  }

  .summary-row .event-weather-text > span + .weather-uv-index {
    margin-inline-start: 0;
    margin-left: 2px;
  }

  /* ===== EVENT STYLES ===== */

  /* The start side's padding makes room for the accent bar and then keeps the text 12px clear
     of where the bar's room ends, which is where the text sat when the bar was a border. The
     bar itself is absolutely positioned (.event-accent-bar), so the room is reserved here. */
  .event {
    padding: var(--calendar-card-event-spacing) 0;
    padding-inline-start: calc(12px + var(--calendar-card-line-width-vertical));
    border-radius: 0;
  }

  /* The containing block for the accent bar. Scoped to the list cell and the column event
     rather than set on .event: that class also reaches the grid's all-day banners and its +N
     block, and positioning them would change the order they paint in. A grid block is
     absolutely positioned already. */
  td.event,
  .column-events > .event {
    position: relative;
  }

  /* Room at a list or column event's end for its text. Without it a title ran to the tint's edge, where
     the start side keeps 12px clear of the bar, and a title that scrolls (scroll_long_titles) ran
     on past the event: .summary pads itself by the inline room and takes it back with a negative
     margin, so the box that clips it stands that far outside the event. Untinted, the room itself
     keeps the clip box inside the event, and costs a title 1 or 2px of its line. It is the room at
     the title's size (--calendar-card-event-row-room), since this box is set in the card's font,
     where the summary's margin is taken back in the event font's. Tinted, the card
     writes --calendar-card-event-text-end, which is the start side's 12px. */
  /* Listed in this order, so the rule above keeps its selector list to itself (accent-bar.test.ts). */
  .column-events > .event,
  td.event {
    padding-inline-end: var(--calendar-card-event-text-end, var(--calendar-card-event-row-room));
  }

  /* ===== The ink an accent-colored event writes its text in =====
   *
   * The raw accent is not a text color. macOS Calendar spends an event's color three ways
   * and only one of them is undiluted: the stripe is the accent at full strength, the block
   * is the accent at low opacity, and the text is a third color derived from both. Painting
   * text in the accent itself measured 2.16:1 for a blue calendar and 2.32:1 for a coral one
   * against their own blocks in the light theme, where normal text wants 4.5:1 -- and the
   * failures invert in the dark theme, where a purple calendar read 1.89:1.
   *
   * Mixing toward --primary-text-color is what makes one declaration answer both themes. The
   * token is near-black in a light theme and near-white in a dark one, so the same mix
   * darkens the accent on one and lightens it on the other, with no media query and no
   * second code path -- and no dependency on the operating system, which is the fault the
   * badge block further down records light-dark() having.
   *
   * The renderer writes the accent to --calendar-card-accent-ink-source on the event element
   * and points each governed text property at this one, so the three tiers below are the
   * only place the mix is stated. The filter menu's Show all and Hide all take the same ink,
   * with the theme's primary as their source (backlog item 571), and so does the check that
   * marks a menu's chosen row (THE CARD'S MENUS). So do the toolbar's icons on a wash of their
   * own color, full size's Close, the open sidebar's button and how a refresh, a reset or home
   * ended, whose color alone fell under the 3:1 an icon needs on that wash. accent-text.ts carries the other half of the
   * reasoning, including why the progress bar is NOT painted from here.
   *
   * The weights are --badge-ink's, deliberately, and the tiers are the same three: an sRGB
   * floor, an Oklab mix that keeps the hue, and a relative-color tier that puts the chroma
   * back. An event's title and the badge sitting inside it are two inks derived from one
   * accent; deriving them by two different rules is a difference a user can see and cannot
   * explain. */
  .event,
  .toolbar-button,
  .home-done,
  .loading-indicator,
  .legend-menu-action,
  .legend-menu,
  .custom-menu,
  .layout-menu,
  .choice-menu {
    --calendar-card-accent-ink: color-mix(
      in srgb,
      var(--calendar-card-accent-ink-source) 30%,
      var(--primary-text-color)
    );
  }

  /* Without color-mix() (Safari before 16.2) the ink above is invalid wherever it is read. The
     raw accent is no text color, for the reason above, so the floor is the theme's text color:
     the text stays as legible as the rest of the card and gives up only the hue. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .event,
    .toolbar-button,
    .home-done,
    .loading-indicator,
    .legend-menu-action,
    .legend-menu,
    .custom-menu,
    .layout-menu,
    .choice-menu {
      --calendar-card-accent-ink: var(--primary-text-color);
    }
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .event,
    .toolbar-button,
    .home-done,
    .loading-indicator,
    .legend-menu-action,
    .legend-menu,
    .custom-menu,
    .layout-menu,
    .choice-menu {
      --calendar-card-accent-ink: color-mix(
        in oklab,
        var(--calendar-card-accent-ink-source) 45%,
        var(--primary-text-color)
      );
    }
  }

  /* Gated as the all-day badge's relative-color tier is (#731, #742). */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .event,
    .toolbar-button,
    .home-done,
    .loading-indicator,
    .legend-menu-action,
    .legend-menu,
    .custom-menu,
    .layout-menu,
    .choice-menu {
      --calendar-card-accent-ink: oklab(
        from
          color-mix(in oklab, var(--calendar-card-accent-ink-source) 45%, var(--primary-text-color))
          l calc(a * 2.2) calc(b * 2.2)
      );
    }
  }

  /* ===== A banner title in its calendar's own color =====
   *
   * A banner, and a wide month's bar, sits on a 20% tint of the calendar's accent, so a color
   * the calendar sets for its text is no more a text color there than the accent is: a light
   * color on a light theme, or a dark one on a dark theme, vanishes into the tint. The renderer
   * writes the calendar's color to title-ink-source on the title and marks it own-color, and
   * the title derives its ink by the rule the accent's is derived by, in the same four tiers,
   * so a color set for text stays legible on both themes and keeps its hue. The title derives
   * it, not the banner: the banner's times and badge read the banner's own ink and stay as they
   * are. A private banner's lock inherits from the title; a separate Month label reads the same
   * ink. Without a color these parts read the card's Event Color as they always have. */
  .month-bar-start-label.own-color,
  .grid-banner-title.own-color {
    --calendar-card-title-ink: color-mix(
      in srgb,
      var(--calendar-card-title-ink-source) 30%,
      var(--primary-text-color)
    );
    color: var(--calendar-card-title-ink);
  }

  /* Without color-mix() the ink is invalid, and the color with it. The floor is the theme's text
     color, as the accent's ink falls back to it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .month-bar-start-label.own-color,
    .grid-banner-title.own-color {
      --calendar-card-title-ink: var(--primary-text-color);
    }
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .month-bar-start-label.own-color,
    .grid-banner-title.own-color {
      --calendar-card-title-ink: color-mix(
        in oklab,
        var(--calendar-card-title-ink-source) 45%,
        var(--primary-text-color)
      );
    }
  }

  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .month-bar-start-label.own-color,
    .grid-banner-title.own-color {
      --calendar-card-title-ink: oklab(
        from
          color-mix(in oklab, var(--calendar-card-title-ink-source) 45%, var(--primary-text-color))
          l calc(a * 2.2) calc(b * 2.2)
      );
    }
  }

  /* ===== Now: an event under way, in list and column view =====
   *
   * A running timed event's clock fills in, a "Now ·" label goes ahead of its time, and the
   * whole time row turns green. Grid has no label: its now line already runs through the
   * block.
   *
   * The green is the now line's emerald, but text is not drawn in it raw: #34d399 is 1.9:1
   * on a white card, fine for a line and unreadable as 12px type. So it climbs the same
   * three tiers as the accent ink above, mixed toward --primary-text-color, which darkens it
   * on a light theme and lightens it on a dark one. Its own property rather than the accent
   * ink's, because an event whose text already takes its calendar's accent writes that
   * source inline, and would otherwise turn its "now" the calendar's color.
   *
   * now_color chooses another color. Grid's now indicator is drawn in the same ink, from the
   * now_color Grid resolves, which the grid writes on its container as
   * --calendar-card-grid-now-color: so the pill, its line and its dot are the green a list row
   * writes "Now" in, in every tier below. The reads keep the default as a fallback for a card
   * that sets no custom properties at all. */
  .event-now,
  .now-next {
    --calendar-card-now-ink: color-mix(
      in srgb,
      var(--calendar-card-now-color, #34d399) 30%,
      var(--primary-text-color)
    );
  }

  /* Beside the list's, tier by tier, so the two inks cannot drift apart. */
  .grid-container {
    --calendar-card-grid-now-ink: color-mix(
      in srgb,
      var(--calendar-card-grid-now-color, var(--calendar-card-now-color, #34d399)) 30%,
      var(--primary-text-color)
    );
  }

  /* Without color-mix() the green is too pale to read raw, so an event under way writes its time
     in the theme's text color, a step stronger than the secondary color a time takes by default,
     and its "Now" label says the rest. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .event-now,
    .now-next {
      --calendar-card-now-ink: var(--primary-text-color);
    }

    /* Grid's now indicator cannot be mixed either: it takes a now_color the card sets as
       written, which the grid writes as --calendar-card-grid-now-own, and otherwise the theme's
       text color, since the shipped emerald is too pale to draw raw. */
    .grid-container {
      --calendar-card-grid-now-ink: var(--calendar-card-grid-now-own, var(--primary-text-color));
    }
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .event-now,
    .now-next {
      --calendar-card-now-ink: color-mix(
        in oklab,
        var(--calendar-card-now-color, #34d399) 45%,
        var(--primary-text-color)
      );
    }

    .grid-container {
      --calendar-card-grid-now-ink: color-mix(
        in oklab,
        var(--calendar-card-grid-now-color, var(--calendar-card-now-color, #34d399)) 45%,
        var(--primary-text-color)
      );
    }
  }

  /* Gated as the all-day badge's relative-color tier is (#731, #742). */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .event-now,
    .now-next {
      --calendar-card-now-ink: oklab(
        from
          color-mix(
            in oklab,
            var(--calendar-card-now-color, #34d399) 45%,
            var(--primary-text-color)
          )
          l calc(a * 2.2) calc(b * 2.2)
      );
    }

    .grid-container {
      --calendar-card-grid-now-ink: oklab(
        from
          color-mix(
            in oklab,
            var(--calendar-card-grid-now-color, var(--calendar-card-now-color, #34d399)) 45%,
            var(--primary-text-color)
          )
          l calc(a * 2.2) calc(b * 2.2)
      );
    }
  }

  .event-now .time-actual {
    color: var(--calendar-card-now-ink);
  }

  /* Every span in the time row is an inline block (.time span, below the time rules); inside
     a running row's run the time has to flow with the word before it, not wrap as a box of
     its own. */
  .time .now-time > span:not(.now-indicator) {
    display: inline;
  }

  /* On the text's baseline, not in the middle. The same .time span rule sets
     vertical-align: middle, which is inert on an ordinary row, where the time's span is the
     flex item itself. Here the label and the time are inline content of .now-time, so middle
     took effect: it raised their boxes off the baseline and the line box grew to hold them,
     which sat the whole run lower than the clock icon it is centered on, by about 0.6px in
     Chromium and 0.9px in WebKit at the default 12px time, and more at larger sizes. On the
     baseline the row is exactly as tall as any other, and the text sits where an ordinary
     row's does, in both engines. */
  .time .now-time > span {
    vertical-align: baseline;
  }

  /* "Now ·" stays together: it wraps to the next line as a whole, as an atomic inline. Only
     a column narrower than the label itself breaks the word, as a title breaks at that width,
     rather than clipping it to its first letter. The separator is drawn rather than written
     into the label, so the label is the one word a screen reader announces, and the
     separator has no glyph side bearings: a typed "·" carries a different amount of empty
     space on each side in every font, which made the space before it and the space after it
     visibly unequal. Baseline alignment keeps "Now" on the time's baseline; the dot takes no
     part in it and centers on the word instead, as a centered row would hand the label a
     baseline synthesized from the dot. */
  .time .now-indicator,
  .summary-snippet .now-indicator {
    --calendar-card-now-gap: 0.35em;
    display: inline-flex;
    align-items: baseline;
    gap: var(--calendar-card-now-gap);
    /* The space after the separator matches the space before it, ink to ink. Before it, the
       word's last letter leaves a little room of its own, 0.016em for the "w" of "Now" in
       Roboto; after it, the time's first digit leaves 0.0835em when it is a 1, which leads
       every time from 10:00 to 19:59 and most 12-hour times. The margin takes off the
       difference. The other digits leave 0.026em to 0.075em, so after them the two spaces
       differ by at most 0.7px at the default 12px. */
    margin-inline-end: calc(var(--calendar-card-now-gap) - 0.0675em);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .time .now-indicator::after,
  .summary-snippet .now-indicator::after {
    content: '';
    flex: none;
    align-self: center;
    width: 0.2em;
    height: 0.2em;
    border-radius: 50%;
    background: currentColor;
  }

  /* A tinted block is a rounded rectangle, in every view: a grid block (.grid-event), a gapped
     event (below) and the joined block a day's events form without a gap. So the first event
     of a day rounds both of its top corners and the last both of its bottom corners, and a
     lone event, being both, rounds all four. The corners between two events of a joined block
     stay square, because the tint runs on from one event into the next.

     Without a tint the accent bar sits flush on the block's start edge (.event-accent-bar,
     below), and that side stays square, so the hover wash and the focus ring, which are all
     that show of the box then, run straight along the bar instead of curving away from its
     ends, which under a rounded theme they would do by several pixels. So the bar's side
     takes its radius from --calendar-card-event-accent-side-radius, which the card writes
     only while event_background_opacity is above 0, and falls back to 0 otherwise. The other
     side keeps its radius either way. */
  .event-first {
    border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
    border-start-end-radius: var(--calendar-card-event-border-radius);
  }

  .event-last {
    border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
    border-end-end-radius: var(--calendar-card-event-border-radius);
  }

  /* With event_gap set, a day's events stop being one block: each event is a block of its
     own and rounds all four corners, the bar's side under the same tint condition as above.
     event-first and event-last go on meaning the first and last event of the day, which is
     what theming.md documents, so the separated look hangs on the container's class rather
     than on them. The list view's tap target and focus ring inherit these radii from the
     cell. */
  .with-event-gap .event {
    border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
    border-start-end-radius: var(--calendar-card-event-border-radius);
    border-end-end-radius: var(--calendar-card-event-border-radius);
    border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
  }

  /* ===== The accent bar =====
   *
   * Its own element in every view, the way macOS Calendar draws an event: a bar with fully
   * rounded ends that names the calendar. It used to be a border on the event, which can have
   * neither rounded ends nor sit inside the event's tint.
   *
   * Whether a day's bars join into one line or each event has its own is decided by the two
   * options that already decide whether a day's events read as one thing:
   *
   * - No tint and no event_gap: the bars of touching events join. Untinted, the bar is all
   *   there is of the day's block, so it stays one line, as the border always was, and a
   *   single calendar's busy day does not break into short dashes. Several calendars change
   *   color where their events meet. Only the day's two ends are round, each 2px short of
   *   the block's top and bottom.
   * - A tint: the bar sits inside the box, 4px from its start edge, and each event has its
   *   own, 4px short of its top and bottom. Here the tint draws the block, and the bar names
   *   the event.
   * - Any event_gap: each event is a block of its own, and so has a bar of its own, 2px short
   *   at each end untinted. Even 1px separates them, which is the way to have separate bars
   *   without a tint.
   *
   * The insets come from one property the card writes only while events are tinted,
   * --calendar-card-event-accent-bar-inset, read with the untinted values as fallbacks, so an
   * untinted card keeps its inline style. An end where two events touch is round exactly when
   * it is inset, which is when the card is tinted: the radius there is 999px wherever the bar
   * is inset and 0 where it is not (the inset, at most 1px, times 999), so the joined line has
   * no notches.
   *
   * 999px is the radius every other round end of a bar takes, and it has to be. Where two
   * curves of a box would overlap, the browser shrinks all four of its radii by one factor,
   * the one the largest pair needs, and on a bar as narrow as this every pair overlaps. When
   * the radius here was the inset times 999, the tinted 3,996px beside the 999px of a day's
   * first or last event set that factor, and the 999px end came out a quarter of a pixel
   * round: square at the day's two ends (backlog item 540). With one radius on every round
   * corner, the factor leaves each at half the width. The min() sits inside the calc()
   * because happy-dom, which the tests render in, drops a value that starts with min().
   *
   * Joined, each bar also reaches 1px past its event's bottom into the next one. Two bars that
   * only meet leave a lighter row at the join wherever the boundary falls inside a device
   * pixel, as it does at a 1.5 device pixel ratio, because each covers the row only partly
   * and their edges blend with what is behind. Reaching past it covers that row solid, and
   * the next bar, painted later, lies over the overlap. Only downward, so it stays under the
   * next event's focus ring, which is painted after both.
   *
   * An end that sits in one of the block's rounded corners keeps clear of the curve: it is
   * inset by the corner's radius less 4px when that is more, which only a rounded theme
   * reaches. That is the top of a day's first event, the bottom of its last, and both ends of
   * every event once event_gap separates them, which are exactly the corners the rules above
   * round. Untinted the corner radius on the bar's side is 0, so the same expression gives
   * the plain 2px.
   *
   * Painted as a border on an element of no width rather than as a background, so it still
   * shows where backgrounds are dropped: in forced-colors mode, which draws it in the system
   * text color as it drew the old border, and in a printout without background graphics.
   * border-radius 999px is clamped to half the bar's width, which is what makes the ends
   * round at any vertical_line_width, and a width of 0px draws nothing.
   *
   * No z-index: as ordinary positioned content it paints over the event's tint and hover wash,
   * and a positive one would escape a grid block, which is no stacking context unless raised,
   * and show through a raised block drawn over it. That also puts it over the event's own
   * outline, so the keyboard focus ring is drawn on a pseudo-element after it instead (see
   * .event-button::after in list view and .column-events > .event-interactive below).
   * pointer-events none, because in list view the bar is a sibling of the button that makes
   * the event a tap target, and would otherwise be a strip of the event that ignores a tap. */
  .event-accent-bar {
    --calendar-card-event-accent-bar-corner-inset: max(
      var(--calendar-card-event-accent-bar-inset, 2px),
      calc(var(--calendar-card-event-accent-side-radius, 0px) - 4px)
    );
    position: absolute;
    inset-inline-start: var(--calendar-card-event-accent-bar-inset, 0px);
    inset-block-start: var(--calendar-card-event-accent-bar-inset, 0px);
    inset-block-end: var(--calendar-card-event-accent-bar-inset, -1px);
    width: 0;
    border-inline-start: var(--calendar-card-line-width-vertical) solid
      var(--calendar-card-event-accent-bar-color);
    border-radius: calc(min(var(--calendar-card-event-accent-bar-inset, 0px), 1px) * 999);
    pointer-events: none;
  }

  .event-first > .event-accent-bar {
    inset-block-start: var(--calendar-card-event-accent-bar-corner-inset);
    border-start-start-radius: 999px;
    border-start-end-radius: 999px;
  }

  .event-last > .event-accent-bar {
    inset-block-end: var(--calendar-card-event-accent-bar-corner-inset);
    border-end-start-radius: 999px;
    border-end-end-radius: 999px;
  }

  .with-event-gap .event > .event-accent-bar {
    inset-block: var(--calendar-card-event-accent-bar-corner-inset);
    border-radius: 999px;
  }

  .past-event .event-content {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  /* The grid's all-day banner is title-only, so it emits no event-content for the rule
     above to reach. It carried the past-event class from the day it was written and that
     class selected nothing, which meant a finished holiday stayed bright beside a
     finished meeting that dimmed, and dimmed in list and column but not here. Same
     opacity, applied to what the banner does emit. */
  .grid-banner.past-event .grid-banner-title,
  .grid-banner.past-event .month-bar-start-label,
  .grid-banner.past-event .grid-banner-time {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  .event-content {
    display: flex;
    flex-direction: column;
  }

  /* The text block is centered on the accent bar by its ink: from the top of the title's
     capitals to the baseline of its last row. The box alone is centered already, but the
     space inside it is not even. Above the capitals sit the title's 0.2em of padding, its
     half-leading and the font's room above cap height; below the last baseline sit only
     that row's descent and half-leading, at a smaller size. So the text read about 1.7px
     low in Chromium and 2.1px low in WebKit at the default sizes, before the bar was
     shortened as well, where the full-height stripe hid it.

     When detail rows follow the title, 0.13em of its top padding moves below the content:
     a box of that height at the end of the column, sized in the title's font, the same em
     the padding is measured in. The event keeps its height, the gap between the title and
     its first row does not change, and the ink then sits within about a quarter pixel of
     the bar's center in both engines at the default sizes, closer at any equal title and
     row size. The excess above scales with the title and the room below with the row, so
     unequal sizes keep a small remainder: about 1.2px with a 20px title over 12px rows,
     where it was 3.6px. A title on its own is centered without this, so it is left alone.

     List and column view only. A grid block's text sits at the top of a block as tall as
     the event, which no padding can center.

     A descendant of the list cell rather than its child: while events are tap targets the
     content sits in the cell's .event-button (renderEventButton in render.ts). Written as a
     child, these three rules missed every list row with an event action from the day they
     were added, and its text sat 0.13em, 1.82px at the default size, below the bar's center,
     with the cell exactly as tall. A column event is its own button and has no wrapper. */
  td.event .event-content:has(> .time-location > *),
  .column-events > .event > .event-content:has(> .time-location > *) {
    --calendar-card-event-ink-shift: 0.13em;
  }

  td.event .event-content:has(> .time-location > *) > .summary-row > .summary,
  .column-events > .event > .event-content:has(> .time-location > *) > .summary-row > .summary {
    padding-top: calc(
      0.2em - var(--calendar-card-event-ink-shift) + var(--calendar-card-summary-ink-room, 0px)
    );
    margin-top: calc(-1 * var(--calendar-card-summary-ink-room, 0px));
  }

  td.event .event-content:has(> .time-location > *)::after,
  .column-events > .event > .event-content:has(> .time-location > *)::after {
    content: '';
    flex: none;
    height: var(--calendar-card-event-ink-shift);
    font-size: var(--calendar-card-font-size-event);
  }

  .summary-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
  }

  /* The 12px trailing gutter belongs on .summary. Putting it on the inline
   * title makes the hidden overflow box wider than the painted text and can
   * trigger false ellipses. Real title limits come from the title clamp;
   * overflow hidden remains only as a backstop for unbreakable content.
   *
   * It is conditional because it exists to separate the title from whatever shares its
   * row — the weather chip in title placement, and nothing else. When the title is alone
   * the gutter separates it from the edge of its own box, which in a grid block reads as
   * the text starting hard against the left inset and stopping 12px short on the right.
   * Keyed on having a sibling rather than on the view: this is a property of the row's
   * contents, and a view-scoped margin would tie a shared leaf's styling to one renderer. */
  .summary {
    flex: 1;
    overflow: hidden;
    overflow-wrap: break-word;
    /* The title is inline, so each line box is max(this block's strut, the
     * inline box). Unstyled, the strut came from Home Assistant -- 22.4px --
     * against the title's own 14px x 1.2 = 16.8px, so it won every line and
     * wrapped titles were pinned to Home Assistant's leading whatever
     * event_font_size said. It belongs here and not on .event-title: an inline
     * element cannot shrink its container's strut, and blockifying the title is
     * ruled out by the trap above.
     *
     * That strut was also all that separated the title from the time below it
     * and the top of the event, so tightening it alone pulled the block
     * together (v3.6.0: 7.0px -> 4.0px above, 5.4px -> 2.8px below).
     * padding-block gives that back, half each side; 0.2em is that half at the
     * v3.x default and, unlike the strut, it scales. So a one-line title
     * occupies what it did in 3.x and only a wrapped one gets shorter. Not the
     * shorthand -- the :has() rules below set padding-inline-start. */
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    padding-block: calc(0.2em + var(--calendar-card-summary-ink-room, 0px)) 0.2em;
    margin-top: calc(-1 * var(--calendar-card-summary-ink-room, 0px));
    /* Room at its inline edges; see "Marks above and below the line". A property of its own, so
       the row cut beside the time can take it away, and a gutter or an indent can fold it in. */
    --calendar-card-summary-inline-room: var(--calendar-card-inline-room);
    padding-inline: var(--calendar-card-summary-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-summary-inline-room));
    -webkit-line-clamp: var(--calendar-card-title-max-lines);
  }

  /* ===== MARKS ABOVE AND BELOW THE LINE =====

     Thai stacks a tone mark on a vowel above its letter, and Vietnamese an accent on a
     circumflex; Arabic marks, Burmese and Khmer reach below. At the card's line height of 1.2
     those marks run past the line: measured up to 0.29em above it and 0.28em below. Every box
     that hides its overflow cut them at its edge, so "สิ้นสุดพรุ่งนี้" read "สินสุดพรุ่งนี" and
     "Ể" read "Ế". Even Latin capitals with an accent lost a fraction of a pixel in Chromium.

     Two remedies, chosen by what the box hides its overflow for.

     A box that hides it only as a backstop for a word too long for its line clips the inline
     axis alone: overflow-x: clip with overflow-y: visible. That is .summary, the trailing time,
     the location and the description while their field has no limit, a one-line title, and
     grid's title row, words, time row and all-day banner. overflow: clip is not a scroll
     container, so a flex item among them is given the min-width: 0 a hidden one had, and
     nothing in their layout moves. Browsers without overflow: clip keep the hidden overflow
     and cut the marks as before, and so does Safari 16: it has overflow: clip, but paints none
     of the text in a box that clips one axis and shows the other, which left list view with no
     event text. Safari 17 paints it, and nothing about it parses differently there, so every
     such gate also asks for contain-intrinsic-size, new in Safari 17.0.

     A box that clamps lines has to cut where its last line ends, because the next line is laid
     out right below it. Its marks above the first line get room instead: padding inside the
     cut, given back by a negative margin of the same size, so the box takes the place it took
     before and its lines sit where they sat. 0.375em clears the highest marks measured, or
     0.25em on top of a summary's own padding. Both are a whole number of layout units at any
     whole-pixel font size, which is what keeps the two in balance: Chromium rounds a box's
     padding and margin to a sixty-fourth of a pixel separately, and an amount that rounded
     differently in each moved every row below it. Below the last line of a clamped box
     nothing can be added: the next line's marks begin inside the same band, and showing them
     would put pieces of a hidden line under the cut. That holds for a field with a limit even
     where its text fits: only measuring each box could tell. The emitted
     --calendar-card-*-overflow tells each field's box which kind it is.

     Both kinds also cut at their inline edges, and there a mark or a glyph leans past the
     box: a Thai tone mark past the last letter, the hook of a "j" or the corner of a "W" past
     a word's edge, and in Chromium the antialiasing fringe of a field's first letter, Latin
     included. Each box keeps room at both inline edges, padding given back by a negative margin
     of the same size, so its text lays out where it did: --calendar-card-inline-room, 0.125em
     of the box's own font rounded up to a whole pixel, which is more than the marks measured
     lean. A whole pixel because the room has to stay out of every sum it joins. Folded into a
     gutter or a label's hanging indent, a fraction of a pixel rounded apart from the margin
     that gives it back, and a title wrapped a line earlier at 13.3px; taken off a width the
     card reads as clientWidth, which is whole pixels, a fraction moved a fit's decision by
     half a pixel, and a title the card had cut beside its time went below it. A whole pixel
     leaves every such sum, and every width read less the padding, exactly what it was without
     the room. Without round() (Chromium before 125) the room is 1px, and so it is in Safari
     before 17, which the gate leaves out as it does for overflow: clip: Safari 15.4 to 16.x know
     round() but compute a calc() over it wrongly, and the margin giving the room back came out as
     33554428px, squeezing every summary to 4px. Text outside the event fields cut the same way
     keeps it too: the month, a legend chip's name, a day's weather in column and grid view, a
     month day list's name, and a clamped weather condition. The grid's time axis needs none: its
     labels are digits and AM or PM, and its own padding holds them 4px and 8px off its edges.

     Text outside the event fields was cut above and below its line too, and takes the same
     remedies. The month hides only a month too long for its row, so it cuts the inline axis
     alone. A legend chip's name would as well, but the card reads its scrollWidth to tell a name
     cut short (markShortenedChips), and Chromium leaves the end padding out of the scrollWidth of
     a box that clips rather than hides, so a name too long by less than that padding lost its
     tooltip. The name keeps its hidden overflow and room above and below its line instead: a
     clamping box's 0.375em and the 0.1em its line height of 1 takes off each side of a 1.2 line,
     rounded up to 0.5em, a whole number of layout units at any whole-pixel font size. Without it
     the tips of a "g" or a "p" were cut, Latin included. A clamped weather condition still cuts
     the marks above its first line. It clamps as an inline box, which places itself on its line
     by its own lines, and room above them, given back or not, moved it on its line by a
     sixty-fourth of a pixel in WebKit at some sizes and fonts, and redrew Latin with it.

     A box whose display can be inline, the title and the time folded with its countdown,
     takes the room only while it is a box, through the emitted --calendar-card-title-inline-room
     and --calendar-card-time-inline-room: padding on an inline box moved where Chromium put its
     glyphs. A box that cuts text set in a size of its own, the row around a title or the part of
     a grid block another covers, keeps the room of that text's size instead: the card writes
     its share as --calendar-card-event-inline-room and --calendar-card-grid-text-inline-room, and
     ha-card rounds each up into --calendar-card-event-row-room and
     --calendar-card-grid-block-room. Script that reads one of these boxes' edges reads its
     content box (utils/content-box.ts).

     The summary that clamps a labeled title's line in list and column view under a limit ends at
     its last line: its 0.2em under the text is a margin there, outside the cut, so no piece of
     the next line shows in it. An unlabeled title clamps itself and does the same with its 2px. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .summary {
      overflow-x: clip;
      overflow-y: visible;
      min-width: 0;
    }
  }

  /* The gutter itself. Separated from the rule above so the box model stays in one place
     and only the separation is conditional. At the inline end, like the rows' gutter below:
     a right margin is the leading edge in a right-to-left card, which pushed the text away
     from the accent bar and, once only one of the two carried it, out of line with the
     other. */
  .summary:not(:only-child) {
    margin-inline-end: calc(12px - var(--calendar-card-summary-inline-room));
  }

  /* A title cut by title_max_lines that runs against the dashboard lays its line out in its
     own direction (renderEventTitle in leaves.ts), so the cut ends at its own end. Its box then
     hugs the dashboard's side as wide as its text, instead of growing to the row's far edge,
     where a short title would sit apart from the time beneath it. Its gap to the weather badge
     is at its inline start, which is the badge's side in its own direction. */
  .summary-row:dir(rtl) > .summary[dir='ltr'],
  .summary-row:dir(ltr) > .summary[dir='rtl'] {
    flex: 0 1 auto;
  }

  .summary-row:dir(rtl) > .summary[dir='ltr']:not(:only-child),
  .summary-row:dir(ltr) > .summary[dir='rtl']:not(:only-child) {
    margin-inline-end: calc(-1 * var(--calendar-card-summary-inline-room));
    margin-inline-start: calc(12px - var(--calendar-card-summary-inline-room));
  }

  /* Keep the fallback separate so browsers without :has still hide the title. */
  .unknown-empty-days .empty-day-title {
    visibility: hidden;
  }

  /* In List, .event is the event cell, not the row holding the date and its controls. */
  .unknown-empty-days .event:has(.empty-day-title) {
    visibility: hidden;
  }

  /* No font-size: the title inherits event_font_size from .summary, which every view draws
     it inside, and font-size-nesting.test.ts fails if one does not. Declaring it here as
     well applied a relative size twice, so 1.5em drew the title at 2.25x while the labels
     beside it drew at 1.5x.

     The weight is --calendar-card-font-weight-event, which every event title reads, so the titles
     in one layout never drift apart (backlog item 680). A layout drawing its titles at another
     weight sets the property once on what holds them, as the wide Month does on its weeks. List's
     all-day title pill is the one title that keeps a weight of its own (.allday-title-pill). */
  .event-title {
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    padding-bottom: 2px;
    /* Keep the summary's hanging indent from creating another first-line
       offset if a theme or scrolling mode makes this span a block. */
    text-indent: 0;
    /* Unlabeled titles clamp here. A labeled summary keeps this span inline and
       clamps their shared line below, so a label cannot force the title onto a
       separate row. Unlimited is 'none'; the display variable preserves inline
       flow when no clamp was requested. */
    display: var(--calendar-card-title-display);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-title-max-lines);
    overflow: hidden;
    /* Room inside the clamp for marks above the first line; see "Marks above and below the
       line". Nothing while the title is inline, which the rules that make it so say. */
    padding-top: var(--calendar-card-title-ink-room, 0px);
    margin-top: calc(-1 * var(--calendar-card-title-ink-room, 0px));
    padding-inline: var(--calendar-card-title-inline-room, 0px);
    margin-inline: calc(-1 * var(--calendar-card-title-inline-room, 0px));
  }

  /* Clamp the shared line; blockifying only the title puts it below its labels. The summary
     then clamps, so it hides what passes its edges where a limit is set, and keeps room above
     its first line as the title does when it clamps itself: 0.25em on top of its own padding,
     which gives the rest. */
  .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) {
    display: var(--calendar-card-title-display);
    -webkit-box-orient: vertical;
    --calendar-card-summary-ink-room: min(var(--calendar-card-title-ink-room), 0.25em);
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) {
      overflow-y: var(--calendar-card-title-overflow);
    }
  }

  .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) > .event-title {
    display: inline;
    --calendar-card-title-ink-room: 0px;
    --calendar-card-title-inline-room: 0px;
  }

  /* That summary ends at its last line in list and column view while it clamps, its 0.2em under
     the text a margin outside the cut, where padding showed the top of the line after it; see
     "Marks above and below the line". The margin box stays as it was. Grid's summary has no
     padding there and the row cut beside the time is cut by the card, so neither is matched. */
  td.event
    .event-content
    > .summary-row:not(.title-wrap)
    > .summary:not(.summary-scroll):has(> .event-title:not(:only-child)),
  .column-events
    > .event
    > .event-content
    > .summary-row:not(.title-wrap)
    > .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) {
    padding-bottom: calc(0.2em - var(--calendar-card-summary-end-margin, 0px));
    margin-bottom: var(--calendar-card-summary-end-margin, 0px);
  }

  /* An unlabeled title is its own clamping box there, and ends at its last line the same way: its
     2px under the text a margin outside its cut. Grid's word fit takes the words it hides out of
     the layout, and its cut drops the 2px. */
  td.event
    .event-content
    > .summary-row:not(.title-wrap)
    > .summary:not(.summary-scroll)
    > .event-title:only-child,
  .column-events
    > .event
    > .event-content
    > .summary-row:not(.title-wrap)
    > .summary:not(.summary-scroll)
    > .event-title:only-child {
    padding-bottom: calc(2px - var(--calendar-card-title-end-margin, 0px));
    margin-bottom: var(--calendar-card-title-end-margin, 0px);
  }

  /* A capped title whose last shown line the browser broke inside a word with a hyphen, so its
     "…" followed the hyphen: "appoint-…". The card marks it (unhyphenateTitleCuts in
     title-fit.ts) and it is laid out without automatic hyphens, so it ends "appoint…" or on the
     word before. Every other title keeps them, and so do the labels beside this one. */
  .summary[data-title-unhyphenated] > .event-title {
    hyphens: none;
  }

  /* Match the labels' middle alignment, including prose in a merged label run. */
  .summary:has(> .label-icon) > .event-title,
  .summary:has(> .label-image) > .event-title,
  .summary:has(> .label-icon) > .calendar-label,
  .summary:has(> .label-image) > .calendar-label {
    vertical-align: middle;
  }

  /* Hanging indent for glyph labels. Wrapped title lines align with the text
   * after the label without changing .summary into flex or grid, which would
   * blockify the title. Prose labels are excluded because their width can
   * consume most of a narrow column. Offsets match each glyph label box plus
   * its 4px gap.
   *
   * In em, because .summary carries the event font size and the glyphs inherit
   * it, so em is that size in whatever form the option takes. The offsets used
   * to add 4px to the option's value itself, and 150% made that a share of the
   * row's width: 749px of padding, and a title wrapped one letter to a line. */
  .summary:has(> .label-icon) {
    text-indent: calc(-1 * (1em + 4px));
    padding-inline-start: calc(1em + 4px + var(--calendar-card-summary-inline-room));
  }

  /* A picture is as tall as its calendar's label_image_size, which the summary carries where it
     is set, and the text's height where it is not, so its indent follows that height: labels
     are pictures of faces and logos, about as wide as they are tall. After the icon rule, so a
     run holding both hangs at the picture. */
  .summary:has(> .label-image) {
    text-indent: calc(-1 * (var(--calendar-card-label-image-size, 1em) + 4px));
    padding-inline-start: calc(
      var(--calendar-card-label-image-size, 1em) + 4px + var(--calendar-card-summary-inline-room)
    );
  }

  .summary:has(> .label-emoji) {
    text-indent: calc(-1 * (1.25em + 4px));
    padding-inline-start: calc(1.25em + 4px + var(--calendar-card-summary-inline-room));
  }

  /* An emoji beside a picture, as a label of several parts draws them: the wider of the two,
     which is the emoji's unless the picture is set larger. The second condition is in :where()
     so the rule weighs what the one above it weighs, and grid view's and a scrolling title's
     own indents below still win by their place or their weight. */
  .summary:has(> .label-emoji):where(:has(> .label-image)) {
    text-indent: calc(-1 * (max(1.25em, var(--calendar-card-label-image-size, 1em)) + 4px));
    padding-inline-start: calc(
      max(1.25em, var(--calendar-card-label-image-size, 1em)) + 4px +
        var(--calendar-card-summary-inline-room)
    );
  }

  /* scroll_long_titles -------------------------------------------------------
   *
   * Off by default, so none of these selectors match a normal card and the
   * wrapping title above is untouched. When on, the leaf adds summary-scroll and
   * title-scrollable and wraps the text in event-title-scroll. A title beside the
   * time (time_position: title) takes the first two whatever this option says, and
   * the inner span only with it on: kept to its line, with nothing in it that can
   * move, it shows the static ellipsis below and nothing else.
   *
   * .summary becomes a flex row so a per-calendar label keeps its place while
   * only the title scrolls. That is the one place .summary is allowed to be flex:
   * the wrapping-mode traps that forbid it (the hanging indent, the -webkit-box
   * clamp) do not apply on a single non-wrapping line, and title_max_lines is
   * deliberately overridden here because you cannot scroll one line and clamp it
   * to several at the same time.
   *
   * .event-title is the fixed-width clip viewport. .event-title-scroll is the
   * full-width inner element. It stays inline so the parent's text-overflow
   * ellipsis is the static fallback (reduced motion, or motion allowed but no
   * overflow). The measurement step in calendar-card-pro.ts promotes it to
   * inline-block and animates it only once it has confirmed the content offsetWidth exceeds
   * clientWidth. */
  .summary-scroll {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  /* Applied only after the full natural label run leaves a useful title prefix.
     Longer runs retain their existing wrapping instead of squeezing the title out. */
  .summary-scroll[data-scroll-labels] > :not(.event-title) {
    flex-shrink: 0;
    white-space: nowrap;
  }

  /* Wrapping between a label's words, never inside one. The events area hyphenates, which in a
     language with hyphenation lets a narrow row shrink a label below its widest word: "Da- / vid"
     in a slim Grid block, the title beside it squeezed to nothing all the same. */
  .summary-scroll > .calendar-label {
    hyphens: manual;
  }

  /* The label hanging indent above is for wrapped lines and does nothing useful on
     a flex row; neutralize the padding it adds so the scrolling title keeps its
     full width. Matched at the same specificity as the :has rules it overrides, and
     placed after them, so it wins the cascade. */
  .summary.summary-scroll:has(> .label-icon),
  .summary.summary-scroll:has(> .label-image),
  .summary.summary-scroll:has(> .label-emoji) {
    text-indent: 0;
    padding-inline-start: var(--calendar-card-summary-inline-room);
  }

  .summary-scroll > .event-title.title-scrollable {
    flex: 1 1 auto;
    min-width: 0;
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    --calendar-card-title-ink-room: 0px;
    --calendar-card-title-inline-room: var(--calendar-card-inline-room);
  }

  /* One line has nothing to hide above or below it; the ellipsis and the scroll need only the
     inline axis cut. See "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .summary-scroll > .event-title.title-scrollable {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* A one-line title running against the dashboard lays its line out in its own direction
     (renderEventTitle in leaves.ts), so the crop, the ellipsis and the scroll start from its
     beginning. Its box then hugs the dashboard's side as wide as its text, instead of filling
     the row with a short title pushed to the far end; one too long for the row still takes all
     of it and ends in "…" at its own end. Only such a title: one in the dashboard's direction
     fills the row as it always has. */
  .summary-scroll:dir(rtl) > .event-title.title-scrollable[dir='ltr'],
  .summary-scroll:dir(ltr) > .event-title.title-scrollable[dir='rtl'] {
    flex: 0 1 auto;
  }

  /* Without :dir(), Chromium before 120 and Safari before 16.4, the rule above cannot tell a
     title running against the dashboard, so a short one would sit at the far end of its row.
     There the title keeps the dashboard's direction, and draws as it did before it had one. */
  @supports not selector(:dir(ltr)) {
    .summary-scroll > .event-title.title-scrollable[dir] {
      direction: inherit;
    }
  }

  /* Center the text rather than its bottom-padded viewport, beside every label kind.
     A flex row centers boxes, so the title's 2px of bottom padding sat its glyphs 1px
     above a prose or emoji label's. Icons and pictures were reset here already; prose,
     emoji and merged runs carrying neither were not, which is the misalignment this
     widens to cover. An unlabeled title keeps its padding: nothing sits beside it to
     align to, and its row height should not move. */
  .summary-scroll:has(> :not(.event-title)) > .event-title {
    padding-bottom: 0;
  }

  .event-title.title-scrollable .event-title-scroll {
    display: inline;
  }

  @media (prefers-reduced-motion: no-preference) {
    .event-title.title-scrollable.title-overflowing {
      text-overflow: clip;
    }

    .event-title.title-scrollable.title-overflowing .event-title-scroll {
      display: inline-block;
      animation: calendar-card-title-scroll var(--calendar-card-title-scroll-duration, 8s) linear
        infinite;
      will-change: transform;
    }

    /* Pending arrivals and changed titles show their beginning until a safe boundary.
       The data attribute is only installed when all native enhancement facilities exist. */
    .event-title.title-scrollable[data-title-motion='pending'] {
      text-overflow: ellipsis;
    }

    .event-title.title-scrollable[data-title-motion='pending'] .event-title-scroll {
      display: inline;
      animation: none;
      transform: none;
      will-change: auto;
    }

    .event-title.title-scrollable.title-overflowing[data-title-motion='a'] .event-title-scroll,
    .event-title.title-scrollable.title-overflowing[data-title-motion='b'] .event-title-scroll {
      animation-duration: var(--calendar-card-title-cohort-period);
      animation-timing-function: var(--calendar-card-title-cohort-curve);
    }

    .event-title.title-scrollable.title-overflowing[data-title-motion='a'] .event-title-scroll {
      animation-name: calendar-card-title-cohort-a;
    }

    .event-title.title-scrollable.title-overflowing[data-title-motion='b'] .event-title-scroll {
      animation-name: calendar-card-title-cohort-b;
    }
  }

  /* Legacy fallback: keep the original independent snap and its original duration on
     engines without linear() or native clock alignment. Its 15%-85% travel fraction
     still matches TRAVEL_FRACTION; enhanced timings must never reach these keyframes. */
  @keyframes calendar-card-title-scroll {
    0%,
    15% {
      transform: translateX(0);
    }
    85%,
    100% {
      transform: translateX(
        calc(
          var(--calendar-card-title-scroll-direction, -1) *
            var(--calendar-card-title-scroll-distance, 0px)
        )
      );
    }
  }

  /* One interpolation interval is required: the whole-timeline linear() curve supplies
     start dwell, forward travel, end dwell, quick return, and surplus beginning wait.
     Two fixed names let a committed cohort acquire fresh, explicitly aligned clocks. */
  @keyframes calendar-card-title-cohort-a {
    from {
      transform: translateX(0);
    }
    to {
      transform: translateX(
        calc(
          var(--calendar-card-title-scroll-direction, -1) *
            var(--calendar-card-title-scroll-distance, 0px)
        )
      );
    }
  }

  @keyframes calendar-card-title-cohort-b {
    from {
      transform: translateX(0);
    }
    to {
      transform: translateX(
        calc(
          var(--calendar-card-title-scroll-direction, -1) *
            var(--calendar-card-title-scroll-distance, 0px)
        )
      );
    }
  }

  /* A card scrolled off a 24/7 wall panel should not keep animating. The
     measurement step toggles this host class from an IntersectionObserver. */
  :host(.calendar-card-title-scroll-paused)
    .event-title.title-scrollable.title-overflowing
    .event-title-scroll {
    animation-play-state: paused;
  }

  /* Every label kind keeps its 4px gap to the title at its inline end, which the glyph labels'
     hanging indent above counts on in either direction. */
  .calendar-label {
    display: inline;
    margin-inline-end: 4px;
  }

  /* A label leads its title whatever script either is written in, in either direction.
     Without isolation, a label and a title written against the card's direction join in one
     run, which the line draws the other way round: in a right-to-left card an English label
     before an English title came after it, and in a left-to-right card a Hebrew label before a
     Hebrew title did, the label's gap, at its inline end, then facing away from it. The
     zero-width space after the label (below) lost the gap on its own whenever the title ran
     the other way, an English label before a Hebrew title included: the space took the
     title's direction and carried the margin to the title's far end. Isolated, the label is
     one unit at the start of the line, where icons, pictures and emoji already sit, with its
     space and its gap inside it. plaintext rather than isolate, so the label's own text takes
     the direction of its first letter: isolated in a right-to-left base, "Work:" drew as
     ":Work" and "1 Team" as "Team 1", and a Hebrew "Anna:" would carry its colon on the wrong
     side in a left-to-right one. A label whose text runs with the card is laid out exactly as
     it was without isolation, which was measured byte for byte on left-to-right cards in all
     three engines. Grid view's text labels take it too. They were isolated there in both
     directions, so in a left-to-right grid a Hebrew label ending in a colon drew the colon at
     the word's start, and Firefox split such a label in two boxes, which grid's title fit
     cannot lead a title with. A Latin label in a left-to-right grid is laid out exactly as it
     was, measured byte for byte in all three engines. Grid's icon and picture labels keep
     their isolation (below). */
  .calendar-label {
    unicode-bidi: plaintext;
  }

  /* A place to break after a text or emoji label. The title follows a label with nothing
     between them, so the 4px margin is the whole gap, and without this the last letter of
     the label and the first of the title had no break between them: "Anna" and "Birthday"
     were one word to the line breaker, and overflow-wrap split the title instead,
     "Anna Birthda / y party". A zero-width space is a break opportunity that draws nothing.
     As generated content it is no node in the DOM, so the gap and every measurement of the
     label stay as they are; where white-space forbids breaking, as in a scrolling title or
     the compact grid line, it does nothing. Pictures and icons need none, being boxes the
     line can already break around. */
  .calendar-label::after {
    content: '\\200B';
  }

  /* The glyph labels are sized in em for the reason the hanging indent above is: they
     inherit the event font size from .summary, in whatever form it was written. Handed
     the option's value directly, a keyword or a space before the unit reached
     ha-svg-icon as a width it cannot use, leaving the icon at its SVG's 300px and an image
     at its natural size, while 1.5em was applied a second time: a 31.5px icon where text
     labels were drawn at 21px. */
  .label-icon {
    --mdc-icon-size: 1em;
    vertical-align: middle;
    margin-inline-end: 4px;
  }

  /* Until a picture has loaded it has no shape of its own, and width: auto made it 0 wide, so a
     row was laid out without it and again once it came. It keeps a square till then, the shape
     the hanging indent above already assumes, and takes its own once known. A browser that has
     to fetch the picture again, as a phone may on every layout switch, then lays the row out
     once. Grid measures a title against this box while the picture loads (imagesReady in
     grid-title-fit.ts). */
  .label-image {
    height: var(--calendar-card-label-image-size, 1em);
    width: auto;
    aspect-ratio: auto 1 / 1;
    vertical-align: middle;
    margin-inline-end: 4px;
  }

  /* One that failed to load has no shape to wait for, and is drawn as the browser draws a broken
     picture: held to the square, Chromium squeezed its alt text, a person's name, into it in a
     flex row (markPictureFailed in leaves.ts). */
  .label-image[data-label-failed] {
    aspect-ratio: auto;
  }

  .event-weather {
    display: flex;
    align-items: center;
    font-weight: 500;
    margin-inline-start: 8px;
    margin-inline-end: 12px;
  }

  /* A forecast that has gone twice its interval without an update, as when the connection to
     Home Assistant came back without it: still drawn, since it is the best the card has, but
     dimmed so it does not read as current. */
  .weather-stale .weather,
  .weather-stale .event-weather {
    opacity: 0.5;
  }

  .event-weather ha-icon {
    margin-inline-end: 2px;
    --mdc-icon-size: var(--calendar-card-weather-event-icon-size, 14px);
    color: var(--calendar-card-weather-event-color, var(--secondary-text-color));
  }

  /* Beside the title, where list view draws the badge, its icon is sized in the font of the row,
     which the calendar's text_scale does not set; in a row of its own it sits in the weather
     font, which it does. So an icon sized in em takes a scaled event's scale in full here, from
     a property the event writes only where that differs (text-scale.ts). */
  .event-text-scaled :where(.summary-row, .title-aside) > .event-weather ha-icon {
    --mdc-icon-size: var(
      --calendar-card-weather-event-title-icon-size,
      var(--calendar-card-weather-event-icon-size, 14px)
    );
  }

  /* Summary-row weather placement. These rules are the list-view
   * counterpart to the more specific time-location placement below. Both
   * placements use the same secondary-text fallback so event weather color
   * stays consistent unless the user overrides it.
   *
   * font-size sits on the wrapper rather than on its child spans. The chips
   * render at the same size either way, since they inherit it, but a wrapper
   * left at the inherited 14px event font builds its line box from 14px and
   * the badge measures 4px taller than its contents. Nothing reflows - the
   * row is unchanged and no text moves relative to its neighbors - but the
   * glyphs sit 1px lower than they did in v3.6.0.
   *
   * That font-size is scoped to the summary row, and the scope is load-bearing. The row
   * placement below sets the same size on its container, .time-location .event-weather,
   * and the wrapper inherits it there. Declaring it on the wrapper as well applied a
   * relative weather.event.font_size twice in column and grid view: 150% drew the weather
   * text at 2.25x. The scope sits in :where() so the selector keeps the specificity it had
   * unscoped, and a theme rule written against the old selector still wins. Color does not
   * compound, so its rule stays unscoped. */
  .event-weather .event-weather-text {
    color: var(--calendar-card-weather-event-color, var(--secondary-text-color));
  }

  :where(.summary-row) > .event-weather > .event-weather-text {
    font-size: var(--calendar-card-weather-event-font-size, 12px);
  }

  /* ===== TIME, LOCATION & DESCRIPTION STYLES ===== */

  .time-location {
    display: flex;
    flex-direction: column;
    margin-top: 0;
  }

  .time,
  .location,
  .description {
    display: flex;
    align-items: var(--calendar-card-event-icon-vertical-alignment);
    line-height: 1.2;
    margin-top: 2px;
    /* At the inline end, so a right-to-left row starts where its title does; see the
       title's gutter above. */
    margin-inline-end: 12px;
  }

  /* The first row under the title, whichever it is, sits directly under it, with no margin of
     its own: at the 2px the rows keep between each other, the time read as a hair too far
     from the title. Grid view matches. Its rows are revealed by height and withdrawn by
     measurement wherever a block's content overflows, so a smaller gap can only leave a row
     more room. Grid's progress row is the exception to "first child": see the progress
     row's rung. */
  td.event .time-location > :first-child,
  .column-events > .event .time-location > :first-child,
  .grid-event .time-location > :first-child {
    margin-top: 0;
  }

  /* break-word prevents unclamped time, location, and description flex items
   * from shrinking below their longest word and then clipping mid-glyph under
   * overflow hidden. It does not affect intrinsic sizing, so rows that already
   * fit do not widen. */
  .time span,
  .location span,
  .description span {
    display: inline-block;
    vertical-align: middle;
    overflow-wrap: break-word;
  }

  /* The time row can contain time text plus a countdown or progress bar. It
   * wraps so the trailing item moves to a second line instead of overflowing.
   * align-items centers those row siblings; icon alignment is handled inside
   * .time-actual. */
  .time {
    font-size: var(--calendar-card-font-size-time);
    color: var(--calendar-card-color-time);
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    flex-wrap: wrap;
    row-gap: 2px;
    column-gap: 8px;
  }

  /* The icon alignment lives on .time-actual, whose children are the icon and
   * text. Applying the option on .time would align the time wrapper against
   * countdown or progress siblings instead of aligning the icon to its text. */
  .time-actual {
    display: flex;
    align-items: var(--calendar-card-event-icon-vertical-alignment);
  }

  /* A badge row centers regardless of what event_icon_vertical_alignment says, and is
     allowed to shrink below its content.

     align-items: that option exists to decide where an icon sits against text that may wrap
     over several lines. A badge row, a trip's day aside, cannot wrap -- the pill is nowrap and the label is one
     phrase -- so the only thing the setting can still decide here is what happens when the
     pill and the clock are different heights, and at that point top-alignment is simply the
     wrong answer: the pill is sized from the font and the icon from time_icon_size, so
     raising time_font_size makes the pill the taller of the two and flex-start hangs the
     icon off its top edge. At equal heights center and flex-start are identical, so this
     changes nothing at the default and only helps once the two diverge.

     min-width: this is what makes the pill's own ellipsis reachable, and without it that
     ellipsis is unreachable in principle rather than merely rare. .time-actual is a flex
     item of .time, so it defaults to min-width: auto -- its min-content width. A nowrap
     pill has no soft break, so its min-content width is the whole label, and .time-actual
     therefore refuses to go narrower than the label no matter how narrow the card gets.
     Measured with the host forced from 1180px down to 110px: .event-content shrank to 35px
     as it should, .time followed it, and .time-actual stayed at 281px and simply hung out of
     the card. max-width: 100% on the pill cannot help there, because 100% resolves against a
     parent that is itself being sized by the pill. Releasing the floor here lets the chain
     reach the pill, which then clips and shows its ellipsis. */
  .time .time-actual:has(.allday-badge) {
    align-items: center;
    min-width: 0;
  }

  /* On a day of a trip the row wraps, as every badge row does in columns (columnMainStyles): what
     follows the pill moves under it whole where it has no room beside it, since "until Friday,
     Jan 8 · day 3 of 14" has none on a phone, and squeezed beside the pill it cut the pill's label
     or, in large text, broke letter by letter. The icon hangs in the row's own indent, so the
     second line starts under the pill. */
  .time .time-actual:has(> .allday-badge-day) {
    flex-wrap: wrap;
  }

  .time .time-actual > .allday-badge-day {
    max-width: calc(100% - 5px);
  }

  .time .time-actual:has(> ha-icon + .allday-badge-day) {
    margin-inline-start: calc(var(--calendar-card-icon-size-time, 14px) + 4px);
  }

  .time .time-actual:has(> .allday-badge-day) > ha-icon {
    margin-inline-start: calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px));
  }

  /* Countdown text placement. The time and countdown share one inline
   * formatting context inside this flex item, so either string can wrap at
   * normal text boundaries while the icon still aligns against the whole text
   * block. min-width: 0 lets long words shrink and break instead of pushing
   * the row wider. */
  .time .time-actual .time-text {
    min-width: 0;
    flex: 1 1 auto;
  }

  /* Put the time value back into inline flow after the broad row span rule
   * blockifies spans. The display custom property still allows a configured
   * time_max_lines clamp; baseline alignment keeps the countdown reading as
   * part of the same phrase. */
  .time .time-actual .time-text > span {
    display: var(--calendar-card-time-display);
    vertical-align: baseline;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-time-max-lines);
    overflow: hidden;
    /* Room inside the clamp for marks above the first line, as the trailing time keeps it; none
       while it is inline. See "Marks above and below the line". */
    padding-top: var(--calendar-card-time-ink-room, 0px);
    margin-top: calc(-1 * var(--calendar-card-time-ink-room, 0px));
    padding-inline: var(--calendar-card-time-inline-room, 0px);
    margin-inline: calc(-1 * var(--calendar-card-time-inline-room, 0px));
  }

  /* The countdown itself is never the clamp target; time_max_lines limits the
   * time text only. Reset the trailing-placement margins and clamp-related
   * properties so this inline phrase can wrap normally.
   *
   * Isolated, with its separator below, so the dot keeps its 4px either side
   * whatever direction the countdown and the time run in. Left in the line, a
   * countdown running against the card joined the time's run: in a right-to-left
   * card an English countdown after an English 12-hour time carried its start
   * margin to its far end, and Firefox let it ride an empty box into the time
   * text. The separator's zero-width space took the direction of the countdown
   * after it and split the dot from its end margin, as it did for the weather
   * separators, which a Hebrew countdown on a left-to-right card hit too in
   * Chromium and WebKit. Isolating the separator alone was not enough, and in
   * Firefox drew the dot over the countdown's first letter. Isolated, a
   * countdown that runs with the card is laid out exactly as it was, measured
   * byte for byte in all three engines; in a right-to-left card an English
   * countdown now follows its time at the line's end rather than sitting inside
   * it. Isolation adds no break opportunity, so the word joiner still keeps the
   * dot off the start of a line. */
  .time .time-actual .time-text > .time-countdown {
    display: inline;
    -webkit-line-clamp: none;
    overflow: visible;
    padding-top: 0;
    margin-top: 0;
    padding-inline: 0;
    margin-inline-start: 4px;
    margin-inline-end: 0;
    white-space: normal;
    unicode-bidi: isolate;
  }

  /* Text-placement countdown separator. The generated middot avoids adding
   * punctuation to translated strings. WORD JOINER keeps the dot attached to
   * the preceding time text for CJK as well as Latin text, and ZERO WIDTH
   * SPACE gives the line a safe break after the dot. The trailing placement
   * keeps a plain middot because its separator starts a separate flex item.
   * Isolated, with the countdown above. */
  .time .time-actual .time-text > .time-countdown::before {
    content: '\\2060·\\200B';
    margin-inline-end: 4px;
    unicode-bidi: isolate;
  }

  /* That 4px lead-in exists to separate the countdown from the time text before it. After a
     single-day event's badge there is no time text — the label became the badge — and the
     badge brings its own margin, so keeping this one stacked the two into a visibly lopsided
     run-up to the dot. A multi-day event's time text is its end ("until Friday, Nov 6"), a span
     of its own ahead of the countdown, and keeps the lead-in: without :first-child its dot sat
     flush against the end. Where a countdown follows the pill alone, column view and the time
     beside the title, it is display: contents and takes no margin, so this rule is a guard.
     No margin figures here on purpose: the same commit that first wrote them also changed
     the badge's own margin from 4px to 5px, so they were stale the moment they were
     committed. The badge's rule carries the live number and the reasoning for it; one copy
     is enough. The two figures further down are not that -- they measure what the SELECTOR
     did when it was losing, which is a fact about a fixed bug rather than a live spacing
     that can drift out from under this comment.
     Adjacent-sibling rather than :has(), because the badge really is the element before.
     The two-class prefix on the front of this selector keeps it ahead on specificity: without
     it the selector carried three classes against the four of the rule it has to beat, lost
     and silently changed nothing. With :first-child it would now tie, and win only on source
     order. Measured at 8.62px before the dot against 5.62px after it while it lost — a fix
     that typechecked, built, deployed and did nothing. */
  .time .time-actual .allday-badge + .time-text > .time-countdown:first-child {
    margin-inline-start: 0;
  }

  /* Auto start margin right-aligns a countdown that wraps onto its own flex
   * line; on the first line it behaves like the existing space-between gap.
   *
   * No font-size: every placement draws the countdown inside .time, which carries
   * time_font_size, and font-size-nesting.test.ts fails if one does not. Declaring it here
   * as well applied a relative size twice, so 1.5em drew the countdown at 2.25x beside a
   * time at 1.5x.
   *
   * Never hyphenated, in any placement; grid's folded countdown already was not. Column
   * view split "tomorrow" as "to-" / "morrow" in all three engines rather than move it whole
   * to the next line. A word too wide for any line breaks without a hyphen instead, through
   * .column-events .time-countdown, and in list view through the rule below. */
  .time-countdown {
    text-align: right;
    color: var(--calendar-card-color-time);
    margin-inline-start: auto;
    margin-inline-end: 12px;
    white-space: nowrap;
    hyphens: manual;
  }

  /* List view's countdown stays one line while it fits the row, end gutter included, and
     wraps only past that, where the card's edge cut it: "kahden päivän päästä" lost 22px at
     200px. Not let shrink, so every countdown that fitted stays where it was. Here, right after
     the rule it refines, rather than with List's own. */
  td.event .time-location > .time > .time-countdown {
    flex-shrink: 0;
    max-width: 100%;
    white-space: normal;
    overflow-wrap: break-word;
    text-align: end;
  }

  /* Time left with the progress bar after it, ending a running event's time row (leaves.ts
     countdownWithBar). One box, so on a narrow card the two move to the next line together. It
     takes the end margins a lone countdown or bar takes there, and between the two the 8px gap
     the time row keeps between its items. Like a lone countdown it stays one line while it fits
     and wraps its words only past that; the bar never shrinks. Only the row under the title draws
     it: beside the title, and in column view, time left joins the time text instead. */
  .time-location .time-left-run {
    display: flex;
    align-items: center;
    column-gap: 8px;
    flex-shrink: 0;
    max-width: 100%;
    margin-inline-start: auto;
    margin-inline-end: 12px;
  }

  .time-location .time-left-run > .time-countdown {
    margin-inline: 0;
    white-space: normal;
    overflow-wrap: break-word;
    text-align: end;
  }

  .time-location .time-left-run > .progress-bar {
    flex-shrink: 0;
    margin-inline: 0;
  }

  .location {
    font-size: var(--calendar-card-font-size-location);
    color: var(--calendar-card-color-location);
  }

  .description {
    font-size: var(--calendar-card-font-size-description);
    color: var(--calendar-card-color-description);
  }

  /* ===== TIME BESIDE THE TITLE =====

     time_position: title puts the time at the end of the title's line, where it stays at any
     width. .title-aside holds list view's weather badge, if there is one, and the time, and
     .event-content is marked time-beside-title. Only a row with a time or a countdown to show
     takes either, so an empty day keeps every rule above and nothing here reaches it. Off, the
     option leaves the markup as it was and none of these selectors match.

     The time comes without its clock and with nothing trailing it: the leaf folds a countdown
     into the time text and draws the progress bar as a row of its own, in list view as in
     column view. The title takes one of two layouts, and the rules for the time inside
     .title-aside serve both, so they name it at any depth below .summary-row.

     By default the title wraps across the row (.summary-row.title-wrap), and the time ends its
     last line where it fits there and takes a line of its own, at the end, where it does not:
     an empty float the time's size ends the title's text, and the time is placed over it. A float
     placed after the last word goes on that word's line only where the line still has room for
     it, so the two cannot overlap. title_max_lines of two or more marks the row title-capped, and
     the card cuts the title that needs more lines than that (data-title-cut, below).

     With title_max_lines: 1 or scroll_long_titles the title stays on one line: .summary-row holds
     the title and .title-aside side by side, and the leaf gives the title the scroll_long_titles
     markup, so the rules for that mode keep it to one line with its labels beside it and end it
     in an ellipsis where it overflows. Only with that option on does it carry the text the card
     moves, and then under reduced motion it ends in the ellipsis as well.

     tests/stylesheet.test.ts pins every declaration in these rules; what they draw was measured
     in browsers. Logical properties throughout, so a right-to-left card puts the time at the
     left with nothing of its own. */

  /* On one line, the time's text on the title's baseline. Centered, a line of the title beside a
     line at the time's smaller size sets the two a pixel or two apart; on one baseline they read
     as one line, and a time that wraps hangs below it. */
  .time-beside-title > .summary-row {
    align-items: baseline;
  }

  /* The title gives its summary the baseline the time lines up with. A scrolling summary is a
     flex row of its labels and its title, and a flex container with no item in baseline
     alignment takes its baseline from its first item: an icon or picture label's bottom edge,
     which set the time 2 to 3.5px off the title's text, or the first line of a text label that
     wraps, which set the time level with that line and above a title centered on the label. The
     title opts in, so the time is on the title's line beside every label. Beside a wrapping
     text label that moves the title from the label's middle to its first line. */
  .time-beside-title > .summary-row > .summary-scroll > .event-title {
    align-self: baseline;
  }

  /* The flex line's one baseline item sits at its top, so beside a picture taller than the
     title's 1.2em line, as label_image_size draws one, the title sat above the middle every
     label is centered on: 5.6px above a 2em picture. It moves down by half the difference, and
     the time, on its baseline, moves with it. A picture no taller than the line gives 0, which
     is every picture whose calendar sets no size. */
  .time-beside-title > .summary-row > .summary-scroll:has(> .label-image) > .event-title {
    margin-top: max(0px, (var(--calendar-card-label-image-size, 1em) - 1.2em) / 2);
  }

  /* On one line, the time and its badge take what they need, normally up to the cap, at the end
     of the line, and the title has the rest: .summary grows from nothing and scrolls where that
     is too little.
     The cap is 60% of the line less the title's 12px gutter, so the title's own box keeps 40% of
     it, and past the cap the time wraps inside this box. The floor is what the box cannot wrap
     any narrower: the badge, the bullet and the time's longest word. A floor wins over a cap, so
     the box grows past 60% rather than break a word, and the title keeps less: beside a weather
     badge on a 240px list card it kept a few pixels. The box's content never overflows the box;
     the row would overflow the event only where the floor is wider than the whole line, which
     none of the widths measured reached (list cards from 240px, columns from 145px). The option's
     docs say plainly that it needs a wide row. */
  .time-beside-title > .summary-row > .title-aside {
    display: flex;
    align-items: baseline;
    flex: none;
    max-width: calc(60% - 12px);
    min-width: min-content;
  }

  /* List view's badge at the weather font size, as it is beside the title. The rule that sizes
     it there matches a badge in .summary-row only, and this one keeps its specificity, so a
     theme rule written against .event-weather .event-weather-text wins over both; the box is
     drawn only in this mode, so it needs no further scope. The text takes the box's baseline
     as well, so the temperature lines up with the time: a flex row of an icon and its text
     would otherwise take its baseline from the icon's bottom edge. The icon stays centered on
     the badge's line. */
  :where(.title-aside) > .event-weather > .event-weather-text {
    font-size: var(--calendar-card-weather-event-font-size, 12px);
    align-self: baseline;
  }

  /* The badge leads the box and the time follows it after a bullet, so the badge gives up the
     12px that kept it off the end of the row: the bullet's own spacing replaces it. */
  .time-beside-title .summary-row .title-aside > .event-weather {
    margin-inline-end: 0;
  }

  /* The bullet between the badge and the time: the folded countdown's middot, at the time's size
     and in its color, with the same 4px either side. A flex item of the time, so it cannot be
     parted from it, on its first baseline. A plain middot, as column view's trailing countdown
     has, because a flex item needs no joiner to keep it on its line. */
  .time-beside-title .summary-row .title-aside > .event-weather + .time::before {
    content: '·';
    margin-inline: 4px;
  }

  /* The time as one item of the box: as wide as its text, and on the title's baseline through
     its first line. Under the title it is a row as wide as the event that spaces off and wraps a
     trailing countdown or bar, 2px below the title, and in column view indented for its clock;
     none of that has anything to do here. It ends 12px short of the event, where the rows below
     it do: beside a title kept to one line by its own end margin, beside a wrapping title by the
     row's, below. A time that wraps sets every line against the end, as the time sits on the
     title's line, and so does an all-day pill wrapped above it. */
  .time-beside-title .summary-row .title-aside > .time {
    width: auto;
    margin-top: 0;
    padding-inline-start: 0;
    flex-wrap: nowrap;
    justify-content: flex-end;
    align-items: baseline;
    column-gap: 0;
    text-align: end;
  }

  /* Column view's matching negative margin for the clock's indent goes with it. Nothing inside
     the box is let shrink below its own longest word: the box's floor already keeps it that
     wide, and a row let shrink further split the joiner from the countdown's dot. */
  .time-beside-title .summary-row .title-aside > .time > .time-actual {
    margin-inline-start: 0;
    justify-content: flex-end;
  }

  /* A running event's "Now" stays one word. It may break anywhere below the title, where only a
     column narrower than the word itself can make it, but here a word that may break anywhere
     sets no floor: the box shrank to its first letter and stacked "Now" a letter to a line. */
  .time-beside-title .summary-row .title-aside > .time .now-indicator {
    overflow-wrap: normal;
  }

  /* A countdown or day counter folded into the time is one phrase here: an atomic box, so where
     the line has no room for it after the dot it moves to the next line whole, "16:00 - 17:30 ·" /
     "in 6 hours", rather than break inside itself, "Day 12 of" / "45". The dot's zero-width space
     is the break. A phrase wider than a whole line still wraps, inside its box: shrink-to-fit
     never makes it wider than the line, and its floor stays its longest word, so the box beside
     the      title is no wider than before. On the baseline, not in the middle the .time span rule
     sets, which sat the words a pixel below the time before them. Columns keep the same
     phrase together below the title. */
  .time-beside-title .summary-row .title-aside .time-text > .time-countdown > .time-countdown-words,
  .column-events .time-text > .time-countdown > .time-countdown-words,
  .lane-matrix .time-text > .time-countdown > .time-countdown-words {
    display: inline-block;
    vertical-align: baseline;
  }

  .column-events
    .event-content:not(.time-beside-title)
    .time-text
    > .time-countdown
    > .time-countdown-words,
  .lane-matrix
    .event-content:not(.time-beside-title)
    .time-text
    > .time-countdown
    > .time-countdown-words {
    overflow-wrap: anywhere;
  }

  /* With times off, the countdown alone takes the time's place. It wraps like the time, against
     the end, and brings neither the end margin the time already has nor column view's
     leading dot: beside the title nothing comes before it but the badge's bullet. */
  .time-beside-title .summary-row .title-aside > .time > .time-countdown {
    margin-inline: 0;
    text-align: end;
    white-space: normal;
  }

  .time-beside-title .summary-row .title-aside > .time > .time-countdown::before {
    content: none;
  }

  /* The wrapping title's row is a block, and the box the title wraps in is .summary: a formatting
     context of its own, so the room that ends the title stays inside it and adds the line it
     takes to its height. The title stays inline, so its last line is a line the room can join.
     With title_max_lines set, the stylesheet makes .summary or the title a clamping box; the
     limit here is the card's cut below, so neither is. The extra :not() outweighs those rules,
     which have as many classes as the rest of this selector, and the gutters the title row gives
     a .summary with a sibling: the title's lines reach the end of the row, and the room keeps the
     gap before the time.

     The row ends 12px short of the event: the end margin every time keeps, beside a title kept
     to one line and below the title, and list view's countdown and weather badge with it. So the
     title's lines stop where the time ends, and the time ends where it does in every mode. With
     the time below the title, the title's row is as it always was. */
  .time-beside-title > .summary-row.title-wrap {
    display: block;
    position: relative;
    width: auto;
    margin-inline-end: 12px;
    --calendar-card-title-room-gap: 12px;
  }

  .time-beside-title > .summary-row.title-wrap > .summary:not(.summary-scroll) {
    display: flow-root;
    margin-inline: calc(-1 * var(--calendar-card-summary-inline-room));
    --calendar-card-summary-ink-room: 0px;
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .time-beside-title > .summary-row.title-wrap > .summary:not(.summary-scroll) {
      overflow-y: visible;
    }
  }

  .time-beside-title > .summary-row.title-wrap > .summary > .event-title {
    display: inline;
    --calendar-card-title-ink-room: 0px;
    --calendar-card-title-inline-room: 0px;
  }

  /* The room for the time, ending the title's text: floated to the end of the row, where a float
     placed after the last word goes on that word's line only while the line still has room for
     it and the gap before it, and otherwise starts a line of its own. The card sizes it to the
     time and marks the row data-title-fit with the row's direction (fitTitlesBesideTime in
     src/utils/title-fit.ts). Until then it is not drawn.

     The sides are named, one rule per direction, rather than written as the inline end. Chromium
     before 118 has no float to the inline end, nor before 120 any :dir(), nor Safari before 16.4,
     and the card supports browsers older than all three: there a room floated right sat on one
     side of a right-to-left row and a time placed at its inline end on the other. Named by the
     row's direction, they also keep the room on the dashboard's side of a capped title that runs
     against it, whose lines take the title's own direction (renderEventTitle in leaves.ts). */
  .time-beside-title > .summary-row.title-wrap > .summary > .title-room {
    display: none;
  }

  .time-beside-title > .summary-row.title-wrap[data-title-fit] > .summary > .title-room {
    display: block;
    width: var(--calendar-card-title-room-width);
    height: var(--calendar-card-title-room-height);
  }

  .time-beside-title > .summary-row.title-wrap[data-title-fit='ltr'] > .summary > .title-room {
    float: right;
    margin-left: var(--calendar-card-title-room-gap);
  }

  .time-beside-title > .summary-row.title-wrap[data-title-fit='rtl'] > .summary > .title-room {
    float: left;
    margin-right: var(--calendar-card-title-room-gap);
  }

  /* The time and its badge, a sibling of .summary, so their font sizes are measured against the
     card's text and not the title's. Until the card has sized the room, the box is a line of its
     own under the title, at the end, which nothing can overlap; then it is placed over the room,
     whose bottom is the bottom of the title's text. As wide as it needs, and no wider than the
     row less the gap, where it wraps against the end, so it is the same size in both places.

     The box opens with .title-strut, a word joiner at the title's size and line height, which is
     invisible and offers no break: the box is a baseline row, so the badge and the time sit on
     the strut's baseline, which is where the title's own baseline sits in a line of the same
     height, and the box's top is placed at that line's top. Its own line height is the title's
     too, so a time smaller than the title cannot reach above the strut by the leading it would
     otherwise inherit from the theme. One that does reach above it, at a larger size, would sink
     the box's baseline below the title's; the card measures that and gives the time a line of its
     own. The box is placed by its top, so a time that grows before the card measures it again
     grows away from the title rather than over it. */
  .time-beside-title > .summary-row.title-wrap > .title-aside {
    display: flex;
    align-items: baseline;
    width: max-content;
    max-width: calc(
      100% - 2 * var(--calendar-card-title-row-room, 0px) - var(--calendar-card-title-room-gap)
    );
    margin-inline-start: auto;
    line-height: 1.2;
  }

  .time-beside-title > .summary-row.title-wrap > .title-aside > .title-strut {
    font-size: var(--calendar-card-font-size-event);
  }

  /* The time ends at the end of the row, where the title's lines end. The row keeps the 12px end
     margin the time keeps everywhere else, so the time gives up its own: with both, it sat 12px
     in from the lines above it. The room is sized to the box, so the title's last line keeps its
     12px gap before the time. */
  .time-beside-title > .summary-row.title-wrap > .title-aside > .time {
    margin-inline-end: 0;
  }

  /* So does an all-day pill with nothing after it, beside a title of either kind: its 5px end
     margin spaces it from a countdown or an end date, and with neither it would end the pill
     short of every other time. */
  .time-beside-title .summary-row .title-aside > .time > .time-actual > .allday-badge:last-child {
    margin-inline-end: 0;
  }

  /* Placed over the room by the end of the title's last line. A picture label taller than the
     title's line, as label_image_size draws one, makes the line it leads taller, with the title in
     its middle: there the time sat 5.6px below the title beside a 2em picture, so where the time
     shares that line the card lifts it by as much, through its top margin (liftOf in
     src/utils/title-fit.ts). Elsewhere the lift is unset and the margin nothing. */
  .time-beside-title > .summary-row.title-wrap[data-title-fit] > .title-aside {
    position: absolute;
    top: calc(100% - var(--calendar-card-title-pad) - var(--calendar-card-title-room-height));
    margin-top: calc(-1 * var(--calendar-card-title-room-lift, 0px));
  }

  .time-beside-title > .summary-row.title-wrap[data-title-fit='ltr'] > .title-aside {
    right: var(--calendar-card-title-row-room, 0px);
  }

  .time-beside-title > .summary-row.title-wrap[data-title-fit='rtl'] > .title-aside {
    left: var(--calendar-card-title-row-room, 0px);
  }

  /* A title cut at title_max_lines of two or more. The card sets data-title-cut on a capped row
     whose title and time need more lines than the limit, and leaves a row that fits as it is, so
     a title that fits draws exactly as it does with no limit. The time stays where it is placed,
     at the end of the title's last line (data-title-cut="") or, where it is too wide or too tall
     to leave the title a line beside it, on a line of its own below (data-title-cut="below").

     Beside the time, the row clamps its lines at the limit and ends the last in "…". The room at
     the end of the text is past the cut, so a float at the start of .summary keeps the last
     line's room instead. The float is as tall as the lines, and its shape outside starts halfway
     down the last of them, so only that line is shortened: a float's own margin box would shorten
     every line from the top, and a shape starting at the line's own top shortened the line above
     too wherever layout rounded the two apart by a hair.

     The row clamps rather than .summary because WebKit lays a -webkit-box's floats out as its
     items, not as floats, and the title lost its lines to them. .summary is not a formatting
     context of its own here, so the clamp counts its lines in Chromium; WebKit counts them
     anyway. Its bottom padding moves below the row, as a margin: Chromium counts a nested bottom
     padding into the clamped box and WebKit does not, and the lines after the cut showed through
     it. */
  .time-beside-title > .summary-row.title-wrap[data-title-cut=''] {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-title-max-lines);
    overflow: hidden;
    margin-bottom: var(--calendar-card-title-pad);
    padding-top: 0.375em;
    margin-top: -0.375em;
    /* Room at its inline edges, which it cuts in place of its summary, as much as the title's
       own; see "Marks above and below the line". Its margin gives the room back, and keeps the
       row's 12px at its end. The time is placed against its padding edge, so it is placed that
       far in. */
    padding-inline: var(--calendar-card-event-row-room);
    margin-inline: calc(-1 * var(--calendar-card-event-row-room))
      calc(12px - var(--calendar-card-event-row-room));
    --calendar-card-title-row-room: var(--calendar-card-event-row-room);
  }

  .time-beside-title > .summary-row.title-wrap[data-title-cut=''] > .summary:not(.summary-scroll) {
    display: block;
    overflow: visible;
    padding-bottom: 0;
    /* It cuts nothing here, so it keeps no room, and a label's hanging indent stays as it was;
       WebKit placed the clamp's "…" by its padding box, a letter further along. */
    --calendar-card-summary-inline-room: 0px;
  }

  .time-beside-title > .summary-row.title-wrap[data-title-cut=''] > .summary::before {
    content: '';
    width: calc(var(--calendar-card-title-room-width) + var(--calendar-card-title-room-gap));
    height: var(--calendar-card-title-cut-end);
    shape-outside: inset(var(--calendar-card-title-cut-start) 0 0 0);
  }

  .time-beside-title
    > .summary-row.title-wrap[data-title-fit='ltr'][data-title-cut='']
    > .summary::before {
    float: right;
  }

  .time-beside-title
    > .summary-row.title-wrap[data-title-fit='rtl'][data-title-cut='']
    > .summary::before {
    float: left;
  }

  .time-beside-title > .summary-row.title-wrap[data-title-cut] > .summary > .title-room {
    display: none;
  }

  .time-beside-title > .summary-row.title-wrap[data-title-cut=''] > .title-aside {
    top: calc(100% - var(--calendar-card-title-room-height));
  }

  /* Below the title, .summary clamps its own lines, as a capped title does under the time, and
     the row keeps room under it for the time and the padding .summary gives up, with the time in
     that room above the padding: where the time is when it does not fit without a limit. */
  .time-beside-title > .summary-row.title-wrap[data-title-cut='below'] {
    padding-bottom: var(--calendar-card-title-cut-below);
  }

  .time-beside-title
    > .summary-row.title-wrap[data-title-cut='below']
    > .summary:not(.summary-scroll) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-title-max-lines);
    padding-bottom: 0;
    overflow-y: hidden;
    --calendar-card-summary-ink-room: 0.25em;
  }

  /* A web address in an event row's location or description, drawn as a link while open_links
     is on. It keeps the row's own color and size, so a location in the calendar's accent stays
     in it, and is set apart by its underline alone. Its focus ring sits close around the words:
     the row's text is a clamped box that hides what overflows it, and a ring further out
     would be cut off at its edges. */
  .event-link {
    color: inherit;
    text-decoration: underline;
    text-decoration-thickness: from-font;
    text-underline-offset: 0.15em;
  }

  .event-link:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 0;
    border-radius: 2px;
  }

  /* A press washes the link's words as a press on an event washes the event, in the card's pressed
     color at 16%. A row draws its links only while a press on its event runs nothing
     (rowLinksOn), so nothing else answers. Without color-mix() the wash is a neutral gray. */
  .event-link:active {
    border-radius: 2px;
    background-color: ${EVENT_WASH_PRESSED};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .event-link:active {
      background-color: rgba(128, 128, 128, 0.16);
    }
  }

  /* A link past location_max_lines or description_max_lines is still a stop for the keyboard,
     so the field drops its clamp while one of its links has the keyboard's focus, rather than
     moving focus somewhere nothing shows. */
  .location span:has(> .event-link:focus-visible),
  .description span:has(> .event-link:focus-visible) {
    -webkit-line-clamp: none;
  }

  /* A press on a link is the link's, so the card's ripple stays still over it, as it does over
     an event that is a button of its own; the gesture recognizer marks the press itself with
     data-own-press, as it marks a press on an event or a day. */
  ha-card:has(.event-link:hover, .event-link:active, .event-link:focus-visible) > ha-ripple {
    --ha-ripple-hover-opacity: 0;
    --ha-ripple-pressed-opacity: 0;
  }

  /* The all-day badge, drawn instead of the plain "all day" words when allday_badge is on.
   *
   * It is a flex child of .time-actual, never of .time-text. Inside .time-text it would
   * match the time_max_lines clamp selector above and be truncated like body text.
   *
   * font-size is em rather than a config key of its own, so the badge tracks time_font_size
   * in whatever unit the user wrote it -- em, rem, calc() and theme vars all survive, where
   * computing a percentage of it in JS would have thrown the unit away. letter-spacing is
   * em for the same reason.
   *
   * A long label (French reads "toute la journee", eight times the length of the Chinese
   * one) does NOT wrap: the rule below sets white-space: nowrap and lets the text end in an
   * ellipsis instead. This paragraph said the opposite for twenty-six commits, describing
   * defaults the rule had already overridden -- a broken pill is not a pill, and the wrapped
   * version put the second line outside the shape entirely.
   *
   * ===== Why the colors are derived, and why the ring carries the weight =====
   *
   * All three colors come from one input, the calendar accent, resolved by the BROWSER at
   * paint time. That matters because an accent may be a theme token such as
   * var(--primary-color), which JavaScript cannot decompose into channels -- see the comment
   * on computeRGBA in utils/helpers.ts, which records the shipped bug where this card tried
   * exactly that and silently fell back to a hardcoded blue. So no lookup table from accent
   * to text color can be built here, and none is needed: color-mix resolves the token.
   *
   * The ink mixes the accent INTO the primary text color rather than replacing it, and the
   * wash mixes it into the card background, so both invert with the theme on their own -- no
   * light-dark(), no media query.
   *
   * The ring carries visibility; the fill does not. That is the opposite of the obvious
   * arrangement and was measured, not guessed. A saturated fill is loud for what is secondary
   * information, and it wrecks legibility: at 70% the muted time color measured 3.24:1 on the
   * default blue and 2.12:1 on pink, both failing WCAG AA. But a pale fill alone dissolves
   * once event_background_opacity tints the row in the same accent, which is the failure the
   * 70% attempt was made to fix. A 1px boundary resolves it, because a crisp edge survives a
   * tinted ground where an area wash cannot -- so the fill is free to stay quiet.
   *
   * The fill's strength is measured. A 22% ring is decorative: removing it was visually
   * indistinguishable. Sweeping fill against ring (6,720 samples) put 10%/40% in the only
   * region satisfying both constraints, and in the card that read 11.77:1 text with the
   * weakest boundary at 1.66:1 across event_background_opacity 0-80.
   *
   * 🚨 That sweep chose the RING at 40% too, and tinted no longer uses that half of its
   * answer -- see the rule itself for why. Recorded rather than deleted because the fill's
   * 10% is the same measurement and still stands, and because the sweep was sound for what
   * it varied: every sample was a chromatic accent, so it never saw the case that overturned
   * it. A stronger ring only raises boundary contrast, so nothing it established is at
   * risk.
   *
   * --badge-ink and --badge-wash are declared once and consumed by every mode, so the modes
   * differ only in how hard they use them -- and so the Oklab block at the end can improve all
   * four by redefining two values. */
  .allday-badge,
  .allday-title-pill {
    --badge-ink: color-mix(
      in srgb,
      var(--calendar-card-event-accent) 30%,
      var(--primary-text-color)
    );
    --badge-wash: color-mix(
      in srgb,
      var(--calendar-card-event-accent) 10%,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    /* The source used RAW, by the two treatments that show it undiluted. It exists so those
       two stop naming --calendar-card-event-accent directly: with all three colors behind
       tokens, allday_badge_color switches the source by redefining three properties in one
       place, and no shape rule has to know a source exists. */
    --badge-solid: var(--calendar-card-event-accent);

    /* Sized from the pill's OWN font, never from anything beside it. The line box and the
       vertical padding are set per position, just below, because the two wrap different
       KINDS of text -- see each rule for why one is not the other's answer.
       The time-row badge took its height from the clock icon, so that flex-start would land
       the two boxes level. That is correct only while the two happen to be similar:
       --calendar-card-icon-size-time does not move with time_font_size, so at
       time_font_size: 20px the label rendered at 17px inside a box still fixed at 14px and
       spilled straight out of the pill. A pill has to be a function of the text it wraps,
       which is also the only definition that transfers to the title, where there is no icon
       to measure against in the first place.
       Each position states its own line box and vertical padding, immediately below, and the
       two are NOT the same: the badge wraps one uppercase label and the title wraps the
       user's own mixed-case words, often starting with an emoji. What is shared is only the
       rule that a pill is a function of the text inside it -- every number lives with the
       position it belongs to, so neither can be read here and be wrong. */
    /* Never wrap. A broken pill is not a pill -- the label is one phrase, French reads
       toute la journee at eight times the length of the Chinese, and it split across two
       lines with the text escaping the shape entirely. Where even one line will not fit, the
       pill keeps its shape and the text ends in an ellipsis instead.
       This is also the whole of the title pill's line limit. It deliberately does NOT reuse
       title_max_lines: that option clamps with -webkit-box, which is block-level and would
       break the hanging indent a glyph label depends on, and it is the user's setting for
       every event rather than a property of being in a pill. A pill is one line by
       construction, whatever title_max_lines says.
       min-width: 0 lets it shrink at all: a flex item defaults to min-content, which for
       nowrap text is the whole string, so without it the pill would overflow rather than
       clip. */
    display: inline-block;
    /* border-box, so max-width: 100% means what a reader assumes it means. The card sets
       box-sizing per element rather than globally, so the default here is content-box -- and
       under that, max-width caps the CONTENT and the inline padding is added outside it, so a
       pill clamped to its container still ends up wider than the container. Measured in a
       column cell: the clipped pill sat 1.19px past the cell's right edge, and switching to
       border-box put it 12.00px inside. Small, but an overflow rather than a rounding, and it
       grows with padding-inline. */
    box-sizing: border-box;
    max-width: 100%;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    border-radius: 999px;
  }

  /* Without color-mix() (Safari before 16.2) the ink and the wash are invalid wherever they are
     read, and subtle drew no pill at all. The ink falls back to the theme's text color, as the
     event's does, and the wash to a neutral gray at the mix's strength, since the accent cannot
     be made translucent there. The ring and the filled pill read the solid accent and keep it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .allday-badge,
    .allday-title-pill {
      --badge-ink: var(--primary-text-color);
      --badge-wash: rgba(128, 128, 128, 0.1);
    }
  }

  /* Both halves at once: the wash of subtle inside the ring of outline, each exactly as
     that treatment draws it -- the same color, from the same token, so "matching" is a
     fact rather than a description. So the four are orthogonal: subtle is the wash, outline
     is the ring, tinted is both, filled is the solid.
     It was not true until 4.2. The ring was 40% of the ink, which is the sweep's answer
     recorded in the base rule, and the reasoning was that a ring on a wash would otherwise
     read as a second color. Sound for a chromatic accent, and false for a neutral one:
     weakening a color preserves its hue, so 40% blue still reads as blue, softer -- but
     black has no hue to preserve, so 40% black reads as GRAY, which is a different color
     rather than a quieter one. Measured on canvas pixels over a white card, the ring's
     distance from its own ink was 227 for a black title against 146-165 for every chromatic
     source, and the black pill read as a gray ring that had wandered in around black text.
     Reported against a live card, at allday_badge_color: text.
     Special-casing the text source was the obvious repair and is the wrong one: it would
     reintroduce exactly the "one treatment is the exception" shape that splitting shape from
     color had just removed. A ring that always matches its ink has no exception in it.
     This rule also used to not exist -- the base declared these three and tinted was
     whatever you got by naming no other treatment. That worked and was still wrong: the
     class in the DOM matched nothing, the treatment could not be reconciled against the
     others, and any rule added to the base silently became part of tinted. */
  .allday-pill-tinted {
    color: var(--badge-ink);
    background-color: var(--badge-wash);
    /* 🚨 --badge-solid, NOT currentColor, here and in outline: each sets its own color to the
       mixed ink, so currentColor draws the ring in that. Measured: the bar beside the event
       draws #03a9f4, while a currentColor ring drew rgb(44,91,120). Reported from a live card as
       the pill's border not matching the bar, which it sits four pixels from.
       A ring is a 1px boundary that nobody reads, so it has no legibility requirement and
       belongs with the bar. The LABEL is read, and keeps the mix: raw accent as text on this
       wash measures 2.33:1 on the default blue, 2.28:1 on pink and 1.92:1 on green, all
       failing WCAG AA, against 6.11 / 6.66 / 5.77 for the mixed ink. So the two halves of
       this rule answer to different constraints and cannot share a token.
       The text source is unaffected: there --badge-solid and --badge-ink are both the row's
       own color, so the ring stays exactly the ink, which is what the black pill needs. */
    box-shadow: inset 0 0 0 1px var(--badge-solid);
  }

  /* The time-row badge draws a LABEL -- the localized words for "all day" -- so it is set
     small, spaced and uppercased to read as a tag rather than as prose. */
  .allday-badge {
    font-size: 0.85em;
    font-weight: 500;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    /* 1.05em of line box plus 0.32em of padding is 1.37em of the badge's own font, which at
       the 0.85em it is set to comes back to 1.165em of the time font -- 14px at the 12px
       default, so the shipped look is unchanged, and it grows with the option.
       The padding is asymmetric because the INK is not centered in the line box. A line box
       centers the font's em square, and the em square reserves descender depth that an
       uppercase label never uses, so the caps sit high with dead space under them. The shift
       is (padding-top - padding-bottom) / 2.
       0.033em is a MEASURED font constant, not a guess. Fourteen sizes from 12px to 48px
       were rendered at 8x device scale and the glyph ink located by pixel, giving a mean
       residual of +0.027em of badge font with the previous 0.12em split -- consistently LOW,
       which is what the maintainer reported seeing at 28px. Removing 2 x 0.027 from the split
       leaves 0.066em, so 0.193 against 0.127. The total is unchanged at 0.32em, so no pill
       anywhere changes height.
       The residual after that is NOT zero and cannot be made zero from here: the sweep's
       standard deviation was 0.018em, because the browser snaps the baseline to a whole CSS
       pixel. That is a sawtooth of up to half a pixel which lands either way depending on
       the size, and no em-valued padding can flatten it -- which is why the block below
       exists rather than a more precise number here. */
    line-height: 1.05;
    padding-block: 0.193em 0.127em;
    padding-inline: 0.5em;
    /* 5px, where the separator dot uses 4px on its far side, and the extra pixel is optical
       rather than arbitrary. A timed event's countdown measures 5.50px before the dot against
       5.62px after it: the digits ahead of it carry a right side bearing. A badge is a drawn
       box and has none, so the 4px this used to be measured 4.62px against 5.62px -- visibly
       tighter on one side, which is what prompted the change. At 5px the badge lands on the
       same rhythm as every other countdown in the card. */
    margin-inline-end: 5px;
  }

  /* The title pill draws the user's OWN WORDS, which changes every type decision the badge
     made. No uppercase: an event called "Dentist" is not called "DENTIST", and forcing the
     case would mangle every language that carries meaning in it. No letter-spacing either --
     that opens a short label out into a tag, and spread across a whole title it only makes
     the title harder to read.
     The size and the weight DO step down, a little, and each states its own reasoning where
     it is set below. Between them they are the whole of "quieter than the title it wraps",
     and no number for either belongs up here where it would go stale out of sight of the
     declaration it describes.
     Wider inline padding than the badge, because the eye reads a capsule against the length
     of what is inside it: 0.5em looks generous around the two short words of a label and
     mean around a full title.
     🚨 That padding is deliberately NOT pulled back by a negative inline margin, and it once
     was. A margin-inline-start of exactly the padding put the pill's TEXT on the same optical
     line as every other title, which reads well in isolation and was wrong in place: the pill
     then began further left than anything else in the card, and the container clipped its
     leading curve. The pill's BOX aligns with the row instead -- measured at the same edge as
     a plain title -- and the text sits indented inside it, which is what Apple Calendar does.
     The consequence is real and is the accepted trade: in a list mixing pilled and unpilled
     events, the all-day titles are indented by the pill's own inline padding, which scales
     with it and is about 7px at the shipped default. Do not "fix" that indent by restoring
     the margin without first re-checking the clipping it caused. */
  .allday-title-pill {
    /* Taller than the badge, and symmetric where the badge is not. Both differences come
       from the same fact: this pill wraps the user's own words rather than one uppercase
       label, so its content is mixed case WITH descenders and, very often, an emoji.
       Symmetric because mixed-case text is centered on the em square by definition -- the
       badge's correction exists only because uppercase leaves the descender depth empty, and
       applying it here would push real descenders toward the lower edge.
       Taller because an emoji is drawn to a larger box than a Latin glyph and overflows a
       1.05 line box at both ends, so at the badge's 0.32em of padding it touched the pill's
       border. 1.16em of line box plus 0.42em of padding is 1.58em against the badge's 1.37em
       -- about a sixth more, which is the smallest increase that cleared the emoji at every
       size measured. */
    /* A little smaller than the title it wraps, which is the other half of not shouting --
       the pill already carries the accent color and a border. 0.95 rather than the badge's
       0.85 because this holds the user's own prose while the badge holds one short uppercase
       label, so it has to stay comfortably readable.
       Relative, never absolute: every other number in this rule is em of the pill's OWN font,
       so one font-size scales the line box, both paddings and the negative margin together.
       An absolute value here would freeze the pill while event_font_size moved around it.
       It also SHRINKS the row-height residue documented below rather than adding to it,
       because the pill's height falls faster than the margin's pull-back does: measured
       against a plain unpilled row, +1.18px at 1.00em, +0.74px at 0.95em, and 0.00px at
       0.85em. Do not read that as an argument for 0.85 on its own -- it was tried and reads
       too small for prose -- but do re-measure the residue if this value ever changes. */
    font-size: 0.95em;
    line-height: 1.16;
    padding-block: 0.21em;
    padding-inline: 0.55em;
    /* One step lighter than the title it sits in, because the pill is already carrying the
       calendar's color and a border -- at the title's own 500 it read as shouting.
       400 and not 450: Home Assistant ships Roboto as STATIC faces (100/300/400/500/700/900),
       not as a variable font, so the whole 425-500 range resolves to 500 under the CSS
       font-matching rule that a target between 400 and 500 searches upward first. Measured
       across the axis in a real browser: 17 weights from 300 to 700 produce exactly FOUR
       distinct renderings. A font-weight of 450 here would be a silent no-op that looks
       deliberate, which is worse than 500. If HA ever ships a variable Roboto, 450 becomes
       reachable and is the nicer value -- re-measure before assuming it is. */
    font-weight: 400;
    /* Sit on the text's own center line, and give back the height the capsule borrowed.
       Both lines exist because an inline-block with overflow: hidden takes its baseline from
       its BOTTOM MARGIN EDGE rather than from the text inside it -- a rule that exists so a
       scrollable box does not hang its last line into the paragraph below, and that here made
       the whole pill hang ABOVE the text baseline. The row then grew by the pill's full
       overhang: measured 22.39px without the pill against 31.50px with it, and the gap from
       the title's text down to the time row went from 5.59px to 11.77px, which is the
       double-spaced look reported against a live card.
       vertical-align: middle re-centers the pill on the text rather than hanging it, which
       recovers most of it (gap 7.97px). The rest is that the capsule is genuinely taller than
       a line of text, and a negative block margin hands that difference back to the line box
       without moving what is painted -- for an atomic inline the line box measures the MARGIN
       box, so this shrinks the space the pill claims while leaving the capsule its full size.
       -0.17em is measured, not chosen: a sweep from 0 to -0.25em puts the text-to-text gap at
       exactly 5.59px here, matching a row with no pill at all. Beyond about -0.25em it stops
       having any effect, because the line box has hit the strut's own height -- an absurd
       -2em control returns the same numbers as -0.30em, which is the floor rather than a dead
       measurement.
       The row is left a little taller than a timed one, and that is the honest residue: the
       capsule IS bigger than a line of text. What the maintainer asked for, and what this
       matches exactly, is the rhythm from one text baseline to the next.
       That residue is ROW height, not the baseline gap, and it SCALES WITH THE PILL'S OWN
       FONT rather than being a constant -- which is why no number is quoted here. It was
       ~1.25px when the pill matched the title's size, and the 0.95em set above brings it to
       ~0.74px, because the capsule shrinks faster than the margin's pull-back does. The
       pilled title's own line box is exact: measured 18.00px against 18.00px for an unpilled
       title at the shipped default. Anyone changing font-size, line-height, padding-block or
       this margin should re-measure the pair rather than trusting either figure; four
       container definitions of "row" (td.event, .summary-row, .summary and the whole table)
       agree with each other, and a control with no pill anywhere returns 0. */
    vertical-align: middle;
    margin-block: -0.17em;
    /* What an icon inside the pill is cut out in (below): the color inside the pill. The wash
       here, which subtle and tinted draw; outline, filled and the text source name their own,
       and without color-mix() it is the card's (at the end of the color sources). */
    --badge-ground: var(--badge-wash);
  }

  /* A calendar's label inside the pill, ahead of its title and in the order it is written
     (renderPillLabels in leaves.ts). An icon sits in a circle as tall as the pill's line box, so
     the circle keeps the pill's block padding on every side and follows the curve of its end.
     The circle takes the pill's ink and the icon is cut out of it in the color inside the pill:
     the title's two colors, swapped, so the icon reads exactly as clearly as the words beside
     it, in every shape and color source, where a color of its own could not. A picture is
     cropped to the same circle. */
  .pill-label-icon,
  .pill-label-picture {
    box-sizing: border-box;
    width: 1.16em;
    height: 1.16em;
    border-radius: 50%;
    vertical-align: top;
    margin-inline-end: 0.3em;
  }

  /* The icon is drawn twice in one cell, centered. The color inside the pill need not be opaque:
     the text source's wash is a tint of the row's color, and a card can be see-through. Drawn
     alone over the circle, such a color would let the circle show through and the icon fade
     away. So a copy in the page's own color lies under it, and the two together draw what the
     eye sees inside the pill. Over an opaque ground the top copy covers the other entirely.
     display: flex on each copy keeps a line box out of it, which would set the icon on a
     baseline instead of the circle's center. */
  .pill-label-icon {
    display: inline-grid;
    place-items: center;
    background-color: currentColor;
  }

  .pill-label-icon > ha-icon {
    grid-area: 1 / 1;
    display: flex;
    --mdc-icon-size: 0.78em;
    margin: 0;
  }

  .pill-label-icon > .pill-label-under {
    color: var(
      --primary-background-color,
      var(--calendar-card-background-color, var(--card-background-color))
    );
  }

  .pill-label-icon > .label-icon {
    color: var(--badge-ground);
  }

  .pill-label-picture {
    display: inline-block;
    object-fit: cover;
  }

  /* A circle that leads the pill gives back the pill's inline padding down to its block
     padding, so it sits as far from the pill's end as from its top and bottom: 0.55em of
     padding less the 0.21em it keeps. Circles side by side overlap a little less than their
     gap, so a run of them reads as one group. */
  .pill-labels > :is(.pill-label-icon, .pill-label-picture):first-child {
    margin-inline-start: -0.34em;
  }

  :is(.pill-label-icon, .pill-label-picture) + :is(.pill-label-icon, .pill-label-picture) {
    margin-inline-start: -0.1em;
  }

  .pill-labels > .calendar-label {
    margin-inline-end: 0.25em;
  }

  /* The label ends in a space (renderPillLabels), about a quarter of an em in the fonts Home
     Assistant ships, so its last part keeps only what it needs beyond that. */
  .pill-labels > :is(.pill-label-icon, .pill-label-picture):last-child {
    margin-inline-end: 0.05em;
  }

  .pill-labels > .calendar-label:last-child {
    margin-inline-end: 0;
  }

  /* Words in a label take the title's own weight, a step above the pill's, so a label such as
     Anna is not read as the first word of the title after it. */
  .pill-labels > .calendar-label:not(.label-emoji) {
    font-weight: 500;
  }

  /* A private event's lock, after the label and before Private, at the size of the words. */
  .allday-title-pill > .private-lock {
    --mdc-icon-size: 1em;
    vertical-align: top;
    margin-inline-end: 0.2em;
  }

  /* Center the CAPS rather than the em square, where the browser can.
     The measured correction above removes the average error but not the per-size scatter,
     because that comes from baseline snapping rather than from the padding. text-box-trim
     removes the cause instead of compensating for it: it trims the line box to the cap
     height and the alphabetic baseline, so what symmetric padding then centers IS the ink.
     Exact at every size, and in any font, without this stylesheet knowing that font's
     metrics.
     Only the time badge takes it. The title pill's content is mixed case with descenders and
     emoji, where the em square is the right thing to center and cap-to-baseline is not.
     0.3295em keeps the height at the 1.37em the fallback draws: trimming leaves the cap
     height, which is near enough 0.711em in the fonts Home Assistant ships, and
     (1.37 - 0.711) / 2 is 0.3295. A font with different metrics gets a pill sized to its own
     caps, which is more correct rather than less. */
  @supports (text-box-trim: trim-both) and (text-box-edge: cap alphabetic) {
    .allday-badge {
      text-box-trim: trim-both;
      text-box-edge: cap alphabetic;
      padding-block: 0.3295em;
    }
  }

  /* Wash with no boundary. The quietest treatment that is still a badge, for a dashboard
     where the ring reads as one line too many. It gives up the ring's separation, so on a
     row tinted in the same accent it is the first mode to lose its edge -- which is the
     trade the user makes by choosing it. */
  .allday-pill-subtle {
    color: var(--badge-ink);
    background-color: var(--badge-wash);
    box-shadow: none;
  }

  /* Boundary with no wash: tinted's ring and tinted's label, over the ground as it is.
   *
   * The ring is the color exactly as configured, as the vertical bar beside every event is: a
   * boundary nobody reads. The label is read, so it takes the ink the other styles mix for it.
   * Until 8.0 the label was raw too, so that the pill was one color, and that measured badly: as
   * small text on Home Assistant's default cards the default blue reads 3.26:1, orange 2.16 and
   * yellow 1.22 on light, and deep purple 2.44 on dark, where 4.5 is the least. Mixed, the same
   * four read 8.66, 7.69, 5.3 and 6.45. The price is that a name is no longer in exactly the
   * calendar's color, which shows most with orange and yellow on a light card.
   *
   * The text source is unaffected: ink and solid are both the row's own color there. */
  .allday-pill-outline {
    color: var(--badge-ink);
    background-color: transparent;
    box-shadow: inset 0 0 0 1px var(--badge-solid);
    --badge-ground: var(--calendar-card-background-color, var(--card-background-color));
  }

  /* The loud one, for people who want the calendar color to read as a solid chip.

     Text is the theme's BACKGROUND rather than a derivation of the accent, because on a
     saturated ground the only reliably legible ink is the page's own extreme -- near-white
     on a light theme, near-black on a dark one. That inverts with the theme for free, and is
     the same choice Google Calendar exposes as Modern/Classic.

     In sRGB this is a heuristic rather than a guarantee: it assumes a light theme's accents
     are mid-dark and a dark theme's are bright, which holds for the usual palette and fails
     for a pale yellow on a light theme. The relative-color block below replaces the heuristic with an
     actual per-accent decision, so this rule is the floor rather than the intent.

     The PAGE's background rather than the card's, because the ink has to be opaque and the
     card's need not be: on background_color: transparent, or a theme's see-through card, the
     card's color drew the title in nothing, and an icon in the pill with it, since its circle
     is the ink. The page's color is on the same side of the theme as the card's, as the text
     drawn on both says, and the icon's under-copy already trusts it to be opaque. A plain var()
     chain, so nothing here can reach the color-function faults the tiers below are gated on
     (#731, #742). */
  .allday-pill-filled {
    color: var(
      --primary-background-color,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    --badge-ground: color-mix(
      in srgb,
      var(--badge-solid) 85%,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    background-color: var(--badge-ground);
    box-shadow: none;
  }

  /* Without color-mix() the pill is filled with the solid color itself, as the relative-color
     tier below fills it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .allday-pill-filled {
      --badge-ground: var(--badge-solid);
      background-color: var(--badge-ground);
    }
  }

  /* ===== Progressive enhancement: keep the accent's chroma =====
   *
   * Everything above mixes in sRGB, and mixing a saturated color toward white or black
   * necessarily desaturates it. On a dark theme --badge-ink is 30% accent into a near-white
   * text color, so a vivid pink arrives as blush rose -- legible, but visibly a different
   * color from the accent it is meant to name, which is what the maintainer reported seeing.
   *
   * Oklab interpolation keeps chroma across the mix instead of cutting through the middle of
   * the sRGB cube, so the same 30/70 split arrives recognizably as this calendar's color.
   *
   * 🚨 Oklab, not OKLCH (#742). Every mix here goes toward the theme's text or card color,
   * which is usually a gray, and a gray has no hue. OKLCH interpolates the hue angle anyway:
   * Chrome 131 and earlier take the gray's arbitrary angle (near 24 degrees) as real, so the
   * Now green came out beige and the relative-color tier, which reads its hue from this mix,
   * gold. Where the text or card is tinted, even Chrome 151 and Safari blend that tint's hue
   * in at the gray's full weight: a yellow wash on a blue-gray card turned teal, an orange
   * ink on a blue-gray text color magenta. Oklab has no hue to interpolate, so a low-chroma
   * color barely moves the accent's. Against a true gray the two spaces give the same color
   * (measured within 1/255 on Chrome 151 and WebKit), so default themes see no change.
   * Because color-mix resolves at paint time this still works when the accent is a theme
   * token JavaScript could never read, and the accent weight is raised now that the mix no
   * longer costs saturation.
   *
   * 🚨 This block used light-dark() to pick a lightness per theme, and that was wrong.
   * light-dark() resolves against the used value of color-scheme, and Home Assistant
   * declares none -- measured on a live dashboard it computes to normal on the badge, on the
   * shadow host and on the document element alike -- so the browser falls back to
   * prefers-color-scheme and the badge tracked the OPERATING SYSTEM. A dark HA theme under a
   * light OS, which is an ordinary way to run Home Assistant, got the light theme's ink: on
   * a card at rgb(56,23,39) the accent #e67c73 rendered as oklch(0.42 ...), a maroon barely
   * separable from the row. Three of the five modes were affected; neutral and filled were
   * immune only because neither reads --badge-ink.
   *
   * Nothing caught it because the screenshot harness passes colorScheme: dark to Playwright,
   * so every published image resolved the branch the OS was never going to pick.
   *
   * Mixing into --primary-text-color and into the card background fixes it at the root
   * rather than correcting for it: those are the THEME's own colors, so they already invert
   * when the theme does, whatever the OS is doing. The wash can no longer collide with the
   * card either, since it is defined relative to the card instead of at an absolute
   * lightness -- which retires the 0.26-to-0.38 tuning that collision previously forced.
   *
   * Gated on Oklab interpolation alone, which is Chrome 111+ / Firefox 113+ / Safari 16.2+,
   * essentially the color-mix floor the rest of this stylesheet already assumes. The filled
   * rule below still needs relative color syntax and keeps its own, higher gate. */
  @supports (color: color-mix(in oklab, red, blue)) {
    .allday-badge,
    .allday-title-pill {
      --badge-ink: color-mix(
        in oklab,
        var(--calendar-card-event-accent) 45%,
        var(--primary-text-color)
      );
      --badge-wash: color-mix(
        in oklab,
        var(--calendar-card-event-accent) 14%,
        var(--calendar-card-background-color, var(--card-background-color))
      );
    }
  }

  /* Second tier: put the chroma back that the mix above had to spend on lightness.
   *
   * color-mix couples the two axes -- 45% of the way to a near-white text color is also 45%
   * of the accent's chroma -- which is the very desaturation the sRGB rule was criticized
   * for, merely less of it. Measured on #e67c73 the mix lands at c 0.060 against the 0.12
   * the light-dark() version aimed at, so on its own it is a fix for the theme fault that
   * reintroduces the pastel one.
   *
   * Relative color syntax accepts any color as its origin, including a color-mix(), so the
   * two compose: take the LIGHTNESS from the mix, which is theme-correct because it was
   * mixed into a theme color, and multiply the chroma back up to roughly the accent's own.
   * That recovers what light-dark() was for -- lightness and chroma set independently --
   * without asking the browser a question about the operating system.
   *
   * The multipliers are not the same, and the difference is the point. The ink mixes into
   * --primary-text-color, which is near-neutral, so the mix's chroma is almost purely the
   * accent's and 2.2 lands it back at its own: measured 0.131 against the accent's 0.133.
   * The wash mixes into the CARD, which is not neutral -- a themed dark card carries real
   * chroma of its own -- so most of the mix's chroma is the card's, and a multiplier large
   * enough to restore the accent's share amplifies the card's with it. At 3 the wash came
   * out at 0.115, nearly double what a wash this quiet should carry; 1.8 puts it near 0.069,
   * which is the share the earlier tuning had settled on. Gamut mapping is the browser's
   * problem, and it is better at it than a lookup table would be.
   *
   * The chroma is scaled as Oklab's a and b rather than as OKLCH's c, which is the same scaling
   * wherever the color has a hue, as the today tile's is (above). Below a chroma of about 0.02
   * Chromium converts the mix to OKLCH with no hue at all, and scaling c then paints hue 0: the
   * wash of Home Assistant's default blue came out pink, and the ink of a muted calendar color
   * mauve. Oklab has no hue to lose.
   *
   * Only chroma is touched, never lightness, so the wash stays a small step off the card
   * rather than an absolute target -- which is why the collision the old 0.26-to-0.38 tuning
   * existed to escape cannot recur, for any theme or any hue.
   *
   * Chrome 125+ / Firefox 133+ / Safari 18+. Below that the mix above stands on its own and
   * is still an improvement on sRGB; below that again the sRGB rule is the floor.
   *
   * Safari 18 is named indirectly (#731). Safari 16.4 to 17.6 pass the first condition, as a
   * plain origin works, but read a color-mix() origin as a keyword, which on Safari 16 can
   * crash the whole page. A condition naming that origin runs the same code, so the second
   * tests content-visibility, first on in Safari 18.0; Chrome and Firefox had it before
   * relative color, so it never holds them back.
   *
   * Chrome 125 is named the same way (#742). Chrome 119 passes both conditions and then stops
   * its renderer on a relative color whose origin is or resolves to a color-mix(), and an
   * Android 7 WebView ends at 119, so every such wall panel crashed. Chrome 122 to 124 do not
   * crash but compute that color as invalid, which drops it outright instead of letting the
   * mix above stand. Chrome 125 is the first to get it right and also the first with round(),
   * so the third condition tests round(). Safari has had round() since 15.4 and Firefox since
   * 118, below their relative-color floors, so it never holds them back either. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .allday-badge,
    .allday-title-pill {
      --badge-ink: oklab(
        from color-mix(in oklab, var(--calendar-card-event-accent) 45%, var(--primary-text-color)) l
          calc(a * 2.2) calc(b * 2.2)
      );
      --badge-wash: oklab(
        from
          color-mix(
            in oklab,
            var(--calendar-card-event-accent) 14%,
            var(--calendar-card-background-color, var(--card-background-color))
          )
          l calc(a * 1.8) calc(b * 1.8)
      );
    }
  }

  /* filled gains what no mix can give it. clamp(0, calc((l - 0.55) * -1000), 1) is a step
   * function on the SOURCE's OWN lightness -- above 0.55 it floors to 0 and the ink is
   * black, below it ceils to 1 and the ink is white -- with chroma 0 so the result is a true
   * neutral. That is the per-color decision the sRGB rule can only approximate, and it is
   * the whole reason no lookup table is needed: the browser makes it, per event, for free.
   * It reads only the source, so unlike the block above it never depended on the theme and
   * was never affected by the light-dark() fault.
   *
   * Relative color is Chrome 125+ / Firefox 133+ / Safari 18+ as admitted above, and this
   * takes the same three conditions, since --badge-solid can be a user's color-mix() too. It
   * stays a separate, higher gate; below it the heuristic above is the floor. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .allday-pill-filled {
      color: oklch(from var(--badge-solid) clamp(0, calc((l - 0.55) * -1000), 1) 0 h);
      --badge-ground: var(--badge-solid);
      background-color: var(--badge-ground);
    }

    /* An icon in the pill takes the same step: black or white, whichever the circle it is cut
       out of is not. The ground the rules above reconstruct is only as good as the tokens it
       is built from, and those can be wrong about what is behind the pill: a see-through card
       over a wallpaper, a row tinted far from the card, a theme whose page color is not the
       page. Where the ground then lands near the circle's own color, the icon is gone. A
       color taken from the circle itself cannot meet it. On a light wash under a dark circle,
       or a dark wash under a light one, which are the pills almost every theme draws, black or
       white is what the ground was anyway, so the look does not change. Filled keeps its own fill, which is opaque and which its circle, set by this very
       step, already contrasts with. Below this gate the reconstructed ground stands.
       The alpha is written out because a relative color keeps its origin's: a title color of
       rgba(0, 0, 0, 0.57) made the white a 57% white, gray over the copy under it. */
    .allday-title-pill {
      --badge-cut: oklch(from var(--badge-ink) clamp(0, calc((l - 0.55) * -1000), 1) 0 h / 1);
    }

    .allday-title-pill.allday-pill-filled {
      --badge-cut: var(--badge-ground);
    }

    .pill-label-icon > .label-icon {
      color: var(--badge-cut);
    }
  }

  /* ===== The second axis: which color feeds all of the above =====
   *
   * allday_badge_style names a SHAPE and allday_badge_color names the color that shape
   * is drawn in, so four treatments cover both sources rather than one of them owning a
   * treatment of its own. Until 4.2 the accent-free look was a sixth class called neutral,
   * which meant exactly one shape could be had without an accent -- and which shape that was
   * changed under the maintainer's hands twice in one evening, because there was only ever
   * room for one.
   *
   * Two of the three sources need nothing here at all. accent is the default the base rule
   * already describes, and a CUSTOM COLOR arrives as the pill's own
   * --calendar-card-event-accent, because a color the whole card shares is just the accent
   * overridden -- so every rule above works on it untouched, chroma recovery included.
   *
   * text is the one that cannot be expressed as a color before the render, because it is
   * whatever the pill is nested in: the time color on the time row, the title color on the
   * title. The renderer publishes that as --badge-source and this block points the three
   * tokens at it.
   *
   * 🚨 --badge-source is a published token and NOT currentColor, and the difference is
   * filled. currentColor resolves against the element's own computed color -- which is
   * the thing the treatments SET. subtle, tinted and outline get away with it because each
   * sets color to the inherited value anyway, so reading it back is identity. filled
   * deliberately sets a CONTRASTING ink, so its own ground would resolve to its own ink: a
   * pill filled with the color of its letters. There is no ordering fix, because
   * currentColor always names the final computed value regardless of declaration order.
   *
   * The ink is the source EXACTLY, where the accent path mixes 45% into --primary-text-color.
   * That mix is a legibility step -- a raw accent measured 3.24:1 on the default blue and
   * 2.12:1 on pink -- and its job is to make a named color readable against the card. For
   * the color the row is ALREADY painted in, that operation is identity: it is legible here
   * by construction, since it is the text the user is reading. Running it through the mix
   * anyway would land the label 45% of the way toward the primary text and draw the pill
   * darker than the time beside it, which is the one quality this source exists for.
   *
   * The wash is 14% ALPHA rather than a mix into the card, which is the one place this does
   * not copy the accent path. Alpha composites over whatever is actually behind the pill, so
   * under event_background_opacity it deepens the tinted row evenly; a card-derived mix
   * paints a patch of near-card-background and reads as a hole punched in the tint. Nothing
   * is given up by not being a mix, because there is no accent here whose chroma a mix could
   * protect -- and an alpha veil keeps a chromatic time_color's own hue exactly, where an
   * sRGB mix toward the card would drain it. 14% is the accent wash's own Oklab weight, so
   * the two sources carry the same quantity of wash and differ only in whose color it is.
   *
   * The selector is compound rather than a bare class, and both blocks above are the reason.
   * They redefine --badge-ink and --badge-wash at (0,1,0) from inside @supports, and this
   * must beat them for any browser that has Oklab -- which is every browser this stylesheet
   * targets. (0,2,0) wins on specificity, so it does not also depend on staying below them
   * in source order. */
  .allday-badge.allday-source-text,
  .allday-title-pill.allday-source-text {
    --badge-ink: var(--badge-source);
    --badge-wash: color-mix(in srgb, var(--badge-source) 14%, transparent);
    --badge-solid: var(--badge-source);
  }

  /* Without color-mix() this wash is a neutral gray too. A wash of the text color is gray at
     about twice its strength, gray being half as far from either default card. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .allday-badge.allday-source-text,
    .allday-title-pill.allday-source-text {
      --badge-wash: rgba(128, 128, 128, 0.26);
    }
  }

  /* The text source's wash is a veil rather than a color (above), and an icon cannot be cut out
     in a veil: drawn over the circle, it lets the circle's ink through, and the icon is gone.
     So the icon takes the same veil laid over the card. A row tinted by
     event_background_opacity shows through the pill's veil but not through this one, so there
     the icon is a shade lighter than the pill around it, which costs it nothing in legibility.
     Outline and filled keep their own ground. */
  .allday-title-pill.allday-source-text:is(.allday-pill-subtle, .allday-pill-tinted) {
    --badge-ground: color-mix(
      in srgb,
      var(--badge-source) 14%,
      var(--calendar-card-background-color, var(--card-background-color))
    );
  }

  /* Without color-mix() every wash is a translucent gray, so an icon in the pill is cut out in
     the card itself; filled keeps its solid fill, which it has there too. After the text
     source's ground above, which this has to replace. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .allday-title-pill:not(.allday-pill-filled),
    .allday-title-pill.allday-source-text:is(.allday-pill-subtle, .allday-pill-tinted) {
      --badge-ground: var(--calendar-card-background-color, var(--card-background-color));
    }
  }

  /* Own-row event weather placement. The descendant selector keeps these
   * rules away from the list-view title-row badge. Resets remove the title
   * badge margins and weight; the wrapper creates a hanging indent so wrapped
   * lines start under the temperature, not under the icon.
   *
   * font-size belongs on the row, not only on the leaf chips, because
   * line-height is relative: leaving the row at the inherited event font size
   * builds a strut from 14px while the chips render at 12px, so the text's
   * baseline sits ~2px below the icon under flex-start and the row reads as
   * misaligned next to .time and .description, which both size their own row.
   * The text inherits the size from here, and only from here: the summary row's
   * rule that sizes it is scoped so it cannot apply a relative size twice. */
  .time-location .event-weather {
    display: flex;
    flex-wrap: nowrap;
    row-gap: 2px;
    align-items: var(--calendar-card-event-icon-vertical-alignment);
    font-size: var(--calendar-card-weather-event-font-size, 12px);
    line-height: 1.2;
    font-weight: normal;
    margin-top: 2px;
    margin-inline-start: 0;
    margin-inline-end: 12px;
    padding-inline-start: calc(var(--calendar-card-weather-event-icon-size, 14px) + 4px);
  }

  .time-location .event-weather ha-icon {
    margin-inline-end: 4px;
    margin-inline-start: calc(-1 * (var(--calendar-card-weather-event-icon-size, 14px) + 4px));
    color: var(--calendar-card-weather-event-color, var(--secondary-text-color));
  }

  .time-location .event-weather .event-weather-text {
    min-width: 0;
    flex: 1 1 auto;
    color: var(--calendar-card-weather-event-color, var(--secondary-text-color));
    overflow-wrap: break-word;
  }

  /* Weather condition text wraps by default and clamps only when
   * weather.event.max_lines is set. Hyphenation is disabled for generated
   * condition words because normal wrapping is clearer than automatic splits.
   * overflow-wrap lives on the wrapper so all weather chips share emergency
   * break behavior; setting it only here leaves combined chip runs able to
   * overflow. overflow-wrap: normal was tried and does not prevent the
   * separator issue.
   *
   * Clamped, it is a box that cuts its text, and keeps the room event text keeps at its inline
   * edges, through the emitted --calendar-card-weather-condition-inline-room. Inline it cuts
   * nothing, and takes none: padding on an inline box moved where Chromium put its glyphs. No room
   * above its first line; see "Marks above and below the line".
   *
   * At the top of its line, not on the baseline. A clamped box hides its overflow, and Chromium
   * takes the baseline of an inline box that hides its overflow from its bottom edge, so the
   * words sat 3.4px above the temperature beside them, and on a line of their own the row grew by
   * as much. The chips share one font, so the top of the line is where every chip's text starts;
   * inline, the words lay out exactly as on the baseline. */
  .time-location .event-weather .weather-condition {
    display: var(--calendar-card-weather-event-condition-display);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-weather-event-max-lines);
    overflow: hidden;
    hyphens: manual;
    vertical-align: top;
    padding-inline: var(--calendar-card-weather-condition-inline-room, 0px);
    margin-inline: calc(-1 * var(--calendar-card-weather-condition-inline-room, 0px));
  }

  /* Weather chip separators. The row is adjacent inline text, so generated
   * content supplies both spacing and break points. WORD JOINER prevents a
   * legal break before the middot; ZERO WIDTH SPACE creates the intended
   * break after it. Emergency breaks can still split a very narrow chip, but
   * that is preferable to placing the dot at the start of the following line.
   * Keep the margins on the pseudo-element: chip margins would indent only
   * continuation lines, and real spaces would create the wrong break before
   * the dot. Scoped to the row placement so the list-view badge remains
   * unchanged. */
  .time-location .event-weather .event-weather-text > span:not(:first-child)::before {
    content: '\\2060·\\200B';
    margin-inline-start: 4px;
    margin-inline-end: 4px;
  }

  /* Right-to-left, each separator is isolated, so it stays one box with a margin either side.
     Left in the line, its zero-width space took the direction of the run after it, which in a
     right-to-left card is often a left-to-right one ("UV3"), so the browser split the box in
     two: the dot kept its start margin, and its end margin went with the space to the far side
     of that run. The dot before the temperature then touched the chip beside it, 4px short of
     the gap every other separator has. Isolated, the separator is a neutral between its chips,
     which a right-to-left line orders exactly as it did before. Line breaking ignores
     isolation, so the dot still cannot start a line. Left-to-right is left as it was. */
  .time-location .event-weather:dir(rtl) .event-weather-text > span:not(:first-child)::before {
    unicode-bidi: isolate;
  }

  /* And each chip is isolated too, right-to-left, so the line orders the chips rather than
     their letters. Left in the line, adjacent left-to-right chips joined one run with the
     separator between them, which a right-to-left line draws as one piece: "12°", "UV3" and
     "Partly cloudy" read 12° · Partly cloudy · UV3, and a wrapped row stranded a dot between
     the wrong two chips. Each chip's separator is its own ::before, inside the isolate, which
     lays it out at the chip's start, between it and the chip before. Line breaking ignores
     isolation, so a condition still wraps inside its chip. The badge beside a list title has
     the same chips without the dots and read UV3 before 12°, so it is isolated as well.
     Left-to-right is left as it was. */
  .event-weather:dir(rtl) .event-weather-text > span {
    unicode-bidi: isolate;
  }

  /* Undo title-row badge styling that is declared directly on the UV chip:
   * its 2px margin would double one separator gap, and its 500 weight would
   * survive the container reset. */
  .time-location .event-weather .weather-uv-index {
    margin-inline-start: 0;
    font-weight: normal;
  }

  .description span {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-description-max-lines);
    overflow: hidden;
  }

  /* Per-field line clamping. Each clamp lands on the element that directly
     contains the text, because -webkit-line-clamp only takes effect on a
     display: -webkit-box element. Unlimited is expressed as the string 'none',
     emitted by generateCustomPropertiesObject when the option is 0.
     The .event-title clamp is declared with the rest of its styling above,
     because that one has to co-exist with the hanging-indent reset. */

  /* Target the text span inside .time-actual only -- the .time row also holds a
     countdown and/or a progress bar as siblings, and clamping the .time or the
     .time-actual wrapper itself would clamp those away too.

     The child combinator plus the two :not()s make this the *trailing* placement's rule
     and nothing else. In the countdown's text placement the only direct-child span is the
     wrapper, which is excluded, and the pieces inside it are matched by their own rule up
     beside .time-actual. The two selectors are disjoint by construction rather than by
     specificity, so neither can start winning over the other because a rule moved.

     :not(.allday-badge) is the second exclusion and it is load-bearing rather than tidy.
     The badge is deliberately a direct child of .time-actual -- being inside .time-text
     would clamp it -- but that placement is exactly the shape this selector describes, so
     it swept the badge up too. At four classes it also outranks the badge's own one-class
     rule, so it won silently: the pill computed display: -webkit-box, which cannot show a
     text-overflow ellipsis, and -webkit-line-clamp: none meant no clamp ellipsis either.
     A pill too wide for its column was therefore cut off flat, mid-word, with no mark that
     anything had been dropped. Excluding it here is what lets the badge's own
     inline-block + nowrap + ellipsis apply.

     :not(.now-time) is the third, for a running event's row: the "Now" label, its own
     clock and the time, wrapped so they flow as one sentence. As a -webkit-box that wrapper
     is a legacy flex container, which in Safari stacks those three children one above the
     other, and an earlier shape of the label lost its dot here in Chromium with every gate
     green. So time_max_lines does not clip the row of an event under way. */
  .time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-time-max-lines);
    overflow: hidden;
  }

  .location span {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--calendar-card-location-max-lines);
    overflow: hidden;
  }

  /* The three clamps keep room above their first line and at their inline edges and, with no
     limit, cut only the inline axis; see "Marks above and below the line". Each is a flex item
     of its row, so it keeps the min-width: 0 a hidden overflow gave it, and a long word still
     breaks rather than widening the row. */
  .time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time),
  .location span,
  .description span {
    padding-top: 0.375em;
    margin-top: -0.375em;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time) {
      overflow-x: clip;
      overflow-y: var(--calendar-card-time-overflow);
      min-width: 0;
    }

    .location span {
      overflow-x: clip;
      overflow-y: var(--calendar-card-location-overflow);
      min-width: 0;
    }

    .description span {
      overflow-x: clip;
      overflow-y: var(--calendar-card-description-overflow);
      min-width: 0;
    }
  }

  /* ===== PROGRESS BAR STYLES ===== */

  /* Width falls back here rather than defaulting in DEFAULT_CONFIG, because the two
     placements want different answers and a shipped default can only give one. 60px is
     what the inline bar has always been. See leaves.ts progressPlacement.

     margin-inline-start: auto for the same reason as .time-countdown -- it is the
     other element that can end up alone on the time row's second line. */
  .progress-bar {
    width: var(--calendar-card-progress-bar-width, 60px);
    height: var(--calendar-card-progress-bar-height);
    background-color: color-mix(in srgb, var(--calendar-card-progress-bar-color) 20%, transparent);
    border-radius: 999px;
    overflow: hidden;
    margin-inline-start: auto;
    margin-inline-end: 12px;
  }

  /* The own-row placement. Must stay directly after .progress-bar: both selectors are one
     class, so source order is what lets the modifier win. Unscoped on purpose -- this is
     a placement, not a view. Flush left aligns it with the title above rather than the
     time below. THE ROW WIDTH is the 80%, a percentage because the row is as wide as the
     column; ruled by the maintainer after seeing 75% live.

     It carries the time font size because the inline bar inherits it from .time, and the
     shipped height, 0.75em, has to mean three quarters of the time text in both
     placements. The default used to multiply time_font_size itself, which no keyword or
     percentage survives: the bar drew 0px tall for large or 150%. */
  .progress-bar-row {
    width: var(--calendar-card-progress-bar-width, 80%);
    margin-inline-start: 0;
    margin-top: 2px;
    font-size: var(--calendar-card-font-size-time);
  }

  /* Rounded at its inline start only, the end that meets the track's own rounded end, and
     square where it stops partway along. As a left radius, a right-to-left bar, which fills
     from the right, rounded the end that stops partway instead. */
  .progress-bar-filled {
    height: 100%;
    background-color: var(--calendar-card-progress-bar-color);
    border-start-start-radius: 999px;
    border-end-start-radius: 999px;
  }

  /* Without color-mix() (Safari before 16.2) the track above is invalid and the bar is only its
     filled part. The color cannot be made translucent there, so the track is a neutral gray at
     the mix's strength. After .progress-bar-row, which must stay directly after the bar. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .progress-bar {
      background-color: rgba(128, 128, 128, 0.2);
    }
  }

  /* ===== ICON STYLES ===== */

  /* The 4px gap sits at the icon's inline end, between it and the text it leads: the right in
     a left-to-right card, the left in a right-to-left one. As a right margin it was the
     leading edge in right-to-left, so every clock, pin and info icon started 4px in from its
     row and touched its text. The labels and the weather badge hold their gaps the same way;
     the UV index after a temperature is the one exception, and says why. */
  ha-icon {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    position: relative;
    vertical-align: top;
    top: 0;
    margin-inline-end: 4px;
  }

  .time ha-icon {
    --mdc-icon-size: var(--calendar-card-icon-size-time, 14px);
  }

  .location ha-icon {
    --mdc-icon-size: var(--calendar-card-icon-size-location, 14px);
  }

  .description ha-icon {
    --mdc-icon-size: var(--calendar-card-icon-size-description, 14px);
  }

  /* ===== STATUS MESSAGES ===== */

  .loading,
  .error {
    text-align: center;
    padding: 16px;
  }

  .error {
    color: var(--error-color);
  }

  /* Setup guidance on a card holding no calendar and no list yet: no error, so not in the error
     color, and centered as the other status messages are. In the primary text color, as the
     loading message is: it is all the card says, and a theme's secondary text can fall below
     4.5:1 on a translucent card. A paragraph, so its own margins go. */
  .setup {
    margin: 0;
    padding: 16px;
    text-align: center;
    color: var(--primary-text-color);
  }

  /* Said in place of the days while the filter hides every calendar, and in the Day Panel of a day
     whose events it hides, as the sidebar says it of its lists: the words, and under them a button
     in the toolbar's pill. */
  .calendars-hidden {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 24px 12px;
    color: var(--secondary-text-color);
    text-align: center;
  }

  .calendars-hidden p {
    margin: 0;
  }

  .calendars-hidden-show {
    width: auto;
    padding-inline: 12px;
  }

  /* Names the calendars that could not be loaded, below everything else, so the events
     that did load keep their place and a failure never reads as an empty calendar. A row for
     each, its Retry 24px tall after its name, and the row as tall whether it has one or not.
     The 8px start margin matches the title's in list view, where the card itself pads
     only 8px; column and grid views pad 16px themselves. */
  .fetch-error {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 24px;
    margin: 8px 0 0;
    margin-inline-start: 8px;
    color: var(--error-color);
    font-size: 12px;
    line-height: 16px;
  }

  .calendar-card-pro.column-view .fetch-error,
  .calendar-card-pro.grid-view .fetch-error {
    margin-inline-start: 0;
  }

  .fetch-error-icon {
    flex: none;
    --mdc-icon-size: 1.25em;
  }

  /* An entity id has no break opportunity of its own, and the one shown for a calendar
     Home Assistant does not know is usually long. Without these the line runs past the
     card edge on a phone or in a narrow section and is clipped mid-name. */
  .fetch-error-text {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .fetch-error-retry {
    flex: none;
    width: auto;
    height: 24px;
    margin-inline-start: 4px;
    padding-inline: 10px;
    border-radius: 12px;
    font-size: 12px;
  }

  .fetch-error-retry.unavailable {
    opacity: 0.38;
    cursor: default;
  }

  /* The line naming the calendars a first load still waits for (renderWaitingNotice), in the
     notice's place. It is in the card from the load's first draw, hidden and no part of the
     layout, and its animation, delayed by the 2 seconds a load may take unremarked, is the
     card's cue to reveal it: no script timer, so a load that answers in time does nothing more
     than it did. The animation changes nothing it can see, which reduced motion has no reason to
     stop. Revealed, it reads as the notice does, quieter: the secondary color and no icon. */
  .calendar-waiting {
    height: 0;
    overflow: hidden;
    visibility: hidden;
    animation: calendar-card-waiting 1ms 2s;
  }

  @keyframes calendar-card-waiting {
    to {
      visibility: hidden;
    }
  }

  .calendar-waiting.shown {
    height: auto;
    overflow: visible;
    visibility: visible;
    animation: none;
    margin: 8px 0 0;
    margin-inline-start: 8px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 16px;
  }

  .calendar-card-pro.column-view .calendar-waiting.shown,
  .calendar-card-pro.grid-view .calendar-waiting.shown,
  .calendar-card-pro.month-view .calendar-waiting.shown {
    margin-inline-start: 0;
  }

  .calendar-waiting-text {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* ===== TAPPABLE EVENTS =====
   * With event_tap_action set to details, each event is a button that opens Home
   * Assistant's event-detail dialog. The event's own background is an inline style, so the
   * hover wash is an inset shadow drawn over it rather than a second background. Hover
   * only where there is a real pointer: on touch, a hover state sticks after the tap.
   * The pressed wash is not gated, and is stronger so it reads over the hover one: on touch
   * it is the only feedback a tap on an event gets, the card's ripple being muted over
   * events (below).
   *
   * An event washes in its own calendar's color, tinted or not (OWN-COLOR WASHES), so the
   * event under the pointer says whose it is. It rests on a transparent inset shadow of the same
   * shape, so the wash fades in and out (HOVER MOTION) rather than snapping. */
  .event-interactive {
    cursor: pointer;
    box-shadow: inset 0 0 0 100vmax transparent;
  }

  @media (hover: hover) {
    .event-interactive:hover {
      box-shadow: inset 0 0 0 100vmax ${EVENT_WASH_HOVER};
    }
  }

  .event-interactive:active {
    box-shadow: inset 0 0 0 100vmax ${EVENT_WASH_PRESSED};
  }

  /* Without color-mix() (Safari before 16.2) every wash above is invalid, and an event under the
     pointer or pressed would answer with nothing at all. The accent cannot be made translucent
     there, so an event washes in a neutral gray at the same strengths, as a day does (DAYS THAT
     ADD AN EVENT). */
  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .event-interactive:hover {
        box-shadow: inset 0 0 0 100vmax rgba(128, 128, 128, 0.08);
      }
    }

    .event-interactive:active {
      box-shadow: inset 0 0 0 100vmax rgba(128, 128, 128, 0.16);
    }
  }

  .event-interactive:focus {
    outline: none;
  }

  .event-interactive:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* A column event's ring, drawn on a pseudo-element after the accent bar rather than as the
     event's own outline. An element's outline paints under its positioned children, and an
     untinted bar is a positioned child flush on the edge the ring runs along, so the bar
     covered that side of the ring in the calendar's color. List view already draws its ring
     this way, on .event-button::after. A grid bar sits 3px inside the ring's sides, and at
     an edge where the event is cut off it stops short of the ring while the block has
     focus (see .grid-event.clipped-top), so grid keeps the outline. Grid's pseudo-elements
     are the continuation marks, both of them on a block cut off at both ends, which leaves
     none for a ring. The event is the pseudo-element's containing block (see td.event
     above). Here rather than with Columns' own rules (styles/column.ts), since the search ring
     below draws on the same pseudo-element and has to win over it. */
  .column-events > .event-interactive:focus-visible {
    outline: none;
  }

  .column-events > .event-interactive:focus-visible::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
    pointer-events: none;
  }

  /* The event a search result paged the card to, rung in the theme's primary color for a moment
     and faded out over its end; without the fade under reduced motion. Drawn as the focus rings
     are: after the accent bar in list and column, an outline on a grid block. A class the
     template binds, so no element comes or goes for it. */
  td.event.search-ring::after,
  .column-events > .event.search-ring::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }

  td.event.search-ring::after,
  .column-events > .event.search-ring::after,
  .grid-event.search-ring,
  .grid-banner.search-ring {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
    animation: ccp-search-ring 2s ease-out forwards;
  }

  /* In column and grid the ring takes the place of the focus ring, which list view draws on the
     button underneath, so a ringed event with keyboard focus fades into its focus ring instead
     of away. */
  .column-events > .event.search-ring:focus-visible::after,
  .grid-event.search-ring:focus-visible,
  .grid-banner.search-ring:focus-visible {
    animation-name: ccp-search-ring-to-focus;
  }

  @keyframes ccp-search-ring {
    75% {
      outline-color: var(--primary-color);
    }
    100% {
      outline-color: transparent;
    }
  }

  @keyframes ccp-search-ring-to-focus {
    75% {
      outline-color: var(--primary-color);
    }
    100% {
      outline-color: var(--calendar-card-focus-ring-color);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    td.event.search-ring::after,
    .column-events > .event.search-ring::after,
    .column-events > .event.search-ring:focus-visible::after,
    .grid-event.search-ring,
    .grid-event.search-ring:focus-visible,
    .grid-banner.search-ring,
    .grid-banner.search-ring:focus-visible {
      animation: none;
    }
  }

  /* A tap on an event is the event's, so the card's ripple must not flash as though the card
   * had been tapped. The ripple listens on ha-card and sees every press inside it, and the
   * recognizer needs those presses to reach ha-card too, so the ripple is muted rather than
   * kept from seeing them: while the pointer is over an event, a press is on one, or one has
   * keyboard focus (assistive technology clicks the focused event, and the ripple answers a
   * click with no press before it), its hover and press opacities are zero and the event's
   * own wash answers instead. A hold on an event runs the card's hold action without the
   * ripple; the hold indicator is the feedback for it. Where :has is not supported the rule
   * is dropped and the ripple flashes as it did before. */
  ha-card:has(.event-interactive:hover, .event-interactive:active, .event-interactive:focus-visible)
    > ha-ripple {
    --ha-ripple-hover-opacity: 0;
    --ha-ripple-pressed-opacity: 0;
  }

  /* Hover and :active alone cannot hold the ripple still to the end of a press. The ripple
     finishes a press for a while after it is let go, and an event's popover opens at that
     moment, over the event: :hover and :active leave it, and the ripple's press flashed across
     the whole card as the popover appeared. So the card marks a press that began on an event or
     a day, and keeps the ripple's press still until the next press begins anywhere else. */
  ha-card[data-own-press] > ha-ripple {
    --ha-ripple-pressed-opacity: 0;
  }

  /* List view draws an event in a table cell, and a cell may not be a button, so the button
   * is a block inside the cell, around the event's content. Layout stays the cell's: the
   * button takes no padding and no size of its own. But the cell can be taller than its
   * content (a day's date column spans every row and can outgrow a short event, which is
   * then centered in a stretched cell), and every part of the colored block has to answer
   * to a tap, wash on hover and show the focus ring. So the button's two pseudo-elements
   * span the whole cell instead, accent bar included: the cell is their containing block.
   * The bar itself ignores the pointer (.event-accent-bar), so a tap on it lands here too.
   *
   * ::before is the hit area and the hover wash. It sits at z-index -1, which the cell's
   * own stacking context keeps above the cell's background and below its text, as the
   * inset shadow drawn on the column and grid roots is. A tap on the cell's empty part hits
   * it, and a pointer event on a pseudo-element is its button's, so the recognizer finds
   * the event in the path either way. ::after is the focus ring, above the text like an
   * outline and transparent to the pointer. The button's own wash and ring are switched off
   * so neither is drawn twice. */
  .event-tappable {
    position: relative;
    isolation: isolate;
  }

  .event-button,
  .event-button::before,
  .event-button::after {
    border-radius: inherit;
  }

  .event-button::before,
  .event-button::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .event-button::before {
    z-index: -1;
  }

  .event-button::after {
    pointer-events: none;
  }

  @media (hover: hover) {
    .event-button.event-interactive:hover {
      box-shadow: none;
    }

    .event-button:hover::before {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .event-button.event-interactive:active {
    box-shadow: none;
  }

  .event-button:active::before {
    background-color: ${EVENT_WASH_PRESSED};
  }

  /* Without color-mix() these washes are invalid too, and take the same gray as the shadow's. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .event-button:hover::before {
        background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }
    }

    .event-button:active::before {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  .event-button.event-interactive:focus-visible {
    outline: none;
  }

  .event-button:focus-visible::after {
    outline: ${EVENT_FOCUS_RING};
    outline-offset: -2px;
  }

  /* ===== AN UNTINTED EVENT'S WASHES (backlog items 864 and 870) =====
     Where List's and Columns' events are untinted, on every card, with lanes or without, an
     event's hover and press washes and its rings start before its edge by the wash's reach, so its
     accent bar, flush on that edge, stands inside them, and every corner they draw is round: the
     end corners in the event radius, the start corners in it up to the reach. A to-do's row on a
     day starts its wash there too (todos.js), so a day's washes line up. A tinted card keeps the
     rules above: its tint already holds its bar, 4px in (events-tinted, which the card sets while
     its layout's events are tinted).

     The reach is 8px; a card whose lists put to-dos on its days sets more where its rings are
     larger, and starts its lanes later to keep the wash 4px from a lane's line (todos.js). In a
     lane on any other card the reach is what keeps the wash 4px from that line, nothing moving:
     the padding keeps an event max((gap - rule) / 2, 8px - (rule - 1px) / 2) from it, counting
     the line as 1px. Columns' lines between days with lanes count as 1px, and where the card cannot
     read the gutter or a line, a percentage or a variable, it writes the room as none (column.ts),
     so the washes reach no further than the event's edge (backlog item 879).

     The rules both views share stand here; how far the washes reach in one view, and its own, are
     pieces of that view's file, each where it stands in the cascade (cardStyles). */
`;

/** The corners of an untinted event's washes and rings, in List and Columns. */
const washCornerStyles = css`
  /* Only what paints is rounded; what takes a press keeps the event's own corners, so a press in
     a corner between two touching events still finds the event, and the event keeps its own
     corners, which a joined day's bars are drawn by. */
  .calendar-card-pro:not(.events-tinted)
    .day-table
    td.event:not(.todo-cell)
    > .event-button::before,
  .calendar-card-pro:not(.events-tinted) .day-table td.event:not(.todo-cell) > .event-button::after,
  .calendar-card-pro:not(.events-tinted) .day-table td.event.search-ring:not(.todo-cell)::after,
  .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after,
  .calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive::before,
  .calendar-card-pro.day-line:not(.events-tinted)
    .column-events
    > .event-interactive
    > .event-content::before,
  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:focus-visible::after,
  .calendar-card-pro:not(.events-tinted) .column-events > .event.search-ring::after {
    --calendar-card-wash-start-radius: min(
      var(--calendar-card-event-border-radius, 5px),
      var(--calendar-card-wash-reach, 8px)
    );
    border-start-start-radius: var(--calendar-card-wash-start-radius);
    border-end-start-radius: var(--calendar-card-wash-start-radius);
    border-start-end-radius: var(--calendar-card-event-border-radius);
    border-end-end-radius: var(--calendar-card-event-border-radius);
  }
`;

/** How far those rings reach, in List and Columns. */
const washRingStyles = css`
  /* The rings take no press, and reach out with the wash. */
  .calendar-card-pro:not(.events-tinted) .day-table td.event:not(.todo-cell) > .event-button::after,
  .calendar-card-pro:not(.events-tinted) .day-table td.event.search-ring:not(.todo-cell)::after,
  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:focus-visible::after,
  .calendar-card-pro:not(.events-tinted) .column-events > .event.search-ring::after {
    inset-inline-start: calc(-1 * var(--calendar-card-wash-reach, 8px));
  }
`;

/** The corner's loading indicator. */
const loadingStyles = css`
  /* ===== CORNER LOADING INDICATOR ===== */

  /* Midway between the card's rounded corner and the header toolbar's last control, which
     sits in that corner: beside a title the ring keeps about 5.5px to each at the default
     12px radius. Until 12px the corner's curve does not reach the ring, so its place is
     fixed; beyond that the curve comes inward, and the ring moves in with it at 0.15 of
     every extra pixel, keeping the two gaps about equal, some 3px each at 24px. The ring's
     center is this offset plus 8px from the padding edge. The earlier half-the-radius rule
     drifted outward as the radius grew: it touched the last control at the default radius
     and overlapped it at larger ones. The corner is the top one at the inline end, the left
     in a right-to-left card, where the toolbar puts its last control and the title is not:
     as a right offset the ring sat beside a right-to-left card's first control instead. */
  .loading-indicator {
    position: absolute;
    top: calc(3.5px + max(0px, (var(--ha-card-border-radius, 12px) - 12px) * 0.15));
    inset-inline-end: calc(3.5px + max(0px, (var(--ha-card-border-radius, 12px) - 12px) * 0.15));
    width: 16px;
    height: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    z-index: 5;
    pointer-events: none;
  }

  .loading-indicator .spinner {
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border: 2px solid color-mix(in srgb, var(--primary-text-color) 25%, transparent);
    border-top-color: var(--primary-text-color);
    border-radius: 50%;
    animation: ccp-spin 0.8s linear infinite;
  }

  /* Without color-mix() (Safari before 16.2) the shorthand above is invalid, and with it the
     border's width and style, so the spinner drew nothing, its turning quarter included. The
     ring is a neutral gray instead, at about twice the text's 25%, gray being half as far from
     either default card; the shorthand resets the quarter, so it is set again after it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .loading-indicator .spinner {
      border: 2px solid rgba(128, 128, 128, 0.45);
      border-top-color: var(--primary-text-color);
    }
  }

  /* Where the spinner gives way to the check or alert a refresh someone asked for ends in,
     on a card with no refresh button to show it. */
  .loading-indicator-icon {
    width: 16px;
    height: 16px;
  }

  /* A load the card started itself shows the spinner only once it has lasted as long as the
     dimmed days wait (.page-pending), as the refresh button turns for one: a load that ends
     within a few frames, as most do, painted it for those frames alone, a flash with nothing to
     say. A refresh someone asked for shows it at once. */
  .loading-indicator.unasked {
    animation: ccp-appear 0s linear 150ms both;
  }

  @keyframes ccp-appear {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes ccp-spin {
    to {
      transform: rotate(360deg);
    }
  }
`;

/**
 * The card's stylesheet, a piece at a time. The order is the cascade: between rules of the same
 * specificity a later piece wins, whichever file it is in. List's day table comes before what a day
 * draws in every view, which refines it; each view's main piece comes after all that is shared,
 * which it refines; and a view's rule standing among shared ones is a piece of its own there.
 */
const PIECES: ReadonlyArray<CSSResult> = [
  hostStyles,
  monthOverlayStyles,
  frameStyles,
  modeMenuStyles,
  listStyles,
  contentStyles,
  laneReachStyles,
  columnReachStyles,
  washCornerStyles,
  listWashStyles,
  columnWashStyles,
  washRingStyles,
  columnEdgeStyles,
  listDateWashStyles,
  dayPressStyles,
  gridDraftStyles,
  dayButtonStyles,
  loadingStyles,
  listColumnsStyles,
  columnStyles,
  laneStyles,
  gridStyles,
  gridSlideStyles,
  monthStyles,
  weekRowStyles,
  summaryStyles,
  weekendDateStyles,
  nowNextStyles,
  openedDayStyles,
  pinnedGroundStyles,
];

/** The card's one stylesheet, its pieces joined with nothing between them. */
export const cardStyles = unsafeCSS(PIECES.map((piece) => piece.cssText).join(''));
