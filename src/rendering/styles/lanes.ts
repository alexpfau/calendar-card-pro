/**
 * Lanes in List and Column view: List's matrix of a column per lane, Columns' rows across the days,
 * and the band, lines and rail both draw. Each piece's place in the card's one stylesheet
 * (`styles.ts` › `PIECES`) is part of the cascade.
 */

import { type CSSResult, css } from 'lit';

import { PINNED_GROUND, PINNED_REACH } from './pinned';
import { WASH_GROUND } from './wash';

/** How far an untinted event's washes reach in List's lanes (AN UNTINTED EVENT'S WASHES in `styles.ts`). */
export const laneReachStyles: CSSResult = css`
  :where(.lane-matrix) {
    --calendar-card-wash-reach: clamp(
      0px,
      max(
          (
              var(--calendar-card-lane-gap) - max(
                  1px,
                  var(--calendar-card-lane-separator-width, 1px)
                )
            ) /
            2,
          8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2
        ) -
        4px,
      8px
    );
  }
`;

/** Lanes in List and Column view. */
export const laneStyles: CSSResult = css`
  /* ===== LANES IN LIST AND COLUMN VIEW =====

     With lanes on, each calendar, or each lane an entry's lane names, keeps a fixed place in
     every day: a column beside the dates in list view, a row across the days in column view.
     Grid view divides its hours instead, and names each slice under every date (grid.ts).

     A lane's header is its label, the picture, icon or text its events carry, or its initial in
     a circle of its color where it has none, then its name. The name is what a screen reader
     reads, and each event in the lane is described by it; the label is for the eye. Where a
     header narrows the name goes first and then the label, by container queries on the header
     itself, so lanes are told apart for as long as anything fits. */
  .lane-header {
    container-type: inline-size;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    overflow: hidden;
    font-size: var(--calendar-card-font-size-weekday);
    font-weight: 500;
    line-height: 1.2;
    color: var(--primary-text-color);
  }

  /* As tall as a picture whatever the label, so an icon, an emoji or a letter sits on the line a
     picture's center does, and every name in the row starts at one height. */
  .lane-label {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 2px;
    max-width: 100%;
    min-height: 2.25em;
  }

  /* A picture label is drawn round, as a face over a lane reads, with no ring: only a profile's
     avatar carries one, in its color (identity-styles.ts). */
  .lane-label > .label-image,
  .lane-initial {
    width: 2.25em;
    height: 2.25em;
    margin: 0;
    border-radius: 50%;
  }

  .lane-label > .label-image {
    object-fit: cover;
  }

  .lane-label > .label-icon {
    --mdc-icon-size: 1.75em;
    margin: 0;
    color: var(--calendar-card-lane-accent);
  }

  .lane-label > .calendar-label {
    margin: 0;
    font-size: 1.25em;
  }

  .lane-initial {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background-color: var(--calendar-card-lane-accent);
    color: var(--text-primary-color, #fff);
    font-weight: 600;
  }

  /* Two letters of a wide script, at the size an avatar draws them, 38 of a circle's 44 parts
     (todos/avatar.ts › renderAvatar), in a circle as large as any other lane's. */
  .lane-initial.lane-initial-wide {
    width: calc(2.25em * 44 / 38);
    height: calc(2.25em * 44 / 38);
    font-size: calc(1em * 38 / 44);
  }

  .lane-name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A header hides only a label too wide for it, and a name only a name too long for it, so
     both cut along the inline axis alone, and the marks Thai sets above and below a name are
     drawn whole; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .lane-header {
      overflow-x: clip;
      overflow-y: visible;
    }

    .lane-name {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  @container (max-width: 56px) {
    .lane-name {
      display: none;
    }
  }

  @container (max-width: 20px) {
    .lane-label {
      display: none;
    }
  }

  /* A lane whose calendar failed says so after its name, with a Retry (renderLaneFailure): under
     it where a column or the track is narrow, else on one line with a dot between. */
  .lane-says {
    display: contents;
  }

  .lane-failed {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    font-size: 12px;
    font-weight: 400;
    line-height: 16px;
    color: var(--secondary-text-color);
    text-align: center;
  }

  .lane-failed-word {
    max-width: 100%;
    overflow-wrap: anywhere;
    hyphens: auto;
  }

  .lane-failed-dot {
    display: none;
    white-space: pre;
  }

  .lane-failed > .fetch-error-retry {
    max-width: 100%;
    height: auto;
    min-height: 24px;
    margin: 0;
    padding: 4px 8px;
    line-height: 1.3;
    white-space: normal;
    overflow-wrap: anywhere;
    hyphens: auto;
  }

  /* Inside its own edge, as the header cuts what reaches past its sides. */
  .lane-failed > .fetch-error-retry:focus-visible {
    outline-offset: -2px;
  }

  /* The track is 72px, and "versuchen" has to fit it whole. */
  .column-grid.with-lanes > .lane-header .fetch-error-retry {
    padding-inline: 4px;
  }

  .column-grid.names-over > .lane-header .fetch-error-retry {
    padding-inline: 10px;
  }

  /* Every lane's picture on one line, however much stands under one of them. */
  .lane-matrix > .lane-heads:has(.lane-failed) {
    align-items: start;
  }

  @container (min-width: 200px) {
    .lane-failed {
      flex-direction: row;
      gap: 0;
    }

    .lane-failed-dot {
      display: inline;
    }
  }

  /* Where nothing says what the calendar holds, its place in each day is shaded, under the to-dos a
     list put there, so the day never reads as free. */
  .lane-cell.lane-untold {
    display: flex;
    flex-direction: column;
  }

  .lane-cell.lane-untold::after {
    content: '';
    flex: 1 0 36px;
    border-radius: var(--calendar-card-event-border-radius);
    background-color: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .lane-cell.lane-untold::after {
      background-color: rgba(128, 128, 128, 0.12);
    }
  }

  /* A press on a lane's part of a day, where it adds an event in the lane's calendar or runs the
     day's tap, washes that part, as a press on a day washes its date (THE DAY'S WASH). Laid as an
     image, over whatever ground the part has. */
  .lane-cell[data-add-pressed] {
    --calendar-card-lane-wash: ${WASH_GROUND};
    background-image: linear-gradient(
      var(--calendar-card-lane-wash),
      var(--calendar-card-lane-wash)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .lane-cell[data-add-pressed] {
      --calendar-card-lane-wash: rgba(128, 128, 128, 0.16);
    }
  }

  /* ----- List view: a column per lane -----

     One grid: the date column, then a column per lane, its tracks written inline. The row naming
     the lanes and each day are subgrids across it, so every day's lanes stand under their headers
     and a day's row is as tall as its fullest lane. The rules between days, weeks and months
     span the whole row, as in the plain list.

     Side by side the lanes share the width. Where they scroll (lane-matrix-scrolls), each keeps
     min_lane_width and the events area scrolls sideways under the dates, which stay at its
     start, and under the row naming the lanes, which stays at its top while the area scrolls
     down; the card carries lanes-scroll then. */
  .lane-matrix {
    display: grid;
    column-gap: var(--calendar-card-lane-gap);
    align-items: stretch;
  }

  .lane-matrix-scrolls {
    min-width: min-content;
  }

  .lane-matrix > .lane-heads,
  .lane-matrix > .lane-day {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
  }

  .lane-matrix > .separator,
  .lane-matrix > .week-separator,
  .lane-matrix > .month-separator,
  .lane-matrix > .week-row-table {
    grid-column: 1 / -1;
  }

  /* A rule between days stretches to its row, from its start margin to the last lane's end, as the
     band does; its plain-list width of 100% would run it past both by that margin. */
  .lane-matrix > .separator,
  .lane-matrix > .week-separator,
  .lane-matrix > .month-separator {
    width: auto;
  }

  /* Positioned and isolated for its band, which it draws under its headers ("The ledger"). */
  .lane-matrix > .lane-heads {
    grid-row: 1;
    position: relative;
    isolation: isolate;
    align-items: end;
    padding-block: var(--calendar-card-lane-band-pad-top) var(--calendar-card-lane-band-pad-bottom);
  }

  /* As tall as the headers, so where the lanes scroll it covers them as they pass the dates. */
  .lane-matrix > .lane-heads > .lane-corner {
    align-self: stretch;
  }

  /* The first week's number, over the dates in the row naming the lanes (renderLaneWeekNumber),
     placed outright as that row is. A date's width and inline paddings keep the date column as
     wide as it was and center the number over the dates; the bottom padding, the band's, sets it
     level with the names. A press beside it reaches the corner. It
     scrolls with the days, drawn over a pinned row as it leaves, and stays at the start while
     the lanes scroll. */
  .lane-matrix > .lane-week-number {
    grid-area: 1 / 1;
    position: relative;
    display: flex;
    align-items: flex-end;
    width: calc(var(--calendar-card-date-column-width) * var(--calendar-card-text-zoom, 1));
    padding-inline-start: 16px;
    padding-inline-end: max(0px, calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2));
    padding-bottom: var(--calendar-card-lane-band-pad-bottom);
    pointer-events: none;
  }

  .lane-matrix > .lane-week-number > .week-number {
    flex: none;
    margin-inline: auto;
    pointer-events: auto;
  }

  .lane-matrix-scrolls > .lane-week-number {
    position: sticky;
    inset-inline-start: 0;
    z-index: 3;
  }

  .lane-matrix > .lane-heads[data-pinned] + .lane-week-number {
    z-index: 3;
  }

  /* Each day keeps the space after it a day table keeps, the last one too, so the lines down the
     lanes end that far under the last event, as they start that far over the first. */
  .lane-matrix > .lane-day {
    margin-bottom: var(--calendar-card-day-spacing);
  }

  /* The date stays as tall as its row, as a list's date cell does, and its content moves inside
     it for date_vertical_alignment (see the date column's comment). It keeps 8px inside the band's
     edge, which starts 8px in, and 8px from the line beside the dates (the ledger, below), so it
     stands in the middle between them, as an event keeps 8px from every line. */
  .lane-matrix > .lane-day > .date-column {
    display: flex;
    flex-direction: column;
    justify-content: var(--calendar-card-lane-date-justify, center);
    --date-pad-start: 16px;
    --date-pad-end: max(0px, calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2));
    --date-anchor-edge: calc(var(--day-anchor-start, 8px) - var(--date-pad-start));
    --date-room: calc(
      var(--date-pad-end) +
        max(
          0px,
          (var(--calendar-card-lane-gap) - max(1px, var(--calendar-card-lane-separator-width))) /
            2 - 1px
        )
    );
  }

  .lane-matrix > .lane-day > .date-column > .day-anchor {
    --date-pad-start: var(--day-anchor-start, 8px);
    --date-pad-end: var(--day-anchor-end, 12px);
    --date-marker-edge: var(--date-anchor-edge);
  }

  .lane-matrix > .lane-day > .lane-cell {
    min-width: 0;
  }

  /* What belongs to no lane, the "No events" notice, runs across them all; on a day whose lanes
     are all empty it lies over them and lets a press through to the lane under it. */
  .lane-matrix > .lane-day > .date-column {
    grid-area: 1 / 1;
  }

  .lane-matrix > .lane-day > .lane-across {
    grid-row: 2;
    grid-column: 2 / -1;
  }

  .lane-matrix > .lane-day > .lane-over {
    grid-row: 1;
    pointer-events: none;
  }

  /* The to-dos of a list without a lane, in a row over the lanes and as wide as all of them (backlog
     item 970). The lines between the lanes start under it: it lies over them on the card's own
     ground, from the day's top edge, and closes with a line of its own. */
  .lane-matrix > .lane-day > .lane-shared {
    position: relative;
    z-index: 1;
    grid-row: 1;
    padding-bottom: var(--calendar-card-lane-row-pad-bottom);
    margin-bottom: var(--calendar-card-lane-row-pad-top);
    border-block-end: var(--calendar-card-lane-separator-width) solid
      var(--calendar-card-lane-separator-color);
  }

  .lane-matrix > .lane-day > .lane-shared::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset-block: calc(-1 * var(--calendar-card-day-spacing)) 0;
    inset-inline: 0;
    background-color: var(--calendar-card-lane-paper);
  }

  /* The first day starts right under the names. */
  .lane-matrix > :is(.lane-heads, .lane-week-number) + .lane-day > .lane-shared::before {
    inset-block-start: 0;
  }

  .lane-matrix > .lane-day:has(> .lane-shared) > .date-column {
    grid-row: 1 / span 2;
  }

  /* A day with nothing in any lane says so quietly: its words alone, without the accent bar or
     the tint an event row has, since the notice is no event and belongs to no lane's color. The
     same in Columns' lanes below. A row of an event whose lane is not drawn keeps its look. */
  .lane-matrix > .lane-day > .lane-across .event:has(.empty-day-title),
  .column-grid.with-lanes .column-lanes > .lane-across .event:has(.empty-day-title) {
    background-color: transparent !important;
  }

  .lane-matrix > .lane-day > .lane-across .event:has(.empty-day-title) > .event-accent-bar,
  .column-grid.with-lanes
    .column-lanes
    > .lane-across
    .event:has(.empty-day-title)
    > .event-accent-bar {
    display: none;
  }

  /* While the lanes scroll, the notice keeps beside the dates rather than sliding under them with
     the lanes, and no wider than what the events area shows beside them, short of the fade at its
     edge, so a long text wraps there, and clear of the fade beside the dates once lanes lie under
     them (data-lanes-before). The card writes where the dates end, how wide the area is and how
     long its fades are (LanesController.pinLaneNotice). */
  .lane-matrix-scrolls > .lane-day > :is(.lane-over, .lane-shared) > .day-table {
    position: sticky;
    inset-inline-start: calc(
      var(--calendar-card-lane-date-end, 0px) +
        max(var(--calendar-card-lane-gap), var(--calendar-card-lane-notice-fade, 0px))
    );
    width: max-content;
    max-width: calc(
      var(--calendar-card-lane-room, 100%) - var(--calendar-card-lane-date-end, 0px) - max(
          var(--calendar-card-lane-gap),
          var(--calendar-card-lane-notice-fade, 0px)
        ) - var(--calendar-card-lane-fade, 32px)
    );
  }

  /* While the lanes scroll, the dates stay at the area's start on their own ground, and the
     events area takes the sideways scroll: one scroller for both directions, so the dates stay
     put across it and the header row up it. */
  ha-card.lanes-scroll .content-container {
    overflow-x: auto;
  }

  /* Crammed Columns keep each day at min_day_width and the events area scrolls them sideways
     (backlog item 663): one scroller for both directions, so the day headers it pins stay pinned.
     A row's name stays at the area's start on the paper it stands on, so each row is still named
     beside whichever days are in view. */
  ha-card.days-scroll .content-container {
    overflow-x: auto;
  }

  /* As wide as its tracks, not the area: a sticky row name or hour axis stays inside the grid's
     box, which would otherwise end at the area's width and take them along past it. */
  ha-card.days-scroll .column-grid,
  ha-card.days-scroll .grid-container {
    min-width: min-content;
  }

  /* Crammed Columns' lanes keep their names at the start, as List's dates stay while its lanes
     scroll: each name down its whole row on the paper it stands on, reaching over the strip
     beside it to the rail, which it carries in place of the rail that would scroll away, its name
     where it stood. A corner over the band covers the days passing it, the header row's half
     sticking with the day headers while they are pinned. Names and corners take a press, which
     reaches no day they cover (Activation.OFF_DAYS). One rung each, from the bottom: the names over
     the days, the lines between lanes over the names, the pinned band over both, the pinned week
     numbers and day headers over the band and a day's overdue entry over its header (Columns'
     band), and the corner over all. */
  ha-card.days-scroll .column-grid.with-lanes,
  ha-card.days-slide .column-grid.with-lanes {
    --calendar-card-lane-gutter-half: calc(0.5 * (var(--calendar-card-column-gap) + 1px));
  }

  ha-card.days-scroll .column-grid.with-lanes > .lane-rail,
  ha-card.days-slide .column-grid.with-lanes > .lane-rail {
    display: none;
  }

  ha-card.days-scroll .column-grid.with-lanes:not(.names-over) > .lane-header,
  ha-card.days-slide .column-grid.with-lanes:not(.names-over) > .lane-header {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
    align-self: stretch;
    margin-inline-end: calc(-1 * var(--calendar-card-lane-gutter-half));
    padding-inline-end: calc(var(--calendar-card-lane-gutter-half) - 1px);
    border-inline-end: 1px solid var(--calendar-card-lane-head-rule);
    ${PINNED_GROUND}
  }

  ha-card.days-scroll .column-grid.with-lanes > .lane-rule,
  ha-card.days-slide .column-grid.with-lanes > .lane-rule {
    position: relative;
    z-index: 2;
  }

  /* Out over the strip to where the rail runs below, as List's corner reaches. */
  .column-grid.with-lanes > .lane-corner {
    grid-column: 1;
    align-self: stretch;
    margin-inline-end: calc(-1 * var(--calendar-card-lane-gutter-half));
    position: sticky;
    inset-inline-start: 0;
    z-index: 6;
    ${PINNED_GROUND}
  }

  .column-grid.with-lanes > .lane-corner-week {
    grid-row: 1;
  }

  /* The headers' row, down by the band's rule into the first lane's row. */
  .column-grid.with-lanes > .lane-corner-head {
    grid-row: 2;
    margin-block-end: -1px;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
  }

  /* Pinned with the band, each where its row stays (Columns' band). */
  .column-grid.with-lanes[data-pinned] > .lane-corner-week {
    top: 0;
  }

  .column-grid.with-lanes[data-pinned] > .lane-corner-head {
    top: var(--calendar-card-pinned-week-row-height, 0px);
  }

  .lane-matrix-scrolls > .lane-day > .date-column,
  .lane-matrix-scrolls > .lane-heads > .lane-corner {
    position: sticky;
    inset-inline-start: 0;
    z-index: 2;
    ${PINNED_GROUND}
  }

  .lane-matrix-scrolls > .week-row-table .week-number-cell,
  .lane-matrix-scrolls > .month-separator-labeled > .month-separator-label {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
  }

  /* A title keeps room at its inline edges for marks that lean past it (see Marks above and below
     the line), which past the last lane the scrolling events area turned into scroll range of its
     own, and a fade left over the last lane until that room too had scrolled by. Cut where the
     lanes end, as the area's overflow-x: hidden cuts it in every layout that does not scroll.
     Behind the same gate as the boxes below that cut one axis, so a browser it leaves out draws as
     it always did, and with no hidden overflow outside it: that would make the matrix a scroll
     container, and the dates and the notice would stick to it rather than to the area. Without the
     gate the 2px still scroll, as they always did.

     Cut in both axes, though only the inline one has anything to cut: nothing reaches past the
     matrix's top or bottom, and the area clips there itself. Safari on iOS draws a sticky box a few
     pixels off, a different amount each frame, while the area scrolls and a box between them clips
     one axis alone, so a clip on the inline axis alone shook the row naming the lanes until the
     scroll stopped (backlog item 730). Under a clip in both axes it holds the row still. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .lane-matrix-scrolls {
      overflow: clip;
    }
  }

  ha-card.lanes-scroll .content-container[data-lanes-before] .lane-matrix-scrolls {
    --calendar-card-lane-notice-fade: var(--calendar-card-lane-fade, 32px);
  }

  /* The row naming the lanes stays at the top of a scrolling events area (head-pin.ts). */
  .lane-matrix > .lane-heads[data-pinned] {
    position: sticky;
    top: 0;
    z-index: 3;
    ${PINNED_GROUND}
    ${PINNED_REACH}
  }

  /* What takes focus, or what a search rings, comes into view below the names. The card writes their
     height while they are pinned and none otherwise, so the rule doesn't ask: a :has() on the matrix
     had a browser style every event anew whenever a day came or went. */
  .lane-matrix .lane-cell * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  /* ----- Column view: a row per lane -----

     A track at the start names each lane's row, its width written inline. Each day column spans
     the day header's row and every lane's as a subgrid, so a lane's cells line up across the
     days, and a rule over each lane's row sets the lanes apart. */
  .column-grid.with-lanes > .day-column {
    display: grid;
    grid-template-rows: subgrid;
    align-content: start;
  }

  .column-grid.with-lanes .column-lanes {
    display: contents;
  }

  /* The header and the rule under it share the day's first row, the header's (backlog item 514).
     Every lane's cell is placed in its own row, so an item left to auto-placement found no row
     free past the header's and the subgrid put it in the last: the rule was drawn in the last
     lane's row. The rule keeps the box it has in a single stack of events: as tall as nothing,
     standing at the row's end and centered in the gap the header's padding leaves there. */
  .column-grid.with-lanes > .day-column .column-day-header,
  .column-grid.with-lanes > .day-column > .column-header-separator {
    grid-area: 1 / 1;
  }

  .column-grid.with-lanes > .day-column > .column-header-separator {
    align-self: end;
  }

  .column-grid.with-lanes > .lane-header,
  .column-grid.with-lanes .column-lanes > .lane-cell {
    padding-block: var(--calendar-card-lane-row-pad-top) var(--calendar-card-lane-row-pad-bottom);
  }

  /* A picture's edge and a lane's first event start level: the top of a tinted event, or of an
     untinted one's accent bar, which stands 2px in (.event-first > .event-accent-bar). Only a
     tint writes the bar's inset. Its start takes what the rail's gutter adds at its end, so a
     picture and a name stand in the middle between the band's edge and the rail, as List's dates
     do. */
  .column-grid.with-lanes > .lane-header {
    grid-column: 1;
    justify-content: flex-start;
    padding-top: calc(
      var(--calendar-card-lane-row-pad-top) +
        2px - min(var(--calendar-card-event-accent-bar-inset, 0px), 2px)
    );
    padding-inline-start: calc((var(--calendar-card-column-gap) - 1px) / 2);
  }

  /* The track is 72px, too narrow for many a name on one line, so a name takes two before it is
     cut short, broken between words where it can be: "Trash pickup" whole rather than
     "Trash pic…". */
  .column-grid.with-lanes > .lane-header .lane-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    /* Room inside the clamp for marks above the first line, as a clamped title keeps; see "Marks
       above and below the line". */
    padding-top: 0.375em;
    margin-top: -0.375em;
    white-space: normal;
    text-align: center;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .column-grid.with-lanes .column-lanes > .lane-cell {
    min-width: 0;
  }

  /* Where the track would leave no room for two days (names-over), each lane's picture and name
     stand on one line over its cells, from the first day's start to the last one's end. While the
     days scroll sideways the picture goes with them and the name stays, clear of the fade at the
     area's start (edge-fade.ts › FADE). The first day, beside no rail, starts where the toolbar
     does. */
  .column-grid.names-over > .lane-header {
    grid-column: 1 / -1;
    container-type: normal;
    flex-direction: row;
    justify-content: flex-start;
    gap: 8px;
    overflow: visible;
    padding-block: var(--calendar-card-lane-row-pad-bottom) 0;
    padding-inline-start: var(--calendar-card-lane-start-room, 0px);
  }

  .column-grid.names-over > .lane-header > .lane-label {
    font-size: 0.8em;
  }

  .column-grid.names-over > .lane-header .lane-name {
    -webkit-line-clamp: 1;
    max-width: calc(100vw - 100px);
    text-align: start;
  }

  .column-grid.names-over > .lane-header > :is(.lane-name, .lane-says) {
    position: sticky;
    inset-inline-start: 32px;
  }

  /* The note goes under the name where the two have no room beside each other, and wraps in turn
     where it has none for itself. */
  .column-grid.names-over > .lane-header > .lane-says {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    min-width: 0;
  }

  .column-grid.names-over .lane-says > .lane-name {
    min-width: 0;
  }

  .column-grid.names-over .lane-failed {
    flex-flow: row wrap;
    gap: 0;
    min-width: 0;
  }

  .column-grid.names-over .lane-failed-dot {
    display: inline;
  }

  .column-grid.names-over .column-lanes > .lane-cell {
    padding-block-start: 6px;
  }

  /* A day's "No events" notice runs down every lane's row, over the empty cells, and lets a
     press through to the lane under it. */
  .column-grid.with-lanes .column-lanes > .lane-across {
    grid-row: 2 / -1;
    grid-column: 1;
    pointer-events: none;
  }

  /* In the first lane's row alone, which grows to hold it: further down stand the other names. */
  .column-grid.names-over .column-lanes > .lane-across {
    grid-row: 3;
  }

  /* The to-dos of a list without a lane, in a row over the first lane's. */
  .column-grid.with-lanes .column-lanes > .lane-shared {
    grid-row: 2;
    pointer-events: auto;
  }

  /* While the days scroll sideways a name ends where the events area does, before its fade, not
     where the days do: a sticky name as long as those would leave with its beginning. */
  ha-card.days-scroll .content-container:has(.names-over) {
    container-type: inline-size;
  }

  ha-card.days-scroll .column-grid.names-over > .lane-header > .lane-name,
  ha-card.days-scroll .column-grid.names-over > .lane-header > .lane-says {
    max-width: calc(100cqi - 64px);
  }

  /* ----- The ledger: band, lines and rail -----

     One language for both layouts, the matrix turned. The row across the top, the lanes' names in
     List and the days' dates in Columns, is closed by the card's header rule (the 18% one Grid and
     Month draw under their headers). List's names sit on a band of the card's own ground; Columns'
     dates stand on the card itself, as they do without lanes. A light line runs
     between two lanes, unbroken from the band to the last day (lane_separator_*, the card's rule
     between parts of one whole, as Month's cells and Grid's hour lines). A rail in the header
     rule's color stands between the row headers, List's dates and Columns' names, and the first
     lane or day. Days are ruled as they always were, by the day, week and month rules a card sets,
     or where it sets no day rule by a quiet one in the header rule's color (LANE_DAY_RULE).

     No line crosses the band: List's lines start under it, and Columns' day lines run down the
     lanes under it. Each line is an element of its own laid over the grid (renderLaneRules), so it
     runs the whole way through rather than a piece per day, and a day's rule, drawn later, crosses
     it. The lines sit in the middle of the gaps, so an event, its accent bar and a to-do's ring
     keep the same room from the line on either side of them.

     Beside the docked to-do sidebar, the band's corners are the sidebar blocks' (--todo-dock-radius,
     written on the dock; 10px elsewhere, the blocks' own at their default density). */
  .lane-matrix,
  .column-grid.with-lanes {
    --calendar-card-lane-paper: var(--calendar-card-background-color, var(--card-background-color));
    --calendar-card-lane-band: color-mix(
      in srgb,
      var(--primary-text-color) 3%,
      var(--calendar-card-lane-paper)
    );
    --calendar-card-lane-head-rule: color-mix(
      in srgb,
      var(--primary-text-color) 18%,
      var(--calendar-card-lane-paper)
    );
    --calendar-card-lane-band-radius: var(--todo-dock-radius, 10px);
    --calendar-card-lane-band-pad-top: 8px;
    --calendar-card-lane-band-pad-bottom: 8px;
    --calendar-card-lane-row-pad-top: 9px;
    --calendar-card-lane-row-pad-bottom: 8px;
    isolation: isolate;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .lane-matrix,
    .column-grid.with-lanes {
      --calendar-card-lane-band: transparent;
      --calendar-card-lane-head-rule: var(--divider-color);
    }
  }

  .lane-matrix {
    position: relative;
  }

  /* List's band: the row naming the lanes, from where the days' rules start to the card's end. */
  .lane-matrix > .lane-heads::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset-block: 0 1px;
    inset-inline: 8px 0;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    border-start-end-radius: var(--calendar-card-lane-band-radius);
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* One stroke over the whole band, including the sideways-sticky corner (z-index: 2).
     A stroke on each surface can overlap or snap to a different pixel under the week number. */
  .lane-matrix > .lane-heads::after {
    content: '';
    position: absolute;
    z-index: 3;
    inset-block-end: 0;
    inset-inline: 8px 0;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
    pointer-events: none;
  }

  /* Each line from the band's foot to the last day, in the middle of the gap before its lane. It
     starts a pixel up, under the band's rule, which is drawn over it, as Columns' rule takes the
     first pixel of the row under it: two edges that only met could round apart at a scale that
     is not whole, such as Safari's pinch zoom, and leave a pixel of paper between the rule and
     the lines. */
  .lane-matrix > :is(.lane-rule, .lane-rail) {
    position: absolute;
    grid-row: 2 / auto;
    inset-block: -1px 0;
    pointer-events: none;
  }

  .lane-matrix > .lane-rule {
    inset-inline-start: calc(
      -0.5 * (var(--calendar-card-lane-gap) + var(--calendar-card-lane-separator-width))
    );
    inline-size: var(--calendar-card-lane-separator-width);
    background-color: var(--calendar-card-lane-separator-color);
  }

  .lane-matrix > .lane-rail {
    inset-inline-start: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: 1px;
    background-color: var(--calendar-card-lane-head-rule);
  }

  /* The days' rules are drawn over the lines between lanes, as they cross them, and over the
     dates' ground while the lanes scroll, so they still run the card's whole width. */
  .lane-matrix > :is(.separator, .week-separator, .month-separator, .week-row-table) {
    position: relative;
    z-index: 2;
  }

  /* What such a rule says is wider than the dates, so it covers the lines it would stand across, and
     after a week's number it starts where the first lane's events do. */
  .lane-matrix .month-separator-label {
    padding-inline-end: 4px;
    margin-inline-end: -4px;
    background-color: var(--calendar-card-lane-paper);
  }

  .lane-matrix > .week-row-table .month-separator-labeled {
    padding-inline-start: 12px;
  }

  /* A lane's events keep 8px from the line on either side, half the gap and this, as Columns'
     keep from the lines above and below their row (--calendar-card-lane-row-pad-*, less the
     line itself). The start keeps more where a to-do's ring reaches past an accent bar
     (--calendar-card-lane-start-room, which the to-do file sets). */
  .lane-matrix > .lane-day > .lane-cell {
    padding-inline: calc(
        8px + var(--calendar-card-lane-start-room, 0px) - (var(--calendar-card-lane-gap) - 1px) / 2
      )
      calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2);
  }

  /* The last lane has no line after it: its events end where the band and the toolbar do. Its
     header moves its middle as far as that moves the events'. */
  .lane-matrix > .lane-day > .lane-cell:not(:has(~ .lane-cell)) {
    padding-inline-end: 0;
  }

  .lane-matrix > .lane-heads > .lane-header:last-child {
    padding-inline-start: calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2);
  }

  /* The first day keeps the room under the band's rule that every later day keeps under its own
     (day_spacing), so the page has one rhythm from the band down. On the date and on each lane's
     part rather than on the row, so the dates' ground covers it where the lanes scroll. By name: a
     universal selector after a sibling has everything below styled anew. */
  .lane-matrix > .lane-heads + .lane-day > :where(.date-column, .lane-cell),
  .lane-matrix > .lane-heads + .lane-week-number + .lane-day > :where(.date-column, .lane-cell) {
    padding-top: var(--calendar-card-day-spacing);
  }

  /* While the lanes scroll under the dates, the dates' ground covers what passes under it,
     the lines included, down to the next date, and the rail stays with the dates. The corner
     over them carries the band's rounded start. Each date's ground
     reaches past the rows to the next date (its tail): under the date, and in the strip beside it
     that carries the rail. What stands between two dates, a rule, a week's row or a month's
     name, is drawn over that ground, as the next date is over the little the tail overshoots. */
  .lane-matrix-scrolls > .lane-rail {
    display: none;
  }

  .lane-matrix-scrolls > .lane-day > .date-column::before {
    content: '';
    position: absolute;
    inset-block: 100% calc(-1 * var(--calendar-card-lane-date-tail, 0px));
    inset-inline: 0;
    ${PINNED_GROUND}
    pointer-events: none;
  }

  .lane-matrix-scrolls > .lane-day > .date-column::after {
    content: '';
    position: absolute;
    inset-block: 0 calc(-1 * var(--calendar-card-lane-date-tail, 0px));
    inset-inline-end: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
    box-sizing: border-box;
    border-inline-end: 1px solid var(--calendar-card-lane-head-rule);
    ${PINNED_GROUND}
    pointer-events: none;
  }

  /* The first day's rail starts a pixel up, under the band's rule, as the lines do (above). The
     row naming the lanes stands over the dates for that, as it does while pinned, so the rule is
     drawn over that pixel. */
  .lane-matrix-scrolls > .lane-heads {
    z-index: 3;
  }

  .lane-matrix-scrolls > .lane-heads + .lane-day > .date-column::after,
  .lane-matrix-scrolls > .lane-heads + .lane-week-number + .lane-day > .date-column::after {
    inset-block-start: -1px;
  }

  /* The tail by what follows the day: its own day_spacing below it, then a day's rule and the
     day_spacing under it, a week's or a month's rule with the spacing either side (one and one and
     a half times day_spacing, SEPARATOR_SPACING), or a week's row. Half an em, or a name's line,
     over what a rule's width and a row's height can be, which the next date covers. */
  .lane-matrix-scrolls > .lane-day {
    --calendar-card-lane-date-tail: var(--calendar-card-day-spacing);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .separator) {
    --calendar-card-lane-date-tail: calc(2 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-separator) {
    --calendar-card-lane-date-tail: calc(3 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .month-separator) {
    --calendar-card-lane-date-tail: calc(4 * var(--calendar-card-day-spacing) + 0.5em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .month-separator-labeled) {
    --calendar-card-lane-date-tail: calc(4 * var(--calendar-card-day-spacing) + 2em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-row-table) {
    --calendar-card-lane-date-tail: calc(var(--calendar-card-day-spacing) + 2em);
  }

  .lane-matrix-scrolls > .lane-day:has(+ .week-row-table .month-separator-labeled) {
    --calendar-card-lane-date-tail: calc(var(--calendar-card-day-spacing) + 3.5em);
  }

  .lane-matrix-scrolls > .lane-heads > .lane-corner {
    margin-block: calc(-1 * var(--calendar-card-lane-band-pad-top))
      calc(-1 * var(--calendar-card-lane-band-pad-bottom));
  }

  .lane-matrix-scrolls > .lane-heads > .lane-corner::before {
    content: '';
    position: absolute;
    inset-block: 0 1px;
    inset-inline: 8px 0;
    border-start-start-radius: var(--calendar-card-lane-band-radius);
    background-color: var(--calendar-card-lane-band);
    pointer-events: none;
  }

  /* And the strip beside it, up to where the rail runs below, so a header passing under the
     dates is cut where an event is. */
  .lane-matrix-scrolls > .lane-heads > .lane-corner::after {
    content: '';
    position: absolute;
    inset-block: 0 1px;
    inset-inline-end: calc(-0.5 * (var(--calendar-card-lane-gap) + 1px));
    inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
    box-sizing: border-box;
    ${PINNED_GROUND}
    background-image: linear-gradient(
      var(--calendar-card-lane-band),
      var(--calendar-card-lane-band)
    );
    pointer-events: none;
  }

  /* ----- Lanes whose days scroll on (days-run.ts) -----

     What scrolls on is the matrix itself, and each day in it a part that takes its tracks, with the
     rule over it. The row naming the lanes stays at the top, and a day rests as far under it as the
     first one of a page does, where nothing but the room under a rule is above it. */
  .days-run.lane-matrix > :not(.lane-heads, .lane-rail, .lane-rule) {
    grid-column: 1 / -1;
  }

  .days-run.lane-matrix > .lane-heads {
    margin-block-end: var(--calendar-card-day-spacing);
  }

  .days-run.lane-matrix > :is(.lane-rail, .lane-rule) {
    inset-block-start: calc(-1px - var(--calendar-card-day-spacing));
  }

  /* While a turn has only the days that go and come seen, these stand as they did. */
  .days-run.lane-matrix > :is(.lane-heads, .lane-rail, .lane-rule) {
    visibility: visible;
  }

  .days-run.lane-matrix > .days-run-room > div {
    top: var(--calendar-card-pinned-head-height, 0px);
  }

  .days-part.lane-matrix {
    grid-template-columns: subgrid;
    min-width: 0;
    overflow: visible;
  }

  /* As long as the most that stands between two dates, as the next day is drawn over it. */
  .days-part.lane-matrix-scrolls > .lane-day {
    --calendar-card-lane-date-tail: calc(4 * var(--calendar-card-day-spacing) + 3.5em);
  }

  /* Columns' band: the week numbers' row and the day headers', across the lane track and every
     day, under everything else in the grid. It has no color of its own, so the dates read as they do
     without lanes; it carries the rule under them, and their ground while they are pinned. It
     reaches down by its rule into the first lane's row, whose first pixel it takes as every other
     lane's rule takes its row's, so the first lane keeps the room under it the others do. The
     headers end the same room above that rule as List's names do (a header's padding, and the pixel
     the rule leaves). */
  .column-grid.with-lanes > .day-column .column-day-header {
    padding-bottom: calc(var(--calendar-card-lane-band-pad-bottom) + 1px);
  }

  .column-grid.with-lanes > .lane-band {
    grid-area: 1 / 1 / 3 / -1;
    align-self: stretch;
    margin-block-end: -1px;
    z-index: -1;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
    pointer-events: none;
  }

  /* While the day headers are pinned, the whole band stays at the top with them, as List's row
     naming the lanes does: the corner over the names, the week numbers and the dates. The band
     itself sticks, on the ground the pinned rows take (Pinned rows), so nothing scrolled under it
     shows through. The week numbers stick at its top, and the day headers under them, by the week
     row's height, which the card measures and writes on the area
     (--calendar-card-pinned-week-row-height). The headers' own ground is cleared: the band under
     them is theirs.

     One rung each, from the bottom: what scrolls (the lane names and the lines between lanes at
     2 at most), the band, the week numbers and the headers, a day's overdue entry over its header
     (the to-do stylesheet), and the corners. */
  .column-grid.with-lanes[data-pinned] > .lane-band {
    position: sticky;
    top: 0;
    z-index: 3;
  }

  .column-grid.with-lanes[data-pinned] > .column-week-number {
    position: sticky;
    top: 0;
    z-index: 4;
  }

  .column-grid.with-lanes[data-pinned] > .day-column .column-day-header {
    top: var(--calendar-card-pinned-week-row-height, 0px);
    z-index: 4;
  }

  .column-grid.with-lanes[data-pinned] > .day-column .column-day-header::before {
    background: none;
    box-shadow: none;
  }

  /* A day header's rule (day_header_separator_width) stays at the header's foot, over the band,
     where it stands at rest: the band's foot less the pixel of the band's rule and the room the
     header's rule keeps below it. */
  .column-grid.with-lanes[data-pinned] > .day-column > .column-header-separator {
    position: sticky;
    top: calc(
      var(--calendar-card-pinned-head-height, 0px) - 1px - var(--rule-gap) / 2 - var(--rule-width) /
        2
    );
    z-index: 4;
  }

  .column-grid.with-lanes > :is(.lane-rule, .lane-rail) {
    pointer-events: none;
  }

  /* Each lane's line along the top of its row, across the lane track and every day. */
  .column-grid.with-lanes > .lane-rule {
    align-self: start;
    block-size: var(--calendar-card-lane-separator-width);
    background-color: var(--calendar-card-lane-separator-color);
  }

  /* The rail in the gutter before the first day, down every lane's row, drawn over the lanes'
     lines it crosses so their meeting is not darker than either. */
  .column-grid.with-lanes > .lane-rail {
    position: relative;
    z-index: 1;
    align-self: stretch;
    justify-self: start;
    inline-size: 1px;
    margin-inline-start: calc(-0.5 * (var(--calendar-card-column-gap) + 1px));
    background-color: var(--calendar-card-lane-head-rule);
  }

  /* The lines down the days start under the band's rule rather than on it, whose pixel the first
     lane's row lends the band, so where they meet is no darker than either. */
  .column-grid.with-lanes > :is(.lane-rail, .column-separator) {
    margin-block-start: 1px;
  }

  /* A day's header, its week's number and its lanes keep from the line on either side of the day
     the room an event keeps from a lane's line, 8px, and at the start what a to-do's ring reaches
     past an accent bar, so the date stays over the bars (--calendar-card-lane-start-room, as in
     List); the last day, beside no line, ends where the band and the toolbar do. */
  .column-grid.with-lanes > .day-column .column-day-header,
  .column-grid.with-lanes > .day-column > .column-lanes > :is(.lane-cell, .lane-across) {
    padding-inline: calc(
        max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2)) +
          var(--calendar-card-lane-start-room, 0px)
      )
      max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2));
  }

  .column-grid.with-lanes:not(.goes-on) > .day-column:not(:has(~ .day-column)) .column-day-header,
  .column-grid.with-lanes:not(.goes-on)
    > .day-column:not(:has(~ .day-column))
    > .column-lanes
    > :is(.lane-cell, .lane-across) {
    padding-inline-end: 0;
  }

  .column-grid.names-over:not(.goes-on) > .day-column:not(.day-column ~ *) .column-day-header,
  .column-grid.names-over:not(.goes-on)
    > .day-column:not(.day-column ~ *)
    > .column-lanes
    > :is(.lane-cell, .lane-across) {
    padding-inline-start: var(--calendar-card-lane-start-room, 0px);
  }

  .column-grid.with-lanes > .column-week-number {
    margin-inline-start: calc(
      max(0px, calc(8px - (var(--calendar-card-column-gap) - 1px) / 2)) +
        var(--calendar-card-lane-start-room, 0px)
    );
  }

  .column-grid.names-over:not(.goes-on) > .column-week-number:not(.column-week-number ~ *) {
    margin-inline-start: var(--calendar-card-lane-start-room, 0px);
  }
`;
