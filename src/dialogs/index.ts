/**
 * `dialogs.js`: everything the card opens over the page. The event popover, the day panel, search,
 * the date and time pickers and full size, with the shell they share, and the card's messages, drawn in the same
 * look.
 *
 * None of it draws before somebody presses something, so it is no part of the card's own file: the
 * card fetches it quietly once it has drawn (`utils/dialogs-loader.ts`), beside itself and by a URL
 * it computes, as it does the editor and `todos.js`.
 *
 * What a dialog uses of the card, Lit first of all, is the card's own: the build turns those imports
 * into the kit the loader hands over (`rollup.config.mjs` › `installWithKit`), so nothing here runs a
 * second time and no state is held twice. A test imports the modules as they are.
 */

import '../rendering/day-panel';
import '../rendering/event-popover';
import '../rendering/overlay';
import '../rendering/search-panel';

/**
 * The dialogs this file holds, by a hash of their sources and of the kit they are handed, which the
 * build writes into both files. The card refuses any other, such as one an update left behind.
 */
export const STAMP = 'DIALOGS_STAMP';

export { openDateFieldPicker } from '../rendering/date-field-picker';
export { openTimeFieldPicker } from '../rendering/time-picker';
export { showNotice } from '../rendering/notice';
