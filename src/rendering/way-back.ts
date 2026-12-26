/**
 * The way back from what was opened inside the card, a day over any view or a month out of Year: its
 * button, named after where it leads, and the page's Escape, which leaves the one opened last.
 */

import { mdiArrowLeft } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';

import { stopCardGesture } from './toolbar';
import { deepActiveElement } from '../utils/focus';
import { hostOf } from '../utils/page-scroll';

/** Something opened inside a card. */
export interface Opened {
  /**
   * Goes back from it.
   *
   * @param keyboard - Whether a key asked for it
   */
  leave(keyboard: boolean): void;
}

/** What is open on this page, in the order it was opened, across its cards. */
const OPENED: Opened[] = [];

/** What takes focus as a control of its own, or holds what does. */
const HOLDS_KEYS = 'a, button, input, select, textarea, [tabindex]:not([tabindex^="-"]), dialog';

/**
 * Escape with focus on no control of the page, as after a press on an empty hour: what was opened
 * last. Focus on a control, or anywhere in a dialog, keeps its key.
 */
const onPageKey = (ev: KeyboardEvent): void => {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return;
  for (let node: Element | null = deepActiveElement(); node; node = hostOf(node)) {
    if (node.closest(HOLDS_KEYS)) return;
  }
  const last = OPENED[OPENED.length - 1];
  if (!last) return;
  ev.preventDefault();
  last.leave(true);
};

/**
 * Has the page's Escape leave it.
 *
 * @param opened - What was opened
 */
export function hearEscape(opened: Opened): void {
  if (OPENED.includes(opened)) return;
  if (OPENED.push(opened) === 1) window.addEventListener('keydown', onPageKey);
}

/**
 * Has the page's Escape leave it alone again.
 *
 * @param opened - What was opened
 */
export function ignoreEscape(opened: Opened): void {
  const at = OPENED.indexOf(opened);
  if (at < 0) return;
  OPENED.splice(at, 1);
  if (OPENED.length === 0) window.removeEventListener('keydown', onPageKey);
}

/**
 * Escape in the card, once nothing in it took the key: one layer.
 *
 * @param ev - A keydown bubbling to `ha-card`
 * @param opened - What is open in the card
 * @returns Whether it went back
 */
export function leaveOnEscape(ev: KeyboardEvent, opened: Opened): boolean {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return false;
  // A menu's or a picker's own, which is a dialog of the card's.
  const path = ev.composedPath();
  const card = path.indexOf(ev.currentTarget as EventTarget);
  if (path.slice(0, card).some((node) => (node as Element).localName === 'dialog')) return false;
  ev.preventDefault();
  ev.stopPropagation();
  opened.leave(true);
  return true;
}

/** Home Assistant's own word for the way back, before `hass` has it. */
const UNLOCALIZED_BACK = 'Back';

/** What the way back is called: "Back, Agenda". */
export const wayBackName = (back: string = UNLOCALIZED_BACK, name: string): string =>
  `${back}, ${name}`;

/**
 * The way back: an arrow and the name of the view it leads to.
 *
 * @param opened - What it goes back from
 * @param name - The view it leads to
 * @param inRow - Whether it stands in the row of the mode button and ‹ ⌂ ›, as a button of its own,
 *   rather than over the heading
 * @param back - Home Assistant's word for it
 * @param alone - Whether it takes the mode button's place in that row
 * @param says - What is open, read after its name where no heading says it
 * @returns The button
 */
export function renderWayBack(
  opened: Opened,
  name: string,
  inRow: boolean,
  back?: string,
  alone = false,
  says?: string,
): TemplateResult {
  return html`<button
    type="button"
    class=${inRow ? `day-way-back in-row${alone ? ' alone' : ''}` : 'day-way-back'}
    aria-label=${wayBackName(back, name)}
    aria-description=${says ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      ev.stopPropagation();
      opened.leave(ev.detail === 0);
    }}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiArrowLeft}></path></svg
    ><span>${name}</span>
  </button>`;
}
