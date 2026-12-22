import { css } from 'lit';

/** The neutral selection uses the card's text as fill and background as ink. */
export const selectedDayFill = css`var(--primary-text-color)`;
export const selectedDayInk = css`var(--calendar-card-background-color, var(--card-background-color))`;

/** Ink on a filled Today tile where relative colors cannot adjust its background. */
export const todayTileInk = css`var(--text-primary-color, #fff)`;

/** The Month tile's accent, darkened without leaving sRGB so white text remains legible. */
export const todayTileFill = css`oklab(
  from var(--calendar-card-today-indicator-color) calc(l * 0.54 / max(l, 0.54))
    calc(a * 0.54 / max(l, 0.54)) calc(b * 0.54 / max(l, 0.54)) / alpha
)`;
