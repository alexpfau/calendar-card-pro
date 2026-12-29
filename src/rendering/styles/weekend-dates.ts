/**
 * The background behind Agenda's weekend dates (`weekend_background_color`), a round box about the date
 * alone: behind a whole day it would stand apart from the days without events, which Agenda leaves
 * out. After every piece that lays the dates out (`styles.ts` › `PIECES`), whose boxes it widens.
 */

import { type CSSResult, css } from 'lit';

export const weekendDateStyles: CSSResult = css`
  /* ===== A WEEKEND'S DATES =====
   *
   * What the padding adds the margin takes back, so a date stands where it stood. */
  .weekend-dates
    :is(
      .day-table.weekend:not(.summary-day) .date-column :is(.day-heading, .date-again),
      .lane-day.weekend .date-column .day-heading,
      .summary-day.weekend .summary-date,
      .day-column.weekend .column-date-content
    ) {
    padding-block: 3px;
    padding-inline: var(--weekend-date-start, 0px) var(--weekend-date-end, 0px);
    margin-block: -3px;
    margin-inline: calc(-1 * var(--weekend-date-start, 0px)) calc(-1 * var(--weekend-date-end, 0px));
    background-color: var(--calendar-card-weekend-date-background);
    border-radius: var(--calendar-card-event-border-radius);
  }

  /* A little wider than the date's column, so the arrow into a day that goes on lies inside it. */
  .weekend-dates .weekend .date-column :is(.day-heading, .date-again) {
    --weekend-date-start: 3px;
    --weekend-date-end: 3px;
  }

  /* Its number stands in the middle of a wider column, which keeps the room at the end. */
  .weekend-dates .summary-day.weekend .summary-date {
    --weekend-date-start: 6px;
    --weekend-date-end: 2px;
  }

  .weekend-dates .day-column.weekend .column-date-content {
    --weekend-date-start: 6px;
    --weekend-date-end: 6px;
    width: max-content;
    max-width: 100%;
  }

  /* The events area cuts what reaches past its top, so every day's date makes room for the box. */
  .weekend-dates .column-day-header {
    padding-top: 3px;
  }
`;
