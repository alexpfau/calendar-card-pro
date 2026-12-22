/**
 * How a calendar's `blocklist` and `allowlist` match (`filter_match`): anywhere in the text, as
 * whole words, or as whole words at the start.
 *
 * One builder for the card and the editor alike, so what the editor previews, flags or splits is
 * what the card keeps: `events.ts` › `filterEventsForEntity`, and in the editor `word-lists.ts` ›
 * `compiles` and `split-review.ts`.
 *
 * A word is letters (`\p{L}`), the marks that accent them (`\p{M}`, so a decomposed é still
 * belongs to its word) and digits (`\p{N}`). A whole-word match never splits one, which is what
 * `\b` cannot say: without the `u` flag it knows only ASCII, so `Caf\b` matches inside "Café".
 * So a boundary is needed only at an edge of the match that is itself such a character: `T` does
 * not match "Tennis", but "UB:" matches "UB:Lunch". Variation selectors are marks too, but end a
 * word: "✈️Flight" holds the word Flight.
 *
 * Safari before 16.4 cannot parse a lookbehind, so the expression asks for a boundary on both
 * sides, consuming the one before the match, and its `test` then looks for the other matches
 * position by position. The card only tests whether a pattern matches, so what it consumes is
 * never read.
 */

import type * as Types from '../config/types';

/**
 * The variation selectors, which `\p{M}` counts as marks: U+FE0F after ✈ asks for the emoji
 * form, and belongs to no word. Without the `v` flag a class cannot subtract them, so the word
 * class looks ahead past them instead.
 */
const SELECTOR = '[\\uFE00-\\uFE0F\\u{E0100}-\\u{E01EF}]';

/** One character of a word: a letter, a mark on one other than a selector, or a digit. */
const WORD_CHAR = `(?:(?!${SELECTOR})[\\p{L}\\p{M}\\p{N}])`;

/** Anything that is not one, or the text's edge, consumed in front of a whole word. */
const BEFORE_WORD = `(?:^|[^\\p{L}\\p{M}\\p{N}]|${SELECTOR})`;

const IS_WORD_CHAR = new RegExp(`^${WORD_CHAR}$`, 'u');
const IS_SELECTOR = new RegExp(`^${SELECTOR}$`, 'u');

/**
 * How far past a match that splits a word `matchesWholeWords` looks for another one from the same
 * start, in code points. Without it each retry reads to the end of the text, which made a long
 * description hundreds of times slower to test.
 */
const RETRY_WINDOW = 256;

/**
 * What lets a pattern see past its match: `$`, a lookahead or a word boundary. Cutting the text
 * for such a pattern would invent an end or hide one, so its retries read to the end.
 */
const READS_AHEAD = /\$|\(\?[=!]|\\[bB]/;

/**
 * The mode a stored `filter_match` reads as: anything but `whole_words` or `start` matches
 * anywhere, as an unset value does.
 *
 * @param value - The stored `filter_match`
 * @returns The mode
 */
export function filterMatchOf(value: unknown): Types.FilterMatch {
  return value === 'whole_words' || value === 'start' ? value : 'anywhere';
}

/**
 * Whether the pattern has a non-empty match that splits no word, tried from every start that is
 * not inside one. Where the match found from a start ends inside a word, that word's ends are
 * excluded and the pattern tried again, so it can still take a shorter or longer one, as `U|UB:`
 * does in "UB:Lunch". A retry reads the text only `RETRY_WINDOW` past that end, unless the
 * pattern can see past its match.
 *
 * @param text - The text searched
 * @param pattern - The stored list, a RegExp source that compiles with the `u` flag
 * @param atStart - Whether only spaces may come before the match
 * @returns Whether there is one
 */
function matchesWholeWords(text: string, pattern: string, atStart: boolean): boolean {
  const group = `(?:${pattern})`;
  if (!new RegExp(group, 'iu').test(text)) return false;

  const points = Array.from(text);
  const offsets = [0];
  for (const point of points) offsets.push(offsets[offsets.length - 1] + point.length);
  const word = points.map((point) => IS_WORD_CHAR.test(point));
  // Before a match, a variation selector ends the word; at its end, it belongs to what it follows
  const startsInside = (k: number) => word[k] === true && word[k - 1] === true;
  const endsInside = (k: number) => {
    let before = k - 1;
    while (before >= 0 && IS_SELECTOR.test(points[before])) before--;
    return word[k] === true && word[before] === true;
  };

  const sticky = new RegExp(group, 'iuy');
  const reach = READS_AHEAD.test(pattern) ? points.length : RETRY_WINDOW;
  const retries = new Map<string, RegExp>();
  const lastStart = atStart ? text.length - text.trimStart().length : text.length;
  for (let k = 0; k < points.length && offsets[k] <= lastStart; k++) {
    if (startsInside(k)) continue;
    let expression = sticky;
    let searched = text;
    let stop = points.length;
    let excluded = '';
    let previous = -1;
    for (;;) {
      expression.lastIndex = offsets[k];
      if (!expression.test(searched)) break;
      let end = k;
      while (offsets[end] < expression.lastIndex) end++;
      if (end > k && !endsInside(end)) return true;
      // A list with unbalanced groups, such as `a)|(b`, can escape the exclusion below
      if (end === previous) break;
      previous = end;

      if (!excluded) {
        stop = Math.min(points.length, end + reach);
        searched = text.slice(0, offsets[stop]);
      }
      let first = end;
      let last = end;
      if (end > k) {
        while (first - 1 > k && endsInside(first - 1)) first--;
        while (last < stop && endsInside(last + 1)) last++;
      }
      // Excluded ends, as counts of the code points left after them
      excluded += `${excluded && '|'}[\\s\\S]{${stop - last},${stop - first}}`;
      let retry = retries.get(excluded);
      if (!retry) {
        retry = new RegExp(`${group}(?!(?:${excluded})$)`, 'iuy');
        retries.set(excluded, retry);
      }
      expression = retry;
    }
  }
  return false;
}

/**
 * The expression a word list is tested with, case-insensitive. Anywhere builds the pattern as the
 * card always has, `new RegExp(pattern, 'i')`; the other two wrap it in Unicode-aware boundaries
 * and add the `u` flag, under which a few hand-written patterns valid before (`\-`, a lone `{`)
 * no longer compile. Only `test` answers for those two: it also finds a match whose edge needs no
 * boundary, which the expression alone does not.
 *
 * @param pattern - The stored list, a RegExp source
 * @param match - The stored `filter_match`
 * @returns The expression
 * @throws SyntaxError where the pattern does not compile in that mode
 */
export function wordPattern(pattern: string, match: unknown): RegExp {
  const mode = filterMatchOf(match);
  if (mode === 'anywhere') return new RegExp(pattern, 'i');
  const lead = mode === 'start' ? '^\\s*' : BEFORE_WORD;
  const expression = new RegExp(`${lead}(?:${pattern})(?!${WORD_CHAR})`, 'iu');
  const bounded = expression.test.bind(expression);
  expression.test = (text) => bounded(text) || matchesWholeWords(text, pattern, mode === 'start');
  return expression;
}
