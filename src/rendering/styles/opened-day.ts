/**
 * An opened day (backlog item 772): the way back in the heading's row, what follows the day's name in
 * it, and what a date that opens its day answers a pointer and the keyboard with.
 */

import { type CSSResult, css } from 'lit';

import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from './wash';
import { selectedDayInk } from '../month-marks';

/**
 * The ink of a way to somewhere, as a link has: the theme's primary color, deep enough to read as
 * text. Without `color-mix()` the text's own color, which the declaration then inherits.
 */
export const DAY_LINK_INK = css`color-mix(in srgb, var(--primary-color) 60%, var(--primary-text-color))`;

export const openedDayStyles: CSSResult = css`
  /* ----- The way back -----

     A button in the row of the mode button and ‹ ⌂ ›: tinted, since those beside it are gray and stay
     in the view it leaves, as tall as they are, and set off from the mode button by a line. A press
     reaches to 44px, as theirs does. The WAY_BACK numbers in calendar-card-pro.ts add up what stands beside its
     words. */
  .day-way-back {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 4px;
    box-sizing: border-box;
    height: var(--calendar-card-heading-control, 24px);
    margin-block: calc(
      (var(--calendar-card-heading-line, 24px) - var(--calendar-card-heading-control, 24px)) / 2
    );
    margin-inline: 0 29px;
    padding-block: 0;
    padding-inline: 9px 13px;
    border: none;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-color) 14%, var(--calendar-card-toolbar-fill));
    color: ${DAY_LINK_INK};
    font: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .day-way-back::before {
    content: '';
    position: absolute;
    inset: -10px -4px;
  }

  .day-way-back::after {
    content: '';
    position: absolute;
    inset-block: calc(50% - 9px);
    inset-inline-end: -15px;
    width: 1px;
    background: color-mix(in srgb, var(--secondary-text-color) 50%, transparent);
    pointer-events: none;
  }

  /* Without room for both it takes the mode button's place, as far from ‹ ⌂ › as that stands: nothing
     beside it belongs to the view it leaves but them. As close to that button without the line. */
  .day-way-back:is(.alone, .unlined) {
    margin-inline-end: 8px;
  }

  /* As tight as the mode button's pictogram stands on a narrower one still (styles/mode-menu.ts),
     and no control answers a press meant for its neighbor. */
  .tight .day-way-back.alone {
    margin-inline-end: 4px;
  }

  .tight .day-way-back.alone::before {
    inset-inline: 0 -2px;
  }

  .tight .day-way-back.alone + .date-navigation > .date-navigation-segment:first-child::before {
    inset-inline-start: -2px;
  }

  /* Its arrow alone, where its words have no room. They stay, unseen, for the card to measure. */
  .day-way-back.brief {
    min-width: 36px;
    padding-inline: 10px;
  }

  .day-way-back.brief > span {
    position: absolute;
    visibility: hidden;
  }

  /* Nothing after it to be set off from. */
  .day-way-back:last-child {
    margin-inline-end: 0;
  }

  .day-way-back:is(.alone, .unlined, :last-child)::after {
    content: none;
  }

  .large-controls .day-way-back::before {
    inset-block: -6px;
  }

  @media (hover: hover) {
    .day-way-back:hover {
      background: color-mix(in srgb, var(--primary-color) 22%, var(--calendar-card-toolbar-fill));
    }
  }

  .day-way-back:active {
    background: color-mix(in srgb, var(--primary-color) 30%, var(--calendar-card-toolbar-fill));
  }

  /* Without color-mix() the toolbar's gray, ringed in the color it would be tinted with. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .day-way-back {
      background: rgba(128, 128, 128, 0.18);
      box-shadow: inset 0 0 0 1px var(--primary-color);
      color: var(--primary-text-color);
    }

    .day-way-back::after {
      background: rgba(128, 128, 128, 0.4);
    }

    @media (hover: hover) {
      .day-way-back:hover {
        background: rgba(128, 128, 128, 0.26);
      }
    }

    .day-way-back:active {
      background: rgba(128, 128, 128, 0.34);
    }
  }

  .day-way-back > svg {
    flex: none;
    width: 1.07em;
    height: 1.07em;
    fill: currentColor;
  }

  .day-way-back:dir(rtl) > svg {
    transform: scaleX(-1);
  }

  /* Without a toolbar the way back stands under the title, at its end, so the title keeps one line
     of the card's whole width in Month and an opened day alike; on a card without a title, at the end
     of a line just as tall as it takes. */
  .header-container:has(> .day-way-back) {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: flex-end;
    column-gap: 16px;
  }

  .header-container:has(> .day-way-back) > .card-header {
    float: none;
    flex: 1 1 100%;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .header-container:has(> .day-way-back) > .card-header {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .header-container > .day-way-back {
    margin-inline-end: 0;
  }

  .card-header-placeholder + .day-way-back {
    margin-block: 0 4px;
  }

  .header-container:has(> .day-way-back) > .now-next {
    flex: 0 0 100%;
  }

  /* ----- The day in the heading ----- */

  .toolbar-day {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .toolbar-day > .toolbar-month {
    flex: 0 1 auto;
  }

  /* The forecast, the week and the second date, on the day's line while each has room there: one
     that has none wraps to a line that is not shown. */
  .day-facts {
    display: flex;
    flex: 1 1 0;
    flex-wrap: wrap;
    align-items: center;
    align-content: flex-start;
    gap: 0 10px;
    min-width: 0;
    height: var(--calendar-card-heading-control, 24px);
    margin-block: calc(
      (var(--calendar-card-heading-line, 24px) - var(--calendar-card-heading-control, 24px)) / 2
    );
    overflow: hidden;
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-m, 14px);
    font-variant-numeric: tabular-nums;
    line-height: var(--calendar-card-heading-control, 24px);
    white-space: nowrap;
  }

  /* Every forecast, week and second date a day may say there, side by side out of sight, each as wide
     as it would be drawn (rendering/facts-probe.ts). An icon is given its room before it has loaded. */
  .facts-probe {
    position: absolute;
    width: max-content;
  }

  .facts-probe .weather-icon-room {
    flex: none;
    width: 1.3em;
    margin-inline-end: 1px;
  }

  /* A first line always keeps what comes first on it, so nothing does: the week number too wraps where
     it has no room, rather than stand cut under the way back, and with it goes the gap after the date,
     whose last pixels that would take. */
  .day-facts::before {
    width: 0;
    height: var(--calendar-card-heading-control, 24px);
    content: '';
  }

  .day-facts > * {
    flex: none;
  }

  .day-facts > .weather {
    display: flex;
    align-items: center;
    color: var(--calendar-card-weather-date-color, var(--primary-text-color));
  }

  .day-facts > .weather ha-icon {
    --mdc-icon-size: 1.3em;
  }

  /* The heading's own size, not week_number_font_size, which is for the weeks in the days: the pill
     is 1.5em tall, and a large one was cut at this line's foot. */
  .day-facts > .week-number {
    font-size: 12px;
    line-height: 1;
  }

  /* ----- A day that holds nothing ----- */

  .day-empty {
    padding-block-end: 8px;
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-m, 14px);
    line-height: 1.2;
  }

  /* ----- A date that opens its day ----- */

  .day-date-words {
    display: contents;
  }

  /* Where the rest of the day adds an event, the date's own box is what opens it. At rest it looks
     like any date; under a pointer or a press it washes as an image, so today's tile stays under it,
     and only the keyboard's focus draws a line around it. */
  .day-opens-apart {
    border-radius: 6px;
    outline-offset: 2px;
    cursor: pointer;
  }

  @media (hover: hover) {
    .day-opens-apart:hover {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  .day-opens-apart:active {
    background-image: linear-gradient(${EVENT_WASH_PRESSED}, ${EVENT_WASH_PRESSED});
  }

  .day-opens-apart:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
  }

  /* As wide as its date, or, where today's overdue count stands over the month, as its number,
     which the to-dos write (todos/date-line.ts): the month then stands beside it, and a press on
     it is still the date's. */
  .column-date-content.day-opens-apart {
    justify-self: start;
    box-sizing: border-box;
    width: var(--calendar-card-date-button-width, max-content);
    max-width: 100%;
  }

  /* A header stands at the top edge of the area it scrolls in, which would cut the focus ring over
     it off: it runs along the header's own top, a layer that takes no room, so nothing moves for
     it. */
  .column-date-content.day-opens-apart:focus-visible {
    outline: none;
  }

  .day-opens-apart:focus-visible > .day-date-words::before {
    content: '';
    position: absolute;
    inset: 0 -3px -3px;
    border: 2px solid var(--calendar-card-focus-ring-color);
    border-radius: 8px;
    pointer-events: none;
  }

  /* So does a list's first day, a pixel under the top edge that would cut it. */
  .day-table:first-child .day-opens-apart {
    position: relative;
  }

  .day-table:first-child .day-opens-apart:focus-visible {
    outline: none;
  }

  .day-table:first-child .day-opens-apart:focus-visible::after {
    content: '';
    position: absolute;
    inset: -1px -3px -3px;
    border: 2px solid var(--calendar-card-focus-ring-color);
    border-radius: 8px;
    pointer-events: none;
  }

  /* The name over a day's list is drawn in the longest form its line has room for, and only the form
     shown is the date's own box: the button around the forms, as wide as the longest of them up to
     the line, takes no press and draws nothing itself, and what the line has to spare is the day's.
     The form's box is as tall as the wash of a name that is one button whole, and has no greatest
     width, which would keep one too long on its line. */
  .month-day-list-header > .day-opens-apart {
    width: max-content;
    max-width: 100%;
    pointer-events: none;
  }

  @media (hover: hover) {
    .month-day-list-header > .day-opens-apart:hover {
      outline: none;
      background: none;
    }
  }

  .month-day-list-header > .day-opens-apart:active,
  .month-day-list-header > .day-opens-apart:focus-visible {
    outline: none;
    background: none;
  }

  /* The arrow after a name that opens its day, low enough to leave its line as it was. The empty
     sides of the picture are taken back, so it stands close to the name. */
  .day-opens-mark {
    width: 1.1em;
    height: 1.1em;
    margin-inline: -0.1em -0.25em;
    vertical-align: -0.22em;
    fill: var(--secondary-text-color);
    pointer-events: none;
  }

  .month-day-list-form:dir(rtl) > .day-opens-mark {
    transform: scaleX(-1);
  }

  .day-opens-apart .month-day-list-rest {
    width: 0;
  }

  .day-opens-apart .month-day-list-room {
    flex: 1000000 0 0;
    min-width: 0;
  }

  .day-opens-apart .month-day-list-form,
  .month-day-list-header .day-opens-apart > .secondary-date {
    box-sizing: border-box;
    flex: none;
    width: max-content;
    margin-block-end: -4px;
    padding-block-end: 4px;
    border-radius: 6px;
    pointer-events: auto;
  }

  .day-opens-apart .month-day-list-form {
    margin-block-start: -2px;
    padding-block-start: 2px;
  }

  .day-opens-apart:has(> .secondary-date) .month-day-list-form {
    margin-block-end: -2px;
    padding-block-end: 2px;
  }

  .month-side .day-opens-apart .month-day-list-form {
    margin-block: 0 -2px;
    padding-block: 0 2px;
  }

  /* ----- A date of one line, for a finger -----

     Its words are about 20px tall, and just past them a press starts an event or opens one. So it
     answers over the empty room around it too: over a day's name, what the last row of the day before
     and its own reach leave, and under it as far as its line, never over the row there, which may have scrolled under a
     name that stays. Nothing drawn moves for it or changes; the wash and the focus keep to the words.
     The boxes that hide the name's other forms are given that room above, and take it back, or they
     would cut it off, and the hidden forms stand that much further away, or theirs would reach into
     the line beside the one shown. */
  .month-days .month-day-list-header {
    --calendar-card-date-reach: 14px;
  }

  .day-opens-apart .month-day-list-fit {
    margin-block-start: calc(-1 * var(--calendar-card-date-reach, 12px));
    padding-block-start: var(--calendar-card-date-reach, 12px);
    row-gap: calc(0.75em + var(--calendar-card-date-reach, 12px));
  }

  .day-opens-apart .month-day-list-form,
  .summary-day .day-opens-apart {
    position: relative;
  }

  .day-opens-apart .month-day-list-form::before,
  .month-day-list-header.day-add-button::after {
    content: '';
    position: absolute;
    inset: calc(-1 * var(--calendar-card-date-reach, 12px)) 0 -2px;
  }

  .month-day-list-header.day-add-button::after {
    inset-block-end: 0;
  }

  /* The next day's name on its way up, whose room above would lie over the one that stays. */
  .month-days-day[data-pinned] .month-day-list-heading {
    z-index: 2;
  }

  .summary-day .day-opens-apart::before {
    content: '';
    position: absolute;
    inset: -7px -6px;
  }

  @media (hover: hover) {
    .month-day-list-header .day-opens-apart:hover :is(.month-day-list-form, .secondary-date) {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  .month-day-list-header .day-opens-apart:active :is(.month-day-list-form, .secondary-date) {
    background-image: linear-gradient(${EVENT_WASH_PRESSED}, ${EVENT_WASH_PRESSED});
  }

  /* The ring inside the box, off the words, since the line would cut one around it. */
  .day-opens-apart:focus-visible .month-day-list-form {
    padding-inline: 6px;
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* A number on a fill of its own, today's or the selected day's tile (day-tile.ts), whose rules
     replace the wash above: a tint of the ink the card's text or the tile's digits have, over the fill. */
  @media (hover: hover) {
    .month-date > .day.day-opens-apart.today-tile:hover,
    .month-date > .day.day-opens-apart:hover > .day-tile {
      background-image: linear-gradient(
        var(--calendar-card-filled-day-hover),
        var(--calendar-card-filled-day-hover)
      );
    }
  }

  .month-date > .day.day-opens-apart.today-tile:active,
  .month-date > .day.day-opens-apart:active > .day-tile {
    background-image: linear-gradient(
      var(--calendar-card-filled-day-pressed),
      var(--calendar-card-filled-day-pressed)
    );
  }

  .month-date > .day.today-tile {
    --calendar-card-filled-day-hover: var(--calendar-card-day-mark-hover);
    --calendar-card-filled-day-pressed: var(--calendar-card-day-mark-pressed);
  }

  .month-date > .day:not(.today-tile) > .day-tile {
    --calendar-card-filled-day-hover: color-mix(in srgb, ${selectedDayInk} 15%, transparent);
    --calendar-card-filled-day-pressed: color-mix(in srgb, ${selectedDayInk} 30%, transparent);
  }

  /* The 1st names its month, and its button holds both: a date row in the date's row, so the rules
     for a number in one reach it. */
  .month-date > .month-date {
    padding: 0;
  }

  .month-date > .day-opens-apart {
    position: relative;
    outline-offset: 1px;
    pointer-events: auto;
  }

  /* 28px for a finger, where the number is as small as 9px by 16px: over the empty space around it
     alone, up to the day's edge and toward its own middle, so neither the day beside it nor a line
     under it, which is drawn over it, loses any of its own. */
  .month-date > .day-opens-apart::before {
    content: '';
    position: absolute;
    inset-block: -6px min(0px, calc(100% - 22px));
    inset-inline: -3px min(0px, calc(100% - 25px));
  }

  @media (forced-colors: active) {
    @media (hover: hover) {
      .day-opens-apart:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .day-opens-apart:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    @media (hover: hover) {
      .month-day-list-header > .day-opens-apart:hover:not(:focus-visible) {
        outline: none;
      }

      .day-opens-apart:not(:focus-visible) .month-day-list-form:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .month-day-list-header > .day-opens-apart:active:not(:focus-visible) {
      outline: none;
    }

    .day-opens-apart:not(:focus-visible) .month-day-list-form:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .day-opens-apart:hover {
        background-image: linear-gradient(
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX},
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX}
        );
      }
    }

    .day-opens-apart:active {
      background-image: linear-gradient(
        ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX},
        ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX}
      );
    }

    @media (hover: hover) {
      .month-day-list-header .day-opens-apart:hover :is(.month-day-list-form, .secondary-date) {
        background-image: linear-gradient(
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX},
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX}
        );
      }
    }

    .month-day-list-header .day-opens-apart:active :is(.month-day-list-form, .secondary-date) {
      background-image: linear-gradient(
        ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX},
        ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX}
      );
    }

    .month-date > .day:not(.today-tile) > .day-tile {
      --calendar-card-filled-day-hover: var(--calendar-card-day-mark-hover);
      --calendar-card-filled-day-pressed: var(--calendar-card-day-mark-pressed);
    }
  }
`;
