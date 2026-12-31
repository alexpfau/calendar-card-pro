/**
 * The selected day's tile: a rounded square with its own copy of the day's number, laid over the
 * number in narrow Month, Full Month and the week over a day (backlog item 1077). The number under it
 * never changes with the selection; the tile alone grows from a dot and shrinks back, as a phone's
 * calendar does. Every rendered date holds one, at scale 0 until its day is selected, so a change of
 * day is a class or attribute change the stylesheet animates.
 *
 * Each tile carries its day's key (`Paging.pageKey`) on itself, so whatever looks for a day's tile
 * (`GapMotion`, the card's hold) reads it rather than working it out.
 */

import { type TemplateResult, html } from 'lit';

import { pageKey } from '../utils/paging';

/** How a tile grows: 120 ms, fast at once, as fitted to a phone's (target 0.78 at 17 ms). */
export const TILE_GROW = { duration: 120, easing: 'cubic-bezier(0, 0.82, 0.02, 0.92)' } as const;

/** How it shrinks: 65 ms, slow at first. */
export const TILE_SHRINK = { duration: 65, easing: 'cubic-bezier(0.4, 0, 0.65, 0.25)' } as const;

/**
 * The tile a day's control draws, if it draws one: inside it, or, on the wide month, where the date
 * beside the cell holds it.
 *
 * @param control - The element a press on the day lands on
 * @returns Its tile, or null where the day has none, as on Year's
 */
export function tileOf(control: Element): Element | null {
  const beside = control.nextElementSibling;
  return (
    control.querySelector('.day-tile') ??
    (control.classList.contains('month-day') && beside?.classList.contains('month-date')
      ? beside.querySelector('.day-tile')
      : null)
  );
}

/**
 * A tile drawn grown, as its day is the one selected: the rule the stylesheet grows it by
 * (`styles/month.ts`), read by what needs to know which day that is now.
 */
export const SELECTED_TILE = [
  '.month-narrow .month-day.month-selected .day-tile',
  ".month-day[aria-selected='true'] + .month-date .day-tile",
  ".week-day[aria-pressed='true'] .day-tile",
].join(', ');

/** The day whose tile is held, in the draw under way. */
let drawingHold: string | null = null;

/**
 * Draws with one day's tile held: hidden, as something else paints it meanwhile (`GapMotion`'s flight).
 * The card owns the hold and draws inside this, so a tile mounted during the hold is hidden from its
 * first paint.
 *
 * @param hold - The held day's key, or null
 * @param draw - The draw
 * @returns What it draws
 */
export function drawing<T>(hold: string | null, draw: () => T): T {
  const was = drawingHold;
  drawingHold = hold;
  try {
    return draw();
  } finally {
    drawingHold = was;
  }
}

/**
 * A date's tile.
 *
 * @param date - The date
 * @param numeral - The number as its base draws it
 * @returns The tile, hidden from assistive technology and the pointer
 */
export function dayTile(date: Date, numeral: string | number): TemplateResult {
  const key = pageKey(date);
  return html`<span
    class="day-tile"
    aria-hidden="true"
    data-day=${key}
    data-n=${String(numeral)}
    ?data-held=${drawingHold === key}
  ></span>`;
}

/**
 * Hides a day's tiles at once, wherever they are drawn already.
 *
 * @param root - Where they are drawn
 * @param key - The day's key
 * @param held - Whether to hide them, or show them again
 */
export function markHeld(root: ParentNode | undefined, key: string, held: boolean): void {
  if (!root) return;
  for (const tile of root.querySelectorAll<HTMLElement>('.day-tile[data-day]')) {
    if (tile.dataset.day === key) tile.toggleAttribute('data-held', held);
  }
}
