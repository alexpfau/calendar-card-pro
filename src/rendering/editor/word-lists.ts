/**
 * Word lists as terms: the RegExp source `blocklist`, `allowlist` and Countries To Remove store,
 * read as the plain words and phrases a person typed, and written back from them.
 *
 * DOM-free. Split This Calendar writes its words through these, and a pattern the card cannot
 * compile is flagged at its field through `compiles`, which builds it exactly as the card does.
 */

import { wordPattern } from '../../utils/word-match';

/** The word lists, drawn as one term at a time while their pattern reads as terms. */
export const WORD_LIST_FIELDS: ReadonlySet<string> = new Set([
  'calendar:blocklist',
  'calendar:allowlist',
  'events:location_country_pattern',
]);

/** The characters that mean something in a RegExp source, outside a character class. */
const META = /[\\^$.*+?()[\]{}|]/g;

function nonEmptyTerms(terms: ReadonlyArray<string>): string[] {
  return terms.map((term) => term.trim()).filter(Boolean);
}

/** Whether the draft contains the same terms, in the same order, as the stored pattern. */
export function sameTerms(
  draft: ReadonlyArray<string>,
  terms: ReadonlyArray<string> | undefined,
): boolean {
  const nonEmpty = nonEmptyTerms(draft);
  return nonEmpty.length === terms?.length && nonEmpty.every((term, at) => term === terms[at]);
}

/** Keeps empty draft rows beside the stored terms; a newly added list starts with one row. */
export function shownTerms(
  terms: ReadonlyArray<string>,
  draft: ReadonlyArray<string> | undefined,
  added: boolean,
): ReadonlyArray<string> {
  if (draft !== undefined && sameTerms(draft, terms)) return draft;
  return terms.length === 0 && draft === undefined && added ? [''] : terms;
}

/**
 * One pattern matching any of the terms, each taken literally: escaped, joined with `|`. Terms
 * are trimmed, and an empty one is left out, since it would match every event.
 *
 * @param terms - Words or phrases
 * @returns The pattern; empty for no terms
 */
export function toPattern(terms: ReadonlyArray<string>): string {
  return nonEmptyTerms(terms)
    .map((term) => term.replace(META, '\\$&'))
    .join('|');
}

/** A multiline paste into a single-line pattern is a list of alternatives, not one long word. */
export function pasteAlternatives(text: string): string {
  if (!/[\r\n]/.test(text)) return text;
  return text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .reduce((pattern, line) => {
      const separated = pattern === '' || /(^|[^\\])(?:\\\\)*\|$/.test(pattern) || line[0] === '|';
      return pattern + (separated ? '' : '|') + line;
    }, '');
}

/**
 * The terms a pattern matches, where it is nothing but terms joined with `|`, each written
 * literally or with its metacharacters escaped, as `toPattern` writes them.
 *
 * @param pattern - A stored pattern
 * @returns The terms, none for an empty pattern; undefined for an expression, which stays one
 */
export function fromPattern(pattern: string): ReadonlyArray<string> | undefined {
  // Only an empty pattern is no list: a space is a pattern, and the card applies it.
  if (pattern === '') return [];
  const terms: string[] = [];
  let term = '';
  for (let at = 0; at < pattern.length; at++) {
    const char = pattern[at];
    if (char === '\\') {
      const next = pattern[at + 1];
      // Only an escaped metacharacter is a literal one; `\d` or `\b` is an expression.
      if (next === undefined || !/[\\^$.*+?()[\]{}|/]/.test(next)) return undefined;
      term += next;
      at++;
    } else if (char === '|') {
      terms.push(term);
      term = '';
    } else if (/[\^$.*+?()[\]{}]/.test(char)) {
      return undefined;
    } else {
      term += char;
    }
  }
  terms.push(term);
  // An empty or space-padded alternative matches differently from the words it would read as.
  return terms.every((each) => each !== '' && each === each.trim()) ? terms : undefined;
}

/**
 * A pattern matching whatever either matches. Two plain lists of terms join as one list, so a
 * merged blocklist still reads as words; anything else is joined as written, `a|b`, never grouped,
 * so each alternative keeps the edges `wordPattern` reads for its word boundaries.
 *
 * @param a - A pattern
 * @param b - Another
 * @returns The pattern matching either
 */
export function orPatterns(a: string, b: string): string {
  if (a === '') return b;
  if (b === '') return a;
  const first = fromPattern(a);
  const second = fromPattern(b);
  if (first !== undefined && second !== undefined) {
    return toPattern([...first, ...second.filter((term) => !first.includes(term))]);
  }
  return `${a}|${b}`;
}

/**
 * Whether the card can read a pattern: built exactly as it builds a word list
 * (`utils/word-match.ts` › `wordPattern`), in the entry's `filter_match`. A pattern that throws
 * there is skipped by the card, with only a warning in the browser's console.
 *
 * @param pattern - A stored pattern
 * @param match - The entry's `filter_match`; unset matches anywhere
 * @returns False where the card ignores it
 */
export function compiles(pattern: string, match?: unknown): boolean {
  try {
    wordPattern(pattern, match);
    return true;
  } catch {
    return false;
  }
}
