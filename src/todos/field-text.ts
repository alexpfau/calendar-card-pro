/**
 * A text that is read and the field it is edited in: where a press on the text puts the caret in
 * the field, and what the field's text is as stored. A to-do's row and its notes in `todos.js` read
 * it, and an event's place and notes in the dialogs' file, so it imports nothing of either.
 */

import { graphemes } from './avatar';

/**
 * How far apart, in CSS pixels, two letters' edges can stand and still be drawn side by side:
 * WebKit reads a letter's box in whole pixels.
 */
const BESIDE = 2;

/** Reads which way a text runs from its first letter (`utils/title-words.ts` › `titleDirection`). */
export type Reads = (text: string) => 'ltr' | 'rtl' | undefined;

/** What runs its own way whatever stands beside it: a letter by its script, a digit from the left. */
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Whether the text runs from right to left at a character. A letter and a digit say so themselves:
 * in one line a word can run the other way than the words around it, and each line of notes its own
 * way. Anything else, as a space, a mark or an emoji, runs as the characters before and after it do,
 * read from where they stand.
 *
 * @param char - The character
 * @param rect - Where it stands
 * @param next - Where the one after it in the text stands, if any
 * @param previous - Where the one before it stands, if any
 * @param otherwise - The answer where neither stands beside it
 * @param reads - Reads a text's direction
 * @returns Whether it does
 */
function runsLeft(
  char: string,
  rect: DOMRect,
  next: DOMRect | undefined,
  previous: DOMRect | undefined,
  otherwise: boolean,
  reads: Reads,
): boolean {
  if (LETTER_OR_DIGIT.test(char)) return reads(char) === 'rtl';
  const beside = (left: DOMRect, right: DOMRect) =>
    left.top < right.bottom &&
    right.top < left.bottom &&
    Math.abs(right.left - left.right) < BESIDE;
  if (next?.width) {
    if (beside(rect, next)) return false;
    if (beside(next, rect)) return true;
  }
  if (previous?.width) {
    if (beside(previous, rect)) return false;
    if (beside(rect, previous)) return true;
  }
  return otherwise;
}

/**
 * Whether a line of an element's text begins at its right.
 *
 * @param element - The element
 * @param at - A place on the line, in the element's text
 * @param reads - Reads a text's direction
 * @returns Whether it does
 */
function lineRunsLeft(element: Element, at: number, reads: Reads): boolean {
  const { direction, unicodeBidi } = getComputedStyle(element);
  const text = element.textContent ?? '';
  const line = text.slice(text.lastIndexOf('\n', at - 1) + 1).split('\n', 1)[0];
  return ((unicodeBidi === 'plaintext' && reads(line)) || direction) === 'rtl';
}

/** One character on the line pressed, as a reader counts them: an emoji or an accented letter whole. */
interface Hit {
  readonly char: string;
  /** Where it begins in the caret's count, and in the element's own text. */
  readonly offset: number;
  readonly place: number;
  readonly rect: DOMRect;
  /** Where the characters after and before it stand. */
  readonly next: () => DOMRect | undefined;
  readonly previous: () => DOMRect | undefined;
}

/**
 * The character a point falls on in an element's text, and which side of it: the offset of the
 * caret a press there means, counted in the element's text and never inside a character. A press
 * beside a line means its start or its end, and stays on it: before its line break, and before the
 * space it wraps at. A descendant marked `data-at` starts its count there, so a part drawn from
 * pieces of a longer text, as a board card's note lines are, maps back into that text. Text a
 * screen reader alone reads (`.todo-visually-hidden`) is skipped. Undefined where the point is on
 * no line of the text.
 *
 * @param element - The element pressed
 * @param x - The press, in client pixels
 * @param y - The press, in client pixels
 * @param reads - Reads a line's direction
 * @returns The offset
 */
export function caretOffset(
  element: Element,
  x: number,
  y: number,
  reads: Reads,
): number | undefined {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const line: Hit[] = [];
  let count = 0;
  let place = 0;
  let counted: Element | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const start = place;
    place += node.data.length;
    const parent = node.parentElement;
    if (parent?.closest('.todo-visually-hidden')) continue;
    const marked = parent?.closest<HTMLElement>('[data-at]');
    // A marked part's count starts once: a line with a link in it is several texts.
    if (marked && marked !== counted && element.contains(marked)) {
      counted = marked;
      count = Number(marked.dataset.at);
    }
    const base = count;
    count += node.data.length;
    const text = node;
    const chars = graphemes(text.data);
    const rectAt = (i: number, from: number): DOMRect | undefined => {
      if (!chars[i]) return undefined;
      range.setStart(text, from);
      range.setEnd(text, from + chars[i].length);
      return range.getBoundingClientRect();
    };
    let from = 0;
    chars.forEach((char, i) => {
      const at = from;
      from += char.length;
      const rect = rectAt(i, at)!;
      if (!rect.height || y < rect.top || y > rect.bottom) return;
      line.push({
        char,
        offset: base + at,
        place: start + at,
        rect,
        next: () => rectAt(i + 1, at + char.length),
        previous: () => rectAt(i - 1, at - (chars[i - 1]?.length ?? 0)),
      });
    });
  }
  if (!line.length) return undefined;
  const away = ({ rect }: Hit) => Math.max(rect.left - x, x - rect.right, 0);
  let hit = line.reduce((best, each) => (away(each) < away(best) ? each : best));
  const fromRight = lineRunsLeft(element, hit.place, reads);
  let after: boolean;
  if (away(hit)) {
    after = x > hit.rect.right !== fromRight;
    // Of its own line alone: whole pixels can have two lines share one.
    const { top, bottom } = hit.rect;
    const own = line.filter(({ rect }) => rect.top < bottom - BESIDE && top < rect.bottom - BESIDE);
    hit = own[after ? own.length - 1 : 0];
  } else {
    const { char, rect, next, previous } = hit;
    const center = rect.left + rect.width / 2;
    const rtl = runsLeft(char, rect, next(), previous(), fromRight, reads);
    after = rtl ? x < center : x > center;
  }
  // After its line break, or the space it wraps at, the caret would stand on the next line.
  if (after && /^\s/.test(hit.char)) {
    const next = hit.next();
    after = !/[\r\n]/.test(hit.char) && !(next?.height && next.top >= hit.rect.bottom - BESIDE);
  }
  return hit.offset + (after ? hit.char.length : 0);
}

/**
 * The place in a field's text that a place in the text shown means: before the same letter. The two
 * may differ in their blanks, as a text that is read has no blanks around it and no run of empty
 * lines, and the field may go on after what is shown, as with an event's year. Undefined where their
 * letters differ, as where markup is read without its tags or a replacement is shown.
 *
 * @param shown - The text shown
 * @param at - The place in it
 * @param field - The field's text
 * @returns The place in the field
 */
export function placeInField(shown: string, at: number, field: string): number | undefined {
  const letters = (text: string) => text.replace(/\s+/g, '');
  if (!letters(field).startsWith(letters(shown))) return undefined;
  const before = letters(shown.slice(0, at)).length;
  /** Where the letter of a number stands, the first being 0; the text's end where it has fewer. */
  const letter = (number: number): number => {
    let count = 0;
    for (let i = 0; i < field.length; i++) {
      if (!/\s/.test(field[i]) && count++ === number) return i;
    }
    return field.length;
  };
  if (at < shown.length && !/\s/.test(shown[at])) return letter(before);
  // Beside a blank, as far past the letter before it as there.
  const from = before ? letter(before - 1) + 1 : 0;
  const past = oneBreakEach(shown.slice(0, at).match(/\s*$/)![0]).length;
  return Math.min(from + past, letter(before));
}

/**
 * A text as a field of several lines holds it: each line break one character.
 *
 * @param text - The text
 * @returns It, its breaks as `\n`
 */
export const oneBreakEach = (text: string): string => text.replace(/\r\n?/g, '\n');

/**
 * What a field holds after a change, with its line breaks as they were stored: a field turns every
 * break into `\n`, and nothing is written that nobody changed. Taken back to what is stored, it is
 * that again.
 *
 * @param stored - The text as stored
 * @param was - The text before this change
 * @param typed - What the field holds now
 * @returns The text to store
 */
export function keepLineBreaks(stored: string, was: string, typed: string): string {
  if (typed === oneBreakEach(stored)) return stored;
  if (stored.includes('\r') && !/\r(?!\n)|(?:^|[^\r])\n/.test(stored)) {
    return typed.replace(/\n/g, '\r\n');
  }
  if (!was.includes('\r')) return typed;
  // Breaks of several kinds: those around the change stay.
  const units = was.match(/\r\n|[^]/g) ?? [];
  const same = (i: number, j: number) => oneBreakEach(units[i]) === typed[j];
  const most = Math.min(units.length, typed.length);
  let start = 0;
  while (start < most && same(start, start)) start++;
  let end = 0;
  while (end < most - start && same(units.length - 1 - end, typed.length - 1 - end)) end++;
  return [
    ...units.slice(0, start),
    typed.slice(start, typed.length - end),
    ...units.slice(units.length - end),
  ].join('');
}

/** The room, in CSS pixels, a line pressed needs below its press to be in sight whole. */
const LINE_BELOW = 16;

/**
 * Edits a text in its field: the caret where it is told, in sight, and the lines where they were
 * where the one pressed stays in sight.
 *
 * @param field - The field, drawn
 * @param caret - The caret's place in it
 * @param focus - Gives the field the focus
 * @param was - How far the text was scrolled, and how far down it the press fell
 */
export function editAt(
  field: HTMLInputElement | HTMLTextAreaElement,
  caret: number,
  focus: () => void,
  was?: { readonly top: number; readonly pressed: number },
): void {
  // Before the focus, which brings the caret into sight; set after it, it stays out of sight.
  field.setSelectionRange(caret, caret);
  focus();
  if (was && was.pressed + LINE_BELOW <= field.clientHeight) field.scrollTop = was.top;
}
