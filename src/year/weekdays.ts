/**
 * What a day of the Planner says its weekday with. All seven say it in the same number of letters: the
 * card's short names where the days are wide enough, else two letters, else one, with the week's first
 * day marked, since one letter needs its neighbors to be read.
 */

import { intlLocales } from '../translations/intl-locales';

/** Letters written with two or three signs, which are never cut apart. */
const JOINED: Readonly<Record<string, string>> = { hu: 'dzs|cs|dz|gy|ly|ny|sz|ty|zs' };

/** The weekdays in one form, Sunday first. */
export interface WeekdayForm {
  readonly names: ReadonlyArray<string>;
  /** Whether the week's first day has to be told apart. */
  readonly marksFirst: boolean;
}

/** A name's letters as its language counts them, without its punctuation. */
function lettersOf(name: string, language: string): string[] {
  const joined = JOINED[language.split('-')[0]];
  const letter = new RegExp(`${joined ? `${joined}|` : ''}[\\p{L}\\p{N}]\\p{M}*`, 'giu');
  return name.match(letter) ?? [];
}

const allDiffer = (names: ReadonlyArray<string>) => new Set(names).size === names.length;

/**
 * The forms a language's weekdays come in, the longest first.
 *
 * @param short - The card's short names, Sunday first
 * @param language - The card's language
 * @returns The forms; the last is drawn where none fits
 */
export function weekdayForms(short: ReadonlyArray<string>, language: string): WeekdayForm[] {
  const letters = short.map((name) => lettersOf(name, language));
  const cut = (count: number) => letters.map((each) => each.slice(0, count).join(''));
  // Names of different lengths side by side read as different things.
  const shortest = Math.min(...letters.map((each) => each.length));
  const format = new Intl.DateTimeFormat(intlLocales(language), {
    weekday: 'narrow',
    timeZone: 'UTC',
  });
  // November 1, 2026 is a Sunday.
  const narrow = short.map((_, day) => format.format(new Date(Date.UTC(2026, 10, 1 + day))));
  return [
    ...[cut(shortest), cut(2)].filter(allDiffer).map((names) => ({ names, marksFirst: false })),
    { names: narrow, marksFirst: true },
  ];
}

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
