import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HoursShift } from '../src/rendering/hours-shift';

/** What plays, by what it plays on, as the browser was told. */
let played: Array<{ on: string; frames: PropertyIndexedKeyframes; ms: number }>;
const canceled = vi.fn();
/** The motions themselves, and how each is eased. */
let motions: Animation[] = [];
let eased: string[] = [];
let ended: () => void;
/** Where the hours begin and how high they are, and how high the rows over them. */
let size = { top: 100, height: 600, rows: 0 };

function grid(items: string[]): HTMLElement {
  const area = document.createElement('div');
  area.innerHTML = `<div class="slides">
    <div class="grid-head"></div>
    <div class="grid-allday-row"><div class="grid-allday-band"></div></div>
    <div class="grid-axis"></div><div class="grid-day-body"></div></div>`;
  show(area, items);
  document.body.append(area);
  return area;
}

/** Draws those items, each in the element it had. */
function show(area: HTMLElement, items: string[]): void {
  const band = area.querySelector('.grid-allday-band')!;
  const had = new Map([...band.children].map((each) => [each.className, each]));
  band.replaceChildren(
    ...items.map((name) => {
      const item = had.get(name) ?? document.createElement('div');
      item.className = name;
      return item;
    }),
  );
}

beforeEach(() => {
  played = [];
  motions = [];
  eased = [];
  canceled.mockClear();
  Element.prototype.animate = function (this: Element, frames, options) {
    const { duration, easing } = options as KeyframeAnimationOptions;
    eased.push(String(easing));
    played.push({
      on: this.className,
      frames: frames as PropertyIndexedKeyframes,
      ms: Number(duration),
    });
    const motion = { cancel: canceled } as unknown as Animation;
    motions.push(motion);
    ended = () => motion.onfinish!.call(motion, new Event('finish') as AnimationPlaybackEvent);
    return motion;
  };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, size.top, 50, size.height),
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches('.grid-axis') ? size.height : size.rows;
  });
});

afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the hours, as a day that slides in needs room over them', () => {
  it('go down from where they stood, in the time the days still take, and the row comes in with them', () => {
    size = { top: 100, height: 600, rows: 0 };
    const area = grid([]);
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 124, height: 600, rows: 24 };
    show(area, ['holiday']);
    hours.after(area, 210);
    expect(played).toEqual([
      { on: 'slides', frames: { transform: ['translateY(-24px)', 'none'] }, ms: 210 },
      // The dates stay where they are, and the row comes from over the hours, as the grid itself does.
      { on: 'grid-head', frames: { transform: ['translateY(24px)', 'none'] }, ms: 210 },
    ]);
  });

  it('go up as the last of it leaves, and what stays is left alone', () => {
    size = { top: 148, height: 600, rows: 48 };
    const area = grid(['trip', 'holiday']);
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 124, height: 600, rows: 24 };
    show(area, ['trip']);
    hours.after(area, 210);
    expect(played.map(({ on, frames }) => [on, frames])).toEqual([
      ['slides', { transform: ['translateY(24px)', 'none'] }],
      ['grid-head', { transform: ['translateY(-24px)', 'none'] }],
      ['grid-allday-row', { transform: ['translateY(-24px)', 'none'] }],
    ]);
  });

  it('take the last of it along with its day, over them until it has gone', () => {
    size = { top: 124, height: 600, rows: 24 };
    const area = grid(['holiday']);
    const row = area.querySelector<HTMLElement>('.grid-allday-row')!;
    row.setAttribute('data-pinned', '');
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 100, height: 600, rows: 0 };
    row.removeAttribute('data-pinned');
    row.firstElementChild!.classList.add('leaves');
    hours.after(area, 210);
    expect(played.find(({ on }) => on === 'grid-allday-row')?.frames).toEqual({
      transform: ['translateY(-24px)', 'translateY(-24px)'],
    });
    expect(row.dataset.leaves).toBe('pinned');
    // Under the dates, which have a ground for that long.
    const head = area.querySelector('.grid-head')!;
    expect(head.hasAttribute('data-covers')).toBe(true);
    ended();
    expect(row.hasAttribute('data-leaves')).toBe(false);
    // Nothing of it is left to see, until the next one comes or goes.
    expect(row.hasAttribute('data-left')).toBe(true);
    hours.before(area);
    expect(row.hasAttribute('data-left')).toBe(false);
    expect(head.hasAttribute('data-covers')).toBe(false);
  });

  it('get shorter where they fill a height they were given', () => {
    size = { top: 100, height: 600, rows: 0 };
    const area = grid([]);
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 124, height: 576, rows: 24 };
    hours.after(area, 210);
    const high = 600 / 576;
    expect(played[0]).toMatchObject({
      on: 'slides',
      frames: { transform: [`translateY(-24px) scaleY(${high})`, 'none'] },
    });
    // What stays over them keeps its own height.
    expect(played[1]).toMatchObject({
      on: 'grid-head',
      frames: { transform: [`translateY(${24 / high}px) scaleY(${1 / high})`, 'none'] },
    });
    hours.end();
    expect(canceled).toHaveBeenCalledTimes(played.length);
    const slides = area.querySelector<HTMLElement>('.slides')!;
    expect(slides.style.transformOrigin).toBe('');
  });

  it('go as far on a card that is drawn scaled', () => {
    size = { top: 100, height: 600, rows: 0 };
    const area = grid([]);
    vi.spyOn(area, 'offsetWidth', 'get').mockReturnValue(100);
    const hours = new HoursShift();
    hours.before(area);
    // Drawn at half its size, its rect as wide as half of that: 24 px of the grid are 12 on the screen.
    size = { top: 112, height: 600, rows: 24 };
    hours.after(area, 210);
    expect(played[0].frames).toEqual({ transform: ['translateY(-24px)', 'none'] });
  });

  it('go on from where they are by the clock as another day comes, as fast as they were', () => {
    vi.useFakeTimers();
    size = { top: 100, height: 600, rows: 24 };
    const area = grid(['holiday']);
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 140, height: 600, rows: 64 };
    hours.after(area, 200);
    // It sets off as the draw is seen, 40 ms on, and is halfway after another 100.
    vi.advanceTimersByTime(140);
    played = [];
    // The page still has them where they began: no frame was drawn since.
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (at) =>
        ({
          transform: at.matches('.slides') ? 'matrix(1, 0, 0, 1, 0, -40)' : 'none',
        }) as CSSStyleDeclaration,
    );
    size = { top: 100, height: 600, rows: 64 };
    hours.before(area);
    vi.mocked(window.getComputedStyle).mockRestore();
    size = { top: 160, height: 600, rows: 84 };
    hours.after(area, 200);
    // Half of 40 behind them, and 20 more to go.
    expect(played[0]).toMatchObject({
      on: 'slides',
      frames: { transform: ['translateY(-40px)', 'none'] },
    });
    expect((motions[motions.length - 1] as unknown as { startTime: number }).startTime).toBe(
      performance.now(),
    );
    // Measured once more in that draw, nothing is set off anew.
    hours.after(area, 200);
    expect(motions).toHaveLength(6);
    // As fast as halfway down: one and a half times as fast as on average.
    expect(eased[eased.length - 1]).toBe('cubic-bezier(0.3333, 0.5000, 0.6667, 1.0000)');
    vi.useRealTimers();
  });

  it('stay where nothing changes over them, and where no draw was announced', () => {
    size = { top: 100, height: 600, rows: 24 };
    const area = grid(['trip']);
    const hours = new HoursShift();
    hours.after(area, 210);
    hours.before(area);
    hours.after(area, 210);
    expect(played).toEqual([]);
  });

  it('are there at once for who wants less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    size = { top: 100, height: 600, rows: 0 };
    const area = grid([]);
    const hours = new HoursShift();
    hours.before(area);
    size = { top: 124, height: 600, rows: 24 };
    hours.after(area, 210);
    expect(played).toEqual([]);
    vi.unstubAllGlobals();
  });
});
