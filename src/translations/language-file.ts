/**
 * What the card's and the editor's language files have in common: where one sits, how it is
 * imported, and how a surface tells a file built for it from one that was not.
 *
 * A language file is a bare module, `export default{v,k,s,…}`, written by the build beside the
 * bundle that reads it (`scripts/compact-payloads.mjs` › `languageFileSource`): `v` is the version
 * it was built with, `k` a fingerprint of the English keys its values follow, and `s` one value
 * per key, by position. The card's files carry the to-do strings as a second table, `t` and `d`,
 * which `todos.js` reads (`todos/strings.ts`). Each surface holds its own English and refuses a
 * file whose stamp is not its own, so a stale, missing or slow file costs a language and never
 * the surface: it draws in English, key by key, and says once why.
 *
 * Imports nothing, so both bundles carry it without pulling anything else along.
 */

/** How long a language file may take before its surface carries on in English. */
export const LANGUAGE_FILE_TIMEOUT = 10_000;

type Importer = (url: string) => Promise<unknown>;

/** A stand-in for `import()`, set only by tests (`setLanguageImporter`). */
let importer: Importer | undefined;

/**
 * The URL of a file beside a bundle, carrying that bundle's query.
 *
 * The bundle's URL carries the card's query (`editor-url.ts`, or the registered resource itself),
 * so copying it here makes the file reload exactly when the card does: `/hacsfiles/**` is cached
 * for a month, and HACS appends `?hacstag=` to the registered resource only. Computed at runtime
 * and imported dynamically, so no emitted file names another statically and the `?hacstag=`
 * duplicate-module trap has nothing to act on.
 *
 * @param file - Relative file name, such as `./editor-dev-de.js`
 * @param bundleUrl - The importing bundle's own URL (`import.meta.url`)
 * @returns The file's URL
 */
export function siblingFileUrl(file: string, bundleUrl: string): string {
  const url = new URL(file, bundleUrl);

  url.search = new URL(bundleUrl).search;

  return url.href;
}

/**
 * A short hash of a table's string keys, in the order a language file's values follow.
 *
 * A language file is a bare list of values, one per English key, so a file built against another
 * key list would put every string in the wrong place. The build stamps this hash into each file
 * and a surface refuses a file whose hash is not its own. `scripts/compact-payloads.mjs` computes
 * the same FNV-1a hash; `tests/editor-language-files.test.ts` holds the two together.
 *
 * @param keys - String keys, in order
 * @returns Eight hex digits
 */
export function keyFingerprint(keys: ReadonlyArray<string>): string {
  const text = keys.join('\n');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Imports a language file, refusing one that does not answer within `LANGUAGE_FILE_TIMEOUT`.
 *
 * The one dynamic import of a language file in either bundle, which the build's Day.js source
 * guard admits by this shape (`validateDayjsUsage`).
 *
 * @param href - From {@link siblingFileUrl}
 * @returns The file's `default` export
 */
export async function importLanguageFile(href: string): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`no answer within ${LANGUAGE_FILE_TIMEOUT / 1000} s`)),
        LANGUAGE_FILE_TIMEOUT,
      );
    });
    const loaded = await Promise.race([
      importer ? importer(href) : import(/* @vite-ignore */ href),
      timeout,
    ]);
    const file = (loaded as { default?: unknown } | null)?.default;
    if (file === null || typeof file !== 'object') throw new Error('the file holds no strings');
    return file;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks a file's stamp: built with this version, for these keys, holding a value for each.
 *
 * @param file - A file's `default` export
 * @param version - The reading surface's version
 * @param keys - The reading surface's keys for this table, in order
 * @param surface - What reads it, for the reason a refusal gives
 * @param fields - Where the table's fingerprint and values sit in the file
 * @returns The table's values
 */
export function stampedValues(
  file: unknown,
  version: string,
  keys: ReadonlyArray<string>,
  surface: string,
  fields: { readonly k: string; readonly s: string } = { k: 'k', s: 's' },
): ReadonlyArray<unknown> {
  const read = file as Record<string, unknown>;
  if (read.v !== version) {
    throw new Error(`the file is from version ${String(read.v)}, ${surface} from ${version}`);
  }
  if (read[fields.k] !== keyFingerprint(keys)) {
    throw new Error(`the file was built for a different set of strings than ${surface} holds`);
  }
  const values = read[fields.s];
  if (!Array.isArray(values) || values.length !== keys.length) {
    throw new Error('the file holds the wrong number of strings');
  }
  return values;
}

/**
 * Swaps how language files are imported. For tests: a test environment cannot import a URL.
 *
 * @param next - The importer to use, or `undefined` for `import()` itself
 * @returns The importer it replaced
 */
export function setLanguageImporter(next: Importer | undefined): Importer | undefined {
  const previous = importer;
  importer = next;
  return previous;
}
