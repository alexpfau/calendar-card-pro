/**
 * The to-do strings (spec §19.2). `todos.js` holds English, and British English with it, since the
 * two are the same; every other language arrives in the card's language file, which holds the
 * card's strings and the to-do strings together (backlog item 686). The card loads that file before
 * it first draws and hands its to-do table over through the kit (`useTodoLanguages`), so a card
 * with lists asks for nothing more than a card without them. Read and checked here on first use: a
 * table built for other to-do keys is refused, said once, and the language shows its to-dos in
 * English. `src/translations/todos/registry.ts` holds every language, for the tests and the gates.
 */

import en from '../translations/todos/en.json';

/** The to-do strings of one language; a plural set holds the categories its language reaches. */
export type TodoStrings = {
  readonly [K in keyof typeof en]: (typeof en)[K] extends string
    ? string
    : Readonly<Record<string, string>>;
};

/** The to-do keys, in the order a language file's to-do table follows. */
const KEYS = Object.keys(en) as ReadonlyArray<keyof TodoStrings>;

/** Each language's strings `todos.js` holds now, by the lowercase code the card's languages use. */
export const TODO_STRINGS: Record<string, TodoStrings> = { en, 'en-gb': en };

/** Where a language's to-do table comes from: the card, through the kit. */
export interface TodoLanguageSource {
  /** A loaded language's to-do table, as its file holds it, or `undefined` while none has loaded. */
  table(language: string): { readonly k: unknown; readonly s: unknown } | undefined;
  /** The fingerprint the build stamps a table's keys with. */
  fingerprint(keys: ReadonlyArray<string>): string;
  /** Says once why a table could not be used. */
  error(message: string): void;
}

let source: TodoLanguageSource | undefined;

/** Languages whose table was refused, which show their to-dos in English. */
const refused = new Set<string>();

/**
 * Reads languages from the card's language files from now on (`install`), forgetting which
 * tables were refused before.
 *
 * @param next - The card's source, or `undefined` for none
 */
export function useTodoLanguages(next: TodoLanguageSource | undefined): void {
  source = next;
  // A new source is judged afresh.
  refused.clear();
}

/**
 * Whether a value fits the shape English gives its key: a string, or a plural set of strings.
 *
 * @param value - The file's value
 * @param english - English's value
 * @returns True where it fits
 */
function fits(value: unknown, english: unknown): boolean {
  if (typeof english === 'string') return typeof value === 'string';
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>).other === 'string' &&
    Object.values(value).every((each) => typeof each === 'string')
  );
}

/**
 * A language's strings read from its file's to-do table, held from then on. A value the file
 * leaves out (`null`) is English's.
 *
 * @param code - Lowercase card language code
 * @returns The strings, or `undefined` where no table has loaded or it was refused
 */
function fromFile(code: string): TodoStrings | undefined {
  if (!source || refused.has(code)) return undefined;
  const table = source.table(code);
  if (!table) return undefined;
  try {
    if (table.k !== source.fingerprint(KEYS)) {
      throw new Error('the file was built for a different set of strings than todos.js holds');
    }
    const values = table.s;
    if (!Array.isArray(values) || values.length !== KEYS.length) {
      throw new Error('the file holds the wrong number of to-do strings');
    }
    const strings: Record<string, unknown> = { ...en };
    values.forEach((value: unknown, i) => {
      if (value === null) return;
      if (!fits(value, en[KEYS[i]])) {
        throw new Error(`the file's value for ${KEYS[i]} is not shaped like English's`);
      }
      strings[KEYS[i]] = value;
    });
    return (TODO_STRINGS[code] = strings as TodoStrings);
  } catch (error) {
    refused.add(code);
    const detail = error instanceof Error ? error.message : String(error);
    source.error(
      `The to-do strings in '${code}' could not be used (${detail}), so they show in English.`,
    );
    return undefined;
  }
}

/**
 * The to-do strings in a card language: its own, else English, as the card's own strings fall
 * back (`getTranslations`). Never another language's: Serbian Latin refused must not read as the
 * Cyrillic another card loaded.
 *
 * @param language - A card language code, any case
 * @returns The strings
 */
export function todoStrings(language: string): TodoStrings {
  const code = language.toLowerCase();
  return TODO_STRINGS[code] ?? fromFile(code) ?? en;
}
