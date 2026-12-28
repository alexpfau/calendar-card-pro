/**
 * What editing a to-do in place reads off the row it opens from (backlog item 755): which part of
 * the row a press landed on, and where in that part's text, so the field it opens into takes the
 * caret there; and what an edit changed, written as one `update_item` with only what differs from
 * the to-do as it was when the row opened.
 *
 * Pure but for the layout a press is read against: nothing here holds state.
 */

import { graphemes } from './avatar';
import type { Due } from './due';
import type { TodoKit } from './kit';
import type { DueDraft } from './popover';
import { type Change, sameDue } from './writes';

/** The part of a row a press landed on, and where the caret goes in its field. */
export type EditPart =
  | { readonly kind: 'title'; readonly at: number }
  | { readonly kind: 'notes'; readonly at: number }
  | { readonly kind: 'due' }
  | { readonly kind: 'end' };

/**
 * How far apart, in CSS pixels, two letters' edges can stand and still be drawn side by side:
 * WebKit reads a letter's box in whole pixels.
 */
const BESIDE = 2;

/** Reads which way a text runs from its first letter (`TodoKit.titleDirection`). */
type Reads = TodoKit['titleDirection'];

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
 * The part of a row a press landed on: the title or the notes, with the caret where it was
 * pressed; the due line, where the list keeps dates; anywhere else, or a key, the title's end.
 *
 * @param ev - The press; a key's click has no point (`detail` 0)
 * @param dated - Whether the list keeps dates
 * @param reads - Reads a line's direction
 * @returns The part
 */
export function pressedPart(ev: MouseEvent | undefined, dated: boolean, reads: Reads): EditPart {
  const target = ev?.target as Element | null | undefined;
  if (!ev || ev.detail === 0 || !target?.closest) return { kind: 'end' };
  const title = target.closest('.todo-title');
  if (title) {
    const at = caretOffset(title, ev.clientX, ev.clientY, reads);
    return at === undefined ? { kind: 'end' } : { kind: 'title', at };
  }
  const notes = target.closest('.todo-notes');
  if (notes) {
    const at = caretOffset(notes, ev.clientX, ev.clientY, reads);
    return { kind: 'notes', at: at ?? Number.MAX_SAFE_INTEGER };
  }
  if (dated && target.closest('.todo-meta')) return { kind: 'due' };
  return { kind: 'end' };
}

/** A to-do's title, notes and due as an edit opens and changes them. */
export interface EditValues {
  readonly title: string;
  readonly notes: string;
  readonly due: DueDraft;
}

/** What an edit sends, and what it had to leave as it was. */
export interface EditChange {
  readonly change: Change;
  /** The title was cleared, so it was kept as it was. */
  readonly titleKept: boolean;
}

/**
 * What an edit changed, against the to-do as it was when the row opened, so a field changed
 * elsewhere meanwhile and left alone here is never written back: a title, notes where the list
 * keeps them, and a due where the list keeps one and it is whole (`due` is null where a time the
 * list requires is missing, which leaves the due as it was). A cleared title is never written.
 *
 * @param opened - The to-do as the row opened
 * @param edited - What the row holds
 * @param due - The edited due as the list keeps it; undefined where the due was not changed, and
 *   null where a time the list requires is missing, both of which leave the due as it was
 * @param openedDue - The to-do's due as the row opened
 * @param keepsNotes - Whether the list keeps notes
 * @returns The change
 */
export function editChange(
  opened: EditValues,
  edited: EditValues,
  due: Due | null | undefined,
  openedDue: Due,
  keepsNotes: boolean,
): EditChange {
  const change: { summary?: string; description?: string | null; due?: Due } = {};
  const title = edited.title.trim();
  const titleKept = !title && !!opened.title.trim();
  if (title && title !== opened.title.trim()) change.summary = title;
  const notes = edited.notes.trim();
  if (keepsNotes && notes !== opened.notes.trim()) change.description = notes || null;
  if (due && !sameDue(due, openedDue)) change.due = due;
  return { change, titleKept };
}
