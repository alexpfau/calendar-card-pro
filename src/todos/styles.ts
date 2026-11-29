/**
 * The to-do surfaces' one stylesheet, built with the card's own css tag from the kit, since
 * `todos.js` carries no Lit of its own. Comments here are stripped from the build like the
 * card's (`rollup.config.mjs` › `stripCssComments`), and `check:docs` reads it beside
 * `rendering/styles.ts` for the theme's documented defaults (Check 24).
 */

import type { CSSResult } from 'lit';

import type { TodoKit } from './kit';

/**
 * The stylesheet, for one kit.
 *
 * @param css - The card's css tag (never quoted in backticks here: the build's comment stripper
 *   reads a backtick after the word as a stylesheet opening)
 * @returns The stylesheet
 */
export function todoStyles(css: TodoKit['lit']['css']): CSSResult {
  return css`
    /* Every to-do surface sizes from its own box, so a long title never widens its column. */
    .todo-surface {
      box-sizing: border-box;
      min-inline-size: 0;
    }
  `;
}
