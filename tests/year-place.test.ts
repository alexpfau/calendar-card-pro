/**
 * Where a month's events stand in the Planner (`src/year/place.ts`): rows and "+N", titles beside and
 * inside, one mark a day, and what repeats with its name once a month. Every letter is 6 px wide here.
 */

import { describe, expect, it } from 'vitest';

import type { CalendarEventData } from '../src/config/types';
import { type PlaceSizes, type PlacedMonth, placeMonth, rowsOf, start } from '../src/year/place';
import type { MonthPlan, YearRun, YearTint } from '../src/year/plan';

const DAY = 40;
const SIZES: PlaceSizes = {
  day: DAY,
  scale: 1,
  face: 16,
  barFace: 14,
  icon: 14,
  icons: 'beside',
};
const WORDS = {
  title: (text: string) => text.length * 6,
  name: (text: string) => text.length * 6,
  weekday: () => 20,
  faces: (event: CalendarEventData) => event._mergedFrom?.length ?? 1,
  more: (count: number) => `+${count} more`,
  list: (titles: ReadonlyArray<string>) => titles.join(', '),
};

const event = (summary: string, more: Partial<CalendarEventData> = {}) =>
  ({
    summary,
    start: {},
    end: {},
    _entityId: 'calendar.anna',
    ...more,
  }) as CalendarEventData;
const run = (summary: string, from: number, to: number, more: Partial<YearRun> = {}): YearRun => ({
  event: event(summary),
  from,
  to,
  before: false,
  after: false,
  ...more,
});

/** A month of 31 days from a Tuesday. */
const plan = (
  runs: YearRun[] = [],
  once: Record<number, string[]> = {},
  repeats: Record<number, string[]> = {},
): MonthPlan => ({
  month: { year: 2026, month: 11, days: 31, startsOn: 2 },
  runs,
  tints: [],
  days: Array.from({ length: 31 }, (_, at) => ({
    once: (once[at + 1] ?? []).map((each) => event(each)),
    repeats: (repeats[at + 1] ?? []).map((each) => event(each)),
  })),
});
const place = (month: MonthPlan, most = 4, sizes: Partial<PlaceSizes> = {}): PlacedMonth =>
  placeMonth(month, most, { ...SIZES, ...sizes }, WORDS);

describe('trips', () => {
  it('stand in the first row with room, as many rows as share a day', () => {
    const runs = [run('One', 1, 10), run('Two', 3, 5), run('Three', 6, 8), run('Four', 11, 12)];
    expect(rowsOf(runs)).toBe(2);
    expect(rowsOf([])).toBe(1);
    expect(place(plan(runs)).bars.map(({ run: { event: at }, row }) => [at.summary, row])).toEqual([
      ['One', 0],
      ['Four', 0],
      ['Two', 1],
      ['Three', 1],
    ]);
  });

  it('cover their days, up to the edge where they go on', () => {
    const [bar] = place(plan([run('Winter break', 23, 31, { after: true })])).bars;
    expect([bar.x, bar.width, bar.arrows]).toEqual([22 * DAY + 1, 9 * DAY - 1, true]);
  });

  it('have their title in them wherever it says something there, whatever stands beside them', () => {
    const says = (runs: YearRun[]) =>
      place(plan(runs)).bars.map(({ inside, faces }) => [
        inside ? Math.round(inside.width) : null,
        faces,
      ]);
    // Two days hold a face and 51 px of words, which is 8 letters.
    const lake = run('Weekend at the lake', 4, 5);
    expect(says([run('Skiing', 4, 5)])).toEqual([[51, 1]]);
    expect(says([lake])).toEqual([[51, 1]]);
    expect(says([lake, run('Trip', 7, 9)])[0]).toEqual([51, 1]);
    expect(says([run('Weekend at the lake', 27, 28, { after: true })])[0][0]).not.toBeNull();
  });

  it('give their title the room of a face, and their face all of it where no title fits', () => {
    const drawn = (summary: string, days: number, day: number, more: Partial<YearRun> = {}) => {
      const [bar] = place(plan([run(summary, 1, days, more)]), 4, { day }).bars;
      return [bar.inside !== undefined, bar.faces];
    };
    // At 28 px a day two of them are 54: seven letters and the dots, or a face and five letters.
    expect(drawn('Conference', 2, 30)).toEqual([true, 0]);
    // Four letters without it are better than a face alone, three are not.
    expect(drawn('Conference', 2, 21)).toEqual([true, 0]);
    expect(drawn('Conference', 2, 19)).toEqual([false, 1]);
    // A short first word is enough, an emoji alone isn't.
    expect(drawn('Ski weekend', 2, 27)).toEqual([true, 1]);
    expect(drawn('🏔️ Weekend', 2, 19)).toEqual([false, 1]);
    // Nor are the many signs of one emoji letters.
    expect(start('👨‍👩‍👧‍👦 Familienurlaub', 7)).toBe('👨‍👩‍👧‍👦 Familie…');
    expect(start('Ski weekend', 7)).toBe('Ski…');
    expect(['🏖️', 'Trip'].map((each) => start(each, 7))).toEqual(['🏖️', 'Trip']);
    expect(drawn('Trip', 1, 40)).toEqual([true, 0]);
    expect(drawn('Weekend', 1, 36, { after: true })).toEqual([false, 1]);
    const both = { event: event('Weekend', { _mergedFrom: [{}, {}] as never }) };
    expect([drawn('Weekend', 2, 45, both), drawn('Weekend', 2, 40, both)]).toEqual([
      [true, 2],
      [true, 1],
    ]);
  });

  it('that find no row are counted over their days, never one alone', () => {
    const runs = [run('A', 1, 10), run('B', 1, 9), run('C', 2, 4), run('D', 3, 6), run('E', 8, 9)];
    const { bars, pills } = place(plan(runs), 3);
    expect(bars.map(({ run: { event: at }, row }) => `${at.summary}${row}`)).toEqual([
      'A0',
      'B1',
      'E2',
    ]);
    expect(pills.map(({ from, to, events }) => [from, to, events.length])).toEqual([[2, 6, 2]]);
    expect([place(plan(runs), 0).pills, rowsOf(runs)]).toEqual([[], 4]);
    // One row alone would leave no place to say so.
    expect(place(plan(runs), 1).pills[0].events).toHaveLength(4);
  });

  it('are counted with words and dots only where those fit', () => {
    const pill = (to: number, day: number) =>
      place(plan([run('A', 1, 9), run('B', 1, to), run('C', 1, to)]), 2, { day }).pills[0];
    // "A" keeps the first row; "+2 more" is 42 px.
    expect(pill(9, 40)).toMatchObject({ words: true, dots: true });
    expect(pill(2, 30)).toMatchObject({ words: true, dots: false });
    expect(pill(1, 17)).toMatchObject({ words: false, width: 24, x: 0 });
  });
});

describe('what stands in a narrow day', () => {
  it('is a face no wider than its bar, with what that leaves on either side', () => {
    const [bar] = place(plan([run('Break', 1, 1, { before: true })]), 4, {
      day: 16,
      barFace: 13,
    }).bars;
    expect(bar).toMatchObject({ faces: 1, arrows: false, pad: 1 });
    const both = {
      ...run('Conference', 1, 1),
      event: event('Conference', { _mergedFrom: [{}, {}] as never }),
    };
    const faces = (day: number) => place(plan([both]), 4, { day, barFace: 13 }).bars[0].faces;
    expect([faces(38), faces(16)]).toEqual([2, 1]);
  });

  it('is a number that is never cut', () => {
    const many = Array.from({ length: 110 }, (_, at) => run(`R${at}`, 31, 31, { after: true }));
    const [pill] = place(plan(many), 4, { day: 16 }).pills;
    // "+107" is 24 px of words here, and stays inside the month.
    expect(pill.width).toBeGreaterThanOrEqual(24 + 4);
    expect(pill.x + pill.width).toBeLessThanOrEqual(31 * 16);
  });
});

describe('what happens once', () => {
  it('is one mark on its day, with its title up to the next one', () => {
    const { marks } = place(plan([], { 3: ['Mia'], 5: ['In-service day'], 30: ['Leo'] }));
    expect(marks.map(({ day, events, title }) => [day, events[0].summary, title?.text])).toEqual([
      [3, 'Mia', 'Mia'],
      [5, 'In-service day', 'In-service day'],
      [30, 'Leo', 'Leo'],
    ]);
    expect(marks[0].x).toBe(2.5 * DAY - 8);
    // From the title's start to 5 px before the next mark.
    expect(marks[0].title!.width).toBe(2 * DAY - 16 - 2 * 5);
    // The title's own width, or as much of it as it is left.
    expect(marks.map(({ width }) => width)).toEqual([16 + 5 + 18, 16 + 5 + 14 * 6, 16 + 5 + 18]);
  });

  it('is one mark for all of a day, which names each of them as far as there is room', () => {
    const { marks } = place(plan([], { 3: ['Mia', '', 'Fair'], 6: ['Leo'] }));
    expect(marks[0].events).toHaveLength(3);
    expect([marks[0].faces, marks[0].title!.text]).toEqual([1, 'Mia, Fair']);
    expect(marks[0].width).toBe(16 + 5 + 9 * 6);
  });

  it('leaves a title out that has no room, but never a short one that has', () => {
    const titles = (once: Record<number, string[]>) =>
      place(plan([], once), 4, { day: 24 }).marks.map(({ title }) => title?.text);
    expect(titles({ 1: ['Grandfather'], 2: ['Leo'] })).toEqual([undefined, 'Leo']);
    expect(titles({ 1: ['Leo'], 3: ['Mia'] })).toEqual(['Leo', 'Mia']);
    expect(titles({ 1: ['Grandfather'], 3: ['Mia'] })).toEqual([undefined, 'Mia']);
  });

  it('draws several faces only where they stay clear of the next day', () => {
    const both = event('Party', { _mergedFrom: [{}, {}] as never });
    const month = plan([], { 2: ['x'], 3: ['y'] });
    const days = month.days.map((each, at) => (at === 0 ? { ...each, once: [both] } : each));
    const facesAt = (day: number) => place({ ...month, days }, 4, { day }).marks[0].faces;
    expect([facesAt(40), facesAt(24)]).toEqual([2, 1]);
  });
});

describe('what repeats', () => {
  const EVERY = { 3: ['Bins'], 10: ['Bins'], 17: ['Bins'], 24: ['Bins'] };

  it('has an icon on every day and its name once, on the first with room', () => {
    const { icons, names } = place(plan([], { 3: ['Mia'] }, EVERY));
    expect(icons.map(({ day }) => day)).toEqual([3, 10, 17, 24]);
    expect(names.map(({ day, text }) => [day, text])).toEqual([[10, 'Bins']]);
    expect(place(plan([], { 3: ['Mia'], 9: ['Leo'] }, EVERY)).names[0].day).toBe(17);
  });

  it('is told apart by its calendar and its title', () => {
    const { names } = place(plan([], {}, { 3: ['Bins'], 10: ['Paper', 'Bins'] }));
    expect(names.map(({ day, text }) => [day, text])).toEqual([
      [3, 'Bins'],
      [10, 'Paper'],
    ]);
  });

  it('puts as many icons in a day as it has room for beside the weekday, one at least', () => {
    const icons = (count: number, day: number) => {
      const each = Array.from({ length: count }, (_, at) => `R${at}`);
      const [placed] = place(plan([], {}, { 4: each }), 4, { day }).icons;
      return [placed.events.length, Math.round(placed.size), Math.round(placed.step)];
    };
    expect(icons(1, 36)).toEqual([1, 14, 14]);
    expect(icons(2, 60)).toEqual([2, 14, 14]);
    expect(icons(2, 44)).toEqual([2, 14, 8]);
    expect(icons(2, 38.6)).toEqual([2, 12, 6]);
    expect(icons(5, 38.6)).toEqual([2, 12, 6]);
    expect(icons(5, 34)).toEqual([1, 14, 14]);
    // Clear of the weekday by what is over, never by what an icon would need.
    const gap = (day: number) => place(plan([], {}, { 4: ['Bins'] }), 4, { day }).icons[0].gap;
    expect([gap(40), gap(36), gap(34)]).toEqual([3, 2, 1]);
  });

  it('has its icon on every day of it on the marks’ line too, where a title ends before it', () => {
    const { icons, marks, names } = place(plan([], { 3: ['Mia'], 8: ['Grandmother'] }, EVERY), 4, {
      day: 20,
      icons: 'line',
    });
    // On the day of a mark it takes the weekday's place.
    expect(icons.map(({ day, x }) => [day, x !== undefined])).toEqual([
      [3, false],
      [10, true],
      [17, true],
      [24, true],
    ]);
    expect(marks[1].x + 16 + 5 + (marks[1].title?.width ?? 0)).toBeLessThanOrEqual(icons[1].x! - 5);
    // Its name stands after the icon, not on it.
    expect(names[0].x).toBeGreaterThan(icons[1].x! + 14);
  });

  it('is named once a month where a rule gives one of them a look of its own', () => {
    const entry = { entity: 'calendar.anna' };
    const month = plan([], {}, EVERY);
    const days = month.days.map((each, at) => ({
      ...each,
      repeats: each.repeats.map((one) => ({
        ...one,
        _matchedConfig: at === 2 ? { ...entry, label: 'mdi:star', _baseEntry: entry } : entry,
      })),
    }));
    expect(place({ ...month, days } as MonthPlan).names).toHaveLength(1);
  });
});

describe('days a calendar shades', () => {
  const tint = (summary: string, from: number, to: number, more: Partial<YearTint> = {}) => ({
    ...run(summary, from, to),
    stretches: [{ from, to, place: 0, count: 1 }],
    shared: false,
    ...more,
  });
  const names = (tints: YearTint[], month: MonthPlan, most = 4) =>
    place({ ...month, tints }, most).tints.map(({ name }) =>
      name
        ? [
            name.row ?? 'date',
            Math.round(name.x),
            Math.round(Math.min(name.width, WORDS.title(name.text))),
          ]
        : null,
    );

  it('take no row, and have their name in the lowest one, inside their days', () => {
    // 14 px of face and 5 beside it, then five letters.
    expect(names([tint('Break', 3, 10)], plan())).toEqual([[0, 84, 30]]);
    const two = plan([run('One', 1, 12), run('Two', 1, 12)]);
    // Beside both trips there is room on the dates' line alone where it begins, and later where Mia is.
    expect(names([tint('Break', 1, 20)], two)).toEqual([['date', 4, 30]]);
    const marked = plan([run('One', 1, 12), run('Two', 1, 12)], { 1: ['Mia'] });
    expect(names([tint('Break', 1, 20)], marked)).toEqual([[1, 487, 30]]);
    expect(place({ ...two, tints: [tint('Break', 1, 20)] }).bars.map(({ row }) => row)).toEqual([
      0, 1,
    ]);
  });

  it('go up a row, then to the marks’ line, and keep clear of a bar', () => {
    const lower = plan([run('Up', 1, 2), run('Down', 1, 12)], { 1: ['Mia'] });
    expect(names([tint('Break', 1, 12)], lower)[0]![0]).toBe(0);
    const full = plan([run('Over all of it', 1, 12)], { 1: ['Mia'] });
    expect(names([tint('Break', 1, 12)], full)[0]![0]).toBe('date');
    // A bar ends at 79, with its title in it.
    const titled = plan([run('A title in its bar', 1, 2)], { 1: ['Mia'] });
    expect(names([tint('Break', 1, 12)], titled)).toEqual([[0, 79 + 8, 30]]);
  });

  it('run on past their days where nothing is in the way, else are cut, else are counted', () => {
    expect(names([tint('First day of school', 5, 5)], plan())).toEqual([[0, 164, 114]]);
    // The next trip begins at 280, and nothing else is free.
    const near = plan([run('Trip', 8, 31)], { 5: ['Mia'], 6: ['Leo'] });
    expect(names([tint('First day of school', 5, 5)], near)).toEqual([[0, 164, 90]]);
    const none = plan([run('Trip', 6, 31)], { 5: ['Mia'], 6: ['Leo'] });
    expect(names([tint('First day of school', 5, 5)], none)).toEqual([null]);
  });

  it('let the shorter one choose first, and never share a place', () => {
    const [long, short] = names([tint('Break', 1, 12), tint('Mia', 1, 2)], plan());
    expect(short).toEqual([0, 4, 18]);
    expect(long).toEqual(['date', 4, 30]);
  });

  it('show each face of an event several share, or one where its name has no more room', () => {
    const shared = event('Boating', {
      _mergedFrom: ['calendar.anna', 'calendar.ben'].map((entityId) => ({ entityId })),
    });
    const faces = (from: number, to: number, month = plan()) =>
      place({ ...month, tints: [tint('Boating', from, to, { event: shared })] }).tints[0].name!
        .faces;
    expect(faces(1, 10)).toBe(2);
    // 68 px up to the next trip: two faces and all of the name are 72, one and all of it 61.
    expect(faces(5, 5, plan([run('Next', 7, 31)], { 6: ['Mia'] }))).toBe(1);
  });

  it('leave a day’s own title its place, and take one from what repeats', () => {
    const month = plan([run('Trip', 1, 31)], { 1: ['Mia'] }, { 3: ['Bins'], 20: ['Bins'] });
    const placed = place({ ...month, tints: [tint('Break', 1, 8)] });
    expect(placed.marks[0].title?.text).toBe('Mia');
    expect(placed.tints[0].name!.x).toBeGreaterThan(placed.marks[0].x + 16);
    expect(placed.names.map(({ day }) => day)).toEqual([20]);
  });
});
