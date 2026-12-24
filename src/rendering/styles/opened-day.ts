/**
 * An opened day (backlog item 772): the way back over the heading, what follows the day's name in
 * it, the marks a date that opens its day carries, and a wide month's days while a press opens
 * them.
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
     day on a card with a title moves nothing under it. Its press area reaches past the line, to
     32px, as the month's button does below it. */
  .day-way-back {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    align-self: flex-start;
    gap: 4px;
    width: max-content;
    max-width: 100%;
    margin: 0;
    padding: 0;
    border: none;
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

  .day-way-back::before {
    content: '';
    position: absolute;
    inset-block: calc((1.2em - 32px) / 2);
    inset-inline: -8px;
    border-radius: 999px;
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

  @media (hover: hover) {
    .day-way-back:hover::before {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .day-way-back:active::before {
    background-color: ${EVENT_WASH_PRESSED};
  }

  .day-way-back:focus {
    outline: none;
  }

  .day-way-back:focus-visible::before {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Without the toolbar's heading it stands on a line of its own, under the title and over the
     day's date. */
  .header-container > .day-way-back {
    clear: both;
    margin-block-end: 12px;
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
    --mdc-icon-size: 18px;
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

  .column-date-content:has(> .day-opens-mark) .weather {
    margin-inline-start: 12px;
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
     says where the two meet: one look in every view. */
  .day-opens-apart {
    border-radius: 6px;
    outline: 1px solid var(--divider-color);
    outline-offset: 2px;
    cursor: pointer;
  }

  .day-opens-apart:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
  }

  .column-date-content.day-opens-apart {
    justify-self: start;
    width: max-content;
    max-width: 100%;
  }

  /* ----- A wide month's days while a press opens them -----

     The whole day answers, its number and its empty space alike. A background image, so the
     weekend's and today's tints stay under it. */
  .month-container.month-opens .month-day {
    cursor: pointer;
  }

  @media (hover: hover) {
    .month-container.month-opens .month-day:hover {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  .month-date > .day.day-opens-apart {
    outline-offset: 1px;
    pointer-events: auto;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .day-way-back:hover::before {
        background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }

      .month-container.month-opens .month-day:hover {
        background-image: linear-gradient(
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX},
          ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX}
        );
      }
    }

    .day-way-back:active::before {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }
`;
