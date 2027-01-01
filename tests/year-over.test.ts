/**
 * What is over in Year on its last day already, by its calendar's `allday_expires_at` (backlog item
 * 1035): dimmed as what is over is, from that time on, in each of Year's modes. Every name is invented.
 */
import { describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { mountYear, withYearCards } from './helpers/year-card';
import { yearStyles } from '../src/year/styles';

withYearCards();

const allDay = (summary: string, start: string, end: string) => ({
  summary,
  start: { date: `2026-12-${start}` },
  end: { date: `2026-12-${end}` },
});
/** Sooner than the card loads its events again by itself, which draws everything anew. */
const TEN_PAST = { allday_expires_at: '10:05' };
/** The clock stands at 10:00 on December 9, 2026. */
const bins = (...titles: string[]) => titles.map((title) => allDay(title, '09', '10'));

const GRIDS = [
  ['planner', {}],
  ['planner', { scroll: false }],
  ['month_columns', {}],
] as const;

const NAMES = {
  planner: { mark: '.year-mark', bar: '.year-bar', icon: '.year-icons', pill: '.year-pill' },
  month_columns: { mark: '.columns-on', bar: '.columns-bar', icon: '', pill: '.columns-pill' },
};

/** Whether each of some parts is drawn as over, in the order they are in. */
const over = (card: HTMLElement, selector: string): boolean[] =>
  [...card.shadowRoot!.querySelectorAll(selector)].map((each) =>
    ['over', 'is-over'].some((name) => each.classList.contains(name)),
  );

const passMinutes = async (minutes: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(minutes * 60_000 + 100);
};

describe.each(GRIDS)('in %s, %j', (mode, year) => {
  const { mark, bar } = NAMES[mode];

  it('is dimmed at the time by itself, and its day is today still', async () => {
    const events = {
      'calendar.anna': [
        ...bins('Glass'),
        allDay('Metal', '12', '13'),
        allDay('Alley works', '07', '10'),
        allDay('Course', '08', '12'),
      ],
    };
    const card = await mountYear(mode, { calendar: TEN_PAST, events, year });
    expect([over(card, mark), over(card, bar)]).toEqual([
      [false, false],
      [false, false],
    ]);
    const scrolls = card.shadowRoot!.querySelector('.year-track') !== null;
    expect(scrolls).toBe(mode === 'planner' && !('scroll' in year));
    const today = () => card.shadowRoot!.querySelectorAll('.today').length;
    const before = today();
    await passMinutes(6);
    expect([over(card, mark), over(card, bar)]).toEqual([
      [true, false],
      [true, false],
    ]);
    expect(today()).toBe(before);
  });

  it('stays as it is while a mark stands for one still on as well', async () => {
    const events = { 'calendar.anna': bins('Glass'), 'calendar.ben': bins('Visitors') };
    const card = await mountYear(mode, { calendar: TEN_PAST, events, year });
    await passMinutes(6);
    expect(over(card, mark)).toEqual([false]);

    const both = await mountYear(mode, {
      calendar: TEN_PAST,
      events: { 'calendar.anna': bins('Glass', 'Metal') },
      year,
    });
    expect(over(both, mark)).toEqual([true]);
  });

  it('stays as it is without a time, and sets no timer for it', async () => {
    const events = { 'calendar.anna': bins('Glass') };
    const card = await mountYear(mode, { events, year });
    const { _nowBoundaryTimerId } = card as unknown as { _nowBoundaryTimerId: unknown };
    expect(_nowBoundaryTimerId).toBeNull();
    await passMinutes(6);
    expect(over(card, mark)).toEqual([false]);
  });
});

it('dims what repeats', async () => {
  const events = {
    'calendar.anna': Array.from({ length: 16 }, (_, at) =>
      allDay('Glass', String(5 + at).padStart(2, '0'), String(6 + at).padStart(2, '0')),
    ),
  };
  const dim = async (mode: string, selector: string) => {
    const card = await mountYear(mode, { calendar: TEN_PAST, events });
    const before = over(card, selector).filter(Boolean).length;
    await passMinutes(6);
    vi.setSystemTime(new Date(2026, 11, 9, 10));
    return [before, over(card, selector).filter(Boolean).length];
  };
  expect(await dim('planner', '.year-icons')).toEqual([4, 5]);
  expect(await dim('month_columns', '.columns-on')).toEqual([4, 5]);
});

describe('in Dates', () => {
  const rows = (card: HTMLElement) =>
    [...card.shadowRoot!.querySelectorAll('.year-item')].map(
      (row) =>
        `${/\w+$/.exec(row.querySelector('.year-item-title')!.textContent!.trim())![0]}${row.classList.contains('is-over') ? ', over' : ''}`,
    );
  const earlier = (card: HTMLElement) =>
    card.shadowRoot!.querySelector('.year-earlier')?.textContent!.trim();

  it('is dimmed at the time by itself, and stays among today’s', async () => {
    const events = {
      'calendar.anna': [allDay('Paper', '04', '05'), ...bins('Glass'), allDay('Metal', '12', '13')],
      'calendar.ben': bins('Visitors'),
    };
    const card = await mountYear('dates', { calendar: TEN_PAST, events });
    expect(rows(card)).toEqual(['Glass', 'Visitors', 'Metal']);
    const folded = earlier(card);
    expect(folded).toContain('1');
    await passMinutes(6);
    expect(rows(card)).toEqual(['Glass, over', 'Visitors', 'Metal']);
    expect(earlier(card)).toBe(folded);
  });

  it('stays as it is without a time', async () => {
    const card = await mountYear('dates', { events: { 'calendar.anna': bins('Glass') } });
    await passMinutes(6);
    expect(rows(card)).toEqual(['Glass']);
  });
});

describe('an element that is italic by itself', () => {
  it.each(['planner', 'month_columns', 'dates'])(
    'is upright in %s, or the browser loads a font for it and styles the page anew',
    async (mode) => {
      const root = (await mountYear(mode, { year: { max_rows: 1 } })).shadowRoot!;
      const upright = declarations(yearStyles.cssText)
        .filter(
          ({ at, property, value }) =>
            !at.length && property === 'font-style' && value === 'normal',
        )
        .flatMap(({ selectors }) => selectors);
      const italic = [...root.querySelectorAll('i, em, cite, dfn, var, address')];
      expect(italic.filter((each) => !upright.some((selector) => each.matches(selector)))).toEqual(
        [],
      );
      if (mode === 'month_columns') expect(italic.length).toBeGreaterThan(48);
    },
  );
});
