/**
 * A to-do's day and time are joined by the card's separator, as two parts of an event's time are
 * (`format.ts` › `joinEventTimeParts`): ", " in English, "، " in Arabic, "、" in Japanese, "，" in
 * Chinese and a space in Thai. The to-do lines wrote ", " in every language, so an Arabic row read
 * "متأخرة, الجمعة، 11", a Latin comma beside the Arabic one `Intl` writes.
 *
 * The separators are written out, not read from the translations the code reads them from.
 */

import { beforeAll, describe, expect, it } from 'vitest';

import { useCardTime } from '../src/todos/card-time';
import { dueState, parseDue } from '../src/todos/due';
import { useIntlLocales } from '../src/todos/intl-locales';
import { type Clock, completedText, dueLong, dueText, shortDue } from '../src/todos/text';
import { intlLocales } from '../src/translations/intl-locales';
import { getTranslations } from '../src/translations/localize';
import { formatTime, isolateClockReadings } from '../src/utils/format';

beforeAll(() => {
  useIntlLocales(intlLocales);
  useCardTime(formatTime, isolateClockReadings);
});

/** Wednesday 11 November 2026, 10:00. */
const NOW = new Date(2026, 10, 11, 10, 0).getTime();
const WORDS = { overdue: 'OVERDUE', timePassed: '{when} passed' };

const SEPARATORS: [string, string][] = [
  ['en', ', '],
  ['ar', '، '],
  ['ja', '、'],
  ['zh-cn', '，'],
  ['th', ' '],
];

const clockOf = (language: string): Clock => ({
  language,
  hour24: true,
  twoDigitHours: false,
  now: NOW,
  separator: getTranslations(language).separator,
});

describe('a to-do’s day and time', () => {
  it('read the separator the card’s translations hold', () => {
    expect(SEPARATORS.map(([language]) => getTranslations(language).separator)).toEqual(
      SEPARATORS.map(([, separator]) => separator),
    );
  });

  it.each(SEPARATORS)('are joined in %s by %j', (language, separator) => {
    const clock = clockOf(language);
    const overdue = parseDue('2026-11-09');
    expect(dueText(overdue, dueState(overdue, true, NOW), clock, WORDS)).toMatch(
      new RegExp(`^OVERDUE${separator}\\S`),
    );
    const tomorrow = parseDue('2026-11-12T16:30:00');
    const state = dueState(tomorrow, true, NOW);
    expect(dueText(tomorrow, state, clock, WORDS).endsWith(`${separator}16:30`)).toBe(true);
    expect(shortDue(tomorrow, state, clock, WORDS, false).endsWith(`${separator}16:30`)).toBe(true);
    expect(dueLong(tomorrow, clock).endsWith(`${separator}16:30`)).toBe(true);
    expect(
      completedText(new Date(2026, 10, 9, 8, 4).getTime(), clock).endsWith(`${separator}8:04`),
    ).toBe(true);
    // A day within the week and its time stay apart by a space, as "Fri 17:30" is.
    const friday = parseDue('2026-11-13T17:30:00');
    expect(dueText(friday, dueState(friday, true, NOW), clock, WORDS).endsWith(' 17:30')).toBe(
      true,
    );
  });

  it('reads in English as it did', () => {
    const clock = clockOf('en');
    const overdue = parseDue('2026-11-09');
    expect(dueText(overdue, dueState(overdue, true, NOW), clock, WORDS)).toBe('OVERDUE, Mon 9');
    const tomorrow = parseDue('2026-11-12T16:30:00');
    expect(dueText(tomorrow, dueState(tomorrow, true, NOW), clock, WORDS)).toBe('Tomorrow, 16:30');
  });
});
