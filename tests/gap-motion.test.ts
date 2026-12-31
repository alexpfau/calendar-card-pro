/** A day opened out of a month like a gap, and the way back (`gap-motion.ts`, backlog item 1040). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING } from '../src/config/constants';
import { FilterController } from '../src/rendering/filter-controller';
import type { SwipeController } from '../src/rendering/swipe-controller';
import { getCacheDuration } from '../src/utils/events';
import * as StartDate from '../src/utils/start-date';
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
let shift = 0;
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
    return AREA + NAMES + shift + WEEK * (all.indexOf(months) - all.findIndex(isMarch));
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
  shift = 0;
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
const press = (card: Card) =>
  card.root.querySelector<HTMLElement>('.month-day[aria-label*="17"]')!.click();
const frame = () => vi.advanceTimersByTimeAsync(2 * TIMING.FRAME);

/** Freezes the next Lit commit without replacing what the card does when it draws. */
function deferDraw(card: Card): () => void {
  const schedule = card.element.scheduleUpdate.bind(card.element);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  vi.spyOn(card.element, 'scheduleUpdate').mockImplementationOnce(() => gate.then(schedule));
  return release;
}

/** The weeks each move carries, by the first number in them, and how far it goes. */
const moves = () =>
  played
    .filter(({ from }) => /translateY/.test(String(from.transform)))
    .map(({ on, from, to }) => [
      [...on.querySelectorAll('.month-week:not(:empty)')].map((week) =>
        parseInt(week.querySelector('.day')!.textContent!.trim(), 10),
      ),
      `${from.transform} > ${to.transform}`,
    ]);

/** Seven dates each stand in a week of their own, as far as a copy of theirs goes. */
const DATES = [16];
/** The dates that go by themselves, and how far. */
const ways = (end: 'from' | 'to') =>
  played.flatMap((each) => {
    const by = /^translate\((\S+)px, (\S+)px\)$/.exec(String(each[end].transform));
    return by ? [[Number(each.on.textContent), Number(by[1]), Number(by[2])]] : [];
  });

describe('a day opened out of a month', () => {
  it('has the weeks before its own leave upward, those after it downward, and its own take their place', async () => {
    const card = await month();
    played = [];
    press(card);
    // March 16 is the first of the fourth week: three stand over it, two under it.
    expect(moves()).toEqual([
      [[23, 2, 9], 'translateY(0px) > translateY(-332px)'],
      [[23, 30], 'translateY(0px) > translateY(200px)'],
      // The week by itself, and its dates.
      [[16], 'translateY(0px) > translateY(-300px)'],
      [DATES, 'translateY(0px) > translateY(-300px)'],
    ]);
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    // Onto the numbers of the week over the day, which stand 4 px higher.
    expect(played.map(({ to }) => to.transform)).toContain('translateY(-4px)');
    // Each on its own way there: Friday from 400 px in to 200.
    expect(ways('to')).toEqual(
      [16, 17, 18, 19, 20, 21, 22].map((day, at) => [day, 0 - 50 * at, 0]),
    );
    await over();
    expect(copies(card)).toBeNull();
  });

  it('closes around the week of the day on screen on the way back, turned to since or not', async () => {
    const card = await month();
    press(card);
    await card.settle();
    await over();
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await over();
    played = [];
    await card.key('Escape');
    expect(card.day()).toBeNull();
    expect(moves()).toEqual([
      [[23, 2, 9], 'translateY(-332px) > translateY(0px)'],
      [[23, 30], 'translateY(200px) > translateY(0px)'],
      [[16], 'translateY(-304px) > translateY(0px)'],
    ]);
    // And its dates from where they stood in the week over the day.
    expect(ways('from')).toEqual(
      [16, 17, 18, 19, 20, 21, 22].map((day, at) => [day, 0 - 50 * at, -304]),
    );
    await over();
    expect(copies(card)).toBeNull();
  });

  it.each(['ja', 'en'])(
    'tells a 1st that names its month from the 4th, there and back (%s)',
    async (language) => {
      const card = await month({ month: { mode: 'day_list' }, language });
      const travel = () =>
        played
          .filter(
            ({ on, from, to }) =>
              // The selected day's tile flies on its own (tile-flight.ts).
              !on.closest('.tile-flight') &&
              /^translate\(/.test(`${from.transform}${to.transform}`.replace('none', '')),
          )
          .map(({ on }) => on.textContent!.replace(/\s+/g, ''));
      const first = language === 'ja' ? '4月1日' : 'Apr1';
      const week = ['30', '31', first, '2', '3', '4', '5'];
      card.element._day.openDay(new Date(2026, 3, 4), true);
      await card.settle();
      expect(card.day()).toBe('2026-04-04');
      expect(travel()).toEqual(week);
      // Each goes to a place of its own: that of its date in the week over the day.
      expect(new Set(ways('to').map(([, x]) => x)).size).toBe(7);
      await over();
      played = [];
      await card.key('Escape');
      expect(travel()).toEqual(week);
      expect(new Set(ways('from').map(([, x]) => x)).size).toBe(7);
    },
  );

  it('has the dates of the week over the day come in as pale as they stay', async () => {
    const card = await month({ past_date_opacity: 20 });
    played = [];
    card.element._day.openDay(new Date(2026, 2, 10), true);
    await card.settle();
    const dates = [...card.root.querySelectorAll<HTMLElement>('.week-day > .day')];
    const pale = dates.map((date) =>
      Number(date.style.getPropertyValue('--calendar-card-date-fade') || 1),
    );
    // All of that week is over. The open one's number pales too, as selection leaves it drawn as
    // it is; its tile over it, which no fade reaches, is what shows it (backlog item 1077).
    expect(pale).toEqual([0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]);
    expect(card.root.querySelector(".week-day[aria-pressed='true'] .day-tile")).not.toBeNull();
    // The paleness is the number's own (rule 7, backlog item 1077), so each comes in to full
    // around it, or it would pale twice over.
    const comes = dates.map((date) => Number(played.find(({ on }) => on === date)!.to.opacity));
    expect(comes).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  /** How each date that goes by itself goes: how long it takes, and how it sets out. */
  const travels = (end: 'from' | 'to') =>
    played
      .filter((each) => /^translate\(/.test(String(each[end].transform)))
      .map(({ options }) => [options.duration, options.easing]);

  it('has each date go the whole way to its place from rest, however long the day took to draw', async () => {
    const card = await month();
    const began = performance.now();
    press(card);
    await Promise.resolve();
    // The day is drawn long after the month has parted.
    vi.spyOn(performance, 'now').mockReturnValue(began + 2 * TIMING.GAP);
    played = [];
    await frame();
    await card.element.updateComplete;
    const going = travels('to');
    expect(going.length).toBeGreaterThan(0);
    expect(going).toEqual(going.map(() => [0.8 * TIMING.GAP, 'ease-in-out']));
  });

  it('has each date set out back from rest, once the month is drawn', async () => {
    const card = await month();
    press(card);
    await card.settle();
    await over();
    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    const going = travels('from');
    expect(going.length).toBeGreaterThan(0);
    expect(going).toEqual(going.map(() => [TIMING.GAP, 'ease-in-out']));
  });

  /** A card too low for the week over the day: its days 150 px high, the row never drawn. */
  const low = async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: Element,
    ) {
      return this.classList.contains('content-container') ? 150 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: Element,
    ) {
      return this.classList.contains('week-row') ? 60 : 800;
    });
    cap = '300px';
    return month({ card_height: '300px' });
  };

  it('has the dates fade at once where the card is too low for a week to land in', async () => {
    const card = await low();
    card.element._day.openDay(new Date(2026, 2, 17), true);
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(card.root.querySelector('.week-row')).toBeNull();
    const fades = played.filter(({ from, to }) => from.opacity === 1 && to.opacity === 0);
    const dates = fades.filter(({ on }) => on.querySelector('.day'));
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.map(({ options }) => options.delay ?? 0)).toEqual(dates.map(() => 0));
  });

  it('has the dates come back with their week where the card is too low for one over the day', async () => {
    const card = await low();
    card.element._day.openDay(new Date(2026, 2, 17), true);
    await card.settle();
    await over();
    played = [];
    card.element._day.leaveDay(true);
    await card.settle();
    const week = played.find(
      ({ on, from }) =>
        /^translateY\(/.test(String(from.transform)) && on.querySelector('.month-week'),
    )!;
    const going = played
      .filter(({ from }) => /^translateY\(/.test(String(from.transform)))
      .filter(({ on }) => on.matches('.day'));
    expect(going.length).toBeGreaterThan(0);
    expect(going.map(({ options }) => options.easing)).toEqual(
      going.map(() => week.options.easing),
    );
  });

  it('keeps its timing where the card is too low for a week to land in', async () => {
    honest = true;
    const card = await low();
    card.element._day.openDay(new Date(2026, 2, 17), true);
    await card.settle();
    expect(card.root.querySelector('.week-row')).toBeNull();
    // What slides away is not waited for: it is gone once the dates and the day have come.
    await vi.advanceTimersByTimeAsync(230);
    expect(copies(card)).toBeNull();
  });

  it('puts what closes on the page at once, so it is laid out no more than that', async () => {
    const card = await month();
    press(card);
    await card.settle();
    await over();
    card.element._day.leaveDay(true);
    const root = copies(card)!.shadowRoot!;
    const [before, put] = [root.childElementCount, vi.spyOn(root, 'append')];
    await card.settle();
    // The weeks before the day's, those after it, its own and its dates.
    expect(root.childElementCount).toBe(before + 4);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('is on its way before the card works out the day, which waits for one frame', async () => {
    const card = await month();
    press(card);
    await Promise.resolve();
    const drawn = () => card.root.querySelector('.grid-day-body') !== null;
    expect([copies(card) !== null, drawn()]).toEqual([true, false]);
    await frame();
    await card.element.updateComplete;
    expect(drawn()).toBe(true);
  });

  it('draws the day though the browser gives no frame', async () => {
    const card = await month();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    press(card);
    await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
    await card.element.updateComplete;
    expect(card.day()).toBe('2026-03-17');
  });

  it('gives up where the card never draws the day, and shows what is there', async () => {
    const card = await month();
    vi.spyOn(card.element, 'performUpdate').mockImplementation(() => {});
    press(card);
    expect(copies(card)).not.toBeNull();
    await vi.advanceTimersByTimeAsync(TIMING.GAP_LOST);
    expect(copies(card)).toBeNull();
  });

  it('still plays the generic step when a form fade takes the captured gap in the same draw', async () => {
    const card = await month();
    press(card);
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
    const card = await month();
    const draw = deferDraw(card);
    press(card);
    expect(copies(card)).not.toBeNull();
    card.element.setConfig({ ...card.config });
    expect(copies(card)).toBeNull();
    expect(card.root.querySelector('.grid-day-body')).toBeNull();
    played = [];
    draw();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(played.some(({ options }) => options.duration === TIMING.STEP)).toBe(true);
  });

  it.each(['captured', 'declined', 'no gap'] as const)(
    'does not play a deferred %s step over a later arrival',
    async (source) => {
      const card = await (source === 'no gap' ? cardWithDays({}) : month());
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
    const card = await month();
    const swipe: SwipeController = card.element._swipe;
    const draw = deferDraw(card);
    const source = card.root.querySelector<HTMLElement>('.month-container')!;
    const copy = document.createElement('div');
    copy.className = 'gap-copies';
    card.root.querySelector('ha-card')!.append(copy);
    source.dataset.testHeld = '';
    const updated = card.element.updated.bind(card.element);
    const beforeHandoff: boolean[][] = [];
    const ready = vi.spyOn(card.element, 'updated').mockImplementation((changed) => {
      updated(changed);
      if (swipe.motionOwner.current !== ticket || !card.root.querySelector('.grid-day-body'))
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
      { route: 'month', key: '2026-03', layout: 'full_month' },
      { route: 'day', key: '2026-03-17', layout: 'day' },
      () => 'land',
      {
        // The leg supplies the authoritative request and accepts its commit in updated().
        requestLanding: () => press(card),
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

  it.each([
    ['at once', 0],
    ['on the way', TIMING.GAP / 2],
  ])('is over with the next step, asked for %s', async (_name, after) => {
    const card = await month();
    press(card);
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
      const card = await month();
      press(card);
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
    const card = await month();
    press(card);
    expect([copies(card), card.element._swipe.gapHeld]).toEqual([null, null]);
  });

  it('leaves a day in sight until the month it goes back to is drawn', async () => {
    const card = await month();
    press(card);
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
    const card = await month();
    set();
    press(card);
    expect(copies(card)).toBeNull();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(played.some(({ from }) => /scale/.test(String(from.transform)))).toBe(true);
  });

  it.each(['rgb(0, 0, 0)', 'rgba(0, 0, 0, 1)', 'color(srgb 0 0 0)'])(
    'opens on a black card, whose color is %s',
    async (black) => {
      const card = await month();
      ground = black;
      press(card);
      expect(copies(card)).not.toBeNull();
    },
  );

  it('copies no id, and what styles the card by its name', async () => {
    const card = await month();
    const style = document.createElement('style');
    style.textContent = 'ha-card .month-week { --ha-card-border-radius: 3px }';
    card.root.append(style);
    expect(card.root.querySelector('.month-week [id]')).not.toBeNull();
    press(card);
    const root = copies(card)!.shadowRoot!;
    expect(root.querySelectorAll('[id]')).toHaveLength(0);
    const [, named] = /^\.(\S+) \.month-week \{ --ha-card-border-radius: 3px \}$/m.exec(
      [...root.querySelectorAll('style')].map(({ textContent }) => textContent).join('\n'),
    )!;
    expect(root.querySelector(`.${named} .month-week`)).not.toBeNull();
  });

  it('pales at the ends of what scrolls, as the month does', async () => {
    const card = await month();
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    area.style.setProperty('mask-image', 'linear-gradient(to bottom, #0000, #000)');
    press(card);
    const covers = [...copies(card)!.shadowRoot!.children].filter(
      (each) => (each as HTMLElement).style.getPropertyValue('mask-image') !== '',
    ) as HTMLElement[];
    expect(covers.map(({ style }) => style.getPropertyValue('mask-image'))).toEqual([
      'linear-gradient(#000 0 0), linear-gradient(to bottom, #0000, #000)',
    ]);
    // It goes as the weeks do, in its place.
    expect(played.filter(({ on }) => on === covers[0])).toMatchObject([
      { from: { opacity: 1 }, to: { opacity: 0 } },
    ]);
  });

  it('has its copies out of the way of focus, a screen reader and the card itself', async () => {
    const card = await month();
    const weeks = card.root.querySelectorAll('.month-week').length;
    press(card);
    const layer = copies(card)!;
    expect([layer.inert, layer.getAttribute('aria-hidden')]).toEqual([true, 'true']);
    expect(card.root.querySelectorAll('.month-week')).toHaveLength(weeks);
    // The week of the day twice, for its dates.
    expect(layer.shadowRoot!.querySelectorAll('.month-week:not(:empty)')).toHaveLength(weeks + 1);
  });
});

/**
 * A tile a gap given up on left shrinking on the card (`TileFlight.abort`, backlog item 1077): handed
 * over so the gap's own end leaves it, and taken away, with its day's hold, by whatever cancels a gap.
 * Its shrink never ends here, so only a teardown can end it.
 */
describe('a tile a gap gave up on', () => {
  let changes: Array<(event: { matches: boolean }) => void> = [];
  let hidden = false;
  beforeEach(() => {
    changes = [];
    hidden = false;
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, then: () => void, options?: AddEventListenerOptions) => {
        changes.push(then);
        options?.signal?.addEventListener('abort', () => {
          changes = changes.filter((each) => each !== then);
        });
      },
      removeEventListener: () => {},
    }));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(Element.prototype, 'animate', {
      configurable: true,
      value(this: HTMLElement, [from, to]: Keyframe[], options: KeyframeAnimationOptions = {}) {
        const motion = {
          playState: 'running',
          finished: new Promise<void>(() => {}),
          cancel: () => {
            motion.playState = 'idle';
          },
        };
        played.push({ on: this, from, to, motion, options });
        return motion;
      },
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(document, 'hidden');
  });

  /** A card that opened the 17th, whose gap then gave up waiting for its draw. */
  const givenUp = async () => {
    const card = await month();
    played = [];
    press(card);
    const gap = card.element._swipe._gap;
    expect(gap._flight.day).toBe('2026-03-17');
    gap._abortLost(gap._ticket);
    const holder = card.root.querySelector<HTMLElement>('ha-card > .tile-holder');
    expect(holder).not.toBeNull();
    const shrink = played.find(({ on }) => holder!.contains(on) && on !== holder)!;
    expect(shrink.motion.playState).toBe('running');
    return { card, gap, shrink };
  };
  /** The holder on the card, and the days the card keeps held. */
  const state = (card: Card) => ({
    holder: card.root.querySelector('ha-card > .tile-holder') !== null,
    held: [...card.root.querySelectorAll<HTMLElement>('.day-tile[data-held]')].map(
      (tile) => tile.dataset.day,
    ),
  });
  const HOLDS = { holder: true, held: ['2026-03-17'] };
  const GONE = { holder: false, held: [] };

  it('outlives the gap, and a draw that comes late and selects its day', async () => {
    const { card, gap, shrink } = await givenUp();
    expect(gap.runs).toBe(false);
    expect(state(card)).toEqual(HOLDS);
    card.element.requestUpdate();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(state(card)).toEqual(HOLDS);
    expect(shrink.motion.playState).toBe('running');
  });

  it.each([
    ['goes with a page URL that moves the day', 'moved', GONE],
    ['stays through one that names the same day another way', 'reload', HOLDS],
  ] as const)('%s', async (_name, adopted, after) => {
    const { card } = await givenUp();
    const element = card.element;
    const same = StartDate.startDayKey(String(element.config.start_date ?? ''), new Date());
    const day = adopted === 'moved' ? '2026-05-04' : same;
    history.replaceState(null, '', `?date=${day}`);
    try {
      element._urlStartDate = 'url';
      expect(element._adoptUrlStartDate()).toBe(adopted);
      element.requestUpdate();
      await card.settle();
      expect(state(card)).toEqual(after);
    } finally {
      history.replaceState(null, '', location.pathname);
    }
  });

  it('goes with the next gap', async () => {
    const { card, gap, shrink } = await givenUp();
    gap.end();
    expect(state(card)).toEqual(GONE);
    expect(shrink.motion.playState).toBe('idle');
  });

  it('goes with the card leaving the page', async () => {
    const { card, gap, shrink } = await givenUp();
    // The control: a motion the card ended meanwhile, which leaves none to cancel.
    card.element._swipe.swipeMotion = null;
    card.element.remove();
    expect(gap._flight.holds).toBe(false);
    expect(shrink.motion.playState).toBe('idle');
    expect(card.root.querySelector('.tile-holder')).toBeNull();
  });

  it('goes with the page hidden, and not with it shown', async () => {
    const { card, shrink } = await givenUp();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state(card)).toEqual(HOLDS);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state(card)).toEqual(GONE);
    expect(shrink.motion.playState).toBe('idle');
  });

  it('goes with reduced motion asked for, and stops listening once gone', async () => {
    const { card, shrink } = await givenUp();
    expect(changes.length).toBeGreaterThan(0);
    for (const change of [...changes]) change({ matches: true });
    expect(state(card)).toEqual(GONE);
    expect(shrink.motion.playState).toBe('idle');
    expect(changes).toEqual([]);
  });

  it.each(['deadline', 'invalid'] as const)(
    "is what a leg's landing on %s leaves, a holder whose drop the owner keeps",
    async (reason) => {
      const card = await month();
      played = [];
      press(card);
      const gap = card.element._swipe._gap;
      expect(gap._flight.day).toBe('2026-03-17');
      // Any other landing is the gap's own: no holder.
      expect(gap.landTile('land')).toBeUndefined();
      expect(card.root.querySelector('ha-card > .tile-holder')).toBeNull();
      const drop = gap.landTile(reason);
      expect(drop).toBeTypeOf('function');
      expect(state(card)).toEqual(HOLDS);
      drop!();
      expect(state(card)).toEqual(GONE);
    },
  );

  it('goes with the card drawn another size, and not with one the same size', async () => {
    const { card, shrink } = await givenUp();
    card.element.requestUpdate();
    await card.settle();
    const haCard = card.root.querySelector<HTMLElement>('ha-card')!;
    const was = haCard.getBoundingClientRect();
    let wider = 0;
    vi.spyOn(haCard, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          left: was.left,
          top: was.top,
          bottom: was.bottom,
          right: was.right + wider,
        }) as DOMRect,
    );
    // The control: a resize heard with the card as it was.
    card.element._swipe.checkGap();
    expect(state(card)).toEqual(HOLDS);
    wider = 40;
    card.element._swipe.checkGap();
    expect(state(card)).toEqual(GONE);
    expect(shrink.motion.playState).toBe('idle');
  });

  it('goes with a draw that selects another day, and not with one that keeps its own', async () => {
    const { card, gap, shrink } = await givenUp();
    card.element.requestUpdate();
    await card.settle();
    gap.check();
    expect(state(card)).toEqual(HOLDS);
    // Another day of the week over it, which steps there with no gap of its own.
    const starts = vi.spyOn(gap, 'start');
    const other = [...card.root.querySelectorAll<HTMLElement>('.week-day')].find(
      (day) => day.querySelector<HTMLElement>('.day-tile')?.dataset.day === '2026-03-19',
    )!;
    other.click();
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    expect(starts).not.toHaveBeenCalled();
    expect(state(card)).toEqual(GONE);
    expect(shrink.motion.playState).toBe('idle');
  });
});

describe('one day out of several, and back', () => {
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

  const year = (mode: string, month?: { mode: string; modes: string[] }) =>
    cardWithDays({
      view: 'year',
      views: ['agenda', 'month', 'year'],
      year: { mode },
      ...(month && { month }),
      entities: [
        'calendar.anna',
        'calendar.ben',
        {
          entity: 'calendar.mia',
          visibility: [{ condition: 'state', entity: 'input_boolean.mia', state: 'on' }],
        },
      ],
      toolbar: { show: true, legend: 'menu' },
    });
  const APRIL = new Date(2026, 3, 1);
  const open = async (card: Card) => {
    played = [];
    card.element._visit.openMonth(APRIL, true);
  };
  /** How many months go each way, and how far. */
  const ways = () =>
    played
      .filter(({ from }) => /translate/.test(String(from.transform)))
      .map(({ on, from, to }) => [
        on.querySelectorAll('.year-month:not(:empty), .columns-month:not(:empty)').length,
        `${from.transform} > ${to.transform}`,
      ]);

  it.each([
    ['planner', 'translateY', [1, -100], [4, 400]],
    ['month_columns', 'translateX', [1, -200], [3, 500]],
  ] as const)(
    '%s: has the months before it leave one way and those after it the other, and close again',
    async (mode, way, [before, up], [after, down]) => {
      const card = await year(mode);
      await open(card);
      expect(ways()).toEqual([
        [before, `${way}(0px) > ${way}(${up}px)`],
        [after, `${way}(0px) > ${way}(${down}px)`],
      ]);
      const layer = copies(card);
      await card.settle();
      await over();
      expect(copies(card)).toBeNull();
      played = [];
      card.element._visit.leaveMonth(true);
      // The very copies it came apart in, before the year is drawn.
      expect(copies(card)).toBe(layer);
      expect(card.root.querySelector('.year')).toBeNull();
      expect(ways()).toEqual([
        [before, `${way}(${up}px) > ${way}(0px)`],
        [after, `${way}(${down}px) > ${way}(0px)`],
      ]);
      await card.settle();
      await over();
      expect([copies(card), card.marked()]).toEqual([null, 'Year']);
    },
  );

  it.each([
    [
      'closes after a day in the month as well',
      true,
      async (card: Card) => {
        card.element._day.openDay(new Date(2026, 3, 15), true);
        await card.settle();
        card.element._day.leaveDay(true);
        await card.settle();
        await over();
      },
    ],
    [
      'does not close around another month turned to',
      false,
      (card: Card) => card.click('.date-navigation-segment[aria-label^="Next"]'),
    ],
    [
      'does not close at another size',
      false,
      async () => void vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500),
    ],
    [
      'does not close with a calendar in it that was filtered since',
      false,
      (card: Card) => card.click('.legend-menu-only'),
    ],
    [
      'does not close without a calendar that its conditions show since',
      false,
      async (card: Card) => {
        const { hass } = card.element;
        const on = { entity_id: 'input_boolean.mia', state: 'on', attributes: {} };
        card.element.hass = { ...hass, states: { ...hass.states, 'input_boolean.mia': on } };
        await card.settle();
      },
    ],
    [
      'does not close in the format of another locale',
      false,
      async (card: Card) => {
        const { hass } = card.element;
        card.element.hass = { ...hass, locale: { ...hass.locale, first_weekday: 'sunday' } };
        await card.settle();
      },
    ],
    [
      'does not close in English once the language is in',
      false,
      async (card: Card) => void (card.element._language = 'de'),
    ],
    [
      'does not close light in the dark',
      false,
      async (card: Card) => {
        card.element.hass = { ...card.element.hass, themes: { darkMode: true } };
        await card.settle();
      },
    ],
    [
      'does not close on another day than it was drawn on',
      false,
      async () => void vi.setSystemTime(Date.now() + 86_400_000),
    ],
    [
      'does not close once the year has let go of its events',
      false,
      async (card: Card) => {
        vi.setSystemTime(Date.now() + getCacheDuration(card.element.config));
      },
    ],
  ])('%s', async (_name, closes, between) => {
    const card = await year('planner');
    await open(card);
    await card.settle();
    await over();
    await between(card);
    card.element._visit.leaveMonth(true);
    expect(copies(card) !== null).toBe(closes);
    await card.settle();
    await over();
    expect(copies(card)).toBeNull();
    expect(card.root.querySelector('.year')).not.toBeNull();
  });

  it('does not close where a calendar had still to answer as it opened', async () => {
    const card = await year('planner');
    const loads = vi.spyOn(card.element._year, 'yearLoads', 'get').mockReturnValue(true);
    await open(card);
    loads.mockRestore();
    await card.settle();
    await over();
    // Nothing of it stays in memory either.
    expect(card.element._swipe._gap._kept).toBeNull();
    await card.settle();
    await over();
    card.element._visit.leaveMonth(true);
    expect(copies(card)).toBeNull();
  });

  it.each([
    ['another view picked', (card: Card) => card.element._visit.forgetMonth()],
    ['a reset', (card: Card) => card.element._visit.dropMonth()],
  ])('lets go of the year with %s, which nobody goes back to', async (_name, end) => {
    const card = await year('planner');
    const { _gap: gap } = card.element._swipe;
    await open(card);
    await card.settle();
    await over();
    expect(gap._kept).not.toBeNull();
    end(card);
    expect(gap._kept).toBeNull();
  });

  it('keeps the months that leave until they are out of sight, however soon the month is drawn', async () => {
    slides = 4 * TIMING.GAP;
    const card = await year('planner');
    await open(card);
    await card.settle();
    await over();
    // The month is in and has come, but those before and after it are still on their way out.
    expect(copies(card)).not.toBeNull();
    await vi.advanceTimersByTimeAsync(slides);
    expect(copies(card)).toBeNull();
  });

  it('closes the year kept over the month, when Back is pressed as the month comes', async () => {
    honest = true;
    const card = await year('planner');
    await open(card);
    await card.settle();
    await vi.advanceTimersByTimeAsync(230);
    expect(copies(card)).not.toBeNull();
    card.element._visit.leaveMonth(true);
    const back = copies(card);
    expect(back).not.toBeNull();
    // The way in, canceled, settles: what it left to do is not done to the way back.
    await vi.advanceTimersByTimeAsync(0);
    expect(copies(card)).toBe(back);
    await card.settle();
    await over();
    expect(copies(card)).toBeNull();
    expect(card.root.querySelector('.year')).not.toBeNull();
  });

  it('has the month come as the one pressed goes, in one fade', async () => {
    const card = await year('planner', { mode: 'day_list', modes: ['day_list'] });
    await open(card);
    played = [];
    await card.settle();
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    expect(area.querySelector('.month-container:not(.month-narrow)')).not.toBeNull();
    const fades = played.filter(({ from }) => 'opacity' in from);
    const comes = fades.find(({ on }) => on === area)!;
    const goes = fades.filter(({ on }) => on !== area);
    expect(goes.length).toBeGreaterThan(0);
    for (const { options } of [comes, ...goes]) {
      expect([options.duration, options.easing]).toEqual([TIMING.GAP, 'ease-in-out']);
    }
    await over();
  });

  it('gives way to the other step where the year turns out to stand elsewhere', async () => {
    const card = await year('planner');
    await open(card);
    await card.settle();
    await over();
    card.element._visit.leaveMonth(true);
    expect(copies(card)).not.toBeNull();
    shift = 30;
    played = [];
    await card.settle();
    expect(copies(card)).toBeNull();
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    expect(played.some(({ on }) => on === area || area.contains(on))).toBe(true);
    await over();
    expect(card.marked()).toBe('Year');
  });
});
