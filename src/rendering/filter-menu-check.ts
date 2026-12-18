/**
 * How the filter's menu marks what it shows (A41 picked `check`): `box`, a checkbox
 * filled in each profile's color; `check`, the other menus' check first with no fill, tinted
 * toward the theme's primary (A37, `menu-look.ts`); `accent`, that check tinted toward each
 * profile's color. Either check falls back to the menu's text color on a row where its tint would
 * not hold 3:1 (`menu.ts` › `paintMenu`). Under either check a profile's name is bold in its
 * color, held to 3:1 the same way, since an avatar may be a photograph without it. A module of its
 * own, so a test can flip it.
 */

/** The filter menu's marks. */
export type FilterMenuCheck = 'box' | 'check' | 'accent';

/** The marks the filter's menu draws. */
export const FILTER_MENU_CHECK: FilterMenuCheck = 'check';
