/**
 * An opened day (backlog item 772): the way back over the heading, what follows the day's name in
 * it, and the marks a date that opens its day carries.
 */

import { type CSSResult, css } from 'lit';

import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from './wash';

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
    margin-block: calc((1.2em - 32px) / 2);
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

  .day-way-back > svg {
    flex: none;
    width: 16px;
    height: 16px;
    fill: currentColor;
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
    margin-block: calc((1.2em - 32px) / 2 - 6px) calc((1.2em - 32px) / 2 + 6px);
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

  .day-facts > .week-number {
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

  .day-opens-mark {
    flex: none;
    width: 16px;
    height: 16px;
    fill: currentColor;
    color: var(--secondary-text-color);
    pointer-events: none;
  }

  .day-opens-mark:dir(rtl) {
    transform: scaleX(-1);
  }

  /* On a day header's own grid: beside its month, on its capitals, or beside its number where it
     shows no month. */
  .column-date-content > .day-opens-mark {
    grid-area: month;
    justify-self: end;
    align-self: baseline;
    margin-block-end: -4px;
    margin-inline-end: -16px;
  }

  /* Beside weather, over it on the weekday's line, in every header of the row alike: a week of
     narrow columns has no width to give, and the temperature keeps its distance from the next day. */
  .grid-head:has(.column-date-content .weather) .day-opens-mark {
    grid-area: 1 / 3;
    justify-self: start;
    align-self: center;
    margin: -4px 0;
  }

  .day-date-words {
    display: contents;
  }

  /* After the day's name over a narrow month's list, on the name's line. */
  .month-day-list-header > .day-opens-mark {
    width: 20px;
    height: 20px;
  }

  .month-day-list-header.day-add-button:has(> .day-opens-mark) {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .month-day-list-header:has(> .day-opens-mark) > .month-day-list-date {
    flex: 0 1 auto;
    min-width: 0;
  }

  /* Where the rest of the day adds an event, the date's own box is what opens it, and a hairline
     says where the two meet: one look in every view. It washes as an image, so today's tile stays
     under it. */
  .day-opens-apart {
    border-radius: 6px;
    outline: 1px solid var(--divider-color);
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

  /* The chevron hangs past the month, inside the hairline. */
  .grid-head:not(:has(.column-date-content .weather))
    .column-date-content.day-opens-apart:has(> .day-opens-mark) {
    padding-inline-end: 16px;
  }

  /* A header stands at the top edge of the area it scrolls in, which would cut a hairline over it
     off: it runs along the header's own top, a layer that takes no room, so nothing moves for it. */
  .column-date-content.day-opens-apart,
  .column-date-content.day-opens-apart:focus-visible {
    outline: none;
  }

  .day-opens-apart > .day-date-words::before {
    content: '';
    position: absolute;
    inset: 0 -3px -3px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    pointer-events: none;
  }

  .day-opens-apart:focus-visible > .day-date-words::before {
    border: 2px solid var(--calendar-card-focus-ring-color);
  }

  /* So does a list's first day, a pixel under the top edge that would cut it. */
  .day-table:first-child .day-opens-apart {
    position: relative;
  }

  .day-table:first-child .day-opens-apart,
  .day-table:first-child .day-opens-apart:focus-visible {
    outline: none;
  }

  .day-table:first-child .day-opens-apart::after {
    content: '';
    position: absolute;
    inset: -1px -3px -3px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    pointer-events: none;
  }

  .day-table:first-child .day-opens-apart:focus-visible::after {
    border: 2px solid var(--calendar-card-focus-ring-color);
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

  /* 24px for a finger, where the number is as small as 9px by 16px: over the empty space around it
     alone, toward the day's own middle, so neither the day beside it nor a line under it, which is
     drawn over it, loses any of its own. */
  .month-date > .day-opens-apart::before {
    content: '';
    position: absolute;
    inset-block: min(0px, calc((100% - 24px) / 2));
    inset-inline: -3px min(0px, calc(100% - 21px));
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
  }
`;
