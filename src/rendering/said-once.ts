/**
 * The words over the day a card opens on, said once. Where the days scroll on, that day names its week
 * and its month though neither begins on it, and does so for good. With the day they do begin on drawn
 * above it, a reader who goes back would find the same words twice, so the later ones are hidden while a
 * day before them is in view. They keep their room, so nothing moves as they come and go.
 */

import { weekOf } from './day-separators';
import type { ListDayLead } from './render';
import type * as Types from '../config/types';
import * as Zone from '../utils/zone';

/** What the days drawn above one say of its month and its week. */
export type SaidAbove = '' | 'month' | 'week' | 'both';

/** Which of the words over a day those are: all, its number and line with them, or one of two. */
export type Again = 'all' | 'month' | 'week';

/** On the part of the days that has such words (`data-again`), while they are hidden. */
const HIDDEN = 'data-said-above';

const monthOf = ({ timestamp }: Types.EventsByDay): number => {
  const day = new Date(timestamp);
  return Zone.year(day) * 12 + Zone.month(day);
};

/**
 * What the days drawn above one say of its month and its week, where they are said at all.
 *
 * @param days - The days known, in order
 * @param at - The day
 * @param leads - Whether what stands above another of them is drawn
 * @param first - The day that begins a page, which says both, or none
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns Both, one or neither
 */
export function saidAbove(
  days: ReadonlyArray<Types.EventsByDay>,
  at: number,
  leads: (day: number) => boolean,
  first: number | null,
  config: Types.Config,
  hass?: Types.Hass | null,
): SaidAbove {
  const isSaid = (of: (day: Types.EventsByDay) => number): boolean => {
    const own = of(days[at]);
    return days.some(
      (day, index) =>
        index < at &&
        leads(index) &&
        of(day) === own &&
        (index === first || (index > 0 && of(days[index - 1]) !== own)),
    );
  };
  const isMonth = isSaid(monthOf);
  const isWeek = isSaid((day) => weekOf(day, config, hass).start.getTime());
  return isMonth ? (isWeek ? 'both' : 'month') : isWeek ? 'week' : '';
}

/**
 * Which of the words over a day are said above it.
 *
 * @param lead - What stands over it
 * @param said - What the days above say
 * @returns All or one of them; undefined for none, as where its week's number stands there alone
 */
export function saidAgain({ names }: ListDayLead, said: SaidAbove): Again | undefined {
  if (!names.month && !names.week) return undefined;
  const isMonth = said === 'both' || said === 'month';
  const isWeek = said === 'both' || said === 'week';
  if ((isMonth || !names.month) && (isWeek || (!names.week && !names.number))) return 'all';
  if (isMonth && names.month) return 'month';
  return isWeek && names.week ? 'week' : undefined;
}

/**
 * Hides such words, or shows them, as other days come in view.
 *
 * @param part - The part of the days they stand in
 * @param isLater - Whether a day before it is in view
 */
export function sayOnce(part: Element, isLater: boolean): void {
  if (part.matches(`[data-again], [${HIDDEN}]`)) part.toggleAttribute(HIDDEN, isLater);
}
