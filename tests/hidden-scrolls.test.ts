/**
 * A card whose place is hidden, as a tab or a conditional card is (backlog item 1106): a browser tells of
 * a scroll a frame late, of something that has no box by then and stands at its start. No layout takes
 * that for a reader's. And weeks a dozen years from the day being read are drawn once, not without an end.
 * The page is `month-run-lab.ts`'s.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  $,
  type CardUnderTest,
  REST,
  lab,
  list,
  mount,
  seen,
  setUpLab,
  settle,
} from './helpers/month-run-lab';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

setUpLab();

beforeEach(() => {
  setYearImporter(() => Promise.resolve(YearFile as never));
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(
    () => (lab.hidden ? [] : [{}]) as unknown as DOMRectList,
  );
});

/** What the browser does as it hides the card: everything scrolled is at its start, and it says so. */
const hides = async (card: CardUnderTest) => {
  const scrollers = [...card.shadowRoot!.querySelectorAll('*')].filter(
    (each) => each.scrollTop !== 0 || each.scrollLeft !== 0,
  );
  const places = scrollers.map((each) => [each, each.scrollTop, each.scrollLeft] as const);
  lab.hidden = true;
  for (const each of scrollers) {
    each.scrollTop = each.scrollLeft = 0;
    each.dispatchEvent(new Event('scroll'));
  }
  await settle(card, 2000);
  return async () => {
    lab.hidden = false;
    for (const [each, top, left] of places) [each.scrollTop, each.scrollLeft] = [top, left];
    for (const heard of lab.widths) heard(900);
    await settle(card, REST);
  };
};

/** Counts a card's draws, and ends them at a hundred: without an end a test would have none either. */
const draws = (card: CardUnderTest) => {
  let count = 0;
  const counted = vi.fn();
  const element = card as unknown as { updated(...args: unknown[]): void; requestUpdate(): void };
  const { updated } = element;
  element.updated = function (...args) {
    counted();
    if ((count += 1) >= 100) element.requestUpdate = () => undefined;
    updated.apply(this, args);
  };
  return counted;
};

describe('a card that is hidden', () => {
  const agenda = (mode: string) => ({ view: 'agenda', agenda: { mode } });
  const year = (mode: string) => ({ view: 'year', year: { mode } });

  it.each([
    ['Day List', {}],
    ['Weeks', { view: 'month', month: { mode: 'weeks' } }],
    ['Full Month', { view: 'month', month: { mode: 'full_month' } }],
    ['List', agenda('list')],
    ['Summary', agenda('summary')],
    ['Column List', agenda('column_list')],
    ['Day Cards', agenda('day_cards')],
    ['several days', { view: 'time_grid', time_grid: { days_to_show: 3 } }],
    ['Day', { view: 'time_grid', time_grid: { mode: 'day' } }],
    ['the Planner', year('planner')],
    ['Month Columns', year('month_columns')],
    ['Dates', year('dates')],
  ])('hears no scroll of something without a box in %s', async (_name, rest) => {
    const card = await mount({}, 900, { card_height: '760px', ...rest });
    await settle(card, REST);
    const scrollers = card.shadowRoot!.querySelectorAll(
      '.content-container, .month-days, .month-track, .year-track, .columns-track',
    );
    expect(scrollers.length).toBeGreaterThan(0);
    for (const each of scrollers) {
      const hears = vi.fn();
      each.addEventListener('scroll', hears);
      lab.hidden = true;
      each.dispatchEvent(new Event('scroll'));
      expect(hears).not.toHaveBeenCalled();
      lab.hidden = false;
      each.dispatchEvent(new Event('scroll'));
      expect(hears).toHaveBeenCalledTimes(1);
    }
  });

  it('has a Day List and its weeks where they were, and draws nothing meanwhile', async () => {
    const card = await mount();
    await settle(card, REST);
    const [was, at] = [seen(card), list(card).scrollTop];
    const counted = draws(card);
    const show = await hides(card);
    expect(counted).not.toHaveBeenCalled();
    await show();
    expect([seen(card), list(card).scrollTop]).toEqual([was, at]);
  });
});

describe('weeks a dozen years from the day being read', () => {
  it('are drawn, and then nothing is', async () => {
    const card = await mount();
    await settle(card, REST);
    const counted = draws(card);
    const track = $(card, '.month-track');
    track.scrollTop = 0;
    track.dispatchEvent(new Event('scroll'));
    await settle(card, 3000);
    expect(seen(card)[2]?.slice(0, 4)).toBe('2015');
    expect(counted.mock.calls.length).toBeLessThan(50);
    counted.mockClear();
    await settle(card, 3000);
    expect(counted).not.toHaveBeenCalled();
  });
});
