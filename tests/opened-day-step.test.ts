/**
 * The motion of an opened day (backlog item 974) and of a month opened out of Year (backlog item 1024):
 * it grows out of what was pressed, and the view behind settles back around the same date or name,
 * whichever way leads there. Played once the card has measured what it drew, over what is there by then.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayForm, dayFormCard } from './helpers/day-press-forms';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING, UI } from '../src/config/constants';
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

interface Played {
  readonly scale: number;
  readonly at: string;
  readonly ms: number;
  /** What shows before it starts: its first frame, where WebKit paints one a moment early. */
  readonly fill: FillMode | undefined;
  /** What the card drew as it began. */
  readonly over: 'day' | 'view' | 'month' | 'year';
}

/** The step last begun, 90 ms into it, and what ends it. */
let step: { playState: string; currentTime: number } | null = null;
let ends = () => {};
/** How far the step was, each time something was measured. */
let measured: Array<number | undefined> = [];

let played: Played[] = [];
let calm = false;

/** Where the date pressed, or gone back to, stands, and the events area around it. */
const BOX = { left: 40, top: 210, right: 100, bottom: 230, width: 60, height: 20 };
const AREA = { left: 10, top: 100, right: 410, bottom: 700, width: 400, height: 600 };

/** The names of a year's months, each somewhere else: June's middle is at 100, 60 in the area. */
const nameBox = (name: Element) => {
  const at = MONTHS.findIndex((month) => name.getAttribute('aria-label')!.startsWith(month));
  // A year drawn anew measures itself first, and has its months where they stay in its next draw.
  const isPlaced = !placing?._year.yearDrawsAgain;
  const top = isPlaced ? AREA.top + 10 * at : AREA.bottom;
  return { ...BOX, left: 80, right: 140, top, bottom: top + 20 };
};
const MONTHS = ['March', 'April', 'May', 'June', 'July', 'August', 'September', 'October'].concat([
  'November',
  'December',
  'January',
  'February',
]);

/** The card whose year may still be placing its months. */
let placing: Card['element'] | undefined;

const holds = (element: Element, name: string) => element.classList.contains(name);

const seen = (area: Element) =>
  area.querySelector('.grid-day-body')
    ? 'day'
    : visiting
      ? area.querySelector('.year')
        ? 'year'
        : 'month'
      : 'view';
/** Whether a test is about a month out of Year, and tells the two apart. */
let visiting = false;
/** Whether what plays waits for its first frame, as in a browser. */
let waits = false;

/** Notes what the events area plays. */
function animate(
  this: Element,
  frames: Keyframe[],
  options: { duration: number; fill?: FillMode },
): Animation {
  if (holds(this, 'content-container')) {
    const [first] = frames as Array<{ transform?: string; transformOrigin?: string }>;
    played.push({
      scale: parseFloat(/scale\(([\d.]+)\)/.exec(first.transform ?? '')?.[1] ?? '1'),
      at: first.transformOrigin ?? '',
      ms: options.duration,
      fill: options.fill,
      over: seen(this),
    });
  }
  const motion = {
    cancel: () => void (motion.playState = 'idle'),
    playState: 'running',
    currentTime: 90,
    finished: new Promise<void>((resolve) => (ends = resolve)),
    ...(waits && {
      pause: () => void (motion.playState = 'paused'),
      play: () => void (motion.playState = 'running'),
    }),
  };
  if (holds(this, 'content-container')) step = motion;
  return motion as unknown as Animation;
}

beforeEach(() => {
  startDays();
  played = [];
  step = null;
  measured = [];
  calm = visiting = waits = false;
  placing = undefined;
  vi.stubGlobal('matchMedia', () => ({
    matches: calm,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    measured.push(step?.currentTime);
    if (holds(this, 'year-month-name')) return nameBox(this) as DOMRect;
    return (holds(this, 'content-container') ? AREA : BOX) as DOMRect;
  });
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  stopDays();
});

const LIST: DayForm = { name: 'List', day: 'date', layout: 'agenda', mode: 'list', width: 390 };
const MONTH: DayForm = {
  name: 'Full Month',
  day: 'cell',
  layout: 'month',
  mode: 'full_month',
  width: 900,
};

const IN: Played = {
  scale: UI.STEP_INTO_SCALE,
  at: '60px 120px',
  ms: TIMING.STEP,
  fill: 'backwards',
  over: 'day',
};
const OUT: Played = { ...IN, scale: UI.STEP_OUT_SCALE, over: 'view' };

const mount = (form = LIST) =>
  cardWithDays({ entities: undefined, ...dayFormCard(form, 'none written') }, form.width);
type Card = Awaited<ReturnType<typeof mount>>;

const passed = () => vi.advanceTimersByTimeAsync(400);
const press = async (card: Card) => {
  await card.clickOn(
    card.root.querySelector<HTMLElement>('.day-add-button, .month-day[aria-label*="17"]')!,
  );
  await passed();
};
/** What played since the last time asked. */
const taken = () => played.splice(0);

describe('an opened day', () => {
  it.each([LIST, MONTH].map((form) => [form.name, form] as const))(
    '%s: grows out of the date pressed, and the view settles around it on the way back',
    async (_name, form) => {
      const card = await mount(form);
      taken();
      await press(card);
      expect(card.day()).not.toBeNull();
      expect(taken()).toEqual([IN]);
      await card.key('Escape');
      await passed();
      expect(card.day()).toBeNull();
      expect(taken()).toEqual([OUT]);
    },
  );

  it('moves once, however often it is drawn again', async () => {
    const card = await mount();
    taken();
    await press(card);
    card.element.requestUpdate();
    await card.settle();
    await card.element.refreshEvents();
    await card.settle();
    expect(taken()).toEqual([IN]);
  });

  it('is out of the way while the card draws and measures, and goes on from where it was', async () => {
    const card = await mount();
    await press(card);
    measured = [];
    await card.element.refreshEvents();
    await card.settle();
    expect(measured.length).toBeGreaterThan(0);
    expect([...new Set(measured)]).toEqual([TIMING.STEP]);
    expect(step?.currentTime).toBe(90);
  });

  it('is out of the way as the rows over the hours change their size, which places the hours', async () => {
    const watching: Array<{ hear: () => void; targets: Set<Element> }> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        readonly targets = new Set<Element>();
        constructor(readonly hear: () => void) {
          watching.push(this);
        }
        observe = (target: Element) => void this.targets.add(target);
        unobserve = (target: Element) => void this.targets.delete(target);
        disconnect = () => this.targets.clear();
      },
    );
    const card = await mount();
    await press(card);
    await card.settle();
    measured = [];
    for (const { hear, targets } of watching) {
      if ([...targets].some((target) => target.matches('.grid-container'))) hear();
    }
    expect([...new Set(measured)]).toEqual([TIMING.STEP]);
  });

  it('leaves a step that ended while the card drew as it is', async () => {
    const card = await mount();
    await press(card);
    const motion = step!;
    vi.spyOn(card.element, 'render').mockImplementationOnce(() => {
      motion.playState = 'idle';
      return undefined;
    });
    card.element.requestUpdate();
    await card.element.updateComplete;
    expect(motion.currentTime).toBe(TIMING.STEP);
  });

  it('has the card measure again once it is over, for a font that came in between', async () => {
    const card = await mount();
    await press(card);
    await card.settle();
    measured = [];
    await card.settle();
    expect(measured).toEqual([]);
    ends();
    await card.settle();
    expect(measured.length).toBeGreaterThan(0);
  });

  it('has the letter of an avatar laid out again once it is over', async () => {
    const card = await mount();
    await press(card);
    const svg = card.root
      .querySelector('.content-container')!
      .appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    svg.innerHTML = '<text x="50" y="50">A</text>';
    const letter = svg.querySelector('text')!;
    const written = vi.spyOn(letter, 'setAttribute');
    await card.settle();
    expect(written).not.toHaveBeenCalled();
    ends();
    await card.settle();
    expect(written).toHaveBeenCalledWith('y', '50');
  });

  it('goes back by the way back and the browser alike, and forward from where it was', async () => {
    const card = await mount();
    const day = card.element._day;
    for (const back of [() => day.leaveDay(), () => day.inHistory.hide()]) {
      await press(card);
      taken();
      back();
      await passed();
      expect(taken()).toEqual([OUT]);
    }
    day.inHistory.showAgain();
    await passed();
    expect(taken()).toEqual([IN]);
  });

  it('begins in the task that draws it, so no frame shows the day at rest first', async () => {
    const card = await mount();
    taken();
    const frames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    card.element._day.openDay(new Date(2026, 2, 17));
    await card.element.updateComplete;
    expect(taken().map(({ over }) => over)).toEqual(['day']);
    card.element._day.leaveDay();
    await card.element.updateComplete;
    expect(taken().map(({ over }) => over)).toEqual(['view']);
    frames.mockRestore();
  });

  it('gives way to the next step where that comes first', async () => {
    const card = await mount();
    card.element._day.openDay(new Date(2026, 2, 17));
    await card.element.updateComplete;
    const first = step!;
    card.element._day.leaveDay();
    await passed();
    expect(first.playState).toBe('idle');
    expect(step?.playState).toBe('running');
  });

  it('grows out of the middle where nothing in the view was pressed', async () => {
    const card = await mount();
    taken();
    card.element._day.openDay(new Date(2026, 2, 17));
    await passed();
    expect(taken()).toEqual([{ ...IN, at: 'center' }]);
  });

  it('stays still for less motion, and in a card that opens on it, which grows itself', async () => {
    const card = await mount();
    taken();
    calm = true;
    await press(card);
    await card.key('Escape');
    await passed();
    calm = false;
    card.element._day.continueDay(new Date(2026, 2, 17));
    await passed();
    expect(card.day()).toBe('2026-03-17');
    expect(taken()).toEqual([]);
  });
});

describe('a month opened out of Year', () => {
  const YEAR = { view: 'year', views: ['agenda', 'month', 'year'] };
  const INTO: Played = { ...IN, over: 'month' };
  const BACK: Played = { ...OUT, over: 'year' };
  /** Out of June's name, and around it; and around July's. */
  const [JUNE, JULY] = ['100px 40px', '100px 50px'];

  beforeEach(() => {
    visiting = true;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
    const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
    setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
  });
  const year = async (mode = 'planner') => {
    const card = await cardWithDays({ ...YEAR, year: { mode } });
    placing = card.element;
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
    'grows out of its name as a day does out of its date, and the year settles around it: %s',
    async (mode) => {
      const card = await year(mode);
      await open(card);
      expect(card.marked()).toBe('Month');
      expect(taken()).toEqual([{ ...INTO, at: JUNE }]);
      await card.click('.day-way-back');
      await passed();
      expect(card.marked()).toBe('Year');
      expect(taken()).toEqual([{ ...BACK, at: JUNE }]);
    },
  );

  it.each([
    ['Escape', (card: Card) => card.key('Escape')],
    ['a key on the way back', async (card: Card) => card.element._visit.leaveMonth(true)],
    [
      'Year in the switcher',
      (card: Card) => card.click('.view-switcher-segment[data-view="year"]'),
    ],
    ['the browser', async (card: Card) => card.element._visit._inHistory.hide()],
  ])('is left by one step, by a key too: %s', async (_name, leave) => {
    const card = await year();
    // A key's click, which has no detail.
    name(card).click();
    await passed();
    expect(taken()).toEqual([{ ...INTO, at: JUNE }]);
    await leave(card);
    await passed();
    expect(taken()).toEqual([{ ...BACK, at: JUNE }]);
  });

  it('has the browser’s Forward open it from where the year settled', async () => {
    const card = await year();
    await open(card);
    const { _inHistory: entry } = card.element._visit;
    entry.hide();
    await passed();
    taken();
    entry.showAgain();
    await passed();
    expect(card.marked()).toBe('Month');
    expect(taken()).toEqual([{ ...INTO, at: JUNE }]);
  });

  it('has the year settle around the month turned to since', async () => {
    const card = await year();
    await open(card);
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await passed();
    taken();
    await card.key('Escape');
    await passed();
    expect(taken()).toEqual([{ ...BACK, at: JULY }]);
  });

  it('has it settle around its middle where it names no month any more', async () => {
    const card = await year();
    await open(card);
    taken();
    card.element._year.yearNameOf = () => undefined;
    await card.key('Escape');
    await passed();
    expect(taken()).toEqual([{ ...BACK, at: 'center' }]);
  });

  it('has a day opened in it go back to it first, each by its own step', async () => {
    const card = await year();
    await open(card);
    card.element._day.openDay(new Date(2026, 5, 17));
    await passed();
    await card.key('Escape');
    await passed();
    await card.key('Escape');
    await passed();
    expect(taken().map(({ over, scale }) => [over, scale])).toEqual([
      ['month', UI.STEP_INTO_SCALE],
      ['day', UI.STEP_INTO_SCALE],
      ['month', UI.STEP_OUT_SCALE],
      ['year', UI.STEP_OUT_SCALE],
    ]);
  });

  it('gives way to the way back where that comes first, and stays still for less motion', async () => {
    const card = await year();
    await open(card);
    const first = step!;
    await card.key('Escape');
    await passed();
    expect([first.playState, step?.playState]).toEqual(['idle', 'running']);
    taken();
    calm = true;
    await open(card);
    await card.key('Escape');
    await passed();
    expect(card.marked()).toBe('Year');
    expect(taken()).toEqual([]);
  });

  it('holds its first frame until the month asked for is there, not another one', async () => {
    waits = true;
    const card = await year();
    const answers: Array<() => void> = [];
    const { callApi } = card.element.hass;
    card.element.hass = {
      ...card.element.hass,
      callApi: (...of: unknown[]) =>
        new Promise((answer) => answers.push(() => answer(callApi(...of)))),
    };
    await card.clickOn(name(card));
    expect(card.element._pages.drawsOtherPage).toBe(true);
    expect([taken().length, step!.playState]).toEqual([1, 'paused']);
    for (const answer of answers) answer();
    await vi.advanceTimersByTimeAsync(100);
    await card.settle();
    expect(card.element._pages.drawsOtherPage).toBe(false);
    expect([taken().length, step!.playState]).toEqual([0, 'running']);
  });
});
