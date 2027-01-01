/**
 * The days of a Planner that scroll sideways (backlog item 994): from which width they do
 * (`src/year/planner-fit.ts`), and where they are scrolled to (`src/year/sideways.ts`).
 */

import { html, render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { measureEdges } from '../src/rendering/edge-fade';
import { plannerHeights } from '../src/year/heights';
import { fitPlanner } from '../src/year/planner-fit';
import { Sideways } from '../src/year/sideways';

describe('the width of a day', () => {
  const fit = (width: number, scale = 1) => {
    const look = { width, scale, family: 'sans-serif', room: null, most: false };
    const heights = plannerHeights({ ...look, rows: Array(12).fill(1), maxRows: 4 });
    return fitPlanner(look, heights, false, 'en', String);
  };

  it('has all 31 in view as long as they are read, and scrolls wider ones from there on', () => {
    // A card of 594 px, the narrowest that is a wide one, leaves them 560.
    expect([fit(560).sideways, fit(560).sizes.day]).toEqual([undefined, (560 - 52) / 31]);
    expect(fit(533).sideways).toBeUndefined();
    expect(fit(532).sideways).toEqual({ day: 20, room: 6 });
    expect(fit(280).sizes.day).toBe(20);
  });

  it('scrolls sooner in large text, whose letters would touch', () => {
    expect(fit(560, 1.29).sideways).toBeUndefined();
    // Days of 19 px, which are plenty for letters half as large.
    expect(fit(700, 2).sideways).toEqual({ day: 40, room: 12 });
    expect(fit(760, 2).sideways).toBeUndefined();
  });
});

describe('where the days are scrolled', () => {
  const DAY = 20;
  const across = { day: DAY, room: 6 };
  let clientWidth: number;
  let calm: boolean;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 16, 10) });
    clientWidth = 306;
    calm = true;
    vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const planner = () => {
    const whole = document.createElement('div');
    whole.innerHTML = '<div class="year-strip"></div><div class="year-across"></div>';
    const days = whole.querySelector<HTMLElement>('.year-across')!;
    Object.defineProperty(days, 'clientWidth', { get: () => clientWidth });
    return { whole, days, dates: whole.querySelector<HTMLElement>('.year-strip')! };
  };
  const at = (rightToLeft = false) =>
    new Sideways({ rightToLeft: () => rightToLeft }, () => {}, true);
  const scroll = (sideways: Sideways, days: HTMLElement, left: number) => {
    days.scrollLeft = left;
    sideways.scrolled();
  };

  it('opens with today in the middle, and at an end where that is near', () => {
    const { whole, days, dates } = planner();
    const sideways = at();
    sideways.place(whole, across);
    // The 16th in the middle of 300 px, and the dates over it with it.
    expect([days.scrollLeft, dates.scrollLeft]).toEqual([160, 160]);
    sideways.bring(new Date(2026, 11, 1));
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(0);
    sideways.bring(new Date(2026, 11, 31));
    sideways.place(whole, across);
    expect([days.scrollLeft, dates.scrollLeft]).toEqual([320, 320]);
  });

  it('counts the other way in a card read from right to left', () => {
    const { whole, days, dates } = planner();
    const sideways = at(true);
    sideways.place(whole, across);
    expect([days.scrollLeft, dates.scrollLeft]).toEqual([-160, -160]);
    scroll(sideways, days, -40);
    expect([dates.scrollLeft, sideways.sight]).toEqual([-40, [4, 15]]);
  });

  it('brings a day a key goes to into view, clear of the fades, and no further', () => {
    const { whole, days } = planner();
    const sideways = at();
    const reach = (date: number) => {
      sideways.bring(new Date(2026, 11, date), true);
      sideways.place(whole, across);
      return days.scrollLeft;
    };
    sideways.place(whole, across);
    expect(sideways.sight).toEqual([10, 21]);
    expect([reach(12), reach(21), reach(22), reach(10), reach(9)]).toEqual([
      160, 160, 172, 164, 144,
    ]);
  });

  it('keeps the first day in view where somebody scrolled, in another width too', () => {
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    scroll(sideways, days, 100);
    // Drawn anew for anything else, it is left alone.
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(100);
    clientWidth = 406;
    sideways.place(whole, { day: 40, room: 6 });
    expect(days.scrollLeft).toBe(200);
  });

  it('keeps the day it was brought to in view in another width, or the one with focus', () => {
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    clientWidth = 206;
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(210);
    clientWidth = 306;
    sideways.place(whole, across, new Date(2026, 11, 2));
    expect(days.scrollLeft).toBe(4);
  });

  it('goes on with today, unless somebody went elsewhere', () => {
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    vi.setSystemTime(new Date(2026, 11, 18, 0, 1));
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(200);
    scroll(sideways, days, 60);
    vi.setSystemTime(new Date(2026, 11, 19, 0, 1));
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(60);
  });

  it('glides to a day somebody asks for, and is nowhere until it is there', () => {
    calm = false;
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    scroll(sideways, days, 0);
    const glides = vi.fn();
    days.scrollTo = glides as unknown as typeof days.scrollTo;
    sideways.bring(new Date(2026, 11, 16));
    sideways.place(whole, across);
    expect(glides).toHaveBeenCalledWith({ left: 160, behavior: 'smooth' });
    scroll(sideways, days, 80);
    expect(sideways.sight).toBeUndefined();
    scroll(sideways, days, 160);
    expect(sideways.sight).toEqual([10, 21]);
    // One that is stopped on its way rests where it was stopped.
    sideways.bring(new Date(2026, 11, 1));
    sideways.place(whole, across);
    scroll(sideways, days, 90);
    vi.advanceTimersByTime(200);
    // The 17th ends 18 px before the fade, which lies on the last 32 before the room at the end.
    expect(sideways.sight).toEqual([7, 17]);
  });

  it('waits for a day it glides to on a page too busy to say that it still scrolls', () => {
    calm = false;
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    scroll(sideways, days, 0);
    days.scrollTo = vi.fn() as unknown as typeof days.scrollTo;
    sideways.bring(new Date(2026, 11, 16));
    sideways.place(whole, across);
    scroll(sideways, days, 40);
    // The browser goes on meanwhile, and the page hears nothing of it for as long as it is busy.
    for (const left of [90, 130]) {
      days.scrollLeft = left;
      vi.advanceTimersByTime(200);
      expect(sideways.sight).toBeUndefined();
    }
    scroll(sideways, days, 160);
    expect(sideways.sight).toEqual([10, 21]);
    // And the day it was brought to stays in view in another width.
    clientWidth = 206;
    sideways.place(whole, across);
    expect(days.scrollLeft).toBe(210);
  });

  it.each([
    ['its 160 ms', 100],
    ['the first frame after them', 165],
    ['the second', 180],
  ])('leaves nothing waiting once it is let go of or scrolled anew, in %s', (_when, ms) => {
    calm = false;
    const { whole, days } = planner();
    const sideways = at();
    sideways.place(whole, across);
    scroll(sideways, days, 0);
    days.scrollTo = vi.fn() as unknown as typeof days.scrollTo;
    sideways.bring(new Date(2026, 11, 16));
    sideways.place(whole, across);
    scroll(sideways, days, 40);
    vi.advanceTimersByTime(ms);
    expect([vi.getTimerCount(), sideways.sight]).toEqual([1, undefined]);
    scroll(sideways, days, 80);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(ms);
    expect([vi.getTimerCount(), sideways.sight]).toEqual([1, undefined]);
    sideways.leave();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends its fade where the card’s room begins, before what is drawn around the 31st', () => {
    const { whole } = planner();
    const sideways = at();
    sideways.place(whole, across);
    const host = document.createElement('div');
    render(html`<div ${sideways.fades()}></div>`, host);
    const region = host.querySelector('div')!;
    for (const [name, value] of [
      ['clientWidth', clientWidth],
      ['scrollWidth', 31 * DAY + across.room],
    ] as const) {
      Object.defineProperty(region, name, { value });
    }
    measureEdges(region);
    expect(region.style.getPropertyValue('mask-image')).toMatch(/#0000 calc\(100% - 6px\)\)$/);
  });

  it('has every day in sight where all of them are in view', () => {
    const sideways = at();
    sideways.place(planner().whole, undefined);
    expect(sideways.sight).toEqual([1, 31]);
  });
});
