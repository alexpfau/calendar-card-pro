/** Dates' part of Year's stylesheet (`styles.ts`). */

import { css } from 'lit';

import { PINNED_GROUND } from '../rendering/styles/pinned';
import { EVENT_WASH_HOVER } from '../rendering/styles/wash';

export const datesStyles = css`
  /* Every size is one at the card's own text size and grows with it: 1em here is an event's title,
     14px. Rows come and go above what is being read, and the list keeps its own place then. */
  .year-list {
    max-width: 760px;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.3;
    color: var(--primary-text-color);
    overflow-anchor: none;
  }

  .year-size {
    font-size: var(--calendar-card-font-size-event);
  }

  .year-earlier {
    display: flex;
    align-items: center;
    gap: 0.6em;
    min-height: 44px;
    margin: 0;
    padding: 0;
    padding-inline-end: 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--secondary-text-color);
    font: inherit;
    font-weight: 600;
    text-align: start;
    cursor: pointer;
  }

  .year-earlier-mark,
  .year-often-mark {
    flex: none;
    width: 2em;
    height: 1.45em;
    fill: currentColor;
    transition: transform 180ms cubic-bezier(0.33, 1, 0.68, 1);
  }

  .year-earlier-mark:dir(rtl),
  .year-often-mark:dir(rtl) {
    transform: rotate(180deg);
  }

  .year-earlier[aria-expanded='true'] > .year-earlier-mark,
  .year-often[aria-expanded='true'] > .year-often-mark {
    transform: rotate(90deg);
  }

  /* What comes round in a month, in one line at its end. */
  .year-often {
    display: flex;
    align-items: center;
    gap: 0.7em;
    width: 100%;
    min-height: 36px;
    margin: 0;
    padding: 0.3em 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--secondary-text-color);
    font: inherit;
    font-size: 0.86em;
    text-align: start;
    cursor: pointer;
  }

  .year-often-mark {
    width: 2.33em;
  }

  .year-often-things {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25em 1em;
    min-width: 0;
  }

  .year-often-thing {
    --ccp-avatar-size: 1.25em;
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    min-width: 0;
  }

  /* A long word breaks rather than take the room of its dates. */
  .year-often-thing > [dir] {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .year-often-thing > b {
    flex: none;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  @media (hover: hover) {
    .year-often:hover,
    .year-earlier:hover {
      color: var(--primary-text-color);
    }
  }

  .year-often:active,
  .year-earlier:active {
    color: var(--primary-text-color);
  }

  .year-earlier:focus-visible,
  .year-often:focus-visible,
  .year-item-day:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .year-earlier-mark,
    .year-often-mark {
      transition: none;
    }
  }

  /* A month's name stays at the top of an area that scrolls while its rows pass under it, on the
     ground of everything that stays there (styles/pinned.ts). */
  .year-dates-name {
    position: sticky;
    top: 0;
    z-index: 2;
    /* As wide as the rows' washes, which pass under it. */
    margin: 0 -8px;
    padding: 0.5em 8px 0.35em;
    font-size: 1.15em;
    font-weight: 700;
    line-height: 1.3;
    ${PINNED_GROUND}
  }

  /* A month's name opens the month: a button as tall as a finger needs, on the room it had. */
  .year-dates-open {
    display: block;
    max-width: 100%;
    margin: -0.35em 0;
    padding: 0.35em 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  /* It hangs out of the name's own box on every side, so today's month stands where the others do. */
  .year-dates-word {
    display: block;
    width: fit-content;
    margin: -0.05em -0.33em;
    padding: 0.05em 0.33em;
    border-radius: 6px;
  }

  .year-dates-open:focus {
    outline: none;
  }

  .year-dates-open:focus-visible > .year-dates-word {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -1px;
  }

  @media (hover: hover) {
    .year-dates-open:hover > .year-dates-word {
      background-image: linear-gradient(${EVENT_WASH_HOVER}, ${EVENT_WASH_HOVER});
    }
  }

  /* Fill alone says which month is today's, and forced colors take it away. */
  @media (forced-colors: active) {
    .year-dates-open:not(:focus-visible) > .year-dates-now,
    .year-dates-name > .year-dates-now {
      outline: 1px solid CanvasText;
      outline-offset: -1px;
    }
  }

  /* The pixels under the name that stands at the area's edge (PINNED_REACH, styles/pinned.ts), as one
     strip that stays there itself: every other month's name has a row right under it. It starts two
     pixels up behind that name, since the two are rounded apart as well, and comes before all of
     them, so the next name passes over it. */
  .year-list::before {
    position: sticky;
    top: calc(var(--calendar-card-pinned-head-height, 2px) - 2px);
    z-index: 2;
    display: block;
    height: 4px;
    margin: 0 -8px -4px;
    content: '';
    pointer-events: none;
    ${PINNED_GROUND}
  }

  .content-container[data-scrolled-under] .year-list::before,
  .content-container[data-scrolled-under] .year-dates-name {
    --calendar-card-pinned-ground: var(
      --calendar-card-ground,
      var(--calendar-card-background-color, var(--card-background-color))
    );
  }

  .year-dates-month + .year-dates-month {
    margin-top: 0.6em;
  }

  .year-item {
    position: relative;
    display: flex;
    align-items: center;
    border-radius: 8px;
    scroll-margin-top: 2.6em;
  }

  .year-item-press {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.7em;
    min-width: 0;
    padding: 0.3em 0;
  }

  .year-item-press.event-button:focus-visible {
    outline: none;
  }

  /* The washes and the ring keep as far from the row at its sides as they do above and below. */
  .year-item > .event-button::before,
  .year-item > .event-button::after {
    inset-inline: -0.3em;
  }

  .year-item-faces {
    --ccp-avatar-size: 2em;
    position: relative;
    display: grid;
    flex: none;
    width: 2em;
    height: 2em;
  }

  /* Two faces share the one circle's room, the second over the first. */
  .year-item-faces.several {
    --ccp-avatar-size: 1.35em;
  }

  .year-item-faces.several > :last-child {
    align-self: end;
    justify-self: end;
    grid-area: 1 / 1;
    outline: 1.5px solid var(--calendar-card-background-color, var(--card-background-color));
  }

  .year-item-faces.several > :first-child {
    grid-area: 1 / 1;
  }

  .year-item-lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .year-item-title {
    color: var(--calendar-card-color-event);
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  .year-item-when {
    color: var(--secondary-text-color);
    font-size: 0.86em;
    font-variant-numeric: tabular-nums;
  }

  .year-item-today {
    display: inline-block;
    margin-inline-end: 0.25em;
    padding: 0 0.45em;
    font-weight: 700;
  }

  /* What is over is paler, as past events are everywhere. */
  .year-item.is-over .year-item-press > * {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  /* 28px to see, about 40 to press. */
  .year-item-day {
    position: relative;
    z-index: 1;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin-inline-start: 8px;
    border-radius: 50%;
    color: var(--secondary-text-color);
    cursor: pointer;
  }

  .year-item-day::before {
    position: absolute;
    inset: -6px -8px;
    content: '';
  }

  .year-item-day-mark {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }

  @media (hover: hover) {
    .year-item-day:hover {
      background: var(--calendar-card-wash-hover, rgba(128, 128, 128, 0.12));
    }
  }

  .year-item-day:active {
    background: var(--calendar-card-wash-pressed, rgba(128, 128, 128, 0.24));
  }

  .year-dates-says {
    margin: 0;
    padding: 32px 16px;
    color: var(--secondary-text-color);
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.4;
    text-align: center;
  }
`;
