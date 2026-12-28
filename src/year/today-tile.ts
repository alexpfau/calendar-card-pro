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

/** How much darker than a white card a tile has to show for white letters: under that, dark ones read better. */
export const DARK_FROM = css`0.53`;

/**
 * The letters: white on a tile that hides what is behind it, else the card's own text.
 *
 * How dark a tile shows on a white card comes from its color's opacity and lightness, whose square is
 * about its shade on the screen. White is given that as its own opacity, all or nothing, and mixed over
 * the text's color, which then shows where the white is gone. On a dark card both are light, so either
 * reads. A color that doesn't resolve leaves the letters what they are around the tile.
 */
const INK = css`oklab(
  from
    color-mix(
      in oklab,
      oklab(
          from var(--calendar-card-today-indicator-color) 1 0 0 /
            calc((alpha * (1 - 1.5 * min(l, 0.54) * min(l, 0.54)) - ${DARK_FROM}) * 100)
        )
        99%,
      var(--primary-text-color)
    )
    l a b / 1
)`;

/**
 * The ground leaves a pointer's wash over it. Gated as every relative color is (#731, #742); a browser
 * without them can't tell a see-through color, and has a dark ground behind it for the letters' sake.
 */
export const todayTileStyles = css`
  ${TILES} {
    border-radius: 0.45em;
  }

  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    ${TILES} {
      background-color: ${todayTileFill};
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
