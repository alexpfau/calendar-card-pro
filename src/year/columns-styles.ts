/** The stylesheet of Year's months side by side. */

import { css } from 'lit';

import { PINNED_GROUND } from '../rendering/styles/pinned';
import { EVENT_WASH_HOVER, WASH_GROUND } from '../rendering/styles/wash';

export const columnsStyles = css`
  /* The track is as wide as the card: what comes next shows in the room at its sides. */
  .year-view .content-container:has(.year-columns) {
    width: calc(100% + 32px);
    margin-inline: -16px;
    overflow: hidden;
  }

  .year-columns {
    position: relative;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1;
    color: var(--primary-text-color);
  }

  .columns-grid {
    height: 100%;
  }

  /* It scrolls sideways, and what is inside it scrolls down: in one scroller for both, WebKit has a swipe
     along the days turn a month too, and one from month to month move the days. The days are the inner
     one, whose long titles stay in sight in it. */
  .columns-track {
    display: flex;
    box-sizing: border-box;
    height: 100%;
    padding-inline: 16px;
    overflow: auto hidden;
    overscroll-behavior-x: contain;
    scroll-padding-inline: 16px;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }

  .columns-room {
    position: relative;
    flex: none;
    height: 100%;
  }

  /* A pixel to scroll down, for the page to take over at the last day (_handOn): the days stay where
     they are. */
  .year-columns.scrolls .columns-track {
    overflow: auto;
  }

  .year-columns.scrolls .columns-room {
    height: calc(100% + 1px);
  }

  .year-columns.scrolls .columns-down {
    position: sticky;
    top: 0;
    height: calc(100% - 1px);
  }

  .columns-down {
    display: flex;
    height: 100%;
    overflow: hidden auto;
    scrollbar-width: none;
  }

  .columns-track::-webkit-scrollbar,
  .columns-down::-webkit-scrollbar {
    display: none;
  }

  /* Where the months rest: they are in the inner scroller, and only what is the track's own has it rest. */
  .columns-stops {
    position: absolute;
    inset: 0;
    display: flex;
    pointer-events: none;
  }

  .columns-stops > i {
    flex: none;
    width: var(--columns-month);
  }

  .columns-stops > .rests {
    scroll-snap-align: start;
  }

  .columns-month {
    position: relative;
    flex: none;
    box-sizing: border-box;
    width: var(--columns-month);
    height: max-content;
    border-inline-start: 1px solid var(--divider-color);
  }

  /* Room for the fade under the last day, which it would cover else. */
  .year-columns.scrolls .columns-month {
    padding-bottom: 32px;
  }

  .columns-month:last-child {
    border-inline-end: 1px solid var(--divider-color);
  }

  /* The names stay while the days pass under them. */
  .columns-name {
    position: sticky;
    top: 0;
    z-index: 2;
    height: var(--columns-head);
    padding-inline-start: calc(8px * var(--year-scale));
    overflow: hidden;
    ${PINNED_GROUND}
    font-size: calc(14px * var(--year-scale));
    line-height: var(--columns-head);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* On one opaque color while days are under them, and a little further down, into the clear end of
     the fade there (styles/pinned.ts). */
  .columns-down[data-scrolled-under] .columns-name {
    --calendar-card-pinned-ground: var(
      --calendar-card-ground,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    box-shadow: 0 2px var(--calendar-card-pinned-ground);
  }

  .columns-name > b {
    font-weight: 700;
  }

  .columns-name > .year-month-name {
    max-width: none;
    min-height: 0;
    margin: 0;
    line-height: inherit;
    vertical-align: top;
  }

  .columns-name > .year-month-name > b {
    display: inline-block;
    /* No wider than the space before the year, which follows on the line and stays where it is. */
    margin-inline: -0.2em;
    padding: 0.15em 0.2em;
  }

  .columns-name > .year-month-name:focus-visible > b {
    outline-offset: -1.5px;
  }

  .columns-name > .year-unnamed {
    margin-inline-start: calc(4px * var(--year-scale));
    padding: 1px calc(4px * var(--year-scale));
    border-radius: 8px;
    background: rgba(128, 128, 128, 0.16);
    font-size: calc(11px * var(--year-scale));
    cursor: pointer;
  }

  .columns-name > span {
    color: var(--secondary-text-color);
  }

  .columns-month.current > .columns-name > b,
  .columns-month.current > .columns-name > .year-month-name > b {
    margin-inline: -0.4em 0;
    padding: 0.2em 0.4em;
  }

  /* Shades lie behind the days, and events over them. */
  .columns-days {
    position: relative;
    isolation: isolate;
    cursor: pointer;
  }

  .columns-items {
    display: contents;
  }

  /* No layer of its own, as no day of the Planner is (styles.ts). */
  .columns-day {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--columns-row);
  }

  .year-columns.stacked .columns-day {
    align-items: flex-start;
    padding-top: calc(4px * var(--columns-room));
  }

  .columns-day:focus {
    outline: none;
  }

  /* Where a browser scrolls to it, as for Tab: the fades keep their own room (edge-fade.ts). */
  .columns-day {
    scroll-margin-top: var(--columns-head);
  }

  /* A date a shorter month doesn't have: a cell to what reads the grid, and nothing else. */
  .columns-none {
    position: absolute;
    inset-inline: 0;
    top: calc(var(--columns-at) * var(--columns-row));
    height: var(--columns-row);
    pointer-events: none;
  }

  /* Over the trips at the month's edge, which would hide a side of it, and in no press's way. */
  .columns-day:focus-visible {
    position: relative;
  }

  .columns-day:focus-visible::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
    pointer-events: none;
  }

  .columns-day[data-add-pressed] {
    background-image: linear-gradient(${WASH_GROUND}, ${WASH_GROUND});
  }

  @media (hover: hover) {
    .columns-day:hover {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }

    .columns-items > .columns-bar.opens:hover {
      filter: brightness(0.96);
    }

    .year.dark .columns-items > .columns-bar.opens:hover {
      filter: brightness(1.15);
    }
  }

  .columns-day.weekend,
  .columns-day.today {
    --year-day-tint: var(--primary-text-color);
    --year-day-share: 5%;
    background-color: color-mix(in srgb, var(--year-day-tint) var(--year-day-share), transparent);
  }

  .year.dark .columns-day.weekend {
    --year-day-share: 10%;
  }

  .columns-month .columns-day.today {
    --year-day-tint: var(--calendar-card-today-indicator-color);
    --year-day-share: 24%;
  }

  .columns-day.week {
    box-shadow: inset 0 1px var(--divider-color);
  }

  .columns-day > b {
    width: calc(20px * var(--columns-room));
    font-size: calc(12px * var(--year-scale));
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    text-align: end;
  }

  .columns-day > i {
    padding-inline-start: calc(3px * var(--year-scale));
    color: var(--secondary-text-color);
    font-size: calc(10px * var(--year-scale));
    font-style: normal;
  }

  /* A day that is over steps back by its weight and its color, and stays as readable as a weekday. */
  .columns-day.over > b {
    color: var(--secondary-text-color);
    font-weight: 400;
  }

  .columns-day.weekend.over {
    --year-day-share: 2.5%;
  }

  .year.dark .columns-day.weekend.over {
    --year-day-share: 5%;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .columns-day:is(.weekend, .today) {
      position: relative;
    }

    .columns-day:is(.weekend, .today)::before {
      position: absolute;
      inset: 0;
      z-index: -1;
      background: var(--year-day-tint);
      content: '';
      opacity: var(--year-day-share);
    }
  }

  .columns-items > span,
  .columns-items > i {
    position: absolute;
    display: flex;
    align-items: center;
    box-sizing: border-box;
  }

  .columns-title {
    min-width: 0;
    overflow: hidden;
    font-size: var(--columns-text);
    font-weight: 500;
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* What is on one day, on its row. */
  .columns-items > .columns-on {
    --ccp-avatar-size: var(--columns-mark);
    inset-inline-start: var(--columns-date);
    gap: calc(5px * var(--year-scale));
    height: var(--columns-row);
  }

  .columns-on.repeats {
    --ccp-avatar-size: var(--columns-icon);
  }

  /* A press on what happens once reaches as wide as a finger needs, over its own row alone: the next
     one is another day. The icon of what repeats beside it is the day's, and lets a press through. */
  .columns-on.opens,
  .columns-on.opens > .columns-aside {
    pointer-events: none;
  }

  .columns-on.opens > *,
  .columns-on.opens::before {
    pointer-events: auto;
  }

  .columns-on.opens {
    --columns-around: calc(2px * var(--year-scale));
    isolation: isolate;
  }

  .columns-on.opens::before {
    position: absolute;
    inset-block: 0;
    inset-inline: var(--columns-before, 0)
      calc(var(--columns-beside, 0px) - var(--columns-after, 0px));
    z-index: -1;
    content: '';
  }

  .columns-on.opens:has(> .columns-aside) {
    --columns-beside: calc(var(--columns-icon) + 5px * var(--year-scale));
  }

  /* What it draws under a pointer: the face and the title, with the same room on every side. */
  .columns-on.opens::after {
    position: absolute;
    inset-block: calc(
      (var(--columns-row) - max(var(--ccp-avatar-size), 1.25 * var(--columns-text))) /
        2 - var(--columns-around)
    );
    inset-inline: calc(-1 * var(--columns-around))
      calc(var(--columns-beside, 0px) - var(--columns-around));
    z-index: -1;
    border-radius: 6px;
    content: '';
  }

  @media (hover: hover) {
    .columns-on.opens:hover::after {
      background: ${EVENT_WASH_HOVER};
    }
  }

  .columns-on > .year-count {
    width: var(--ccp-avatar-size);
    height: var(--ccp-avatar-size);
    font-size: var(--columns-text);
  }

  /* Until their shapes are here (icons.ts). */
  .year-columns[data-icons='waiting'] .columns-on.repeats > .ccp-avatar,
  .year-columns[data-icons='waiting'] .columns-aside {
    visibility: hidden;
  }

  .columns-on.repeats > .columns-title {
    color: var(--secondary-text-color);
    font-weight: 400;
  }

  .columns-aside {
    --ccp-avatar-size: var(--columns-icon);
    flex: none;
  }

  .columns-items > .columns-on.alone {
    inset-inline-start: auto;
  }

  /* A trip as Month draws one, upright: opaque, so nothing shows through. */
  .columns-items > .columns-bar {
    --ccp-avatar-size: var(--columns-face);
    flex-direction: column;
    justify-content: flex-start;
    width: var(--columns-bar);
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.25);
    box-shadow: inset 0 1px var(--calendar-card-background-color, var(--card-background-color));
  }

  .columns-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(4px * var(--year-scale));
    padding-top: calc(4px * var(--year-scale));
  }

  /* The face and the title of a long one stay in sight as it passes (place.ts › RUNS_ON). */
  .columns-bar.along > .columns-label {
    position: sticky;
    top: var(--columns-head);
  }

  .columns-label > .columns-title {
    line-height: 1;
    text-orientation: sideways;
    text-overflow: clip;
    writing-mode: vertical-rl;
  }

  .columns-label > .columns-title.upright {
    text-orientation: mixed;
  }

  /* One read from right to left is turned the other way, so that it begins at the trip's start too. */
  .columns-label > .columns-title:dir(rtl) {
    transform: rotate(180deg);
  }

  .columns-bar.before {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .columns-bar.after {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  .columns-items > .columns-pill {
    justify-content: center;
    width: var(--columns-bar);
    border: 1px dashed var(--secondary-text-color);
    border-radius: 4px;
    background: var(--calendar-card-background-color, var(--card-background-color));
    font-size: calc(11px * var(--year-scale));
  }

  /* Two figures don't fit across it. */
  .columns-pill.long > span {
    writing-mode: vertical-rl;
  }

  /* Days a calendar shades: behind them, with a line at the month's near edge. */
  .columns-items > .columns-shade {
    inset-inline: 0;
    z-index: -2;
    border-inline-start: 2px solid var(--primary-text-color);
  }

  .columns-items > .columns-shade-name {
    inset-inline-start: var(--columns-date);
    height: var(--columns-row);
  }

  .columns-items > .columns-shade-name.two {
    height: calc(2 * var(--columns-row));
  }

  /* Under a date that has a line of its own. */
  .year-columns.stacked .columns-on,
  .year-columns.stacked .columns-shade-name {
    height: calc(var(--columns-row) - 18px * var(--columns-room));
    margin-top: calc(18px * var(--columns-room));
  }

  /* Fill alone says where a trip ends and which day is today, and forced colors take it away. */
  @media (forced-colors: active) {
    .columns-day.today,
    .columns-month.current > .columns-name > b,
    .columns-month.current > .columns-name > .year-month-name:not(:focus-visible) > b,
    .columns-items > .columns-bar {
      outline: 1px solid CanvasText;
      outline-offset: -1px;
    }
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .columns-items > .columns-bar {
      background: color-mix(
        in srgb,
        var(--year-color) var(--year-tint, 24%),
        var(--calendar-card-background-color, var(--card-background-color))
      );
    }

    .year.dark .columns-bar {
      --year-tint: 34%;
    }

    .columns-bar {
      color: color-mix(in srgb, var(--year-color) 40%, var(--primary-text-color));
    }

    .columns-items > .columns-shade {
      border-color: color-mix(in srgb, var(--year-color) 35%, var(--primary-text-color));
      background: color-mix(in srgb, var(--year-color) 13%, transparent);
    }

    .columns-shade-name {
      color: color-mix(in srgb, var(--year-color) 25%, var(--primary-text-color));
    }
  }

  /* The track ends there. */
  .date-navigation-segment[aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }

  .columns-says {
    position: absolute;
    inset: calc(var(--columns-head) + 24px) 16px auto;
    z-index: 3;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }

  .columns-says > span {
    padding: 8px 14px;
    border-radius: 12px;
    background: var(--calendar-card-background-color, var(--card-background-color));
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.2);
    color: var(--secondary-text-color);
    line-height: 1.3;
  }
`;
