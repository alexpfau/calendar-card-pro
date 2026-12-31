/**
 * The selected day's tile on its way between Month and the week over a day (backlog item 1077):
 * `TileFlight`, apart from the motion that drives it. Web Animations are faked here, each at a
 * progress the test sets, so what a tile paints at any moment of a motion can be read the way the
 * flight reads it, from its computed transform.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TILE_GROW, TILE_SHRINK } from '../src/rendering/day-tile';
import { TileFlight } from '../src/rendering/tile-flight';

/** One faked animation, at the progress a test sets, settled when a test finishes it. */
interface Fake {
  readonly on: HTMLElement;
  readonly keyframes: Keyframe[];
  readonly options: KeyframeAnimationOptions;
  progress: number;
  canceled: boolean;
  startTime?: number;
  finish(): Promise<void>;
}

let animations: Fake[] = [];

/** The last of a list. */
const last = <T>(list: readonly T[]): T => list[list.length - 1];

/** The numbers in a transform, and the text between them, so two of one shape can be mixed. */
const NUMBER = /(-?\d*\.?\d+(?:e-?\d+)?)/;

/** A transform part of the way from one keyframe to the next, as a running animation draws it. */
function between(from: string, to: string, progress: number): string {
  const [a, b] = [from.split(NUMBER), to.split(NUMBER)];
  if (a.length !== b.length) throw new Error(`not one shape: ${from} / ${to}`);
  return a.map((part, i) => (i % 2 ? String(+part + (+b[i] - +part) * progress) : part)).join('');
}

/** What draws an element now: its running animation, or its own transform. */
function transformOf(element: HTMLElement): string {
  const running = animations.filter((each) => each.on === element && !each.canceled).pop();
  if (!running) return element.style.transform;
  const [a, b] = running.keyframes.map((frame) => String(frame.transform));
  return between(a, b, running.progress);
}

/** The matrix a browser computes for an element of the flight. */
function matrixOf(element: HTMLElement): string {
  const transform = transformOf(element);
  const box = /^translate\((\S+)px, (\S+)px\) translate\(-50%, -50%\) scale\((\S+), (\S+)\)$/.exec(
    transform,
  );
  if (box) {
    const [x, y, rx, ry] = box.slice(1).map(Number);
    const [w, h] = [parseFloat(element.style.width), parseFloat(element.style.height)];
    return `matrix(${rx}, 0, 0, ${ry}, ${x - w / 2}, ${y - h / 2})`;
  }
  const face = /^scale\((\S+), (\S+)\)$/.exec(transform);
  if (face) return `matrix(${face[1]}, 0, 0, ${face[2]}, 0, 0)`;
  throw new Error(`not a flight's transform: ${transform}`);
}

/** A computed matrix's six values. */
const valuesOf = (matrix: string) => /matrix\(([^)]*)\)/.exec(matrix)![1].split(',').map(Number);

/**
 * Where a flight's tile paints: its middle on the card, its size, and the scale its face grows by. Its
 * box stands at its laid-out middle and is drawn about its own; its face fills it, scaled about its own.
 */
function painted(frame: HTMLElement) {
  const tile = frame.firstElementChild as HTMLElement;
  const face = tile.firstElementChild as HTMLElement;
  const [rx, , , ry, e, f] = valuesOf(matrixOf(tile));
  const [sx, , , sy] = valuesOf(matrixOf(face));
  const [left, top] = [parseFloat(tile.style.left), parseFloat(tile.style.top)];
  const [w, h] = [parseFloat(tile.style.width), parseFloat(tile.style.height)];
  return { x: left + w / 2 + e, y: top + h / 2 + f, width: w * rx, height: h * ry, sx, sy };
}

/** The face of a flight's frame, and the box it is in. */
const faceIn = (frame: HTMLElement) => frame.firstElementChild!.firstElementChild as HTMLElement;

/** A box on the screen, for `getBoundingClientRect`. */
function box(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
}

const boxes = new Map<Element, DOMRect>();
const host = { holdTile: vi.fn(), releaseTile: vi.fn() };

/**
 * The card at (10, 20) on the screen, its content clipped from y 100, and a live tile drawn at a scale:
 * 1 where its day is the one selected, less where it is still growing, 0 where it is not.
 */
function scene(tileTop = 95, scale = 1) {
  const card = document.createElement('div');
  const area = document.createElement('div');
  const root = document.createElement('div');
  const tile = document.createElement('span');
  tile.className = 'day-tile';
  tile.dataset.day = '2026-03-17';
  tile.dataset.n = '17';
  tile.dataset.scale = String(scale);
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
    const scale = Number(html.dataset?.scale ?? 1);
    const transform = html.classList.contains('day-tile')
      ? `matrix(${scale}, 0, 0, ${scale}, -15, -15)`
      : html.closest('.tile-flight') && html.parentElement?.closest('.tile-flight')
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
        set startTime(time: number) {
          fake.startTime = time;
        },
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

/**
 * A tile drawn where the flight goes: its day's, 20 px square unless another size, its middle at (x, y)
 * on the card, in a week day drawn selected unless it is not.
 */
function destination(
  card: HTMLElement,
  x: number,
  y: number,
  selected = true,
  size = 20,
  drawn = box(10, 120, 400, 400),
) {
  const to = document.createElement('div');
  boxes.set(to, drawn);
  const day = document.createElement('div');
  day.className = 'week-day';
  day.setAttribute('aria-pressed', String(selected));
  const there = document.createElement('span');
  there.className = 'day-tile';
  there.dataset.day = '2026-03-17';
  Object.defineProperty(there, 'offsetWidth', { value: size });
  Object.defineProperty(there, 'offsetHeight', { value: size });
  day.append(there);
  to.append(day);
  card.append(to);
  boxes.set(there, box(10 + x - size / 2, 20 + y - size / 2, size, size));
  return to;
}

const frameIn = (root: ParentNode) => root.querySelector<HTMLElement>('.tile-flight')!;

describe('a flight', () => {
  it('clips to one box around all it is given, as the week over a day stands above the content', () => {
    const { card, area, root, tile } = scene(40);
    // The week over the day, 40 px to 80 px down the card, above the content, which starts at 100.
    const row = document.createElement('div');
    card.prepend(row);
    row.append(tile);
    boxes.set(row, box(10, 20 + 40, 400, 40));
    expect(new TileFlight(host).fly(1, '2026-03-17', row, card, [row, area], root)).toBe(true);
    expect(frameIn(root).style.clipPath).toBe('inset(40px 0px 100px 0px)');
  });

  it('sets out from the live tile, holds the day and freezes the clip on a frame that stays still', () => {
    const { card, area, root } = scene();
    const flight = new TileFlight(host);
    expect(flight.fly(1, '2026-03-17', area, card, [area], root)).toBe(true);
    expect(host.holdTile).toHaveBeenCalledWith('2026-03-17');
    const frame = frameIn(root);
    // The card's content, 100 px down to 500, on a frame of the card's size.
    expect(frame.style.clipPath).toBe('inset(100px 0px 100px 0px)');
    expect(faceIn(frame).textContent).toBe('17');
    expect(painted(frame)).toEqual({ x: 65, y: 95, width: 30, height: 30, sx: 1, sy: 1 });
    // Nothing animates the frame: only the box in it moves, and a tile grown does not grow again.
    flight.land(1, destination(card, 300, 150), 100, 'ease');
    expect(animations.map((each) => each.on)).toEqual([frame.firstElementChild]);
  });

  it('does not set out where the day has no tile drawn', () => {
    const { card, area, root } = scene();
    expect(new TileFlight(host).fly(1, '2026-03-18', area, card, [area], root)).toBe(false);
    expect(host.holdTile).not.toHaveBeenCalled();
    expect(root.childElementCount).toBe(0);
  });

  it('lands on the tile drawn where it goes, then hands over to it in the task that ends the motion', async () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.land(1, destination(card, 300, 150), 160, 'ease');
    const frame = frameIn(root);
    last(animations)!.progress = 1;
    // Onto its middle, at its size.
    expect(painted(frame)).toMatchObject({ x: 300, y: 150, sx: 1 });
    expect(painted(frame).width).toBeCloseTo(20);
    expect(flight.finished).not.toBeNull();
    // Another run's word is not this one's.
    flight.complete(2);
    expect(root.querySelector('.tile-flight')).not.toBeNull();
    flight.complete(1);
    expect(root.querySelector('.tile-flight')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
  });

  it('holds where it is painted as its motion turns around, then lands back from there', () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.land(1, destination(card, 300, 150), 160, 'ease');
    const frame = frameIn(root);
    const going = last(animations);
    going.progress = 0.4;
    const there = painted(frame);
    // Another run's word is not this one's.
    flight.freeze(2);
    expect(going.canceled).toBe(false);
    flight.freeze(1);
    expect(going.canceled).toBe(true);
    expect(painted(frame)).toEqual(there);
    expect(flight.finished).toBeNull();
    expect(host.releaseTile).not.toHaveBeenCalled();
    // Back to the tile it set out from, from the pose it was held at.
    flight.land(1, area, 160, 'ease');
    const back = last(animations.filter((each) => each.on === going.on));
    expect(back).not.toBe(going);
    expect(painted(frame)).toEqual(there);
    for (const each of animations) each.progress = 1;
    expect(painted(frame)).toMatchObject({ x: 65, y: 200, width: 30 });
  });

  it('stops a shrink in place where it is painted as its motion turns around, and lands from there', async () => {
    // A low card draws no week to land on, so the tile shrinks where it is; Back turns it around.
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.land(1, null, 160, 'ease');
    const frame = frameIn(root);
    const shrink = last(animations)!;
    shrink.progress = 0.5;
    const there = painted(frame);
    expect(there.sx).toBeGreaterThan(0);
    expect(there.sx).toBeLessThan(1);
    flight.freeze(1);
    expect(shrink.canceled).toBe(true);
    expect(painted(frame)).toEqual(there);
    // Canceled, the shrink no longer lets go of the day.
    await shrink.finish();
    expect(root.querySelector('.tile-flight')).not.toBeNull();
    expect(host.releaseTile).not.toHaveBeenCalled();
    // Back to the tile it set out from, from the scale it stopped at.
    flight.land(1, area, 160, 'ease');
    expect(painted(frame)).toEqual(there);
    for (const each of animations) if (!each.canceled) each.progress = 1;
    expect(painted(frame)).toMatchObject({ x: 65, y: 200, width: 30 });
    flight.complete(1);
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
  });

  it('lands where the other end draws it above the box it set out in, and clips to both', () => {
    // Set out from the content, 100 px down the card; the other end draws the day at 50, in its own
    // box from 40 down, as the Day List's weeks stand above the Day's content.
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.land(1, destination(card, 300, 50, true, 20, box(10, 60, 400, 460)), 160, 'ease');
    const frame = frameIn(root);
    expect(host.releaseTile).not.toHaveBeenCalled();
    last(animations)!.progress = 1;
    expect(painted(frame)).toMatchObject({ x: 300, y: 50, sx: 1 });
    expect(frame.style.clipPath).toBe('inset(40px 0px 100px 0px)');
  });

  it('shrinks where it is where the other end draws the day outside its own box', () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    const clip = frameIn(root).style.clipPath;
    flight.land(1, destination(card, 300, 50), 160, 'ease');
    expect(painted(frameIn(root))).toMatchObject({ x: 65, y: 200 });
    expect(frameIn(root).style.clipPath).toBe(clip);
  });

  it.each([0, 0.35])(
    'grows a tile drawn at %s from the moment it sets out, on through its move and landing',
    async (scale) => {
      const { card, area, root } = scene(200, scale);
      const flight = new TileFlight(host);
      flight.fly(1, '2026-03-17', area, card, [area], root);
      const frame = frameIn(root);
      const face = faceIn(frame);
      const grow = last(animations)!;
      // As the press opens it: from the scale it is painted at, in the tile's own growth.
      expect(grow.on).toBe(face);
      expect(grow.options).toMatchObject({
        duration: TILE_GROW.duration,
        easing: TILE_GROW.easing,
      });
      expect(painted(frame).sx).toBe(scale);
      grow.progress = 0.4;
      const growing = painted(frame).sx;
      expect(growing).toBeGreaterThan(scale);
      // It lands, on the clock of the motion it flies over: that neither restarts nor replaces the
      // growth, which sets out with it.
      flight.land(1, destination(card, 300, 150), 160, 'ease', 500);
      expect(last(animations)).toMatchObject({ startTime: 500 });
      expect(grow.canceled).toBe(false);
      expect(animations.filter((each) => each.on === face)).toEqual([grow]);
      expect(painted(frame).sx).toBe(growing);
      grow.progress = 1;
      last(animations)!.progress = 1;
      expect(painted(frame)).toMatchObject({ x: 300, y: 150, sx: 1, sy: 1 });
      // The motion waits for the growth, as for the landing.
      let waited = false;
      void flight.finished!.then(() => (waited = true));
      await last(animations)!.finish();
      expect(waited).toBe(false);
      await grow.finish();
      await Promise.resolve();
      expect(waited).toBe(true);
    },
  );

  it('shrinks as it lands where the day is not drawn selected, and hands over at a dot', () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    const frame = frameIn(root);
    const face = faceIn(frame);
    flight.land(1, destination(card, 300, 150, false), 160, 'ease');
    const [move, shrink] = animations.slice(-2);
    // The box flies all the way; the face shrinks in the landing's last 65 ms, from the scale it had.
    expect(move.on).toBe(frame.firstElementChild);
    expect(shrink.on).toBe(face);
    expect(shrink.options).toMatchObject({
      duration: TILE_SHRINK.duration,
      easing: TILE_SHRINK.easing,
      delay: 160 - TILE_SHRINK.duration,
      fill: 'both',
    });
    expect(painted(frame).sx).toBe(1);
    move.progress = shrink.progress = 1;
    expect(painted(frame)).toMatchObject({ x: 300, y: 150, sx: 0, sy: 0 });
    flight.complete(1);
    expect(root.querySelector('.tile-flight')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
  });

  it('shrinks where it is where nothing is drawn to land on, and the motion waits for it', async () => {
    const { card, area, root } = scene(200);
    const flight = new TileFlight(host);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.land(1, null, 160, 'ease');
    const shrink = last(animations)!;
    expect(shrink.options).toMatchObject({
      duration: TILE_SHRINK.duration,
      easing: TILE_SHRINK.easing,
    });
    const frame = frameIn(root);
    const scales = [0, 0.3, 0.6, 1].map((progress) => {
      shrink.progress = progress;
      const at = painted(frame);
      // In place, all the way down, at its size.
      expect([at.x, at.y, at.width]).toEqual([65, 200, 30]);
      return at.sx;
    });
    expect(scales).toEqual([...scales].sort((a, b) => b - a));
    expect(last(scales)).toBe(0);
    // Not a flight to go on from, should the motion be cut meanwhile.
    flight.capture();
    expect(flight.finished).not.toBeNull();
    expect(host.releaseTile).not.toHaveBeenCalled();
    await shrink.finish();
    expect(root.querySelector('.tile-flight')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
    // So the task that ends the motion finds nothing left to hand over.
    flight.complete(1);
    expect(host.releaseTile).toHaveBeenCalledOnce();
  });

  it('goes on from where a flight just cut short was painted, its growth too, and only just after', () => {
    const { card, area, root } = scene(200, 0);
    const flight = new TileFlight(host);
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    flight.fly(1, '2026-03-17', area, card, [area], root);
    last(animations)!.progress = 0.5;
    flight.land(1, destination(card, 65, 240, true, 30), 100, 'ease');
    last(animations)!.progress = 0.5;
    flight.capture();
    flight.drop();
    expect(root.querySelector('.tile-flight')).toBeNull();
    now.mockReturnValue(1030);
    flight.fly(2, '2026-03-17', area, card, [area], root);
    // Where it was, at the scale it had, growing on from there.
    expect(painted(frameIn(root))).toMatchObject({ x: 65, y: 220, sx: 0.5 });
    expect(last(animations)!.keyframes[0].transform).toBe('scale(0.5, 0.5)');
    flight.capture();
    flight.drop();
    now.mockReturnValue(1200);
    flight.fly(3, '2026-03-17', area, card, [area], root);
    expect(painted(frameIn(root))).toMatchObject({ x: 65, y: 200, sx: 0 });
  });
});

describe('a flight given up on', () => {
  it.each([
    [0.3, 1, 1],
    [0.6, 1, 1],
    [1, 1, 1],
    [0.3, 0, 0.4],
    [0.7, 0.2, 0.75],
  ])(
    'keeps its clip still and its size as it shrinks from the scale it had, cut at %s, growing from %s at %s',
    async (cut, scale, grown) => {
      // Its middle 95 px down: the content's top edge, at 100, cuts across it all the way down.
      const { card, area, root } = scene(95, scale);
      const flight = new TileFlight(host);
      flight.fly(1, '2026-03-17', area, card, [area], root);
      const growth = scale < 1 ? last(animations)! : null;
      if (growth) growth.progress = (grown - scale) / (1 - scale);
      const clip = frameIn(root).style.clipPath;
      flight.land(1, destination(card, 65, 155, true, 30), 160, 'ease');
      last(animations)!.progress = cut;
      const flown = painted(frameIn(root));
      expect(flown.sx).toBeCloseTo(grown);
      const font = faceIn(frameIn(root)).style.cssText;
      expect(flight.abort(card)).toBe(true);
      expect(root.querySelector('.tile-flight')).toBeNull();
      expect(growth?.canceled ?? true).toBe(true);
      const holder = card.querySelector<HTMLElement>(':scope > .tile-holder')!;
      const face = faceIn(holder);
      const shrink = last(animations)!;
      expect(shrink.on).toBe(face);
      expect(shrink.options).toMatchObject({ duration: TILE_SHRINK.duration });
      // Laid out at the size it was copied at, the copied type and paint unchanged.
      expect(
        [holder.firstElementChild as HTMLElement].map((b) => [b.style.width, b.style.height]),
      ).toEqual([['30px', '30px']]);
      expect(face.style.cssText.replace(/transform: [^;]*;/, '')).toBe(
        font.replace(/transform: [^;]*;/, ''),
      );
      const frames = [0, 0.25, 0.5, 0.75, 1].map((progress) => {
        shrink.progress = progress;
        return { clip: holder.style.clipPath, frame: holder.style.cssText, ...painted(holder) };
      });
      // The last frame of the flight is the first of the shrink: center, size, scale and clip.
      expect(frames[0].clip).toBe(clip);
      expect(Math.abs(frames[0].x - flown.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(frames[0].y - flown.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(frames[0].sx - flown.sx)).toBeLessThanOrEqual(0.02);
      for (const each of frames) {
        // The frame never moves, scales or clips anew; the tile shrinks about its own middle.
        expect(each.clip).toBe(clip);
        expect(each.frame).toBe(frames[0].frame);
        expect([each.x, each.y, each.width]).toEqual([frames[0].x, frames[0].y, 30]);
      }
      const scales = frames.map((each) => each.sx);
      expect(scales).toEqual([...scales].sort((a, b) => b - a));
      expect(last(scales)).toBe(0);
      expect(animations.some((each) => each.on === holder)).toBe(false);
      // The holder keeps the day held, whatever the motion does meanwhile.
      flight.drop();
      expect(host.releaseTile).not.toHaveBeenCalled();
      expect(flight.holds).toBe(true);
      expect(flight.heldDay).toBe('2026-03-17');
      await shrink.finish();
      expect(card.querySelector('.tile-holder')).toBeNull();
      expect(host.releaseTile).toHaveBeenCalledExactlyOnceWith('2026-03-17');
    },
  );

  it('ends at once for the next motion, and its own late end then lets go of nothing', async () => {
    const { card, area, root } = scene(95);
    const idle = vi.fn();
    const flight = new TileFlight({ ...host, idle });
    flight.fly(1, '2026-03-17', area, card, [area], root);
    flight.abort(card);
    const shrink = last(animations)!;
    flight.dropDetached();
    expect(shrink.canceled).toBe(true);
    expect(card.querySelector('.tile-holder')).toBeNull();
    expect(host.releaseTile).toHaveBeenCalledOnce();
    expect(idle).toHaveBeenCalledOnce();
    // A newer holder for the same day is not the old one's to end.
    flight.fly(2, '2026-03-17', area, card, [area], root);
    flight.abort(card);
    await shrink.finish();
    expect(card.querySelector('.tile-holder')).not.toBeNull();
    expect(host.releaseTile).toHaveBeenCalledOnce();
  });
});
