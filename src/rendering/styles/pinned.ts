/**
 * The ground under everything that stays in place while the events area scrolls (backlog item 928).
 */

import { css } from 'lit';

/** What a pinned box paints under its own content: nothing until something has scrolled under it. */
// prettier-ignore
export const PINNED_GROUND = css`background-color: var(--calendar-card-pinned-color, transparent);
    background-image: var(--calendar-card-pinned-ground, none);`;

/** The ground itself, and where it goes on. */
export const pinnedGroundStyles = css`
  /* ----- Pinned ground -----

     A row or a column that stays while the rest scrolls has to hide what passes under it, and a
     theme for a wallpaper makes the card's own background see-through. So the ground is opaque: the
     card's background, over the theme's page color, over the system's, as the card's menus are laid
     (surface.ts). A card that is not see-through shows the first of the three alone, the color
     ha-card paints. The theme's are registered as colors (registerGroundColors), so a background
     that is no color, a gradient above all, counts as none and leaves the page's.

     It goes on only while something is scrolled under it, or a see-through card at rest would
     show a solid strip: the events area carries data-scrolled-under while some of it lies past its
     top and data-scrolled-beside while some lies past its start (edge-fade.ts), and the list
     beside a small month marks the one day whose name stays over its rows (month-days.ts). What a box
     inside a pinned one draws, a corner's strip or a date's tail, takes the ground from it. Forced
     colors draw no gradient, so there the system's color under it is the ground. */
  ha-card {
    --calendar-card-ground-card: var(
      --calendar-card-background-color,
      var(--card-background-color)
    );
    --calendar-card-ground-page: var(--primary-background-color);
    --calendar-card-ground:
      linear-gradient(var(--calendar-card-ground-card, transparent) 0 0),
      linear-gradient(var(--calendar-card-ground-page, transparent) 0 0),
      linear-gradient(Canvas 0 0);
  }

  /* Full size, the card lies over the window's own coat (overlay.ts), so its ground has that too and
     nothing pinned stands out from the card around it. */
  :host([in-overlay]) ha-card {
    --calendar-card-ground-window: var(--ha-card-background, var(--card-background-color, #fff));
    --calendar-card-ground:
      linear-gradient(var(--calendar-card-ground-card, transparent) 0 0),
      linear-gradient(var(--calendar-card-ground-window, transparent) 0 0),
      linear-gradient(var(--calendar-card-ground-page, transparent) 0 0),
      linear-gradient(Canvas 0 0);
  }

  @media (forced-colors: active) {
    ha-card,
    :host([in-overlay]) ha-card {
      --calendar-card-ground-card: Canvas;
      --calendar-card-ground: none;
    }
  }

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
    --calendar-card-pinned-color: var(--calendar-card-ground-card);
    --calendar-card-pinned-ground: var(--calendar-card-ground);
  }
`;
