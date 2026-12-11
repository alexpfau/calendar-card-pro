/**
 * What editing a to-do in place reads off the row it opens from (backlog item 755): which part of
 * the row a press landed on, and where in that part's text, so the field it opens into takes the
 * caret there; and what an edit changed, written as one `update_item` with only what differs from
 * the to-do as it was when the row opened.
 *
 * Pure but for the layout a press is read against: nothing here holds state.
 */

import type { Due } from './due';
import type { DueDraft } from './popover';
import { type Change, sameDue } from './writes';

/** The part of a row a press landed on, and where the caret goes in its field. */
export type EditPart =
  | { readonly kind: 'title'; readonly at: number }
  | { readonly kind: 'notes'; readonly at: number }
  | { readonly kind: 'due' }
  | { readonly kind: 'end' };

/**
 * The character a point falls on in an element's text, and which side of it: the offset of the
 * caret a press there means, counted in the element's text. A descendant marked `data-at` starts
 * its count there, so a part drawn from pieces of a longer text, as a board card's note lines are,
 * maps back into that text. Text a screen reader alone reads (`.todo-visually-hidden`) is skipped.
 * Undefined where the point is on no line of the text.
 *
 * @param element - The element pressed
 * @param x - The press, in client pixels
 * @param y - The press, in client pixels
 * @returns The offset
 */
export function caretOffset(element: Element, x: number, y: number): number | undefined {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const rtl = getComputedStyle(element).direction === 'rtl';
  const range = document.createRange();
  let count = 0;
  let best: { readonly offset: number; readonly distance: number } | undefined;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (parent?.closest('.todo-visually-hidden')) continue;
    const marked = parent?.closest<HTMLElement>('[data-at]');
    const base = marked && element.contains(marked) ? Number(marked.dataset.at) : count;
    const text = node.data;
    for (let i = 0; i < text.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      if (!rect.height || y < rect.top || y > rect.bottom) continue;
      const center = rect.left + rect.width / 2;
      const distance = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      if (best && distance >= best.distance) continue;
      const after = rtl ? x < center : x > center;
      best = { offset: base + i + (after ? 1 : 0), distance };
    }
    count = base + text.length;
  }
  return best?.offset;
}

/**
 * The part of a row a press landed on: the title or the notes, with the caret where it was
 * pressed; the due line, where the list keeps dates; anywhere else, or a key, the title's end.
 *
 * @param ev - The press; a key's click has no point (`detail` 0)
 * @param dated - Whether the list keeps dates
 * @returns The part
 */
export function pressedPart(ev: MouseEvent | undefined, dated: boolean): EditPart {
  const target = ev?.target as Element | null | undefined;
  if (!ev || ev.detail === 0 || !target?.closest) return { kind: 'end' };
  const title = target.closest('.todo-title');
  if (title) {
    const at = caretOffset(title, ev.clientX, ev.clientY);
    return at === undefined ? { kind: 'end' } : { kind: 'title', at };
  }
  const notes = target.closest('.todo-notes');
  if (notes) {
    const at = caretOffset(notes, ev.clientX, ev.clientY);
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
