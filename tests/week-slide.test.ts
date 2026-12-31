/**
 * The week over a single day turning with it (backlog item 1050): in from the same side as the day where
 * another week comes, along under a finger and back, and still within a week.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { recordArrivals } from './helpers/arrivals';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';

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

/** Grid's own one day, on Monday, March 16, 2026. */
const DAY = { view: 'grid', days_to_show: 1 };
const LANES = {
  ...DAY,
  lanes: true,
  entities: [
    { entity: 'calendar.anna', lane: 'Anna' },
    { entity: 'calendar.ben', lane: 'Ben' },
  ],
};

const row = (card: Card) => card.root.querySelector<HTMLElement>('.week-row')!;
const area = (card: Card) => card.root.querySelector<HTMLElement>('.content-container')!;
const press = (card: Card, nth: number) => card.click(`.date-navigation-segment:nth-child(${nth})`);
const [PREVIOUS, HOME, NEXT] = [1, 2, 3];
/** The day asked for, as the toolbar says it: its heading names only its month (spec B §8.5). */
const said = (card: Card) =>
  card.root.querySelector('.toolbar-range-text')?.textContent?.match(/\w+, \w+ \d+, \d{4}$/)?.[0];
const to = async (card: Card, day: string) => {
  card.element._pages.goToPickedDate(day);
  await card.settle();
};
const both = (side: string) => [`content-container from ${side}`, `week-row from ${side}`];

/** Grid's own day on a card that loads one day at a time, each from now on 2 s after it is asked for. */
const slow = async (day: string) => {
  const toolbar = { show: true, navigation: true, view_switcher: false };
  const card = await cardWithDays({ ...DAY, toolbar });
  await to(card, day);
  const { callApi } = card.element.hass;
  card.element.hass = {
    ...card.element.hass,
    callApi: async (...args: unknown[]) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return callApi(...args);
    },
  };
  return card;
};

/** A finger on something, and what moves under it. */
const finger = (card: Card, on: Element) => {
  const send = (type: string, x: number) =>
    on.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
        clientX: 400 + x,
        clientY: 100,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: 'touch',
      }),
    );
  send('pointerdown', 0);
  return {
    move: (x: number) => {
      send('pointermove', x);
      return [area(card), row(card)].map((part) => part.style.transform !== '');
    },
    lift: async (x: number) => {
      send('pointerup', x);
      await vi.advanceTimersByTimeAsync(350);
      await card.settle();
    },
  };
};

describe('the week as its day turns', () => {
  it.each([
    ['Grid’s own day', DAY],
    ['lanes', LANES],
  ])(
    'comes in with it from the same side, where it is another week, over %s',
    async (_, config) => {
      const card = await cardWithDays(config);
      const came = recordArrivals();
      await press(card, NEXT);
      expect(came()).toEqual(['content-container from right']);
      await to(card, '2026-03-22');
      came();
      await press(card, NEXT);
      expect(came()).toEqual(both('right'));
      await press(card, PREVIOUS);
      expect(came()).toEqual(both('left'));
      await to(card, '2026-04-08');
      came();
      await press(card, HOME);
      expect(came()).toEqual(both('left'));
    },
  );

  it('does so over an opened day', async () => {
    const card = await cardWithDays({ view: 'month' });
    await card.pressDate(22);
    const came = recordArrivals();
    await press(card, NEXT);
    expect(came()).toEqual(both('right'));
    card.element._day.slideToDay(new Date(2026, 2, 25));
    await card.settle();
    expect(came()).toEqual(['content-container from right']);
  });

  it('changes at once for less motion', async () => {
    const card = await cardWithDays(DAY);
    await to(card, '2026-03-22');
    const came = recordArrivals(true);
    await press(card, NEXT);
    expect([came(), row(card).querySelector<HTMLElement>('.week-day')!.dataset.day]).toEqual([
      [],
      '2026-03-23',
    ]);
  });

  it('waits for a day of another week to load, and comes in with it', async () => {
    const card = await slow('2026-03-29');
    const came = recordArrivals();
    const first = () => row(card).querySelector<HTMLElement>('.week-day')!.dataset.day;
    await press(card, NEXT);
    expect([card.heading(), said(card), first(), came()]).toEqual([
      'March 2026',
      'Monday, March 30, 2026',
      '2026-03-23',
      [],
    ]);
    await vi.advanceTimersByTimeAsync(2500);
    await card.settle();
    expect([first(), came()]).toEqual(['2026-03-30', both('right')]);
  });
});

describe('the week under a finger', () => {
  it('goes along where a finger is on it, and back with the day where that lets go early', async () => {
    const card = await cardWithDays(DAY);
    const came = recordArrivals();
    const { move, lift } = finger(card, row(card).children[2]);
    expect(move(-20)).toEqual([true, true]);
    expect(row(card).style.transform).toBe(area(card).style.transform);
    await lift(-20);
    expect([area(card), row(card)].map((part) => part.style.transform)).toEqual(['', '']);
    expect(came()).toEqual(both('left'));
  });

  it('goes along under a day only on the way into another week', async () => {
    const card = await cardWithDays(DAY);
    // Monday: the day before is another week's, the next one is not.
    const { move, lift } = finger(card, area(card));
    expect(move(30)).toEqual([true, true]);
    expect(move(-30)).toEqual([true, false]);
    await lift(-160);
    const came = recordArrivals();
    const again = finger(card, area(card));
    expect(again.move(30)).toEqual([true, false]);
    await again.lift(0);
    expect(came()).toEqual(['content-container from right']);
  });

  it('goes by the week on screen while the first day of the next one still loads', async () => {
    const card = await slow('2026-03-29');
    await press(card, NEXT);
    expect([card.heading(), said(card)]).toEqual(['March 2026', 'Monday, March 30, 2026']);
    // On to Tuesday, of another week than the one drawn; back is Sunday, which is of that one.
    const { move, lift } = finger(card, area(card));
    expect(move(-30)).toEqual([true, true]);
    expect(row(card).style.transform).toBe(area(card).style.transform);
    expect(move(30)).toEqual([true, false]);
    await lift(-160);
    const came = recordArrivals();
    await vi.advanceTimersByTimeAsync(2500);
    await card.settle();
    expect([card.heading(), said(card), came()]).toEqual([
      'March 2026',
      'Tuesday, March 31, 2026',
      both('right'),
    ]);
  });

  it('goes along from the last day a working week shows', async () => {
    const card = await cardWithDays({
      config_version: 8,
      view: 'time_grid',
      start_date: 'start_of_week',
      time_grid: { mode: 'day', days: { days_to_show: 5 } },
    });
    await to(card, '2026-03-20');
    expect(finger(card, area(card)).move(-30)).toEqual([true, true]);
  });
});
