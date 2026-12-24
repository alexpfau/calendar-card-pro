/**
 * List view's own rules: the day table and the date column. What an event draws in it, List shares
 * with the other views (`styles.ts`), and List with lanes adds `styles/lanes.ts`.
 * Its place among the pieces of the card's one stylesheet (`styles.ts` › `cardStyles`) is part of
 * the cascade.
 */

import { type CSSResult, css } from 'lit';

/** The day table and its date column. */
export const listStyles: CSSResult = css`
  /* ===== DAY TABLE STYLES ===== */

  table {
    width: 100%;
    table-layout: fixed;
    border-spacing: 0;
    border-collapse: separate;

    margin-bottom: var(--calendar-card-day-spacing);
  }

  .day-table {
    border: none !important;
  }

  /* event_gap in list view and a month's day list: the row between two events, which
     renderEventGapRow in leaves.ts explains. Its height is all of it: padding 0 takes off the
     1px the browser gives every cell, and it needs no line height because it holds no text.
     Never font-size: 0, which would turn an em gap into no gap. */
  .event-gap-cell {
    height: var(--calendar-card-event-gap);
    padding: 0;
  }

  table:last-of-type {
    margin-bottom: 0;
    border-bottom: 0;
  }

  /* ===== DATE COLUMN STYLES =====
   *
   * date_vertical_alignment reaches this cell as vertical-align, which works because the
   * list view is a table. Converting this container to flex or grid cannot carry the option
   * over as align-self: that overrides align-items: stretch and shrinks the item to content
   * height, so the cell collapses from the full day to roughly one line of date text, and a
   * height: 100% today indicator collapses with it. The two-part mapping is to keep the cell
   * stretched and move its content with justify-content on an inner flex column, which is
   * what column view's header does. today_indicator defaults to false, so the damage would
   * reach opted-in users only -- invisible to a screenshot pass. */

  .date-column {
    width: var(--calendar-card-date-column-width);
    min-width: var(--calendar-card-date-column-width);
    max-width: var(--calendar-card-date-column-width);
    vertical-align: var(--calendar-card-date-column-vertical-alignment);
    text-align: center;
    position: relative;

    --date-pad-start: 8px;
    --date-pad-end: 12px;
    --date-room: calc(var(--date-pad-end) - 4px);
    --date-pair-max: max(-3px, calc(var(--date-room) - 6px));
    --date-marker-radius: calc(var(--calendar-card-today-indicator-size) / 2);
    padding-inline: var(--date-pad-start) var(--date-pad-end);
  }

  /* The marker measures from the padded cell, the pair from its content. Keep the pair's
     ordinary width and leave room before the event accent even when a large marker needs more. */
  .list-date-line.paired-marker > :first-child {
    inset-block: 0;
    inset-inline-start: clamp(
      -3px,
      calc(
        15% + (var(--date-pad-start) + var(--date-pad-end)) * 0.15 - var(--date-pad-start) +
          var(--date-marker-radius) + 1px
      ),
      var(--date-pair-max)
    );
    inline-size: calc(100% + 6px);
  }

  :is(.date-column, .day-anchor):has(.paired-pulse) {
    --date-marker-radius: calc(var(--calendar-card-today-indicator-size) * 0.55);
  }

  /* If the pair reaches its limit, move the marker only by the shortfall. In lanes a Day
     Line anchor starts inside the date cell, so its edge is not the bound for the marker.
     The circle paints 20 of the MDI icon's 24 units; its transparent edges need no room. */
  :is(.date-column, .day-anchor):has(.paired-marker)
    > .today-indicator-container
    > .today-indicator {
    --date-circle-radius: calc(var(--date-marker-radius) * 5 / 6);
    margin-inline-start: min(
      0px,
      max(
        calc(var(--date-marker-edge, 0px) + var(--date-circle-radius) - 15%),
        calc(var(--date-pad-start) + var(--date-pair-max) - var(--date-circle-radius) - 1px - 15%)
      )
    );
  }

  /* List-view today indicators are positioned inside the full date cell.
   * Inline indicators stay in normal flow and must not receive this box. */
  .today-indicator-container:not(.inline) {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
    /* The indicator's centering, half its width back toward its inline start; see the
       right-to-left rule with the indicator styles. Set here, not left to the inline style's
       fallback, so a theme or card-mod setting the name further up cannot move it. */
    --calendar-card-today-indicator-shift: -50%;
  }
`;
