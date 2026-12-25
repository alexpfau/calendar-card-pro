/**
 * `year.js`: the layout Year.
 *
 * Most dashboards never open it, so it is no part of the card's own file: a card fetches it when
 * somebody first opens Year (`utils/year-loader.ts`), beside itself and by a URL it computes, as it
 * does the editor and `todos.js`.
 *
 * What Year uses of the card is the card's own: the build turns those imports into the kit the loader
 * hands over (`scripts/file-kits.mjs`), so no code runs twice and no state is held twice. A test
 * imports the modules as they are.
 */

/**
 * The Year this file holds, by a hash of its sources and of the kit it is handed, which the build
 * writes into both files. The card refuses any other, such as one an update left behind.
 */
export const STAMP = 'YEAR_STAMP';

export { YearEvents } from './events';
export { yearMonths } from './months';
export { planYear } from './plan';
