/**
 * A Month line's title keeps six characters (backlog item 821): where a line one line high is too
 * narrow for its avatar, its tags and six characters of its title, the tags give way first, then
 * the avatar. A title shorter than six characters keeps all of it.
 *
 * Only lines that lead with an avatar or a tag are marked for it (`data-gives-way`); every other
 * line is never read or written. Reads every line, then writes every line, twice at most, so a
 * pass forces layout twice whatever the number of lines.
 */

import { inlineContentBox } from './content-box';

/** Marks a line that leads with an avatar or a tag. */
export const GIVES_WAY = 'data-gives-way';

/** What a line has given way: `tag`, its tags; `all`, its tags and its avatar. */
export const GIVEN = 'data-given';

/** Characters a title keeps before anything ahead of it gives way. */
export const TITLE_KEEPS = 6;

/** Rounding a measurement can carry. */
const SLACK = 0.5;

type GraphemeSegmenter = { segment(text: string): Iterable<{ index: number }> };

const Segmenter = (
  Intl as unknown as {
    Segmenter?: new (locales?: string, options?: { granularity: 'grapheme' }) => GraphemeSegmenter;
  }
).Segmenter;
const GRAPHEMES = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;

/**
 * Where a text's first `count` characters end, as a reader counts them.
 *
 * @param text - The text
 * @param count - How many
 * @returns The offset after them; the text's length for a shorter text
 */
function offsetAfter(text: string, count: number): number {
  if (GRAPHEMES) {
    let seen = 0;
    for (const { index } of GRAPHEMES.segment(text)) {
      if (seen === count) return index;
      seen++;
    }
    return text.length;
  }
  return Array.from(text).slice(0, count).join('').length;
}

/**
 * How wide a title's first six characters are, or all of it where it is shorter.
 *
 * @param title - The title's element
 * @returns The width, in pixels; 0 where it holds no text
 */
function keptWidth(title: Element): number {
  // Lit's markers are comments beside the text, so the text is looked for among them.
  const node = Array.from(title.childNodes).find(
    (child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? '') !== '',
  );
  if (node === undefined) return 0;
  const text = node.textContent ?? '';
  if (text === '') return 0;
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, offsetAfter(text, TITLE_KEEPS));
  return range.getBoundingClientRect().width;
}

/**
 * Whether a line's title shows less than it keeps.
 *
 * @param line - The line
 * @returns True where it does
 */
function titleSqueezed(line: Element): boolean {
  const title = line.querySelector(':scope > .month-line-title');
  if (title === null) return false;
  return inlineContentBox(title).width + SLACK < keptWidth(title);
}

/**
 * Gives way on every marked line under a root as far as its title needs.
 *
 * @param root - The card's root
 */
export function fitMonthLineLabels(root: ParentNode): void {
  const lines = Array.from(root.querySelectorAll(`.month-line[${GIVES_WAY}]`));
  if (lines.length === 0) return;
  for (const line of lines) line.removeAttribute(GIVEN);
  const squeezed = lines.filter(
    (line) => line.querySelector('.label-tag, .row-avatar') !== null && titleSqueezed(line),
  );
  if (squeezed.length === 0) return;
  for (const line of squeezed) {
    line.setAttribute(GIVEN, line.querySelector('.label-tag') === null ? 'all' : 'tag');
  }
  const still = squeezed.filter(
    (line) => line.getAttribute(GIVEN) === 'tag' && titleSqueezed(line),
  );
  for (const line of still) line.setAttribute(GIVEN, 'all');
}
