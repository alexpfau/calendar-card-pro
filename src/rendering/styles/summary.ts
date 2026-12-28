/**
 * Agenda's Summary: a day's snippets beside List's date, on lines `summary-controller.ts` fills. A
 * snippet's parts are a Month line's, whose rules these refine, so this piece comes after Month's.
 * Its place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the cascade.
 */

import { type CSSResult, css } from 'lit';

/** A Summary's days. */
export const summaryStyles: CSSResult = css`
  /* ===== AGENDA'S SUMMARY =====
   *
   * The date is List's own cell with its parts on one line, and the lines sit beside it:
   * date_vertical_alignment aligns both, so a single line stands level with the date and several
   * with their middle, their top or their bottom. */
  .summary-day {
    table-layout: auto;
  }

  .summary-day .date-column {
    --date-pad-end: 9px;
    width: 1px;
    min-width: 0;
    max-width: none;
    white-space: nowrap;
  }

  /* The weekday, with the month under it where the day names one, then the number. Each column is as
     wide on every day: as the language's longest weekday or the longest month named, and as today's
     tile. */
  .summary-date {
    position: relative;
    display: grid;
    grid-template-columns: auto minmax(
        calc(var(--calendar-card-date-column-width) / 1.75 * 1.45),
        auto
      );
    align-items: center;
    gap: 1px 4px;
    width: max-content;
  }

  /* At the top the day's number and the first line stand on one middle, whatever the size of either: an
     empty box in the middle of each is what its cell's baseline is taken from, and the row brings the two
     level. A number taller than the line moves the line down. */
  .dates-on-top .summary-day td {
    vertical-align: baseline;
  }

  .dates-on-top .summary-day td.date-column {
    padding-top: 0;
  }

  .dates-on-top .summary-day .day-heading {
    display: grid;
    align-items: center;
  }

  .dates-on-top .summary-day .day-heading::before,
  .dates-on-top .summary-line::before {
    content: '';
    order: -1;
    width: 0;
    height: 0;
  }

  .dates-on-top .summary-day .day-heading::before,
  .dates-on-top .summary-day .day-heading > * {
    grid-area: 1 / 1;
  }

  .dates-on-top .summary-line::before {
    margin-inline-end: -12px;
  }

  .summary-date::before,
  .summary-date::after {
    grid-area: 1 / 1;
    height: 0;
    overflow: hidden;
    visibility: hidden;
    white-space: pre;
  }

  .summary-date::before {
    content: attr(data-weekdays);
    font-size: var(--calendar-card-font-size-weekday);
  }

  .summary-date::after {
    content: attr(data-months);
    font-size: var(--calendar-card-font-size-month);
    text-transform: uppercase;
  }

  .summary-date > .weekday {
    grid-area: 1 / 1 / 3;
    text-align: start;
  }

  .summary-date > :is(.day, .list-date-line) {
    grid-area: 1 / 2 / 3;
    text-align: center;
  }

  .summary-date > .day.today-tile {
    margin-block: 0;
  }

  .summary-date.names-month > .weekday {
    grid-row-end: 2;
  }

  .summary-date.names-month > .month {
    grid-area: 2 / 1;
    text-align: start;
  }

  /* Said with the date, and drawn on a month's first day alone. */
  .summary-date:not(.names-month) > .month {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Before the number, where List has it: in a gap as wide on every day. */
  .summary-date.keeps-indicator {
    column-gap: calc(var(--calendar-card-today-indicator-size) + 4px);
  }

  .summary-date > .today-indicator-container {
    grid-area: 1 / 2 / 3;
    position: absolute;
    inset-inline-end: 100%;
  }

  .summary-cell {
    width: 100%;
    padding: var(--calendar-card-event-spacing) 0;
    vertical-align: var(--calendar-card-date-column-vertical-alignment);
  }

  /* A flex line per line of the plan: the snippet that ends one has the rest of it as its margin
     (summary-controller.ts), so which snippets share a line is the plan's to say. */
  .summary-line {
    /* As wide as what the date leaves, whatever stands on it. */
    width: 0;
    min-width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: max(2px, var(--calendar-card-event-gap, 0px)) 12px;
    line-height: 1.2;
  }

  /* 26px is the least height of a line and of what a finger can press on it. A timed event is a
     stripe and its text, about as tall as each other. Every text sizes itself, so an option written
     in em is a share of the card's text, as in every layout. */
  .summary-line > .summary-snippet {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    box-sizing: border-box;
    max-width: 100%;
    min-height: 26px;
    padding-block: 3px;
    padding-inline: calc(var(--calendar-card-line-width-vertical) + 6px) 3px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .summary-line > .summary-snippet > .event-accent-bar {
    inset-block: calc(50% - 0.65em);
    font-size: var(--calendar-card-font-size-event);
    border-radius: 999px;
  }

  /* While it is measured, as wide as what it says (summary-controller.ts). */
  .summary-line[data-measured] > .summary-snippet {
    max-width: none;
  }

  /* The one part a line cuts. Its width is the text's alone, so what the controller caps it to is
     what it measured. */
  .summary-snippet > .month-line-title {
    flex: none;
    box-sizing: content-box;
  }

  /* A label written in words has room for a short one, and gives way before a title's last letters
     do. Faces and icons stay whole. */
  .summary-snippet > .month-line-label {
    flex: 0 1 auto;
    min-width: 0;
  }

  .summary-snippet .calendar-label:not(.label-emoji) {
    min-width: 0;
    max-width: 6em;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .summary-snippet > .month-line-time {
    margin-inline: 0 5px;
  }

  .summary-snippet.event-now > .month-line-time {
    color: var(--calendar-card-now-ink);
  }

  /* Which day of a trip it is, after the title, as quiet as a time. */
  .summary-day-of {
    flex: none;
    margin-inline-start: 5px;
    font-size: var(--calendar-card-font-size-time);
    color: var(--calendar-card-color-time);
    font-variant-numeric: tabular-nums;
  }

  /* What the lines have no room for, over any rule that lays out a snippet or "+N". */
  .summary-line > [hidden][hidden] {
    display: none;
  }

  /* An all-day event is the card's all-day pill, in the style allday_badge_style names, around its
     faces, its title and its trip's day. The ring is a border here, since an event's wash is its
     shadow. */
  .summary-line > .summary-snippet.allday-title-pill {
    min-height: 24px;
    margin: 1px 0;
    padding: 1px 8px;
    border: 1px solid transparent;
    border-radius: 999px;
    font-size: 1em;
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    vertical-align: baseline;
  }

  .summary-line > .summary-snippet.allday-title-pill:is(.allday-pill-tinted, .allday-pill-outline) {
    border-color: var(--badge-solid);
  }

  .summary-snippet.allday-title-pill > :is(.month-line-title, .summary-day-of) {
    color: inherit;
  }

  .summary-snippet.allday-title-pill > .summary-day-of {
    opacity: 0.85;
  }

  /* A snippet that starts with a face keeps the pill's round end around it. */
  .summary-line
    > .summary-snippet.allday-title-pill:has(> .month-line-label > .row-avatar:first-child) {
    padding-inline-start: 3px;
  }

  .summary-snippet.past-event > :not(.event-accent-bar) {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  /* A to-do's ring, its faces and its words are centered on the line, as an event's are. A Month
     line, a line of text high, sets the words on the ring's baseline, which here would be the top
     of a taller box. */
  .summary-line > .summary-snippet.todo-line {
    padding-inline-start: 2px;
  }

  .summary-line > .summary-snippet.todo-line > :is(.month-line-title, .todo-line-ring) {
    inset-block-start: auto;
    align-self: center;
  }

  /* Large text on a narrow line: a trip's day gives way before a time does, and a time before the
     title. */
  .summary-line[data-bare] .summary-day-of,
  .summary-line[data-bare='times'] .month-line-time {
    display: none;
  }

  .summary-empty {
    color: var(--calendar-card-empty-day-color);
    font-weight: var(--calendar-card-font-weight-event, 500);
    font-size: var(--calendar-card-font-size-event);
    line-height: 26px;
  }

  .summary-snippet.search-ring {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
    animation: ccp-search-ring 2s ease-out forwards;
  }

  .summary-snippet.search-ring:focus-visible {
    animation-name: ccp-search-ring-to-focus;
  }

  @media (prefers-reduced-motion: reduce) {
    .summary-snippet.search-ring,
    .summary-snippet.search-ring:focus-visible {
      animation: none;
    }
  }

  /* "+N": one of the card's round buttons, a pill where its number or its words need one. */
  .summary-more {
    flex: none;
    margin-inline-start: auto;
    box-sizing: border-box;
    min-width: max(28px, 2.15em);
    min-height: max(24px, 1.8em);
    margin-block: 1px;
    padding: 0 8px;
    border: none;
    border-radius: 999px;
    background: var(--calendar-card-toolbar-fill);
    color: var(--primary-text-color);
    font-family: inherit;
    font-size: calc(0.93 * var(--calendar-card-font-size-event));
    font-weight: var(--calendar-card-font-weight-event, 500);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* What stands in the snippets' place stands where they would. */
  .summary-more[data-instead] {
    margin-inline-start: 0;
  }

  @media (hover: hover) {
    .summary-more:hover {
      background: var(--calendar-card-toolbar-fill-hover);
    }
  }

  .summary-more:active {
    background: var(--calendar-card-toolbar-fill-pressed);
  }

  .summary-more:focus {
    outline: none;
  }

  .summary-more:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 1px;
  }

  @media (forced-colors: active) {
    .summary-more {
      border: 1px solid ButtonText;
    }
  }

  /* Where the line beside the date would be under 12em, the date stands above its items, on one
     line of its own that "+N" ends. Both begin where the date does beside its items, which is where
     the rules between the days, a week's number and the card's heading begin. */
  .summary-day[data-stacked],
  .summary-day[data-stacked] > tbody,
  .summary-day[data-stacked] > tr,
  .summary-day[data-stacked] tr {
    display: block;
    position: relative;
  }

  .summary-day[data-stacked] td {
    display: block;
    width: auto;
    max-width: none;
    padding-inline: 8px 0;
  }

  .summary-day[data-stacked] .summary-more {
    position: absolute;
    top: 0;
    inset-inline-end: 0;
  }

  /* Out of the flow "+N" gives that line no height, so the line keeps it: under a small date large
     events would lie under it otherwise, and lose their presses. The to-do file has the same for
     the overdue count beside it. */
  .summary-day[data-stacked]:has(.summary-more) tr::before {
    content: '';
    float: left;
    inline-size: 0;
    block-size: calc(2px + max(24px, 1.8em));
    font-size: calc(0.93 * var(--calendar-card-font-size-event));
  }

  .summary-day[data-stacked]:has(.summary-more) .summary-cell {
    clear: both;
  }

  /* ===== The days without an end (days-run.ts) =====
   *
   * What scrolls them is the events area, whose height is the card's and never what they take. The room
   * above the first day drawn is what days added above take theirs from, and the room under the last lets
   * the one the card opens on stand at the top. Both are written on what has them (month-days.ts). */
  .days-run-on .content-container {
    position: relative;
    contain: size;
    overflow-anchor: none;
    scrollbar-width: none;
  }

  .content-container[data-goes-on] {
    overscroll-behavior-y: contain;
  }

  /* No taller than the room, where the line would stand over the days. */
  .days-run-room {
    clip-path: inset(0);
  }

  .days-run-room > div {
    position: sticky;
    top: 0;
    color: var(--secondary-text-color);
  }

  .days-part > .day-table {
    margin-bottom: var(--calendar-card-day-spacing);
  }

  /* The way back on a card without a toolbar, over the days and clear of the fade at their foot. */
  .days-run-back {
    position: sticky;
    z-index: 2;
    bottom: 0;
    height: 0;
  }

  .days-run-back > .month-return {
    position: absolute;
    inset-inline-end: 0;
    bottom: 32px;
  }
`;
