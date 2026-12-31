import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TIMING } from '../src/config/constants';
import { DayMotionHolds, dayHeld } from '../src/rendering/day-motion-holds';
import { dayBandParts, monthDayParts, weekdayBand } from '../src/rendering/month-day-effects';
import { type DayMotionSurface, MonthDayMotion } from '../src/rendering/month-day-motion';
import { captureDayShot, prepareDayShot } from '../src/rendering/month-day-shot';
import { MotionOwner } from '../src/rendering/motion-ticket';
import * as Zone from '../src/utils/zone';

vi.mock('../src/rendering/month-day-shot', () => ({
  captureDayShot: vi.fn(),
  prepareDayShot: vi.fn(),
}));

/** Every flight made, and what was asked of it in order: `TileFlight` is tested by itself. */
const flights: Array<{ host: { idle?: () => void }; calls: unknown[][] }> = [];
let flying: Promise<unknown> | null = null;
let aborts = true;
let elsewhere = false;
vi.mock('../src/rendering/tile-flight', () => ({
  selectedElsewhere: () => elsewhere,
  TileFlight: class {
    calls: unknown[][] = [];
    heldDay: string | null = null;
    constructor(public host: { idle?: () => void }) {
      flights.push(this);
    }
    get finished() {
      return flying;
    }
    fly(...args: unknown[]) {
      this.calls.push(['fly', ...args]);
      return true;
    }
    land(...args: unknown[]) {
      this.calls.push(['land', ...args]);
    }
    complete(run: number) {
      this.calls.push(['complete', run]);
    }
    capture() {
      this.calls.push(['capture']);
    }
    drop() {
      this.calls.push(['drop']);
    }
    abort(card: HTMLElement) {
      this.calls.push(['abort', card]);
      if (aborts) this.heldDay = '2027-02-16';
      return aborts;
    }
    dropDetached() {
      this.calls.push(['dropDetached']);
      this.heldDay = null;
    }
  },
}));
const asked = () => flights[flights.length - 1].calls.map(([name]) => name);

const month = { route: 'month', key: '2027-02', layout: 'wide' } as const;
const day = { route: 'day', key: '2027-02-16', layout: 'day' } as const;

function fixture() {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [new CSSStyleSheet()];
  const card = document.createElement('ha-card');
  card.style.backgroundColor = 'rgb(255, 255, 255)';
  root.append(card);
  let box = new DOMRect(0, 0, 500, 300);
  vi.spyOn(card, 'getBoundingClientRect').mockImplementation(() => box);
  Object.defineProperties(card, {
    offsetWidth: { get: () => box.width },
    offsetHeight: { get: () => box.height },
  });
  const content = document.createElement('div');
  card.append(content);
  vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 30, 500, 270));
  const requestUpdate = vi.fn();
  const owner = new MotionOwner(requestUpdate);
  const holds = new DayMotionHolds(() => root, requestUpdate);
  const motion = new MonthDayMotion(
    {
      root: () => root,
      requestUpdate,
      clearArrivals: vi.fn(),
      daysIn: () => [],
      holdTile: vi.fn(),
      releaseTile: vi.fn(),
      lockPresses: vi.fn(),
      releasePresses: vi.fn(),
    },
    owner,
    holds,
  );
  const surface = (route: DayMotionSurface['route'], ready = true): DayMotionSurface => ({
    route,
    content,
    ready,
  });
  const request = (available: boolean) =>
    motion.request({ source: month, destination: day, day: day.key, visit: 1, available });
  return {
    owner,
    holds,
    motion,
    requestUpdate,
    surface,
    request,
    card,
    resize: () => (box = new DOMRect(0, 0, 480, 300)),
  };
}

beforeEach(() => {
  flights.length = 0;
  flying = null;
  aborts = true;
  elsewhere = false;
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
    setTimeout(() => run(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  vi.stubGlobal(
    'Animation',
    class {
      finished = new Promise(() => {});
      cancel() {}
    },
  );
  vi.stubGlobal('KeyframeEffect', class {});
  // A frame's time, which moves on as the browser's frames do: a draw is painted at a later one.
  vi.spyOn(document, 'timeline', 'get').mockReturnValue({
    get currentTime() {
      return 123 + performance.now();
    },
  } as DocumentTimeline);
  vi.mocked(captureDayShot).mockReturnValue({
    route: 'month',
    month: { copies: new Map(), weekMarks: [] },
  });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('the Month and Day presentation boundary', () => {
  it('moves the copy of the Day week from its painted position back to the Month slot', () => {
    const week = document.createElement('div');
    const grid = document.createElement('div');
    for (const [forward, shift] of [
      [true, -72],
      [false, 72],
    ] as const) {
      const [part] = monthDayParts(
        forward,
        { week, grid: [grid] },
        { weekTravel: -72, belowTravel: 300, gridHeight: 270 },
      );
      expect(part.element).toBe(week);
      expect(part.frames.map((frame) => frame.transform)).toEqual([
        'translateY(0px)',
        `translateY(${shift}px)`,
      ]);
    }
  });

  it('raises what the hours hold inside a clip, all but the all-day band, which only fades', () => {
    const grid = document.createElement('div');
    const head = grid.appendChild(document.createElement('div'));
    const band = grid.appendChild(document.createElement('div'));
    const days = grid.appendChild(document.createElement('div'));
    const parts = monthDayParts(
      true,
      { grid: [grid], dayBand: band },
      { weekTravel: 40, belowTravel: 300, gridHeight: 300 },
    );
    const of = (element: HTMLElement) => parts.filter((part) => part.element === element);
    // The group moves nowhere: a transform there would add the rise to the area's scroll range.
    // It fades as one, and clips what rises past its bottom for every frame of the effect.
    const [group] = of(grid);
    expect(of(grid)).toHaveLength(1);
    expect(group.frames.some((frame) => frame.transform)).toBe(false);
    expect(group.frames.map((frame) => frame.overflowY)).toEqual(['clip', 'clip', 'clip']);
    expect(group.frames.map((frame) => frame.opacity)).toEqual([0, 1, 1]);
    for (const child of [head, days]) {
      const [rise] = of(child);
      expect(rise.frames.map((frame) => frame.transform)).toEqual([
        'translateY(198px)',
        'translateY(0px)',
      ]);
      // On the group's clock.
      expect([rise.delay, rise.live]).toEqual([group.delay, group.live]);
    }
    // The band stands still and fades in, late.
    expect(of(band).some((part) => part.frames.some((frame) => frame.transform))).toBe(false);
    expect(of(band).map((part) => part.frames.map((frame) => frame.opacity))).toEqual([
      [0, 0, 1, 1],
    ]);
  });

  it('keeps a native admission until the destination commits, even when it is still loading', () => {
    const { owner, motion, surface, request, requestUpdate } = fixture();
    request(false);
    const ticket = owner.current;
    expect(ticket?.state).toBe('landing');
    expect(requestUpdate).toHaveBeenCalledOnce();
    motion.drawn(surface(month));
    expect(owner.current).toBe(ticket);
    motion.drawn(surface(day, false));
    expect(owner.current).toBeNull();
    expect(prepareDayShot).not.toHaveBeenCalled();
  });

  it('ends where the route goes back to the source after the destination drew', () => {
    for (const lands of [false, true]) {
      const { owner, motion, surface, request } = fixture();
      vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play: () => [] });
      motion.drawn(surface(month));
      vi.advanceTimersByTime(17);
      request(true);
      const ticket = owner.current!;
      expect(ticket.state).toBe('preparing');
      motion.drawn(surface(day));
      if (lands) owner.land(ticket, 'user');
      expect(owner.current).toBe(ticket);
      // An edit closes the day without asking for another route.
      motion.drawn(surface(month));
      expect(owner.current).toBeNull();
      document.body.replaceChildren();
    }
  });

  describe('the stationary weekday band', () => {
    const band = (dx = 0, height = 20) => {
      const row = document.createElement('div');
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(dx, 30, 350, height));
      for (const [at, text] of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].entries()) {
        const cell = document.createElement('div');
        cell.className = 'month-weekday';
        cell.textContent = text;
        vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(
          new DOMRect(dx + 50 * at, 30, 50, 16),
        );
        row.append(cell);
      }
      return row;
    };

    it('keeps the original band until handoff when its ink matches within half a pixel', () => {
      const original = band();
      const from = { box: weekdayBand(original), copy: original.cloneNode(true) as HTMLElement };
      expect(dayBandParts(from, band(0.5))).toEqual([]);
    });

    it.each(['centers', 'text', 'height'])('blends mismatched %s in place', (reason) => {
      const original = band();
      const from = { box: weekdayBand(original), copy: original.cloneNode(true) as HTMLElement };
      const next = band(reason === 'centers' ? 0.6 : 0, reason === 'height' ? 21 : 20);
      if (reason === 'text') next.children[1].textContent = 'T';
      const parts = dayBandParts(from, next);
      expect(parts.map((part) => part.element)).toEqual([from.copy, next]);
      expect(parts[0].frames).toContainEqual({ opacity: 0, offset: 0.5 });
      expect(parts[1].live).toBe(true);
      expect(parts[1].frames).toContainEqual({ opacity: 0, offset: 0.2, clipPath: 'inset(0)' });
      expect(parts.flatMap((part) => part.frames).every((frame) => !frame.transform)).toBe(true);
    });

    it('leaves no band when the Day is too low to draw the week', () => {
      const original = band();
      const from = { box: weekdayBand(original), copy: original.cloneNode(true) as HTMLElement };
      const parts = dayBandParts(from, undefined);
      expect(parts.map((part) => part.element)).toEqual([from.copy]);
      expect(parts[0].frames).toContainEqual({ opacity: 0, offset: 0.35 });
    });
  });

  it('waits out a pending fit, installs at the settled draw, and starts at the next frame', () => {
    const { owner, holds, motion, surface, request } = fixture();
    const animation = { startTime: null as number | null, finished: new Promise(() => {}) };
    const attach = vi.fn();
    const play = vi.fn(() => [{ animation: animation as unknown as Animation }]);
    vi.mocked(prepareDayShot).mockReturnValue({ unveil: ['month'], attach, play });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const ticket = owner.current!;
    expect(ticket.state).toBe('preparing');
    motion.drawn(surface(day), true);
    vi.advanceTimersByTime(20);
    expect(prepareDayShot).not.toHaveBeenCalled();
    const settled = surface(day);
    motion.drawn(settled);
    // Installed in the draw's own task, at their first frame, with the holds let go of in it.
    expect(prepareDayShot).toHaveBeenCalledOnce();
    expect(vi.mocked(prepareDayShot).mock.calls[0][2]).toBe(settled);
    expect(play).toHaveBeenCalledOnce();
    const [installedAt] = play.mock.calls[0] as unknown as [number];
    expect(installedAt).toBeGreaterThan(1e12);
    expect(attach).toHaveBeenCalledOnce();
    expect(holds.holder('month')).toBeUndefined();
    expect(ticket.state).toBe('playing');
    // A later draw of the same Day adds nothing.
    motion.drawn(surface(day));
    expect(prepareDayShot).toHaveBeenCalledOnce();
    // The clock starts at the frame that paints them.
    vi.advanceTimersByTime(16);
    expect(animation.startTime).toBe(document.timeline.currentTime);
  });

  it('lands a playing cohort where the same day is drawn in another zone', () => {
    const { owner, motion, surface, request, card } = fixture();
    vi.mocked(prepareDayShot).mockReturnValue({
      unveil: [],
      attach: vi.fn(),
      play: vi.fn(() => []),
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const ticket = owner.current!;
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    expect(ticket.state).toBe('playing');
    motion.drawn(surface({ ...day, layout: 'day;Pacific/Honolulu' }));
    expect(ticket.landReason).toBe('layout');
    expect(owner.current).toBeNull();
    expect(card.querySelector('.gap-copies')).toBeNull();
  });

  it.each(['first destination draw', 'frame the clock starts at'])(
    'lands natively where the zone changes between capture and the %s',
    (when) => {
      const { owner, motion, surface, request } = fixture();
      const play = vi.fn(() => []);
      vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play });
      motion.drawn(surface(month));
      vi.advanceTimersByTime(17);
      request(true);
      const ticket = owner.current!;
      const zone = { name: 'Pacific/Honolulu' } as Parameters<typeof Zone.use>[0];
      const first = when === 'first destination draw';
      try {
        if (first) Zone.use(zone);
        // The layout carries no zone here, so only the ticket's own record can tell.
        motion.drawn(surface(day));
        if (!first) Zone.use(zone);
        vi.advanceTimersByTime(17);
      } finally {
        Zone.use(undefined);
      }
      // Installed or not, nothing plays on: before the clock starts it waits for the native draw.
      expect(play).toHaveBeenCalledTimes(first ? 0 : 1);
      expect(ticket.state).toBe(first ? 'done' : 'landing');
      expect(ticket.landReason).toBe(first ? 'layout' : 'invalid');
    },
  );

  describe('a finger on the rising hours', () => {
    const touch = (target: Element, type: string, x: number, y: number) => {
      const event = new Event(type, { bubbles: true, composed: true });
      Object.defineProperty(event, 'touches', { value: [{ clientX: x, clientY: y }] });
      target.dispatchEvent(event);
    };
    const playing = (clips: boolean) => {
      vi.stubGlobal('CSS', {
        supports: (property: string, value: string) =>
          !(property === 'overflow' && value === 'clip') || clips,
      });
      const { owner, motion, surface, request, card } = fixture();
      vi.mocked(prepareDayShot).mockReturnValue({
        unveil: [],
        attach: vi.fn(),
        play: vi.fn(() => []),
      });
      const area = card.firstElementChild!;
      area.className = 'content-container';
      motion.drawn(surface(month));
      vi.advanceTimersByTime(17);
      request(true);
      const ticket = owner.current!;
      motion.drawn(surface(day));
      vi.advanceTimersByTime(17);
      expect(ticket.state).toBe('playing');
      return { ticket, area };
    };

    it('lands the shot at its first vertical move where the area cannot clip the rise', () => {
      const { ticket, area } = playing(false);
      touch(area, 'touchstart', 100, 200);
      // Sideways is no scroll of the hours, so the motion plays on.
      touch(area, 'touchmove', 130, 205);
      expect(ticket.state).toBe('playing');
      touch(area, 'touchmove', 102, 190);
      expect(ticket.landReason).toBe('user');
    });

    it('leaves a finger alone where the clip keeps the scroll range exact', () => {
      const { ticket, area } = playing(true);
      touch(area, 'touchstart', 100, 200);
      touch(area, 'touchmove', 100, 150);
      expect(ticket.state).toBe('playing');
    });
  });

  it('retires the held picture at a resized native draw without playing a late cohort', () => {
    const { owner, holds, motion, surface, request, card, resize } = fixture();
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const ticket = owner.current;
    expect(holds.holder('month')).toBe(ticket?.id);
    expect(card.querySelector('.gap-copies')).not.toBeNull();
    vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play: () => [] });
    motion.drawn(surface(day), true);
    resize();
    motion.drawn(surface(day));
    expect(ticket?.landReason).toBe('layout');
    expect(owner.current).toBeNull();
    expect(holds.holder('month')).toBeUndefined();
    expect(card.querySelector('.gap-copies')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(prepareDayShot).not.toHaveBeenCalled();
  });
});

/** The selected day's tile flies by itself over the copies (`TileFlight`), on the cohort's clock. */
describe("the selected day's tile", () => {
  /** A motion out of the month, drawn and playing, its cohort's own effects already over. */
  const playing = () => {
    const fixture_ = fixture();
    const { motion, surface, request } = fixture_;
    vi.mocked(captureDayShot).mockImplementation(() => {
      flights[flights.length - 1].calls.push(['copied']);
      return { route: 'month', month: { copies: new Map(), weekMarks: [] } };
    });
    vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play: () => [] });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    return fixture_;
  };

  it("sets out before anything is copied, from the month into the copies' root", () => {
    const { card } = playing();
    expect(asked().slice(0, 2)).toEqual(['fly', 'copied']);
    const [, run, key, from, on, clipTo, holder] = flights[0].calls[0];
    expect([run, key, from, on, clipTo]).toEqual([
      1,
      day.key,
      card.firstElementChild,
      card,
      [from],
    ]);
    expect((holder as Node).getRootNode()).toBe(card.querySelector('.gap-copies')!.shadowRoot);
  });

  it("lands on the cohort's clock and curve, and the motion waits for it", async () => {
    let settle!: () => void;
    flying = new Promise<void>((resolve) => (settle = resolve));
    const { owner } = playing();
    const land = flights[0].calls.find(([name]) => name === 'land')!;
    expect(land.slice(1, 2)).toEqual([1]);
    // The frame after the draw, which ran a millisecond before this was read.
    expect(land.slice(3)).toEqual([
      TIMING.MONTH_DAY_TRAVEL,
      expect.any(String),
      (document.timeline.currentTime as number) - 1,
    ]);
    const ticket = owner.current!;
    await vi.advanceTimersByTimeAsync(0);
    // The cohort is over; the tile is not.
    expect([owner.current, ticket.state]).toEqual([ticket, 'playing']);
    settle();
    await vi.advanceTimersByTimeAsync(0);
    expect(owner.current).toBeNull();
    // Handed over in the task that completes it, then taken away with the rest.
    expect(asked().slice(-3)).toEqual(['complete', 'capture', 'drop']);
  });

  it('is kept where it is painted as the motion is cut short, before it goes', () => {
    flying = new Promise<void>(() => {});
    const { request } = playing();
    request(true);
    expect(asked().slice(-2)).toEqual(['capture', 'drop']);
    expect(asked()).not.toContain('abort');
  });

  it.each(['deadline', 'invalid'] as const)(
    'shrinks where it is painted on a landing on %s, in a holder the owner drops with what comes next',
    (reason) => {
      flying = new Promise<void>(() => {});
      const { owner, card, request } = playing();
      owner.land(owner.current!, reason);
      expect(flights[0].calls.find(([name]) => name === 'abort')).toEqual(['abort', card]);
      expect(asked()).not.toContain('dropDetached');
      request(true);
      expect(asked()).toContain('dropDetached');
    },
  );

  it('leaves no holder on a landing of its own, or where nothing was painted to freeze', () => {
    flying = new Promise<void>(() => {});
    const { owner } = playing();
    owner.land(owner.current!, 'layout');
    expect(asked()).not.toContain('abort');
    expect(asked()[asked().length - 1]).toBe('drop');
    aborts = false;
    const other = playing();
    other.owner.land(other.owner.current!, 'deadline');
    other.owner.dropDetached();
    expect(asked()).not.toContain('dropDetached');
  });

  it.each([
    ['a draw that selects another day', () => (elsewhere = true)],
    ['another size of card', (f: ReturnType<typeof fixture>) => f.resize()],
  ])('ends a holder with %s, and not with a draw that keeps both', (_name, change) => {
    flying = new Promise<void>(() => {});
    const playingNow = playing();
    const { owner, motion, surface } = playingNow;
    owner.land(owner.current!, 'deadline');
    vi.advanceTimersByTime(TIMING.LAND_GUARD);
    motion.drawn(surface(day));
    expect(asked()).not.toContain('dropDetached');
    change(playingNow);
    motion.drawn(surface(day));
    expect(asked()).toContain('dropDetached');
  });

  it('forgets a holder that shrank away by itself, so a later drop does not reach the next', () => {
    flying = new Promise<void>(() => {});
    const { owner } = playing();
    owner.land(owner.current!, 'deadline');
    flights[0].host.idle!();
    const calls = asked().filter((name) => name === 'dropDetached').length;
    owner.dropDetached();
    expect(asked().filter((name) => name === 'dropDetached')).toHaveLength(calls);
  });
});

/** A title whose words the two ends differ in blends where it stands (§8.4); one the same stays. */
describe('the title', () => {
  const titled = (words: string, to: DayMotionSurface['route'] = day) => {
    const fixture_ = fixture();
    const live = document.createElement('bdi');
    live.className = 'toolbar-month-text';
    live.textContent = words;
    vi.spyOn(live, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 4, 120, 20));
    fixture_.card.prepend(live);
    const play = vi.fn(() => []);
    vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play });
    fixture_.motion.drawn(fixture_.surface(month));
    vi.advanceTimersByTime(17);
    fixture_.motion.request({
      source: month,
      destination: to,
      day: to.key,
      visit: 1,
      available: true,
    });
    const copies = () => fixture_.card.querySelector('.gap-copies')!.shadowRoot!;
    return { ...fixture_, live, copies, to };
  };
  const spill = { route: 'day', key: '2027-03-01', layout: 'day' } as const;

  it('blends a spillover month where it stands, the live words held hidden till then', () => {
    const { live, copies, motion, surface, owner } = titled('February 2027', spill);
    const copy = [...copies().querySelectorAll('bdi')].find((each) => each !== live);
    expect(copy?.textContent).toBe('February 2027');
    expect(live.dataset.gapHeld).toBe(String(owner.current!.id));
    live.textContent = 'March 2027';
    motion.drawn(surface(spill));
    vi.advanceTimersByTime(17);
    expect(owner.current?.state).toBe('playing');
    expect(live.dataset.gapHeld).toBeUndefined();
    expect(copy?.isConnected).toBe(true);
  });

  it("holds a title the draw replaces, since the hold is the render's", () => {
    const { holds, owner } = titled('February 2027', spill);
    expect(holds.draw(() => dayHeld('title'))).toBe(owner.current!.id);
  });

  it('chooses by the words both ends show, not by their months', () => {
    // Both routes are February's, but a Month scrolled to January names January.
    const { live, copies, motion, surface } = titled('January 2027');
    const copy = [...copies().querySelectorAll('bdi')].find((each) => each !== live);
    live.textContent = 'February 2027';
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    expect(copy?.isConnected).toBe(true);
  });

  it('lets the copy go where both ends draw the same words', () => {
    const { live, copies, motion, surface } = titled('February 2027');
    const copy = [...copies().querySelectorAll('bdi')].find((each) => each !== live);
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    expect(copy?.isConnected).toBe(false);
    expect(live.dataset.gapHeld).toBeUndefined();
  });

  it('fails closed: a blend that throws leaves the live words and the cohort playing', () => {
    const { live, copies, motion, surface, owner } = titled('February 2027', spill);
    const copy = [...copies().querySelectorAll('bdi')].find((each) => each !== live);
    const cancel = vi.fn();
    const body = { animation: { finished: new Promise(() => {}), cancel } as unknown as Animation };
    vi.mocked(prepareDayShot).mockReturnValue({
      unveil: [],
      attach: vi.fn(),
      play: vi.fn(() => [body]),
    });
    vi.stubGlobal(
      'KeyframeEffect',
      class {
        constructor() {
          throw new Error('no blend');
        }
      },
    );
    live.textContent = 'March 2027';
    motion.drawn(surface(spill));
    vi.advanceTimersByTime(17);
    expect(owner.current?.state).toBe('playing');
    expect(cancel).not.toHaveBeenCalled();
    expect(live.dataset.gapHeld).toBeUndefined();
    expect(copy?.isConnected).toBe(false);
  });

  it('shows the live words again where the motion ends before it plays', () => {
    const { live, owner } = titled('February 2027', spill);
    owner.cancel(owner.current!, 'superseded');
    expect(live.dataset.gapHeld).toBeUndefined();
  });

  describe('turning the opened day', () => {
    const next = { route: 'day', key: '2027-03-01', layout: 'day' } as const;
    const turning = (words: string, to: string = next.key) => {
      const fixture_ = fixture();
      const live = document.createElement('bdi');
      live.className = 'toolbar-month-text';
      live.textContent = words;
      vi.spyOn(live, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 4, 120, 20));
      fixture_.card.prepend(live);
      fixture_.motion.turnTitle(to);
      const layer = () => fixture_.card.querySelector<HTMLElement>('.gap-copies');
      return { ...fixture_, live, layer };
    };

    it('blends the months where the Day turned to writes another', () => {
      const { live, layer, motion, surface } = turning('February 2027');
      expect(layer()).toBeNull();
      expect(live.dataset.gapHeld).toBeUndefined();
      live.textContent = 'March 2027';
      motion.drawn(surface(next));
      const copy = layer()?.shadowRoot?.querySelector('bdi');
      expect(copy?.textContent).toBe('February 2027');
    });

    it('blends at the draw that writes the new heading, while the old day still loads', () => {
      const { live, layer, motion, surface } = turning('February 2027');
      live.textContent = 'March 2027';
      motion.drawn({ ...surface(day), heading: next.key });
      const blend = layer();
      expect(blend?.shadowRoot?.querySelector('bdi')?.textContent).toBe('February 2027');
      const [fade] = live.getAnimations?.() ?? [];
      // The day's events arrive within the deadline: the blend plays on, and nothing starts again.
      motion.drawn({ ...surface(next), heading: next.key });
      expect(layer()).toBe(blend);
      expect(blend?.isConnected).toBe(true);
      if (fade) expect(live.getAnimations()[0]).toBe(fade);
      motion.drawn({ ...surface(month) });
      expect(blend?.isConnected).toBe(false);
    });

    it('waits while the day turned from draws again, and lets the copy go past the deadline', () => {
      const { live, layer, motion, surface } = turning('February 2027');
      motion.drawn(surface(day));
      expect(layer()).toBeNull();
      vi.advanceTimersByTime(TIMING.MOTION_ENDPOINT);
      live.textContent = 'March 2027';
      motion.drawn(surface(next));
      expect(layer()).toBeNull();
    });

    it('blends nothing for other words that no Day turned to wrote', () => {
      const { live, layer, motion, surface } = turning('February 2027', '2027-02-17');
      live.textContent = 'March 2027';
      motion.drawn(undefined);
      expect(layer()).toBeNull();
      motion.drawn(surface({ route: 'day', key: '2027-02-17', layout: 'day' }));
      expect(layer()).toBeNull();
    });

    it('lets a same-month turn go, so a quick mode change after it blends nothing', () => {
      const { live, layer, motion, surface } = turning('February 2027', '2027-02-17');
      motion.drawn(surface({ route: 'day', key: '2027-02-17', layout: 'day' }));
      live.textContent = 'Week 7';
      motion.drawn(surface(month));
      expect(layer()).toBeNull();
    });

    it('ends a playing blend where the route leaves its Day or the layout changes', () => {
      for (const after of [month, { ...next, layout: 'lanes' }]) {
        const { live, layer, motion, surface } = turning('February 2027');
        live.textContent = 'March 2027';
        motion.drawn(surface(next));
        const blend = layer();
        expect(blend?.isConnected).toBe(true);
        motion.drawn(surface(next), true);
        expect(blend?.isConnected).toBe(true);
        motion.drawn(surface(after));
        expect(blend?.isConnected).toBe(false);
        document.body.replaceChildren();
      }
    });

    it('ends a playing blend where the card changes size', () => {
      const { live, layer, motion, surface, resize } = turning('February 2027');
      live.textContent = 'March 2027';
      motion.drawn(surface(next));
      const blend = layer();
      resize();
      motion.drawn(surface(next));
      expect(blend?.isConnected).toBe(false);
    });

    it('ends the last blend where the next turn begins', () => {
      const { live, layer, motion, surface } = turning('February 2027');
      live.textContent = 'March 2027';
      motion.drawn(surface(next));
      const first = layer();
      motion.turnTitle('2027-03-02');
      expect(first?.isConnected).toBe(false);
    });
  });
});
