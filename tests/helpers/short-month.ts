/**
 * The month heading as the card is to write it, built from `Intl` and the language files alone
 * rather than from the card's own formatter: in full as `Intl` has it, and short with the card's
 * own name for the month, no dot after it, where `Intl` puts the month beside the year, and no word
 * joining the two.
 */
import { readFileSync } from 'node:fs';

/**
 * The parts of a month's heading.
 *
 * @param date - Any day of the month
 * @param language - Card language, as its file is named
 * @param form - The month in full or short
 * @returns The words before the month, the month, and the words after it
 */
export function headingOracle(
  date: Date,
  language: string,
  form: 'long' | 'short',
): { before: string; month: string; after: string } {
  const partsOf = (month: 'long' | 'short') => {
    const format = new Intl.DateTimeFormat(language, { month, year: 'numeric' });
    const parts = format.formatToParts(date);
    const at = parts.findIndex((part) => part.type === 'month');
    const cut = (some: typeof parts) => some.map((part) => part.value).join('');
    return {
      before: cut(parts.slice(0, at)),
      month: parts[at].value,
      after: cut(parts.slice(at + 1)),
      // A word between the month and the year after it, as Portuguese "de".
      joined: parts[at + 2]?.type === 'year' && /\p{L}/u.test(parts[at + 1].value),
      year: cut(parts.slice(at + 2)),
      locale: format.resolvedOptions().locale,
    };
  };
  const named = (heading: { month: string }) => /\p{L}/u.test(heading.month);
  const long = partsOf('long');
  let heading = form === 'long' ? long : partsOf('short');
  if (form === 'short' && named(long)) {
    if (!named(heading)) heading = long;
    const file = readFileSync(`src/translations/languages/${language}.json`, 'utf8');
    const own = (JSON.parse(file) as { months: string[] }).months[date.getMonth()];
    const name = own.indexOf('.') === own.length - 1 ? own.slice(0, -1) : own;
    const small = heading.month === heading.month.toLocaleLowerCase(heading.locale);
    if (heading.joined) heading = { ...heading, after: ` ${heading.year}` };
    heading = { ...heading, month: small ? name.toLocaleLowerCase(heading.locale) : name };
  }
  const { before, month, after, locale } = heading;
  return {
    before,
    month: before ? month : month.charAt(0).toLocaleUpperCase(locale) + month.slice(1),
    after,
  };
}
