/**
 * Column view's own rules. With lanes, `styles/lanes.ts` adds to them.
 * Each piece's place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the
 * cascade.
 */

import { type CSSResult, css } from 'lit';

/** How far an untinted event's washes reach in Columns (AN UNTINTED EVENT'S WASHES in `styles.ts`). */
export const columnReachStyles: CSSResult = css`
  /* Without lanes, a day after a drawn rule carries the room its washes have before it, 4px short
     of the rule, which stands in the middle of the gutter (column.ts); its washes reach no
     further, to nothing where the gutter leaves no room. A day with none before it keeps the whole
     reach. */
  :where(.column-grid:not(.with-lanes) > .day-column) {
    --calendar-card-wash-reach: clamp(0px, var(--todo-day-rule-room), 8px);
  }

  :where(.column-grid.with-lanes) {
    --calendar-card-wash-reach: clamp(
      0px,
      var(--todo-day-rule-room, max((var(--calendar-card-column-gap) - 1px) / 2, 8px) - 4px),
      8px
    );
  }
`;

/** An untinted event's washes in Columns. */
export const columnWashStyles: CSSResult = css`
  /* A Columns event is its own hit area and washes itself, by an inset shadow: here that stays
     clear, and the wash is a layer of the event's, which takes no press and reaches out by
     logical insets, in the event's own washes. The event isolates, so the layer stands under its
     bar and text and over the day. The layer is the event's own ::before, outside its content,
     which a past event dims (past_event_opacity); where the day line draws its segments there
     (todos.js), it is its content's. */
  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive {
    isolation: isolate;
  }

  .calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive::before,
  .calendar-card-pro.day-line:not(.events-tinted)
    .column-events
    > .event-interactive
    > .event-content::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset-block: 0;
    inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0;
    pointer-events: none;
    transition-property: background-color, box-shadow;
    transition-duration: var(--calendar-card-motion-out, 15ms);
    transition-timing-function: linear;
  }

  @media (hover: hover) {
    .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:hover {
      box-shadow: inset 0 0 0 100vmax transparent;
    }

    .calendar-card-pro:not(.events-tinted):not(.day-line)
      .column-events
      > .event-interactive:hover::before,
    .calendar-card-pro.day-line:not(.events-tinted)
      .column-events
      > .event-interactive:hover
      > .event-content::before {
      background-color: var(--calendar-card-wash-hover);
      transition-duration: var(--calendar-card-motion-in, 15ms);
    }
  }

  .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:active {
    box-shadow: inset 0 0 0 100vmax transparent;
  }

  .calendar-card-pro:not(.events-tinted):not(.day-line)
    .column-events
    > .event-interactive:active::before,
  .calendar-card-pro.day-line:not(.events-tinted)
    .column-events
    > .event-interactive:active
    > .event-content::before {
    background-color: var(--calendar-card-wash-pressed);
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }
`;

/** The room the first day's washes take at the body's start. */
export const columnEdgeStyles: CSSResult = css`
  /* Columns' body clips at the first day's start, where a wash reaching before the day's events
     would be cut short: opened by the reach there, as the card opens its end for a countdown's
     overhang, so nothing inside moves. Not with lanes, whose first track is their names, and whose
     names stick to the body's start while the days scroll; a card whose days hold to-dos, or that
     draws the day line, opens it by its rings' reach (todos.js). */
  .calendar-card-pro.column-view:not(.events-tinted):not(.todo-days):not(.day-line)
    .content-container:has(.column-grid:not(.with-lanes)) {
    margin-inline-start: -8px;
    padding-inline-start: 8px;
  }
`;

/** The columns, their headers and separators, and what an event draws differently in one. */
export const columnStyles: CSSResult = css`
  /* Column view supplies the full 16px horizontal inset itself, matching the
   * list view's combined card and date-column inset while keeping the title
   * aligned with the first column. */
  .calendar-card-pro.column-view {
    padding-inline: 16px;
  }

  /* The body's clip, out at the card's inline end. A countdown's dot follows its time word
     whole, so where "12:30 ·" no longer fits its column (one-day cards under 102px) the pair
     stands past the column, and the body's overflow-x cut the dot off. Taking the end inset as
     the body's own padding lets that overhang draw in the inset, up to 16px; nothing inside
     the body moves. Only the end, the side a dot overhangs on: at the start edge the today
     tile meets the clip, and moving it redrew the tile's edge in Chromium. */
  .calendar-card-pro.column-view .content-container {
    margin-inline-end: -16px;
    padding-inline-end: 16px;
  }

  /* The title's 8px margin exists to add to the list view's 8px card padding.
     Column view already supplies the full 16px, so the margin would push the
     title 8px past the first column's edge. The toolbar's rows line up with that
     margin, so theirs goes too. */
  .calendar-card-pro.column-view .card-header {
    margin-inline-start: 0;
  }

  .calendar-card-pro.column-view .card-toolbar {
    padding-inline-start: 0;
  }

  /* ===== COLUMN VIEW STYLES ===== */

  /* Column-view refinements stay last so equal-specificity shared-class rules
   * override the list-view definitions they refine. */

  .column-grid {
    display: grid;
    /* grid-template-columns and column-gap are set inline: the track count is the
       number of days being rendered, and the gap is the day_spacing option.
       The two rows are declared here because they are structural, not configurable:
       row 1 is the week-number band, row 2 is the day columns. Declaring them
       explicitly is also what makes the week and month rules' "1 / -1" span
       resolve -- with implicit rows only, -1 would name the first line.
       With week numbers off the band row holds nothing and collapses to zero. */
    grid-template-rows: auto auto;
    align-items: start;
    width: 100%;
  }

  /* Two rows of days, one line between them across the card: with more room and more weight than the
     line between two lanes, so the second row never reads as one more lane. */
  .day-rows > .column-grid + .column-grid {
    margin-top: 16px;
    padding-top: 14px;
    border-top: var(
      --calendar-card-day-rows-rule,
      2px solid var(--divider-color, rgba(128, 128, 128, 0.3))
    );
  }

  /* Columns are flex stacks; the grid keeps them top-aligned so quiet days do
   * not stretch their accent bars through empty space. */
  .day-column {
    display: flex;
    flex-direction: column;
    min-width: 0; /* Allow the track to shrink below its content's intrinsic width. */
  }

  /* The header owns the configurable gap above the first event, independent of
   * whether a separator is rendered. position relative remains available for
   * header-local positioning. */
  .column-day-header {
    position: relative;
    padding-bottom: var(--calendar-card-column-header-gap, 8px);
  }

  /* Column headers use two rows: weekday above day, month, and weather. This
   * gives the weather badge usable width in narrow tracks while preserving the
   * list view markup. Grid areas place the flat children without wrappers, and
   * baseline alignment keeps the day and month visually level. */
  .column-date-content {
    display: grid;
    grid-template-columns: auto auto 1fr;
    grid-template-areas:
      'weekday weekday .'
      'day month weather';
    align-items: baseline;
    column-gap: 6px;
    row-gap: 2px;
    position: relative;
    z-index: 2; /* Above the today indicator, matching the list view. */
    min-width: 0;
    /* At least as tall as the largest weekday a day is drawn with; see the struts below. */
    grid-template-rows: minmax(var(--calendar-card-date-weekday-row, auto), auto) auto;
  }

  /* Struts: while today_date_scale or past_date_scale draws one day's date at a size of its
     own, every header has to lay out as tall as the tallest, or that day's first event starts
     lower than the others and, in grid view, the shared header row grows unevenly. Two
     invisible pseudo-elements in each header's number row carry the largest sizes: one is a
     line of text as tall as the larger of the scaled number and month, which also sets the
     row's baseline; the other, with the tile on, is a copy of the tile at the scaled size.
     The weekday row is held at the scaled weekday's height, and a weekday drawn smaller sits
     at its bottom, beside the number below it.

     A minimum height on the header was tried first and missed: a month larger than the
     number, or a weather badge, made today's header taller anyway, because the height a
     header needs depends on everything in its baseline row, not on two font sizes. Text
     struts in that row are measured by the same rules as the text itself.

     Pseudo-elements rather than elements: they add no node, so the grid's structure
     observers never see them. With no scale set, --calendar-card-date-strut is unset, the
     content is none, nothing is generated and the header draws as it always has. */
  .column-date-content::before,
  .column-date-content::after {
    content: var(--calendar-card-date-strut, none);
    grid-area: day;
    justify-self: start;
    width: 0;
    visibility: hidden;
    line-height: 1;
    pointer-events: none;
  }

  .column-date-content::before {
    font-size: var(--calendar-card-date-text-strut-size);
  }

  .column-date-content::after {
    content: none;
  }

  /* The tile's copy, sized and centered as the tile is (.day.today-tile), with the other
     days' boxes below reserving their height in the same way. */
  .column-date-content.with-today-tile::before {
    display: flex;
    align-items: center;
    min-height: calc(1.2 * var(--calendar-card-text-em, 1em));
  }

  .column-date-content.with-today-tile::after {
    content: var(--calendar-card-date-strut, none);
    font-size: var(--calendar-card-date-day-strut-size);
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
    margin: 0;
  }

  @supports (text-box: trim-both cap alphabetic) {
    .column-date-content.with-today-tile::after {
      display: block;
      align-content: center;
      text-box: trim-both cap alphabetic;
    }
  }

  .column-date-content .weekday {
    grid-area: weekday;
    /* end only while a scale is set (dateStrutProperties); otherwise the header's baseline
       alignment, which keeps the weekday where it has always been beside a tall icon. */
    align-self: var(--calendar-card-date-weekday-align, auto);
  }

  .column-date-content .day {
    grid-area: day;
  }

  /* With the tile configured, every other day's number sits in a box as tall as the tile,
     centered in it as the tile centers its own, so the numbers stay level across the
     columns and every column's first event starts on the same line. Without it, today's
     header alone grew by the tile and pushed its column (and in grid, the shared header row)
     down. The tile itself is left out, so it keeps its own layout, which centers the digits
     (above).

     Here the tile also drops the margins it has in the list. Their air sat between the
     weekday and the tile on top of the row gap, and the box every other day reserves had to
     match it, which left those numbers about 14px below their weekdays at the default size.
     Flush, the tile is about 4px under the weekday and the other numbers about 10px, a
     middle ground the maintainer chose over letting the tile overflow its row: that brought
     the numbers up to where they sit without a tile, but left the tile nearly
     touching the weekday. Flush also means flush left, as a column's date is. */
  .column-date-content.with-today-tile .day:not(.today-tile) {
    display: flex;
    align-items: center;
    min-height: calc(1.2 * var(--calendar-card-text-em, 1em));
  }

  .column-date-content .day.today-tile {
    margin: 0;
  }

  .column-date-content .month {
    grid-area: month;
  }

  /* Inline today indicator shares the weekday grid cell rather than adding a
   * leading track that would offset the day number. The container class reserves
   * exactly the indicator size plus the 4px gap. */
  .column-date-content .today-indicator-container.inline {
    grid-area: weekday;
    justify-self: start;
    align-self: center;
    z-index: 3;
  }

  .column-date-content.with-today-indicator .weekday {
    padding-inline-start: calc(var(--calendar-card-today-indicator-size, 6px) + 4px);
  }

  /* The weather badge starts immediately after the month on the second row.
   * Starting it in the flexible third track keeps it attached to its own date
   * instead of drifting toward the next column. It truncates instead of wrapping
   * so header height remains stable. */
  .column-date-content .weather {
    grid-area: weather;
    justify-self: start;
    align-self: baseline;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Column separators sit under the header because the grid gap already
   * separates days horizontally. The rule is drawn inside the header-to-events gap the
   * header's own padding already supplies, centered in it, and takes no room of its own:
   * pulled up by half the gap and half its width, it hands back the rest below, so the
   * three add up to nothing and the events stay where they are with the rule off. The
   * width comes from the element's own style (renderSharedDayHeader), because a border
   * is the one thing here no CSS can measure. Until v6 the rule sat below the gap with
   * a second gap after it, so turning it on moved every event down by the gap and the
   * rule's width. */
  .column-header-separator {
    --rule-gap: var(--calendar-card-column-header-gap, 8px);
    --rule-width: var(--calendar-card-column-header-separator-width, 0px);
    margin-top: calc(var(--rule-gap) / -2 - var(--rule-width) / 2);
    margin-bottom: calc(var(--rule-gap) / 2 - var(--rule-width) / 2);
  }

  /* Under a header that washes, the rule stands over the wash (THE DAY'S WASH), as the lines
     between lanes do; positioned without an offset, it moves nothing. */
  .column-day-header.day-add-button ~ .column-header-separator,
  .column-day-heading ~ .column-header-separator {
    position: relative;
  }

  /* The heading around a date that is a button, for a screen reader alone: the header stays the
     day's own to lay out, so the rules above reach it as a descendant. */
  .column-day-heading {
    display: contents;
  }

  /* Week numbers occupy the grid's own band row. Every column emits the cell and
   * hides non-starts, so the band is one uniform height across the card and the
   * weekday rows cannot stagger. Keeping the cell here rather than inside the day
   * column is what gives a day separator a row boundary to stop at.
   *
   * The gap to the weekday below lives on this cell rather than on the grid's
   * row-gap: a row-gap would still apply when the band row is empty and would
   * push every header down 2px on cards with week numbers off. */
  .column-grid > .column-week-number {
    justify-self: start;
    margin-bottom: 2px;
  }

  /* A week's dates run across its days, after its number where one is drawn. */
  .column-grid > .column-week-dates {
    display: flex;
    margin-bottom: 6px;
    align-items: center;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    color: var(--secondary-text-color);
  }

  .column-week-dates > .week-number {
    flex: none;
  }

  /* The day headers stay at the top of the scrolling events area while the events scroll under
     them, marked on the grid with data-pinned while they take at most two thirds of it (headPin
     in utils/head-pin.ts). A sticky header sticks only within its own day column, which is why a
     pinned grid stretches its columns to the row: top-aligned, a quiet day's header would let go
     where its short column ends. Nothing in a column draws its own height, so the stretch moves
     nothing. The week numbers above scroll away: they sit in a row of their own, which only an
     offset measured from content could keep above the headers.

     z-index 1 lifts a header over the events, which are positioned but take no z-index. Its
     ground (Pinned rows) is drawn by ::before, under everything in it, and a day-add header's
     wash (THE DAY'S WASH) lies over the ground on ::after. Its own background is cleared. */
  .column-grid[data-pinned] > .day-column {
    align-self: stretch;
  }

  .column-grid[data-pinned] > .day-column .column-day-header {
    position: sticky;
    top: 0;
    z-index: 1;
    background-color: transparent;
  }

  .column-grid[data-pinned] > .day-column .column-day-header::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
  }

  /* An event that takes focus, or that a search rings, is brought into view below the pinned
     headers rather than under them; the card writes their height on the area, and none while they
     aren't pinned. */
  .column-grid .column-events * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  .column-events {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  /* event_gap in column view. A gap rather than a margin on each event, so it falls only
     between two events, never above the first or below the last. */
  .column-events.with-event-gap {
    row-gap: var(--calendar-card-event-gap);
  }

  /* Column event rows already include their 12px trailing gutter. Countdown
   * and progress elements add another 12px inside .time, so zero that extra
   * margin only in column view where right alignment makes it visible. */
  .column-events .time-countdown,
  .column-events .progress-bar {
    margin-inline-end: 0;
  }

  /* The countdown in column view. Stays inline with the time, marked off with a
     middot; a row of its own was rejected because every other row leads with an icon and
     a bare text row reads as one that lost its icon. Stays a flex row -- inline flow
     would stack .time-actual and the countdown and drop align-items. Pinned in
     stylesheet.test.ts.

     These rules now serve only the leftover case. Normally the countdown moves *into* the
     time text in this view, through countdownPlacement: 'text' and the .time-text wrapper
     beside .time-actual, and everything about how it wraps, where its separator sits and
     what it aligns against lives in that block -- read it first. The leftover case is
     show_time off with a countdown on, where there is no time text to fold into and the
     countdown is still a trailing <div>: the empty .time-actual collapses to nothing and
     the countdown sits one column-gap in.

     The padding and .time-actual's matching negative margin are a hanging indent, so a
     wrapped countdown lands under the time text rather than under the icon -- the middot
     sits directly below the first digit of 16:00. The icon is nested inside .time-actual
     rather than being a child of .time, so the negative margin goes on that wrapper: its
     margin box collapses to zero width, the icon still paints in the gutter, and every
     wrapped line starts at the padding edge where the time text begins.
     .time-location .event-weather carries the same pair for the same reason.

     box-sizing is not optional here: .time declares width: 100%, so with the inherited
     content-box the padding would be added *outside* that and overflow the column.

     white-space below releases the nowrap the list view sets, and it is the indent's own
     bill being paid: reserving the gutter costs the wrapped countdown 18px of the line it
     lands on, and a nowrap box cannot give that back. The nowrap existed to stop the
     separator being orphaned at the end of a line, and the word joiner in the folded
     separator's own content does that job properly. Scoped to the column, so the list
     view keeps its single line. */
  .column-events .time,
  .lane-matrix .time {
    justify-content: flex-start;
    box-sizing: border-box;
    column-gap: 4px;
    padding-inline-start: calc(var(--calendar-card-icon-size-time, 14px) + 4px);
  }

  .column-events .time-actual,
  .lane-matrix .time-actual {
    margin-inline-start: calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px));
  }

  /* Inside List's day-table cell, WebKit's intrinsic sizing pass under-measures .time-actual by a
     few pixels when it holds a folded countdown, wrapping the countdown onto a second line even in
     a wide lane. Letting a non-empty .time-actual fill the .time row keeps wide lanes on one
     line while :empty collapses to zero when show_time is false (backlog item 841). */
  .lane-matrix .time-actual:not(:empty) {
    flex: 1 1 auto;
  }

  .lane-matrix .time-actual > .now-time {
    min-width: 0;
    flex: 1 1 auto;
  }

  /* anywhere, not break-word: a countdown word breaks only where it cannot fit a line of its
     own, and it stops holding the row at its own width. .time-actual is a flex item at
     min-width: auto, so an unhyphenated "tomorrow" otherwise stood out of an 80px column. The
     time and its dot still hold the row, so the dot never has to be broken off it. */
  .column-events .time-countdown,
  .lane-matrix .time-countdown {
    margin-inline-start: 0;
    text-align: start;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* List lanes use td.event inside .lane-matrix, so when show_time is false the trailing-countdown
     rule (specificity 0,4,1) must be overridden at higher specificity (backlog item 841). */
  .lane-matrix td.event .time-location > .time > .time-countdown {
    flex-shrink: 1;
    margin-inline-end: 0;
    overflow-wrap: anywhere;
    text-align: start;
  }

  /* Generated, not baked into the strings: the countdown is translated into 35 languages
     and every one would then carry the punctuation in list view too. .time's column-gap
     supplies the leading space; this matches it, so the middot is spaced equally on both
     sides. Inside the nowrap box, so the separator travels with the phrase instead of
     being orphaned at the end of the line.

     4px, down from the 8px this and the column-gap above both inherited from .time, and
     now matching the weather row's separator gutter.

     overflow-wrap reaches the folded separator too, whose content and margin above win on
     specificity: the countdown's anywhere stops at it, or a narrow line could break between
     the word joiner and the dot and start with the dot. Firefox hyphenates a run between
     spaces as one word, and only where all of it allows hyphenation, so the countdown's
     first word, behind the zero-width space, also stops the word before the dot hyphenating
     there ("Ganztägig" before "morgen"). */
  .column-events .time-countdown::before,
  .lane-matrix .time > .time-countdown::before {
    content: '·';
    margin-inline-end: 4px;
    overflow-wrap: normal;
  }

  /* A badge row wraps, so a time text with no room beside the pill moves under it. Where that
     text is the countdown alone, as for a single-day all-day event, the countdown also gives up
     its boxes, so the dot and the words become items of the row: the words move under the pill
     while the dot ends the pill's line, "[ALL DAY] ·" / "tomorrow". Squeezed beside the pill it
     broke as "to-mor-row", and moved whole it would have led with the dot. A multi-day event's
     time text starts with its end ("until Saturday, Jun 20"), which the dot follows, so it keeps
     its boxes and moves under the pill whole: given up, its words and the dot became items of
     their own, and the dot could start a line. :first-child tells the two apart, because that
     end is a span of its own ahead of the countdown. The indent moves to the icon, so the
     wrapped line starts under the pill.

     Every badge row caps the pill at its line less its own 5px margin, the only part of it
     outside its border box, so a pill wider than the space beside the clock is cut short there
     rather than wrapping below the clock and leaving it alone on a line. Where the time text is
     the countdown alone, the pill also leaves room for 0.5em of dot and the dot's 4px, or a
     pill clamped to the line would push the dot onto the next line alone.

     time_position: title folds the countdown into the time text in list view as well, so its
     badge rows take the same rules there. Unwrapped, the pill and the countdown's longest word
     set the width the time's box could not go below, side by side: on a 240px list card the
     title kept a few pixels and the pill was cut short anyway. */
  .column-events .time-actual:has(> .allday-badge + .time-text),
  .lane-matrix .time-actual:has(> .allday-badge + .time-text),
  .time-beside-title .time-actual:has(> .allday-badge + .time-text) {
    flex-wrap: wrap;
    margin-inline-start: 0;
  }

  /* A trip's day wraps in every view and brings an indent for List (contentStyles), which .time
     has here already. */
  .column-events .time-actual:has(> ha-icon + .allday-badge-day),
  .lane-matrix .time-actual:has(> ha-icon + .allday-badge-day) {
    margin-inline-start: 0;
  }

  .column-events .time-actual:has(> .allday-badge + .time-text) > ha-icon,
  .lane-matrix .time-actual:has(> .allday-badge + .time-text) > ha-icon {
    margin-inline-start: calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px));
  }

  .column-events .time-actual:has(> .allday-badge + .time-text) > .allday-badge,
  .lane-matrix .time-actual:has(> .allday-badge + .time-text) > .allday-badge,
  .time-beside-title .time-actual:has(> .allday-badge + .time-text) > .allday-badge {
    max-width: calc(100% - 5px);
  }

  .column-events
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge,
  .lane-matrix
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge,
  .time-beside-title
    .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child)
    > .allday-badge {
    max-width: calc(100% - 9px - 0.5em);
  }

  .column-events .time-actual .allday-badge + .time-text > .time-countdown:first-child,
  .lane-matrix .time-actual .allday-badge + .time-text > .time-countdown:first-child,
  .time-beside-title .time-actual .allday-badge + .time-text > .time-countdown:first-child {
    display: contents;
  }

  .column-events .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child),
  .lane-matrix .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child),
  .time-beside-title .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child) {
    display: contents;
  }

  /* Vertical day, week, or month rule in the gap between columns. Variable
   * geometry is set inline per boundary. Stretch makes every rule match the
   * row height instead of the following day's content height; start alignment
   * lets the inline margin pull the fixed-width rule into the gutter. */
  .column-separator {
    align-self: stretch;
    justify-self: start;
    pointer-events: none;
  }
`;
