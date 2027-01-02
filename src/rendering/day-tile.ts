/**
 * The selected day's tile: a rounded square with its own copy of the day's number, laid over the
 * number in narrow Month, Full Month and the week over a day (backlog item 1077). The number under it
 * never changes with the selection; the tile alone grows out of it and shrinks back, as a phone's
 * calendar does. Every rendered date holds one, clear and small until its day is selected, so a change
 * of day is a class or attribute change the stylesheet animates.
 *
 * Each tile carries its day's key (`Paging.pageKey`), by which the tests tell one from another.
 */

import { type TemplateResult, html } from 'lit';

import { pageKey } from '../utils/paging';

/**
 * How a tile grows and shrinks, its size and its opacity together, fitted frame by frame to a phone's
 * calendar filmed at 60 frames a second: within 6 points of either on every frame (backlog item 1084).
 */
export const TILE_GROW = { duration: 160, easing: 'cubic-bezier(0.19, 0, 0.06, 0.82)' } as const;
export const TILE_SHRINK = {
  duration: 120,
  easing: 'cubic-bezier(0.3, 0.42, 0.56, 0.77)',
} as const;

/** The size a tile grows from and shrinks to, clear at that. */
export const TILE_REST = 0.32;

/** The same two frame by frame, for a tile that turns on its way: how much of it is there after each. */
export const TILE_GROWS = [0.13, 0.41, 0.59, 0.72, 0.8, 0.87, 0.92, 0.96, 0.99, 1];
export const TILE_SHRINKS = [0.81, 0.63, 0.46, 0.32, 0.2, 0.1, 0.02, 0];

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
  ></span>`;
}
