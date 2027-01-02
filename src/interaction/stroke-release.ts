/**
 * Lets go of what a finger came down on once it is a stroke: an event, a day or a line lights up under a
 * press, and a browser keeps that up for as long as the finger is down, all the way through a page it turns.
 *
 * A press is drawn on `:active`, which no script ends. What it draws is a wash, though, laid over the item in
 * a color of its own, and that color goes: the item looks as it does at rest. It gets it back with the next
 * press or key and not as the finger lifts, since Safari may keep an item pressed that went with the page it was on.
 */

import { UI } from '../config/constants';
import { STANDS_FOR_MORE } from '../rendering/activation';

/** The color of each wash a press draws on something that stands where a finger may swipe or scroll. */
export const WASHES: ReadonlyArray<readonly [name: string, value: string]> = [
  ['--calendar-card-wash-pressed', 'transparent'],
  ['--todo-row-wash-pressed', 'transparent'],
  ['--calendar-card-day-mark-pressed', 'transparent'],
  ['--calendar-card-filled-day-pressed', 'transparent'],
  ['--calendar-card-disc-pressed-share', '0%'],
  ['--calendar-card-toolbar-fill-pressed', 'var(--calendar-card-toolbar-fill)'],
];

/** What a press lights up. A list's row draws an event's wash on the cell around it. */
export const PRESSED = [
  'button, a, [role="button"], [role="gridcell"], td, .event-interactive, .event-button',
  '.todo-row, .todo-line, .todo-entry, .todo-entry-line, .todo-grid-pill, .todo-grid-marker, .todo-grid-entry',
  '.todo-grid-overdue, .todo-mark-overdue, .todo-rail-row, .todo-tile, .todo-sb-choice, .summary-line',
  STANDS_FOR_MORE,
].join();

/** What is without its wash, until the next press or key. */
let released: HTMLElement[] = [];
let ends: AbortController | undefined;

function giveBack(): void {
  ends?.abort();
  for (const { style } of released) for (const [name] of WASHES) style.removeProperty(name);
  for (const each of released) if (!each.getAttribute('style')) each.removeAttribute('style');
  released = [];
}

/**
 * Hears a press, and lets go of it once its finger or pen has moved too far for a tap or the browser scrolls.
 *
 * @param ev - The pointer-down, as it reaches the card
 */
export function releasesStroke(ev: PointerEvent): void {
  if (!ev.isPrimary) return;
  giveBack();
  if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return;
  const path = ev.composedPath();
  const pressed = path
    .slice(0, path.indexOf(ev.currentTarget!))
    .filter((each): each is HTMLElement => each instanceof HTMLElement && each.matches(PRESSED));
  if (pressed.length === 0) return;
  ends = new AbortController();
  const options = { capture: true, passive: true, signal: ends.signal };
  const isOurs = (next: Event) => (next as PointerEvent).pointerId === ev.pointerId;
  const release = (): void => {
    ends?.abort();
    ends = new AbortController();
    // A key pressed on the item meanwhile presses it as well.
    window.addEventListener('keydown', giveBack, { ...options, signal: ends.signal });
    released = pressed;
    for (const { style } of pressed) for (const [name, to] of WASHES) style.setProperty(name, to);
  };
  const moved = (next: PointerEvent): void => {
    const way = Math.hypot(next.clientX - ev.clientX, next.clientY - ev.clientY);
    if (isOurs(next) && way > UI.POINTER_MOVE_TOLERANCE) release();
  };
  window.addEventListener('pointermove', moved, options);
  window.addEventListener('pointercancel', (next) => isOurs(next) && release(), options);
  window.addEventListener('pointerup', (next) => isOurs(next) && ends?.abort(), options);
}
