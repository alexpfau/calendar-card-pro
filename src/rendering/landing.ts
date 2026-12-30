/**
 * How a scroll comes to rest, in every view that lists days, weeks or columns: on the start of one of
 * them, with one slide and one curve, or, for what scrolls up and down, where it ends (`Landing`). A finger's own movement is carried on into it, so nothing stops
 * first and is pulled then; a wheel, a trackpad and keys are waited for. Where a view rests is its own to
 * say (`restNear` for what is listed); a year's months, which the browser itself snaps (`scroll-snap`),
 * need none of this.
 *
 * No CSS does it here: a browser follows what it snapped to, and what is drawn of these lists is
 * exchanged under it.
 */

import { STEEP } from './glide';
import { dayAt } from '../utils/day-steps';

export const LANDING = {
  /** How long after the last scroll nothing more is taken to come, in milliseconds. */
  quiet: 100,
  /** The same once a finger has lifted, whose movement goes on with the next frame if it does. */
  lift: 40,
  /** How long the slide takes at least, in milliseconds. */
  slide: 240,
  /**
   * How long it takes at most, in milliseconds, however slowly a hand let go: a slide that runs on for
   * seconds reads as the card's own doing, not the hand's.
   */
  most: 380,
  /** How long a scroll that ends close to a start takes to it, where a list scrolls freely. */
  nudge: 200,
  /** How long a movement is looked back on for its speed. */
  look: 64,
  /** How long a box is kept from moving on by itself, which takes a browser some frames to hear. */
  brake: 90,
  /**
   * How long a box left where a finger that was no swipe lifted is watched for what the browser goes on to
   * move it by, after it was last scrolled at all: an iPhone may begin only after the finger has gone.
   */
  kept: 300,
  /** How far it has to move by itself, in pixels, to be more than a browser putting it on a whole pixel. */
  drift: 2,
  /** How much later than asked for a timer comes on a page too busy to have said what was scrolled. */
  late: 32,
  /** How much of the way to the next one has to be behind it for a scroll that stands to go on there. */
  lean: 0.25,
  /** How close to a day's start a scroll has to end to rest on it, where a day may be long. */
  near: 40,
  /** How far off the way a fling still has to go may be read. */
  doubt: 0.05,
} as const;

/** How a finger's movement goes on by itself, by the browser. */
interface Momentum {
  /** How far, by its speed: the pixels for each pixel a millisecond. */
  readonly carry: number;
  /** The speed under which it is as good as over, in pixels a millisecond. */
  readonly least: number;
  /** How long nothing is heard of it before it is over, though it was only held up. */
  readonly quiet: number;
  /**
   * How long the slide that carries it on would take, where it goes on farther than by itself, past which
   * it is taken over at once rather than later: the slide itself never takes longer than `LANDING.most`.
   */
  readonly longest: number;
  /** The same where it ends short of that, which is when it is taken over. */
  readonly short: number;
}

export const MOMENTUM = {
  most: { carry: 250, least: 0.12, quiet: LANDING.quiet, longest: 1200, short: 480 },
  /** An iPhone's and an iPad's, which dies down half as fast. */
  apple: { carry: 500, least: 0.06, quiet: 180, longest: 2200, short: 800 },
} as const satisfies Record<string, Momentum>;

/** The browser's own. */
const momentum = (): Momentum =>
  typeof CSS !== 'undefined' && CSS.supports?.('-webkit-touch-callout', 'none')
    ? MOMENTUM.apple
    : MOMENTUM.most;

/** How long a frame takes, in milliseconds. */
const FRAME = 16;

/** The curve, for what slides by a transform. */
export const LANDING_CURVE = 'cubic-bezier(0.2, 0.7, 0.3, 1)';

/** Which way a movement goes; 0 for none. */
export type Way = -1 | 0 | 1;

/** What a scroll comes to rest on: how far it is scrolled then, asked again as what is drawn changes. */
export type Rest = () => number;

/** What is brought to rest. */
export interface LandingHost {
  /** What scrolls. */
  box(): HTMLElement | null;
  /** How far it is scrolled, in pixels. */
  at(): number;
  /**
   * Where a scroll rests.
   *
   * @param end - Where it would end by itself
   * @param way - Which way it goes, or went last
   * @param isStill - Whether it stands by now, else it is never pulled against the way it goes
   * @returns It, or null where it stays as it is
   */
  rests(end: number, way: Way, isStill: boolean): Rest | null;
  /**
   * Brings it there.
   *
   * @param rest - What `rests` gave
   * @param ms - How long that takes
   * @param speed - How fast it moved as that began, in pixels a millisecond, which it sets off with
   */
  land(rest: Rest, ms: number, speed: number): void;
  /**
   * Where a finger's movement ends as the finger lifts, for a box that decides that then rather than
   * after where the browser would carry it: what the browser would add is ended.
   *
   * @param speed - How fast it moved as the finger lifted, in pixels a millisecond; 0 for not at all
   * @param way - Which way it went last
   * @returns Where it rests and how long it takes to get there, or null where it stays as it is; and,
   *   where what the finger did is no swipe (`decides`), whether what moves it by itself is ended at once,
   *   as for one that moved it, or only once anything does (`'drift'`), so that what goes up or down runs on
   */
  release?(
    speed: number,
    way: Way,
  ): { readonly rest: Rest; readonly ms: number; readonly holds?: 'now' | 'drift' } | null;
  /**
   * Whether the lift says where it rests though nothing moved it, with no speed: what the finger did is no
   * swipe, as it went up or down, or another joined it, or the browser took it away, and whatever the
   * browser goes on to move is no swipe either.
   */
  decides?(): boolean;
  /**
   * How fast the finger itself went as it lifted, along the box, in pixels a millisecond: a box may not
   * have moved yet as a quick one lifts, as an iPhone scrolls after the finger has gone. Null where it
   * barely moved, as for a tap.
   */
  swept?(): number | null;
  /** Hears that it came to rest where it is, not brought anywhere. */
  stays?(): void;
}

/**
 * Hears one box's scrolls and has each come to rest.
 *
 * What scrolls up and down scrolls freely (`free`): a finger's movement ends where the browser ends it,
 * and only a scroll that stood, as a finger lifted from standing, a wheel or keys, is taken on to a start
 * it ended close to (`LANDING.near`). What a hand moves sideways is brought to one every time.
 */
export class Landing {
  /**
   * @param _host - What is brought to rest
   * @param _free - Whether it scrolls freely
   */
  constructor(
    private readonly _host: LandingHost,
    private readonly _free = false,
  ) {}

  private readonly _momentum = momentum();
  /**
   * Where it was, and when: as each scroll is heard of, and as a finger comes down and lifts, read then
   * whatever was heard, as a busy page hears of a scroll late and seldom.
   */
  private _seen: Array<{ readonly time: number; readonly at: number }> = [];
  /** Whether it was scrolled since it last stood. */
  private _heard = false;
  /** Where a finger lifted from what scrolls freely, until a hand is back. */
  private _liftedAt: number | undefined;
  /** Where it last stood, which a scroll of one jump alone is told the way by. */
  private _stood = 0;
  private _quiet?: ReturnType<typeof setTimeout>;
  /** Whether a hand has it somewhere it was not brought to rest from yet. */
  private _owes = false;
  /** Whether a finger is on the box, and whether what moves is what one left it with. */
  private _isTouched = false;
  /** Where the last reading of a fling's speed would have had it rest. */
  private _leads: number | undefined;
  /** Which way it moved last. */
  private _came: Way = 0;
  /** Where `_came` was last read from: what moves less than a pixel at a time counts once it adds up to one. */
  private _cameAt: number | undefined;
  /**
   * The way the box was still going as a finger came down on it, which that finger only stopped: what it
   * rests by where the finger lifts without having moved it, and nothing once it does.
   */
  private _caught: Way = 0;
  private _isFlung = false;
  /** Whether it moved as the finger left it, so that a browser may move it on. */
  private _isLoose = false;
  /**
   * Whether what scrolls it now may be nudged to a start where it scrolls freely: not what a finger flung,
   * however late its movement is heard of, until a hand is back.
   */
  private _nudges = true;
  /**
   * Whether a finger lifted from standing is what it rests from: that may take it back to the start it
   * stopped just past. A wheel, keys or the browser bringing something into view only ever go on.
   */
  private _isLifted = false;
  /** Lets the box be scrolled again (`_brake`). */
  private _release: (() => void) | null = null;
  /** Where it was left as a finger lifted that was no swipe, and stays until it moves by itself (`decides`). */
  private _kept: { at: number; readonly rest: Rest; readonly ms: number } | null = null;
  private _keeps: ReturnType<typeof setTimeout> | undefined;

  /** The box was scrolled, by a hand or by what one left it with. */
  scrolled(): void {
    const now = performance.now();
    this._cameAt ??= this._seen[this._seen.length - 1]?.at ?? this._stood;
    const by = this._host.at() - this._cameAt;
    // The finger that came down on it moved it: what it went by is its own from now.
    if (this._isTouched && by !== 0) this._caught = 0;
    if (Math.abs(by) >= 1) [this._came, this._cameAt] = [Math.sign(by) as Way, this._host.at()];
    this._owes = true;
    this._heard = true;
    this._sample(now);
    // Whatever moves it after a finger lifted is what the finger left it with, however slowly it went.
    if (this._liftedAt !== undefined && Math.abs(this._host.at() - this._liftedAt) >= 1) {
      this._nudges = false;
    }
    this._wait(this._isFlung ? this._momentum.quiet : LANDING.quiet);
    if (this._free || !this._isFlung || this._seen.length < 2) return;
    const { carry, least, longest, short } = this._momentum;
    // What it had on the way here is more than it has by now, as it dies down.
    const speed = this._speed * (1 - (now - this._seen[0].time) / 2 / carry);
    const sides = [1 - LANDING.doubt, 1 + LANDING.doubt].map((by) => this._rest(speed * by)?.());
    const rest = this._rest(speed);
    const to = rest?.();
    // One reading alone may be off, as where a frame was late: two have to lead to the same place, and
    // neither from close to the middle between two of them.
    const isSure = to !== undefined && to === this._leads;
    this._leads = sides.every((side) => side === to) ? to : undefined;
    if (!rest || !isSure || this._leads === undefined) return;
    const left = Math.abs(to - this._host.at());
    // The slide goes on at the speed there is. Where that ends short of what the movement would reach, it
    // may wait until it is nearly there; else the longer it waits, the more it would have to speed up.
    const ms = (STEEP * left) / Math.max(Math.abs(speed), 0.001);
    const isShort = left <= Math.abs(speed) * carry;
    const isTime = isShort ? ms <= short : ms >= longest;
    if (isTime || Math.abs(speed) < least) this._land(rest, ms, true, speed);
  }

  /**
   * A finger came onto the box, or the last one left it.
   *
   * @param isDown - Whether one is on it now
   */
  finger(isDown: boolean): void {
    // Where it is as the finger comes down or lifts is read then, as nothing may have been heard of yet.
    let moved = false;
    if (isDown) this._liftedAt = undefined;
    else {
      // What moved it since it was last heard of; where nothing did, a scroll a moment ago says no less.
      const last = this._seen[this._seen.length - 1];
      moved = last !== undefined && Math.abs(this._host.at() - last.at) >= 1;
      if (moved) this._sample(performance.now());
    }
    const swept = isDown ? null : (this._host.swept?.() ?? null);
    // A move the box made is one whether its scroll was told of before the lift or is still to be.
    const isMoved = this._heard || this._owes || moved;
    if (isDown) this.unkeep();
    const isDecided = !isDown && this._host.decides?.() === true;
    if (!isDown && this._host.release && (isMoved || swept !== null || isDecided)) {
      this._isTouched = false;
      this._released(swept ?? 0, isDecided);
      return;
    }
    this._isTouched = isDown;
    // A movement read as it lifts counts as one heard of before, whichever the browser tells of first.
    this._isFlung = !isDown && (this._heard || moved);
    this._nudges = true;
    this._isLifted = !isDown;
    // Told of or not yet, whatever moves a free box after the lift was left to it by the finger.
    if (!isDown && this._free) this._liftedAt = this._host.at();
    if (isDown) {
      this._release?.();
      this._forget();
      // A new hand goes its own way, read from where it finds the box. What it stopped there, it holds.
      this._caught = this._owes ? this._came : 0;
      [this._came, this._cameAt] = [0, this._host.at()];
      this._look(performance.now());
    } else if (this._isFlung) {
      const last = this._seen[this._seen.length - 1];
      const moves =
        performance.now() - last.time < LANDING.look &&
        Math.abs(this._speed) > this._momentum.least;
      this._isLoose = moves;
      this._nudges = !moves;
      // Lifted from standing still, nothing more comes.
      this._wait(moves ? this._momentum.quiet : LANDING.lift);
      // One that only stopped it leaves it where it was stopped.
    } else if (this._owes) this._wait(LANDING.lift);
  }

  /**
   * The last finger lifted from a box that decides where it rests then.
   *
   * @param swept - How fast the finger went, which counts where the box went slower
   * @param isDecided - Whether what it did is no swipe (`decides`)
   */
  private _released(swept: number, isDecided = false): void {
    const last = this._seen[this._seen.length - 1];
    const went =
      last !== undefined && performance.now() - last.time < LANDING.look ? this._speed : 0;
    const fastest = isDecided ? 0 : Math.abs(swept) > Math.abs(went) ? swept : went;
    const moves = Math.abs(fastest) > this._momentum.least;
    const speed = moves ? fastest : 0;
    const way =
      (Math.sign(this._went) as Way) || (Math.sign(speed) as Way) || this._came || this._caught;
    const landing = this._host.release!(speed, way);
    if (!landing) {
      this.stop();
      return;
    }
    this.stop();
    if (landing.holds === 'now' || (!isDecided && moves)) this._brake();
    this._host.land(landing.rest, landing.ms, speed);
    this._stood = landing.rest();
    if (landing.holds === 'drift') {
      this._kept = { at: this._host.at(), rest: landing.rest, ms: landing.ms };
      this._keepFor();
    }
  }

  /**
   * Hears the box scroll, before anything else does: where it was left as a finger lifted that was no swipe
   * and it now moves by itself, the browser goes on with what that finger did, which is ended, and it goes
   * back. What goes up or down only goes on.
   *
   * @returns Whether it was taken back
   */
  drifted(): boolean {
    const kept = this._kept;
    if (!kept) return false;
    if (Math.abs(this._host.at() - kept.at) < LANDING.drift) {
      this._keepFor();
      return false;
    }
    this.unkeep();
    this.stop();
    this._brake();
    this._host.land(kept.rest, kept.ms, 0);
    this._stood = kept.rest();
    return true;
  }

  /**
   * The card moved it, not the browser: where it was left as a finger lifted that was no swipe is where the
   * card has it now, and anything the browser goes on to move it by is read from there.
   */
  followed(at = this._host.at()): void {
    if (!this._kept) return;
    this._kept.at = at;
    this._keepFor();
  }

  /** Where it is now, at another width, is where it was left: what it moves by is read from there. */
  rebase(): void {
    if (this._kept) this._kept.at = this._host.at();
  }

  /** Keeps it where it was left for as long as anything still scrolls it. */
  private _keepFor(): void {
    clearTimeout(this._keeps);
    this._keeps = setTimeout(() => this.unkeep(), LANDING.kept);
  }

  /** Whatever the browser goes on to move it by counts as anything would: the card moves it on, or a hand. */
  unkeep(): void {
    clearTimeout(this._keeps);
    this._keeps = undefined;
    this._kept = null;
  }

  /**
   * A hand stopped what the card was scrolling, which is to come to rest from there as from any scroll.
   *
   * @param way - Which way that went
   */
  takenOver(way: Way): void {
    this.stop();
    this._owes = true;
    this._came = way;
    this._cameAt = this._host.at();
  }

  /**
   * The box was laid out anew, so much larger, with what it shows where it was: what was seen of it is
   * where that would have been.
   *
   * @param by - How much larger, as a ratio
   */
  rescale(by: number): void {
    this._seen = this._seen.map(({ time, at }) => ({ time, at: at * by }));
    this._stood *= by;
    if (this._liftedAt !== undefined) this._liftedAt *= by;
    if (this._cameAt !== undefined) this._cameAt *= by;
    this._leads = undefined;
  }

  /** Where it would be brought from here, if a hand did nothing more; null where it stays as it is. */
  restFromHere(): Rest | null {
    return this._rest(0);
  }

  /** A wheel or a key scrolls it, which is waited for. A browser may have done so before it says so. */
  byHand(): void {
    this.unkeep();
    this._isFlung = false;
    this._nudges = true;
    this._isLifted = false;
    this._liftedAt = undefined;
    this._release?.();
    if (this._owes) this._wait();
  }

  /** Lets go of the box, as it leaves the page. */
  leave(): void {
    this._release?.();
    this.stop();
    this._isTouched = false;
  }

  /** Whatever was heard so far counts no more: it stands, or was put somewhere. */
  stop(keepsWatch = false): void {
    if (!keepsWatch) this.unkeep();
    this._isLifted = false;
    this._owes = false;
    this._came = 0;
    this._cameAt = undefined;
    this._caught = 0;
    this._forget();
  }

  private _forget(): void {
    this._stood = this._host.at();
    clearTimeout(this._quiet);
    this._quiet = undefined;
    this._seen = [];
    this._heard = false;
    this._leads = undefined;
    this._isFlung = false;
  }

  /**
   * Reads where it is, at a time.
   *
   * @param time - When; earlier than now for where it stood before what was heard
   * @param at - Where, if not where it is now
   */
  private _look(time: number, at = this._host.at()): void {
    const [before, last] = this._seen.slice(-2);
    // Turned back, where it scrolls freely: how fast it goes now counts from where it turned, not against
    // what it did before. A swipe of days goes by what it did over all.
    if (
      this._free &&
      before &&
      last &&
      Math.abs(at - last.at) >= 1 &&
      (at - last.at) * (last.at - before.at) < 0
    ) {
      this._seen = [last];
    }
    this._seen.push({ time, at });
    // Two at least: a page that is busy hears of a scroll late, and seldom.
    while (this._seen.length > 2 && time - this._seen[1].time > LANDING.look) this._seen.shift();
  }

  /**
   * Brings it to rest once nothing is heard of it any more.
   *
   * @param ms - For how long
   * @param isAgain - Whether that was waited for before
   */
  private _wait(ms: number = LANDING.quiet, isAgain = false): void {
    clearTimeout(this._quiet);
    const [due, at] = [performance.now() + ms, this._host.at()];
    this._quiet = setTimeout(() => {
      if (this._isTouched) return;
      // On a busy page this may come before the scrolls there were meanwhile are told of.
      const isLate = this._isFlung && !isAgain && performance.now() - due > LANDING.late;
      if (isLate || Math.abs(this._host.at() - at) >= 1) {
        this._wait(ms, isLate);
        return;
      }
      const isFlung = this._isFlung && this._isLoose;
      const rest = !this._free ? this._rest(0) : isFlung || !this._nudges ? null : this._near();
      if (rest) this._land(rest, this._free ? LANDING.nudge : LANDING.slide, isFlung);
      else {
        this.stop();
        this._host.stays?.();
      }
    }, ms);
  }

  /**
   * The start a scroll that stood ended close to: the way it went where that is close, as a wheel's notch
   * goes on, else, after a finger lifted from standing, the nearest; null where neither is. A wheel, keys
   * or the browser bringing something into view never take it back to a start it passed.
   */
  private _near(): Rest | null {
    const at = this._host.at();
    const isClose = (rest: Rest | null) => rest !== null && Math.abs(rest() - at) <= LANDING.near;
    // The way it went last, where it turned back before it stood.
    const way = this._came || (Math.sign(this._went) as Way) || this._caught;
    const isAhead = (rest: Rest | null) => isClose(rest) && way * (rest!() - at) >= 0;
    const onward = this._rest(0, way);
    if (isAhead(onward)) return onward;
    if (this._isLifted) {
      const nearest = this._rest(0, 0);
      return isClose(nearest) ? nearest : null;
    }
    // What the host gives for the way it went may be one behind, for a day it is nearer the start of: the
    // next one that way is the one it goes on to.
    const next = way === 0 ? null : this._host.rests(at, way, false);
    return isAhead(next) ? next : null;
  }

  private _rest(speed: number, toward?: Way): Rest | null {
    const way = toward ?? ((Math.sign(speed || this._went) as Way) || this._came || this._caught);
    const isStill = Math.abs(speed) < this._momentum.least;
    return this._host.rests(this._host.at() + speed * this._momentum.carry, way, isStill);
  }

  private _land(rest: Rest, ms: number, goesOn: boolean, speed = 0): void {
    this.stop();
    if (goesOn) this._brake();
    const least = this._free ? LANDING.nudge : LANDING.slide;
    this._host.land(rest, Math.min(LANDING.most, Math.max(least, ms)), speed);
    this._stood = rest();
  }

  /**
   * Ends what still moves the box by itself, which a browser would go on adding to wherever it is put:
   * each lets go of a box that can't be scrolled.
   */
  private _brake(): void {
    const box = this._host.box();
    if (!box || box.style.overflow) return;
    // An iPhone and an iPad may put a box that can't be scrolled back at its start: it stays where it was.
    const { scrollLeft: left, scrollTop: top } = box;
    box.style.overflow = 'hidden';
    if (box.scrollLeft !== left) box.scrollLeft = left;
    if (box.scrollTop !== top) box.scrollTop = top;
    const until = setTimeout(() => this._release?.(), LANDING.brake);
    this._release = () => {
      this._release = null;
      clearTimeout(until);
      const [left, top] = [box.scrollLeft, box.scrollTop];
      box.style.removeProperty('overflow');
      // Nor does it put the box back anywhere as it may be scrolled again.
      if (box.scrollLeft !== left) box.scrollLeft = left;
      if (box.scrollTop !== top) box.scrollTop = top;
    };
  }

  /** Lets the box be scrolled again where it was kept from that, where it is. */
  unbrake(): void {
    this._release?.();
  }

  /**
   * Hears where the box is now. A finger that stood a while set off no sooner than a frame before it is
   * heard to move again: what it did before counts for nothing of how fast it goes now.
   */
  private _sample(now: number): void {
    const last = this._seen[this._seen.length - 1];
    if (this._isTouched && last && now - last.time > LANDING.look) {
      this._seen = [{ time: now - FRAME, at: last.at }];
    }
    this._look(now);
  }

  /** How far it moved while it was looked at. */
  private get _went(): number {
    const [first] = this._seen;
    return first ? this._seen[this._seen.length - 1].at - first.at : 0;
  }

  private get _speed(): number {
    const [first] = this._seen;
    const last = this._seen[this._seen.length - 1];
    return last.time > first.time ? this._went / (last.time - first.time) : 0;
  }
}

/** What a list says of its days, for where a scroll of it rests. */
export interface Starts {
  /** Where each begins, and after the last where it ends. */
  readonly tops: ReadonlyArray<number>;
  /** How much of them is in view, and how far it can be scrolled. */
  readonly room: number;
  readonly most: number;
  /** Whether they are read a whole one at a time, as the lines of a Summary, or may be long. */
  readonly bySteps: boolean;
}

/**
 * Which of two places a scroll between them rests on.
 *
 * @param part - How far it would end between them, from 0 at the first to 1 at the second
 * @param at - The same for where it is
 * @param way - Which way it goes, or went last
 * @param isStill - Whether it stands by now
 * @returns 0 or 1
 */
export function landsOn(part: number, at: number, way: Way, isStill: boolean): 0 | 1 {
  if (isStill) {
    if (way === 0) return part < 0.5 ? 0 : 1;
    return (way > 0 ? part > LANDING.lean : part >= 1 - LANDING.lean) ? 1 : 0;
  }
  // Never against its movement: what it has passed is behind it.
  if (way > 0 && at > 0) return 1;
  if (way < 0 && at < 1) return 0;
  return part < 0.5 ? 0 : 1;
}

/**
 * The day whose start a scroll rests on. Days of a line or two always come to rest on one, so that the
 * first in view is never cut. One that may be longer than what is in view is only rested on where the
 * scroll ends close to its start; anywhere else in it a reader stays where they stopped.
 *
 * @param starts - The days
 * @param at - How far they are scrolled
 * @param end - Where the scroll would end
 * @param way - Which way it goes, or went last
 * @param isStill - Whether it stands by now
 * @returns Its place among them, or -1 for none: at either end, which are rests of their own, too
 */
export function restNear(
  { tops, room, most, bySteps }: Starts,
  at: number,
  end: number,
  way: Way,
  isStill: boolean,
): number {
  if (tops.length < 2 || end >= most - 1 || end <= 0) return -1;
  // Past an end, where a browser lets a finger pull it, it springs back by itself.
  if (at >= most - 1 || at <= 0) return -1;
  const day = dayAt(tops, end);
  const [top, next] = [tops[day], tops[day + 1]];
  const parts = [end, at].map((px) => (px - top) / (next - top));
  const isLong = !bySteps || next - top > room;
  let to = day + landsOn(parts[0], parts[1], way, isStill);
  if (isLong) {
    // The one it is close to, if any, and never back to one it has passed.
    const isNear = (each: number) => Math.abs(tops[each] - end) <= LANDING.near;
    const near = [day, day + 1].filter((each) => isNear(each) && way * (tops[each] - at) >= 0);
    if (near.length === 0) return -1;
    to = near.includes(to) ? to : near[0];
  }
  // The end of the last one is no start, and one that can't come to the top is none to rest on.
  if (to >= tops.length - 1 || tops[to] > most || Math.abs(tops[to] - at) < 1) return -1;
  return to;
}
