/**
 * A mouse click on the ring of a dense to-do line checks it off (backlog item 469): a Month line, a
 * Grid pill or a Grid marker, each too small for a ring and a title as two targets a finger can
 * tell apart. A mouse can, so its click on the ring goes through the deferred check-off of spec
 * §13.1; a touch, a pen or a key opens the to-do's details, as every press on such a line did.
 *
 * The ring's hit area is part of the line's own: from the line's inline start to a little past the
 * ring, the line's full height (a Grid marker's reach past its box included), and never past the
 * line, so it never reaches a neighbor.
 */

import type { RowModel } from './model';

/** A box in CSS pixels. */
interface Box {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/**
 * Whether a press on a dense line's ring checks its to-do off now, which marks the line
 * `todo-checkable` for its hover: its list can, and no check-off of it is being sent or awaits
 * Home Assistant's answer, as a row's checkbox is disabled meanwhile.
 *
 * @param row - The line's to-do
 * @returns Whether it does
 */
export function ringChecks(row: RowModel): boolean {
  const state = row.intent?.state;
  return row.checkable && state !== 'sending' && state !== 'acknowledged';
}

/**
 * Whether a to-do can't be checked off here at all, so it draws a lock in its ring's place: a ring
 * always means a press checks it off. One an open add form previews takes the ring it is about to
 * have.
 *
 * @param row - The to-do
 * @returns Whether it is read only
 */
export function readOnly(row: RowModel): boolean {
  return !row.checkable && !row.adding;
}

/**
 * What a ring says beside its own class: ` done` for a check, ` locked` for a read-only to-do,
 * whose ring is a lock, or once done its check alone.
 *
 * @param row - The to-do
 * @returns The classes, each led by a space
 */
export function ringMarks(row: RowModel): string {
  return `${row.done ? ' done' : ''}${readOnly(row) ? ' locked' : ''}`;
}

/** How far the ring's hit area reaches past the ring, toward the title, in px. */
export const RING_SLOP = 4;

/**
 * The ring's hit area on a line: from the line's inline start to {@link RING_SLOP} past the ring,
 * the line's full height, clipped to the line.
 *
 * @param line - The line's box, its hit area included
 * @param ring - The ring's box
 * @param rtl - Whether the line runs right to left, its inline start on the right
 * @returns The area
 */
export function ringBox(line: Box, ring: Box, rtl: boolean): Box {
  return rtl
    ? {
        top: line.top,
        bottom: line.bottom,
        left: Math.min(line.right, Math.max(line.left, ring.left - RING_SLOP)),
        right: line.right,
      }
    : {
        top: line.top,
        bottom: line.bottom,
        left: line.left,
        right: Math.max(line.left, Math.min(line.right, ring.right + RING_SLOP)),
      };
}

/**
 * Whether a point is on a line's ring, its hit area included.
 *
 * Only the inline axis is read. The browser's own hit test put the press on this line, its hit
 * area included, so the press is inside it already; and WebKit gives a mouse's position in whole
 * pixels, so a line's edge checked again here would turn away a press the browser gave the line.
 */
function onRing(line: Element, x: number): boolean {
  const ring = line.querySelector('.todo-line-ring');
  if (!ring) return false;
  const rtl = getComputedStyle(line).direction === 'rtl';
  const area = ringBox(line.getBoundingClientRect(), ring.getBoundingClientRect(), rtl);
  return rtl ? x >= area.left : x <= area.right;
}

/** Each line's last press: whether it went down on its ring with a mouse's main button. */
const downOnRing = new WeakMap<Element, boolean>();

/**
 * Only a mouse over the actionable part of a line shows the ring's hover, the disc every checkbox
 * draws (backlog item 731), even on a hybrid device.
 */
export function ringHover(ev: PointerEvent): void {
  const line = ev.currentTarget as Element;
  line.toggleAttribute(
    'data-ring-hover',
    ev.type === 'pointermove' &&
      ev.pointerType === 'mouse' &&
      line.classList.contains('todo-checkable') &&
      onRing(line, ev.clientX),
  );
}

/**
 * Notes where a press on a line went down: on its ring with a mouse's main button, or anything
 * else, and marks the ring's hover from it, so the press washes what its click acts on. Read at
 * `pointerdown`, the one event that says what the pointer is; a touch's emulated mouse events come
 * after it and change nothing.
 *
 * @param ev - The press
 */
export function ringDown(ev: PointerEvent): void {
  const line = ev.currentTarget as Element | null;
  if (!line) return;
  const ring = ev.pointerType === 'mouse' && onRing(line, ev.clientX);
  // Where the press is now, not where the mouse last moved: a line drawn under a resting mouse, as
  // when a list arrives or a page turns, has heard no move, and its press would wash the whole line
  // while its click checks the to-do off.
  line.toggleAttribute('data-ring-hover', ring && line.classList.contains('todo-checkable'));
  downOnRing.set(line, ring && ev.button === 0);
}

/**
 * Whether the press under way on a line went down on its ring, and so is its check-off's alone.
 *
 * @param line - The line
 * @returns Whether it did
 */
export const pressedRing = (line: Element): boolean => downOnRing.get(line) === true;

/**
 * Whether a click on a line checks it off: a mouse's click that went down on the ring and came
 * up on it, as a checkbox takes a click. A key's click carries no pointer (`detail` 0), and never
 * checks off. The press is used up either way.
 *
 * @param ev - The click
 * @returns Whether it does
 */
export function ringClicked(ev: MouseEvent): boolean {
  const line = ev.currentTarget as Element | null;
  if (!line) return false;
  const down = downOnRing.get(line) === true;
  downOnRing.delete(line);
  return down && ev.detail > 0 && onRing(line, ev.clientX);
}
