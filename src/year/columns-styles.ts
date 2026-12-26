/** The stylesheet of Year's months side by side. */

import { css } from 'lit';

import { todayTileFill, todayTileInk } from '../rendering/month-marks';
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

  .columns-track {
    display: flex;
    box-sizing: border-box;
    height: 100%;
    padding-inline: 16px;
    overflow: auto;
    overscroll-behavior-x: contain;
    scroll-padding-inline: 16px;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }

  .columns-track::-webkit-scrollbar {
    display: none;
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

  .columns-month.rests {
    scroll-snap-align: start;
  }

  /* The names stay while the days pass under them. */
  .columns-name {
    position: sticky;
    top: 0;
    z-index: 2;
    height: var(--columns-head);
    padding-inline-start: calc(8px * var(--year-scale));
    overflow: hidden;
    background: var(--calendar-card-background-color, var(--card-background-color));
    font-size: calc(14px * var(--year-scale));
    line-height: var(--columns-head);
    text-overflow: ellipsis;
    white-space: nowrap;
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
    display: inline;
    line-height: inherit;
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
    margin-inline-start: -0.4em;
    padding: 0.2em 0.4em;
    border-radius: 0.45em;
    background: var(--calendar-card-today-indicator-color);
    background: ${todayTileFill};
    color: ${todayTileInk};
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

  .columns-day {
    position: relative;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--columns-row);
  }

  .year-columns.stacked .columns-day {
    align-items: flex-start;
    padding-top: calc(4px * var(--year-scale));
  }

  .columns-day::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
  }

  .columns-day:focus {
    outline: none;
  }

  /* Where a browser scrolls to it, as for Tab. */
  .columns-day {
    scroll-margin: var(--columns-head) 16px 32px;
  }

  /* Over the trips at the month's edge, which would hide a side of it, and in no press's way. */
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

  .columns-day.weekend::before {
    background: var(--primary-text-color);
    opacity: 0.05;
  }

  .year.dark .columns-day.weekend::before {
    opacity: 0.1;
  }

  .columns-month .columns-day.today::before {
    background: var(--calendar-card-today-indicator-color);
    opacity: 0.24;
  }

  .columns-day.week {
    box-shadow: inset 0 1px var(--divider-color);
  }

  .columns-day > b {
    width: calc(20px * var(--year-scale));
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

  .columns-day.over > *,
  .columns-items > .over {
    opacity: 0.5;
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

  /* Its face and its title stay in sight as a long one passes. */
  .columns-label {
    position: sticky;
    top: var(--columns-head);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(4px * var(--year-scale));
    padding-top: calc(4px * var(--year-scale));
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
    height: calc(var(--columns-row) - 18px * var(--year-scale));
    margin-top: calc(18px * var(--year-scale));
  }

  /* Fill alone says where a trip ends and which day is today, and forced colors take it away. */
  @media (forced-colors: active) {
    .columns-day.today,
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

  /* Where other months wait, and where days do. */
  .columns-fade {
    --columns-ground: var(--calendar-card-background-color, var(--card-background-color));
    position: absolute;
    inset-block: 0;
    z-index: 3;
    width: 16px;
    pointer-events: none;
  }

  .columns-fade.before {
    inset-inline-start: 0;
    background: linear-gradient(to right, var(--columns-ground), transparent);
  }

  .columns-fade.after {
    inset-inline-end: 0;
    background: linear-gradient(to left, var(--columns-ground), transparent);
  }

  .columns-fade.before:dir(rtl) {
    background: linear-gradient(to left, var(--columns-ground), transparent);
  }

  .columns-fade.after:dir(rtl) {
    background: linear-gradient(to right, var(--columns-ground), transparent);
  }

  .columns-fade.below {
    inset: auto 0 0;
    width: auto;
    height: 32px;
    background: linear-gradient(to top, var(--columns-ground), transparent);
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
