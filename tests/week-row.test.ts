/**
 * The week over a single day (backlog item 1040): where it stands, what its dates say and do, what a
 * finger over it turns, and when it gives way; and the month's name in the way back out of Month.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { declarations } from './helpers/css-declarations';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { cardStyles } from '../src/rendering/styles';
import * as Localize from '../src/translations/localize';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

answerNullForFocusElsewhere();
beforeEach(startDays);
afterEach(stopDays);

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/** Grid's own one day, whose days can be turned. */
const DAY = { view: 'grid', days_to_show: 1 };

const dates = (card: Card) => [...card.root.querySelectorAll<HTMLElement>('.week-row > .week-day')];
const row = (card: Card) => card.root.querySelector<HTMLElement>('.week-row');
const keys = (card: Card) => dates(card).map((each) => each.dataset.day);
const open = (card: Card) =>
  dates(card)
    .filter((each) => each.getAttribute('aria-pressed') === 'true')
    .map((each) => each.dataset.day);
const on = (card: Card, day: string) => dates(card).find((each) => each.dataset.day === day)!;
const marks = (card: Card) =>
  dates(card).map((each) => each.querySelectorAll('.month-narrow-mark').length);
/** The days Grid draws, as their own columns say them. */
const shown = (card: Card) =>
  [...card.root.querySelectorAll('.grid-day-header')].map((head) =>
    new Date(
      (head as Element & { calendarCardDaySlot: { timestamp: number } }).calendarCardDaySlot
        .timestamp,
    ).getDate(),
  );
const turn = (card: Card) => card.click('.date-navigation-segment[aria-label="Next"]');

const WEEK = [16, 17, 18, 19, 20, 21, 22].map((day) => `2026-03-${day}`);

describe('the week over an opened day', () => {
  it.each(['list', 'column', 'grid', 'month'])(
    'stands over the days, out of what scrolls, from %s',
    async (view) => {
      const card = await cardWithDays({ view });
      expect(row(card)).toBeNull();
      await card.pressDate(19);
      expect(row(card)!.nextElementSibling!.classList.contains('content-container')).toBe(true);
      expect(keys(card)).toEqual(WEEK);
      expect(open(card)).toEqual(['2026-03-19']);
      await card.click('.day-way-back');
      expect(row(card)).toBeNull();
    },
  );

  it('says of each date what it holds, and marks today and the open one', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(19);
    expect(row(card)!.getAttribute('role')).toBe('group');
    expect(on(card, '2026-03-21').getAttribute('aria-label')).toBe(
      'Saturday, March 21, 2026, 2 events',
    );
    expect(dates(card).map((each) => each.getAttribute('aria-current'))).toEqual([
      'date',
      ...Array(6).fill(null),
    ]);
    expect(marks(card)).toEqual([3, 1, 1, 1, 1, 2, 1]);
  });

  it('shows a date pressed in the open one’s place, and leaves the row where it is', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(19);
    const [loads, before] = [card.loads(), dates(card)];
    await card.clickOn(on(card, '2026-03-21'));
    expect([card.day(), card.heading(), open(card)]).toEqual([
      '2026-03-21',
      'March 2026',
      ['2026-03-21'],
    ]);
    expect(dates(card)).toEqual(before);
    expect(card.loads()).toBe(loads);
  });

  it('is the week of the day turned to', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(22);
    const departing = on(card, '2026-03-22');
    await turn(card);
    expect(keys(card)[0]).toBe('2026-03-23');
    expect(open(card)).toEqual(['2026-03-23']);
    expect(departing.isConnected).toBe(false);
    expect(on(card, '2026-03-29')).not.toBe(departing);
  });

  it('starts with the card’s first weekday', async () => {
    const card = await cardWithDays({ view: 'month', first_day_of_week: 'sunday' });
    await card.pressDate(19);
    expect(keys(card)[0]).toBe('2026-03-15');
  });

  it('carries the Month weekday ink and gutter, without duplicating names on the buttons', async () => {
    const card = await cardWithDays({
      view: 'month',
      month: { mode: 'day_list' },
      day_tap_action: { action: 'open-day' },
      first_day_of_week: 'sunday',
      show_week_numbers: 'iso',
    });
    const ink = (band: Element) =>
      [...band.querySelectorAll('.month-weekday')].map((cell) => cell.textContent.trim());
    const monthBand = card.root.querySelector('.month-weekdays')!;
    const before = ink(monthBand);
    expect(before).toHaveLength(7);
    expect(monthBand.querySelector('.month-weekday-gutter')).not.toBeNull();
    const cell = card.root.querySelector<HTMLElement>(
      '.month-day[aria-label^="Thursday, March 19"]',
    )!;
    await card.clickOn(cell);
    expect(card.day()).toBeNull();
    await card.click('.month-day-list-header[aria-label*="Thursday, March 19"]');
    expect(card.day()).toBe('2026-03-19');
    const dayBand = card.root.querySelector<HTMLElement>('.week-band')!;
    expect(dayBand).not.toBeNull();
    expect(ink(dayBand)).toEqual(before);
    expect(dayBand.getAttribute('aria-hidden')).toBe('true');
    expect(dayBand.querySelector('.month-weekday-gutter')).not.toBeNull();
    expect(row(card)?.previousElementSibling).toBe(dayBand);
    expect(row(card)?.classList.contains('with-week-numbers')).toBe(true);
    expect(row(card)?.querySelector('.weekday')).toBeNull();
    expect(on(card, '2026-03-19').getAttribute('aria-label')).toMatch(/^Thursday, March 19/);
  });

  it.each(['full_month', 'day_list'])(
    'has each weekday over the middle of its date, whichever form of Month it comes from: %s',
    async (mode) => {
      const card = await cardWithDays({
        view: 'month',
        month: { mode },
        day_tap_action: { action: 'open-day' },
      });
      await card.pressDate(19);
      // The Day List shows the day under the weeks first, whose heading opens it.
      if (mode === 'day_list') {
        await card.click('.month-day-list-header[aria-label*="Thursday, March 19"]');
      }
      const names = [...card.root.querySelectorAll<HTMLElement>('.week-band > .month-weekday')];
      expect(names).toHaveLength(7);
      // A date stands in the middle of its column, so a name has to, at no distance from its column's end.
      const last = (property: string) =>
        declarations(cardStyles.cssText)
          .filter((each) => each.at.length === 0 && each.property === property)
          .flatMap((each) => each.selectors.map((selector) => ({ ...each, selector })))
          .filter(({ selector }) => names[0].matches(selector))
          // No id anywhere, so the more classes the stronger, then the later.
          .sort(
            (one, other) =>
              one.selector.split(/[.:[]/).length - other.selector.split(/[.:[]/).length ||
              one.index - other.index,
          )
          .pop()?.value;
      expect([last('text-align'), last('padding-inline')]).toEqual(['center', '0']);
    },
  );

  it('keeps the day’s own date where no heading names the day', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: { show: false } });
    await card.pressDate(19);
    expect(keys(card)).toEqual(WEEK);
    expect(card.root.querySelector('.grid-day-undated')).toBeNull();
  });

  it('is a tray of its own over lanes, whose heads its dates would read as', async () => {
    const card = await cardWithDays({
      view: 'month',
      entities: [
        { entity: 'calendar.anna', lane: 'Anna' },
        { entity: 'calendar.ben', lane: 'Ben' },
      ],
      time_grid: { day: { lanes: true }, lanes: true },
    });
    await card.pressDate(19);
    expect(card.root.querySelector('.grid-lane-heads')).not.toBeNull();
    expect(row(card)!.classList.contains('over-lanes')).toBe(true);
    // One element of the dates' row, which reaches up behind the weekdays: they have no ground themselves.
    const trays = [...card.root.querySelectorAll('.week-tray')];
    expect(trays.map((each) => each.parentElement)).toEqual([row(card)]);
    expect(card.root.querySelector('.week-band.over-lanes')).not.toBeNull();
    const has = (selector: string, name: string) =>
      declarations(cardStyles.cssText)
        .filter(({ property, selectors }) => property === name && selectors.includes(selector))
        .map(({ value }) => value);
    expect(has('.week-tray', 'background')).toEqual(['var(--calendar-card-toolbar-fill)']);
    // The gray is known there, with color-mix() and without.
    expect(has('.week-tray', '--calendar-card-toolbar-fill')).toHaveLength(2);
    for (const each of ['.week-band.over-lanes', '.week-row.with-week-band.over-lanes']) {
      expect(has(each, 'background').pop()).toBe('none');
    }
    await card.clickOn(on(card, '2026-03-20'));
    expect([card.day(), row(card)!.classList.contains('over-lanes')]).toEqual(['2026-03-20', true]);
  });
});

describe('the week over Grid’s own day', () => {
  it('stands for the day’s date, which the days then don’t repeat', async () => {
    const card = await cardWithDays(DAY);
    expect(keys(card)).toEqual(WEEK);
    expect(card.root.querySelector('.week-band')).toBeNull();
    expect(row(card)?.querySelectorAll('.weekday')).toHaveLength(7);
    expect(open(card)).toEqual(['2026-03-16']);
    expect(card.root.querySelector('.grid-day-undated')).not.toBeNull();
    expect(card.root.querySelector('.grid-day-header .day')).toBeNull();
    await card.clickOn(on(card, '2026-03-18'));
    expect(card.day()).toBeNull();
    expect(open(card)).toEqual(['2026-03-18']);
    expect(shown(card)).toEqual([18]);
    await card.clickOn(on(card, '2026-03-16'));
    expect(card.element._pages.pageRequested).toBeNull();
  });

  it('leaves the date’s week number out, with lanes or without (backlog item 1057)', async () => {
    const weeks = { show_week_numbers: 'iso', show_current_week_number: true };
    const lanes = {
      entities: [
        { entity: 'calendar.anna', lane: 'Anna' },
        { entity: 'calendar.ben', lane: 'Ben' },
      ],
      time_grid: { day: { lanes: true }, lanes: true },
    };
    const facts = (card: Card) =>
      card.root.querySelectorAll('.grid-day-undated .day-facts .week-number').length;
    const plain = await cardWithDays({ ...DAY, ...weeks });
    expect(plain.root.querySelector('.grid-day-undated')).not.toBeNull();
    expect(facts(plain)).toBe(0);
    const laned = await cardWithDays({ ...DAY, ...weeks, ...lanes });
    expect(laned.root.querySelector('.grid-lane-heads')).not.toBeNull();
    expect(laned.root.querySelector('.grid-day-undated')).not.toBeNull();
    expect(facts(laned)).toBe(0);
  });

  it.each([
    ['days nobody can turn', { ...DAY, toolbar: { show: false } }],
    ['several days', { ...DAY, days_to_show: 3 }],
  ])('is not drawn over %s, whose dates stay', async (_name, config) => {
    const card = await cardWithDays(config);
    expect(row(card)).toBeNull();
    expect(card.root.querySelector('.grid-day-header .day')).not.toBeNull();
  });

  it('keeps its heading in the same month while the region names the day turned to', async () => {
    const card = await cardWithDays(DAY);
    const areaName = () =>
      card.root.querySelector('.content-container')?.getAttribute('aria-label');
    expect(card.heading()).toBe('March 2026');
    expect(areaName()).toContain('Monday, March 16, 2026');
    await turn(card);
    expect(card.heading()).toBe('March 2026');
    expect(areaName()).toContain('Tuesday, March 17, 2026');
    card.element._pages.goToPickedDate('2027-01-01');
    await card.settle();
    expect(card.heading()).toBe('January 2027');
    expect(areaName()).toContain('Friday, January 1, 2027');
  });

  it.each([
    ['several days', { ...DAY, days_to_show: 3 }, 900],
    ['one of several a narrow card has room for', { view: 'grid', days_to_show: 5 }, 240],
    [
      'a day nobody can turn',
      { ...DAY, toolbar: { show: true, navigation: false, search: true } },
      900,
    ],
  ])('leaves the heading its month over %s', async (_name, config, width) => {
    const card = await cardWithDays(config, width);
    expect(card.heading()).toMatch(/^Mar(ch)? 2026$/);
    expect(card.root.querySelector('.grid-day-header .day')).not.toBeNull();
  });

  it('answers nothing while the card is edited', async () => {
    const card = await cardWithDays(DAY);
    card.element.preview = true;
    await card.settle();
    expect(row(card)!.hasAttribute('inert')).toBe(true);
  });

  it('offers a working week’s own days alone, one at a time', async () => {
    const card = await cardWithDays({
      config_version: 8,
      view: 'time_grid',
      start_date: 'start_of_week',
      time_grid: { mode: 'day', days: { days_to_show: 5 } },
    });
    await card.clickOn(on(card, '2026-03-18'));
    expect(shown(card)).toEqual([18]);
    const left = dates(card).filter((each) => each.getAttribute('aria-disabled') === 'true');
    expect(left.length).toBeGreaterThan(1);
    await card.clickOn(left[left.length - 1]);
    expect(shown(card)).toEqual([18]);
  });

  it('fades a day a working week leaves out, but not once a swipe has opened it (1086)', async () => {
    const card = await cardWithDays({
      config_version: 8,
      view: 'time_grid',
      start_date: 'start_of_week',
      time_grid: { mode: 'day', days: { days_to_show: 5 } },
    });
    const fades = declarations(cardStyles.cssText).filter(
      (each) => each.property === 'opacity' && each.selectors.some((of) => /^\.week-day/.test(of)),
    );
    const faded = (day: Element) => fades.some((each) => day.matches(each.selectors.join()));
    const [left] = dates(card).filter((each) => each.getAttribute('aria-disabled') === 'true');
    expect(faded(left)).toBe(true);
    left.setAttribute('aria-pressed', 'true');
    expect(faded(left)).toBe(false);
  });

  it('keeps the date of the one day a narrow card has room for of several, which opens it', async () => {
    const card = await cardWithDays({ view: 'grid', days_to_show: 5 }, 240);
    expect(shown(card)).toEqual([16]);
    expect(row(card)).toBeNull();
  });

  it('asks for what a week holds that the card’s own load leaves out, and waits for none of it', async () => {
    const card = await cardWithDays({
      ...DAY,
      start_date: '2026-03-20',
      toolbar: { show: true, navigation: true, view_switcher: false },
    });
    // Its own load is one day.
    expect(card.element._pages.loadedDays().days).toBe(1);
    expect(open(card)).toEqual(['2026-03-20']);
    expect(marks(card)).toEqual([3, 1, 1, 1, 1, 2, 1]);
    const loads = card.loads();
    await card.clickOn(on(card, '2026-03-21'));
    await card.clickOn(on(card, '2026-03-20'));
    expect(marks(card)).toEqual([3, 1, 1, 1, 1, 2, 1]);
    // The day's own, once; the week's not again.
    expect(card.loads()).toBeLessThanOrEqual(loads + 1);
  });

  it('claims nothing of a date before its events are in', async () => {
    const card = await cardWithDays({
      ...DAY,
      start_date: '2026-03-20',
      toolbar: { show: true, navigation: true, view_switcher: false },
    });
    const { callApi } = card.element.hass;
    // The day's own answer comes, and its week's never does.
    const daysOf = (path: string) => {
      const span = new URLSearchParams(path.split('?')[1]);
      return (Date.parse(span.get('end')!) - Date.parse(span.get('start')!)) / 86_400_000;
    };
    card.element.hass = {
      ...card.element.hass,
      callApi: (method: string, path: string) =>
        daysOf(path) > 2 ? new Promise(() => {}) : callApi(method, path),
    };
    await turn(card);
    await turn(card);
    await turn(card);
    expect(on(card, '2026-03-25').getAttribute('aria-label')).toBe('Wednesday, March 25, 2026');
  });
});

describe('a week some of which could not be loaded', () => {
  const ALONE = {
    ...DAY,
    start_date: '2026-03-20',
    toolbar: { show: true, navigation: true, view_switcher: false },
  };
  /** Has a calendar answer what is asked of one day, and refuse a week. */
  const refusing = async (refused: string, config = {}) => {
    const card = await cardWithDays({ ...ALONE, ...config });
    const { callApi } = card.element.hass;
    card.element.hass = {
      ...card.element.hass,
      callApi: (method: string, url: string) => {
        const span = new URLSearchParams(url.split('?')[1]);
        const days = (+new Date(span.get('end')!) - +new Date(span.get('start')!)) / 864e5;
        return days > 2 && url.includes(refused)
          ? Promise.reject(new Error('refused'))
          : callApi(method, url);
      },
    };
    for (let turns = 0; turns < 4; turns += 1) await turn(card);
    await vi.advanceTimersByTimeAsync(5000);
    await card.settle();
    return card;
  };
  const said = (card: Card, day: string) => on(card, day).getAttribute('aria-label');

  it('keeps what the card itself holds of it, and says of no other day that it is empty', async () => {
    const card = await refusing('calendar.anna');
    // Three days on from Friday the 20th and one: Tuesday the 24th, whose week nobody answered for.
    expect(open(card)).toEqual(['2026-03-24']);
    expect(said(card, '2026-03-24')).toBe('Tuesday, March 24, 2026, No events');
    expect(said(card, '2026-03-25')).toBe('Wednesday, March 25, 2026');
    expect(said(card, '2026-03-29')).toBe('Sunday, March 29, 2026');
  });

  it('shows what one calendar answered, and claims no empty day for the other', async () => {
    const card = await refusing('calendar.ben', { entities: ['calendar.anna', 'calendar.ben'] });
    expect(said(card, '2026-03-29')).toBe('Sunday, March 29, 2026, 1 event');
    expect(said(card, '2026-03-25')).toBe('Wednesday, March 25, 2026');
  });
});

describe('a day that could not be loaded whole', () => {
  it('keeps the mark a calendar gave its week, and lets an empty answer clear one', async () => {
    const card = await cardWithDays({
      ...DAY,
      entities: ['calendar.anna', 'calendar.ben'],
      start_date: '2026-03-20',
      toolbar: { show: true, navigation: true, view_switcher: false },
    });
    const counts = () => marks(card)[5];
    expect(counts()).toBe(4);
    const { callApi } = card.element.hass;
    const answer = (ben: () => Promise<unknown>) => {
      card.element.hass = {
        ...card.element.hass,
        callApi: (method: string, url: string) => {
          const span = new URLSearchParams(url.split('?')[1]);
          const days = (+new Date(span.get('end')!) - +new Date(span.get('start')!)) / 864e5;
          return days < 2 && url.includes('calendar.ben') ? ben() : callApi(method, url);
        },
      };
    };
    answer(() => Promise.reject(new Error('refused')));
    await card.clickOn(on(card, '2026-03-21'));
    await vi.advanceTimersByTimeAsync(5000);
    await card.settle();
    expect(open(card)).toEqual(['2026-03-21']);
    expect(card.element._shownFailures).toEqual(['calendar.ben']);
    expect(counts()).toBe(4);
    answer(() => Promise.resolve([]));
    await card.element.updateEvents(true);
    await card.settle();
    expect(card.element._shownFailures).toEqual([]);
    expect(counts()).toBe(2);
  });
});

describe('the keyboard and a finger on the week', () => {
  it('is one stop for Tab, whose arrows go from date to date', async () => {
    const card = await cardWithDays(DAY);
    const stops = () => dates(card).filter((each) => each.tabIndex === 0);
    expect(stops().map((each) => each.dataset.day)).toEqual(['2026-03-16']);
    dates(card)[0].focus();
    await card.key('ArrowRight');
    await card.key('ArrowRight');
    expect((card.root.activeElement as HTMLElement).dataset.day).toBe('2026-03-18');
    expect(stops().map((each) => each.dataset.day)).toEqual(['2026-03-18']);
    await card.key('End');
    await card.key('ArrowRight');
    expect((card.root.activeElement as HTMLElement).dataset.day).toBe('2026-03-22');
    // Nothing is shown before it is pressed.
    expect(open(card)).toEqual(['2026-03-16']);
    (card.root.activeElement as HTMLElement).blur();
    await card.settle();
    expect(stops().map((each) => each.dataset.day)).toEqual(['2026-03-16']);
  });

  it('runs nothing of the card’s own under a press', async () => {
    const card = await cardWithDays({
      ...DAY,
      tap_action: { action: 'navigate', navigation_path: '/x' },
    });
    await card.clickOn(on(card, '2026-03-18'));
    expect([open(card), card.actions()]).toEqual([['2026-03-18'], []]);
  });

  const swipe = async (card: Card, target: Element, by: number) => {
    const at = (x: number) => ({
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: x,
      clientY: 100,
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: 'touch',
    });
    target.dispatchEvent(new PointerEvent('pointerdown', at(400)));
    target.dispatchEvent(new PointerEvent('pointermove', at(400 + by / 2)));
    target.dispatchEvent(new PointerEvent('pointermove', at(400 + by)));
    target.dispatchEvent(new PointerEvent('pointerup', at(400 + by)));
    await vi.advanceTimersByTimeAsync(350);
    await card.settle();
  };

  it.each([
    ['an opened day', async (card: Card) => card.pressDate(19), { view: 'month' }, '19'],
    ['Grid’s own', async () => {}, DAY, '16'],
  ])(
    'turns a week with a finger over it, on %s, and a day under it',
    async (_, go, config, day) => {
      const card = await cardWithDays(config);
      await go(card);
      await swipe(card, on(card, `2026-03-${day}`), -160);
      expect(open(card)).toEqual([`2026-03-${Number(day) + 7}`]);
      await swipe(card, on(card, `2026-03-${Number(day) + 7}`), 160);
      expect(open(card)).toEqual([`2026-03-${day}`]);
      await swipe(card, card.root.querySelector('.grid-day-body')!, -160);
      expect(open(card)).toEqual([`2026-03-${Number(day) + 1}`]);
    },
  );
});

describe('a card too low for the week', () => {
  /** Lays the days out this high, and the row 60px with the space under it. */
  const layOut = (height: () => number, card: () => number = height) => {
    const own = (name: 'clientHeight' | 'offsetHeight', of: (element: Element) => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: Element) {
        return of(this);
      });
    const drawn = (element: Element) =>
      (element.getRootNode() as ShadowRoot).querySelector('.week-row') ? 60 : 0;
    own('clientHeight', (element) =>
      element.classList.contains('content-container') ? height() - drawn(element) : 0,
    );
    own('offsetHeight', (element) =>
      element.classList.contains('week-row') ? 60 : element.localName === 'ha-card' ? card() : 0,
    );
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
  };

  it('gives it up before the hours, and has it again with the room', async () => {
    let height = 219;
    layOut(() => height);
    const card = await cardWithDays({ ...DAY, card_height: '300px' });
    expect(row(card)).toBeNull();
    // The week leaves the hours its room, and the region still names the exact date.
    expect(card.heading()).toBe('March 2026');
    expect(card.root.querySelector('.content-container')?.getAttribute('aria-label')).toContain(
      'Monday, March 16, 2026',
    );
    expect(card.root.querySelector('.grid-day-header .day')).toBeNull();
    height = 220;
    card.element.requestUpdate();
    await card.settle();
    expect(keys(card)).toEqual(WEEK);
    expect(card.root.querySelector('.grid-day-header .day')).toBeNull();
  });

  it('hears a height that changes without the card being drawn', async () => {
    let height = 400;
    layOut(() => height);
    const card = await cardWithDays({ ...DAY, card_height: 'var(--height)' });
    expect(row(card)).not.toBeNull();
    const area = card.root.querySelector('.content-container')!;
    height = 200;
    card.resized(area);
    await card.settle();
    expect(row(card)).toBeNull();
    height = 400;
    card.resized(area);
    await card.settle();
    expect(row(card)).not.toBeNull();
  });

  it('reckons with its height at the width the card has now', async () => {
    const card = { wide: false };
    const rowPx = () => (card.wide ? 40 : 70);
    const own = (
      name: 'clientHeight' | 'offsetHeight' | 'clientWidth',
      of: (e: Element) => number,
    ) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: Element) {
        return of(this);
      });
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    const isArea = (e: Element) => e.classList.contains('content-container');
    own('clientHeight', (e) => {
      const drawn = (e.getRootNode() as ShadowRoot).querySelector?.('.week-row');
      return isArea(e) ? 215 - (drawn ? rowPx() : 0) : 0;
    });
    own('clientWidth', (e) => (isArea(e) ? (card.wide ? 900 : 360) : 0));
    own('offsetHeight', (e) => (e.classList.contains('week-row') ? rowPx() : 0));
    const drawn = await cardWithDays({ ...DAY, card_height: '355px' });
    expect(row(drawn)).toBeNull();
    card.wide = true;
    drawn.resized(drawn.root.querySelector('.content-container')!);
    await drawn.settle();
    expect(row(drawn)).not.toBeNull();
    card.wide = false;
    drawn.resized(drawn.root.querySelector('.content-container')!);
    await drawn.settle();
    expect(row(drawn)).toBeNull();
  });

  it('gives it up at a cap the card has reached, and only there', async () => {
    let grown = 300;
    layOut(
      () => 180,
      () => grown,
    );
    const card = await cardWithDays({ ...DAY, card_max_height: '300px' });
    expect(row(card)).toBeNull();
    grown = 250;
    card.element.requestUpdate();
    await card.settle();
    expect(row(card)).not.toBeNull();
  });

  it('hands the focus in it to the date in the heading', async () => {
    let height = 400;
    layOut(() => height);
    const card = await cardWithDays({
      ...DAY,
      card_height: '400px',
      day_tap_action: { action: 'add-event' },
    });
    dates(card)[0].focus();
    height = 200;
    card.element.requestUpdate();
    await card.settle();
    expect(row(card)).toBeNull();
    expect(card.focused()).toContain('toolbar-month-button');
  });

  it('keeps it on a card that grows with its days', async () => {
    layOut(() => 100);
    const card = await cardWithDays(DAY);
    expect(keys(card)).toEqual(WEEK);
  });
});

describe('the way back out of Month', () => {
  const back = (card: Card) => [
    card.root.querySelector('.day-way-back > span')!.textContent,
    card.root.querySelector('.day-way-back')!.getAttribute('aria-label'),
  ];

  it('names the month it leads to, and the next one once the day is in it', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(31);
    expect(back(card)).toEqual(['March', 'Back, March']);
    await turn(card);
    expect(back(card)).toEqual(['April', 'Back, April']);
    await card.click('.day-way-back');
    expect(card.heading()).toBe('April 2026');
  });

  it('names the month a day of the next was pressed in, which is where it leads', async () => {
    const card = await cardWithDays({ view: 'month' });
    const april = [...card.root.querySelectorAll<HTMLElement>('.month-day')].find((each) =>
      each.getAttribute('aria-label')?.startsWith('Thursday, April 2,'),
    )!;
    card.element._day.pressDay(new Date(2026, 3, 2), april);
    await vi.advanceTimersByTimeAsync(1000);
    await card.settle();
    expect(back(card)[0]).toBe('March');
    await card.click('.day-way-back');
    expect(card.heading()).toBe('March 2026');
  });

  describe.each([
    ['a day list', { mode: 'day_list' }, 900],
    ['a day list on a phone', { mode: 'day_list' }, 390],
    ['weeks', { mode: 'weeks' }, 900],
    ['weeks on a phone', { mode: 'weeks' }, 390],
    ['three weeks headed by the next month', { mode: 'weeks', weeks: { count: 3 } }, 900],
    ['a single week', { mode: 'weeks', weeks: { count: 1 } }, 900],
    ['the whole month', { mode: 'full_month' }, 900],
  ])('says the month in the heading it leads to, out of %s', (_name, month, width) => {
    const [opened, near, far] = [
      new Date(2026, 11, 29),
      new Date(2027, 0, 5),
      new Date(2027, 2, 30),
    ];
    it.each<[string, Array<Date | 'home' | 'week'>]>([
      ['as it was opened', []],
      ['turned into the next month', [near]],
      ['turned far off', [far]],
      ['turned a week by a swipe', ['week']],
      ['turned far off and home', [far, 'home']],
      ['turned far off and back', [far, opened]],
    ])('%s', async (_how, turns) => {
      const start_date = '2026-12-28';
      const config = { config_version: 8, view: 'month', start_date, month };
      const card = await cardWithDays(config, width);
      const day = card.element._day;
      day.openDay(opened, true);
      await card.settle();
      for (const to of turns) {
        if (to === 'home') await card.click('.date-navigation-segment:nth-child(2)');
        else if (to === 'week') day.turnDay(1, 7);
        else day.slideToDay(to);
        await card.settle();
      }
      const says = card.root.querySelector('.day-way-back')!.getAttribute('aria-label');
      await card.click('.day-way-back');
      // Said in full, whichever form is drawn.
      expect(says).toBe(`Back, ${card.heading()!.match(/([A-Z][a-z]+) \d{4}$/)?.[1]}`);
    });
  });

  it('names the year out of Year, and the next one once the day is in it', async () => {
    const card = await cardWithDays({ view: 'year' });
    card.element._day.openDay(new Date(2026, 11, 31), true);
    await card.settle();
    expect(back(card)).toEqual(['2026', 'Back, 2026']);
    await turn(card);
    expect(back(card)).toEqual(['2027', 'Back, 2027']);
  });

  it('leads to the month it names while the day turned to still loads', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(19);
    const { callApi } = card.element.hass;
    card.element.hass = {
      ...card.element.hass,
      callApi: async (...args: unknown[]) => {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        return callApi(...args);
      },
    };
    card.element._day.slideToDay(new Date(2026, 5, 15));
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    expect(back(card)[0]).toBe('March');
    await card.click('.day-way-back');
    expect(card.heading()).toBe('March 2026');
    await vi.advanceTimersByTimeAsync(3000);
    await card.settle();
    expect(card.heading()).toBe('March 2026');
    expect(card.focusedDay()).toBe('Thursday, March 19, 2026');
  });

  it('names it in the card’s language, capitalized as a heading is', async () => {
    const card = await cardWithDays({ view: 'month', language: 'fr' });
    await card.pressDate(19);
    expect(back(card)[0]).toBe('Mars');
  });

  it.each([
    [{ view: 'grid' }, 'viewGrid'],
    [{ view: 'list' }, 'viewAgenda'],
  ] as const)('names the view where %o leads to none', async (config, word) => {
    const card = await cardWithDays({ ...config });
    await card.pressDate(19);
    expect(back(card)[0]).toBe(Localize.getTranslations('en')[word]);
  });
});
