/**
 * Relative times in the languages whose Day.js words are wrong (`INTL_WORDED`): `Intl` writes
 * them, for the unit and count Day.js chose.
 *
 * The expected strings are `Intl`'s, from its CLDR data, written out so a change in either the
 * table or the formatter shows here. The sweep at the end reads the unit and count from Day.js
 * itself, through a locale whose words are its own tokens, rather than from the English phrase
 * the card reads them from, so the two ways have to agree.
 *
 * No day arithmetic changes here: Day.js measures as it did, which its own DST tests cover. So
 * this file runs in the UTC project only.
 */
import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INTL_WORDED, getRelativeTimeString } from '../src/translations/dayjs';
import { forgetIntlFormats, intlLocales } from '../src/translations/intl-locales';
import { getCountdownString } from '../src/utils/format';

const REFERENCE = new Date(2026, 0, 10, 0, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The relative time of a moment this far from the reference. */
const at = (offset: number, language: string) =>
  getRelativeTimeString(new Date(REFERENCE.getTime() + offset), language, REFERENCE);

/** The same, a number of local calendar months away. */
const months = (count: number, language: string) => {
  const target = new Date(REFERENCE);
  target.setMonth(target.getMonth() + count);
  return getRelativeTimeString(target, language, REFERENCE);
};

afterEach(() => {
  vi.restoreAllMocks();
  forgetIntlFormats();
});

describe('the languages Intl words', () => {
  it('names exactly the languages whose Day.js words are wrong', () => {
    expect(INTL_WORDED).toEqual({
      ar: 'every',
      hr: 'every',
      lt: 'every',
      'zh-cn': 'every',
      'zh-tw': 'every',
      is: 'counts',
      lv: 'counts',
      ro: 'counts',
      sr: 'counts',
      'sr-latn': 'counts',
    });
  });

  it.each([
    // Arabic: Day.js wrote "بعد 2 أيام" and "بعد 11 أيام", one form for every count.
    ['ar', 'in 2 days', 2 * DAY, 'خلال يومين'],
    ['ar', 'in 11 days', 11 * DAY, 'خلال 11 يومًا'],
    ['ar', '3 hours ago', -3 * HOUR, 'قبل 3 ساعات'],
    // Croatian: Day.js wrote "za 21 dana", "za 2 mjeseci", "za godina" and "prije sat".
    ['hr', 'in 21 days', 21 * DAY, 'za 21 dan'],
    ['hr', 'in 2 days', 2 * DAY, 'za 2 dana'],
    ['hr', '1 hour ago', -HOUR, 'prije 1 sat'],
    ['hr', 'in 3 minutes', 3 * MINUTE, 'za 3 minute'],
    // Lithuanian: Day.js wrote "už 2 dienas", "už valandą" and "prieš 21 dienas".
    ['lt', 'in 2 days', 2 * DAY, 'po 2 dienų'],
    ['lt', 'in 1 hour', HOUR, 'po 1 valandos'],
    ['lt', '21 days ago', -21 * DAY, 'prieš 21 dieną'],
    // Chinese: Day.js wrote "2 天内", "within 2 days", and "1 分钟内".
    ['zh-cn', 'in 2 days', 2 * DAY, '2天后'],
    ['zh-cn', 'in 1 minute', MINUTE, '1分钟后'],
    ['zh-cn', '21 days ago', -21 * DAY, '21天前'],
    ['zh-tw', 'in 2 days', 2 * DAY, '2 天後'],
    // Icelandic, Latvian, Romanian and Serbian: a count Day.js wrote in the wrong form.
    ['is', 'in 11 days', 11 * DAY, 'eftir 11 daga'],
    ['lv', 'in 21 days', 21 * DAY, 'pēc 21 dienas'],
    ['lv', '21 days ago', -21 * DAY, 'pirms 21 dienas'],
    ['ro', 'in 21 days', 21 * DAY, 'peste 21 de zile'],
    ['sr', '21 days ago', -21 * DAY, 'пре 21 дана'],
    ['sr-latn', '21 days ago', -21 * DAY, 'pre 21 dana'],
  ])('writes %s %s as %j', (language, _label, offset, expected) => {
    expect(at(offset, language)).toBe(expected);
  });

  it('counts months and years in Intl where Day.js counted them wrongly', () => {
    expect([months(2, 'hr'), months(12, 'hr'), months(2, 'lt'), months(1, 'zh-cn')]).toEqual([
      'za 2 mjeseca',
      'za 1 godinu',
      'po 2 mėnesių',
      '1个月后',
    ]);
  });

  it("keeps Day.js's words for one where only its counts were wrong", () => {
    expect([
      months(1, 'is'),
      months(1, 'lv'),
      months(1, 'ro'),
      at(HOUR, 'sr'),
      at(2 * DAY, 'lv'),
      at(2 * DAY, 'ro'),
    ]).toEqual([
      'eftir mánuð',
      'pēc mēneša',
      'peste o lună',
      'за један сат',
      'pēc 2 dienām',
      'peste 2 zile',
    ]);
  });

  it("says now for under 45 seconds where every phrase is Intl's, and a few seconds elsewhere", () => {
    expect([at(20_000, 'hr'), at(-20_000, 'lt'), at(20_000, 'zh-cn')]).toEqual([
      'sad',
      'dabar',
      '现在',
    ]);
    expect([at(20_000, 'is'), at(20_000, 'en')]).toEqual([
      'eftir nokkrar sekúndur',
      'in a few seconds',
    ]);
  });

  it("leaves every other language with Day.js's words", () => {
    // Controls: each differs from Intl in style only ("dentro de 3 días", "om 3 døgn", "3 日後"),
    // and English reads "in a month" rather than "in 1 month".
    expect([
      at(3 * DAY, 'es'),
      at(3 * DAY, 'nb'),
      at(3 * DAY, 'ja'),
      months(1, 'en'),
      at(21 * DAY, 'de'),
    ]).toEqual(['en 3 días', 'om 3 dager', '3日後', 'in a month', 'in 21 Tagen']);
  });

  it('counts down in Intl for those languages', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-08T09:00:00Z'));
    try {
      const event = {
        start: { dateTime: '2026-09-10T08:00:00Z' },
        end: { dateTime: '2026-09-10T09:00:00Z' },
      };
      expect(getCountdownString(event, 'lt')).toBe('po 2 dienų');
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps Day.js's words where the browser cannot write the language", () => {
    // As Chromium cannot write Icelandic without Home Assistant's polyfill: Day.js's Icelandic,
    // wrong count and all, rather than English.
    vi.spyOn(Intl.RelativeTimeFormat, 'supportedLocalesOf').mockReturnValue([]);
    forgetIntlFormats();
    expect([at(11 * DAY, 'is'), at(21 * DAY, 'hr')]).toEqual(['eftir 11 dag', 'za 21 dana']);
  });
});

describe('the unit and count Intl is given', () => {
  // A locale whose words are Day.js's own tokens: "+dd:5" is "in 5 days" as Day.js chose it.
  dayjs.locale(
    {
      name: 'token-probe',
      relativeTime: {
        future: '+%s',
        past: '-%s',
        s: 's:0',
        m: 'm:1',
        mm: 'mm:%d',
        h: 'h:1',
        hh: 'hh:%d',
        d: 'd:1',
        dd: 'dd:%d',
        M: 'M:1',
        MM: 'MM:%d',
        y: 'y:1',
        yy: 'yy:%d',
      },
    } as unknown as Parameters<typeof dayjs.locale>[0],
    undefined,
    true,
  );
  const UNITS: Record<string, Intl.RelativeTimeFormatUnit> = {
    s: 'second',
    m: 'minute',
    h: 'hour',
    d: 'day',
    M: 'month',
    y: 'year',
  };
  const DAYJS_NAMES: Record<string, string> = { sr: 'sr-cyrl', 'sr-latn': 'sr' };

  /** Offsets across every Day.js threshold, both ways, out to two years. */
  function offsets(): number[] {
    const found = new Set<number>();
    for (let seconds = 0; seconds <= 3 * 3600; seconds += 13) found.add(seconds * 1000);
    for (let minutes = 180; minutes <= 800 * 24 * 60; minutes += 601) found.add(minutes * MINUTE);
    // Both sides of each rounding boundary, where Day.js moves from one count or unit to the next.
    for (const [unit, last] of [
      [1000, 90],
      [MINUTE, 90],
      [HOUR, 36],
      [DAY, 46],
    ]) {
      for (let value = 0; value <= last; value++) {
        for (const delta of [-1, 0, 1]) found.add((value + 0.5) * unit + delta);
      }
    }
    return [...found, ...[...found].map((offset) => -offset)];
  }

  it('is the unit and count Day.js chose, for every language Intl words', () => {
    const mismatches: string[] = [];
    let checked = 0;
    for (const [language, worded] of Object.entries(INTL_WORDED)) {
      const always = new Intl.RelativeTimeFormat(intlLocales(language), { numeric: 'always' });
      const auto = new Intl.RelativeTimeFormat(intlLocales(language), { numeric: 'auto' });
      for (const offset of offsets()) {
        const target = new Date(REFERENCE.getTime() + offset);
        const token = dayjs(target).locale('token-probe').from(dayjs(REFERENCE));
        const [unitKey, digits] = token.slice(1).split(':');
        const count = Number(digits);
        const sign = token.startsWith('+') ? 1 : -1;
        const unit = UNITS[unitKey.charAt(0)];
        const own = dayjs(target)
          .locale(DAYJS_NAMES[language] ?? language)
          .from(dayjs(REFERENCE));
        const expected =
          unit === 'second'
            ? worded === 'every'
              ? auto.format(0, 'second')
              : own
            : worded === 'counts' && unitKey.length === 1
              ? own
              : always.format(sign * count, unit);
        const actual = getRelativeTimeString(target, language, REFERENCE);
        checked += 1;
        if (actual !== expected) mismatches.push(`${language} ${offset}: ${actual} ≠ ${expected}`);
      }
    }
    // The denominator, so a sweep that checked nothing cannot pass.
    expect(checked).toBeGreaterThan(9 * 5_000);
    expect(mismatches.slice(0, 5)).toEqual([]);
    // A measured sweep of more than 45,000 offsets, not a leak: about 1 s alone, but over the
    // default 5 s on a loaded CI runner.
  }, 30_000);
});
