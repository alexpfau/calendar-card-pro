/**
 * The selected day's tile on its way between Month and the week over a day (backlog item 1077). The
 * copies `MonthDayMotion` moves fade as they go and come, and a tile among them would fade with them; so
 * the tile flies by itself, over them, from the number it stood on to the one it goes to, and hands over
 * to the tile drawn there in the task that ends the motion. Meanwhile the day's tiles are held: hidden
 * wherever the card draws them (`DayTile.drawing`).
 *
 * Its frame, which holds the clip, stands still while the tile in it moves and scales, as a copy's pane
 * does, so the clip never moves or scales with the tile. The tile is a box, which
 * goes from the number it stood on to the one it goes to at that number's size, and a face in it, which
 * paints it and grows or shrinks about its middle: apart, so a tile still growing as it sets out goes on
 * growing wherever it goes, and one frozen keeps both as they were painted.
 *
 * Who owns a flight is the caller's: each call names the run it is for, and a run that is no longer
 * current does nothing. A flight whose motion gave up waiting for its next draw is frozen where it was
 * painted, handed to a holder on the card that shrinks it there, and outlives the motion; `dropDetached`
 * ends that holder at once.
 */

import { SELECTED_TILE, TILE_GROW, TILE_SHRINK } from './day-tile';

/** What the flight asks of the card. */
export interface TileFlightHost {
  holdTile(key: string): void;
  releaseTile(key: string): void;
  /** A holder is gone, by its own end or another's. */
  idle?(): void;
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

/** Whether a day other than one is drawn selected, and that one is not. */
export function selectedElsewhere(root: ParentNode | undefined, key: string): boolean {
  const days = [...(root?.querySelectorAll<HTMLElement>(SELECTED_TILE) ?? [])].map(
    (tile) => tile.dataset.day,
  );
  return days.length > 0 && !days.includes(key);
}

/** The tiles drawn for a day, by its key. */
export function tilesOf(root: ParentNode | undefined | null, key: string): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>('.day-tile[data-day]') ?? [])].filter(
    (tile) => tile.dataset.day === key,
  );
}

/** The scale a transform draws at, as `getComputedStyle` gives it, a running animation included. */
function scaleOf(transform: string): { sx: number; sy: number } {
  const values = matrixOf(transform);
  if (!values) return { sx: 1, sy: 1 };
  const [a, b, c, d] = values;
  return { sx: Math.hypot(a, b), sy: Math.hypot(c, d) };
}

/** A computed 2D transform's six values, or null where it is none or not a matrix. */
function matrixOf(transform: string): number[] | null {
  const values = /^matrix\(([^)]*)\)$/.exec(transform)?.[1].split(',').map(Number);
  return values && values.length === 6 && !values.some(Number.isNaN) ? values : null;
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

/**
 * What puts a tile's box where a pose has it, from the place and size it is laid out at: its middle
 * and its size. The scale it grows or shrinks by is its face's (`faceAt`), not this.
 */
function transformTo(from: TilePose, to: TilePose): string {
  const [rx, ry] = [to.width / from.width || 0, to.height / from.height || 0];
  return `translate(${to.x - from.x}px, ${to.y - from.y}px) translate(-50%, -50%) scale(${rx}, ${ry})`;
}

/** The scale a tile's face is drawn at, about its middle: its growth, from a dot to its size. */
function faceAt(pose: TilePose): string {
  return `scale(${pose.sx}, ${pose.sy})`;
}

/** A face at least this large has grown: it is not grown again. */
const GROWN = 0.999;

/** An element's box on the card, from the card's inner corner. */
function boxOf(element: Element, origin: { left: number; top: number }): CardBox {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return {
    left: left - origin.left,
    top: top - origin.top,
    right: right - origin.left,
    bottom: bottom - origin.top,
  };
}

/** A clip, frozen, as the frame of a tile holds it. */
function insetOf({ left, top, right, bottom }: CardBox, width: number, height: number): string {
  return `inset(${top}px ${width - right}px ${height - bottom}px ${left}px)`;
}

/** A tile on its way: the frame that clips it, its box, which moves, and its face, which grows. */
interface Built {
  readonly frame: HTMLElement;
  readonly tile: HTMLElement;
  readonly face: HTMLElement;
}

/**
 * Builds a tile laid out as it is at its source, inside a frame of the card's size that clips it, and
 * draws it in a pose. All inline: it paints the same in the motion's root and on the card, and in forced
 * colors keeps the system's pair it was read in.
 */
function build(
  source: { readonly numeral: string; readonly paint: ReadonlyMap<string, string> },
  laid: TilePose,
  pose: TilePose,
  clip: CardBox,
  size: { width: number; height: number },
): Built {
  const frame = document.createElement('div');
  frame.className = 'tile-flight';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:absolute;left:0;top:0;width:${size.width}px;height:${size.height}px;margin:0;padding:0;pointer-events:none;z-index:2;clip-path:${insetOf(clip, size.width, size.height)}`;
  const tile = document.createElement('div');
  tile.style.cssText = `position:absolute;left:${laid.x}px;top:${laid.y}px;width:${laid.width}px;height:${laid.height}px;box-sizing:border-box;margin:0;padding:0;will-change:transform`;
  const face = document.createElement('div');
  face.textContent = source.numeral;
  face.style.cssText = `position:absolute;inset:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;margin:0;padding:0;line-height:1;white-space:pre;forced-color-adjust:none;will-change:transform`;
  for (const [name, value] of source.paint) face.style.setProperty(name, value);
  tile.style.transform = transformTo(laid, pose);
  face.style.transform = faceAt(pose);
  tile.append(face);
  frame.append(tile);
  return { frame, tile, face };
}

/** One card's tile, between Month and the week over a day. */
export class TileFlight {
  constructor(private readonly _host: TileFlightHost) {}

  /** The flight under way: its frame, box and face, its day and the run it is for. */
  private _built: Built | null = null;
  private _day: string | null = null;
  private _run = -1;
  /** Where its box is laid out. */
  private _from: TilePose | null = null;
  private _clip: CardBox | null = null;
  private _size = { width: 0, height: 0 };
  private _source: { numeral: string; paint: Map<string, string> } | null = null;

  /** What moves its box, and what grows its face: apart, so neither restarts the other. */
  private _motion: Animation | null = null;
  private _grow: Animation | null = null;

  /** Whether the flight is shrinking where it is, with nowhere to land. */
  private _shrinks = false;

  /** A flight cut short, which the next may go on from. */
  private _carried: Carried | null = null;

  /** A frozen flight on the card, shrinking: what owns it, its shrink, and the hold it keeps. */
  private _holder: {
    readonly frame: HTMLElement;
    readonly day: string;
    readonly shrink: Animation;
  } | null = null;
  private _holderGen = 0;

  /** The day it flies for, if any. */
  get day(): string | null {
    return this._day;
  }

  /** The day a holder on the card keeps held, if any. */
  get heldDay(): string | null {
    return this._holder?.day ?? null;
  }

  /**
   * Sets out: takes the day's tile from where it is painted, or from a flight just cut short, and holds
   * the day's tiles. A tile not grown yet, as on a day opened that was not the one selected, grows from
   * here, as the press opens it, and goes on growing wherever its box goes; one grown already does not
   * grow again.
   *
   * @param run - The run it is for
   * @param key - The day's key
   * @param from - Where its tiles are drawn now
   * @param card - The card, whose inner corner places it
   * @param clipTo - What clips it, as one box around all of them: the card's content, and the week over
   *   a day where it sets out from that, which is drawn above the content
   * @param holder - Where it is put: the motion's root
   * @returns Whether it set out, which it does only where the day's tile is drawn, or was flying
   */
  fly(
    run: number,
    key: string,
    from: ParentNode,
    card: HTMLElement,
    clipTo: ReadonlyArray<HTMLElement>,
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
    const laid = poseOf(live, origin);
    const pose = goesOn?.pose ?? laid;
    const style = getComputedStyle(live);
    const paint = new Map<string, string>(
      PAINT.map((name) => [name, style.getPropertyValue(name)]),
    );
    const corner = style.getPropertyValue('corner-shape');
    if (corner) paint.set('corner-shape', corner);
    const boxes = clipTo.map((each) => each.getBoundingClientRect());
    this._clip = {
      left: Math.min(...boxes.map(({ left }) => left)) - origin.left,
      top: Math.min(...boxes.map(({ top }) => top)) - origin.top,
      right: Math.max(...boxes.map(({ right }) => right)) - origin.left,
      bottom: Math.max(...boxes.map(({ bottom }) => bottom)) - origin.top,
    };
    this._size = { width: card.clientWidth, height: card.clientHeight };
    this._source = { numeral: live.dataset.n ?? live.textContent ?? '', paint };
    this._from = laid;
    this._day = key;
    this._run = run;
    this._built = build(this._source, laid, pose, this._clip, this._size);
    this._host.holdTile(key);
    holder.append(this._built.frame);
    if (pose.sx < GROWN || pose.sy < GROWN) this._growFrom(pose);
    return true;
  }

  /**
   * Lands on the day's tile where the card has drawn it, read with the motion's own reads: its box goes
   * there from where it is painted, and its face goes on with the scale it has, or shrinks as it
   * arrives where the day is not drawn selected, as Full Month draws none. Where that is not to be seen,
   * it shrinks where it is instead and lets go of the day once it is gone.
   *
   * @param run - The run it is for
   * @param to - Where the card has drawn what comes
   * @param duration - How long it flies, as the dates do
   * @param easing - How it flies
   * @param startTime - Where on the document's timeline it sets out, with the motion it flies over
   */
  land(
    run: number,
    to: ParentNode | null,
    duration: number,
    easing: string,
    startTime?: number,
  ): void {
    const [built, from, key, clip] = [this._built, this._from, this._day, this._clip];
    if (run !== this._run || !built || !from || !key || !clip) return;
    const target = to && tilesOf(to, key).find((each) => each.offsetWidth > 0);
    const origin = this._originNow();
    const pose = target && origin ? poseOf(target, origin) : null;
    // Seen where the other end draws it: its own box, which need not lie inside the one it set out in,
    // as the Day List's weeks sit above the Day's content, under its way back.
    const box = to instanceof Element && origin ? boxOf(to, origin) : clip;
    const inView =
      pose &&
      pose.x >= box.left &&
      pose.x <= box.right &&
      pose.y >= box.top &&
      pose.y <= box.bottom;
    const now = this._painted();
    if (!pose || !inView) {
      this._shrinkHere(run, now);
      return;
    }
    if (box !== clip && this._size) {
      const both = {
        left: Math.min(clip.left, box.left),
        top: Math.min(clip.top, box.top),
        right: Math.max(clip.right, box.right),
        bottom: Math.max(clip.bottom, box.bottom),
      };
      this._clip = both;
      built.frame.style.clipPath = insetOf(both, this._size.width, this._size.height);
    }
    this._motion?.cancel();
    this._motion = built.tile.animate(
      [{ transform: transformTo(from, now) }, { transform: transformTo(from, pose) }],
      { duration, easing, fill: 'forwards' },
    );
    if (startTime !== undefined) this._motion.startTime = startTime;
    if (target && !target.matches(SELECTED_TILE)) {
      // The tile there is drawn at a dot, so the face is at one when the flight hands over to it.
      this._grow?.cancel();
      this._grow = built.face.animate([{ transform: faceAt(now) }, { transform: 'scale(0, 0)' }], {
        ...TILE_SHRINK,
        delay: Math.max(0, duration - TILE_SHRINK.duration),
        fill: 'both',
      });
      if (startTime !== undefined) this._grow.startTime = startTime;
      return;
    }
    // A face not grown, and no longer growing, grows on the way, as the tile there is grown.
    if (!this._grow && (now.sx < GROWN || now.sy < GROWN)) this._growFrom(now);
  }

  /**
   * Hands over to the tile drawn where it landed, in the task that ends the motion: the day's tiles show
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
   * Keeps where a flight is painted for the next to go on from, as the motion ends: called first, before
   * anything is taken away.
   */
  capture(): void {
    const day = this._day;
    if (!this._built || !day || this._shrinks) return;
    this._carried = { day, pose: this._painted(), at: performance.now() };
  }

  /**
   * Holds the flight where it is painted, as the motion it flies over turns around: it stays on the
   * card, its day held, until `land` sends it on from there to the other end.
   *
   * @param run - The run it is for: another's does nothing
   */
  freeze(run: number): void {
    if (run !== this._run || !this._built || !this._from) return;
    const now = this._painted();
    // A shrink in place stops where it is too: canceled, it no longer lets go of the day, and the
    // flight goes on from that scale, growing again on the way should it land on a tile.
    this._motion?.cancel();
    this._grow?.cancel();
    this._motion = this._grow = null;
    this._shrinks = false;
    this._built.tile.style.transform = transformTo(this._from, now);
    this._built.face.style.transform = faceAt(now);
  }

  /**
   * Gives up on a draw that never came: freezes the tile where it is painted, its box and its face as
   * they are, puts it on the card in a holder of its own that shrinks its face there from the scale it
   * had, and keeps the day's tiles held till it is gone. Whatever ends the motion afterwards no longer
   * touches it; only `dropDetached` does.
   *
   * @param card - The card
   * @returns Whether there was a flight to freeze
   */
  abort(card: HTMLElement): boolean {
    const [day, source, clip, from] = [this._day, this._source, this._clip, this._from];
    if (!this._built || !day || !source || !clip || !from || this._shrinks) return false;
    // The one read: where it is painted, the running motions included.
    const pose = this._painted();
    this.dropDetached();
    // Laid out as the flight was, at the size and type it was copied at, drawn at the same transforms.
    const { frame, face } = build(source, from, pose, clip, this._size);
    frame.classList.add('tile-holder');
    card.append(frame);
    this._host.holdTile(day);
    // The hold is the holder's now: the flight goes without letting go of it.
    this._remove();
    const owner = ++this._holderGen;
    const shrink = face.animate([{ transform: faceAt(pose) }, { transform: 'scale(0, 0)' }], {
      ...TILE_SHRINK,
      fill: 'forwards',
    });
    this._holder = { frame, day, shrink };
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
    holder.shrink.cancel();
    holder.frame.remove();
    this._host.releaseTile(holder.day);
    this._host.idle?.();
  }

  /** Takes the flight away with the motion, and lets go of the day it held. A holder stays. */
  drop(): void {
    const day = this._day;
    this._remove();
    if (day && this._holder?.day !== day) this._host.releaseTile(day);
  }

  /**
   * The motions that end where the flight lands, or where its shrink in place ends, which the motion
   * it flies over waits for with the rest: a shrink is over, and its day let go of, before that motion
   * completes; and a tile still growing has grown.
   */
  get finished(): Promise<unknown> | null {
    const motions = [this._motion, this._grow].filter((each) => each !== null);
    if (!motions.length) return null;
    const all = Promise.all(motions.map((each) => each.finished));
    // A motion canceled is the flight's end, which settles it otherwise; not an error unread.
    all.catch(() => undefined);
    return all;
  }

  /** Whether a holder shrinks on the card. */
  get holds(): boolean {
    return this._holder !== null;
  }

  private _remove(): void {
    this._motion?.cancel();
    this._grow?.cancel();
    this._built?.frame.remove();
    this._built = this._from = this._clip = this._source = null;
    this._motion = this._grow = null;
    this._day = null;
    this._shrinks = false;
  }

  /** Grows the face from a scale to its size, as a tile grows when its day is picked. */
  private _growFrom(pose: TilePose): void {
    const face = this._built!.face;
    this._grow?.cancel();
    this._grow = face.animate([{ transform: faceAt(pose) }, { transform: 'scale(1, 1)' }], {
      ...TILE_GROW,
      fill: 'forwards',
    });
  }

  /**
   * Where the tile is painted now, from what draws it rather than from a read of the screen: its box's
   * middle and size from the box's transform, its scale from its face's.
   */
  private _painted(): TilePose {
    const [{ tile, face }, from] = [this._built!, this._from!];
    const box = matrixOf(getComputedStyle(tile).transform);
    const grown = scaleOf(getComputedStyle(face).transform);
    if (!box) return { ...from, ...grown };
    const [a, b, c, d, e, f] = box;
    // Drawn about its middle, the matrix's move is the flight's less half the laid-out size, whatever
    // the scale (`transformTo`).
    return {
      x: from.x + e + from.width / 2,
      y: from.y + f + from.height / 2,
      width: from.width * Math.hypot(a, b),
      height: from.height * Math.hypot(c, d),
      ...grown,
    };
  }

  /** The card's inner corner, measured from the frame, which stands at it. */
  private _originNow(): { left: number; top: number } | null {
    const frame = this._built?.frame;
    if (!frame) return null;
    const { left, top } = frame.getBoundingClientRect();
    return { left, top };
  }

  /**
   * Shrinks where it is, as nothing is there to land on, and lets go of the day once it is gone: its
   * box stays where it is painted, and its face shrinks from the scale it has.
   */
  private _shrinkHere(run: number, now: TilePose): void {
    const [{ tile, face }, from, day] = [this._built!, this._from!, this._day!];
    this._motion?.cancel();
    this._grow?.cancel();
    this._grow = null;
    tile.style.transform = transformTo(from, now);
    face.style.transform = faceAt(now);
    this._shrinks = true;
    this._motion = face.animate([{ transform: faceAt(now) }, { transform: 'scale(0, 0)' }], {
      ...TILE_SHRINK,
      fill: 'forwards',
    });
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
