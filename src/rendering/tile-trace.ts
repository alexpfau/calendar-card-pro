/**
 * The trace a scroll through days leaves on the weeks (backlog items 1084, 1118 and 1136): each day it goes
 * past lights up and shrinks again, one after another, as on a phone's calendar. A tile grows for as long as
 * the scroll is on its day and turns from there, so the faster the scroll, the smaller the tiles.
 *
 * A tile never has more than one effect, which holds its whole course. Safari drops an effect that lies under
 * another one before that has begun, and shows the tile as neither has it: dark, in the middle of its growth.
 * So what comes next for a tile is written into the effect it has, which goes on by the same clock.
 *
 * The stylesheet grows and shrinks a tile as its day is selected or not (`styles/month.ts`), which is all
 * there is for a draw; what is played here goes over that, and ends where it does.
 */

import { TILE_GROWS, TILE_REST, TILE_SHRINKS } from './day-tile';
import { staysStill } from '../utils/switch-motion';

/** A frame of the screen, in milliseconds. */
const FRAME = 1000 / 60;

/**
 * How long a day passed is the one the scroll is on, in milliseconds. Less than a frame would show nothing of
 * it, so of days that go by faster than that, 60 a second, only some light up.
 */
const ON = { least: FRAME, most: 45 } as const;

/**
 * How long after the scroll has come to a day, in milliseconds, that lights up at the latest, and is there in
 * full: no day passed before it has it wait for longer. A page that needs longer for a frame shows it then.
 */
const COMES = { lights: 100, full: 200 } as const;

/** The most the page's own work for a frame counts for, and a draw waits for one, in milliseconds. */
const WAITS_MOST = 180;

/** How many frames Safari needs to take a motion over from the page: a draw sooner holds it up until it is over. */
const TAKES_OVER = 4;

/** What counts as at once: two places of a course are never at the same time. */
const AT_ONCE = 1;

/** How much of a course that is played is kept, as somebody goes back and forth between two days. */
const KEEPS = 300;

/** How long a tile stays where its course ends, until the stylesheet has it there. */
const STAYS = 100;

/**
 * Runs something once the next frame is on its way to the screen, with all a page does for it done.
 *
 * @param then - What to run
 * @param frames - How many frames to let go by
 * @returns What calls it off
 */
function afterFrame(then: () => void, frames = 1): () => void {
  let isDone = false;
  const cancel = (): void => {
    isDone = true;
    clearTimeout(late);
  };
  const done = (): void => {
    if (isDone) return;
    cancel();
    then();
  };
  // A page out of sight gets no frame.
  const late = setTimeout(done, WAITS_MOST);
  const next = (left: number): void => {
    requestAnimationFrame(() => {
      if (!isDone) setTimeout(() => (left > 1 ? next(left - 1) : done()));
    });
  };
  next(frames);
  return cancel;
}

/** A place a tile's course goes through, evenly from one to the next. */
interface Place {
  /** When, in milliseconds after the course began. */
  readonly at: number;
  /** Its size, and how clear it is, each of the full. */
  readonly size: number;
  readonly ink: number;
}

type Stand = Omit<Place, 'at'>;

/** A tile's course, and what plays it. */
interface Course {
  readonly motion: Animation;
  /** When it began, by the page's clock. */
  readonly began: number;
  places: Place[];
  /** When it comes out of the dark, by the page's clock. */
  lights: number;
}

/** The size of a tile that is so much there. */
const sizeOf = (ink: number): number => TILE_REST + (1 - TILE_REST) * ink;

const FULL = { size: 1, ink: 1 } as const;
const GONE = { size: TILE_REST, ink: 0 } as const;

/** Where a course ends. */
const endOf = (places: ReadonlyArray<Place>): Place => places[places.length - 1];

/** Where a course has a tile at a time. */
function placeAt(places: ReadonlyArray<Place>, at: number): Place {
  const next = places.findIndex((place) => place.at > at);
  if (next <= 0) return { ...(next < 0 ? endOf(places) : places[0]), at };
  const [from, to] = [places[next - 1], places[next]];
  const share = (at - from.at) / (to.at - from.at);
  const mix = (a: number, b: number): number => a + (b - a) * share;
  return { at, size: mix(from.size, to.size), ink: mix(from.ink, to.ink) };
}

/** What a tile does from a time on, by where it is then and where its course has it after that. */
type Next = (on: (at: number) => Place, at: number) => Place[];

/** Grows to the full, from where it is: as the stylesheet does, or in less time where there is less left. */
const grows =
  (lasts = Infinity): Next =>
  (on, at) => {
    const from = on(at);
    const step = Math.min(FRAME, Math.max(4 * FRAME, lasts) / TILE_GROWS.length);
    const first = TILE_GROWS.findIndex((grown) => grown > from.ink || sizeOf(grown) > from.size);
    return TILE_GROWS.slice(first).map((grown, index) => ({
      at: at + (index + 1) * step,
      size: Math.max(from.size, sizeOf(grown)),
      ink: Math.max(from.ink, grown),
    }));
  };

/**
 * Turns, which shows it in full at once, however small it is, and fades. Its size goes on growing meanwhile,
 * less and less of it, as a phone's does: one that was on for a moment shrinks little and late.
 */
const turns: Next = (on, at) => [
  { ...on(at), at: at + AT_ONCE, ink: 1 },
  ...TILE_SHRINKS.map((left, index) => {
    const then = at + (index + 1) * FRAME;
    return { at: then, size: on(then).size * sizeOf(left), ink: left };
  }),
];

/** Lights up for so long, and turns. */
const passes =
  (lasts: number): Next =>
  (on, at) => {
    const grown = [on(at), ...grows()(on, at)];
    const then = (when: number): Place => placeAt(grown, when);
    const end = at + lasts;
    return [...grown.slice(1).filter((place) => place.at < end), then(end), ...turns(then, end)];
  };

const pose = ({ size, ink }: Stand): Keyframe => ({
  transform: `translate(-50%, -50%) scale(${size})`,
  opacity: ink,
});

/** A course as the browser takes it: where it is at the start and at the end, and all it goes through. */
function framesOf(places: ReadonlyArray<Place>): { frames: Keyframe[]; duration: number } {
  const duration = endOf(places).at + STAYS;
  const between = places.filter(({ at }) => at > 0);
  return {
    duration,
    frames: [
      { ...pose(placeAt(places, 0)), offset: 0 },
      ...between.map((place) => ({ ...pose(place), offset: place.at / duration })),
      { ...pose(endOf(places)), offset: 1 },
    ],
  };
}

export class TileTrace {
  /** When a scroll last came to another day, and when the tile of that sets out or has. */
  private _at = -Infinity;
  private _sets = -Infinity;
  /** Whether that was a later one. */
  private _isLater = true;
  private readonly _live = new Map<Element, Course>();
  /** How long after a scroll is heard of what it plays is on the screen. */
  private _late = FRAME;
  /** What calls off the frame waited for: of tiles setting out, and of a press. */
  private _times?: () => void;
  private _draws?: () => void;

  /** Whether a day was pressed that the card has yet to draw. */
  get presses(): boolean {
    return this._draws !== undefined;
  }

  /** Ends it all, as the weeks leave the card: a press is forgotten, and no tile goes on. */
  end(): void {
    this._times?.();
    this._draws?.();
    this._times = this._draws = undefined;
    for (const tile of [...this._live.keys()]) this._end(tile);
    this._at = this._sets = -Infinity;
  }

  /**
   * Plays what a scroll went past, as it selects another day and before the weeks mark that.
   *
   * @param tiles - The tiles of the days from the one left to the one come to, both included, in that
   *   order; null for a day that isn't drawn
   * @param isLeap - Whether the card or a key took the list there at once, rather than a hand's scroll:
   *   no day between is passed then
   */
  pass(tiles: ReadonlyArray<HTMLElement | null>, isLeap = false): void {
    const now = performance.now();
    const took = now - this._at;
    this._at = now;
    const left = tiles[0];
    const to = tiles[tiles.length - 1];
    const some = to ?? left;
    if (!some || document.hidden || staysStill(some)) return;
    const soonest = now + this._late;
    // Turned around, or away: days still to light up do not, and what is next waits for none of them.
    const isLater = left && to ? to.dataset.day! > left.dataset.day! : this._isLater;
    if (isLeap || isLater !== this._isLater) {
      for (const [tile, { lights }] of this._live) {
        if (tile !== left && lights > soonest) this._drop(tile);
      }
      this._sets = -Infinity;
    }
    this._isLater = isLater;
    // The day come to lights up a frame after the one before it turns, or the first the screen shows of it is
    // half grown. That one is on for a frame at least, and those between share the time there is.
    const latest = Math.max(soonest, now + COMES.lights - FRAME);
    let at = Math.min(latest, Math.max(soonest, this._sets + ON.least));
    if (left) this._goOn(left, FULL, at, turns);
    const between = isLeap ? 0 : tiles.length - 2;
    const room = latest - at;
    const fits = Math.floor(Math.min(took / ON.least - 1, room / ON.least) + 0.01);
    const count = Math.max(0, Math.min(between, fits));
    const on = Math.min(ON.most, Math.max(ON.least, took / (count + 1)), room / count);
    at += FRAME;
    for (let index = 1; index <= count; index++) {
      const tile = tiles[Math.round((index * (between + 1)) / (count + 1))];
      if (tile) this._goOn(tile, GONE, at, passes(on));
      at += on;
    }
    if (to) this._goOn(to, GONE, at, grows(now + COMES.full - at));
    this._sets = at;
    this._times?.();
    this._times = afterFrame(() => {
      this._times = undefined;
      const late = Math.min(WAITS_MOST, performance.now() - now);
      // One short frame says little of the next.
      this._late = Math.max(late, this._late * 0.8);
    });
  }

  /**
   * Moves the tile to a day pressed, and has the card draw once that has set out: a draw first would leave
   * nothing of it to see. A day pressed before that takes the one before it over, its draw too.
   *
   * @param tiles - The tile of the day selected so far and that of the one pressed
   * @param mark - Marks the day pressed as the selected one, which the stylesheet goes by
   * @param draw - Draws the card
   */
  press(tiles: ReadonlyArray<HTMLElement | null>, mark: () => void, draw: () => void): void {
    this._draws?.();
    this._draws = undefined;
    const some = tiles.find((tile) => tile !== null);
    if (!some || staysStill(some)) {
      draw();
      return;
    }
    this.pass(tiles, true);
    mark();
    this._draws = afterFrame(() => {
      this._draws = undefined;
      draw();
    }, TAKES_OVER);
  }

  /**
   * Has a tile go on otherwise from a time on.
   *
   * @param tile - The tile
   * @param stands - Where it is while nothing plays on it
   * @param when - From when on, by the page's clock
   * @param next - What it does then
   */
  private _goOn(tile: HTMLElement, stands: Stand, when: number, next: Next): void {
    const now = performance.now();
    const live = this._live.get(tile);
    // Through with its course, a tile stands still, and what it does next is an effect of its own.
    const isOver = !live || endOf(live.places).at <= now - live.began;
    const began = isOver ? now : live.began;
    const was = isOver ? [{ at: 0, ...stands }] : live.places;
    const at = Math.max(0, when - began);
    const on = (then: number): Place => placeAt(was, then);
    const places = [
      ...was.filter((place) => place.at < at && place.at > now - began - KEEPS),
      on(at),
      ...next(on, at),
    ];
    const lights = on(at).ink === 0 ? when : isOver ? 0 : live.lights;
    if (!isOver) {
      this._write(live, places, lights);
      return;
    }
    this._end(tile);
    const { frames, duration } = framesOf(places);
    const motion = tile.animate(frames, { duration, fill: 'both' });
    // Left to say so itself, Safari on a phone holds an effect for some 50 ms and then leaps.
    motion.startTime = began;
    this._live.set(tile, { motion, began, places, lights });
    document.addEventListener('visibilitychange', this._hides);
    // One canceled from elsewhere is over as well.
    const ends = (): void => {
      if (this._live.get(tile)?.motion === motion) this._end(tile);
    };
    motion.finished?.then(ends, ends);
  }

  /** Writes another course into the effect a tile has, which goes on by its clock. */
  private _write(live: Course, places: Place[], lights: number): void {
    const { frames, duration } = framesOf(places);
    const effect = live.motion.effect as KeyframeEffect;
    effect.updateTiming({ duration });
    effect.setKeyframes(frames);
    Object.assign(live, { places, lights });
  }

  /** Has a tile not come out of the dark any more. What it still shows before that fades as it was to. */
  private _drop(tile: Element): void {
    const live = this._live.get(tile)!;
    const places = live.places.filter(({ at }) => at <= live.lights - live.began);
    if (places.some(({ ink }) => ink > 0)) this._write(live, places, 0);
    else this._end(tile);
  }

  /** On a hidden page an effect stands still and never ends: its tile is where the stylesheet has it at once. */
  private readonly _hides = (): void => {
    if (!document.hidden) return;
    // The frame waited for won't come, which says nothing of how long the page takes for one.
    this._times?.();
    this._times = undefined;
    this._late = FRAME;
    for (const tile of [...this._live.keys()]) this._end(tile);
  };

  private _end(tile: Element): void {
    const live = this._live.get(tile);
    if (!live) return;
    this._live.delete(tile);
    live.motion.cancel();
    if (this._live.size === 0) document.removeEventListener('visibilitychange', this._hides);
  }
}
