/**
 * The one look every menu the card draws shares: the choice menu's (`choice-menu.ts`), the
 * toolbar's (`menu.ts`: the collapsed switcher's, the start group's and the filter's), and the
 * to-do view's (Sort by, the add row's date and time, the title menu). One frame for all of them:
 * a fixed 12px corner, so a theme with rounder cards cannot round a short menu into a capsule, a
 * hairline edge, which forced colors keep where they drop the shadow, and one shadow. The filter
 * and the to-do title menu take the frame alone; the rest take the rows too.
 */

import { css } from 'lit';

/** A menu's edge: the popover's own hairline over a popover, the theme's divider over the card. */
export const MENU_EDGE = css`1px solid var(--pop-edge, var(--divider-color, rgba(0, 0, 0, 0.12)))`;

/** A menu's corners. */
export const MENU_RADIUS = css`12px`;

/** A menu's shadow. */
export const MENU_SHADOW = css`0 8px 24px rgba(0, 0, 0, 0.24)`;

/**
 * The check that marks a chosen row, tinted toward the theme's primary color. Over a popover it
 * is the popover's accent ink (`popover-shell.ts`), over the card the card's (the event ink, with
 * the primary color as its source, in `styles.ts`); each holds 3:1 for a graphic on its surface,
 * and both fall back to the text color where neither is set.
 */
export const MENU_CHECK_INK = css`var(--accent-ink, var(--calendar-card-accent-ink, currentColor))`;
