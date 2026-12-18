/**
 * How the filter's menu marks what it shows: a switch, one line, in a module of its own so a test
 * can flip it.
 *
 * `FILTER_MENU_CHECK` (A41 picked `check`): `box`, a checkbox filled in each profile's color;
 * `check`, the other menus' check first with no fill, tinted toward the theme's primary (A37,
 * `menu-look.ts`); `accent`, that check tinted toward each profile's color. Either check falls back
 * to the menu's text color on a row where its tint would not hold 3:1 (`menu.ts` › `paintMenu`).
 * Under either check a profile's name is bold, and the calendars and lists in its split regular,
 * all in the text color: a profile's color is the ring on its avatar (A42).
 */

/** The filter menu's marks. */
export type FilterMenuCheck = 'box' | 'check' | 'accent';

/** The marks the filter's menu draws. */
export const FILTER_MENU_CHECK: FilterMenuCheck = 'check';
