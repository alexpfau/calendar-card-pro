/**
 * The week over a single day (`week-row.ts`). Its place in the card's one stylesheet
 * (`styles.ts` › `PIECES`) is part of the cascade: after Month's, whose tiles it draws.
 */

import { type CSSResult, css } from 'lit';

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
    position: relative;
  }

  .week-band {
    clear: both;
    flex: none;
  }

  /* Each over its date, which stands in the middle here whatever form of Month they come from. */
  .week-band > .month-weekday {
    padding-inline: 0;
    text-align: center;
  }

  .week-row.with-week-numbers > :first-child {
    grid-column: 2;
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

  /* The open day: a filled tile, as in a small month, which today's shares its rule with
     (styles/month.ts). */
  .week-day[aria-pressed='true'] {
    cursor: default;
  }

  .week-day:is([aria-pressed='true'], [data-open]) > .weekday {
    color: var(--primary-text-color);
    font-weight: 600;
  }

  /* A day this card's pages leave out, as a working week does its weekend. Open, as a swipe may leave
     it, it is drawn as any open day (backlog item 1086). */
  .week-day[aria-disabled] {
    cursor: default;
  }

  .week-day[aria-disabled]:not([aria-pressed='true']),
  .week-day[data-out]:not([data-open]) {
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

    .with-week-band .week-day {
      grid-template-columns: auto;
    }

    .with-week-band .week-day > .month-narrow-marks {
      grid-column: 1;
    }

    /* A finger's 44px, over the space around the row. */
    .week-day::after {
      content: '';
      position: absolute;
      inset: -2px 0;
    }
  }

  /* The weeks that slide past (week-slide.ts), each a piece as wide as the seven dates, in the place of the
     row's own, whose buttons stay under them for focus and a reader. They go out at the card's edges. The
     weekdays over the numbers stand where they are and beside them they go along. */
  .week-pages {
    --calendar-card-week-reach: 16px;
    --calendar-card-week-inset: 16px;
    position: absolute;
    inset-block: 0;
    inset-inline: calc(-1 * var(--calendar-card-week-reach));
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  .over-lanes > .week-pages {
    --calendar-card-week-reach: 0px;
    --calendar-card-week-inset: 6px;
    border-radius: inherit;
  }

  .week-pages-room {
    position: absolute;
    inset-block: 0;
    inset-inline: var(--calendar-card-week-inset);
  }

  .with-week-numbers > .week-pages > .week-pages-room {
    inset-inline-start: calc(
      var(--calendar-card-week-inset) + var(--calendar-card-month-week-gutter)
    );
  }

  .week-page {
    position: absolute;
    inset-block: 0;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    width: 100%;
  }

  [data-slides] > .week-pages {
    visibility: visible;
  }

  [data-slides] > .week-day > :not(.weekday),
  [data-slides] .week-page > .week-day > .weekday {
    visibility: hidden;
  }

  @container (min-width: 520px) {
    [data-slides] > .week-day > .weekday {
      visibility: hidden;
    }

    [data-slides] .week-page > .week-day > .weekday {
      visibility: visible;
    }
  }

  /* Over lanes the dates would read as their heads, seven over seven names, so the week is an object of
     its own there: one tray in the toolbar's gray, no wider than its dates need, whose steps are
     never those of the lanes. Under weekdays of their own the tray is an element of the row that
     reaches up behind those, which move over it as the day opens (relay.ts). */
  .week-band.over-lanes,
  .week-row.over-lanes {
    box-sizing: border-box;
    width: min(100%, 576px);
    margin-inline: auto;
    padding-inline: 6px;
    border-radius: 22px;
    background: var(--calendar-card-toolbar-fill);
  }

  .week-band.over-lanes,
  .week-row.with-week-band.over-lanes {
    position: relative;
    z-index: 0;
    background: none;
  }

  .week-band.over-lanes {
    z-index: 1;
  }

  /* As high as a line of the weekdays and the room under it, and 6px of air. */
  .week-tray {
    position: absolute;
    z-index: -1;
    inset: calc(-1.2em - var(--calendar-card-week-band-gap) - 6px) 0 0;
    border-radius: 22px;
    background: var(--calendar-card-toolbar-fill);
  }

  @container (min-width: 520px) {
    .over-lanes .week-day {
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

    .week-row.over-lanes:not(.with-week-band),
    .week-tray {
      outline: 1px solid CanvasText;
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
