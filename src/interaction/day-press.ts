/**
 * What a press on a day does, in every view (backlog item 772).
 *
 * One rule, in one order: the author's own day tap, then the card's own tap, then the day opens
 * inside the card. Adding an event is the one exception: it keeps the empty space, and the date
 * opens the day. No side effects here; the card runs the answer (`_runDayPress`).
 */

import { type DayActionKind, dayActionKind } from './day-actions';
import * as Types from '../config/types';

/**
 * What one place on a day does when pressed: `add` a new event or to-do there, `forward` the
 * author's action to Home Assistant, `open` the day inside the card, open its `panel`, or `card`,
 * which leaves the press to the card's own tap, whether or not that runs anything.
 */
export type DayPress = Exclude<DayActionKind, 'none'> | 'card';

/** What each place on a day does when pressed. */
export interface DayPresses {
  /** Its date: a number, a name, a header. */
  readonly date: DayPress;
  /** Its empty space, where the whole day is the target, as a wide month's is. */
  readonly space: DayPress;
  /** An hour, or the all-day row, in Grid. */
  readonly hours: DayPress;
}

/** What decides them. */
export interface DayPressContext {
  /** `day_tap_action`, defaults applied. */
  readonly action: Types.ActionConfig | null | undefined;
  /** Whether the configuration writes one, rather than taking the card's default. */
  readonly written: boolean;
  /** Whether the card can add an event or a to-do now; asked only where the answer counts. */
  readonly canAdd: () => boolean;
  /** Whether the card's own `tap_action` runs something now; asked the same way. */
  readonly cardTaps: () => boolean;
  /**
   * Whether the view is this one day in Grid, which is the day opened already: one opened, or Grid
   * set to one day. Several days that have room for one only are still several.
   */
  readonly alone: boolean;
  /** Whether this is the full-size card, whose hours take a new event whatever a day's tap opens. */
  readonly fullSize: boolean;
  /** Whether the card is being edited, where a press does nothing. */
  readonly edited: boolean;
}

/** Nothing of a day's own: the card's tap alone, which editing holds back itself. */
const CARD_ALONE: DayPresses = Object.freeze({ date: 'card', space: 'card', hours: 'card' });

/**
 * What a press does on each place of a day.
 *
 * - The author's action for a day runs everywhere on it, the date included.
 * - Where that action adds an event, the date opens the day instead, and the rest of it adds. A
 *   card that can add nothing now, its calendars all read-only or failed, leaves the rest to the
 *   card's tap, and its dates still open.
 * - `open-day` and `day-panel`, written, are the author's choice too, and win over the card's tap.
 *   As the card's default, neither ever beats a `tap_action` that runs something.
 * - An hour is an hour rather than the day: it opens nothing, and on the full-size card it takes a
 *   new event unless the author's own action says otherwise.
 * - A day that is all Grid is set to show is open already, so its date does what the rest of it
 *   does.
 *
 * @param context - What decides them
 * @returns What each place does
 */
export function dayPresses(context: DayPressContext): DayPresses {
  if (context.edited) return CARD_ALONE;
  const kind = dayActionKind(context.action);
  if (kind === 'forward') return { date: kind, space: kind, hours: kind };
  if (kind === 'add') {
    const rest = context.canAdd() ? 'add' : 'card';
    return { date: context.alone ? rest : 'open', space: rest, hours: rest };
  }
  if (kind === 'none') return CARD_ALONE;
  const hours = context.fullSize && context.canAdd() ? 'add' : 'card';
  if (context.alone) return { ...CARD_ALONE, date: hours, hours };
  if (!context.written && context.cardTaps()) return { ...CARD_ALONE, hours };
  return { date: kind, space: kind, hours };
}
