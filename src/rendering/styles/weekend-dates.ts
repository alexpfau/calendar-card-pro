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
    padding: var(--weekend-date-block, 3px) var(--weekend-date-inline, 0px);
    margin: calc(-1 * var(--weekend-date-block, 3px)) calc(-1 * var(--weekend-date-inline, 0px));
    background-color: var(--calendar-card-weekend-date-background);
    border-radius: var(--calendar-card-event-border-radius);
  }

  .weekend-dates .summary-day.weekend .summary-date {
    --weekend-date-inline: 6px;
  }

  .weekend-dates .day-column.weekend .column-date-content {
    --weekend-date-inline: 6px;
    width: max-content;
    max-width: 100%;
  }
`;
