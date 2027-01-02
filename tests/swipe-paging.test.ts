/**
 * Swiping across the card's days pages it, as the date navigation's arrows do.
 *
 * A swipe is a third way for the card's one pointer gesture to end, beside a tap and a hold, so
 * this file pins how the recognizer tells them apart on the real card: which pointers may swipe,
 * how far and how straight a swipe has to go, which way it pages in either reading direction,
 * that taps and holds and the events' own taps are what they were, and where swiping is not
 * offered at all. It also pins the two pieces of motion, the days following the finger and the
 * new page sliding in, which happy-dom cannot lay out or animate: the offset written and the
 * animations asked for are what is read. And it pins that the card's ripple lets go of a swipe's
 * press when the page it draws takes away the day the press began on. The browser's side of a
 * swipe, `touch-action` deciding which finger movements reach the card at all, is pinned as the
 * declaration it is; what a browser does with it needs a real touch screen.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { pickHeadingDay } from './helpers/heading-date-picker';
import { pickView } from './helpers/pick-view';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { forgetCardLanguage } from '../src/translations/card-language-files';
import { setLanguageImporter } from '../src/translations/language-file';
import { TRANSLATIONS } from '../src/translations/localize';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** Wednesday, June 17, 2026, mid-morning; the unit project runs on UTC. */
const NOW = new Date(2026, 5, 17, 10, 0);

/** `Intl`'s range separator: an en dash between thin spaces. */
const TO = '\u2009–\u2009';

const HOME = `Jun 15${TO}21`;
const NEXT = `Jun 22${TO}28`;
const PREVIOUS = `Jun 8${TO}14`;

/** The date navigation and nothing else. */
const NAVIGATION_ONLY: Types.ToolbarConfig = {
  show: true,
  navigation: true,
  view_switcher: false,
  add_event: false,
  reset: false,
  refresh: false,
  legend: false,
};

/** Home is the week of June 15, Monday to Sunday. */
const BASE: Partial<Types.Config> = {
  entities: ['calendar.anna'],
  days_to_show: 7,
  start_date: 'start_of_week',
  first_day_of_week: 'monday',
  toolbar: NAVIGATION_ONLY,
};

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  preview: boolean;
  editMode: boolean;
  readonly effectiveView: Types.EffectiveView;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
}

/** The card's private gesture state, read where the outcome leaves nothing on screen. */
interface GestureInternals {
  _activePointerId: number | null;
  _holdIndicator: HTMLElement | null;
  _pages: { pageRequested: string | null; pageShown: string | null };
  _runEventAction: (target: unknown, gesture: string) => void;
}

/** Records what the card asks of `ResizeObserver`, and hands back its callback. */
class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];

  readonly observed: Element[] = [];

  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {}
}

const originalResizeObserver = globalThis.ResizeObserver;

/**
 * Whether the fixture's events last all day rather than half an hour from 09:00
 * (`answerAllDay`). Reset after every case.
 */
let allDayEvents = false;

/**
 * Answers with all-day events from here on, for a case that reads no event. A grid draws an
 * all-day event in its band and a timed one as a block, and fits every block by reading computed
 * styles (`_grid.applyGridDisclosureSafety`), which happy-dom answers by parsing the card's whole
 * stylesheet. That pass was most of a crammed grid's cost: about 300 ms a draw locally and over a
 * second on CI, where a case drawing the grid three times ran out its 5 s (backlog item 808).
 * Where the days scroll and which page a gesture turns to are the same either way.
 */
function answerAllDay(): void {
  allDayEvents = true;
}

/** One event a day at 09:00, or all day (`answerAllDay`), named for its day, May to July. */
function eventsBetween(start: Date, end: Date): Types.CalendarEventData[] {
  const events: Types.CalendarEventData[] = [];
  for (let day = new Date(2026, 4, 1); day < new Date(2026, 7, 1);) {
    const key = day.toISOString().slice(0, 10);
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    const at = new Date(`${key}T09:00:00.000Z`);
    if (at >= start && at < end) {
      events.push({
        summary: `Event ${key}`,
        ...(allDayEvents
          ? { start: { date: key }, end: { date: next.toISOString().slice(0, 10) } }
          : {
              start: { dateTime: `${key}T09:00:00.000Z` },
              end: { dateTime: `${key}T09:30:00.000Z` },
            }),
      });
    }
    day = next;
  }
  return events;
}

const callApi = vi.fn();

/** Answers a case is holding back, released after every case whatever its outcome. */
let held: Array<() => void> = [];

function answerFromFixture(): void {
  callApi.mockImplementation(async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    return eventsBetween(new Date(query.get('start')!), new Date(query.get('end')!));
  });
}

/** Hold every answer back until the returned release is called. */
function holdAnswers(): () => void {
  let releases: Array<() => void> = [];
  callApi.mockImplementation(
    (_method: string, path: string) =>
      new Promise((resolve) => {
        const query = new URLSearchParams(path.split('?')[1]);
        const release = () =>
          resolve(eventsBetween(new Date(query.get('start')!), new Date(query.get('end')!)));
        releases.push(release);
        held.push(release);
      }),
  );
  return () => {
    const pending = releases;
    releases = [];
    pending.forEach((release) => release());
  };
}

function hass(): Record<string, unknown> {
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { supported_features: 7 },
      },
    },
    locale: { language: 'en' },
    callApi,
    localize: (key: string) =>
      ({ 'ui.common.previous': 'Previous', 'ui.common.next': 'Next' })[key] ?? key,
  };
}

/** Let every pending fetch and render run. */
async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(
  overrides: Partial<Types.Config> = {},
  flag?: 'preview' | 'editMode',
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(buildConfig({ ...BASE, ...overrides }));
  if (flag) card[flag] = true;
  card.hass = hass();
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/** Deliver a width the way the browser does, and let the settle delay run out. */
async function measure(card: CardUnderTest, width: number): Promise<void> {
  const observer = RecordingResizeObserver.instances.find(({ observed }) =>
    observed.includes(card),
  );
  if (!observer) throw new Error('the card never asked to be observed');
  observer.callback([{ contentRect: { width } }]);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle(card);
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;
const haCard = (card: CardUnderTest): HTMLElement => root(card).querySelector('ha-card')!;
const content = (card: CardUnderTest): HTMLElement =>
  root(card).querySelector<HTMLElement>('.content-container')!;
const internals = (card: CardUnderTest): GestureInternals => card as unknown as GestureInternals;

/** The exact dates on screen, as the hidden live region holds them. */
function range(card: CardUnderTest): string {
  return root(card).querySelector('.toolbar-range-text')!.textContent!.trim();
}

type PointerKind = 'touch' | 'pen' | 'mouse';

/** One pointer event, bubbling from `target` the way a browser delivers it. */
function pointer(
  target: Element,
  type: string,
  x: number,
  y: number,
  options: { kind?: PointerKind; id?: number; primary?: boolean } = {},
): void {
  const ev = new Event(type, { bubbles: true, composed: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: options.id ?? 1,
      pointerType: options.kind ?? 'touch',
      button: 0,
      isPrimary: options.primary ?? true,
      clientX: x,
      clientY: y,
    }),
  );
}

/**
 * A finger going down at `from`, moving to `to` in a few steps, and lifting there. Returns
 * nothing: what it did is read from the card.
 */
function swipe(
  target: Element,
  from: [number, number],
  to: [number, number],
  options: { kind?: PointerKind; id?: number; lift?: 'pointerup' | 'pointercancel' } = {},
): void {
  pointer(target, 'pointerdown', from[0], from[1], options);
  for (const step of [0.25, 0.5, 0.75, 1]) {
    pointer(
      target,
      'pointermove',
      from[0] + (to[0] - from[0]) * step,
      from[1] + (to[1] - from[1]) * step,
      options,
    );
  }
  pointer(target, options.lift ?? 'pointerup', to[0], to[1], options);
}

function touchMove(target: Element, x: number, y: number, cancelable = true): boolean {
  const ev = new Event('touchmove', { bubbles: true, composed: true, cancelable });
  target.dispatchEvent(Object.assign(ev, { touches: [{ clientX: x, clientY: y }] }));
  return ev.defaultPrevented;
}

/**
 * The events area, which scrolls crammed days sideways (`ha-card.days-scroll`, backlog item 663),
 * given a scroll range of `width` px. Only its widths are set: its overflow is the sheet's.
 */
function daysScroller(card: CardUnderTest, width = 100): HTMLElement {
  expect(haCard(card).classList.contains('days-scroll')).toBe(true);
  const area = content(card);
  expect(getComputedStyle(area).overflowX).toBe('auto');
  Object.defineProperties(area, {
    clientWidth: { value: 300 },
    scrollWidth: { value: 300 + width },
  });
  return area;
}

/** A crammed grid, pressed where a finger lands: inside the area that scrolls it. */
const gridIn = (card: CardUnderTest): HTMLElement =>
  root(card).querySelector<HTMLElement>('.grid-container')!;

/** A swipe to the left across the middle of the days: forward, reading left to right. */
const LEFT: [[number, number], [number, number]] = [
  [600, 300],
  [480, 310],
];
/** A swipe to the right: back, reading left to right. */
const RIGHT: [[number, number], [number, number]] = [
  [480, 300],
  [600, 310],
];

/** Every `hass-action` the card dispatched, by the gesture that asked for it. */
let hassActions: string[] = [];
const recordHassAction = (ev: Event) =>
  hassActions.push((ev as unknown as { detail: { action: string } }).detail.action);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(NOW);
  callApi.mockReset();
  answerFromFixture();
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
  hassActions = [];
  document.addEventListener('hass-action', recordHassAction);
  RecordingResizeObserver.instances = [];
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(async () => {
  held.forEach((release) => release());
  held = [];
  allDayEvents = false;
  await new Promise((resolve) => setImmediate(resolve));
  document.removeEventListener('hass-action', recordHassAction);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
});

describe('a swipe across the days', () => {
  it('pages forward when the finger moves left and back when it moves right', async () => {
    const card = await mount();
    expect(range(card)).toBe(HOME);

    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).toBe(NEXT);

    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(HOME);

    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(PREVIOUS);
  });

  it('turns the page at once on a card with no calendars, which has nothing to wait for', async () => {
    const card = await mount({ entities: [] });
    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).toBe(NEXT);
    // Drawn, not left dimmed waiting for a load that never comes, so the next swipe turns too.
    expect(content(card).className).toBe('content-container');
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(HOME);
    expect(content(card).className).toBe('content-container');
    expect(callApi).not.toHaveBeenCalled();
  });

  it('pages with a pen as with a finger, and never with a mouse', async () => {
    const card = await mount();

    swipe(content(card), ...LEFT, { kind: 'mouse' });
    await settle(card);
    expect(range(card)).toBe(HOME);

    swipe(content(card), ...LEFT, { kind: 'pen' });
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('pages from the title too, which is the card, as the toolbar rows around it are', async () => {
    const card = await mount({ title: 'Family' });
    swipe(root(card).querySelector('.card-header')!, ...LEFT);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('pages nothing from a press on a toolbar control, which keeps its presses', async () => {
    const card = await mount();
    swipe(root(card).querySelector('.toolbar-month-text')!, ...LEFT);
    await settle(card);
    expect(range(card)).toBe(HOME);
  });

  it("pages from the toolbar's rows around their controls, which are the card", async () => {
    const card = await mount();
    swipe(root(card).querySelector('.toolbar-heading')!, ...LEFT);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it(`needs ${Constants.UI.SWIPE_MIN_DISTANCE}px sideways, and no less`, async () => {
    const card = await mount();
    const short = Constants.UI.SWIPE_MIN_DISTANCE - 1;

    swipe(content(card), [600, 300], [600 - short, 300]);
    await settle(card);
    expect(range(card)).toBe(HOME);

    swipe(content(card), [600, 300], [600 - Constants.UI.SWIPE_MIN_DISTANCE, 300]);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('needs to go mostly sideways, at least half again as far across as down', async () => {
    const card = await mount();
    const across = 120;
    const steepest = across / Constants.UI.SWIPE_MIN_SLOPE_RATIO;

    swipe(content(card), [600, 300], [600 - across, 300 + steepest + 1]);
    await settle(card);
    expect(range(card)).toBe(HOME);

    swipe(content(card), [600, 300], [600 - across, 300 - steepest]);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('pages nothing once the browser takes the gesture for a scroll or a pinch', async () => {
    const card = await mount({ view: 'column' });
    swipe(content(card), ...LEFT, { lift: 'pointercancel' });
    // A pointer-up the browser may still deliver for the canceled pointer finds no gesture.
    pointer(content(card), 'pointerup', 480, 310);
    await settle(card);
    expect(range(card)).toBe(HOME);
  });

  it('pages nothing once the card has lost the pointer', async () => {
    const card = await mount({ view: 'column' });
    pointer(content(card), 'pointerdown', 600, 300);
    pointer(content(card), 'pointermove', 540, 300);
    pointer(haCard(card), 'lostpointercapture', 540, 300);
    pointer(content(card), 'pointerup', 480, 300);
    await settle(card);
    expect(range(card)).toBe(HOME);
    expect(content(card).hasAttribute('style')).toBe(false);
  });

  it('pages nothing when swiping was taken away while the finger was down', async () => {
    const card = await mount();
    pointer(content(card), 'pointerdown', 600, 300);
    pointer(content(card), 'pointermove', 540, 300);
    card.setConfig(buildConfig({ ...BASE, toolbar: { ...NAVIGATION_ONLY, navigation: false } }));
    await settle(card);
    pointer(content(card), 'pointerup', 480, 300);
    await settle(card);
    expect(internals(card)._pages.pageRequested).toBeNull();
  });

  it('follows one finger: a second contact neither starts nor steers a swipe', async () => {
    const card = await mount();
    const days = content(card);

    pointer(days, 'pointerdown', 600, 300);
    pointer(days, 'pointerdown', 300, 300, { id: 2, primary: false });
    pointer(days, 'pointermove', 100, 300, { id: 2, primary: false });
    pointer(days, 'pointerup', 100, 300, { id: 2, primary: false });
    expect(range(card)).toBe(HOME);

    pointer(days, 'pointermove', 540, 300);
    pointer(days, 'pointerup', 480, 300);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('walks a work week as the arrows do: Monday to Monday, or on a narrow grid by pages that end with the week (#1473)', async () => {
    const card = await mount({ view: 'list', days_to_show: 5 });
    expect(range(card)).toBe(`Jun 15${TO}19`);
    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).toBe(`Jun 22${TO}26`);
    swipe(content(card), ...RIGHT);
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(`Jun 8${TO}12`);

    document.body.innerHTML = '';
    answerAllDay();
    const grid = await mount({ view: 'grid', time_grid: { days_to_show: 5 } });
    // Two of the five days drawn: home holds today, Wednesday.
    await measure(grid, 340);
    expect(range(grid)).toBe(`Jun 17${TO}18`);
    // The last page is as long as the others, so it ends on Friday by showing Thursday again.
    swipe(content(grid), ...LEFT);
    await settle(grid);
    expect(range(grid)).toBe(`Jun 18${TO}19`);
    swipe(content(grid), ...LEFT);
    await settle(grid);
    expect(range(grid)).toBe(`Jun 22${TO}23`);
    swipe(content(grid), ...RIGHT);
    await settle(grid);
    expect(range(grid)).toBe(`Jun 18${TO}19`);
  }, 30_000);

  it('adds quick swipes up, from the page asked for rather than the one still drawn', async () => {
    const card = await mount();
    holdAnswers();

    swipe(content(card), ...LEFT);
    swipe(content(card), ...LEFT);
    held.forEach((release) => release());
    held = [];
    await settle(card);
    expect(range(card)).toBe(`Jun 29${TO}Jul 5`);
  });

  it(`starts no swipe within ${Constants.UI.SWIPE_EDGE_GUARD}px of either edge of the screen`, async () => {
    const card = await mount();
    const guard = Constants.UI.SWIPE_EDGE_GUARD;
    const width = window.innerWidth;

    swipe(content(card), [guard - 1, 300], [guard + 120, 300]);
    await settle(card);
    expect(range(card)).toBe(HOME);
    swipe(content(card), [width - guard + 1, 300], [width - guard - 120, 300]);
    await settle(card);
    expect(range(card)).toBe(HOME);

    swipe(content(card), [guard, 300], [guard + 120, 300]);
    await settle(card);
    expect(range(card)).toBe(PREVIOUS);

    swipe(content(card), [width - guard, 300], [width - guard - 120, 300]);
    await settle(card);
    expect(range(card)).toBe(HOME);
  });

  it('turns around reading right to left, as the arrows do', async () => {
    // happy-dom computes no direction from a dir attribute, so the card is told it the way a
    // browser would answer, for its own element alone.
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      return element.localName === 'ha-card'
        ? ({ ...style, direction: 'rtl' } as CSSStyleDeclaration)
        : style;
    });
    const card = await mount();

    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).toBe(PREVIOUS);

    swipe(content(card), ...RIGHT);
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });
});

describe('a swipe beside the taps and the hold', () => {
  it("leaves the card's tap where it was: a tap runs it, a swipe never does", async () => {
    const card = await mount({ tap_action: { action: 'navigate', navigation_path: '/x' } });

    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(hassActions).toEqual([]);

    pointer(content(card), 'pointerdown', 500, 300);
    pointer(content(card), 'pointerup', 503, 302);
    expect(hassActions).toEqual(['tap']);
    expect(range(card)).toBe(NEXT);
  });

  it('runs a hold that fired, and pages nothing, whatever the finger does after it', async () => {
    const card = await mount({ hold_action: { action: 'navigate', navigation_path: '/x' } });

    pointer(content(card), 'pointerdown', 600, 300);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD);
    for (const x of [570, 540, 510, 480]) pointer(content(card), 'pointermove', x, 300);
    pointer(content(card), 'pointerup', 480, 300);
    await settle(card);

    expect(hassActions).toEqual(['hold']);
    expect(range(card)).toBe(HOME);
  });

  it('keeps a hold that fired: its indicator stays and the days stay still as the finger slips', async () => {
    const card = await mount({ hold_action: { action: 'navigate', navigation_path: '/x' } });

    pointer(content(card), 'pointerdown', 600, 300);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD);
    expect(internals(card)._holdIndicator).not.toBeNull();
    pointer(content(card), 'pointermove', 540, 300);
    pointer(content(card), 'pointermove', 480, 300);
    expect(internals(card)._holdIndicator).not.toBeNull();
    expect(content(card).hasAttribute('style')).toBe(false);

    pointer(content(card), 'pointerup', 480, 300);
    expect(hassActions).toEqual(['hold']);
  });

  it('pages from a swipe that began on an event, and never opens it; a tap still does', async () => {
    const card = await mount({ event_tap_action: { action: 'details' } });
    const opened = vi.spyOn(internals(card), '_runEventAction').mockImplementation(() => {});
    const event = root(card).querySelector('.event-interactive')!;
    expect(event).not.toBeNull();

    swipe(event, ...LEFT);
    // The click a browser that does not retarget derives from the gesture names the event.
    event.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(opened).not.toHaveBeenCalled();

    const next = root(card).querySelector('.event-interactive')!;
    pointer(next, 'pointerdown', 500, 300);
    pointer(next, 'pointerup', 502, 301);
    expect(opened).toHaveBeenCalledTimes(1);
  });
});

/** The last finger lifting, as a browser says it. */
const lifted = () =>
  Object.assign(new Event('touchend', { bubbles: true, composed: true }), { touches: [] });

describe("the card's ripple after a swipe", () => {
  /**
   * Home Assistant's ripple, for its press alone: it follows one primary press at a time through
   * the events on its control, `ha-card`, and holds it until a `touchend` or a `click` reaches the
   * control (`ha-ripple` in Home Assistant's frontend). Another pointer's press is ignored while
   * one is held.
   */
  class RippleStub extends HTMLElement {
    pressedBy: number | null = null;

    connectedCallback(): void {
      for (const type of ['pointerdown', 'touchend', 'click']) {
        this.parentElement!.addEventListener(type, this);
      }
    }

    handleEvent(ev: Event): void {
      if (ev.type !== 'pointerdown') {
        this.pressedBy = null;
        return;
      }
      const press = ev as PointerEvent;
      if (press.isPrimary && this.pressedBy === null) this.pressedBy = press.pointerId;
    }
  }
  if (!customElements.get('ha-ripple')) customElements.define('ha-ripple', RippleStub);

  const TAP = { tap_action: { action: 'navigate', navigation_path: '/x' } } as const;
  const ripple = (card: CardUnderTest): RippleStub =>
    haCard(card).querySelector<RippleStub>(':scope > ha-ripple')!;
  const firstDay = (card: CardUnderTest): Element => root(card).querySelector('.date-column')!;

  /** The `touchend`s the card itself sent `ha-card`, rather than one bubbling up to it. */
  function sentByCard(card: CardUnderTest): Event[] {
    const sent: Event[] = [];
    haCard(card).addEventListener('touchend', (ev) => {
      if (ev.target === haCard(card)) sent.push(ev);
    });
    return sent;
  }

  /**
   * What a browser sends once a pointer has lifted, after the render the lift asked for, and
   * then the task after it. A finger's `touchend` goes to the node it went down on, drawn or
   * not; a pen's `click` only to a node the press and the lift share, and there is none once the
   * press's own node is gone.
   */
  async function afterLift(card: CardUnderTest, origin: Element, kind: PointerKind): Promise<void> {
    await card.updateComplete;
    if (kind === 'touch') {
      origin.dispatchEvent(lifted());
    } else if (origin.isConnected) {
      origin.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    }
    vi.advanceTimersByTime(0);
  }

  /** A finger on the next arrow, which keeps its press from the card and pages forward. */
  function pressNext(card: CardUnderTest): void {
    const next = root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[2];
    pointer(next, 'pointerdown', 700, 40, { id: 1 });
    pointer(next, 'pointerup', 700, 40, { id: 1 });
    next.dispatchEvent(lifted());
    next.click();
  }

  it.each(['touch', 'pen'] as const)(
    'lets go of a swipe by %s back to a page already drawn, which takes its days away',
    async (kind) => {
      const card = await mount(TAP);
      pressNext(card);
      await settle(card);
      expect(range(card)).toBe(NEXT);
      // The arrow keeps its press, so the ripple never had it.
      expect(ripple(card).pressedBy).toBeNull();

      const origin = firstDay(card);
      swipe(origin, ...RIGHT, { kind, id: 2 });
      expect(ripple(card).pressedBy).toBe(2);
      await afterLift(card, origin, kind);

      expect(range(card)).toBe(HOME);
      expect(origin.isConnected).toBe(false);
      expect(ripple(card).pressedBy).toBeNull();
    },
  );

  it.each(['touch', 'pen'] as const)(
    'sends nothing of its own after a swipe by %s whose touchend or click reaches the card',
    async (kind) => {
      const card = await mount(TAP);
      const sent = sentByCard(card);
      // A page still loading keeps the days drawn, the press's own among them.
      holdAnswers();

      const origin = firstDay(card);
      swipe(origin, ...RIGHT, { kind, id: 2 });
      expect(ripple(card).pressedBy).toBe(2);
      await afterLift(card, origin, kind);

      expect(origin.isConnected).toBe(true);
      expect(ripple(card).pressedBy).toBeNull();
      expect(sent).toEqual([]);
    },
  );

  it('ends the lost press first when the next touch comes before the card ended it', async () => {
    const card = await mount(TAP);
    pressNext(card);
    await settle(card);
    const origin = firstDay(card);
    swipe(origin, ...RIGHT, { id: 2 });
    await card.updateComplete;
    origin.dispatchEvent(lifted());
    expect(origin.isConnected).toBe(false);

    // The next finger, before the task that would have ended the swipe's press.
    pointer(firstDay(card), 'pointerdown', 500, 300, { id: 3 });
    expect(ripple(card).pressedBy).toBe(3);
    // And the swipe's task, when it comes, leaves the new press alone.
    vi.advanceTimersByTime(0);
    expect(ripple(card).pressedBy).toBe(3);
  });

  it("leaves a finger's held press alone when a pen comes and goes beside it", async () => {
    const card = await mount(TAP);
    const day = firstDay(card);
    pointer(day, 'pointerdown', 500, 300, { id: 2 });
    pointer(day, 'pointerdown', 520, 300, { id: 3, kind: 'pen' });
    pointer(day, 'pointercancel', 520, 300, { id: 3, kind: 'pen' });
    vi.advanceTimersByTime(0);
    expect(ripple(card).pressedBy).toBe(2);
  });
});

describe('where a swipe pages nothing at all', () => {
  beforeEach(answerAllDay);

  /** A plain touch on the days: did the card start a gesture for it? */
  function armsFor(card: CardUnderTest): boolean {
    pointer(content(card), 'pointerdown', 600, 300);
    const armed = internals(card)._activePointerId !== null;
    pointer(content(card), 'pointercancel', 600, 300);
    return armed;
  }

  it('pages, arms and declares nothing on a card without the date navigation', async () => {
    const card = await mount({ toolbar: { ...NAVIGATION_ONLY, refresh: true, navigation: false } });
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);
    expect(armsFor(card)).toBe(false);

    const before = callApi.mock.calls.length;
    swipe(content(card), ...LEFT);
    await settle(card);
    expect(callApi.mock.calls.length).toBe(before);
  });

  it('pages nothing and declares nothing on a card without a toolbar', async () => {
    const card = await mount({ toolbar: undefined });
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);
    expect(armsFor(card)).toBe(false);
  });

  it('pages nothing while the card is being edited', async () => {
    for (const flag of ['preview', 'editMode'] as const) {
      document.body.innerHTML = '';
      const card = await mount({}, flag);
      expect(haCard(card).classList.contains('swipe-paging')).toBe(false);
      expect(armsFor(card)).toBe(false);
      swipe(content(card), ...LEFT);
      await settle(card);
      expect(range(card)).toBe(HOME);
    }
  });

  it('leaves crammed Grid and Columns their sideways scroll, and swipes either with room', async () => {
    // Seven days that will not go below seven: at 300px every one is narrower than
    // min_day_width, so cramp holds them all and the grid scrolls sideways.
    const crammed = { min_days_fallback: 'cramp', min_days_to_show: 7 } as const;
    const grid = await mount({ view: 'grid', time_grid: crammed });
    await measure(grid, 300);
    expect(grid.effectiveView).toBe('grid');
    expect(haCard(grid).classList.contains('swipe-paging')).toBe(false);
    // The events area scrolls them (backlog item 663), here resting between its edges, where a
    // swipe only scrolls.
    Object.defineProperties(content(grid), {
      clientWidth: { value: 300 },
      scrollWidth: { value: 700 },
    });
    content(grid).scrollLeft = 100;
    expect(armsFor(grid)).toBe(false);
    swipe(content(grid), ...LEFT);
    await settle(grid);
    expect(range(grid)).toBe(HOME);

    // Given room for its seven days the same grid is not crammed, and swipes.
    await measure(grid, 1200);
    expect(haCard(grid).classList.contains('swipe-paging')).toBe(true);
    swipe(content(grid), ...LEFT);
    await settle(grid);
    expect(range(grid)).toBe(NEXT);

    // Crammed Columns scroll their days sideways in the events area too (backlog item 663).
    document.body.innerHTML = '';
    const column = await mount({ view: 'column', column: crammed });
    await measure(column, 300);
    expect(column.effectiveView).toBe('column');
    expect(haCard(column).classList.contains('days-scroll')).toBe(true);
    expect(
      column.shadowRoot!.querySelector<HTMLElement>('.column-grid')!.style.gridTemplateColumns,
    ).toBe('repeat(7, minmax(140px, 1fr))');
    expect(haCard(column).classList.contains('swipe-paging')).toBe(false);
    swipe(content(column), ...LEFT);
    await settle(column);
    expect(range(column)).toBe(HOME);

    await measure(column, 1200);
    expect(haCard(column).classList.contains('days-scroll')).toBe(false);
    expect(
      column.shadowRoot!.querySelector<HTMLElement>('.column-grid')!.style.gridTemplateColumns,
    ).toBe('repeat(7, minmax(0, 1fr))');
    expect(haCard(column).classList.contains('swipe-paging')).toBe(true);
    swipe(content(column), ...LEFT);
    await settle(column);
    expect(range(column)).toBe(NEXT);
  });

  it('swipes a grid configured to cramp while it sheds days instead', async () => {
    const card = await mount({ view: 'grid', time_grid: { min_days_fallback: 'cramp' } });
    await measure(card, 300);
    expect(card.effectiveView).toBe('grid');
    expect(haCard(card).classList.contains('swipe-paging')).toBe(true);
    swipe(content(card), ...LEFT);
    await settle(card);
    expect(range(card)).not.toBe(HOME);
  });

  it('only takes a fresh outward touch from the edge of a horizontally scrolling grid', async () => {
    const card = await mount({
      view: 'grid',
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 7 },
    });
    await measure(card, 300);
    const area = daysScroller(card);
    const grid = gridIn(card);
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);

    area.scrollLeft = 60;
    pointer(grid, 'pointerdown', 600, 300);
    area.scrollLeft = 100;
    expect(touchMove(grid, 565, 300)).toBe(false);
    pointer(grid, 'pointermove', 480, 300);
    pointer(grid, 'pointerup', 480, 300);
    await settle(card);
    expect(range(card)).toBe(HOME);

    for (const [firstX, firstY, cancelable, scrollLeft] of [
      [640, 300, true, 100],
      [598, 325, true, 100],
      [565, 300, false, 100],
      [565, 300, true, 108],
    ] as const) {
      area.scrollLeft = scrollLeft;
      pointer(grid, 'pointerdown', 600, 300);
      expect(touchMove(grid, firstX, firstY, cancelable)).toBe(false);
      area.scrollLeft = 100;
      expect(touchMove(grid, 550, 300)).toBe(false);
      pointer(grid, 'pointermove', 480, 300);
      pointer(grid, 'pointerup', 480, 300);
    }
    await settle(card);
    expect(range(card)).toBe(HOME);

    // Chromium can settle a fraction outside the integer range at a fractional device scale.
    area.scrollLeft = 100.048;
    pointer(grid, 'pointerdown', 600, 300);
    expect(touchMove(grid, 565, 302)).toBe(true);
    expect(touchMove(grid, 560, 355)).toBe(false);
    expect(touchMove(grid, 520, 306)).toBe(false);
    pointer(grid, 'pointermove', 480, 309);
    pointer(grid, 'pointerup', 480, 309);
    await settle(card);
    expect(range(card)).toBe(HOME);

    pointer(grid, 'pointerdown', 600, 300);
    expect(touchMove(grid, 565, 302)).toBe(true);
    pointer(grid, 'pointermove', 480, 309);
    pointer(grid, 'pointerup', 480, 309);
    await settle(card);
    expect(range(card)).toBe(NEXT);
  });

  it('never turns the day from over lanes that scroll, and does from its date', async () => {
    answerAllDay();
    const card = await mount({
      view: 'grid',
      days_to_show: 1,
      start_date: 'today',
      entities: Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`),
      lanes: true,
    });
    await measure(card, 366);
    expect(card.effectiveView).toBe('grid');
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);
    expect(haCard(card).classList.contains('swipe-head')).toBe(true);
    const area = daysScroller(card);
    const home = range(card);

    for (const scrollLeft of [0, 60, 100]) {
      area.scrollLeft = scrollLeft;
      const hours = root(card).querySelector('.grid-day-body')!;
      for (const [from, to] of [LEFT, RIGHT]) {
        pointer(hours, 'pointerdown', ...from);
        expect(touchMove(hours, from[0] + (to[0] - from[0]) / 4, from[1])).toBe(false);
        pointer(hours, 'pointermove', ...to);
        pointer(hours, 'pointerup', ...to);
        await settle(card);
        expect(range(card)).toBe(home);
      }
    }

    // The date and the all-day events over the lanes turn the day, and the same people stay in view.
    swipe(root(card).querySelector('.grid-day-header')!, ...LEFT);
    await settle(card);
    expect(range(card)).not.toBe(home);
    expect(area.scrollLeft).toBe(100);
    swipe(root(card).querySelector('.grid-allday-band')!, ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(home);
    expect(area.scrollLeft).toBe(100);

    // With room for every lane at v7's 40px, which this card from before v8 keeps, the whole card
    // swipes again.
    await measure(card, 410);
    expect(haCard(card).classList.contains('days-scroll')).toBe(false);
    expect(haCard(card).classList.contains('swipe-paging')).toBe(true);
    // The offset goes with the scrolling: what the area keeps of it would cut off the hours.
    expect(area.scrollLeft).toBe(0);
  });

  it('goes back to the start once the filter leaves only lanes that fit', async () => {
    answerAllDay();
    const card = await mount({
      view: 'grid',
      days_to_show: 1,
      entities: Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`),
      lanes: true,
      toolbar: { ...NAVIGATION_ONLY, legend: 'menu' },
    });
    await measure(card, 366);
    const area = daysScroller(card);
    area.scrollLeft = 60;
    card.requestUpdate();
    await settle(card);
    expect(area.scrollLeft).toBe(60);
    const { _calendarFilter: filter, _lanes: lanes } = card as unknown as {
      _calendarFilter: { toggleCalendar(id: string): void };
      _lanes: { lanesDrawn: ReadonlyArray<{ key: string }> };
    };
    for (const { key } of lanes.lanesDrawn.slice(0, 3)) filter.toggleCalendar(key);
    await settle(card);
    expect(haCard(card).classList.contains('days-scroll')).toBe(false);
    expect(area.scrollLeft).toBe(0);
  });

  it('holds a day’s date beside the hour axis’s track, labels or none', async () => {
    answerAllDay();
    const box = (left: number, width: number) => new DOMRect(left, 0, width, 100);
    const measured = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.matches('.grid-container')) return box(10, 600);
        return this.matches('.grid-day-body') ? box(73, 537) : box(0, 0);
      });
    const card = await mount({
      view: 'grid',
      days_to_show: 1,
      entities: Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`),
      lanes: true,
      time_grid: { axis_width: '62px', show_axis_labels: false },
    });
    await measure(card, 300);
    expect(gridIn(card).style.getPropertyValue('--calendar-card-grid-day-start')).toBe('63px');
    measured.mockRestore();
  });

  it('starts and stops scrolling crammed days sideways without the date navigation', async () => {
    // Three days that never shed one, so the width moves only whether they are crammed, and no
    // swipe changes with it, nor a toolbar's plan: the scroll has to draw on its own (backlog
    // item 663).
    for (const view of ['grid', 'column'] as const) {
      document.body.innerHTML = '';
      const block = {
        min_days_fallback: 'cramp',
        min_days_to_show: 3,
        min_day_width: 100,
      } as const;
      const card = await mount({
        view,
        days_to_show: 3,
        toolbar: { ...NAVIGATION_ONLY, show: false, navigation: false },
        ...(view === 'grid' ? { time_grid: block } : { column: block }),
      });
      const track = () =>
        root(card).querySelector<HTMLElement>(view === 'grid' ? '.grid-container' : '.column-grid')!
          .style.gridTemplateColumns;
      // What scrolls sideways takes a tab stop, which WebKit does not give a scroller itself.
      const stop = () => content(card).getAttribute('tabindex');
      await measure(card, 500);
      expect(haCard(card).classList.contains('days-scroll'), view).toBe(false);
      expect(track(), view).not.toContain('100px');
      expect(stop(), view).toBeNull();
      await measure(card, 260);
      expect(track(), view).toContain('minmax(100px, 1fr)');
      expect(stop(), view).toBe('0');
      expect(haCard(card).classList.contains('days-scroll'), view).toBe(true);
      await measure(card, 500);
      expect(haCard(card).classList.contains('days-scroll'), view).toBe(false);
      expect(track(), view).not.toContain('100px');
      expect(stop(), view).toBeNull();
    }
  });

  it.each([false, true])(
    'pages crammed days from the events area (reduced motion: %s)',
    async (reduced) => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: reduced && query.includes('prefers-reduced-motion: reduce'),
      }));
      // Columns and Grid scroll their crammed days in the events area (backlog item 663), so a fresh
      // swipe pages only from its edge. The sheet alone makes it the owner: only its widths are set
      // here, and the grid inside scrolls nothing of its own.
      for (const [view, block] of [
        ['column', 'column'],
        ['grid', 'time_grid'],
      ] as const) {
        document.body.innerHTML = '';
        const card = await mount({
          view,
          [block]: { min_days_fallback: 'cramp', min_days_to_show: 7 },
        });
        await measure(card, 300);
        expect(haCard(card).classList.contains('days-scroll'), view).toBe(true);
        const area = content(card);
        expect(getComputedStyle(area).overflowX, view).toBe('auto');
        const inner = root(card).querySelector<HTMLElement>(
          view === 'grid' ? '.grid-container' : '.column-grid',
        )!;
        expect(getComputedStyle(inner).overflowX, view).not.toBe('auto');
        Object.defineProperties(area, { clientWidth: { value: 300 }, scrollWidth: { value: 400 } });

        area.scrollLeft = 60;
        pointer(inner, 'pointerdown', 600, 300);
        expect(touchMove(inner, 565, 302), view).toBe(false);
        pointer(inner, 'pointermove', 480, 309);
        pointer(inner, 'pointerup', 480, 309);
        await settle(card);
        expect(range(card), view).toBe(HOME);

        area.scrollLeft = 100;
        expect(area.scrollLeft, view).toBe(100);
        pointer(inner, 'pointerdown', 600, 300);
        expect(touchMove(inner, 565, 302), view).toBe(true);
        pointer(inner, 'pointermove', 480, 309);
        pointer(inner, 'pointerup', 480, 309);
        await settle(card);
        expect(range(card), view).toBe(NEXT);
        expect(area.scrollLeft, view).toBe(0);

        pointer(inner, 'pointerdown', 600, 300);
        expect(touchMove(inner, 565, 302), view).toBe(false);
        pointer(inner, 'pointermove', 480, 309);
        pointer(inner, 'pointerup', 480, 309);
        await settle(card);
        expect(range(card), view).toBe(NEXT);
      }
    },
  );

  it('takes a fresh swipe from either side of a crammed grid that fits without overflow', async () => {
    const card = await mount({
      view: 'grid',
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 7 },
    });
    await measure(card, 380);
    daysScroller(card, 0);
    const grid = gridIn(card);
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);

    pointer(grid, 'pointerdown', 600, 300);
    expect(touchMove(grid, 598, 324)).toBe(false);
    pointer(grid, 'pointermove', 598, 390);
    pointer(grid, 'pointerup', 598, 390);
    await settle(card);
    expect(range(card)).toBe(HOME);

    for (const [start, first, end, page] of [
      [600, 565, 480, NEXT],
      [480, 515, 600, HOME],
    ] as const) {
      pointer(grid, 'pointerdown', start, 300);
      expect(touchMove(grid, first, 302)).toBe(true);
      pointer(grid, 'pointermove', end, 309);
      pointer(grid, 'pointerup', end, 309);
      await settle(card);
      expect(range(card)).toBe(page);
    }
  });

  it('checks the owner in the physical direction, including a one-pixel RTL range', async () => {
    const card = await mount({
      view: 'grid',
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 7 },
    });
    await measure(card, 300);
    haCard(card).style.direction = 'rtl';
    const area = daysScroller(card, 1);
    area.style.direction = 'rtl';
    const grid = gridIn(card);

    // Reading right to left, a swipe to the right pages forward from the area's left edge, -1.
    const right = () => {
      pointer(grid, 'pointerdown', 480, 300);
      const claimed = touchMove(grid, 513, 300);
      pointer(grid, 'pointermove', 600, 310);
      pointer(grid, 'pointerup', 600, 310);
      return claimed;
    };
    area.scrollLeft = 0;
    expect(right()).toBe(false);
    expect(touchMove(grid, 600, 310)).toBe(false);
    area.scrollLeft = -1;
    expect(area.scrollLeft).toBe(-1);

    pointer(grid, 'pointerdown', 480, 300);
    expect(touchMove(grid, 513, 300)).toBe(true);
    pointer(grid, 'pointerdown', 529, 300, { id: 2, primary: false });
    pointer(grid, 'pointermove', 600, 310);
    pointer(grid, 'pointerup', 600, 310);
    await settle(card);
    expect(range(card)).toBe(HOME);

    expect(right()).toBe(true);
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(area.scrollLeft).toBe(0);
  });

  it('swipes a grid that falls back to the list, and every view with the arrows', async () => {
    for (const view of ['list', 'column', 'grid'] as const) {
      document.body.innerHTML = '';
      const card = await mount({ view });
      expect(haCard(card).classList.contains('swipe-paging')).toBe(true);
      swipe(content(card), ...LEFT);
      await settle(card);
      expect(range(card)).toBe(NEXT);
    }
  });

  it('arms for a touch on a card that swipes, even with no action of its own', async () => {
    const card = await mount();
    expect(haCard(card).classList.contains('swipe-paging')).toBe(true);
    expect(armsFor(card)).toBe(true);
  });
});

describe('what a card that swipes declares to the browser', () => {
  const CSS = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

  it('hands it vertical panning and pinch zoom on the paging card and the switcher only', () => {
    const rules = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , body]) => body.includes('touch-action'))
      .map(([, prelude, body]) => ({
        selectors: prelude.split(',').map((selector) => selector.replace(/\s+/g, ' ').trim()),
        declarations: body
          .split(';')
          .map((declaration) => declaration.replace(/\s+/g, ' ').trim())
          .filter(Boolean),
      }));
    // The fallback first: a browser that does not know pinch-zoom drops the second whole.
    const declarations = ['touch-action: pan-y', 'touch-action: pan-y pinch-zoom'];
    // The card, which the header and its controls take, since a swipe starts anywhere on it but
    // a control; and again the body and everything in it, because a scroll container hands its
    // own axis back over a restriction it inherits.
    expect(rules).toEqual([
      {
        selectors: [
          'ha-card.swipe-paging',
          'ha-card.swipe-paging .content-container',
          'ha-card.swipe-paging .content-container *',
        ],
        declarations,
      },
      // Full Month on a card that scrolls on its own turns up and down on its weeks as well
      // (backlog item 1066), so they hand the browser no panning at all.
      {
        selectors: ['ha-card.swipe-down .month-container', 'ha-card.swipe-down .month-container *'],
        declarations: ['touch-action: none', 'touch-action: pinch-zoom'],
      },
      // A grid whose lanes scroll under one day keeps its hours to the browser, and turns the day
      // from what stays over them.
      {
        selectors: [
          'ha-card.swipe-head',
          'ha-card.swipe-head:not(.days-slide) .grid-head',
          'ha-card.swipe-head:not(.days-slide) .grid-head *',
        ],
        declarations,
      },
      {
        selectors: [
          'ha-card.swipe-head:not(.days-slide) .grid-allday-row:not(:has(.grid-band-lanes)) *',
        ],
        declarations,
      },
      { selectors: ['.view-switcher', '.view-switcher-pill'], declarations },
      // Days of Grid that slide are moved by the card, which a finger across them reaches everywhere.
      {
        selectors: [
          'ha-card.days-slide .content-container',
          'ha-card.days-slide .content-container *',
        ],
        declarations,
      },
    ]);
  });
});

describe('the motion of a swipe over Day Cards', () => {
  interface Asked {
    element: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    cancel: ReturnType<typeof vi.fn>;
  }
  let asked: Asked[] = [];

  /** Records every animation asked for, and stands in for it. */
  function recordAnimations(): void {
    asked = [];
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
      this: HTMLElement,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      const cancel = vi.fn();
      asked.push({
        element: this,
        keyframes: keyframes as Keyframe[],
        options: options as KeyframeAnimationOptions,
        cancel,
      });
      return { cancel } as unknown as Animation;
    });
  }

  function reduceMotion(reduce: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    }));
  }

  /** The offset the days are drawn at, in CSS pixels, read off their inline transform. */
  function offset(card: CardUnderTest): number | null {
    const transform = content(card).style.transform;
    if (!transform) return null;
    return Number(/translateX\((-?[\d.]+)px\)/.exec(transform)![1]);
  }

  beforeEach(() => {
    reduceMotion(false);
    recordAnimations();
  });

  it('lets the days follow the finger with resistance, never past the cap', async () => {
    const card = await mount({ view: 'column' });
    const days = content(card);
    const cap = Constants.UI.SWIPE_NUDGE_MAX;

    pointer(days, 'pointerdown', 600, 300);
    pointer(days, 'pointermove', 590, 300);
    const first = offset(card)!;
    expect(first).toBeLessThan(0);
    expect(Math.abs(first)).toBeLessThan(10);

    pointer(days, 'pointermove', 540, 300);
    const second = offset(card)!;
    expect(second).toBeLessThan(first);

    pointer(days, 'pointermove', 100, 300);
    const far = offset(card)!;
    expect(far).toBeLessThan(second);
    expect(far).toBeGreaterThanOrEqual(-cap);

    pointer(days, 'pointermove', 1000, 300);
    expect(offset(card)!).toBeGreaterThan(0);
    expect(offset(card)!).toBeLessThanOrEqual(cap);
    pointer(days, 'pointercancel', 1000, 300);
  });

  it('keeps the days still while the finger goes mostly up or down', async () => {
    const card = await mount({ view: 'column' });
    const days = content(card);

    pointer(days, 'pointerdown', 600, 300);
    pointer(days, 'pointermove', 590, 330);
    expect(offset(card)).toBeNull();

    pointer(days, 'pointermove', 520, 310);
    expect(offset(card)).not.toBeNull();
    pointer(days, 'pointermove', 520, 400);
    expect(offset(card)).toBeNull();
    pointer(days, 'pointercancel', 520, 400);
  });

  it('springs the days back as the gesture ends, and leaves no style behind', async () => {
    const card = await mount({ view: 'column' });
    const days = content(card);
    expect(days.hasAttribute('style')).toBe(false);

    pointer(days, 'pointerdown', 600, 300);
    pointer(days, 'pointermove', 560, 300);
    const moved = offset(card)!;
    pointer(days, 'pointercancel', 560, 300);

    expect(days.hasAttribute('style')).toBe(false);
    expect(asked).toHaveLength(1);
    expect(asked[0].element).toBe(days);
    expect(asked[0].keyframes).toEqual([
      { transform: `translateX(${moved.toFixed(1)}px)` },
      { transform: 'translateX(0)' },
    ]);
    expect(asked[0].options.duration).toBe(Constants.TIMING.SWIPE_SPRING_BACK);
  });

  it('slides the new page in from the side the finger came from, once it is drawn', async () => {
    const card = await mount({ view: 'column' });
    const release = holdAnswers();

    swipe(content(card), ...LEFT);
    await settle(card);
    // The spring-back only: the page asked for is not drawn yet, home's days still are.
    expect(asked).toHaveLength(1);
    expect(internals(card)._pages.pageShown).toBeNull();

    release();
    await settle(card);
    expect(internals(card)._pages.pageShown).not.toBeNull();
    expect(range(card)).toBe(NEXT);
    expect(asked).toHaveLength(2);
    expect(asked[1].element).toBe(content(card));
    expect(asked[1].keyframes).toEqual([
      {
        transform: `translateX(${Constants.UI.SWIPE_ARRIVAL_OFFSET}px)`,
        opacity: Constants.UI.ARRIVAL_OPACITY,
      },
      { transform: 'translateX(0)', opacity: 1 },
    ]);
    expect(asked[1].options.duration).toBe(Constants.TIMING.SWIPE_ARRIVAL);

    // Drawn once is arrived: a later render slides nothing.
    card.requestUpdate();
    await settle(card);
    expect(asked).toHaveLength(2);

    answerFromFixture();
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(asked[asked.length - 1].keyframes[0]).toEqual({
      transform: `translateX(-${Constants.UI.SWIPE_ARRIVAL_OFFSET}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });
  });

  it('turns a page already loaded at once: its arrival takes over from the spring-back', async () => {
    const card = await mount({ view: 'column' });
    swipe(content(card), ...LEFT);
    await settle(card);
    const before = asked.length;

    // Home is loaded already, so it is drawn in the update straight after the finger lifts.
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(HOME);
    const [springBack, arrival] = asked.slice(before);
    expect(springBack.keyframes[1]).toEqual({ transform: 'translateX(0)' });
    expect(arrival.keyframes[0]).toEqual({
      transform: `translateX(-${Constants.UI.SWIPE_ARRIVAL_OFFSET}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });
    expect(springBack.cancel).toHaveBeenCalled();
    expect(arrival.cancel).not.toHaveBeenCalled();
  });

  /** A switcher and Reset beside the arrows. */
  const SWITCHER: Partial<Types.Config> = {
    toolbar: { ...NAVIGATION_ONLY, view_switcher: true, reset: true },
    column: { min_days_to_show: 7 },
  };
  /** Picks a layout from the switcher, or from its menu where the card is too narrow for it. */
  const pick = async (card: CardUnderTest, view: Types.EffectiveView) => {
    await pickView(card, view);
    await settle(card);
  };

  it('uses the page-turn arrival on a layout pick and fades in place after Reset', async () => {
    const card = await mount(SWITCHER);
    await measure(card, 1400);
    await pick(card, 'month');
    expect(card.effectiveView).toBe('month');
    expect(asked).toHaveLength(1);
    expect(asked[0].element).toBe(content(card));
    expect(asked[0].keyframes).toEqual([
      { transform: 'translateX(20px)', opacity: 0.25 },
      { transform: 'translateX(0)', opacity: 1 },
    ]);
    expect(asked[0].options).toEqual({ duration: 220, easing: 'ease-out', fill: 'backwards' });

    // The layout already drawn changes nothing, and fades nothing.
    await pick(card, 'month');
    expect(asked).toHaveLength(1);

    // Reset brings List back, and fades it in the same way.
    root(card).querySelector<HTMLButtonElement>('.reset-button')!.click();
    await settle(card);
    expect(card.effectiveView).toBe('list');
    expect(asked).toHaveLength(2);
    expect(asked[1].keyframes).toEqual([{ opacity: 0.25 }, { opacity: 1 }]);
  });

  it('fades nothing for a Reset that only hides a calendar again', async () => {
    const card = await mount({
      entities: ['calendar.anna', 'calendar.ben'],
      toolbar: { ...NAVIGATION_ONLY, legend: 'chips', reset: true },
    });
    await measure(card, 1400);
    root(card)
      .querySelector<HTMLButtonElement>('.legend-chip[data-calendar="profile:ben"]')!
      .click();
    await settle(card);
    expect(root(card).querySelector('.reset-button')).not.toBeNull();
    root(card).querySelector<HTMLButtonElement>('.reset-button')!.click();
    await settle(card);
    expect(asked).toEqual([]);
  });

  it('fades nothing for a pick the width still draws as List, nor where less motion is asked', async () => {
    const card = await mount(SWITCHER);
    await measure(card, 410);
    await pick(card, 'column');
    expect(card.effectiveView).toBe('list');
    expect(asked).toEqual([]);

    reduceMotion(true);
    await pick(card, 'month');
    expect(card.effectiveView).toBe('month');
    expect(asked).toEqual([]);
  });

  it("ends the waiting days' dim under its motion, which would show once the arrival ends", async () => {
    // Days waiting for another page dim through a transition (`.page-pending`), set and cleared
    // around the update that starts an arrival. In Chromium and WebKit that transition outlived
    // its class once the arrival animated the same opacity, and dropped the days to half opacity
    // for 50 to 75 ms as the arrival ended. happy-dom runs no transition, so one stands in for it.
    const card = await mount({ view: 'column' });
    swipe(content(card), ...LEFT);
    await settle(card);
    const days = content(card);
    const dim = { transitionProperty: 'opacity', cancel: vi.fn() };
    const other = { transitionProperty: 'color', cancel: vi.fn() };
    days.getAnimations = () => [dim, other] as unknown as Animation[];
    const before = asked.length;

    swipe(days, ...RIGHT);
    await settle(card);
    expect(range(card)).toBe(HOME);
    expect(asked.slice(before).map((a) => a.element)).toEqual([days, days]);
    expect(dim.cancel).toHaveBeenCalled();
    expect(other.cancel).not.toHaveBeenCalled();
  });

  it('slides a day in as well that a swipe on its date turned to, over lanes that scroll', async () => {
    answerAllDay();
    const card = await mount({
      view: 'grid',
      days_to_show: 1,
      entities: Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`),
      lanes: true,
    });
    await measure(card, 366);
    expect(haCard(card).classList.contains('swipe-head')).toBe(true);
    swipe(root(card).querySelector('.grid-day-header')!, ...LEFT);
    await settle(card);
    expect(asked.map(({ options }) => options.duration)).toEqual([
      Constants.TIMING.SWIPE_SPRING_BACK,
      Constants.TIMING.SWIPE_ARRIVAL,
    ]);
  });

  it('slides nothing in once the card no longer swipes, home included', async () => {
    const card = await mount({ view: 'column' });
    swipe(content(card), ...LEFT);
    await settle(card);
    const before = asked.length;

    // Home forgotten and held back, so the swipe home waits for it; meanwhile the date
    // navigation goes, and home is asked for by nothing but the swipe.
    localStorage.clear();
    EventUtils.clearPageStore();
    const release = holdAnswers();
    swipe(content(card), ...RIGHT);
    await settle(card);
    expect(internals(card)._pages.pageRequested).toBeNull();
    card.setConfig(buildConfig({ ...BASE, toolbar: { ...NAVIGATION_ONLY, navigation: false } }));
    await settle(card);
    release();
    await settle(card);
    release();
    await settle(card);

    expect(internals(card)._pages.pageShown).toBeNull();
    // The swipe's spring-back, and no arrival.
    expect(asked.slice(before).map((a) => a.keyframes[0])).toEqual([
      { transform: expect.stringMatching(/^translateX\(\d/) },
    ]);
  });

  it('slides nothing in when reduced motion is asked for before the page arrives', async () => {
    const card = await mount({ view: 'column' });
    const release = holdAnswers();
    swipe(content(card), ...LEFT);
    await settle(card);
    expect(asked).toHaveLength(1);

    reduceMotion(true);
    release();
    await settle(card);
    expect(internals(card)._pages.pageShown).not.toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('slides a page the arrows or home turned to in from the way it went, less far than a swipe', async () => {
    // Backlog item 556: the arrows page as a swipe does, from the inline end going forward and
    // the inline start going back, readable from the first frame.
    const card = await mount();
    const arrow = (which: 0 | 1 | 2) =>
      root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[which].click();
    const from = (dx: number) => ({
      transform: `translateX(${dx}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });

    arrow(2);
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(asked).toHaveLength(1);
    expect(asked[0].element).toBe(content(card));
    expect(asked[0].keyframes).toEqual([
      from(Constants.UI.STEP_ARRIVAL_OFFSET),
      { transform: 'translateX(0)', opacity: 1 },
    ]);
    expect(asked[0].options.duration).toBe(Constants.TIMING.SWIPE_ARRIVAL);

    // Home, going back in time, comes from the inline start.
    arrow(1);
    await settle(card);
    expect(range(card)).toBe(HOME);
    expect(asked).toHaveLength(2);
    expect(asked[1].keyframes[0]).toEqual(from(-Constants.UI.STEP_ARRIVAL_OFFSET));
    expect(Constants.UI.STEP_ARRIVAL_OFFSET).toBeLessThan(Constants.UI.SWIPE_ARRIVAL_OFFSET);

    // Home with the card already home turns no page, and slides none in.
    arrow(1);
    await settle(card);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.HOME_CONFIRMATION);
    await settle(card);
    expect(asked).toHaveLength(2);
  });

  it('slides nothing in for a page the arrows turned to where less motion is asked for', async () => {
    reduceMotion(true);
    const card = await mount();
    root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(asked).toEqual([]);
  });

  it('slides a page the arrows turned to in from the other side reading right to left', async () => {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      return element.localName === 'ha-card'
        ? ({ ...style, direction: 'rtl' } as CSSStyleDeclaration)
        : style;
    });
    const card = await mount();
    root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(asked[0].keyframes[0]).toEqual({
      transform: `translateX(-${Constants.UI.STEP_ARRIVAL_OFFSET}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });
  });

  it('slides a page the arrows turned to in on a grid without CSS swipe paging', async () => {
    answerAllDay();
    const crammed = { min_days_fallback: 'cramp', min_days_to_show: 7 } as const;
    const card = await mount({ view: 'grid', time_grid: crammed });
    await measure(card, 300);
    expect(haCard(card).classList.contains('swipe-paging')).toBe(false);
    root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(asked).toHaveLength(1);
    expect(asked[0].keyframes[0]).toEqual({
      transform: `translateX(${Constants.UI.STEP_ARRIVAL_OFFSET}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });
  });

  it('lets a page asked for since take the arrival with it', async () => {
    const card = await mount({ view: 'column' });
    const release = holdAnswers();
    const arrow = (which: 0 | 2) =>
      root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[which].click();

    swipe(content(card), ...LEFT);
    arrow(2);
    await settle(card);
    // Back by the arrows to the page the swipe asked for, which was never drawn for it.
    arrow(0);
    release();
    await settle(card);
    release();
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(internals(card)._pages.pageShown).not.toBeNull();
    // The swipe's spring-back, then one arrival, the last arrow's: from the inline end, since the page
    // comes after the one on screen till then, whatever was asked for in between.
    expect(asked).toHaveLength(2);
    expect(asked[1].keyframes[0]).toEqual({
      transform: `translateX(${Constants.UI.STEP_ARRIVAL_OFFSET}px)`,
      opacity: Constants.UI.ARRIVAL_OPACITY,
    });
  });

  it('moves nothing under reduced motion, and still pages', async () => {
    reduceMotion(true);
    const card = await mount();

    pointer(content(card), 'pointerdown', 600, 300);
    pointer(content(card), 'pointermove', 540, 300);
    expect(offset(card)).toBeNull();
    pointer(content(card), 'pointermove', 480, 300);
    pointer(content(card), 'pointerup', 480, 300);
    await settle(card);

    expect(range(card)).toBe(NEXT);
    expect(asked).toEqual([]);
    expect(content(card).hasAttribute('style')).toBe(false);
  });
});

describe('a crammed page turned any way (backlog item 725)', () => {
  beforeEach(answerAllDay);

  /** Columns and Grid, each crammed below `min_day_width` so their days scroll sideways. */
  const CRAMMED = [
    ['column', 'column'],
    ['grid', 'time_grid'],
  ] as const;
  const cramp = { min_days_fallback: 'cramp', min_days_to_show: 7 } as const;

  /** Has the card read right to left, as a browser answers for its own element alone. */
  function readRightToLeft(): void {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      return element.localName === 'ha-card'
        ? ({ ...style, direction: 'rtl' } as CSSStyleDeclaration)
        : style;
    });
  }

  /** A crammed card, measured, with its events area given room to scroll. */
  async function crammed(
    view: 'column' | 'grid',
    rtl: boolean,
    overrides: Partial<Types.Config> = {},
  ): Promise<CardUnderTest> {
    if (rtl) readRightToLeft();
    const block = view === 'grid' ? 'time_grid' : 'column';
    const card = await mount({ view, [block]: cramp, ...overrides });
    await measure(card, 300);
    daysScroller(card, 700);
    return card;
  }

  /** Scrolls the area along by `by` px toward its inline end, as a finger would. */
  function scrollAlong(card: CardUnderTest, by: number, rtl: boolean): HTMLElement {
    content(card).dispatchEvent(new Event('wheel'));
    const area = content(card);
    // Right to left, scrollLeft runs from 0 down.
    area.scrollLeft = rtl ? -by : by;
    expect(area.scrollLeft).toBe(rtl ? -by : by);
    return area;
  }

  async function press(card: CardUnderTest, which: 0 | 1 | 2): Promise<void> {
    root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[which].click();
    await settle(card);
  }

  for (const rtl of [false, true]) {
    const reading = rtl ? 'right to left' : 'left to right';

    it.each(CRAMMED)(`starts %s at its first day after either arrow, ${reading}`, async (view) => {
      const card = await crammed(view, rtl);

      scrollAlong(card, 90, rtl);
      await press(card, 2);
      expect(range(card)).toBe(NEXT);
      expect(content(card).scrollLeft).toBe(0);

      scrollAlong(card, 250, rtl);
      await press(card, 0);
      expect(range(card)).toBe(HOME);
      expect(content(card).scrollLeft).toBe(0);
    });

    it.each(CRAMMED)(
      `keeps the date the keyboard is on in view as %s turns, ${reading} (backlog item 946)`,
      async (view) => {
        const card = await crammed(view, rtl);
        const area = content(card);
        const dates = () => [...area.querySelectorAll<HTMLElement>('.column-day-header')];
        // Seven days of 100px in an area of 300: the last is drawn as far along as it is scrolled.
        const at = (along: number, width: number) => ({
          left: along,
          right: along + width,
          width,
          top: 0,
          bottom: 20,
          height: 20,
        });
        vi.spyOn(area, 'offsetWidth', 'get').mockReturnValue(300);
        area.getBoundingClientRect = () => at(0, 300) as DOMRect;
        const place = (index: number) => () =>
          at((rtl ? 200 - index * 100 : index * 100) - area.scrollLeft, 100) as DOMRect;
        let ringed = false;
        const matches = Element.prototype.matches;
        vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
          this: Element,
          selector: string,
        ) {
          return selector === ':focus-visible' ? ringed : matches.call(this, selector);
        });
        const focus = (index: number, ring: boolean) => {
          const date = dates()[index];
          date.tabIndex = 0;
          date.getBoundingClientRect = place(index);
          ringed = ring;
          date.focus();
          expect(root(card).activeElement).toBe(date);
        };
        const along = () => Math.abs(area.scrollLeft);

        scrollAlong(card, 400, rtl);
        focus(6, true);
        await press(card, 2);
        expect(range(card)).toBe(NEXT);
        expect(root(card).activeElement).toBe(dates()[6]);
        // As far as it takes, clear of the fade.
        expect(along()).toBe(432);

        // One in view at the page's start leaves the page there, as does one without a ring.
        scrollAlong(card, 400, rtl);
        focus(1, true);
        await press(card, 0);
        expect(along()).toBe(0);
        scrollAlong(card, 400, rtl);
        focus(6, false);
        await press(card, 2);
        expect(along()).toBe(0);
      },
    );

    it(`starts a crammed grid at its first day after the date picker and Home, ${reading}`, async () => {
      const card = await crammed('grid', rtl);

      scrollAlong(card, 700, rtl);
      pickHeadingDay(card, '2026-07-09');
      await settle(card);
      expect(range(card)).toBe(`Jul 6${TO}12`);
      expect(content(card).scrollLeft).toBe(0);

      scrollAlong(card, 400, rtl);
      await press(card, 1);
      expect(range(card)).toBe(HOME);
      expect(content(card).scrollLeft).toBe(0);
    });

    it(`starts a switch between two crammed layouts at the first day, ${reading}`, async () => {
      const card = await crammed('grid', rtl, {
        column: cramp,
        toolbar: { ...NAVIGATION_ONLY, view_switcher: true },
      } as Partial<Types.Config>);
      const pick = async (view: Types.EffectiveView) => {
        await pickView(card, view);
        await settle(card);
      };

      scrollAlong(card, 700, rtl);
      await pick('column');
      expect(card.effectiveView).toBe('column');
      expect(haCard(card).classList.contains('days-scroll')).toBe(true);
      expect(content(card).scrollLeft).toBe(0);

      scrollAlong(card, 300, rtl);
      await pick('grid');
      expect(card.effectiveView).toBe('grid');
      expect(content(card).scrollLeft).toBe(0);
    });

    it(`starts a switch to a list whose lanes scroll at its first lane, ${reading}`, async () => {
      const card = await crammed('grid', rtl, {
        entities: ['calendar.anna', 'calendar.ben'],
        lanes: true,
        toolbar: { ...NAVIGATION_ONLY, view_switcher: true },
      } as Partial<Types.Config>);
      const pick = async (view: Types.EffectiveView) => {
        await pickView(card, view);
        await settle(card);
      };

      scrollAlong(card, 150, rtl);
      await pick('list');
      expect(card.effectiveView).toBe('list');
      expect(haCard(card).classList.contains('lanes-scroll')).toBe(true);
      expect(content(card).scrollLeft).toBe(0);

      // A page turned in the list starts at its first lane too (backlog item 728).
      scrollAlong(card, 120, rtl);
      await press(card, 2);
      expect(range(card)).not.toBe(HOME);
      expect(content(card).scrollLeft).toBe(0);

      // And back to the crammed grid, which starts at its first day as before.
      scrollAlong(card, 90, rtl);
      await pick('grid');
      expect(card.effectiveView).toBe('grid');
      expect(content(card).scrollLeft).toBe(0);
    });
  }

  it('starts a held card put back after its update ran at its first day once it draws', async () => {
    // German's file held, then refused: the card waits under its first-paint hold, then draws.
    const german = TRANSLATIONS.de;
    forgetCardLanguage('de');
    delete TRANSLATIONS.de;
    let refuse!: () => void;
    setLanguageImporter(
      () => new Promise((_resolve, reject) => (refuse = () => reject(new Error('offline')))),
    );
    try {
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      card.setConfig(buildConfig({ ...BASE, view: 'grid', time_grid: cramp, language: 'de' }));
      card.hass = hass();
      const turn = () => new Promise((resolve) => setImmediate(resolve));
      document.body.appendChild(card);
      await turn();
      card.remove();
      await card.updateComplete;
      document.body.appendChild(card);
      await turn();
      expect(root(card).querySelector('ha-card')).toBeNull();

      refuse();
      await settle(card);
      const observers = RecordingResizeObserver.instances.filter(({ observed }) =>
        observed.includes(card),
      );
      const observer = observers[observers.length - 1];
      observer.callback([{ contentRect: { width: 300 } }]);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle(card);
      daysScroller(card, 700);
      const first = range(card);
      expect(content(card).scrollLeft).toBe(0);

      scrollAlong(card, 90, false);
      await press(card, 2);
      expect(range(card)).not.toBe(first);
      expect(content(card).scrollLeft).toBe(0);
    } finally {
      setLanguageImporter(undefined);
      forgetCardLanguage('de');
      TRANSLATIONS.de = german;
    }
  });

  it('starts the page at its first day under reduced motion too', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
    }));
    const card = await crammed('grid', false);

    scrollAlong(card, 90, false);
    await press(card, 2);
    expect(range(card)).toBe(NEXT);
    expect(content(card).scrollLeft).toBe(0);
  });

  it('starts the page once its days are drawn, not while the last page waits for them', async () => {
    const card = await crammed('grid', false);
    const release = holdAnswers();

    scrollAlong(card, 90, false);
    await press(card, 2);
    expect(internals(card)._pages.pageShown).toBeNull();
    expect(content(card).scrollLeft).toBe(90);

    release();
    await settle(card);
    expect(range(card)).toBe(NEXT);
    expect(internals(card)._pages.pageShown).not.toBeNull();
    expect(content(card).scrollLeft).toBe(0);
  });

  it.each(CRAMMED)("keeps the user's own scroll in %s while the page stays", async (view) => {
    const card = await crammed(view, false);

    // The arrows' page first, so what is kept is the scroll made after it.
    await press(card, 2);
    scrollAlong(card, 120, false);

    card.requestUpdate();
    await settle(card);
    card.hass = hass();
    await settle(card);
    await measure(card, 300);
    // Pressing the date the page already shows asks for no page at all.
    pickHeadingDay(card, '2026-06-24');
    await settle(card);

    expect(range(card)).toBe(NEXT);
    expect(content(card).scrollLeft).toBe(120);
  });

  describe('a list whose lanes scroll, paged any way (backlog item 728)', () => {
    /** A list of two lanes too wide for the card, which scroll sideways in the events area. */
    async function laned(rtl: boolean): Promise<CardUnderTest> {
      if (rtl) readRightToLeft();
      const card = await mount({
        view: 'list',
        entities: ['calendar.anna', 'calendar.ben'],
        lanes: true,
      } as Partial<Types.Config>);
      await measure(card, 300);
      expect(card.effectiveView).toBe('list');
      expect(haCard(card).classList.contains('lanes-scroll')).toBe(true);
      const area = content(card);
      expect(getComputedStyle(area).overflowX).toBe('auto');
      Object.defineProperties(area, {
        clientWidth: { value: 300 },
        scrollWidth: { value: 400 },
      });
      return card;
    }

    for (const rtl of [false, true]) {
      const reading = rtl ? 'right to left' : 'left to right';

      it(`starts at the first lane after either arrow, ${reading}`, async () => {
        const card = await laned(rtl);

        scrollAlong(card, 100, rtl);
        await press(card, 2);
        expect(range(card)).toBe(NEXT);
        expect(content(card).scrollLeft).toBe(0);

        scrollAlong(card, 60, rtl);
        await press(card, 0);
        expect(range(card)).toBe(HOME);
        expect(content(card).scrollLeft).toBe(0);
      });

      it(`starts at the first lane after the date picker and Home, ${reading}`, async () => {
        const card = await laned(rtl);

        scrollAlong(card, 100, rtl);
        pickHeadingDay(card, '2026-07-09');
        await settle(card);
        expect(range(card)).toBe(`Jul 6${TO}12`);
        expect(content(card).scrollLeft).toBe(0);

        scrollAlong(card, 80, rtl);
        await press(card, 1);
        expect(range(card)).toBe(HOME);
        expect(content(card).scrollLeft).toBe(0);
      });
    }

    it('starts at the first lane after a swipe past the last lane turns the page', async () => {
      const card = await laned(false);
      const matrix = root(card).querySelector<HTMLElement>('.lane-matrix')!;
      expect(matrix).not.toBeNull();

      // At the end of the lanes, a fresh swipe on toward it turns the page.
      scrollAlong(card, 100, false);
      pointer(matrix, 'pointerdown', 600, 300);
      expect(touchMove(matrix, 565, 302)).toBe(true);
      pointer(matrix, 'pointermove', 480, 309);
      pointer(matrix, 'pointerup', 480, 309);
      await settle(card);
      expect(range(card)).toBe(NEXT);
      expect(content(card).scrollLeft).toBe(0);
    });

    it("keeps the user's own lane scroll while the page stays", async () => {
      const card = await laned(false);

      await press(card, 2);
      scrollAlong(card, 70, false);

      card.requestUpdate();
      await settle(card);
      card.hass = hass();
      await settle(card);
      // Words in place of the switcher's pictograms draw the card again, and keep the scroll too.
      const updated = vi.spyOn(
        Object.getPrototypeOf(card) as { updated(changed: Map<PropertyKey, unknown>): void },
        'updated',
      );
      await measure(card, 330);
      expect(updated).toHaveBeenCalled();
      updated.mockRestore();
      expect(haCard(card).classList.contains('lanes-scroll')).toBe(true);
      expect(content(card).scrollLeft).toBe(70);
      // Pressing the date the page already shows asks for no page at all.
      pickHeadingDay(card, '2026-06-24');
      await settle(card);

      expect(range(card)).toBe(NEXT);
      expect(haCard(card).classList.contains('lanes-scroll')).toBe(true);
      expect(content(card).scrollLeft).toBe(70);
    });
  });
});
