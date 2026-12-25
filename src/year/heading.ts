/** What the toolbar's heading and its picker say and ask of a year. */

import type { YearMonth } from './months';
import type { MonthHeadingPart, MonthHeadingText } from '../utils/paging';
import { monthHeading, monthHeadingParts, monthHeadingYear } from '../utils/paging';
import * as Zone from '../utils/zone';

const firstOf = ({ year, month }: YearMonth): Date => Zone.at(year, month, 1);

/** Two names with a dash between them. */
const through = (from: MonthHeadingText, to: MonthHeadingText): MonthHeadingText => [
  ...from,
  { text: ' – ', month: false },
  ...to,
];

/** A year in the heading: in full, and by its years alone. */
export interface YearHeading {
  readonly full: MonthHeadingText;
  readonly short: MonthHeadingText;
  /** The same in words, its months written out. */
  readonly range: string;
}

/**
 * Names a year of twelve months: "Dec 2026 – Nov 2027", in short "2026 – 2027"; from January
 * "2027" in both.
 *
 * @param months - Its months
 * @param language - The card's language
 * @returns The names
 */
export function yearHeading(months: ReadonlyArray<YearMonth>, language: string): YearHeading {
  const [first, last] = [months[0], months[months.length - 1]];
  const year = (of: YearMonth): MonthHeadingPart => ({
    text: monthHeadingYear(firstOf(of), language),
    month: true,
  });
  if (first.year === last.year) {
    const name = [year(first)];
    return { full: name, short: name, range: name[0].text };
  }
  const named = (of: YearMonth) => monthHeadingParts(firstOf(of), language, 'short');
  const spoken = (of: YearMonth) => monthHeading(firstOf(of), language);
  return {
    full: through(named(first), named(last)),
    short: through([year(first)], [year(last)]),
    range: `${spoken(first)} – ${spoken(last)}`,
  };
}
