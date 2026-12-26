/**
 * The weekdays in fewer letters, for where the card's short names have no room: the same number of
 * letters for all seven, and never two days alike before one letter each is all there is left.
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
