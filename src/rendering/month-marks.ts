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

/** White text on it, and none where the accent is no color: without a tile the text's own is left. */
export const todayTileWhite = css`color-mix(in srgb, #fff 100%, var(--calendar-card-today-indicator-color))`;
