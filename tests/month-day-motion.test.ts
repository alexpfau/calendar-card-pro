import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TIMING } from '../src/config/constants';
import { DayMotionHolds, dayHeld } from '../src/rendering/day-motion-holds';
import {
  type DayEffectPart,
  dayBandParts,
  monthDayParts,
  playDayParts,
  weekdayBand,
} from '../src/rendering/month-day-effects';
import { type DayMotionSurface, MonthDayMotion } from '../src/rendering/month-day-motion';
import { captureDayShot, monthAnchors, prepareDayShot } from '../src/rendering/month-day-shot';
import { MotionOwner } from '../src/rendering/motion-ticket';
import * as Zone from '../src/utils/zone';

vi.mock('../src/rendering/month-day-shot', () => ({
  captureDayShot: vi.fn(),
  monthAnchors: vi.fn(() => []),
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
    freeze(run: number) {
      this.calls.push(['freeze', run]);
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
/** A prepared shot as the mocked `prepareDayShot` returns it, with nothing to reverse by. */
type Prepared = NonNullable<ReturnType<typeof prepareDayShot>>;
const prep = (shot: Pick<Prepared, 'unveil' | 'attach' | 'play'>): Prepared => ({
  parts: [],
  crossfades: new Map(),
  slide: 0,
  ...shot,
});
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

  it('only fades the hours in where the browser cannot clip their rise', () => {
    vi.stubGlobal('CSS', { supports: (property: string) => property !== 'overflow' });
    const grid = document.createElement('div');
    const head = grid.appendChild(document.createElement('div'));
    const parts = monthDayParts(
      true,
      { grid: [grid] },
      { weekTravel: 40, belowTravel: 300, gridHeight: 300 },
    );
    // Nothing translated could be kept out of the area's scroll range, so nothing is.
    expect(parts.filter((part) => part.element === head)).toEqual([]);
    const [group] = parts.filter((part) => part.element === grid);
    expect(group.frames.map((frame) => frame.opacity)).toEqual([0, 1, 1]);
    expect(group.frames.some((frame) => frame.transform)).toBe(false);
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
      vi.mocked(prepareDayShot).mockReturnValue(
        prep({ unveil: [], attach: vi.fn(), play: () => [] }),
      );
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
    vi.mocked(prepareDayShot).mockReturnValue(prep({ unveil: ['month'], attach, play }));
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
    vi.mocked(prepareDayShot).mockReturnValue(
      prep({
        unveil: [],
        attach: vi.fn(),
        play: vi.fn(() => []),
      }),
    );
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
      vi.mocked(prepareDayShot).mockReturnValue(prep({ unveil: [], attach: vi.fn(), play }));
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

  it('retires the held picture at a resized native draw without playing a late cohort', () => {
    const { owner, holds, motion, surface, request, card, resize } = fixture();
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const ticket = owner.current;
    expect(holds.holder('month')).toBe(ticket?.id);
    expect(card.querySelector('.gap-copies')).not.toBeNull();
    vi.mocked(prepareDayShot).mockReturnValue(
      prep({ unveil: [], attach: vi.fn(), play: () => [] }),
    );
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
    vi.mocked(prepareDayShot).mockReturnValue(
      prep({ unveil: [], attach: vi.fn(), play: () => [] }),
    );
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
    vi.mocked(prepareDayShot).mockReturnValue(prep({ unveil: [], attach: vi.fn(), play }));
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
    vi.mocked(prepareDayShot).mockReturnValue(
      prep({
        unveil: [],
        attach: vi.fn(),
        play: vi.fn(() => [body]),
      }),
    );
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

/** Back while forward plays, or forward while Back plays, goes on from where it is painted (§7.3). */
describe('a reversal mid-flight', () => {
  /** Every effect made, with its target and frames, in the order made. */
  const made: Array<{ target: Element; frames: Keyframe[]; options?: KeyframeEffectOptions }> = [];
  const MONTH_WEEK = new DOMRect(0, 120, 500, 40);
  const DAY_WEEK = new DOMRect(0, 30, 500, 40);

  beforeEach(() => {
    made.length = 0;
    vi.stubGlobal('CSS', { supports: () => true });
    vi.stubGlobal(
      'KeyframeEffect',
      class {
        constructor(
          public target: Element,
          public frames: Keyframe[],
          public options?: KeyframeEffectOptions,
        ) {
          made.push(this);
        }
      },
    );
    vi.stubGlobal(
      'Animation',
      class {
        finished = new Promise(() => {});
        startTime: number | null = null;
        cancel() {}
      },
    );
    vi.mocked(monthAnchors).mockReturnValue([MONTH_WEEK]);
  });

  /** An element on the card at a box, painting at the pose written on it. */
  const at = (card: HTMLElement, className: string, box = new DOMRect(0, 40, 500, 200)) => {
    const element = document.createElement('div');
    element.className = className;
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(box);
    card.append(element);
    return element;
  };
  const framesOf = (element: Element) =>
    made.filter((effect) => effect.target === element).map((effect) => effect.frames);
  /** The ink layers of the facts' copies, which carry the opacity they were painted at. */
  const copiesIn = (card: HTMLElement): HTMLElement[] => {
    const root = card.querySelector('.gap-copies')?.shadowRoot;
    const inks = [...(root?.children ?? [])] as HTMLElement[];
    return [...(root?.querySelectorAll('.day-facts') ?? [])].map((copy) =>
      inks.find((ink) => ink.contains(copy))!,
    );
  };

  /** A shot out of the month into Day, playing: the Month week's copy travels, the facts fade in. */
  const forward = (weeks: { monthWeek?: DOMRect; dayWeek?: DOMRect } = {}) => {
    const fixture_ = fixture();
    const { card, motion, surface, request } = fixture_;
    const week = at(card, 'month-week-copy');
    const facts = at(card, 'day-facts', new DOMRect(10, 5, 100, 20));
    const parts: DayEffectPart[] = [
      {
        element: week,
        frames: [{ transform: 'translateY(0px)' }, { transform: 'translateY(-90px)' }],
      },
      {
        element: facts,
        frames: [
          { opacity: 0 },
          { opacity: 0, offset: 0.55 },
          { opacity: 1, offset: 0.85 },
          { opacity: 1 },
        ],
        live: true,
      },
    ];
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({
        unveil: ['facts'],
        attach: vi.fn(),
        play: (start, timeline) => playDayParts(parts, start, timeline),
      }),
      parts,
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
      ...weeks,
      slide: 271,
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    return { ...fixture_, week, facts };
  };
  const back = (motion: MonthDayMotion) =>
    motion.request({ source: day, destination: month, day: day.key, visit: 1, available: true });

  it('freezes Back mid-flight where it is painted, and plays it back from there once Month draws', () => {
    const { owner, holds, motion, surface, card, week, facts } = forward();
    const shot = owner.current!;
    expect(shot.state).toBe('playing');
    // Where the cohort has them now, part way.
    week.style.transform = 'translateY(-36px)';
    facts.style.opacity = '0.4';
    made.length = 0;
    back(motion);
    const reversal = owner.current!;
    expect(reversal).not.toBe(shot);
    expect(shot.state).toBe('done');
    expect(reversal.state).toBe('frozen');
    expect(reversal.landReason).toBeUndefined();
    // The flight is held where it is, for the same run, and nothing lands.
    expect(asked().slice(-1)).toEqual(['freeze']);
    expect(flights[0].calls.slice(-1)[0]).toEqual(['freeze', 1]);
    // The live facts, which the Month takes away, are copied as painted; the live ones are held.
    const [copy] = copiesIn(card);
    expect(copy).toBeDefined();
    expect(copy.style.opacity).toBe('0.4');
    expect(holds.holder('facts')).toBe(reversal.id);
    expect(holds.holder('month')).toBe(reversal.id);
    expect(week.style.transform).toBe('translateY(-36px)');

    motion.drawn(surface(month));
    expect(reversal.state).toBe('playing');
    expect(framesOf(week)).toEqual([
      [{ transform: 'translateY(-36px)' }, { transform: 'translateY(0px)' }],
    ]);
    // Back's fade, from the opacity the copy was frozen at.
    expect(framesOf(copy)).toEqual([
      [{ opacity: 0.4 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
    ]);
    vi.advanceTimersByTime(16);
    const landed = flights[0].calls.slice(-1)[0]!;
    expect(landed[0]).toBe('land');
    expect(landed[2]).toBe(card.firstElementChild);
  });

  /** The header's end group, holding a control per name, each drawn at its box. */
  const controls = (group: HTMLElement, drawn: ReadonlyArray<readonly [string, string, DOMRect]>) =>
    drawn.map(([name, words, box]) => {
      const control = document.createElement('div');
      control.className = name;
      control.textContent = words;
      vi.spyOn(control, 'getBoundingClientRect').mockReturnValue(box);
      group.append(control);
      return control;
    });
  /** The ink a copy of a control stands in, by the control's name. */
  const copyOf = (card: HTMLElement, name: string) => {
    const root = card.querySelector('.gap-copies')!.shadowRoot!;
    const copy = root.querySelector(`.${name}`)!;
    return ([...root.children] as HTMLElement[]).find((ink) => ink.contains(copy))!;
  };
  const effectOn = (element: Element) => made.find((effect) => effect.target === element)!;

  it('moves the header controls with the cohort, and turns them around with it (§5.2)', () => {
    const { owner, motion, surface, request, card } = fixture();
    const row = document.createElement('div');
    row.className = 'card-toolbar toolbar-heading';
    const end = row.appendChild(document.createElement('div'));
    end.className = 'toolbar-heading-end';
    card.prepend(row);
    controls(end, [
      ['mode-menu-slot', 'Full Month', new DOMRect(380, 5, 60, 20)],
      ['date-navigation', '', new DOMRect(440, 5, 60, 20)],
    ]);
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({ unveil: [], attach: vi.fn(), play: () => [] }),
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    // The Day draws its way back where the modes were, and its arrows 10 px further along.
    end.replaceChildren();
    const [way, arrows] = controls(end, [
      ['day-way-back', 'February', new DOMRect(370, 5, 70, 20)],
      ['date-navigation', '', new DOMRect(450, 5, 60, 20)],
    ]);
    motion.drawn(surface(day));
    expect(owner.current!.state).toBe('playing');
    expect(framesOf(arrows)).toEqual([
      [{ transform: 'translate(-10px, 0px)' }, { transform: 'translate(0px, 0px)' }],
    ]);
    expect(effectOn(arrows).options).toMatchObject({ duration: TIMING.MONTH_DAY_TRAVEL });
    expect(framesOf(way)).toEqual([[{ opacity: 0 }, { opacity: 1 }]]);
    expect(effectOn(way).options).toMatchObject({ duration: 150, easing: 'linear' });
    const modes = copyOf(card, 'mode-menu-slot');
    expect(framesOf(modes)).toEqual([[{ opacity: 1 }, { opacity: 0 }]]);
    expect(effectOn(modes).options).toMatchObject({ duration: 100, easing: 'linear' });

    // Back part way: the arrows painted 4 px short of the Day's place, the way back at 0.6.
    vi.advanceTimersByTime(17);
    vi.mocked(arrows.getBoundingClientRect).mockReturnValue(new DOMRect(446, 5, 60, 20));
    way.style.opacity = '0.6';
    modes.style.opacity = '0.3';
    made.length = 0;
    back(motion);
    const reversal = owner.current!;
    expect(reversal.state).toBe('frozen');
    end.replaceChildren();
    const [again, home] = controls(end, [
      ['mode-menu-slot', 'Full Month', new DOMRect(380, 5, 60, 20)],
      ['date-navigation', '', new DOMRect(440, 5, 60, 20)],
    ]);
    motion.drawn(surface(month));
    expect(reversal.state).toBe('playing');
    expect(framesOf(home)).toEqual([
      [{ transform: 'translate(6px, 0px)' }, { transform: 'translate(0px, 0px)' }],
    ]);
    // The modes come back where their copy still paints: they crossfade, from its opacity.
    expect(framesOf(again)).toEqual([
      [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
    ]);
    expect(framesOf(modes)).toEqual([
      [{ opacity: 0.3 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
    ]);
    // The way back leaves from the opacity it froze at.
    expect(framesOf(copyOf(card, 'day-way-back'))).toEqual([[{ opacity: 0.6 }, { opacity: 0 }]]);
  });

  it('puts no copy of a leaving control on the card where its fade cannot be installed', () => {
    const { owner, motion, surface, request, card } = fixture();
    const row = document.createElement('div');
    row.className = 'card-toolbar toolbar-heading';
    const end = row.appendChild(document.createElement('div'));
    end.className = 'toolbar-heading-end';
    card.prepend(row);
    controls(end, [['mode-menu-slot', 'Full Month', new DOMRect(380, 5, 60, 20)]]);
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({ unveil: [], attach: vi.fn(), play: () => [] }),
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
    });
    const Effect = KeyframeEffect;
    vi.stubGlobal(
      'KeyframeEffect',
      class extends (Effect as unknown as new (...args: unknown[]) => object) {
        constructor(target: Element, ...rest: unknown[]) {
          if (target.querySelector('.mode-menu-slot')) throw new Error('no effect');
          super(target, ...rest);
        }
      },
    );
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    end.replaceChildren();
    controls(end, [['day-way-back', 'February', new DOMRect(370, 5, 70, 20)]]);
    motion.drawn(surface(day));
    expect(owner.current!.state).toBe('playing');
    const root = card.querySelector('.gap-copies')!.shadowRoot!;
    expect(root.querySelector('.mode-menu-slot')).toBeNull();
  });

  it('takes the copies an earlier motion left off the card where a reversal cannot move them', () => {
    const { owner, motion, surface, request, card } = fixture();
    const row = document.createElement('div');
    row.className = 'card-toolbar toolbar-heading';
    const end = row.appendChild(document.createElement('div'));
    end.className = 'toolbar-heading-end';
    card.prepend(row);
    controls(end, [['mode-menu-slot', 'Full Month', new DOMRect(380, 5, 60, 20)]]);
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({ unveil: [], attach: vi.fn(), play: () => [] }),
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    end.replaceChildren();
    controls(end, [['day-way-back', 'February', new DOMRect(370, 5, 70, 20)]]);
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    const root = card.querySelector('.gap-copies')!.shadowRoot!;
    copyOf(card, 'mode-menu-slot').style.opacity = '0.3';
    back(motion);
    const reversal = owner.current!;
    expect(root.querySelector('.mode-menu-slot')).not.toBeNull();
    const Effect = KeyframeEffect;
    vi.stubGlobal(
      'KeyframeEffect',
      class extends (Effect as unknown as new (...args: unknown[]) => object) {
        constructor(target: Element, ...rest: unknown[]) {
          if (target.closest('.toolbar-heading-end') || target.querySelector('.mode-menu-slot'))
            throw new Error('no effect');
          super(target, ...rest);
        }
      },
    );
    end.replaceChildren();
    controls(end, [['mode-menu-slot', 'Full Month', new DOMRect(380, 5, 60, 20)]]);
    motion.drawn(surface(month));
    expect(reversal.state).toBe('playing');
    expect(root.querySelector('.mode-menu-slot')).toBeNull();
    expect(root.querySelector('.day-way-back')).toBeNull();
  });

  it.each([
    ['a card too low to draw the week over the Day', { dayWeek: undefined }, [MONTH_WEEK]],
    ['a Month that draws no week to anchor on', { monthWeek: undefined }, []],
  ])('turns around on %s, against the week each end drew', (_, weeks, drawn) => {
    vi.mocked(monthAnchors).mockReturnValue(drawn);
    const { owner, motion, surface, week } = forward(weeks);
    week.style.transform = 'translateY(-36px)';
    made.length = 0;
    back(motion);
    const reversal = owner.current!;
    expect(reversal.state).toBe('frozen');
    motion.drawn(surface(month));
    expect(reversal.state).toBe('playing');
    expect(framesOf(week)).toEqual([
      [{ transform: 'translateY(-36px)' }, { transform: 'translateY(0px)' }],
    ]);
  });

  it('lands where Month draws a week now, having drawn none to anchor on', () => {
    vi.mocked(monthAnchors).mockReturnValue([]);
    const { owner, motion, surface } = forward({ monthWeek: undefined });
    back(motion);
    const reversal = owner.current!;
    vi.mocked(monthAnchors).mockReturnValue([MONTH_WEEK]);
    motion.drawn(surface(month));
    expect(reversal.landReason).toBe('invalid');
  });

  it('lands from what is painted where turning around throws, and lets go of everything after', () => {
    const { owner, holds, motion, surface, card } = forward();
    const all = card.querySelectorAll.bind(card);
    vi.spyOn(card, 'querySelectorAll').mockImplementation((selector: string) => {
      if (selector === '.card-toolbar') throw new Error('no header');
      return all(selector);
    });
    back(motion);
    const reversal = owner.current!;
    expect(reversal.landReason).toBe('invalid');
    // Held under the reversal, not left on the ticket it replaced.
    expect(holds.holder('month')).toBe(reversal.id);
    motion.drawn(surface(month));
    expect(owner.current).toBeNull();
    expect(holds.holder('month')).toBeUndefined();
    expect(holds.holder('facts')).toBeUndefined();
    expect(card.querySelector('.gap-copies')).toBeNull();
  });

  it('lands where the Month does not draw the week where the shot left it', () => {
    const { owner, motion, surface } = forward();
    back(motion);
    const reversal = owner.current!;
    vi.mocked(monthAnchors).mockReturnValue([new DOMRect(0, 160, 500, 40)]);
    motion.drawn(surface(month));
    expect(reversal.landReason).toBe('invalid');
    expect(made).toHaveLength(2);
    expect(owner.current).toBeNull();
  });

  it('lands where the Month does not draw in time, the frozen picture held till it does', () => {
    const { owner, motion, surface, card } = forward();
    back(motion);
    const reversal = owner.current!;
    vi.advanceTimersByTime(TIMING.MOTION_ENDPOINT + 1);
    expect(reversal.state).toBe('landing');
    expect(reversal.landReason).toBe('deadline');
    expect(card.querySelector('.gap-copies')).not.toBeNull();
    motion.drawn(surface(month));
    expect(owner.current).toBeNull();
    expect(card.querySelector('.gap-copies')).toBeNull();
  });

  it('still drops a shot that has not drawn yet, reversing nothing', () => {
    const { owner, motion, surface, request } = fixture();
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const shot = owner.current!;
    back(motion);
    expect(shot.state).toBe('done');
    expect(owner.current).toBeNull();
    expect(asked()).not.toContain('freeze');
  });

  it('reverses again before the first reversal plays, and goes on to Day as forward', () => {
    const { owner, holds, motion, surface, card, week, facts: drawn } = forward();
    week.style.transform = 'translateY(-36px)';
    back(motion);
    const first = owner.current!;
    // The Month the route went back to took the Day's facts away.
    drawn.remove();
    motion.request({ source: month, destination: day, day: day.key, visit: 1, available: true });
    const second = owner.current!;
    expect(first.state).toBe('done');
    expect(second.state).toBe('frozen');
    expect(flights[0].calls.filter(([name]) => name === 'freeze')).toEqual([
      ['freeze', 1],
      ['freeze', 1],
    ]);
    // Day draws its week where the shot left it, and the facts copy hands over to the live facts.
    const row = at(card, 'week-row', DAY_WEEK);
    const facts = at(card, 'day-facts', new DOMRect(10, 5, 100, 20));
    made.length = 0;
    motion.drawn(surface(day));
    expect(second.state).toBe('playing');
    expect(framesOf(week)).toEqual([
      [{ transform: 'translateY(-36px)' }, { transform: 'translateY(-90px)' }],
    ]);
    const [copy] = copiesIn(card);
    expect(framesOf(copy)).toEqual([
      [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
    ]);
    expect(framesOf(facts)).toEqual([
      [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
    ]);
    // The live facts paint from their first frame: their hold went in the play task.
    expect(holds.holder('facts')).toBeUndefined();
    expect(holds.holder('weekRow')).toBe(second.id);
    vi.advanceTimersByTime(16);
    expect(flights[0].calls.slice(-1)[0]?.[2]).toBe(row);
  });

  it('fades in on a second turn the facts that had not begun to when the first came', () => {
    const { owner, holds, motion, surface, card, week, facts: drawn } = forward();
    // Back so early that the facts still paint nothing: there is nothing to copy of them.
    week.style.transform = 'translateY(-10px)';
    drawn.style.opacity = '0';
    back(motion);
    expect(copiesIn(card)).toEqual([]);
    expect(holds.holder('facts')).toBe(owner.current!.id);
    drawn.remove();
    motion.drawn(surface(month));
    expect(owner.current!.state).toBe('playing');
    motion.request({ source: month, destination: day, day: day.key, visit: 1, available: true });
    const second = owner.current!;
    expect(second.state).toBe('frozen');
    at(card, 'week-row', DAY_WEEK);
    const facts = at(card, 'day-facts', new DOMRect(10, 5, 100, 20));
    made.length = 0;
    motion.drawn(surface(day));
    expect(second.state).toBe('playing');
    expect(framesOf(facts)).toEqual([
      [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
    ]);
    expect(holds.holder('facts')).toBeUndefined();
  });

  it('fades in on a second turn the week strip a Month with no week had not begun to show', () => {
    vi.mocked(monthAnchors).mockReturnValue([]);
    const { owner, holds, motion, surface, request, card } = fixture();
    const week = at(card, 'month-week-copy');
    const strip = at(card, 'week-row', DAY_WEEK);
    const parts: DayEffectPart[] = [
      {
        element: week,
        frames: [{ transform: 'translateY(0px)' }, { transform: 'translateY(-90px)' }],
      },
      {
        element: strip,
        frames: [
          { opacity: 0 },
          { opacity: 0, offset: 0.35 },
          { opacity: 1, offset: 0.7 },
          { opacity: 1 },
        ],
        live: true,
      },
    ];
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({
        unveil: ['weekRow', 'numerals'],
        attach: vi.fn(),
        play: (start, timeline) => playDayParts(parts, start, timeline),
      }),
      parts,
      monthWeek: undefined,
      dayWeek: DAY_WEEK,
      slide: 271,
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    expect(owner.current!.state).toBe('playing');
    // Back before the strip has begun to show.
    week.style.transform = 'translateY(-10px)';
    strip.style.opacity = '0';
    back(motion);
    expect(holds.holder('weekRow')).toBe(owner.current!.id);
    strip.remove();
    motion.drawn(surface(month));
    expect(owner.current!.state).toBe('playing');
    motion.request({ source: month, destination: day, day: day.key, visit: 1, available: true });
    const second = owner.current!;
    expect(second.state).toBe('frozen');
    const again = at(card, 'week-row', DAY_WEEK);
    made.length = 0;
    motion.drawn(surface(day));
    expect(second.state).toBe('playing');
    expect(framesOf(again)).toEqual([
      [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
    ]);
    expect(holds.holder('weekRow')).toBeUndefined();
    expect(holds.holder('numerals')).toBeUndefined();
  });

  it('fades in a spillover title on a second turn, which had not begun to when the first came', () => {
    const { owner, holds, motion, surface, card } = fixture();
    const live = document.createElement('bdi');
    live.className = 'toolbar-month-text';
    live.textContent = 'February 2027';
    vi.spyOn(live, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 4, 120, 20));
    card.prepend(live);
    const spill = { route: 'day', key: '2027-03-01', layout: 'day' } as const;
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({ unveil: [], attach: vi.fn(), play: () => [] }),
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
    });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    const go = (from: DayMotionSurface['route'], to: DayMotionSurface['route']) =>
      motion.request({ source: from, destination: to, day: spill.key, visit: 1, available: true });
    go(month, spill);
    at(card, 'week-row', DAY_WEEK);
    live.textContent = 'March 2027';
    motion.drawn(surface(spill));
    expect(owner.current!.state).toBe('playing');
    // Back before March has begun to show.
    live.style.opacity = '0';
    go(spill, month);
    card.querySelector('.week-row')!.remove();
    live.textContent = 'February 2027';
    live.style.removeProperty('opacity');
    motion.drawn(surface(month));
    expect(owner.current!.state).toBe('playing');
    go(month, spill);
    const second = owner.current!;
    at(card, 'week-row', DAY_WEEK);
    live.textContent = 'March 2027';
    made.length = 0;
    motion.drawn(surface(spill));
    expect(second.state).toBe('playing');
    const root = card.querySelector('.gap-copies')!.shadowRoot!;
    const february = [...root.children].find((ink) => ink.textContent === 'February 2027')!;
    // February goes as March comes, where both stand.
    const [goes] = framesOf(february);
    expect(goes[goes.length - 1]).toMatchObject({ opacity: 0 });
    const [comes] = framesOf(live);
    expect(framesOf(live)).toHaveLength(1);
    expect(comes[0]).toEqual({ opacity: 0 });
    expect(comes[comes.length - 1]).toEqual({ opacity: 1 });
    expect(holds.holder('title')).toBeUndefined();
  });

  it('turns Back around into Day, the hours copy crossfading into the live hours as they rise', () => {
    const { owner, holds, motion, surface, card } = fixture();
    const hours = at(card, 'grid-copy');
    const parts: DayEffectPart[] = [
      {
        element: hours,
        frames: [{ transform: 'translateY(0px)' }, { transform: 'translateY(271px)' }],
      },
    ];
    vi.mocked(captureDayShot).mockReturnValue({
      route: 'day',
      day: new Map(),
      height: 270,
    } as unknown as ReturnType<typeof captureDayShot>);
    vi.mocked(prepareDayShot).mockReturnValue({
      ...prep({
        unveil: [],
        attach: vi.fn(),
        play: (start, timeline) => playDayParts(parts, start, timeline),
      }),
      parts,
      crossfades: new Map([[hours, 'grid']]),
      monthWeek: MONTH_WEEK,
      dayWeek: DAY_WEEK,
      slide: 271,
    });
    motion.drawn(surface(day));
    vi.advanceTimersByTime(17);
    back(motion);
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    expect(owner.current?.state).toBe('playing');
    hours.style.transform = 'translateY(120px)';
    hours.style.opacity = '1';
    motion.request({ source: month, destination: day, day: day.key, visit: 1, available: true });
    const reversal = owner.current!;
    expect(reversal.state).toBe('frozen');
    at(card, 'week-row', DAY_WEEK);
    const grid = document.createElement('div');
    grid.className = 'grid-container';
    const head = grid.appendChild(document.createElement('div'));
    const band = grid.appendChild(document.createElement('div'));
    band.className = 'grid-allday-row';
    card.firstElementChild!.append(grid);
    made.length = 0;
    motion.drawn(surface(day));
    expect(reversal.state).toBe('playing');
    // The copy slides back up and fades out by the knots; the live hours fade in under it, what they
    // hold rising from where the copy stands, the all-day band only fading.
    expect(framesOf(hours)).toEqual([
      [
        { transform: 'translateY(120px)', opacity: 1 },
        { opacity: 0, offset: 0.35 },
        { transform: 'translateY(0px)', opacity: 0 },
      ],
    ]);
    expect(framesOf(grid)).toEqual([
      [
        { opacity: 0, overflowY: 'clip' },
        { opacity: 1, offset: 0.35, overflowY: 'clip' },
        { opacity: 1, overflowY: 'clip' },
      ],
    ]);
    expect(framesOf(head)).toEqual([
      [{ transform: 'translateY(120px)' }, { transform: 'translateY(0px)' }],
    ]);
    expect(framesOf(band)).toEqual([]);
    expect([holds.holder('grid'), holds.holder('allday')]).toEqual([undefined, undefined]);
    expect(holds.locker('grid')).toBe(reversal.id);
  });
});

describe("the copy's element cap", () => {
  /** A shot whose capture walks this many elements, and whether its copies were attached. */
  const attached = (elements: number) => {
    const { motion, surface, request, card } = fixture();
    vi.mocked(captureDayShot).mockImplementation((picture) => {
      for (let each = 0; each < elements; each += 1) picture.budget.visit();
      return { route: 'month', month: { copies: new Map(), weekMarks: [] } };
    });
    vi.mocked(prepareDayShot).mockReturnValue(
      prep({ unveil: [], attach: vi.fn(), play: () => [] }),
    );
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    return card.querySelector('.gap-copies') !== null;
  };

  it('holds Month ↔ Day to the shared 1,200, not the 2,400 Year ↔ Month may walk', () => {
    expect(attached(1200)).toBe(true);
    document.body.replaceChildren();
    expect(attached(1201)).toBe(false);
    expect(asked()).toContain('drop');
  });
});
