/**
 * A to-do list's schema: what one list's page draws (spec §18.2). Its fields are members of the
 * list's entry in `todo_lists`, written through the list's own owner (`write-frames.ts`), never
 * the card's, and built only for a card with a list, so a card without lists meets none of them.
 */

import { bool, color, text } from './common';
import type { HaFormSchema } from '../ha-form';

/** The label path of a list's fields: `todo_list.name`. */
export const TODO_LIST_PATH: ReadonlyArray<string> = ['todo_list'];

/** Show on Calendar Days, the field a card with lists alone withholds. */
export const SHOW_IN_CALENDAR = 'todo_list:show_in_calendar';

/** Lane, the field a card whose layouts draw no lanes withholds (spec §5). */
export const LANE = 'todo_list:lane';

/**
 * A list's fields: its name and color, then whether its dated to-dos appear on calendar days and
 * the lane they are drawn in. The color is drawn as the editor's own color control
 * (`schemas/common.ts` › `color`).
 *
 * @returns The schema
 */
export function buildTodoListSchema(): HaFormSchema[] {
  return [text('name'), color('color'), bool('show_in_calendar'), text('lane')];
}
