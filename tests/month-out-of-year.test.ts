/** A month opened out of Year, and back: what it shows meanwhile, and that no motion but the relay's is left. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** How often the events area moved or faded as a whole, which no visit has it do. */
let played = 0;
/** Every motion begun on the card, and where. */
let begun: Array<{ on: Element; motion: { playState: string } }> = [];
let calm = false;

const BOX = { left: 40, top: 210, right: 100, bottom: 230, width: 60, height: 20 };
const AREA = { left: 10, top: 100, right: 410, bottom: 700, width: 400, height: 600 };

/** Notes what plays. */
function animate(this: Element): Animation {
  if (this.classList.contains('content-container')) played += 1;
  const motion = {
    cancel: () => void (motion.playState = 'idle'),
    playState: 'running',
    currentTime: 90,
    finished: new Promise<void>(() => {}),
  };
  begun.push({ on: this, motion });
  return motion as unknown as Animation;
}

beforeEach(() => {
  startDays();
  [played, begun, calm] = [0, [], false];
  vi.stubGlobal('matchMedia', () => ({
    matches: calm,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return (this.classList.contains('content-container') ? AREA : BOX) as DOMRect;
  });
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});

afterEach(async () => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  await stopDays();
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

const passed = () => vi.advanceTimersByTimeAsync(400);
/** What played since the last time asked. */
const taken = () => {
  const was = played;
  played = 0;
  return was;
};

describe('a month opened out of Year', () => {
  const YEAR = { view: 'year', views: ['agenda', 'month', 'year'] };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
    const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
    setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
  });
  const year = async (mode = 'planner') => {
    const card = await cardWithDays({ ...YEAR, year: { mode } });
    taken();
    return card;
  };
  const name = (card: Card, month = 'June 2026') =>
    card.root.querySelector<HTMLElement>(`.year-month-name[aria-label^="${month}"]`)!;
  const open = async (card: Card) => {
    await card.clickOn(name(card));
    await passed();
  };

  it.each(['planner', 'month_columns'])(
    'lands without a generic zoom when its aperture cannot be drawn: %s',
    async (mode) => {
      const card = await year(mode);
      await open(card);
      expect(card.marked()).toBe('Month');
      expect(taken()).toBe(0);
      await card.click('.day-way-back');
      await passed();
      expect(card.marked()).toBe('Year');
      expect(taken()).toBe(0);
    },
  );

  it.each([
    ['Escape', (card: Card) => card.key('Escape')],
    ['a key on the way back', async (card: Card) => card.element._visit.leaveMonth(true)],
    [
      'Year in the switcher',
      (card: Card) => card.click('.view-switcher-segment[data-view="year"]'),
    ],
    ['the browser', async (card: Card) => card.element._visit.inHistory.hide('back')],
  ])('returns to Year without the generic step, by a key too: %s', async (_name, leave) => {
    const card = await year();
    // A key's click, which has no detail.
    name(card).click();
    await passed();
    expect(taken()).toBe(0);
    await leave(card);
    await passed();
    expect([card.marked(), taken()]).toEqual(['Year', 0]);
  });

  it('has the browser’s Forward open it from where the year settled', async () => {
    const card = await year();
    await open(card);
    const { inHistory: entry } = card.element._visit;
    entry.hide('back');
    await passed();
    taken();
    entry.showAgain();
    await passed();
    expect(card.marked()).toBe('Month');
    expect(taken()).toBe(0);
  });

  it('has the year settle around the month turned to since', async () => {
    const card = await year();
    const route = vi.spyOn(card.element._relay, 'begin');
    await open(card);
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await passed();
    taken();
    await card.key('Escape');
    await passed();
    expect(route).toHaveBeenLastCalledWith({
      over: 'year',
      under: 'month',
      into: false,
      date: new Date(2026, 6, 1),
    });
    expect(taken()).toBe(0);
  });

  it('returns without a generic effect where Year no longer names the month', async () => {
    const card = await year();
    await open(card);
    taken();
    card.element._year.yearNameOf = () => undefined;
    await card.key('Escape');
    await passed();
    expect(taken()).toBe(0);
  });

  it('takes no generic step for a day opened and closed in a month from Year', async () => {
    const card = await year();
    await open(card);
    card.element._day.openDay(new Date(2026, 5, 17));
    await passed();
    expect(card.day()).not.toBeNull();
    await card.key('Escape');
    await passed();
    expect(card.day()).toBeNull();
    expect(card.root.querySelector('.month-container')).not.toBeNull();
    await card.key('Escape');
    await passed();
    // Both ways are the relay's (`relay.ts`).
    expect(taken()).toBe(0);
  });

  it('has a second Back to Year leave nothing of the day running or held', async () => {
    const card = await year();
    await open(card);
    card.element._day.openDay(new Date(2026, 5, 17));
    await passed();
    await card.key('Escape');
    await passed();
    expect(card.marked()).toBe('Month');
    await card.key('Escape');
    await passed();
    expect(card.marked()).toBe('Year');
    expect(card.element._relay.runs).toBe(false);
    const running = begun.filter(({ motion }) => motion.playState === 'running');
    expect(running.map(({ on }) => on.className)).toEqual([]);
    expect(card.element._swipe.moves).toBe(false);
    expect(card.root.querySelector('.relay-layer')).toBeNull();
  });

  it('returns to Year without a generic effect for reduced motion', async () => {
    const card = await year();
    calm = true;
    await open(card);
    await card.key('Escape');
    await passed();
    expect(card.marked()).toBe('Year');
    expect(taken()).toBe(0);
  });

  /** Has the calendar answer after so long. */
  const answerAfter = (card: Card, wait: number) => {
    const { callApi } = card.element.hass;
    const slow = vi.fn(async (...of: unknown[]) => {
      await new Promise((answer) => setTimeout(answer, wait));
      return callApi(...of);
    });
    card.element.hass = { ...card.element.hass, callApi: slow };
    return slow;
  };
  /** The heading's month as announced, one drawn day's label, and whether the days are dimmed. */
  const drawn = (card: Card, day: string) => [
    (
      card.root.querySelector('.toolbar-month-label .label-name')?.textContent?.trim() ??
      card.heading()
    )?.match(/[A-Z][a-z]+ \d{4}$/)?.[0],
    [...card.root.querySelectorAll('.month-day')]
      .map((each) => each.getAttribute('aria-label')!)
      .find((label) => label.includes(day)),
    card.root.querySelector('.page-pending') !== null,
  ];

  it.each([0, 300, 700, 1500])(
    'grows with its own days and what the year holds of them, its events %i ms away',
    async (wait) => {
      const card = await year();
      const asked = answerAfter(card, wait);
      const april = ['April 2026', 'Wednesday, April 8, 2026, 1 event, Standup', false];
      await card.clickOn(name(card, 'April 2026'));
      expect([drawn(card, 'April 8'), taken()]).toEqual([april, 0]);
      for (const more of [100, 200, 400, 1000]) {
        await vi.advanceTimersByTimeAsync(more);
        await card.settle();
        expect([drawn(card, 'April 8'), taken()]).toEqual([april, 0]);
      }
      expect(asked).toHaveBeenCalledTimes(1);
      expect(card.element._pagePartial).toBe(false);
    },
  );

  it.each(['full_month', 'weeks', 'day_list'])(
    'says of no day that it is empty before its own events are in, though the year has it so: %s',
    async (mode) => {
      const heading = 'June 2026';
      const card = await cardWithDays({ ...YEAR, month: { mode } });
      const day = 'Wednesday, June 3, 2026';
      answerAfter(card, 700);
      await card.clickOn(name(card));
      expect(drawn(card, day)).toEqual([heading, day, false]);
      await vi.advanceTimersByTimeAsync(300);
      expect(drawn(card, day)).toEqual([heading, day, false]);
      await vi.advanceTimersByTimeAsync(3000);
      await card.settle();
      expect(drawn(card, day)).toEqual([heading, `${day}, No events`, false]);
      expect(card.element._pagePartial).toBe(false);
    },
  );

  it('opens on the 1st of the full month though the card is set to Weeks, and keeps focus there', async () => {
    const card = await cardWithDays({ ...YEAR, month: { mode: 'weeks' } });
    const month = card.element._month;
    const measured = vi.spyOn(month, 'syncMonthRoom');
    await card.clickOn(name(card));
    await card.settle();
    expect(measured).toHaveBeenCalled();
    expect(card.element._modes.modeOf('month')).toBe('full_month');
    expect(card.root.querySelector('.month-container')).toBeTruthy();
    expect(card.root.querySelector('.month-track')).toBeNull();
    expect(card.root.activeElement?.closest('.month-container')).toBeTruthy();
    expect(card.focusedDay()).toBe('Monday, June 1, 2026');
  });

  it('has a month loaded whose days other weeks hold in part, though it is drawn already', async () => {
    const card = await cardWithDays({ ...YEAR, month: { mode: 'weeks' } });
    answerAfter(card, 700);
    // Room for the weeks to scroll, which makes a page of what the weeks around today have loaded.
    card.element._month._weeksFit = true;
    const day = 'Wednesday, May 6, 2026';
    await card.clickOn(name(card, 'May 2026'));
    expect(drawn(card, day)).toEqual(['May 2026', day, false]);
    await vi.advanceTimersByTimeAsync(3000);
    await card.settle();
    expect(drawn(card, day)).toEqual(['May 2026', `${day}, No events`, false]);
  });
});
