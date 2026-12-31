/** A month opened out of Year: a visit with the way back an opened day has (`opened-month.ts`). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type FakeHistory, fakeHistory } from './helpers/fake-history';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import type { MonthDayMotion } from '../src/rendering/month-day-motion';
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
    const motion = card.element._dayMotion as MonthDayMotion;
    const days = vi.spyOn(motion, 'request');
    const between = () => days.mock.calls.map(([{ destination }]) => destination.route);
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
    days.mockClear();
    const gap = vi.spyOn(card.element._swipe, 'startGap');
    const visit = vi.spyOn(card.element._swipe, 'requestYearRoute');
    const focus = vi.spyOn(card.element._month, 'takeFocusOn');
    await step(card, -2);
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Year', undefined]);
    await step(card, 2);
    expect([card.day(), back(card)]).toEqual(['2026-03-19', 'March']);
    expect(gap).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(days).not.toHaveBeenCalled();
    expect(visit.mock.calls.map(([, eligible]) => eligible)).toEqual([false, false]);

    visit.mockClear();
    history.go(-1);
    history.go(-1);
    await vi.advanceTimersByTimeAsync(25);
    await card.settle();
    expect([card.day(), card.marked(), back(card)]).toEqual([null, 'Year', undefined]);
    expect(visit.mock.calls.map(([, eligible]) => eligible)).toEqual([false]);
    expect(gap).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(days).not.toHaveBeenCalled();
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

describe('a month opened out of Year and its motion', () => {
  /** An effect as the aperture is handed one, holding what it was asked and in which frame. */
  interface Effect {
    cancel: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    play: ReturnType<typeof vi.fn>;
    reverse: ReturnType<typeof vi.fn>;
    currentTime: number | null;
    startTime: number | null;
    finished: Promise<void>;
    /** The frame the aperture made it in, and the one it set its clock going in. */
    madeIn: number;
    startedIn?: number;
    finish: () => void;
  }
  let history: FakeHistory;
  let frames: number;
  let effects: Effect[];
  let layers: HTMLElement[];
  let frame: (callback: FrameRequestCallback) => number;

  beforeEach(() => {
    history = fakeHistory();
    frames = 0;
    effects = [];
    layers = [];
    frame = (callback) =>
      window.setTimeout(() => {
        frames += 1;
        callback(performance.now());
      }, 16);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frame(callback));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
    vi.stubGlobal(
      'Animation',
      class {
        reverse(): void {}
      },
    );
    Object.defineProperty(document, 'timeline', {
      configurable: true,
      get: () => ({ currentTime: performance.now() }),
    });
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: () => {
        let finish!: () => void;
        let startTime: number | null = null;
        const effect: Effect = {
          cancel: vi.fn(),
          pause: vi.fn(),
          play: vi.fn(),
          reverse: vi.fn(),
          currentTime: null,
          get startTime() {
            return startTime;
          },
          set startTime(value) {
            startTime = value;
            effect.startedIn = frames;
          },
          finished: new Promise<void>((done) => (finish = done)),
          madeIn: frames,
          finish: () => finish(),
        };
        effects.push(effect);
        return effect;
      },
    });
  });
  afterEach(() => {
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    delete (document as { timeline?: unknown }).timeline;
  });

  /** A card in Year whose aperture reads endpoints as a browser would lay them out. */
  const yearCard = async () => {
    const card = await cardWithDays(YEAR);
    const aperture = (card.element._swipe as unknown as { _aperture: Record<string, unknown> })
      ._aperture as {
      runs: boolean;
      _host: { stable: () => string; layer: (root: ShadowRoot) => { layer: HTMLElement } };
    };
    aperture._host.stable = () => 'rgb(255, 255, 255)';
    const layer = aperture._host.layer.bind(aperture._host);
    aperture._host.layer = (root) => {
      const made = layer(root);
      layers.push(made.layer);
      return made;
    };
    const endpoint = (_shot: unknown, area: HTMLElement) => {
      const body = document.createElement('div');
      body.append(document.createElement('div'));
      return {
        area,
        body,
        port: { left: 0, top: 0, right: 900, bottom: 500 },
        edge: 100,
        parts: [],
        sources: [],
        form: '',
        scrolls: [],
        scrollMoved: () => false,
        repainted: () => false,
        paint: '',
        painted: () => false,
        shells: [[]],
        relay: () => true,
        upper: { copy: document.createElement('div'), ink: document.createElement('div') },
      };
    };
    const builders = aperture as unknown as Record<'_year' | '_month', typeof endpoint>;
    vi.spyOn(builders, '_year').mockImplementation(endpoint);
    vi.spyOn(builders, '_month').mockImplementation(endpoint);
    await vi.advanceTimersByTimeAsync(50);
    return { card, aperture };
  };
  /** A press as a finger makes it, with no time let pass after it. */
  const tap = (target: HTMLElement) => {
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
    target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  };
  const started = () => effects.filter((each) => each.startTime !== null);
  const finishAll = async (card: Card) => {
    for (const each of effects) each.finish();
    await vi.advanceTimersByTimeAsync(400);
    await card.settle();
  };

  it('holds a presented Back at its first frame until a frame has passed, then plays it', async () => {
    const { card, aperture } = await yearCard();
    tap(name(card, 'June 2026'));
    await vi.advanceTimersByTimeAsync(150);
    await finishAll(card);
    expect([aperture.runs, shows(card)]).toEqual([false, ['Month', 'June 2026', '2026']]);

    effects = [];
    tap(card.root.querySelector<HTMLElement>('.day-way-back')!);
    expect(aperture.runs).toBe(true);
    // The destination is drawn and held at its first keyframe, its clock not going yet.
    while (effects.length === 0) await vi.advanceTimersByTimeAsync(1);
    const madeIn = frames;
    expect(effects.every((each) => each.pause.mock.calls.length === 1)).toBe(true);
    expect(effects.map((each) => each.currentTime)).toEqual(effects.map(() => 0));
    expect(started()).toEqual([]);
    while (frames < madeIn + 1) await vi.advanceTimersByTimeAsync(1);
    expect(started()).toEqual([]);
    await vi.advanceTimersByTimeAsync(40);
    expect(started().length).toBe(effects.length);
    expect(effects.every((each) => each.startedIn! >= each.madeIn + 2)).toBe(true);
    expect(effects.every((each) => each.cancel.mock.calls.length === 0)).toBe(true);
    await finishAll(card);
    expect([aperture.runs, card.marked(), back(card)]).toEqual([false, 'Year', undefined]);
    expect(layers.some((each) => each.isConnected)).toBe(false);
  });

  it('turns one shot around on each quick Back and Forward, and ends it in the month', async () => {
    const { card, aperture } = await yearCard();
    tap(name(card, 'June 2026'));
    await vi.advanceTimersByTimeAsync(40);
    const opening = [...effects];
    expect([aperture.runs, opening.length > 0, started().length]).toEqual([
      true,
      true,
      opening.length,
    ]);
    let turns = 0;
    for (const [steps, marked] of [
      [-1, 'Year'],
      [1, 'Month'],
      [-1, 'Year'],
      [1, 'Month'],
    ] as const) {
      history.go(steps);
      await vi.advanceTimersByTimeAsync(30);
      turns += 1;
      // The same effects, turned around where they are: no second shot and no earlier one left.
      expect([card.marked(), aperture.runs, effects]).toEqual([marked, true, opening]);
      for (const each of opening) expect(each.reverse).toHaveBeenCalledTimes(turns);
      expect(opening.some((each) => each.cancel.mock.calls.length > 0)).toBe(false);
      expect(layers.filter((each) => each.isConnected).length).toBe(1);
    }
    await finishAll(card);
    expect([aperture.runs, shows(card)]).toEqual([false, ['Month', 'June 2026', '2026']]);
    expect(layers.some((each) => each.isConnected)).toBe(false);
    expect(card.root.querySelector<HTMLElement>('.content-container')!.style.opacity).toBe('');
    expect(history.trapped).toBe(0);
  });

  it('lets go of a held destination when no frame comes before the deadline', async () => {
    const { card, aperture } = await yearCard();
    frame = () => 0;
    tap(name(card, 'June 2026'));
    await vi.advanceTimersByTimeAsync(20);
    await card.settle();
    // The control: held, and not let go of before the deadline.
    expect([aperture.runs, effects.length > 0, started()]).toEqual([true, true, []]);
    expect(effects.some((each) => each.cancel.mock.calls.length > 0)).toBe(false);
    await vi.advanceTimersByTimeAsync(150);
    expect(aperture.runs).toBe(false);
    expect(effects.every((each) => each.cancel.mock.calls.length > 0)).toBe(true);
    expect(layers.some((each) => each.isConnected)).toBe(false);
    frame = (callback) => window.setTimeout(() => callback(performance.now()), 16);
    await vi.advanceTimersByTimeAsync(200);
    await card.settle();
    expect(started()).toEqual([]);
    expect(shows(card)).toEqual(['Month', 'June 2026', '2026']);
  });

  it('goes straight on after a shot came too late, until the card is given its configuration again', async () => {
    const { card, aperture } = await yearCard();
    const copies = vi.mocked((aperture as unknown as { _year: () => unknown })._year);
    const tapJune = async () => {
      tap(name(card, 'June 2026'));
      await vi.advanceTimersByTimeAsync(20);
      await card.settle();
    };
    const home = async () => {
      history.go(-1);
      await vi.advanceTimersByTimeAsync(400);
      await card.settle();
    };
    // A tap whose frames stall past the deadline, as a busy page leaves it.
    const stalled = async () => {
      frame = () => 0;
      await tapJune();
      await vi.advanceTimersByTimeAsync(150);
      frame = (callback) => window.setTimeout(() => callback(performance.now()), 16);
      await card.settle();
      await home();
    };
    await stalled();
    expect([copies.mock.calls.length, card.marked()]).toEqual([1, 'Year']);
    // One missed deadline is not yet remembered; a second in a row is.
    await stalled();
    expect([copies.mock.calls.length, card.marked()]).toEqual([2, 'Year']);
    await tapJune();
    expect([copies.mock.calls.length, aperture.runs, shows(card)]).toEqual([
      2,
      false,
      ['Month', 'June 2026', '2026'],
    ]);
    await home();
    card.element.setConfig({ ...card.config });
    await vi.advanceTimersByTimeAsync(400);
    await card.settle();
    await tapJune();
    expect([copies.mock.calls.length, aperture.runs]).toEqual([3, true]);
  });
});
