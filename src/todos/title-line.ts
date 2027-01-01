/**
 * Where a to-do's title line ends while its ⓘ is drawn, for the fade beside it (`styles.ts`): the
 * text there fades on that line alone, and the notes below it stay readable.
 *
 * Only the page as laid out knows it: the line is as high as its font, and a short row stands in the
 * middle of its height. So it is read once the page is laid out, and followed while the row is under
 * the pointer or holds the focus, since notes that arrive from elsewhere, a font that loads late or
 * the row closing after an edit move the line under a pointer at rest. No other row is read.
 */

import { watchSizes } from './rests';

/** Where a row's end changes under the pointer or the focus, as the stylesheet asks. */
export const SLIDES = '(hover: hover) and (pointer: fine)';

/** What keeps a row followed. */
type Held = 'pointer' | 'focus';

interface Followed {
  readonly observer: ResizeObserver;
  readonly held: Set<Held>;
  /** What of the row is watched: its body, its text and its title. */
  parts: readonly Element[];
}

/** The rows followed: the one under the pointer and the one that holds the focus. */
const rows = new Map<Element, Followed>();

/** Lets go of a row. */
function release(row: Element): void {
  rows.get(row)?.observer.disconnect();
  rows.delete(row);
  row.removeEventListener('pointerleave', leave);
  row.removeEventListener('focusout', leave);
}

/** The pointer or the focus has left a row. */
function leave(ev: Event): void {
  const row = ev.currentTarget as Element;
  if (ev.type === 'focusout') {
    const to = (ev as FocusEvent).relatedTarget as Node | null;
    if (to && row.contains(to)) return;
  }
  const own = rows.get(row);
  own?.held.delete(ev.type === 'focusout' ? 'focus' : 'pointer');
  if (!own?.held.size) release(row);
}

/** Reads where a row's title line ends, and says so where it changed. */
function read(row: Element): void {
  const own = rows.get(row);
  const box = row.querySelector<HTMLElement>('.todo-body');
  const words = box?.querySelector('.todo-text');
  const line = words?.querySelector('.todo-title');
  if (!own || !row.isConnected || !box || !words || !line) {
    release(row);
    return;
  }
  const parts = [box, words, line];
  if (parts.some((part, i) => part !== own.parts[i])) {
    // Watched anew, they are read as the page is laid out next, which is before it is painted.
    own.parts = parts;
    own.observer.disconnect();
    for (const part of parts) own.observer.observe(part);
    return;
  }
  const end = line.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
  const until = `${Math.round(end)}px`;
  if (box.style.getPropertyValue('--todo-fade-until') === until) return;
  box.style.setProperty('--todo-fade-until', until);
}

/**
 * Follows where a row's title line ends for as long as the pointer is over the row or the focus is
 * in it.
 *
 * @param ev - The pointer or the focus arriving in the row
 */
export function followTitleLine(ev: Event): void {
  // Only a fine pointer that hovers slides anything (styles.ts).
  if (!window.matchMedia?.(SLIDES).matches) return;
  const row = ev.currentTarget as Element;
  const by: Held = ev.type === 'focusin' ? 'focus' : 'pointer';
  const own = rows.get(row);
  if (own) {
    own.held.add(by);
    return;
  }
  // A row taken away hears no leaving.
  for (const each of [...rows.keys()]) if (!each.isConnected) release(each);
  rows.set(row, {
    observer: watchSizes(() => read(row)),
    held: new Set([by]),
    parts: [],
  });
  row.addEventListener('pointerleave', leave);
  row.addEventListener('focusout', leave);
  read(row);
}
