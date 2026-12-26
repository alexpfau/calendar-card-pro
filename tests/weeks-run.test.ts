/**
 * Weeks that scroll in a wide month, week by week and without an end (backlog item 776): the week on
 * top is the card's page once they rest, the arrows count from it, and those around it are loaded as
 * they come near. And a card's own number of weeks over a list that runs on.
 *
 * The page is `month-run-lab.ts`'s. The weeks' box is 432 px tall: four of 100 px and what is seen of
 * those around them.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  $,
  type CardUnderTest,
  REST,
  cellOf,
  cells,
  key,
  keyOf,
  lab,
  list,
  mount,
  read,
  setUpLab,
  settle,
  turn,
  words,
} from './helpers/month-run-lab';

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

const wide = (month: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => {
  lab.trackPx = 432;
  return mount({ mode: 'weeks', weeks: 4, ...month }, 900, rest);
};
const track = (card: CardUnderTest) => $(card, '[data-scrolls] > .month-track');
/** The first and last day a screen reader finds, and how far down the first week is. */
const shown = (card: CardUnderTest) => {
  const days = cells(card, '.month-week:not([aria-hidden]) .month-day');
  const from = Number(
    $(card, '.month-track-weeks').style.getPropertyValue('--calendar-card-month-from'),
  );
  const first = cells(card).indexOf(days[0]) / 7;
  const down = (from + first) * 100 - track(card).scrollTop;
  return [keyOf(days[0]), keyOf(days[days.length - 1]), down];
};
const said = (card: CardUnderTest) => [
  words($(card, '.toolbar-month-text')),
  words($(card, '.toolbar-range-text')),
];
/** A hand's scroll, in steps of half a week at most, as the browser reports one. */
const scroll = async (card: CardUnderTest, px: number, rest = REST) => {
  for (let left = px; left !== 0;) {
    const step = Math.sign(left) * Math.min(50, Math.abs(left));
    left -= step;
    track(card).scrollTop += step;
    track(card).dispatchEvent(new Event('scroll'));
    await settle(card, 16);
  }
  await settle(card, rest);
};
const focused = (card: CardUnderTest) => keyOf(card.shadowRoot!.activeElement!);

describe('weeks that scroll', () => {
  it('open where they did, with the next one in sight, and ask for that alone', async () => {
    const card = await wide();
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    expect(said(card)).toEqual(['November 2026', 'Nov 16 – Dec 13']);
    // Each load from the first week of its month, which a viewer can go to by the mode button.
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30']);
    expect(card._cardSize('month').height).toBe('min(760px, 100svh - 72px)');
  });

  it('rest on whole weeks, whose first is the card’s page then and names the month all along', async () => {
    const card = await wide();
    await scroll(card, 130, 0);
    expect(said(card)).toEqual(['November 2026', 'Nov 16 – Dec 13']);
    expect(card._pages.pageShown).toBeNull();
    await settle(card, REST);
    // Eight pixels of the week before stay in sight.
    expect(shown(card)).toEqual(['2026-11-23', '2026-12-20', 8]);
    expect(said(card)).toEqual(['November 2026', 'Nov 23 – Dec 20']);
    expect(card._pages.pageShown).toBe('2026-11-23');
    await scroll(card, 60, 0);
    // November 30's week ends in December.
    expect(said(card)[0]).toBe('December 2026');
    await settle(card, REST);
    await scroll(card, -200);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    expect(card._pages.pageShown).toBeNull();
  });

  it('ask for each week once, as part of the few loads they are counted into', async () => {
    const card = await wide();
    await scroll(card, 800);
    expect(shown(card)[0]).toBe('2027-01-11');
    expect(lab.asked.length).toBeLessThanOrEqual(4);
    expect(new Set(lab.asked).size).toBe(lab.asked.length);
    const asked = lab.asked.length;
    await scroll(card, -200);
    await scroll(card, 200);
    // The page of the week rested on alone.
    expect(lab.asked.length - asked).toBeLessThanOrEqual(1);
    expect(words($(card, '.month-week:not([aria-hidden])'))).toContain('Swim 2027-01-13');
  });

  it('say a day waits rather than that it is free, until its events are there', async () => {
    const card = await wide();
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    await scroll(card, 1200);
    expect(shown(card)[0]).toBe('2027-02-08');
    const name = () => cellOf(card, '2027-02-10').getAttribute('aria-label');
    expect(name()).toBe('Wednesday, February 10, 2027');
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(28);
    // The card's page is still the one before.
    expect(card._pages.pageShown).toBeNull();
    expect(said(card)[1]).toBe('Feb 8 – Mar 7, 2027');
    open();
    await settle(card, REST);
    expect(name()).toBe('Wednesday, February 10, 2027, 1 event');
    expect(cells(card, '.month-waits')).toHaveLength(0);
    expect(card._pages.pageShown).toBe('2027-02-08');
  });

  it('turn by a page from the one on top, and home from anywhere', async () => {
    const card = await wide();
    await scroll(card, 100);
    await turn(card, 'next');
    expect(shown(card)).toEqual(['2026-12-21', '2027-01-17', 8]);
    // Where the page has not gone along, back to the very one it still is.
    lab.gate = new Promise(() => {});
    await scroll(card, 400);
    expect(card._pages.pageShown).toBe('2026-12-21');
    await turn(card, 'previous');
    expect(shown(card)[0]).toBe('2026-12-21');
    await turn(card, 'home');
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    // At home the home button leads back from a hand's scroll too.
    await scroll(card, 700, 0);
    await turn(card, 'home');
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
  });

  it('go on a week at a time with the arrow keys, and a page with Page Down', async () => {
    const card = await wide();
    cellOf(card, '2026-12-09').focus();
    await key(card, 'ArrowDown');
    expect([focused(card), ...shown(card)]).toEqual(['2026-12-16', '2026-11-23', '2026-12-20', 8]);
    await key(card, 'PageDown');
    await settle(card, REST);
    expect([focused(card), shown(card)[0]]).toEqual(['2027-01-13', '2026-12-21']);
    for (let up = 0; up < 4; up += 1) await key(card, 'ArrowUp');
    expect([focused(card), shown(card)[0]]).toEqual(['2026-12-16', '2026-12-14']);
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-12-16']);
    // Scrolled away from, the first day in view has the focus.
    await scroll(card, 200);
    expect(focused(card)).toBe('2026-12-28');
    await scroll(card, 1200);
    expect(focused(card)).toBe(shown(card)[0]);
    // Nor does a key wait for events.
    lab.gate = new Promise(() => {});
    for (let down = 0; down < 12; down += 1) await key(card, 'ArrowDown');
    expect(focused(card)).toBe('2027-06-14');
  });

  it('leave out the number of the week the card opens on, wherever that stands', async () => {
    const card = await wide({}, { show_week_numbers: 'iso', show_current_week_number: false });
    const numbers = () => cells(card, '.month-week-number').map(words);
    expect(numbers()).toEqual(expect.arrayContaining(['46', '48']));
    expect(numbers()).not.toContain('47');
    await scroll(card, 100);
    expect(numbers()).not.toContain('47');
  });

  it.each([
    ['off', { scroll: 'off' }, {}, 660],
    ['no date navigation', {}, { toolbar: { show: true, navigation: false } }, 660],
    ['too little height', {}, {}, 300],
  ])('are a page of weeks as before with %s', async (_name, month, rest, areaPx) => {
    lab.areaPx = areaPx;
    const card = await wide(month, rest);
    expect($(card, '[data-scrolls]')).toBeNull();
    expect(card.shadowRoot!.querySelectorAll('.month-week')).toHaveLength(4);
    expect(lab.asked).toHaveLength(1);
  });

  it('scroll on a lower card too where asked to', async () => {
    lab.areaPx = 300;
    expect(track(await wide({ scroll: 'on' }))).not.toBeNull();
  });
});

describe('a card’s own number of weeks over a list that runs on', () => {
  const ON = { mode: 'weeks', weeks: 3, day_list: { narrow_scroll: 'on' } };
  const over = (card: CardUnderTest) => [
    $(card, '.month-fold')?.getAttribute('aria-label') ?? null,
    ...cells(card, '.month-week:not([aria-hidden])').map((week) =>
      keyOf(week.querySelector('.month-day')!),
    ),
  ];

  it('shows them, none of their days dimmed, and follows the day read', async () => {
    lab.areaPx = 900;
    // No other mode can be picked, so no load is a whole month's.
    const card = await mount({ ...ON, modes: ['weeks'] }, 390);
    expect(over(card)).toEqual(['Show week', '2026-11-16', '2026-11-23', '2026-11-30']);
    await read(card, '2026-11-19', '2026-12-02');
    await settle(card, REST);
    expect(over(card)).toEqual(['Show week', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(said(card)).toEqual(['December 2026', 'Nov 23 – Dec 13']);
    expect(cells(card, '.other-month')).toHaveLength(0);
    expect(list(card).querySelectorAll('[data-waits]')).toHaveLength(0);
    // The weeks in view are the card's page, once its own load is there.
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-11-23');
    await turn(card, 'next');
    expect(over(card)[1]).toBe('2026-12-14');
  });

  it('folds to the week read and shows those of its page again', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    const toggle = async () => {
      $(card, '.month-fold').click();
      await settle(card, REST);
    };
    await toggle();
    expect(over(card)).toEqual(['Show weeks', '2026-11-16']);
    await read(card, '2026-11-19', '2026-11-25');
    await settle(card, REST);
    expect(over(card)).toEqual(['Show weeks', '2026-11-23']);
    expect(card._pages.pageShown).toBeNull();
    await toggle();
    expect(over(card)).toEqual(['Show week', '2026-11-16', '2026-11-23', '2026-11-30']);
  });
});
