/**
 * How a calendar's `blocklist` and `allowlist` match (`filter_match`): anywhere in the text, as
 * whole words, or as whole words at the start.
 *
 * One builder for the card and the editor alike, so what the editor previews, flags or splits is
 * what the card keeps: `events.ts` › `filterEventsForEntity`, and in the editor `word-lists.ts` ›
 * `compiles` and `split-review.ts`.
 *
 * A word is letters (`\p{L}`), the marks that accent them (`\p{M}`, so a decomposed é still
 * belongs to its word) and digits (`\p{N}`). A whole-word match is one neither side of which
 * touches another such character, which is what `\b` cannot say: without the `u` flag it knows
 * only ASCII, so `Caf\b` matches inside "Café". Variation selectors are marks too, but end a
 * word: "✈️Flight" holds the word Flight. An alternative of the list that visibly begins or ends
 * in a literal character outside words needs no boundary on that side, so "UB:" matches
 * "UB:Lunch". The boundary before a match is consumed rather than looked behind, since Safari
 * before 16.4 cannot parse a lookbehind; the card only tests whether a pattern matches, so what
 * it consumes is never read.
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

/**
 * An escape, a class or one character of a RegExp source; `\p{…}`, `\u{…}`, `\k<…>` whole, and a
 * character with the variation selector that asks for its emoji form, as in "❤️".
 */
const TOKEN =
  /\\(?:[pPu]\{[^}]*\}|k<[^>]*>|[\s\S])|\[(?:\\[\s\S]|[^\\\]])*\]|[^\\[()|]\uFE0F?|[\s\S]/gu;

/** A token that is a literal character other than a letter, mark or digit, such as `#` or `\.`. */
const isLiteralMark = (token: string): boolean =>
  /^(?:\\[^\p{L}\p{M}\p{N}]|[^\p{L}\p{M}\p{N}\\.*+?^$()[\]{}|]\uFE0F?)$/u.test(token);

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

/** A RegExp source's tokens, split at the `|` outside every group and class. */
function alternativesOf(pattern: string): string[][] {
  const alternatives: string[][] = [[]];
  let depth = 0;
  for (const token of pattern.match(TOKEN) ?? []) {
    if (token === '(') depth++;
    // An unclosed class, or unbalanced as `a)|(b` is: one token, so both boundaries stay
    else if (token === '[' || (token === ')' && --depth < 0)) return [[pattern]];
    if (token === '|' && depth === 0) alternatives.push([]);
    else alternatives[alternatives.length - 1].push(token);
  }
  return alternatives;
}

/**
 * The expression a word list is tested with, case-insensitive. Anywhere builds the pattern as the
 * card always has, `new RegExp(pattern, 'i')`; the other two wrap it in Unicode-aware boundaries
 * and add the `u` flag, under which a few hand-written patterns valid before (`\-`, a lone `{`)
 * no longer compile.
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
  const tail = `(?!${WORD_CHAR})`;
  const parts = alternativesOf(pattern).map((tokens) => {
    const [first = '', next = ''] = tokens;
    return {
      text: `(?:${tokens.join('')})`,
      lead: mode === 'start' || !isLiteralMark(first) || /^[?*+{]/.test(next),
      tail: !isLiteralMark(tokens[tokens.length - 1] ?? ''),
    };
  });
  // No alternative begins or ends in punctuation: the whole list takes both boundaries
  if (parts.every((part) => part.lead && part.tail)) {
    return new RegExp(`${lead}(?:${pattern})${tail}`, 'iu');
  }
  // A boundary is written once for every alternative that shares it: repeated before each, the
  // leading one makes a long list many times slower on text that does not match. The order of
  // the alternatives stays, so a backreference's group keeps its number.
  const sharedTail = parts.every((part) => part.tail);
  const runs: { before: string; texts: string[] }[] = [];
  for (const part of parts) {
    const before = part.lead ? lead : '';
    if (runs[runs.length - 1]?.before !== before) runs.push({ before, texts: [] });
    runs[runs.length - 1].texts.push(part.tail && !sharedTail ? part.text + tail : part.text);
  }
  const source = runs.map((run) => `${run.before}(?:${run.texts.join('|')})`).join('|');
  return new RegExp(`(?:${source})${sharedTail ? tail : ''}`, 'iu');
}
