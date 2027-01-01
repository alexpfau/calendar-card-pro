/** Year's stylesheet, which its file adds to the card once it is drawn. */

import { css } from 'lit';

import { columnsStyles } from './columns-styles';
import { datesStyles } from './dates-styles';
import { todayTileStyles } from './today-tile';
import { EVENT_WASH_HOVER, WASH_GROUND } from '../rendering/styles/wash';

export const yearStyles = css`
  /* The room at the card's start that a month takes too: nothing hangs before Year's days. */
  .calendar-card-pro.year-view {
    padding-inline-start: 16px;
  }

  .calendar-card-pro.year-view .card-header,
  .calendar-card-pro.year-view .calendar-waiting.shown,
  .calendar-card-pro.year-view .fetch-error {
    margin-inline-start: 0;
  }

  .calendar-card-pro.year-view .card-toolbar {
    padding-inline-start: 0;
  }

  .year-view .content-container {
    hyphens: manual;
  }

  /* An i stands for a dot or a place here. In italics, even an empty one has the browser load that font
     as Year is drawn, and work out the styles of the whole page again (backlog item 1131). */
  .year-view .content-container i {
    font-style: normal;
  }

  /* It would cut what is drawn around a month's name or a row of Dates at its own edge. That grows with
     the text, and ends where the card does. */
  .year-view .content-container:not(:has(.year-columns)) {
    --year-clear: clamp(10px, 0.7 * var(--calendar-card-font-size-event), 16px);
    box-sizing: border-box;
    width: calc(100% + 2 * var(--year-clear));
    margin-inline: calc(-1 * var(--year-clear));
    padding-inline: var(--year-clear);
  }

  /* Every size is one at the card's own text size, 14px, and grows with it: the root says what an
     event's title is set in, and the Planner reads that back as --year-scale. */
  .year-planner {
    /* What a pointer is on is drawn with as much room around it on every side. */
    --year-around: calc(2px * var(--year-scale, 1));
    position: relative;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1;
    color: var(--primary-text-color);
  }

  /* The months of a Planner that scrolls. A scroll rests wherever it ends: nothing snaps it to a month
     (backlog item 1077). What the dates cover is kept for what is brought into view. */
  .year-track {
    height: 100%;
    overflow: hidden auto;
    scroll-padding-block-start: var(--year-dates);
    scrollbar-width: none;
    /* So much beside the months, or it would cut the shape around a name and what is on the 31st. */
    margin-inline: calc(-6px * var(--year-scale, 1));
    padding-inline: calc(6px * var(--year-scale, 1));
  }

  /* On a dashboard its end hands the scroll on to the page, as a month's does (month.ts). */
  :host([in-overlay]) .year-track {
    overscroll-behavior: contain;
  }

  .year-track::-webkit-scrollbar {
    display: none;
  }

  /* The line under the last month where it ends at the foot, as the next one's is outside. It is there
     all the time: added during a scroll it would lay the months out anew, and WebKit goes on to the next
     stop then. */
  .year-planner.scrolls::after {
    position: absolute;
    inset: auto 0 0;
    border-bottom: 1px solid var(--divider-color);
    content: '';
    pointer-events: none;
    visibility: hidden;
  }

  .year-planner.whole::after {
    visibility: visible;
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
    box-shadow:
      calc(-6px * var(--year-scale, 1)) 0
        var(--calendar-card-background-color, var(--card-background-color)),
      calc(6px * var(--year-scale, 1)) 0
        var(--calendar-card-background-color, var(--card-background-color));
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

  /* No wider than its column, since the air beside the number gives way first, and never narrower
     than the number, which a browser's own larger text can draw wider than the day. */
  .year-date.today > b {
    display: grid;
    grid-template-columns: minmax(0, 0.45em) auto minmax(0, 0.45em);
    min-width: min-content;
    max-width: 100%;
    padding-block: 0.2em;
    font-weight: 700;
  }

  .year-date.today > b::before {
    content: '';
  }

  .year-month {
    position: relative;
    border-top: 1px solid var(--divider-color);
  }

  .year-month:last-child {
    border-bottom: 1px solid var(--divider-color);
  }

  /* A month's name opens the month: a button as tall as a finger needs, on the room it had. */
  .year-month-name {
    align-self: start;
    max-width: 100%;
    min-height: 24px;
    margin: 0;
    margin-block: calc((1.15em - 24px) / 2);
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .year-month-name > b {
    display: block;
    /* Less above and below, since a line is taller than its letters: they stand evenly in it. */
    margin: -0.15em -0.33em;
    padding: 0.15em 0.33em;
    border-radius: 6px;
    font-weight: 700;
    line-height: 1.15;
  }

  /* It stays in sight under the dates while a month of many trips passes. */
  .year-name {
    position: sticky;
    top: var(--year-dates);
    align-self: start;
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

  /* As tall for its letters as today's over the days, which are set a line of 1em high: 1.4em. It hangs
     out of the name's own box before and above it, so the name stands where the others do. The air
     after a long name gives way, so the tile ends before the 1st, which a press there would open. */
  .current > .year-name > b,
  .current > .year-name > .year-month-name > b {
    display: grid;
    grid-template-columns: auto minmax(0, 0.33em);
    align-self: start;
    min-width: min-content;
    max-width: 100%;
    margin-block: -0.125em;
    margin-inline: -0.33em 0;
    padding-block: 0.125em;
    padding-inline: 0.33em 0;
    white-space: nowrap;
  }

  .year-name > span > .year-unnamed {
    margin-inline-start: calc(3px * var(--year-scale, 1));
  }

  .year-name > span {
    white-space: nowrap;
    color: var(--secondary-text-color);
    font-size: calc(11px * var(--year-scale, 1));
  }

  /* A day, its weekday and its icons are no layers of their own: there are 365 of each, and Safari goes
     through every one on the page for each step of a scroll (backlog item 1090). */
  .year-day {
    min-width: 0;
    scroll-margin-block: var(--year-dates) 32px;
    cursor: pointer;
  }

  .year-month-name {
    scroll-margin-block: var(--year-dates) 32px;
  }

  .year-day:focus,
  .year-month-name:focus {
    outline: none;
  }

  .year-day:focus-visible,
  .year-month-name:focus-visible > b {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Clear of a y. */
  .year-month-name:focus-visible > b {
    outline-offset: -1px;
  }

  .year-day[data-add-pressed] {
    background-color: transparent;
    background-image: var(--year-day-over, none), linear-gradient(${WASH_GROUND}, ${WASH_GROUND});
  }

  @media (hover: hover) {
    .year-day:hover {
      background-color: transparent;
      background-image:
        var(--year-day-over, none), linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }

    .year-month-name:hover > b {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  /* Its ground, and over the wash of a pointer or a press an image above that. */
  .year-day.weekend,
  .year-day.today {
    --year-day-tint: var(--primary-text-color);
    --year-day-share: 5%;
  }

  .year.dark .year-day.weekend {
    --year-day-share: 10%;
  }

  .year-planner .year-day.today {
    --year-day-tint: var(--calendar-card-today-indicator-color);
    --year-day-share: 24%;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .year-day:is(.weekend, .today) {
      --year-day-over: linear-gradient(
        color-mix(in srgb, var(--year-day-tint) var(--year-day-share), transparent) 0 0
      );
    }

    .year-day:where(.weekend, .today) {
      background-color: color-mix(in srgb, var(--year-day-tint) var(--year-day-share), transparent);
    }
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .year-day:is(.weekend, .today),
    .year-day:is(.weekend, .today) > * {
      position: relative;
    }

    .year-day:is(.weekend, .today)::before {
      position: absolute;
      inset: 0;
      background: var(--year-day-tint);
      content: '';
      opacity: var(--year-day-share);
    }
  }

  .year-day-head {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--year-beside, 1px);
    height: var(--year-weekday);
  }

  .year-weekday {
    color: var(--secondary-text-color);
    font-size: var(--year-weekday-size);
    white-space: nowrap;
  }

  .year-weekday.first {
    color: var(--primary-text-color);
    font-weight: 700;
  }

  /* What repeats has its calendar's icon beside the weekday, or under it where a day is narrow. */
  .year-icons {
    display: flex;
    flex: none;
    justify-content: center;
  }

  /* Until their shapes are here (icons.ts). */
  .year-planner[data-icons='waiting'] .year-icons {
    visibility: hidden;
  }

  .year-items > .year-icons {
    position: absolute;
    top: calc(var(--year-weekday) + var(--year-icons));
    align-items: center;
    height: var(--year-marks);
  }

  .year-icons > .ccp-avatar + .ccp-avatar {
    margin-inline-start: var(--year-lap, 0);
  }

  /* Over the days, from the 1st to the 31st, whichever of them the month has. */
  .year-items {
    position: absolute;
    inset-block: 0;
    inset-inline: calc(52px * var(--year-scale, 1)) 0;
    pointer-events: none;
  }

  .year-items > i,
  .year-items > span {
    position: absolute;
    box-sizing: border-box;
    white-space: nowrap;
  }

  /* What stands across days is pressed where it stands; the icons are their day's. */
  .year-items > span:not(.year-icons) {
    cursor: pointer;
    pointer-events: auto;
  }

  @media (hover: hover) {
    .year-items > .year-bar.opens:hover {
      filter: brightness(0.96);
    }

    .year.dark .year-items > .year-bar.opens:hover {
      filter: brightness(1.15);
    }
  }

  /* What is over steps back and stays readable, in either grid: faces, icons and shades fade, a trip's
     tint is half as strong, and words are the gray of a date that is over. */
  .year .over > .year-faces,
  .year .over > .year-run .year-faces,
  .year .over:not(.year-icons) > .ccp-avatar,
  .year .over > .columns-label > .ccp-avatar,
  .year .over > .columns-aside,
  .year-pill.over > i,
  .year-icons.over,
  .columns-shade.over {
    opacity: 0.5;
  }

  .year .year-items > span.over,
  .year .columns-items > span.over {
    --year-tint: 12%;
    color: var(--secondary-text-color);
  }

  .year.dark .year-items > span.over,
  .year.dark .columns-items > span.over {
    --year-tint: 10%;
  }

  .year-faces {
    display: flex;
    flex: none;
  }

  .year-faces > .ccp-avatar + .ccp-avatar {
    margin-inline-start: calc(var(--ccp-avatar-size) * -0.23);
    outline: 1.5px solid var(--calendar-card-background-color, var(--card-background-color));
  }

  /* The box around a title is placed; the title in it runs the way its own words do. */
  .year-title {
    min-width: 0;
    overflow: hidden;
    font-size: var(--year-title);
    font-weight: 500;
    line-height: 1.2;
    text-overflow: ellipsis;
  }

  .year-items > .year-mark {
    --ccp-avatar-size: var(--year-face);
    top: calc(var(--year-weekday) + var(--year-icons));
    display: flex;
    align-items: center;
    gap: calc(5px * var(--year-scale, 1));
    height: var(--year-marks);
  }

  /* A press on it reaches as far as a finger needs, where nothing else stands (targets.ts). */
  .year-mark.opens::before {
    position: absolute;
    inset-block: var(--year-press-down, 0);
    inset-inline: var(--year-press-across, 0);
    content: '';
  }

  /* What it draws under a pointer is no part of that: the face and the title, with the same room
     around them on every side. */
  .year-mark.opens {
    isolation: isolate;
  }

  .year-mark.opens::after {
    position: absolute;
    inset-block: calc(
      (var(--year-marks) - max(var(--year-face), 1.2 * var(--year-title))) / 2 - var(--year-around)
    );
    inset-inline: calc(-1 * var(--year-around));
    z-index: -1;
    border-radius: 6px;
    content: '';
    pointer-events: none;
  }

  @media (hover: hover) {
    .year-mark.opens:hover::after {
      background: ${EVENT_WASH_HOVER};
    }
  }

  /* How many things a mark stands for: dashed, as what else lists more than one. */
  .year-count {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--year-face);
    height: var(--year-face);
    border: 1px dashed var(--secondary-text-color);
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.08);
    color: var(--secondary-text-color);
    font-size: var(--year-title);
    font-weight: 500;
  }

  .year-items > .year-repeat {
    top: calc(var(--year-weekday) + var(--year-icons));
    color: var(--secondary-text-color);
    font-size: var(--year-title);
    line-height: var(--year-marks);
  }

  /* A trip as Month draws one: a tint of its calendar's color, opaque, so nothing shows through. */
  .year-items > .year-bar {
    --ccp-avatar-size: var(--year-bar-face);
    display: flex;
    align-items: center;
    gap: calc(5px * var(--year-scale, 1));
    height: var(--year-bar);
    overflow: hidden;
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.25);
    color: var(--primary-text-color);
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    /* Its edge shows only where the fill is as light as the card, or as dark on a dark one, and so
       wouldn't say where the trip ends: laid over any other fill it is the lighter of the two. */
    .year-items > .year-bar {
      --year-surface: var(--calendar-card-background-color, var(--card-background-color));
      --year-edge: linear-gradient(
        color-mix(in srgb, var(--primary-text-color) 12%, var(--year-surface)) 0 0
      );
      background:
        var(--year-edge) top / 100% 1px no-repeat,
        var(--year-edge) bottom / 100% 1px no-repeat,
        var(--year-edge) left / 1px 100% no-repeat,
        var(--year-edge) right / 1px 100% no-repeat,
        color-mix(in srgb, var(--year-color) var(--year-tint, 24%), var(--year-surface));
      background-blend-mode: darken;
    }

    .year.dark .year-bar {
      --year-tint: 34%;
      background-blend-mode: lighten;
    }

    .year-items > .year-bar {
      color: color-mix(in srgb, var(--year-color) 40%, var(--primary-text-color));
    }
  }

  /* Days a calendar shades: behind them, so a weekend, today, a press and the focus ring paint over
     it, and over the card. Its line is a border, which forced colors keep. */
  .year-month {
    isolation: isolate;
  }

  .year-items > .year-wash {
    inset-block-start: 0;
    z-index: -1;
    border-block-end: var(--year-line, 0) solid var(--primary-text-color);
  }

  .year-items > .year-wash-name {
    --ccp-avatar-size: var(--year-bar-face);
    display: flex;
    align-items: center;
    gap: calc(5px * var(--year-scale, 1));
    height: var(--year-bar);
    color: var(--primary-text-color);
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .year-items > .year-wash {
      background-color: color-mix(in srgb, var(--year-color) var(--year-wash), transparent);
      border-color: color-mix(in srgb, var(--year-color) 35%, var(--primary-text-color));
    }

    /* Gray words on a wash take more of the text's color, and all of it over two. */
    .year-day.washed .year-weekday,
    .year-items > .year-repeat.washed {
      color: color-mix(in srgb, var(--secondary-text-color) 40%, var(--primary-text-color));
    }

    .year-day.washed.twice .year-weekday,
    .year-items > .year-repeat.washed.twice:not(.over) {
      color: var(--primary-text-color);
    }

    .year-items > .year-wash.shared {
      border-color: color-mix(in srgb, var(--year-color) 30%, var(--primary-text-color));
    }

    .year-items > .year-wash-name:not(.shared) {
      color: color-mix(in srgb, var(--year-color) 25%, var(--primary-text-color));
    }
  }

  /* A range that is over has a fainter wash, and its line steps back only as far as it is still seen. */
  .year-items > .year-wash.over {
    opacity: 0.85;
  }

  .year-items > .year-wash-name.beside {
    top: calc(var(--year-weekday) + var(--year-icons));
    height: var(--year-marks);
  }

  /* Shaded days without room for their name are counted under the month's. */
  .year-name .year-unnamed {
    align-self: start;
    padding: 1px calc(4px * var(--year-scale, 1));
    border-radius: 8px;
    background: rgba(128, 128, 128, 0.16);
    cursor: pointer;
  }

  /* Its end is square, with an arrow, where it goes on in another month. */
  .year-bar.before {
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }

  .year-bar.after {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }

  .year-bar.arrows.before::before,
  .year-bar.arrows.after::after {
    flex: none;
    width: 0.4em;
    height: 0.4em;
    border: solid currentColor;
    border-width: 0;
    border-block-start-width: 1.5px;
    border-inline-start-width: 1.5px;
    content: '';
    transform: rotate(calc(-45deg * var(--year-way, 1)));
  }

  .year-bar.arrows.after::after {
    margin-inline-start: auto;
    border-inline-width: 0 1.5px;
    transform: rotate(calc(45deg * var(--year-way, 1)));
  }

  .year-planner:dir(rtl) {
    --year-way: -1;
  }

  /* Fill alone says where a trip ends and which day is today, and forced colors take it away. */
  @media (forced-colors: active) {
    .year-date.today > b,
    .current > .year-name > b,
    .current > .year-name > .year-month-name:not(:focus-visible) > b,
    .year-items > .year-bar {
      outline: 1px solid CanvasText;
      outline-offset: -1px;
    }
  }

  .year-items > .year-pill {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: calc(5px * var(--year-scale, 1));
    height: var(--year-bar);
    overflow: hidden;
    border: 1px dashed var(--secondary-text-color);
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.08);
    color: var(--secondary-text-color);
    font-size: var(--year-title);
  }

  .year-pill > i {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .year-pill > i + i {
    margin-inline-start: -2px;
  }

  /* ----- Days that scroll sideways -----

     Where the card has no room for 31 of them. The names stand beside a scroller with the days of every
     month in it, and the dates over it in one that follows it (sideways.ts). */
  .sideways .year-dates,
  .year-beside {
    display: flex;
  }

  .sideways .year-dates > :first-child,
  .year-heads {
    flex: none;
    width: calc(52px * var(--year-scale, 1));
  }

  .year-head {
    position: relative;
    box-sizing: border-box;
    border-top: 1px solid var(--divider-color);
  }

  .year-head:last-child {
    border-bottom: 1px solid var(--divider-color);
  }

  /* As far as what is drawn around a day reaches, beyond the 31st. */
  .year-strip,
  .year-across {
    --year-room: calc(6px * var(--year-scale, 1));
    flex: 1;
    min-width: 0;
    margin-inline-end: calc(-1 * var(--year-room));
    overflow: hidden;
    scrollbar-width: none;
  }

  .year-across {
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }

  .year-across::-webkit-scrollbar {
    display: none;
  }

  .year-strip-days,
  .sideways .year-month {
    display: grid;
    grid-template-columns: repeat(31, minmax(0, 1fr));
    width: var(--year-days);
    margin-inline-end: var(--year-room);
  }

  .year-strip-days {
    height: 100%;
  }

  .sideways .year-items {
    inset-inline: 0;
  }

  /* The title of a trip that runs on past it stays in sight as long as some of the trip is: it goes along
     inside it, clear of the arrows, and is cut where the trip ends. Clipped both ways, since a box that clips one alone has
     what sticks in it tremble on iOS. */
  .sideways .year-items > .year-bar,
  .year-run {
    overflow: clip;
  }

  .year-run {
    flex: 1;
    min-width: 0;
  }

  .year-label {
    position: sticky;
    inset-inline-start: calc(4px * var(--year-scale, 1));
    display: flex;
    align-items: center;
    gap: calc(5px * var(--year-scale, 1));
    width: min(100%, 48px * var(--year-scale, 1));
    height: 100%;
  }

  .year-label > .year-title {
    flex: none;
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

  .year-planner.scrolls > .year-says {
    position: absolute;
    inset-inline: 0;
  }

  .year-says > span {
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

  ${todayTileStyles}

  ${datesStyles}

  /* A press on ‹ or › that waits for a year's events: the corner spinner's ring around the arrow, once
     it has lasted as long as that takes to show. */
  .year-view .date-navigation-segment.busy::after {
    position: absolute;
    inset: calc(50% - 13px);
    box-sizing: border-box;
    border: 2px solid rgba(128, 128, 128, 0.3);
    border-top-color: currentColor;
    border-radius: 50%;
    animation:
      ccp-spin 0.8s linear infinite,
      ccp-appear 0s linear 150ms both;
    content: '';
    pointer-events: none;
  }

  ${columnsStyles}
`;
