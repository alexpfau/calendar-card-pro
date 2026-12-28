/**
 * What the Planner is drawn with, as numbers and words: how tall its months are
 * (`src/year/heights.ts`), what its days call their weekday (`src/year/weekdays.ts`) and what a year is
 * called (`src/year/heading.ts`).
 */

import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import * as Localize from '../src/translations/localize';
import { monthHeadingText } from '../src/utils/paging';
import { weekdayForms } from '../src/utils/weekday-forms';
import { yearHeading } from '../src/year/heading';
import { type HeightsAsk, plannerHeights } from '../src/year/heights';
import { yearMonths } from '../src/year/months';
import { yearStyles } from '../src/year/styles';
import { fittingForm } from '../src/year/weekdays';

const QUIET = Array.from({ length: 12 }, () => 1);
const heights = (room: number | null, more: Partial<HeightsAsk> = {}) => {
  const { size, dates, months, rows, scrolls } = plannerHeights({
    room,
    scale: 1,
    rows: QUIET,
    maxRows: 4,
    ...more,
  });
  const total = dates + months.reduce((sum, each) => sum + each, 0);
  return { size: size.month, total, months, rows, scrolls };
};

describe('the months’ heights', () => {
  it('take the largest size twelve quiet months fit in, and share what is left', () => {
    const sizes = [null, 767, 768, 600, 503, 504, 400].map((room) => {
      const { size, total, scrolls } = heights(room);
      return [room, size, total, scrolls];
    });
    expect(sizes).toEqual([
      [null, 62, 768, false],
      [767, 53, 767, false],
      [768, 62, 768, false],
      [600, 46, 600, false],
      // Not even the smallest fits: the months keep their normal size and scroll.
      [503, 62, 768, true],
      [504, 40, 504, false],
      [400, 62, 768, true],
    ]);
  });

  it('are whole pixels, and no month grows without end', () => {
    expect(new Set(heights(700).months)).toEqual(new Set([57, 56]));
    expect(heights(3000).months).toEqual(QUIET.map(() => 100));
  });

  it('leave the room where it is only the most they may take', () => {
    expect(heights(3000, { most: true }).total).toBe(768);
    expect(heights(700, { most: true }).total).toBe(660);
  });

  it('settle where the room is what they themselves drew', () => {
    for (const rows of [QUIET, QUIET.map((_, at) => (at % 3 ? 1 : 4))]) {
      for (const first of [400, 504, 576, 640, 800, 1200]) {
        let room = first;
        const seen = Array.from({ length: 8 }, () => (room = heights(room, { rows }).total));
        expect(new Set(seen.slice(4)).size, `${first}`).toBe(1);
      }
    }
  });

  it('grow by a row for each trip on one day up to the most, and drop to two before they scroll', () => {
    const busy = QUIET.map((_, at) => (at === 7 ? 6 : 1));
    expect(heights(null, { rows: busy }).months[7]).toBe(62 + 3 * 22);
    expect(heights(null, { rows: busy, maxRows: 0 }).months[7]).toBe(62 + 5 * 22);
    // One row would leave no place for what didn't fit.
    expect(heights(null, { rows: busy, maxRows: 1 }).months[7]).toBe(62 + 22);
    const given = (room: number, most: number[] = busy) => {
      const { size, rows, scrolls } = heights(room, { rows: most });
      return [size, rows, scrolls];
    };
    // Its lines come closer together first, then it gives up one row after another.
    expect(given(768)).toEqual([53, 4, false]);
    expect(given(624)).toEqual([46, 4, false]);
    expect(given(608)).toEqual([46, 3, false]);
    expect(given(592)).toEqual([46, 2, false]);
    expect(
      given(
        600,
        QUIET.map(() => 3),
      ),
    ).toEqual([46, 2, true]);
  });

  it('keep the size of the text whatever the events are', () => {
    const busy = QUIET.map(() => 9);
    const textOf = (room: number, rows: number[]) =>
      plannerHeights({ room, scale: 1, rows, maxRows: 4 }).size.text;
    for (const room of [504, 576, 720, 820, 940]) {
      expect(textOf(room, busy)).toBe(textOf(room, QUIET));
    }
  });

  it('leave a line at the foot, under every bar, where a calendar shades days', () => {
    for (const room of [768, 700, 600, 504]) {
      for (const iconLine of [false, true]) {
        const ask = { room, scale: 1, rows: QUIET, maxRows: 4, iconLine };
        const { size, months } = plannerHeights({ ...ask, tinted: true });
        expect(size.bar + size.foot).toBeLessThanOrEqual(size.bars);
        expect(size.foot).toBeGreaterThanOrEqual(2);
        // A title's line is 1.2 of its size, and none of its letters are cut off.
        expect(size.bar).toBeGreaterThanOrEqual(size.text * 1.2);
        expect(months).toEqual(plannerHeights(ask).months);
        expect(plannerHeights(ask).size.foot).toBe(0);
      }
    }
  });

  it('grow with the text', () => {
    expect(heights(null, { scale: 1.5 })).toMatchObject({ size: 93, total: 36 + 12 * 93 });
  });
});

describe('a weekday', () => {
  const forms = (language: string) =>
    weekdayForms(Localize.getTranslations(language).daysOfWeek, language).map(({ names }) =>
      names.join(' '),
    );

  it('is written in as many letters as the others, as the language counts them', () => {
    expect(forms('en')).toEqual([
      'Sun Mon Tue Wed Thu Fri Sat',
      'Su Mo Tu We Th Fr Sa',
      'S M T W T F S',
    ]);
    // Tors is a letter longer than the others.
    expect(forms('sv')[0]).toBe('Sön Mån Tis Ons Tor Fre Lör');
    expect(forms('bg')[0]).toBe('не по вт ср че пе съ');
    // Sz and Cs are one letter each.
    expect(forms('hu')[0]).toBe('Va Hé Ke Sze Csü Pé Szo');
    expect(forms('vi')[0]).toBe('CN T2 T3 T4 T5 T6 T7');
    expect(forms('lt')[1]).toBe('Se Pi An Tr Ke Pe Še');
    // Two letters of Portuguese would say two days alike, as any cut of Thai would.
    expect(forms('pt')).toEqual(['Dom Seg Ter Qua Qui Sex Sáb', 'D S T Q Q S S']);
    expect(forms('th')[0]).toBe('อา จ อ พ พฤ ศ ส');
  });

  it('is said in the longest form that fits, the first day marked where one letter is left', () => {
    const en = weekdayForms(Localize.getTranslations('en').daysOfWeek, 'en');
    const fits = (room: number) => fittingForm(en, room, room + 3, (text) => text.length * 6);
    expect([fits(18), fits(17), fits(11), fits(3)].map(({ names }) => names[1])).toEqual([
      'Mon',
      'Mo',
      'M',
      'M',
    ]);
    expect([fits(12), fits(11)].map(({ marksFirst }) => marksFirst)).toEqual([false, true]);
  });

  it('is left out where two neighbors would stand over one another', () => {
    const hu = weekdayForms(Localize.getTranslations('hu').daysOfWeek, 'hu');
    const drawn = (day: number) => fittingForm(hu, day - 4, day - 1, (text) => text.length * 6);
    // Its Sz and Cs, side by side, are two letters of 12 px.
    expect([drawn(13).names[3], drawn(12)]).toEqual([
      'Sz',
      { names: Array.from({ length: 7 }, () => ''), marksFirst: false },
    ]);
  });
});

describe('a year’s name', () => {
  const name = (startMonth: unknown, language = 'en') => {
    const { full, short, range } = yearHeading(
      yearMonths(startMonth, new Date(2026, 11, 9)),
      language,
    );
    return [monthHeadingText(full), monthHeadingText(short), range];
  };

  it('is its first and last month, or the year alone from January', () => {
    expect(name('current')).toEqual([
      'Dec 2026 – Nov 2027',
      '2026 – 2027',
      'December 2026 – November 2027',
    ]);
    expect(name('january')).toEqual(['2026', '2026', '2026']);
    expect(name(8)[0]).toBe('Aug 2026 – Jul 2027');
    expect(name('current', 'de')[0]).toBe('Dez 2026 – Nov 2027');
  });

  it('counts its years as the language does', () => {
    expect(name('current', 'th')[1]).toBe('2569 – 2570');
  });
});

describe('today’s tile over its days', () => {
  const NAMES = ['.current > .year-name > b', '.current > .year-name > .year-month-name > b'];
  /** The rules a selector is in outside at-rules, one entry per declaration. */
  const drawn = (selector: string) =>
    declarations(yearStyles.cssText).filter(
      ({ at, selectors }) => at.length === 0 && selectors.includes(selector),
    );

  it.each(NAMES)(
    'gives today’s month the same ground, corners and ink, by one rule: %s',
    (name) => {
      const LOOK = ['background-color', 'border-radius', 'color'];
      const look = (selector: string) =>
        drawn(selector).filter(({ property }) => LOOK.includes(property));
      expect(
        look('.year-date.today > b')
          .map(({ property }) => property)
          .sort(),
      ).toEqual(['background-color', ...LOOK].sort());
      expect(look(name)).toEqual(look('.year-date.today > b'));
    },
  );

  it.each([...NAMES, ...NAMES.map((each) => each.replace('.year-name', '.columns-name'))])(
    'is outlined in forced colors, which take its fill, and leaves a focus ring its place: %s',
    (name) => {
      const forced = declarations(yearStyles.cssText).filter(
        ({ at, property }) =>
          at.some((each) => each.includes('forced-colors')) && property === 'outline',
      );
      const own = name
        .replace(/^\.current > \.columns/, '.columns-month.current > .columns')
        .replace('.year-month-name', '.year-month-name:not(:focus-visible)');
      expect(forced.filter(({ selectors }) => selectors.includes(own))).toHaveLength(1);
      expect(forced.some(({ selectors }) => selectors.includes(name) && own !== name)).toBe(false);
    },
  );

  it.each(NAMES)('hangs out of a month’s name by what it is wider and taller: %s', (name) => {
    const of = Object.fromEntries(drawn(name).map(({ property, value }) => [property, value]));
    const sides = (value: string) => value.split(' ').map(parseFloat);
    expect(sides(of.margin)).toEqual(sides(of.padding).map((side) => -side));
  });

  it('is no wider than its column, but for a number that is, and gives up the air beside it first', () => {
    const own = declarations(yearStyles.cssText).filter(({ at }) => at.length === 0);
    const of = (selector: string) =>
      Object.fromEntries(
        own
          .filter(({ selectors }) => selectors.includes(selector))
          .map(({ property, value }) => [property, value]),
      );
    expect(of('.year-date.today > b')).toMatchObject({
      display: 'grid',
      // Air on either side that gives way, and the number, which doesn't.
      'grid-template-columns': 'minmax(0, 0.45em) auto minmax(0, 0.45em)',
      // Drawn larger by the browser itself, the number is wider than its day, and keeps its ground.
      'min-width': 'min-content',
      'max-width': '100%',
    });
    expect(
      Object.keys(of('.year-date.today > b')).filter((key) =>
        /^(margin|padding(-inline.*)?$)/.test(key),
      ),
    ).toEqual([]);
  });
});
