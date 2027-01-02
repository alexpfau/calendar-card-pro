/** Styles module for Calendar Card Pro. */

import { css } from 'lit';

import { ACCENT_TEXT_OPTIONS } from './accent-text';
import * as Leaves from './leaves';
import { MENU_CHECK_INK, MENU_CHECK_TINT, MENU_EDGE, MENU_RADIUS, MENU_SHADOW } from './menu-look';
import { selectedDayFill, selectedDayInk, todayTileFill, todayTileInk } from './month-marks';
import * as Config from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
// Imported by name rather than reached through ViewConfig so that the one declaration
// interpolating them stays inside prettier's 100-column limit. The qualified form is
// four characters too long, and prettier answers that by breaking the declaration
// across two lines -- which changes the emitted text from `4px 8px` to `4px\n  8px`
// and fails the stylesheet assertion that pins it. Do not "tidy" these back.
import { GRID_AXIS_PADDING_END_PX, GRID_AXIS_PADDING_START_PX } from '../config/view';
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

/**
 * The inset a tint writes for its events' bars (generateCustomPropertiesObject), only while
 * `event_background_opacity` is above 0, which the card reads to say its events are tinted
 * (`events-tinted`, renderMainCardStructure).
 */
export const TINTED_BAR_INSET = '--calendar-card-event-accent-bar-inset';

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
    '--calendar-card-date-column-vertical-alignment': config.date_vertical_alignment,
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
 * The hour and slot rule pattern, as two background layers.
 *
 * Painted in two places that have to agree to the pixel: `.grid-rules`, behind every
 * block, and `.grid-event-backdrop-rules`, which repaints them under a stacked block that
 * hides what is beneath it. One fragment rather than two copies, so the copy cannot drift off the
 * grid. Every stop is a percentage of the gradient box, which both painters size to the
 * band's height; the properties it reads are written once, on `.grid-container`.
 */
const GRID_RULE_GRADIENTS = css`
  repeating-linear-gradient(
    to bottom,
    var(--calendar-card-grid-slot-color) var(--calendar-card-grid-slot-offset)
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-rule-width)),
    transparent
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-rule-width))
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-slot-pct))
  ),
  repeating-linear-gradient(
    to bottom,
    var(--calendar-card-grid-rule-color) var(--calendar-card-grid-hour-offset)
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-rule-width)),
    transparent
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-rule-width))
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-hour-pct))
  )
`;

/**
 * The card's wash under a real pointer and while pressed, described at OWN-COLOR WASHES below: one
 * step of the color of what is pointed at, mixed toward the text color, over nothing. What an event
 * draws in its calendar's color, a to-do's row, line and pill in its list's, and every control that
 * rests on nothing of its own in the card's accent: a day that adds, a "+N more", the month's button,
 * a menu's row (`todo-styles.ts`, `todos/styles.ts`), so neighbors answer alike (backlog items 558
 * and 732). Each reads the wash the element it paints sets, or inherits from the card. Beside them
 * the event's keyboard focus ring. Each is a value alone, interpolated where a rule writes it.
 */
export const EVENT_WASH_HOVER = css`var(--calendar-card-wash-hover)`;
export const EVENT_WASH_PRESSED = css`var(--calendar-card-wash-pressed)`;

/**
 * The wash a press lays under everything a day or an hour holds, a to-do's ring among them:
 * described at OWN-COLOR WASHES below.
 */
export const WASH_GROUND = css`var(--calendar-card-wash-ground)`;

/**
 * A wash's color: the color of what is pointed at, `--calendar-card-state-color`, 72% of it mixed
 * into the text color, so a calendar or a list in a very light or a very dark color still answers
 * on any ground (backlog item 732).
 */
export const STATE_INK = css`color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))`;
export const EVENT_WASH_HOVER_WITHOUT_COLOR_MIX = css`rgba(128, 128, 128, 0.08)`;
export const EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX = css`rgba(128, 128, 128, 0.16)`;
export const EVENT_FOCUS_RING = css`2px solid var(--calendar-card-focus-ring-color)`;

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

/** Base styles for the card component. */
export const cardStyles = css`
  /* ===== CORE CONTAINER STYLES ===== */

  :host {
    display: block;
    height: 100%;
    /* The room a box keeps at the inline edges where it cuts its text, resolved in each box's
       own font; see "Marks above and below the line". */
    --calendar-card-inline-room: 1px;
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

  :host([in-overlay]) ha-card:has(.month-day-list-rows.scrolls) {
    padding-bottom: 0;
  }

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
  .day-panel-rows {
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
  .day-panel-rows {
    --calendar-card-motion-in: 15ms;
    --calendar-card-motion-out: 15ms;
    --calendar-card-motion-press: 15ms;
  }

  @media (prefers-reduced-motion: reduce) {
    ha-card,
    .day-panel-head,
    .day-panel-rows {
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
  .view-switcher-segment,
  .toolbar-month-button,
  .legend-chip,
  .custom-menu-row,
  .layout-menu-row,
  .legend-menu-row,
  .legend-menu-action,
  .legend-menu-disclose,
  .column-day-header.day-add-button::after,
  .month-day-list-header.day-add-button::before,
  .grid-day-header::before,
  .grid-more,
  .month-more,
  .month-day-list-more {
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
    .view-switcher-segment:hover,
    .toolbar-month-button:hover,
    .legend-chip:hover,
    .custom-menu-row:hover,
    .layout-menu-row:hover,
    .legend-menu-row:hover,
    .legend-menu-action:hover,
    .legend-menu-disclose:hover,
    .column-day-header.day-add-button:hover::after,
    .month-day-list-header.day-add-button:hover::before,
    .grid-day-header:hover::before,
    .grid-more:hover,
    .month-more:hover,
    .month-day-list-more:hover {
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
  .view-switcher-segment:active,
  .toolbar-month-button:active,
  .legend-chip:active,
  .custom-menu-row:active,
  .layout-menu-row:active,
  .legend-menu-row:active,
  .legend-menu-action:active,
  .legend-menu-disclose:active,
  .grid-more:active,
  .month-more:active,
  .month-day-list-more:active {
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }

  /* A day's wash is pressed by the recognizer's attribute, which a press anywhere in the day
     sets (DAYS THAT ADD AN EVENT). */
  .day-table[data-add-pressed] td.date-column::before,
  .lane-day[data-add-pressed] > .date-column::before,
  .day-column[data-add-pressed] > .column-day-header.day-add-button::after,
  .grid-day-header[data-add-pressed] > .column-day-header.day-add-button::after,
  .grid-day-header[data-add-pressed]::before,
  .month-day-list[data-add-pressed] > .month-day-list-header.day-add-button::before {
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
      .view-switcher-segment:hover:not(:focus-visible),
      .toolbar-month-button:hover:not(:focus-visible),
      .legend-chip:hover:not(:focus-visible),
      .custom-menu-row:hover:not(:focus-visible),
      .layout-menu-row:hover:not(:focus-visible),
      .legend-menu-row:hover:not(:focus-visible),
      .legend-menu-action:hover:not(:focus-visible),
      .legend-menu-disclose:hover:not(:focus-visible),
      .column-day-header.day-add-button:hover:not(:focus-visible),
      .month-day-list-header.day-add-button:hover:not(:focus-visible),
      .grid-more:hover:not(:focus-visible),
      .month-more:hover:not(:focus-visible),
      .month-day-list-more:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }

      .date-column:has(.day-add-button):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .event-interactive:active:not(:focus-visible),
    .event-link:active:not(:focus-visible),
    .toolbar-button:active:not(:focus-visible),
    .date-navigation-segment:active:not(:focus-visible),
    .view-switcher-segment:active:not(:focus-visible),
    .toolbar-month-button:active:not(:focus-visible),
    .legend-chip:active:not(:focus-visible),
    .custom-menu-row:active:not(:focus-visible),
    .layout-menu-row:active:not(:focus-visible),
    .legend-menu-row:active:not(:focus-visible),
    .legend-menu-action:active:not(:focus-visible),
    .legend-menu-disclose:active:not(:focus-visible),
    .column-day-header.day-add-button:active:not(:focus-visible),
    .month-day-list-header.day-add-button:active:not(:focus-visible),
    .grid-more:active:not(:focus-visible),
    .month-more:active:not(:focus-visible),
    .month-day-list-more:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .date-column:has(.day-add-button):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }

  ha-card:focus-visible,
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

    scrollbar-width: none; /* Firefox */
  }

  .content-container:hover {
    scrollbar-width: thin; /* Firefox */
    scrollbar-color: var(--secondary-text-color) transparent; /* Firefox */
  }

  /* ----- Pinned rows -----

     The rows that stay at the top of the scrolling events area while what is under them scrolls:
     a grid's head and all-day band, a column view's day headers and a wide month's weekday names.
     The card pins them only while the area scrolls and they leave it room (headPin in
     utils/head-pin.ts), so a card that never scrolls has no sticky box and is drawn as before.

     Their ground is the card's own background, the same value ha-card paints, so nothing
     scrolled under them shows through. It goes on only once the area has scrolled, where the
     browser can say so: from transparent at the top of the area to the card's background one
     pixel down. So an unscrolled card on a translucent card background is not darkened by a
     second coat of it. A scroll timeline that cannot scroll is inactive and leaves the
     transparent value. Without scroll timelines the ground is painted always, which an opaque
     background cannot tell apart from none. A column view's header lays it on ::before, below
     its own wash (see Column view); with lanes the band under the headers takes it instead,
     below its gray (see Columns' band). */
  .grid-head[data-pinned='alone'],
  .grid-allday-row[data-pinned],
  .column-grid[data-pinned] > .day-column > .column-day-header::before,
  .column-grid.with-lanes[data-pinned] > .lane-band,
  .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
    background-color: var(--calendar-card-background-color, var(--card-background-color));
  }

  @supports (animation-timeline: scroll()) {
    .grid-head[data-pinned='alone'],
    .grid-allday-row[data-pinned],
    .column-grid[data-pinned] > .day-column > .column-day-header::before,
    .column-grid.with-lanes[data-pinned] > .lane-band,
    .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
      background-color: transparent;
      animation: calendar-card-pinned-ground linear both;
      animation-timeline: scroll(nearest block);
      animation-range: 0px 1px;
    }
  }

  @keyframes calendar-card-pinned-ground {
    to {
      background-color: var(--calendar-card-background-color, var(--card-background-color));
    }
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
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 12px);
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

  /* Read out rather than shown: the dates on screen, which the month names the page for, and the
     calendar names a row keeps while show_labels: false hides its label, for assistive
     technology. */
  .toolbar-range-text,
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
  }

  /* Previous, home and next: three round buttons close together, each a pill of its own like the
     action row's, smaller, beside the month rather than among the actions. */
  .date-navigation {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 24px;
  }

  .date-navigation-segment {
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: 12px;
    background: var(--calendar-card-toolbar-fill);
  }

  /* The arrows fill as much of the smaller button as they would of a larger one: a chevron is
     drawn half as tall as its icon box, so 21px makes it 44% of the button's height. The house
     fills more of its box, and at 15px stands as tall as they do. */
  .date-navigation-segment .toolbar-button-icon {
    width: 15px;
    height: 15px;
  }

  .date-navigation-segment .date-navigation-direction {
    width: 21px;
    height: 21px;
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
  .card-toolbar {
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
    .card-toolbar {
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
  .date-navigation-segment {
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
  .date-navigation-segment::before {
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
  .toolbar-heading.large-controls > .toolbar-heading-end {
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 16px);
  }

  .large-controls .date-navigation {
    gap: 8px;
    height: 32px;
  }

  .large-controls .date-navigation-segment {
    width: 32px;
    height: 32px;
    border-radius: 16px;
  }

  .large-controls .date-navigation-segment .toolbar-button-icon,
  .large-controls .date-navigation-segment .date-navigation-direction {
    width: 20px;
    height: 20px;
  }

  .large-controls .toolbar-legend {
    margin: -6px -4px;
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 22px);
    padding: 6px 4px;
  }

  .large-controls .legend-chips {
    gap: 8px;
  }

  .large-controls .legend-chip {
    height: 32px;
    padding: 0 14px;
    border-radius: 16px;
  }

  .large-controls .legend-chip::before,
  .large-controls .date-navigation-segment::before,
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
     a wash as strong as a press, and the icon takes it in full. Specific enough to hold over the
     hover and press rules, since the pointer that pressed it is usually still on it. */
  .toolbar-button.refresh-button.refresh-done,
  .toolbar-button.reset-button.reset-done,
  .date-navigation .date-navigation-segment.home-done {
    background: color-mix(
      in srgb,
      var(--success-color, #4caf50) 20%,
      var(--calendar-card-toolbar-fill)
    );
  }

  .toolbar-button.refresh-button.refresh-failed {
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
  .refresh-done .loading-indicator-icon {
    fill: var(--success-color, #4caf50);
  }

  .refresh-failed .toolbar-button-icon,
  .refresh-failed .loading-indicator-icon {
    fill: var(--error-color, #db4437);
  }

  /* The overlay's Close: the pill every command is, washed with the theme's error color so it
     reads as the way out at a glance, and its cross in that color. It deepens under the pointer
     and while pressed as the others do, from its own wash. Specific enough to hold over the hover
     and press rules. Without color-mix() the wash is a fixed translucent red, which reads on a
     light card and a dark one alike. */
  .toolbar-button.close-button {
    color: var(--error-color, #db4437);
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

  /* The folded legend carries a dot in the theme's primary color while it hides a calendar,
     so a card filtered behind a closed menu still says so. Ringed in the card's background,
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
     action row instead (_syncLegendFit in the card), so chips that fit never move under a finger.
     The box leaves the month and the arrows their room and shrinks itself. Padded all round and
     pulled back by as much, so a focus ring and the touch target around a chip are not clipped
     with it. */
  .toolbar-legend {
    flex: 0 1 auto;
    box-sizing: border-box;
    min-width: 0;
    overflow: hidden;
    margin: -10px -4px;
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 22px);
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
    height: 24px;
    margin: 0;
    padding: 0 12px;
    border: none;
    border-radius: 12px;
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
     (rendering/chip-strip.ts). The strip stands 16px from the title's block and its fade 16px from
     the arrows, the header's next step above the row's 8px, and keeps its 4px gutter at the end
     for a focus ring rather than giving it back. No scrollbar: a 16px fade marks a side with more
     chips beyond it (data-left, data-right, set from its position), and only there. A chip a key
     focuses scrolls 20px clear of the edge, past the fade with its ring. The strip owns its sideways
     scroll, so a swipe that reaches an end stops there rather than moving the page. */
  .card-toolbar.toolbar-heading.chips-scroll {
    column-gap: 16px;
  }

  .toolbar-heading .toolbar-legend.scrolls {
    margin-inline-end: 0;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scroll-padding-inline: 16px;
    scrollbar-width: none;
    -webkit-user-select: none;
    user-select: none;
  }

  .toolbar-legend.scrolls::-webkit-scrollbar {
    display: none;
  }

  .toolbar-legend.scrolls .legend-chip {
    scroll-margin-inline: 4px;
  }

  .toolbar-legend.scrolls[data-left] {
    --calendar-card-strip-first: transparent;
  }

  .toolbar-legend.scrolls[data-right] {
    --calendar-card-strip-last: transparent;
  }

  .toolbar-legend.scrolls:is([data-left], [data-right]) {
    --calendar-card-strip-fade: linear-gradient(
      to right,
      var(--calendar-card-strip-first, black),
      black 16px,
      black calc(100% - 16px),
      var(--calendar-card-strip-last, black)
    );
    -webkit-mask-image: var(--calendar-card-strip-fade);
    mask-image: var(--calendar-card-strip-fade);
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

  /* Forced colors drop the chips' washes, so a fade would cut chips with nothing to say why. The
     masks go, and a 1px line in the system's text color stands at each side with more chips,
     30px of the strip's height, as a divider would; the filter's button lists every calendar
     there too. Physical sides, as the marks and the fade's gradient are; each line's padding
     gives back its width, so the chips do not move when it appears. */
  @media (forced-colors: active) {
    .toolbar-legend.scrolls:is([data-left], [data-right]) {
      -webkit-mask-image: none;
      mask-image: none;
    }

    .toolbar-legend.scrolls[data-left] {
      border-left: 1px solid CanvasText;
      border-image: linear-gradient(
          transparent 7px,
          CanvasText 7px,
          CanvasText calc(100% - 7px),
          transparent calc(100% - 7px)
        )
        1;
      padding-left: 3px;
    }

    .toolbar-legend.scrolls[data-right] {
      border-right: 1px solid CanvasText;
      border-image: linear-gradient(
          transparent 7px,
          CanvasText 7px,
          CanvasText calc(100% - 7px),
          transparent calc(100% - 7px)
        )
        1;
      padding-right: 3px;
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
    overflow: auto;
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

  .custom-menu-list,
  .layout-menu-list {
    display: flex;
    flex-direction: column;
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
    display: flex;
    flex-direction: column;
    gap: 2px;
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
    .date-navigation-segment:hover {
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
  .date-navigation-segment:active {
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
  .toolbar-month-button:focus,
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
  .toolbar-month-button:focus-visible,
  .legend-chip:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 2px;
  }

  /* The row rings, not the box inside it, so the whole calendar reads as the focused one. A ring
     inside its own edge, as Show all's and Hide all's are, never crosses into the next control. */
  .legend-menu-row:has(.legend-menu-check:focus-visible),
  .legend-menu-action:focus-visible,
  .custom-menu-row:focus-visible,
  .layout-menu-row:focus-visible {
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
    width: var(--calendar-card-date-column-width);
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

  .separator {
    width: 100%;
    margin-inline-start: 8px;
  }

  .week-separator {
    width: 100%;
    margin-inline-start: 8px;
    border-top-style: solid; /* Ensure line is visible */
  }

  .month-separator {
    width: 100%;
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

  .month-separator.month-separator-labeled {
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

  /* Never shorter than a stub, so a wrapped name still stands on a rule. */
  .month-separator-line {
    flex: 1 0 1.5em;
    border-top: var(--separator-border-width) solid var(--separator-border-color);
  }

  /* ===== DAY TABLE STYLES ===== */

  table {
    width: 100%;
    table-layout: fixed;
    border-spacing: 0;
    border-collapse: separate;

    margin-bottom: var(--calendar-card-day-spacing);
  }

  .day-table {
    border: none !important;
  }

  /* event_gap in list view and a month's day list: the row between two events, which
     renderEventGapRow in leaves.ts explains. Its height is all of it: padding 0 takes off the
     1px the browser gives every cell, and it needs no line height because it holds no text.
     Never font-size: 0, which would turn an em gap into no gap. */
  .event-gap-cell {
    height: var(--calendar-card-event-gap);
    padding: 0;
  }

  table:last-of-type {
    margin-bottom: 0;
    border-bottom: 0;
  }

  /* ===== DATE COLUMN STYLES =====
   *
   * date_vertical_alignment reaches this cell as vertical-align, which works because the
   * list view is a table. Converting this container to flex or grid cannot carry the option
   * over as align-self: that overrides align-items: stretch and shrinks the item to content
   * height, so the cell collapses from the full day to roughly one line of date text, and a
   * height: 100% today indicator collapses with it. The two-part mapping is to keep the cell
   * stretched and move its content with justify-content on an inner flex column, which is
   * what column view's header does. today_indicator defaults to false, so the damage would
   * reach opted-in users only -- invisible to a screenshot pass. */

  .date-column {
    width: var(--calendar-card-date-column-width);
    min-width: var(--calendar-card-date-column-width);
    max-width: var(--calendar-card-date-column-width);
    vertical-align: var(--calendar-card-date-column-vertical-alignment);
    text-align: center;
    position: relative;

    --date-pad-start: 8px;
    --date-pad-end: 12px;
    --date-room: calc(var(--date-pad-end) - 4px);
    --date-pair-max: max(-3px, calc(var(--date-room) - 6px));
    --date-marker-radius: calc(var(--calendar-card-today-indicator-size) / 2);
    padding-inline: var(--date-pad-start) var(--date-pad-end);
  }

  /* The marker measures from the padded cell, the pair from its content. Keep the pair's
     ordinary width and leave room before the event accent even when a large marker needs more. */
  .list-date-line.paired-marker > :first-child {
    inset-block: 0;
    inset-inline-start: clamp(
      -3px,
      calc(
        15% + (var(--date-pad-start) + var(--date-pad-end)) * 0.15 - var(--date-pad-start) +
          var(--date-marker-radius) + 1px
      ),
      var(--date-pair-max)
    );
    inline-size: calc(100% + 6px);
  }

  :is(.date-column, .day-anchor):has(.paired-pulse) {
    --date-marker-radius: calc(var(--calendar-card-today-indicator-size) * 0.55);
  }

  /* If the pair reaches its limit, move the marker only by the shortfall. In lanes a Day
     Line anchor starts inside the date cell, so its edge is not the bound for the marker.
     The circle paints 20 of the MDI icon's 24 units; its transparent edges need no room. */
  :is(.date-column, .day-anchor):has(.paired-marker)
    > .today-indicator-container
    > .today-indicator {
    --date-circle-radius: calc(var(--date-marker-radius) * 5 / 6);
    margin-inline-start: min(
      0px,
      max(
        calc(var(--date-marker-edge, 0px) + var(--date-circle-radius) - 15%),
        calc(var(--date-pad-start) + var(--date-pair-max) - var(--date-circle-radius) - 1px - 15%)
      )
    );
  }

  /* List-view today indicators are positioned inside the full date cell.
   * Inline indicators stay in normal flow and must not receive this box. */
  .today-indicator-container:not(.inline) {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
    /* The indicator's centering, half its width back toward its inline start; see the
       right-to-left rule with the indicator styles. Set here, not left to the inline style's
       fallback, so a theme or card-mod setting the name further up cannot move it. */
    --calendar-card-today-indicator-shift: -50%;
  }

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
  .day.month-picked,
  .day.today-tile {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 1.45em;
    height: 1.2em;
    margin: 0.15em auto;
    border-radius: 0.27em;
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
    .day.month-picked,
    .day.today-tile {
      border-radius: 0.456em;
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
    .day.month-picked,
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
   * marks a menu's chosen row (THE CARD'S MENUS). accent-text.ts carries the other half of the
   * reasoning, including why the progress bar is NOT painted from here.
   *
   * The weights are --badge-ink's, deliberately, and the tiers are the same three: an sRGB
   * floor, an Oklab mix that keeps the hue, and a relative-color tier that puts the chroma
   * back. An event's title and the badge sitting inside it are two inks derived from one
   * accent; deriving them by two different rules is a difference a user can see and cannot
   * explain. */
  .event,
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
  .event-now {
    --calendar-card-now-ink: color-mix(
      in srgb,
      var(--calendar-card-now-color, #34d399) 30%,
      var(--primary-text-color)
    );
  }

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
    .event-now {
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
    .event-now {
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
    .event-now {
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
  .time .now-indicator {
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

  .time .now-indicator::after {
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
     over several lines. A badge row cannot wrap -- the pill is nowrap and the label is one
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
     200px. Not let shrink, so every countdown that fitted stays where it was. */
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
    /* 🚨 --badge-solid, NOT currentColor. Outline's ring is written as currentColor and that
       is correct there, because outline sets its own color to --badge-solid -- so the two
       rules would read as identical rings and paint DIFFERENT ones, the only difference
       being which token each rule's own color declaration happens to name. Measured: the bar beside the
       event and outline's ring both draw #03a9f4, while tinted's currentColor ring drew
       rgb(44,91,120), the legibility-mixed ink. Reported from a live card as the pill's
       border not matching the bar, which it sits four pixels from.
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

  /* Boundary with no wash, in the calendar's color exactly as configured.
   *
   * The mirror image of tinted, one step further: that one draws the same ring over a wash
   * and mixes its LABEL for legibility, this one leaves the ground alone and leaves the
   * label raw too. So both halves here are the color the user configured, exactly.
   *
   * 🚨 That is a deliberate, maintainer-level decision and NOT an oversight, which is worth
   * saying because it is measurable and it measures badly. Raw accent as text on the card
   * is 2.63:1 for the default blue, 2.69 on pink and 2.10 on green -- all failing WCAG AA on
   * a light theme, where tinted's mixed ink reads 6.9 / 7.86 / 6.3. Anyone auditing contrast
   * will find this rule and it will look like the bug that tinted's ink was written to
   * avoid.
   *
   * It is kept because outline promises WYSIWYG: a frame with text inside it, both in the
   * color that was asked for. The card now offers four shapes, three color sources and a
   * free-form color, so a user who cannot read this combination on their background has
   * many ways to change it -- and every one of them is a choice they can see the result of,
   * where a silent legibility mix is a choice made for them that makes the option not do
   * what it says. Configurability is the answer here rather than correction.
   *
   * The ring follows the same logic and needs no argument of its own: the vertical bar
   * beside every event is already the raw accent, and filled already paints it as its ground.
   *
   * Setting color rather than --badge-ink is also what keeps the chroma block below from
   * reaching it: there is nothing here to correct. */
  .allday-pill-outline {
    color: var(--badge-solid);
    background-color: transparent;
    box-shadow: inset 0 0 0 1px currentColor;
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
       white is what the ground was anyway, so the look does not change; outline's raw accent
       gains the most, a yellow circle reading 2.0:1 with a white icon and 10.7:1 with a black
       one. Filled keeps its own fill, which is opaque and which its circle, set by this very
       step, already contrasts with. Below this gate the reconstructed ground stands.
       The alpha is written out because a relative color keeps its origin's: a title color of
       rgba(0, 0, 0, 0.57) made the white a 57% white, gray over the copy under it. */
    .allday-title-pill {
      --badge-cut: oklch(from var(--badge-ink) clamp(0, calc((l - 0.55) * -1000), 1) 0 h / 1);
    }

    .allday-title-pill.allday-pill-outline {
      --badge-cut: oklch(from var(--badge-solid) clamp(0, calc((l - 0.55) * -1000), 1) 0 h / 1);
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
  .time-location .event-weather .event-weather-text > span + span::before {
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
  .time-location .event-weather:dir(rtl) .event-weather-text > span + span::before {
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

  /* Names the calendars that could not be loaded, below everything else, so the events
     that did load keep their place and a failure never reads as an empty calendar.
     The 8px start margin matches the title's in list view, where the card itself pads
     only 8px; column and grid views pad 16px themselves. */
  .fetch-error {
    display: flex;
    align-items: flex-start;
    gap: 6px;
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
     above). */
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
     so the washes reach no further than the event's edge (backlog item 879). */
  :where(.lane-matrix) {
    --calendar-card-wash-reach: clamp(
      0px,
      max(
          (
              var(--calendar-card-lane-gap) - max(
                  1px,
                  var(--calendar-card-lane-separator-width, 1px)
                )
            ) /
            2,
          8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2
        ) -
        4px,
      8px
    );
  }

  /* Without lanes, a day after a drawn rule carries the room its washes have before it, 4px short
     of the rule, which stands in the middle of the gutter (column.ts); its washes reach no
     further, to nothing where the gutter leaves no room. A day with none before it keeps the whole
     reach. */
  :where(.column-grid:not(.with-lanes) > .day-column) {
    --calendar-card-wash-reach: clamp(0px, var(--todo-day-rule-room), 8px);
  }

  :where(.column-grid.with-lanes) {
    --calendar-card-wash-reach: clamp(
      0px,
      var(--todo-day-rule-room, max((var(--calendar-card-column-gap) - 1px) / 2, 8px) - 4px),
      8px
    );
  }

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

  /* A List event's button's ::before is its hit area as well as its wash, so it keeps to the
     cell. Where :has() is known, the wash is the cell's own ::after instead, which takes no press
     and reaches out by logical insets, so it turns with the text however the direction is set;
     the button's own is cleared, and keeps the cell's corners. Its washes are an event's own
     (OWN-COLOR WASHES), from the color the card writes on the cell. A search ring then rings the
     event on the button's ::after, over the bar, as its focus ring does, and fades into that ring
     where the event has focus, as Columns' does: the cell's ::after under the text keeps the
     wash, so the wash keeps its reach while the ring shows (backlog item 867). Without :has() the
     ring stays on the cell's ::after and the wash on the button. */
  @supports selector(:has(*)) {
    .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after {
      --calendar-card-state-color: var(
        --calendar-card-event-accent-bar-color,
        var(--ha-ripple-hover-color)
      );
      --calendar-card-wash-hover: color-mix(
        in srgb,
        ${STATE_INK}
          var(--calendar-card-event-hover-share, var(--calendar-card-wash-hover-share, 9%)),
        transparent
      );
      --calendar-card-wash-pressed: color-mix(
        in srgb,
        ${STATE_INK}
          var(--calendar-card-event-pressed-share, var(--calendar-card-wash-pressed-share, 18%)),
        transparent
      );
      content: '';
      position: absolute;
      z-index: -1;
      inset-block: 0;
      inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0;
      outline: none;
      animation: none;
      pointer-events: none;
      transition-property: background-color, box-shadow;
      transition-duration: var(--calendar-card-motion-out, 15ms);
      transition-timing-function: linear;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell)
      > .event-button::before {
      border-radius: inherit;
    }

    @media (hover: hover) {
      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable:not(.todo-cell)
        > .event-button:hover::before {
        background-color: transparent;
      }

      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable:not(.todo-cell):has(> .event-button:hover)::after {
        background-color: var(--calendar-card-wash-hover);
        transition-duration: var(--calendar-card-motion-in, 15ms);
      }
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell)
      > .event-button:active::before {
      background-color: transparent;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell):has(> .event-button:active)::after {
      background-color: var(--calendar-card-wash-pressed);
      transition-duration: var(--calendar-card-motion-press, 15ms);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after {
        --calendar-card-wash-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
        --calendar-card-wash-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
      }
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable.search-ring:not(.todo-cell)
      > .event-button::after {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
      animation: ccp-search-ring 2s ease-out forwards;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable.search-ring:not(.todo-cell)
      > .event-button:focus-visible::after {
      animation-name: ccp-search-ring-to-focus;
    }

    @media (prefers-reduced-motion: reduce) {
      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable.search-ring:not(.todo-cell)
        > .event-button::after {
        animation: none;
      }
    }
  }

  /* A Columns event is its own hit area and washes itself, by an inset shadow: here that stays
     clear, and the wash is a layer of the event's, which takes no press and reaches out by
     logical insets, in the event's own washes. The event isolates, so the layer stands under its
     bar and text and over the day. The layer is the event's own ::before, outside its content,
     which a past event dims (past_event_opacity); where the day line draws its segments there
     (todos.js), it is its content's. */
  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive {
    isolation: isolate;
  }

  .calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive::before,
  .calendar-card-pro.day-line:not(.events-tinted)
    .column-events
    > .event-interactive
    > .event-content::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset-block: 0;
    inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0;
    pointer-events: none;
    transition-property: background-color, box-shadow;
    transition-duration: var(--calendar-card-motion-out, 15ms);
    transition-timing-function: linear;
  }

  @media (hover: hover) {
    .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:hover {
      box-shadow: inset 0 0 0 100vmax transparent;
    }

    .calendar-card-pro:not(.events-tinted):not(.day-line)
      .column-events
      > .event-interactive:hover::before,
    .calendar-card-pro.day-line:not(.events-tinted)
      .column-events
      > .event-interactive:hover
      > .event-content::before {
      background-color: var(--calendar-card-wash-hover);
      transition-duration: var(--calendar-card-motion-in, 15ms);
    }
  }

  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:active {
    box-shadow: inset 0 0 0 100vmax transparent;
  }

  .calendar-card-pro:not(.events-tinted):not(.day-line)
    .column-events
    > .event-interactive:active::before,
  .calendar-card-pro.day-line:not(.events-tinted)
    .column-events
    > .event-interactive:active
    > .event-content::before {
    background-color: var(--calendar-card-wash-pressed);
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }

  /* The rings take no press, and reach out with the wash. */
  .calendar-card-pro:not(.events-tinted) .day-table td.event:not(.todo-cell) > .event-button::after,
  .calendar-card-pro:not(.events-tinted) .day-table td.event.search-ring:not(.todo-cell)::after,
  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:focus-visible::after,
  .calendar-card-pro:not(.events-tinted) .column-events > .event.search-ring::after {
    inset-inline-start: calc(-1 * var(--calendar-card-wash-reach, 8px));
  }

  /* Columns' body clips at the first day's start, where a wash reaching before the day's events
     would be cut short: opened by the reach there, as the card opens its end for a countdown's
     overhang, so nothing inside moves. Not with lanes, whose first track is their names, and whose
     names stick to the body's start while the days scroll; a card whose days hold to-dos, or that
     draws the day line, opens it by its rings' reach (todos.js). */
  .calendar-card-pro.column-view:not(.events-tinted):not(.todo-days):not(.day-line)
    .content-container:has(.column-grid:not(.with-lanes)) {
    margin-inline-start: -8px;
    padding-inline-start: 8px;
  }

  /* List's date washes stop as far short of the events as their washes and rings reach, and 2px
     more: 10px at the shipped reach, more beside a to-do's larger ring (backlog item 866). */
  .calendar-card-pro:not(.events-tinted) .day-table td.date-column:has(.day-add-button)::before {
    inset-inline-end: calc(var(--calendar-card-wash-reach, 8px) + 2px);
  }

  /* ===== DAYS THAT ADD AN EVENT =====
   * With day_tap_action set to add-event, a tap on a day where it shows no event opens Home
   * Assistant's new-event dialog there, and each day's date (list) or header (column, grid) is
   * a button that does the same from the keyboard. Set to one of Home Assistant's actions, a tap
   * there runs it instead, with the same washes and buttons. The washes match an untinted event's: the
   * card's own hover color at 8% under a real pointer, its pressed color at 16% while pressed.
   *
   * The pressed wash is set by the recognizer rather than by :active, because most of a day's
   * empty space is no element of its own: the space under a short column, a grid's all-day
   * band and its time area. It marks the day's element with data-add-pressed for as long as the
   * press lasts, and the rules below wash the day's date or header, or in a grid's time area
   * the hour pressed, from the two custom properties it sets beside the attribute. Attributes
   * inside the card are invisible to the grid's structure observers, which an element added for
   * the wash would not be. The hour's wash is the body's ::before, which paints before the day's
   * plane and so under its events. */
  .date-column:has(.day-add-button),
  .day-add-button {
    cursor: pointer;
  }

  /* The hover and the press only name the wash, in --calendar-card-day-add-wash; a layer of the
     day's own paints it, fitted to the lines around the day (THE DAY'S WASH, below), so nothing
     the day holds moves for it. A pinned column header (Column view) paints the same property
     over its ground. */
  @media (hover: hover) {
    .date-column:has(.day-add-button):hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }

    /* Apart from the date's, which a browser without :has() drops with any list holding it. */
    .column-day-header.day-add-button:hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }
  }

  .day-table[data-add-pressed] td.date-column,
  .lane-day[data-add-pressed] > .date-column,
  .day-column[data-add-pressed] > .column-day-header {
    --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
  }

  .grid-day-body[data-add-pressed]::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: var(--calendar-card-add-hour-top, 0);
    height: var(--calendar-card-add-hour-height, 0);
    background-color: ${WASH_GROUND};
    pointer-events: none;
  }

  /* Without color-mix() (Safari before 16.2) the three washes above are invalid once their
     var() is substituted, and a day would answer a tap with nothing at all. The accent cannot
     be made translucent there, so they wash in a neutral gray at the same strengths, which
     darkens a light card and lightens a dark one alike. The two hover selectors are separate
     rules here, since a browser without :has() (Chrome before 105) drops a whole list holding
     one, and would lose the column header's wash with it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .date-column:has(.day-add-button):hover {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
      }

      .column-day-header.day-add-button:hover {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
      }
    }

    .day-table[data-add-pressed] td.date-column,
    .lane-day[data-add-pressed] > .date-column,
    .day-column[data-add-pressed] > .column-day-header {
      --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
    }

    .grid-day-body[data-add-pressed]::before {
      background-color: rgba(128, 128, 128, 0.16);
    }
  }

  /* ===== THE DAY'S WASH =====
   * The wash is a layer of the day's own, behind its date: a pseudo-element drawn under the
   * day's content (a date cell isolates it; a header's date box stands over it), so it takes no
   * room and nothing the day holds moves. It fills
   * the space the card's lines give the day: where lanes draw lines, from line to line, square,
   * the lines left showing; where nothing bounds the day, a tile in the events' radius, clear
   * of the events. Where a header's text starts at the header's own edge (Column and Grid
   * without lanes), the wash starts there too, as the content clips anything further out at
   * the first day. Its geometry is the same hovered, pressed and at rest; only its color
   * changes, so the motion's fade is the layer's.
   *
   * List: the date cell, 8px in at its start, which is the content's edge and the rules', and
   * 10px short of the events, clear of a to-do's ring where the day line runs, in the events'
   * radius, as tall as the day. */
  .day-table td.date-column:has(.day-add-button),
  .lane-matrix > .lane-day > .date-column:has(.day-add-button) {
    isolation: isolate;
  }

  .day-table td.date-column:has(.day-add-button)::before,
  .lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before {
    content: '';
    position: absolute;
    z-index: -1;
    background-color: var(--calendar-card-day-add-wash, transparent);
    pointer-events: none;
  }

  /* A rule of its own, as a browser without :has() drops a whole list holding one. */
  .column-day-header.day-add-button::after {
    content: '';
    position: absolute;
    background-color: var(--calendar-card-day-add-wash, transparent);
    pointer-events: none;
  }

  /* Without :has() (Safari before 15.4, Chrome before 105, Firefox before 121) no date cell can
     find its button, and a pressed date washes its whole cell, as it did before the layer: a lane
     date as an image over its ground, which while the lanes scroll is opaque and set later; and
     Grid's header, which keeps its own layer there (Grid, below), is pressed itself. */
  @supports not selector(:has(a)) {
    .day-table[data-add-pressed] td.date-column {
      background-color: var(--calendar-card-day-add-wash);
    }

    .lane-day[data-add-pressed] > .date-column {
      background-image: linear-gradient(
        var(--calendar-card-day-add-wash),
        var(--calendar-card-day-add-wash)
      );
    }

    .grid-day-header[data-add-pressed] > .column-day-header {
      --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .grid-day-header[data-add-pressed] > .column-day-header {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
      }
    }
  }

  .day-table td.date-column:has(.day-add-button)::before {
    inset-block: 0;
    inset-inline: 8px 10px;
    border-radius: var(--calendar-card-event-border-radius);
  }

  /* List with lanes: from the band's edge, 8px in from the date cell, to the near side of the
     line beside the dates, and from the rule above the day to the rule below it. The first day
     holds the room under the band's rule inside its cell; every other day reaches up over the
     room under the rule above it. A day's rule is day_spacing below the day and day_spacing above
     the next; a week's rule keeps day_spacing on both sides, a month's one and a half times that
     (SEPARATOR_SPACING); with no rule between two days, each takes half the space between them. A
     month rule that names its month stands on its name's line, and the wash stops at its top. */
  .lane-matrix > .lane-day {
    --calendar-card-day-wash-above: 0px;
    --calendar-card-day-wash-below: var(--calendar-card-day-spacing);
  }

  .lane-matrix > :is(.separator, .week-separator) + .lane-day {
    --calendar-card-day-wash-above: var(--calendar-card-day-spacing);
  }

  .lane-matrix > .month-separator + .lane-day {
    --calendar-card-day-wash-above: calc(1.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day + .lane-day {
    --calendar-card-day-wash-above: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .lane-day) {
    --calendar-card-day-wash-below: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .week-separator) {
    --calendar-card-day-wash-below: calc(2 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .month-separator) {
    --calendar-card-day-wash-below: calc(2.5 * var(--calendar-card-day-spacing));
  }

  /* A week's row of numbers keeps half its rule's spacing on either side (renderWeekRow): half
     day_spacing at a week, three quarters at a month, which only a row naming its month shows.
     An unnamed row at a month keeps a quarter of day_spacing clear of the wash. */
  .lane-matrix > .lane-day:has(+ .week-row-table) {
    --calendar-card-day-wash-below: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .week-row-table + .lane-day {
    --calendar-card-day-wash-above: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .week-row-table .month-separator-labeled) {
    --calendar-card-day-wash-below: calc(0.75 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .week-row-table:has(.month-separator-labeled) + .lane-day {
    --calendar-card-day-wash-above: calc(0.75 * var(--calendar-card-day-spacing));
  }

  .lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before {
    inset-block: calc(-1 * var(--calendar-card-day-wash-above))
      calc(-1 * var(--calendar-card-day-wash-below));
    inset-inline: 8px calc(-0.5 * (var(--calendar-card-lane-gap) - 1px));
  }

  /* While the lanes scroll, the date's two layers are its ground: the tail under it and the strip
     beside it that carries the line (LIST VIEW: LANES). Washed, the strip reaches from the band's
     edge over the date and up over the room under the rule above, behind the date's content
     with the tail, and draws its own ground and line as layers only where it stood, so a
     translucent card's ground is never laid twice; the wash, the top layer, stops a pixel short
     of the line and at the rule below. At rest both are as they were. */
  @media (hover: hover) {
    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::before,
    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
      z-index: -1;
    }

    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
      inset-block-start: calc(-1 * var(--calendar-card-day-wash-above));
      inset-inline-start: 8px;
      inline-size: auto;
      border-inline-end-color: transparent;
      background-color: transparent;
      background-image:
        linear-gradient(var(--calendar-card-day-add-wash), var(--calendar-card-day-add-wash)),
        linear-gradient(var(--calendar-card-lane-head-rule), var(--calendar-card-lane-head-rule)),
        linear-gradient(var(--calendar-card-lane-paper), var(--calendar-card-lane-paper));
      background-origin: border-box;
      background-repeat: no-repeat;
      background-size:
        calc(100% - 1px)
          calc(
            100% - var(--calendar-card-lane-date-tail, 0px) + var(--calendar-card-day-wash-below)
          ),
        1px calc(100% - var(--calendar-card-day-wash-above)),
        calc(0.5 * (var(--calendar-card-lane-gap) + 1px))
          calc(100% - var(--calendar-card-day-wash-above));
      background-position:
        left top,
        right bottom,
        right bottom;
    }

    .lane-matrix-scrolls:dir(rtl) > .lane-day > .date-column:has(.day-add-button):hover::after {
      background-position:
        right top,
        left bottom,
        left bottom;
    }
  }

  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::before,
  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
    z-index: -1;
  }

  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
    inset-block-start: calc(-1 * var(--calendar-card-day-wash-above));
    inset-inline-start: 8px;
    inline-size: auto;
    border-inline-end-color: transparent;
    background-color: transparent;
    background-image:
      linear-gradient(var(--calendar-card-day-add-wash), var(--calendar-card-day-add-wash)),
      linear-gradient(var(--calendar-card-lane-head-rule), var(--calendar-card-lane-head-rule)),
      linear-gradient(var(--calendar-card-lane-paper), var(--calendar-card-lane-paper));
    background-origin: border-box;
    background-repeat: no-repeat;
    background-size:
      calc(100% - 1px)
        calc(100% - var(--calendar-card-lane-date-tail, 0px) + var(--calendar-card-day-wash-below)),
      1px calc(100% - var(--calendar-card-day-wash-above)),
      calc(0.5 * (var(--calendar-card-lane-gap) + 1px))
        calc(100% - var(--calendar-card-day-wash-above));
    background-position:
      left top,
      right bottom,
      right bottom;
  }

  .lane-matrix-scrolls:dir(rtl)
    > .lane-day[data-add-pressed]
    > .date-column:has(.day-add-button)::after {
    background-position:
      right top,
      left bottom,
      left bottom;
  }

  /* In forced colors a gradient is not drawn, and the strip would lose the ground that covers the
     lanes passing under it: there it stays as it stands at rest, and the date's outline (HOVER
     MOTION) answers the pointer and the press. */
  @media (forced-colors: active) {
    @media (hover: hover) {
      .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
        inset-block-start: 0;
        inset-inline-start: auto;
        inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
        border-inline-end-color: var(--calendar-card-lane-head-rule);
        background-color: var(--calendar-card-lane-paper);
        background-image: none;
      }
    }

    .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
      inset-block-start: 0;
      inset-inline-start: auto;
      inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
      border-inline-end-color: var(--calendar-card-lane-head-rule);
      background-color: var(--calendar-card-lane-paper);
      background-image: none;
    }
  }

  /* A header's layer needs no stacking of its own: everything a header holds is its date's box,
     which stands over the layer at z-index 2. Isolating the header instead made Chromium
     rasterize the header row differently from one render to the next, a level of one in a few
     hundred pixels, with nothing hovered.

     Column view: the header, a tile in the events' radius that stops halfway down the room above
     the first event. Grid: the header from line to line, its top corners rounded, standing on
     the line under the headers. Column view's lanes: the day's part of the band, from its top to
     its rule and from the line before the day to the line after it, the last day to the band's
     end in the band's corner. The rule under a header, where day_header_separator_width draws
     one, stands over the wash (.column-header-separator). */
  .column-day-header.day-add-button::after {
    inset: 0 0 calc(var(--calendar-card-column-header-gap, 8px) / 2);
    border-radius: var(--calendar-card-event-border-radius);
  }

  /* Grid: the day's column box carries the wash, as tall as the row of dates, which a header
     taller than another's sets, so every day's wash stands on the line under the dates. It holds
     nothing but the header, whose date's box stands over the layer. Where :has() is unknown the
     header keeps its own layer, as tall as its own content. */
  .grid-day-header > .column-day-header.day-add-button::after {
    inset: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  @supports selector(:has(a)) {
    .grid-day-header > .column-day-header.day-add-button::after {
      content: none;
      background-color: transparent;
    }

    .grid-day-header:has(> .column-day-header.day-add-button) {
      position: relative;
    }

    .grid-day-header:has(> .column-day-header.day-add-button)::before {
      content: '';
      position: absolute;
      inset: 0;
      border-start-start-radius: var(--calendar-card-event-border-radius);
      border-start-end-radius: var(--calendar-card-event-border-radius);
      background-color: var(--calendar-card-day-add-wash, transparent);
      pointer-events: none;
    }

    @media (hover: hover) {
      .grid-day-header:has(> .column-day-header.day-add-button:hover) {
        --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
      }
    }

    /* As specific as the hover, and after it, so a mouse's press shows pressed. */
    .grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button) {
      --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      @media (hover: hover) {
        .grid-day-header:has(> .column-day-header.day-add-button:hover) {
          --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
        }
      }

      .grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button) {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
      }
    }
  }

  /* The lanes' bounds take the band's lines, which the last day and a band with week numbers
     only find with :has(): without it the header keeps the tile above, inside its own box, rather
     than a wash that would run past the band or over the week's numbers. */
  @supports selector(:has(a)) {
    .column-grid.with-lanes > .day-column > .column-day-header.day-add-button::after {
      inset-block: calc(-1 * (var(--calendar-card-lane-band-pad-top) + 1px)) 0;
      inset-inline: calc(-0.5 * (var(--calendar-card-column-gap) - 1px));
      border-radius: 0;
    }

    .column-grid.with-lanes
      > .day-column:not(:has(~ .day-column))
      > .column-day-header.day-add-button::after {
      inset-inline-end: 0;
      border-start-end-radius: var(--calendar-card-lane-band-radius);
    }

    /* Week numbers take a row of the band above the headers, which is the week's rather than a
       day's: the wash starts under it, at the 2px its badges keep below them, and the last day,
       no longer at the band's top, keeps square corners. */
    .column-grid.with-lanes:has(> .column-week-number)
      > .day-column
      > .column-day-header.day-add-button::after {
      inset-block-start: -2px;
      border-start-end-radius: 0;
    }
  }

  /* A new event the card is adding, while a press draws it and while the popover adds it, is
     drawn by the grid's own templates as the block or the banner it will be once saved, so
     every option that styles an event styles it. Each sits in an element of its own that lays
     out as though it were not there: the block is placed against the day's plane as any block
     is, and the banner on the all-day band's grid, where with no row of its own it takes the
     first row free across its days, beside the banners or in one more row below them. Nothing
     in it answers a press. */
  .grid-new-event {
    display: contents;
  }

  .grid-new-event > * {
    pointer-events: none;
  }

  /* An event a drag moves is drawn the same way, as itself at its new times, and its own block
     fades where it was, as Calendar on macOS leaves it while it is moved. Once dropped, the block
     is gone from there until the refresh brings the event in its new place, and so is the
     backdrop a raised block is drawn over, which would otherwise mask that empty place. */
  .grid-event[data-move-origin] {
    opacity: 0.35;
  }

  .grid-event[data-move-origin='dropped'],
  .grid-event-backdrop:has(+ .grid-event[data-move-origin='dropped']) {
    visibility: hidden;
  }

  /* While a tap on a day adds, a hold on a grid's empty slot or its all-day band draws a new
     event, so the browser's own long press, selecting a word or a link's callout, is turned
     off there. While it runs another action, the slot is a target all the same. */
  ha-card:has(.day-add-button) .grid-day-body,
  ha-card:has(.day-add-button) .grid-allday-band {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }

  .day-add-button:focus {
    outline: none;
  }

  .day-add-button:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* A press on a day is the day's, as one on an event is the event's: the card's ripple is
     muted while one is down, and while a day's button is under the pointer or focused. */
  ha-card:has(
      [data-add-pressed],
      [data-add-draft],
      .day-add-button:hover,
      .day-add-button:focus-visible
    )
    > ha-ripple {
    --ha-ripple-hover-opacity: 0;
    --ha-ripple-pressed-opacity: 0;
  }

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

  /* Column view supplies the full 16px horizontal inset itself, matching the
   * list view's combined card and date-column inset while keeping the title
   * aligned with the first column. */
  .calendar-card-pro.column-view {
    padding-inline: 16px;
  }

  /* The body's clip, out at the card's inline end. A countdown's dot follows its time word
     whole, so where "12:30 ·" no longer fits its column (one-day cards under 102px) the pair
     stands past the column, and the body's overflow-x cut the dot off. Taking the end inset as
     the body's own padding lets that overhang draw in the inset, up to 16px; nothing inside
     the body moves. Only the end, the side a dot overhangs on: at the start edge the today
     tile meets the clip, and moving it redrew the tile's edge in Chromium. */
  .calendar-card-pro.column-view .content-container {
    margin-inline-end: -16px;
    padding-inline-end: 16px;
  }

  /* The title's 8px margin exists to add to the list view's 8px card padding.
     Column view already supplies the full 16px, so the margin would push the
     title 8px past the first column's edge. The toolbar's rows line up with that
     margin, so theirs goes too. */
  .calendar-card-pro.column-view .card-header {
    margin-inline-start: 0;
  }

  .calendar-card-pro.column-view .card-toolbar {
    padding-inline-start: 0;
  }

  /* ===== COLUMN VIEW STYLES ===== */

  /* Column-view refinements stay last so equal-specificity shared-class rules
   * override the list-view definitions they refine. */

  .column-grid {
    display: grid;
    /* grid-template-columns and column-gap are set inline: the track count is the
       number of days being rendered, and the gap is the day_spacing option.
       The two rows are declared here because they are structural, not configurable:
       row 1 is the week-number band, row 2 is the day columns. Declaring them
       explicitly is also what makes the week and month rules' "1 / -1" span
       resolve -- with implicit rows only, -1 would name the first line.
       With week numbers off the band row holds nothing and collapses to zero. */
    grid-template-rows: auto auto;
    align-items: start;
    width: 100%;
  }

  /* Columns are flex stacks; the grid keeps them top-aligned so quiet days do
   * not stretch their accent bars through empty space. */
  .day-column {
    display: flex;
    flex-direction: column;
    min-width: 0; /* Allow the track to shrink below its content's intrinsic width. */
  }

  /* The header owns the configurable gap above the first event, independent of
   * whether a separator is rendered. position relative remains available for
   * header-local positioning. */
  .column-day-header {
    position: relative;
    padding-bottom: var(--calendar-card-column-header-gap, 8px);
  }

  /* Column headers use two rows: weekday above day, month, and weather. This
   * gives the weather badge usable width in narrow tracks while preserving the
   * list view markup. Grid areas place the flat children without wrappers, and
   * baseline alignment keeps the day and month visually level. */
  .column-date-content {
    display: grid;
    grid-template-columns: auto auto 1fr;
    grid-template-areas:
      'weekday weekday .'
      'day month weather';
    align-items: baseline;
    column-gap: 6px;
    row-gap: 2px;
    position: relative;
    z-index: 2; /* Above the today indicator, matching the list view. */
    min-width: 0;
    /* At least as tall as the largest weekday a day is drawn with; see the struts below. */
    grid-template-rows: minmax(var(--calendar-card-date-weekday-row, auto), auto) auto;
  }

  /* Struts: while today_date_scale or past_date_scale draws one day's date at a size of its
     own, every header has to lay out as tall as the tallest, or that day's first event starts
     lower than the others and, in grid view, the shared header row grows unevenly. Two
     invisible pseudo-elements in each header's number row carry the largest sizes: one is a
     line of text as tall as the larger of the scaled number and month, which also sets the
     row's baseline; the other, with the tile on, is a copy of the tile at the scaled size.
     The weekday row is held at the scaled weekday's height, and a weekday drawn smaller sits
     at its bottom, beside the number below it.

     A minimum height on the header was tried first and missed: a month larger than the
     number, or a weather badge, made today's header taller anyway, because the height a
     header needs depends on everything in its baseline row, not on two font sizes. Text
     struts in that row are measured by the same rules as the text itself.

     Pseudo-elements rather than elements: they add no node, so the grid's structure
     observers never see them. With no scale set, --calendar-card-date-strut is unset, the
     content is none, nothing is generated and the header draws as it always has. */
  .column-date-content::before,
  .column-date-content::after {
    content: var(--calendar-card-date-strut, none);
    grid-area: day;
    justify-self: start;
    width: 0;
    visibility: hidden;
    line-height: 1;
    pointer-events: none;
  }

  .column-date-content::before {
    font-size: var(--calendar-card-date-text-strut-size);
  }

  .column-date-content::after {
    content: none;
  }

  /* The tile's copy, sized and centered as the tile is (.day.today-tile), with the other
     days' boxes below reserving their height in the same way. */
  .column-date-content.with-today-tile::before {
    display: flex;
    align-items: center;
    min-height: 1.2em;
  }

  .column-date-content.with-today-tile::after {
    content: var(--calendar-card-date-strut, none);
    font-size: var(--calendar-card-date-day-strut-size);
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: 1.2em;
    margin: 0;
  }

  @supports (text-box: trim-both cap alphabetic) {
    .column-date-content.with-today-tile::after {
      display: block;
      align-content: center;
      text-box: trim-both cap alphabetic;
    }
  }

  .column-date-content .weekday {
    grid-area: weekday;
    /* end only while a scale is set (dateStrutProperties); otherwise the header's baseline
       alignment, which keeps the weekday where it has always been beside a tall icon. */
    align-self: var(--calendar-card-date-weekday-align, auto);
  }

  .column-date-content .day {
    grid-area: day;
  }

  /* With the tile configured, every other day's number sits in a box as tall as the tile,
     centered in it as the tile centers its own, so the numbers stay level across the
     columns and every column's first event starts on the same line. Without it, today's
     header alone grew by the tile and pushed its column (and in grid, the shared header row)
     down. The tile itself is left out, so it keeps its own layout, which centers the digits
     (above).

     Here the tile also drops the margins it has in the list. Their air sat between the
     weekday and the tile on top of the row gap, and the box every other day reserves had to
     match it, which left those numbers about 14px below their weekdays at the default size.
     Flush, the tile is about 4px under the weekday and the other numbers about 10px, a
     middle ground the maintainer chose over letting the tile overflow its row: that brought
     the numbers up to where they sit without a tile, but left the tile nearly
     touching the weekday. Flush also means flush left, as a column's date is. */
  .column-date-content.with-today-tile .day:not(.today-tile) {
    display: flex;
    align-items: center;
    min-height: 1.2em;
  }

  .column-date-content .day.today-tile {
    margin: 0;
  }

  .column-date-content .month {
    grid-area: month;
  }

  /* Inline today indicator shares the weekday grid cell rather than adding a
   * leading track that would offset the day number. The container class reserves
   * exactly the indicator size plus the 4px gap. */
  .column-date-content .today-indicator-container.inline {
    grid-area: weekday;
    justify-self: start;
    align-self: center;
    z-index: 3;
  }

  .column-date-content.with-today-indicator .weekday {
    padding-inline-start: calc(var(--calendar-card-today-indicator-size, 6px) + 4px);
  }

  /* The weather badge starts immediately after the month on the second row.
   * Starting it in the flexible third track keeps it attached to its own date
   * instead of drifting toward the next column. It truncates instead of wrapping
   * so header height remains stable. */
  .column-date-content .weather {
    grid-area: weather;
    justify-self: start;
    align-self: baseline;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Column separators sit under the header because the grid gap already
   * separates days horizontally. The rule is drawn inside the header-to-events gap the
   * header's own padding already supplies, centered in it, and takes no room of its own:
   * pulled up by half the gap and half its width, it hands back the rest below, so the
   * three add up to nothing and the events stay where they are with the rule off. The
   * width comes from the element's own style (renderSharedDayHeader), because a border
   * is the one thing here no CSS can measure. Until v6 the rule sat below the gap with
   * a second gap after it, so turning it on moved every event down by the gap and the
   * rule's width. */
  .column-header-separator {
    --rule-gap: var(--calendar-card-column-header-gap, 8px);
    --rule-width: var(--calendar-card-column-header-separator-width, 0px);
    margin-top: calc(var(--rule-gap) / -2 - var(--rule-width) / 2);
    margin-bottom: calc(var(--rule-gap) / 2 - var(--rule-width) / 2);
  }

  /* Under a header that washes, the rule stands over the wash (THE DAY'S WASH), as the lines
     between lanes do; positioned without an offset, it moves nothing. */
  .column-day-header.day-add-button ~ .column-header-separator {
    position: relative;
  }

  /* Week numbers occupy the grid's own band row. Every column emits the cell and
   * hides non-starts, so the band is one uniform height across the card and the
   * weekday rows cannot stagger. Keeping the cell here rather than inside the day
   * column is what gives a day separator a row boundary to stop at.
   *
   * The gap to the weekday below lives on this cell rather than on the grid's
   * row-gap: a row-gap would still apply when the band row is empty and would
   * push every header down 2px on cards with week numbers off. */
  .column-grid > .column-week-number {
    justify-self: start;
    margin-bottom: 2px;
  }

  /* The day headers stay at the top of the scrolling events area while the events scroll under
     them, marked on the grid with data-pinned while they take at most two thirds of it (headPin
     in utils/head-pin.ts). A sticky header sticks only within its own day column, which is why a
     pinned grid stretches its columns to the row: top-aligned, a quiet day's header would let go
     where its short column ends. Nothing in a column draws its own height, so the stretch moves
     nothing. The week numbers above scroll away: they sit in a row of their own, which only an
     offset measured from content could keep above the headers.

     z-index 1 lifts a header over the events, which are positioned but take no z-index. Its
     ground (Pinned rows) is drawn by ::before, under everything in it, and a day-add header's
     wash (THE DAY'S WASH) lies over the ground on ::after. Its own background is cleared. */
  .column-grid[data-pinned] > .day-column {
    align-self: stretch;
  }

  .column-grid[data-pinned] > .day-column > .column-day-header {
    position: sticky;
    top: 0;
    z-index: 1;
    background-color: transparent;
  }

  .column-grid[data-pinned] > .day-column > .column-day-header::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
  }

  /* An event that takes focus, or that a search rings, is brought into view below the pinned
     headers rather than under them; the card writes their height on the area. */
  .column-grid[data-pinned] .column-events * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  .column-events {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  /* event_gap in column view. A gap rather than a margin on each event, so it falls only
     between two events, never above the first or below the last. */
  .column-events.with-event-gap {
    row-gap: var(--calendar-card-event-gap);
  }

  /* Column event rows already include their 12px trailing gutter. Countdown
   * and progress elements add another 12px inside .time, so zero that extra
   * margin only in column view where right alignment makes it visible. */
  .column-events .time-countdown,
  .column-events .progress-bar {
    margin-inline-end: 0;
  }

  /* The countdown in column view. Stays inline with the time, marked off with a
     middot; a row of its own was rejected because every other row leads with an icon and
     a bare text row reads as one that lost its icon. Stays a flex row -- inline flow
     would stack .time-actual and the countdown and drop align-items. Pinned in
     stylesheet.test.ts.

     These rules now serve only the leftover case. Normally the countdown moves *into* the
     time text in this view, through countdownPlacement: 'text' and the .time-text wrapper
     beside .time-actual, and everything about how it wraps, where its separator sits and
     what it aligns against lives in that block -- read it first. The leftover case is
     show_time off with a countdown on, where there is no time text to fold into and the
     countdown is still a trailing <div>: the empty .time-actual collapses to nothing and
     the countdown sits one column-gap in.

     The padding and .time-actual's matching negative margin are a hanging indent, so a
     wrapped countdown lands under the time text rather than under the icon -- the middot
     sits directly below the first digit of 16:00. The icon is nested inside .time-actual
     rather than being a child of .time, so the negative margin goes on that wrapper: its
     margin box collapses to zero width, the icon still paints in the gutter, and every
     wrapped line starts at the padding edge where the time text begins.
     .time-location .event-weather carries the same pair for the same reason.

     box-sizing is not optional here: .time declares width: 100%, so with the inherited
     content-box the padding would be added *outside* that and overflow the column.

     white-space below releases the nowrap the list view sets, and it is the indent's own
     bill being paid: reserving the gutter costs the wrapped countdown 18px of the line it
     lands on, and a nowrap box cannot give that back. The nowrap existed to stop the
     separator being orphaned at the end of a line, and the word joiner in the folded
     separator's own content does that job properly. Scoped to the column, so the list
     view keeps its single line. */
  .column-events .time,
  .lane-matrix .time {
    justify-content: flex-start;
    box-sizing: border-box;
    column-gap: 4px;
    padding-inline-start: calc(var(--calendar-card-icon-size-time, 14px) + 4px);
  }

  .column-events .time-actual,
  .lane-matrix .time-actual {
    margin-inline-start: calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px));
  }

  /* Inside List's day-table cell, WebKit's intrinsic sizing pass under-measures .time-actual by a
     few pixels when it holds a folded countdown, wrapping the countdown onto a second line even in
     a wide lane. Letting a non-empty .time-actual fill the .time row keeps wide lanes on one
     line while :empty collapses to zero when show_time is false (backlog item 841). */
  .lane-matrix .time-actual:not(:empty) {
    flex: 1 1 auto;
  }

  .lane-matrix .time-actual > .now-time {
    min-width: 0;
    flex: 1 1 auto;
  }

  /* anywhere, not break-word: a countdown word breaks only where it cannot fit a line of its
     own, and it stops holding the row at its own width. .time-actual is a flex item at
     min-width: auto, so an unhyphenated "tomorrow" otherwise stood out of an 80px column. The
     time and its dot still hold the row, so the dot never has to be broken off it. */
  .column-events .time-countdown,
  .lane-matrix .time-countdown {
    margin-inline-start: 0;
    text-align: start;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* List lanes use td.event inside .lane-matrix, so when show_time is false the trailing-countdown
     rule (specificity 0,4,1) must be overridden at higher specificity (backlog item 841). */
  .lane-matrix td.event .time-location > .time > .time-countdown {
    flex-shrink: 1;
    margin-inline-end: 0;
    overflow-wrap: anywhere;
    text-align: start;
  }

  /* Generated, not baked into the strings: the countdown is translated into 35 languages
     and every one would then carry the punctuation in list view too. .time's column-gap
     supplies the leading space; this matches it, so the middot is spaced equally on both
     sides. Inside the nowrap box, so the separator travels with the phrase instead of
     being orphaned at the end of the line.

     4px, down from the 8px this and the column-gap above both inherited from .time, and
     now matching the weather row's separator gutter.

     overflow-wrap reaches the folded separator too, whose content and margin above win on
     specificity: the countdown's anywhere stops at it, or a narrow line could break between
     the word joiner and the dot and start with the dot. Firefox hyphenates a run between
     spaces as one word, and only where all of it allows hyphenation, so the countdown's
     first word, behind the zero-width space, also stops the word before the dot hyphenating
     there ("Ganztägig" before "morgen"). */
  .column-events .time-countdown::before,
  .lane-matrix .time > .time-countdown::before {
    content: '·';
    margin-inline-end: 4px;
    overflow-wrap: normal;
  }

  /* A badge row wraps, so a time text with no room beside the pill moves under it. Where that
     text is the countdown alone, as for a single-day all-day event, the countdown also gives up
     its boxes, so the dot and the words become items of the row: the words move under the pill
     while the dot ends the pill's line, "[ALL DAY] ·" / "tomorrow". Squeezed beside the pill it
     broke as "to-mor-row", and moved whole it would have led with the dot. A multi-day event's
     time text starts with its end ("until Saturday, Jun 20"), which the dot follows, so it keeps
     its boxes and moves under the pill whole: given up, its words and the dot became items of
     their own, and the dot could start a line. :first-child tells the two apart, because that
     end is a span of its own ahead of the countdown. The indent moves to the icon, so the
     wrapped line starts under the pill.

     Every badge row caps the pill at its line less its own 5px margin, the only part of it
     outside its border box, so a pill wider than the space beside the clock is cut short there
     rather than wrapping below the clock and leaving it alone on a line. Where the time text is
     the countdown alone, the pill also leaves room for 0.5em of dot and the dot's 4px, or a
     pill clamped to the line would push the dot onto the next line alone.

     time_position: title folds the countdown into the time text in list view as well, so its
     badge rows take the same rules there. Unwrapped, the pill and the countdown's longest word
     set the width the time's box could not go below, side by side: on a 240px list card the
     title kept a few pixels and the pill was cut short anyway. */
  .column-events .time-actual:has(> .allday-badge + .time-text),
  .lane-matrix .time-actual:has(> .allday-badge + .time-text),
  .time-beside-title .time-actual:has(> .allday-badge + .time-text) {
    flex-wrap: wrap;
    margin-inline-start: 0;
  }

  .column-events .time-actual:has(> .allday-badge + .time-text) > ha-icon,
  .lane-matrix .time-actual:has(> .allday-badge + .time-text) > ha-icon {
    margin-inline-start: calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px));
  }

  .column-events .time-actual:has(> .allday-badge + .time-text) > .allday-badge,
  .lane-matrix .time-actual:has(> .allday-badge + .time-text) > .allday-badge,
  .time-beside-title .time-actual:has(> .allday-badge + .time-text) > .allday-badge {
    max-width: calc(100% - 5px);
  }

  .column-events
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge,
  .lane-matrix
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge,
  .time-beside-title
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge {
    max-width: calc(100% - 9px - 0.5em);
  }

  .column-events .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child),
  .column-events .time-actual .allday-badge + .time-text > .time-countdown:first-child,
  .lane-matrix .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child),
  .lane-matrix .time-actual .allday-badge + .time-text > .time-countdown:first-child,
  .time-beside-title .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child),
  .time-beside-title .time-actual .allday-badge + .time-text > .time-countdown:first-child {
    display: contents;
  }

  /* Vertical day, week, or month rule in the gap between columns. Variable
   * geometry is set inline per boundary. Stretch makes every rule match the
   * row height instead of the following day's content height; start alignment
   * lets the inline margin pull the fixed-width rule into the gutter. */
  .column-separator {
    align-self: stretch;
    justify-self: start;
    pointer-events: none;
  }

  /* ===== LANES IN LIST AND COLUMN VIEW =====

     With lanes on, each calendar, or each lane an entry's lane names, keeps a fixed place in
     every day: a column beside the dates in list view, a row across the days in column view.
     Grid view divides its hours instead and draws no header (see Grid view).

     A lane's header is its label, the picture, icon or text its events carry, or its initial in
     a circle of its color where it has none, then its name. The name is what a screen reader
     reads, and each event in the lane is described by it; the label is for the eye. Where a
     header narrows the name goes first and then the label, by container queries on the header
     itself, so lanes are told apart for as long as anything fits. */
  .lane-header {
    container-type: inline-size;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    overflow: hidden;
    font-size: var(--calendar-card-font-size-weekday);
    font-weight: 500;
    line-height: 1.2;
    color: var(--primary-text-color);
  }

  /* As tall as a picture whatever the label, so an icon, an emoji or a letter sits on the line a
     picture's center does, and every name in the row starts at one height. */
  .lane-label {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 2px;
    max-width: 100%;
    min-height: 2.25em;
  }

  /* A picture is drawn round, as a face over a lane reads, with no ring: the card draws none
     around a picture or a face on its own surfaces. */
  .lane-label > .label-image,
  .lane-initial {
    width: 2.25em;
    height: 2.25em;
    margin: 0;
    border-radius: 50%;
  }

  .lane-label > .label-image {
    object-fit: cover;
  }

  .lane-label > .label-icon {
    --mdc-icon-size: 1.75em;
    margin: 0;
    color: var(--calendar-card-lane-accent);
  }

  .lane-label > .calendar-label {
    margin: 0;
    font-size: 1.25em;
  }

  .lane-initial {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background-color: var(--calendar-card-lane-accent);
    color: var(--text-primary-color, #fff);
    font-weight: 600;
  }

  /* Two letters of a wide script, at the size an avatar draws them, 38 of a circle's 44 parts
     (todos/avatar.ts › renderAvatar), in a circle as large as any other lane's. */
  .lane-initial.lane-initial-wide {
    width: calc(2.25em * 44 / 38);
    height: calc(2.25em * 44 / 38);
    font-size: calc(1em * 38 / 44);
  }

  .lane-name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A header hides only a label too wide for it, and a name only a name too long for it, so
     both cut along the inline axis alone, and the marks Thai sets above and below a name are
     drawn whole; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .lane-header {
      overflow-x: clip;
      overflow-y: visible;
    }

    .lane-name {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  @container (max-width: 56px) {
    .lane-name {
      display: none;
    }
  }

  @container (max-width: 20px) {
    .lane-label {
      display: none;
    }
  }

  /* A press on a lane's part of a day, where it adds an event in the lane's calendar or runs the
     day's tap, washes that part, as a press on a day washes its date (THE DAY'S WASH). Laid as an
     image, over whatever ground the part has. */
  .lane-cell[data-add-pressed] {
    --calendar-card-lane-wash: ${WASH_GROUND};
    background-image: linear-gradient(
      var(--calendar-card-lane-wash),
      var(--calendar-card-lane-wash)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .lane-cell[data-add-pressed] {
      --calendar-card-lane-wash: rgba(128, 128, 128, 0.16);
    }
  }

  /* ----- List view: a column per lane -----

     One grid: the date column, then a column per lane, its tracks written inline. The row naming
     the lanes and each day are subgrids across it, so every day's lanes stand under their headers
     and a day's row is as tall as its fullest lane. The rules between days, weeks and months
     span the whole row, as in the plain list.

     Side by side the lanes share the width. Where they scroll (lane-matrix-scrolls), each keeps
     min_lane_width and the events area scrolls sideways under the dates, which stay at its
     start, and under the row naming the lanes, which stays at its top while the area scrolls
     down; the card carries lanes-scroll then. */
  .lane-matrix {
    display: grid;
    column-gap: var(--calendar-card-lane-gap);
    align-items: stretch;
  }

  .lane-matrix-scrolls {
    min-width: min-content;
  }

  .lane-matrix > .lane-heads,
  .lane-matrix > .lane-day {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
  }

  .lane-matrix > .separator,
  .lane-matrix > .week-separator,
  .lane-matrix > .month-separator,
  .lane-matrix > .week-row-table {
    grid-column: 1 / -1;
  }

  /* A rule between days stretches to its row, from its start margin to the last lane's end, as the
     band does; its plain-list width of 100% would run it past both by that margin. */
  .lane-matrix > .separator,
  .lane-matrix > .week-separator,
  .lane-matrix > .month-separator {
    width: auto;
  }

  /* Positioned and isolated for its band, which it draws under its headers ("The ledger"). */
  .lane-matrix > .lane-heads {
    grid-row: 1;
    position: relative;
    isolation: isolate;
    align-items: end;
    padding-block: var(--calendar-card-lane-band-pad-top) var(--calendar-card-lane-band-pad-bottom);
  }

  /* As tall as the headers, so where the lanes scroll it covers them as they pass the dates. */
  .lane-matrix > .lane-heads > .lane-corner {
    align-self: stretch;
  }

  /* The first week's number, over the dates in the row naming the lanes (renderLaneWeekNumber),
     placed outright as that row is. A date's width and inline paddings keep the date column as
     wide as it was and center the number over the dates; the bottom padding, the band's, sets it
     level with the names. A press beside it reaches the corner. It
     scrolls with the days, drawn over a pinned row as it leaves, and stays at the start while
     the lanes scroll. */
  .lane-matrix > .lane-week-number {
    grid-area: 1 / 1;
    position: relative;
    display: flex;
    align-items: flex-end;
    width: var(--calendar-card-date-column-width);
    padding-inline-start: 16px;
    padding-inline-end: max(0px, calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2));
    padding-bottom: var(--calendar-card-lane-band-pad-bottom);
    pointer-events: none;
  }

  .lane-matrix > .lane-week-number > .week-number {
    flex: none;
    margin-inline: auto;
    pointer-events: auto;
  }

  .lane-matrix-scrolls > .lane-week-number {
    position: sticky;
    inset-inline-start: 0;
    z-index: 3;
  }

  .lane-matrix > .lane-heads[data-pinned] + .lane-week-number {
    z-index: 3;
  }

  /* Each day keeps the space after it a day table keeps, the last one too, so the lines down the
     lanes end that far under the last event, as they start that far over the first. */
  .lane-matrix > .lane-day {
    margin-bottom: var(--calendar-card-day-spacing);
  }

  /* The date stays as tall as its row, as a list's date cell does, and its content moves inside
     it for date_vertical_alignment (see the date column's comment). It keeps 8px inside the band's
     edge, which starts 8px in, and 8px from the line beside the dates (the ledger, below), so it
     stands in the middle between them, as an event keeps 8px from every line. */
  .lane-matrix > .lane-day > .date-column {
    display: flex;
    flex-direction: column;
    justify-content: var(--calendar-card-lane-date-justify, center);
    --date-pad-start: 16px;
    --date-pad-end: max(0px, calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2));
    --date-anchor-edge: calc(var(--day-anchor-start, 8px) - var(--date-pad-start));
    --date-room: calc(
      var(--date-pad-end) +
        max(
          0px,
          (var(--calendar-card-lane-gap) - max(1px, var(--calendar-card-lane-separator-width))) /
            2 - 1px
        )
    );
  }

  .lane-matrix > .lane-day > .date-column > .day-anchor {
    --date-pad-start: var(--day-anchor-start, 8px);
    --date-pad-end: var(--day-anchor-end, 12px);
    --date-marker-edge: var(--date-anchor-edge);
  }

  .lane-matrix > .lane-day > .lane-cell {
    min-width: 0;
  }

  /* What belongs to no lane, the "No events" notice, runs across them all; on a day whose lanes
     are all empty it lies over them and lets a press through to the lane under it. */
  .lane-matrix > .lane-day > .date-column {
    grid-area: 1 / 1;
  }

  .lane-matrix > .lane-day > .lane-across {
    grid-row: 2;
    grid-column: 2 / -1;
  }

  .lane-matrix > .lane-day > .lane-over {
    grid-row: 1;
    pointer-events: none;
  }

  /* A day with nothing in any lane says so quietly: its words alone, without the accent bar or
     the tint an event row has, since the notice is no event and belongs to no lane's color. The
     same in Columns' lanes below. A row of an event whose lane is not drawn keeps its look. */
  .lane-matrix > .lane-day > .lane-across .event:has(.empty-day-title),
  .column-grid.with-lanes .column-lanes > .lane-across .event:has(.empty-day-title) {
    background-color: transparent !important;
  }

  .lane-matrix > .lane-day > .lane-across .event:has(.empty-day-title) > .event-accent-bar,
  .column-grid.with-lanes
    .column-lanes
    > .lane-across
    .event:has(.empty-day-title)
    > .event-accent-bar {
    display: none;
  }

  /* While the lanes scroll, the notice keeps beside the dates rather than sliding under them with
     the lanes, and no wider than what the events area shows beside them, short of the fade at its
     edge (data-lanes-beyond below), so a long text wraps there, and clear of the fade beside the
     dates once lanes lie under them. The card writes where the dates end and how wide the area is
     (_pinLaneNotice). */
  .lane-matrix-scrolls > .lane-day > .lane-over > .day-table {
    position: sticky;
    inset-inline-start: calc(
      var(--calendar-card-lane-date-end, 0px) +
        max(var(--calendar-card-lane-gap), var(--calendar-card-lane-notice-fade, 0px))
    );
    width: max-content;
    max-width: calc(
      var(--calendar-card-lane-room, 100%) - var(--calendar-card-lane-date-end, 0px) - max(
          var(--calendar-card-lane-gap),
          var(--calendar-card-lane-notice-fade, 0px)
        ) - var(--calendar-card-lane-fade, 48px)
    );
  }

  /* While the lanes scroll, the dates stay at the area's start on their own ground, and the
     events area takes the sideways scroll: one scroller for both directions, so the dates stay
     put across it and the header row up it. The area fades at the edge more lanes lie past,
     which the card marks as the area scrolls. */
  ha-card.lanes-scroll .content-container {
    overflow-x: auto;
  }

  /* Crammed Columns keep each day at min_day_width and the events area scrolls them sideways
     (backlog item 663): one scroller for both directions, so the day headers it pins stay pinned.
     A row's name stays at the area's start on the paper it stands on, so each row is still named
     beside whichever days are in view. */
  ha-card.days-scroll .content-container {
    overflow-x: auto;
  }

  /* As wide as its tracks, not the area: a sticky row name or hour axis stays inside the grid's
     box, which would otherwise end at the area's width and take them along past it. */
  ha-card.days-scroll .column-grid,
  ha-card.days-scroll .grid-container {
    min-width: min-content;
  }

  /* Crammed Columns' lanes keep their names at the start, as List's dates stay while its lanes
     scroll: each name down its whole row on the paper it stands on, reaching over the strip
     beside it to the rail, which it carries in place of the rail that would scroll away, its name
     where it stood. A corner over the band carries the band's start, the header row's half
     sticking with the day headers while they are pinned. Names and corners take a press, which
     reaches no day they cover (Activation.OFF_DAYS). One rung each, from the bottom: the names over
     the days, the lines between lanes over the names, the pinned band over both, the pinned week
     numbers and day headers over the band and a day's overdue entry over its header (Columns'
     band), and the corner over all. */
  ha-card.days-scroll .column-grid.with-lanes {
    --calendar-card-lane-gutter-half: calc(0.5 * (var(--calendar-card-column-gap) + 1px));
  }

  ha-card.days-scroll .column-grid.with-lanes > .lane-rail {
    display: none;
  }

  ha-card.days-scroll .column-grid.with-lanes > .lane-header {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
    align-self: stretch;
    margin-inline-end: calc(-1 * var(--calendar-card-lane-gutter-half));
    padding-inline-end: calc(var(--calendar-card-lane-gutter-half) - 1px);
    border-inline-end: 1px solid var(--calendar-card-lane-head-rule);
    background-color: var(--calendar-card-lane-paper);
  }

  ha-card.days-scroll .column-grid.with-lanes > .lane-rule {
    position: relative;
    z-index: 2;
  }

  /* Out over the strip to where the rail runs below, as List's corner reaches. */
  .column-grid.with-lanes > .lane-corner {
    grid-column: 1;
    align-self: stretch;
    margin-inline-end: calc(-1 * var(--calendar-card-lane-gutter-half));
    position: sticky;
    inset-inline-start: 0;
    z-index: 6;
    background-color: var(--calendar-card-lane-band);
  }

  /* The week numbers' row, up into the grid's top padding as the band reaches. */
  .column-grid.with-lanes > .lane-corner-week {
    grid-row: 1;
    margin-block-start: calc(-1 * (var(--calendar-card-lane-band-pad-top) + 1px));
    border-start-start-radius: var(--calendar-card-lane-band-radius);
  }

  /* The headers' row, down by the band's rule into the first lane's row. */
  .column-grid.with-lanes > .lane-corner-head {
    grid-row: 2;
    margin-block-end: -1px;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
  }

  /* Pinned with the band, each where its row stays (Columns' band), and like the band its gray over
     the ground the pinned rows take (Pinned rows), so the day headers pass under an opaque corner
     as the days scroll sideways: none where the area has not scrolled, the card's own background
     once it has, or always without scroll timelines. */
  .column-grid.with-lanes[data-pinned] > .lane-corner-week {
    top: 0;
  }

  .column-grid.with-lanes[data-pinned] > .lane-corner-head {
    top: calc(
      var(--calendar-card-lane-band-pad-top) + 1px +
        var(--calendar-card-pinned-week-row-height, 0px)
    );
  }

  .column-grid.with-lanes[data-pinned] > .lane-corner {
    background-color: var(--calendar-card-background-color, var(--card-background-color));
    background-image: linear-gradient(
      var(--calendar-card-lane-band),
      var(--calendar-card-lane-band)
    );
  }

  @supports (animation-timeline: scroll()) {
    .column-grid.with-lanes[data-pinned] > .lane-corner {
      background-color: transparent;
      animation: calendar-card-pinned-ground linear both;
      animation-timeline: scroll(nearest block);
      animation-range: 0px 1px;
    }
  }

  .lane-matrix-scrolls > .lane-day > .date-column,
  .lane-matrix-scrolls > .lane-heads > .lane-corner {
    position: sticky;
    inset-inline-start: 0;
    z-index: 2;
    background-color: var(--calendar-card-background-color, var(--card-background-color));
  }

  .lane-matrix-scrolls > .week-row-table .week-number-cell,
  .lane-matrix-scrolls > .month-separator-labeled > .month-separator-label {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
  }

  /* A title keeps room at its inline edges for marks that lean past it (see Marks above and below
     the line), which past the last lane the scrolling events area turned into scroll range of its
     own, and a fade left over the last lane until that room too had scrolled by. Cut where the
     lanes end, as the area's overflow-x: hidden cuts it in every layout that does not scroll.
     Behind the same gate as the boxes below that cut one axis, so a browser it leaves out draws as
     it always did, and with no hidden overflow outside it: that would make the matrix a scroll
     container, and the dates and the notice would stick to it rather than to the area. Without the
     gate the 2px still scroll, as they always did.

     Cut in both axes, though only the inline one has anything to cut: nothing reaches past the
     matrix's top or bottom, and the area clips there itself. Safari on iOS draws a sticky box a few
     pixels off, a different amount each frame, while the area scrolls and a box between them clips
     one axis alone, so a clip on the inline axis alone shook the row naming the lanes until the
     scroll stopped (backlog item 730). Under a clip in both axes it holds the row still. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .lane-matrix-scrolls {
      overflow: clip;
    }
  }

  /* The area's first 8px, where nothing starts (the band, the dates and the days' rules all begin
     past it), is cut while the lanes scroll, so a day's rule scrolled under the dates never shows
     before the band's rounded start. The area fades at its end while more lanes lie past it
     (data-lanes-beyond), and past the dates while some lie under them (data-lanes-before). */
  ha-card.lanes-scroll .content-container {
    /* The card narrows it to a third of what the dates leave on a narrow card (_pinLaneNotice). */
    --calendar-card-lane-fade: 48px;
    --calendar-card-lane-mask-way: to right;
    --calendar-card-lane-fade-before: #000;
    --calendar-card-lane-fade-beyond: #000;
    -webkit-mask-image: linear-gradient(
      var(--calendar-card-lane-mask-way),
      transparent 8px,
      #000 8px,
      #000 var(--calendar-card-lane-fade-start, 8px),
      var(--calendar-card-lane-fade-before) var(--calendar-card-lane-fade-start, 8px),
      #000 calc(var(--calendar-card-lane-fade-start, 8px) + var(--calendar-card-lane-fade)),
      #000 calc(100% - var(--calendar-card-lane-fade)),
      var(--calendar-card-lane-fade-beyond)
    );
    mask-image: linear-gradient(
      var(--calendar-card-lane-mask-way),
      transparent 8px,
      #000 8px,
      #000 var(--calendar-card-lane-fade-start, 8px),
      var(--calendar-card-lane-fade-before) var(--calendar-card-lane-fade-start, 8px),
      #000 calc(var(--calendar-card-lane-fade-start, 8px) + var(--calendar-card-lane-fade)),
      #000 calc(100% - var(--calendar-card-lane-fade)),
      var(--calendar-card-lane-fade-beyond)
    );
  }

  ha-card.lanes-scroll .content-container:dir(rtl) {
    --calendar-card-lane-mask-way: to left;
  }

  ha-card.lanes-scroll .content-container[data-lanes-before] {
    --calendar-card-lane-fade-before: transparent;
    --calendar-card-lane-notice-fade: var(--calendar-card-lane-fade);
  }

  ha-card.lanes-scroll .content-container[data-lanes-beyond] {
    --calendar-card-lane-fade-beyond: transparent;
  }

  /* The row naming the lanes stays at the top of a scrolling events area (head-pin.ts). */
  .lane-matrix > .lane-heads[data-pinned] {
    position: sticky;
    top: 0;
    z-index: 3;
    background-color: var(--calendar-card-background-color, var(--card-background-color));
  }

  .lane-matrix:has(> .lane-heads[data-pinned]) .lane-cell * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  /* ----- Column view: a row per lane -----

     A track at the start names each lane's row, its width written inline. Each day column spans
     the day header's row and every lane's as a subgrid, so a lane's cells line up across the
     days, and a rule over each lane's row sets the lanes apart. */
  .column-grid.with-lanes > .day-column {
    display: grid;
    grid-template-rows: subgrid;
    align-content: start;
  }

  .column-grid.with-lanes .column-lanes {
    display: contents;
  }

  /* The header and the rule under it share the day's first row, the header's (backlog item 514).
     Every lane's cell is placed in its own row, so an item left to auto-placement found no row
     free past the header's and the subgrid put it in the last: the rule was drawn in the last
     lane's row. The rule keeps the box it has in a single stack of events: as tall as nothing,
     standing at the row's end and centered in the gap the header's padding leaves there. */
  .column-grid.with-lanes > .day-column > .column-day-header,
  .column-grid.with-lanes > .day-column > .column-header-separator {
    grid-area: 1 / 1;
  }

  .column-grid.with-lanes > .day-column > .column-header-separator {
    align-self: end;
  }

  .column-grid.with-lanes > .lane-header,
  .column-grid.with-lanes .column-lanes > .lane-cell {
    padding-block: var(--calendar-card-lane-row-pad-top) var(--calendar-card-lane-row-pad-bottom);
  }

  /* A picture's edge and a lane's first event start level: the top of a tinted event, or of an
     untinted one's accent bar, which stands 2px in (.event-first > .event-accent-bar). Only a
     tint writes the bar's inset. Its start takes what the rail's gutter adds at its end, so a
     picture and a name stand in the middle between the band's edge and the rail, as List's dates
     do. */
  .column-grid.with-lanes > .lane-header {
    grid-column: 1;
    justify-content: flex-start;
    padding-top: calc(
      var(--calendar-card-lane-row-pad-top) +
        2px - min(var(--calendar-card-event-accent-bar-inset, 0px), 2px)
    );
    padding-inline-start: calc((var(--calendar-card-column-gap) - 1px) / 2);
  }

  /* The track is 72px, too narrow for many a name on one line, so a name takes two before it is
     cut short, broken between words where it can be: "Trash pickup" whole rather than
     "Trash pic…". */
  .column-grid.with-lanes > .lane-header > .lane-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    /* Room inside the clamp for marks above the first line, as a clamped title keeps; see "Marks
       above and below the line". */
    padding-top: 0.375em;
    margin-top: -0.375em;
    white-space: normal;
    text-align: center;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .column-grid.with-lanes .column-lanes > .lane-cell {
    min-width: 0;
  }

  /* A day's "No events" notice runs down every lane's row, over the empty cells, and lets a
     press through to the lane under it. */
  .column-grid.with-lanes .column-lanes > .lane-across {
    grid-row: 2 / -1;
    grid-column: 1;
    pointer-events: none;
  }

  /* ----- The ledger: band, lines and rail -----

     One language for both layouts, the matrix turned. The row across the top, the lanes' names in
     List and the days' dates in Columns, sits on a band of the card's own ground, closed by the
     card's header rule (the 18% one Grid and Month draw under their headers). A light line runs
     between two lanes, unbroken from the band to the last day (lane_separator_*, the card's rule
     between parts of one whole, as Month's cells and Grid's hour lines). A rail in the header
     rule's color stands between the row headers, List's dates and Columns' names, and the first
     lane or day. Days are ruled as they always were, by the day, week and month rules a card sets,
     or where it sets no day rule by a quiet one in the header rule's color (LANE_DAY_RULE).

     No line crosses the band: List's lines start under it, and Columns' day lines run down the
     lanes under it. Each line is an element of its own laid over the grid (renderLaneRules), so it
     runs the whole way through rather than a piece per day, and a day's rule, drawn later, crosses
     it. The lines sit in the middle of the gaps, so an event, its accent bar and a to-do's ring
     keep the same room from the line on either side of them.

     Beside the docked to-do sidebar, the band's corners are the sidebar blocks' (--todo-dock-radius,
     written on the dock; 10px elsewhere, the blocks' own at their default density). */
  .lane-matrix,
  .column-grid.with-lanes {
    --calendar-card-lane-paper: var(--calendar-card-background-color, var(--card-background-color));
    --calendar-card-lane-band: color-mix(
      in srgb,
      var(--primary-text-color) 3%,
      var(--calendar-card-lane-paper)
    );
    --calendar-card-lane-head-rule: color-mix(
      in srgb,
      var(--primary-text-color) 18%,
      var(--calendar-card-lane-paper)
    );
    --calendar-card-lane-band-radius: var(--todo-dock-radius, 10px);
    --calendar-card-lane-band-pad-top: 8px;
    --calendar-card-lane-band-pad-bottom: 8px;
    --calendar-card-lane-row-pad-top: 9px;
    --calendar-card-lane-row-pad-bottom: 8px;
    isolation: isolate;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .lane-matrix,
    .column-grid.with-lanes {
      --calendar-card-lane-band: transparent;
      --calendar-card-lane-head-rule: var(--divider-color);
    }
  }

  .lane-matrix {
    position: relative;
  }

  /* List's band: the row naming the lanes, from where the days' rules start to the card's end. */
  .lane-matrix > .lane-heads::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset-block: 0 1px;
    inset-inline: 8px 0;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    border-start-end-radius: var(--calendar-card-lane-band-radius);
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* One stroke over the whole band, including the sideways-sticky corner (z-index: 2).
     A stroke on each surface can overlap or snap to a different pixel under the week number. */
  .lane-matrix > .lane-heads::after {
    content: '';
    position: absolute;
    z-index: 3;
    inset-block-end: 0;
    inset-inline: 8px 0;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
    pointer-events: none;
  }

  /* Each line from the band's foot to the last day, in the middle of the gap before its lane. It
     starts a pixel up, under the band's rule, which is drawn over it, as Columns' rule takes the
     first pixel of the row under it: two edges that only met could round apart at a scale that
     is not whole, such as Safari's pinch zoom, and leave a pixel of paper between the rule and
     the lines. */
  .lane-matrix > :is(.lane-rule, .lane-rail) {
    position: absolute;
    grid-row: 2 / auto;
    inset-block: -1px 0;
    pointer-events: none;
  }

  .lane-matrix > .lane-rule {
    inset-inline-start: calc(
      -0.5 * (var(--calendar-card-lane-gap) + var(--calendar-card-lane-separator-width))
    );
    inline-size: var(--calendar-card-lane-separator-width);
    background-color: var(--calendar-card-lane-separator-color);
  }

  .lane-matrix > .lane-rail {
    inset-inline-start: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: 1px;
    background-color: var(--calendar-card-lane-head-rule);
  }

  /* The days' rules are drawn over the lines between lanes, as they cross them, and over the
     dates' ground while the lanes scroll, so they still run the card's whole width. */
  .lane-matrix > :is(.separator, .week-separator, .month-separator, .week-row-table) {
    position: relative;
    z-index: 2;
  }

  /* A lane's events keep 8px from the line on either side, half the gap and this, as Columns'
     keep from the lines above and below their row (--calendar-card-lane-row-pad-*, less the
     line itself). The start keeps more where a to-do's ring reaches past an accent bar
     (--calendar-card-lane-start-room, which the to-do file sets). */
  .lane-matrix > .lane-day > .lane-cell {
    padding-inline: calc(
        8px + var(--calendar-card-lane-start-room, 0px) - (var(--calendar-card-lane-gap) - 1px) / 2
      )
      calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2);
  }

  /* The last lane has no line after it: its events end where the band and the toolbar do. Its
     header moves its middle as far as that moves the events'. */
  .lane-matrix > .lane-day > .lane-cell:not(:has(~ .lane-cell)) {
    padding-inline-end: 0;
  }

  .lane-matrix > .lane-heads > .lane-header:last-child {
    padding-inline-start: calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2);
  }

  /* The first day keeps the room under the band's rule that every later day keeps under its own
     (day_spacing), so the page has one rhythm from the band down. On the date and on each lane's
     part rather than on the row, so the dates' ground covers it where the lanes scroll. */
  .lane-matrix > .lane-heads + .lane-day > *,
  .lane-matrix > .lane-heads + .lane-week-number + .lane-day > * {
    padding-top: var(--calendar-card-day-spacing);
  }

  /* While the lanes scroll under the dates, the dates' ground covers what passes under it,
     the lines included, down to the next date, and the rail stays with the dates. The corner
     over them carries the band's rounded start. Each date's ground
     reaches past the rows to the next date (its tail): under the date, and in the strip beside it
     that carries the rail. What stands between two dates, a rule, a week's row or a month's
     name, is drawn over that ground, as the next date is over the little the tail overshoots. */
  .lane-matrix-scrolls > .lane-rail {
    display: none;
  }

  .lane-matrix-scrolls > .lane-day > .date-column::before {
    content: '';
    position: absolute;
    inset-block: 100% calc(-1 * var(--calendar-card-lane-date-tail, 0px));
    inset-inline: 0;
    background-color: var(--calendar-card-lane-paper);
    pointer-events: none;
  }

  .lane-matrix-scrolls > .lane-day > .date-column::after {
    content: '';
    position: absolute;
    inset-block: 0 calc(-1 * var(--calendar-card-lane-date-tail, 0px));
    inset-inline-end: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
    box-sizing: border-box;
    border-inline-end: 1px solid var(--calendar-card-lane-head-rule);
    background-color: var(--calendar-card-lane-paper);
    pointer-events: none;
  }

  /* The first day's rail starts a pixel up, under the band's rule, as the lines do (above). The
     row naming the lanes stands over the dates for that, as it does while pinned, so the rule is
     drawn over that pixel. */
  .lane-matrix-scrolls > .lane-heads {
    z-index: 3;
  }

  .lane-matrix-scrolls > .lane-heads + .lane-day > .date-column::after,
  .lane-matrix-scrolls > .lane-heads + .lane-week-number + .lane-day > .date-column::after {
    inset-block-start: -1px;
  }

  /* The tail by what follows the day: its own day_spacing below it, then a day's rule and the
     day_spacing under it, a week's or a month's rule with the spacing either side (one and one and
     a half times day_spacing, SEPARATOR_SPACING), or a week's row. Half an em, or a name's line,
     over what a rule's width and a row's height can be, which the next date covers. */
  .lane-matrix-scrolls > .lane-day {
    --calendar-card-lane-date-tail: var(--calendar-card-day-spacing);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .separator) {
    --calendar-card-lane-date-tail: calc(2 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-separator) {
    --calendar-card-lane-date-tail: calc(3 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .month-separator) {
    --calendar-card-lane-date-tail: calc(4 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .month-separator-labeled) {
    --calendar-card-lane-date-tail: calc(4 * var(--calendar-card-day-spacing) + 2em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-row-table) {
    --calendar-card-lane-date-tail: calc(var(--calendar-card-day-spacing) + 2em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-row-table .month-separator-labeled) {
    --calendar-card-lane-date-tail: calc(var(--calendar-card-day-spacing) + 3.5em);
  }

  .lane-matrix-scrolls > .lane-heads > .lane-corner {
    margin-block: calc(-1 * var(--calendar-card-lane-band-pad-top))
      calc(-1 * var(--calendar-card-lane-band-pad-bottom));
  }

  .lane-matrix-scrolls > .lane-heads > .lane-corner::before {
    content: '';
    position: absolute;
    inset-block: 0 1px;
    inset-inline: 8px 0;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* And the strip beside it, up to where the rail runs below, so a header passing under the
     dates is cut where an event is. */
  .lane-matrix-scrolls > .lane-heads > .lane-corner::after {
    content: '';
    position: absolute;
    inset-block: 0 1px;
    inset-inline-end: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
    box-sizing: border-box;
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* Columns' band: the week numbers' row and the day headers', across the lane track and every
     day, under everything else in the grid. It reaches up into the grid's own top padding, so the
     dates keep the room from its top that List's pictures keep from List's, and down by its rule
     into the first lane's row, whose first pixel it takes as every other lane's rule takes its
     row's, so the first lane keeps the room under it the others do. The headers end the same room
     above that rule as List's names do (a header's padding, and the pixel the rule leaves). */
  .column-grid.with-lanes {
    padding-block-start: calc(var(--calendar-card-lane-band-pad-top) + 1px);
  }

  .column-grid.with-lanes > .day-column > .column-day-header {
    padding-bottom: calc(var(--calendar-card-lane-band-pad-bottom) + 1px);
  }

  .column-grid.with-lanes > .lane-band {
    grid-area: 1 / 1 / 3 / -1;
    align-self: stretch;
    margin-block-start: calc(-1 * (var(--calendar-card-lane-band-pad-top) + 1px));
    margin-block-end: -1px;
    z-index: -1;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    border-start-end-radius: var(--calendar-card-lane-band-radius);
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* While the day headers are pinned, the whole band stays at the top with them, as List's row
     naming the lanes does: the corner over the names, the week numbers and the dates, on the
     band's gray. The band itself sticks, on the ground the pinned rows take (Pinned rows), with
     its gray and rounded top corners laid over that ground by ::before, so what scrolls under it
     shows neither through the band nor beside its corners. The week numbers stick where their row
     starts under the band's top padding, and the day headers under them, by the week row's height,
     which the card measures and writes on the area (--calendar-card-pinned-week-row-height). The
     headers' own ground is cleared: the band under them is theirs, and the card's background on
     them turned the dates white once the band had scrolled away.

     One rung each, from the bottom: what scrolls (the lane names and the lines between lanes at
     2 at most), the band, the week numbers and the headers, a day's overdue entry over its header
     (the to-do stylesheet), and the corners. */
  .column-grid.with-lanes[data-pinned] > .lane-band {
    position: sticky;
    top: 0;
    z-index: 3;
    border-radius: 0;
  }

  .column-grid.with-lanes[data-pinned] > .lane-band::before {
    content: '';
    position: absolute;
    inset: 0;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    border-start-end-radius: var(--calendar-card-lane-band-radius);
    background-color: var(--calendar-card-lane-band);
  }

  .column-grid.with-lanes[data-pinned] > .column-week-number {
    position: sticky;
    top: calc(var(--calendar-card-lane-band-pad-top) + 1px);
    z-index: 4;
  }

  .column-grid.with-lanes[data-pinned] > .day-column > .column-day-header {
    top: calc(
      var(--calendar-card-lane-band-pad-top) + 1px +
        var(--calendar-card-pinned-week-row-height, 0px)
    );
    z-index: 4;
  }

  .column-grid.with-lanes[data-pinned] > .day-column > .column-day-header::before {
    background-color: transparent;
    animation: none;
  }

  /* A day header's rule (day_header_separator_width) stays at the header's foot, over the band,
     where it stands at rest: the band's foot less the pixel of the band's rule and the room the
     header's rule keeps below it. */
  .column-grid.with-lanes[data-pinned] > .day-column > .column-header-separator {
    position: sticky;
    top: calc(
      var(--calendar-card-pinned-head-height, 0px) - 1px - var(--rule-gap) / 2 - var(--rule-width) /
        2
    );
    z-index: 4;
  }

  .column-grid.with-lanes > :is(.lane-rule, .lane-rail) {
    pointer-events: none;
  }

  /* Each lane's line along the top of its row, across the lane track and every day. */
  .column-grid.with-lanes > .lane-rule {
    align-self: start;
    block-size: var(--calendar-card-lane-separator-width);
    background-color: var(--calendar-card-lane-separator-color);
  }

  /* The rail in the gutter before the first day, down every lane's row, drawn over the lanes'
     lines it crosses so their meeting is not darker than either. */
  .column-grid.with-lanes > .lane-rail {
    position: relative;
    z-index: 1;
    align-self: stretch;
    justify-self: start;
    inline-size: 1px;
    margin-inline-start: calc(-0.5 * (var(--calendar-card-column-gap) + 1px));
    background-color: var(--calendar-card-lane-head-rule);
  }

  /* The lines down the days start under the band's rule rather than on it, whose pixel the first
     lane's row lends the band, so where they meet is no darker than either. */
  .column-grid.with-lanes > :is(.lane-rail, .column-separator) {
    margin-block-start: 1px;
  }

  /* A day's header, its week's number and its lanes keep from the line on either side of the day
     the room an event keeps from a lane's line, 8px, and at the start what a to-do's ring reaches
     past an accent bar, so the date stays over the bars (--calendar-card-lane-start-room, as in
     List); the last day, beside no line, ends where the band and the toolbar do. */
  .column-grid.with-lanes > .day-column > .column-day-header,
  .column-grid.with-lanes > .day-column > .column-lanes > :is(.lane-cell, .lane-across) {
    padding-inline: calc(
        max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2)) +
          var(--calendar-card-lane-start-room, 0px)
      )
      max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2));
  }

  .column-grid.with-lanes > .day-column:not(:has(~ .day-column)) > .column-day-header,
  .column-grid.with-lanes
    > .day-column:not(:has(~ .day-column))
    > .column-lanes
    > :is(.lane-cell, .lane-across) {
    padding-inline-end: 0;
  }

  .column-grid.with-lanes > .column-week-number {
    margin-inline-start: calc(
      max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2)) +
        var(--calendar-card-lane-start-room, 0px)
    );
  }

  /* ===== GRID VIEW STYLES ===== */

  /* Same 16px inset as column view, and for the same reason: the axis gutter is the
     first track, so the card must supply the whole horizontal inset itself or the
     hour labels sit inboard of the title.

     Named rather than written twice, because the band rules below have to cancel it
     exactly. A literal repeated in three rules is a literal that drifts in two of them. */
  .calendar-card-pro.grid-view {
    --calendar-card-grid-inset: 16px;
    padding-inline: var(--calendar-card-grid-inset);
  }

  .calendar-card-pro.grid-view .card-header {
    margin-inline-start: 0;
  }

  /* The events area's clip, out at the card's inline start, so the now pill can reach into the
     card's padding beside the hour axis (.grid-now-pill). Its own padding stands for the card's,
     so nothing inside it moves, and nothing else in the grid draws there. Not while a crammed
     grid scrolls its days in the area, which would then scroll them under the padding. */
  .calendar-card-pro.grid-view:not(.days-scroll) .content-container {
    margin-inline-start: calc(-1 * var(--calendar-card-grid-inset));
    padding-inline-start: var(--calendar-card-grid-inset);
  }

  /* As in column view: the toolbar's 8px stands for the title's margin, gone here. */
  .calendar-card-pro.grid-view .card-toolbar {
    padding-inline-start: 0;
  }

  /* One grid for the whole view. The four rows -- week numbers, day headers, the
     all-day band, the time body -- all resolve against this single column template,
     which is what keeps the axis measuring the columns it is drawn beside. Laying the
     rows out independently is the classic way for an axis to end up a few pixels out.

     The body row takes its height from a custom property rather than from content,
     because a time axis has a height whether or not anything is scheduled. Under a
     fixed height the property is overridden with a share of the content area instead,
     down to a readable floor an hour, and nothing needs recomputing: every block inside is
     positioned as a percentage.

     The all-day row is auto and keeps its banners under any height, at most
     allday_band_max_rows rows of them, so only the hours give height back. */
  .grid-container {
    display: grid;
    grid-template-rows:
      auto auto auto
      var(--calendar-card-grid-body-height, 720px);
    width: 100%;
    /* Out to the card's edges and back in again, which nets to no change in where a
       track starts: width is 100% of the padded card, the padding restores the inset,
       and the border box lands exactly on the card's own edges.

       It was introduced so the band rules could reach the card's edges and they no longer
       do — they stop at the day tracks, where the hour rules stop. What it still buys is
       the cramp fallback: overflow-x: auto scrolls this element, so the inset has to be
       inside the scrollable area or a cramped grid scrolls within a 16px frame instead of
       edge to edge. Canceling the inset against the card rather than against this
       element's own padding is what would put it outside, which is 16px of phantom scroll
       nobody asked for.

       🚨 That is measured rather than reasoned, and the falsifier is cheap: deploy, open a
       card with more day columns than fit at min_days_fallback: cramp, narrow the window
       to a phone width, and read this element's clientWidth and its box against the card's.
       With the pair it spans the card; with both declarations zeroed it is inset 16px at
       each end and the scrolling strip is 32px narrower, while the columns and every track
       position stay exactly where they were. A run in which the two arms agree has not
       cramped -- check the scroll overflow is non-zero before believing either. */
    margin-inline: calc(-1 * var(--calendar-card-grid-inset));
    padding-inline: var(--calendar-card-grid-inset);
    --calendar-card-grid-event-gap: 1px;
    /* --calendar-card-grid-rule-width is NOT declared here. It is hour_line_width, and
       the renderer writes it on this element, because three declarations a long way apart
       have to agree on it: the gradients below paint the rule, .grid-boundary-body-end
       closes the body with one, and a block's clearance above has to clear one. A default
       here as well would be a fourth opinion and a literal duplicated in a file the
       renderer cannot see.

       It is deliberately NOT day_separator_width, which is the vertical rule between two
       days -- somebody widening those is asking for heavier day boundaries, not for
       twenty-four heavier hour lines. That is the whole reason the two are separate keys. */
  }

  /* A crammed grid keeps each day at min_day_width and the events area scrolls them sideways,
     as it scrolls crammed Columns (backlog item 663). The grid drops the margin and padding that
     reach the card's edges, which the area would clip on one side, so its tracks start where they
     do unscrolled. The hour axis stays at the start of the area on the card's own ground, so the
     hours stay readable beside whichever days are in view, with a corner over it in the head's
     rows and another in the band's, so the headers and banners scrolled past pass under it. Only
     where the axis is drawn (axis-pinned): without labels its track holds nothing to keep. The
     two corners meet rather than overlap, or a translucent ground would be laid twice.

     The axis and both corners stand a rung above the body's ladder (the closing rule at 3), and
     the pinned rows a rung above where they otherwise stand, so the hours scroll under the pinned
     band and head as they do in every grid, axis included. Inside a pinned row its corner is on
     that row's own ladder, above its headers or banners. */
  ha-card.days-scroll .grid-container {
    margin-inline: 0;
    padding-inline: 0;
  }

  ha-card.days-scroll .grid-container > .grid-axis,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    position: sticky;
    inset-inline-start: 0;
    z-index: 4;
    background-color: var(--calendar-card-background-color, var(--card-background-color));
  }

  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    content: '';
    grid-column: 1;
    /* Taking a press, which reaches no day: neither row carries one. */
    pointer-events: auto;
  }

  /* The head's rows, and the band's own below them. */
  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before {
    grid-row: 1 / -1;
  }

  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    grid-row: 3;
  }

  /* The pill's track sticks with the axis, drawn over it on the same rung. */
  ha-card.days-scroll .grid-container > .grid-now-pill-track {
    position: sticky;
    inset-inline-start: 0;
    z-index: 4;
  }

  ha-card.days-scroll .grid-container > .grid-allday-row[data-pinned] {
    z-index: 5;
  }

  ha-card.days-scroll .grid-container > .grid-head[data-pinned] {
    z-index: 6;
  }

  /* ----- Time axis ----- */

  .grid-axis {
    position: relative;
    box-sizing: border-box;
    /* Interpolated, not written out, because the width fitter subtracts exactly this
       padding before scaling its axis reservation by time_font_size and adds it back
       after -- padding is fixed where the labels are not. A literal here would be a
       second copy of a number that arithmetic elsewhere depends on matching, and the
       drift would show up as mis-fitted day columns rather than as a visible defect. */
    padding-inline: ${GRID_AXIS_PADDING_START_PX}px ${GRID_AXIS_PADDING_END_PX}px;
    /* Labels are clamped to their half-line inset below. This is still needed when a
       user makes the content area shorter than one line: the axis owns the clipping
       instead of extending the calendar beyond its configured height. */
    overflow: hidden;
  }

  .grid-axis-sizer {
    visibility: hidden;
    pointer-events: none;
    /* Size only the width. Stacking invisible labels otherwise adds scrollable overflow
       below a compressed time body even though the visible labels all fit inside it. */
    height: 0;
    overflow: hidden;
  }

  .grid-axis-sizer span {
    display: block;
    font-size: var(--calendar-card-font-size-time);
    line-height: 1;
    white-space: nowrap;
  }

  /* The renderer clamps top between half-line insets, so this centers on its rule while
     it fits and remains inside a compressed axis. Right-aligned against the gutter's
     inner edge, which is where the eye looks for a scale. */
  .grid-axis-label {
    position: absolute;
    top: clamp(0px, calc(var(--calendar-card-grid-axis-label-top) - 0.5em), calc(100% - 1em));
    inset-inline-end: 8px;
    font-size: var(--calendar-card-font-size-time);
    line-height: 1;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }

  /* Two repeating gradients rather than an element per slot: a week at a 15-minute
     resolution would otherwise cost several hundred empty divs. Each pattern starts at
     the next clock boundary rather than at the configured band edge, so a 06:30 band
     still rules whole hours at 07:00, 08:00 and onward.

     🚨 No opacity here, and its absence is load-bearing. These lines and the vertical day
     rules are one system in the reader's eye, so they have to carry the same ink, and an
     element opacity dims only one of the two. They carry the same ink at the shipped
     defaults, and each family now has its own option to say so: hour_line_color arrives
     here as --calendar-card-grid-rule-color, day_separator_color paints the verticals, and
     both ship var(--divider-color) at 75%. Dimming belongs in those defaults,
     where a user who supplies a color still gets exactly what they asked for -- an
     opacity here would halve theirs too, and it would halve only one of the two families.

     Before the split, the verticals and the horizontals were literally the same option,
     which guaranteed agreement and made disagreement impossible to ask for. Now agreement
     is a default rather than a mechanism: a user can rule the paper one gray and box the
     days in another, which is the point.

     The two patterns coincide exactly at the shipped slot_minutes: 60, and painting one
     pattern twice is NOT a no-op, because translucent ink composites. That is why the
     renderer sends --calendar-card-grid-slot-color as transparent whenever the slot is the
     hour; see renderRules for the measurement. Below the hour it sends the real color and
     the overlap is kept, so a rule that is both a slot boundary and an hour boundary reads
     heavier than one that is only a slot boundary. */
  .grid-rules {
    background-image: ${GRID_RULE_GRADIENTS};
    /* The topmost line of the body belongs to the band's lower frame rule, and this is
       what stops the gradient drawing it a second time. A band opening on the hour puts a
       gradient rule at 0%, exactly where that frame rule is, and translucent ink does not
       merge -- it composites, so the overlap paints darker than either and reads as a thin
       rule stacked on a thicker one.

       Masking rather than offsetting, and rather than insetting. A repeating gradient
       tiles in BOTH directions from its first stop, so an offset of one whole period is
       the same phase as none at all -- measured on the deployed build, an hour offset of
       6.666667% against a 6.666667% period still painted a rule at the top. Insetting the
       layer would work and would cost alignment: the percentages resolve against the
       painting box, so a box one pixel shorter puts every rule up to half a pixel out from
       the blocks it exists to align with. A mask changes no geometry at all.

       The prefixed form is for Chrome 117 to 119, which is inside grid view's floor -- the
       view already requires subgrid, which is Chrome 117, and unprefixed mask-image is
       Chrome 120. */
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    pointer-events: none;
  }

  /* ----- The grid's own rules -----

     🚨 Both families take their color from --calendar-card-grid-rule-paint, written
     inline by the renderer, rather than from an inline background-color. That is not
     indirection for its own sake: happy-dom's CSS value parser drops any declaration it
     cannot parse, and the shipped grid default is a color-mix(), so an inline
     background-color is stored as the empty string and every DOM assertion about a rule's
     color silently stops measuring anything. Custom properties are stored verbatim. The
     same trap is recorded on .grid-event for calc() containing var().


     One painting ladder, and every rung is load-bearing:

       .grid-weekend    plain grid item   the tints, behind everything
       .grid-today
       .grid-rules      plain grid item   the hour lines
       .grid-day-body   position relative the blocks, above all three (in .grid-day-plane)
       .grid-separator  z-index 1         the vertical day rules, above the blocks
       .grid-now-dot    z-index 2         today's now dot, above both
       .grid-allday-band z-index 2        banners paint over the rules crossing the band
       .grid-boundary   z-index 3         the band's own rules, never covered by a banner
       .grid-now-line   z-index 3         both now lines, over the rule closing the hours
       .grid-now-rail
       .grid-head       z-index 4         the rows above the hours while pinned, over all
                                          of the above as the hours scroll under it; the
                                          band, its rules and their pieces of the tints and
                                          day rules keep their own rungs inside it

     The band's rung is what lets the day rules run through it: without it a spanning
     banner would be crossed by them and read as chopped into days, which is why they used
     to stop at the band instead. */
  .grid-separator {
    background-color: var(--calendar-card-grid-rule-paint);
    pointer-events: none;
    z-index: 1;
  }

  .grid-boundary {
    background-color: var(--calendar-card-grid-rule-paint);
    pointer-events: none;
    z-index: 3;
    /* No align-self and no inline margin, and both absences are deliberate. Which edge of
       its row a rule sits on depends on whether there is an all-day band to grow up into,
       so the renderer writes it rather than the stylesheet. The negative margin existed
       only to cancel the card's own inset and reach the card's edges — past the hour axis,
       which macOS Calendar leaves clear, and out over the padding, which made the grid
       read as framed by the card rather than ruled inside it. The rules span the day
       tracks only now, which is the range renderRules already uses, so every horizontal
       rule in the grid starts and stops on the same two lines and there is no inset left
       to escape. */
  }

  /* The rule closing the body at the configured end time. Its height is here rather than
     inline because it has to match the hour rules exactly, and the hour rules take their
     thickness from this same property — one value read twice, rather than a literal
     repeated in a file the stylesheet cannot see. */
  .grid-boundary-body-end {
    height: var(--calendar-card-grid-rule-width);
  }

  /* ----- Day headers ----- */

  /* The rows above the hours in two boxes that stay at the top of the scrolling events area while
     the hours scroll under them: .grid-head holds the week numbers and the day headers, and
     .grid-allday-row the all-day band, with the band's piece of each tint and day rule and the
     band's own rules. A card with a card_height, a card_max_height, a max_height or a Sections
     slot scrolls its whole grid once the hours reach their floor, and without them the dates and
     the all-day events scrolled away with them.

     Boxes rather than sticky items, because each row would need a top offset equal to the height
     of the rows above it, which is content: a header grows with its weather, its font sizes and
     its today tile. The band's box spans the head's rows as well as its own, with nothing in
     them, so pinned at the top of the area it holds the band just under the head with no offset
     at all. It takes no pointer, so what is pressed in the head's rows is the head, as before,
     and the band takes the pointer back. Both axes are subgrids spanning their rows and every
     column, so every item inside lands on the track it had as a child of .grid-container, and
     the unscrolled card is drawn as before.

     Unpinned neither has a z-index or makes a stacking context, so their children paint on the
     rungs of the grid's own ladder as they did before the boxes existed, among them a now dot at
     the band's lower edge that overlaps the band's piece of a tint. */
  .grid-head,
  .grid-allday-row {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
    grid-template-rows: subgrid;
  }

  .grid-head {
    grid-row: 1 / span 2;
  }

  .grid-allday-row {
    grid-row: 1 / span 3;
    pointer-events: none;
  }

  .grid-allday-row > .grid-allday-band {
    pointer-events: auto;
  }

  /* Without subgrids (Safari before 16, Chrome before 117) every subgrid declaration above is
     dropped, and each box becomes a grid of its own with no tracks: the band's box stacks the band
     in its first row, over the dates, and the days lose their columns. There both boxes hand their
     children back to the grid, each to the track it names, which is how the card was drawn before
     the boxes existed. The band, which needs the day columns for its banners, starts one gutter
     before the first day, and the card writes it the grid's day tracks after an empty axis track
     (renderGridGroupedEvents in rendering/grid.ts), so its days fall on the grid's however wide
     the axis is.

     Nothing pins there. A box that hands its children back has no size, which headPin reads as
     nothing to pin, so the dates and the band scroll with the hours. */
  @supports not (grid-template-columns: subgrid) {
    .grid-head,
    .grid-allday-row {
      display: contents;
    }

    /* The grid's gutter as laid out, in pixels and at least 0, which the card measures and
       writes there (_readBandGap), so the gap and the offset agree: a percentage would resolve
       against the band's own width, not the grid's. As written until it is measured. */
    .grid-allday-row > .grid-allday-band {
      grid-column: 2 / -1 !important;
      margin-inline-start: calc(
        -1 * var(--calendar-card-grid-gap-px, var(--calendar-card-grid-gap, 0px))
      );
      column-gap: var(--calendar-card-grid-gap-px, var(--calendar-card-grid-gap, 0px));
    }

    /* The corner over the axis spans the head's two rows, which are the grid's first two here. */
    ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before {
      grid-row: 1 / span 2;
    }
  }

  /* Pinned only while they leave the hours room, which the card measures and marks with
     data-pinned (headPin in utils/head-pin.ts): the head and the band while together they take at
     most two thirds of the area; the head alone, marked data-pinned="alone", while only it does,
     the band then scrolling under it with the hours; and neither on a card shorter still, which
     would be left little or nothing of the hours to scroll through.

     z-index 4 and 5 put them above every rung of the painting ladder in the body (the separators
     at 1, the now dot at 2, the closing rule and the now lines at 3), which scroll under them, and the head above
     the band's box, which spans its rows. Each also becomes a stacking context, in which its own
     children keep the same ladder among themselves.

     The ground (Pinned rows, above) is the card's own background, so nothing scrolled under them
     shows through, the corner over the hour axis included, which is why both span that column
     too. With the band pinned its box grounds the head's rows as well, so the head lays none of
     its own, or a translucent background would be laid twice there.

     A crammed grid pins as any grid does: its days scroll sideways in the events area too
     (ha-card.days-scroll), the one scroll container both ways, where the pinned rows move up a
     rung each, over its sticky axis (backlog item 663). */
  .grid-head[data-pinned],
  .grid-allday-row[data-pinned] {
    position: sticky;
    top: 0;
  }

  .grid-allday-row[data-pinned] {
    z-index: 4;
  }

  .grid-head[data-pinned] {
    z-index: 5;
  }

  /* What scrolls under the pinned rows is brought into view below them, by focus or by a search
     ring, rather than at the area's top edge under them: the hours, and the band while it
     scrolls under the head alone. A margin on what scrolls rather than a padding on the area,
     which would also apply to what is pinned and scroll the area back to its top whenever the
     head's day button or a pinned banner took focus. The card writes the height of what is pinned
     on the area. */
  .grid-head[data-pinned] ~ .grid-day-body *,
  .grid-head[data-pinned='alone'] ~ .grid-allday-row * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  .grid-day-header {
    min-width: 0;
  }

  .grid-head > .column-week-number {
    justify-self: start;
    margin-bottom: 2px;
  }

  /* ----- All-day band ----- */

  /* Its own nested grid so banners can span day columns while the band as a whole
     spans the outer grid's full width. The row template is set inline from the number
     of rows the packing actually needed, or one for a new all-day event the card is
     adding on days without one (renderGridGroupedEvents), so an empty band costs no
     height. */
  .grid-allday-band {
    display: grid;
    row-gap: 2px;
    /* Clear space for each rule plus the same 2px of breathing room at each end, so the
       banners sit evenly between the two rules whatever widths the user gave them. The
       rules are drawn at z-index 3 and would otherwise cut across the first and last
       banner.

       One property per edge, because the two rules are separate options now:
       day_header_separator_width above, allday_band_line_width below. A single frame width
       doubled for the lower edge was right only while the lower rule was a fixed multiple
       of the upper one, and it would silently mis-pad the band the moment either moved.

       The fallback is 0px rather than a width on purpose: the properties are written on
       every grid, so reaching a fallback means the whole custom-property chain is broken,
       and 2px of plain inset is a better thing to fail to than a frame's worth of padding
       around rules that are not there. */
    padding-block-start: calc(var(--calendar-card-grid-band-top-width, 0px) + 2px);
    padding-block-end: calc(var(--calendar-card-grid-band-bottom-width, 0px) + 2px);
    /* Above the vertical day rules, which now run through this row: a spanning banner has
       to paint over them or it reads as chopped into days. See the ladder above. */
    z-index: 2;
    /* Keeps the rows at their own height should anything else in its row be taller. */
    align-content: start;
  }

  .grid-banner {
    display: flex;
    align-items: center;
    /* The card sets box-sizing only where a box needs it, not globally. These
       positioned grid boxes combine percentage sizing with padding or borders, so
       content-box would add the decoration outside the geometry the renderer wrote. */
    box-sizing: border-box;
    min-width: 0;
    padding: 1px 6px;
    /* A pill, and the ends are load-bearing rather than decoration: a fully rounded end
       is what says the event genuinely starts or ends there. The two continuation rules
       below square an end back off to the block radius wherever it does not, so the
       shape carries the same claim the arrow marks do — readable at a glance, before
       anyone looks for a glyph. Clamped to half the height by the browser, so the value
       only has to be larger than any banner can be tall.

       🚨 No accent bar, unlike every other event surface in the card. A banner already
       carries its calendar's color as its whole fill, so a bar on top of that said nothing
       a reader could not see — and when it was a border, against a rounded cap it curved
       into a crescent, which read as a second shape stuck to the pill rather than as an
       edge. macOS Calendar draws none either. The timed blocks keep theirs: they are tinted
       at 20% and need a bar to name the calendar. */
    border-radius: 999px;
  }

  /* A day's "+N more" in the all-day band: on its own row, as tall as a banner, its text in the
     banner title's size and line height with the banner's padding around it, so a row it opens is
     a banner's height and a day with one lines up with its neighbors. Drawn as a month's is. */
  .grid-more {
    box-sizing: border-box;
    justify-self: stretch;
    min-width: 0;
    padding: 1px 6px;
    overflow: hidden;
    border: none;
    border-radius: 4px;
    background: none;
    font: inherit;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    color: var(--secondary-text-color);
    text-align: start;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  @media (hover: hover) {
    .grid-more:hover {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .grid-more:active {
    background-color: ${EVENT_WASH_PRESSED};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .grid-more:hover {
        background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }
    }

    .grid-more:active {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  .grid-more:focus {
    outline: none;
  }

  .grid-more:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Squared back off where the event carries on past the window edge. Logical corners,
     so the squared end follows the text direction the same way the marks below do. */
  .grid-banner.continues-before {
    border-start-start-radius: 4px;
    border-end-start-radius: 4px;
  }

  .grid-banner.continues-after {
    border-start-end-radius: 4px;
    border-end-end-radius: 4px;
  }

  /* The banner's only text, so it carries event_font_size and the banner around it does not,
     as .summary carries it in a timed block. Both used to, and a relative size applied
     twice: 1.5em drew a banner title at 2.25x. */
  .grid-banner-title {
    font-size: var(--calendar-card-font-size-event);
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* Room at its inline edges; see "Marks above and below the line". */
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* One line, cut along the inline axis for its ellipsis; see "Marks above and below the
     line". A flex item of the banner, so it keeps the min-width: 0 a hidden overflow gave it. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-banner-title {
      overflow-x: clip;
      overflow-y: visible;
      min-width: 0;
    }
  }

  /* In Grid, a banner's label leads its title inside it, inline, so a banner too narrow for both cuts it
     with the title's ellipsis rather than dropping it whole (bannerTitle in grid.ts). A banner is
     one line of text high, as a Month line is, so its picture stays the text's height whatever
     label_image_size says; the day's panel and the List rows draw rows, which take it. Each part
     is followed by a real space, so a banner named by its text reads "Anna Vacation" rather than
     "AnnaVacation", and a merged duplicate's "Anna Ben"; the parts give up their own gaps for it. */
  .grid-banner-label {
    --calendar-card-label-image-size: 1em;
  }

  .grid-banner-label > * {
    margin-inline-end: 0;
  }

  /* A picture or an icon is centered on the title's capitals, as the emoji and words beside it
     are (backlog item 496). vertical-align: middle centers it on half the x-height, which sat it
     about a tenth of the text's size low; raising its bottom edge by half the cap height less half
     its own height centers it instead, inside the line, so the banner keeps its height. The icon
     is made a box of the same 1em, its inner icon a block, so the one rule fits both. Where the
     cap unit is not known, 0.7em stands in for the cap height. */
  .grid-banner-label > .label-image,
  .grid-banner-label > .label-icon {
    vertical-align: -0.15em;
    vertical-align: calc(0.5cap - 0.5em);
  }

  .grid-banner-label > .label-icon {
    display: inline-block;
    --ha-icon-display: block;
  }

  /* The event runs past the window edge. Drawn as content rather than as a border so
     it travels with the text direction. The marks are read from custom properties, with these
     marks as their fallbacks, so a right-to-left banner can point them the other way. */
  .grid-banner.continues-before .grid-banner-title::before {
    content: var(--calendar-card-banner-carry-before, '\\25C2\\00A0');
  }

  .grid-banner.continues-after .grid-banner-title::after {
    content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
  }

  /* Reading right to left, an event carries on to the left of the window and comes in from its
     right, so the marks point that way: the glyphs are no mirrored characters, and the
     left-to-right ones would point back at the banner's own title. A grid's banner and a
     month's bar alike, since the bar is the banner. */
  .grid-banner:dir(rtl) {
    --calendar-card-banner-carry-before: '\\25B8\\00A0';
    --calendar-card-banner-carry-after: '\\00A0\\25C2';
  }

  /* A timed event drawn as a banner (multiday_banners): its start time, its title and its end
     time, with the end pushed to the banner's far end so each time sits in its own day's
     column and needs no date.

     The banner takes the event font size itself, and its title and times inherit it, so the
     container queries below measure in the same em the text is set in. Applied to the title
     as well as the banner, a relative size would compound, as the note on .grid-banner-title
     says; inherit takes the banner's computed size, which is the one the title had.

     Positioned for .grid-event-accessible, the empty element carrying the banner's name. */
  .grid-banner-timed {
    position: relative;
    container: calendar-card-grid-banner / inline-size;
    font-size: var(--calendar-card-font-size-event);
  }

  .grid-banner-timed .grid-banner-title {
    font-size: inherit;
  }

  .grid-banner-content {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 0.5em;
    min-width: 0;
  }

  .grid-banner-time {
    flex: none;
    font-size: inherit;
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    white-space: nowrap;
  }

  .grid-banner-time-end {
    margin-inline-start: auto;
  }

  /* The times give way before the title: first the end, then the start, so a narrow banner
     still names its event. Measured in the banner's own width, so a banner spanning five
     narrow columns keeps its times where a one-day banner beside it drops them. The widths
     are the times, the gap and a few words of title, and 12-hour readings are longer.
     Without container queries, before Safari 16, the times always show. */
  @container calendar-card-grid-banner (width < 12em) {
    .grid-banner-two-times .grid-banner-time-end {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 8em) {
    .grid-banner-time {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 16em) {
    .grid-banner-long-times.grid-banner-two-times .grid-banner-time-end {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 11em) {
    .grid-banner-long-times .grid-banner-time {
      display: none;
    }
  }

  /* A banner's event length (show_duration), after its title: "Weekend away (3 days)". The
     banner carries the event font size, as a timed one does, so the container query below
     measures in the em the text is set in, and the title inherits it rather than compounding a
     relative size. The length goes before anything else in a narrow banner, the times included,
     and never cuts the title short or is cut itself: below the widths here it is not drawn. The
     mark that the event carries on past the window follows the length while it is drawn, so it
     stays at the banner's end. Widths are the length's words and a few words of title; 12-hour
     times are longer. Without container queries, before Safari 16, the length always shows. */
  .grid-banner-lasts {
    container: calendar-card-grid-banner / inline-size;
    font-size: var(--calendar-card-font-size-event);
  }

  .grid-banner-lasts .grid-banner-title {
    font-size: inherit;
  }

  .grid-banner-duration {
    flex: none;
    margin-inline-start: 0.35em;
    font-size: inherit;
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    white-space: nowrap;
  }

  .grid-banner-timed .grid-banner-duration {
    margin-inline-start: 0;
  }

  .grid-banner-lasts.continues-after .grid-banner-title::after {
    content: none;
  }

  .grid-banner-lasts.continues-after .grid-banner-duration::after {
    content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
  }

  @container calendar-card-grid-banner (width < 10em) {
    .grid-banner-duration {
      display: none;
    }

    .grid-banner-lasts.continues-after .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  @container calendar-card-grid-banner (width < 20em) {
    .grid-banner-timed .grid-banner-duration {
      display: none;
    }

    .grid-banner-timed.grid-banner-lasts.continues-after .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  @container calendar-card-grid-banner (width < 24em) {
    .grid-banner-long-times .grid-banner-duration {
      display: none;
    }

    .grid-banner-lasts.continues-after .grid-banner-long-times .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  /* ----- Time body ----- */

  .grid-day-body {
    position: relative;
    min-width: 0;
  }

  /* The blocks' own layer, exactly the size of the day body. It exists to be a size
     container: a raised block's backdrop repaints the hour rules, and has to size that copy
     to the band's height to land it on the real ones. 100cqh is that height, and a
     percentage cannot say it -- inside the backdrop, a percentage means the backdrop.

     A wrapper rather than the body itself, so the now line and its dot stay out of whatever
     the container does to painting. Chrome 155 makes no stacking context of a size
     container, but the specification once applied layout containment with it, which does;
     on the body that would trap both under the vertical day rules at z-index 1,
     which they are meant to cross. Here it could trap only the blocks, which carry
     no z-index of their own and already paint below those rules. */
  .grid-day-plane {
    position: absolute;
    inset: 0;
    container-type: size;
  }

  /* ----- Weekend shading -----

     Grid only, and the option is grid-only too, so there is no shared property here and
     no rule for the other two views' day containers. A grid column stands the full height
     of the band whatever is in it, which is what makes the tint a stripe; a column-view
     column is only as tall as that day's events, so the same tint would end at a different
     height on every day and read as a rendering fault.

     Its own element rather than a background on the day body, because it spans the all-day
     band as well: see renderWeekendStripes. The weekend class stays on the header and the
     body regardless, since a card-mod rule targeting either predates this and still works.

     The fallback is transparent rather than a color: the renderer writes the property only
     when the resolved value paints something, so absence is the off state.

     The color itself is deliberately not a fixed gray. A theme token mixed down to a few
     percent darkens a light theme and lightens a dark one, which is what a weekend tint
     has to do to survive both. */
  .grid-weekend {
    background-color: var(--calendar-card-grid-weekend, transparent);
    pointer-events: none;
  }

  /* ----- Today's tint -----

     The weekend stripe's twin for today's column, off unless today_background_color is set:
     same rows, same rung, so it lies under the rules, the now lines and the blocks exactly as
     the weekend tint does. Where today is a weekend day the renderer leaves today out of the
     weekend run, so this replaces that tint rather than stacking a second translucent color
     on it. The fallback is transparent for the same reason as the weekend's. */
  .grid-today {
    background-color: var(--calendar-card-grid-today, transparent);
    pointer-events: none;
  }

  /* Absolute, because a block's position is its start time. min-height is what keeps a
     ten-minute event legible, and it belongs here rather than in the placement math:
     CSS resolves it against the band's real pixel height, which the geometry module
     deliberately does not know. */
  .grid-event,
  .grid-event-backdrop {
    position: absolute;
    /* See .grid-banner: height is a percentage of the time band, and padding/borders
       must live inside that percentage or events visually run past their end rule. */
    box-sizing: border-box;
    overflow: hidden;
    --calendar-card-grid-block-floor: 14px;
    --calendar-card-grid-block-min-height: min(var(--calendar-card-grid-block-floor), 100%);
    min-height: var(--calendar-card-grid-block-min-height);
    max-height: 100%;
    padding: 2px 4px;
    /* Where the text starts: the accent bar's 3px inset, the bar, then 3px clear of it, so
       the bar sits centered in its gutter. One expression, because three things have to
       agree on it: this padding, the compact disclosure's start and the continuation marks'
       start. The bar itself is absolutely positioned (.grid-event > .event-accent-bar). */
    --calendar-card-grid-text-start: calc(6px + var(--calendar-card-line-width-vertical));
    padding-inline-start: var(--calendar-card-grid-text-start);
    border-radius: 4px;
    /* No font-size: .summary inside carries event_font_size, as in list and column view.
       The block carried it too, so a relative size compounded three times on the way to
       the title (1.5em drew it at 3.375x), and the time, location, description, weather,
       progress bar and overflow label measured their own relative sizes against the event
       size. They now measure against the card's text, which the block passes down. So does
       an em written in vertical_line_width, as in list and column view, or in
       hour_line_width, as the hour rules themselves already did. Nothing needs the block
       to carry the event size: the rungs below query block height in px, and the title
       fitter reads the title's computed size. */
    line-height: 1.25;
    container: calendar-card-grid-event / size;
    /* The block's clearance from the hour rule it starts on and the one it ends at. The
       same gap it already keeps from its column edges, so a block clears its neighbors by
       one value on all four sides -- an event at 13:00 sits UNDER the 13:00 rule instead of
       hanging off it, the way macOS Calendar draws it.

       🚨 The two edges are NOT symmetric, and reading them as symmetric is what left a
       block flush against the rule above it for three releases. An hour rule is painted
       DOWNWARD from its boundary, occupying the first pixel of the hour it opens -- so a
       block placed one pixel past its own boundary lands on the rule's lower edge with no
       background between the two, while at the other end the next rule starts a pixel
       after the block stops and that gap is visible. Measured on the deployed build at
       one device pixel per CSS pixel: the rule painted at row 711 and the block's first
       row was 712, against a clear row 758 below a block ending at 757.

       So the upper clearance has to cover the rule's own thickness as well as the gap,
       and the lower one must not: adding it there would push the block a pixel clear of a
       rule it is already a pixel clear of.

       The renderer writes the two percentages and, per edge, an override where this default
       is wrong for that block. An edge the default fits -- a lone block on a rule -- says
       nothing and inherits it. The overrides:

       - A clipped edge writes 0px: the block is cut off there rather than ending there.
       - An edge off every rule keeps no rule allowance. A start there writes the gap alone,
         and an end there writes 0px. There is no line to clear, the allowance only stood
         the block a pixel below its own start time, and with no clearance below a block's
         height no longer depends on whether anything starts beneath it.
       - Two blocks that touch in time, one ending at the instant the next starts directly
         beneath it, are separated by one line instead of by both clearances, which added up
         to three pixels of empty grid that read as time passing. Off a rule the two cases
         above already make that line the gap. On one, the upper block writes 0px below and
         the lower one writes the larger of the rule width and the gap, so the rule itself
         is the seam and hour_line_width: 0 still leaves two blocks of one color apart.

       The composition lives in the stylesheet rather than in the
       renderer because the geometry module knows minutes and percentages and deliberately
       not pixels -- a percentage of a band whose height is still a custom property cannot
       express one pixel, so the two have to meet at the browser.

       Short blocks use the minimum-height floor. Clamp that marker upward at the band's
       end so final-second events stay visible without adding scroll overflow. */
    --calendar-card-grid-block-gap-above: calc(
      var(--calendar-card-grid-event-gap) + var(--calendar-card-grid-rule-width)
    );
    --calendar-card-grid-block-gap-below: var(--calendar-card-grid-event-gap);
    top: clamp(
      0px,
      calc(var(--calendar-card-grid-block-top) + var(--calendar-card-grid-block-gap-above)),
      calc(100% - var(--calendar-card-grid-block-min-height))
    );
    height: calc(
      var(--calendar-card-grid-block-height) - var(--calendar-card-grid-block-gap-above) - var(
          --calendar-card-grid-block-gap-below
        )
    );
  }

  .grid-event-accessible {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .grid-event-disclosure,
  .grid-event-disclosure .event-content {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  .grid-event-disclosure .summary-row {
    --calendar-card-grid-title-eligible: 0;
    display: none;
    flex: 0 0 auto;
    min-height: 0;
    overflow: hidden;
    padding-inline: var(--calendar-card-event-row-room);
    margin-inline: calc(-1 * var(--calendar-card-event-row-room));
  }

  /* Flex: 0 0 auto, so the row is as tall as its title and hides nothing above or below it but
     marks; the block's own edge and the title's clamp do the cutting. See "Marks above and
     below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .summary-row {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* No hanging indent in a grid block: a wrapped line starts at the block's text edge, as
     an unlabeled title's does. List and column view hang wrapped lines under the first
     glyph, which reads as a column of text beside the label. A grid lane is a few words
     wide, so there the indent spends a label's width on every line and leaves the block's
     left edge ragged under the picture.

     Here rather than on the label rules, so it covers every label shape, a merged run of
     several included, without naming them: the hanging indent rules are each one class and
     one :has() argument, the same weight as this, and come earlier. */
  .grid-event-disclosure .summary {
    min-height: 0;
    padding-block: var(--calendar-card-summary-ink-room, 0px) 0;
    margin-top: calc(-1 * var(--calendar-card-summary-ink-room, 0px));
    padding-inline-start: var(--calendar-card-summary-inline-room);
    text-indent: 0;
  }

  .grid-event-disclosure .summary,
  .grid-event-disclosure .event-title {
    -webkit-line-clamp: var(--calendar-card-grid-title-lines-compact);
  }

  .grid-event-disclosure .event-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    overflow: hidden;
    --calendar-card-title-inline-room: var(--calendar-card-inline-room);
    /* Break at spaces, and inside a word only when that word cannot fit a line on its
       own. The default here inserted soft hyphens, so a lane-split block rendered
       Conference as Con-fer-en and read as three words. Plain normal is worse than
       either: a word wider than the block then overflows and is clipped horizontally,
       and because the clamp was never reached there is no ellipsis to say so — the
       block showed Conferen with the ce silently gone. break-word keeps every
       character on screen, which is the one property a calendar block cannot trade
       away, since an unreadable title is still identifiable and a truncated one is
       not. */
    overflow-wrap: break-word;
    word-break: normal;
    hyphens: manual;
  }

  /* Hides what passes its top and bottom only where it clamps: under a limit, or once the card
     cuts it (the cut rule below). See "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .event-title {
      overflow-x: clip;
      overflow-y: var(--calendar-card-title-overflow);
    }
  }

  /* One element per word, from splitTitleWords, and it replaces the break-word above for
     every word in a script written with spaces. break-word kept every character on screen,
     and in a lane narrower than one word that meant breaking inside it: three overlapping
     events at 1024px read "Quarte / rly / review" and "Sprin / t / plann". A word is now a
     unit the line breaks around, never inside, and one too wide for the block is cut and
     ends in an ellipsis -- "Quarte… / review" -- so the rest of the title still reads, and
     the cut is marked rather than silent, which is the failure the note above records.

     inline-block is what gives one word its own clip and its own ellipsis; nothing that
     stays inline can. max-width: 100% is the line's width, because the title is inline
     inside the summary when labels share its line, so a word never claims more than a
     whole line. top alignment is load-bearing: an inline-block that clips its overflow
     takes its bottom margin edge as its baseline, which would lift every word above the
     label beside it on the first line. Space between words stays a text node and is where
     the line breaks; splitTitleWords also splits after the hyphen in a compound so it can
     still wrap there.

     Scripts written without spaces (Han, kana, Thai and the like) are left as text, so
     break-word above still wraps them between characters. */
  .grid-event-disclosure .title-word {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: top;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* A word clips for its own ellipsis, which is the inline axis alone. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .title-word {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* A picture or icon label is centered on the title's text, as in list and column view,
     where the label and the title are both aligned middle. Top-aligned words sit higher
     than middle puts the label, so the label hung low: in WebKit its center sat 0.94px
     below the text's at the default 12px, and further at larger sizes. So where such a
     label shares the line, the words are aligned middle too, from the same baseline: the
     title goes back to the baseline, or middle would be measured from one the title's own
     middle had already moved. Middle places a box by its midpoint, so it is free of the
     bottom-edge baseline that rules out baseline above.

     Only for titles split into words and only while the words are inline-blocks; the fit
     modes that make them inline again leave the title as text, aligned middle like the
     label. Measured in WebKit, the label's center now sits 0.02px from the text's.
     Chromium places the words the same way under either rule, and draws text on whole
     pixels, which leaves it a fraction of a pixel off, by as much as in list view. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .label-icon, > .label-image):has(> .event-title .title-word)
    > .event-title {
    vertical-align: baseline;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .label-icon, > .label-image)
    .title-word {
    vertical-align: middle;
  }

  /* A text label is not broken inside a word, as a title word is not: a word too wide for its
     line is cut with an ellipsis, "Da…" for David in a narrow lane, rather than reading
     "Davi / d" above its title. The host marks only a label holding such a word
     (cutGridLabels in grid-title-fit.ts), so one whose words all fit is laid out as it always
     was. A marked label still wraps between its words and after a hyphen, so "Anna Workshop"
     reads "Anna / Works…": only the word that cannot fit is cut, at the end of its own line,
     where nothing is left to break it. The fitted title, which lays labels out on one line of
     their own, takes the mark off, and a block in a lane showing its labels alone puts it back
     where a text label is too wide for that line even at the smallest size
     (fitCompactGridTitles). An inline-block, as a title word is, for its own clip and ellipsis:
     no wider than the line, aligned top where its baseline would be its bottom edge, and keeping
     the room at its inline edges every box that cuts text keeps ("Marks above and below the
     line"), with its 4px gap to the title. Beside a picture or an icon it is aligned middle, as
     every label there is. */
  .grid-event-disclosure .calendar-label[data-grid-label-cut] {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    overflow-wrap: normal;
    hyphens: manual;
    vertical-align: top;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room))
      calc(4px - var(--calendar-card-inline-room));
  }

  .grid-event-disclosure
    .summary:has(> .label-icon, > .label-image)
    > .calendar-label[data-grid-label-cut] {
    vertical-align: middle;
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .calendar-label[data-grid-label-cut] {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* A scrolling title whose text labels leave it no readable room beside them takes a line of
     its own below them, across the block, where it scrolls as it would anywhere. Beside them it
     was squeezed to nothing: in a 40px lane, "David" and no title at all. The labels are those
     reserveScrollingLabelWidths leaves unreserved (grid-title-fit.ts), so a run that leaves the
     title a useful start keeps its line beside it. They wrap between their words, never inside
     one, and a word too wide for its line is cut with "…", as beside a title that wraps
     (cutGridLabels). Only in the normal fit: the measuring, compact and blank fits lay the line
     out themselves. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji)) {
    flex-wrap: wrap;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji))
    > .event-title.title-scrollable {
    flex-basis: 100%;
  }

  /* The gap the last label keeps before the title, which is below it now. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji))
    > :has(+ .event-title) {
    margin-inline-end: 0;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels])
    > .calendar-label:not(.label-emoji) {
    min-width: 0;
  }

  /* The first word of a labeled title fits the rest of the label's line, and is cut with its
     own ellipsis when it is wider: "Birth… / lunch" beside a picture. Without this a word
     too wide for what the labels leave wraps below them, and the label sits alone on the
     first line. The host measures the label run, whatever shapes it holds, and publishes it
     only where the word's first character and an ellipsis fit beside it; see leadGridTitles
     in grid-title-fit.ts. Unset, this is the max-width every word has. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word:first-child {
    max-width: calc(100% - var(--calendar-card-grid-title-label-run, 0px));
  }

  /* A title running past its block stops at the last line that fits whole, and that line
     ends in an ellipsis. For a title split into words the host marks the word to end on:
     it draws the ellipsis inside its own clip, narrowed to the room left on its line, and
     everything after it is taken out: words, and the runs of Han, kana or Thai text that
     sit among them, each in an element of its own so that it can be. So the cut is on a
     word boundary, or inside the one word when even that is too wide, and there is exactly
     one ellipsis either way: a word the clip shortens draws its own in place of this one.

     A line clamp is the obvious tool and does the wrong thing here, in Chromium and WebKit
     alike. It cannot shorten a word box, so to make room for its ellipsis it hides the last
     one, which left a picture label beside a bare ellipsis, or it draws the ellipsis past
     the edge where the block clips it in half. It is kept for the case it handles well, a
     line ending in text the browser breaks itself, which it shortens character by character,
     and only where that text leaves it room for its ellipsis without touching the word box
     before it. See cutGridTitleLines in grid-title-fit.ts.

     After the first-word rule and as specific, so a cut on the first word wins. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut] {
    max-width: var(--calendar-card-grid-title-cut-room);
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut]::after {
    content: '\\2026';
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut]
    ~ * {
    display: none;
  }

  /* The clamp half of the cut, for a title ending in text rather than in a word. Outranks
     every rung, container queries included, and only ever matches or tightens one: the host
     counts the lines inside whatever clamp the rung already set.

     The padding goes too. An unlabeled title is its own clamping box, and its 2px of bottom
     padding sits inside the clip, so the top of the first hidden line showed through it as a
     sliver under the title. A labeled title clamps on the summary, which has none here. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary[data-grid-title-lines],
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary[data-grid-title-lines]
    > .event-title {
    -webkit-line-clamp: var(--calendar-card-grid-title-fit-lines);
    padding-bottom: 0;
    overflow-y: hidden;
    --calendar-card-summary-ink-room: 0.375em;
    --calendar-card-title-ink-room: 0.375em;
  }

  /* Clamp the whole title line. A grid summary has no padding of its own, so the room above its
     first line is the title's whole room. */
  .grid-event-disclosure .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    --calendar-card-summary-ink-room: var(--calendar-card-title-ink-room);
  }

  /* The 2px an unlabeled title keeps under its text, for a labeled one. Grid's summary has no
     padding of its own, so the space under a title is the title's 2px of bottom padding, which
     an unlabeled title keeps because it is its own clamping box. A labeled title is inline in
     the summary, where bottom padding takes no room, so its text sat a fraction of a pixel above
     the row below it, and an emoji in it touched a progress bar there. Not for a cut title:
     the cut drops the padding, through which the next line showed (the cut rule above). Nor in
     the short-block fallback, whose one-line summary has no padding at all (the compact rules
     below): there the 2px counted against the few pixels the title is fitted into, and a
     labeled 15-minute block was left blank. Nor where the block has no room for it: the host
     sets data-grid-title-gap='yielded' wherever these 2px alone would cost a row or a line,
     because they are spacing and the row is content. A one-hour block at hour_height: 36px lost its time
     row to them. See _applyGridDisclosureSafety. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank'],
      [data-grid-title-gap='yielded']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):not([data-grid-title-lines]):has(
      > .event-title:not(:only-child)
    ) {
    padding-bottom: 2px;
  }

  /* The same 2px for the titles that drop their own: a scrolling one beside a label, to center on
     it, and a cut one, so the next line cannot show through. Without it the title sat as close
     to the time as a wrapped line of the time does, and closer than the weather's 2px margin
     (backlog item 681). A margin, outside the cut; it gives way as the padding above does, and
     where no row is left below the title. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank'],
      [data-grid-title-gap='yielded'],
      [data-grid-title-alone]
    )
    .grid-event-disclosure
    .summary:is(.summary-scroll:has(> :not(.event-title)), [data-grid-title-lines]) {
    margin-bottom: 2px;
  }

  /* The same 2px under every other title, its own bottom padding, given way on the same terms.
     Kept, it cost a one-hour block on the hour its time row at hour_height: 35px or 36px, the
     Family Hub's, while one starting at a quarter past, 2px taller for clearing no hour line,
     kept it. A labeled title is inline, where the padding takes no room, so this changes
     nothing there. */
  .grid-event[data-grid-title-gap='yielded'] .grid-event-disclosure .event-title {
    padding-bottom: 0;
  }

  .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .event-title:not(:only-child))
    > .event-title {
    display: inline;
    --calendar-card-title-ink-room: 0px;
    --calendar-card-title-inline-room: 0px;
  }

  /* A grid title carries its own direction (dir="auto", see renderEventTitle in leaves.ts),
     so that a title running against the dashboard is cut at its own end. That would also
     move an uncut title to its own side, a Hebrew title hugging the right of a block on an
     English dashboard, apart from the time beneath it. These keep it on the dashboard's
     side, as every other line of the block is. text-align: match-parent says the same in
     one line and does not work: Chromium resolves it against the title's own direction.
     :dir() reads the document's dir attribute, which Home Assistant sets with its own
     direction. A labeled title is inline, so the summary aligns it and these do nothing. */
  .grid-event-disclosure .summary:dir(ltr) > .event-title {
    text-align: left;
  }

  .grid-event-disclosure .summary:dir(rtl) > .event-title {
    text-align: right;
  }

  .grid-event-disclosure .label-icon,
  .grid-event-disclosure .label-image {
    unicode-bidi: isolate;
  }

  .grid-event-disclosure .time-location,
  .grid-event-disclosure .time,
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather {
    flex: 0 0 auto;
  }

  /* The detail rows run to the block's own padding, as its title and time already do. The
     12px end gutter list and column view keep broke words a block fits: "Bring" split as
     "Brin" / "g" in blocks 58 to 69px wide. */
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather {
    margin-inline-end: 0;
  }

  .grid-event-disclosure .time,
  .grid-event-disclosure .time-actual,
  .grid-event-disclosure .time-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Room at the inline edges of the two that clip; see "Marks above and below the line". The
     row keeps the 12px end margin every .time has, less the room. */
  .grid-event-disclosure .time {
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room))
      calc(12px - var(--calendar-card-inline-room));
  }

  .grid-event-disclosure .time-actual {
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The time row is one line wide by measurement (grid-time-fit.ts), so only its inline axis is
     cut; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .time,
    .grid-event-disclosure .time-actual {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .grid-event-disclosure .time {
    flex-wrap: nowrap;
  }

  /* The title keeps 2px already. Add the time's half-leading beyond that at larger fonts,
     in its own em so relative authored sizes are resolved only once. Spacing yields first. */
  .grid-event:not([data-grid-title-gap='yielded'])
    .grid-event-disclosure
    .time-location
    > .time:first-child {
    margin-top: max(0px, calc(0.1em - 2px));
  }

  .grid-event-disclosure .time .time-actual .time-text {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
  }

  /* Grid is the only view that forbids the time from wrapping, so it is the only one where
     a too-narrow row has to end somewhere rather than flow onto a second line. Left alone
     it ends mid-glyph: the span carrying the time inherits display: -webkit-box from the
     time_max_lines rule, and a -webkit-box cannot draw a text-overflow ellipsis at all,
     while the clamp that would draw its own is none at the shipped default of 0. The
     result is a flat vertical cut through a digit — "10:00 - 12" with the colon of the
     second time sheared in half.

     This is a backstop now rather than the primary defense, and it is worth saying why it
     is still here. grid-time-fit.ts measures the row against its block and hides it rather
     than let it be cut, so in a settled layout nothing reaches this rule. What it covers
     is the frame between a resize and the measurement that follows it, where the class
     from the previous layout is still on the element and the block beneath it has already
     changed width. A sheared glyph for one frame is a rendering artifact; without this
     rule it is a sheared glyph that persists until something else provokes a re-measure.

     Note also that an ellipsis is not neutral inside a clock reading. "🕐 10:00 - 1…" on
     an event ending at 12:00 does not read as truncated, it reads as ending at one o'clock
     — which is why the fit ladder drops the whole end time rather than trimming it, and
     why this rule is not allowed to become the way a narrow row is handled.

     Blockifying the span in grid restores the ellipsis and costs nothing, because the
     clamp it replaces cannot act here: display: block is what -webkit-line-clamp needs and
     does not get, so this path's time_max_lines clamp is off in grid whatever the option
     says. The other path, a time folded with its countdown, is reset in the next rule.

     🚨 That used to be argued from white-space instead -- "nowrap pins this text to one
     line, so no line count above one is reachable" -- and the wrapped rung made the
     premise false without touching the conclusion. Two lines are now reachable in grid.
     The conclusion survives because it never depended on the line count: this rule is
     unconditional within .grid-event-disclosure, so the clamp is disabled on a wrapped row
     and an unwrapped one alike. Nor could it reach the second line if it were on, since
     that line is a sibling block box rather than a line box of this element.

     So time_max_lines: 1 does not collapse the wrapped rung, and should not. The second
     line is an authored structural break chosen by the fit ladder against the block's own
     height, not text that wrapped because it ran out of room -- verified live by setting
     the option on the card and watching the row stay at two lines. Note the ellipsis
     declarations on .time and .time-actual above cannot do this job — the first has no
     inline content of its own and the second is a flex container, and text-overflow
     applies to neither.

     The end time sits inside this span rather than beside it, so the child combinator here
     does not reach it and it keeps flowing inline — on every rung but one. The wrapped
     rung blockifies it deliberately, under .grid-time-wrap, and carries its own overflow
     and text-overflow because of it; see that rule below before concluding from this
     paragraph that .time-end is never a block. That nesting is still what lets the ladder
     hide an end time without blockifying anything.

     Scoped to .grid-event-disclosure deliberately. Outside grid the same span keeps
     white-space: normal and an .time-actual that does not hide its overflow, so it wraps
     instead of slicing; list and column were measured at zero clipped rows and must stay
     that way. .time-text keeps its own path, which wraps by design so a folded countdown
     breaks inside itself. */
  .grid-event-disclosure .time .time-actual > span:not(.time-text):not(.allday-badge) {
    display: block;
    text-overflow: ellipsis;
    padding-top: 0;
    margin-top: 0;
  }

  /* time_max_lines has a second clamp path the rule above never reaches. With a countdown
     showing, the time sits inside .time-text and is clamped by the .time-text > span rule,
     whose display and line count both come from these two properties. Grid lets that span
     wrap (white-space: normal, so the countdown can break inside itself), and a -webkit-box
     time there threw the fit ladder off: at time_max_lines: 1 the row was measured as not
     fitting and hidden, so a block with a countdown lost its time entirely, at any width.

     Resetting the properties to what time_max_lines: 0 writes, rather than overriding the
     two declarations that read them, keeps both paths in one place and leaves every grid
     row exactly as it renders with the option unset. That is what makes the option inert
     here, which is how VIEW_SCOPE describes it. */
  .grid-event-disclosure {
    --calendar-card-time-display: inline;
    --calendar-card-time-max-lines: none;
    --calendar-card-time-overflow: visible;
    --calendar-card-time-ink-room: 0px;
    --calendar-card-time-inline-room: 0px;
  }

  /* The event starts before or ends after the visible band. */
  .grid-event.clipped-top,
  .grid-event-backdrop.clipped-top {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event.clipped-bottom,
  .grid-event-backdrop.clipped-bottom {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* The marks start where the text starts, 3px clear of the accent bar, which runs on to the
     clipped edge itself. */
  .grid-event.clipped-top::before,
  .grid-event.clipped-bottom::after {
    content: '';
    position: absolute;
    inset-inline: var(--calendar-card-grid-text-start) 4px;
    border-block-start: 1px dashed currentColor;
    opacity: 0.45;
    pointer-events: none;
  }

  /* The continuation dashes sit ON the block's own edge, not inside it. Both offsets are
     0 and both marks are drawn with border-block-start, which is what makes the pair
     symmetric in painted rows despite reading asymmetrically: the pseudo-element's height
     is its border and nothing else, so top: 0 paints the block's FIRST row and bottom: 0
     paints its LAST — the border sits at the top of a one-pixel box whose bottom is on the
     block's bottom edge.

     🚨 The pixel they used to be inset by is the whole defect. Measured on the deployed
     build at one device pixel per CSS pixel, on a clipped block in a 07:00-21:00 band: at
     bottom: 1px the dash row was 1 above the closing rule with a row of block background
     between them, so a mark meaning "this event continues" read as a second, fainter line
     beside the grid line. At bottom: 0 the dash row IS the rule row.

     Which is only legible because the rules are translucent. The closing rule and the
     band's lower rule are both z-index 3 and paint over the blocks, so an opaque rule
     would hide the mark rather than carry it; the shipped grays are a color-mix at half
     strength, so the dashes composite through. Where the cadence draws no closing rule the
     dashes stand alone on the block's last row, which is the honest answer there. */
  .grid-event.clipped-top::before {
    top: 0;
  }

  .grid-event.clipped-bottom::after {
    bottom: 0;
  }

  /* A grid block is always a box, tinted or not: it has corners, a hover wash, and an
     outline when raised. So its accent bar always sits inside it, 3px from the start edge and
     from the top and bottom, round at both ends, whatever event_background_opacity says:
     the tint switch the list and column bars read does not apply here, and grid blocks never
     join. Where the event runs past the
     visible hours the bar runs on to that edge with a square end, as the block's own corners
     square off there: the event does not end, so neither does its bar. */
  .grid-event > .event-accent-bar {
    inset-inline-start: 3px;
    inset-block: 3px;
    border-radius: 999px;
  }

  .grid-event.clipped-top > .event-accent-bar {
    inset-block-start: 0;
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event.clipped-bottom > .event-accent-bar {
    inset-block-end: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* A grid block keeps its focus ring as its own outline, inset 2px, and the outline paints
     under the block's positioned children. The bar sits 3px clear of it everywhere but a
     clipped edge, where it runs on to the edge itself and crossed the ring there for its own
     width. While the block has keyboard focus the bar stops at the ring's inner edge
     instead; the ring is what has to read as whole then. The 2px is the ring's width
     (.event-interactive:focus-visible), not the bar's inset. */
  .grid-event.clipped-top.event-interactive:focus-visible > .event-accent-bar {
    inset-block-start: 2px;
  }

  .grid-event.clipped-bottom.event-interactive:focus-visible > .event-accent-bar {
    inset-block-end: 2px;
  }

  .grid-event-disclosure .time,
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather,
  .grid-event-disclosure .progress-bar-row {
    display: none;
  }

  /* Container-query rungs are calibrated for the default typography. A theme or an explicit
     event_font_size can make a disclosed row taller than the rung that revealed it; the host
     measures that actual overflow and adds this class so no detail row is shown half-clipped.
     The time, location, description and weather rungs ask no height beyond the title's, so
     for those rows this is the whole decision. */
  .grid-event-disclosure .grid-event-detail-clipped {
    display: none !important;
  }

  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure .summary-row {
      --calendar-card-grid-title-eligible: 1;
      display: flex;
    }
  }

  @container calendar-card-grid-event (min-height: 36px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-medium);
    }
  }

  /* The renderer deliberately knows only percentages; the browser alone knows whether a
     30-minute block became 24px or 44px in this card. Height container queries keep that
     pixel decision in CSS, inside the shadow root, so the geometry module never gains a
     hidden pixel scale.

     The rungs below move two independent things: which rows are revealed, and how many
     lines the title may take. Only the first is live in the shipped default. Title lines
     ride on title_max_lines, which defaults to 0 meaning unlimited, and an unlimited
     title resolves every rung to none — so by default the title simply wraps and the
     block's own overflow: hidden cuts it off at the bottom. The ladder of 1, 2 and 3
     lines applies only once a user sets a limit, and it is that configured case the
     clamp is written for: the title waits until one full row fits, adds a second line
     only when there is room, and yields back to one line when the time row appears.

     This rung is the one place a width also has to be asked about, because the two axes
     are independent: block height is duration times hour_height, block width is day width
     divided by the number of concurrent columns, so a two-hour event is the same 96px tall
     whether it is 400px or 37px wide. Height alone therefore reveals a time row into blocks
     that cannot hold one — a measured 29.2 by 89 block clears any height test and has 0.66px
     less than a bare "10:00" needs.

     But the width cannot be a number here. This rung used to carry and (min-width: 60px),
     measured at the shipped 12px type as the clock icon's 18px plus "10:00" plus an
     ellipsis, and it was right about all three of those figures and wrong about the
     question. Two things were wrong with it. It spent the first 18px of every row on a
     decorative clock — 39% of a 45.9px lane — before spending anything on the time, so a
     block with room for "10:00" three times over showed nothing. And the ellipsis it was
     calibrated around is a false statement inside a clock reading: at 72.9px the row
     painted "10:00 - 1…" for an event ending at 12:00, which reads as one o'clock. An
     ellipsis is honest on a title and a lie on a time.

     A constant also cannot follow time_font_size, a theme's type scale, a themed
     --calendar-card-icon-size-time, the hour's digit count ("9:00" is 6px narrower than
     "10:00") or a 12-hour locale, where the same row needs 69px rather than 48. So the
     width question moved to the host, which measures the row it is about to draw and gives
     up the icon, then the end time, before it gives up the row: see grid-time-fit.ts. The
     host publishes the answer as .grid-time-fits and this rung reads it, which is also why
     the reveal cannot be written as a container query — a container query condition cannot
     read a custom property, so there is no way to put a measured width back into this
     selector.

     The height went the same way. This rung opened at 40px, a margin from when the reveal
     was CSS-only, and once the host measured, the margin hid rows that fit: a one-hour event
     at hour_height: 40px, like a stacked block above an event covering it an hour in, has a
     33px box, and at event_font_size: 13px its title and time rows end 32.8px down it. The
     time was hidden and the title centered alone. Like the width, the answer moves with the
     type scale, so no constant is right in both directions.

     So the rung opens with the title's, at 19px, and _applyGridDisclosureSafety measures the
     height: it withdraws the row wherever the block's content overflows with it, as it
     already did for enlarged text in taller blocks. A withdrawn row is display: none, a row
     its rollback restores sits wholly below a title that already overflows, and a stacked
     block's text box ends where the covering event begins and hides its overflow. So no
     time row is drawn under another event, and none is left half-clipped once the block is
     measured. Between a resize and the pass that follows it a stale class can show one for
     a frame, the same frame the width backstop above is written for. Below 19px there is
     no title row, and the title fitter's compact modes hide .time-location. */
  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure:where(.grid-time-fits) .time {
      display: block;
    }
  }

  /* Location, description and event weather open at the title's rung as well, for the same
     reason the time row does: the host measures the block and fits them, so a fixed height
     can only hide a row that fits. They used to wait for 72px, a margin from 9f8d9bde, when
     the reveal was CSS-only, and it outlived the measuring pass that made it unnecessary. At
     the shipped 12px type and the default 48px hour height, a 90-minute block has 66px of
     content and its title, time and a one-line location end 49px down it, yet the block drew
     its title and time and stopped; a location first appeared at 105 minutes.

     _applyGridDisclosureSafety settles these rows as it settles the time: it clamps a row to
     the lines the block has left, then withdraws it, description first, then location, then
     weather, and the time last of all, so an extra row never costs the time its place. A
     wrapped end time gives way only to a row that is then drawn: one withdrawn anyway hands
     the line back. The title is cut against the block and never against the rows under it,
     so revealing them earlier cannot shorten it either. The fit moves with event_font_size,
     hour_height, the theme and every *_max_lines, which is why it is measured rather than
     written here. */
  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure .location,
    .grid-event-disclosure .description,
    .grid-event-disclosure .event-weather {
      display: flex;
    }
  }

  /* Event weather wraps between its words and never inside one, as a title does. A word wider
     than the block's line runs past it instead, and _applyGridDisclosureSafety measures that
     (grid-weather-fit.ts): it leaves the condition's words out, then the UV index, keeping the
     icon and the temperature, and the row where they do not fit either. Breaking inside a word
     drew a tall block in a narrow lane as "Par / tly / clo / udy", one fragment a line. A row
     the pass has not measured yet runs past its line for that frame, inside the block's clip. */
  .grid-event-disclosure .time-location .event-weather .event-weather-text {
    overflow-wrap: normal;
  }

  .grid-event-disclosure .event-weather[data-grid-weather-fit~='condition'] .weather-condition,
  .grid-event-disclosure .event-weather[data-grid-weather-fit~='uv'] .weather-uv-index {
    display: none;
  }

  .grid-event-disclosure .event-weather[data-grid-weather-fit='none'] {
    display: none;
  }

  /* The title yields its second line to the time row, but only from 40px, the threshold
     the reveal used to share. Below it the title keeps the two lines the 36px rung gave it,
     and the time appears only beside a title that took one, because the measuring pass
     withdraws it otherwise. That is a priority, not a fit, and measurement cannot settle
     it: the pass withdraws a time row that does not fit but never hands the title back the
     line the clamp took for it. Opening this with the reveal at 19px would cost a 36-39px
     block a title line whenever its time row is then withdrawn.

     The class sits on the clamp as well as on the reveal, so in a block too narrow for a
     time the title keeps its two lines instead of shortening for a row that never arrives.
     Writing it inside :where() is what lets that keep working: a plain .grid-time-fits
     would raise these selectors to 0,3,0 and beat the later 72px and 96px rungs, stranding
     a tall narrow block on the compact clamp. :where() contributes nothing, so source order
     decides, and this rung must follow the 36px one. */
  @container calendar-card-grid-event (min-height: 40px) {
    .grid-event-disclosure:where(.grid-time-fits) .summary,
    .grid-event-disclosure:where(.grid-time-fits) .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-compact);
    }
  }

  /* The end time is drawn inline, not inline-block, and that is load-bearing rather than
     tidy. .time span above makes every span in a time row an inline-block, and an
     inline-block is a block container: white space at the start of its first line is
     removed, so the separator this element leads with would vanish and the row would read
     "10:0012:00". An inline box is not the start of a line and keeps it.

     🚨 Resetting display alone is half the job, and the missing half was a visible defect.
     That same .time span rule also sets vertical-align: middle, which it is entitled to:
     on an inline-block that re-centers the box on the surrounding text. Taking the display
     back to inline does not take the alignment back with it, and on an inline box middle
     means something else -- the box center is aligned to the parent's baseline plus half
     its x-height, which is not where the parent's own text sits. The start time is an
     anonymous inline on that baseline, so the two halves of one clock reading end up on
     two baselines.

     Measured, because it is small enough to argue away: every one-line grid row on the
     dashboard, 74 of 74 across four views, drew its end time exactly 0.625px lower than
     its start. Injecting vertical-align: baseline on this element took all 74 to exactly
     zero, which is what makes this the cause rather than a plausible candidate.

     That count is a reading of one dashboard on 2026-09-20 and is deliberately not
     reproducible: the corpus changed days later when three capture cards stopped setting
     show_end_time: false, which moves the population of this very element. It is recorded
     as the evidence that settled a defect, not as a figure anyone should expect to obtain
     again. What survives is the A/B -- offset on every row with middle, zero on every row
     with baseline -- and that reproduces on any row that draws a split range.

     🚨 Deliberately NOT scoped to .grid-event-disclosure, though grid is the only view
     that can reach it today. .time-end is emitted only under splitTimeEnd, and grid.ts is
     its only caller -- so a grid-scoped rule is correct now and arms both traps above for
     the next view that sets that flag. Such a view would emit the element, inherit
     inline-block and middle from .time span, fall outside a scoped reset, and reproduce
     both the swallowed separator and the 0.625px split, with this paragraph sitting one
     file away explaining the whole thing for the case it happens to cover. The unscoped
     form costs nothing to check -- the element does not exist elsewhere, so the rule is
     inert everywhere else by construction -- and it is the correct default for any view
     that draws a split range, not a grid quirk. The rungs below still scope themselves to
     grid, because those are decisions the fit ladder makes and it only runs there.
     See tests/grid-dom.test.ts, which reconciles this against splitTimeEnd's callers. */
  .time .time-actual .time-end {
    display: inline;
    vertical-align: baseline;
  }

  /* An end carrying a duration (show_duration) holds its time and the duration as spans of their
     own, so the fit ladder can give up the time and keep the duration. Reset as the end is above,
     for the same two reasons: an inline-block reading would swallow the space it leads with. */
  .time .time-actual .time-end > .time-end-reading,
  .time .time-actual .time-end > .time-duration {
    display: inline;
    vertical-align: baseline;
  }

  /* The rungs of the fit ladder that give something up. All are set by the host, which
     measured this exact row rather than assuming a type scale - see grid-time-fit.ts. The
     icon goes first because the block's own position already says this is a time; the end
     time goes onto a second line next, where there is one to spare, and is given up
     altogether only after that, because the block's bottom edge already draws it. On a
     block running past midnight it does not, and the end goes with its day count, leaving
     the start. */
  .grid-event-disclosure.grid-time-no-icon .time .time-actual > ha-icon {
    display: none;
  }

  .grid-event-disclosure.grid-time-no-end .time .time-actual .time-end {
    display: none;
  }

  /* Rung 4: the end time goes and the duration after it stays, on the start's line. */
  .grid-event-disclosure.grid-time-no-end-reading .time .time-actual .time-end-reading {
    display: none;
  }

  /* A folded countdown that fits no line goes before the time does: where its separator cannot
     follow even the start time, where its words are wider than the lane, or where the block has
     no line to spare for words that no rung keeps beside the time. See grid-time-fit.ts. */
  .grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text > .time-countdown {
    display: none;
  }

  /* With its countdown left out, the time is a clock reading alone and must not break, as it
     cannot without one: .time-text wraps so a countdown can break inside itself, and its
     overflow-wrap split "10:00" into "10:0" and "0" where the reading fitted its lane to the
     pixel. Firefox lays out in sixtieths of a pixel, so that is a lane it meets. */
  .grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text {
    white-space: nowrap;
  }

  /* The wrapped rung, where the lane is too narrow for the range on one line but the block
     has a spare line to put the end time on. Blockifying this element is the whole
     mechanism: the outer span is already a block in grid, so making the end time a block
     too gives exactly two line boxes, decided here rather than by the browser. That matters
     more than it looks. white-space stays nowrap throughout, so the overflow-wrap:
     break-word inherited from .summary never gets a break opportunity and cannot shatter a
     clock reading into "10:0" / "0 -"; and with no break opportunity the separator cannot
     be orphaned onto a line of its own either. Both failure modes are removed by
     construction, not tuned around.

     The leading space the comment above works to preserve is stripped here, deliberately:
     that same block-container rule reads "- 12:00" rather than " - 12:00", which is what
     the second line wants. The inline rule is untouched for every other view and rung.

     Set by the host only where the row measured narrow enough AND the block had the height
     to spare - see grid-time-fit.ts and _applyGridDisclosureSafety.

     🚨 overflow and text-overflow are both required here, and for the same reason the
     backstop above exists rather than for tidiness. Blockifying this element takes it out
     of its parent's line box, so the ellipsis declared on that parent stops reaching it and
     line two reverts to text-overflow's initial clip. Measured in the stale-class frame the
     backstop is written for -- the wrap class from the previous layout still on a block
     that has already narrowed -- line two rendered "- 12:" with the colon cut vertically in
     half, the exact artifact that rule prevents one line up. text-overflow alone does not
     fix it: it needs a scroll container on this element, because overflow: hidden lives on
     .time-actual and does not inherit. Both declarations were A/B'd live against the same
     row; with only text-overflow it still sheared.

     Line one needs nothing. Its text becomes an anonymous block box inside the outer span,
     and Chromium applies that span's ellipsis to it -- verified rather than assumed, in the
     same capture that caught line two. */
  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-end {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    /* Room at its inline edges; see "Marks above and below the line". */
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The wrapped rung of a time with a countdown folded into it. The countdown follows the end
     time and breaks wherever the line runs out, as the weather row's chips do, so the end time
     has to stay inline for it to follow: as a block, it ended its line, and the countdown
     started a third one with its dot. A line break before the end time puts it on its own line
     instead, and the space it leads with falls away at the start of that line, as the block's
     did. The fit ladder measured this shape, with the separator kept on the end time's line and
     the countdown's words left to flow (grid-time-fit.ts), so the end time and the separator
     after it fit their line. A row without a countdown keeps the block above. */
  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-text .time-end {
    display: inline;
    overflow: visible;
    text-overflow: clip;
    padding-inline: 0;
    margin-inline: 0;
  }

  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-text .time-end::before {
    content: '\\A';
    white-space: pre;
  }

  /* The countdown's words flow in whatever room the time leaves them, as the weather chips do,
     and like them they break inside a word only when one cannot fit a line on its own (the fit
     ladder used to hide such a row rather than let a word run past the lane), and are never
     hyphenated. The card hyphenates its text, and WebKit split "tomorrow" across the end of the
     time's line rather than move it whole to the next. */
  .grid-event-disclosure .time .time-actual .time-text > .time-countdown {
    overflow-wrap: break-word;
    hyphens: manual;
  }

  /* The progress bar earns its own rung. It is the one row here whose value is highest
     exactly while an event is short — a meeting happening right now — so it never waited for
     the 72px that location and description once did. It does not open with them at the
     title's rung either: it is drawn above the time rather than below it, so a bar the fit
     test keeps on its one forgiven pixel pushes the time past the block's edge, as measured
     below.

     48px is measured rather than reasoned. It was set when, in a browser at the shipped
     fonts, the title row was 18.8px and the row carrying the time plus the bar 27.4px, so the
     content needed 46.2px, rounded up. Note these rungs query the CONTENT box, because
     .grid-event sets container-type through the container shorthand with a size type, while
     the block's own 4px of vertical padding sits outside it — so a rung of 48 is reached by
     a block that measures 52px on screen. An earlier 52 here was picked from arithmetic and
     carried 6px of dead slack, which pushed the bar out of every one-hour event at any
     normal density.

     The rows have shrunk since, and lowering the rung looked as if it would bring the bar to
     a one-hour event. It cannot. Measured in Chromium, WebKit and Firefox at the default
     48px hour height, a one-hour block is 45px on screen and 41px of content, and its title,
     bar and time together need 41.8px: with the rung at 40px the bar appears and the time
     runs 0.8px past the block in all three. So the rung stays, a one-hour event draws its
     title and time and stops, and the bar arrives from about 52px of block. Measure again
     before moving it; these numbers drift with every row's spacing.

     Grid always renders the progress row first and keeps it hidden below this rung, so there
     the row after it is the first one drawn, and it takes the first row's spacing until the
     bar appears above it. */
  .grid-event-disclosure .time-location > .progress-bar-row:first-child + * {
    margin-top: 0;
  }

  @container calendar-card-grid-event (min-height: 48px) {
    .grid-event-disclosure .progress-bar-row {
      display: block;
    }

    .grid-event-disclosure .time-location > .progress-bar-row:first-child + * {
      margin-top: 2px;
    }
  }

  @container calendar-card-grid-event (min-height: 72px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-medium);
    }
  }

  @container calendar-card-grid-event (min-height: 96px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-expanded);
    }
  }

  /* Compact only: scale the group, not its query container. Positioned against the block's
     padding box, which is the whole block, so its start is the text start the padding gives
     the normal state. */
  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    position: absolute;
    inset-block: 1px;
    inset-inline: var(--calendar-card-grid-text-start) 4px;
    height: auto;
    justify-content: center;
  }

  .grid-event.clipped-top:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-start: 2px;
  }

  .grid-event.clipped-bottom:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-end: 2px;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .event-content {
    height: auto;
  }

  .grid-event[data-grid-title-fit] .summary-row {
    transform: translateY(var(--calendar-card-grid-title-shift, 0px));
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary-row {
    display: flex;
    overflow: visible;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary {
    display: flex !important;
    align-items: center;
    min-width: 0;
    padding: 0;
    margin: 0;
    text-indent: 0;
    overflow: visible;
    white-space: nowrap;
    -webkit-line-clamp: unset;
    zoom: var(--calendar-card-grid-title-scale, 1);
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary
    > :not(.event-title) {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary
    > .event-title {
    display: block !important;
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
    text-overflow: ellipsis;
    -webkit-line-clamp: unset;
    --calendar-card-title-ink-room: 0px;
  }

  /* One line, cut along the inline axis for its ellipsis and nowhere else. See "Marks above and
     below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event:is(
        [data-grid-title-fit='measuring'],
        [data-grid-title-fit='compact'],
        [data-grid-title-fit='blank']
      )
      .summary
      > .event-title {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* The compact title is one line with one ellipsis at its end, as it was before titles
     were split into words. Inline words lay out exactly like the single text node they
     replaced, so a word that would cross the end is cut mid-word by that ellipsis rather
     than dropped whole, which is what an inline-block at a line's end would do. */
  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .title-word {
    display: inline;
    max-width: none;
    overflow: visible;
    vertical-align: baseline;
    padding-inline: 0;
    margin-inline: 0;
  }

  /* A fitted (compact) title scrolls with scroll_long_titles like any other one-line title,
     but its ellipsis above outranks the clip a moving title takes, and an ellipsis can hide an
     inline-block wider than its line whole, leaving "…" alone. So a fitted title that moves
     gives the ellipsis up, and keeps it while pending or with reduce motion on. Measuring and
     blank blocks hold the text still: one is being laid out, the other shows nothing. */
  @media (prefers-reduced-motion: no-preference) {
    .grid-event[data-grid-title-fit='compact']
      .summary
      > .event-title.title-scrollable.title-overflowing:not([data-title-motion='pending']) {
      text-overflow: clip;
    }
  }

  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='blank'])
    .event-title-scroll {
    display: inline !important;
    animation: none !important;
    transform: none !important;
    will-change: auto;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .time-location {
    display: none;
  }

  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='blank']):not(
      [data-grid-title-labels]
    )
    .summary-row {
    visibility: hidden;
  }

  /* A blank block in a lane shows its labels alone, on the one line the fitted title would have
     had, where it has no room for a title (fitCompactGridTitles in grid-title-fit.ts). Grid view
     draws no lane headers, so a block's label is what says whose it is. Only the title, and
     anything in its row beside the summary, is hidden: nothing is made visible, so a block that
     is itself hidden, as a dropped event's origin is until the card refreshes, hides its labels
     with it. */
  .grid-event[data-grid-title-fit='blank'][data-grid-title-labels]
    :is(.summary > .event-title, .summary-row > :not(.summary)) {
    visibility: hidden;
  }

  /* Showing its labels alone, a block cuts a text label too wide for its one line
     (fitCompactGridTitles). The label then takes whatever room the labels before it leave, a
     picture's say, rather than a line of its own beside them, and the title, which is not
     shown, takes none. */
  .grid-event[data-grid-title-fit='blank'] .summary > .calendar-label[data-grid-label-cut] {
    flex: 0 1 auto;
    min-width: 0;
  }

  .grid-event[data-grid-title-fit='blank']
    .summary:has(> .calendar-label[data-grid-label-cut])
    > .event-title {
    flex: 0 0 0;
  }

  /* Where not even a letter and "…" of a text label fit beside a picture, an icon or an emoji,
     the text label is left out and the others are shown alone. */
  .grid-event[data-grid-title-fit='blank'] .summary > [data-grid-label-omitted] {
    display: none;
  }

  /* ----- Cascaded overlaps -----

     overlap_layout: cascade draws a later event over part of a longer one. Two things
     make that safe, and both live here.

     A RAISED block is painted over an earlier one and hides it. It cannot simply be
     translucent like every other block: its tint would composite over the tint beneath, so a
     block stacked on its own calendar would darken and one stacked on another calendar
     would blend into a third color. The renderer draws a BACKDROP just before it, in the
     same box, which rebuilds what a block standing alone has under it -- the card, the
     weekend tint, the hour and slot rules -- and the block is then filled like any other,
     its tint landing on that copy. It matches a standalone block in color and ruling, and
     nothing of the block beneath shows. Never text, which the layout keeps out from under it.

     A sibling rather than a layer of the block, because the copied rules have to be sized
     to the band's height, which is 100cqh against .grid-day-plane. Inside the block, 100cqh
     would mean the block, which is a size container for its own text rungs. The copy is the
     real pattern (GRID_RULE_GRADIENTS), shifted up by the backdrop's own top: the same clamp
     .grid-event computes, restated in container units because a percentage in
     background-position does not mean the band. The renderer writes that top in cqh for
     the purpose; it is the same number it writes as a percentage for the block.

     🚨 The weekend tint and the rules are masked by the card color's own alpha, and that is
     what keeps a translucent card right. The card color is the backdrop's base, so on a card
     at 40% the base hides only 40% of what is beneath: the real rules and the real weekend
     tint still show through at 60%, and copies drawn at full strength on top made the lines
     visibly heavier inside a stacked block and the weekend tint lighter. Masked by the base's
     alpha, each copy adds exactly what the base took away. On an opaque card the mask is
     solid and changes nothing. The block beneath still shows through a translucent card at
     the same 60%; nothing in CSS can take that away, and it is what everything behind the
     card does too.

     The rules carry .grid-rules' own mask as well, in the same container units: the body's
     first row belongs to the band's frame rule, so the copy must not draw there either. Only
     a backdrop touching the body's top -- a clipped one -- ever reaches that row.

     It also carries a hairline outline in its own accent, at 20% strength. Two events
     from one calendar have identical fills, so a block stacked on another of its calendar
     otherwise has no edge at all, its accent bar sitting inside it. The accent rather than
     white or black,
     so the line reads as part of the event rather than as a frame around it. Drawn on the
     accessible layer's pseudo-element, which spans the block's padding box exactly, at
     z-index -1, which paints it over the fill and under the text like an inset shadow, so
     it takes no room from the text and none of the sizes below have to know about it.

     The outline runs around all four sides. While the bar was a border on the block's
     leading edge, that side was left to the bar, because an outline beside it read as a bar
     thicker than every unstacked block's; the bar now sits 3px inside the block, so the
     outline is the block's edge on that side as on the others. Only raised blocks carry any
     of this: a block beneath has nothing on top of it to be told apart from.

     A CONTENT-LIMITED block has part of it covered by a later one. Its text keeps to the
     uncovered part: above its first nested block, and before the first later block to its
     right. The renderer writes that part as two unitless ratios and the conversion to a
     size happens here, because it needs pixels the geometry module may not know -- the
     block's padding, the room its accent bar takes, and the gaps around it.

     The disclosure then becomes the size container instead of the block, so every rung
     below answers for the space the text really has. A block nothing covers keeps the
     container on itself, exactly as before.

     Across, the text's chrome is the same in both states: the text start, the 4px padding
     at the end and the column gap on either side (--calendar-card-grid-text-chrome). In the
     normal state 100% is the block's content box, so all of it is added back before scaling
     and taken off after. In the compact state the disclosure is positioned against the
     padding box, which is the whole block, so only the two gaps are added back, and all of
     the chrome is still taken off. Down, the normal state adds back the 2px padding above
     and below; the compact one is inset 1px above and below instead, which is what the 2px
     in its formula pays for. Every formula resolves to exactly the uncovered size at a
     ratio of 1. */
  /* The outline below sits at z-index -1, which only lands above the fill when the block
     is its own stacking context. Size containment alone does not make it one. */
  .grid-event-raised {
    isolation: isolate;
  }

  /* Shares .grid-event's box, so the two cannot be placed apart, and gives back what a
     block needs and a backdrop must not have: the size container would make 100cqh mean the
     backdrop instead of the band, and the padding would inset its layers. */
  .grid-event-backdrop {
    --calendar-card-grid-backdrop-base: var(
      --calendar-card-background-color,
      var(--card-background-color)
    );
    --calendar-card-grid-backdrop-rules-y: calc(
      -1 *
        clamp(
          0px,
          calc(var(--calendar-card-grid-raised-top) + var(--calendar-card-grid-block-gap-above)),
          calc(100cqh - min(var(--calendar-card-grid-block-floor), 100cqh))
        )
    );
    container: none;
    padding: 0;
    background-color: var(--calendar-card-grid-backdrop-base);
    pointer-events: none;
  }

  .grid-event-backdrop-ground,
  .grid-event-backdrop-rules {
    position: absolute;
    inset: 0;
  }

  .grid-event-backdrop-ground {
    -webkit-mask-image: linear-gradient(
      var(--calendar-card-grid-backdrop-base),
      var(--calendar-card-grid-backdrop-base)
    );
    mask-image: linear-gradient(
      var(--calendar-card-grid-backdrop-base),
      var(--calendar-card-grid-backdrop-base)
    );
  }

  .grid-day-body.weekend .grid-event-backdrop-ground {
    background-color: var(--calendar-card-grid-weekend, transparent);
  }

  /* Today's tint, repainted the same way, and only where it is set. Unset, the first rule
     resolves to transparent, which a weekday's ground already was, and the second falls back
     to the weekend tint, which a weekend day's already was; so a card without the option
     paints what it painted before it. Set, it wins on a weekend day too, as the stripe does. */
  .grid-day-body.today .grid-event-backdrop-ground {
    background-color: var(--calendar-card-grid-today, transparent);
  }

  .grid-day-body.today.weekend .grid-event-backdrop-ground {
    background-color: var(
      --calendar-card-grid-today,
      var(--calendar-card-grid-weekend, transparent)
    );
  }

  .grid-event-backdrop-rules {
    background-image: ${GRID_RULE_GRADIENTS};
    background-size: 100% 100cqh;
    background-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    background-repeat: no-repeat;
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    -webkit-mask-size: 100% 100cqh;
    mask-size: 100% 100cqh;
    -webkit-mask-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    mask-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }

  .grid-event-raised > .grid-event-accessible::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    box-sizing: border-box;
    border: 1px solid
      color-mix(in srgb, var(--calendar-card-event-accent-bar-color, transparent) 20%, transparent);
    border-radius: 4px;
    pointer-events: none;
  }

  .grid-event-raised.clipped-top > .grid-event-accessible::before {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event-raised.clipped-bottom > .grid-event-accessible::before {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* Without color-mix() (Safari before 16.2) the shorthand above is invalid, and a raised block
     loses its edge against the one it overlaps. The accent cannot be made translucent there, so
     the edge is a neutral gray at the mix's strength. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .grid-event-raised > .grid-event-accessible::before {
      border: 1px solid rgba(128, 128, 128, 0.2);
    }
  }

  .grid-event.grid-event-content-limited {
    container: none;
  }

  .grid-event.grid-event-content-limited .grid-event-disclosure {
    --calendar-card-grid-text-gaps: calc(
      var(--calendar-card-grid-block-gap-above) + var(--calendar-card-grid-block-gap-below)
    );
    --calendar-card-grid-text-gutters: calc(2 * var(--calendar-card-grid-event-gap));
    --calendar-card-grid-text-chrome: calc(
      var(--calendar-card-grid-text-start) + 4px + var(--calendar-card-grid-text-gutters)
    );
    container: calendar-card-grid-event / size;
    height: calc(
      var(--calendar-card-grid-text-block-ratio, 1) *
        (100% + 4px + var(--calendar-card-grid-text-gaps)) -
        (4px + var(--calendar-card-grid-text-gaps)) - var(--calendar-card-grid-text-below, 0px)
    );
    width: calc(
      var(--calendar-card-grid-text-inline-ratio, 1) *
        (100% + var(--calendar-card-grid-text-chrome)) - var(--calendar-card-grid-text-chrome)
    );
    overflow: hidden;
    /* Room at its inline start, where the block's own padding lies beyond it, for the first
       letter of each row; see "Marks above and below the line". Its end is where the block
       covering this one begins, and stays the edge of the text. */
    padding-inline-start: var(--calendar-card-grid-block-room);
    margin-inline-start: calc(-1 * var(--calendar-card-grid-block-room));
  }

  .grid-event.grid-event-content-limited:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-end: auto;
    inset-inline-end: auto;
    height: calc(
      var(--calendar-card-grid-text-block-ratio, 1) * (100% + var(--calendar-card-grid-text-gaps)) -
        (2px + var(--calendar-card-grid-text-gaps)) - var(--calendar-card-grid-text-below, 0px)
    );
    width: calc(
      var(--calendar-card-grid-text-inline-ratio, 1) *
        (100% + var(--calendar-card-grid-text-gutters)) - var(--calendar-card-grid-text-chrome)
    );
  }

  /* A to-do's circle at its end leaves no title's room beside it (circledLayout in grid.ts): the
     text starts under the circle, across the whole event, in a space of its own the fitting never
     sees. What leads the title, its avatar or its first label, stays beside the circle. */
  .grid-event-under-todo {
    --calendar-card-grid-text-below: var(--calendar-card-grid-text-under);
  }

  .grid-event.grid-event-under-todo .grid-event-disclosure {
    position: relative;
    overflow: visible;
    inset-block-start: var(--calendar-card-grid-text-below);
    padding-inline-start: 0;
    margin-inline-start: 0;
  }

  .grid-event.grid-event-under-todo:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    position: absolute;
  }

  .grid-event.grid-event-under-todo[data-grid-title-fit] .grid-event-lead {
    margin-block-start: 1px;
  }

  .grid-event-lead {
    position: absolute;
    inset-block-start: calc(
      var(--calendar-card-grid-todo-middle) - var(--calendar-card-grid-text-below) - 2px
    );
    inset-inline-start: 0;
    display: flex;
    max-width: calc(100% - 24px);
    overflow: hidden;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    white-space: nowrap;
    transform: translateY(-50%);
  }

  .past-event .grid-event-lead {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  .grid-event-lead > :not(:first-child) {
    display: none;
  }

  /* Beside the circle, where an event is no taller: the letters there is room for. */
  .grid-event.grid-event-beside-todo .grid-event-disclosure {
    --calendar-card-grid-text-chrome: calc(
      var(--calendar-card-grid-text-start) + var(--calendar-card-grid-text-gutters)
    );
  }

  .grid-event.grid-event-beside-todo[data-grid-title-fit='blank']:not([data-grid-title-labels])
    .summary-row {
    visibility: inherit;
  }

  .grid-event.grid-event-beside-todo[data-grid-title-fit='blank'] .summary > .event-title {
    text-overflow: clip;
  }

  /* Stands in for events the column had no room to draw. Dashed so it reads as a
     placeholder rather than as an event in its own right.

     A narrow strip, sized for its count by grid-overflow-strip.ts, so the count gets the
     full width rather than a block's text padding. A count wider still, two digits in a
     large font, is let out past the dashes rather than clipped: a +12 cut down to a +1
     would undercount what is hidden, and that is the one thing this block exists not to
     do. */
  .grid-event-overflow {
    display: flex;
    align-items: center;
    justify-content: center;
    padding-inline: 0;
    overflow: visible;
    border: 1px dashed var(--secondary-text-color);
    background: transparent;
    color: var(--secondary-text-color);
  }

  .grid-event-overflow-label {
    font-size: var(--calendar-card-font-size-time);
    white-space: nowrap;
  }

  /* ===== The now indicator =====

     Four parts, all in one color: --calendar-card-grid-now-ink, the now ink a list row writes
     "Now" in (.event-now, above), mixed from the now_color Grid resolves, which the renderer
     writes as --calendar-card-grid-now-color: time_grid's now_color, else the card's own. Darker
     than the stored color on a light card and lighter on a dark one, so the pill's time, written
     in the page's background color, and both lines stand off the card in either.

       .grid-now-pill   on the hour axis, the current time in the page's color on the ink,
                        hiding the hour labels it covers (.grid-axis-pill .grid-axis-label,
                        below); its end meets the first day's leading rule, where the lines begin
       .grid-now-rail   a faint line at the same height across every day of the window, from
                        the pill on, so the pill and today's line read as one line through the week
       .grid-now-line   today's own line, solid, from its dot to the column's end
       .grid-now-dot    centered on today's leading day rule; left out where today is the first
                        day and the pill is drawn, since the line then starts at the pill

     Drawn only while the window holds today and the time is inside the band; elsewhere none of
     it is.

     Every part is centered on the time. The two lines are borders rather than filled boxes:
     a browser rounds a border's width to whole device pixels once, and a box's edges each on
     its own, so a filled line came out a device pixel thicker at some minutes than at others
     where the scale is not whole. Both have the same top in boxes of the same height, so they
     round alike and meet without a step.

     The dot and the pill are taller than the line by a multiple of 2px, so half of that is whole
     pixels and they round as the line does; where round() is missing or wrong (Chrome before
     125, Safari before 17) the pill can sit half a pixel off it.

     A border's width is rounded down, so below 1.34 device pixels a CSS pixel 1.5px would be a
     single one, too thin to see from across a room on a tablet at 1.33. There it is two, and on
     a screen at about 1 it is the one it would be, written as such so it is centered. */
  .grid-container {
    --calendar-card-grid-now-width: 1.5px;
    --calendar-card-grid-now-faint: 0.15;
    --calendar-card-grid-now-pill-height: 1.26em;
  }

  @media (max-resolution: 1.34dppx) {
    .grid-container {
      --calendar-card-grid-now-width: 1.7px;
    }
  }

  @media (max-resolution: 1.19dppx) {
    .grid-container {
      --calendar-card-grid-now-width: 1px;
      --calendar-card-grid-now-faint: 0.2;
    }
  }

  @supports (width: round(1px, 2px)) and (contain-intrinsic-size: 1px) {
    .grid-container {
      --calendar-card-grid-now-pill-height: calc(
        var(--calendar-card-grid-now-width) +
          round(1.26em - var(--calendar-card-grid-now-width), 2px)
      );
    }
  }

  /* Over everything the hours draw: the blocks with their text, accent bars, faces and rings, the
     to-dos, the vertical day rules at z-index 1, and at z-index 3 with the rule closing the hours,
     which comes before it in the grid and would cover it in the last minute. One line, so nothing
     of it can stand a pixel off the rest. Under what opens over the grid: the rows pinned above the
     hours, a crammed grid's pinned axis, and an event while a drag moves it (below). It takes no
     press.

     It starts at the dot's center, half the gutter before the column, which on the first day is
     the pill's end, and runs past the column's end across the gutter and over the next day's
     rule. The last day has no rule after it, and the renderer sets --calendar-card-grid-now-end
     to 0px there, so it ends at its own edge. */
  .grid-now-line {
    position: absolute;
    inset-inline: calc(-0.5 * var(--calendar-card-grid-gap, 0px))
      calc(-1 * var(--calendar-card-grid-now-end, var(--calendar-card-grid-gap, 0px)));
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-width));
    border-top: var(--calendar-card-grid-now-width) solid var(--calendar-card-grid-now-ink);
    pointer-events: none;
    z-index: 3;
  }

  /* What a press in the hours holds, an event it draws or moves or a to-do it moves, floats over the
     line until it is let go, coming after it in the day, ringed in its own color. The card marks
     what it draws it into (_paintNew). A to-do's marker or pill comes as .grid-carried. */
  .grid-new-event[data-lifted] > .grid-event,
  .grid-new-event[data-lifted] > .grid-event-backdrop {
    z-index: 3;
  }

  .grid-new-event[data-lifted] > .grid-event {
    --calendar-card-state-color: var(--calendar-card-event-accent-bar-color);
  }

  .grid-new-event[data-lifted] > :is(.grid-event, .grid-banner),
  .grid-new-event[data-lifted] .grid-carried {
    box-shadow: 0 0 0 1px var(--calendar-card-state-color);
  }

  /* When it starts, after the title, where it has no time row to say so: a block its fit left none
     (_markUntimed), and a to-do's marker. The time is never cut; the title gives way to it on the
     one line they share. In the color of the event's own times, a to-do's in the secondary ink. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row::after,
  .grid-new-event[data-lifted] .grid-carried::after {
    content: '· ' var(--calendar-card-grid-carried-time);
    flex: none;
    white-space: nowrap;
    color: var(--secondary-text-color);
    zoom: var(--calendar-card-grid-carried-scale, 1);
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row::after {
    margin-inline-start: 0.3em;
    font-size: var(--calendar-card-font-size-event);
    line-height: inherit;
    color: var(--calendar-card-color-time);
  }

  /* Too narrow for both, as a lane of a phone's day: the time alone, smaller where it is wider still
     (fitCarriedTime). */
  .grid-new-event[data-lifted] > .grid-event[data-untimed~='alone'] .summary {
    display: none !important;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed~='alone'] .summary-row::after,
  .grid-new-event[data-lifted] .grid-carried[data-untimed]::after {
    margin-inline-start: 0;
    content: var(--calendar-card-grid-carried-time);
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    visibility: visible;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary {
    flex: 0 1 auto;
    width: auto;
    min-width: 0;
    white-space: nowrap;
  }

  /* Nothing under the title, which would lift it off the time's line. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed] :is(.summary, .event-title) {
    padding-block-end: 0 !important;
  }

  /* Where even the time alone is too wide, its bar gives way before its size does, as a to-do's ring. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed~='bare'] {
    --calendar-card-grid-text-start: 3px;
    padding-inline-end: 1px;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed~='bare'] > .event-accent-bar {
    display: none;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .event-title {
    display: block;
    min-width: 0;
    text-overflow: ellipsis;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .title-word {
    display: inline;
    max-width: none;
  }

  /* Under the pinned rows none of it is drawn, whatever their ground: a transparent card's hides
     nothing, and the line would run through the all-day events. The line's own place in the
     scrolling area, less the pinned rows' height, times all four parts, so they go together as the
     line meets the rows. Without named scroll timelines (Safari before 26) it is as hidden as what
     else scrolls there. */
  @supports (timeline-scope: --a) {
    .grid-container {
      timeline-scope: --calendar-card-now;
    }

    .grid-now-line {
      view-timeline: --calendar-card-now block;
      view-timeline-inset: var(--calendar-card-pinned-head-height, 0px) 0px;
    }

    .grid-head[data-pinned] ~ .grid-now-pill-track,
    .grid-head[data-pinned] ~ .grid-now-rail,
    .grid-head[data-pinned] ~ .grid-day-body > .grid-now-line,
    .grid-head[data-pinned] ~ .grid-day-body > .grid-now-dot {
      animation: calendar-card-now-under-head linear both;
      animation-timeline: --calendar-card-now;
      animation-range: exit 0% exit 100%;
    }
  }

  @keyframes calendar-card-now-under-head {
    to {
      visibility: hidden;
    }
  }

  /* The dot that marks which column the line belongs to, centered on the day's leading rule:
     the gutter's middle, half the gutter before the column. Over the blocks and the day rules.
     8px taller than the line, so the two round alike. */
  .grid-now-dot {
    --calendar-card-grid-now-dot: calc(var(--calendar-card-grid-now-width) + 8px);
    position: absolute;
    inset-inline-start: calc(
      -0.5 * (var(--calendar-card-grid-gap, 0px) + var(--calendar-card-grid-now-dot))
    );
    width: var(--calendar-card-grid-now-dot);
    height: var(--calendar-card-grid-now-dot);
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-dot));
    border-radius: 50%;
    background: var(--calendar-card-grid-now-ink);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    /* A hairline of the card's own color around it, so the dot stands off the day rule it sits
       on and off an event's fill. */
    box-shadow: 0 0 0 1px var(--calendar-card-background-color, var(--card-background-color));
    pointer-events: none;
    z-index: 2;
  }

  /* The faint line across every day, one element over all of them, from where the pill ends, the
     first day's leading rule (below). On today's line's rung, over the events, the to-dos and the
     rule closing the hours: beneath the events it was gone wherever one lay over another, since
     such a block is drawn on an opaque ground. A small share of the color, so the text it crosses
     stays easy to read, the same on past and future days, and a little more where the line is a
     single pixel wide. Before the day bodies in
     the grid, so today's line and an event a drag moves are over it. */
  .grid-now-rail {
    grid-column: 2 / -1;
    grid-row: 4;
    position: relative;
    pointer-events: none;
    z-index: 3;
  }

  .grid-now-rail::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: var(--calendar-card-grid-now-top);
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-width));
    border-top: var(--calendar-card-grid-now-width) solid var(--calendar-card-grid-now-ink);
    opacity: var(--calendar-card-grid-now-faint);
    pointer-events: none;
  }

  /* The time, bold at the hour labels' size, in the page's color on the ink, as tall as a
     label's line and a quarter, and fully rounded. Tabular digits, so it holds one width as the
     minutes change.

     It keeps the axis where the hour labels put it. Its end meets the first day's leading rule,
     half the gutter past the axis, where the lines begin, and it reaches back past the labels into
     the card's inline padding, which the events area keeps unclipped in Grid for it
     (.grid-view:not(.days-scroll) .content-container). Kept inside the axis vertically at the
     band's ends.

     Its place across is set on .grid-now-pill-anchor around it, a zero-width strip down the axis,
     and its room in the sizer on .grid-now-pill-sample around its copy there, both in the axis's
     own font: the gutter and the card's padding may be written in em, which on the pill itself
     would be the time's em, not the grid's. */
  .grid-now-pill,
  .grid-now-pill-sample > span {
    font-size: var(--calendar-card-font-size-time);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: var(--calendar-card-grid-now-pill-height);
    padding-inline: 0.33em;
    white-space: nowrap;
  }

  /* The axis's cell over the axis, widened by the pill's reach and end, so a clip both ways keeps
     it in the band. Inside the axis, which clipped top and bottom alone, Safari cut its start. */
  .grid-now-pill-track {
    position: relative;
    margin-inline: calc(-1 * var(--calendar-card-grid-pill-reach))
      calc(-1 * var(--calendar-card-grid-pill-end));
    overflow: hidden;
    pointer-events: none;
  }

  /* How far the pill may reach before the axis, into the card's padding: all of it but 3px, so it
     stands clear of the card's edge. A crammed grid's events area scrolls, which clips at its own
     edge where the axis starts, so there it may reach none. And how far past the axis it ends: at
     the first day's leading rule, half the gutter on, where the faint line and today's line
     begin. */
  .grid-container {
    --calendar-card-grid-pill-reach: calc(var(--calendar-card-grid-inset, 0px) - 3px);
    --calendar-card-grid-pill-end: calc(0.5 * var(--calendar-card-grid-gap, 0px));
  }

  ha-card.days-scroll .grid-container {
    --calendar-card-grid-pill-reach: 0px;
  }

  /* The pill-wide reading (22:58) in the axis's hidden sizer, less what the pill takes from beyond
     the axis: its reach, the axis's own padding and its end past the axis. At the shipped sizes
     that is about the width of an hour label, so the axis keeps the labels' width. Where it is
     not, a larger time font or a padding a theme took away, the axis widens just enough for the
     pill, whether or not today is shown, so paging never moves the days. */
  .grid-axis-sizer .grid-now-pill-sample {
    font-size: inherit;
    line-height: inherit;
    height: 0;
    margin-inline-start: calc(
      -1 *
        (
          var(--calendar-card-grid-pill-reach) +
            ${GRID_AXIS_PADDING_START_PX + GRID_AXIS_PADDING_END_PX}px +
            var(--calendar-card-grid-pill-end)
        )
    );
  }

  .grid-now-pill-anchor {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    pointer-events: none;
  }

  .grid-now-pill {
    position: absolute;
    inset-inline-end: 0;
    top: clamp(
      0px,
      calc(var(--calendar-card-grid-now-top) - 0.5 * var(--calendar-card-grid-now-pill-height)),
      calc(100% - var(--calendar-card-grid-now-pill-height))
    );
    border-radius: 0.63em;
    background: var(--calendar-card-grid-now-ink);
    /* Printed without backgrounds too, as the lines are, which are borders. */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    /* The page's background rather than the card's, as the filled all-day pill's ink: the card's
       may be transparent, and the time would be drawn in nothing. */
    color: var(
      --primary-background-color,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    text-align: center;
  }

  /* The faint line, and the line of a first day that is today, start where the pill ends. */
  .grid-now-rail {
    margin-inline-start: calc(
      var(--calendar-card-grid-pill-end) - var(--calendar-card-grid-gap, 0px)
    );
  }

  .grid-now-line-from-pill {
    inset-inline-start: calc(
      var(--calendar-card-grid-pill-end) - var(--calendar-card-grid-gap, 0px)
    );
  }

  /* An hour label the pill covers is not drawn, as a label under a badge would be: it moves a
     whole axis down, where the axis clips it. Measured in pixels from the label's center to the
     pill's, both as placed, clamps included, so it holds at any hour height, under a fixed height
     that compresses the hours and at any label cadence; the two meet once that distance is under
     the pill's half height, 0.63 of a label's em, and a label's ink, 0.4 of it. max(d, -d) is the
     distance's size, which needs no abs(). The overlap is scaled by a hundred thousand, so the
     move is a step: a label overlapping by a thousandth of a pixel already goes the whole axis.
     Scaled by a thousand, one a few hundredths of a pixel inside the cutoff moved by only some of
     the axis, and stood beside the wrong hour. */
  .grid-axis-pill .grid-axis-label {
    --calendar-card-grid-label-at: clamp(
      0px,
      calc(var(--calendar-card-grid-axis-label-top) - 0.5em),
      calc(100% - 1em)
    );
    --calendar-card-grid-label-off: calc(
      var(--calendar-card-grid-label-at) +
        0.5em - clamp(0.63em, var(--calendar-card-grid-now-top), calc(100% - 0.63em))
    );
    top: calc(
      var(--calendar-card-grid-label-at) +
        clamp(
          0px,
          calc(
            (
                1.03em - max(
                    var(--calendar-card-grid-label-off),
                    -1 * var(--calendar-card-grid-label-off)
                  )
              ) *
              100000
          ),
          100%
        )
    );
  }

  /* Forced colors drop backgrounds and recolor borders. The pill, today's line and the dot take
     system colors instead: the pill as a highlight, the line and dot in the text color. The faint
     line is decoration, and is left out. */
  @media (forced-colors: active) {
    .grid-now-pill,
    .grid-now-dot {
      forced-color-adjust: none;
      background: CanvasText;
      box-shadow: none;
    }

    .grid-now-pill {
      background: Highlight;
      color: HighlightText;
    }

    .grid-now-line {
      border-color: CanvasText;
    }

    .grid-now-rail {
      display: none;
    }
  }

  /* ===== MONTH VIEW STYLES ===== */

  /* The same 16px inset as column and grid view, which the toolbar's row counts on
     (UI.TOOLBAR_ROW_INSET): the first day's cell starts at the card's padding, so the title's
     margin and the toolbar's would put both past it. */
  .calendar-card-pro.month-view {
    padding-inline: 16px;
  }

  .calendar-card-pro.month-view .card-header {
    margin-inline-start: 0;
  }

  .calendar-card-pro.month-view .card-toolbar {
    padding-inline-start: 0;
  }

  .calendar-card-pro.month-view .fetch-error {
    margin-inline-start: 0;
  }

  /* A month is one height, which the card has before anything is drawn: a Sections dashboard's
     slot, which ha-card fills, or the height the month: block asks for, which the card writes on
     ha-card (monthCardStyle). The content area takes what the title, the toolbar and a notice
     leave of it, so the shared height and max_height, which size the content area in the other
     views, do nothing here. It scrolls only where the card is too short for the month's floors
     below, or for a narrow month's weeks and the least of its list.

     The one card with no height of its own is a narrow month whose list grows under a cap: the
     card writes height: auto and the cap on ha-card, and 0 1 auto here, so the content is as tall
     as what it holds, up to the cap, and scrolls past it. A basis of 0 would leave it no height at
     all in a card that takes its height from its content. */
  .calendar-card-pro.month-view .content-container {
    display: flex;
    flex: var(--calendar-card-month-content-flex, 1 1 0);
    flex-direction: column;
    min-height: 0;
    height: auto;
    max-height: none;
  }

  /* The weekday names, then the week rows sharing what the names leave of the content area: six,
     or under month -> start: week as many as --calendar-card-month-rows says, which the renderer
     writes only where they are not six. Each is
     at least a date and one line under its rule, which the card measures from the probes below and
     writes here as --calendar-card-month-week-min, and the month at least the names and its
     weeks at that, --calendar-card-month-min, both in the card's own pixels (measureMonthFloors). Until it
     has, each is reckoned in the card's em. Never a bare 1fr and never a basis taken from the
     content: either would let a week's lines size the week the line capacity is read from. So a
     row's height never depends on its events, the card stays one height from page to page, and the
     capacity the card measures cannot move the rows it was measured from. Below the floors the
     content area scrolls, and no text shrinks.

     Nothing here sets a font size. Each piece of text sets its own option once, as a list row's
     do, so a relative size is measured against the card's text and never against another
     option's (tests/font-size-nesting.test.ts). The wide month writes the event and time sizes
     again on itself, from cell_event_font_size and cell_time_font_size (cellConfig), so its
     lines, bars and "+N more" read the cells' sizes while a day's list and the panel, outside
     it, read the card's.

     The rules are the theme's divider at 75%, as Grid's are, between parts of one whole: weeks,
     days and the narrow form's weeks and list. The one under the weekday names is the card's
     stronger header rule, the theme's text color at 18%, as Grid's under its date row is.
     Without color-mix() both take the theme's divider as it is (below).

     The text of a line and of "+N more" starts 5px past the accent stripe's width: the stripe
     sits 0.5px into its line, whose 3px margin keeps it, the hover wash and the focus ring off the
     day's rule, and the text clears it by 4.5px, which reads as about 0.45 of the 12px title once
     the first letter's own side bearing is counted. Both read it from here. */
  .month-container {
    display: grid;
    flex: 1 1 0;
    min-height: var(
      --calendar-card-month-min,
      calc(var(--calendar-card-month-rows, 6) * (2.4em + 11px) + 1.2em + 7px)
    );
    grid-template-rows: auto repeat(
        var(--calendar-card-month-rows, 6),
        minmax(var(--calendar-card-month-week-min, calc(2.4em + 11px)), 1fr)
      );
    position: relative;
    box-sizing: border-box;
    --calendar-card-month-rule: color-mix(
      in srgb,
      var(--divider-color, rgba(127, 127, 127, 0.25)) 75%,
      transparent
    );
    --calendar-card-month-header-rule: color-mix(
      in srgb,
      var(--primary-text-color) 18%,
      transparent
    );
    --calendar-card-month-text-start: calc(5px + var(--calendar-card-line-width-vertical));
  }

  /* What the card measures the line capacity from (measureMonthCapacity), drawn nowhere: three
     empty boxes, each as tall as what it stands for, in the font that is set in. The date line is
     laid out as a 1st's is, its month beside its number: 5px above and 3px below the taller of
     the today tile's 1.2em in the day's size and the month's 1em line box in its own, two struts
     centered across it as the parts are. Every week is counted as holding a month, so one
     capacity holds for all six, and a large month_font_size costs every week the room it costs
     the 1st's; where show_month is off no 1st draws its month, so the probe drops that strut
     (data-month none) and the month's size costs nothing. Each strut sets its own size, as the
     part it stands for does, and the box none, so a keyword or a percentage resolves as the date
     line's does. A line is its 1.2em line box with 0.25px of padding and 0.75px of margin above
     and below, which a bar takes as well, so at the default 12px title lines sit 16.4px apart,
     about 1.37 times the title, and two stacked bars keep 1.5px between them. A line is as tall as the
     taller of its title and its time, so one box is set in each one's font and the card takes the
     taller.
     Boxes rather than layout heights, so a scale an ancestor applies reaches all of them and the
     week alike. tests/month-dom.test.ts pins them against what they stand for. */
  .month-probe {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    visibility: hidden;
    pointer-events: none;
  }

  .month-probe[data-probe='date'] {
    display: flex;
    align-items: center;
    padding-block: 5px 3px;
  }

  .month-probe[data-probe='date']::before {
    content: '';
    height: 1.2em;
    font-size: var(--calendar-card-font-size-day);
  }

  .month-probe[data-probe='date']::after {
    content: '';
    height: 1em;
    font-size: var(--calendar-card-font-size-month);
  }

  .month-probe[data-probe='date'][data-month='none']::after {
    content: none;
  }

  .month-probe[data-probe='title'] {
    height: calc(1.2em + 2px);
    font-size: var(--calendar-card-font-size-event);
  }

  .month-probe[data-probe='time'] {
    height: calc(1.2em + 2px);
    font-size: var(--calendar-card-font-size-time);
  }

  /* The same two at each text_scale a calendar sets, whose probes carry that scale's sizes. */
  .month-probe[data-probe='scaled-title'] {
    height: calc(1.2em + 2px);
    font-size: var(--calendar-card-font-size-event);
  }

  .month-probe[data-probe='scaled-time'] {
    height: calc(1.2em + 2px);
    font-size: var(--calendar-card-font-size-time);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .month-container {
      --calendar-card-month-rule: var(--divider-color, rgba(127, 127, 127, 0.25));
      --calendar-card-month-header-rule: var(--divider-color, rgba(127, 127, 127, 0.25));
    }
  }

  .month-weekdays {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    padding-block-end: 7px;
  }

  /* Over its column's date, at the inline end, set in a little less far than the date. Its own
     padding is also the room for marks leaning past its ends. */
  .month-weekday {
    min-width: 0;
    padding-inline: 9.5px;
    overflow: hidden;
    font-size: var(--calendar-card-font-size-weekday);
    line-height: 1.2;
    color: var(--calendar-card-color-weekday, var(--primary-text-color));
    text-align: end;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* One row: seven day columns, and the lines the renderer writes inline: the date line, then
     one per line the capacity holds, then whatever is left. Each line is as tall as what is on
     it, a line everywhere empty taking none. Every cell, date, bar, line and "+N" is placed on
     it explicitly. An event text_scale draws larger takes as many lines as it is tall. Clipped
     even so, so a row the card has not measured yet never grows past its height. */
  .month-week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    min-height: 0;
    overflow: hidden;
    border-block-start: 1px solid var(--calendar-card-month-rule);
    /* The wide Month draws every title in its weeks a step lighter than other layouts, its lines'
       and its bars' alike, in cells too dense for 500 (backlog item 680). Its Day List and Day
       Panel draw rows, as other layouts do; the narrow form's weeks draw no titles. */
    --calendar-card-font-weight-event: 400;
  }

  /* The first week's rule is the one under the weekday names, in either form. */
  .month-weekdays + .month-week {
    border-block-start-color: var(--calendar-card-month-header-rule);
  }

  /* A wide month's weekday names stay at the top of the scrolling events area while the weeks
     scroll under them, marked data-pinned while the area scrolls (headPin in utils/head-pin.ts).
     A narrow month's do not: its weeks and its day's list scroll as one. z-index 3 lifts them
     over everything a week draws. Over its ground (Pinned rows) the row draws the header rule
     the first week draws under it, once that week has scrolled under, from the same scroll
     timeline. Without one it draws the rule always, on the same pixels, and the first week draws
     none, so the rule is not laid twice while the area rests at its top. */
  .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
    position: sticky;
    top: 0;
    z-index: 3;
  }

  @supports (animation-timeline: scroll()) {
    .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
      animation:
        calendar-card-pinned-ground linear both,
        calendar-card-month-weekdays-rule linear both;
      animation-timeline: scroll(nearest block);
      animation-range: 0px 1px;
    }
  }

  @supports not (animation-timeline: scroll()) {
    .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
      box-shadow: 0 1px 0 var(--calendar-card-month-header-rule);
    }

    .month-container:not(.month-narrow) > .month-weekdays[data-pinned] + .month-week {
      border-block-start-color: transparent;
    }
  }

  @keyframes calendar-card-month-weekdays-rule {
    from {
      box-shadow: 0 1px 0 transparent;
    }
    to {
      box-shadow: 0 1px 0 var(--calendar-card-month-header-rule);
    }
  }

  /* A day that takes focus, or that a search rings, is brought into view below the pinned
     names; the card writes their height on the area. */
  .month-weekdays[data-pinned] ~ .month-week,
  .month-weekdays[data-pinned] ~ .month-week * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  /* The day's own box, behind its events, spanning every line of its column. Its empty space is
     the day's target, for day_tap_action. The rule between two days is its start edge.

     Never positioned: a positioned box paints, and is hit, after every unpositioned sibling, so
     the cell would cover the all-day bars and "+N more" drawn after it and take their presses. */
  .month-day {
    grid-row: 1 / -1;
    min-width: 0;
    border-inline-start: 1px solid var(--calendar-card-month-rule);
  }

  /* A day's cell with the keyboard's focus, in either form: ringed inside its edges, which the
     bars, lines and "+N more" drawn over it keep clear of, so the ring shows on a busy day too.
     A pointer's focus draws none. */
  .month-day:focus {
    outline: none;
  }

  .month-day:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* ----- The weekend's and today's tints -----

     month -> weekend_background_color and month -> today_background_color, Grid's two options,
     which the renderer writes on the month as --calendar-card-month-weekend and
     --calendar-card-month-today only where they paint, so the transparent fallbacks are the off
     state. Both shade the day's cell, in either form: the wide form's spans every line of its
     column and paints first, under the date, the bars and the lines, and the narrow form's is
     the number with its capsule. A day of the months either side takes them as well, since its
     dimming acts on its date or its contents, never on the cell. The weekday names, the day list
     and the panel hold no cell, and stay clear.

     The same three rules as Grid's backdrops: unset, today's rule resolves to transparent on a
     weekday and to the weekend's tint on a weekend day, which is what each painted without it;
     set, today's replaces the weekend's rather than stacking a second translucent color on it.

     The today tile and the narrow form's selection mark are the date's number, inside the
     cell, and the focus ring is an outline, so all three draw over the tint. A pressed day's
     wash is a background image, which paints over the cell's color whichever rule set it. */
  .month-day.weekend {
    background-color: var(--calendar-card-month-weekend, transparent);
  }

  .month-day.today {
    background-color: var(--calendar-card-month-today, transparent);
  }

  .month-day.today.weekend {
    background-color: var(
      --calendar-card-month-today,
      var(--calendar-card-month-weekend, transparent)
    );
  }

  .month-day:first-child {
    border-inline-start: none;
  }

  /* The date at the top inline end of its day, on the row's first line. The 1st of a month
     carries its month, whose literal spaces and dots are kept: the parts are flex items, which
     would otherwise lose a space standing on its own. A press goes through it to the day beneath.

     The number takes day_font_size and the month month_font_size, each on its own part, so
     neither is measured against the other, as in a list's date column. The line itself sets no
     size: its height is an empty strut's, the tile's 1.2em in the day's size, or on a 1st the
     month's line box where that is taller, and the date probe stands for the taller of the two. */
  .month-date {
    display: flex;
    grid-row: 1;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
    padding: 5px 11.5px 3px;
    line-height: 1;
    white-space: nowrap;
    pointer-events: none;
  }

  .month-date::before {
    content: '';
    height: 1.2em;
    font-size: var(--calendar-card-font-size-day);
  }

  .month-date > .day {
    font-size: var(--calendar-card-font-size-day);
    font-weight: 400;
  }

  .month-date-month {
    font-size: var(--calendar-card-font-size-month);
    color: var(--calendar-card-color-month, var(--primary-text-color));
    white-space: pre;
  }

  /* The existing tile, set in the date's size. Its own centering margin would push it to the
     middle of the line, so it sits at the end like any date. Month marks today with the tile or
     not at all: under any other today_indicator, today's number is drawn as any other day's in
     both forms, as the other layouts draw it beside a dot. */
  .month-date > .day.today-tile,
  .month-date > .day.month-picked {
    margin: 0;
  }

  .month-date > .day.today-tile {
    font-weight: 500;
  }

  /* The wide month fills the tile: the indicator color itself, with Home Assistant's text on the
     primary color for the digits in the same weight, as the narrow form marks today while it is
     the selected day. Among a day's colored lines and bars the wash, at 1.2 to 1.5 to 1 against
     the card, does not stand out; the fill, at 3.3 to 1 in Home Assistant's light theme and 5.2 to
     1 in its dark one, does; where the browser has relative colors the fill is darkened for its
     digits' sake (Month's two filled tiles, below). Light digits read thinner on a fill than dark
     ones on a wash, hence the weight. The ink is redefined rather than the color set, since the digits
     take it inline (Leaves.ownDateColors), so a today_day_color or weekend_day_color still wins as
     on every tile. Set on the tile alone, so what reads the wash and the ink from ha-card, the
     week-number pill and the week separators, keeps the list's tile.

     Its corners are the narrow tile's too, short of a pill. With a squircle they are that tile's
     own 0.6em, 9.6px at the month's 16px dates, half this tile's height. A plain corner of 0.6em
     would round its ends into a pill, so without one it takes 0.41em, the narrow tile's 34% of
     its side, of this tile's height. The list's tile keeps 0.27em and 0.456em. */
  .month-container:not(.month-narrow) .month-date > .day.today-tile {
    background: var(--calendar-card-today-indicator-color);
    font-weight: 600;
    --calendar-card-today-indicator-ink: ${todayTileInk};
  }

  .month-container:not(.month-narrow) .month-date > .day.today-tile,
  .month-date > .day.month-picked {
    border-radius: 0.41em;
  }

  @supports (corner-shape: squircle) {
    .month-container:not(.month-narrow) .month-date > .day.today-tile,
    .month-date > .day.month-picked {
      border-radius: 0.6em;
    }
  }

  /* Days of the months either side of the one the header names. Their events stay as they are;
     only the date steps back, once: to 60%, as a past event does, where the default date ink still
     reads 4.5:1 on Home Assistant's default light and dark cards (at 45% it read 3.0:1 and 3.7:1),
     and stays below a weekend's secondary ink. A color or a past fade the card sets for the date
     still applies, under this one. */
  .month-day.other-month + .month-date {
    opacity: 0.6;
  }

  /* Today is not faded among another month's days. Its tile is a fill with its own ink, measured
     whole (Month's two filled tiles, below), and at 60% its digits read 2.5:1 on the light card;
     without the tile, today's number is still the day the card is about. */
  .month-day.other-month.today + .month-date {
    opacity: 1;
  }

  /* The week number, dimmed in the first cell's corner, across the date line from the date. It
     answers no press, which belongs to the day beneath it. */
  .month-week-number {
    grid-column: 1;
    grid-row: 1;
    align-self: start;
    justify-self: start;
    padding: 5px 8.5px 0;
    font-size: var(--calendar-card-week-number-font-size);
    line-height: 1.2;
    color: var(--calendar-card-week-number-color);
    opacity: 0.55;
    pointer-events: none;
  }

  /* A bar is Grid's banner, set on a line: a line's padding and margin, so it is as tall as a line
     and two stacked bars keep 1.5px between them, and 3px of the day's rules at an end
     where its event starts or ends. Where it carries on into the next row or came from the one
     before, it runs to the cell's edge, so the two pieces line up. */
  .month-bar {
    margin: 0.75px 3px;
    padding-block: 0.25px;
  }

  .month-bar-labeled-title {
    display: flex;
    align-items: baseline;
  }

  .month-bar-start-label {
    flex: none;
    min-width: 0;
    max-inline-size: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--calendar-card-font-size-event);
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .month-bar-start-label {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .month-bar:not(.grid-banner-timed) > .month-bar-start-label {
    margin-inline-end: 0.3em;
  }

  .grid-banner.continues-before .month-bar-start-label::before {
    content: var(--calendar-card-banner-carry-before, '\\25C2\\00A0');
  }

  .grid-banner.continues-before .month-bar-labeled-title::before {
    content: none;
  }

  .month-bar-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  .month-bar.continues-before {
    margin-inline-start: 0;
  }

  .month-bar.continues-after {
    margin-inline-end: 0;
  }

  /* A bar's times and length are the time's, in its size and color, as a line's time is, and its
     title the event's.
     So the timed and lasting banner, which in Grid sets the event size for its title and times
     to inherit, sets none here, and each part reads its own: none is measured against another,
     and the banner's container queries measure in the card's em. */
  .month-bar.grid-banner-timed,
  .month-bar.grid-banner-lasts {
    font-size: inherit;
  }

  .month-bar.grid-banner-timed .grid-banner-title,
  .month-bar.grid-banner-lasts .grid-banner-title {
    font-size: var(--calendar-card-font-size-event);
  }

  .month-bar .grid-banner-time,
  .month-bar .grid-banner-duration {
    font-size: var(--calendar-card-font-size-time);
    color: var(--calendar-card-color-time);
  }

  /* A timed event: Column's row trimmed to one line. Its accent bar, a short stripe with round
     ends, its title cut with an ellipsis, and its start time at the line's end in the time's
     size and color. The text starts where "+N more" does, past the stripe. A line is a box of
     its own, whose padding is its room. */
  .month-line {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
    margin: 0.75px 3px;
    padding-block: 0.25px;
    padding-inline: var(--calendar-card-month-text-start) 5px;
    border-radius: 4px;
    overflow: hidden;
    line-height: 1.2;
    white-space: nowrap;
    container: calendar-card-month-line / inline-size;
  }

  /* The stripe about as tall as the default 12px title, set 0.125px above the line box's middle,
     so it stands level with the text's capitals and reaches a little past them at both ends,
     rather than standing level with the box. */
  .month-line > .event-accent-bar {
    inset-block: 1.25px 1.5px;
    inset-inline-start: 0.5px;
    border-radius: 999px;
  }

  /* A line is one line of text high, so its picture stays the text's height whatever
     label_image_size says. The day's list and the panel draw rows, which take it. */
  .month-line-label {
    display: inline-flex;
    flex: none;
    align-items: center;
    font-size: var(--calendar-card-font-size-event);
    --calendar-card-label-image-size: 1em;
  }

  .month-line-label > * {
    margin-inline-end: 4px;
  }

  .month-line-title {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    font-size: var(--calendar-card-font-size-event);
    color: var(--calendar-card-color-event);
    text-overflow: ellipsis;
    /* Room at its inline edges; see "Marks above and below the line". */
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The weight every title of the month's days reads (.month-week), held at no specificity: the
     title declared none before it read the property, so a card-mod rule naming the class set it,
     and this one, later in the cascade, would otherwise win over it (backlog item 680). */
  :where(.month-line-title) {
    font-weight: var(--calendar-card-font-weight-event, 500);
  }

  /* A title running against the dashboard carries its own direction (titleAgainstDashboard in
     text-direction.ts), so a line too short for it cuts it at its own end: on a Hebrew dashboard
     an English title read "…rterly report". It carries one only then, so its end is the
     dashboard's start, and aligning it there keeps it beside its label as every other line's
     title is. A title that overflows starts at its own start whatever this says. Only the two
     directions the card names: a title whose markup reads its own direction, dir="auto", has no
     dashboard side to keep to, and aligning it to its end would push it away from what leads it. */
  .month-line-title:is([dir='ltr'], [dir='rtl']) {
    text-align: end;
  }

  .month-line-time {
    flex: none;
    margin-inline-start: 4px;
    font-size: var(--calendar-card-font-size-time);
    color: var(--calendar-card-color-time);
    font-variant-numeric: tabular-nums;
  }

  /* An event under way writes its time in the now ink, as a list or column row does. */
  .month-line.event-now .month-line-time {
    color: var(--calendar-card-now-ink);
  }

  /* The time gives way before the title, so a narrow day still names its events: below about
     a dozen letters of room, measured in the line's own width. Without container queries,
     before Safari 16, the time always shows. */
  @container calendar-card-month-line (width < 7em) {
    .month-line-time {
      display: none;
    }
  }

  /* Past events dim as a row's content does (.past-event .event-content), the stripe kept. */
  .month-line.past-event > :not(.event-accent-bar) {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  /* The time is not faded as far as the title. In its default ink, the secondary text, it already
     steps back, and the past fade on top of it read 2.7:1 on the light card and 3.1:1 on the dark
     one. So it takes the fade divided by 0.7: the default 60% draws it at 86%, 4.6:1 and 4.9:1,
     still a step below the faded title (4.8:1 and 5.5:1), and a stronger fade takes it down with
     the title, 30% drawing it at 43%; from 70% up it is whole. */
  .month-line.past-event > .month-line-time {
    opacity: min(1, calc(var(--calendar-card-past-event-opacity, 0.6) / 0.7));
  }

  /* On a day a tint shades, the weekend's 4% by default, the same time read 4.3:1 on the light card:
     divided by 0.68 there, it draws at 88%, 4.6:1 light and 4.7:1 dark, still below the title on
     that tint (4.7:1 and 5.2:1). One share cannot do both: at 88% on a plain day the time would
     read above its title. The renderer marks only a past line on a tinted day (on-tint). Where the
     card sets the times' color, the rule after this one wins over both, by one class more. */
  .month-line.past-event.on-tint > .month-line-time {
    opacity: min(1, calc(var(--calendar-card-past-event-opacity, 0.6) / 0.68));
  }

  /* A time in a color the card sets fades as the title does, reading the fade on the time itself,
     so a rule that sets it on a line or its time reaches the time too. */
  .month-line.past-event.own-time-color > .month-line-time {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  /* "+N more", on a day's last line: plain secondary text in the titles' size, starting where
     the lines' titles do, so it reads as one more line. A button, whose own padding is its room. */
  .month-more {
    align-self: center;
    justify-self: start;
    min-width: 0;
    max-width: 100%;
    margin: 0 3px;
    padding-block: 1px;
    padding-inline: var(--calendar-card-month-text-start) 3px;
    overflow: hidden;
    border: none;
    border-radius: 4px;
    background: none;
    font: inherit;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    color: var(--secondary-text-color);
    text-align: start;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  @media (hover: hover) {
    .month-more:hover {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .month-more:active {
    background-color: ${EVENT_WASH_PRESSED};
  }

  .month-more:focus {
    outline: none;
  }

  .month-more:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  .month-line.search-ring {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
    animation: ccp-search-ring 2s ease-out forwards;
  }

  .month-line.search-ring:focus-visible {
    animation-name: ccp-search-ring-to-focus;
  }

  @media (prefers-reduced-motion: reduce) {
    .month-line.search-ring,
    .month-line.search-ring:focus-visible {
      animation: none;
    }
  }

  /* A day pressed where a tap on it adds an event washes as a column's header does. As an image,
     one solid layer over the cell's color rather than a color of its own, so a shaded weekend or
     today washes over its shade: a color here would replace the shade, and on a weekend today
     lose to the tint's more specific rule. */
  .month-day[data-add-pressed] {
    background-image: linear-gradient(${WASH_GROUND}, ${WASH_GROUND});
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .month-day[data-add-pressed] {
      background-image: linear-gradient(rgba(128, 128, 128, 0.16), rgba(128, 128, 128, 0.16));
    }

    @media (hover: hover) {
      .month-more:hover {
        background-color: rgba(128, 128, 128, 0.08);
      }
    }

    .month-more:active {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  /* ===== MONTH VIEW: THE NARROW FORM =====
   *
   * Below month -> min_day_width a day, as a phone's calendar draws its month: the weekday names
   * centered over their days, and each day its number with one capsule under it, a segment per
   * event in its calendar's color, a single event a dot. Rows are as tall as their days, and the
   * weeks as tall as their rows, whatever the card's height; the wide form's floors do nothing
   * here. Week numbers sit in a narrow gutter before the first day, UI.MONTH_WEEK_GUTTER wide,
   * which the card counts when it decides the form. The day selected is listed under the weeks
   * (.month-day-list). */
  /* The narrow form closes its weeks with a rule, which sets them off from the day's list under
     them. The wide form draws none: its last week ends at the card's own edge, a few pixels below,
     where a second line would only double it. */
  .month-container.month-narrow {
    flex: none;
    min-height: 0;
    grid-template-rows: auto repeat(var(--calendar-card-month-rows, 6), auto);
    --calendar-card-month-week-gutter: 22px;
    border-block-end: 1px solid var(--calendar-card-month-rule);
  }

  .month-narrow.with-week-numbers > .month-weekdays,
  .month-narrow.with-week-numbers > .month-week {
    grid-template-columns: var(--calendar-card-month-week-gutter) repeat(7, minmax(0, 1fr));
  }

  .month-narrow > .month-weekdays {
    padding-block-end: 4px;
  }

  .month-narrow .month-weekday {
    padding-inline: 0;
    text-align: center;
  }

  /* A weekend's names and numbers step back, unless the card names a color for them, which
     the renderer writes inline. */
  .month-narrow .month-weekday.weekend {
    color: var(--secondary-text-color);
  }

  .month-narrow > .month-week {
    overflow: visible;
  }

  /* A day: its number, and its capsule under it. The whole day is what a tap selects, so its
     box spans its column; the rules between days are the wide form's alone. */
  .month-narrow .month-day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    grid-row: auto;
    padding-block: 6px;
    border-inline-start: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .month-narrow .month-date {
    padding: 0;
    justify-content: center;
  }

  /* A narrow day's number box is taller than the date line, so it needs no strut. */
  .month-narrow .month-date::before {
    content: none;
  }

  /* Every number sits in the same box, so today's tile, the selected day's mark and the
     pointer's tile draw around it without moving it, and in one shape: this box, its 0.6em
     corner, and today's tile's continuous corners where the browser draws a squircle
     (.day.today-tile). Without one, all three are plain round. The tile centers its digits its
     own way, on their cap height where the browser can, so only the other numbers are made flex
     boxes here. */
  .month-narrow .month-date > .day {
    box-sizing: border-box;
    width: 1.75em;
    height: 1.75em;
    margin: 0;
    border-radius: 0.6em;
  }

  @supports (corner-shape: squircle) {
    .month-narrow .month-date > .day {
      corner-shape: squircle;
    }
  }

  .month-narrow .month-date > .day:not(.today-tile) {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* A month's 1st under start: week names its month (renderNarrowDay): the short month over the
     number, both in the number's box, so the row keeps its height. Both are set smaller to fit:
     the number here, from day_font_size, and the month inline, from month_font_size and capped
     so it still fits beside the number (NARROW_FIRST_MONTH_CAP in month.ts). The month is at a
     label's weight so it still reads at that size, and a long name widens the box, with the mark
     or tile around it, rather than running past them. Each is a line of its own, on today's tile
     too, which is a block where the browser trims its text. */
  .month-narrow .month-date > .day.month-first {
    flex-direction: column;
    width: auto;
    min-width: 1.75em;
    padding-inline: 0.2em;
    line-height: 1;
  }

  .month-narrow .month-date > .day.month-first > * {
    display: block;
  }

  .month-narrow .month-date > .day.month-first > .month-date-month {
    font-weight: 600;
    white-space: nowrap;
  }

  .month-narrow .month-date > .day.month-first > :last-child {
    font-size: 0.875em;
  }

  /* The day selected, where today's tile is not on it: a neutral mark, the theme's text color
     with the card's background as its ink, as distinct from today's tile as a phone's. Today
     takes the same mark where today_indicator draws no tile, since Month then draws no mark of
     today's own. */
  .month-narrow .month-day.month-selected .month-date > .day:not(.today-tile),
  .month-day[aria-selected='true'] + .month-date > .day:not(.today-tile) {
    background: ${selectedDayFill};
    color: ${selectedDayInk};
    font-weight: 600;
  }

  @media (forced-colors: active) {
    .month-day[aria-selected='true'] + .month-date > .day:not(.today-tile) {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }

    .month-day[aria-selected='true'] + .month-date > .day.today-tile {
      outline: 2px solid Highlight;
    }
  }

  /* A day under the pointer, or pressed, that is not the day selected: a gray tile in the
     number's box above, the shape of today's tile and the selected day's mark (backlog items 716
     and 752), the text color at 10%, 20% pressed. A faint step toward the mark a tap draws, and
     gray rather than the accent, which on any other day would read as a second, fainter today.
     Laid over the number's own fill as a gradient, so on today's tile it deepens the tile rather
     than replacing it; as a gradient it changes at once, which no browser interpolates. Without
     color-mix() the card's neutral gray stands in. */
  ha-card {
    --calendar-card-day-mark-hover: color-mix(in srgb, var(--primary-text-color) 10%, transparent);
    --calendar-card-day-mark-pressed: color-mix(
      in srgb,
      var(--primary-text-color) 20%,
      transparent
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    ha-card {
      --calendar-card-day-mark-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      --calendar-card-day-mark-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  @media (hover: hover) {
    .month-narrow .month-day:not(.month-selected):hover .month-date > .day {
      background-image: linear-gradient(
        var(--calendar-card-day-mark-hover),
        var(--calendar-card-day-mark-hover)
      );
    }
  }

  .month-narrow .month-day:not(.month-selected):active .month-date > .day {
    background-image: linear-gradient(
      var(--calendar-card-day-mark-pressed),
      var(--calendar-card-day-mark-pressed)
    );
  }

  /* In forced colors, where the tile is discarded, the day outlines its hover dashed and its
     press doubled, as every control does (HOVER MOTION), and never over the keyboard's ring. */
  @media (forced-colors: active) {
    @media (hover: hover) {
      .month-narrow .month-day:not(.month-selected):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .month-narrow .month-day:not(.month-selected):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }

  /* Today's tile selected: filled, in the indicator's color, with Home Assistant's text on it.
     The ink is redefined rather than the color set, as on the wide month's tile, since the
     digits take it inline (Leaves.ownDateColors), so a today_day_color or weekend_day_color
     still wins as on every tile. */
  .month-narrow .month-day.month-selected .month-date > .day.today-tile {
    background: var(--calendar-card-today-indicator-color);
    font-weight: 600;
    --calendar-card-today-indicator-ink: ${todayTileInk};
  }

  /* Month's two filled tiles, darkened until white digits pass WCAG's 4.5 to 1. The digits are
     16px at 600, which is not large text, and Home Assistant's own light-blue primary gave them
     3.3 to 1. A color lighter than 0.54 in OKLab lightness is scaled toward black until it
     reaches it, its a and b by the same factor: that is its linear RGB times one number, so it
     keeps its hue and stays inside sRGB, where lowering the lightness alone pushed a saturated
     green out of gamut and back up to 4.1 to 1 once clipped. A color already that dark is left
     exactly as it is. White then measures at least 4.7 to 1 on every sRGB color
     (tests/today-tile.test.ts sweeps them). The digits are white rather than the theme's text on
     its primary, because a theme that set that dark for a pale primary would now be drawing it on
     a darkened fill. A browser without relative colors keeps the plain fill above. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .month-container:not(.month-narrow) .month-date > .day.today-tile,
    .month-narrow .month-day.month-selected .month-date > .day.today-tile {
      background: ${todayTileFill};
      --calendar-card-today-indicator-ink: #fff;
    }
  }

  /* Another month's day steps back as on the wide form: its date to 60%, once, and its marks,
     which are no text, to 45%. A weekend's date does not also step back to the secondary text
     there (renderNarrowDay), which took it to 2.0:1. */
  .month-narrow .month-day.other-month > * {
    opacity: 0.45;
  }

  .month-narrow .month-day.other-month > .month-date {
    opacity: 0.6;
  }

  .month-narrow .month-day.other-month.today > .month-date {
    opacity: 1;
  }

  /* A narrow day's capsule: a 6px segment per event, so one event is a dot, growing to 36px at
     six. It grows no further: from the seventh event every segment shrinks by the same share,
     since each starts at the same width and shrinks by the same factor. A cell narrower than 40px,
     on a card under 312px, or 334px with week numbers, holds it 2px clear of each edge, so two
     neighbors' capsules never meet. The segments abut, and the capsule rounds its ends. */
  .month-narrow-marks {
    display: flex;
    height: 6px;
    max-width: min(36px, calc(100% - 4px));
    border-radius: 999px;
    overflow: hidden;
  }

  .month-narrow-mark {
    flex: 0 1 auto;
    width: 6px;
    min-width: 0;
  }

  /* The week number, centered in its gutter beside its week, the current week's at full
     strength. */
  .month-narrow .month-week-number {
    grid-column: auto;
    grid-row: auto;
    align-self: center;
    justify-self: center;
    padding: 0;
  }

  .month-narrow .month-week-number.current {
    opacity: 1;
    font-weight: 600;
  }

  /* ===== MONTH VIEW: THE DAY LIST =====
   *
   * The selected day's events under a narrow month's weeks: its name in full, then List's rows
   * without their date column, drawn as a list row is in every respect (td.event), or the card's
   * "no events". Its own space is the day's, for day_tap_action; where that runs something, its
   * name is a button.
   *
   * The list takes what the weeks leave of the card, and its rows' box what the header leaves of
   * the list, by flex with a basis of 0, so neither is ever sized by the day's events and a tap
   * from day to day never moves the card. The card fits the day's rows to that box from a staged
   * copy beside the list (.month-day-list-probe) and draws the ones that fit and "+N more"; the
   * box cuts at its foot as a guard, never as the way rows are left out. The list is at least its
   * header, its padding and the taller of "+N more" and "No events", which the card measures and
   * writes here as --calendar-card-month-list-min, and below that the card's content scrolls the
   * weeks and the list as one. Until it has, the least is reckoned in the card's em. The least is
   * the whole list's, its padding included, as the card measures it.
   *
   * Padding above the day's name and none below the rows: the rows' box runs to the content's foot,
   * so the card keeps under the last row or "+N more" what it keeps under every layout's events,
   * the content's 1px and its own padding, and the rows have the rest. A row and "+N more" carry
   * their own space under their text.
   *
   * Under a cap with no height, the card writes none for --calendar-card-month-list-flex, and the
   * list and its box are as tall as the rows the card fitted under the cap. */
  .month-day-list {
    box-sizing: border-box;
    display: flex;
    flex: var(--calendar-card-month-list-flex, 1 1 0);
    flex-direction: column;
    min-height: var(--calendar-card-month-list-min, calc(2.4em + 33px));
    padding-block: 12px 0;
  }

  .month-day-list-header {
    flex: none;
    padding-block: 2px 8px;
    border-radius: 6px;
  }

  /* An add button's ring, drawn 2px inside its box, and its hover wash keep 4px off the day's
     name at either end, as the list layout's date column keeps its own inside its padding. The
     room is the button's own: the content clips anything reaching past the weeks' edge, so the
     name moves 6px in rather than the box 6px out. */
  .month-day-list-header.day-add-button {
    padding-inline: 6px;
  }

  /* Its wash is a layer behind the name (THE DAY'S WASH), the header's own box less half the
     room under the name, so it stops 4px short of the first row rather than touching it, and
     nothing moves. */
  .month-day-list-header.day-add-button {
    position: relative;
    isolation: isolate;
  }

  .month-day-list-header.day-add-button::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0 0 4px;
    border-radius: inherit;
    background-color: var(--calendar-card-day-add-wash, transparent);
    pointer-events: none;
  }

  .month-day-list-date {
    font-size: var(--calendar-card-font-size-weekday);
    font-weight: 600;
    line-height: 1.2;
    color: var(--calendar-card-color-weekday, var(--primary-text-color));
  }

  /* The day named in full, read out rather than shown; what is shown is the form below that
     fits, which assistive technology does not read. */
  .month-day-list-name {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  /* The day's name on one line whatever the width, so the list, which keeps room for its rows,
     is as tall on every day. Each box is one line tall and wraps: its form shows where it fits
     beside the empty-looking box in front of it, and wraps onto a hidden line below where it
     does not, which leaves that box the line to itself. That box holds the shorter forms the
     same way, so the longest form that fits is the one shown. Beside a form that fits, the box
     in front gets a millionth of the spare room, too little to show anything; alone on its line
     it gets all of it. No form is drawn wider than its box, so nothing is cut at a box's side.
     Marks above and below the line keep the room a clamping box keeps above its first line,
     0.375em, here below it too: padding inside the cut, given back by a negative margin, with
     the hidden lines 0.75em further down, past that room and the marks reaching up from them.
     See "Marks above and below the line". */
  .month-day-list-fit {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    row-gap: 0.75em;
    height: 1.2em;
    padding-block: 0.375em;
    margin-block: -0.375em;
    overflow: hidden;
  }

  /* The outermost box sits on the header's line, as the name did when it was text alone, so the
     header is as tall as it was and the name where it was, wherever the full name fits. */
  .month-day-list-date > .month-day-list-fit {
    display: inline-flex;
    width: 100%;
  }

  /* A line tall even where it holds nothing, as the last one does, so the hidden lines below it
     start past the room under the line rather than inside it. */
  .month-day-list-rest {
    flex: 1 0 0;
    min-width: 0;
    min-height: 1.2em;
  }

  /* On its baseline, so each box, and the outermost on the header's line, takes its baseline from
     the form shown rather than from the box in front of it. */
  .month-day-list-form {
    flex: 1000000 0 auto;
    align-self: baseline;
    white-space: nowrap;
  }

  .month-day-table {
    margin: 0;
  }

  .month-day-list-empty {
    padding-block: 4px 8px;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    color: var(--secondary-text-color);
  }

  /* The rows' box: what the header leaves of the list, whatever the day holds. The rows the card
     fitted to it end inside it, so the cut cuts nothing it draws; it only keeps a row from
     spilling over the card's foot for the moment between a change of size and the card's fit,
     and nothing in it scrolls. At its foot alone, so a mark above the first row's line still
     shows; see "Marks above and below the line". Each part of a row keeps to one line
     (MonthDay.monthRowsConfig), so a row is as tall here as staged. */
  .month-day-list-rows {
    flex: var(--calendar-card-month-list-flex, 1 1 0);
    min-height: 0;
    clip-path: inset(-1em -1em 0 -1em);
  }

  /* In the overlay the box lists every row and scrolls them, under weeks that stay where they are
     (MonthNarrow.scroll); the cut is the scroll's own. Its rows keep their own padding, as the
     card's content scroller's do. It runs to the card's foot, under the device's home indicator,
     and keeps the card's foot room inside its scroll instead, where its last row comes to rest
     (--calendar-card-overlay-foot, below). A scroll that reaches either end stays in the box, and
     where no row takes focus the box does, ringed as an event is. */
  .month-day-list-rows.scrolls {
    overflow: hidden auto;
    overscroll-behavior: contain;
    clip-path: none;
    padding-block-end: var(--calendar-card-overlay-foot, 0px);
  }

  /* While some of the day's events end below where the rows come to rest, a pill over the list's
     foot says how many, in the words of "+N more", and a press pages down (renderListBelow). It
     floats over the rows, so it is drawn opaque: the toolbar buttons' tint over the card's
     background, so it looks like them, lifted by a shadow. Its words are "+N more"'s. */
  .month-day-list.scrolls {
    position: relative;
  }

  .month-day-list-below {
    position: absolute;
    inset-inline: 0;
    bottom: calc(var(--calendar-card-overlay-foot, 0px) + 8px);
    display: flex;
    align-items: center;
    gap: 4px;
    width: max-content;
    margin: 0 auto;
    padding-block: 6px;
    padding-inline: 8px 12px;
    border: none;
    border-radius: 16px;
    background:
      linear-gradient(
        color-mix(in srgb, var(--primary-text-color) 8%, transparent),
        color-mix(in srgb, var(--primary-text-color) 8%, transparent)
      ),
      var(--calendar-card-background-color, var(--card-background-color));
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.24);
    font: inherit;
    font-size: var(--calendar-card-font-size-time);
    font-weight: 500;
    line-height: 1.2;
    color: var(--secondary-text-color);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .month-day-list-below {
      background:
        linear-gradient(rgba(128, 128, 128, 0.15), rgba(128, 128, 128, 0.15)),
        var(--calendar-card-background-color, var(--card-background-color));
    }
  }

  .month-day-list-below-icon {
    flex: none;
    width: 18px;
    height: 18px;
    fill: currentColor;
  }

  .month-day-list-rows.scrolls:focus {
    outline: none;
  }

  .month-day-list-rows.scrolls:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* "+N more", after the rows that fit and the gap the rows keep between them: plain secondary
     text where the rows' titles start, a button the width of the list. 4px under its text rather
     than 7px, as it is the last thing in the list and the card's padding follows it: with the 7px
     under a row's text, a narrow card in its default Sections slot fell under 2px short of
     listing a sixth row. */
  .month-day-list-more {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding-block: 7px 4px;
    padding-inline: calc(12px + var(--calendar-card-line-width-vertical)) 12px;
    border: none;
    border-radius: 6px;
    background: none;
    font: inherit;
    font-size: var(--calendar-card-font-size-time);
    font-weight: 500;
    line-height: 1.2;
    color: var(--secondary-text-color);
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .month-day-table + .month-day-list-more {
    margin-top: var(--calendar-card-event-gap, 0px);
  }

  @media (hover: hover) {
    .month-day-list-more:hover {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .month-day-list-more:active {
    background-color: ${EVENT_WASH_PRESSED};
  }

  .month-day-list-more:focus {
    outline: none;
  }

  .month-day-list-more:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* The selected day's list, staged for the card to fit the list from: every row and "+N more",
     laid out as wide as the list, and taking no room, out of sight. */
  .month-day-list-probe {
    height: 0;
    overflow: hidden;
    visibility: hidden;
  }

  @media (hover: hover) {
    .month-day-list-header.day-add-button:hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }
  }

  .month-day-list[data-add-pressed] > .month-day-list-header {
    --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .month-day-list-header.day-add-button:hover {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
      }

      .month-day-list-more:hover {
        background-color: rgba(128, 128, 128, 0.08);
      }
    }

    .month-day-list-more:active {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }

    .month-day-list[data-add-pressed] > .month-day-list-header {
      --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
    }
  }
`;
