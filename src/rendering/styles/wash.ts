/**
 * The washes and the focus ring everything that answers a pointer or the keyboard shares: the
 * views' stylesheets, the day panel's and the to-do seams'. The custom properties they read are set
 * at OWN-COLOR WASHES in `styles.ts`.
 */

import { css } from 'lit';

/**
 * The card's wash under a real pointer and while pressed, described at OWN-COLOR WASHES below: one
 * step of the color of what is pointed at, mixed toward the text color, over nothing. What an event
 * draws in its calendar's color, a to-do's row, line and pill in its list's, and every control that
 * rests on nothing of its own in the card's accent: a day that adds, a "+N more", the month's button,
 * a menu's row (`todo-styles.ts`, `todos/styles.ts`), so neighbors answer alike (backlog items 558
 * and 732). Each reads the wash the element it paints sets, or inherits from the card. Beside them
 * the event's keyboard focus ring. Each is a value alone, interpolated where a rule writes it.
 */
export const EVENT_WASH_HOVER = css`var(--calendar-card-wash-hover)`;
export const EVENT_WASH_PRESSED = css`var(--calendar-card-wash-pressed)`;

/**
 * The wash a press lays under everything a day or an hour holds, a to-do's ring among them:
 * described at OWN-COLOR WASHES below.
 */
export const WASH_GROUND = css`var(--calendar-card-wash-ground)`;

/**
 * A wash's color: the color of what is pointed at, `--calendar-card-state-color`, 72% of it mixed
 * into the text color, so a calendar or a list in a very light or a very dark color still answers
 * on any ground (backlog item 732).
 */
export const STATE_INK = css`color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))`;

/**
 * The ink of an icon on a wash of its own color, resting, pointed at and pressed: the accent's ink
 * (`--calendar-card-accent-ink`) with a fifth of the text color in it, which keeps a color near black
 * or white at 3:1 on it too (backlog item 784). A rule that takes it takes the text's own color without
 * `color-mix()`.
 */
export const WASHED_INK = css`color-mix(in oklab, var(--calendar-card-accent-ink) 80%, var(--primary-text-color))`;
export const EVENT_WASH_HOVER_WITHOUT_COLOR_MIX = css`rgba(128, 128, 128, 0.08)`;
export const EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX = css`rgba(128, 128, 128, 0.16)`;
export const EVENT_FOCUS_RING = css`2px solid var(--calendar-card-focus-ring-color)`;
