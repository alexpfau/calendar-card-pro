/**
 * The week over a single day (`week-row.ts`). Its place in the card's one stylesheet
 * (`styles.ts` › `PIECES`) is part of the cascade: after Month's, whose tiles it draws.
 */

import { type CSSResult, css } from 'lit';

import {
  selectedDayFill,
  selectedDayInk,
  todayTileFill,
  todayTileInk,
  todayTileWhite,
} from '../month-marks';

/** The row, its days and their marks. */
export const weekRowStyles: CSSResult = css`
  /* ===== THE WEEK OVER ONE DAY =====
   *
   * Seven dates between the header and the day, outside what scrolls, drawn as a small month draws
   * them: the number on its tile, and a capsule of what the day holds. A narrow card stacks the
   * weekday, the number and the capsule; a wide one has the weekday beside its number, which a
   * card that knows no container query never does. */
  .week-row {
    container-type: inline-size;
    clear: both;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    margin-block-end: 8px;
  }

  .week-day {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    box-sizing: border-box;
    min-width: 0;
    min-height: 44px;
    margin: 0;
    padding: 2px 0 3px;
    border: none;
    border-radius: 12px;
    background: none;
    color: var(--primary-text-color);
    font: inherit;
    line-height: 1;
    text-align: center;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .week-day > .weekday {
    max-width: 100%;
    overflow: hidden;
    line-height: 1.2;
    white-space: nowrap;
    color: var(--secondary-text-color);
  }

  .week-day > .day {
    flex: none;
    box-sizing: border-box;
    width: max(1.75em, calc(1.3 * var(--calendar-card-text-em, 1em)));
    height: max(1.75em, calc(0.9 * var(--calendar-card-text-em, 1em)));
    margin: 0;
    border-radius: 0.6em;
  }

  .week-day > .day:not(.today-tile) {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .week-day > .day.today-tile {
    font-weight: 600;
  }

  @supports (corner-shape: squircle) {
    .week-day > .day {
      corner-shape: squircle;
    }
  }

  /* The open day: a filled tile, today's in the indicator's own color, as in a small month. */
  .week-day[aria-pressed='true'] {
    cursor: default;
  }

  .week-day[aria-pressed='true'] > .weekday {
    color: var(--primary-text-color);
    font-weight: 600;
  }

  .week-day[aria-pressed='true'] > .day:not(.today-tile) {
    background: ${selectedDayFill};
    color: ${selectedDayInk};
    font-weight: 600;
  }

  .week-day[aria-pressed='true'] > .day.today-tile {
    background: var(--calendar-card-today-indicator-color);
    --calendar-card-today-indicator-ink: ${todayTileInk};
  }

  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    .week-day[aria-pressed='true'] > .day.today-tile {
      background: ${todayTileFill};
      --calendar-card-today-indicator-ink: ${todayTileWhite};
    }
  }

  /* A day this card's pages leave out, as a working week does its weekend. */
  .week-day[aria-disabled] {
    cursor: default;
    opacity: 0.45;
  }

  @media (hover: hover) {
    .week-day:not([aria-pressed='true'], [aria-disabled]):hover > .day {
      background-image: linear-gradient(
        var(--calendar-card-day-mark-hover),
        var(--calendar-card-day-mark-hover)
      );
    }
  }

  .week-day:not([aria-pressed='true'], [aria-disabled]):active > .day {
    background-image: linear-gradient(
      var(--calendar-card-day-mark-pressed),
      var(--calendar-card-day-mark-pressed)
    );
  }

  .week-day:focus {
    outline: none;
  }

  .week-day:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Wide, the weekday stands beside its number, and the capsule under the number as ever. */
  @container (min-width: 520px) {
    .week-day {
      display: grid;
      grid-template: auto 6px / auto auto;
      place-content: center;
      place-items: center;
      gap: 2px 6px;
      min-height: 40px;
      padding: 0;
    }

    .week-day > .month-narrow-marks {
      grid-area: 2 / 2;
    }

    /* A finger's 44px, over the space around the row. */
    .week-day::after {
      content: '';
      position: absolute;
      inset: -2px 0;
    }
  }

  /* Over lanes the dates would read as their heads, seven over seven names, so the week is an object of
     its own there: one tray in the toolbar's gray, no wider than its dates need, whose steps are
     never those of the lanes. */
  .week-row.over-lanes {
    box-sizing: border-box;
    width: min(100%, 576px);
    margin-inline: auto;
    padding-inline: 6px;
    border-radius: 22px;
    background: var(--calendar-card-toolbar-fill);
  }

  @container (min-width: 520px) {
    .over-lanes > .week-day {
      min-height: 44px;
    }

    .over-lanes > .week-day::after {
      inset: 0;
    }
  }

  @media (forced-colors: active) {
    .week-day > .day.today-tile {
      outline: 1px solid CanvasText;
    }

    .week-row.over-lanes {
      outline: 1px solid CanvasText;
    }

    .week-day[aria-pressed='true'] > .day {
      forced-color-adjust: none;
      background: Highlight !important;
      color: HighlightText !important;
    }

    @media (hover: hover) {
      .week-day:not([aria-pressed='true'], [aria-disabled]):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .week-day:not([aria-pressed='true'], [aria-disabled]):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }
`;
