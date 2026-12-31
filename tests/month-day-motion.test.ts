import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayMotionHolds } from '../src/rendering/day-motion-holds';
import { dayBandParts, monthDayParts, weekdayBand } from '../src/rendering/month-day-effects';
import { type DayMotionSurface, MonthDayMotion } from '../src/rendering/month-day-motion';
import { captureDayShot, prepareDayShot } from '../src/rendering/month-day-shot';
import { MotionOwner } from '../src/rendering/motion-ticket';

vi.mock('../src/rendering/month-day-shot', () => ({
  captureDayShot: vi.fn(),
  prepareDayShot: vi.fn(),
}));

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
    { root: () => root, requestUpdate, clearArrivals: vi.fn(), daysIn: () => [] },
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
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
    setTimeout(() => run(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  vi.stubGlobal('Animation', class {});
  vi.stubGlobal('KeyframeEffect', class {});
  vi.spyOn(document, 'timeline', 'get').mockReturnValue({ currentTime: 123 } as DocumentTimeline);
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

  it('ignores a pending fit but uses the latest settled draw on the existing paint fence', () => {
    const { owner, motion, surface, request } = fixture();
    const play = vi.fn(() => []);
    vi.mocked(prepareDayShot).mockReturnValue({ unveil: [], attach: vi.fn(), play });
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    expect(owner.current?.state).toBe('preparing');
    motion.drawn(surface(day), true);
    vi.advanceTimersByTime(20);
    expect(prepareDayShot).not.toHaveBeenCalled();
    motion.drawn(surface(day));
    vi.advanceTimersByTime(15);
    const latest = surface(day);
    motion.drawn(latest);
    vi.advanceTimersByTime(2);
    expect(prepareDayShot).toHaveBeenCalledOnce();
    expect(vi.mocked(prepareDayShot).mock.calls[0][2]).toBe(latest);
    expect(play).toHaveBeenCalledExactlyOnceWith(123, document.timeline);
  });

  it('retires the held picture at a resized native draw without playing a late cohort', () => {
    const { owner, holds, motion, surface, request, card, resize } = fixture();
    motion.drawn(surface(month));
    vi.advanceTimersByTime(17);
    request(true);
    const ticket = owner.current;
    expect(holds.holder('month')).toBe(ticket?.id);
    expect(card.querySelector('.gap-copies')).not.toBeNull();
    motion.drawn(surface(day));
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
