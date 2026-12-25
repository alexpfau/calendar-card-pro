/**
 * Loads `year.js`, which holds the layout Year (`src/year/index.ts`), when a card first shows it:
 * once per page (`kit-file.ts`), and never before.
 */

import { KitFile } from './kit-file';
import { daysInMonth } from './month-day';
import * as Zone from './zone';
import { LANGUAGE_FILE_TIMEOUT } from '../translations/language-file';
import type * as YearFile from '../year/index';

/**
 * What Year is handed: each import of its modules from a module the card runs, by its own name. The
 * build fails on one that is missing here, that nothing asks for, or that comes from another module
 * than Year names (`scripts/file-kits.mjs`).
 */
const cardKit = () => ({
  daysInMonth,
  at: Zone.at,
  day: Zone.day,
  month: Zone.month,
  year: Zone.year,
});

/** What the file gives back once it is handed the kit. */
export type Year = Pick<typeof YearFile, 'yearMonths'>;

const file = new KitFile<ReturnType<typeof cardKit>, Year>({
  url: './year-dev.js',
  retry: 'year_retry',
  stamp: 'YEAR_STAMP',
  kit: cardKit,
});

/** The file, as a card names it that can't load it. */
export const YEAR_FILE = file.name;

/** Has the file come from somewhere else than its URL, for a test. */
export const setYearImporter: typeof file.importFrom = (use) => file.importFrom(use);

/**
 * The page's Year, once it is loaded.
 *
 * @returns Year, or undefined until then
 */
export const loadedYear = (): Year | undefined => file.given;

/**
 * Loads Year, for a card that shows it. An attempt that brings nothing in time is given up, and the
 * next call makes a new one.
 *
 * @param cardUrl - The card's own URL (`import.meta.url`)
 * @returns Year; rejected where the file can't be loaded
 */
export async function loadYear(cardUrl: string): Promise<Year> {
  const attempt = file.load(cardUrl);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const why = `nothing came in ${LANGUAGE_FILE_TIMEOUT / 1000} seconds`;
      file.giveUp(attempt, why);
      reject(new Error(why));
    }, LANGUAGE_FILE_TIMEOUT);
  });
  try {
    return await Promise.race([attempt, late]);
  } finally {
    clearTimeout(timer);
  }
}
