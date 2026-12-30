/**
 * Grid's days sliding sideways through the events area (`rendering/grid-run.ts`): the hour axis and what is
 * over it stay, and the days pass under them. At rest all of it looks as a page of days does.
 * Its place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the cascade: after Grid's own.
 */

import { type CSSResult, css } from 'lit';

import { PINNED_GROUND } from './pinned';

export const gridSlideStyles: CSSResult = css`
  /* The card's own script brings the days to rest on one (grid-track.ts), as a snap point would hold on
     to a day that is exchanged under it. */
  ha-card.days-slide .content-container {
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }

  /* A mouse has a bar for the hours alone: one along years of days would say nothing, and would take its
     height from the hours each time the pointer comes over them. The card scrolls the days by the wheel
     itself there. A finger beside the mouse needs the browser to, and then neither has a bar. */
  @media (hover: hover) and (pointer: fine) {
    ha-card.days-slide .content-container {
      overflow-x: hidden;
    }
  }

  @media (any-pointer: coarse) {
    ha-card.days-slide .content-container {
      overflow-x: auto;
      scrollbar-width: none;
    }
  }

  /* On a phone the page scrolls, and the axis would go over the bar at its top. */
  .grid-container.slides {
    position: relative;
    isolation: isolate;
  }

  .grid-reach {
    position: absolute;
    top: 0;
    width: 1px;
    height: 1px;
    visibility: hidden;
  }

  /* The axis stays where it stands on a page, on a ground that goes on over the card's own room before it
     and half the room before the first day, where the now lines begin. Both are shadows, so neither moves
     an hour. */
  .slides > .grid-axis,
  .slides > .grid-head::before,
  .slides > .grid-allday-row::before {
    position: sticky;
    inset-inline-start: 0;
    z-index: 4;
    ${PINNED_GROUND}
    box-shadow:
      calc(-1 * var(--calendar-card-grid-inset)) 0 var(--calendar-card-pinned-ground, transparent),
      var(--calendar-card-grid-pill-end) 0 var(--calendar-card-pinned-ground, transparent);
  }

  .slides.from-right > .grid-axis,
  .slides.from-right > .grid-head::before,
  .slides.from-right > .grid-allday-row::before {
    box-shadow:
      var(--calendar-card-grid-inset) 0 var(--calendar-card-pinned-ground, transparent),
      calc(-1 * var(--calendar-card-grid-pill-end)) 0
        var(--calendar-card-pinned-ground, transparent);
  }

  .slides > .grid-axis {
    justify-self: start;
  }

  .slides > .grid-head::before,
  .slides > .grid-allday-row::before {
    content: '';
    grid-column: 1;
    /* Taking a press, which reaches no day: neither row carries one. */
    pointer-events: auto;
  }

  .slides > .grid-head::before {
    grid-row: 1 / -1;
  }

  .slides > .grid-allday-row::before {
    grid-row: 3;
  }

  /* The rows are as high as what is in view needs: a taller one on a day beside it would move the hours
     as that day comes in. */
  .slides .grid-allday-band > [aria-hidden='true'] {
    align-self: start;
    margin-block-end: -100px;
  }

  /* Nor by what is over it: its date may say more. */
  .slides > .grid-head > [aria-hidden='true'] {
    align-self: start;
    margin-block-end: -100px;
  }

  .slides > .grid-now-pill-track {
    position: sticky;
    inset-inline-start: calc(-1 * var(--calendar-card-grid-pill-reach));
    z-index: 4;
  }

  .slides > .grid-allday-row[data-pinned] {
    z-index: 5;
  }

  .slides > .grid-head[data-pinned] {
    z-index: 6;
  }
`;
