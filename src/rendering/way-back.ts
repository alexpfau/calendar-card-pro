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

/** How the way back is drawn: in the mode button's place or before it, in words or as its arrow. */
export interface WayBackForm {
  readonly alone: boolean;
  readonly brief: boolean;
  /** Whether a month it leads to is named short. */
  readonly short?: boolean;
  /** Whether no line sets it off from the mode button, for want of room. */
  readonly unlined?: boolean;
}

/**
 * The way back: a button with an arrow and the name of the view it leads to, or the arrow alone where
 * the row has no room for the name, which its tooltip then says.
 *
 * @param opened - What it goes back from
 * @param name - The view it leads to
 * @param form - How it is drawn
 * @param back - Home Assistant's word for it
 * @param says - What is open, read after its name where no heading says it
 * @param drawn - The name as drawn, where that is a shorter one
 * @returns The button
 */
export function renderWayBack(
  opened: Opened,
  name: string,
  form: WayBackForm,
  back: string = UNLOCALIZED_BACK,
  says?: string,
  drawn = name,
): TemplateResult {
  const label = `${back}, ${name}`;
  const is = (way: 'alone' | 'brief' | 'unlined') => (form[way] ? ` ${way}` : '');
  return html`<button
    type="button"
    class=${`day-way-back${is('alone')}${is('brief')}${is('unlined')}`}
    aria-label=${label}
    title=${form.brief ? label : nothing}
    aria-description=${says ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      ev.stopPropagation();
      opened.leave(ev.detail === 0);
    }}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiArrowLeft}></path></svg
    ><span>${drawn}</span>
  </button>`;
}
