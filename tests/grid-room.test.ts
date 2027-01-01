/**
 * Grid in a height of its own (`rendering/grid-room.ts`): how many rows its all-day band takes of it
 * (backlog item 773), and where one day's hours open (774). happy-dom lays nothing out, so each test
 * gives the events area and the hours their sizes; what the rules make of them is the card's own.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING } from '../src/config/constants';
import * as ViewConfig from '../src/config/view';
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

beforeEach(startDays);
afterEach(async () => {
  vi.restoreAllMocks();
  await stopDays();
});

/** March 16, today at 10:00, and March 17, whose first event starts at 14:00. */
const EVENTS: DayEvents = [
  [16, 8, 9, 'Early'],
  [17, 14, 15, 'Dentist'],
  [17, 18, 19, 'Choir'],
];

const FAIRS: DayEvents = ['Fair', 'Picnic', 'Market', 'Concert', 'Flea market'].map(
  (title) => [16, 0, 0, title] as const,
);

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/**
 * Gives the hours, 7:00 to 22:00, a pixel a minute, under `over` pixels of the date and the band, in
 * an area that shows `visible` pixels, which holds a scroll as a browser does. Whatever area is drawn
 * has these sizes.
 */
function layOut(card: Card, visible = 300) {
  const size = { visible, over: 0, head: 0, hours: 900, moved: 0 };
  const tops = new WeakMap<Element, number>();
  const isArea = (element: Element) => element.classList.contains('content-container');
  const isHours = (element: Element) => element.classList.contains('grid-day-body');
  const most = () => Math.max(0, size.over + size.hours - size.visible);
  const top = (element: Element) => Math.min(tops.get(element) ?? 0, most());
  const own = <K extends 'clientHeight' | 'scrollHeight' | 'offsetHeight'>(
    name: K,
    of: (element: Element) => number,
  ) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return of(this);
    });
  own('clientHeight', (element) => (isArea(element) ? size.visible : 0));
  own('scrollHeight', (element) => (isArea(element) ? size.over + size.hours : 0));
  own('offsetHeight', (element) => (isHours(element) ? size.hours : 0));
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return isArea(this) ? top(this) : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set').mockImplementation(function (
    this: HTMLElement,
    to: number,
  ) {
    tops.set(this, Math.max(0, Math.min(to, most())));
  });
  const box = Element.prototype.getBoundingClientRect;
  const area = () => card.root.querySelector<HTMLElement>('.content-container')!;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (isArea(this)) return new DOMRect(0, 0, 900, size.visible);
    if (isHours(this)) return new DOMRect(0, size.over - top(area()) + size.moved, 900, size.hours);
    if (this.matches('.grid-head, .grid-allday-row')) return new DOMRect(0, 0, 900, size.head);
    return box.call(this);
  });
  return { area, size };
}

const redraw = async (card: Card) => {
  card.element.requestUpdate();
  await card.settle();
};

const day = (over: Record<string, unknown> = {}) => ({
  view: 'grid',
  scroll: 'off',
  days_to_show: 1,
  height: '300px',
  ...over,
});

/** A pixel a minute from 7:00, less the 8 px that keep the hour's label whole. */
const at = (hour: number, minute = 0) => (hour - 7) * 60 + minute - 8;

const NEXT = '.date-navigation-segment[aria-label="Next"]';
const PREVIOUS = '.date-navigation-segment[aria-label="Previous"]';

describe('where one day’s hours open', () => {
  /** A card of one day, laid out and settled. */
  const opened = async (over: Record<string, unknown> = {}, events = EVENTS, visible = 300) => {
    const card = await cardWithDays(day(over), 900, events);
    const laid = layOut(card, visible);
    await redraw(card);
    const scroll = async (top: number, how = 'wheel') => {
      laid.area().dispatchEvent(new Event(how));
      laid.area().scrollTop = top;
      laid.area().dispatchEvent(new Event('scroll'));
      await card.settle();
    };
    return { card, scroll, top: () => laid.area().scrollTop, ...laid };
  };

  it.each([true, false])(
    'is an hour before now today, and goes on with it (now line %s)',
    async (show_now_line) => {
      const { card, top } = await opened({ time_grid: { show_now_line } });
      expect(top()).toBeCloseTo(at(9), 1);
      // Nothing but the card's own timers.
      await vi.advanceTimersByTimeAsync(20 * 60_000);
      await card.settle();
      expect(top()).toBeGreaterThan(at(9, 18));
      expect(top()).toBeLessThan(at(9, 21));
    },
  );

  it('is just before the first event on another day', async () => {
    const { card, top } = await opened();
    await card.click(NEXT);
    expect(top()).toBeCloseTo(at(13, 45));
    // A day without one opens at its first hour.
    await card.click(NEXT);
    expect(top()).toBe(0);
  });

  it('counts what stands over the hours and doesn’t stay there, once that is known', async () => {
    const { card, area, size, top } = await opened();
    size.over = 120;
    area().style.setProperty('--calendar-card-pinned-head-height', '120px');
    await redraw(card);
    expect(top()).toBeCloseTo(at(9), 1);
    area().style.removeProperty('--calendar-card-pinned-head-height');
    card.element._viewHost.gridPinned();
    expect(top()).toBeCloseTo(at(9) + 120, 1);
  });

  it('has the hours of an opened day stand still as rows come over them with its events', async () => {
    const card = await cardWithDays({ ...day(), view: 'month' }, 900, EVENTS);
    const { area, size } = layOut(card);
    let answer = () => {};
    const came = new Promise<void>((resolve) => (answer = resolve));
    card.element.hass.callApi = async () => {
      await came;
      return [
        { uid: 'f', summary: 'Fair', start: { date: '2026-09-14' }, end: { date: '2026-09-15' } },
      ];
    };
    card.element._day.openDay(new Date(2026, 8, 14));
    // The day's way in, which no browser plays here.
    await vi.advanceTimersByTimeAsync(3 * TIMING.RELAY_LOST);
    size.over = size.head = 60;
    await redraw(card);
    const top = () => size.over - area().scrollTop;
    const stood = top();
    answer();
    size.over = size.head = 90;
    await card.settle();
    expect(card.root.querySelector('.day-loads')).toBeNull();
    expect(top()).toBeCloseTo(stood, 1);
    // And from then on.
    await redraw(card);
    expect(top()).toBeCloseTo(stood, 1);
  });

  it.each([
    ['opened', 15],
    ['paged to', 14],
  ])(
    'keeps the hours of a day %s from Year where they stood without its events',
    async (_, first) => {
      const card = await cardWithDays({ ...day(), view: 'year' }, 900, EVENTS);
      const { area } = layOut(card);
      let answer = () => {};
      const came = new Promise<void>((resolve) => (answer = resolve));
      const at = (hour: number) => new Date(2026, 8, 15, hour).toISOString();
      card.element.hass.callApi = async () => {
        await came;
        return [
          { uid: 'd', summary: 'Dentist', start: { dateTime: at(14) }, end: { dateTime: at(15) } },
        ];
      };
      card.element._day.openDay(new Date(2026, 8, first));
      await card.settle();
      card.element._day.slideToDay(new Date(2026, 8, 15));
      await card.settle();
      expect(card.day()).toBe('2026-09-15');
      const stood = area().scrollTop;
      answer();
      await vi.advanceTimersByTimeAsync(3 * TIMING.RELAY_LOST);
      await card.settle();
      expect(card.root.querySelectorAll('.event')).toHaveLength(1);
      expect(area().scrollTop).toBe(stood);
    },
  );

  it('has today’s hours stand still as a row comes over them after more than two seconds', async () => {
    const config = { ...day(), view: 'year' };
    const card = await cardWithDays(config, 900, EVENTS);
    const { area, size } = layOut(card);
    let answer = () => {};
    const came = new Promise<void>((resolve) => (answer = resolve));
    card.element.hass.callApi = async () => {
      await came;
      return [
        { uid: 'f', summary: 'Fair', start: { date: '2026-03-16' }, end: { date: '2026-03-17' } },
      ];
    };
    // Calendars nothing is known of yet, so today waits for them as well.
    card.element.setConfig({ ...config, entities: ['calendar.ben'] });
    await card.settle();
    size.over = size.head = 60;
    card.element._day.openDay(new Date(2026, 2, 16));
    await card.settle();
    await vi.advanceTimersByTimeAsync(3 * TIMING.RELAY_LOST);
    await redraw(card);
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    const top = () => size.over - area().scrollTop;
    const stood = top();
    answer();
    size.over = size.head = 90;
    await card.settle();
    expect(card.root.querySelector('.day-loads')).toBeNull();
    expect(top()).toBeCloseTo(stood, 1);
    await redraw(card);
    expect(top()).toBeCloseTo(stood, 1);
  });

  it('keeps the opened date’s logical reading minute through reflow and a temporary clamp', async () => {
    const card = await cardWithDays({ ...day(), view: 'month' }, 900, EVENTS);
    const { area, size } = layOut(card);
    await card.pressDate(17);
    expect(area().scrollTop).toBeCloseTo(at(13, 45), 1);

    size.hours = 600;
    size.over = 100;
    size.head = 60;
    size.visible = 500;
    await redraw(card);
    expect(area().scrollTop).toBe(200);

    size.visible = 300;
    await redraw(card);
    expect(area().scrollTop).toBeCloseTo(at(13, 45) * (2 / 3) + 40, 1);
  });

  it('reads the hours where they rest while a motion moves them', async () => {
    const card = await cardWithDays({ ...day(), view: 'month' }, 900, EVENTS);
    const { area, size } = layOut(card);
    await card.pressDate(17);
    expect(area().scrollTop).toBeCloseTo(at(13, 45), 1);
    // As the Day's hours rise into place from Month: a draw then must not scroll by the rise. A
    // browser hands the computed transform over as a matrix, whatever the motion wrote.
    size.moved = 227;
    const style = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const real = style(element, pseudo);
      if (!element.classList.contains('grid-container')) return real;
      return new Proxy(real, {
        get: (target, key) => {
          if (key === 'transform') return 'matrix(1, 0, 0, 1, 0, 227)';
          const value = Reflect.get(target, key, target) as unknown;
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });
    await redraw(card);
    expect(area().scrollTop).toBeCloseTo(at(13, 45), 1);
  });

  it('keeps now in view where the area shows less than the hour before it', async () => {
    const { top } = await opened({}, EVENTS, 60);
    expect(top()).toBeCloseTo(at(10) - 20, 1);
  });

  it('stays where someone scrolled it for as long as the day does', async () => {
    const { card, area, scroll, top } = await opened();
    area().dispatchEvent(new Event('wheel'));
    area().scrollTop = 30;
    // Even before the browser has told of it.
    await redraw(card);
    expect(top()).toBe(30);
    vi.setSystemTime(new Date(2026, 2, 16, 15));
    await redraw(card);
    expect(top()).toBe(30);
    // A long glide after the finger left goes on being theirs.
    await scroll(60);
    vi.advanceTimersByTime(1500);
    area().scrollTop = 90;
    area().dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(1500);
    area().scrollTop = 110;
    area().dispatchEvent(new Event('scroll'));
    await redraw(card);
    expect(top()).toBe(110);
    await card.click(NEXT);
    await card.click(PREVIOUS);
    expect(top()).toBeCloseTo(at(14), 0);
  });

  it('stays there when the day’s first event moves', async () => {
    const { card, scroll, top } = await opened();
    await scroll(30);
    card.element.events = card.element.events.map((event: { summary: string }) =>
      event.summary === 'Early'
        ? { ...event, start: { dateTime: new Date(2026, 2, 16, 8, 30).toISOString() } }
        : event,
    );
    await card.settle();
    expect(top()).toBe(30);
  });

  it('keeps the hour someone reads as all-day events come over it', async () => {
    const { card, size, scroll, top } = await opened();
    await scroll(130);
    size.over = 88;
    await redraw(card);
    expect(top()).toBe(218);
    // At the very top they are what is read.
    await scroll(0);
    size.over = 120;
    await redraw(card);
    expect(top()).toBe(0);
  });

  it('moves nothing under a hand that may move an event, and goes on once it lets go', async () => {
    const { card, top } = await opened();
    const was = top();
    card.element._edits.heldMove = { started: false, times: { allDay: false } };
    vi.setSystemTime(new Date(2026, 2, 16, 11));
    await redraw(card);
    expect(top()).toBe(was);
    card.element._endGesture();
    await card.settle();
    expect(top()).toBeCloseTo(at(10), 1);
  });

  it('leaves the keyboard’s focus in view', async () => {
    const { card, area, top } = await opened();
    const early = card.root.querySelector<HTMLElement>('.grid-event')!;
    early.tabIndex = 0;
    early.focus();
    // happy-dom knows no `:focus-visible` in a shadow tree.
    vi.spyOn(early, 'matches').mockReturnValue(true);
    const boxed = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return this === early ? new DOMRect(0, 60 - area().scrollTop, 90, 60) : boxed.call(this);
    });
    // The browser brings it into view, and no hand did.
    area().scrollTop = 0;
    vi.setSystemTime(new Date(2026, 2, 16, 12));
    await redraw(card);
    expect(top()).toBe(0);
    early.blur();
    await redraw(card);
    expect(top()).toBeCloseTo(at(11), 1);
  });

  it('shows now, or the first event, on a card too low for what stands over them', async () => {
    vi.setSystemTime(new Date(2026, 2, 16, 7, 15));
    const { card, size, top } = await opened({}, [...EVENTS, [18, 7.1, 8, 'Bus']], 114);
    expect(top()).toBe(0);
    size.over = 137;
    await redraw(card);
    // The line stands where the hours’ third part ends, however soon after the first hour it is.
    const line = () => size.over + 15 - top();
    expect(line()).toBeGreaterThan(8);
    expect(line()).toBeLessThan(114 - 24);
    await card.click(NEXT);
    await card.click(NEXT);
    expect(size.over + 6 - top()).toBeGreaterThan(8);
    expect(size.over + 6 - top()).toBeLessThan(114 - 24);
    // Where it is in view with them, nothing moves.
    size.visible = 200;
    await redraw(card);
    expect(top()).toBe(0);
  });

  it('keeps the hour through an area that runs out of scroll right after a hand', async () => {
    const { card, area, size, scroll, top } = await opened();
    await scroll(300);
    for (const visible of [800, 900]) {
      size.visible = visible;
      card.element._viewHost.gridPinned();
      area().dispatchEvent(new Event('scroll'));
      size.visible = 300;
      await redraw(card);
      expect(top()).toBe(300);
    }
  });

  it('brings the keyboard’s focus back into view, but not where someone scrolled past it', async () => {
    const { card, area, size, scroll, top } = await opened();
    const early = card.root.querySelector<HTMLElement>('.grid-event')!;
    early.tabIndex = 0;
    // happy-dom knows no `:focus-visible` in a shadow tree.
    vi.spyOn(early, 'matches').mockReturnValue(true);
    const boxed = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return this === early
        ? new DOMRect(0, size.over + 200 - area().scrollTop, 90, 20)
        : boxed.call(this);
    });
    await scroll(180);
    // Out of view, as where a panel closed: focus shows where it is.
    early.focus();
    expect(top()).toBe(180);
    // Rows come over it and stay at the area’s top.
    size.over = 60;
    area().style.setProperty('--calendar-card-pinned-head-height', '60px');
    await redraw(card);
    expect(260 - top()).toBeGreaterThanOrEqual(60);
    const shown = top();
    await redraw(card);
    expect(top()).toBe(shown);
    await scroll(500);
    await redraw(card);
    expect(top()).toBe(500);
    // Given focus anew, it is shown.
    early.blur();
    early.focus();
    expect(260 - top()).toBeGreaterThanOrEqual(60);
  });

  it('stays put for the keyboard’s own button, which stands over the header', async () => {
    const { card, area, scroll, top } = await opened();
    await scroll(180);
    // As an opened day draws its Add event.
    const add = document.createElement('button');
    add.className = 'key-control';
    area().querySelector('.grid-day-header')!.append(add);
    vi.spyOn(add, 'matches').mockReturnValue(true);
    const boxed = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return this === add ? new DOMRect(0, -70, 90, 32) : boxed.call(this);
    });
    add.focus();
    expect(top()).toBe(180);
    await redraw(card);
    expect(top()).toBe(180);
  });

  it('comes back to the hour in another area, and on the page again', async () => {
    const { card, area, scroll, top } = await opened();
    await scroll(30);
    const was = area();
    const next = was.cloneNode(false) as HTMLElement;
    next.append(...was.childNodes);
    was.replaceWith(next);
    card.element._gridRoom.placeHours();
    expect(area()).toBe(next);
    expect(top()).toBe(30);
    const { parentElement } = card.element;
    card.element.remove();
    area().scrollTop = 0;
    parentElement.append(card.element);
    card.element._viewHost.gridPinned();
    expect(top()).toBe(30);
  });

  it('comes back to the hour after another layout, and after several days', async () => {
    const { card, area, scroll, top } = await opened();
    await scroll(30);
    const layout = (view: string) => card.click(`.view-switcher-segment[data-view="${view}"]`);
    await layout('agenda');
    area().scrollTop = 0;
    expect(card.element._gridRoom.placesHours).toBe(false);
    await layout('time_grid');
    expect(top()).toBe(30);
    for (const days_to_show of [3, 1]) {
      card.element.setConfig({ entities: ['calendar.anna'], ...day({ days_to_show }) });
      await card.settle();
      if (days_to_show > 1) area().scrollTop = 0;
    }
    expect(top()).toBe(30);
  });

  it('opens at what someone read elsewhere, until they scroll or turn to another day', async () => {
    const { card, scroll, top } = await opened();
    const room = card.element._gridRoom;
    expect(room.placesHours).toBe(true);
    room.bringTo('2026-03-16', 13 * 60);
    await redraw(card);
    expect(top()).toBeCloseTo(at(12, 45), 1);
    // It doesn't go on with the time.
    vi.setSystemTime(new Date(2026, 2, 16, 15));
    await redraw(card);
    expect(top()).toBeCloseTo(at(12, 45), 1);
    await scroll(30);
    await redraw(card);
    expect(top()).toBe(30);
    // For another day than the one that comes, it is nothing.
    room.bringTo('2026-03-20', 9 * 60);
    await redraw(card);
    expect(top()).toBe(at(14));
  });

  it('comes back where the area ran out of scroll for a moment', async () => {
    vi.setSystemTime(new Date(2026, 2, 16, 21));
    const { card, area, size, top } = await opened();
    expect(top()).toBe(600);
    size.hours = 850;
    area().dispatchEvent(new Event('scroll'));
    size.hours = 900;
    await redraw(card);
    expect(top()).toBe(600);
  });

  it('goes back to now as the card returns to its start', async () => {
    const { card, scroll, top } = await opened();
    await scroll(300);
    card.element._scrollsToStart = true;
    card.element._bringBack(new Set(['today']), undefined, false);
    await redraw(card);
    expect(top()).toBeCloseTo(at(9), 1);
  });

  it('comes back to now by a press on home with today in the card already', async () => {
    const { card, scroll, top } = await opened();
    await scroll(300);
    await card.click(`${PREVIOUS} + *`);
    expect(top()).toBeCloseTo(at(9), 1);
  });

  it('is the first hour again where several days follow one', async () => {
    const { card, area, scroll, top } = await opened();
    const days = async (days_to_show: number) => {
      card.element.setConfig({ entities: ['calendar.anna'], ...day({ days_to_show }) });
      await card.settle();
    };
    expect(top()).toBeGreaterThan(0);
    // As Chromium does, which keeps what is in view still while the dates change their height.
    area().scrollTop -= 16;
    await days(3);
    expect(top()).toBe(0);
    // Theirs from there on.
    area().scrollTop = 90;
    await redraw(card);
    expect(top()).toBe(90);
    await days(1);
    await scroll(40);
    await days(3);
    expect(top()).toBe(0);
  });

  it('keeps the hour in sight from several days to one of them, and back', async () => {
    const { card, area, scroll, top } = await opened({ days_to_show: 3 });
    const back = () => card.click('.day-way-back');
    // Nobody scrolled: before its first event, at 14:00.
    await card.pressDate(17);
    expect(top()).toBeGreaterThan(at(13));
    await back();
    expect(top()).toBe(0);
    area().scrollTop = 90;
    await card.pressDate(17);
    expect(card.day()).toBe('2026-03-17');
    expect(top()).toBeCloseTo(90, 1);
    await back();
    expect(top()).toBe(90);
    // Whichever of the two somebody scrolls.
    await card.pressDate(17);
    await scroll(200);
    await back();
    expect(top()).toBeCloseTo(200, 1);
    // And the last one of them, not the one a day was left at before.
    area().scrollTop = 120;
    await card.pressDate(17);
    expect(top()).toBeCloseTo(120, 1);
    // Closed before the browser tells of the last scroll.
    area().dispatchEvent(new Event('wheel'));
    area().scrollTop = 240;
    await back();
    expect(top()).toBeCloseTo(240, 1);
  });

  it('keeps the hour in sight by the mode menu too', async () => {
    const { card, area, scroll, top } = await opened({ days_to_show: 3 });
    const pick = async (mode: string) => {
      await card.click('.mode-button[aria-haspopup]');
      await card.click(`.layout-menu-row[data-mode="${mode}"]`);
    };
    area().scrollTop = 90;
    await pick('day');
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
    expect(top()).toBeCloseTo(90, 1);
    await scroll(200);
    await pick('days');
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(3);
    expect(top()).toBeCloseTo(200, 1);
    // Nobody scrolls: each opens where it does.
    area().scrollTop = 0;
    await pick('day');
    expect(top()).toBeGreaterThan(at(5));
    await pick('days');
    expect(top()).toBe(0);
  });

  it('brings a focused event back that went out of view as the hours began to scroll', async () => {
    const { card, area, size, top } = await opened({}, EVENTS, 1000);
    expect(top()).toBe(0);
    const early = card.root.querySelector<HTMLElement>('.grid-event')!;
    early.tabIndex = 0;
    vi.spyOn(early, 'matches').mockReturnValue(true);
    const boxed = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    // The rows that come over the hours take it under them in the same moment.
    let under = 0;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return this === early
        ? new DOMRect(0, 20 - under - area().scrollTop, 90, 20)
        : boxed.call(this);
    });
    early.focus();
    size.visible = 300;
    under = -400;
    await redraw(card);
    expect(420 - top()).toBeLessThanOrEqual(290);
  });

  it('is the first hour over several days, as it was', async () => {
    const { top } = await opened({ days_to_show: 2 });
    expect(top()).toBe(0);
  });
});

describe('the all-day band’s share', () => {
  /** Each row 20 px and 2 between, 3 around. */
  const rows = () => {
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({
            gridTemplateRows: '20px 20px',
            rowGap: '2px',
            paddingTop: '3px',
            paddingBottom: '3px',
          } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
  };
  const drawn = (card: Card) =>
    ViewConfig.resolveTimeGridOption(card.element.effectiveConfig, 'allday_band_max_rows');

  it('is at most a third of a height of its own, and never more than the author allows', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card);
    rows();
    await redraw(card);
    // A third of 300 px, less 6 around, holds four rows of 22.
    expect(drawn(card)).toBe(4);
    size.visible = 60;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(1);
    size.visible = 900;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(5);
  });

  it('leaves the hours two of them, with fewer rows where the dates are tall', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card);
    let head = 55;
    const of = vi.mocked(
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!.get!,
    );
    const drawnAt = of.getMockImplementation()!;
    of.mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('grid-head') ? head : drawnAt.call(this);
    });
    rows();
    // A third of 150 px holds two rows; under 55 px of dates and over 48 of hours there is one.
    size.visible = 150;
    await redraw(card);
    expect(drawn(card)).toBe(1);
    head = 30;
    size.visible = 151;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(2);
    // A third of 127 px holds one row, where a busy day's "+N more" would stand alone. A second fits
    // over the two hours.
    size.visible = 127;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(2);
    size.visible = 119;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(1);
  });

  it('is the author’s on a card that grows with its events', async () => {
    const card = await cardWithDays(
      day({ height: 'auto', time_grid: { allday_band_max_rows: 5 } }),
      900,
      FAIRS,
    );
    layOut(card);
    rows();
    await redraw(card);
    expect(drawn(card)).toBe(5);
  });

  it('waits for a hand that moves an event', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card);
    rows();
    await redraw(card);
    const edits = card.element._edits;
    edits.heldMove = { started: true };
    size.visible = 60;
    card.resized(area());
    await card.settle();
    expect(drawn(card)).toBe(4);
    card.element._endGesture();
    await card.settle();
    expect(drawn(card)).toBe(1);
  });

  it('watches no height where a single row holds everything', async () => {
    const card = await cardWithDays(day(), 900, [[16, 0, 0, 'Fair']]);
    layOut(card);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () => ({ gridTemplateRows: '20px', rowGap: '2px' }) as CSSStyleDeclaration,
    );
    await redraw(card);
    expect(card.element._gridRoom._watched).toBeNull();
  });

  it('counts what grew by itself, and a new day’s rows afresh', async () => {
    const TOMORROW: DayEvents = FAIRS.map(([, from, to, title]) => [17, from, to, title] as const);
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, [
      ...FAIRS,
      ...TOMORROW,
    ]);
    layOut(card);
    let track = 20;
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({ gridTemplateRows: `${track}px ${track}px`, rowGap: '2px' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    await redraw(card);
    expect(drawn(card)).toBe(4);
    track = 40;
    card.resized(card.root.querySelector('.grid-allday-band')!);
    await card.settle();
    expect(drawn(card)).toBe(2);
    // The same day keeps its tallest row, another one doesn't, on the page the card opens on too.
    track = 20;
    await redraw(card);
    expect(drawn(card)).toBe(2);
    vi.setSystemTime(new Date(2026, 2, 17, 0, 5));
    await redraw(card);
    expect(drawn(card)).toBe(4);
    // Nor does one that something has gone from, which may have been the tall row.
    track = 40;
    await redraw(card);
    expect(drawn(card)).toBe(2);
    track = 20;
    card.element.events = card.element.events.slice(1);
    await card.settle();
    expect(drawn(card)).toBe(4);
    // Nor one that was given a time, as many events as there are still.
    track = 40;
    await redraw(card);
    expect(drawn(card)).toBe(2);
    track = 20;
    const hour = (at: number) => ({ dateTime: new Date(2026, 2, 17, at).toISOString() });
    card.element.events = card.element.events.map((event: object, index: number) =>
      index === 0 ? { ...event, start: hour(9), end: hour(10) } : event,
    );
    await card.settle();
    expect(drawn(card)).toBe(4);
  });

  it('settles with a banner taller than its own row that comes and goes with the rows', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 3 } }), 900, FAIRS);
    const { size } = layOut(card, 90);
    let draws = 0;
    const update = card.element.requestUpdate.bind(card.element);
    vi.spyOn(card.element, 'requestUpdate').mockImplementation((...args) => {
      draws += 1;
      return draws < 40 ? update(...args) : undefined;
    });
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      // Two rows of 16 fit, one of 25 over one of 16 don't; the banner's text is the card's 14 px,
      // the count's 12.
      const banner = element.classList.contains('grid-allday-band')
        ? element.querySelector('.grid-banner')
        : null;
      if (element.classList.contains('grid-allday-band')) {
        return {
          gridTemplateRows: banner ? '25px 16px' : '16px',
          rowGap: '2px',
        } as CSSStyleDeclaration;
      }
      if (element.matches('.grid-banner, .grid-more')) {
        const fontSize = element.matches('.grid-more') ? '12px' : '14px';
        return { fontSize } as CSSStyleDeclaration;
      }
      return computed(element, pseudo);
    });
    size.visible = 90;
    await redraw(card);
    for (let i = 0; i < 6; i++) await card.settle();
    expect(draws).toBeLessThan(8);
    const rested = draws;
    await card.settle();
    expect(draws).toBe(rested);
  });

  it('keeps the button of a count as more events find room', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, [
      ...FAIRS,
      ...FAIRS,
    ]);
    const { area, size } = layOut(card, 60);
    rows();
    await redraw(card);
    const more = card.root.querySelector('.grid-more')!;
    const reads = () => more.textContent!.trim();
    expect(reads()).toBe('+10 more');
    for (const [visible, count] of [
      [220, '+8 more'],
      [300, '+7 more'],
      [220, '+8 more'],
    ] as const) {
      size.visible = visible;
      card.resized(area());
      await card.settle();
      expect(card.root.querySelector('.grid-more')).toBe(more);
      expect(reads()).toBe(count);
    }
  });

  it('keeps focus on a count whose events go and whose to-dos stay, in the order of the days', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 1 } }), 900, FAIRS);
    const more = () => card.root.querySelector<HTMLElement>('.grid-more')!;
    const button = more();
    button.focus();
    // As a browser leaves it that takes an element to another place: there still, without focus.
    card.element._gridRoom.beforeDraw();
    button.blur();
    card.element._gridRoom.keepMoreFocus();
    expect(card.root.activeElement).toBe(button);
    // Never away from what took it since.
    const field = document.body.appendChild(document.createElement('input'));
    card.element._gridRoom.beforeDraw();
    field.focus();
    card.element._gridRoom.keepMoreFocus();
    expect(document.activeElement).toBe(field);
    field.remove();
  });
});

describe('a card too low for two hours under its dates and its band', () => {
  /** Dates as tall as `head` at full height, over an area of `visible` pixels. */
  const lowCard = async (over: Record<string, unknown> = {}, events = FAIRS, visible = 120) => {
    const card = await cardWithDays(day({ days_to_show: 3, ...over }), 900, events);
    const size = { visible, head: 55 };
    const own = (name: 'clientHeight' | 'offsetHeight', of: (element: Element) => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
        return of(this);
      });
    own('clientHeight', (element) =>
      element.classList.contains('content-container') ? size.visible : 0,
    );
    own('offsetHeight', (element) => {
      if (!element.classList.contains('grid-head')) return 0;
      return element.closest('.grid-low') ? 24 : size.head;
    });
    await redraw(card);
    const resize = async (to: number) => {
      size.visible = to;
      await redraw(card);
    };
    const reads = () => ({
      low: card.root.querySelector('.grid-low') !== null,
      band: card.root.querySelector('.grid-allday-band') !== null,
      counts: [...card.root.querySelectorAll('.grid-day-header .grid-more')].map((more) =>
        more.textContent!.trim(),
      ),
    });
    return { card, size, resize, reads };
  };

  it('draws each date on one line with a count of its all-day items, and no band', async () => {
    const { card, resize, reads } = await lowCard();
    expect(reads()).toEqual({ low: true, band: false, counts: [`+${FAIRS.length}`] });
    const more = card.root.querySelector('.grid-day-header .grid-more')!;
    expect(more.getAttribute('aria-label')).toContain('Monday, March 16');
    // A little more room than it asks for brings both back, so nothing flickers at the edge.
    await resize(136);
    expect(reads().low).toBe(true);
    await resize(138);
    expect(reads()).toEqual({ low: false, band: true, counts: [] });
    await resize(134);
    expect(reads().low).toBe(false);
    await resize(120);
    expect(reads().low).toBe(true);
    // An event being drawn as a banner has a band to be drawn in.
    card.element._edits.bandOpenForNew = true;
    await redraw(card);
    expect(reads()).toMatchObject({ low: true, band: true });
  });

  it('needs no room for a band on days without all-day items', async () => {
    const { resize, reads } = await lowCard({}, EVENTS);
    expect(reads()).toEqual({ low: false, band: false, counts: [] });
    await resize(100);
    expect(reads()).toEqual({ low: true, band: false, counts: [] });
  });

  it('leaves out the week numbers and the weather of its dates', async () => {
    const { card, resize } = await lowCard({ show_week_numbers: 'iso' });
    expect(card.root.querySelector('.column-week-number')).toBeNull();
    await resize(400);
    expect(card.root.querySelector('.column-week-number')).not.toBeNull();
  });

  it('is never drawn on a card that grows, nor under a press that may move an event', async () => {
    const growing = await lowCard({ height: undefined });
    expect(growing.reads().low).toBe(false);
    const { card, resize, reads } = await lowCard({}, FAIRS, 400);
    card.element._edits.heldMove = { started: false, times: { allDay: false } };
    await resize(120);
    expect(reads().low).toBe(false);
    card.element._endGesture();
    await card.settle();
    expect(reads().low).toBe(true);
  });
});
