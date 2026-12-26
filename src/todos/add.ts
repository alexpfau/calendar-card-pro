/**
 * The add form shared between an event and a to-do (spec §10.1, §10.3): the to-do half the card's
 * popover draws beside its new-event form, the mode it opens in, and the Event | To-do switch over
 * both. The popover keeps one dialog for both halves (`rendering/event-popover.ts` ›
 * `_renderShared`); the card names where a press opens it (`calendar-card-pro.ts` › `_addEventAt`).
 */

import type { TemplateResult } from 'lit';

import { TODO_CHOICE_MEMBERS } from './choice';
import { type Due, NO_DUE } from './due';
import type { AddPress as CalendarPress } from './kit';
import type { Model } from './model';
import { addSession } from './popover';
import { whenEnded } from './row';
import type { Session } from './session';
import { Zone } from './zone';
import type { AddMode, SharedAdd } from '../interaction/popover-model';

/** A press that opens the add form: on the calendar (`TodoRuntime.sharedAdd`), or the To-dos view's +. */
export interface AddPress extends CalendarPress {
  /** The list and due the To-dos view seeds, in place of the calendar's (spec §7.10). */
  readonly list?: string;
  readonly due?: Due;
}

/** No list. */
const NO_LISTS: ReadonlySet<string> = new Set();

/**
 * The list a press on the calendar adds to (spec §10.3): the first that can take a to-do, is shown
 * by the filter and keeps dates, else the first shown that can take a to-do. Never a list the
 * filter hides (backlog item 670). A list `hide_when_empty` takes off the display comes after every
 * list on show (#1365), as `defaultList` orders them: one keeping dates first among each, and the
 * first hidden one only where every list that can take the to-do is hidden empty.
 *
 * @param model - The host's lists
 * @param hidden - The lists the filter hides
 * @param veiled - The lists `hide_when_empty` takes off the display now
 * @returns The list's id, or undefined where no shown list can take a to-do
 */
export function calendarList(
  model: Model,
  hidden: ReadonlySet<string>,
  veiled: ReadonlySet<string> = NO_LISTS,
): string | undefined {
  const adds = model.lists.filter((list) => list.can.add && !hidden.has(list.id));
  const shown = veiled.size ? adds.filter((list) => !veiled.has(list.id)) : adds;
  return (
    shown.find((list) => list.keeps.date) ??
    shown[0] ??
    adds.find((list) => list.keeps.date) ??
    adds[0]
  )?.id;
}

/**
 * The list a press in a list's own lane adds to (backlog item 503): the first of the lane's lists
 * that can take a to-do and the filter shows (backlog item 670), one on show before one
 * `hide_when_empty` takes off the display (#1365). Never a list outside the lane, so a lane none of
 * whose shown lists can take a to-do adds none.
 *
 * @param model - The host's lists
 * @param lane - The lane's lists, in its order
 * @param hidden - The lists the filter hides
 * @param veiled - The lists `hide_when_empty` takes off the display now
 * @returns The list's id, or undefined where none of the lane's shown lists can take a to-do
 */
export function laneList(
  model: Model,
  lane: ReadonlyArray<string>,
  hidden: ReadonlySet<string>,
  veiled: ReadonlySet<string> = NO_LISTS,
): string | undefined {
  const adds = lane.filter(
    (id) => !hidden.has(id) && model.lists.some((list) => list.id === id && list.can.add),
  );
  return adds.find((id) => !veiled.has(id)) ?? adds[0];
}

/**
 * The time a press holds, as the form's time field takes it, where it holds one.
 *
 * @param press - The press
 * @returns `HH:MM`, or undefined for a press on a day alone
 */
function pressedTime(press: AddPress): string | undefined {
  if (!press.timed) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Zone.hours(press.day))}:${pad(Zone.minutes(press.day))}`;
}

/**
 * The add form's to-do half for a press, and where the card can add an event too, the switch and
 * the mode it opens in: Event the first time, then the mode of this device's last successful Add.
 * That mode is remembered only where the form opened in the remembered one with the switch drawn,
 * so the viewer could have chosen; the overlay opens in its opener's and remembers nothing
 * (spec §8.6, §8.8, §10.1).
 *
 * @param session - The host's session
 * @param press - Where the form opens
 * @param wrap - Wraps the to-do half, as the To-dos view does to follow its popover
 * @returns The form, or undefined where no list can take a to-do now
 */
export function sharedAdd(
  session: Session,
  press: AddPress,
  wrap: (todo: SharedAdd['todo']) => SharedAdd['todo'] = (todo) => todo,
): SharedAdd | undefined {
  const host = session.host;
  const model = session.model();
  const hidden = new Set(host.hiddenLists());
  const veiled = session.veiled();
  const listId =
    press.list ??
    (press.lists
      ? laneList(model, press.lists, hidden, veiled)
      : calendarList(model, hidden, veiled));
  if (!listId) return undefined;
  const frame = host.frame();
  const given = press.mode ?? (frame ? (frame.addMode ?? 'event') : undefined);
  const mode: AddMode = press.events
    ? (given ?? host.stored({ add: TODO_CHOICE_MEMBERS.add }).add ?? 'event')
    : 'todo';
  const remembers = press.events && given === undefined;
  // Once its showing ends, an add finishing late remembers nothing (spec §10.1).
  let ended = false;
  const added = (kind: AddMode) => {
    if (remembers && !ended) host.store({ add: kind });
  };
  // A new to-do starts with no due date (backlog item 844), unless the press named a day, a day
  // tapped or a Day Panel's own, or the To-dos view's destination did.
  const due: Due =
    press.due ??
    (press.seeded
      ? {
          kind: 'date',
          y: Zone.year(press.day),
          m: Zone.month(press.day) + 1,
          d: Zone.date(press.day),
        }
      : NO_DUE);
  const time = pressedTime(press);
  return {
    mode,
    todo: wrap(
      whenEnded(
        addSession(session, { listId, due, seeded: press.seeded, ...(time && { time }) }, () =>
          added('todo'),
        ),
        () => (ended = true),
      ),
    ),
    ...(press.events && {
      renderSwitch: (shown: AddMode, choose: (mode: AddMode) => void, busy: boolean) =>
        addSwitch(session, shown, choose, busy),
    }),
    added,
  };
}

/**
 * The Event | To-do switch (spec §10.1): a group named "Add" holding two buttons, the shown mode
 * pressed. A mode change keeps the dialog and the focus on the switch.
 *
 * @param session - The host's session
 * @param shown - The mode shown
 * @param choose - Shows a mode
 * @param busy - Whether an add is under way, which holds the mode
 * @returns The switch
 */
function addSwitch(
  session: Session,
  shown: AddMode,
  choose: (mode: AddMode) => void,
  busy: boolean,
): TemplateResult {
  const { html } = session.kit.lit;
  const strings = session.strings();
  const button = (mode: AddMode, text: string) =>
    html`<button
      type="button"
      class="todo-add-mode"
      aria-pressed=${String(mode === shown)}
      ?disabled=${busy}
      @click=${() => choose(mode)}
    >
      ${text}
    </button>`;
  return html`<div
    class="todo-add-switch"
    role="group"
    aria-label=${session.ha('ui.common.add', 'Add')}
  >
    ${button('event', strings.event)}${button('todo', strings.todo)}
  </div>`;
}
