/**
 * The Planner that scrolls: how many months are in view for the room and what the years hold, and
 * where it goes (`src/year/rows.ts`). What it draws in a card is in `year-card.test.ts`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Config, Hass } from '../src/config/types';
import { yearOptions } from '../src/config/v8/runtime';
import type { ColumnsHost } from '../src/year/columns';
import { Track, type TrackLayout, evenly } from '../src/year/columns-track';
import { type YearMonth, yearMonths } from '../src/year/months';
import type { MonthPlan, YearRun } from '../src/year/plan';
import { YearRows } from '../src/year/rows';

const LOOK = { scale: 1, family: 'sans-serif', most: false };

/** So many trips at the same time. */
const trips = (count: number): YearRun[] =>
  Array.from({ length: count }, () => ({
    event: { summary: 'Trip', start: {}, end: {} },
    from: 3,
    to: 9,
    before: false,
    after: false,
  }));

const planned = (months: ReadonlyArray<YearMonth>, busy: Record<number, number>): MonthPlan[] =>
  months.map((month) => ({
    month,
    runs: trips(busy[month.month] ?? 0),
    tints: [],
    days: Array.from({ length: month.days }, () => ({ once: [], repeats: [] })),
  }));

/** Every calendar of every year has answered. */
const READ = { load: {}, version: 1 };

/**
 * A Planner in a room, or in as much as it needs.
 *
 * @param room - The room, in pixels
 * @param years - How many trips at once each month of a year has, by how many on from today's it is
 */
function rowsIn(
  room: number | null,
  years: Record<number, Record<number, number>> = {},
  read: ColumnsHost['read'] = () => READ,
) {
  const months = (turned: number) => yearMonths('current', new Date(), turned);
  const plans = new Map<number, MonthPlan[]>();
  for (const [turned, busy] of Object.entries(years)) {
    plans.set(Number(turned), planned(months(Number(turned)), busy));
  }
  const host: ColumnsHost = {
    config: () => ({}) as Config,
    hass: () => ({}) as Hass,
    language: () => 'en',
    options: () => ({ months: 'auto', maxRows: 4 }),
    widthPx: () => 1100,
    look: () => ({ ...LOOK, room }),
    fills: () => room !== null,
    rightToLeft: () => false,
    arrives: () => false,
    requestUpdate: () => {},
    renamed: () => {},
    scrolled: () => {},
    rested: () => {},
    months,
    plan: (turned) => plans.get(turned) ?? [],
    read,
  };
  const rows = new YearRows(host);
  return { rows };
}

/** The months in view, from the first to the last. */
const shown = (rows: YearRows) => {
  const months = rows.inView;
  const name = ({ year, month }: YearMonth) =>
    `${new Date(year, month).toLocaleDateString('en-US', { month: 'short' })} ${year}`;
  return [months.length, name(months[0]), name(months[months.length - 1])];
};

beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 9, 10) }));
afterEach(() => vi.useRealTimers());

describe('a Planner that scrolls', () => {
  it('shows a year where its months have the room, and as many whole ones as fit else', () => {
    const inView = (room: number | null) => shown(rowsIn(room).rows);
    // The dates take 24 px, and a quiet month 62.
    expect(inView(null)).toEqual([12, 'Dec 2026', 'Nov 2027']);
    expect(inView(24 + 12 * 62)).toEqual([12, 'Dec 2026', 'Nov 2027']);
    expect(inView(1400)).toEqual([12, 'Dec 2026', 'Nov 2027']);
    // Never lower rows for one more of them.
    expect(inView(24 + 12 * 62 - 1)).toEqual([11, 'Dec 2026', 'Oct 2027']);
    expect(inView(619)).toEqual([9, 'Dec 2026', 'Aug 2027']);
    // One stays in view, however low the card is.
    expect(inView(40)).toEqual([1, 'Dec 2026', 'Dec 2026']);
  });

  it('says how much taller twelve of them are than their room', () => {
    const cut = (room: number | null) => {
      const { rows } = rowsIn(room);
      void rows.inView;
      return rows.cut;
    };
    expect([null, 1400, 24 + 12 * 62, 24 + 12 * 62 - 1, 619].map(cut)).toEqual([0, 0, 0, 1, 149]);
  });

  it('counts the months in view by what each holds', () => {
    const { rows } = rowsIn(619, { 0: { 0: 4, 1: 2 } });
    expect(shown(rows)).toEqual([8, 'Dec 2026', 'Jul 2027']);
    rows.turn(1);
    expect(shown(rows)).toEqual([9, 'Aug 2027', 'Apr 2028']);
  });

  it('turns by a year where one is in view, and the next has the room too', () => {
    const { rows } = rowsIn(1200, { 0: {}, 1: { 6: 4, 7: 4 } });
    rows.turn(1);
    expect(shown(rows)).toEqual([12, 'Dec 2027', 'Nov 2028']);
    rows.turn(-1);
    expect([shown(rows), rows.away]).toEqual([[12, 'Dec 2026', 'Nov 2027'], false]);
    rows.turn(-1);
    expect(shown(rows)).toEqual([12, 'Dec 2025', 'Nov 2026']);
    expect([rows.leadsOn(-1), rows.leadsOn(1)]).toEqual([false, true]);
  });

  /** Every month as a number, so that one after another differ by 1. */
  const ends = (rows: YearRows) => {
    const months = rows.inView.map(({ year, month }) => year * 12 + month);
    return [months[0], months[months.length - 1]];
  };
  const EVERY_MONTH = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [at, 4]));

  it.each([
    ['a year of quiet months before full ones', 774 + 24, { 0: {}, 1: EVERY_MONTH }],
    ['full ones before quiet ones', 619, { 0: EVERY_MONTH, 1: {}, 2: EVERY_MONTH }],
    ['months of any height', 530, { '-1': { 3: 4, 8: 2 }, 0: { 1: 3, 6: 4, 7: 4 }, 1: { 0: 2 } }],
  ])('leaves no month out, either way, with %s', (_, room, years) => {
    const { rows } = rowsIn(room, years);
    for (const by of [1, -1] as const) {
      while (rows.leadsOn(by)) {
        const [first, last] = ends(rows);
        rows.turn(by);
        const [from, to] = ends(rows);
        if (by > 0) expect(from).toBeLessThanOrEqual(last + 1);
        else expect(to).toBeGreaterThanOrEqual(first - 1);
      }
    }
    expect(ends(rows)[0]).toBe(2025 * 12 + 11);
  });

  it('turns by the months in view else, and says what comes', () => {
    const { rows } = rowsIn(619);
    expect([rows.beside(-1), rows.beside(1)]).toEqual([
      'March 2026 – November 2026',
      'September 2027 – May 2028',
    ]);
    rows.turn(-1);
    expect(shown(rows)).toEqual([9, 'Mar 2026', 'Nov 2026']);
    rows.goHome();
    for (let at = 0; at < 5; at++) rows.turn(1);
    // It ends on a whole month too.
    expect([shown(rows), rows.leadsOn(1)]).toEqual([[9, 'Mar 2029', 'Nov 2029'], false]);
  });

  it('finds a day in the year that holds it, or with its month on top', () => {
    const year = rowsIn(null).rows;
    year.show(new Date(2027, 7, 18));
    expect(shown(year)).toEqual([12, 'Dec 2026', 'Nov 2027']);
    year.show(new Date(2029, 10, 30));
    expect(shown(year)).toEqual([12, 'Dec 2028', 'Nov 2029']);
    const { rows } = rowsIn(619);
    rows.show(new Date(2027, 9, 14));
    expect(shown(rows)).toEqual([9, 'Oct 2027', 'Jun 2028']);
    rows.show(new Date(2041, 2, 1));
    expect(shown(rows)).toEqual([9, 'Mar 2041', 'Nov 2041']);
  });

  it('brings in the month a key goes to from its side, with the fewest others', () => {
    const { rows } = rowsIn(619);
    expect([rows.reach(new Date(2027, 8, 9), false), shown(rows)]).toEqual([
      true,
      [9, 'Jan 2027', 'Sep 2027'],
    ]);
    expect([rows.reach(new Date(2026, 9, 9), false), shown(rows)]).toEqual([
      true,
      [9, 'Oct 2026', 'Jun 2027'],
    ]);
    expect(rows.reach(new Date(2025, 10, 30), false)).toBe(false);
  });

  it('is sure of its heights for as long as they were read from what there is by now', () => {
    let next: ReturnType<ColumnsHost['read']> = READ;
    const { rows } = rowsIn(619, {}, (year) => (year === 1 ? next : READ));
    expect([rows.isSure, rows.leadsOn(1), rows.beside(1)]).toEqual([
      true,
      true,
      'September 2027 – May 2028',
    ]);
    rows.turn(1);
    // Asked again, answered already, and loaded anew: another height may be on its way each time.
    for (const read of [undefined, { ...READ, version: 2 }, { ...READ, load: {} }]) {
      next = read;
      expect([rows.isSure, rows.leadsOn(1), rows.beside(1)]).toEqual([false, true, undefined]);
    }
    next = READ;
    expect(rows.isSure).toBe(true);
  });

  it('goes on with the months at home, and keeps to those a viewer went to', () => {
    const home = rowsIn(619).rows;
    const away = rowsIn(619).rows;
    expect(shown(home)[1]).toBe('Dec 2026');
    away.turn(1);
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    expect(shown(home)).toEqual([9, 'Jan 2027', 'Sep 2027']);
    expect(shown(away)[1]).toBe('Sep 2027');
    expect([home.dayRead, away.dayRead]).toEqual([null, new Date(2027, 8, 1)]);
  });

  it('asks for the years beside the months in view, and further out once somebody goes there', () => {
    const { rows } = rowsIn(null);
    expect(rows.years).toEqual({ shown: [0], ahead: [-1, 1], passing: [] });
    rows.reach(new Date(2027, 11, 9), false);
    expect([rows.years.shown, rows.years.ahead]).toEqual([
      [0, 1],
      [-1, 2],
    ]);
  });
});

describe('a track whose months take other heights once their events are here', () => {
  const MARCH = 2026 * 12 + 2;
  /** Months of 100 px, or of what a test says, in 500 px. */
  const layout = (heights: (month: number) => number = () => 100, room = 500): TrackLayout => {
    const fit = (from: number, by: -1 | 1) => {
      let left = room - heights(from);
      let count = 1;
      while (left >= heights(from + by * count)) left -= heights(from + by * count++);
      return count;
    };
    return {
      ...evenly({ start: MARCH, now: MARCH, count: 5, month: 100 }),
      whole: (first) => fit(first, 1),
      upTo: (last) => last - fit(last, -1) + 1,
      room: String(room),
    };
  };
  const full = (from: number, to: number) => (month: number) =>
    month >= from && month <= to ? 200 : 100;
  const trackAt = () => {
    const track = new Track({ rightToLeft: () => false, down: true, moved: () => {} });
    track.lay(layout());
    return track;
  };
  const inView = (track: Track) => [track.first - MARCH, track.first + track.count - 1 - MARCH];

  it('still ends with the month before after ‹, and begins with the month after after ›', () => {
    const back = trackAt();
    back.turn(-1);
    expect(inView(back)).toEqual([-5, -1]);
    back.lay(layout(full(MARCH - 12, MARCH - 1)));
    expect(inView(back)).toEqual([-2, 0]);
    // There was room for one more, so › goes on after that.
    back.turn(1);
    expect(inView(back)).toEqual([1, 5]);
    const on = trackAt();
    on.turn(1);
    on.lay(layout(full(MARCH + 5, MARCH + 20)));
    expect(inView(on)).toEqual([5, 6]);
    on.turn(1);
    expect(inView(on)).toEqual([7, 8]);
  });

  it('is sure of the months in view once they and what is before the last of them have their heights', () => {
    const FULL = full(MARCH + 5, MARCH + 40);
    const waits = (month: number) => month >= MARCH + 5 || month < MARCH;
    const later = { ...layout(full(MARCH - 12, MARCH - 1)), waits: () => false };
    for (const [by, heights, first, second] of [
      [1, { ...layout(FULL), waits: () => false }, [5, 6], [7, 8]],
      [-1, later, [-2, 0], [-4, -3]],
    ] as const) {
      const [slow, fast] = [trackAt(), trackAt()];
      slow.lay({ ...layout(), waits });
      slow.turn(by);
      slow.lay(heights);
      expect(inView(slow)).toEqual(first);
      slow.turn(by);
      expect(inView(slow)).toEqual(second);
      fast.lay({ ...layout(), waits });
      expect(fast.isSure).toBe(true);
      fast.turn(by);
      expect([fast.isSure, fast.mayTurn(-1), fast.mayTurn(1)]).toEqual([false, true, true]);
      // Another width meanwhile leaves out no month either.
      fast.lay({ ...layout(undefined, 400), waits });
      fast.lay(heights);
      expect([fast.isSure, ...inView(fast)]).toEqual([true, ...first]);
    }
  });

  it('keeps a month a key went to in view, and one that was picked', () => {
    const key = trackAt();
    key.bring(MARCH + 7);
    expect(inView(key)).toEqual([3, 7]);
    key.lay(layout(full(MARCH + 5, MARCH + 20)));
    expect(inView(key)).toEqual([6, 7]);
    const picked = trackAt();
    const lands = () => MARCH + 12;
    picked.lay({ ...layout(), lands });
    picked.show(MARCH + 16);
    expect(inView(picked)).toEqual([12, 16]);
    picked.lay({ ...layout(full(MARCH + 12, MARCH + 23)), lands });
    expect(inView(picked)).toEqual([16, 17]);
  });

  it('reads a month longer than the view to its end before the next one is first', () => {
    const heights = (month: number) => (month === MARCH + 1 ? 1200 : 100);
    const between = (from: number, to: number) => {
      let px = 0;
      for (let month = from; month < to; month++) px += heights(month);
      return px;
    };
    const track = trackAt();
    track.lay({ ...layout(heights), between, view: 500 });
    const element = document.createElement('div');
    let top = 0;
    Object.defineProperty(element, 'scrollTop', { get: () => top, set: (px) => (top = px) });
    track.place(element);
    const at = [60, 700, 1290, 1300].map((px) => {
      top = between(MARCH - 12, MARCH) + px;
      element.dispatchEvent(new Event('scroll'));
      return track.first - MARCH;
    });
    expect(at).toEqual([1, 1, 1, 2]);
  });

  it('stays where somebody scrolled it as the room is another height, and writes once a scroll', () => {
    const track = trackAt();
    const element = document.createElement('div');
    let [top, tall] = [0, 500];
    const writes: number[] = [];
    Object.defineProperties(element, {
      clientHeight: { get: () => tall },
      scrollTop: {
        get: () => top,
        set: (px: number) => {
          writes.push(px);
          top = px;
        },
      },
    });
    track.place(element);
    const year = top;
    writes.length = 0;
    // 37 px into the third month, as somebody scrolled it.
    top = year + 237;
    element.dispatchEvent(new Event('scroll'));
    tall = 540;
    track.place(element);
    tall = 460;
    track.place(element);
    expect(writes).toEqual([]);
    // Months of another height while the scroll carries on: put back once, the same part of the month.
    track.lay({ ...layout(() => 120), between: (from, to) => (to - from) * 120, places: '120' });
    track.place(element);
    track.lay({ ...layout(() => 140), between: (from, to) => (to - from) * 140, places: '140' });
    track.place(element);
    const px = (each: number[]) => each.map((at) => Math.round(at * 100) / 100);
    expect(px(writes)).toEqual(px([1.2 * (year + 200) + 0.37 * 120]));
    // Once it rests, again: half into the third month as it was read last.
    top = 1.4 * (year + 200) + 70;
    element.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    track.lay({ ...layout(() => 160), between: (from, to) => (to - from) * 160, places: '160' });
    track.place(element);
    expect(px(writes.slice(1))).toEqual(px([1.6 * (year + 200) + 80]));
  });

  it('keeps the month at the top in another room', () => {
    const track = trackAt();
    track.turn(-1);
    track.lay(layout(undefined, 300));
    expect(inView(track)).toEqual([-5, -3]);
  });
});

describe('`year.planner.scroll`', () => {
  const scrolls = (planner: unknown, more: Record<string, unknown> = {}, mode = 'planner') =>
    yearOptions({ config_version: 8, view: 'year', year: { mode, planner, ...more } }).scrolls;

  it('is on unless the nearest line says off, as YAML reads a bare one too', () => {
    expect(
      [undefined, 'auto', 'on', true, null, 'of'].map((scroll) => scrolls({ scroll })),
    ).toEqual(Array(6).fill(true));
    expect(['off', false].map((scroll) => scrolls({ scroll }))).toEqual([false, false]);
    // One for all of Year is the Planner's too, where it has none of its own.
    expect(scrolls({}, { scroll: 'off' })).toBe(false);
    expect(scrolls({ scroll: 'auto' }, { scroll: 'off' })).toBe(true);
  });
});
