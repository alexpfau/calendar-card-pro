/**
 * Grid's days sliding sideways through the events area (`rendering/grid-run.ts`): the hour axis and what is
 * over it stay, and the days pass under them. At rest all of it looks as a page of days does.
 * Its place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the cascade: after Grid's own.
 */

import { type CSSResult, css } from 'lit';

import { PINNED_GROUND, PINNED_REACH } from './pinned';

export const gridSlideStyles: CSSResult = css`
  /* The card moves the days sideways itself (grid-track.ts), under a finger and a wheel alike: the
     browser scrolls the hours alone. */
  ha-card.days-slide .content-container {
    overflow-x: hidden;
    overscroll-behavior-x: contain;
  }

  ha-card.days-slide .content-container,
  ha-card.days-slide .content-container * {
    touch-action: pan-y;
    touch-action: pan-y pinch-zoom;
  }

  /* On a phone the page scrolls, and the axis would go over the bar at its top. */
  .grid-container.slides {
    position: relative;
    isolation: isolate;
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

  /* With nothing in view in it, it takes no room: what is left of it goes with the day that leaves. */
  .slides .grid-allday-band.leaves {
    block-size: 0;
    padding-block: 0;
  }

  .slides > .grid-allday-row[data-left] > .leaves {
    display: none;
  }

  /* It stays over the days until then, and under the hour axis, with a corner of its own where that has
     yet to come up. */
  .slides > .grid-allday-row[data-leaves] {
    z-index: 3;
  }

  .slides > .grid-allday-row[data-leaves='pinned'] {
    position: sticky;
    top: 0;
  }

  .slides > .grid-allday-row[data-leaves]::before {
    block-size: var(--calendar-card-grid-leaves);
    margin-block-end: calc(-1 * var(--calendar-card-grid-leaves));
  }

  /* The rows come from under the dates and go back there, which lie on no ground of their own else. */
  .slides > .grid-head[data-covers] {
    z-index: 6;
    background-color: var(
      --calendar-card-ground,
      var(--calendar-card-background-color, var(--card-background-color))
    );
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

  /* Day Cards slide the same way. The card's room at either side is theirs to pass through. */
  ha-card.calendar-card-pro.column-view.days-slide .content-container:has(> .column-grid.slides) {
    margin-inline: -16px;
    padding-inline: 16px;
  }

  /* What lies beside those in view is seen only on its way: next to them it would show in that room. */
  .column-grid.slides
    > :is(.day-column, .column-week-number, .column-separator)[aria-hidden='true']:not(
      [style*='will-change']
    ) {
    visibility: hidden;
  }

  /* As high as the days in view are, and each lane in it: a taller one beside them is cut where they end. */
  .column-grid.slides:not(.with-lanes) > .day-column[data-beside],
  .column-grid.slides.with-lanes > .day-column[data-beside] :is(.column-day-header, .lane-cell) {
    contain: size;
    align-self: stretch;
    overflow-y: clip;
  }

  /* A date's ground reaches past it while it is pinned. */
  .column-grid.slides.with-lanes > .day-column[data-beside] .column-day-header {
    overflow-y: visible;
    clip-path: inset(-100px -100px -3px);
  }

  /* A row over the lanes that only such a day has takes no room yet. */
  .column-grid.slides > .day-column[data-beside] .lane-shared {
    padding-block: 0;
  }

  /* The lanes' names stay at the start, and the days pass under them and the card's room before them. The
     lines between the lanes and the band are as wide as what is in view. */
  ha-card.days-slide .column-grid.slides.with-lanes > :is(.lane-band, .lane-rule),
  .column-grid.slides.names-over > .lane-header {
    position: sticky;
    inset-inline-start: 0;
    justify-self: start;
    box-sizing: border-box;
    inline-size: var(--calendar-card-slides-width);
  }

  .column-grid.slides.names-over > .lane-header > :is(.lane-name, .lane-says) {
    inset-inline-start: 0;
  }

  .column-grid.slides:not(.names-over) > :is(.lane-header, .lane-corner) {
    box-shadow: -16px 0 var(--calendar-card-pinned-ground, transparent);
  }

  .column-grid.slides.from-right:not(.names-over) > :is(.lane-header, .lane-corner) {
    box-shadow: 16px 0 var(--calendar-card-pinned-ground, transparent);
  }

  /* On its way a day is a layer of its own, and its date can't rise over the band from in there. So the day
     goes over the band with what scrolls under it, the date on a ground of its own, from the week numbers'
     row down to the band's rule, and the names over the days. The lines between the lanes, which pass under
     the band, show through the names' first pixels. */
  .content-container[data-scrolled-under]
    > .column-grid.slides.with-lanes
    > .day-column[style*='will-change'] {
    z-index: 3;
  }

  .content-container[data-scrolled-under]
    > .column-grid.slides.with-lanes[data-pinned]
    > .day-column[style*='will-change']
    .column-day-header::before {
    inset-block: calc(-1 * var(--calendar-card-pinned-week-row-height, 0px)) -1px;
    border-block-end: 1px solid var(--calendar-card-lane-head-rule);
    ${PINNED_GROUND}
    ${PINNED_REACH}
  }

  ha-card.days-slide
    .content-container[data-scrolled-under]
    > .column-grid.slides.with-lanes:not(.names-over)
    > .lane-header {
    z-index: 4;
    clip-path: inset(var(--calendar-card-lane-separator-width) -16px 0);
  }
`;
