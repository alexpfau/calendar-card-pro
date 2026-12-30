/**
 * The selected day's tile on its way between Month and the week over a day (backlog item 1077). The
 * copies `GapMotion` moves fade as they go and come, and a tile among them would fade with them; so the
 * tile flies by itself, over them, from the number it stood on to the one it goes to, and hands over to
 * the tile drawn there in the task that ends the gap. Meanwhile the day's tiles are held: hidden wherever
 * the card draws them (`DayTile.drawing`).
 *
 * Its frame, which holds the clip, stands still while the tile in it moves and scales, as a copy's pane
 * does in `GapMotion._copy`, so the clip never moves or scales with the tile.
 *
 * Who owns a flight is the caller's: each call names the run it is for, and a run that is no longer
 * current does nothing. A flight the gap gave up waiting for its next draw is frozen where it was
 * painted, handed to a holder on the card that shrinks it there, and outlives the gap; `dropDetached`
 * ends that holder at once.
 */

import { TILE_SHRINK } from './day-tile';

/** What the flight asks of the card. */
export interface TileFlightHost {
  holdTile(key: string): void;
  releaseTile(key: string): void;
}

/** Where a tile is painted, on its card: its middle, its size as laid out and the scale it is drawn at. */
export interface TilePose {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly sx: number;
  readonly sy: number;
}

/** A rectangle on the card. */
export interface CardBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A flight cut short, which the next one may go on from. */
export interface Carried {
  readonly day: string;
  readonly pose: TilePose;
  readonly at: number;
}

/** How long a cut flight may wait for the next to go on from it: the frame after. */
const CARRIED_FOR = 50;

/** What a tile's paint takes along: its fill, its ink and the shape and type of its number. */
const PAINT = [
  'background-color',
  'background-image',
  'color',
  'border-radius',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'font-variant-numeric',
] as const;

/** The tiles drawn for a day, by its key. */
export function tilesOf(root: ParentNode | undefined | null, key: string): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>('.day-tile[data-day]') ?? [])].filter(
    (tile) => tile.dataset.day === key,
  );
}

/** The scale a transform draws at, as `getComputedStyle` gives it, a running animation included. */
function scaleOf(transform: string): { sx: number; sy: number } {
  const values = /^matrix\(([^)]*)\)$/.exec(transform)?.[1].split(',').map(Number);
  if (!values || values.length !== 6 || values.some(Number.isNaN)) return { sx: 1, sy: 1 };
  const [a, b, c, d] = values;
  return { sx: Math.hypot(a, b), sy: Math.hypot(c, d) };
}

/**
 * Where a tile is painted on its card.
 *
 * @param tile - The tile
 * @param origin - The card's inner corner on the screen
 * @returns Its pose, read from its box and the transform it is drawn with
 */
export function poseOf(tile: HTMLElement, origin: { left: number; top: number }): TilePose {
  const { left, top, right, bottom } = tile.getBoundingClientRect();
  return {
    x: (left + right) / 2 - origin.left,
    y: (top + bottom) / 2 - origin.top,
    width: tile.offsetWidth,
    height: tile.offsetHeight,
    ...scaleOf(getComputedStyle(tile).transform),
  };
}

/** The card's inner corner on the screen, which the layer over it and a holder on it stand from. */
export function originOf(card: HTMLElement): { left: number; top: number } {
  const { left, top } = card.getBoundingClientRect();
  return { left: left + card.clientLeft, top: top + card.clientTop };
}

/** What draws a tile in a pose, from the tile's laid-out place at the pose it set out in. */
function transformTo(from: TilePose, to: TilePose): string {
  const [sx, sy] = [(to.width * to.sx) / from.width || 0, (to.height * to.sy) / from.height || 0];
  return `translate(${to.x - from.x}px, ${to.y - from.y}px) translate(-50%, -50%) scale(${sx}, ${sy})`;
}

/** A clip, frozen, as the frame of a tile holds it. */
function insetOf({ left, top, right, bottom }: CardBox, width: number, height: number): string {
  return `inset(${top}px ${width - right}px ${height - bottom}px ${left}px)`;
}

/**
 * Builds a tile in a pose, inside a frame of the card's size that clips it. All inline: it paints the
 * same in the gap's root and on the card.
 */
function build(
  source: { readonly numeral: string; readonly paint: ReadonlyMap<string, string> },
  pose: TilePose,
  clip: CardBox,
  size: { width: number; height: number },
): { frame: HTMLElement; tile: HTMLElement } {
  const frame = document.createElement('div');
  frame.className = 'tile-flight';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:absolute;left:0;top:0;width:${size.width}px;height:${size.height}px;margin:0;padding:0;pointer-events:none;z-index:2;clip-path:${insetOf(clip, size.width, size.height)}`;
  const tile = document.createElement('div');
  tile.textContent = source.numeral;
  tile.style.cssText = `position:absolute;left:${pose.x}px;top:${pose.y}px;width:${pose.width}px;height:${pose.height}px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;margin:0;padding:0;line-height:1;white-space:pre;will-change:transform`;
  for (const [name, value] of source.paint) tile.style.setProperty(name, value);
  tile.style.transform = transformTo(pose, pose);
  frame.append(tile);
  return { frame, tile };
}

/** One card's tile, between Month and the week over a day. */
export class TileFlight {
  constructor(private readonly _host: TileFlightHost) {}

  /** The flight under way: its frame, the tile in it, its day and the run it is for. */
  private _frame: HTMLElement | null = null;
  private _tile: HTMLElement | null = null;
  private _day: string | null = null;
  private _run = -1;
  private _from: TilePose | null = null;
  private _clip: CardBox | null = null;
  private _size = { width: 0, height: 0 };
  private _source: { numeral: string; paint: Map<string, string> } | null = null;
  private _motion: Animation | null = null;

  /** Whether the flight is shrinking where it is, with nowhere to land. */
  private _shrinks = false;

  /** A flight cut short, which the next may go on from. */
  private _carried: Carried | null = null;

  /** A frozen flight on the card, shrinking: what owns it, and the hold it keeps. */
  private _holder: { readonly frame: HTMLElement; readonly day: string } | null = null;
  private _holderGen = 0;

  /** The day it flies for, if any. */
  get day(): string | null {
    return this._day;
  }

  /**
   * The motion that ends where the flight lands, or where its shrink in place ends, which the gap
   * waits for with the rest: a shrink is over, and its day let go of, before the gap completes.
   */
  get finished(): Promise<Animation> | null {
    return this._motion?.finished ?? null;
  }

  /**
   * Sets out: takes the day's tile from where it is painted, or from a flight just cut short, and holds
   * the day's tiles. It flies nowhere yet.
   *
   * @param run - The run it is for
   * @param key - The day's key
   * @param from - Where its tiles are drawn now
   * @param card - The card, whose inner corner places it
   * @param area - What clips it: the card's content
   * @param holder - Where it is put: the gap's root
   * @returns Whether it set out, which it does only where the day's tile is drawn, or was flying
   */
  fly(
    run: number,
    key: string,
    from: ParentNode,
    card: HTMLElement,
    area: HTMLElement,
    holder: ParentNode,
  ): boolean {
    this.drop();
    const carried = this._carried;
    this._carried = null;
    const goesOn =
      carried && carried.day === key && performance.now() - carried.at <= CARRIED_FOR
        ? carried
        : null;
    const live = tilesOf(from, key).find((tile) => tile.offsetWidth > 0);
    if (!live) return false;
    // All read at once, before anything is written.
    const origin = originOf(card);
    const pose = goesOn?.pose ?? poseOf(live, origin);
    const style = getComputedStyle(live);
    const paint = new Map<string, string>(
      PAINT.map((name) => [name, style.getPropertyValue(name)]),
    );
    const corner = style.getPropertyValue('corner-shape');
    if (corner) paint.set('corner-shape', corner);
    const { left, top, right, bottom } = area.getBoundingClientRect();
    this._clip = {
      left: left - origin.left,
      top: top - origin.top,
      right: right - origin.left,
      bottom: bottom - origin.top,
    };
    this._size = { width: card.clientWidth, height: card.clientHeight };
    this._source = { numeral: live.dataset.n ?? live.textContent ?? '', paint };
    this._from = pose;
    this._day = key;
    this._run = run;
    const { frame, tile } = build(this._source, pose, this._clip, this._size);
    this._frame = frame;
    this._tile = tile;
    this._host.holdTile(key);
    holder.append(frame);
    return true;
  }

  /**
   * Goes with what the tile stands in while the card works out what comes: up or down with its week.
   *
   * @param by - How far, in pixels
   * @param options - As the week goes
   */
  shift(by: number, options: KeyframeAnimationOptions): void {
    const [tile, from] = [this._tile, this._from];
    if (!tile || !from || !by) return;
    this._motion?.cancel();
    this._motion = tile.animate(
      [
        { transform: transformTo(from, from) },
        { transform: transformTo(from, { ...from, y: from.y + by }) },
      ],
      { ...options, fill: 'forwards' },
    );
  }

  /**
   * Lands on the day's tile where the card has drawn it, read with the gap's own reads. Where that is
   * not to be seen, it shrinks where it is instead and lets go of the day once it is gone.
   *
   * @param run - The run it is for
   * @param to - Where the card has drawn what comes
   * @param duration - How long it flies, as the dates do
   * @param easing - How it flies
   */
  land(run: number, to: ParentNode | null, duration: number, easing: string): void {
    const [tile, from, key, clip] = [this._tile, this._from, this._day, this._clip];
    if (run !== this._run || !tile || !from || !key || !clip || !this._frame) return;
    const target = to && tilesOf(to, key).find((each) => each.offsetWidth > 0);
    const origin = this._originNow();
    const pose = target && origin ? poseOf(target, origin) : null;
    const inView =
      pose &&
      pose.x >= clip.left &&
      pose.x <= clip.right &&
      pose.y >= clip.top &&
      pose.y <= clip.bottom;
    const now = this._painted();
    this._motion?.cancel();
    if (!pose || !inView) {
      this._shrinkHere(run, now);
      return;
    }
    this._motion = tile.animate(
      [{ transform: transformTo(from, now) }, { transform: transformTo(from, pose) }],
      { duration, easing, fill: 'forwards' },
    );
  }

  /**
   * Hands over to the tile drawn where it landed, in the task that ends the gap: the day's tiles show
   * again, at the scale they are drawn at, and the flight goes, with no frame between.
   *
   * @param run - The run it is for: another's does nothing
   */
  complete(run: number): void {
    if (run !== this._run || !this._day || this._shrinks) return;
    const day = this._day;
    this._remove();
    this._host.releaseTile(day);
  }

  /**
   * Keeps where a flight is painted for the next to go on from, as the gap ends: called first in
   * `GapMotion.end`, before anything is taken away.
   */
  capture(): void {
    const [tile, day] = [this._tile, this._day];
    if (!tile || !day || this._shrinks) return;
    this._carried = { day, pose: this._painted(), at: performance.now() };
  }

  /**
   * Gives up on a draw that never came: freezes the tile where it is painted, puts it on the card in a
   * holder of its own that shrinks it there and keeps the day's tiles held till it is gone. Whatever
   * ends the gap afterwards no longer touches it.
   *
   * @param card - The card
   * @returns Whether there was a flight to freeze
   */
  abort(card: HTMLElement): boolean {
    const [day, source, clip] = [this._day, this._source, this._clip];
    if (!this._tile || !day || !source || !clip || this._shrinks) return false;
    // The one read: where it is painted, the running motion included.
    const pose = this._painted();
    this.dropDetached();
    const frozen = { ...pose, width: pose.width * pose.sx, height: pose.height * pose.sy };
    const still = { ...frozen, sx: 1, sy: 1 };
    const { frame, tile } = build(source, still, clip, this._size);
    frame.classList.add('tile-holder');
    card.append(frame);
    this._host.holdTile(day);
    // The hold is the holder's now: the flight goes without letting go of it.
    this._remove();
    const owner = ++this._holderGen;
    this._holder = { frame, day };
    const shrink = tile.animate(
      [
        { transform: transformTo(still, still) },
        { transform: transformTo(still, { ...still, sx: 0, sy: 0 }) },
      ],
      { ...TILE_SHRINK, fill: 'forwards' },
    );
    void shrink.finished.then(
      () => {
        if (this._holderGen === owner) this.dropDetached();
      },
      () => undefined,
    );
    return true;
  }

  /** Ends a holder at once, wherever its shrink is, and lets go of its day. */
  dropDetached(): void {
    this._holderGen += 1;
    const holder = this._holder;
    this._holder = null;
    if (!holder) return;
    holder.frame.remove();
    this._host.releaseTile(holder.day);
  }

  /** Takes the flight away with the gap, and lets go of the day it held. A holder stays. */
  drop(): void {
    const day = this._day;
    this._remove();
    if (day && this._holder?.day !== day) this._host.releaseTile(day);
  }

  /** Whether a holder shrinks on the card. */
  get holds(): boolean {
    return this._holder !== null;
  }

  private _remove(): void {
    this._motion?.cancel();
    this._frame?.remove();
    this._frame = this._tile = this._from = this._clip = this._source = null;
    this._motion = null;
    this._day = null;
    this._shrinks = false;
  }

  /** Where the tile is painted now, from what draws it rather than from a read of the screen. */
  private _painted(): TilePose {
    const [tile, from] = [this._tile!, this._from!];
    const transform = getComputedStyle(tile).transform;
    const values = /^matrix\(([^)]*)\)$/.exec(transform)?.[1].split(',').map(Number);
    if (!values || values.length !== 6 || values.some(Number.isNaN)) return from;
    const [a, b, c, d, e, f] = values;
    // Drawn about its middle, the matrix's move is the flight's less half the laid-out size, whatever
    // the scale (`transformTo`).
    return {
      ...from,
      x: from.x + e + from.width / 2,
      y: from.y + f + from.height / 2,
      sx: Math.hypot(a, b),
      sy: Math.hypot(c, d),
    };
  }

  /** The card's inner corner, measured from the frame, which stands at it. */
  private _originNow(): { left: number; top: number } | null {
    const frame = this._frame;
    if (!frame) return null;
    const { left, top } = frame.getBoundingClientRect();
    return { left, top };
  }

  /** Shrinks where it is, as nothing is there to land on, and lets go of the day once it is gone. */
  private _shrinkHere(run: number, now: TilePose): void {
    const [tile, from, day] = [this._tile!, this._from!, this._day!];
    this._shrinks = true;
    this._motion = tile.animate(
      [
        { transform: transformTo(from, now) },
        { transform: transformTo(from, { ...now, sx: 0, sy: 0 }) },
      ],
      { ...TILE_SHRINK, fill: 'forwards' },
    );
    void this._motion.finished.then(
      () => {
        if (this._run !== run || this._day !== day) return;
        this._remove();
        this._host.releaseTile(day);
      },
      () => undefined,
    );
  }
}
