/**
 * The motion of an opened day (backlog item 974) and the native fallback for Year visits.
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
/** Every motion begun on the card, a gap's veils too, and where. */
let begun: Array<{ on: Element; motion: { playState: string } }> = [];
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
  };
  if (holds(this, 'content-container')) step = motion;
  begun.push({ on: this, motion });
  return motion as unknown as Animation;
}

beforeEach(() => {
  startDays();
  played = [];
  begun = [];
  step = null;
  measured = [];
  calm = visiting = false;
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
  it('grows out of the List date pressed, then settles List around it on the way back', async () => {
    const card = await mount();
    taken();
    await press(card);
    expect(card.day()).not.toBeNull();
    expect(taken()).toEqual([IN]);
    await card.key('Escape');
    await passed();
    expect(card.day()).toBeNull();
    expect(taken()).toEqual([OUT]);
  });

  it('lands Month and Day without a legacy scale step when there is no painted endpoint', async () => {
    const card = await mount(MONTH);
    taken();
    await press(card);
    expect(card.day()).not.toBeNull();
    expect(taken()).toEqual([]);
    await card.key('Escape');
    await passed();
    expect(card.day()).toBeNull();
    expect(card.root.querySelector('.month-container')).not.toBeNull();
    expect(taken()).toEqual([]);
  });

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
    'lands without a generic zoom when its aperture cannot be drawn: %s',
    async (mode) => {
      const card = await year(mode);
      await open(card);
      expect(card.marked()).toBe('Month');
      expect(taken()).toEqual([]);
      await card.click('.day-way-back');
      await passed();
      expect(card.marked()).toBe('Year');
      expect(taken()).toEqual([]);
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
    expect(taken()).toEqual([]);
    await leave(card);
    await passed();
    expect([card.marked(), taken()]).toEqual(['Year', []]);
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
    expect(taken()).toEqual([]);
  });

  it('has the year settle around the month turned to since', async () => {
    const card = await year();
    const route = vi.spyOn(card.element._swipe, 'requestYearRoute');
    await open(card);
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await passed();
    taken();
    await card.key('Escape');
    await passed();
    expect(route).toHaveBeenLastCalledWith(
      expect.objectContaining({ into: false, date: new Date(2026, 6, 1) }),
      true,
    );
    expect(taken()).toEqual([]);
  });

  it('returns without a generic effect where Year no longer names the month', async () => {
    const card = await year();
    await open(card);
    taken();
    card.element._year.yearNameOf = () => undefined;
    await card.key('Escape');
    await passed();
    expect(taken()).toEqual([]);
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
    // Month and Day are one motion-owned pair, and the Year route is the aperture's.
    expect(taken()).toEqual([]);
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
    expect(card.element._swipe.motionOwner.current?.leg).not.toBe('month-day');
    expect(card.root.querySelector('[data-gap-held]')).toBeNull();
    const running = begun.filter(({ motion }) => motion.playState === 'running');
    expect(running.map(({ on }) => on.className)).toEqual([]);
    expect(card.element._swipe.moves).toBe(false);
    expect(card.element._swipe.gapHeld).toBeNull();
    expect(card.root.querySelector('.gap-copies')).toBeNull();
  });

  it('returns to Year without a generic effect for reduced motion', async () => {
    const card = await year();
    calm = true;
    await open(card);
    await card.key('Escape');
    await passed();
    expect(card.marked()).toBe('Year');
    expect(taken()).toEqual([]);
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
      expect([drawn(card, 'April 8'), taken().length]).toEqual([april, 0]);
      for (const more of [100, 200, 400, 1000]) {
        await vi.advanceTimersByTimeAsync(more);
        await card.settle();
        expect([drawn(card, 'April 8'), taken().length]).toEqual([april, 0]);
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
