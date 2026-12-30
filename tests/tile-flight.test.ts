/**
 * The selected day's tile on its way between Month and the week over a day (backlog item 1077):
 * `TileFlight`, apart from the gap that drives it. Web Animations are faked here, each at a
 * progress the test sets, so what a tile paints at any moment of a motion can be read the way the
 * flight reads it, from its computed transform.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TILE_SHRINK } from '../src/rendering/day-tile';
import { TileFlight } from '../src/rendering/tile-flight';

/** One faked animation, at the progress a test sets, settled when a test finishes it. */
interface Fake {
  readonly on: HTMLElement;
  readonly keyframes: Keyframe[];
  readonly options: KeyframeAnimationOptions;
  progress: number;
  canceled: boolean;
  finish(): Promise<void>;
}

let animations: Fake[] = [];

/** The last of a list. */
const last = <T>(list: readonly T[]): T => list[list.length - 1];

/** `translate(x, y) translate(-50%, -50%) scale(sx, sy)`, as the flight writes it. */
function parts(transform: string): number[] {
  const m = /^translate\((\S+)px, (\S+)px\) translate\(-50%, -50%\) scale\((\S+), (\S+)\)$/.exec(
    transform,
  );
  if (!m) throw new Error(`not a flight's transform: ${transform}`);
  return m.slice(1).map(Number);
}

/** The matrix a browser computes for a flight's transform on an element of its laid-out size. */
function matrixOf(element: HTMLElement): string {
  const running = animations.filter((each) => each.on === element && !each.canceled).pop();
  const transform = element.style.transform;
  const at = running
    ? (() => {
        const [a, b] = running.keyframes.map((frame) => parts(String(frame.transform)));
        return a.map((value, i) => value + (b[i] - value) * running.progress);
      })()
    : parts(transform);
  const [x, y, sx, sy] = at;
  const [w, h] = [parseFloat(element.style.width), parseFloat(element.style.height)];
  return `matrix(${sx}, 0, 0, ${sy}, ${x - w / 2}, ${y - h / 2})`;
}

/** Where a tile of the flight paints: its middle on the card, and its scale. */
function painted(tile: HTMLElement): { x: number; y: number; sx: number; sy: number } {
  const [sx, , , sy, e, f] = /matrix\(([^)]*)\)/.exec(matrixOf(tile))![1].split(',').map(Number);
  const [left, top] = [parseFloat(tile.style.left), parseFloat(tile.style.top)];
  const [w, h] = [parseFloat(tile.style.width), parseFloat(tile.style.height)];
  return { x: left + w / 2 + e, y: top + h / 2 + f, sx, sy };
}

/** A box on the screen, for `getBoundingClientRect`. */
function box(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
}

const boxes = new Map<Element, DOMRect>();
const host = { holdTile: vi.fn(), releaseTile: vi.fn() };

/** The card at (10, 20) on the screen, its content clipped from y 100, and a live tile. */
function scene(tileTop = 95) {
  const card = document.createElement('div');
  const area = document.createElement('div');
  const root = document.createElement('div');
  const tile = document.createElement('span');
  tile.className = 'day-tile';
  tile.dataset.day = '2026-03-17';
  tile.dataset.n = '17';
  Object.defineProperty(tile, 'offsetWidth', { value: 30 });
  Object.defineProperty(tile, 'offsetHeight', { value: 30 });
  Object.defineProperty(card, 'clientWidth', { value: 400 });
  Object.defineProperty(card, 'clientHeight', { value: 600 });
  area.append(tile);
  card.append(area, root);
  document.body.append(card);
  boxes.set(card, box(10, 20, 400, 600));
  // The content shows from 100 px down the card to 500.
  boxes.set(area, box(10, 120, 400, 400));
  // Its middle 95 px down the card: cut across by the content's top edge.
  boxes.set(tile, box(10 + 50, 20 + tileTop - 15, 30, 30));
  return { card, area, root, tile };
}

beforeEach(() => {
  animations = [];
  host.holdTile.mockClear();
  host.releaseTile.mockClear();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (boxes.has(this)) return boxes.get(this)!;
    // A flight's frame stands at the card's inner corner.
    if ((this as HTMLElement).classList.contains('tile-flight')) return box(10, 20, 400, 600);
    return box(0, 0, 0, 0);
  });
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const style = styles(element);
    const html = element as HTMLElement;
    const transform = html.classList.contains('day-tile')
      ? 'matrix(1, 0, 0, 1, -15, -15)'
      : html.parentElement?.classList.contains('tile-flight')
        ? matrixOf(html)
        : 'none';
    return new Proxy(style, {
      get: (target, name) =>
        name === 'transform' ? transform : (Reflect.get(target, name, target) as unknown),
    });
  });
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      let settle!: () => void;
      let fail!: (reason: unknown) => void;
      const finished = new Promise<void>((resolve, reject) => {
        settle = resolve;
        fail = reject;
      });
      finished.catch(() => undefined);
      const fake: Fake = {
        on: this,
        keyframes,
        options,
        progress: 0,
        canceled: false,
        async finish() {
          fake.progress = 1;
          settle();
          await Promise.resolve();
          await Promise.resolve();
        },
      };
      animations.push(fake);
      return {
        finished,
        cancel() {
          fake.canceled = true;
          fail(new DOMException('canceled', 'AbortError'));
        },
      };
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'animate');
  boxes.clear();
  document.body.replaceChildren();
});

describe('a flight', () => {
  it('sets out from the live tile, holds the day and freezes the clip on a frame that stays still', () => {
    const { card, area, root } = scene();
    const flight = new TileFlight(host);
    expect(flight.fly(1, '2026-03-17', area, card, area, root)).toBe(true);
    expect(host.holdTile).toHaveBeenCalledWith('2026-03-17');
    const frame = root.querySelector<HTMLElement>('.tile-flight')!;
    // The card's content, 100 px down to 500, on a frame of the card's size.
    expect(frame.style.clipPath).toBe('inset(100px 0px 100px 0px)');
    const tile = frame.firstElementChild as HTMLElement;
    expect(tile.textContent).toBe('17');
    expect(painted(tile)).toEqual({ x: 65, y: 95, sx: 1, sy: 1 });
    // Nothing animates the frame: only the tile in it moves.
    flight.shift(40, { duration: 100 });
    expect(animations.map((each) => each.on)).toEqual([tile]);
  });

  it('does not set out where the day has no tile drawn', () => {
    const { card, area, root } = scene();
    expect(new TileFlight(host).fly(1, '2026-03-18', area, card, area, root)).toBe(false);
    expect(host.holdTile).not.toHaveBeenCalled();
    expect(root.childElementCount).toBe(0);
  });

  it('lands on the tile drawn where it goes, then hands over to it in the task that ends the gap', async () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, area, root);
    const to = document.createElement('div');
    const there = document.createElement('span');
    there.className = 'day-tile';
    there.dataset.day = '2026-03-17';
    Object.defineProperty(there, 'offsetWidth', { value: 20 });
    Object.defineProperty(there, 'offsetHeight', { value: 20 });
    to.append(there);
    card.append(to);
    boxes.set(there, box(10 + 290, 20 + 140, 20, 20));
    flight.land(1, to, 160, 'ease');
    const tile = root.querySelector<HTMLElement>('.tile-flight > *')!;
    const landing = last(animations)!;
    landing.progress = 1;
    // Onto its middle, at its size.
    expect(painted(tile)).toMatchObject({ x: 300, y: 150 });
    expect(painted(tile).sx).toBeCloseTo(20 / 30);
    expect(flight.finished).not.toBeNull();
    // Another run's word is not this one's.
    flight.complete(2);
    expect(root.querySelector('.tile-flight')).not.toBeNull();
    flight.complete(1);
    expect(root.querySelector('.tile-flight')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
  });

  it('shrinks where it is where nothing is drawn to land on, and the gap waits for it', async () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, area, root);
    flight.land(1, null, 160, 'ease');
    const shrink = last(animations)!;
    expect(shrink.options).toMatchObject({
      duration: TILE_SHRINK.duration,
      easing: TILE_SHRINK.easing,
    });
    const tile = root.querySelector<HTMLElement>('.tile-flight > *')!;
    const scales = [0, 0.3, 0.6, 1].map((progress) => {
      shrink.progress = progress;
      const at = painted(tile);
      // In place, all the way down.
      expect([at.x, at.y]).toEqual([65, 200]);
      return at.sx;
    });
    expect(scales).toEqual([...scales].sort((a, b) => b - a));
    expect(last(scales)).toBe(0);
    // Not a flight to go on from, should the gap be cut meanwhile.
    flight.capture();
    expect(flight.finished).not.toBeNull();
    expect(host.releaseTile).not.toHaveBeenCalled();
    await shrink.finish();
    expect(root.querySelector('.tile-flight')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
    // So the task that ends the gap finds nothing left to hand over.
    flight.complete(1);
    expect(host.releaseTile).toHaveBeenCalledOnce();
  });

  it('goes on from where a flight just cut short was painted, and only just after', () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    flight.fly(1, '2026-03-17', area, card, area, root);
    flight.shift(40, { duration: 100 });
    last(animations)!.progress = 0.5;
    flight.capture();
    flight.drop();
    expect(root.querySelector('.tile-flight')).toBeNull();
    now.mockReturnValue(1030);
    flight.fly(2, '2026-03-17', area, card, area, root);
    let tile = root.querySelector<HTMLElement>('.tile-flight > *')!;
    expect(painted(tile)).toMatchObject({ x: 65, y: 220 });
    flight.capture();
    flight.drop();
    now.mockReturnValue(1200);
    flight.fly(3, '2026-03-17', area, card, area, root);
    tile = root.querySelector<HTMLElement>('.tile-flight > *')!;
    expect(painted(tile)).toMatchObject({ x: 65, y: 200 });
  });
});

describe('a flight given up on', () => {
  it.each([0.3, 0.6, 1])(
    'keeps its clip still on the card while the tile shrinks out of it, cut at %s',
    async (cut) => {
      // Its middle 95 px down: the content's top edge, at 100, cuts across it all the way down.
      const { card, area, root } = scene(95);
      const flight = new TileFlight(host);
      flight.fly(1, '2026-03-17', area, card, area, root);
      const clip = root.querySelector<HTMLElement>('.tile-flight')!.style.clipPath;
      flight.shift(-60, { duration: 160 });
      const leg = last(animations)!;
      leg.progress = cut;
      const flown = painted(root.querySelector<HTMLElement>('.tile-flight > *')!);
      expect(flight.abort(card)).toBe(true);
      expect(root.querySelector('.tile-flight')).toBeNull();
      const holder = card.querySelector<HTMLElement>(':scope > .tile-holder')!;
      const tile = holder.firstElementChild as HTMLElement;
      const shrink = last(animations)!;
      expect(shrink.on).toBe(tile);
      const frames = [0, 0.25, 0.5, 0.75, 1].map((progress) => {
        shrink.progress = progress;
        return { clip: holder.style.clipPath, frame: holder.style.cssText, ...painted(tile) };
      });
      // The last frame of the flight is the first of the shrink: center, scale and clip.
      expect(frames[0].clip).toBe(clip);
      expect(Math.abs(frames[0].x - flown.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(frames[0].y - flown.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(frames[0].sx - flown.sx)).toBeLessThanOrEqual(0.02);
      for (const each of frames) {
        // The frame never moves, scales or clips anew; the tile shrinks about its own middle.
        expect(each.clip).toBe(clip);
        expect(each.frame).toBe(frames[0].frame);
        expect([each.x, each.y]).toEqual([frames[0].x, frames[0].y]);
      }
      const scales = frames.map((each) => each.sx);
      expect(scales).toEqual([...scales].sort((a, b) => b - a));
      expect(last(scales)).toBe(0);
      expect(animations.some((each) => each.on === holder)).toBe(false);
      // The holder keeps the day held, whatever the gap does meanwhile.
      flight.drop();
      expect(host.releaseTile).not.toHaveBeenCalled();
      expect(flight.holds).toBe(true);
      await shrink.finish();
      expect(card.querySelector('.tile-holder')).toBeNull();
      expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
    },
  );

  it('ends at once for the next gap, and its own late end then lets go of nothing', async () => {
    const { card, area, root } = scene(95);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, area, root);
    flight.abort(card);
    const shrink = last(animations)!;
    flight.dropDetached();
    expect(card.querySelector('.tile-holder')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledOnce();
    // A newer holder for the same day is not the old one's to end.
    flight.fly(2, '2026-03-17', area, card, area, root);
    flight.abort(card);
    await shrink.finish();
    expect(card.querySelector('.tile-holder')).not.toBeNull();
    expect(host.releaseTile).toHaveBeenCalledOnce();
  });
});
