/**
 * How the filter's menu marks what it shows, and whether it colors its names: two switches, one
 * line each, in a module of their own so a test can flip them.
 *
 * `FILTER_MENU_CHECK` (A41 picked `check`): `box`, a checkbox filled in each profile's color;
 * `check`, the other menus' check first with no fill, tinted toward the theme's primary (A37,
 * `menu-look.ts`); `accent`, that check tinted toward each profile's color. Either check falls back
 * to the menu's text color on a row where its tint would not hold 3:1 (`menu.ts` › `paintMenu`).
 * Under either check a profile's name is bold, and the calendars and lists in its split regular.
 *
 * `FILTER_MENU_COLORED_NAMES` (pending): under the checks, a profile's name and the calendars and
 * lists in its split drawn in the profile's color, since an avatar may be a photograph without it,
 * each held to 3:1 on its row the same way. Off, they are in the text color.
 */

/** The filter menu's marks. */
export type FilterMenuCheck = 'box' | 'check' | 'accent';

/** The marks the filter's menu draws. */
export const FILTER_MENU_CHECK: FilterMenuCheck = 'check';

/** Whether the filter's menu draws its profiles' names and their members in the profile's color. */
export const FILTER_MENU_COLORED_NAMES: boolean = false;
