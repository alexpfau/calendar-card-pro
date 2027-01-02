/**
 * Grid's days, and Day Cards, as they move sideways: where they stand, what a finger, a wheel or the card does with them,
 * and the slide that takes them to a day.
 *
 * At rest the days stand by the grid's own layout: the strip begins as many days before the area's start as
 * are drawn before the one in view (`GridStrip.startPx`). Nothing is scrolled sideways, so nothing of the
 * browser's can move them. On their way each piece of a day is shifted by a transform, and stands on a layer
 * of its own for that long. The hours and what is over them stay, and the days pass under them.
 *
 * Under a finger the card moves them along. Once it lifts, one motion takes them on from where they are, as
 * fast as they were going, which the browser plays by itself: the card draws the days to come meanwhile.
 */

import { drawnScale } from './edge-fade';
import { FingerPace } from './finger-pace';
import { notchOf, paceOf } from './glide';
import { stripStart } from './grid';
import { LANDING, type Way, landsOn } from './landing';
import {
  type Leg,
  afterFrames,
  bent,
  betweenFrames,
  framesOf,
  lasts,
  moved,
  placeAt,
  scaled,
  speedAt,
} from './slide-path';
import { swipeMs } from './swipe';
import { prefersReducedMotion } from '../utils/media';
import { dropAnchors, giveAnchors } from '../utils/moving';

/** How far a finger goes, in pixels, before it moves the days or the page rather than touches them. */
const SLOP = 8;

/** How long a frame takes, in milliseconds. */
const FRAME = 16;

/**
 * For how many frames a slide has the page to itself before the card draws what it comes to: a browser takes
 * a motion over once it has painted it.
 */
export const SETS_OUT = 2;

/** How much later than it should a slide is taken to have ended, where the browser says nothing of it. */
const OVERDUE = 200;

/**
 * How far a picture may be behind the clock, in milliseconds: a browser's frame has the time it was due, and a
 * page that was busy gets to it late.
 */
const LAGS = 100;
/** How far one mostly is, where what is in view counts rather than all that may be. */
const SEEN = 40;

/** What of the grid belongs to a day, and so moves with the days: all but what stays or runs under all of them. */
const STAYS = [
  '.grid-head',
  '.grid-allday-row',
  '.grid-axis',
  '.grid-rules',
  '.grid-boundary',
  '.grid-now-rail',
  '.grid-now-pill-track',
  '.lane-header',
  '.lane-band',
  '.lane-corner',
  '.lane-rule',
  '.lane-rail',
].join();
const DAYS = `.slides > :not(${STAYS}), .grid-head > *, .grid-allday-row > :not(.grid-allday-band, .grid-boundary), .grid-allday-band > *`;

/** What a press carries, which is drawn in a day. */
const HELD = '.grid-day-body .grid-new-event[data-carried] > *';

/** What the track tells of itself. */
export interface GridTrackHost {
  /** Hears that a finger came down, before what it stops is told of. */
  touches?(): void;
  /** Hears that a wheel is about to move them, before it does. */
  wheels?(): void;
  /** What moves with them, of all there is in the area. The days' own where it is not said. */
  parts?(area: HTMLElement): HTMLElement[];
  /** Has them stand at a day, none of them moved. By where the strip begins where it is not said. */
  stands?(day: number): void;
  /** How much of a part is seen, from 0 to 1, where they are; all of it where it is not said. */
  fades?(part: HTMLElement, at: number): number;
  /** The first and the last day a hand may have come first, which all in view then are drawn for. */
  reach(): readonly [number, number];
  /** Hears where a hand has the days, by the number of the first in view, with the part of it out of view. */
  moved(at: number): void;
  /**
   * Hears that the days are as good as at a day: on their way there by themselves, or there already. What
   * they come to is drawn then.
   */
  comes(day: number): void;
  /** Hears that they stand, and nothing moves them any more. */
  rests(): void;
  /** Hears that a hand is on them, or that the last one left them where they rest. */
  held(isHeld: boolean): void;
  /** Whether a press holds an event, or an hour to draw one on. */
  pressHeld(): boolean;
  /** Where the strip begins for a day to stand first in view, in pixels from the area's start. */
  startOf(day: number): number;
  /**
   * Where a finger lifting leaves them (`swipe.ts` › `swipeTo`).
   *
   * @param from - The day first in view as it came down, or the one they were on their way to then
   * @param down - Where they were as it came down, by the number of the first in view
   * @param at - Where they are, by the number of the first in view
   * @param speed - How fast they moved, in pixels a millisecond, onward above 0
   * @param way - Which way they went last
   * @param ahead - How far the day they were on their way to was from where they could go by then
   * @returns The day to rest on first in view
   */
  swiped(from: number, down: number, at: number, speed: number, way: Way, ahead: number): number;
  /**
   * Has them go to a day a hand left them for, once the days on the way there are drawn: then with
   * `goTo`, taking so long and setting off so fast.
   *
   * @param day - Its number
   * @param ms - How long the slide takes
   * @param speed - How fast they moved as it began, in pixels a millisecond
   */
  slide(day: number, ms: number, speed: number): void;
}

/** A slide the browser plays, which is bent rather than stopped while it is under way (`slide-path.ts`). */
interface Slide {
  /** Its way, in pixels from the day the strip is laid for, and how far off that a hand has it all along. */
  legs: readonly Leg[];
  by: number;
  readonly began: number;
  readonly motions: Map<HTMLElement, Animation>;
  over: ReturnType<typeof setTimeout>;
}

/** What a finger does, from where it came down, as it is told of it: on the screen. */
interface Stroke {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Which way it goes, told once it went far enough, and from where the days follow it. */
  axis: 'x' | 'y' | null;
  from: number;
  /** How much larger than laid out the days are drawn, which a way on the screen is divided by to be theirs. */
  scale: number;
  readonly pace: FingerPace;
}

export class GridTrack {
  private _area: HTMLElement | null = null;
  private _listens = new AbortController();
  /** How wide a day is, with the room before it. */
  private _step = 0;
  /** Which way the days go on: to the right, or to the left where they read from right to left. */
  private _sign: 1 | -1 = 1;
  /** The day the strip is laid out for, and how far on from there the days are, in pixels. */
  private _base = 0;
  private _px = 0;
  /** The day they rest on, or go to. */
  private _goal = 0;
  private _slide: Slide | null = null;
  /** What moves with the days, while they move. */
  private _parts: HTMLElement[] = [];
  /** What a press carries, and the motion that keeps it under the finger while its day slides away. */
  private readonly _held = new Map<HTMLElement, Animation>();
  /** How far on the days are where it is in its place, in pixels, while they slide under it. */
  private _heldAt: number | null = null;
  /** Calls off the word that the days are as good as there (`comes`), until that is out. */
  private _follows: (() => void) | undefined;
  /** How long the page took last to show a slide, in milliseconds, and calls off hearing of it. */
  private _lag = 0;
  private _lags: (() => void) | undefined;
  /** Whether a hand moved the days, until it leaves them for a day. */
  private _hand = false;
  /** Whether they are to go to `_goal` once the days on the way are drawn, which the host says. */
  private _waits = false;
  /** Which way a slide was going as a hand took the days from it. */
  private _caught: Way = 0;
  /** The fingers on the days, and what the first of them does; null where another joined it. */
  private readonly _contacts = new Set<number>();
  private _stroke: Stroke | null = null;
  /** Where the days were as the first finger came down, and the day they were for. */
  private _from = 0;
  private _took = 0;
  private _down = 0;
  /** How far that day was from where they could go by then, in days: the rest of the way was still to be drawn. */
  private _ahead = 0;
  /** Whether the fingers on the days are a press's, which holds an event, until the last one lifts. */
  private _isPressed = false;
  private _quiet?: ReturnType<typeof setTimeout>;

  constructor(private readonly _host: GridTrackHost) {}

  /** Whether a hand has the days, or is on them. */
  get held(): boolean {
    return this._hand || this._contacts.size > 0;
  }

  /** The day they rest on, or will where the card moves them. */
  get goal(): number {
    return this._goal;
  }

  /** The day they rest on, or will from where they are: where a hand has them, the one it would leave them on. */
  get lands(): number {
    return this._hand ? this._nearest() : this._goal;
  }

  /** Where they are, by the number of the first in view, or where a hand has them once they are there. */
  get at(): number {
    const px = this._hand ? this._px : this._shift;
    return this._step > 0 ? this._base + px / this._step : this._goal;
  }

  /**
   * From where to where they are on their way, by the number of the first in view: where they are by now, or
   * in a picture that is late, and where they come to, which a hand may have moved on already.
   */
  get span(): readonly [number, number] {
    if (this._step === 0) return [this._goal, this._goal];
    const slide = this._slide;
    const was = slide && placeAt(slide.legs, Math.max(0, this._time - LAGS)) + slide.by;
    const all = [this._shift, this._px, was ?? this._px].map((px) => this._base + px / this._step);
    return [Math.min(...all), Math.max(...all)];
  }

  /** Where they were in the picture a hand took them in. */
  get took(): number {
    return this._took;
  }

  /** Notes that, by when the hand came: a busy page hears of it late. */
  private _takes({ timeStamp: time }: Event): void {
    const slide = this._slide;
    const was = Math.min(time, performance.now()) - SEEN;
    const px = slide ? placeAt(slide.legs, Math.max(0, was - slide.began)) + slide.by : this._px;
    this._took = this._step > 0 ? this._base + px / this._step : this._goal;
  }

  /** The day the strip is laid out for. */
  get base(): number {
    return this._base;
  }

  /** Whether they stand on an area. */
  get isLaid(): boolean {
    return this._area !== null;
  }

  /** Whether the card moves them now, or is about to once what comes is drawn. */
  get glides(): boolean {
    return (this._slide !== null && !this._hand) || this._waits;
  }

  /** How long they are still on their way, in milliseconds. */
  get left(): number {
    const slide = this._slide;
    return slide ? Math.max(0, lasts(slide.legs) - this._time) : 0;
  }

  /** Whether they have yet to set off, or only just did, and nobody was told where to (`comes`). */
  get leaves(): boolean {
    return this._waits || this._follows !== undefined;
  }

  /** How far on they are from the day the strip is laid for, in pixels. */
  private get _shift(): number {
    const slide = this._slide;
    return slide ? placeAt(slide.legs, this._time) + slide.by : this._px;
  }

  /**
   * How long the slide is under way, by the clock. Asked for it, a motion says the time of the last frame the
   * page drew, which is long over where it drew a day since.
   */
  private get _time(): number {
    return performance.now() - this._slide!.began;
  }

  //---------------------------------------------------------------------------
  // WHERE THEY STAND
  //---------------------------------------------------------------------------

  /**
   * After every update: takes the area drawn, and has the days stand where they did at the width they have.
   *
   * @param area - The events area
   * @param step - How wide a day is, with the room before it
   * @param isRtl - Whether the days go from right to left
   * @param isDue - Whether they are to set off once this is painted: each piece has its layer with that, or the
   *   slide would be under way before the browser is through with them
   */
  lay(area: HTMLElement, step: number, isRtl = false, isDue = false): void {
    const sign = isRtl ? -1 : 1;
    const isNew = area !== this._area;
    if (isNew) this._bind(area);
    if (this._step > 0 && (step !== this._step || sign !== this._sign)) this._fit(step, sign);
    this._step = step;
    this._sign = sign;
    if (isNew) this._settle(this._goal);
    this.keep();
    // What was drawn since goes along with the rest.
    if (this._slide || this._px !== 0 || this._parts.length > 0 || isDue) this._carry();
  }

  /** Has the days stand, or go on, at another width or the other way round, each as far on its way as it was. */
  private _fit(step: number, sign: 1 | -1): void {
    const by = step / this._step;
    const slide = this._slide;
    if (this._stroke && this._hand) {
      // What a finger moved them stays what it moved, in pixels.
      const from = this._down - this._base;
      this._px = from * step + (this._px - from * this._step) * sign * this._sign;
    } else this._px *= by;
    this._sign = sign;
    if (!slide) return;
    slide.legs = scaled(slide.legs, by);
    slide.by = this._px - slide.legs[slide.legs.length - 1].to;
    if (this._heldAt !== null) this._heldAt *= by;
    this._reframe(slide);
  }

  /**
   * Lays the strip for the day they come to, before it is drawn, where that is so many days away or more: a
   * wheel and swipe after swipe go on without an end, past all the strip has room for.
   *
   * Not while they slide, where it can wait: Safari before 27 has the layout on the screen a frame of the
   * page's before the motion that goes with it, and the days would stand elsewhere for that long.
   *
   * @param days - How many
   * @param isDue - Whether it can't wait
   */
  rebase(days: number, isDue: boolean): void {
    if (Math.abs(this._px) < days * this._step || this._step === 0) return;
    if (this._slide && !isDue) return;
    const by = Math.round(this._px / this._step);
    const px = by * this._step;
    this._base += by;
    this._px -= px;
    if (this._heldAt !== null) this._heldAt -= px;
    if (!this._slide) return;
    this._slide.legs = moved(this._slide.legs, -px);
    this._reframe(this._slide);
  }

  /**
   * Has the area stand at its start, where the days are laid. A browser scrolls it sideways of its own accord:
   * to what has focus, and WebKit after a mouse that drags an event past the edge.
   */
  keep(): void {
    if (this._area && this._area.scrollLeft !== 0) this._area.scrollLeft = 0;
  }

  /**
   * Has a day stand first at once.
   *
   * @param day - Its number
   * @param goal - The day they go on to from there, once what is on the way is drawn
   * @param isLeft - Whether a hand left them for it, so that what touches them meanwhile sends them on again
   */
  put(day: number, goal = day, isLeft = false): void {
    this._stop();
    this._goal = goal;
    this._waits = isLeft;
    this._settle(day);
  }

  /** Lays the strip for a day, and has every piece of it stand by that alone. */
  private _settle(day: number): void {
    this._halt();
    this._heldAt = null;
    this._base = day;
    this._px = 0;
    for (const part of this._parts) {
      part.style.removeProperty('transform');
      part.style.removeProperty('opacity');
      part.style.removeProperty('will-change');
      giveAnchors(part);
    }
    this._parts = [];
    if (!this._area || this._step === 0) return;
    if (this._host.stands) {
      this._host.stands(day);
      return;
    }
    const grid = this._area.querySelector<HTMLElement>('.slides');
    grid?.style.setProperty('margin-inline-start', stripStart(this._host.startOf(day)));
  }

  /** Ends the slide with the days where they are in it, and nobody told. */
  private _halt(): void {
    const slide = this._slide;
    this._follows?.();
    this._follows = undefined;
    if (!slide) return;
    this._px = this._shift;
    this._ends(slide);
  }

  private _ends(slide: Slide): void {
    this._slide = null;
    clearTimeout(slide.over);
    for (const motion of slide.motions.values()) motion.cancel();
    this._letGo();
  }

  private _stop(): void {
    this._halt();
    this._lags?.();
    this._waits = this._hand = false;
    clearTimeout(this._quiet);
  }

  /** Finds what moves, and has all of it where the days are now. */
  private _carry(): void {
    const area = this._area!;
    const parts = this._host.parts?.(area) ?? [...area.querySelectorAll<HTMLElement>(DAYS)];
    const { _slide: slide } = this;
    for (const part of this._parts) {
      if (parts.includes(part)) continue;
      part.style.removeProperty('transform');
      part.style.removeProperty('will-change');
      giveAnchors(part);
      slide?.motions.get(part)?.cancel();
      slide?.motions.delete(part);
    }
    this._parts = parts;
    this._write(this._px);
    if (slide) for (const part of parts) this._play(part, slide);
  }

  /**
   * Has what a press carries stay under it while the days slide, over the one that comes: it goes against
   * its own day, as far and as fast. Asked again once it is drawn anew, as it may be on another day then.
   */
  carryHeld(): void {
    const slide = this._slide;
    if (!slide || !this._area) return;
    const held = [...this._area.querySelectorAll<HTMLElement>(HELD)];
    if (held.length === 0) this._heldAt = null;
    if (held.every((each) => this._held.has(each))) return;
    // Drawn on another day on the way, it is in its place where the days come to rest.
    if (this._held.size > 0 || this._heldAt === null) this._heldAt = this._px;
    this._letGo();
    for (const each of held) {
      const day = each.closest<HTMLElement>('.grid-day-body')!;
      const motion = this._moves(each, slide, this._heldBy);
      if (!motion) return;
      day.style.zIndex = '3';
      this._held.set(each, motion);
    }
  }

  /** What is carried goes with its day again. */
  private _letGo(): void {
    for (const [each, motion] of this._held) {
      motion.cancel();
      each.closest<HTMLElement>('.grid-day-body')?.style.removeProperty('z-index');
    }
    this._held.clear();
  }

  /** Writes how far on the days are on every piece of them, and come to be where they slide. */
  private _write(px: number): void {
    for (const part of this._parts) {
      const { style } = part;
      const seen = this._seenOf(part)?.(px);
      if (seen !== undefined) style.opacity = String(seen);
      style.transform = `translateX(${-this._sign * px}px)`;
      // Day Cards' to-dos have anchors, and a part is asked for them once on its way.
      if (!style.willChange) dropAnchors(part);
      style.willChange = 'transform';
    }
  }

  /** How much of a part is seen by how far on they are, in pixels, or undefined for one that never fades. */
  private _seenOf(part: HTMLElement): ((px: number) => number) | undefined {
    const { _host: host } = this;
    return host.fades && ((px) => host.fades!(part, this._base + px / this._step));
  }

  /**
   * Has them along with something else a hand moves, until they are told where to go (`goTo`).
   *
   * @param at - Where they are, by the number of the first in view
   */
  lead(at: number): void {
    if (!this._hand) this._catch();
    this._hand = true;
    this._put((at - this._base) * this._step);
  }

  //---------------------------------------------------------------------------
  // WHERE THEY GO
  //---------------------------------------------------------------------------

  /**
   * Has a day come first, sliding there from where the days are.
   *
   * @param day - Its number
   * @param ms - How long that takes
   * @param speed - How fast they move as it begins, for a hand's movement it carries on
   * @param upTo - How far they can go on the way there by now, where the rest is still to be drawn: they wait
   *   there to be sent on, and are on their way to the day for whatever touches them
   */
  goTo(day: number, ms: number = LANDING.slide, speed?: number, upTo = day): void {
    this._waits = this._hand = false;
    clearTimeout(this._quiet);
    if (this._stroke) this._strokeFrom(day);
    if (this._isOver()) this._arrives(this._slide!);
    if (this._slide && !prefersReducedMotion()) this._goesOn(day, upTo, ms, speed);
    else {
      this._halt();
      this._go(day, upTo, ms, speed);
    }
  }

  /** A finger that stays on the days while something else sends them to one goes on from there. */
  private _strokeFrom(day: number): void {
    const stroke = this._stroke!;
    this._from = this._down = day;
    stroke.from = stroke.pace.x;
  }

  /** Whether a slide under way is over by the clock, and has yet to be heard of. */
  private _isOver(): boolean {
    return this._slide !== null && this._time >= lasts(this._slide.legs);
  }

  /** Bends the slide under way to another day, from where it is by now and as fast as it is. */
  private _goesOn(day: number, upTo: number, ms: number, speed = 0): void {
    const slide = this._slide!;
    this._follows?.();
    this._goal = day;
    const to = (upTo - this._base) * this._step;
    // As the hand leaves them, or that alone: they are going there.
    if (Math.abs(to - this._px) < 1 && slide.by === 0) {
      this._tells(day);
      return;
    }
    const time = this._time + this._lag;
    const at = placeAt(slide.legs, time) + slide.by;
    const sets = speed + speedAt(slide.legs, time);
    const isOn = sets * (to - at) > 0;
    // Close to it, it takes less: slower at once than it was, it would fall back from where it is seen.
    const most = isOn ? Math.max(FRAME, (3 * (to - at)) / sets) : ms;
    this._bend(slide, time, { to, ms: Math.min(ms, most), sets });
    this._hearsLag();
    this._tells(day);
  }

  /** Has the slide go on another way from some time on. */
  private _bend(slide: Slide, time: number, next: { to: number; ms: number; sets: number }): void {
    slide.legs = bent(slide.legs, time, next, slide.by);
    slide.by = 0;
    this._px = next.to;
    clearTimeout(slide.over);
    slide.over = setTimeout(() => this._arrives(slide), this.left + OVERDUE);
    this._reframe(slide);
    this._write(next.to);
  }

  /** Gives every motion of a slide the way it goes now: the same ones, so that none of them has a seam. */
  private _reframe(slide: Slide): void {
    const give = (motion: Animation, by: (px: number) => number, part?: HTMLElement): void => {
      const { frames, duration } = this._framesOf(slide, by, part);
      const effect = motion.effect as KeyframeEffect;
      effect.setKeyframes(frames);
      effect.updateTiming({ duration });
    };
    for (const [part, motion] of slide.motions) give(motion, this._partBy, part);
    for (const motion of this._held.values()) give(motion, this._heldBy);
  }

  private _framesOf(
    slide: Slide,
    by: (px: number) => number,
    part?: HTMLElement,
  ): ReturnType<typeof framesOf> {
    const seen = part && this._seenOf(part);
    const legs = slide.legs.map((leg) => ({
      ...leg,
      from: leg.from + slide.by,
      to: leg.to + slide.by,
    }));
    return framesOf(legs, (px) => `translateX(${by(px)}px)`, seen && { seen, step: this._step });
  }

  private readonly _partBy = (px: number): number => -this._sign * px;

  private readonly _heldBy = (px: number): number => this._sign * (px - this._heldAt!);

  private _go(day: number, upTo: number, ms: number, speed?: number): void {
    this._goal = day;
    if (!this._area || this._step === 0) return;
    const from = this._px;
    const to = (upTo - this._base) * this._step;
    if (Math.abs(to - from) < 1 || prefersReducedMotion()) {
      this._settle(day);
      this._host.rests();
      this._host.comes(day);
      return;
    }
    const pace = speed === undefined ? 0 : paceOf(speed, to - from, ms);
    const legs = [{ at: 0, ms, from, to, sets: (pace * (to - from)) / ms, ends: 0 }];
    const motions = new Map<HTMLElement, Animation>();
    const over = setTimeout(() => this._arrives(slide), ms + OVERDUE);
    const slide: Slide = { legs, by: 0, began: performance.now(), motions, over };
    this._slide = slide;
    this._px = to;
    this._carry();
    this._heldAt ??= from;
    this.carryHeld();
    const [motion] = motions.values();
    // Where the browser plays nothing, they are there at once.
    if (!motion) {
      this._arrives(slide);
      return;
    }
    this._tells(day);
    this._hearsLag();
  }

  /**
   * Hears how long the page takes to have a slide on the screen. A bend is as late, and the days would leap
   * there from where they are seen by then, so the next one begins that much later: until then they go on as
   * they went, which is what is seen anyway. A page at rest has it there with the next frame.
   */
  private _hearsLag(): void {
    const began = performance.now();
    this._lags?.();
    this._lags = afterFrames(2, () => {
      this._lag = Math.max(0, Math.min(LAGS, performance.now() - began - 2 * FRAME));
    });
  }

  /** Tells the host that the days are as good as at a day, once they are seen to go there. */
  private _tells(day: number): void {
    const comes = (): void => {
      this._follows = undefined;
      this._host.comes(day);
    };
    // A press that holds an event reads its day by where the days lie, so nothing is drawn on their way.
    this._follows = this._host.pressHeld() ? () => undefined : betweenFrames(SETS_OUT, comes);
  }

  private _play(part: HTMLElement, slide: Slide): void {
    if (slide.motions.has(part)) return;
    const motion = this._moves(part, slide, this._partBy, part);
    if (!motion) return;
    slide.motions.set(part, motion);
    motion.onfinish = () => motion.playState === 'finished' && this._arrives(slide);
  }

  /** Has the browser move something for as long as the days slide, by what each place of theirs makes of it. */
  private _moves(
    part: HTMLElement,
    slide: Slide,
    by: (px: number) => number,
    fades?: HTMLElement,
  ): Animation | undefined {
    if (typeof part.animate !== 'function') return undefined;
    const { frames, duration } = this._framesOf(slide, by, fades);
    const motion = part.animate(frames, { duration, fill: 'backwards' });
    motion.finished?.catch(() => undefined);
    // By when the slide began, by the clock. Without a time of its own Safari on a phone has it stand for a
    // frame of the page's; and where a frame began before that, it has yet to begin (`fill`).
    motion.startTime = slide.began;
    return motion;
  }

  /** They are there: the strip is laid for that day, and no piece of it is moved any more. */
  private _arrives(slide: Slide): void {
    if (this._slide !== slide) return;
    const isElsewhere = Math.abs((this._goal - this._base) * this._step - this._px) > 1;
    if (this._hand || isElsewhere) {
      // A hand moved them since, and has them from here, or the day it left them for is still to be drawn.
      this._ends(slide);
      this._waits = !this._hand;
      return;
    }
    const isDue = this._follows !== undefined;
    const day = this._goal;
    this._settle(day);
    // First that they stand: a press that holds an event reads its day there before anything is drawn.
    this._host.rests();
    if (isDue || slide.motions.size === 0) this._host.comes(day);
  }

  /** The day nearest to where a hand has them, leaning the way they went. */
  private _nearest(): number {
    const { at } = this;
    const from = Math.floor(at);
    const way = this._caught || (Math.sign(at - this._down) as Way);
    return from + landsOn(at - from, at - from, way, true);
  }

  /**
   * A hand takes the days on their way: they come to where they were going, and it moves them from there, on
   * the way already. Nothing stops them: a busy page is heard by the screen up to 60 ms late, and what should
   * have slowed down by then would be seen to jump back.
   */
  private _catch(): void {
    if (!this._slide && !this._waits) return;
    this._waits = false;
    if (this._isOver()) this._arrives(this._slide!);
    this._caught = Math.sign((this._goal - this._base) * this._step - this._shift) as Way;
    if (!this._slide) return;
    // Nothing is drawn while it may take them elsewhere, until they are there.
    this._follows?.();
    this._follows = () => undefined;
  }

  /** A hand has the days so far on, in pixels, and where they are still on their way, off that by as much. */
  private _put(to: number): void {
    // No farther than what is drawn goes.
    const [first, last] = this._host.reach().map((day) => (day - this._base) * this._step);
    const px = Math.max(Math.min(first, this._px), Math.min(Math.max(last, this._px), to));
    const slide = this._slide;
    this._follows?.();
    this._follows = undefined;
    if (slide) {
      slide.by += px - this._px;
      this._reframe(slide);
    }
    this._px = px;
    if (this._parts.length === 0) this._carry();
    else this._write(px);
  }

  //---------------------------------------------------------------------------
  // A FINGER
  //---------------------------------------------------------------------------

  private _bind(area: HTMLElement): void {
    const day = this.glides ? this._goal : this._hand ? Math.round(this.at) : null;
    this.leave();
    this._area = area;
    const { signal } = this._listens;
    area.addEventListener('touchstart', this._touched, { capture: true, passive: true, signal });
    area.addEventListener('wheel', this._wheel, { passive: false, signal });
    area.addEventListener('scroll', () => this.keep(), { passive: true, signal });
    // On their way as another area takes this one's place, they are there at once.
    this._goal = this._base = day ?? this._goal;
    if (day !== null) {
      queueMicrotask(() => {
        if (this._area !== area) return;
        this._host.rests();
        this._host.comes(day);
      });
    }
  }

  /** A finger came down: what it touched says what it does from here, as that may leave the area under it. */
  private readonly _touched = (ev: TouchEvent): void => {
    const touches = Array.from(ev.changedTouches);
    const isFirst = this._contacts.size === 0;
    if (touches.length === 0) return;
    if (isFirst) {
      this._isPressed = false;
      this._host.touches?.();
      this._takes(ev);
      this._catch();
      clearTimeout(this._quiet);
      // A wheel it comes down on leaves them for the day it would have by itself.
      this._from = this.lands;
      this._down = this._step > 0 ? this._base + this._px / this._step : this._goal;
      this._ahead = this._hand ? 0 : this._from - this._down;
    }
    const { signal } = this._listens;
    for (const { identifier, target } of touches) {
      this._contacts.add(identifier);
      target.addEventListener('touchmove', this._stroked as EventListener, {
        passive: true,
        signal,
      });
      target.addEventListener('pointermove', this._pointed as EventListener, {
        passive: true,
        signal,
      });
      for (const end of ['touchend', 'touchcancel']) {
        target.addEventListener(end, this._lifted as EventListener, { passive: true, signal });
      }
    }
    const [{ identifier: id, clientX: x, clientY: y }] = touches;
    const isAlone = isFirst && touches.length === 1 && !(ev.touches?.length > 1);
    // Where the days are on their way, the finger has them from the first pixel on.
    this._forgets();
    if (isAlone) {
      const pace = new FingerPace(ev, x);
      this._stroke = { id, x, y, axis: null, from: x, scale: 1, pace };
    }
    if (isFirst) this._host.held(true);
  };

  /** What a finger does counts no more. */
  private _forgets(): void {
    this._stroke?.pace.end();
    this._stroke = null;
  }

  /** The browser tells more of a finger's way by its pointer, right before the touch. */
  private readonly _pointed = (ev: PointerEvent): void => {
    if (ev.isPrimary && ev.pointerType === 'touch') this._stroke?.pace.hears(ev);
  };

  private readonly _stroked = (ev: TouchEvent): void => {
    const touch = Array.from(ev.changedTouches).find(
      (each) => each.identifier === this._stroke?.id,
    );
    if (touch && !this._isPressed) this._follow(touch, ev);
  };

  /** Has the days follow the finger, once that goes across them. */
  private _follow({ clientX: x, clientY: y }: Touch, ev: TouchEvent): void {
    const stroke = this._stroke!;
    const [across, upright] = [Math.abs(x - stroke.x), Math.abs(y - stroke.y)];
    if (stroke.axis === null && Math.max(across, upright) >= SLOP) {
      stroke.axis = across > upright ? 'x' : 'y';
      // From where it was told, as a browser does: nothing jumps by what it took to tell.
      stroke.from =
        this._px === 0 && !this._slide ? stroke.x + Math.sign(x - stroke.x) * SLOP : stroke.x;
      if (stroke.axis === 'x') stroke.scale = drawnScale(this._area!);
    }
    const held = stroke.pace.goes(ev, x);
    // What a page so busy is told next is as late on the screen.
    if (held > 0) this._lag = Math.min(LAGS, held - FRAME);
    if (stroke.axis !== 'x') return;
    const went = (x - stroke.from) / stroke.scale;
    const px = (this._down - this._base) * this._step - this._sign * went;
    if (px === this._px && this._parts.length > 0) return;
    this._hand = true;
    this._put(px);
    // What is not drawn yet holds them, and they go on from there: kept, the way they were refused would come
    // in one leap with the days it needs, and a finger that turns would first have to go back over it.
    if (this._px !== px) stroke.from -= this._sign * (px - this._px) * stroke.scale;
    this._host.moved(this.at);
  }

  /** A finger lifted, or was taken from the page, which a lift is not. */
  private readonly _lifted = (ev: TouchEvent): void => {
    const touches = Array.from(ev.changedTouches).filter(({ identifier }) =>
      this._contacts.delete(identifier),
    );
    if (touches.length === 0) return;
    const own = touches.find(({ identifier }) => identifier === this._stroke?.id);
    if (own && ev.type === 'touchcancel') this._forgets();
    // Where it lifted is where it last went, which no move may have said.
    else if (own && !this._isPressed && own.clientX !== this._stroke!.pace.x) {
      this._follow(own, ev);
    }
    if (this._contacts.size > 0) return;
    const stroke = this._stroke;
    this._forgets();
    // A finger that held an event leaves the days where its steps took them, or are taking them.
    const isMoved = this._hand || this._caught !== 0;
    if (!this._isPressed && isMoved) this._release(stroke, ev);
    this._caught = 0;
    this._host.held(false);
  };

  /** Where the last finger leaves the days, they go on by themselves. */
  private _release(stroke: Stroke | null, ev: TouchEvent): void {
    const { at } = this;
    let day = this._from;
    let speed = 0;
    // One that another joined, or that was taken away, turns no page, whatever it did.
    if (!stroke && this._hand) day = Math.round(at);
    // Nor does one that moved nothing keep them from where they were going.
    else if (stroke && this._hand && stroke.axis !== 'y') {
      const pace = stroke.axis === null ? 0 : stroke.pace.speed(ev);
      speed = pace === 0 ? 0 : (-this._sign * pace) / stroke.scale;
      const way = (Math.sign(speed) || Math.sign(at - this._down) || this._caught) as Way;
      day = this._host.swiped(this._from, this._down, at, speed, way, this._ahead);
    }
    this._handOff(day, swipeMs(day - at), speed);
  }

  /** Where a hand left the days for a day, the host has them go there once the way is drawn. */
  private _handOff(day: number, ms: number, speed: number): void {
    this._goal = day;
    this._hand = false;
    this._waits = true;
    this._host.slide(day, ms, speed);
  }

  /**
   * A press took the fingers on the days, to draw or move an event: lifting them is no swipe, and leaves
   * the days where its steps had them go.
   */
  pressed(): void {
    this._isPressed = true;
  }

  //---------------------------------------------------------------------------
  // A WHEEL
  //---------------------------------------------------------------------------

  /** A wheel, or two fingers on a trackpad, along the days: they follow, and rest once nothing more comes. */
  private readonly _wheel = (ev: WheelEvent): void => {
    const area = this._area;
    if (!area || ev.ctrlKey || this._contacts.size > 0) return;
    const by = this._sign * notchOf(area, ev, 'scrollLeft');
    if (by === 0 || Math.abs(by) < Math.abs(ev.shiftKey ? 0 : ev.deltaY)) return;
    ev.preventDefault();
    if (!this._hand) this._takes(ev);
    this._host.wheels?.();
    this._catch();
    this._hand = true;
    this._put(this._px + by);
    this._caught = Math.sign(by) as Way;
    this._host.moved(this.at);
    clearTimeout(this._quiet);
    this._quiet = setTimeout(() => {
      const day = this._nearest();
      this._caught = 0;
      this._handOff(day, LANDING.slide, 0);
    }, LANDING.quiet);
  };

  /** Lets go of the area, as the card draws other days in it or leaves the page. */
  leave(): void {
    this._stop();
    this._settle(this._goal);
    this._listens.abort();
    this._listens = new AbortController();
    this._forgets();
    this._area = null;
    this._contacts.clear();
    this._isPressed = false;
    this._caught = 0;
    this._step = 0;
  }
}
