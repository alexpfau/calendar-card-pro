/**
 * The card's one rule for the locales it hands `Intl` (`translations/intl-locales.ts`), as
 * `todos.js` reaches it: the very function, handed over in the kit, since nothing outside
 * `src/todos/` may enter this bundle. Every `Intl` call in `todos.js` asks it, as every call in
 * the card does, so a language the browser lacks falls back here as it does everywhere else.
 * `tests/intl-fallback.test.ts` proves it is the card's own once installed.
 */

/** The locales to ask `Intl` for a language: the card's rule, once {@link useIntlLocales} ran. */
export let intlLocales: (language: string) => string[] = () => {
  throw new Error('todos.js formatted before its kit arrived');
};

/**
 * Takes the card's rule from its kit.
 *
 * @param rule - `intlLocales` from the card
 */
export function useIntlLocales(rule: (language: string) => string[]): void {
  intlLocales = rule;
}
