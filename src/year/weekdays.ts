/**
 * What a day of the Planner says its weekday with. All seven say it in the same number of letters: the
 * card's short names where the days are wide enough, else two letters, else one, with the week's first
 * day marked, since one letter needs its neighbors to be read.
 */

import type { WeekdayForm } from '../utils/weekday-forms';

/**
 * The longest form that fits. The last one may come closer to its neighbors than the others, but where
 * two of them would touch, as in large text, the days go without: names over one another say nothing.
 *
 * @param forms - The forms (`weekdayForms`)
 * @param room - The room for a name in a day, in pixels
 * @param most - What two neighbors may take of the two days they stand in, over two
 * @param widthOf - Measures a text as the Planner draws it
 * @returns The form
 */
export function fittingForm(
  forms: ReadonlyArray<WeekdayForm>,
  room: number,
  most: number,
  widthOf: (text: string) => number,
): WeekdayForm {
  const fits = forms.find(({ names }) => names.every((name) => widthOf(name) <= room));
  if (fits) return fits;
  const last = forms[forms.length - 1];
  const widths = last.names.map(widthOf);
  const clear = widths.every((width, day) => (width + widths[(day + 1) % 7]) / 2 <= most);
  return clear ? last : { names: last.names.map(() => ''), marksFirst: false };
}
