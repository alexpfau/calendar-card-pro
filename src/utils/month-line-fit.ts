/**
 * A one-line Month or Grid entry's title keeps six characters (backlog item 821): where an entry one line
 * high is too narrow for its avatars, its labels and six characters of its title, the tags give way
 * first, then the avatars, a to-do's faces among them, and the icon and picture labels together
 * (A24). Labels of words stay. A title shorter than six characters keeps all of it; a longer one
 * cut short keeps room for its "…" too.
 *
 * Only lines that lead with an avatar, a tag or an icon or picture label are marked for it
 * (`data-gives-way`); every other line is never read or written. Reads every line, then writes
 * every line, twice at most, so a pass forces layout twice whatever the number of lines.
 *
 * Every width is compared in the line's own pixels (backlog item 892). A line's boxes are read in
 * the page's, which a transform on an ancestor scales, while its text is measured in its own; the
 * full-size overlay grows in from a tenth of its size, and a card drawn while it did gave way on
 * every line, which nothing measured again, since a transform resizes nothing.
 */

import { inlineContentBox, pageScale } from './content-box';

/** Marks a line that leads with an avatar or a tag. */
export const GIVES_WAY = 'data-gives-way';

/** What a line has given way: `tag`, its tags; `all`, its tags, its avatars and its icon labels. */
export const GIVEN = 'data-given';

/** What a Grid marker gives up after that, for a title that scrolls (`todos/marker-fit.ts`). */
const YIELDS = 'data-yields';

/** Set on a narrow month's 1st whose month stands over its number (`fitNarrowFirsts`). */
const STACKED = 'data-stacked';

/** What gives way on a line, at either step. */
const GIVES = '.label-tag, .row-avatar, .label-icon, .label-image';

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
export const GRAPHEMES = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;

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
 * The title an entry keeps six characters of: a Month line's, a Month or Grid bar's, or a Grid
 * to-do pill's. A Grid bar holds its labels inside its title, which are measured apart.
 */
const TITLE = ':scope > .month-line-title, :scope .grid-banner-title, :scope > .todo-grid-title';

/** Labels drawn inside a title, which take none of its characters' room. */
const INNER_LABEL = '.grid-banner-label';

/** A canvas to measure text on, made once; null where the browser has none. */
let measure: CanvasRenderingContext2D | null | undefined;

/**
 * Text's width in an element's font, from the text rather than its layout: WebKit measures a range
 * across a title cut by its ellipsis only as far as the glyphs it still draws, so a title cut to
 * three characters measured its first six as three and never gave way.
 *
 * @param text - The text
 * @param element - The element whose font it is drawn in
 * @returns The width, in the element's own pixels, or undefined where nothing can measure it
 */
export function textWidth(text: string, element: Element | null): number | undefined {
  if (measure === undefined) {
    try {
      measure = document.createElement('canvas').getContext('2d');
    } catch {
      measure = null;
    }
  }
  if (!measure || element === null) return undefined;
  const style = getComputedStyle(element);
  const font =
    style.font || `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if (!font.trim()) return undefined;
  measure.font = font;
  const spacing = Number.parseFloat(style.letterSpacing);
  const extra = Number.isFinite(spacing) ? spacing * Array.from(text).length : 0;
  return measure.measureText(text).width + extra;
}

/**
 * The width of a text node's start as laid out, where no canvas can measure it.
 *
 * @param node - The text node
 * @param end - The offset its start ends at
 * @returns The width, in the page's pixels
 */
function rangeWidth(node: Node, end: number): number {
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, end);
  return range.getBoundingClientRect().width;
}

/**
 * How wide a title's first six characters are, or all of it where it is shorter; a seventh's worth
 * more where the title is cut short, for its "…".
 *
 * @param title - The title's element
 * @param scale - The line's page pixels per pixel of its own (`pageScale`)
 * @returns The width, in the line's own pixels; 0 where it holds no text
 */
function keptWidth(title: Element, scale: number): number {
  // Lit's markers are comments beside the text, so the text is looked for among them, and in a
  // bar's own title span, past the labels a bar holds inside its title.
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (
    node !== null &&
    ((node.textContent ?? '').trim() === '' || node.parentElement?.closest(INNER_LABEL))
  ) {
    node = walker.nextNode();
  }
  if (node === null) return 0;
  const text = node.textContent ?? '';
  if (text === '') return 0;
  const end = offsetAfter(text, TITLE_KEEPS);
  const width = textWidth(text.slice(0, end), node.parentElement) ?? rangeWidth(node, end) / scale;
  // Words that scroll carry the title's own overflow with them as they move; their width stays.
  const words = title.querySelector<HTMLElement>('.event-title-scroll');
  const cut = end < text.length && (words?.offsetWidth ?? title.scrollWidth) > title.clientWidth;
  return cut ? (width * (TITLE_KEEPS + 1)) / TITLE_KEEPS : width;
}

/**
 * Whether a line's title shows less than it keeps.
 *
 * @param line - The line
 * @returns True where it does
 */
function titleSqueezed(line: Element): boolean {
  const title = line.querySelector(TITLE);
  if (title === null) return false;
  const scale = pageScale(line);
  const labels = Array.from(title.querySelectorAll(INNER_LABEL)).reduce(
    (sum, label) => sum + label.getBoundingClientRect().width,
    0,
  );
  return (inlineContentBox(title).width - labels) / scale + SLACK < keptWidth(title, scale);
}

/**
 * Gives way on every marked line under a root as far as its title needs.
 *
 * @param root - The card's root
 */
export function fitMonthLineLabels(root: ParentNode): void {
  const lines = Array.from(root.querySelectorAll(`[${GIVES_WAY}]`));
  if (lines.length === 0) return;
  // What a Grid marker gave up after this (`todos/marker-fit.ts`) is set aside while its title is
  // measured, so the answer is the same whatever that was, and put back: it is fitted again only
  // where its day has changed, and until then stands inside its day.
  const yielded = lines.map((line) => line.getAttribute(YIELDS));
  for (const line of lines) {
    line.removeAttribute(GIVEN);
    line.removeAttribute(YIELDS);
  }
  giveWay(lines);
  lines.forEach((line, index) => {
    const was = yielded[index];
    if (was !== null) line.setAttribute(YIELDS, was);
  });
}

/** Marks what each line gives way: its tags, then its avatars and icon labels too. */
function giveWay(lines: readonly Element[]): void {
  const squeezed = lines.filter(
    (line) => line.querySelector(GIVES) !== null && titleSqueezed(line),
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

/** The room a 1st keeps clear in its day, in all, in CSS pixels. */
const FIRST_CLEAR = 2;

/** The fewest characters of a month's name that still name it. */
const FIRST_KEEPS = 2;

/**
 * As much of a month's name as fits over its number: whole, else cut a character at a time, and
 * none of it where less than two would be left.
 *
 * @param name - The card's short name of the month
 * @param room - The width it has
 * @param width - Measures a text as it is drawn there
 * @returns What fits
 */
function monthOver(name: string, room: number, width: (text: string) => number): string {
  if (width(name) <= room) return name;
  for (let count = Array.from(name).length - 1; count >= FIRST_KEEPS; count--) {
    const cut = name.slice(0, offsetAfter(name, count));
    if (cut !== name && width(cut) <= room) return cut;
  }
  return '';
}

/**
 * Stacks a narrow month's 1sts, the month over the number, where "Jan 1" is wider than its day; side
 * by side everywhere else. A month draws both of its 1sts one way, each clear of its day's edges, and
 * a name too wide even over its number is cut to what fits, or left out.
 *
 * Measured from the texts and their fonts rather than from the boxes, so a card whose days, fonts and
 * months are what they were is left alone: nothing is written, and nothing laid out again for it.
 *
 * @param root - The card's root
 */
export function fitNarrowFirsts(root: ParentNode): void {
  const firsts = Array.from(root.querySelectorAll<HTMLElement>('.month-narrow .day.month-first'));
  if (firsts.length === 0) return;
  const rooms = firsts.map((first) => {
    const day = first.closest<HTMLElement>('.month-day');
    return day && day.offsetWidth > 0 ? day.offsetWidth - FIRST_CLEAR : Infinity;
  });
  const stacked = firsts.some((first, index) => {
    const text = first.textContent ?? '';
    return (textWidth(text, first) ?? 0) > rooms[index];
  });
  firsts.forEach((first, index) => {
    const over = first.querySelector<HTMLElement>('.month-first-over');
    if (stacked && over) {
      const name = monthOver(
        over.dataset.month ?? '',
        rooms[index],
        (text) => textWidth(text, over) ?? 0,
      );
      if (over.dataset.drawn !== name) over.dataset.drawn = name;
    }
    if (first.hasAttribute(STACKED) !== stacked) first.toggleAttribute(STACKED, stacked);
  });
}
