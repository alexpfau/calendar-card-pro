/**
 * The motion of an opened day (backlog item 974): it grows out of what was pressed, and the view behind
 * settles back around the same date, whichever way leads there. Played once the card has measured what it
 * drew, over what is there by then.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayForm, dayFormCard } from './helpers/day-press-forms';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING, UI } from '../src/config/constants';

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
  readonly over: 'day' | 'view';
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

const holds = (element: Element, name: string) => element.classList.contains(name);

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
      over: this.querySelector('.grid-day-body') ? 'day' : 'view',
    });
  }
  const motion = {
    cancel: () => void (motion.playState = 'idle'),
    playState: 'running',
    currentTime: 90,
    finished: new Promise<void>((resolve) => (ends = resolve)),
  };
  if (holds(this, 'content-container')) step = motion;
  return motion as unknown as Animation;
}

beforeEach(() => {
  startDays();
  played = [];
  step = null;
  measured = [];
  calm = false;
  vi.stubGlobal('matchMedia', () => ({
    matches: calm,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    measured.push(step?.currentTime);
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
