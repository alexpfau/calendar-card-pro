/**
 * An opened day (backlog item 772): the way back over the heading, what follows the day's name in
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

     It stands where the title stands over the month, on a line of the title's height, so opening a
     day on a card with a title moves nothing under it. The button reaches past the line, to 32px,
     and past the words, so what a press answers is what the pointer washes; its hover, press and
     ring are the month button's (HOVER MOTION, styles.ts). */
  .day-way-back {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    align-self: flex-start;
    gap: 4px;
    box-sizing: border-box;
    width: max-content;
    max-width: 100%;
    height: 32px;
    margin: 0;
    margin-block: calc((1.2 * var(--calendar-card-text-em, 1em) - 32px) / 2);
    margin-inline-start: -8px;
    padding: 0 8px;
    border: none;
    border-radius: 999px;
    background: none;
    color: ${DAY_LINK_INK};
    font: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2;
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* The month's name begins where the line ends and is drawn over the button's foot, so a press
     there is the name's: the button makes up for it over itself. */
  .day-way-back::before {
    content: '';
    position: absolute;
    inset: -4px 0 0;
  }

  /* In the row of the mode button and ‹ ⌂ ›, where the card has the room, it is a button of its own:
     tinted, since the three beside it are gray and stay in the view it leaves, and set off by a line.
     28px tall, 4 more than they are, of which the row hears nothing, so a day opened moves no
     control; a press reaches to 44px, as theirs does. WAY_BACK_AROUND in calendar-card-pro.ts adds
     up what stands beside its words. */
  .day-way-back.in-row {
    align-self: center;
    justify-content: center;
    width: auto;
    max-width: none;
    height: auto;
    min-height: 28px;
    margin-block: -4px;
    margin-inline: 0 29px;
    padding-inline: 9px 13px;
    background: color-mix(in srgb, var(--primary-color) 14%, var(--calendar-card-toolbar-fill));
    line-height: 1.3;
    white-space: nowrap;
  }

  .day-way-back.in-row::before {
    inset: -8px -4px;
  }

  .day-way-back.in-row::after {
    content: '';
    position: absolute;
    inset-block: calc(50% - 9px);
    inset-inline-end: -15px;
    width: 1px;
    background: color-mix(in srgb, var(--secondary-text-color) 50%, transparent);
    pointer-events: none;
  }

  /* On a phone it takes the mode button's place, as far from ‹ ⌂ › as that stands: nothing beside it
     belongs to the view it leaves but them. */
  .day-way-back.in-row.alone {
    margin-inline-end: 8px;
  }

  /* As tight as the mode button's pictogram stands on a narrower one still (styles/mode-menu.ts),
     and no control answers a press meant for its neighbor. */
  .tight .day-way-back.in-row.alone {
    margin-inline-end: 4px;
  }

  .tight .day-way-back.in-row.alone::before {
    inset-inline: 0 -2px;
  }

  .tight .day-way-back.alone + .date-navigation > .date-navigation-segment:first-child::before {
    inset-inline-start: -2px;
  }

  /* Nothing after it to be set off from. */
  .day-way-back.in-row:last-child {
    margin-inline-end: 0;
  }

  .day-way-back.in-row:is(.alone, :last-child)::after {
    content: none;
  }

  .large-controls .day-way-back.in-row {
    min-height: 36px;
  }

  @media (hover: hover) {
    .day-way-back.in-row:hover {
      background: color-mix(in srgb, var(--primary-color) 22%, var(--calendar-card-toolbar-fill));
    }
  }

  .day-way-back.in-row:active {
    background: color-mix(in srgb, var(--primary-color) 30%, var(--calendar-card-toolbar-fill));
  }

  /* Without color-mix() the toolbar's gray, ringed in the color it would be tinted with. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .day-way-back.in-row {
      background: rgba(128, 128, 128, 0.18);
      box-shadow: inset 0 0 0 1px var(--primary-color);
    }

    .day-way-back.in-row::after {
      background: rgba(128, 128, 128, 0.4);
    }

    @media (hover: hover) {
      .day-way-back.in-row:hover {
        background: rgba(128, 128, 128, 0.26);
      }
    }

    .day-way-back.in-row:active {
      background: rgba(128, 128, 128, 0.34);
    }
  }

  .day-way-back > svg {
    flex: none;
    width: 16px;
    height: 16px;
    fill: currentColor;
  }

  .day-way-back.in-row > svg {
    width: 1.07em;
    height: 1.07em;
  }

  .day-way-back:dir(rtl) > svg {
    transform: scaleX(-1);
  }

  .day-way-back > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Without the toolbar's heading it stands on a line of its own, under the title and over the
     day's date. */
  .header-container > .day-way-back {
    clear: both;
    margin-block: calc((1.2 * var(--calendar-card-text-em, 1em) - 32px) / 2 - 6px)
      calc((1.2 * var(--calendar-card-text-em, 1em) - 32px) / 2 + 6px);
  }

  /* On a wide card at the end of the title's own line instead, which it shares. */
  .header-container:has(> .day-way-back.in-row) {
    display: flex;
    align-items: flex-start;
    gap: 16px;
  }

  .header-container:has(> .day-way-back.in-row) > :first-child {
    flex: 1 1 0;
    min-width: 0;
  }

  .header-container > .day-way-back.in-row {
    align-self: flex-start;
    min-height: 32px;
    margin-block: 0;
  }

  /* ----- The day in the heading ----- */

  .toolbar-day {
    display: flex;
    align-items: center;
    gap: 10px;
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
    height: 24px;
    overflow: hidden;
    color: var(--secondary-text-color);
    font-size: var(--ha-font-size-m, 14px);
    line-height: 24px;
    white-space: nowrap;
  }

  /* A first line always keeps what comes first on it, so nothing does, and takes no room for it: the
     week number too wraps where it has none, rather than stand cut under the way back. */
  .day-facts::before {
    width: 0;
    height: 24px;
    margin-inline-end: -10px;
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

  /* A number on a fill of its own, today's or the day picked in the heading, whose rules replace the
     wash above: a tint of the ink the card's text or the number's digits have, over the fill. */
  @media (hover: hover) {
    .month-date > .day.day-opens-apart:is(.today-tile, .month-picked):hover {
      background-image: linear-gradient(
        var(--calendar-card-filled-day-hover),
        var(--calendar-card-filled-day-hover)
      );
    }
  }

  .month-date > .day.day-opens-apart:is(.today-tile, .month-picked):active {
    background-image: linear-gradient(
      var(--calendar-card-filled-day-pressed),
      var(--calendar-card-filled-day-pressed)
    );
  }

  .month-date > .day.today-tile {
    --calendar-card-filled-day-hover: var(--calendar-card-day-mark-hover);
    --calendar-card-filled-day-pressed: var(--calendar-card-day-mark-pressed);
  }

  .month-date > .day.month-picked {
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
    .day-way-back {
      color: var(--primary-text-color);
    }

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

    .month-date > .day.month-picked {
      --calendar-card-filled-day-hover: var(--calendar-card-day-mark-hover);
      --calendar-card-filled-day-pressed: var(--calendar-card-day-mark-pressed);
    }
  }
`;
