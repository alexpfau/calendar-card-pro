import { css } from 'lit';

/** The neutral selection uses the card's text as fill and background as ink. */
export const selectedDayFill = css`var(--primary-text-color)`;
export const selectedDayInk = css`var(--calendar-card-background-color, var(--card-background-color))`;

/** Ink on a filled Today tile where relative colors cannot adjust its background. */
export const todayTileInk = css`var(--text-primary-color, #fff)`;

/**
 * The Month tile's accent, darkened without leaving sRGB so white text remains legible, and opaque however
 * see-through the accent is: what is behind it may be as light as the text.
 */
export const todayTileFill = css`oklab(
  from var(--calendar-card-today-indicator-color) calc(l * 0.54 / max(l, 0.54))
    calc(a * 0.54 / max(l, 0.54)) calc(b * 0.54 / max(l, 0.54)) / 1
)`;

/**
 * A filled Today tile in a browser without relative colors, which cannot make a see-through accent
 * opaque: the accent goes on its `::before` as it is (`todayTileOver`), and this is the ground that hides the
 * card behind it. It ends two pixels inside, or it would darken the rounded edge of an opaque accent.
 */
export const todayTileUnder = css`
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  padding: 2px;
  background: #000 content-box;
`;

/** The accent over that ground, with the wash a pointer gives the tile. */
export const todayTileOver = css`
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  corner-shape: inherit;
  background-color: var(--calendar-card-today-indicator-color);
  background-image: inherit;
  content: '';
`;

/** White text on it, and none where the accent is no color: without a tile the text's own is left. */
export const todayTileWhite = css`color-mix(in srgb, #fff 100%, var(--calendar-card-today-indicator-color))`;
