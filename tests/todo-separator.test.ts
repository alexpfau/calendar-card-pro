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
import {
  type Clock,
  completedText,
  completedWhen,
  dueLong,
  dueText,
  shortDue,
} from '../src/todos/text';
import { intlLocales } from '../src/translations/intl-locales';
import { getTranslations } from '../src/translations/localize';
import { formatTime, isolateClockReadings } from '../src/utils/format';
import { dayTime } from '../src/utils/paging';

beforeAll(() => {
  useIntlLocales(intlLocales);
  useCardTime(formatTime, isolateClockReadings, dayTime);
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

describe('when a to-do was completed, under its details’ title', () => {
  const at = (day: number, hour: number, minute: number) =>
    new Date(2026, 10, day, hour, minute).getTime();

  it('says today or yesterday in the sentence’s own case, else the day', () => {
    const english = clockOf('en');
    expect(completedWhen(at(11, 9, 12), english)).toBe('today, 9:12');
    expect(completedWhen(at(10, 18, 40), english)).toBe('yesterday, 18:40');
    expect(completedWhen(at(9, 8, 4), english)).toBe(completedText(at(9, 8, 4), english));
    // The day before yesterday is a day like any other, not "2 days ago".
    expect(completedWhen(at(9, 8, 4), english)).toMatch(/^Mon, Nov 9, 8:04$/);
    const german = clockOf('de');
    expect(completedWhen(at(11, 9, 12), german)).toBe('heute, 9:12');
    expect(completedWhen(at(10, 18, 40), german)).toBe('gestern, 18:40');
  });

  it.each(SEPARATORS)('joins the word and the time in %s by %j', (language, separator) => {
    expect(completedWhen(at(11, 9, 12), clockOf(language)).endsWith(`${separator}9:12`)).toBe(true);
  });
});
