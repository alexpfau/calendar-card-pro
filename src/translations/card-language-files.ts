/**
 * Loads a card language from its own file, once per page (backlog item 686).
 *
 * The card holds English, and British English with it, since the two tables are the same. Every
 * other card language is built into `calendar-card-pro-<code>.js` beside the card, holding the
 * card's strings, the to-do strings and how Day.js words a relative time in it, and the card
 * imports only the language it is drawn in. Its first draw waits for that file under the same hold as `todos.js`
 * (`FIRST_PAINT_HOLD`), so a German card appears once, in German.
 *
 * A file is used only when it was built with this card: the same version and the same string keys
 * in the same order, for each of its two tables (`language-file.ts`). The card checks its own
 * table here; `todos.js` checks the to-do table when it reads it (`todos/strings.ts`). A file left
 * behind by an earlier version, a 404, a network failure or a file that never answers all end the
 * same way, in a card that works in English and one console line saying why.
 */

import { CARD_LANGUAGES } from './language-codes';
import { importLanguageFile, keyFingerprint, siblingFileUrl, stampedValues } from './language-file';
import enTranslations from './languages/en.json';
import { type CardTranslations, TRANSLATIONS } from './localize';
import { RELATIVE_GRAMMARS, type RelativeGrammar } from './relative-grammar';
import * as Constants from '../config/constants';
import * as Logger from '../utils/logger';

/** Card languages the card holds itself, and so ships no file for. */
export const BUILT_IN_CARD_LANGUAGES: ReadonlyArray<string> = ['en', 'en-gb'];

/** Lowercase codes of the card languages loaded from a file of their own. */
export const CARD_LANGUAGE_FILES: ReadonlyArray<string> = CARD_LANGUAGES.filter(
  (code) => !BUILT_IN_CARD_LANGUAGES.includes(code),
);

/** The card's own keys, in the order a file's card table follows. */
const CARD_KEYS = Object.keys(enTranslations) as ReadonlyArray<keyof CardTranslations>;

/** A language file's to-do table, which `todos.js` checks against its own keys and reads. */
export interface TodoLanguageTable {
  readonly k: unknown;
  readonly s: unknown;
}

/** Each loaded language's to-do table, as its file holds it. */
const todoTables = new Map<string, TodoLanguageTable>();

/** Languages whose file has been dealt with, loaded or not. */
const settled = new Set<string>();

/** Loads under way, by language. */
const pending = new Map<string, Promise<void>>();

/**
 * The URL of a language's file, beside the card and busted with it (`siblingFileUrl`). The build
 * rewrites `calendar-card-pro-dev` to the production name, as it rewrites the card's element name.
 *
 * @param code - Lowercase language code
 * @param cardUrl - The card module's own URL (`import.meta.url`)
 * @returns The language file's URL
 */
export function cardLanguageFileUrl(code: string, cardUrl: string): string {
  return siblingFileUrl(`./calendar-card-pro-dev-${code}.js`, cardUrl);
}

/**
 * Whether the card can draw in a language now.
 *
 * @param language - Effective language code
 * @returns False only while the language's file is still to be settled
 */
export function cardLanguageReady(language: string): boolean {
  const code = language.toLowerCase();
  return (
    !CARD_LANGUAGE_FILES.includes(code) ||
    Object.prototype.hasOwnProperty.call(TRANSLATIONS, code) ||
    settled.has(code)
  );
}

/**
 * Loads a language's file, unless it is ready already.
 *
 * Never rejects: a file that cannot be used is reported once and the language settles anyway, in
 * English. Settled for good, as the editor's are: a reload asks again.
 *
 * @param language - Effective language code
 * @param cardUrl - The card module's own URL
 * @returns Settles once the language is ready
 */
export function loadCardLanguage(
  language: string,
  cardUrl: string = import.meta.url,
): Promise<void> {
  const code = language.toLowerCase();
  if (cardLanguageReady(code)) return Promise.resolve();

  let load = pending.get(code);
  if (load === undefined) {
    load = fetchLanguage(code, cardUrl).finally(() => {
      settled.add(code);
      pending.delete(code);
    });
    pending.set(code, load);
  }
  return load;
}

/**
 * Imports a language's file and holds its strings, or reports why it could not.
 *
 * @param code - Lowercase language code
 * @param cardUrl - The card module's own URL
 * @returns Settles when done, never rejecting
 */
async function fetchLanguage(code: string, cardUrl: string): Promise<void> {
  const url = cardLanguageFileUrl(code, cardUrl);
  try {
    const file = await importLanguageFile(url);
    const table = decodeCardLanguageFile(file);
    RELATIVE_GRAMMARS[code] = relativeGrammarOf(file);
    TRANSLATIONS[code] = table;
    const todos = file as { t?: unknown; d?: unknown };
    todoTables.set(code, { k: todos.t, s: todos.d });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    Logger.error(
      `The card's '${code}' strings could not be used (${detail}), so it shows English. ` +
        `Reinstalling the card in HACS restores ${url.split('?')[0]}`,
    );
  }
}

/**
 * Reads a language file's card table, refusing one built for another card. A value the file
 * leaves out (`null`) is English's.
 *
 * @param file - The file's `default` export
 * @param version - The card's version
 * @returns The language's whole table
 */
export function decodeCardLanguageFile(
  file: unknown,
  version: string = Constants.VERSION.CURRENT,
): CardTranslations {
  const values = stampedValues(file, version, CARD_KEYS, 'the card');
  const table: Record<string, unknown> = { ...enTranslations };
  values.forEach((value, i) => {
    if (value === null) return;
    const english = enTranslations[CARD_KEYS[i]] as unknown;
    const fits = Array.isArray(english)
      ? Array.isArray(value) &&
        value.length === english.length &&
        value.every((each) => typeof each === 'string')
      : typeof value === 'string';
    if (!fits) throw new Error(`the file's value for ${CARD_KEYS[i]} is not shaped like English's`);
    table[CARD_KEYS[i]] = value;
  });
  return table as unknown as CardTranslations;
}

/** The phrases Day.js words a relative time with, by its own names for them. */
const RELATIVE_PHRASES = [
  ...['future', 'past', 's', 'm', 'mm', 'h', 'hh'],
  ...['d', 'dd', 'M', 'MM', 'y', 'yy'],
];

/**
 * How a language file words a relative time.
 *
 * @param file - The file's `default` export
 * @returns The grammar Day.js is handed
 */
function relativeGrammarOf(file: unknown): RelativeGrammar {
  const grammar = (file as { r?: Partial<RelativeGrammar> | null }).r;
  const words = grammar?.relativeTime as Partial<Record<string, unknown>> | null | undefined;
  // Day.js calls what is no text, so a phrase that is missing would stop the draw.
  const complete = RELATIVE_PHRASES.every((phrase) =>
    ['string', 'function'].includes(typeof words?.[phrase]),
  );
  if (typeof grammar?.name !== 'string' || !complete) {
    throw new Error('the file does not say how to word every relative time');
  }
  return grammar as RelativeGrammar;
}

/**
 * A loaded language's to-do table, unread: `todos.js` holds the to-do keys and checks it.
 *
 * @param language - Effective language code
 * @returns The table, or `undefined` while none has loaded for the language
 */
export function todoLanguageTable(language: string): TodoLanguageTable | undefined {
  return todoTables.get(language.toLowerCase());
}

export { keyFingerprint };

/**
 * Forgets a language, as though its file had never been asked for. For tests.
 *
 * @param language - Language code
 */
export function forgetCardLanguage(language: string): void {
  const code = language.toLowerCase();
  settled.delete(code);
  pending.delete(code);
  todoTables.delete(code);
  delete TRANSLATIONS[code];
  delete RELATIVE_GRAMMARS[code];
}
