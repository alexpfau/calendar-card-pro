/**
 * Where the way back from an opened day or month stands (backlog item 1012): a button in the heading's
 * row at every width, laid out here by letters, so that what decides is what the card measures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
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

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/** The card's width, and how wide each letter of the way back's name is. */
const layout = { card: 900, letter: 8, week: 30 };

/** Everything in the heading's row besides its dates, in pixels: the arrows, and the button's forms. */
const NAVIGATION = 80;
const MODE = { full: 60, brief: 60, icon: 50 } as const;
/** The widest short date with its caret, and what stands at the row's sides. */
const LINE = 146;
const CHIP = 60;
const CHIP_GAP = 5;

const letters = (part: Element) => part.textContent!.trim().length;

/** How wide a part is laid out, or undefined for one no test here reads. */
function widthOf(part: HTMLElement): number | undefined {
  const { classList, parentElement: parent } = part;
  if (part.localName === 'calendar-card-pro-dev') return layout.card;
  if (part.matches('.toolbar-heading, .header-container, .todo-title-row')) return layout.card;
  if (classList.contains('toolbar-month-probe')) {
    return Math.max(...[...part.children].map((each) => letters(each) * 10)) + 36;
  }
  if (parent?.classList.contains('toolbar-month-probe')) return letters(part) * 10;
  if (parent?.classList.contains('mode-measure')) return MODE[part.dataset.form as 'full'];
  if (classList.contains('mode-button')) return MODE[part.dataset.form as 'full'];
  if (classList.contains('date-navigation')) return NAVIGATION;
  if (classList.contains('day-way-back')) {
    return classList.contains('brief') ? 36 : letters(part) * layout.letter + 41;
  }
  if (classList.contains('legend-chips')) {
    return part.children.length * (CHIP + CHIP_GAP) - CHIP_GAP;
  }
  if (classList.contains('legend-chip')) return CHIP;
  if (classList.contains('week-number')) return layout.week;
  if (classList.contains('toolbar-month')) return 146;
  return undefined;
}

answerNullForFocusElsewhere();
beforeEach(() => {
  Object.assign(layout, { card: 900, letter: 8, week: 30 });
  startDays();
  const proto = HTMLElement.prototype;
  const rect = proto.getBoundingClientRect;
  vi.spyOn(proto, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = widthOf(this);
    return width === undefined ? rect.call(this) : new DOMRect(0, 0, width, 40);
  });
  // Whatever else is asked is wide enough for the year's months to have names.
  vi.spyOn(proto, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return widthOf(this) ?? 900;
  });
  vi.spyOn(proto, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.matches('.day-way-back > span') ? letters(this) * layout.letter : 0;
  });
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
    return new DOMRect(0, 0, this.toString().trim().length * 12, 32);
  });
  const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
  setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(() => {
  vi.restoreAllMocks();
  stopDays();
});

const LAYOUTS = { views: ['agenda', 'grid', 'month', 'year'] };
const OPENS = { ...LAYOUTS, day_tap_action: { action: 'open-day' } };
const people = (count: number) =>
  ['anna', 'ben', 'mia', 'leo', 'tom', 'eva']
    .slice(0, count)
    .map((who) => ({ entity: `calendar.${who}`, lane: who }));
/** Two people, so an opened day has the switch that gives each a lane, and with it a mode button. */
const TWO = { ...OPENS, view: 'month', entities: people(2) };
const YEAR = { ...OPENS, view: 'year' };

/** A day opened over the layout, or a month out of Year, on a wide card. */
const open = async (config: Record<string, unknown>): Promise<Card> => {
  const card = await cardWithDays(config, layout.card);
  if (config.view !== 'year') {
    await card.pressDate(19);
  } else {
    const names = [...card.root.querySelectorAll<HTMLElement>('.year-month-name')];
    await card.clickOn(names.find((name) => name.textContent!.includes('Jun'))!);
  }
  return card;
};
const back = (card: Card) => card.root.querySelector<HTMLElement>('.day-way-back')!;
const resize = async (card: Card, width: number) => {
  layout.card = width;
  card.element._syncToolbarLabels(width);
  await card.settle();
};
/** How the row stands: the button's form, the mode button, and whether the controls are under the date. */
const row = (card: Card) => {
  const heading = card.root.querySelector('.toolbar-heading')!;
  expect(back(card).matches('.toolbar-heading-end > :first-child')).toBe(true);
  expect(card.root.querySelectorAll('.day-way-back')).toHaveLength(1);
  return [
    back(card).className.replace('day-way-back', '').trim(),
    card.root.querySelector('.mode-button:not(.mode-measure *)') ? 'mode' : '-',
    heading.classList.contains('tight') ? 'tight' : '-',
    heading.classList.contains('wraps') ? 'under' : '-',
  ].join(' ');
};

describe('the way back from an opened day', () => {
  it('is a button in the heading’s row at every width, its words giving way last', async () => {
    const card = await open(TWO);
    const at = async (width: number) => {
      await resize(card, width);
      return row(card);
    };
    // The widest short date takes 146, the arrows 80, the mode button 68 and the words 73, a short
    // month as every other that leads out of Month here, or 94 with the line that sets them off; the
    // arrow alone takes 44.
    expect(await at(900)).toBe(' mode - -');
    expect(await at(388)).toBe(' mode - -');
    expect(await at(387)).toBe('alone - - -');
    expect(await at(299)).toBe('alone - - -');
    expect(await at(298)).toBe('alone - tight -');
    expect(await at(279)).toBe('alone - tight -');
    expect(await at(278)).toBe('alone brief - - -');
    expect(await at(269)).toBe('alone brief - tight -');
    expect(await at(250)).toBe('alone brief - tight -');
    // Not even the arrow fits: the controls stand under the date, which has room for the words.
    expect(await at(249)).toBe('alone - - under');
    // The other way, the same.
    expect(await at(278)).toBe('alone brief - - -');
    expect(await at(900)).toBe(' mode - -');
  });

  it('keeps two lines for every day where the widest needs them, so a second press on › lands', async () => {
    // Backlog item 1012: at 320px with text twice as large, Wednesday took two lines and Thursday one.
    const card = await open(TWO);
    const heading = () => card.root.querySelector('.toolbar-heading')!;
    const kept = async (width: number) => {
      await resize(card, width);
      return heading().classList.contains('two-lines');
    };
    expect([await kept(249), await kept(LINE), await kept(LINE - 1)]).toEqual([false, false, true]);

    const seen = new Set<string>();
    const next = card.root.querySelector<HTMLElement>('.date-navigation button:last-child')!;
    for (let turn = 0; turn < 8; turn++) {
      await card.clickOn(next);
      expect(next.isConnected).toBe(true);
      expect(row(card)).toContain('under');
      expect(heading().classList.contains('two-lines')).toBe(true);
      seen.add(card.heading()!);
    }
    expect(seen.size).toBe(8);
  });

  it('says its full name as its arrow alone, to a pointer too', async () => {
    const card = await open(TWO);
    expect([back(card).getAttribute('aria-label'), back(card).title]).toEqual(['Back, March', '']);
    await resize(card, 275);
    expect(back(card).className).toBe('day-way-back alone brief');
    expect([back(card).getAttribute('aria-label'), back(card).title]).toEqual([
      'Back, March',
      'Back, March',
    ]);
  });

  it('leaves the title its line and never takes its place', async () => {
    const card = await open({ ...TWO, title: 'Family' });
    for (const width of [900, 390, 300, 240]) {
      await resize(card, width);
      row(card);
      expect(card.root.querySelector('.toolbar-identity > .card-header')!.textContent).toBe(
        'Family',
      );
    }
  });

  it.each([260, 280, 300, 350, 420, 460])(
    'stands still and stays as it is from day to day and over New Year: %ipx',
    async (width) => {
      const card = await open(TWO);
      await resize(card, width);
      const forms = new Set<string>();
      for (const [month, day] of [
        [2, 19],
        [2, 20],
        [8, 23],
        [11, 31],
        [12, 1],
        [12, 2],
      ]) {
        card.element._day.slideToDay(new Date(2026, month, day));
        await card.settle();
        forms.add(row(card));
      }
      expect([...forms]).toHaveLength(1);
      expect(card.heading()).toMatch(/^Sat, Jan 2/);
    },
  );

  it('has a day of another year leave out its year before anything else gives way', async () => {
    const card = await open(TWO);
    card.element._day.slideToDay(new Date(2027, 0, 1));
    await card.settle();
    const drawn = () =>
      card.root.querySelector('.toolbar-month-text [aria-hidden]')?.textContent?.trim();
    await resize(card, 470);
    expect([row(card), drawn()]).toEqual([' mode - -', 'Fri, Jan 1, 2027']);
    for (const width of [434, 387, 330]) {
      await resize(card, width);
      expect(drawn(), String(width)).toBe('Fri, Jan 1');
    }
    expect(card.root.querySelector('.toolbar-month-button')!.getAttribute('title')).toContain(
      '2027',
    );
  });

  it('says the month in full where there is room, and short before anything gives way to it', async () => {
    const card = await open(TWO);
    const said = async (width: number) => {
      await resize(card, width);
      return [back(card).textContent!.trim(), card.heading()];
    };
    card.element._day.slideToDay(new Date(2026, 8, 24));
    await card.settle();
    expect(await said(900)).toEqual(['September', 'Thursday, September 24']);
    expect(await said(530)).toEqual(['Sep', 'Thursday, September 24']);
    expect(back(card).getAttribute('aria-label')).toBe('Back, September');
  });

  it('keeps the widest month’s room before a narrower one, measured at the size the button is drawn in', async () => {
    const pen = { font: '', measureText: (text: string) => ({ width: text.length * 8 }) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      ...asked: unknown[]
    ) => (asked.length === 1 ? pen : null)) as never);
    const { getComputedStyle: styleOf } = window;
    // As an element with figures of one width has it: no shorthand.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = styleOf(element);
      const drawn: Record<string, string> = { fontWeight: '500', fontSize: '14px', font: '' };
      return new Proxy(style, {
        get: (from, key) =>
          element.matches('.day-way-back > span') && String(key) in drawn
            ? drawn[String(key)]
            : typeof from[key as never] === 'function'
              ? (from[key as never] as () => unknown).bind(from)
              : from[key as never],
      });
    });
    const card = await open(TWO);
    const taken: number[] = [];
    for (const month of [8, 11, 0, 4]) {
      card.element._day.slideToDay(new Date(2027, month, 14));
      await card.settle();
      taken.push(
        back(card).textContent!.trim().length * 8 +
          parseFloat(back(card).style.marginInlineStart || '0'),
      );
    }
    expect(pen.font).toMatch(/^500 14px /);
    expect(taken).toEqual(Array(4).fill('September'.length * 8));
  });

  it('takes focus from the mode button as it takes its place', async () => {
    const card = await open(TWO);
    card.root.querySelector<HTMLElement>('.mode-button:not(.mode-measure *)')!.focus();
    await resize(card, 384);
    expect(back(card).className).toBe('day-way-back alone');
    expect(card.root.activeElement).toBe(back(card));
  });

  it('draws no line on a phone, whether or not the row had a mode button', async () => {
    const card = await open({ ...OPENS, view: 'month' });
    await resize(card, 500);
    expect(row(card)).toBe('alone - - -');
    await resize(card, 620);
    expect(row(card)).toBe(' - - -');
  });
});

describe('beside the filter’s chips', () => {
  const chips = (count: number, over: Record<string, unknown> = {}) => ({
    ...OPENS,
    view: 'month',
    entities: people(count),
    toolbar: { show: true, navigation: true, view_switcher: true, legend: 'chips' },
    ...over,
  });
  const strip = (card: Card) => {
    const heading = card.root.querySelector('.toolbar-heading')!;
    if (!heading.classList.contains('chips-shown')) return 'folded';
    return heading.classList.contains('chips-scroll') ? 'scroll' : 'all';
  };

  it('has the chips scroll, then fold, before anything else gives way', async () => {
    const card = await open(chips(6));
    const at = async (width: number) => {
      await resize(card, width);
      // As a resize asks for it, a frame later.
      card.element._calendarFilter.scheduleLegendFit();
      await vi.advanceTimersByTimeAsync(50);
      await card.settle();
      return [row(card), strip(card)];
    };
    expect(await at(1100)).toEqual([' mode - -', 'all']);
    // Before the mode button goes, which stays for as long as the row holds it without them.
    expect(await at(700)).toEqual([' mode - -', 'scroll']);
    expect(await at(560)).toEqual([' mode - -', 'folded']);
    expect(await at(384)).toEqual(['alone - - -', 'folded']);
  });

  /** Whether the date is in full, and whether the row leaves the week number its room. */
  const date = (card: Card) => [
    /^Thursday/.test(card.root.querySelector('.toolbar-month-text')!.textContent!.trim()),
    parseFloat(card.root.querySelector<HTMLElement>('.day-facts')!.style.maxWidth) >=
      layout.week + 10,
  ];

  it('gives way in one order, and nothing comes back in a narrower row', async () => {
    const card = await open(chips(6, { show_week_numbers: 'iso' }));
    const seen: string[] = [];
    for (const width of [1180, 940, 820, 660, 420, 380, 260]) {
      await resize(card, width);
      card.element._calendarFilter.scheduleLegendFit();
      await vi.advanceTimersByTimeAsync(50);
      await card.settle();
      const [long, week] = date(card);
      const at = [
        long ? 'long' : 'short',
        strip(card),
        week ? 'week' : '-',
        ...row(card).split(' ').slice(0, -2),
      ].join(' ');
      seen.push(at);
    }
    expect(seen).toEqual([
      'long all week  mode',
      'short all week  mode',
      'short scroll week  mode',
      'short folded week  mode',
      'short folded -  mode',
      'short folded - alone -',
      'short folded - alone brief -',
    ]);
  });

  it('fits the date and the chips anew as a forecast comes in beside the date', async () => {
    // Spent twice, the room the date and the chips took cut the last chip off, with no way to it.
    layout.card = 974;
    const card = await open(chips(6, { show_week_numbers: 'iso' }));
    expect([...date(card), strip(card)]).toEqual([true, true, 'all']);
    layout.week = 60;
    card.element.requestUpdate();
    await card.settle();
    expect([...date(card), strip(card)]).toEqual([false, true, 'all']);
    layout.week = 260;
    card.element.requestUpdate();
    await card.settle();
    expect([...date(card), strip(card)]).toEqual([false, true, 'scroll']);
  });
});

describe('Grid’s own day in the heading', () => {
  it('leaves out its year before the mode button gives up anything, so turning never changes that', async () => {
    const config = { config_version: 8, view: 'time_grid', time_grid: { mode: 'day' } };
    const card = await cardWithDays(config, layout.card);
    const turnedTo = async (day: string) => {
      card.element._pages.goToPickedDate(day);
      await card.settle();
      const button = card.root.querySelector('.mode-button:not(.mode-measure *)')!;
      const { classList } = card.root.querySelector('.toolbar-heading')!;
      return {
        controls: [button.innerHTML, classList.contains('tight'), classList.contains('wraps')],
        says:
          card.heading()!.replace(/Friday, January 1, 2027$|Thursday, December 31$/, '') || 'all',
      };
    };
    const said: string[] = [];
    const whole = (await turnedTo('2026-12-31')).controls;
    for (let width = 520; width >= 220; width -= 5) {
      await resize(card, width);
      const [last, first] = [await turnedTo('2026-12-31'), await turnedTo('2027-01-01')];
      expect([width, ...first.controls]).toEqual([width, ...last.controls]);
      if (first.says !== 'Fri, Jan 1')
        expect([width, ...first.controls]).toEqual([width, ...whole]);
      said.push(first.says);
    }
    expect([...new Set(said)]).toEqual(['all', 'Fri, Jan 1, 2027', 'Fri, Jan 1']);
  });
});

describe('the way back from a month opened out of Year', () => {
  it('follows the same rule in the same place', async () => {
    const card = await open(YEAR);
    const forms = new Set<string>();
    for (const width of [900, 600, 420, 390, 360, 320, 300, 280, 250]) {
      await resize(card, width);
      forms.add(row(card).split(' ').slice(0, -3).join(' '));
      expect(back(card).getAttribute('aria-label')).toBe('Back, 2026');
      expect(back(card).textContent!.trim()).toBe('2026');
    }
    expect([...forms]).toEqual(['', 'alone', 'alone brief']);
  });
});

describe('without a toolbar', () => {
  const bare = (title?: string) => ({ ...TWO, toolbar: { show: false }, ...(title && { title }) });

  it.each([900, 390, 320])('is a button at the end of the title’s line: %ipx', async (width) => {
    const card = await open(bare('Family'));
    await resize(card, width);
    expect(back(card).matches('.header-container > .card-header + .day-way-back')).toBe(true);
    expect(back(card).className).toBe('day-way-back alone');
  });

  it('gives up its words before the title a line', async () => {
    const card = await open(bare('Family Calendar'));
    await resize(card, 220);
    expect(back(card).className).toBe('day-way-back alone brief');
    expect(card.root.querySelector<HTMLElement>('.card-header')!.style.whiteSpace).toBe('');
    await resize(card, 390);
    expect(back(card).className).toBe('day-way-back alone');
  });

  it('has a line of its own where the card has no title', async () => {
    const card = await open(bare());
    await resize(card, 320);
    expect(back(card).matches('.card-header-placeholder + .day-way-back')).toBe(true);
    expect(back(card).className).toBe('day-way-back alone');
  });
});
