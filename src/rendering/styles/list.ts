/**
 * List view's own rules: the day table and the date column. What an event draws in it, List shares
 * with the other views (`styles.ts`), and List with lanes adds `styles/lanes.ts`.
 * Each piece's place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the
 * cascade.
 */

import { type CSSResult, css } from 'lit';

import {
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
  STATE_INK,
} from './wash';

/** An untinted event's washes in List (AN UNTINTED EVENT'S WASHES in `styles.ts`). */
export const listWashStyles: CSSResult = css`
  /* A List event's button's ::before is its hit area as well as its wash, so it keeps to the
     cell. Where :has() is known, the wash is the cell's own ::after instead, which takes no press
     and reaches out by logical insets, so it turns with the text however the direction is set;
     the button's own is cleared, and keeps the cell's corners. Its washes are an event's own
     (OWN-COLOR WASHES), from the color the card writes on the cell, and set on the cell, where a finger
     that turned out to swipe takes them back (stroke-release.ts). A search ring then rings the
     event on the button's ::after, over the bar, as its focus ring does, and fades into that ring
     where the event has focus, as Columns' does: the cell's ::after under the text keeps the
     wash, so the wash keeps its reach while the ring shows (backlog item 867). Without :has() the
     ring stays on the cell's ::after and the wash on the button. */
  @supports selector(:has(*)) {
    .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell) {
      --calendar-card-state-color: var(
        --calendar-card-event-accent-bar-color,
        var(--ha-ripple-hover-color)
      );
      --calendar-card-wash-hover: color-mix(
        in srgb,
        ${STATE_INK}
          var(--calendar-card-event-hover-share, var(--calendar-card-wash-hover-share, 9%)),
        transparent
      );
      --calendar-card-wash-pressed: color-mix(
        in srgb,
        ${STATE_INK}
          var(--calendar-card-event-pressed-share, var(--calendar-card-wash-pressed-share, 18%)),
        transparent
      );
    }

    .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after {
      content: '';
      position: absolute;
      z-index: -1;
      inset-block: 0;
      inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0;
      outline: none;
      animation: none;
      pointer-events: none;
      transition-property: background-color, box-shadow;
      transition-duration: var(--calendar-card-motion-out, 15ms);
      transition-timing-function: linear;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell)
      > .event-button::before {
      border-radius: inherit;
    }

    @media (hover: hover) {
      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable:not(.todo-cell)
        > .event-button:hover::before {
        background-color: transparent;
      }

      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable:not(.todo-cell):has(> .event-button:hover)::after {
        background-color: var(--calendar-card-wash-hover);
        transition-duration: var(--calendar-card-motion-in, 15ms);
      }
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell)
      > .event-button:active::before {
      background-color: transparent;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable:not(.todo-cell):has(> .event-button:active)::after {
      background-color: var(--calendar-card-wash-pressed);
      transition-duration: var(--calendar-card-motion-press, 15ms);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell) {
        --calendar-card-wash-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
        --calendar-card-wash-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
      }
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable.search-ring:not(.todo-cell)
      > .event-button::after {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
      animation: ccp-search-ring 2s ease-out forwards;
    }

    .calendar-card-pro:not(.events-tinted)
      .day-table
      td.event-tappable.search-ring:not(.todo-cell)
      > .event-button:focus-visible::after {
      animation-name: ccp-search-ring-to-focus;
    }

    @media (prefers-reduced-motion: reduce) {
      .calendar-card-pro:not(.events-tinted)
        .day-table
        td.event-tappable.search-ring:not(.todo-cell)
        > .event-button::after {
        animation: none;
      }
    }
  }
`;

/** Where a date's wash stops beside untinted events. */
export const listDateWashStyles: CSSResult = css`
  /* List's date washes stop as far short of the events as their washes and rings reach, and 2px
     more: 10px at the shipped reach, more beside a to-do's larger ring (backlog item 866). */
  .calendar-card-pro:not(.events-tinted) .day-table td.date-column:has(.day-add-button)::before {
    inset-inline-end: calc(var(--calendar-card-wash-reach, 8px) + 2px);
  }
`;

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
    /* As wide as its number is drawn, in text a device enlarges by itself (utils/text-zoom.ts). */
    --date-column: calc(var(--calendar-card-date-column-width) * var(--calendar-card-text-zoom, 1));
    width: var(--date-column);
    min-width: var(--date-column);
    max-width: var(--date-column);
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

  /* A date at the top, as date_vertical_alignment has it, stands level with its first event's title
     (date-level.ts). A Summary has a level of its own. */
  .dates-on-top td.date-column {
    padding-top: var(--calendar-card-event-spacing);
  }

  /* The room over that date (date-level.ts). A title's middle stands 0.7 of its size under the room its
     event keeps at the top: its line is 1.2 of it, and the 0.07 to 0.2 above that are the event's own
     (.event-content). The weekday, whose line is as tall as its text, has its middle there. Never less
     than the pixel a table's cell keeps by itself, where a weekday is larger than that room.
     The event's room is the cell's own padding, which a percentage or an em sizes as the event's. The box
     takes it back and holds it as its first part, so that the least is that of all of it.
     Out of the way where the date stands elsewhere, but as tall: Column List counts it before it is
     drawn. */
  .date-level {
    position: absolute;
    inset-inline: 0;
    visibility: hidden;
    display: flex;
    flex-direction: column;
    flex: none;
    min-height: 1px;
  }

  td > .date-level {
    margin-top: calc(-1 * var(--calendar-card-event-spacing));
  }

  :is(.dates-on-top, .beside) .date-level {
    position: relative;
  }

  .date-level > div {
    flex: none;
    padding-top: var(--calendar-card-event-spacing);
  }

  .date-level::before {
    content: '';
    flex: none;
    height: calc(0.7 * var(--calendar-card-text-em, 1em));
    font-size: var(--calendar-card-font-size-event);
  }

  .date-level::after {
    content: '';
    flex: none;
    margin-top: calc(-0.5 * var(--calendar-card-text-em, 1em));
    font-size: var(--calendar-card-font-size-weekday);
  }

  /* The events beside it start at the top too, one right under another, so a day whose date is the
     taller has its room below them. Chromium shares that room out among the rows that name no height. */
  :is(.dates-on-top, .beside) td:not(.date-column) {
    vertical-align: top;
  }

  :is(.dates-on-top, .beside) .day-table tr:not(:last-child) {
    height: 1px;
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
