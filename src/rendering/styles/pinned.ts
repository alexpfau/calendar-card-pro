/**
 * The ground under everything that stays in place while the events area scrolls (backlog item 928).
 */

import { css } from 'lit';

/** What a pinned box paints under its own content: nothing until something has scrolled under it. */
// prettier-ignore
export const PINNED_GROUND = css`background-color: var(--calendar-card-pinned-ground, transparent);`;

/**
 * The first two pixels under a pinned row, which take its ground too. The row's foot and the start
 * of the fade under it are each rounded to the screen's own pixels, and where the two part, by a
 * pixel as a rule and by nearly two on a screen of 1.25 or 2.625 to one, what scrolls would show
 * between them, unfaded. The fade is all but clear there, so nobody sees the ground.
 * For a row that stands at the edge whenever something is under it: one that also moves with the rest
 * would cover the focus ring right under it.
 */
// prettier-ignore
export const PINNED_REACH = css`box-shadow: 0 2px var(--calendar-card-pinned-ground, transparent);`;

/**
 * The ground of what covers rows at rest too, with nothing scrolled: the card's own background, or
 * where that is see-through the opaque color it comes to over the page (surface.ts, groundCovers).
 * The other two draw nothing, having no line to color: they have the browser resolve the page's
 * color and the text's, however a theme writes them, for groundCovers to read.
 */
// prettier-ignore
export const OPAQUE_GROUND = css`background: var(--calendar-card-cover-ground, var(--calendar-card-background-color, var(--card-background-color)));
    column-rule-color: var(--calendar-card-ground-under, var(--primary-background-color, transparent));
    text-decoration-color: var(--primary-text-color);`;

/** The pinned ground, switched on. */
// prettier-ignore
const GROUND_ON = css`--calendar-card-pinned-ground: var(
      --calendar-card-ground,
      var(--calendar-card-background-color, var(--card-background-color))
    );`;

/** Where it goes on. */
export const pinnedGroundStyles = css`
  /* ----- Pinned ground -----

     A row or a column that stays while the rest scrolls has to hide what passes under it, and a
     theme for a wallpaper makes the card's own background see-through. So the ground is one opaque
     color: the one the card is painted in, over the theme's page color where that is see-through, as
     the card's menus are (surface.ts). The scroller reads it off the card and writes it here
     (edge-fade.ts, --calendar-card-ground); until it has, the ground is the card's own background.

     It goes on only while something is scrolled under it, or a see-through card at rest would
     show a solid strip: the events area carries data-scrolled-under while some of it lies past its
     top and data-scrolled-beside while some lies past its start, and the list beside a small month
     marks the one day whose name stays over its rows (month-days.ts). What a box inside a pinned one
     draws, a corner's strip or a date's tail, takes the ground from it. */
  .content-container[data-scrolled-under] .grid-head[data-pinned='alone'],
  .content-container[data-scrolled-under] .grid-allday-row[data-pinned],
  .content-container[data-scrolled-under] .column-grid[data-pinned] .column-day-header,
  .content-container[data-scrolled-under] .column-grid[data-pinned] > .lane-band,
  .content-container[data-scrolled-under] .column-grid[data-pinned] > .lane-corner,
  .content-container[data-scrolled-under] .lane-heads[data-pinned],
  .content-container[data-scrolled-under]
    .month-container:not(.month-narrow)
    > .month-weekdays[data-pinned],
  .month-days-day[data-pinned] .month-day-list-heading,
  .content-container[data-scrolled-beside] .grid-axis,
  .content-container[data-scrolled-beside] .axis-pinned > .grid-head::before,
  .content-container[data-scrolled-beside] .axis-pinned > .grid-allday-row::before,
  .content-container[data-scrolled-beside] .column-grid > .lane-header,
  .content-container[data-scrolled-beside] .column-grid > .lane-corner,
  .content-container[data-scrolled-beside] .lane-heads > .lane-corner,
  .content-container[data-scrolled-beside] .lane-day > .date-column {
    ${GROUND_ON}
  }

  /* The buttons beside that name go by it too. A rule of its own, since a browser without :has()
     drops a whole list for it; there they have their ground at rest as well. */
  .month-under:has(> .month-side .month-days-day[data-pinned]) > .month-foot {
    ${GROUND_ON}
  }

  @supports not selector(:has(a)) {
    .month-foot {
      ${GROUND_ON}
    }
  }
`;
