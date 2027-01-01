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

/** The card's width, how wide each letter of the way back's name is, a week number, a forecast, an arrow and a chip. */
const layout = { card: 900, letter: 8, week: 30, weather: 60, arrow: 0, chip: 60 };
/** How much wider than an opened day's own mode the widest there is stands in each form, which the title keeps free. */
const wider = { full: 0, brief: 0, icon: 0 };

/** Everything in the heading's row besides its dates, in pixels: the arrows, and the button's forms. */
const NAVIGATION = 80;
const MODE = { full: 60, brief: 60, icon: 50 };
/** What stands at the row's sides. */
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
  if (classList.contains('title-arrow-probe')) return layout.arrow;
  if (parent?.classList.contains('mode-measure')) {
    const form = part.dataset.form as 'full';
    return MODE[form] + (parent.classList.contains('title-mode-measure') ? wider[form] : 0);
  }
  if (classList.contains('mode-button')) return MODE[part.dataset.form as 'full'];
  if (classList.contains('date-navigation')) return NAVIGATION;
  if (classList.contains('day-way-back')) {
    return classList.contains('brief') ? 36 : letters(part) * layout.letter + 41;
  }
  if (classList.contains('legend-chips')) {
    return part.children.length * (layout.chip + CHIP_GAP) - CHIP_GAP;
  }
  if (classList.contains('legend-chip')) return layout.chip;
  if (classList.contains('week-number')) return layout.week;
  if (classList.contains('weather')) return layout.weather;
  if (classList.contains('day-facts-date')) return letters(part) * 7;
  if (classList.contains('toolbar-month')) return 146;
  return undefined;
}

answerNullForFocusElsewhere();
beforeEach(() => {
  Object.assign(layout, { card: 900, letter: 8, week: 30, weather: 60, arrow: 0, chip: 60 });
  Object.assign(wider, { full: 0, brief: 0, icon: 0 });
  Object.assign(MODE, { full: 60, brief: 60, icon: 50 });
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
afterEach(async () => {
  vi.restoreAllMocks();
  await stopDays();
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
/**
 * How the row stands: the way back's words and form, the mode button, whether the controls are
 * tight, and whether they stand under the title.
 */
const row = (card: Card) => {
  const heading = card.root.querySelector('.toolbar-heading')!;
  expect(back(card).closest('.toolbar-heading')).not.toBeNull();
  expect(card.root.querySelectorAll('.day-way-back')).toHaveLength(1);
  return [
    back(card).classList.contains('brief') ? '‹' : back(card).textContent!.trim(),
    back(card).classList.contains('alone') ? 'alone' : '-',
    card.root.querySelector('.mode-button:not(.mode-measure *)') ? 'mode' : '-',
    heading.classList.contains('tight') ? 'tight' : '-',
    heading.classList.contains('wraps') ? 'under' : '-',
  ].join(' ');
};
/** The title Month draws at the card's width, which an opened day's title has to equal. */
const monthTitle = async (config: Record<string, unknown>, width: number) => {
  const card = await cardWithDays(config, width);
  await resize(card, width);
  return card.root.querySelector('.toolbar-month-text')!.textContent!.trim();
};
const title = (card: Card) => card.root.querySelector('.toolbar-month-text')!.textContent!.trim();
/**
 * Resizes a card through a range of widths, and says at which of them the row stands how: every tenth
 * pixel, and between two that differ each width at which it changes, and the one before.
 *
 * @param card - The card
 * @param range - The narrowest and the widest
 * @param look - Checks the row at a width and names how it stands
 * @returns The widths looked at, by that name
 */
async function walk(
  card: Card,
  [from, to]: readonly [number, number],
  look: (width: number) => string,
): Promise<Map<string, number[]>> {
  const found = new Map<number, string>();
  const at = async (width: number) => {
    if (!found.has(width)) {
      await resize(card, width);
      found.set(width, look(width));
    }
    return found.get(width)!;
  };
  const between = async (low: number, high: number): Promise<void> => {
    if ((await at(low)) === (await at(high)) || high - low < 2) return;
    const middle = Math.floor((low + high) / 2);
    await between(low, middle);
    await between(middle, high);
  };
  for (let low = from; low < to; low += 10) await between(low, Math.min(to, low + 10));
  const widths = new Map<string, number[]>();
  for (const [width, how] of found) widths.set(how, [...(widths.get(how) ?? []), width]);
  return widths;
}

describe('the way back from an opened day', () => {
  it('gives up its words, then its short month, then its line, and never the title’s form', async () => {
    const card = await open(TWO);
    const at = async (width: number) => {
      await resize(card, width);
      return `${row(card)} | ${title(card)}`;
    };
    const unlined = () => back(card).classList.contains('unlined');
    // The row holds the arrows, the mode button, the title's widest month, then the way back: its
    // words, the short month's, its arrow alone, that without the line after it, and last a row of its
    // own under the title.
    expect(await at(900)).toBe('March - mode - - | March 2026');
    expect(await at(491)).toBe('March - mode - - | March 2026');
    expect(await at(490)).toBe('Mar - mode - - | March 2026');
    expect(await at(443)).toBe('Mar - mode - - | March 2026');
    expect(await at(442)).toBe('‹ - mode - - | March 2026');
    expect(await at(414)).toBe('‹ - mode - - | March 2026');
    expect(unlined()).toBe(false);
    expect(await at(413)).toBe('‹ - mode - - | March 2026');
    expect(unlined()).toBe(true);
    expect(await at(393)).toBe('‹ - mode - - | March 2026');
    expect(await at(392)).toBe('‹ - mode - under | March 2026');
    expect(unlined()).toBe(false);
    expect(await at(349)).toBe('‹ - mode - under | March 2026');
    // Less than the month takes beside the button in words.
    expect(await at(348)).toBe('‹ - mode tight under | March 2026');
    expect(await at(260)).toBe('‹ - mode tight under | March 2026');
    // The title takes its short form where Month's does.
    expect(await at(259)).toBe('‹ - mode tight under | Mar 2026');
    expect(await at(200)).toBe('‹ - mode tight under | Mar 2026');
    expect(await at(199)).toBe('‹ - mode tight under | Mar 2026');
    // The other way, the same.
    expect(await at(442)).toBe('‹ - mode - - | March 2026');
    expect(await at(900)).toBe('March - mode - - | March 2026');
  });

  it.each([
    ['as wide as the widest', { full: 0, brief: 0, icon: 0 }],
    ['narrower than others, which the title shortens', { full: 104.1, brief: 40.4, icon: 4 }],
  ])(
    'never stands beside a title it cuts, nor again on a narrower card, by a mode %s',
    async (_mode, than) => {
      Object.assign(wider, than);
      layout.arrow = 28.8;
      const card = await open({ ...TWO, show_week_numbers: 'iso' });
      const seen = await walk(card, [300, 520], (width) => {
        const [form] = title(card).split(' ');
        const { classList, textContent } = back(card);
        const how = [form, row(card), classList.contains('unlined') ? 'unlined' : '-'].join(' ');
        if (how.includes('under')) return how;
        // As the stylesheet lays it out: the widest month, its picker's arrow, the way back with the line
        // after it or the gap alone, the mode button, the arrows with the gap before them, and what the week number may take.
        const taken =
          (form === 'March' ? 'September 2026' : 'Sep 2026').length * 10 +
          36 +
          24 +
          (classList.contains('brief') ? 36 : textContent!.trim().length * layout.letter + 41) +
          (classList.contains('unlined') ? 8 : 29) +
          MODE.full +
          8 +
          NAVIGATION +
          parseFloat(card.root.querySelector<HTMLElement>('.day-facts')!.style.maxWidth);
        expect(taken, `${width} ${how}`).toBeLessThanOrEqual(width);
        return how;
      });
      const [beside, under] = [false, true].map((isUnder) => {
        const of = new Map<string, number[]>();
        for (const [how, widths] of seen) {
          const [form] = how.split(' ');
          if (how.includes('under') === isUnder) of.set(form, [...(of.get(form) ?? []), ...widths]);
        }
        return of;
      });
      // On a narrower card only a shorter title makes room for it.
      for (const [form, widths] of beside) {
        expect(Math.min(...widths), form).toBeGreaterThan(Math.max(0, ...(under.get(form) ?? [])));
      }
      expect([beside.size > 0, under.has('Mar')]).toEqual([true, true]);
    },
  );

  it('has the mode button give up words for the way back, and its name before the month is cut', async () => {
    Object.assign(MODE, { full: 130, brief: 90, icon: 40 });
    layout.arrow = 28.8;
    const card = await open(TWO);
    const seen = await walk(card, [280, 440], (width) => {
      const button = card.root.querySelector<HTMLElement>('.mode-button:not(.mode-measure *)')!;
      const form = button.dataset.form as keyof typeof MODE;
      const isUnder = row(card).includes('under');
      const at = `${form} ${isUnder ? 'under' : 'beside'}`;
      if (!title(card).startsWith('Mar ')) return `long ${at}`;
      // The widest month, its picker's arrow, the button, and the arrows with the gap before them. The
      // row closes up by 20px beside the button's pictogram.
      const shared = 'Sep 2026'.length * 10 + 36 + 24 + MODE[form] + 8 + NAVIGATION;
      const taken = shared + (isUnder ? 0 : 36 + 8) - (form === 'icon' ? 20 : 0);
      expect(taken, `${width} ${at}`).toBeLessThanOrEqual(width);
      return at;
    });
    const begins = [...seen].flatMap(([at, widths]) =>
      at.startsWith('long') ? [] : [[Math.min(...widths), at] as const],
    );
    expect(begins.sort(([a], [b]) => b - a).map(([from, at]) => `${at} from ${from}`)).toEqual([
      'brief beside from 363',
      'full under from 359',
      'brief under from 319',
      // So little is left of it there that the way back has room again.
      'icon beside from 313',
      'icon under from 280',
    ]);
  });

  it.each([900, 300])(
    'has the month’s name stand while a day of it opens from List and closes: %ipx',
    async (width) => {
      const card = await cardWithDays({ ...OPENS, view: 'agenda' }, width);
      await resize(card, width);
      const begin = vi.spyOn(card.element._relay, 'begin');
      const renamed = () => (begin.mock.lastCall![0] as { renames: boolean }).renames;
      for (const [day, isOther] of [
        [new Date(2026, 2, 19), false],
        [new Date(2026, 3, 2), true],
      ] as const) {
        expect(card.heading()).toBe(width === 900 ? 'March 2026' : 'Mar 2026March 2026');
        card.element._day.openDay(day);
        expect(renamed()).toBe(isOther);
        await card.settle();
        card.element._day.leaveDay();
        expect(renamed()).toBe(isOther);
        await card.settle();
      }
      expect(begin).toHaveBeenCalledTimes(4);
    },
  );

  it.each([900, 401, 330, 280, 250, 210])(
    'draws the title Month draws at the same width: %ipx',
    async (width) => {
      const card = await open(TWO);
      await resize(card, width);
      expect(title(card)).toBe(await monthTitle({ ...TWO }, width));
    },
  );

  it('keeps the row as it is from day to day where it wraps, so a second press on › lands', async () => {
    const card = await open(TWO);
    await resize(card, 280);
    const before = row(card);
    expect(before).toContain('under');
    const next = card.root.querySelector<HTMLElement>('.date-navigation button:last-child')!;
    const seen = new Set<string>();
    for (let turn = 0; turn < 8; turn++) {
      await card.clickOn(next);
      expect(next.isConnected).toBe(true);
      expect(row(card)).toBe(before);
      seen.add(card.root.querySelector('.content-container')!.getAttribute('aria-label')!);
    }
    expect(seen.size).toBe(8);
  });

  it('says its full name as its arrow alone, to a pointer too', async () => {
    const card = await open(TWO);
    expect([back(card).getAttribute('aria-label'), back(card).title]).toEqual(['Back, March', '']);
    await resize(card, 330);
    expect(back(card).className).toBe('day-way-back brief');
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
        forms.add(row(card).replace(/^(\S+)/, (said) => (said === '‹' ? said : 'words')));
      }
      expect([...forms]).toHaveLength(1);
      expect(card.heading()).toMatch(/^Jan(uary)? 2027$/);
    },
  );

  it('keeps the year of a day in another year at every width', async () => {
    const card = await open(TWO);
    card.element._day.slideToDay(new Date(2027, 0, 1));
    await card.settle();
    for (const width of [900, 470, 387, 330, 250, 200]) {
      await resize(card, width);
      expect(title(card), String(width)).toMatch(/^Jan(uary)? 2027$/);
    }
  });

  it('says the month in full where there is room, and short before anything else gives way to it', async () => {
    const card = await open(TWO);
    card.element._day.slideToDay(new Date(2026, 8, 24));
    await card.settle();
    const said = async (width: number) => {
      await resize(card, width);
      return [back(card).textContent!.trim(), card.heading()];
    };
    expect(await said(900)).toEqual(['September', 'September 2026']);
    expect(await said(470)).toEqual(['Sep', 'September 2026']);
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
        get: (from, key) => {
          if (element.matches('.day-way-back > span') && String(key) in drawn)
            return drawn[String(key)];
          const held: unknown = Reflect.get(from, key);
          return typeof held === 'function' ? held.bind(from) : held;
        },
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

  it('never takes the mode button’s place, which keeps focus', async () => {
    const card = await open(TWO);
    card.root.querySelector<HTMLElement>('.mode-button:not(.mode-measure *)')!.focus();
    const seen: string[] = [];
    for (const width of [384, 330, 280, 199]) {
      await resize(card, width);
      const now = card.root.querySelector<HTMLElement>('.mode-button:not(.mode-measure *)')!;
      expect(back(card).classList.contains('alone'), String(width)).toBe(false);
      seen.push(`${width} ${card.root.activeElement === now}`);
    }
    // Where the row wraps, the mode button is drawn anew under the title, and keeps focus there.
    expect(seen).toEqual(['384 true', '330 true', '280 true', '199 true']);
  });

  it('draws no line on a phone, where the row has no mode button', async () => {
    const card = await open({ ...OPENS, view: 'month' });
    await resize(card, 500);
    expect(row(card)).toBe('March alone - - -');
    await resize(card, 620);
    expect(row(card)).toBe('March - - - -');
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
  const fit = async (card: Card, width: number) => {
    await resize(card, width);
    // As a resize asks for it, a frame later.
    card.element._calendarFilter.scheduleLegendFit();
    await vi.advanceTimersByTimeAsync(50);
    await card.settle();
  };
  /** Whether the row leaves the week number its room. */
  const week = (card: Card) =>
    parseFloat(card.root.querySelector<HTMLElement>('.toolbar-facts .day-facts')!.style.maxWidth) >=
    layout.week + 10;

  it('has the chips scroll, then fold, before anything else gives way', async () => {
    const card = await open(chips(6, { show_week_numbers: 'iso' }));
    const at = async (width: number) => {
      await fit(card, width);
      return [strip(card), week(card), row(card)];
    };
    expect(await at(1000)).toEqual(['all', true, 'March - mode - -']);
    expect(await at(800)).toEqual(['scroll', true, 'March - mode - -']);
    expect(await at(600)).toEqual(['folded', true, 'March - mode - -']);
    // Folded, the facts give way before the way back's words, and both before the title's form.
    expect(await at(508)).toEqual(['folded', false, 'March - mode - -']);
    expect(title(card)).toBe('March 2026');
  });

  it.each([2, 3, 6])('shows %i chips from the width the row has room for them', async (count) => {
    layout.arrow = 24;
    const card = await open(chips(count));
    // The widest month, its picker's arrow, the chips, the way back, the mode button and the arrows.
    const taken = 176 + 24 + count * (CHIP + CHIP_GAP) - CHIP_GAP + MODE.full + 8 + NAVIGATION + 8;
    const needed = taken + card.element._wayBackRoom.lined;
    await fit(card, needed);
    expect(strip(card)).toBe('all');
    await fit(card, needed - 2);
    expect(strip(card)).not.toBe('all');
  });

  /** A forecast for some days, as it arrives. */
  const forecast = async (card: Card, ...days: string[]) => {
    const sunny = { icon: 'mdi:weather-sunny', condition: 'sunny', temperature: 25, templow: 15 };
    card.element.weatherForecasts = {
      daily: Object.fromEntries(days.map((day) => [day, sunny])),
      hourly: {},
    };
    await card.settle();
  };
  const WEATHER = { weather: { entity: 'weather.home', position: 'date' } };

  it.each([
    ['a week number', { show_week_numbers: 'iso' }, 40],
    ['a forecast', WEATHER, 70],
    ['both', { ...WEATHER, show_week_numbers: 'iso' }, 110],
  ])(
    'moves no chip from a day with a forecast to one without, beside %s',
    async (_, says, room) => {
      const card = await open(chips(6, says));
      await forecast(card, '2026-03-20', '2026-09-14');
      await fit(card, 900);
      const turnedTo = async (month: number, day: number) => {
        card.element._day.slideToDay(new Date(2026, month, day));
        await card.settle();
        return [
          strip(card),
          card.root.querySelector('.toolbar-title')!.getAttribute('style'),
          card.element._openedChipsRoom,
        ];
      };
      // The widest month, its picker's arrow, and all a day may say after them.
      const first = ['scroll', `min-inline-size: ${200 + room}px`, card.element._openedChipsRoom];
      const weather = () => card.root.querySelectorAll('.toolbar-facts .weather').length;
      const drawn: number[] = [];
      for (const [month, day] of [
        [2, 19],
        [2, 20],
        [2, 21],
        [2, 20],
        [8, 14],
        [4, 14],
        [8, 14],
        [2, 19],
      ]) {
        expect(await turnedTo(month, day)).toEqual(first);
        drawn.push(weather());
      }
      expect(drawn).toEqual('weather' in says ? [0, 1, 0, 1, 1, 0, 1, 0] : Array(8).fill(0));
    },
  );

  it('has room for every date of a second calendar, so none moves a chip', async () => {
    const card = await open(chips(6, { secondary_calendar: 'hebrew' }));
    await fit(card, 900);
    const room = card.element._openedChipsRoom;
    const copies = [...card.root.querySelectorAll('.facts-probe > .day-facts-date')];
    const widest = Math.max(...copies.map(letters));
    for (let day = 1; day <= 380; day += 9) {
      card.element._day.slideToDay(new Date(2026, 2, day));
      await card.settle();
      const date = card.root.querySelector('.toolbar-facts .day-facts-date')!;
      expect(letters(date)).toBeLessThanOrEqual(widest);
      expect(card.element._openedChipsRoom).toBe(room);
    }
  });

  it.each([
    ['fit', 3, 60, 900, 'all', 'all'],
    ['scroll', 6, 60, 900, 'scroll', 'all'],
    ['fold', 6, 60, 620, 'folded', 'scroll'],
    ['scroll as the month’s do', 6, 90, 880, 'scroll', 'scroll'],
    ['fold as the month’s do', 6, 90, 620, 'folded', 'folded'],
  ])(
    'opens a day again in one draw where its chips %s, and goes back in one',
    async (_, count, chip, width, day, month) => {
      Object.assign(layout, { card: width, chip });
      const card = await open(chips(count, { show_week_numbers: 'iso' }));
      const { element } = card;
      let draws = 0;
      const { updated } = element;
      element.updated = function (...args: unknown[]) {
        draws += 1;
        updated.apply(this, args);
      };
      const counted = async (act: () => Promise<unknown>) => {
        draws = 0;
        await act();
        return [draws, strip(card)];
      };
      const trip = async () => [
        await counted(() => card.clickOn(back(card))),
        await counted(() => card.pressDate(19)),
      ];
      // The first time, a day is drawn once more, as soon as its row is measured.
      await trip();
      expect(await trip()).toEqual([
        [1, month],
        [1, day],
      ]);
    },
  );

  it('draws a month’s chips as a new card does once another theme made them smaller', async () => {
    Object.assign(layout, { card: 620, chip: 90 });
    const card = await open(chips(6));
    layout.chip = 50;
    card.element.hass = { ...card.element.hass, themes: { darkMode: true } };
    await card.settle();
    await card.clickOn(back(card));
    const fresh = await cardWithDays(chips(6), 620);
    expect([strip(card), strip(fresh)]).toEqual(['scroll', 'scroll']);
  });

  it('measures what a day may say once, until a forecast comes in', async () => {
    const card = await open(chips(6, WEATHER));
    await forecast(card, '2026-03-20');
    const copies = () => card.root.querySelectorAll('.facts-probe > .weather');
    expect(copies()).toHaveLength(1);
    // A copy has no id, which the day's own has, and the icon's room in place of an icon.
    expect(copies()[0].id).toBe('');
    expect(copies()[0].querySelector('ha-icon')).toBeNull();
    const measured = card.element._factsRoom;
    for (const day of [20, 21, 22]) {
      card.element._day.slideToDay(new Date(2026, 2, day));
      await card.settle();
      expect(card.element._factsRoom).toBe(measured);
    }
    // Another theme may set the text larger, which nothing else the card reads may show.
    layout.weather = 90;
    card.element.hass = { ...card.element.hass, themes: { darkMode: true } };
    await card.settle();
    expect(card.element._factsRoom.px).toBe(100);
    await forecast(card, '2026-03-20', '2026-03-21');
    expect(copies()).toHaveLength(2);
    expect(card.element._factsRoom).not.toBe(measured);
  });

  it.each([
    [240, 'scroll'],
    // Spent twice, the room the date and the chips took cut the last chip off, with no way to it.
    [260, 'folded'],
  ])('fits the chips anew as a forecast %ipx wide comes in', async (width, form) => {
    layout.card = 974;
    const card = await open(chips(6, WEATHER));
    expect(strip(card)).toBe('all');
    layout.weather = width;
    await forecast(card, '2026-03-19');
    await fit(card, 974);
    expect(strip(card)).toBe(form);
    const room = parseFloat(
      card.root.querySelector<HTMLElement>('.toolbar-facts .day-facts')!.style.maxWidth,
    );
    expect(room).toBeGreaterThanOrEqual(width + 10);
  });
});

describe('Grid’s own day in the heading', () => {
  it('keeps its year, and turning over New Year never changes its controls', async () => {
    const config = { config_version: 8, view: 'time_grid', time_grid: { mode: 'day' } };
    const card = await cardWithDays(config, layout.card);
    const turnedTo = async (day: string) => {
      card.element._pages.goToPickedDate(day);
      await card.settle();
      const button = card.root.querySelector('.mode-button:not(.mode-measure *)')!;
      const { classList } = card.root.querySelector('.toolbar-heading')!;
      return {
        controls: [button.innerHTML, classList.contains('tight'), classList.contains('wraps')],
        says: card.heading()!,
      };
    };
    const said = new Set<string>();
    for (let width = 520; width >= 220; width -= 10) {
      await resize(card, width);
      const [last, first] = [await turnedTo('2026-12-31'), await turnedTo('2027-01-01')];
      expect([width, ...first.controls]).toEqual([width, ...last.controls]);
      expect(last.says).toMatch(/^Dec(ember)? 2026$/);
      said.add(first.says);
    }
    expect([...said]).toEqual(['January 2027', 'Jan 2027']);
  });
});

describe('the way back from a month opened out of Year', () => {
  it('draws the chips only where the month stands in full beside them', async () => {
    const card = await open({
      ...YEAR,
      entities: people(6),
      toolbar: { show: true, navigation: true, view_switcher: true, legend: 'chips' },
    });
    // The widest month, its picker's arrow, the chips, the way back and the arrows, with their gaps.
    const needed = 176 + 24 + (6 * (CHIP + CHIP_GAP) - CHIP_GAP) + (4 * 8 + 41) + NAVIGATION + 24;
    let first = 0;
    for (let width = 1000; width >= needed - 40; width -= 4) {
      await resize(card, width);
      card.element._calendarFilter.scheduleLegendFit();
      await vi.advanceTimersByTimeAsync(50);
      await card.settle();
      const { classList } = card.root.querySelector('.toolbar-heading')!;
      if (classList.contains('chips-shown') && !classList.contains('chips-scroll')) first = width;
    }
    expect(first).toBeGreaterThanOrEqual(needed);
    expect(first).toBeLessThan(needed + 40);
  });

  it('takes one draw each way, as does a day in between, where the row has room for all', async () => {
    const card = await cardWithDays({ ...YEAR, year: { mode: 'planner' } }, layout.card);
    const { element } = card;
    // The browser lays the whole card out for each draw, and nothing moves before the last of them.
    let draws = 0;
    const { updated } = element;
    element.updated = function (...args: unknown[]) {
      draws += 1;
      updated.apply(this, args);
    };
    const march = () =>
      [...card.root.querySelectorAll<HTMLElement>('.year-month-name')].find(
        (name) => name.getAttribute('aria-label') === 'March 2026',
      )!;
    const counted = async (act: () => Promise<unknown>) => {
      draws = 0;
      await act();
      return draws;
    };
    const trip = async () => [
      await counted(() => card.clickOn(march())),
      await counted(() => card.pressDate(19)),
      await counted(() => card.clickOn(back(card))),
      await counted(() => card.clickOn(back(card))),
    ];
    await trip();
    // A year draws the months further out once it rests.
    expect(await trip()).toEqual([1, 1, 1, 2]);
  });

  it('goes back in one draw on a narrow card too, whose heading was fitted before', async () => {
    const card = await cardWithDays({ ...OPENS, view: 'agenda' }, 300);
    await resize(card, 300);
    expect(card.heading()).toBe('Mar 2026March 2026');
    for (const day of [19, 20]) {
      card.element._day.openDay(new Date(2026, 2, day));
      await card.settle();
      const draws = vi.spyOn(card.element, 'updated');
      card.element._day.leaveDay();
      await card.settle();
      expect(draws).toHaveBeenCalledTimes(1);
      draws.mockRestore();
      expect(card.heading()).toBe('Mar 2026March 2026');
    }
  });

  it('follows the same rule in the same place', async () => {
    const card = await open(YEAR);
    const forms = new Set<string>();
    for (const width of [900, 600, 420, 390, 360, 320, 300, 280, 250]) {
      await resize(card, width);
      forms.add(row(card).split(' ').slice(0, 2).join(' '));
      expect(back(card).getAttribute('aria-label')).toBe('Back, 2026');
      expect(back(card).textContent!.trim()).toBe('2026');
    }
    // No mode button: the way back stands alone below a phone's width, and gives up its words last.
    expect([...forms]).toEqual(['2026 -', '2026 alone', '‹ alone']);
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
