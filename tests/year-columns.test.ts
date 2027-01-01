/**
 * Year as months side by side (backlog item 779), in numbers: how many months fit, where the track
 * stands, and where a month's events stand in it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CalendarEventData } from '../src/config/types';
import { askedMonths, fitColumns } from '../src/year/columns-fit';
import { type ColumnSizes, lanesIn, placeColumn } from '../src/year/columns-place';
import { columnsStyles } from '../src/year/columns-styles';
import { Track, evenly } from '../src/year/columns-track';
import { monthsHeading } from '../src/year/heading';
import { yearMonths } from '../src/year/months';
import type { MonthPlan, YearRun, YearTint } from '../src/year/plan';

describe('how many months stand side by side', () => {
  const fit = (width: number, more: Partial<Parameters<typeof fitColumns>[0]> = {}) =>
    fitColumns({ width, room: null, most: false, scale: 1, asked: undefined, ...more });

  it('are as many as have 150 px each, never more than a year', () => {
    const counts = [340, 734, 926, 1278, 1894, 4000].map((width) => fit(width).count);
    expect(counts).toEqual([2, 4, 5, 8, 12, 12]);
    // They fill the card, but for the room at its sides.
    expect(fit(1278).month).toBeCloseTo((1278 - 32) / 8);
    expect(fit(120).count).toBe(1);
  });

  it('are those asked for, as far as they fit', () => {
    expect(fit(1278, { asked: 3 }).count).toBe(3);
    expect([fit(1278, { asked: 12 }).count, fit(800, { asked: 12 }).count]).toEqual([12, 8]);
    // On tall rows a month may be narrower.
    expect(fit(1080, { asked: 12, room: 1800 }).count).toBe(12);
    expect(fit(1080, { asked: 12, room: 700 }).count).toBe(10);
    expect(['auto', undefined, 'all', 0, 30, '6', 4.7].map(askedMonths)).toEqual([
      undefined,
      undefined,
      undefined,
      1,
      12,
      6,
      4,
    ]);
  });

  it('share a height given, scroll where it is too low, and are as high as they need else', () => {
    const rows = ({ sizes: { row }, height, scrolls }: ReturnType<typeof fit>) => [
      row,
      height,
      scrolls,
    ];
    expect(rows(fit(1278))).toEqual([24, 28 + 31 * 24, false]);
    expect(rows(fit(1278, { room: 660 }))).toEqual([20, 660, false]);
    expect(rows(fit(1278, { room: 300 }))).toEqual([16, 300, true]);
    expect(rows(fit(1278, { room: 4000 }))[0]).toBe(56);
    // Only the most it may take: no higher than by itself.
    expect(rows(fit(1278, { room: 4000, most: true }))).toEqual([24, 28 + 31 * 24, false]);
    expect(rows(fit(1278, { room: 300, most: true }))).toEqual([16, 300, true]);
  });

  it('grow with the text', () => {
    const large = fit(1278, { scale: 1.5 });
    expect([large.count, large.sizes.row, large.title]).toEqual([5, 36, 17]);
  });
});

describe('the ring of a day with focus', () => {
  it('lies over what stands on the day, and lets a press through to it', () => {
    const rule = /\.columns-day:focus-visible([^{]*)\{([^}]*)\}/g;
    const [[, day, place], [, layer, lines], ...others] = [...columnsStyles.cssText.matchAll(rule)];
    // The day is placed only then, for the ring to lie on: no other day needs to be (scroll-layers.test.ts).
    expect([day.trim(), place.trim()]).toEqual(['', 'position: relative;']);
    expect([layer.trim(), others]).toEqual(['::after', []]);
    expect(lines).toMatch(/pointer-events: none/);
  });
});

describe('the months’ names', () => {
  it('stand on one opaque color while days pass under them, and on none at rest', () => {
    const css = columnsStyles.cssText.replace(/\/\*[^]*?\*\//g, '').replace(/\s+/g, ' ');
    const rule = (selector: string) => css.split(`${selector} {`)[1].split('}')[0];
    expect(rule(' .columns-name')).toContain(
      'background-color: var(--calendar-card-pinned-ground, transparent)',
    );
    const under = rule('.columns-down[data-scrolled-under] .columns-name');
    expect(under).toMatch(/--calendar-card-pinned-ground: var\( --calendar-card-ground,/);
    expect(under).toContain('box-shadow: 0 2px var(--calendar-card-pinned-ground)');
  });
});

describe('the track', () => {
  /** December 2026, with eight months in view of 100 px. */
  const DECEMBER = 2026 * 12 + 11;
  const LAYOUT = { start: DECEMBER, now: DECEMBER, count: 8, month: 100 };
  let element: HTMLElement;
  let moved: ReturnType<typeof vi.fn<() => void>>;
  let glides: number[];

  const trackOf = (more: Partial<typeof LAYOUT> = {}, rightToLeft = false) => {
    const track = new Track({ rightToLeft: () => rightToLeft, moved });
    track.lay(evenly({ ...LAYOUT, ...more }));
    return track;
  };
  const scroll = (left: number) => {
    element.scrollLeft = left;
    element.dispatchEvent(new Event('scroll'));
  };
  const arrive = () => scroll(glides[glides.length - 1]);

  beforeEach(() => {
    vi.useFakeTimers();
    moved = vi.fn<() => void>();
    glides = [];
    element = document.createElement('div');
    let left = 0;
    let width = 832;
    Object.defineProperties(element, {
      scrollLeft: { get: () => left, set: (value: number) => (left = value) },
      clientWidth: { get: () => width, set: (value: number) => (width = value) },
    });
    element.scrollTo = ((to: ScrollToOptions) => glides.push(to.left!)) as typeof element.scrollTo;
  });
  afterEach(() => vi.useRealTimers());

  it('runs from a year before the one of today to two after it, and starts at today', () => {
    const track = trackOf();
    expect([track.ends, track.first, track.away]).toEqual([
      [DECEMBER - 12, DECEMBER + 35],
      DECEMBER,
      false,
    ]);
    track.place(element);
    expect([element.scrollLeft, glides]).toEqual([1200, []]);
  });

  it.each([
    // Ten months of a year from January: the first while this one fits, then the last.
    [10, 'June', 'January'],
    [10, 'October', 'January'],
    [10, 'November', 'March'],
    [10, 'December', 'March'],
    // Where neither end holds this month, it comes first.
    [3, 'March', 'January'],
    [3, 'June', 'June'],
    [3, 'November', 'October'],
    [1, 'June', 'June'],
    [12, 'December', 'January'],
  ])('keeps %s months inside a year that begins in January: in %s from %s', (count, now, from) => {
    const months = Array.from({ length: 12 }, (_, at) =>
      new Date(2026, at, 1).toLocaleDateString('en-US', { month: 'long' }),
    );
    const start = 2026 * 12;
    const track = trackOf({ start, count, now: start + months.indexOf(now) });
    expect([months[track.first - start], track.away]).toEqual([from, false]);
    // A page on is one of months, as ever, and the way back leads here.
    track.turn(1);
    if (count < 12) expect(track.first).toBe(start + months.indexOf(from) + count);
    track.goHome();
    expect(months[track.first - start]).toBe(from);
  });

  it('turns by the months in view, up to its ends, and says so at once', () => {
    const track = trackOf();
    track.place(element);
    expect([track.pageBeside(1), track.turn(1), track.first]).toEqual([
      DECEMBER + 8,
      true,
      DECEMBER + 8,
    ]);
    expect(moved).toHaveBeenCalledTimes(1);
    track.place(element);
    expect(glides).toEqual([2000]);
    // What it passes on the way says nothing of a reader.
    scroll(1600);
    expect(track.first).toBe(DECEMBER + 8);
    expect(track.reach()).toEqual([DECEMBER - 4, DECEMBER + 8 + 7 + 4]);
    arrive();
    // Until it has come to rest it draws the nearest, and keeps what is there of the others.
    const [from, to] = [DECEMBER + 4, DECEMBER + 8 + 7 + 4];
    expect(track.reach()).toEqual([from, to]);
    expect(track.reach([DECEMBER - 12, to - 2])).toEqual([DECEMBER - 4, to]);
    expect(track.reach([from + 2, to + 13])).toEqual([from, to + 8]);
    expect(track.reach([DECEMBER - 30, DECEMBER - 20])).toEqual([from, to]);
    track.isFilled = true;
    expect(track.reach()).toEqual([DECEMBER - 4, to + 8]);
    for (let at = 0; at < 5; at++) track.turn(1);
    expect([track.first, track.turn(1), track.pageBeside(1)]).toEqual([
      DECEMBER + 28,
      false,
      undefined,
    ]);
    track.goHome();
    expect([track.first, track.away]).toEqual([DECEMBER, false]);
    for (let at = 0; at < 5; at++) track.turn(-1);
    expect(track.first).toBe(DECEMBER - 12);
  });

  it('goes by where somebody scrolled it, and stays there as its width changes', () => {
    const track = trackOf();
    track.place(element);
    scroll(1249);
    expect(moved).not.toHaveBeenCalled();
    scroll(1351);
    expect([track.first, moved.mock.calls.length]).toEqual([DECEMBER + 2, 1]);
    // The browser moves it as the months get wider, before they are placed anew.
    track.lay(evenly({ ...LAYOUT, count: 4, month: 200 }));
    scroll(900);
    expect(track.first).toBe(DECEMBER + 2);
    track.place(element);
    expect(element.scrollLeft).toBe(14 * 200);
    scroll(1200 / 0.5);
    expect(track.away).toBe(false);
  });

  it('says which months it scrolls away from until it is over, whatever ends it', () => {
    const track = trackOf();
    track.place(element);
    track.turn(1);
    track.place(element);
    expect(track.passing).toBe(DECEMBER);
    // A new width ends it, and the months passed are to be drawn no longer.
    moved.mockClear();
    track.lay(evenly({ ...LAYOUT, count: 4, month: 200 }));
    track.place(element);
    expect([track.passing, moved.mock.calls.length]).toEqual([undefined, 1]);
    track.place(element);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('takes a scroll of its own that ends elsewhere for a reader’s', async () => {
    const track = trackOf();
    track.place(element);
    track.turn(1);
    track.place(element);
    scroll(1500);
    await vi.advanceTimersByTimeAsync(200);
    expect(track.first).toBe(DECEMBER + 3);
  });

  it('rests on whole years where all twelve months are in view', () => {
    const start = DECEMBER - 11;
    const track = trackOf({ start, count: 12 });
    expect([track.first, track.home]).toEqual([start, start]);
    track.place(element);
    scroll(1200 + 500);
    expect(track.first).toBe(start);
    scroll(1200 + 700);
    expect(track.first).toBe(start + 12);
    // As fewer fit, the month in view first stays.
    track.lay(evenly({ ...LAYOUT, start, count: 8 }));
    expect(track.first).toBe(start + 12);
  });

  it('brings a month into view, and lies around it where it is past the ends', () => {
    const track = trackOf();
    track.place(element);
    track.show(DECEMBER + 5);
    expect(track.first).toBe(DECEMBER);
    track.show(DECEMBER + 20);
    expect(track.first).toBe(DECEMBER + 20);
    track.show(DECEMBER + 125);
    expect([track.first, track.ends]).toEqual([DECEMBER + 125, [DECEMBER + 108, DECEMBER + 155]]);
    track.goHome();
    expect([track.first, track.ends[0]]).toEqual([DECEMBER, DECEMBER - 12]);
  });

  it('is at home however it got there, and goes on with the months from there', () => {
    const later = { ...LAYOUT, start: DECEMBER + 1, now: DECEMBER + 1 };
    const back: Array<(track: Track) => void> = [
      (track) => track.turn(-1),
      (track) => track.show(DECEMBER),
      (track) => track.bring(DECEMBER),
      (track) => track.goHome(),
    ];
    for (const go of back) {
      const track = trackOf();
      track.turn(1);
      expect(track.away).toBe(true);
      go(track);
      expect(track.away).toBe(false);
      track.lay(evenly(later));
      expect([track.first, track.away]).toEqual([DECEMBER + 1, false]);
    }
    const away = trackOf();
    away.turn(1);
    away.lay(evenly(later));
    expect(away.first).toBe(DECEMBER + 8);
  });

  it('brings in a month a key goes to from its side, or the whole year that holds it', () => {
    const track = trackOf();
    expect([track.bring(DECEMBER + 7), track.first]).toEqual([true, DECEMBER]);
    expect([track.bring(DECEMBER + 8), track.first]).toEqual([true, DECEMBER + 1]);
    expect([track.bring(DECEMBER), track.first, track.isRead]).toEqual([true, DECEMBER, true]);
    expect([track.bring(DECEMBER - 13), track.bring(DECEMBER + 36)]).toEqual([false, false]);
    track.lay(evenly({ ...LAYOUT, count: 12 }));
    expect([track.bring(DECEMBER + 12), track.first]).toEqual([true, DECEMBER + 12]);
    expect([track.bring(DECEMBER + 11), track.first]).toEqual([true, DECEMBER]);
  });

  it('counts back from 0 where the months run to the left', () => {
    const track = trackOf({}, true);
    track.place(element);
    expect(element.scrollLeft).toBe(-1200);
    scroll(-1500);
    expect(track.first).toBe(DECEMBER + 3);
  });
});

describe('where a month’s events stand', () => {
  /** A month of 152 px: letters of 6 px, a day's number and letter in 38, rows of 20. */
  const SIZES: ColumnSizes = {
    width: 152,
    row: 20,
    date: 38,
    mark: 18,
    face: 13,
    bar: 17,
    pitch: 20,
    icon: 14,
    scale: 1,
    stacked: false,
  };
  const WORDS = {
    title: (text: string) => text.length * 6,
    name: (text: string) => text.length * 6,
    list: (titles: ReadonlyArray<string>) => titles.join(', '),
  };
  const event = (summary: string) =>
    ({ summary, start: {}, end: {}, _entityId: 'calendar.anna' }) as CalendarEventData;
  const run = (summary: string, from: number, to: number): YearRun => ({
    event: event(summary),
    from,
    to,
    before: false,
    after: false,
  });
  const tint = (summary: string, from: number, to: number): YearTint => ({
    ...run(summary, from, to),
    stretches: [{ from, to, place: 0, count: 1 }],
    shared: false,
  });
  const place = (
    {
      runs = [],
      tints = [],
      once = {},
      repeats = {},
    }: {
      runs?: YearRun[];
      tints?: YearTint[];
      once?: Record<number, string | string[]>;
      repeats?: Record<number, string>;
    },
    most = 4,
    sizes: Partial<ColumnSizes> = {},
  ) => {
    const plan: MonthPlan = {
      month: { year: 2026, month: 11, days: 31, startsOn: 2 },
      runs,
      tints,
      days: Array.from({ length: 31 }, (_, at) => ({
        once: [once[at + 1] ?? []].flat().map((each) => event(each)),
        repeats: repeats[at + 1] ? [event(repeats[at + 1])] : [],
      })),
    };
    return placeColumn(plan, most, { ...SIZES, ...sizes }, WORDS);
  };

  it('gives trips that share days places side by side, two at the least, and counts the rest', () => {
    expect([lanesIn(SIZES, 4), lanesIn({ ...SIZES, width: 90 }, 4)]).toEqual([2, 2]);
    expect([lanesIn({ ...SIZES, width: 300 }, 4), lanesIn({ ...SIZES, width: 300 }, 0)]).toEqual([
      4, 10,
    ]);
    const { bars, pills } = place({
      runs: [run('A', 1, 5), run('B', 2, 4), run('C', 3, 6), run('D', 8, 9)],
    });
    expect(bars.map(({ run: { event: of }, lane }) => [of.summary, lane])).toEqual([
      ['A', 0],
      ['D', 0],
    ]);
    expect(pills.map(({ from, to, lane, events }) => [from, to, lane, events.length])).toEqual([
      [2, 6, 1, 2],
    ]);
  });

  it('writes a trip’s title along it, in the face’s room where it needs that', () => {
    const says = (summary: string, days: number, row = 20) => {
      const [{ face, title }] = place({ runs: [run(summary, 1, days)] }, 4, { row }).bars;
      return [title?.width, face, title?.text];
    };
    // Five days are 100 px: 90 inside, less 13 of face and 4 beside it.
    expect(says('Long holiday', 5)).toEqual([73, true, 'Long holiday']);
    expect(says('Weekend at the lake', 3)).toEqual([50, false, 'Weekend…']);
    // Two days: six letters and the dots without the face. One day: a face.
    expect(says('Conference', 2)).toEqual([30, false, 'Conf…']);
    expect(says('Conference', 1)).toEqual([undefined, true, undefined]);
    expect(says('Conference', 2, 24)).toEqual([38, false, 'Confe…']);
    expect(says('Ski weekend', 3)).toEqual([33, true, 'Ski…']);
  });

  it('knows how far a trip runs on past its face and its title', () => {
    const past = (summary: string, days: number) =>
      place({ runs: [run(summary, 1, days)] }, 4, { row: 20 }).bars[0].past;
    const title = 273 - past('Rome', 15);
    expect(title).toBeGreaterThan(0);
    // The same title on a longer one, and one that is cut.
    expect(past('Rome', 20)).toBe(373 - title);
    expect(past('Conference', 2)).toBeLessThan(0);
    // Without a title there is the face alone.
    expect([past('', 15), past('Conference', 1)]).toEqual([277, -3]);
  });

  it('ends what is on a day before the trips on it', () => {
    const { marks } = place({ runs: [run('A', 1, 5)], once: { 3: 'Grandmother', 9: 'Leo' } });
    expect(marks.map(({ title }) => title?.width)).toEqual([152 - 4 - 20 - 61, 152 - 4 - 61]);
  });

  it('names what repeats once a month, and shows it beside what happens once', () => {
    const { marks } = place({
      once: { 9: 'Mia' },
      repeats: { 2: 'Bins', 9: 'Bins', 16: 'Bins' },
    });
    expect(
      marks.map(({ day, repeats, aside, title }) => [day, repeats, aside?.summary, title?.text]),
    ).toEqual([
      [2, true, undefined, 'Bins'],
      [9, false, 'Bins', 'Mia'],
      [16, true, undefined, undefined],
    ]);
  });

  it('writes a shade’s name where its days begin, beside what is on that day', () => {
    const named = (given: Parameters<typeof place>[0], sizes: Partial<ColumnSizes> = {}) => {
      const { tints, marks } = place(given, 4, sizes);
      const [{ name }] = tints;
      return [
        name?.day,
        name?.second === undefined ? name?.text : `${name.text} / ${name.second}`,
        marks.map(({ aside, events: [of] }) => aside === of),
      ];
    };
    const tints = [tint('Winter break', 5, 7)];
    expect(named({ tints })).toEqual([5, 'Winter break', []]);
    // After Mia, whose face and name take 46 px and leave 59.
    const { name } = place({ tints, once: { 5: 'Mia' } }).tints[0];
    expect([name?.day, name?.start, name?.width]).toEqual([5, 46, 59]);
    // "Grandmother" leaves none of the first row, and the second is free.
    expect(named({ tints, once: { 5: 'Grandmother' } })).toEqual([6, 'Winter break', [false]]);
    // What repeats goes to the end of the row, whatever is free further down.
    expect(named({ tints, repeats: { 5: 'Office' } })).toEqual([5, 'Winter break', [true]]);
    // Two lines are for two free rows from the first one on, never for later ones.
    const long = [tint('Winter break at school', 5, 9)];
    const lines = 'Winter break / at school';
    expect(named({ tints: long })).toEqual([5, lines, []]);
    for (const on of [5, 6]) {
      expect(named({ tints: long, repeats: { [on]: 'Office' } }).slice(0, 2)).toEqual([
        5,
        'Winter break at school',
      ]);
    }
    expect(named({ tints: long, once: { 5: 'Grandmother' } }).slice(0, 2)).toEqual([
      6,
      'Winter break at school',
    ]);
    expect(named({ tints: long }, { stacked: true })[1]).toBe('Winter break at school');
    expect(named({ tints: [tint('Sports day', 5, 5)], repeats: { 5: 'Office' } })).toEqual([
      5,
      'Sports day',
      [true],
    ]);
    expect(named({ tints: [tint('Sports day', 5, 5)], once: { 5: 'Grandmother' } })).toEqual([
      undefined,
      undefined,
      [false],
    ]);
  });

  it('has what repeats give its row to names as they fit, and names it on a row it kept', () => {
    const bins = { 13: 'Bins', 20: 'Bins', 27: 'Bins' };
    const { marks, tints } = place({
      repeats: bins,
      tints: [tint('Sports day', 13, 13), tint('Theater', 13, 13)],
    });
    expect(tints.map(({ name }) => name?.text)).toEqual(['Sports day', undefined]);
    expect(marks.map(({ day, aside, title }) => [day, aside?.summary, title?.text])).toEqual([
      [13, 'Bins', undefined],
      [20, undefined, 'Bins'],
      [27, undefined, undefined],
    ]);
  });

  it('keeps what repeats clear of the trips over its day', () => {
    const { marks } = place({
      runs: [run('Trip', 13, 21)],
      repeats: { 13: 'Bins' },
      tints: [tint('Sports day', 13, 13)],
    });
    expect([marks[0].aside?.summary, marks[0].taken]).toEqual(['Bins', 1]);
    // Two trips on a narrow month leave 21 px: a face, and no second one.
    const both = {
      runs: [run('One', 12, 14), run('Two', 13, 15)],
      once: { 13: 'Mia' },
      repeats: { 13: 'Bins' },
    };
    const [narrow] = place(both, 4, { width: 103 }).marks;
    expect([narrow.size, narrow.aside, narrow.title]).toEqual([undefined, undefined, undefined]);
    expect(place(both, 4, { width: 95 }).marks[0].size).toBe(13);
    expect(place(both, 4, { width: 160 }).marks[0].aside?.summary).toBe('Bins');
  });

  it('is one mark for all that happens once on a day, with their titles', () => {
    const { marks } = place(
      { once: { 3: ['Mia', '', 'Fair'], 9: 'Leo' }, repeats: { 3: 'Bins' } },
      4,
      { width: 200 },
    );
    expect(marks.map(({ events, title }) => [events.length, title?.text])).toEqual([
      [3, 'Mia, Fair'],
      [1, 'Leo'],
    ]);
    expect(marks[0].aside?.summary).toBe('Bins');
  });

  it('has a press as wide as a finger needs, on what is free after the mark first', () => {
    const pressOf = (sizes: Partial<ColumnSizes>, more: Parameters<typeof place>[0] = {}) =>
      place({ once: { 3: 'Grandmother' }, ...more }, 4, sizes).marks[0].press;
    // A title is wide enough, and what repeats needs none.
    expect(pressOf({ width: 200 })).toBeUndefined();
    expect(place({ repeats: { 3: 'Bins' } }).marks[0].press).toBeUndefined();
    // Two trips leave a face and 3 px beside it, and the rest is its date's.
    const trips = [run('One', 1, 5), run('Two', 2, 5)];
    const { size = SIZES.mark, press } = place({ once: { 3: 'Grandmother' }, runs: trips }, 4, {
      width: 103,
    }).marks[0];
    expect(size + press!.before + press!.after).toBe(24);
    expect(press!.after).toBe(103 - 4 - 2 * SIZES.pitch - SIZES.date - size);
    expect(press!.before).toBeGreaterThan(0);
    // A shade's name beside it opens the shade, so there it ends before the name.
    const unnamed = { once: { 5: '' } };
    const beside = place({ ...unnamed, tints: [tint('Winter break', 5, 7)] });
    expect(beside.tints[0].name?.day).toBe(5);
    expect([place(unnamed), beside].map(({ marks: [mark] }) => mark.press)).toEqual([
      { before: 0, after: 6 },
      { before: 1, after: 5 },
    ]);
  });

  it('reads no more of a long title than there is room for', () => {
    let read = 0;
    const words = {
      ...WORDS,
      title: (text: string) => {
        read += text.length;
        return text.length * 6;
      },
    };
    const long = 'x'.repeat(2000);
    const days = Array.from({ length: 31 }, () => ({ once: [], repeats: [] }));
    const month = { year: 2026, month: 11, days: 31, startsOn: 2 };
    const plan: MonthPlan = { month, runs: [run(long, 1, 4)], tints: [], days };
    const [{ title }] = placeColumn(plan, 4, SIZES, words).bars;
    // 53 px: seven letters and the dots.
    expect(title).toEqual({ text: `${'x'.repeat(7)}…`, width: 53 });
    // Once whole in each of the places that ask whether it fits, and then a prefix at a time.
    expect(read).toBeLessThan(4 * long.length + 200);
  });
});

it('names the months in view, with each year once', () => {
  const months = yearMonths('current', new Date(2026, 11, 9));
  const said = (from: number, to: number) => {
    const { full, short, range } = monthsHeading(months.slice(from, to), 'en');
    const words = (of: typeof full) => of.map(({ text }) => text).join('');
    return [words(full), words(short), range];
  };
  expect(said(0, 8)).toEqual(['Dec 2026 – Jul 2027', 'Dec – Jul', 'December 2026 – July 2027']);
  expect(said(1, 9)).toEqual(['Jan – Aug 2027', 'Jan – Aug', 'January 2027 – August 2027']);
  expect(said(3, 4)).toEqual(['Mar 2027', 'Mar', 'March 2027']);
  expect(said(0, 12)[0]).toBe('Dec 2026 – Nov 2027');
});
