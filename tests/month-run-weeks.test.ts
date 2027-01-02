/**
 * The weeks of a small month whose list runs on (backlog item 776): browsed by hand away from the day
 * being read, and folded over a list under them. The page is `month-run-lab.ts`'s.
 */
import { describe, expect, it, vi } from 'vitest';

import { recordArrivals } from './helpers/arrivals';
import { CHORES } from './helpers/dock-month';
import { headingDatePicker } from './helpers/heading-date-picker';
import {
  $,
  CONFIG,
  type CardUnderTest,
  REST,
  cellOf,
  cells,
  dayOf,
  finger,
  hass,
  heightOf,
  key,
  keyOf,
  lab,
  list,
  mount,
  press,
  read,
  scroll,
  seen,
  setUpLab,
  settle,
  swipeOn,
  turn,
  words,
} from './helpers/month-run-lab';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { cardStyles } from '../src/rendering/styles';
import { setYearImporter } from '../src/utils/year-loader';
import { setZoneImporter } from '../src/utils/zone-loader';
import * as YearFile from '../src/year/index';
import * as ZoneModule from '../src/zone/index';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

setUpLab();

describe('the weeks browsed by hand', () => {
  const track = (card: CardUnderTest) => $(card, '.month-track');
  /** Scrolls the weeks as a hand does, by weeks or parts of one; at rest unless told otherwise. */
  const browse = async (card: CardUnderTest, weeks: number, after = REST) => {
    for (let left = Math.abs(weeks); left > 0; left -= 1) {
      track(card).scrollTop += Math.sign(weeks) * 100 * Math.min(1, left);
      track(card).dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, after);
  };
  const chip = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector<HTMLElement>('.month-return');
  /** What is seen, and the way back. */
  const shown = (card: CardUnderTest) => [...seen(card), words(chip(card)) ?? null];
  const HOME = ['November 2026', '2026-11-18', '2026-10-26', null];

  it('are named by the month most of them is in from the first move on, while the list stays', async () => {
    const card = await mount();
    const at = list(card).scrollTop;
    await browse(card, 1.2, 0);
    expect(words($(card, '.toolbar-month-text'))).toBe('November 2026');
    expect(words(chip(card))).toBe('↑ Back to calendar Wed, Nov 18');
    await settle(card, REST);
    // Nothing takes them on to a week's start (backlog item 1077).
    expect(track(card).scrollTop % 100).toBe(20);
    expect(shown(card)[2]).toBe('2026-11-02');
    await browse(card, 4, 0);
    expect(shown(card).slice(0, 2)).toEqual(['December 2026', '2026-11-18']);
    const standBack = cells(card, '.other-month').map((cell) => keyOf(cell).slice(0, 7));
    expect(new Set(standBack).has('2026-12')).toBe(false);
    await settle(card, REST);
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 30 – Jan 10');
    expect([list(card).scrollTop, card._pages.pageShown]).toEqual([at, null]);
    await browse(card, -7);
    // Three weeks and a day of November, and less than three of October over them.
    expect(shown(card)).toEqual([
      'November 2026',
      '2026-11-18',
      '2026-10-12',
      '↓ Back to calendar Wed, Nov 18',
    ]);
    // The one tab stop is the day being read, or the first in view where that isn't.
    const stops = () => cells(card, '.month-day[tabindex="0"]').map(keyOf);
    expect(stops()).toEqual(['2026-11-18']);
    await browse(card, -3);
    expect(stops()).toEqual(['2026-09-21']);
  });

  it('are browsed as much where they are a number of weeks, whose list stays', async () => {
    lab.areaPx = 900;
    const weeks = { mode: 'weeks', weeks: 4, day_list: { narrow_card_height: '760px' } };
    const card = await mount(weeks, 390);
    expect(seen(card)[2]).toBe('2026-11-16');
    expect($(card, '.month-browses')).not.toBeNull();
    await browse(card, 3);
    expect(shown(card)).toEqual([
      'December 2026',
      '2026-11-18',
      '2026-12-07',
      '↑ Back to calendar Wed, Nov 18',
    ]);
    expect(card._pages.pageShown).toBeNull();
    chip(card)!.click();
    await settle(card, REST);
    expect(shown(card)).toEqual(['November 2026', '2026-11-18', '2026-11-16', null]);
  });

  /** The month named, and the months whose days don't stand back. */
  const bright = (card: CardUnderTest) => [
    words($(card, '.toolbar-month-text')),
    [
      ...new Set(
        cells(card, '.month-day:not(.other-month)').map((cell) => keyOf(cell).slice(0, 7)),
      ),
    ].join(),
  ];

  it('change their name and the days that stand back at once, and once for a month', async () => {
    vi.setSystemTime(new Date('2027-01-20T10:00:00Z'));
    const card = await mount();
    const [january, february] = [
      ['January 2027', '2027-01'],
      ['February 2027', '2027-02'],
    ];
    expect([shown(card)[2], bright(card)]).toEqual(['2026-12-28', january]);
    const named: unknown[] = [];
    // To the week of January 25, a quarter of a week at a time.
    for (let step = 0; step < 16; step += 1) {
      $(card, '.month-track').scrollTop += 25;
      $(card, '.month-track').dispatchEvent(new Event('scroll'));
      await settle(card, 16);
      named.push(bright(card));
    }
    // With three weeks of either in view it is January's still, and on the way back February's.
    expect(named).toEqual([...Array(8).fill(january), ...Array(8).fill(february)]);
    await browse(card, -2);
    expect([shown(card)[2], bright(card)]).toEqual(['2027-01-11', february]);
    await browse(card, -1);
    expect([shown(card)[2], bright(card)]).toEqual(['2027-01-04', january]);
  });

  /** The weeks in view a screen reader finds a day of waiting for its events. */
  const waiting = (card: CardUnderTest) =>
    cells(card, '.month-week:not([aria-hidden]) .month-waits');
  /** What the toolbar says, and the first and last day it should. */
  const said = (card: CardUnderTest) => {
    const days = cells(card, '.month-week:not([aria-hidden]) .month-day').map(keyOf);
    const name = (day: string) =>
      new Date(day).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    const range = words($(card, '.toolbar-range-text'))!.replace(/, \d{4}$/, '');
    return [range, `${name(days[0])} – ${name(days[days.length - 1])}`];
  };

  it('have their marks to the last day where they touch three months, read on or not', async () => {
    vi.setSystemTime(new Date('2026-08-19T10:00:00Z'));
    const card = await mount();
    expect(lab.asked).toEqual(['2026-07-27']);
    await browse(card, 8);
    await settle(card, REST);
    expect(shown(card)[2]).toBe('2026-09-21');
    expect(waiting(card)).toHaveLength(0);
    expect(cellOf(card, '2026-11-01').getAttribute('aria-label')).toContain('1 event');
    // The first of them as much, once the last is the day being read.
    await press(card, '2026-11-01');
    await settle(card, REST);
    expect(shown(card).slice(1, 3)).toEqual(['2026-11-01', '2026-09-21']);
    expect(waiting(card)).toHaveLength(0);
    expect(cellOf(card, '2026-09-21').getAttribute('aria-label')).toContain('1 event');
  });

  it('are said as they stand once the card is put back while a hand has them', async () => {
    const card = await mount();
    await browse(card, -7, 16);
    expect(said(card)[0]).toBe('Oct 26 – Dec 6');
    const { parentElement } = card;
    card.remove();
    parentElement!.append(card);
    await settle(card, REST);
    expect(shown(card)[2]).toBe('2026-09-07');
    expect(said(card)).toEqual(['Sep 7 – Oct 18', 'Sep 7 – Oct 18']);
  });

  it('are said as they stand again after another mode', async () => {
    const card = await mount();
    await browse(card, -7);
    expect(said(card)[0]).toBe('Sep 7 – Oct 18');
    for (const mode of ['full_month', 'day_list']) {
      card.setConfig({ ...CONFIG, month: { mode } });
      await settle(card, REST);
      for (const heard of lab.widths) heard(900);
      await settle(card, REST);
    }
    expect(shown(card)).toEqual(HOME);
    expect(said(card)).toEqual(['Oct 26 – Dec 6', 'Oct 26 – Dec 6']);
  });

  it.each([
    ['list', '2026-12-10'],
    ['weeks', '2026-12-10'],
    ['list', '2026-12-11'],
    ['events', '2026-12-11'],
    ['weeks', '2026-12-11'],
  ])('keep the day read, and focus in the %s on %s, as the time zone moves', async (where, on) => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const card = await mount();
    const zoned = (time_zone: string) => {
      card.hass = {
        ...card.hass,
        locale: { ...card.hass.locale, time_zone },
        config: { ...card.hass.config, time_zone: 'America/Phoenix' },
      } as typeof card.hass;
    };
    const focused = () => {
      const held = card.shadowRoot!.activeElement;
      return where !== 'weeks'
        ? held?.closest<HTMLElement>('.month-days-day')?.dataset.day
        : held && keyOf(held);
    };
    try {
      await read(card, '2026-11-19', '2026-12-10');
      await settle(card, REST);
      const day = dayOf(card, on);
      (where !== 'weeks'
        ? day.querySelector<HTMLElement>(
            where === 'list' ? '.month-day-list-heading button' : '.event-interactive',
          )!
        : cellOf(card, on)
      ).focus();
      const before = shown(card);
      expect(focused()).toBe(on);
      // What Chromium does as focus goes: it lays the list out while the draw has emptied its days,
      // scrolls it up to its end by then, and says so once they are all there again.
      const box = list(card);
      Object.defineProperty(box, 'scrollHeight', { value: 100_000 });
      const { focusedMonthListPart } = card._month as unknown as Record<string, () => null>;
      const clip = vi.fn(function (this: unknown) {
        if (focused()) box.scrollTop -= 320;
        return focusedMonthListPart.call(this);
      });
      Object.assign(card._month, { focusedMonthListPart: clip });
      zoned('server');
      for (const wait of [0, REST, REST]) {
        await settle(card, wait);
        list(card).dispatchEvent(new Event('scroll'));
      }
      await settle(card, REST);
      expect(clip).toHaveBeenCalled();
      expect(shown(card)).toEqual(before);
      expect(focused()).toBe(on);
    } finally {
      zoned('local');
      await settle(card, REST);
      setZoneImporter(undefined);
    }
  });

  it('keep focus on its day, not the one selected, as the week starts another one', async () => {
    const card = await mount({}, 900, { first_day_of_week: 'system' });
    // So far on that its week is drawn as another element once they are counted anew.
    await browse(card, 14);
    await press(card, '2027-02-10');
    cellOf(card, '2027-02-10').focus();
    await key(card, 'ArrowRight');
    const focused = () => keyOf(card.shadowRoot!.activeElement!);
    expect(focused()).toBe('2027-02-11');
    const cell = card.shadowRoot!.activeElement!;
    card.hass = {
      ...card.hass,
      locale: { ...card.hass.locale, first_weekday: 'sunday' },
    } as typeof card.hass;
    await settle(card, REST);
    expect(cell.isConnected).toBe(false);
    expect(shown(card)[1]).toBe('2027-02-10');
    expect(focused()).toBe('2027-02-11');
  });

  it('are said from their first day on as the week starts another one', async () => {
    const card = await mount({}, 900, { first_day_of_week: 'system' });
    await browse(card, -7);
    card.hass = {
      ...card.hass,
      locale: { ...card.hass.locale, first_weekday: 'sunday' },
    } as typeof card.hass;
    await settle(card, REST);
    expect(shown(card)[2]).toBe('2026-09-06');
    expect(said(card)).toEqual(['Sep 6 – Oct 17', 'Sep 6 – Oct 17']);
  });

  describe.each<[string, (card: CardUnderTest) => Promise<void>, string]>([
    ['browsed to', (card) => browse(card, -7), '2026-09-07'],
    ['that followed a reader', (card) => read(card, '2026-11-19', '2027-01-20'), '2026-12-28'],
  ])('%s', (_what, goes, first) => {
    const zoned = (card: CardUnderTest, time_zone: string) => {
      card.hass = {
        ...card.hass,
        locale: { ...card.hass.locale, time_zone },
        config: { ...card.hass.config, time_zone: 'America/Phoenix' },
      } as typeof card.hass;
    };

    it('stay, and are said, as the time zone moves west', async () => {
      setZoneImporter(() => Promise.resolve(ZoneModule));
      const card = await mount();
      try {
        await goes(card);
        await settle(card, REST);
        expect(shown(card)[2]).toBe(first);
        const before = shown(card);
        const slides = vi.spyOn(Element.prototype, 'animate');
        zoned(card, 'server');
        await settle(card, REST);
        await settle(card, REST);
        expect(shown(card)).toEqual(before);
        const [range, days] = said(card);
        expect(range).toBe(days);
        expect(waiting(card)).toHaveLength(0);
        expect(slides).not.toHaveBeenCalled();
      } finally {
        zoned(card, 'local');
        await settle(card, REST);
        setZoneImporter(undefined);
      }
    });

    it('stay as the card is taken off the page and put back', async () => {
      const card = await mount();
      await goes(card);
      await settle(card, REST);
      const before = [...shown(card), ...said(card)];
      const { parentElement } = card;
      for (const away of [0, 5_000]) {
        card.remove();
        await vi.advanceTimersByTimeAsync(away);
        parentElement!.append(card);
        await settle(card, REST);
        await settle(card, REST);
        expect([...shown(card), ...said(card)]).toEqual(before);
        expect(waiting(card)).toHaveLength(0);
      }
    });
  });

  it('rest where the finger leaves them, though its week has left the box', async () => {
    const card = await mount();
    const under = cellOf(card, '2026-10-28');
    finger(under, 'touchstart', 1);
    await browse(card, 12.3);
    expect([under.isConnected, Math.round(track(card).scrollTop % 100)]).toEqual([false, 30]);
    finger(under, 'touchend', 1);
    await settle(card, REST);
    expect(Math.round(track(card).scrollTop % 100)).toBe(30);
  });

  /** The first of the weeks a screen reader finds, and how many there are. */
  const found = (card: CardUnderTest) => {
    const weeks = cells(card, '.month-week:not([aria-hidden])');
    return [keyOf(weeks[0].querySelector('.month-day')!), weeks.length];
  };

  it('leave the way back a week’s room where their marks reach down to it, and no longer', async () => {
    const card = await mount();
    const rows = () => track(card).style.getPropertyValue('--calendar-card-month-rows');
    await browse(card, 5);
    expect([rows(), ...found(card)]).toEqual(['', '2026-11-30', 6]);
    // A card too low for both: 34 px are needed from the marks to the foot of the week.
    lab.marksPx = 67;
    for (const heard of lab.widths) heard(900);
    expect([rows(), ...found(card)]).toEqual(['5', '2026-11-30', 5]);
    lab.marksPx = 66;
    for (const heard of lab.widths) heard(900);
    expect([rows(), ...found(card)]).toEqual(['', '2026-11-30', 6]);

    lab.marksPx = 80;
    chip(card)!.click();
    await settle(card, REST);
    expect([rows(), ...found(card)]).toEqual(['', '2026-10-26', 6]);
    // A day the keyboard goes on to is never in the week that gives way.
    for (let week = 0; week < 3; week += 1) await key(card, 'ArrowDown');
    expect([rows(), ...found(card)]).toEqual(['5', '2026-11-09', 5]);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-09');
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 9 – Dec 13');
    await key(card, 'Escape');
    await settle(card, REST);
    expect(words($(card, '.toolbar-range-text'))).toBe('Oct 26 – Dec 6');
  });

  it('keep the date with focus in view as the card gets lower, and say which weeks are left', async () => {
    const card = await mount();
    const range = () => words($(card, '.toolbar-range-text'));
    cellOf(card, '2026-11-18').focus();
    for (let week = 0; week < 4; week += 1) await key(card, 'ArrowDown');
    expect([found(card), range()]).toEqual([['2026-11-09', 6], 'Nov 9 – Dec 20']);
    const lower = async (marks: number) => {
      lab.marksPx = marks;
      for (const heard of lab.widths) heard(900);
      await settle(card, REST);
    };
    await lower(80);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-16');
    expect([found(card), range()]).toEqual([['2026-11-16', 5], 'Nov 16 – Dec 20']);
    await lower(46);
    expect([found(card), range()]).toEqual([['2026-11-16', 6], 'Nov 16 – Dec 27']);

    // With nothing in them focused they stay; under a finger they are said once it is up.
    (card.shadowRoot!.activeElement as HTMLElement).blur();
    await browse(card, 1);
    await lower(80);
    expect([found(card), range()]).toEqual([['2026-11-23', 5], 'Nov 23 – Dec 27']);
    finger(track(card), 'touchstart', 1);
    await browse(card, 0.2);
    await lower(46);
    expect([track(card).scrollTop % 100, range()]).toEqual([20, 'Nov 23 – Dec 27']);
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    expect(range()).toBe('Nov 23 – Jan 3');
  });

  it('say which weeks they are however many years away, where the track is laid anew', async () => {
    const card = await mount();
    track(card).scrollTop += 59_000;
    track(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect(seen(card)[2]).toBe('2038-02-15');
    expect(words($(card, '.toolbar-range-text'))).toContain('Feb 15');
  });

  /** The date with focus. */
  const focusedDay = (card: CardUnderTest) => {
    const active = card.shadowRoot!.activeElement;
    return active && keyOf(active);
  };

  it('give focus to the day read on the way back from weeks far away', async () => {
    const card = await mount();
    await browse(card, 30);
    chip(card)!.focus();
    chip(card)!.click();
    await settle(card, REST);
    expect([focusedDay(card), seen(card)[2]]).toEqual(['2026-11-18', '2026-10-26']);
  });

  it('give focus to the day read by Escape from a date the keyboard is on far away', async () => {
    const card = await mount();
    await browse(card, 20);
    cellOf(card, '2027-03-31').focus();
    await key(card, 'ArrowDown');
    expect(focusedDay(card)).toBe('2027-04-07');
    await key(card, 'Escape');
    await settle(card, REST);
    expect([focusedDay(card), seen(card)[2]]).toEqual(['2026-11-18', '2026-10-26']);
  });

  it('give no focus on the way back where nothing had it', async () => {
    const card = await mount();
    await browse(card, 30);
    chip(card)!.click();
    await settle(card, REST);
    expect(focusedDay(card)).toBeNull();
  });

  it('keep the lines at their feet clear of it too, where calendars tint their days', async () => {
    const rows = async (day_tint: boolean) => {
      const calendars = [{ entity: 'calendar.anna', day_tint }];
      const card = await mount({}, 900, { profiles: [{ ...CONFIG.profiles[0], calendars }] });
      await browse(card, 5);
      return track(card).style.getPropertyValue('--calendar-card-month-rows');
    };
    expect([await rows(false), await rows(true)]).toEqual(['', '']);
    // Up into the fifth week, under its marks: over the line at its foot.
    lab.backPx = 110;
    expect([await rows(false), await rows(true)]).toEqual(['5', '4']);
  });

  it('are hidden from a screen reader only where nothing of them is in view', async () => {
    const card = await mount();
    finger(track(card), 'touchstart', 1);
    // Two thirds of a week on, the first is still partly there, and so is a seventh.
    await browse(card, 5.65, 0);
    expect(found(card)).toEqual(['2026-11-30', 7]);
    expect(words($(card, '.toolbar-month-text'))).toBe('December 2026');
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    // And stay there as the finger goes.
    expect(found(card)).toEqual(['2026-11-30', 7]);
  });

  it('stay where a hand has them as the card gets another height, and at midnight', async () => {
    const card = await mount();
    finger(track(card), 'touchstart', 1);
    await browse(card, 9.2, 0);
    const heading = () => words($(card, '.toolbar-month-text'));
    expect(heading()).toBe('January 2027');
    const at = track(card).scrollTop / 100;
    lab.trackPx = 450;
    for (const heard of lab.widths) heard(900);
    await settle(card, REST);
    expect(track(card).scrollTop / 75).toBeCloseTo(at);
    lab.trackPx = 600;
    for (const heard of lab.widths) heard(900);
    expect(track(card).scrollTop / 100).toBeCloseTo(at);

    vi.setSystemTime(new Date('2026-11-18T23:59:59Z'));
    card.requestUpdate();
    await settle(card, 2000);
    expect(track(card).scrollTop / 100).toBeCloseTo(at);
    expect(heading()).toBe('January 2027');
    expect(words(chip(card))).toBe('↑ Back to calendar Thu, Nov 19');
    finger(track(card), 'touchend', 1);
    await settle(card, REST);
    expect(track(card).scrollTop / 100).toBeCloseTo(at);
  });

  it('are the month the date picker opens on, with no day picked in it', async () => {
    const card = await mount();
    const opens = () => {
      const { date, unselected } = headingDatePicker(card as never);
      return [date.toISOString().slice(0, 10), unselected ?? false];
    };
    expect(opens()).toEqual(['2026-11-18', false]);
    await browse(card, 9);
    expect(seen(card)[0]).toBe('January 2027');
    expect(opens()).toEqual(['2027-01-18', true]);
  });

  it('go back by the way back, by Escape and with the next scroll of the list', async () => {
    const card = await mount();
    await browse(card, 6);
    chip(card)!.click();
    await settle(card, REST);
    expect(shown(card)).toEqual(HOME);
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-18');

    await browse(card, 2);
    await key(card, 'Escape');
    await settle(card, REST);
    expect(shown(card)).toEqual(HOME);

    await browse(card, 9, 0);
    (card.shadowRoot!.activeElement as HTMLElement).blur();
    scroll(card, '2026-11-19');
    await settle(card, 16);
    expect(shown(card)).toEqual(['November 2026', '2026-11-19', '2026-10-26', null]);
    // A hand's momentum that still runs takes them nowhere; the next hand does.
    await browse(card, 1);
    expect(shown(card)[2]).toBe('2026-10-26');
    track(card).dispatchEvent(new Event('wheel'));
    await browse(card, 1);
    expect(shown(card)[2]).toBe('2026-11-02');
  });

  it('stay where they are as a day of theirs is chosen', async () => {
    const card = await mount();
    await browse(card, 5);
    await press(card, '2026-12-23');
    await settle(card, REST);
    expect(shown(card)).toEqual(['December 2026', '2026-12-23', '2026-11-30', null]);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-12-23').offsetTop);
    expect(card._pages.pageShown).toBe('2026-12-01');
  });

  it('are what the arrows count from, and Home brings them back', async () => {
    const card = await mount();
    await browse(card, 9);
    expect(seen(card)[0]).toBe('January 2027');
    await turn(card, 'next');
    expect(shown(card)).toEqual(['February 2027', '2027-02-01', '2027-02-01', null]);
    await browse(card, 4);
    expect(seen(card)[0]).toBe('March 2027');
    // To the page the card is on.
    await turn(card, 'previous');
    expect(shown(card)).toEqual(['February 2027', '2027-02-01', '2027-02-01', null]);
    await turn(card, 'home');
    await browse(card, -3);
    await turn(card, 'home');
    expect(shown(card)).toEqual(HOME);
  });

  it('go up and down together with the list beside them, after a swipe as well', async () => {
    const arrived = recordArrivals();
    const card = await mount();
    const both = (side: string) => [
      `month-days-day from ${side}`,
      `month-track-weeks from ${side}`,
    ];
    const came = () => [...new Set(arrived())].sort();
    await turn(card, 'next');
    expect(came()).toEqual(both('below'));
    await turn(card, 'home');
    expect(came()).toEqual(both('above'));
    await turn(card, 'previous');
    expect(came()).toEqual(both('above'));
    await turn(card, 'home');
    expect(came()).toEqual(both('below'));
    await swipeOn(card);
    expect(came()).toEqual(both('below'));
  });

  it('are let go of by a hand as Home is pressed', async () => {
    const card = await mount();
    await browse(card, 3, 0);
    await turn(card, 'home');
    await settle(card, REST);
    expect(shown(card)).toEqual(HOME);
  });

  it('hold the months they show, and say of no day there that it is free before', async () => {
    const card = await mount();
    let answer = () => {};
    lab.gate = new Promise((resolve) => (answer = resolve));
    lab.asked = [];
    await browse(card, 18);
    const far = '2027-03-17';
    expect(cellOf(card, far).getAttribute('aria-label')).toBe('Wednesday, March 17, 2027');
    answer();
    lab.gate = null;
    await settle(card, REST);
    expect(cellOf(card, far).getAttribute('aria-label')).toContain('1 event');
    // Those passed on the way are asked for no more than two at once.
    expect(lab.asked).toContain('2027-03-01');
    chip(card)!.click();
    await settle(card, REST);
    lab.asked = [];
    await card.refreshEvents();
    expect(lab.asked).not.toContain('2027-03-01');
  });

  it('go on with the keyboard, which reaches the way back, the list and what is behind it', async () => {
    const card = await mount();
    cellOf(card, '2026-11-18').focus();
    for (let week = 0; week < 4; week += 1) await key(card, 'ArrowDown');
    expect(shown(card)).toEqual([
      'November 2026',
      '2026-11-18',
      '2026-11-09',
      '↑ Back to calendar Wed, Nov 18',
    ]);
    const tab = async (shift = false) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: shift,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      card.shadowRoot!.activeElement!.dispatchEvent(ev);
      await settle(card);
      return ev.defaultPrevented;
    };
    // The browser's own, to the way back, which comes next, and to the button that passes the list.
    expect(await tab()).toBe(false);
    chip(card)!.focus();
    expect(await tab()).toBe(false);
    const skip = $(card, '.month-skip');
    skip.focus();
    expect(await tab()).toBe(true);
    const day = () =>
      card.shadowRoot!.activeElement!.closest<HTMLElement>('[data-day]')?.dataset.day;
    expect(day()).toBe('2026-11-18');
    expect(await tab(true)).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(skip);

    // From the last thing in the month being read, on from behind the list.
    const last = (date: string) =>
      [...dayOf(card, date).querySelectorAll<HTMLElement>('button, [tabindex="0"]')].pop()!;
    last('2026-11-29').focus();
    expect(await tab()).toBe(false);
    expect(day()).toBe('2026-11-29');
    last('2026-11-30').focus();
    expect(await tab()).toBe(true);
    const end = $(card, '.month-days-end');
    expect(card.shadowRoot!.activeElement).toBe(end);
    // The browser's own from there, out of the card; and back over the list as the skip came.
    expect(await tab()).toBe(false);
    expect(await tab(true)).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(skip);
    skip.click();
    expect(card.shadowRoot!.activeElement).toBe(end);
    end.click();
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-18');
  });

  it('cannot be browsed on a card that turns no pages', async () => {
    const card = await mount({}, 900, { toolbar: { show: true, navigation: false } });
    expect($(card, '.month-browses')).toBeNull();
    const still = await mount();
    expect($(still, '.month-browses')).not.toBeNull();
  });
});

describe('a list that runs on under the weeks', () => {
  const ON = { day_list: { narrow_card_height: '760px' } };
  const fold = (card: CardUnderTest) => card.shadowRoot!.querySelector<HTMLElement>('.month-fold');
  /** What the button says, and how many weeks a screen reader finds from which. */
  const over = (card: CardUnderTest) => {
    const weeks = cells(card, '.month-week:not([aria-hidden])');
    return [
      fold(card)?.getAttribute('aria-label') ?? null,
      weeks.length,
      keyOf(weeks[0].querySelector('.month-day')!),
    ];
  };
  const toggle = async (card: CardUnderTest) => {
    fold(card)!.click();
    await settle(card, REST);
  };
  const sized = async (card: CardUnderTest, px: number, width = 390) => {
    lab.areaPx = px;
    for (const heard of lab.widths) heard(width);
    await settle(card);
  };

  /** What a list under a Full Month's weeks on a dashboard holds, from its first day to its last. */
  const ends = (card: CardUnderTest) => {
    const days = [...list(card).querySelectorAll<HTMLElement>('.month-days-day')];
    return [days[0].dataset.day, days[days.length - 1].dataset.day];
  };
  const sliding = (card: CardUnderTest, each: string) =>
    [...card.shadowRoot!.querySelectorAll<HTMLElement>(each)].filter(
      ({ style }) => style.transform !== '',
    );

  it('slides a dashboard’s Full Month with its list, both months in view, which then ends at its page again (1176)', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    expect(ends(card)).toEqual(['2026-10-26', '2026-12-06']);
    await turn(card, 'next', 60);
    expect(seen(card).slice(0, 2)).toEqual(['December 2026', '2026-12-01']);
    expect(sliding(card, '.month-track-weeks')).toHaveLength(1);
    // The day it leaves and the one it goes to, one under the other.
    const days = sliding(card, '.month-days-day').map(({ dataset }) => dataset.day);
    expect(days).toEqual(expect.arrayContaining(['2026-11-18', '2026-12-01']));
    const weeks = cells(card).map(keyOf);
    expect(weeks).toEqual(expect.arrayContaining(['2026-10-26', '2027-01-10']));
    await settle(card, 3 * REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    expect(ends(card)).toEqual(['2026-11-30', '2027-01-10']);
    expect(cells(card)).toHaveLength(42);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-12-01').offsetTop);
    expect(sliding(card, '.month-days-day, .month-track-weeks')).toEqual([]);
  });

  it('counts quick presses there, and keeps what a hand scrolled meanwhile', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    for (const to of ['next', 'next', 'next', 'previous'] as const) await turn(card, to, 90);
    await settle(card, 4 * REST);
    expect(seen(card).slice(0, 2)).toEqual(['January 2027', '2027-01-01']);
    expect(ends(card)).toEqual(['2026-12-28', '2027-02-07']);
    await turn(card, 'next', 90);
    const box = list(card);
    box.dispatchEvent(new WheelEvent('wheel', { deltaY: 30 }));
    box.scrollTop += 30;
    box.dispatchEvent(new Event('scroll'));
    await settle(card, 4 * REST);
    expect(ends(card)).toEqual(['2027-02-01', '2027-03-14']);
    expect(box.scrollTop).toBe(dayOf(card, '2027-02-01').offsetTop + 30);
  });

  it('slides days there that are drawn by month first, as one drawn before would be taken from under it', async () => {
    lab.areaPx = 240;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '300px' });
    // By the second, all it goes to was on the page and loaded before, so nothing else has it wait.
    for (const from of ['2026-11-18', '2026-12-01']) {
      // Well on its way, by when what comes was drawn.
      await turn(card, 'next', 200);
      const to = seen(card)[1];
      const days = sliding(card, '.month-days-day').map(({ dataset }) => dataset.day);
      expect(days).toEqual(expect.arrayContaining([from, to]));
      await settle(card, 4 * REST);
    }
  });

  it('makes the month it turned to the card’s page only once it stands, as that draws the card', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    await turn(card, 'next', 0);
    const pages: Array<string | null> = [];
    for (let at = 0; at < 60; at += 1) {
      await settle(card, 16);
      if (sliding(card, '.month-days-day').length > 0) pages.push(card._pages.pageShown);
    }
    expect(pages.length).toBeGreaterThan(15);
    expect(new Set(pages)).toEqual(new Set([null]));
    expect(card._pages.pageShown).toBe('2026-12-01');
  });

  /** Which way each of what slides goes until the returned function is called: `1` up, `-1` down. */
  const waysOf = () => {
    const ways: Array<[name: string, way: number]> = [];
    const spy = vi.spyOn(Element.prototype, 'animate');
    return () => {
      spy.mock.calls.forEach(([frames], at) => {
        const el = spy.mock.contexts[at] as HTMLElement;
        const places = (frames as Keyframe[]).map(({ transform }) =>
          parseFloat(String(transform).slice(11)),
        );
        const name = el.dataset.day ?? el.className;
        const isSheet = el.matches('.month-track-weeks, .month-days-day, .month-gone');
        if (isSheet) ways.push([name, Math.sign(places[0] - places[places.length - 1])]);
      });
      spy.mockRestore();
      return ways;
    };
  };
  const copies = (card: CardUnderTest) => card.shadowRoot!.querySelectorAll('.month-gone').length;

  it('brings a day from below on the way on, though the list was read past it', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    await turn(card, 'next', 4 * REST);
    scroll(card, '2027-01-10');
    await settle(card, 2 * REST);
    expect(seen(card).slice(1)).toEqual(['2027-01-10', '2026-11-30']);
    const done = waysOf();
    await turn(card, 'next', 90);
    const ways = done();
    expect(ways.map(([name]) => name)).toEqual(
      expect.arrayContaining(['month-track-weeks', 'month-gone', '2027-01-01']),
    );
    expect(new Set(ways.map(([, way]) => way))).toEqual(new Set([1]));
    await settle(card, 4 * REST);
    expect([seen(card)[1], copies(card), ends(card)[0]]).toEqual(['2027-01-01', 0, '2026-12-28']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2027-01-01').offsetTop);
    expect(list(card).querySelectorAll('[style*="transform"], [style*="visibility"]')).toHaveLength(
      0,
    );
  });

  it('goes on from there as another press comes', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    await turn(card, 'next', 4 * REST);
    scroll(card, '2027-01-10');
    await settle(card, 2 * REST);
    await turn(card, 'next', 90);
    expect(copies(card)).toBe(1);
    await turn(card, 'next', 90);
    await settle(card, 4 * REST);
    expect([seen(card)[1], copies(card)]).toEqual(['2027-02-01', 0]);
    expect(list(card).scrollTop).toBe(dayOf(card, '2027-02-01').offsetTop);
  });

  it('brings one from above on the way back, as where the weeks of a Day List were browsed away', async () => {
    const card = await mount();
    const track = $(card, '.month-track');
    for (let weeks = 0; weeks < 17; weeks += 1) {
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, 2 * REST);
    expect(seen(card).slice(0, 2)).toEqual(['March 2027', '']);
    const done = waysOf();
    await turn(card, 'previous', 90);
    const ways = done();
    expect(ways.map(([name]) => name)).toEqual(
      expect.arrayContaining(['month-track-weeks', 'month-gone', '2027-02-01']),
    );
    expect(new Set(ways.map(([, way]) => way))).toEqual(new Set([-1]));
    await settle(card, 4 * REST);
    expect([...seen(card).slice(0, 2), copies(card)]).toEqual(['February 2027', '2027-02-01', 0]);
  });

  it('turns it by its page where less motion is asked for', async () => {
    lab.areaPx = 900;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '900px' });
    const kept = window.matchMedia;
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('reduced-motion') ? { ...kept(query), matches: true } : kept(query),
    );
    await turn(card, 'next', 60);
    expect(sliding(card, '.month-days-day, .month-track-weeks')).toEqual([]);
    expect(ends(card)).toEqual(['2026-11-30', '2027-01-10']);
  });

  it('ends a short dashboard Full Month list at the page boundary and pages by month', async () => {
    lab.areaPx = 240;
    const card = await mount({ mode: 'full_month' }, 480, { card_height: '300px' });
    expect(list(card).closest('.month-under')).not.toBeNull();
    scroll(card, '2026-12-06');
    await settle(card, REST);
    expect(lab.asked).toEqual(['2026-10-26']);
    const days = list(card).querySelectorAll<HTMLElement>('.month-days-day');
    expect(days[days.length - 1]?.dataset.day).toBe('2026-12-06');
    expect(card._pages.pageShown).toBeNull();

    await turn(card, 'next');
    await settle(card, 2 * REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    // The month after it too, which the next turn goes through.
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30', '2026-12-28']);
    scroll(card, '2027-01-10');
    await settle(card, REST);
    expect([card._pages.pageShown, ends(card)[1]]).toEqual(['2026-12-01', '2027-01-10']);
  });

  it.each([{}, { day_list: { scroll: 'off', narrow_card_height: '760px' } }])(
    'takes a height the card was given on a dashboard, where one day is listed otherwise and the page scrolls: %j',
    async (month) => {
      lab.areaPx = 900;
      const card = await mount(month, 390);
      expect([list(card), $(card, '.month-track'), fold(card)]).toEqual([null, null, null]);
      expect(card.shadowRoot!.querySelectorAll('.month-day-list')).toHaveLength(1);
      expect(lab.asked).toHaveLength(1);
    },
  );

  it('takes a height the card was given, and on a phone none but full size’s', async () => {
    lab.areaPx = 900;
    const runs = async (rest: Record<string, unknown>, month = {}) => {
      const card = await mount(month, 390, rest);
      const isRun = list(card) !== null;
      card.remove();
      return isRun;
    };
    expect(await runs({})).toBe(false);
    expect(await runs({ card_height: '700px' })).toBe(true);
    expect(await runs({ card_height: '700px' }, { day_list: { scroll: 'off' } })).toBe(false);
    // Only a height: a maximum lets the card be as tall as its day.
    expect(await runs({ card_max_height: '700px' })).toBe(false);
    vi.stubGlobal('innerWidth', 390);
    expect(await runs({ card_height: '700px' })).toBe(false);
  });

  it('takes the one a new card has by itself on any dashboard, and none one is told to do without', async () => {
    lab.areaPx = 900;
    const runs = async (rest: Record<string, unknown>, layout?: string) => {
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      Object.assign(card, { layout });
      card.setConfig({ ...CONFIG, card_height: undefined, month: { mode: 'day_list' }, ...rest });
      card.hass = hass();
      document.body.appendChild(card);
      await settle(card);
      for (const heard of lab.widths) heard(390);
      await settle(card);
      const isRun = list(card) !== null;
      card.remove();
      return isRun;
    };
    const auto = { card_height: 'auto' };
    expect([await runs({}), await runs(auto)]).toEqual([true, false]);
    expect(await runs({ month: { mode: 'day_list', ...auto } })).toBe(false);
    expect(await runs({ grid_options: { rows: 'auto' } })).toBe(false);
    // A phone's page is to scroll, but in a panel the card fills there is none behind it.
    vi.stubGlobal('innerWidth', 390);
    expect([await runs({}), await runs(auto)]).toEqual([false, false]);
    expect([await runs({}, 'panel'), await runs(auto, 'panel')]).toEqual([true, false]);
    expect(await runs({ card_height: '900px' }, 'panel')).toBe(false);
  });

  it('takes the whole month along, as beside it, or the one week being read', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    // The card has a height for it, as it was given.
    expect(card._cardSize('month').height).toBe('760px');
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    expect(fold(card)!.getAttribute('aria-expanded')).toBe('true');
    await read(card, '2026-11-19', '2026-12-07');
    expect(seen(card)).toEqual(['December 2026', '2026-12-07', '2026-11-16']);

    const at = list(card).scrollTop;
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-12-07']);
    expect(fold(card)!.getAttribute('aria-expanded')).toBe('false');
    expect(list(card).scrollTop).toBe(at);
    expect($(card, '.month-browses')).toBeNull();
    await read(card, '2026-12-08', '2026-12-14');
    expect(over(card)[2]).toBe('2026-12-14');
    await read(card, '2026-12-13', '2026-11-30');
    await settle(card, REST);
    expect([seen(card)[0], over(card)[2]]).toEqual(['November 2026', '2026-11-30']);
    expect(words($(card, '.toolbar-range-text'))).toBe('Nov 30 – Dec 6');

    // The month named, from its 1st's week on, and the months beside it stay in the list.
    await toggle(card);
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    expect(list(card).querySelectorAll('[data-waits]')).toHaveLength(0);
  });

  it('opens with one week where the month would leave it less than three rows', async () => {
    lab.areaPx = 760;
    const card = await mount(ON, 390);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    // What a viewer asked for holds, through pages and Home, until the card starts over.
    await toggle(card);
    await turn(card, 'next');
    expect(over(card)).toEqual(['Show week', 6, '2026-11-30']);
    await turn(card, 'home');
    card._month.monthToStart();
    await settle(card);
    expect(over(card)[1]).toBe(6);
    // Where the whole month would leave no row, there is nothing to ask for.
    await sized(card, 690);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    await sized(card, 760);
    expect(over(card)[1]).toBe(6);
    card._month.monthToStart(true);
    card.requestUpdate();
    await settle(card);
    expect(over(card)[1]).toBe(1);
    // And where one week leaves none, the weeks stand alone, until there is room again.
    await sized(card, 190);
    expect([list(card), $(card, '.month-short') !== null]).toEqual([null, true]);
    await sized(card, 760);
    expect(over(card)[1]).toBe(1);
  });

  describe('a cold month opened from another layout', () => {
    /**
     * What stands over the list as a draw is committed, before the card measures it: the button and
     * how many weeks the month is set to show, which the weeks then follow.
     */
    const standing = (card: CardUnderTest) => [
      fold(card)?.getAttribute('aria-label') ?? null,
      Number(
        card
          .shadowRoot!.querySelector<HTMLElement>('.month-track')!
          .parentElement!.style.getPropertyValue('--calendar-card-month-shown'),
      ),
    ];
    type Opened = {
      first: ReturnType<typeof standing>;
      last: ReturnType<typeof over>;
      updates: number;
      /** Whether the layout before drew Now & Next. */
      nowNext: boolean;
    };
    type Opening = {
      /** Month's own options. */
      month?: Record<string, unknown>;
      /** The card's `layout`, as a dashboard sets it. */
      layout?: string;
      /** The layout Month is opened from. */
      from?: 'agenda' | 'year';
    };
    /**
     * Opens Month from Agenda or Year at a width that draws the small month with the list under it,
     * and reads what stands over the list in Month's first draw and once it settles, and how many
     * updates it took. The weeks here are 100 px each once drawn; before the first draw the card
     * reckons 48 from Month's 16 px fonts, and both say a 300 px area folds while 900 px stays whole.
     */
    const opening = async (
      areaPx: number | (() => number),
      root: Record<string, unknown>,
      { month = {}, layout, from = 'agenda' }: Opening = {},
    ): Promise<Opened> => {
      localStorage.clear();
      setYearImporter((async () => ({
        STAMP: 'YEAR_STAMP',
        install: () => YearFile,
      })) as unknown as Parameters<typeof setYearImporter>[0]);
      const room = typeof areaPx === 'number' ? () => areaPx : areaPx;
      Object.defineProperty(lab, 'areaPx', { configurable: true, get: room, set: () => {} });
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest & {
        readonly effectiveView: string;
        readonly _switcher: { chooseLayout(view: string): void };
        updated(changed: Map<string, unknown>): void;
      };
      try {
        card.setConfig({
          ...CONFIG,
          ...root,
          view: from,
          views: [from, 'month'],
          toolbar: { show: true, view_switcher: true },
          month: { mode: 'day_list', ...ON, ...month },
        });
        card.hass = hass();
        if (layout) (card as unknown as { layout: string }).layout = layout;
        document.body.appendChild(card);
        await settle(card);
        for (const heard of lab.widths) heard(390);
        await settle(card);
        expect(card.effectiveView).toBe(from === 'year' ? 'year' : 'list');
        const nowNext = card.shadowRoot!.querySelector('.now-next') !== null;
        const drawn: ReturnType<typeof standing>[] = [];
        const updated = card.updated.bind(card);
        card.updated = (changed) => {
          drawn.push(standing(card));
          updated(changed);
        };
        card._switcher.chooseLayout('month');
        await settle(card);
        expect(card.effectiveView).toBe('month');
        return { first: drawn[0], last: over(card), updates: drawn.length, nowNext };
      } finally {
        card.remove();
        Object.defineProperty(lab, 'areaPx', {
          configurable: true,
          enumerable: true,
          writable: true,
          value: 660,
        });
      }
    };
    const WHOLE = ['Show week', 6, '2026-10-26'];
    const FOLDED = [null, 1, '2026-11-16'];
    const [DRAWN_WHOLE, DRAWN_FOLDED] = [WHOLE, FOLDED].map((stands) => stands.slice(0, 2));
    const FIXED = { card_height: '760px' };

    const YEAR = { from: 'year' } as const;

    it('draws a low card opened from Year folded from its first draw, in no more updates than a tall one', async () => {
      const tall = await opening(900, FIXED, YEAR);
      expect([tall.first, tall.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      const low = await opening(300, FIXED, YEAR);
      expect([low.first, low.last]).toEqual([DRAWN_FOLDED, FOLDED]);
      expect(low.updates).toBe(tall.updates);
    });

    it('draws it whole first where its fonts give no height before the draw', async () => {
      const tall = await opening(900, FIXED, YEAR);
      // The control: a font size in other units than pixels tells nothing before the draw, so the same
      // low card draws whole first and folds in an update more, as every cold month did before.
      const unknown = await opening(300, FIXED, { ...YEAR, month: { day_font_size: '1em' } });
      expect([unknown.first, unknown.last]).toEqual([DRAWN_WHOLE, FOLDED]);
      expect(unknown.updates).toBe(tall.updates + 1);
    });

    it("judges nothing from Agenda, even at the month's card height", async () => {
      const tall = await opening(900, FIXED);
      // The same low card as from Year, but only Year's events area is known to be the month's.
      const low = await opening(300, FIXED);
      expect([low.first, low.last]).toEqual([DRAWN_WHOLE, FOLDED]);
      expect(low.updates).toBe(tall.updates + 1);
    });

    /** An events area of 300 px until Month is drawn, and of 900 px from then on. */
    const roomier = () =>
      document.querySelector('calendar-card-pro-dev')?.shadowRoot?.querySelector('.month-container')
        ? 900
        : 300;

    it("judges nothing from a lower layout before it, whose room is not the month's", async () => {
      const tall = await opening(900, FIXED);
      // Agenda's card is lower than the month's, and its 300 px would fold a month that has 900.
      const opened = await opening(roomier, { card_height: '300px' });
      expect([opened.first, opened.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      expect(opened.updates).toBe(tall.updates);
    });

    it("judges nothing from a compact Agenda, though Agenda's own height is the month's", async () => {
      const tall = await opening(900, FIXED);
      const opened = await opening(roomier, { ...FIXED, compact_card_height: '300px' });
      expect([opened.first, opened.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      expect(opened.updates).toBe(tall.updates);
    });

    it('judges nothing from an Agenda of the same height that draws Now & Next over its events', async () => {
      const tall = await opening(900, FIXED);
      // The card is the month's height, but Now & Next takes Agenda's events area down to 300 px.
      const opened = await opening(roomier, { ...FIXED, now_next: true });
      expect(opened.nowNext).toBe(true);
      expect([opened.first, opened.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      expect(opened.updates).toBe(tall.updates);
    });

    it("judges nothing from a Year of the month's card height that caps its events", async () => {
      const tall = await opening(900, FIXED, YEAR);
      // Year's events stop at 300 px under its max_height, which Month doesn't apply.
      const opened = await opening(roomier, { ...FIXED, max_height: '300px' }, YEAR);
      expect([opened.first, opened.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      expect(opened.updates).toBe(tall.updates);
    });

    it('judges nothing in a panel from a layout of another height', async () => {
      const tall = await opening(900, FIXED, { layout: 'panel' });
      const opened = await opening(roomier, { card_height: '300px' }, { layout: 'panel' });
      expect([opened.first, opened.last]).toEqual([DRAWN_WHOLE, WHOLE]);
      expect(opened.updates).toBe(tall.updates);
    });
  });

  it('never folds under a date the keyboard is on, but for a press', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    const cell = cellOf(card, '2026-11-04');
    cell.focus();
    const matches = cell.matches.bind(cell);
    vi.spyOn(cell, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    );
    await sized(card, 740);
    expect(over(card)[1]).toBe(6);
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-11-18']);
  });

  it('folds under one where the month leaves the list no row, and takes it along', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    const focused = () => card.shadowRoot!.activeElement!;
    const onKeyboard = (day: string) => {
      const cell = cellOf(card, day);
      cell.focus();
      const matches = cell.matches.bind(cell);
      vi.spyOn(cell, 'matches').mockImplementation(
        (selector) => selector === ':focus-visible' || matches(selector),
      );
    };
    // In the week that stays it stays, else its weekday there takes focus.
    onKeyboard('2026-11-20');
    await sized(card, 360);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    expect(keyOf(focused())).toBe('2026-11-20');
    await sized(card, 900);
    expect(over(card)[1]).toBe(6);
    onKeyboard('2026-11-01');
    await sized(card, 360);
    expect(over(card)).toEqual([null, 1, '2026-11-16']);
    expect(keyOf(focused())).toBe('2026-11-22');
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-11-22']);
    // The button goes with it, and hands its focus to the day being read.
    await sized(card, 900);
    await toggle(card);
    fold(card)!.focus();
    await sized(card, 360);
    expect([fold(card), keyOf(focused())]).toEqual([null, '2026-11-18']);
    await sized(card, 900);
    fold(card)!.focus();
    await sized(card, 190);
    expect($(card, '.month-short')).not.toBeNull();
    expect(focused().matches('.month-day.month-selected')).toBe(true);
  });

  it.each(['next', 'previous'] as const)(
    'has the button over the days hide what passes under it on the way %s',
    async (way) => {
      lab.areaPx = 900;
      const card = await mount(ON, 390);
      // The day the button goes by, asked for on its own: happy-dom reads no such path in a :has().
      const day = /\.month-under:has\(> \.month-side ([^{}]+)\) > \.month-foot \{/.exec(
        cardStyles.cssText,
      )![1];
      const hides = () => card.shadowRoot!.querySelector(day) !== null;
      // At rest at a day's start nothing lies under it, and a see-through card shows no strip.
      expect(hides()).toBe(false);
      await turn(card, way, 90);
      expect(hides()).toBe(true);
      await settle(card, 3 * REST);
      expect(hides()).toBe(false);
    },
  );

  it('has the way back in the line of the day’s name, beside the button, which leads back too', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    // Under the weeks, so none of them gives way to it.
    lab.backPx = -4;
    lab.marksPx = 90;
    const track = $(card, '.month-track');
    for (let week = 0; week < 6; week += 1) {
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, REST);
    expect(over(card)).toEqual(['Show week', 6, '2026-12-07']);
    expect([...$(card, '.month-foot').children].map(words)).toEqual([
      '↑ Back to calendar Wed, Nov 18',
      'Show monthShow week',
    ]);
    // The name behind it is nothing to go to: Tab leads to the day's first row, and back over the way
    // to the weeks that stands by the name.
    const covered = () => $(card, '.month-days-covered');
    const tab = async (shiftKey: boolean) => {
      const ev = { key: 'Tab', shiftKey, bubbles: true, composed: true, cancelable: true };
      card.shadowRoot!.activeElement!.dispatchEvent(new KeyboardEvent('keydown', ev));
      await settle(card);
      return card.shadowRoot!.activeElement!;
    };
    const day = dayOf(card, '2026-11-18');
    expect(covered()).toBe(day);
    const skip = $(card, '.month-skip');
    skip.focus();
    expect(await tab(false)).toBe(day.querySelector('.event-button'));
    expect(await tab(true)).toBe(day.querySelector('.month-days-back'));
    expect(await tab(true)).toBe(skip);

    // Weeks that far away are not drawn once it folds, so the last one slides in alone.
    const slides: string[] = [];
    HTMLElement.prototype.animate = function (this: HTMLElement, frames: unknown) {
      if (this.matches('.month-track-weeks')) slides.push(JSON.stringify(frames));
      return { cancel: () => undefined } as Animation;
    };
    await toggle(card);
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    expect(slides).toEqual([expect.stringContaining('translateY(-100px)')]);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-16']);
    expect($(card, '.month-return')).toBeNull();
    expect(covered()).toBeNull();
  });

  it.each([-6, -3, -1, 1, 2, 3, 5, 6, 9])(
    'folds from %i weeks on with weeks all over the box',
    async (away) => {
      lab.areaPx = 900;
      const card = await mount(ON, 390);
      const track = $(card, '.month-track');
      for (let week = 0; week < Math.abs(away); week += 1) {
        track.scrollTop += 100 * Math.sign(away);
        track.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
      }
      await settle(card, REST);
      const was = track.scrollTop;
      let slid = 0;
      HTMLElement.prototype.animate = function (this: HTMLElement, frames: unknown) {
        const [first] = frames as Array<{ transform?: string; height?: string }>;
        if (first.height) lab.growsPx = parseFloat(first.height);
        else if (this.matches('.month-track-weeks')) slid = parseFloat(first.transform!.slice(11));
        return { cancel: () => undefined } as Animation;
      };
      await toggle(card);
      Reflect.deleteProperty(HTMLElement.prototype, 'animate');
      expect(lab.growsPx).toBe(600);
      const weeks = $(card, '.month-track-weeks');
      const top = track.scrollTop - weeks.offsetTop - slid;
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top + 600).toBeLessThanOrEqual(100 * weeks.childElementCount + 1);
      // Where they are drawn, they go on from where they stood.
      const by = track.scrollTop - was;
      if (away >= -3 && away <= 5) expect(slid).toBe(by < -200 ? -100 : by);
    },
  );

  it('hands focus from the day’s name to the way back that goes over it', async () => {
    lab.areaPx = 900;
    // A calendar that takes events makes the name a button.
    lab.given = hass();
    lab.given.states['calendar.anna'].attributes.supported_features = 7;
    const card = await mount(ON, 390);
    dayOf(card, '2026-11-18').querySelector<HTMLElement>('.day-add-button')!.focus();
    const track = $(card, '.month-track');
    for (let week = 0; week < 2; week += 1) {
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    await settle(card, REST);
    expect(card.shadowRoot!.activeElement).toBe($(card, '.month-return'));
  });

  it('goes on with the keyboard from one week to the next, past the button to the list', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    await toggle(card);
    cellOf(card, '2026-11-18').focus();
    await key(card, 'ArrowDown');
    expect(over(card)[2]).toBe('2026-11-23');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-25');
    await key(card, 'Escape');
    await settle(card, REST);
    expect(over(card)[2]).toBe('2026-11-16');
    await key(card, 'PageDown');
    await settle(card, REST);
    expect(over(card)[2]).toBe('2026-11-30');
    const tab = async (shiftKey = false) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      card.shadowRoot!.activeElement!.dispatchEvent(ev);
      await settle(card);
      return ev.defaultPrevented;
    };
    // The browser's own, to the button, which comes next, and to the one that passes the list.
    expect(await tab()).toBe(false);
    fold(card)!.focus();
    expect(await tab()).toBe(false);
    $(card, '.month-skip').focus();
    expect(await tab()).toBe(true);
    const focused = () => card.shadowRoot!.activeElement!;
    expect(focused().closest<HTMLElement>('[data-day]')?.dataset.day).toBe('2026-12-01');
    expect(await tab(true)).toBe(true);
    expect(focused()).toBe($(card, '.month-skip'));
  });

  it('shows the week read out of those of its page on a card that turns none', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390, { toolbar: { show: true, navigation: false } });
    await read(card, '2026-11-19', '2026-11-25');
    expect(over(card)).toEqual(['Show week', 6, '2026-10-26']);
    await toggle(card);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-23']);
    await read(card, '2026-11-26', '2026-12-06');
    expect(over(card)[2]).toBe('2026-11-30');
    expect(cells(card)).toHaveLength(42);
    cellOf(card, '2026-12-02').focus();
    await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-02');
    await key(card, 'ArrowUp');
    expect(over(card)[2]).toBe('2026-11-23');
  });

  it('stands beside all six weeks once the card is wide, and folds again under them', async () => {
    lab.areaPx = 900;
    // One week over the list says nothing of the room six of them need beside it.
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return heightOf(this);
      },
    });
    const card = await mount(ON, 390);
    await toggle(card);
    await read(card, '2026-11-19', '2026-12-03');
    await settle(card, REST);
    await sized(card, 660, 900);
    expect([$(card, '.month-under'), over(card)[1], seen(card)[1]]).toEqual([
      null,
      6,
      '2026-12-03',
    ]);
    await sized(card, 900);
    expect(over(card)).toEqual(['Show month', 1, '2026-11-30']);
    expect(seen(card)[1]).toBe('2026-12-03');
  });
});

describe('a list under the weeks of a card that is wide itself', () => {
  /** What the list is: beside the weeks or under them and running on, or one day under them. */
  const form = (card: CardUnderTest) => {
    const root = card.shadowRoot!;
    if (root.querySelector('.month-container:not(.month-narrow)')) return 'wide';
    if (!root.querySelector('.month-days')) return 'one day';
    return root.querySelector('.month-under') ? 'under' : 'beside';
  };
  const listsOpen = (card: CardUnderTest) =>
    $(card, '[aria-controls="todo-sidebar"]').getAttribute('aria-expanded');
  const toggleLists = async (card: CardUnderTest) => {
    $(card, '[aria-controls="todo-sidebar"]').click();
    await settle(card, REST);
  };
  const selected = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector('.month-selected') &&
    keyOf(card.shadowRoot!.querySelector('.month-selected')!);
  const sized = async (card: CardUnderTest, width: number, px = lab.areaPx) => {
    lab.areaPx = px;
    for (const heard of lab.widths) heard(width);
    await settle(card, REST);
  };
  /** A card with to-do lists, closed at first. */
  const withLists = async (month: Record<string, unknown>, width = 820) => {
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const own = hass();
    const states = { ...own.states, ...fake.hass.states };
    lab.given = { ...fake.hass, callApi: own.callApi, states } as never;
    const card = await mount(month, width, {
      profiles: [{ ...CONFIG.profiles[0], todo_lists: [CHORES] }],
      todos: { sidebar: 'closed' },
    });
    fake.push(CHORES, [pushed('1', 'Buy milk')]);
    await settle(card, REST);
    expect(listsOpen(card)).toBe('false');
    return card;
  };

  it('keeps to one day under them on a phone on its side, whose page a finger scrolls', async () => {
    lab.areaPx = 900;
    const card = await withLists({ mode: 'day_list' });
    await toggleLists(card);
    expect(form(card)).toBe('under');
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('outerWidth', 844);
    vi.stubGlobal('outerHeight', 390);
    vi.stubGlobal('screen', { width: 844, height: 390 });
    window.dispatchEvent(new Event('resize'));
    await settle(card);
    expect(form(card)).toBe('one day');
    expect(card.shadowRoot!.querySelectorAll('.month-day-list')).toHaveLength(1);
    expect($(card, '.month-day-list-rows.scrolls')).toBeNull();
    // And with them closed, where it stands beside the month elsewhere.
    await toggleLists(card);
    expect(form(card)).toBe('one day');
  });

  it('goes on under them while the to-do lists are open, and keeps the day read as they close', async () => {
    lab.areaPx = 900;
    const card = await withLists({ mode: 'day_list' });
    expect(form(card)).toBe('beside');
    const height = card._cardSize('month');
    await read(card, '2026-11-19', '2026-11-23');
    await toggleLists(card);
    expect([listsOpen(card), form(card), selected(card)]).toEqual(['true', 'under', '2026-11-23']);
    expect(card._cardSize('month')).toEqual(height);
    await read(card, '2026-11-24', '2026-11-26');
    await settle(card, REST);
    await toggleLists(card);
    expect([listsOpen(card), form(card), selected(card)]).toEqual([
      'false',
      'beside',
      '2026-11-26',
    ]);
  });

  it.each(['full_month', 'weeks'])('does so in place of %s', async (mode) => {
    lab.areaPx = 900;
    const card = await withLists({ mode });
    expect(form(card)).toBe('wide');
    await toggleLists(card);
    expect(form(card)).toBe('under');
    await read(card, '2026-11-19', '2026-12-03');
    await settle(card, REST);
    await toggleLists(card);
    expect(form(card)).toBe('wide');
    expect(words($(card, '.toolbar-month-text'))).toBe(
      mode === 'weeks' ? 'November 2026' : 'December 2026',
    );
  });

  /** The weeks a wide month shows, by their first days. */
  const wideWeeks = (card: CardUnderTest) =>
    cells(card, '.month-week:not([aria-hidden])').map((week) =>
      keyOf(week.querySelector('.month-day')!),
    );
  /** A page of weeks holds that day, whose own week it may start with. */
  const holds = (card: CardUnderTest, day: string) =>
    cells(card, '.month-week:not([aria-hidden]) .month-day').map(keyOf).includes(day);
  /** The lists closed again at once, with whatever is on its way. */
  const closeAtOnce = async (card: CardUnderTest, after: number) => {
    await settle(card, after);
    $(card, '[aria-controls="todo-sidebar"]').click();
    await settle(card);
  };

  it.each([1, 2, 4])(
    'comes back to the week of the day read, at rest or not, with %i weeks',
    async (count) => {
      lab.areaPx = 900;
      for (const after of [0, 30, REST]) {
        const card = await withLists({ mode: 'weeks', weeks: count });
        await toggleLists(card);
        await read(card, '2026-11-19', '2026-11-25');
        await closeAtOnce(card, after);
        expect([after, form(card), holds(card, '2026-11-25')]).toEqual([after, 'wide', true]);
        await settle(card, REST);
        expect(holds(card, '2026-11-25')).toBe(true);
        document.body.replaceChildren();
        localStorage.clear();
      }
    },
  );

  it.each([1, 2])(
    'and where the events of that day are still on their way, with %i weeks',
    async (count) => {
      lab.areaPx = 900;
      const card = await withLists({ mode: 'weeks', weeks: count });
      let answer = () => {};
      lab.gate = new Promise((resolve) => (answer = resolve));
      await toggleLists(card);
      // Further on than the weeks loaded ahead before the lists were opened.
      await read(card, '2026-11-19', '2027-01-27');
      await closeAtOnce(card, 975);
      const drawn: unknown[] = [[form(card), wideWeeks(card)[0]]];
      answer();
      await settle(card, REST);
      drawn.push([form(card), wideWeeks(card)[0]]);
      expect(drawn).toEqual([
        ['wide', '2027-01-25'],
        ['wide', '2027-01-25'],
      ]);
      expect(words($(card, '.toolbar-month-text'))).toBe('January 2027');
    },
  );

  it('comes back to the whole month of the day read in Full Month', async () => {
    lab.areaPx = 900;
    const card = await withLists({ mode: 'full_month' });
    await toggleLists(card);
    await read(card, '2026-11-19', '2026-12-16');
    await closeAtOnce(card, 30);
    await settle(card, REST);
    expect(words($(card, '.toolbar-month-text'))).toBe('December 2026');
    expect(keyOf(cells(card)[0] ?? $(card, '.month-day'))).toBe('2026-11-30');
  });

  const CAP = 'min(760px, 100svh - var(--calendar-card-screen-chrome, 72px))';

  it.each([
    ['Full Month', { mode: 'full_month' }, ['760px', 'none', '760px']],
    [
      'one with a cap',
      { mode: 'full_month', card_max_height: '700px' },
      ['760px', '700px', 'min(760px, 700px)'],
    ],
    ['one with a height', { mode: 'full_month', card_height: '640px' }, ['640px', 'none', '640px']],
    ['Weeks', { mode: 'weeks' }, [CAP, null, CAP]],
    ['the Day List', { mode: 'day_list' }, [CAP, null, CAP]],
  ])(
    'leaves %s as tall as with the lists closed, whatever the screen',
    async (_name, month, px) => {
      lab.areaPx = 900;
      const card = await withLists(month);
      const closed = card._cardSize('month');
      await toggleLists(card);
      expect(form(card)).toBe('under');
      const open = card._cardSize('month').height;
      expect([closed.height, closed['max-height'] ?? null, open]).toEqual(px);
    },
  );

  it('keeps a month narrow by a line of its own, with no Full Month to come back to, to the screen', async () => {
    lab.areaPx = 900;
    const own = await mount({ mode: 'full_month', min_day_width: 120 }, 800);
    expect([form(own), own._cardSize('month').height]).toEqual(['under', CAP]);
  });

  it('comes back to Full Month between the two widths of a line of its own', async () => {
    lab.areaPx = 900;
    // A line of its own between holding the wide month and turning wide again, which closing the lists
    // is not: 804 and 832 pixels.
    const edge = await withLists({ mode: 'full_month', min_day_width: 110 });
    const seen: unknown[] = [];
    for (let press = 0; press < 4; press += 1) {
      seen.push([form(edge), edge._cardSize('month').height]);
      await toggleLists(edge);
    }
    expect(seen).toEqual([
      ['wide', '760px'],
      ['under', '760px'],
      ['wide', '760px'],
      ['under', '760px'],
    ]);
    // Narrow without them, it is narrow until it has the width again.
    const forms: string[] = [];
    for (const width of [803, 831, 832]) {
      await sized(edge, width);
      forms.push(`${width} ${form(edge)}`);
    }
    expect(forms).toEqual(['803 under', '831 under', '832 wide']);
  });

  it('goes on saying that weeks scrolled to are on their way as the lists open', async () => {
    lab.areaPx = 900;
    // A week 100 px tall, and what is seen of the next.
    lab.trackPx = 132;
    const card = await withLists({ mode: 'weeks', weeks: 1 });
    let answer = () => {};
    lab.gate = new Promise((resolve) => (answer = resolve));
    for (let week = 0; week < 6; week += 1) {
      const track = $(card, '.month-track');
      track.scrollTop += 100;
      track.dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    }
    lab.trackPx = 600;
    $(card, '[aria-controls="todo-sidebar"]').click();
    await settle(card, REST);
    expect(form(card)).toBe('under');
    expect(card._pages.pageRequested).toBe('2026-12-28');
    expect(card.isLoading).toBe(true);
    answer();
    await settle(card, REST);
    expect([card._pages.pageShown, card.isLoading]).toEqual(['2026-12-28', false]);
  });

  it.each([
    { mode: 'day_list', scroll: 'off' },
    { mode: 'full_month', scroll: 'off' },
    { mode: 'weeks', scroll: 'off' },
    { mode: 'day_list', day_list: { scroll: 'off' } },
  ])('shows one day where the dates are not to scroll: %j', async (month) => {
    lab.areaPx = 900;
    const card = await withLists(month);
    const height = card._cardSize('month');
    await toggleLists(card);
    expect(form(card)).toBe('one day');
    // A long one scrolls there as beside the weeks, and ends in no "+N more".
    expect(card.shadowRoot!.querySelector('.month-day-list-rows.scrolls')).not.toBeNull();
    expect(card._cardSize('month').height).toBe(height.height);
  });

  it('cuts one day off with "+N more" where the weeks leave it no room, or the card is narrow', async () => {
    const scrolls = (card: CardUnderTest) =>
      card.shadowRoot!.querySelector('.month-day-list-rows.scrolls') !== null;
    lab.areaPx = 900;
    const card = await withLists({ mode: 'day_list', scroll: 'off' });
    await toggleLists(card);
    const forms: string[] = [];
    for (const [width, px] of [
      [820, 900],
      [820, 600],
      [820, 900],
      [500, 900],
    ]) {
      await sized(card, width, px);
      forms.push(`${width}/${px} ${scrolls(card)}`);
    }
    expect(forms).toEqual(['820/900 true', '820/600 false', '820/900 true', '500/900 false']);
  });

  it('shows one day on a card too low for the list beside the weeks, the to-do lists open or not', async () => {
    lab.areaPx = 300;
    const card = await withLists({ mode: 'day_list' });
    expect(form(card)).toBe('one day');
    await toggleLists(card);
    expect(form(card)).toBe('one day');
    document.body.replaceChildren();
    localStorage.clear();
    // By the lines of that list: a little more to begin than to stay.
    lab.areaPx = 330;
    const taller = await withLists({ mode: 'day_list' });
    await toggleLists(taller);
    const forms: string[] = [];
    for (const px of [330, 310, 300]) {
      await sized(taller, 820, px);
      forms.push(`${px} ${form(taller)}`);
    }
    expect(forms).toEqual(['330 under', '310 under', '300 one day']);
  });

  it.each([
    { mode: 'weeks' },
    { mode: 'weeks', scroll: 'off' },
    { mode: 'day_list' },
    { mode: 'full_month', scroll: 'off' },
  ])('scrolls nothing in a narrow card without lists: %j', async (month) => {
    lab.areaPx = 900;
    const card = await mount(month, 500);
    expect(form(card)).toBe('one day');
    const scrollers = '.month-browses, .month-day-list-rows.scrolls, [data-scrolls]';
    expect(card.shadowRoot!.querySelector(scrollers)).toBeNull();
    expect(card._cardSize('month').height).toBe('760px');
  });

  it.each(['day_list', 'weeks'])(
    'stays as it scrolls at a height it holds as the lists open and close: %s',
    async (mode) => {
      lab.areaPx = 420;
      const card = await withLists({ mode, ...(mode === 'weeks' && { weeks: 1 }) });
      const scrolls = () => [
        form(card),
        card.shadowRoot!.querySelector('[data-scrolls]') !== null || form(card) !== 'wide',
      ];
      const closed = scrolls();
      // Less than such a list needs to begin with, and more than it needs to stay.
      await sized(card, 820, 312);
      expect(scrolls()).toEqual(closed);
      await toggleLists(card);
      expect(form(card)).toBe('under');
      await toggleLists(card);
      await settle(card, REST);
      expect(scrolls()).toEqual(closed);
    },
  );

  it('goes by the one wide line, read off the card, and keeps the day read across it', async () => {
    lab.areaPx = 900;
    // Narrow by its own line, so the list is under the weeks whatever the card's width.
    const card = await mount({ mode: 'full_month', min_day_width: 120 }, 800);
    expect(form(card)).toBe('under');
    await read(card, '2026-11-19', '2026-11-24');
    const forms: string[] = [];
    for (const width of [594, 593, 621, 622]) {
      await sized(card, width);
      forms.push(`${width} ${form(card)} ${selected(card)}`);
    }
    expect(forms).toEqual([
      '594 under 2026-11-24',
      '593 one day 2026-11-24',
      '621 one day 2026-11-24',
      '622 under 2026-11-24',
    ]);
  });
});

describe('today’s overdue entry in the heading of a list under the weeks', () => {
  /** The list on today, one to-do two days late, in a line of that many pixels. */
  const late = async (line: number) => {
    // The longest day of the language is 100 px wide, on any day; today's own is not asked.
    const measureText = (text: string) => ({ width: text === 'Wed, Sep 27' ? 100 : 60 });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      measureText,
      clearRect: () => {},
      fillRect: () => {},
      getImageData: () => ({ data: [0, 0, 0, 255] }),
    } as never);
    window.getComputedStyle = (element) => {
      const { style } = element as HTMLElement;
      const of = (values: Record<string, string>) =>
        ({ ...values, getPropertyValue: (name: string) => values[name] ?? '' }) as never;
      if (element.matches('.month-day-list')) {
        return of({ width: `${line}px`, '--calendar-card-month-fold-room': '110px' });
      }
      if (element.matches('.month-day-list-date')) return of({ fontSize: '16px' });
      if (element.matches('.todo-dl-after')) return of({ width: '35px', '--todo-dl-gap': '8px' });
      return style;
    };
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const own = hass();
    const states = { ...own.states, ...fake.hass.states };
    lab.given = { ...fake.hass, callApi: own.callApi, states } as never;
    lab.areaPx = 900;
    const card = await mount({ day_list: { narrow_card_height: '760px' } }, 390, {
      profiles: [{ ...CONFIG.profiles[0], todo_lists: [CHORES] }],
    });
    fake.push(CHORES, [pushed('1', 'Buy milk', { due: '2026-11-16' })]);
    await settle(card, REST);
    return { card, entry: $(card, '[data-day="2026-11-18"] .todo-dl-after') };
  };

  // 100 for the name, 43 for the entry and its gap, 110 for the button and its.
  it.each([
    [253, 'beside the name where the language’s longest day would leave it room', false],
    [252, 'under the name where it would not', true],
  ])('stands, in %i pixels, %s', async (line, _name, under) => {
    const { entry } = await late(line);
    expect(entry.hasAttribute('data-under')).toBe(under);
    // What the name leaves it.
    expect(entry.parentElement!.style.getPropertyValue('--todo-dl-room')).toBe('43px');
  });

  it('goes behind the way back with the name, and hands it the focus', async () => {
    const { card, entry } = await late(300);
    entry.querySelector('button')!.focus();
    $(card, '.month-track').scrollTop += 200;
    $(card, '.month-track').dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect(card.shadowRoot!.activeElement).toBe($(card, '.month-return'));
  });
});
