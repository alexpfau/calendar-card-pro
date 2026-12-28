/**
 * Today's tile in Year: today's date over the Planner, the name of its month in every mode, and "Today"
 * in Dates. One ground and one ink for all of them.
 */

import { css } from 'lit';

import { todayTileFill, todayTileInk } from '../rendering/month-marks';

const TILES = css`.year-date.today > b,
  .current > .year-name > b,
  .current > .year-name > .year-month-name > b,
  .current > .columns-name > b,
  .current > .columns-name > .year-month-name > b,
  .year-dates-word.year-dates-now,
  .year-item-today`;

/** The accent as Month's tile darkens it, hiding what is behind it, so light letters read on it however see-through it is. */
const GROUND = css`oklab(from ${todayTileFill} l a b / 1)`;

/** Month's letters, which go with the accent: without a color there is no tile, and they are the text's own. */
const INK = css`color-mix(
  in srgb,
  ${todayTileInk} 100%,
  var(--calendar-card-today-indicator-color)
)`;

/**
 * The ground leaves a pointer's wash over it. Gated as every relative color is (#731, #742); a browser
 * without them has the plain accent over a black ground.
 */
export const todayTileStyles = css`
  ${TILES} {
    border-radius: 0.45em;
  }

  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    ${TILES} {
      background-color: ${GROUND};
      color: ${INK};
    }
  }

  @supports not (
    (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))
  ) {
    ${TILES} {
      background-color: #000;
      background-image: linear-gradient(
        var(--calendar-card-today-indicator-color),
        var(--calendar-card-today-indicator-color)
      );
      color: ${todayTileInk};
    }
  }
`;
