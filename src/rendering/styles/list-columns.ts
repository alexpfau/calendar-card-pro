/**
 * List's days in columns (`rendering/list-columns.ts`): the flat run of days wrapped into columns,
 * the dates at their top, the date that goes on, and the line at a column's foot.
 * Its place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the cascade.
 */

import { type CSSResult, css } from 'lit';

export const listColumnsStyles: CSSResult = css`
  /* Each day has a box of its own here, so every table is the last of its type in its box and
     would drop the room under it (table:last-of-type in list.ts). In one column the boxes are
     plain blocks, whose margins collapse as the tables' do without them. */
  .list-part > .day-table {
    margin-bottom: var(--calendar-card-day-spacing);
  }

  .list-part:last-child > .day-table {
    margin-bottom: 0;
  }

  /* The events area spans the card, so the next column runs under its edge, and its foot takes
     the card's padding, where a scroll bar has room under the columns. What starts a column keeps
     List's own place: 8px in, where the date column's own padding begins. */
  ha-card.list-in-columns .content-container {
    align-self: stretch;
    width: auto;
    margin-inline: -8px -16px;
    margin-bottom: -12px;
    padding-bottom: 12px;
    overflow: hidden;
  }

  ha-card.list-in-columns.columns-scroll .content-container {
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
  }

  /* Where the columns scroll on, the card's own script brings them to rest on whole ones
     (month-track.ts): a snap point would hold on to a column that is exchanged under it. How far they
     go is said by an element of its own, since those drawn are only a few. */
  ha-card.list-in-columns.columns-run .content-container {
    scroll-snap-type: none;
    overflow-anchor: none;
  }

  .list-reach {
    position: absolute;
    top: 0;
    width: 1px;
    height: 1px;
    visibility: hidden;
  }

  /* A flex box wrapped by its breaks alone: each takes a whole line of it, as wide as the room
     between two columns, with the rule in its middle. The controller writes its size and each
     part's width on the elements themselves, never as custom properties, which every row under
     them would inherit and be styled anew for. */
  .list-columns.beside {
    display: flex;
    flex-flow: column wrap;
    align-content: flex-start;
    position: relative;
    box-sizing: border-box;
    padding-inline-start: 8px;
  }

  .beside > .list-part {
    flex: none;
  }

  /* Boxes in a flex box collapse no margins, so what parts two days is said once: by the day's own
     box, or by the rule over it. */
  .beside > .list-part:not(.starts-column, .under-rule) {
    margin-top: var(--calendar-card-day-spacing);
  }

  .beside > .list-part > .day-table {
    margin-bottom: 0;
  }

  .beside > .starts-column {
    scroll-snap-align: start;
  }

  /* A day wraps where a break says and never because it came out a little taller than measured,
     which would put it in a line of its own past the last column, out of sight. Never lower than
     that, or a day alone in its column would take no room and stay in the break's own line. */
  .beside > .ends-column {
    min-height: 25px;
    margin-bottom: -24px;
  }

  .list-break {
    flex: 0 0 100%;
    position: relative;
    width: 16px;
  }

  .list-break::before {
    content: '';
    position: absolute;
    inset-block: 2px 4px;
    inset-inline-start: 7.5px;
    border-inline-start: 1px solid var(--divider-color);
  }

  /* While columns are drawn a date stands at the top, where its day begins, whatever
     date_vertical_alignment says. The controller counts these 4px, and nothing under it. */
  .beside .day-table td.date-column {
    vertical-align: top;
    padding-block: 4px 0;
  }

  /* A dot is placed within the date's own height, which is where it stands beside it, not within
     that of a day a whole column tall. */
  .beside .date-column > .today-indicator-container:not(.inline) {
    height: var(--today-date-height, 100%);
  }

  /* ===== A date that goes on ===== */

  .date-again {
    display: grid;
    position: relative;
  }

  .date-again > * {
    grid-column: 1;
  }

  /* The bent rule: down from the column's top edge, which cuts what reaches past it, along the
     cell's start, and into the middle of the number's row. In the date's own ink, and as wide as
     the accent bars, within what neither vanishes nor shouts. Borders, which forced colors keep. */
  .again-rule {
    --again-width: clamp(2px, var(--calendar-card-line-width-vertical, 2px), 3px);
    position: absolute;
    grid-row: 2;
    grid-column: 1;
    inset-block: -100vh calc(50% - var(--again-width) / 2);
    inset-inline-start: -7px;
    width: 10px;
    box-sizing: border-box;
    border: 0 solid var(--secondary-text-color);
    border-inline-start-width: var(--again-width);
    border-block-end-width: var(--again-width);
    border-end-start-radius: 4px;
    pointer-events: none;
  }

  .again-rule::after {
    content: '';
    position: absolute;
    inset-inline-end: 0;
    bottom: calc(var(--again-width) / -2 - 3.5px);
    width: 7px;
    height: 7px;
    box-sizing: border-box;
    border: 0 solid var(--secondary-text-color);
    border-block-start-width: var(--again-width);
    border-inline-end-width: var(--again-width);
    transform: rotate(45deg);
  }

  .again-rule:dir(rtl)::after {
    transform: rotate(-45deg);
  }

  /* ===== The foot ===== */

  .list-foot {
    position: absolute;
    bottom: 0;
    height: 18px;
    overflow: hidden;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 18px;
    text-align: end;
    white-space: nowrap;
    visibility: hidden;
  }

  .list-foot.last-in-view {
    visibility: visible;
  }

  /* ===== What lies past the days at either end ===== */

  .list-note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 8px;
    box-sizing: border-box;
    min-height: 32px;
    padding: 8px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 16px;
  }

  /* What ends a column takes 24px less than its own (.ends-column). */
  .ends-column + .list-note {
    margin-top: 24px;
  }

  .list-retry {
    min-height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--primary-color);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .list-retry:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 2px;
  }

  /* ===== An item taller than a column ===== */

  .list-part.cut {
    overflow: hidden;
    position: relative;
  }

  .list-show-all {
    position: absolute;
    inset-block-end: -1px;
    inset-inline: calc(
        var(--calendar-card-date-column-width) * var(--calendar-card-text-zoom, 1) + 20px
      )
      0;
    min-height: 32px;
    border: 0;
    /* Over the item it cuts at rest as well, so opaque by itself: the card's background over the
       page's color, which stays where a theme's background is no color and voids the image. */
    background-color: var(--calendar-card-ground-under, var(--primary-background-color, Canvas));
    background-image: linear-gradient(
      var(--calendar-card-background-color, var(--card-background-color)) 0 0
    );
    color: var(--primary-color);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .list-show-all:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }
`;
