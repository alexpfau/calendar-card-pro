/**
 * What `event_tap_action` and `event_hold_action` amount to.
 *
 * A module of its own, apart from `event-actions.ts`, because the editor asks the same
 * question: it shows `allow_event_*` and `open_links` by it. `event-actions.ts` reads an
 * event's text and pulls the card's formatting and its translations in with it, which the
 * editor's own file would otherwise have to carry for this one function.
 */

import {
  BACK_ACTION,
  CARD_ACTION_VALUES,
  DAY_PANEL_ACTION,
  EVENT_DETAILS_ACTION,
  OPEN_DAY_ACTION,
  OVERLAY_ACTION,
} from '../config/constants';
import * as Types from '../config/types';

/**
 * What an event action amounts to: open the event's dialog, hand an action to Home Assistant,
 * or nothing, which leaves the press to the card's own action.
 */
export type EventActionKind = 'details' | 'forward' | 'none';

/**
 * What an event action amounts to.
 *
 * `details` opens the dialog. `none`, a missing or bare action, and the card's own actions
 * (`expand`, `refresh`, `add-event`, `reset`, `back`) are nothing on an event, as a day's
 * `open-day` and `day-panel` are: none of them is about the event, and a press on an event reaches the card's own anyway when the event has no
 * action of its own. Every other action is Home Assistant's, including ones it adds after this
 * was written.
 *
 * @param action - `event_tap_action` or `event_hold_action`, as configured
 * @returns What the action amounts to
 */
export function eventActionKind(action: Types.ActionConfig | null | undefined): EventActionKind {
  const name = action?.action;
  if (typeof name !== 'string' || name === '' || name === 'none') return 'none';
  if (name === EVENT_DETAILS_ACTION) return 'details';
  if ((CARD_ACTION_VALUES as ReadonlyArray<string>).includes(name)) return 'none';
  // A day's alone (`day-actions.ts`), which Home Assistant would refuse with an error.
  if (name === OPEN_DAY_ACTION || name === DAY_PANEL_ACTION) return 'none';
  return 'forward';
}

/** The actions that take the viewer somewhere else (`actionLeaves`). */
const LEAVING_ACTIONS: ReadonlySet<string> = new Set([
  'navigate',
  'url',
  OVERLAY_ACTION,
  BACK_ACTION,
]);

/**
 * Whether an action takes the viewer somewhere else: another page, a link, the card full size, or
 * back. A press in the Day Panel that runs one closes the panel first; any other opens what it
 * opens above the panel, or runs in place, and the panel stays (backlog item 604).
 *
 * @param action - The action a press runs, as configured
 * @returns Whether it leaves
 */
export function actionLeaves(action: Types.ActionConfig | null | undefined): boolean {
  const name = action?.action;
  return typeof name === 'string' && LEAVING_ACTIONS.has(name);
}
