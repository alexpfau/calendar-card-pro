/** A month opened out of Year: a visit with the way back an opened day has (`opened-month.ts`). */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type FakeHistory, fakeHistory } from './helpers/fake-history';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { holdView } from './helpers/relay-held';
import * as EventUtils from '../src/utils/events';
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

answerNullForFocusElsewhere();
beforeEach(() => {
  startDays();
  // Wide enough for the year's months to have names.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
  const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
  setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await stopDays();
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

const YEAR = {
  view: 'year',
  views: ['agenda', 'grid', 'month', 'year'],
  day_tap_action: { action: 'open-day' },
};
/** Of a card of its own, which starts in Agenda and was put in Year on this device. */
const PICKED = { ...YEAR, view: 'agenda', card_id: 'hall' };

const name = (card: Card, month: string) =>
  [...card.root.querySelectorAll<HTMLElement>('.year-month-name')].find((each) =>
    each.getAttribute('aria-label')?.startsWith(month),
  )!;
const open = (card: Card, month: string) => card.clickOn(name(card, month));
const pick = (card: Card, view: string) =>
  card.clickOn(
    [...card.root.querySelectorAll<HTMLElement>('.view-switcher-segment')].find(
      (each) => each.textContent!.trim() === view,
    )!,
  );
const back = (card: Card) => card.root.querySelector('.day-way-back')?.textContent?.trim();
const focused = (card: Card) => card.root.activeElement?.getAttribute('aria-label');
/** The heading as it is said, whichever form of the month is drawn: the spoken words stand beside the ink. */
const heading = (card: Card) =>
  card.root
    .querySelector('.toolbar-month-label')!
    .textContent!.trim()
    .match(/[A-Z][a-z]+ \d{4}$/)?.[0];
/** What the card shows: the layout marked, its heading and where the way back leads. */
const shows = (card: Card) => [card.marked(), heading(card), back(card)];

describe('a month opened out of Year', () => {
  it('is Month with a way back, which leads to the year as it stood', async () => {
    const card = await cardWithDays(YEAR);
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    area.scrollTop = 120;
    await open(card, 'June 2026');
    expect(shows(card)).toEqual(['Month', 'June 2026', '2026']);
    expect(card.root.querySelector('.day-way-back')!.getAttribute('aria-label')).toBe('Back, 2026');
    await card.click('.day-way-back');
    expect([card.marked(), back(card), focused(card)]).toEqual(['Year', undefined, 'June 2026']);
    expect(card.root.querySelector('.content-container')!.scrollTop).toBe(120);
    expect(card.element._pages.pageRequested).toBeNull();
  });

  it('draws its days at once on a card that has loaded none of its own pages yet', async () => {
    const card = await cardWithDays(YEAR);
    card.element.events = [];
    card.element.isInitialLoad = true;
    EventUtils.clearPageStore();
    card.element.hass.callApi = () => new Promise(() => {});
    await open(card, 'March 2026');
    expect(shows(card)).toEqual(['Month', 'March 2026', '2026']);
    expect(card.root.querySelector('.loading')).toBeNull();
    expect(card.root.querySelector('.month-day')).not.toBeNull();
  });

  it.each([
    [
      'its layout in the switcher',
      { show: true, view_switcher: true, navigation: false },
      'view-switcher-segment',
    ],
    ['the card', { show: false }, 'calendar-card-pro'],
  ])('puts focus on %s where the year names no month any more', async (_name, toolbar, at) => {
    const card = await cardWithDays({ ...YEAR, toolbar });
    const visit = card.element._visit;
    visit.openMonth(new Date(2026, 5, 1), true);
    await card.settle();
    // As a card narrowed meanwhile, whose year is a list of dates.
    card.element._year.yearNameOf = () => undefined;
    visit.leaveMonth(true);
    await card.settle();
    expect(card.root.activeElement?.classList.contains(at)).toBe(true);
    expect(card.marked() || 'Year').toBe('Year');
  });

  it('leaves the page where it was, though the browser moved it as the month went', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    let top = -40;
    const own = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.localName === 'ha-card' ? new DOMRect(0, top, 390, 700) : own.call(this);
    });
    vi.spyOn(window, 'scrollBy').mockImplementation(((to: ScrollToOptions) => {
      top -= to.top!;
    }) as typeof window.scrollBy);
    card.root.querySelector<HTMLElement>('.day-way-back')!.click();
    // The page goes up between the press and the year being drawn, as Chromium has it.
    top = 80;
    await card.settle();
    expect([card.marked(), top]).toEqual(['Year', -40]);
  });

  it('never moves the page for a name that is off the screen, and shows where a key’s focus is', async () => {
    const card = await cardWithDays({ ...YEAR, year: { mode: 'dates' } });
    const first = new Date(2026, 2, 1);
    const moved = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const brought = vi.fn();
    Element.prototype.scrollIntoView = brought;
    const own = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const isName = this.matches('.year-dates-open');
      return isName ? new DOMRect(0, 5000, 100, 20) : own.call(this);
    });
    for (const [keyboard, on] of [
      [false, 'year-dates-open'],
      [true, 'toolbar-month-button'],
    ] as const) {
      card.element._visit.openMonth(first, keyboard);
      await card.settle();
      card.element._visit.leaveMonth(keyboard);
      await card.settle();
      expect(card.focused()).toContain(on);
    }
    expect(moved).not.toHaveBeenCalled();
    expect(brought).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('goes back to the month turned to since, in its year', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'December 2026');
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    // The way back says the year it leads to by now.
    expect(shows(card)).toEqual(['Month', 'January 2027', '2027']);
    await card.click('.day-way-back');
    expect([card.marked(), focused(card)]).toEqual(['Year', 'January 2027']);
  });

  it('opens the full month even when standalone Month only offers Weeks', async () => {
    const card = await cardWithDays({ ...YEAR, month: { mode: 'weeks', modes: ['weeks'] } });
    await open(card, 'December 2026');
    expect(card.root.querySelector('.month-container.month-narrow')).toBeNull();
    expect(card.element._month.drawnMode).toBe('full_month');
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    expect(shows(card)).toEqual(['Month', 'January 2027', '2027']);
    await card.click('.day-way-back');
    expect([card.marked(), focused(card)]).toEqual(['Year', 'January 2027']);
    await pick(card, 'Month');
    expect(card.element._month.drawnMode).toBe('weeks');
  });

  it('loads the whole month it opens, though Month was left showing fewer weeks', async () => {
    const card = await cardWithDays({
      ...YEAR,
      card_id: 'hall',
      month: { mode: 'weeks', modes: ['weeks'], weeks: { count: 3 } },
    });
    await pick(card, 'Month');
    await card.click('button.mode-button');
    await card.click('.mode-step[aria-label="Fewer weeks"]');
    await card.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await card.settle();
    expect(card.element._modes.modeOf('month')).toBe('weeks');
    await pick(card, 'Year');
    const api = card.element.hass.callApi as unknown as { mock: { calls: unknown[][] } };
    const before = api.mock.calls.length;
    await open(card, 'June 2026');
    await vi.advanceTimersByTimeAsync(1000);
    await card.settle();
    expect(card.element._month.drawnMode).toBe('full_month');
    const ends = api.mock.calls
      .slice(before)
      .map(([, path]) => new URL(`http://x/${path as string}`).searchParams.get('end')!)
      .map((end) => new Date(end).getTime());
    expect(Math.max(...ends)).toBeGreaterThanOrEqual(new Date(2026, 5, 30).getTime());
  });

  it('keeps the Day List picked for standalone Month after a full-month visit', async () => {
    const card = await cardWithDays({ ...YEAR, card_id: 'hall', toolbar: { show: true } });
    await pick(card, 'Month');
    await card.click('.mode-button');
    await card.click('.mode-menu [data-mode="day_list"]');
    expect(card.element._month.drawnMode).toBe('day_list');
    await pick(card, 'Year');
    await open(card, 'June 2026');
    expect(card.element._month.drawnMode).toBe('full_month');
    expect(card.root.querySelector('.mode-button')).toBeNull();
    await card.click('.day-way-back');
    expect([card.marked(), focused(card)]).toEqual(['Year', 'June 2026']);
    await pick(card, 'Month');
    expect(card.element._month.drawnMode).toBe('day_list');
  });

  it('leads back to months side by side: as they stood, or with the month turned to in view', async () => {
    const card = await cardWithDays({ ...YEAR, year: { mode: 'month_columns' } });
    const next = '.date-navigation-segment[aria-label^="Next"]';
    await card.click(next);
    const stood = card.heading();
    expect(stood).toContain('Aug – Dec 2026');
    await open(card, 'December 2026');
    expect(shows(card)).toEqual(['Month', 'December 2026', '2026']);
    await card.click('.day-way-back');
    expect([card.marked(), card.heading(), focused(card)]).toEqual([
      'Year',
      stood,
      'December 2026',
    ]);
    await open(card, 'December 2026');
    await card.click(next);
    await card.click('.day-way-back');
    expect(focused(card)).toBe('January 2027');
    const { inView } = card.element._year._view._columns;
    expect(inView.map(({ month }: { month: number }) => month)).toContain(0);
  });

  it('is no choice of layout: the device goes on remembering Year', async () => {
    const card = await cardWithDays(PICKED);
    await pick(card, 'Year');
    const kept = JSON.stringify(localStorage);
    await open(card, 'June 2026');
    expect([card.marked(), JSON.stringify(localStorage)]).toEqual(['Month', kept]);
    card.element.remove();
    const again = await cardWithDays(PICKED);
    expect([again.marked(), back(again)]).toEqual(['Year', undefined]);
  });

  const height = (card: Card) => card.root.querySelector<HTMLElement>('ha-card')!.style.height;
  /** A month opened out of a year that is so many pixels tall by itself. */
  const visited = async (px: number, rest: object = {}) => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(px);
    const card = await cardWithDays({ ...YEAR, card_height: 'auto', ...rest });
    const before = height(card);
    await open(card, 'March 2026');
    return { card, before, during: height(card) };
  };

  it('keeps the height the year had, which nobody gave the card, and has a day in it do so', async () => {
    const { card, before, during } = await visited(740);
    expect([before, during]).toEqual(['', '740px']);
    await card.pressDate(19);
    expect([card.day(), height(card)]).toEqual(['2026-03-19', '740px']);
    await card.key('Escape');
    expect([card.day(), height(card)]).toEqual([null, '740px']);
    await card.key('Escape');
    expect(card.marked()).toBe('Year');
  });

  it('is as tall as three events a day need where its year is low, by the year’s own cap', async () => {
    const { card, during } = await visited(528);
    expect(during).toBe('632px');
    // In the window as it is, so a tablet may be turned.
    const { maxHeight, minHeight } = card.root.querySelector<HTMLElement>('ha-card')!.style;
    expect([maxHeight, minHeight]).toEqual([expect.stringContaining('100svh'), '632px']);
  });

  it.each([{ card_height: '700px' }, { month: { card_height: '700px' } }])(
    'takes a height somebody gave, for the month alone too: %o',
    async (given) => {
      expect((await visited(528, given)).during).toBe('700px');
    },
  );

  it('is as tall as the panel its year filled, whichever way the screen is turned', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(1124);
    const card = await cardWithDays({ ...YEAR, card_height: 'auto' });
    (card.element as unknown as { layout: string }).layout = 'panel';
    await card.element.updateComplete;
    await open(card, 'March 2026');
    const { height, maxHeight } = card.root.querySelector<HTMLElement>('ha-card')!.style;
    expect([height, maxHeight]).toEqual([expect.stringContaining('100svh'), '']);
  });

  it('holds a day, which goes back to it first', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'March 2026');
    await card.pressDate(19);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'March']);
    await card.key('Escape');
    expect([card.day(), ...shows(card)]).toEqual([null, 'Month', 'March 2026', '2026']);
    await card.key('Escape');
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
  });

  it('stays where Month is picked, goes back by Year, and ends at any other view', async () => {
    const card = await cardWithDays({ ...PICKED, view: 'year' });
    await open(card, 'June 2026');
    await pick(card, 'Month');
    expect(shows(card)).toEqual(['Month', 'June 2026', '2026']);
    await pick(card, 'Year');
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
    await open(card, 'June 2026');
    await pick(card, 'Agenda');
    expect(shows(card)).toEqual(['Agenda', 'June 2026', undefined]);
    // Month is a view like any other from here, with nothing to go back to.
    await pick(card, 'Month');
    expect(shows(card)).toEqual(['Month', 'June 2026', undefined]);
  });

  it.each([
    ['a reset', (card: Card) => card.element._resetToConfiguration()],
    ['another title', (card: Card) => card.element.setConfig({ ...card.config, title: 'Home' })],
    ['editing', (card: Card) => void (card.element.editMode = true)],
    [
      'the return to the start',
      (card: Card) => card.element._returnToStart(new Set(['view']), false),
    ],
  ])('ends with %s, on the year', async (_name, end) => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    end(card);
    await card.settle();
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
    card.element.editMode = false;
    await card.settle();
    expect(card.marked()).toBe('Year');
  });
});

describe('a month opened out of Year and the browser’s Back', () => {
  let history: FakeHistory;
  const step = async (card: Card, steps: number) => {
    history.go(steps);
    await vi.advanceTimersByTimeAsync(25);
    await card.settle();
  };
  beforeEach(() => {
    history = fakeHistory();
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
      window.setTimeout(() => frame(performance.now()), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', (frame: number) => window.clearTimeout(frame));
  });
  afterEach(() => expect(history.trapped).toBe(0));

  it('leads back to the year though the month could not be drawn ahead of its events', async () => {
    const card = await cardWithDays(YEAR);
    const { index } = history;
    vi.spyOn(card.element._year, 'yearHolds').mockImplementation(() => {
      throw new Error('unreadable');
    });
    expect(() => card.element._visit.openMonth(new Date(2026, 5, 1), false)).toThrow('unreadable');
    await vi.advanceTimersByTimeAsync(20);
    await card.settle();
    expect([card.marked(), history.index]).toEqual(['Month', index + 1]);
    await step(card, -1);
    expect([card.marked(), back(card), history.index]).toEqual(['Year', undefined, index]);
  });

  it('closes one after the other, and opens them again on Forward', async () => {
    const card = await cardWithDays(YEAR);
    const { index } = history;
    await open(card, 'March 2026');
    await card.pressDate(19);
    expect(history.index).toBe(index + 2);
    // One step between Month and its day moves them (spec B §4.5); a step past Month does not.
    const relay = vi.spyOn(card.element._relay, 'begin');
    const between = () =>
      (relay.mock.calls as Array<[{ over: string; under: string; into: boolean }]>)
        .filter(([{ over }]) => over === 'month')
        .map(([{ into, over, under }]) => (into ? under : over));
    await step(card, -1);
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Month', '2026']);
    expect(between()).toEqual(['month']);
    await step(card, -1);
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
    await step(card, 1);
    expect(shows(card)).toEqual(['Month', 'March 2026', '2026']);
    await step(card, 1);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'March']);
    expect(between()).toEqual(['month', 'day']);
    relay.mockClear();
    const focus = vi.spyOn(card.element._month, 'takeFocusOn');
    await step(card, -2);
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Year', undefined]);
    await step(card, 2);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'March']);
    expect(focus).not.toHaveBeenCalled();
    expect(relay).not.toHaveBeenCalled();

    history.go(-1);
    history.go(-1);
    await vi.advanceTimersByTimeAsync(25);
    await card.settle();
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Year', undefined]);
    expect(focus).not.toHaveBeenCalled();
    expect(relay).not.toHaveBeenCalled();
  });

  it('comes back on Forward at the month last shown', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await step(card, -1);
    expect(focused(card)).toBe('July 2026');
    await step(card, 1);
    expect(shows(card)).toEqual(['Month', 'July 2026', '2026']);
  });

  it.each([
    ['its way back', (card: Card) => card.click('.day-way-back')],
    ['Escape', (card: Card) => card.key('Escape')],
    ['another view', (card: Card) => pick(card, 'Agenda')],
    ['editing', async (card: Card) => void (card.element.editMode = true)],
  ])('leaves no entry behind by %s', async (_name, leave) => {
    const card = await cardWithDays(YEAR);
    const { index } = history;
    await open(card, 'June 2026');
    expect(history.index).toBe(index + 1);
    await leave(card);
    await card.settle();
    await vi.advanceTimersByTimeAsync(20);
    expect(history.index).toBe(index);
  });
});

describe('a day opened out of Year', () => {
  it('shows at once what the year holds of a day, where it stays as the rest comes', async () => {
    const card = await cardWithDays(YEAR);
    // The year's own days are in, and the day's page is still to be asked for.
    EventUtils.clearPageStore();
    const answers = card.element.hass.callApi;
    const released: Array<() => void> = [];
    card.element.hass.callApi = async (...args: unknown[]) => {
      await new Promise<void>((resolve) => released.push(resolve));
      return answers(...args);
    };
    const drawn = () => [...card.root.querySelectorAll('.event')];
    const loads = () => card.root.querySelector('.day-loads') !== null;
    card.element._day.openDay(new Date(2026, 3, 8));
    await card.settle();
    const [held, ...others] = drawn();
    expect([held?.textContent, others.length]).toEqual([expect.stringContaining('Standup'), 0]);
    expect([loads(), card.root.querySelector('.day-empty')]).toEqual([true, null]);
    for (const go of released) go();
    await card.settle();
    expect([loads(), drawn()]).toEqual([false, [held]]);
  });

  it.each(['a day', 'a month'])(
    'replaces what the year held of %s a calendar at a time, once it has come in',
    async (what) => {
      const [anna, ben] = ['calendar.anna', 'calendar.ben'];
      const card = await cardWithDays({ ...YEAR, entities: [anna, ben] });
      EventUtils.clearPageStore();
      const waiting: Array<() => void> = [];
      const answers = new Map<string, unknown[]>();
      card.element.hass.callApi = async (_method: string, path: string) => {
        const id = path.includes(ben) ? ben : anna;
        await new Promise<void>((resolve) =>
          waiting.push(() => {
            if (answers.has(id)) resolve();
          }),
        );
        return answers.get(id);
      };
      const answer = async (id: string, ...titles: string[]) => {
        answers.set(
          id,
          titles.map((summary) => ({
            uid: summary,
            summary,
            start: { dateTime: new Date(2026, 3, 8, 12).toISOString() },
            end: { dateTime: new Date(2026, 3, 8, 13).toISOString() },
          })),
        );
        for (const go of waiting) go();
        await card.settle();
      };
      /** The day's events and whose they are, as the card has them. */
      const drawn = () =>
        card.element.events
          .filter(({ start }: { start: { dateTime?: string } }) =>
            start.dateTime?.startsWith('2026-04-08'),
          )
          .map((each: { _entityId: string; summary: string }) => [each._entityId, each.summary]);
      if (what === 'a day') card.element._day.openDay(new Date(2026, 3, 8));
      else card.element._visit.openMonth(new Date(2026, 3, 1), true);
      await card.settle();
      const held = [
        [anna, 'Standup'],
        [ben, 'Standup'],
      ];
      expect(drawn()).toEqual(held);
      const comesIn = holdView(card.element);
      await answer(ben, 'Dentist');
      await vi.advanceTimersByTimeAsync(100);
      expect(drawn()).toEqual(held);
      comesIn();
      await card.settle();
      // Anna's answer is still out.
      expect(drawn()).toEqual([held[0], [ben, 'Dentist']]);
      await answer(anna);
      expect(drawn()).toEqual([[ben, 'Dentist']]);
      expect(card.element.isLoading).toBe(false);
    },
  );

  it('draws a page turned to from one drawn ahead as its calendars answer', async () => {
    const [anna, ben] = ['calendar.anna', 'calendar.ben'];
    const card = await cardWithDays({ ...YEAR, entities: [anna, ben] });
    EventUtils.clearPageStore();
    const out: Array<(events: unknown[]) => void> = [];
    // Left out, they would hold the next test's same requests.
    onTestFinished(() => out.forEach((end) => end([])));
    card.element.hass.callApi = (_method: string, path: string) => {
      const from = new URLSearchParams(path.split('?')[1]).get('start')!;
      // June's page begins in May or June, and of it Anna alone answers.
      if (path.includes(ben) || from < '2026-05-15') {
        return new Promise((resolve) => out.push(resolve));
      }
      const at = (hour: number) => new Date(2026, 5, 10, hour).toISOString();
      return Promise.resolve([
        { uid: 'j', summary: 'Regatta', start: { dateTime: at(9) }, end: { dateTime: at(10) } },
      ]);
    };
    card.element._visit.openMonth(new Date(2026, 3, 1), true);
    await card.settle();
    expect([heading(card), card.element._pageAhead]).toEqual(['April 2026', true]);
    const next = '.date-navigation-segment[aria-label="Next"]';
    await card.click(next);
    await card.click(next);
    await vi.advanceTimersByTimeAsync(100);
    await card.settle();
    expect(heading(card)).toBe('June 2026');
    expect(card.element.isLoading).toBe(true);
    expect(card.root.querySelector('.content-container')!.textContent).toContain('Regatta');
  });

  it('takes back what the year held of a calendar that has nothing any more', async () => {
    const card = await cardWithDays({ ...YEAR, entities: ['calendar.anna', 'calendar.ben'] });
    EventUtils.clearPageStore();
    card.element.hass.callApi = (_method: string, path: string) =>
      path.includes('calendar.ben') ? new Promise(() => {}) : Promise.resolve([]);
    card.element._day.openDay(new Date(2026, 3, 8));
    await card.settle();
    await vi.advanceTimersByTimeAsync(100);
    await card.settle();
    expect(card.root.querySelectorAll('.event')).toHaveLength(1);
    expect(card.element._day.dayLoads).toBe(true);
  });
});
