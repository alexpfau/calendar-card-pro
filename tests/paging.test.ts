/**
 * The pure rules of paging through dates: how long a page is, where home is, where the arrows
 * and the date picker lead, and what the toolbar calls a page: its month, and its dates.
 *
 * Everything here is a local calendar day, so this file runs under the `unit` project's UTC;
 * `paging.dst.test.ts` runs the arithmetic across daylight-saving changes in three zones.
 * Labels are compared against `Intl`'s own answers on the pinned Node, written out rather
 * than derived from `Intl` again here, so a change to how a label is built shows up as a
 * changed string.
 */

import { readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { headingOracle } from './helpers/short-month';
import * as Paging from '../src/utils/paging';

/** Every card language, as the card's own translation files name them. */
const CARD_LANGUAGES = readdirSync('src/translations/languages')
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace(/\.json$/, ''));

/** A Wednesday, mid-month and mid-year: no week, month or year boundary by accident. */
const NOW = new Date(2026, 5, 17, 10, 0);

const day = (year: number, month: number, date: number): Date => new Date(year, month - 1, date);

/** `Intl`'s range separator: an en dash between thin spaces. */
const TO = '\u2009–\u2009';
const key = (date: Date): string => Paging.pageKey(date);
/** A heading with every space the same: `Intl`'s parts write one plain where its text has it no-break. */
const plain = (text: string): string => text.replace(/\s/g, ' ');

describe('page length', () => {
  it('is every configured day, or the columns drawn while the layout drops some', () => {
    expect(Paging.pageSpan(7, 0)).toBe(7);
    expect(Paging.pageSpan(7, 7)).toBe(7);
    expect(Paging.pageSpan(7, 4)).toBe(4);
    expect(Paging.pageSpan(1, 0)).toBe(1);
  });

  it('is never shorter than a day', () => {
    expect(Paging.pageSpan(0, 0)).toBe(1);
    expect(Paging.pageSpan(Number.NaN, 0)).toBe(1);
  });
});

describe('home', () => {
  it('is the configured window when every day is drawn', () => {
    const home = Paging.homeRange(day(2026, 6, 15), 7, 0, NOW);
    expect(key(home.start)).toBe('2026-06-15');
    expect(home.days).toBe(7);
  });

  it('starts at today while the layout drops columns and today is in the window', () => {
    const home = Paging.homeRange(day(2026, 6, 15), 7, 3, NOW);
    expect(key(home.start)).toBe('2026-06-17');
    expect(home.days).toBe(3);
  });

  it('stays inside the window at either end, as the drawn slice does', () => {
    // Today near the end: the slice ends on the window's last day rather than past it, so
    // June 12 to 18 drawn four days wide is the 15th to the 18th.
    expect(key(Paging.homeRange(day(2026, 6, 12), 7, 4, NOW).start)).toBe('2026-06-15');
    // A window still to come starts where it starts.
    expect(key(Paging.homeRange(day(2026, 6, 20), 7, 4, NOW).start)).toBe('2026-06-20');
    // A window already past shows its last days.
    expect(key(Paging.homeRange(day(2026, 6, 1), 7, 4, NOW).start)).toBe('2026-06-04');
  });

  it('takes a start given at any time of day as that day', () => {
    expect(key(Paging.homeRange(new Date(2026, 5, 15, 13, 45), 7, 0, NOW).start)).toBe(
      '2026-06-15',
    );
  });
});

describe('the arrows and the date picker', () => {
  it('step by exactly the page, so pages join up', () => {
    const start = day(2026, 6, 15);
    expect(key(Paging.stepPage(start, 7, 1))).toBe('2026-06-22');
    expect(key(Paging.stepPage(start, 7, -1))).toBe('2026-06-08');
    expect(key(Paging.stepPage(start, 3, 1))).toBe('2026-06-18');
  });

  it('cross a month and a year by calendar days', () => {
    expect(key(Paging.stepPage(day(2026, 12, 28), 7, 1))).toBe('2027-01-04');
    expect(key(Paging.stepPage(day(2026, 3, 1), 1, -1))).toBe('2026-02-28');
  });

  it('open the page holding a picked day, lined up with home', () => {
    const home = { start: day(2026, 6, 15), days: 7 };
    expect(key(Paging.pageContaining(day(2026, 7, 2), home, 7))).toBe('2026-06-29');
    expect(key(Paging.pageContaining(day(2026, 6, 28), home, 7))).toBe('2026-06-22');
    // Before home as well: the page runs Monday to Sunday like home's.
    expect(key(Paging.pageContaining(day(2026, 6, 1), home, 7))).toBe('2026-06-01');
    expect(key(Paging.pageContaining(day(2026, 6, 7), home, 7))).toBe('2026-06-01');
    // A picked day inside home is home.
    expect(key(Paging.pageContaining(day(2026, 6, 21), home, 7))).toBe('2026-06-15');
  });

  it('know which days a page covers', () => {
    const page = { start: day(2026, 6, 15), days: 7 };
    expect(Paging.rangeContains(page, day(2026, 6, 15))).toBe(true);
    expect(Paging.rangeContains(page, new Date(2026, 5, 21, 23, 59))).toBe(true);
    expect(Paging.rangeContains(page, day(2026, 6, 22))).toBe(false);
    expect(Paging.rangeContains(page, day(2026, 6, 14))).toBe(false);
  });
});

describe('a layout that pages through weeks (#1473)', () => {
  /** Monday to Friday, the week of June 15, Monday first. */
  const WORK_WEEK = { start: day(2026, 6, 15), days: 5 };
  const MONDAY = 1;

  /** Every page start a walk reaches, one press at a time. */
  function walk(
    from: Date,
    window: Paging.PageRange,
    columns: number,
    direction: -1 | 1,
    presses: number,
    firstDayOfWeek = MONDAY,
  ): string[] {
    const reached: string[] = [];
    let page = from;
    for (let press = 0; press < presses; press += 1) {
      page = Paging.weekPageStep(page, window, columns, firstDayOfWeek, direction);
      reached.push(key(page));
    }
    return reached;
  }

  /** How many days each page of a walk covers. */
  const lengths = (starts: string[], window: Paging.PageRange, columns: number): number[] =>
    starts.map((start) => Paging.weekPageDays(Paging.pageStart(start), window, columns, MONDAY));

  it('is a week-relative start date and fewer than seven days, whatever the width', () => {
    expect(Paging.pagesByWeek('start_of_week', 5, MONDAY)).toBe(true);
    expect(Paging.pagesByWeek(' Start_Of_Week + 1 ', 3, MONDAY)).toBe(true);
    expect(Paging.pagesByWeek('start_of_week-1w', 1, MONDAY)).toBe(true);
    expect(Paging.pagesByWeek('start_of_week', 7, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek('start_of_week', 10, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek('today', 5, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek('monday', 5, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek('2026-06-15', 5, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek(undefined, 5, MONDAY)).toBe(false);
    // A malformed expression opens on today, so it pages as any other card does.
    expect(Paging.pagesByWeek('start_of_week+typo', 5, MONDAY)).toBe(false);
    expect(Paging.pagesByWeek('start_of_week+100000001', 5, MONDAY)).toBe(false);
    // The offset resolves with the card's own first weekday: under a Saturday start the week
    // starts on June 20 itself, five days after Monday's, which carries this offset past the
    // dates a Date holds where Monday's does not.
    const edge = 'start_of_week+99979377';
    const june20 = new Date(2026, 5, 20, 12);
    expect(Paging.pagesByWeek(edge, 5, MONDAY, june20)).toBe(true);
    expect(Paging.pagesByWeek(edge, 5, 6, june20)).toBe(false);
  });

  it('moves a week at a time where every day is drawn', () => {
    expect(walk(WORK_WEEK.start, WORK_WEEK, 5, 1, 3)).toEqual([
      '2026-06-22',
      '2026-06-29',
      '2026-07-06',
    ]);
    expect(walk(WORK_WEEK.start, WORK_WEEK, 5, -1, 2)).toEqual(['2026-06-08', '2026-06-01']);
    expect(lengths(['2026-06-22', '2026-06-08'], WORK_WEEK, 5)).toEqual([5, 5]);
  });

  it('walks the window by two days drawn, and leaps the weekend both ways', () => {
    const forward = walk(WORK_WEEK.start, WORK_WEEK, 2, 1, 6);
    expect(forward).toEqual([
      '2026-06-17',
      '2026-06-19',
      '2026-06-22',
      '2026-06-24',
      '2026-06-26',
      '2026-06-29',
    ]);
    // Friday stands alone, so Saturday never appears.
    expect(lengths(forward, WORK_WEEK, 2)).toEqual([2, 1, 2, 2, 1, 2]);

    const back = walk(Paging.pageStart('2026-06-29'), WORK_WEEK, 2, -1, 6);
    expect(back).toEqual([
      '2026-06-26',
      '2026-06-24',
      '2026-06-22',
      '2026-06-19',
      '2026-06-17',
      '2026-06-15',
    ]);
    // From the window's first page, back to the previous window's last.
    expect(walk(WORK_WEEK.start, WORK_WEEK, 2, -1, 1)).toEqual(['2026-06-12']);
  });

  it('ends the window on a page as long as the others where pages are even', () => {
    const even = (from: Date, columns: number, direction: -1 | 1, presses: number): string[] => {
      const reached: string[] = [];
      let page = from;
      for (let press = 0; press < presses; press += 1) {
        page = Paging.weekPageStep(page, WORK_WEEK, columns, MONDAY, direction, true);
        reached.push(key(page));
      }
      return reached;
    };
    // Monday, Wednesday, then Thursday and Friday: never Friday alone, never the weekend.
    expect(even(WORK_WEEK.start, 2, 1, 4)).toEqual([
      '2026-06-17',
      '2026-06-18',
      '2026-06-22',
      '2026-06-24',
    ]);
    expect(even(Paging.pageStart('2026-06-22'), 2, -1, 4)).toEqual([
      '2026-06-18',
      '2026-06-17',
      '2026-06-15',
      '2026-06-11',
    ]);
    // Three at a time, Monday to Wednesday, then Wednesday to Friday; four, Tuesday to Friday.
    expect(even(WORK_WEEK.start, 3, 1, 2)).toEqual(['2026-06-17', '2026-06-22']);
    expect(even(WORK_WEEK.start, 3, -1, 1)).toEqual(['2026-06-10']);
    expect(even(WORK_WEEK.start, 4, 1, 2)).toEqual(['2026-06-16', '2026-06-22']);
    // A day that rests off the walk, as a finger leaves one, moves on toward the last page.
    expect(even(Paging.pageStart('2026-06-16'), 2, 1, 2)).toEqual(['2026-06-18', '2026-06-22']);
    // Every day of the window drawn: one page a week, as without.
    expect(even(WORK_WEEK.start, 5, 1, 1)).toEqual(['2026-06-22']);
    const home = Paging.homeWeekPage(WORK_WEEK, 2, new Date(2026, 5, 20, 10), true);
    expect(`${key(home.start)}+${home.days}`).toBe('2026-06-18+2');
    expect(key(Paging.weekPageStart(day(2026, 6, 19), WORK_WEEK, 2, MONDAY, true))).toBe(
      '2026-06-18',
    );
  });

  it('walks the window a day at a time where one day is drawn', () => {
    expect(walk(WORK_WEEK.start, WORK_WEEK, 1, 1, 6)).toEqual([
      '2026-06-16',
      '2026-06-17',
      '2026-06-18',
      '2026-06-19',
      '2026-06-22',
      '2026-06-23',
    ]);
    expect(walk(Paging.pageStart('2026-06-22'), WORK_WEEK, 1, -1, 2)).toEqual([
      '2026-06-19',
      '2026-06-18',
    ]);
  });

  it('keeps a page a change of width left off the walk inside its window', () => {
    // Wednesday to Thursday drawn two days at a time, then three: Wednesday to Friday.
    const wednesday = Paging.pageStart('2026-06-17');
    expect(Paging.weekPageDays(wednesday, WORK_WEEK, 3, MONDAY)).toBe(3);
    expect(walk(wednesday, WORK_WEEK, 3, 1, 1)).toEqual(['2026-06-22']);
    expect(walk(wednesday, WORK_WEEK, 3, -1, 2)).toEqual(['2026-06-15', '2026-06-11']);
    // The previous window's last page, three days at a time: Thursday and Friday.
    expect(Paging.weekPageDays(Paging.pageStart('2026-06-11'), WORK_WEEK, 3, MONDAY)).toBe(2);
    expect(walk(Paging.pageStart('2026-06-15'), WORK_WEEK, 3, -1, 1)).toEqual(['2026-06-11']);
  });

  it('opens home on the page holding today, or the window page nearest it', () => {
    const at = (date: number): string => {
      const home = Paging.homeWeekPage(WORK_WEEK, 2, new Date(2026, 5, date, 10));
      return `${key(home.start)}+${home.days}`;
    };
    expect(at(15)).toBe('2026-06-15+2');
    expect(at(16)).toBe('2026-06-15+2');
    expect(at(17)).toBe('2026-06-17+2');
    expect(at(18)).toBe('2026-06-17+2');
    expect(at(19)).toBe('2026-06-19+1');
    expect(at(20)).toBe('2026-06-19+1');
    expect(at(14)).toBe('2026-06-15+2');
    const wide = Paging.homeWeekPage(WORK_WEEK, 5, NOW);
    expect(`${key(wide.start)}+${wide.days}`).toBe('2026-06-15+5');
  });

  it("opens a picked day on its window's page that holds it", () => {
    const pick = (date: Date, columns: number, firstDayOfWeek = MONDAY): string =>
      key(Paging.weekPageStart(date, WORK_WEEK, columns, firstDayOfWeek));
    expect(pick(day(2026, 7, 9), 5)).toBe('2026-07-06');
    expect(pick(day(2026, 7, 9), 2)).toBe('2026-07-08');
    expect(pick(day(2026, 7, 10), 2)).toBe('2026-07-10');
    expect(pick(day(2026, 5, 27), 1)).toBe('2026-05-27');
    // A weekend day falls to the last page of its own week's window under a Monday start…
    expect(pick(day(2026, 7, 11), 2)).toBe('2026-07-10');
    expect(pick(day(2026, 7, 12), 5)).toBe('2026-07-06');
    // …and a Sunday to the first page of the window after it under a Sunday start.
    expect(pick(day(2026, 7, 12), 5, 0)).toBe('2026-07-13');
    expect(pick(day(2026, 7, 12), 2, 0)).toBe('2026-07-13');
  });

  it('walks a window that crosses the first weekday without skipping or repeating a day', () => {
    // `start_of_week+3` under a Monday start, five days: Thursday to Monday.
    const thursday = { start: day(2026, 6, 18), days: 5 };
    const forward = walk(thursday.start, thursday, 2, 1, 4);
    expect(forward).toEqual(['2026-06-20', '2026-06-22', '2026-06-25', '2026-06-27']);
    expect(lengths(forward, thursday, 2)).toEqual([2, 1, 2, 2]);
    expect(walk(Paging.pageStart('2026-06-25'), thursday, 2, -1, 4)).toEqual([
      '2026-06-22',
      '2026-06-20',
      '2026-06-18',
      '2026-06-15',
    ]);
    expect(walk(thursday.start, thursday, 5, 1, 1)).toEqual(['2026-06-25']);
    const pick = (date: Date, columns: number): string =>
      key(Paging.weekPageStart(date, thursday, columns, MONDAY));
    expect(pick(day(2026, 6, 22), 2)).toBe('2026-06-22');
    expect(pick(day(2026, 6, 22), 5)).toBe('2026-06-18');
    // Between windows, a day goes to the window in its own week.
    expect(pick(day(2026, 6, 23), 2)).toBe('2026-06-22');
    expect(pick(day(2026, 6, 24), 5)).toBe('2026-06-18');

    // `start_of_week+5` under a Monday start: Saturday to Wednesday.
    const saturday = { start: day(2026, 6, 20), days: 5 };
    expect(walk(saturday.start, saturday, 2, 1, 3)).toEqual([
      '2026-06-22',
      '2026-06-24',
      '2026-06-27',
    ]);
    expect(key(Paging.weekPageStart(day(2026, 6, 22), saturday, 2, MONDAY))).toBe('2026-06-22');
    expect(key(Paging.weekPageStart(day(2026, 6, 26), saturday, 2, MONDAY))).toBe('2026-06-24');
  });

  it('walks windows that start on another first weekday', () => {
    // `start_of_week` under a Sunday start, three days: Sunday to Tuesday.
    const sunday = { start: day(2026, 6, 14), days: 3 };
    expect(walk(sunday.start, sunday, 3, 1, 2, 0)).toEqual(['2026-06-21', '2026-06-28']);
    expect(walk(sunday.start, sunday, 2, 1, 3, 0)).toEqual([
      '2026-06-16',
      '2026-06-21',
      '2026-06-23',
    ]);
    expect(walk(sunday.start, sunday, 2, -1, 2, 0)).toEqual(['2026-06-09', '2026-06-07']);
    expect(Paging.weekPageDays(day(2026, 6, 16), sunday, 2, 0)).toBe(1);

    // `start_of_week` under a Saturday start, five days: Saturday to Wednesday.
    const saturday = { start: day(2026, 6, 13), days: 5 };
    expect(walk(saturday.start, saturday, 5, 1, 2, 6)).toEqual(['2026-06-20', '2026-06-27']);
    expect(walk(saturday.start, saturday, 2, -1, 1, 6)).toEqual(['2026-06-10']);
    expect(key(Paging.weekPageStart(day(2026, 6, 19), saturday, 2, 6))).toBe('2026-06-17');
  });
});

describe("the range's name", () => {
  const label = (start: Date, days: number, language = 'en') =>
    Paging.rangeLabel({ start, days }, language, NOW);

  it('names a page of this year without the year', () => {
    expect(label(day(2026, 6, 15), 7)).toBe(`Jun 15${TO}21`);
    expect(label(day(2026, 6, 29), 7)).toBe(`Jun 29${TO}Jul 5`);
  });

  it('names a single day with its weekday', () => {
    expect(label(day(2026, 6, 17), 1)).toBe('Wed, Jun 17');
  });

  it('names the year of a page in another year, once, at its end', () => {
    expect(label(day(2027, 3, 1), 7)).toBe(`Mar 1${TO}7, 2027`);
    expect(label(day(2025, 3, 1), 1)).toBe('Sat, Mar 1, 2025');
    // In June the nearest New Year's Day is the one just gone, so December's turn is named.
    expect(label(day(2026, 12, 28), 7)).toBe(`Dec 28${TO}Jan 3, 2027`);
  });

  it('leaves the year off the turn of the year nearest today, and only that one', () => {
    const october = new Date(2026, 9, 25);
    const january = new Date(2026, 0, 2);
    const at = (start: Date, now: Date) => Paging.rangeLabel({ start, days: 7 }, 'en', now);

    expect(at(day(2026, 12, 28), october)).toBe(`Dec 28${TO}Jan 3`);
    expect(at(day(2025, 12, 29), january)).toBe(`Dec 29${TO}Jan 4`);
    // Last year's turn, seen in October, would otherwise read as the coming one.
    expect(at(day(2025, 12, 29), october)).toBe(`Dec 29${TO}Jan 4, 2026`);
    expect(at(day(2024, 12, 29), january)).toBe(`Dec 29${TO}Jan 4, 2025`);
  });

  it("joins the turn of the year with each language's own separator", () => {
    // Korean and Hungarian end a date with a suffix `Intl` writes once for a whole range; it
    // stays with each date and leaves the separator alone.
    const october = new Date(2026, 9, 25);
    const at = (language: string) =>
      Paging.rangeLabel({ start: day(2026, 12, 28), days: 7 }, language, october);
    expect(at('ko')).toBe('12월 28일~1월 3일');
    expect(at('hu')).toBe(`dec. 28.${TO}jan. 3.`);
    expect(at('he')).toBe('28 בדצמ׳–3 בינו׳');
    expect(at('de')).toBe(`28. Dez.${TO}3. Jan.`);
  });

  it("follows each language's own order and punctuation", () => {
    expect(label(day(2026, 6, 29), 7, 'de')).toBe(`29. Juni${TO}5. Juli`);
    expect(label(day(2026, 6, 29), 7, 'en-GB')).toBe(`29 Jun${TO}5 Jul`);
    expect(label(day(2026, 6, 29), 7, 'he')).toBe('29 ביוני–5 ביולי');
  });

  it('falls back to English for a language Intl does not know', () => {
    expect(label(day(2026, 6, 15), 7, 'not-a-language-code-at-all')).toBe(`Jun 15${TO}21`);
  });
});

describe('the month heading', () => {
  it('names the month the first day falls in, never two', () => {
    expect(Paging.monthHeading(day(2026, 11, 30), 'en')).toBe('November 2026');
    expect(Paging.monthHeading(day(2026, 12, 28), 'en')).toBe('December 2026');
    expect(Paging.monthHeading(day(2026, 6, 17), 'de')).toBe('Juni 2026');
  });

  it('capitalizes a month that leads, and leaves a year that leads as Intl writes it', () => {
    expect(Paging.monthHeading(day(2026, 11, 1), 'pl')).toBe('Listopad 2026');
    expect(Paging.monthHeading(day(2026, 11, 1), 'fr')).toBe('Novembre 2026');
    expect(Paging.monthHeading(day(2026, 11, 1), 'lt')).toBe('2026 m. lapkritis');
    expect(Paging.monthHeading(day(2026, 11, 1), 'hu')).toBe('2026. november');
    expect(Paging.monthHeading(day(2026, 11, 1), 'he')).toBe('נובמבר 2026');
  });

  it("writes the short form with the card's own name of the month, without a dot, and the year", () => {
    const short = (language: string, month: number) =>
      Paging.monthHeading(day(2026, month, 1), language, 'short').replace(/\u202f|\u00a0/g, ' ');
    expect(['en', 'de', 'fr', 'fi', 'pt'].map((language) => short(language, 12))).toEqual([
      'Dec 2026',
      'Dez 2026',
      'Déc 2026',
      'Joulu 2026',
      'Dez 2026',
    ]);
    expect([short('de', 9), short('de', 6)]).toEqual(['Sep 2026', 'Jun 2026']);
    // The order stays the language's, and a month inside the heading its small letter.
    expect([short('hu', 12), short('lv', 12), short('eu', 12)]).toEqual([
      '2026. dec',
      '2026. g. dec',
      '2026 abe',
    ]);
    // A word joining the two goes with the full name; the year's own word stays with the year.
    expect(short('ca', 12)).toBe('Des 2026');
    expect(Paging.monthHeading(day(2026, 12, 1), 'pt')).toBe('Dezembro de 2026');
    expect(short('hr', 12)).toBe('Pro 2026.');
    // A language whose short form counts the month names it, in the order of its full one.
    expect([short('bg', 12), short('lt', 12), short('sk', 12)]).toEqual([
      'Дек 2026 г.',
      '2026 m. grd',
      'Dec 2026',
    ]);
    // One that only ever counts it keeps what it writes, and a dot inside a name stays.
    expect([short('ja', 12), short('ko', 12), short('zh-cn', 12), short('th', 12)]).toEqual([
      '2026年12月',
      '2026년 12월',
      '2026年12月',
      'ธ.ค. 2569',
    ]);
  });

  it('falls back to English for a language Intl does not know', () => {
    expect(Paging.monthHeading(day(2026, 6, 15), 'not-a-language-code-at-all')).toBe('June 2026');
  });

  it("is Intl's own month and year in every card language, short with the card's own month", () => {
    // The oracle is `Intl` and the language files, not strings written out: CLDR moves between
    // patches of one Node major, and what is pinned here is the rule, not the data.
    const wrong: string[] = [];
    for (const language of CARD_LANGUAGES) {
      for (const form of ['long', 'short'] as const) {
        for (let month = 0; month < 12; month++) {
          const date = new Date(2026, month, 1);
          const { before, month: name, after } = headingOracle(date, language, form);
          const heading = Paging.monthHeading(date, language, form);
          if (plain(heading) !== plain(before + name + after)) {
            wrong.push(`${language} ${form} ${month}: ${heading}`);
          }
        }
      }
    }
    expect(CARD_LANGUAGES).toHaveLength(41);
    expect(wrong).toEqual([]);
  });

  it('shortens an opened day the same way, its weekday without a dot too', () => {
    const short = (language: string) =>
      Paging.monthHeadingText(
        Paging.dayHeadingParts(day(2026, 12, 10), language, 'short', NOW),
      ).replace(/\u202f|\u00a0/g, ' ');
    expect(['en', 'de', 'fr', 'hu', 'ja'].map(short)).toEqual([
      'Thu, Dec 10',
      'Do, 10. Dez',
      'Jeu 10 déc',
      'Dec 10., Cs',
      '12月10日(木)',
    ]);
    // What is measured carries a year where the day drawn does, and only there.
    const measured = (date: Date) =>
      Paging.dayHeadings('de', 'short', NOW, date).map(Paging.monthHeadingText);
    expect(measured(day(2026, 12, 31)).some((text) => /\d{4}/.test(text))).toBe(false);
    expect(measured(day(2027, 1, 1)).every((text) => / 2027$/.test(text))).toBe(true);
    // A date that counts its month stays a date.
    expect(short('fi')).toBe('To 10.12.');
    const full = Paging.dayHeadingParts(day(2026, 12, 10), 'de', 'long', NOW);
    expect(Paging.monthHeadingText(full)).toBe('Donnerstag, 10. Dezember');
  });

  it('lists every month of one year in each form, January first, for the room it keeps', () => {
    const headings = Paging.monthHeadings('en').map(Paging.monthHeadingText);
    expect(headings).toHaveLength(12);
    expect(headings[0]).toBe('January 2000');
    expect(headings[8]).toBe('September 2000');
    expect(Paging.monthHeadingText(Paging.monthHeadings('en', 'short')[8])).toBe('Sep 2000');
    expect(Paging.monthHeadings('de', 'long')).toEqual(
      Array.from({ length: 12 }, (_, month) =>
        Paging.monthHeadingParts(new Date(2000, month, 1), 'de'),
      ),
    );
  });
});

describe("the month rule's label", () => {
  it('is the short month heading', () => {
    expect(Paging.monthRuleLabel(day(2026, 12, 1), 'en')).toBe('Dec 2026');
    expect(Paging.monthRuleLabel(day(2027, 1, 1), 'en')).toBe('Jan 2027');
    expect(Paging.monthRuleLabel(day(2026, 9, 1), 'de')).toBe(
      Paging.monthHeading(day(2026, 9, 1), 'de', 'short'),
    );
  });

  it('is the short month heading in every card language', () => {
    const differs = CARD_LANGUAGES.filter((language) =>
      Array.from({ length: 12 }, (_, month) => new Date(2026, month, 1)).some(
        (date) =>
          Paging.monthRuleLabel(date, language) !== Paging.monthHeading(date, language, 'short'),
      ),
    );
    expect(differs).toEqual([]);
  });
});

describe("the home button's name", () => {
  it('is "Today" in the card language while home holds today', () => {
    const home = { start: day(2026, 6, 15), days: 7 };
    expect(Paging.homeButtonName(home, 'en', NOW)).toBe('Today');
    expect(Paging.homeButtonName(home, 'de', NOW)).toBe('Heute');
    expect(Paging.homeButtonName(home, 'fr', NOW)).toBe('Aujourd’hui');
  });

  it('is the day home starts on when home does not hold today', () => {
    // `start_date: today+7`, or a fixed date: the button says where it goes.
    expect(Paging.homeButtonName({ start: day(2026, 6, 24), days: 7 }, 'en', NOW)).toBe(
      'Wed, Jun 24',
    );
    expect(Paging.homeButtonName({ start: day(2026, 12, 24), days: 3 }, 'de', NOW)).toBe(
      'Do., 24. Dez.',
    );
  });

  it("is Month's own: today's month's weeks are Today, any other month's are its name", () => {
    // June 2026's weeks, Mondays first, hold today; January 2027's do not.
    const june = { start: day(2026, 6, 1), days: 42 };
    expect(Paging.monthHomeButtonName(june, 'de', NOW)).toBe('Heute');
    const january = { start: day(2026, 12, 28), days: 42 };
    expect(Paging.monthHomeButtonName(january, 'en', NOW)).toBe('January 2027');
    expect(Paging.monthHomeButtonName(january, 'de', NOW)).toBe('Januar 2027');
    // On June 3, May's weeks run into June and draw today among their last days: still May's
    // name, where the other views' rule would say Today.
    const may = { start: day(2026, 4, 27), days: 42 };
    const june3 = new Date(2026, 5, 3, 10);
    expect(Paging.homeButtonName(may, 'en', june3)).toBe('Today');
    expect(Paging.monthHomeButtonName(may, 'en', june3)).toBe('May 2026');
  });
});
