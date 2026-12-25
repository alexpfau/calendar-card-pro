/** Year's stylesheet, which its file adds to the card once it is drawn. */

import { css } from 'lit';

import { todayTileFill, todayTileInk } from '../rendering/month-marks';

export const yearStyles = css`
  /* The room at the card's start that a month takes too: nothing hangs before Year's days. */
  .calendar-card-pro.year-view {
    padding-inline-start: 16px;
  }

  .calendar-card-pro.year-view .card-header,
  .calendar-card-pro.year-view .fetch-error {
    margin-inline-start: 0;
  }

  .calendar-card-pro.year-view .card-toolbar {
    padding-inline-start: 0;
  }

  .year-view .content-container {
    hyphens: manual;
  }

  /* Every size is one at the card's own text size, 14px, and grows with it: the root says what an
     event's title is set in, and the Planner reads that back as --year-scale. */
  .year-planner {
    position: relative;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1;
    color: var(--primary-text-color);
  }

  .year-dates,
  .year-month {
    display: grid;
    grid-template-columns: calc(52px * var(--year-scale, 1)) repeat(31, minmax(0, 1fr));
    box-sizing: border-box;
  }

  /* The dates stay while the months pass under them. */
  .year-dates {
    position: sticky;
    top: 0;
    z-index: 3;
    height: var(--year-dates);
    background: var(--calendar-card-background-color, var(--card-background-color));
    color: var(--secondary-text-color);
    font-size: var(--year-date-size, calc(13px * var(--year-scale, 1)));
    font-variant-numeric: tabular-nums;
  }

  .year-date {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .year-date > b {
    font-weight: 500;
  }

  .year-date.today > b {
    padding: 0.2em 0.45em;
    margin-inline: -0.45em;
    border-radius: 0.45em;
    background: var(--calendar-card-today-indicator-color);
    background: ${todayTileFill};
    color: ${todayTileInk};
    font-weight: 700;
  }

  .year-month {
    position: relative;
    border-top: 1px solid var(--divider-color);
  }

  .year-month:last-child {
    border-bottom: 1px solid var(--divider-color);
  }

  .year-name {
    display: flex;
    flex-direction: column;
    gap: calc(3px * var(--year-scale, 1));
    min-width: 0;
    padding-top: calc(6px * var(--year-scale, 1));
    font-size: calc(15px * var(--year-scale, 1));
  }

  .year-name > b {
    overflow: hidden;
    padding-inline-end: 4px;
    font-weight: 700;
    line-height: 1.15;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .year-name > span {
    color: var(--secondary-text-color);
    font-size: calc(11px * var(--year-scale, 1));
  }

  .year-day {
    position: relative;
    min-width: 0;
  }

  .year-day.weekend::before,
  .year-day.today::before {
    position: absolute;
    inset: 0;
    background: var(--primary-text-color);
    content: '';
    opacity: 0.05;
  }

  .year.dark .year-day.weekend::before {
    opacity: 0.1;
  }

  .year-planner .year-day.today::before {
    background: var(--calendar-card-today-indicator-color);
    opacity: 0.24;
  }

  .year-weekday {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    height: var(--year-weekday);
    color: var(--secondary-text-color);
    font-size: var(--year-weekday-size);
    white-space: nowrap;
  }

  .year-weekday.first {
    color: var(--primary-text-color);
    font-weight: 700;
  }

  /* What the year says of itself stands over its days, which stay to be read, and stays in sight where
     the year opens further down. */
  .year-says {
    position: sticky;
    top: calc(var(--year-dates) + var(--year-weekday) + 2px);
    z-index: 2;
    display: flex;
    justify-content: center;
    height: 0;
    pointer-events: none;
  }

  .year-says > span,
  .year-narrow {
    color: var(--secondary-text-color);
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.4;
    text-align: center;
  }

  .year-says > span {
    height: max-content;
    max-width: 80%;
    padding: 5px 16px;
    border-radius: 16px;
    background: var(--calendar-card-background-color, var(--card-background-color));
    box-shadow: 0 0 0 1px var(--divider-color);
  }

  .year-narrow {
    margin: 0;
    padding: 32px 16px;
  }
`;
