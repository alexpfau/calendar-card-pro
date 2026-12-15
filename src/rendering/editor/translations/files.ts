/**
 * The editor languages shipped as files of their own, and how the editor finds one.
 *
 * Each language below is built into `editor-<code>.js` beside `editor.js` (`editor-dev-<code>.js`
 * in a dev build), and the editor imports only the one it is drawn in. US English lives in
 * `../strings.ts` and British English is a small delta built into the editor itself
 * (`./held.ts`), so neither has a file. A card language with no editor translation never asks
 * for one either, which is why this is a list rather than a guess: a request for a file that
 * does not exist costs every such user a 404 on every editor open.
 *
 * The build plugin that writes the files and the editor that reads them cannot disagree about
 * anything but this list, which `check:i18n` reconciles against the JSON files on disk and
 * `check:bundle` against what the build emitted. What a file looks like and how it is checked is
 * shared with the card's own language files (`src/translations/language-file.ts`).
 */

import { siblingFileUrl } from '../../../translations/language-file';

export { keyFingerprint } from '../../../translations/language-file';

/** Lowercase codes of the languages the editor loads on demand. */
export const EDITOR_LANGUAGE_FILES: ReadonlyArray<string> = [
  'de',
  'es',
  'et',
  'eu',
  'it',
  'ja',
  'ko',
  'lt',
  'lv',
  'nb',
  'pl',
  'sk',
  'sv',
];

/**
 * The URL of a language's file, beside the editor and busted with it (`siblingFileUrl`). The
 * build rewrites `./editor-dev-` to the production prefix, as it rewrites the card's
 * `./editor-dev.js`.
 *
 * @param code - Lowercase language code
 * @param editorUrl - The editor module's own URL (`import.meta.url`)
 * @returns The language file's URL
 */
export function languageFileUrl(code: string, editorUrl: string): string {
  return siblingFileUrl(`./editor-dev-${code}.js`, editorUrl);
}
