/** A month opened out of Year: a visit with the way back an opened day has (`opened-month.ts`). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type FakeHistory, fakeHistory } from './helpers/fake-history';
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

answerNullForFocusElsewhere();
beforeEach(() => {
  startDays();
  // Wide enough for the year's months to have names.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
  const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
  setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(() => {
  vi.restoreAllMocks();
  stopDays();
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
/** The heading as it is said, whichever form of the month is drawn. */
const heading = (card: Card) => card.heading()!.match(/[A-Z][a-z]+ \d{4}$/)?.[0];
/** What the card shows: the layout marked, its heading and where the way back leads. */
const shows = (card: Card) => [card.marked(), heading(card), back(card)];

describe('a month opened out of Year', () => {
  it('is Month with a way back, which leads to the year as it stood', async () => {
    const card = await cardWithDays(YEAR);
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    area.scrollTop = 120;
    await open(card, 'June 2026');
    expect(shows(card)).toEqual(['Month', 'June 2026', 'Year']);
    expect(card.root.querySelector('.day-way-back')!.getAttribute('aria-label')).toBe('Back, Year');
    await card.click('.day-way-back');
    expect([card.marked(), back(card), focused(card)]).toEqual(['Year', undefined, 'June 2026']);
    expect(card.root.querySelector('.content-container')!.scrollTop).toBe(120);
    expect(card.element._pages.pageRequested).toBeNull();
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

  it('goes back to the month turned to since, in its year', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'December 2026');
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    expect(heading(card)).toBe('January 2027');
    await card.click('.day-way-back');
    expect([card.marked(), focused(card)]).toEqual(['Year', 'January 2027']);
  });

  it('goes back to the year of the weeks turned to since, where Month shows the coming weeks', async () => {
    const card = await cardWithDays({ ...YEAR, month: { mode: 'weeks' } });
    await open(card, 'December 2026');
    await card.click('.day-way-back');
    expect(focused(card)).toBe('December 2026');
    await open(card, 'December 2026');
    for (let turn = 0; turn < 2; turn += 1) {
      await card.click('.date-navigation-segment[aria-label^="Next"]');
    }
    const weeks = heading(card)!;
    expect(weeks).toMatch(/2027$/);
    await card.click('.day-way-back');
    expect([card.marked(), focused(card)]).toEqual(['Year', weeks]);
  });

  it('leads back to months side by side: as they stood, or with the month turned to in view', async () => {
    const card = await cardWithDays({ ...YEAR, year: { mode: 'month_columns' } });
    const next = '.date-navigation-segment[aria-label^="Next"]';
    await card.click(next);
    const stood = card.heading();
    expect(stood).toContain('Aug – Dec 2026');
    await open(card, 'December 2026');
    expect(shows(card)).toEqual(['Month', 'December 2026', 'Year']);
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

  it('holds a day, which goes back to it first', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'March 2026');
    await card.pressDate(19);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'Month']);
    await card.key('Escape');
    expect([card.day(), ...shows(card)]).toEqual([null, 'Month', 'March 2026', 'Year']);
    await card.key('Escape');
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
  });

  it('stays where Month is picked, goes back by Year, and ends at any other view', async () => {
    const card = await cardWithDays({ ...PICKED, view: 'year' });
    await open(card, 'June 2026');
    await pick(card, 'Month');
    expect(shows(card)).toEqual(['Month', 'June 2026', 'Year']);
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

describe('where the way back stands', () => {
  /** A layout's measurements: the date in full from 600px, in its short form from 400. */
  const measured = async (card: Card, px = 110) => {
    const { element } = card;
    // Nothing has a size here, so the card's own reading of it stays out.
    element._syncMonthFit = () => undefined;
    element._monthFit = {
      signature: element._monthFitSignature(),
      fullFromPx: 600,
      fits: [600, 400, 380, 330, 280],
    };
    element._wayBackRoom = { name: element._wayBackName, px };
    element.requestUpdate();
    await card.settle();
  };
  const at = async (card: Card, width: number) => {
    card.element._syncToolbarLabels(width);
    await card.settle();
    const button = card.root.querySelector('.day-way-back')!;
    const inRow = button.matches('.toolbar-heading-end > .in-row:first-child');
    expect(button.matches('.toolbar-identity > :first-child')).toBe(!inRow);
    return inRow;
  };

  it('is in the row of ‹ ⌂ › where the short date keeps its room, the title over the date', async () => {
    const card = await cardWithDays({ ...YEAR, view: 'month', title: 'Family' });
    await card.pressDate(19);
    await measured(card);
    // Drawn from what a resize alone hears of: the button, then the date in full beside it.
    for (const [width, inRow] of [
      [900, true],
      [700, true],
      [520, true],
      [500, false],
      [620, true],
    ] as const) {
      expect(await at(card, width), String(width)).toBe(inRow);
      expect(card.root.querySelector('.toolbar-identity > .card-header') !== null).toBe(inRow);
    }
  });

  it('gives the date the short form for it before leaving the row', async () => {
    const card = await cardWithDays({ ...YEAR, view: 'month' });
    await card.pressDate(19);
    await measured(card);
    await at(card, 720);
    expect(card.heading()).toBe('Thursday, March 19');
    await at(card, 700);
    expect(card.heading()).toContain('Thu, Mar 19');
    await at(card, 500);
    expect(card.heading()).toContain('Thu, Mar 19');
  });

  it('keeps focus as it moves between the two', async () => {
    const card = await cardWithDays({ ...YEAR, view: 'month' });
    await card.pressDate(19);
    await measured(card);
    for (const width of [900, 500, 900]) {
      await at(card, width);
      const button = card.root.querySelector<HTMLElement>('.day-way-back')!;
      if (width === 900) button.focus();
      expect(card.root.activeElement, String(width)).toBe(button);
    }
  });

  it('leaves the buttons after it, and focus on them, as they are', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    await measured(card);
    const next = () => card.root.querySelector<HTMLElement>('[aria-label^="Next"]')!;
    const mode = () => card.root.querySelector<HTMLElement>('.mode-button')!;
    const [button, menu] = [next(), mode()];
    menu.focus();
    // As a mode picked says another word, whose width is yet to be read.
    for (const width of [900, 500, 900]) {
      await at(card, width);
      expect([next(), mode(), card.root.activeElement]).toEqual([button, menu, menu]);
      expect([next() === button, mode() === menu], String(width)).toEqual([true, true]);
    }
  });

  /** What the row holds at a width, once the date is measured without the mode button as well. */
  const phone = async (card: Card) => {
    await measured(card);
    card.element._monthFit.alone = [520, 200];
    return async (width: number) => {
      card.element.requestUpdate();
      await at(card, width);
      const button = card.root.querySelector('.day-way-back')!;
      return [
        button.className.replace('day-way-back', '').trim(),
        card.root.querySelector('.mode-button') !== null,
        card.root.querySelector('.toolbar-heading')!.classList.contains('tight'),
      ];
    };
  };

  /** Two people, so an opened day has the switch that gives each a lane. */
  const TWO = {
    ...YEAR,
    view: 'month',
    entities: ['anna', 'ben'].map((who) => ({ entity: `calendar.${who}`, lane: who })),
  };

  it.each([
    ['a day', TWO, (card: Card) => card.pressDate(19)],
    ['a month', YEAR, (card: Card) => open(card, 'June 2026')],
  ])('takes the mode button’s place on a phone, over %s', async (_name, config, press) => {
    const card = await cardWithDays(config);
    await press(card);
    const row = await phone(card);
    // 200 for the date and 110 for itself, less the line that sets it off from the mode button.
    card.element._wayBackRoom = { ...card.element._wayBackRoom, px: 150 };
    expect(await row(560)).toEqual(['in-row', true, false]);
    expect(await row(540)).toEqual(['in-row alone', false, false]);
    expect(await row(330)).toEqual(['in-row alone', false, false]);
    // The spacing closes up first, and at 320px it goes back over the heading whatever would fit.
    card.element._wayBackRoom = { ...card.element._wayBackRoom, px: 160 };
    expect(await row(330)).toEqual(['in-row alone', false, true]);
    expect((await row(320)).slice(0, 2)).toEqual(['', true]);
    expect(card.root.querySelector('.day-way-back')!.getAttribute('aria-label')).toMatch(
      /^Back, (Month|Year)$/,
    );
  });

  it('takes focus from the mode button as it takes its place', async () => {
    const card = await cardWithDays(TWO);
    await card.pressDate(19);
    const row = await phone(card);
    await row(900);
    card.root.querySelector<HTMLElement>('.mode-button')!.focus();
    await row(400);
    const button = card.root.querySelector('.day-way-back');
    expect([button!.className, card.root.activeElement]).toEqual([
      'day-way-back in-row alone',
      button,
    ]);
  });

  it('stays without a line on a phone where the row has no mode button', async () => {
    const card = await cardWithDays({ ...YEAR, view: 'month' });
    await card.pressDate(19);
    const row = await phone(card);
    expect((await row(500))[0]).toBe('in-row alone');
    expect((await row(620))[0]).toBe('in-row');
  });

  it('leaves the row to the month in full beside the filter’s chips', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    await measured(card);
    const room = [710, 700, 520].map((width) => card.element._wayBackSpot(width)?.px ?? 0);
    // The chips themselves need a layout to be drawn in.
    card.element._chipsBeside = true;
    const besideChips = [710, 700, 520].map((width) => card.element._wayBackSpot(width)?.px ?? 0);
    expect([room, besideChips]).toEqual([
      [110, 110, 110],
      [110, 0, 0],
    ]);
  });

  it('is at the end of the title’s line on a wide card without a toolbar', async () => {
    const card = await cardWithDays({ ...YEAR, view: 'month', toolbar: { show: false } });
    await card.pressDate(19);
    const own = () => card.root.querySelector('.header-container > .day-way-back')!.className;
    expect(own()).toBe('day-way-back in-row');
    card.element._syncToolbarLabels(500);
    await card.settle();
    expect(own()).toBe('day-way-back');
  });
});

describe('a month opened out of Year and the browser’s Back', () => {
  let history: FakeHistory;
  const step = async (card: Card, steps: number) => {
    history.go(steps);
    await vi.advanceTimersByTimeAsync(20);
    await card.settle();
  };
  beforeEach(() => {
    history = fakeHistory();
  });
  afterEach(() => expect(history.trapped).toBe(0));

  it('closes one after the other, and opens them again on Forward', async () => {
    const card = await cardWithDays(YEAR);
    const { index } = history;
    await open(card, 'March 2026');
    await card.pressDate(19);
    expect(history.index).toBe(index + 2);
    await step(card, -1);
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Month', 'Year']);
    await step(card, -1);
    expect([card.marked(), back(card)]).toEqual(['Year', undefined]);
    await step(card, 1);
    expect(shows(card)).toEqual(['Month', 'March 2026', 'Year']);
    await step(card, 1);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'Month']);
    await step(card, -2);
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Year', undefined]);
  });

  it('comes back on Forward at the month last shown', async () => {
    const card = await cardWithDays(YEAR);
    await open(card, 'June 2026');
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await step(card, -1);
    expect(focused(card)).toBe('July 2026');
    await step(card, 1);
    expect(shows(card)).toEqual(['Month', 'July 2026', 'Year']);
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
