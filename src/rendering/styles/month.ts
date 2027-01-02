/**
 * Month view's own rules: the weeks, their bars and lines, the narrow form and the day list below it.
 * Each piece's place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the
 * cascade.
 */

import { type CSSResult, css, unsafeCSS } from 'lit';

import { PINNED_GROUND } from './pinned';
import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
  WASH_GROUND,
} from './wash';
import { TRACK_WEEKS } from '../../utils/month-follow';
import { TILE_GROW, TILE_REST, TILE_SHRINK } from '../day-tile';
import {
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
  todayTileWhite,
} from '../month-marks';

/** The foot of a narrow month at full size, whose day list runs to the screen's edge. */
export const monthOverlayStyles: CSSResult = css`
  :host([in-overlay]) ha-card:has(.month-day-list-rows.scrolls) {
    padding-bottom: 0;
  }

  :host([in-overlay]) ha-card:has(.month-under) {
    padding-bottom: 0;
  }
`;

/** The wide month, the narrow one and its day list. */
export const monthStyles: CSSResult = css`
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
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
    font-size: var(--calendar-card-font-size-day);
  }

  .month-probe[data-probe='date']::after {
    content: '';
    height: var(--calendar-card-text-em, 1em);
    font-size: var(--calendar-card-font-size-month);
  }

  .month-probe[data-probe='date'][data-month='none']::after {
    content: none;
  }

  .month-probe[data-probe='title'] {
    height: calc(1.2 * var(--calendar-card-text-em, 1em) + 2px);
    font-size: var(--calendar-card-font-size-event);
  }

  .month-probe[data-probe='time'] {
    height: calc(1.2 * var(--calendar-card-text-em, 1em) + 2px);
    font-size: var(--calendar-card-font-size-time);
  }

  /* The same two at each text_scale a calendar sets, whose probes carry that scale's sizes. */
  .month-probe[data-probe='scaled-title'] {
    height: calc(1.2 * var(--calendar-card-text-em, 1em) + 2px);
    font-size: var(--calendar-card-font-size-event);
  }

  .month-probe[data-probe='scaled-time'] {
    height: calc(1.2 * var(--calendar-card-text-em, 1em) + 2px);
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

  /* A page's weeks, or the day listed under them, in no box of their own but while it turns
     (page-turn.ts), when they pass under what stands over them. */
  .month-pane,
  .month-sheet {
    display: contents;
  }

  .month-pane[data-turns] {
    position: relative;
    display: block;
    flex: none;
    grid-row: 2 / -1;
    overflow: hidden;
  }

  /* Safari before 17 parses it and paints nothing of such a box. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .month-pane[data-turns] {
      overflow: visible clip;
    }
  }

  .month-pane[data-turns] > .month-sheet {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  /* The rule under the weekday names stands meanwhile. */
  .month-weekdays + .month-pane[data-turns]::after {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    border-block-start: 1px solid var(--calendar-card-month-header-rule);
  }

  .month-weekdays + .month-pane[data-turns] > .month-sheet > .month-week:first-child {
    border-block-start-color: var(--calendar-card-month-rule);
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
  .month-weekdays + .month-pane > .month-sheet > .month-week:first-child {
    border-block-start-color: var(--calendar-card-month-header-rule);
  }

  /* A wide month's weekday names stay at the top of the scrolling events area while the weeks
     scroll under them, marked data-pinned while the area scrolls (headPin in utils/head-pin.ts).
     A narrow month's do not: its weeks and its day's list scroll as one. z-index 3 lifts them
     over everything a week draws. Over its ground (Pinned ground) the row draws the header rule
     the first week draws under it, once that week has scrolled under. */
  .month-container:not(.month-narrow) > .month-weekdays[data-pinned] {
    position: sticky;
    top: 0;
    z-index: 3;
  }

  .content-container[data-scrolled-under]
    .month-container:not(.month-narrow)
    > .month-weekdays[data-pinned] {
    box-shadow:
      0 1px 0 var(--calendar-card-month-header-rule),
      0 3px 0 var(--calendar-card-pinned-ground, transparent);
  }

  /* A day that takes focus, or that a search rings, is brought into view below the pinned
     names; the card writes their height on the area, and none while they aren't pinned. */
  .month-week,
  .month-week * {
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

  /* ----- A calendar's tinted days (day_tint) -----

     Each week holds a wash per range behind its days, and each day draws the ranges' lines at its
     own foot. The week is a stacking context, with the washes at its bottom and the cells over
     them, both under everything else: so a weekend's shade, today's and a pressed day's paint over
     the wash, and the dates, bars and lines over the cell, which takes no press meant for them. A
     cell is a stacking context too, and its lines are at its bottom: over the day's color, even an
     opaque one, and under a narrow day's number and capsule and the focus ring. A wash is absolute,
     so the grid gives it its days' box and no cell moves for it. */
  .month-container[data-tints] .month-week {
    position: relative;
    isolation: isolate;
  }

  .month-container[data-tints] .month-day {
    position: relative;
    z-index: -1;
  }

  .month-tint {
    position: absolute;
    z-index: -2;
    inset: 0;
    grid-row: 1 / -1;
    pointer-events: none;
  }

  /* A line is a border, which forced colors keep where they drop the wash: its calendar's color
     mixed toward the theme's text, for 3:1 or more over three washes and a weekend's shade. Two
     ranges on one day stand one over the other, in the room of one. */
  .month-day.tint-first::after,
  .month-day.tint-second::before {
    content: '';
    position: absolute;
    z-index: -1;
    border-block-end: 3px solid var(--calendar-card-month-foot-line);
  }

  .month-day.tint-first::after {
    inset-block-end: 0;
    inset-inline: var(--calendar-card-month-foot-first-ends);
    --calendar-card-month-foot-line: color-mix(
      in srgb,
      var(--calendar-card-month-foot-first) var(--calendar-card-month-foot-first-share, 50%),
      var(--primary-text-color)
    );
  }

  .month-day.tint-second::before {
    inset-block-end: 3px;
    inset-inline: var(--calendar-card-month-foot-second-ends);
    --calendar-card-month-foot-line: color-mix(
      in srgb,
      var(--calendar-card-month-foot-second) var(--calendar-card-month-foot-second-share, 50%),
      var(--primary-text-color)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .month-day.tint-first::after,
    .month-day.tint-second::before {
      --calendar-card-month-foot-line: var(--primary-text-color);
    }
  }

  .month-day.tint-thin::before,
  .month-day.tint-thin::after,
  .month-narrow .month-day.tint-first::after {
    border-block-end-width: 2px;
  }

  /* The lines' room at a week's foot, taken from its lines on every page alike: the capacity and
     the floors are measured from the date line, so it stands with that (.month-probe). */
  .month-container[data-tints] > .month-probe[data-probe='date'] {
    padding-block-end: 8px;
  }

  /* A range's name is its event's bar without the fill, a line high like any other. It stands on
     the wash and a weekend's shade rather than on a bar's tint, so its ink takes more of the
     theme's text than a bar's does, for 4.5:1 or more there, and where other ranges wash its days
     too, all of it. An event_color the card writes out is taken as written. */
  .month-tint-name,
  .month-tint-beside {
    margin: 0.75px 3px;
    padding-block: 0.25px;
    line-height: 1.2;
  }

  .event.month-tint-name,
  .event.month-tint-beside {
    --calendar-card-accent-ink: color-mix(
      in srgb,
      var(--calendar-card-accent-ink-source) 35%,
      var(--primary-text-color)
    );
  }

  .event.month-tint-name .own-color,
  .event.month-tint-beside .own-color {
    --calendar-card-title-ink: color-mix(
      in srgb,
      var(--calendar-card-title-ink-source) 35%,
      var(--primary-text-color)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .event.month-tint-name,
    .event.month-tint-beside {
      --calendar-card-accent-ink: var(--primary-text-color);
    }

    .event.month-tint-name .own-color,
    .event.month-tint-beside .own-color {
      --calendar-card-title-ink: var(--primary-text-color);
    }
  }

  .event.over-tints:is(.month-tint-name, .month-tint-beside) {
    --calendar-card-accent-ink: var(--primary-text-color);
  }

  .event.over-tints:is(.month-tint-name, .month-tint-beside) .own-color {
    --calendar-card-title-ink: var(--primary-text-color);
  }

  .month-tint-name.at-foot {
    margin-block-end: 5px;
  }

  /* Beside a date, up to its number or today's tile, 1.5em either way: from the date column's
     width, 1.75em, since a font size itself needn't be a length. */
  .month-tint-beside {
    align-self: center;
    margin-inline-end: calc(var(--calendar-card-date-column-width) / 1.75 * 1.5 + 14px);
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
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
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
  .month-date > .day.today-tile {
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

     It is a square of 1.5em, 24px at the month's
     16px dates: taller than the date line's 1.2em strut, and hanging over it by as much above as
     below, so the date line, the lines under it and the probe that stands for them stay where they
     are. Between a day's rule and its first line there are 28px, which leave 2px on either side. Its
     corners are the narrow tile's, 0.6em with a squircle and 34% of its side without one. The list's
     tile keeps 0.27em and 0.456em. */
  .month-container:not(.month-narrow) .month-date > .day.today-tile {
    background: var(--calendar-card-selection-fill);
    font-weight: 600;
    --calendar-card-today-indicator-ink: ${todayTileInk};
  }

  .month-container:not(.month-narrow) .month-date > .day.today-tile {
    flex: none;
    width: max(1.5em, calc(1.45 * var(--calendar-card-text-em, 1em)));
    height: max(1.5em, calc(1.2 * var(--calendar-card-text-em, 1em)));
    margin-block: -0.15em;
    border-radius: 0.51em;
  }

  @supports (corner-shape: squircle) {
    .month-container:not(.month-narrow) .month-date > .day.today-tile {
      border-radius: 0.6em;
    }
  }

  /* Days of the months either side of the one the header names. Their events stay as they are;
     only the date steps back, once: to 60%, as a past event does, where the default date ink still
     reads 4.5:1 on Home Assistant's default light and dark cards (at 45% it read 3.0:1 and 3.7:1).
     A color or a past fade the card sets for the date
     still applies, under this one. */
  .month-day.other-month + .month-date {
    --calendar-card-date-dim: 0.6;
  }

  /* The fade falls on the date's text alone, never on a selected day's tile over it, which keeps its
     contrast on any day (backlog item 1077): the dim of another month's day, and the card's past fade
     (Leaves.dateEmphasis), which the date part names. */
  .month-date .day-n,
  .month-date .month-date-month,
  .month-date .secondary-date,
  .week-day > .day > .day-n {
    opacity: calc(var(--calendar-card-date-dim, 1) * var(--calendar-card-date-fade, 1));
  }

  /* Today is not faded among another month's days. Its tile is a fill with its own ink, measured
     whole (Month's two filled tiles, below), and at 60% its digits read 2.5:1 on the light card;
     without the tile, today's number is still the day the card is about. */
  .month-day.other-month.today + .month-date {
    --calendar-card-date-dim: 1;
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

  /* Beside a 1st, one line that ends before an unseen copy of the date as wide as it gets, its month moved
     aside for the tile. Where the two don't fit the copy wraps, onto a line of the same height that goes on
     top, and the number falls below what shows (backlog item 1099). */
  .month-week-number.beside-first {
    display: flex;
    flex-wrap: wrap-reverse;
    align-items: flex-end;
    align-content: flex-end;
    align-self: stretch;
    justify-self: stretch;
    contain: size;
    min-width: 0;
    padding-inline-end: 11.5px;
    overflow: hidden;
    font-size: inherit;
  }

  .week-number-text {
    font-size: var(--calendar-card-week-number-font-size);
  }

  .week-number-room {
    display: flex;
    flex: none;
    block-size: 100%;
    margin-inline-start: auto;
    padding-inline-start: 2px;
    visibility: hidden;
  }

  .week-number-room-month {
    font-size: var(--calendar-card-font-size-month);
    font-weight: 400;
    white-space: pre;
  }

  .week-number-room-day {
    inline-size: 1.1em;
    font-size: var(--calendar-card-font-size-day);
  }

  .month-day.today:first-child ~ .month-week-number .week-number-room-day {
    inline-size: calc(0.15em + max(1.5em, 1.45 * var(--calendar-card-text-em, 1em)));
  }

  /* A second calendar's date starts in the same corner, so it makes room for a week number there and
     for today's overdue mark, and draws the widest of its forms that fits what is left. */
  .month-week:has(> .month-week-number) > .month-date:nth-child(2) > .secondary-date,
  .month-week:has(> .todo-month-mark) > .month-day.today + .month-date > .secondary-date {
    margin-inline-start: 1.8em;
  }

  .month-week:has(> .month-week-number):has(> .todo-month-mark)
    > .month-day.today:first-child
    + .month-date
    > .secondary-date {
    margin-inline-start: 3.6em;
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

  /* A busy day's last line in a short grid (monthLastLines): its next item, and "+N" at the line's
     inline end, which takes its room first, whatever its digits. Presses between the two are the
     day's, as they are between lines. */
  .month-last {
    display: flex;
    min-width: 0;
    pointer-events: none;
  }

  .month-last > * {
    pointer-events: auto;
  }

  .month-last > :is(.month-line, .month-bar) {
    flex: 1 1 0;
    min-width: 0;
  }

  .month-last > :is(.month-line, .month-bar):not(:last-child) {
    margin-inline-end: 0;
  }

  /* "+N" ends where a line's time does. Its press reaches down through the room under the day's
     last line, which the week clips, and never up over the line above. */
  .month-more[data-ends] {
    position: relative;
    flex: none;
    box-sizing: border-box;
    min-width: 24px;
    margin-inline: 0 3px;
    padding-block: 0;
    padding-inline: 3px 5px;
    overflow: visible;
    font-weight: 500;
    text-align: end;
  }

  .month-more[data-ends]::after {
    content: '';
    position: absolute;
    inset: 0 0 -8px;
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

  /* A wide month's day while a press on it does something (backlog item 772): the whole of it, its
     number and its empty space alike. An image, as the press's below, which comes after it at the
     same weight and so shows over it. Not where the press opens the day (data-opens="day"): there
     the selected day's tile is all it shows (backlog item 1077). */
  .month-container[data-opens] .month-day {
    cursor: pointer;
  }

  @media (hover: hover) {
    :where(.month-container[data-opens]:not([data-opens='day'])) .month-day:hover {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      :where(.month-container[data-opens]:not([data-opens='day'])) .month-day:hover {
        background-image: linear-gradient(
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX},
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX}
        );
      }
    }
  }

  @media (forced-colors: active) {
    @media (hover: hover) {
      :where(.month-container[data-opens]) .month-day:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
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
   * here. Week numbers sit in a narrow gutter before the first day, which the days give up: they
   * never move the width the card turns narrow at. The day selected is listed under the weeks
   * (.month-day-list). */
  /* The narrow form closes its weeks with a rule, which sets them off from the day's list under
     them. The wide form draws none: its last week ends at the card's own edge, a few pixels below,
     where a second line would only double it. */
  .month-container.month-narrow,
  .week-band,
  .week-row.with-week-band {
    /* Its 6px of air, and a number that is as wide as its text is drawn (utils/text-zoom.ts). */
    --calendar-card-month-week-gutter: calc(6px + 16px * var(--calendar-card-text-zoom, 1));
  }

  .month-container.month-narrow {
    flex: none;
    min-height: 0;
    grid-template-rows: auto repeat(var(--calendar-card-month-rows, 6), auto);
    border-block-end: 1px solid var(--calendar-card-month-rule);
  }

  /* In enlarged text a number's box is wider than its day on a small phone, and in the first and the
     last column it stands over the days' edge. So what scrolls or slides them cuts them this much
     further out, in the card's padding, and they stand where they stood. */
  .month-view .content-container:has(.month-narrow) {
    --calendar-card-month-reach: 8px;
    box-sizing: border-box;
    width: calc(100% + 2 * var(--calendar-card-month-reach));
    margin-inline: calc(-1 * var(--calendar-card-month-reach));
    padding-inline: var(--calendar-card-month-reach);
  }

  .month-narrow > .month-weeks {
    margin-inline: calc(-1 * var(--calendar-card-month-reach, 0px));
    padding-inline: var(--calendar-card-month-reach, 0px);
  }

  .month-narrow.with-week-numbers > .month-weekdays,
  .month-narrow.with-week-numbers .month-week,
  .month-weekdays.with-week-numbers,
  .week-row.with-week-numbers {
    grid-template-columns: var(--calendar-card-month-week-gutter) repeat(7, minmax(0, 1fr));
  }

  .month-narrow > .month-weekdays,
  .month-weekdays-centered {
    padding-block-end: 4px;
  }

  /* A card too low for the day's list under its weeks (MonthNarrow.short): the weeks scroll under
     their names, as many whole ones as fit, which the card writes as the box's cap, and come to
     rest on one, clear of the fade. Where a line is left under them it says what a press does. */
  .month-container.month-short {
    grid-template-rows: auto auto;
    border-block-end: none;
  }

  .month-short > .month-weekdays {
    border-block-end: 1px solid var(--calendar-card-month-header-rule);
  }

  .month-weeks {
    min-height: 0;
    overflow: hidden auto;
    /* A bar beside the days would push them out of line with their names. */
    scrollbar-width: none;
    /* What the week before keeps (MONTH_WEEK_BEFORE), before the fade writes the whole room. A scroll
       rests wherever it ends: nothing snaps it to a week (backlog item 1077). */
    scroll-padding-block-start: 16px;
  }

  .month-weeks > .month-pane > .month-sheet > .month-week:first-child {
    border-block-start-color: transparent;
  }

  /* In the room the weeks leave, or, where that is less than a line, nowhere: a line that does not
     fit under the gap before it wraps into a second column, past the cut. */
  .month-hint {
    display: flex;
    flex: 1 1 0;
    flex-flow: column wrap;
    align-content: flex-start;
    min-height: 0;
    overflow: hidden;
    font-size: var(--calendar-card-font-size-time);
    line-height: 1.2;
    color: var(--secondary-text-color);
  }

  .month-hint::before {
    content: '';
    height: 3px;
  }

  .month-hint::before,
  .month-hint > span {
    flex: none;
    width: 100%;
  }

  .month-narrow .month-weekday,
  .month-weekdays-centered .month-weekday {
    padding-inline: 0;
    text-align: center;
    /* Fewer letters take the ellipsis's place (syncWeekdays). */
    text-overflow: clip;
  }

  /* A weekend's names and numbers step back, unless the card names a color for them, which
     the renderer writes inline. */
  .month-narrow .month-weekday.weekend,
  .month-weekdays-centered .month-weekday.weekend {
    color: var(--secondary-text-color);
  }

  .month-narrow .month-week {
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
     boxes here.

     In enlarged text it is as wide as two digits and as tall as they are, with as much air on every
     side, not as a line of them: six weeks each a line taller took the day's list its room. */
  .month-narrow .month-date > .day {
    box-sizing: border-box;
    width: max(1.75em, calc(1.3 * var(--calendar-card-text-em, 1em)));
    height: max(1.75em, calc(0.9 * var(--calendar-card-text-em, 1em)));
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

  /* The selected day's tile (day-tile.ts): a rounded square laid over the number, holding its own
     copy of it, in the theme's text color with the card's background as its ink, as distinct from
     today's tile as a phone's. The number under it is drawn as on every other day, so nothing
     beside it moves or changes when the selection does (backlog item 1077). It grows out of the number
     and shrinks into it, clear at first and at last; a reversal goes on from where it is. A scroll
     through days plays each one's by itself (tile-trace.ts). Today's is today's fill and ink, below. */
  .month-date .day,
  .week-day > .day {
    position: relative;
  }

  .day-tile {
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border-radius: 0.6em;
    background: ${selectedDayFill};
    color: ${selectedDayInk};
    line-height: 1;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transform: translate(-50%, -50%) scale(${TILE_REST});
  }

  .day-tile::before {
    content: attr(data-n);
  }

  @supports (corner-shape: squircle) {
    .day-tile {
      corner-shape: squircle;
    }
  }

  /* On the wide form the number is as wide as its digits: the tile is the list's, a square of 1.5em
     or the number's width, as tall as today's. */
  .month-container:not(.month-narrow) .month-date .day:not(.today-tile) > .day-tile {
    width: max(1.5em, 100%);
    height: max(1.5em, calc(1.2 * var(--calendar-card-text-em, 1em)));
    border-radius: 0.51em;
  }

  @supports (corner-shape: squircle) {
    .month-container:not(.month-narrow) .month-date .day:not(.today-tile) > .day-tile {
      border-radius: 0.6em;
    }
  }

  .month-narrow .month-day.month-selected .day-tile,
  .month-day[aria-selected='true'] + .month-date .day-tile,
  .week-day[aria-pressed='true'] .day-tile,
  .week-day[data-open] .day-tile {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }

  @media (prefers-reduced-motion: no-preference) {
    .day-tile {
      transition:
        transform ${TILE_SHRINK.duration}ms ${unsafeCSS(TILE_SHRINK.easing)},
        opacity ${TILE_SHRINK.duration}ms ${unsafeCSS(TILE_SHRINK.easing)};
    }

    .month-narrow .month-day.month-selected .day-tile,
    .month-day[aria-selected='true'] + .month-date .day-tile,
    .week-day[aria-pressed='true'] .day-tile,
    .week-day[data-open] .day-tile {
      transition:
        transform ${TILE_GROW.duration}ms ${unsafeCSS(TILE_GROW.easing)},
        opacity ${TILE_GROW.duration}ms ${unsafeCSS(TILE_GROW.easing)};
    }
  }

  /* The tile is wider than a 1st's digit and would cover part of the month's name beside it, so the name
     steps aside while the day is selected: toward the cell's start where it comes first ("Jan 1"),
     else toward its end ("1. Jan."), as near to that as a tile comes, and the number the least bit the
     other way. A cell of the narrowest wide month has the room for either. Today's own tile has its
     room at all times, clear of a dot after the number too. By translate, which adds to the transform the
     relay between a month and a day moves a date by. */
  .month-date {
    --calendar-card-first-aside: 1;
  }

  .month-date:dir(rtl) {
    --calendar-card-first-aside: -1;
  }

  .month-day[aria-selected='true'] + .month-date .month-date-month:has(+ .day:not(.today-tile)) {
    translate: calc(-0.5625em * var(--calendar-card-first-aside));
  }

  /* With part of it after the number as well ("1月1日"), clear of what that moves by. */
  .month-day[aria-selected='true']
    + .month-date
    .month-date-month:has(+ .day:not(.today-tile) + .month-date-month) {
    translate: calc(-0.6875em * var(--calendar-card-first-aside));
  }

  .month-day[aria-selected='true'] + .month-date .day:not(.today-tile):has(+ .month-date-month) {
    translate: calc(-0.125em * var(--calendar-card-first-aside));
  }

  .month-day[aria-selected='true'] + .month-date .day:not(.today-tile) + .month-date-month {
    translate: calc(0.46875em * var(--calendar-card-first-aside));
  }

  .month-container:not(.month-narrow) .month-date > .day.today-tile + .month-date-month {
    margin-inline-start: 0.15em;
  }

  /* The room for that, which a second calendar's date leaves free. */
  .month-date > .secondary-date + .month-date,
  .month-date > .secondary-date + .month-date-month {
    margin-inline-start: 0.6em;
  }

  .month-date > .secondary-date + .day:has(+ .month-date-month) {
    margin-inline-start: 0.6em;
  }

  @media (prefers-reduced-motion: no-preference) {
    .month-date .month-date-month {
      transition: translate ${TILE_SHRINK.duration}ms ${unsafeCSS(TILE_SHRINK.easing)};
    }

    .month-date .day:has(+ .month-date-month) {
      transition: translate ${TILE_SHRINK.duration}ms ${unsafeCSS(TILE_SHRINK.easing)};
    }

    .month-day[aria-selected='true'] + .month-date .month-date-month {
      transition: translate ${TILE_GROW.duration}ms ${unsafeCSS(TILE_GROW.easing)};
    }

    .month-day[aria-selected='true'] + .month-date .day:has(+ .month-date-month) {
      transition: translate ${TILE_GROW.duration}ms ${unsafeCSS(TILE_GROW.easing)};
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

  /* Today's tile selected: today's fill, with Home Assistant's text on it, darkened below where the
     browser can. */
  .day.today-tile .day-tile {
    background: var(--calendar-card-selection-fill);
    color: ${todayTileInk};
    font-weight: 600;
  }

  .month-date > .day.today-tile,
  .week-day > .day.today-tile {
    --calendar-card-selection-fill: var(--calendar-card-today-indicator-color);
  }

  /* Month's two filled tiles, darkened until white digits pass WCAG's 4.5 to 1. The digits are
     16px at 600, which is not large text, and Home Assistant's own light-blue primary gave them
     3.3 to 1. A color lighter than 0.54 in OKLab lightness is scaled toward black until it
     reaches it, its a and b by the same factor: that is its linear RGB times one number, so it
     keeps its hue and stays inside sRGB, where lowering the lightness alone pushed a saturated
     green out of gamut and back up to 4.1 to 1 once clipped. A color already that dark is left
     exactly as it is, and one that is see-through is made opaque, or the card would show through it
     as white as the digits. White then measures at least 4.7 to 1 on every sRGB color
     (tests/today-tile.test.ts sweeps them). The digits are white rather than the theme's text on
     its primary, because a theme that set that dark for a pale primary would now be drawing it on
     a darkened fill. A browser without relative colors keeps the plain fill above. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .month-date > .day.today-tile,
    .week-day > .day.today-tile {
      --calendar-card-selection-fill: ${todayTileFill};
    }

    .month-container:not(.month-narrow) .month-date > .day.today-tile {
      --calendar-card-today-indicator-ink: ${todayTileWhite};
    }

    .day.today-tile .day-tile {
      color: ${todayTileWhite};
    }
  }

  /* In forced colors every tile, today's selected among them, takes the system's own pair: after
     today's rules above, which would otherwise outweigh it at the same specificity. */
  @media (forced-colors: active) {
    .day-tile,
    .day.today-tile .day-tile {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
  }

  /* Another month's day steps back as on the wide form: its date to 60%, once, and its marks,
     which are no text, to 45%. A weekend's date does not also step back to the secondary text
     there (renderNarrowDay), which took it to 2.0:1. */
  .month-narrow .month-day.other-month > .month-narrow-marks {
    opacity: 0.45;
  }

  .month-narrow .month-day.other-month > .month-date {
    --calendar-card-date-dim: 0.6;
  }

  .month-narrow .month-day.other-month.today > .month-date {
    --calendar-card-date-dim: 1;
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

  /* Forced colors take every fill away, and the small weeks are little else: a capsule keeps its
     calendars' colors, the day selected takes the system's own pair and today a frame. */
  @media (forced-colors: active) {
    .month-narrow-marks {
      forced-color-adjust: none;
    }

    .month-narrow .month-date > .day.today-tile {
      outline: 1px solid CanvasText;
    }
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
    padding-block: 2px 7px;
    border-radius: 6px;
  }

  /* The rule under the day's name, across the list whatever stands beside the name, once a row has
     scrolled under it (edge-fade.ts); its room is there at rest, so nothing moves. The list's own
     rather than its rows' box's, whose fade would take it along. A border, so forced colors keep
     it, and hidden rather than transparent, which they would draw. */
  .month-day-list::before {
    content: '';
    order: 1;
    flex: none;
    border-block-start: 1px solid var(--divider-color, rgba(127, 127, 127, 0.25));
    visibility: hidden;
  }

  .month-day-list:has(> .month-day-list-rows[data-scrolled-under])::before {
    visibility: visible;
  }

  /* The name of a day that is a button starts at the weeks' edge like any other, and its wash with
     it. The keyboard's ring, drawn 2px inside its box, keeps 4px off the name at either end; the
     content clips anything reaching past the weeks' edge, so the name makes the room. */
  .month-day-list-header.day-add-button:focus-visible {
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
    inset: 0 0 3px;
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
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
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
    min-height: calc(1.2 * var(--calendar-card-text-em, 1em));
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
    padding-block: 8px;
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
    order: 2;
    flex: var(--calendar-card-month-list-flex, 1 1 0);
    min-height: 0;
    clip-path: inset(-1em -1em 0 -1em);
  }

  /* In the overlay the box lists every row and scrolls them, under weeks that stay where they are
     (MonthNarrow.scroll); the cut is the scroll's own. Its rows keep their own padding, as the
     card's content scroller's do. It runs to the card's foot, under the device's home indicator,
     and keeps the card's foot room inside its scroll instead, where its last row comes to rest
     (--calendar-card-overlay-foot, below). Where no row takes focus the box does, ringed as an event
     is. A day that scrolls beside or under the weeks of a wide card's month is the same box. */
  .month-day-list-rows.scrolls {
    overflow: hidden auto;
    clip-path: none;
    padding-block-end: var(--calendar-card-overlay-foot, 0px);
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

  /* ----- The Day List beside the weeks -----

     From the wide line on, where the card has the height (MonthController.listsBeside): the weeks
     at the start, as tall as the card leaves them, and the list at the end, past a gap and a rule.
     The weeks take 46% of the calendar between 324px and 500px; where that leaves the list under
     270px they give way, down to 280px. Neither sizes the other, and the list scrolls. */
  .month-beside {
    display: grid;
    flex: 1 1 0;
    grid-template-columns: min(500px, max(46%, clamp(280px, 100% - 286px, 324px))) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    column-gap: 16px;
    min-height: 0;
  }

  .month-container.month-tall {
    grid-template-rows: auto minmax(0, 1fr);
    border-block-end: none;
  }

  .month-tall > .month-weekdays {
    border-block-end: 1px solid var(--calendar-card-month-header-rule);
  }

  /* All of them, always: the list is what scrolls, and a height too low for them takes another form
     (MonthController._besideFitsIn, which measures what they lack here). */
  .month-tall > .month-weeks {
    display: grid;
    grid-auto-rows: minmax(min-content, 1fr);
    container-type: size;
    overflow: hidden;
  }

  /* Weeks that follow a list which runs on (month-track.ts): a box over years of weeks of one height,
     a sixth of it, which the card writes in whole pixels. Those drawn stand at their number. The card
     scrolls the box to a week it asks for; a hand's scroll rests wherever it ends. */
  .month-tall > .month-track {
    position: relative;
    display: block;
    --calendar-card-month-week-px: var(--calendar-card-month-week, 40px);
    /* To its six weeks, a pixel up as they are, without the rule over the seventh; to five where the
       way back needs the last one's room (MonthRun._makeRoom). A press goes by the same line. */
    clip-path: inset(
      0 0 calc(100% - var(--calendar-card-month-week-px) * var(--calendar-card-month-rows, 6) + 1px)
    );
  }

  /* A day the keyboard goes to is in view already, and its first pixel is over the edge: the browser
     would move the weeks by that. */
  .month-track .month-day {
    scroll-margin-block: -20px -2px;
  }

  /* Weeks that scroll with their events in them (weeks-run.ts): a share of the height for each, but
     for the 32px in which those before and after are seen, or at least a date and a line. */
  .month-container[data-scrolls] {
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
  }

  .month-container[data-scrolls] > .month-weekdays {
    border-block-end: 1px solid var(--calendar-card-month-header-rule);
  }

  .month-container[data-scrolls] > .month-track {
    position: relative;
    --calendar-card-month-week-px: var(--calendar-card-month-week, 40px);
  }

  /* A day whose events are still to come, which is not a free one. */
  .month-waits {
    grid-row: 2;
    padding-inline-start: var(--calendar-card-month-text-start);
    line-height: 1;
    color: var(--secondary-text-color);
  }

  /* By hand as well; the weeks come to rest on whole ones by the card (month-track.ts). */
  :is(.month-tall, [data-scrolls]) > .month-browses {
    overflow-y: auto;
    scrollbar-width: none;
  }

  .month-browses::-webkit-scrollbar {
    display: none;
  }

  /* In their columns whatever else stands over them. */
  .month-beside > .month-container {
    grid-area: 1 / 1;
  }

  .month-beside > .month-side {
    grid-area: 1 / 2;
  }

  /* The way back to the day being read, at the foot of the weeks someone scrolled away from it: under
     the last week's marks where there is room, else in that week's place (MonthRun._makeRoom). */
  .month-return {
    position: relative;
    grid-area: 1 / 1;
    place-self: end start;
    z-index: 2;
    min-height: 32px;
    margin: 0 6px 1px;
    padding-inline: 12px;
    border: 1px solid transparent;
    border-radius: 16px;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
    font: inherit;
    font-size: var(--calendar-card-font-size-time);
    color: var(--primary-text-color);
    cursor: pointer;
  }

  /* Over the lines of tinted days, two at most, and what whole pixels leave under the weeks. */
  .month-container[data-tints] + .month-return {
    margin-block-end: 13px;
  }

  .month-return:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -4px;
  }

  /* ----- The Day List that runs on under the weeks -----

     Full size, on a wide card, and on any that was given a height: the
     weeks over it are as tall as their days, six of them or, folded, the one being read, and the list has the
     rest (month-track.ts). What leads from one to the other stands in the line of the day's name,
     which leaves it room, so it takes none from the list. While the weeks are away from the day being
     read, the way back stands in the name's place and says the same day. */
  .month-beside.month-under {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    --calendar-card-month-foot: 36px;
  }

  .month-under > .month-container {
    border-block-end: 1px solid var(--calendar-card-month-rule);
  }

  .month-under > .month-side {
    grid-area: 2 / 1;
    padding-block-start: 4px;
    padding-inline-start: 0;
    border-inline-start: none;
  }

  .month-under .month-track {
    container-type: normal;
    height: calc(var(--calendar-card-month-week-px) * var(--calendar-card-month-shown, 6));
    clip-path: inset(0 0 1px);
  }

  .month-under .month-track-weeks {
    display: grid;
    grid-auto-rows: minmax(var(--calendar-card-month-week, 0px), 1fr);
  }

  .month-under .month-track-weeks > .month-week {
    height: auto;
  }

  .month-under .month-tall .month-day {
    padding-block: 6px 3px;
  }

  .month-under .month-day-list-heading > .month-day-list-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: center;
    box-sizing: border-box;
    min-height: var(--calendar-card-month-foot);
    padding-block: 0;
    padding-inline-end: var(--calendar-card-month-fold-room, 0px);
  }

  .month-foot {
    grid-area: 2 / 1;
    align-self: start;
    z-index: 2;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--calendar-card-month-foot);
    margin-block-start: 4px;
    pointer-events: none;
  }

  .month-foot > * {
    pointer-events: auto;
  }

  /* The last day's name and the line under it pass under what stands here on their way out. */
  .month-foot.away {
    ${PINNED_GROUND}
  }

  /* The name it stands over, which nothing may lead to meanwhile. */
  .month-days-covered .month-day-list-header {
    visibility: hidden;
  }

  .month-foot > .month-return {
    flex: none;
    margin: 0;
    box-shadow: none;
  }

  /* A pill like the mode button, reaching to 44px for a finger: over the room above the list, and 4px
     into the one under the day's name. */
  .month-fold {
    display: inline-grid;
    flex: none;
    width: auto;
    height: auto;
    min-height: 28px;
    margin-inline-start: auto;
    padding-inline: 12px;
  }

  .month-fold::before {
    inset: -8px 0;
  }

  /* Under the button's own tint, which stays as it is: the foot is the stacking context here. */
  .month-fold::after {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: inherit;
    ${PINNED_GROUND}
  }

  .month-fold > span {
    grid-area: 1 / 1;
    text-align: center;
  }

  .month-fold > span:not([data-shown]) {
    visibility: hidden;
  }

  .month-track::before {
    content: '';
    display: block;
    height: calc(var(--calendar-card-month-week-px) * ${TRACK_WEEKS});
  }

  /* A pixel up, so the rule over the first week in view is not drawn under the one of the names. */
  .month-track-weeks {
    position: absolute;
    inset-inline: var(--calendar-card-month-reach, 0px);
    top: calc(var(--calendar-card-month-week-px) * var(--calendar-card-month-from) - 1px);
  }

  .month-track-weeks > .month-week {
    box-sizing: border-box;
    height: var(--calendar-card-month-week-px);
  }

  /* In as low a card as holds them, a week is its number and its marks, close; where there is more, they stand as far from the rule as under the list's weeks. */
  .month-tall .month-day {
    padding-block: 3px;
  }

  @container (min-height: 294px) {
    .month-tall .month-day {
      padding-block: 6px 3px;
    }
  }

  .month-side {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-inline-start: 1px solid var(--divider-color, rgba(127, 127, 127, 0.25));
    padding-inline-start: 12px;
  }

  .month-side > .month-pane > .month-sheet > .month-day-list {
    flex: 1 1 0;
    padding-block-start: 0;
  }

  /* The name's rule in line with the one under the weekday names. */
  .month-side .month-day-list-header {
    padding-block: 0 4px;
    line-height: 1.2;
  }

  .month-days {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden auto;
    overflow-anchor: none;
    scrollbar-width: none;
  }

  /* What scrolls up and down in a card hands the scroll on at its end, so the dashboard moves under a
     finger that goes on. The full-size card's page is dimmed and stays where it is, so there the scroll
     stays in the box. */
  :host([in-overlay])
    :is(
      .month-container:not(.month-tall) > .month-weeks,
      .month-track,
      .month-days,
      .month-day-list-rows.scrolls
    ) {
    overscroll-behavior: contain;
  }

  .month-days:focus {
    outline: none;
  }

  .month-days:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* The room above the first day, which days added above take theirs from, so nothing a reader sees
     moves and nothing is scrolled for it (month-days.ts). */
  .month-days-run {
    padding-block-start: max(0px, var(--calendar-card-month-days-lead, 0px));
    margin-block-start: min(0px, var(--calendar-card-month-days-lead, 0px));
  }

  /* A day far from those in view keeps its height and no boxes in it, which Safari would walk for every
     step of a scroll (month-days.ts, backlog item 1084). Over any rule that lays one out, the to-do
     file's for today included, and on a screen alone: a page printed has them all. */
  @media screen {
    .month-days-day[data-rests] > * {
      display: none !important;
    }
  }

  /* Where the list ends with its page, as tall as the list, so it too can be read at the top. */
  .month-days-month:last-child > .month-days-day:last-child {
    box-sizing: border-box;
    min-height: var(--calendar-card-month-days-room, 0);
  }

  .month-days .month-day-list {
    display: block;
    min-height: 0;
    padding-block: 0 16px;
  }

  .month-days .month-day-list::before {
    content: none;
  }

  /* A day's name stays at the top while its rows scroll under it, on the card's own ground, and
     leaves with its day. */
  .month-day-list-heading {
    position: sticky;
    top: 0;
    z-index: 1;
    border-block-end: 1px solid var(--divider-color, rgba(127, 127, 127, 0.25));
  }

  /* One on its way in from above would hang at its day's foot (month-days.ts, turnTo). */
  .month-days-day[data-turns] .month-day-list-heading {
    position: relative;
  }

  .month-day-list-heading > .month-day-list-header {
    border-radius: 0;
  }

  .month-days .month-day-list-empty {
    padding-block: 8px 0;
  }

  /* A day the filter emptied says so on its one line, with the way back at its end. */
  .month-days .calendars-hidden {
    flex-direction: row;
    justify-content: space-between;
    padding: 6px 0 0;
    font-size: var(--calendar-card-font-size-event);
    text-align: start;
  }

  /* The way back to the weeks from anywhere in the list, right under each day's name, over its rows
     while the keyboard is on it (KeyControl). */
  .month-days-back {
    inset-block-start: 100%;
    inset-inline-start: 0;
    margin: 4px 8px;
  }

  @media (hover: hover) {
    .month-day-list-header.day-add-button:hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }
  }

  .month-day-list[data-add-pressed] .month-day-list-header {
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

    .month-day-list[data-add-pressed] .month-day-list-header {
      --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
    }
  }
`;
