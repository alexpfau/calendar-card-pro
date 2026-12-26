/**
 * How each language words a relative time, as Day.js needs it (`dayjs.ts`).
 *
 * The card holds none but English, which Day.js brings itself. Every other card language's comes in
 * the language's own file, with its strings (`card-language-files.ts`), so a card whose file could
 * not be used writes its relative times in English, as it does everything else.
 *
 * Imports nothing, so holding a language's grammar brings no Day.js along.
 */

/** A Day.js locale cut down to what a relative time takes (`scripts/compact-payloads.mjs`). */
export interface RelativeGrammar {
  /** Day.js's own name for it, which is not always the language's tag. */
  readonly name: string;
  /** Its phrases by unit; several are functions, which Day.js's own types don't say. */
  readonly relativeTime: Readonly<Record<string, string>>;
}

/** The grammars held, by lowercase card language code. */
export const RELATIVE_GRAMMARS: Record<string, RelativeGrammar | undefined> = {};
