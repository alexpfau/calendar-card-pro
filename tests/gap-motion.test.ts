/** A day opened out of a month like a gap, and the way back (`gap-motion.ts`, backlog item 1040). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING } from '../src/config/constants';
import { FilterController } from '../src/rendering/filter-controller';
import type { SwipeController } from '../src/rendering/swipe-controller';
import { setYearImporter } from '../src/utils/year-loader';
import * as Zone from '../src/utils/zone';
import { SERVER_ZONE, setZoneImporter } from '../src/utils/zone-loader';
import * as YearFile from '../src/year';
import * as ZoneModule from '../src/zone/index';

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
  readonly on: HTMLElement;
  readonly from: Keyframe;
  readonly to: Keyframe;
  readonly motion: { readonly playState: string };
  readonly options: KeyframeAnimationOptions;
}

let played: Played[] = [];
let calm = false;
/** The card's own color, and what something around it draws it at. */
let ground = '';
/** The ha-card's max-height, where a test holds it to one. */
let cap: string | null = null;
let scale = 1;
/** How much farther down than it was the year stands. */
/** How far over their place the dates over several days are, scrolled along with the hours. */
let above = 0;
/** A date that stands 40 px lower than the others by now. */
let moved: Element | null = null;
let rightToLeft = false;
let gutterWidth = 50;
let dayGutterWidth: number | undefined;
let gridHeightChange = 0;
let narrowGrid = false;
/** How long what slides takes, where that is longer than all else. */
let slides = TIMING.GAP;
/** Whether each motion takes as long as it is asked to, and fails as a browser's does once canceled. */
let honest = false;

/** March's weeks, 100 px each under 20 px of names, in an events area that starts at 100. */
const AREA = 100;
const NAMES = 20;
const WEEK = 100;
const topOf = (element: Element): number | undefined => {
  if (element.localName === 'ha-card') return 0;
  if (element.matches('.month-weekdays, .content-container')) return AREA;
  const months = element.closest('.year-month');
  if (months) {
    const all = [...months.parentElement!.querySelectorAll('.year-month')];
    return AREA + NAMES + WEEK * (all.indexOf(months) - all.findIndex(isMarch));
  }
  if (element.matches('.year-dates, .year-track, .columns-track, .columns-down, .columns-month'))
    return AREA;
  // The heads over several days stand 6 px under the numbers of the week over one.
  if (element.closest('.grid-day-header')) {
    const stays = element.closest('.grid-head')?.hasAttribute('data-pinned');
    return AREA + NAMES + 2 - (stays ? 0 : above);
  }
  if (element.matches('.legend-chips')) return 50;
  if (element.matches('.grid-axis, .grid-head, .grid-allday-row')) return AREA;
  const week = element.closest('.month-week');
  if (week) {
    const weeks = [...week.parentElement!.querySelectorAll('.month-week')];
    return AREA + NAMES + WEEK * weeks.indexOf(week);
  }
  // The numbers of the week over the day stand 4 px over a week's own.
  return element.closest('.week-row') ? AREA + NAMES - 4 : undefined;
};
/** March is the first month in view, by the name that opens it. */
const isMarch = (month: Element) =>
  month.querySelector('.year-month-name')?.getAttribute('aria-label')?.startsWith('March 2026') ??
  false;
/** Columns of months are 200 px wide, a day of a month 100, one of Grid 120 beside 50 of hours and one of the week over a day 50. */
const leftOf = (element: Element): number => {
  const narrowInset = narrowGrid ? 16 : 0;
  const head = element.closest('.grid-day-header');
  if (head) {
    const at = [...head.parentElement!.querySelectorAll('.grid-day-header')].indexOf(head);
    const gutter = head.closest('.grid-container')?.querySelector('.grid-axis');
    const left =
      narrowInset +
      (gutter ? (head.matches('.days-scroll *') ? 50 : (dayGutterWidth ?? 50)) : 0) +
      120 * at -
      head.closest('.content-container')!.scrollLeft;
    return rightToLeft ? 900 - left - widthOf(element) : left;
  }
  if (element.matches('.grid-axis')) return rightToLeft ? 900 - gutterWidth : narrowInset;
  if (element.matches('.days-scroll .content-container')) return narrowInset;
  // The filters stand beside a heading that is longer over one day.
  if (element.matches('.legend-chips')) {
    return (element.getRootNode() as ShadowRoot).querySelector('.week-row') ? 330 : 300;
  }
  const days = element.closest('.month-week, .week-row');
  if (days && element.matches('.day')) {
    const at = [...days.querySelectorAll('.month-date .day, .week-day > .day')].indexOf(element);
    return at * (days.matches('.week-row') ? 50 : 100);
  }
  const month = element.closest('.columns-month');
  if (!month) return 0;
  const all = [...month.parentElement!.querySelectorAll('.columns-month')];
  return 200 * (all.indexOf(month) - all.findIndex(isMarch));
};
const widthOf = (element: Element): number => {
  if (element.closest('.columns-month')) return 200;
  if (element.matches('.grid-axis')) {
    return element.matches('.days-scroll *') ? gutterWidth : (dayGutterWidth ?? gutterWidth);
  }
  if (element.matches('.grid-day-header')) {
    if (element.parentElement!.querySelectorAll('.grid-day-header').length !== 1) return 120;
    const axis = element.closest('.grid-container')?.querySelector('.grid-axis');
    return (narrowGrid ? 364 : 900) - (axis ? (dayGutterWidth ?? 50) : 0);
  }
  if (narrowGrid && element.matches('ha-card, .content-container')) {
    return element.matches('.days-scroll .content-container') ? 364 : 380;
  }
  return element.matches('.day') ? 30 : 900;
};
const heightOf = (element: Element): number => {
  if (element.localName === 'ha-card') return 800;
  if (element.matches('.content-container')) return NAMES + 6 * WEEK + gridHeightChange;
  if (element.matches('.month-weekdays, .year-dates')) return NAMES;
  if (element.matches('.year-track, .columns-track, .columns-down')) return NAMES + 6 * WEEK;
  return element.matches('.month-week, .year-month, .columns-month') ? WEEK : 20;
};

answerNullForFocusElsewhere();
beforeEach(() => {
  startDays();
  played = [];
  calm = false;
  vi.stubGlobal('matchMedia', () => ({
    matches: calm,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return narrowGrid && this.matches('ha-card, .content-container') ? widthOf(this) : 900;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(800);
  ground = 'rgb(255, 255, 255)';
  cap = null;
  scale = 1;
  above = 0;
  moved = null;
  rightToLeft = false;
  gutterWidth = 50;
  dayGutterWidth = undefined;
  gridHeightChange = 0;
  narrowGrid = false;
  slides = TIMING.GAP;
  honest = false;
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const own = styles(element);
    if (element.matches('.day')) {
      const fontSize = element.closest('.grid-day-header') ? '32px' : '16px';
      return new Proxy(own, {
        get: (all, key) => (key === 'fontSize' ? fontSize : Reflect.get(all, key)),
      });
    }
    if (element.localName !== 'ha-card') return own;
    return new Proxy(own, {
      get: (all, key) =>
        key === 'maxHeight' && cap
          ? cap
          : key === 'backgroundColor'
            ? ground
            : key === 'backgroundImage'
              ? 'none'
              : Reflect.get(all, key),
    });
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = topOf(this);
    return top === undefined
      ? new DOMRect()
      : new DOMRect(
          leftOf(this),
          top + (this === moved ? 40 : 0),
          widthOf(this) * scale,
          heightOf(this) * scale,
        );
  });
  const animate = function (
    this: HTMLElement,
    [from, to]: Keyframe[],
    options: KeyframeAnimationOptions = {},
  ) {
    let end = () => {};
    let fail = () => {};
    const motion = {
      playState: 'running',
      currentTime: 0,
      finished: new Promise<void>((resolve, reject) => {
        end = resolve;
        fail = () => reject(new DOMException('The animation was canceled', 'AbortError'));
      }),
      cancel: () => {
        motion.playState = 'idle';
        clearTimeout(ends);
        if (honest) fail();
      },
    };
    // Whoever waits for it hears of the failure; nobody else does.
    motion.finished.catch(() => {});
    const takes = honest
      ? Number(options.duration ?? 0) + (options.delay ?? 0)
      : /translate[XY]\(0px\)/.test(String(from.transform))
        ? slides
        : TIMING.GAP;
    const ends = setTimeout(() => end(), takes);
    played.push({ on: this, from, to, motion, options });
    return motion;
  };
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  stopDays();
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

const month = (rest: object = {}) => cardWithDays({ view: 'month', ...rest });
const copies = (card: Card) => card.root.querySelector<HTMLElement>('.gap-copies');
const over = () => vi.advanceTimersByTimeAsync(2 * TIMING.GAP);
const frame = () => vi.advanceTimersByTimeAsync(2 * TIMING.FRAME);

/** Freezes the next Lit commit without replacing what the card does when it draws. */
function deferDraw(card: Card): () => void {
  const schedule = card.element.scheduleUpdate.bind(card.element);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  vi.spyOn(card.element, 'scheduleUpdate').mockImplementationOnce(() => gate.then(schedule));
  return release;
}

/** Grid showing seven days, out of which a day opens with a gap of its own. */
const several = (rest: object = {}, width?: number) =>
  cardWithDays(
    {
      config_version: 8,
      days_to_show: undefined,
      view: 'time_grid',
      time_grid: { mode: 'several_days', days_to_show: 7 },
      toolbar: { show: true, navigation: true, legend: 'chips' },
      ...rest,
    },
    width,
  );
const open = (card: Card) => card.element._day.openDay(new Date(2026, 2, 17), true);

describe('a day opened out of a month', () => {
  it.each(['edit', 'arrival'] as const)(
    'drops the body and week nudge when %s takes over before the finger lifts',
    async (takeover) => {
      const card = await month();
      card.element._day.openDay(new Date(2026, 2, 16), true);
      await card.settle();
      await over();
      const area = card.root.querySelector<HTMLElement>('.content-container')!;
      const week = card.root.querySelector<HTMLElement>('.week-row')!;
      const pointer = (type: string, clientX: number) =>
        area.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            isPrimary: true,
            pointerId: 1,
            pointerType: 'touch',
            clientX,
            clientY: 400,
            button: 0,
            buttons: type === 'pointercancel' ? 0 : 1,
          }),
        );
      pointer('pointerdown', 400);
      pointer('pointermove', 450);
      expect(area.style.transform).toMatch(/^translateX\(/);
      expect(week.style.transform).toBe(area.style.transform);

      const swipe: SwipeController = card.element._swipe;
      played = [];
      if (takeover === 'edit') {
        card.element.editMode = true;
        await card.settle();
      } else {
        swipe.formFade = true;
        swipe.syncFormFade();
        expect(played).toHaveLength(1);
      }
      const current = swipe.motionOwner.current;
      expect([area.style.transform, week.style.transform]).toEqual(['', '']);
      pointer('pointermove', 460);
      expect([area.style.transform, week.style.transform]).toEqual(['', '']);
      pointer('pointercancel', 460);
      expect(swipe.motionOwner.current).toBe(current);
      expect(played.some(({ options }) => options.duration === TIMING.SWIPE_SPRING_BACK)).toBe(
        false,
      );
    },
  );
});

describe('a day opening out of a month', () => {
  /** A Month card opening March 16 with a picture taken, held before it plays. */
  async function opening() {
    // A frame's time, as a browser reports it: the Month is painted once a later frame comes.
    vi.spyOn(document, 'timeline', 'get').mockReturnValue({
      get currentTime() {
        return performance.now();
      },
    } as DocumentTimeline);
    const card = await month();
    await frame();
    await card.settle();
    const motion = card.element._dayMotion;
    const ha = card.root.querySelector<HTMLElement>('ha-card')!;
    const layer = document.createElement('div');
    const outer = new DOMRect(0, 0, 900, 800);
    // Own boxes: a spy on one element would reach the harness's spy on every element.
    const boxed = (element: Element, rect: DOMRect) =>
      Object.defineProperty(element, 'getBoundingClientRect', {
        value: () => rect,
        configurable: true,
      });
    boxed(ha, outer);
    vi.spyOn(motion, '_capture').mockReturnValue({
      picture: {
        card: ha,
        outer,
        origin: { left: 0, top: 0, right: 900, bottom: 800 },
        budget: {},
        layer,
        root: layer.attachShadow({ mode: 'open' }),
      },
      ink: {},
      title: { copy: document.createElement('bdi') },
    });
    // Held where it would play, so the presses land while the ticket owns the picture.
    vi.spyOn(motion, '_afterPaint').mockImplementation(() => {});
    card.element._day.openDay(new Date(2026, 2, 16), true);
    await card.settle();
    const owner = card.element._swipe.motionOwner;
    expect(owner.current?.state).toBe('preparing');
    const grid = card.root.querySelector<HTMLElement>('[data-gap-locked]')!;
    expect(grid.dataset.gapLocked).toBe(String(owner.current!.id));
    // The title is held through the toolbar's own template, so any node a draw makes is held too.
    const title = card.root.querySelector<HTMLElement>('.toolbar-month-text')!;
    expect(title.dataset.gapHeld).toBe(String(owner.current!.id));
    boxed(grid, new DOMRect(0, 120, 900, 600));
    const finger = (type: string, clientX: number, pointerId: number) =>
      grid.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          isPrimary: true,
          pointerId,
          pointerType: 'touch',
          clientX,
          clientY: 400,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
        }),
      );
    const tap = (pointerId: number) => {
      finger('pointerdown', 400, pointerId);
      finger('pointerup', 400, pointerId);
      return grid.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          composed: true,
          cancelable: true,
          clientX: 400,
          clientY: 400,
          detail: 1,
        }),
      );
    };
    return { card, owner, finger, tap };
  }

  it('swallows a press that stays still on what moves, and lets presses through once it ends', async () => {
    const { card, owner, tap } = await opening();
    expect(tap(1)).toBe(false);
    expect(card.day()).toBe('2026-03-16');
    owner.cancel(owner.current!, 'superseded');
    await vi.advanceTimersByTimeAsync(TIMING.DERIVED_CLICK_WINDOW + 1);
    expect(tap(2)).toBe(true);
  });

  it('lands where the zone it draws in changes, the zone being part of the route', async () => {
    const shipped = SERVER_ZONE.enabled;
    SERVER_ZONE.enabled = true;
    setZoneImporter(() => Promise.resolve(ZoneModule));
    try {
      const { card, owner } = await opening();
      const ticket = owner.current!;
      // The cohort playing over the drawn Day: only another route, layout or zone ends it now.
      owner.ready(ticket);
      owner.play(ticket, () => [
        {
          animation: { finished: new Promise(() => {}), cancel: () => {} } as unknown as Animation,
        },
      ]);
      expect(ticket.state).toBe('playing');
      await card.settle();
      expect(ticket.state).toBe('playing');
      const drawn = vi.spyOn(card.element._dayMotion, 'drawn');
      const hass = card.element.hass;
      card.element.hass = {
        ...hass,
        locale: { ...hass.locale, time_zone: 'server' },
        config: { ...hass.config, time_zone: 'Pacific/Honolulu' },
      } as typeof hass;
      await card.settle();
      await card.settle();
      expect(Zone.key()).toBe('Pacific/Honolulu');
      // A route drawn in another zone is another route, whatever its geometry: the old zone's
      // copies never stand over the new zone's grid.
      const layouts = drawn.mock.calls.map(
        ([surface]) => (surface as { route?: { layout?: string } } | undefined)?.route?.layout,
      );
      expect(layouts.some((layout) => layout?.endsWith(';Pacific/Honolulu'))).toBe(true);
      expect(card.day()).toBe('2026-03-16');
      expect(owner.current).not.toBe(ticket);
      expect(ticket.state).toBe('done');
    } finally {
      SERVER_ZONE.enabled = shipped;
      setZoneImporter(undefined);
    }
  });

  it('still turns the day for a swipe over what moves', async () => {
    const { card, finger } = await opening();
    finger('pointerdown', 400, 3);
    for (let step = 1; step <= 5; step += 1) finger('pointermove', 400 - 30 * step, 3);
    finger('pointerup', 250, 3);
    await card.settle();
    await over();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
  });
});

/**
 * What every gap does, whatever it opens: a day out of Several Days here, the one leg left that opens
 * out of a view of its own (a day out of Month has a motion of its own, `MonthDayMotion`).
 */
describe('a gap', () => {
  it('puts what closes on the page at once, so it is laid out no more than that', async () => {
    const card = await several();
    open(card);
    await card.settle();
    await over();
    card.element._day.leaveDay(true);
    const root = copies(card)!.shadowRoot!;
    const [before, put] = [root.childElementCount, vi.spyOn(root, 'append')];
    await card.settle();
    expect(root.childElementCount).toBeGreaterThan(before);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('is on its way before the card works out the day, which waits for one frame', async () => {
    const card = await several();
    open(card);
    await Promise.resolve();
    const drawn = () => card.root.querySelectorAll('.grid-day-header').length === 1;
    expect([copies(card) !== null, drawn()]).toEqual([true, false]);
    await frame();
    await card.element.updateComplete;
    expect(drawn()).toBe(true);
  });

  it('draws the day though the browser gives no frame', async () => {
    const card = await several();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    open(card);
    await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
    await card.element.updateComplete;
    expect(card.day()).toBe('2026-03-17');
  });

  it('lets a draw already waiting for the copies go as soon as they are taken away', async () => {
    const card = await several();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    open(card);
    const held = card.element._swipe.gapHeld;
    expect(held).not.toBeNull();
    let released = false;
    void held!.then(() => (released = true));
    await Promise.resolve();
    expect(released).toBe(false);
    const owner = card.element._swipe.motionOwner;
    expect(owner.current?.leg).toBe('legacy');
    owner.end(owner.current!);
    // No frame and no time pass: only taking the copies away lets the draw go.
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    expect([released, card.element._swipe.gapHeld]).toEqual([true, null]);
    await card.settle();
  });

  it('gives up where the card never draws the day, and shows what is there', async () => {
    const card = await several();
    vi.spyOn(card.element, 'performUpdate').mockImplementation(() => {});
    open(card);
    expect(copies(card)).not.toBeNull();
    await vi.advanceTimersByTimeAsync(TIMING.GAP_LOST);
    expect(copies(card)).toBeNull();
  });

  it('still plays the generic step when a form fade takes the captured gap in the same draw', async () => {
    const card = await several();
    open(card);
    expect(copies(card)).not.toBeNull();
    const swipe: SwipeController = card.element._swipe;
    swipe.formFade = true;
    played = [];
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    const fade = played.find(({ options }) => options.duration === TIMING.SWIPE_ARRIVAL);
    expect(fade?.motion.playState).toBe('idle');
    expect(played.some(({ options }) => options.duration === TIMING.STEP)).toBe(true);
    expect(copies(card)).toBeNull();
  });

  it('still plays the generic step when the same config retires a gap before its draw', async () => {
    const card = await several();
    const draw = deferDraw(card);
    open(card);
    expect(copies(card)).not.toBeNull();
    card.element.setConfig({ ...card.config });
    expect(copies(card)).toBeNull();
    expect(card.root.querySelectorAll('.grid-day-header')).toHaveLength(7);
    played = [];
    draw();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(played.some(({ options }) => options.duration === TIMING.STEP)).toBe(true);
  });

  it.each(['captured', 'declined', 'no gap'] as const)(
    'does not play a deferred %s step over a later arrival',
    async (source) => {
      const card = await (source === 'no gap' ? cardWithDays({}) : several());
      const swipe: SwipeController = card.element._swipe;
      const draw = deferDraw(card);
      if (source === 'declined') {
        const start = swipe.startGap.bind(swipe);
        calm = true;
        vi.spyOn(swipe, 'startGap').mockImplementationOnce((into, at) => {
          expect(start(into, at)).toBe(false);
          calm = false;
          return false;
        });
      }
      card.element._day.openDay(new Date(2026, 2, 17), true);
      expect(copies(card) !== null).toBe(source === 'captured');
      played = [];
      swipe.formFade = true;
      swipe.syncFormFade();
      const arrival = swipe.motionOwner.current;
      const [fade] = played;
      expect(arrival).not.toBeNull();
      expect(fade?.options.duration).toBe(TIMING.SWIPE_ARRIVAL);
      draw();
      await card.settle();
      expect(card.day()).toBe('2026-03-17');
      expect(played.some(({ options }) => options.duration === TIMING.STEP)).toBe(false);
      expect(fade.motion.playState).not.toBe('idle');
      expect(swipe.motionOwner.current).toBe(arrival);
    },
  );

  it('lands over a deferred Lit commit without releasing the picture or playing a generic step', async () => {
    const card = await several();
    const swipe: SwipeController = card.element._swipe;
    const draw = deferDraw(card);
    const source = card.root.querySelector<HTMLElement>('.content-container')!;
    const copy = document.createElement('div');
    copy.className = 'gap-copies';
    card.root.querySelector('ha-card')!.append(copy);
    source.dataset.testHeld = '';
    const updated = card.element.updated.bind(card.element);
    const beforeHandoff: boolean[][] = [];
    const ready = vi.spyOn(card.element, 'updated').mockImplementation((changed) => {
      updated(changed);
      if (
        swipe.motionOwner.current !== ticket ||
        card.root.querySelectorAll('.grid-day-header').length !== 1
      )
        return;
      beforeHandoff.push([copy.isConnected, source.hasAttribute('data-test-held')]);
      swipe.motionOwner.landingDrawn(ticket);
    });
    const release = vi.fn(() => {
      copy.remove();
      delete source.dataset.testHeld;
    });
    vi.spyOn(swipe, 'startGap').mockReturnValueOnce(true);
    played = [];
    const { ticket } = swipe.motionOwner.admit(
      'month-day',
      1,
      { route: 'columns', key: '2026-03-16', layout: 'several_days' },
      { route: 'day', key: '2026-03-17', layout: 'day' },
      () => 'land',
      {
        // The leg supplies the authoritative request and accepts its commit in updated().
        requestLanding: () => open(card),
        release,
      },
    );
    await frame();
    expect(ready).not.toHaveBeenCalled();
    expect(swipe.motionOwner.current).toBe(ticket);
    expect(copy.isConnected).toBe(true);
    expect(source.hasAttribute('data-test-held')).toBe(true);
    expect(release).not.toHaveBeenCalled();
    draw();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(beforeHandoff).toEqual([[true, true]]);
    expect(release).toHaveBeenCalledExactlyOnceWith(ticket);
    expect(copy.isConnected).toBe(false);
    expect(swipe.motionOwner.current).toBeNull();
    expect(played.some(({ options }) => options.duration === TIMING.STEP)).toBe(false);
  });
  it.each([
    ['at once', 0],
    ['on the way', TIMING.GAP / 2],
  ])('is over with the next step, asked for %s', async (_name, after) => {
    const card = await several();
    open(card);
    if (after) await card.settle();
    await vi.advanceTimersByTimeAsync(after);
    const first = copies(card);
    card.element._day.leaveDay(true);
    expect(first!.isConnected).toBe(false);
    await card.settle();
    expect(card.day()).toBeNull();
    await over();
    expect(copies(card)).toBeNull();
  });

  it('ends with another configuration, and as the card leaves the page', async () => {
    for (const leave of [
      (card: Card) => card.element.setConfig({ ...card.config, title: 'Home' }),
      (card: Card) => card.element.remove(),
    ]) {
      const card = await several();
      open(card);
      leave(card);
      expect(copies(card)).toBeNull();
      await card.settle();
    }
  });

  it('makes no copy for less motion, and none of a view that is no month', async () => {
    const agenda = await cardWithDays({});
    played = [];
    agenda.element._day.openDay(new Date(2026, 2, 17));
    expect(copies(agenda)).toBeNull();
    calm = true;
    const card = await several();
    open(card);
    expect([copies(card), card.element._swipe.gapHeld]).toEqual([null, null]);
  });

  it('leaves a day in sight until the month it goes back to is drawn', async () => {
    const card = await several();
    open(card);
    await card.settle();
    await over();
    played = [];
    card.element._day.leaveDay(true);
    const fades = () => played.filter(({ from }) => from.opacity === 1);
    expect(fades()).toHaveLength(2);
    for (const { to } of fades()) expect(to.opacity).toBeGreaterThan(0.2);
    await card.settle();
    expect(fades().filter(({ to }) => to.opacity === 0)).toHaveLength(2);
  });

  it.each([
    ['a card one sees through', () => (ground = 'rgba(255, 255, 255, 0.4)')],
    ['a card with no ground of its own', () => (ground = 'rgba(0, 0, 0, 0)')],
    ['a card drawn at a scale', () => (scale = 0.8)],
  ])('leaves %s to the step every other view has', async (_name, set) => {
    const card = await several();
    set();
    open(card);
    expect(copies(card)).toBeNull();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(played.some(({ from }) => /scale/.test(String(from.transform)))).toBe(true);
  });

  it.each(['rgb(0, 0, 0)', 'rgba(0, 0, 0, 1)', 'color(srgb 0 0 0)'])(
    'opens on a black card, whose color is %s',
    async (black) => {
      const card = await several();
      ground = black;
      open(card);
      expect(copies(card)).not.toBeNull();
    },
  );

  it('copies no id, and what styles the card by its name', async () => {
    const card = await several();
    const style = document.createElement('style');
    style.textContent = 'ha-card .grid-day-header { --ha-card-border-radius: 3px }';
    card.root.append(style);
    card.root.querySelector('.grid-day-header')!.id = 'the-16th';
    open(card);
    const root = copies(card)!.shadowRoot!;
    expect(root.querySelectorAll('[id]')).toHaveLength(0);
    const [, named] = /^\.(\S+) \.grid-day-header \{ --ha-card-border-radius: 3px \}$/m.exec(
      [...root.querySelectorAll('style')].map(({ textContent }) => textContent).join('\n'),
    )!;
    expect(root.querySelector(`.${named} .grid-day-header`)).not.toBeNull();
  });

  it('has its copies out of the way of focus, a screen reader and the card itself', async () => {
    const card = await several();
    const days = card.root.querySelectorAll('.grid-day-header').length;
    open(card);
    const layer = copies(card)!;
    expect([layer.inert, layer.getAttribute('aria-hidden')]).toEqual([true, 'true']);
    // Copied, not moved: the card keeps every day it drew.
    expect(card.root.querySelectorAll('.grid-day-header')).toHaveLength(days);
    expect(layer.shadowRoot!.querySelectorAll('.grid-day-header').length).toBeGreaterThan(0);
  });
});

describe('one day out of several, and back', () => {
  const pick = (card: Card, mode: string) =>
    card.root.querySelector<HTMLElement>(`.layout-menu-row[data-mode="${mode}"]`)!.click();
  /** The dates that go by themselves, how far, and how large they are drawn at the other end. */
  const travels = (end: 'from' | 'to') =>
    played.flatMap((each) => {
      const by = /^translate\((\S+)px, (\S+)px\) scale\((\S+)\)$/.exec(String(each[end].transform));
      return by ? [[Number(each.on.textContent), Number(by[1]), Number(by[2]), Number(by[3])]] : [];
    });
  const WEEK_DAYS = [16, 17, 18, 19, 20, 21, 22];
  const apertures = () => played.filter(({ from }) => from.clipPath);

  it.each([
    [
      false,
      'polygon(0px 0%, 410px 0%, 410px 100%, 290px 100%, 290px 0%, 50px 0%, 50px 100%, 0px 100%)',
    ],
    [
      true,
      'polygon(490px 0%, 900px 0%, 900px 100%, 850px 100%, 850px 0%, 610px 0%, 610px 100%, 490px 100%)',
    ],
  ])('reveals from the pressed column, with a fixed gutter (RTL=%s)', async (rtl, from) => {
    rightToLeft = rtl;
    const card = await several();
    played = [];
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    expect(apertures()).toHaveLength(1);
    const [opening] = apertures();
    expect(opening.on).toBe(card.root.querySelector('.content-container'));
    expect(opening.from.clipPath).toBe(from);
    expect(opening.options).toMatchObject({ duration: 340, easing: 'ease-in-out' });
    expect(travels('to')).toHaveLength(7);
    await over();

    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    expect(apertures()).toHaveLength(1);
    const [closing] = apertures();
    expect(closing.on.getRootNode()).toBe(copies(card)?.shadowRoot);
    expect(closing.to.clipPath).toBe(
      rtl ? 'inset(0px 290px 0px 490px)' : 'inset(0px 490px 0px 290px)',
    );
    expect(closing.options).toMatchObject({ duration: 340, easing: 'ease-in-out' });
    expect(travels('from')).toHaveLength(7);
  });

  it('uses the fade for a clipped column and ends a valid reveal on a swipe', async () => {
    const card = await several();
    card.root.querySelector('.content-container')!.scrollLeft = 260;
    played = [];
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    expect(apertures()).toEqual([]);
    expect(
      played.some(
        ({ on, from, to }) =>
          on.matches('.content-container') && from.opacity === 0 && to.opacity === 1,
      ),
    ).toBe(true);

    const another = await several();
    played = [];
    pick(another, 'day');
    await another.settle();
    expect(apertures()).toHaveLength(1);
    const [opening] = apertures();
    another.root.querySelector('ha-card')!.dispatchEvent(new Event('touchmove'));
    expect(copies(another)).toBeNull();
    expect(opening.motion.playState).toBe('idle');
  });

  it('keeps the next gap when a retired gap’s actual timer and touch listener fire', async () => {
    const card = await several();
    const swipe: SwipeController = card.element._swipe;
    const clocks = vi.spyOn(globalThis, 'setTimeout');
    const node = card.root.querySelector('ha-card')!;
    const listens = vi.spyOn(node, 'addEventListener');
    const lost = () => {
      const run = clocks.mock.calls.filter(([, delay]) => delay === TIMING.GAP_LOST).pop()?.[0];
      if (typeof run !== 'function') throw new Error('No gap timer was armed');
      return run;
    };
    pick(card, 'day');
    const first = swipe.motionOwner.current;
    const oldTimer = lost();
    await card.settle();
    const touch = listens.mock.calls.find(([type]) => type === 'touchmove')?.[1];
    if (typeof touch !== 'function') throw new Error('No gap touch listener was installed');
    await over();
    expect(first?.state).toBe('done');
    pick(card, 'days');
    const layer = copies(card);
    const next = swipe.motionOwner.current;
    const newTimer = lost();
    expect(layer).not.toBeNull();
    expect(next).not.toBe(first);
    expect(newTimer).not.toBe(oldTimer);

    oldTimer();
    touch.call(node, new Event('touchmove'));
    expect(swipe.motionOwner.current).toBe(next);
    expect(copies(card)).toBe(layer);
    newTimer();
    expect(copies(card)).toBeNull();
    expect(next?.state).toBe('done');
    await card.settle();
  });

  it.each([
    ['reveals from a fully visible date', 50],
    ['fades if Day’s wider gutter overlaps the date', 190],
  ])('%s when only Several Days overflows', async (_, width) => {
    narrowGrid = true;
    dayGutterWidth = width;
    const fades = () =>
      played.filter(
        ({ on, from, to }) =>
          on.matches('.content-container') && from.opacity === 0 && to.opacity === 1,
      );
    const card = await several(
      {
        time_grid: {
          mode: 'days',
          days: { days_to_show: 7, min_days_to_show: 7, min_days_fallback: 'cramp' },
        },
      },
      380,
    );
    expect(card.root.querySelector('ha-card.days-scroll')).not.toBeNull();
    played = [];
    card.element._day.openDay(new Date(2026, 2, 17), true);
    await card.settle();
    expect(card.root.querySelector('ha-card.days-scroll')).toBeNull();
    expect(apertures().map(({ from }) => from.clipPath)).toEqual(
      width === 50
        ? [
            'polygon(0px 0%, 306px 0%, 306px 100%, 186px 100%, 186px 0%, 66px 0%, 66px 100%, 0px 100%)',
          ]
        : [],
    );
    if (width !== 50) expect(fades()).toHaveLength(1);
    await over();
    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    expect(card.root.querySelector('ha-card.days-scroll')).not.toBeNull();
    expect(apertures().map(({ to }) => to.clipPath)).toEqual(
      width === 50 ? ['inset(0px 74px 0px 186px)'] : [],
    );
    if (width !== 50) expect(fades()).toHaveLength(1);
  });

  it('reveals and closes with the hour labels hidden', async () => {
    const card = await several({ time_grid: { mode: 'days', show_axis_labels: false } });
    expect(card.root.querySelector('.grid-axis')).toBeNull();
    played = [];
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    expect(apertures().map(({ from }) => from.clipPath)).toEqual(['inset(0px 540px 0px 240px)']);
    await over();
    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    expect(apertures().map(({ to }) => to.clipPath)).toEqual(['inset(0px 540px 0px 240px)']);
  });

  it('does not make a full-width Day copy on Back halfway through the reveal', async () => {
    honest = true;
    const card = await several();
    played = [];
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    expect(apertures()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(TIMING.GAP / 2);
    expect(copies(card)).not.toBeNull();
    played = [];
    card.root.querySelector<HTMLElement>('.day-way-back')!.click();
    expect(copies(card)).toBeNull();
    await card.settle();
    expect(card.root.querySelectorAll('.grid-day-header').length).toBeGreaterThan(1);
    expect(played).toEqual([]);
  });

  it('keeps the reveal through a height change but ends it when the gutter moves', async () => {
    const card = await several();
    played = [];
    pick(card, 'day');
    await card.settle();
    const [opening] = apertures();
    expect(opening).toBeDefined();
    gridHeightChange = -12;
    card.resized(card.element);
    expect(copies(card)).not.toBeNull();
    gutterWidth += 8;
    card.resized(card.element);
    expect(copies(card)).toBeNull();
    expect(opening.motion.playState).toBe('idle');
  });

  it('closes into the last day viewed, not the column that originally opened', async () => {
    const card = await several();
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    await over();
    card.element._day.showDay(new Date(2026, 2, 19));
    await card.settle();
    await over();
    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    expect(apertures().map(({ to }) => to.clipPath)).toEqual(['inset(0px 370px 0px 410px)']);
  });

  it.each([
    ['the mode picked in the menu', (card: Card) => pick(card, 'day')],
    ['a day pressed', (card: Card) => card.element._day.openDay(new Date(2026, 2, 18), true)],
  ])('has the dates go to the week over the day by %s', async (_, go) => {
    const card = await several();
    played = [];
    go(card);
    expect(copies(card)).not.toBeNull();
    await card.settle();
    // From 120 px apart, beside the hours, to 50, 6 px up, at half the size.
    expect(travels('to')).toEqual(WEEK_DAYS.map((day, at) => [day, -50 - 70 * at, 0, 0.5]));
    expect(played.map(({ to }) => to.transform)).toContain('translateY(-6px)');
    await over();
    expect(copies(card)).toBeNull();
  });

  it.each([
    [
      'the mode picked in the menu',
      (card: Card) => pick(card, 'day'),
      (card: Card) => pick(card, 'days'),
    ],
    [
      'the way back',
      (card: Card) => card.element._day.openDay(new Date(2026, 2, 18), true),
      (card: Card) => card.element._day.leaveDay(true),
    ],
  ])('has them go back over the days by %s, and their months after them', async (_, go, back) => {
    const card = await several();
    go(card);
    await card.settle();
    await over();
    played = [];
    back(card);
    await card.settle();
    expect(travels('from')).toEqual(WEEK_DAYS.map((day, at) => [day, -50 - 70 * at, -6, 0.5]));
    const months = [...card.root.querySelectorAll('.grid-day-header .month')];
    expect(months).toHaveLength(7);
    for (const month of months) {
      expect(played.find(({ on }) => on === month)).toMatchObject({
        from: { opacity: 0 },
        to: { opacity: 1 },
      });
    }
    await over();
    expect(copies(card)).toBeNull();
  });

  it('has the filters go to their place beside the other heading', async () => {
    // Every box here is as wide as the card, so they would fold and unfold without an end.
    vi.spyOn(FilterController.prototype, 'syncLegendFit').mockImplementation(() => {});
    const card = await several({
      entities: ['calendar.anna', 'calendar.ben'],
      toolbar: { show: true, legend: 'chips' },
    });
    expect(card.root.querySelector('.legend-chips')).not.toBeNull();
    const chips = () => played.filter(({ on }) => on.matches('.legend-chips'));
    played = [];
    pick(card, 'day');
    await card.settle();
    expect(chips().map(({ from }) => from.transform)).toEqual(['translate(-30px, 0px)']);
  });

  it('has the dates of another week fade where they stand', async () => {
    const card = await several();
    card.element._pages.goToPage(new Date(2026, 2, 20));
    await card.settle();
    played = [];
    // Friday to Thursday, and the week of Monday, March 23 over the day.
    card.element._day.openDay(new Date(2026, 2, 23), true);
    await card.settle();
    expect(travels('to').map(([day]) => day)).toEqual([23, 24, 25, 26]);
    const gone = played.filter(
      ({ on, from, to }) => on.matches('.day') && from.opacity === 1 && to.opacity === 0,
    );
    expect(gone.map(({ on }) => Number(on.textContent))).toEqual([20, 21, 22]);
  });

  it('has their months come no stronger than they stay', async () => {
    const styles = vi.mocked(window.getComputedStyle).getMockImplementation()!;
    vi.mocked(window.getComputedStyle).mockImplementation((element) => {
      const own = styles(element);
      if (!element.matches('.month')) return own;
      const isOver = element.closest('.grid-day-header')?.querySelector('.day')?.textContent;
      const opacity = isOver?.trim() === '16' ? '0.3' : '1';
      return new Proxy(own, {
        get: (all, key) => (key === 'opacity' ? opacity : Reflect.get(all, key)),
      });
    });
    const card = await several();
    pick(card, 'day');
    await card.settle();
    await over();
    played = [];
    pick(card, 'days');
    await card.settle();
    const comes = [...card.root.querySelectorAll('.grid-day-header .month')].map(
      (month) => played.find(({ on }) => on === month)?.to.opacity,
    );
    expect(comes).toEqual([0.3, 1, 1, 1, 1, 1, 1]);
  });

  it('has them go where they stand once the days are scrolled back to their place', async () => {
    const card = await several();
    pick(card, 'day');
    await card.settle();
    await over();
    const give = vi.spyOn(card.element._reading, 'give').mockImplementation(() => {
      const area = card.root.querySelector('.content-container')!;
      if (card.root.querySelector('.grid-day-header')) area.scrollLeft = 240;
    });
    played = [];
    pick(card, 'days');
    await card.settle();
    expect(give).toHaveBeenCalled();
    // Two days are off the card by now, and Wednesday, the third of the week, comes to its start.
    expect(travels('from')).toEqual(
      [18, 19, 20, 21, 22].map((day, at) => [day, 50 - 70 * at, -6, 0.5]),
    );
  });

  it('has them go to the top of the days, where the dates stay from this draw on', async () => {
    const card = await several();
    pick(card, 'day');
    await card.settle();
    await over();
    // The hours are scrolled by 300, and nothing stays over them until the rows are measured.
    above = 300;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
    card.root.querySelector('.grid-head')?.removeAttribute('data-pinned');
    played = [];
    pick(card, 'days');
    await card.settle();
    expect(travels('from').map(([day, , down]) => [day, down])).toEqual(
      WEEK_DAYS.map((day) => [day, -6]),
    );
  });

  it('leaves a date under the hour axis where it is', async () => {
    const card = await several();
    // Tuesday stands 20 px from the card's edge by now, and the hours end at 50.
    card.root.querySelector('.content-container')!.scrollLeft = 150;
    played = [];
    card.element._day.openDay(new Date(2026, 2, 18), true);
    await card.settle();
    expect(travels('to').map(([day]) => day)).toEqual([18, 19, 20, 21, 22]);
  });

  it.each([
    ['another draw', 'day', (card: Card) => card.element.requestUpdate()],
    ['another width', 'day', (card: Card) => card.resized(card.element)],
    ['a later scroll', 'days', (card: Card) => card.element._reading.settleLate()],
  ])('ends where one of its places has moved by %s', async (_, mode, again) => {
    const card = await several();
    if (mode === 'days') {
      pick(card, 'day');
      await card.settle();
      await over();
    }
    played = [];
    pick(card, mode);
    await card.settle();
    const tell = async () => {
      again(card);
      await Promise.resolve();
      await card.element.updateComplete;
    };
    await tell();
    expect(copies(card)).not.toBeNull();
    // The second of them alone.
    moved = card.root.querySelectorAll('.grid-day-header .day, .week-day > .day')[1];
    await tell();
    expect(copies(card)).toBeNull();
    // And what it kept out of sight or let come in is there again.
    const own = played.filter(({ on }) => on.getRootNode() === card.root);
    expect(own.length).toBeGreaterThan(0);
    expect(own.filter(({ motion }) => motion.playState !== 'idle')).toEqual([]);
  });

  it('leaves the change to the fade for less motion, and between days without dates over them', async () => {
    calm = true;
    const card = await several();
    pick(card, 'day');
    expect([copies(card), card.element._swipe.gapHeld]).toEqual([null, null]);
    calm = false;
    const day = await several({ time_grid: { mode: 'day' } });
    day.element._day.openDay(new Date(2026, 2, 18), true);
    expect(copies(day)).toBeNull();
  });

  it('does not write the place of days that slide into a Grid drawn anew', async () => {
    const card = await several();
    const area = () => card.root.querySelector('.content-container')!;
    vi.spyOn(card.element._gridRun, 'slides', 'get').mockReturnValue(true);
    area().scrollLeft = 5000;
    card.element._day.openDay(new Date(2026, 2, 18), true);
    expect(card.element._day._behind.left).toBe(0);
  });
});

describe('a month opened out of the year', () => {
  const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
  beforeEach(() =>
    setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]),
  );

  it('requests the Year route in both directions without dispatching the old gap or zoom', async () => {
    const card = await cardWithDays({
      view: 'year',
      views: ['agenda', 'month', 'year'],
      year: { mode: 'planner' },
      month: { mode: 'day_list', modes: ['day_list'] },
    });
    const april = new Date(2026, 3, 1);
    const swipe: SwipeController = card.element._swipe;
    const requested = vi.spyOn(swipe, 'requestYearRoute');
    const legacy = vi.spyOn(swipe, 'startGap');
    played = [];
    card.element._visit.openMonth(april, true);
    await card.settle();
    expect(card.root.querySelector('.month-container:not(.month-narrow)')).not.toBeNull();
    card.element._visit.leaveMonth(true);
    await card.settle();
    expect(requested.mock.calls.map(([route]) => [route.into, route.date.getTime()])).toEqual([
      [true, april.getTime()],
      [false, april.getTime()],
    ]);
    expect(requested.mock.calls[0][0].visit).toBe(requested.mock.calls[1][0].visit);
    expect(legacy).not.toHaveBeenCalled();
    expect(played).toEqual([]);
    expect(copies(card)).toBeNull();
    expect(card.root.querySelector('.year')).not.toBeNull();
  });
});
