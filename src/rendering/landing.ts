/**
 * How a scroll comes to rest, in every view that lists days, weeks or columns. What a hand moves sideways
 * comes to rest on the start of one of them, with one slide and one curve (`Landing`): a finger's own
 * movement is carried on into it, so nothing stops first and is pulled then; a wheel, a trackpad and keys
 * are waited for. What scrolls up and down is only watched (`observes`): it rests wherever the browser
 * ends it, and the card writes nothing for it (backlog item 1077).
 *
 * No CSS does it here: a browser follows what it snapped to, and what is drawn of these lists is
 * exchanged under it.
 */

import { STEEP } from './glide';
import { watchFingers } from '../utils/fingers';
import { heldBoxes } from '../utils/page-scroll';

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
  /** How long a movement is looked back on for its speed. */
  look: 64,
  /** How long a box is kept from moving on by itself, which takes a browser some frames to hear. */
  brake: 90,
  /** The same at most, where no picture comes. */
  unseen: 1000,
  /** How long a movement is looked back on for how far on the screen is with it. */
  trail: 160,
  /** How fast a fling goes at the most, in pixels a millisecond: what is faster is none. */
  fastest: 10,
  /** How much later than asked for a timer comes on a page too busy to have said what was scrolled. */
  late: 32,
  /** How much of the way to the next one has to be behind it for a scroll that stands to go on there. */
  lean: 0.25,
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
  /** How long the screen is ahead of what the page hears of a scroll, and of what it answers. */
  readonly behind: number;
}

export const MOMENTUM = {
  most: { carry: 250, least: 0.12, quiet: LANDING.quiet, longest: 1200, short: 480, behind: 16 },
  /** An iPhone's and an iPad's, which dies down half as fast. */
  apple: { carry: 500, least: 0.06, quiet: 180, longest: 2200, short: 800, behind: 50 },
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
   * Where a scroll rests, for a box that is brought to rest; one that is only watched is never asked.
   *
   * @param end - Where it would end by itself
   * @param way - Which way it goes, or went last
   * @param isStill - Whether it stands by now, else it is never pulled against the way it goes
   * @returns It, or null where it stays as it is
   */
  rests?(end: number, way: Way, isStill: boolean): Rest | null;
  /**
   * Brings it there; never asked of a box that is only watched.
   *
   * @param rest - What `rests` gave
   * @param ms - How long that takes
   * @param speed - How fast it moved as that began, in pixels a millisecond, which it sets off with
   */
  land?(rest: Rest, ms: number, speed: number): void;
  /** Hears that it came to rest where it is, not brought anywhere. */
  stays?(): void;
}

/**
 * Hears one box's scrolls and has each come to rest.
 *
 * What scrolls up and down is only watched (`observes`): every scroll ends where the browser ends it, a
 * finger's, a wheel's, a trackpad's or the keys', and the card hears that it stays there (`stays`) and
 * moves it nowhere. What a hand moves sideways is brought to a start every time.
 */
export class Landing {
  /**
   * @param _host - What is brought to rest
   * @param _observes - Whether it is only watched, never brought anywhere
   */
  constructor(
    private readonly _host: LandingHost,
    private readonly _observes = false,
  ) {}

  private readonly _momentum = momentum();
  /**
   * Where it was, and when: as each scroll is heard of, and as a finger comes down and lifts, read then
   * whatever was heard, as a busy page hears of a scroll late and seldom.
   */
  private _seen: Array<{ readonly time: number; readonly at: number }> = [];
  /** The same for longer, of what is only watched: how fast a screen goes on with it meanwhile (`sent`). */
  private _trail: Array<{ readonly time: number; readonly at: number }> = [];
  /** Whether it was scrolled since it last stood. */
  private _heard = false;
  /** Where it last stood, which a scroll of one jump alone is told the way by. */
  private _stood = 0;
  private _quiet?: ReturnType<typeof setTimeout>;
  /** Whether a hand has it somewhere it was not brought to rest from yet. */
  private _owes = false;
  /** Whether a finger is on the box, and whether what moves is what one left it with. */
  private _isTouched = false;
  /** Whether a finger was the last hand on it, since the card last let go of it. */
  private _wasTouched = false;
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
  /** Lets the box be scrolled again (`_brake`). */
  private _release: (() => void) | null = null;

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
    this._wait(this._isFlung ? this._momentum.quiet : LANDING.quiet);
    if (this._observes || !this._isFlung || this._seen.length < 2) return;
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
    if (!isDown) {
      // What moved it since it was last heard of; where nothing did, a scroll a moment ago says no less.
      const last = this._seen[this._seen.length - 1];
      moved = last !== undefined && Math.abs(this._host.at() - last.at) >= 1;
      if (moved) this._sample(performance.now());
    }
    this._isTouched = isDown;
    this._wasTouched = true;
    // A movement read as it lifts counts as one heard of before, whichever the browser tells of first.
    this._isFlung = !isDown && (this._heard || moved);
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
      // Lifted from standing still, nothing more comes.
      this._wait(moves ? this._momentum.quiet : LANDING.lift);
      // One that only stopped it leaves it where it was stopped.
    } else if (this._owes) this._wait(LANDING.lift);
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

  /** A wheel or a key scrolls it, which is waited for. A browser may have done so before it says so. */
  byHand(): void {
    this._isFlung = this._wasTouched = false;
    this._release?.();
    if (this._owes) this._wait();
  }

  /**
   * What is in the box moved by so much, and where it is scrolled with it, as where days come in above or
   * grow: that is no movement of a hand's, and ends none.
   *
   * @param by - How far down, in pixels
   */
  moved(by: number): void {
    const along = <T extends { readonly at: number }>(each: T): T => ({
      ...each,
      at: each.at + by,
    });
    this._seen = this._seen.map(along);
    this._trail = this._trail.map(along);
    this._stood += by;
    if (this._cameAt !== undefined) this._cameAt += by;
  }

  /** Lets go of the box, as it leaves the page or something else comes in it, which no fling is to move. */
  leave(): void {
    // One let go of and taken up again at once stays held: it gives itself back.
    if (this.runsOn) this._brake();
    this.stop();
    this._isTouched = this._wasTouched = false;
  }

  /**
   * The card sends the box somewhere, for a press: what a finger left it with ends first, which Safari on a
   * phone goes on with from wherever it is put. Nothing is done to a box that stands.
   *
   * It ends where the screen has it by now, not where it was last heard of, which would be a step back. Only
   * a list is sent on from where it was: what moves sideways comes to rest by itself.
   */
  sent(): void {
    if (this.runsOn) {
      const { ahead } = this;
      this._brake();
      const box = this._host.box();
      if (box && ahead !== 0) box.scrollTop += ahead;
    }
    this.stop();
  }

  /**
   * How far on from where it was last heard of the screen has what is only watched, in pixels: what goes on
   * from there by so much is reckoned from it, as the next days from those in view. Whole ones, as a browser
   * may round where it is put.
   */
  get ahead(): number {
    const [first, last] = [this._trail[0], this._trail[this._trail.length - 1]];
    const took = last ? last.time - first.time : 0;
    // Over less than that a busy page, which hears of several at once, has it far too fast.
    if (!this.runsOn || took <= LANDING.look) return 0;
    // Nor does a page that heard nothing for longer know how far it went.
    const since = performance.now() - last.time + this._momentum.behind;
    return Math.round(((last.at - first.at) / took) * Math.min(LANDING.quiet, since));
  }

  /** Whether what moves the box is no hand's, but came after a finger's, which has left it. */
  get isLeft(): boolean {
    return this._wasTouched && !this._isTouched;
  }

  /** Whatever was heard so far counts no more: it stands, or was put somewhere. */
  stop(): void {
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
    this._trail = [];
    this._heard = false;
    this._leads = undefined;
    this._isFlung = false;
  }

  /**
   * Reads where it is, at a time.
   *
   * @param time - When; earlier than now for where it stood before what was heard
   */
  private _look(time: number): void {
    const at = this._host.at();
    const [before, last] = this._seen.slice(-2);
    // Turned back, where it is only watched: how fast it goes now counts from where it turned, not against
    // what it did before. A swipe of days goes by what it did over all.
    if (
      this._observes &&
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
      // What is only watched rests wherever it ended, however it was moved.
      const rest = this._observes ? null : this._rest(0);
      if (rest) this._land(rest, LANDING.slide, isFlung);
      else {
        this.stop();
        this._host.stays?.();
      }
    }, ms);
  }

  private _rest(speed: number): Rest | null {
    const way = (Math.sign(speed || this._went) as Way) || this._came || this._caught;
    const isStill = Math.abs(speed) < this._momentum.least;
    return this._host.rests?.(this._host.at() + speed * this._momentum.carry, way, isStill) ?? null;
  }

  private _land(rest: Rest, ms: number, goesOn: boolean, speed = 0): void {
    this.stop();
    if (goesOn) this._brake();
    this._host.land?.(rest, Math.min(LANDING.most, Math.max(LANDING.slide, ms)), speed);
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
    const { clientWidth } = box;
    const { boxSizing, paddingInlineEnd: end } = box.style;
    box.style.overflow = 'hidden';
    heldBoxes.add(box);
    // A scrollbar that takes room leaves it empty meanwhile, or everything in the box would wrap anew. Not by
    // `scrollbar-gutter`, which WebKit drops with the bar.
    const bar = box.clientWidth - clientWidth;
    if (bar > 0) {
      const { paddingInlineEnd } = getComputedStyle(box);
      box.style.boxSizing = 'border-box';
      box.style.paddingInlineEnd = `calc(${paddingInlineEnd || '0px'} + ${bar}px)`;
    }
    if (box.scrollLeft !== left) box.scrollLeft = left;
    if (box.scrollTop !== top) box.scrollTop = top;
    const release = () => {
      if (this._release === release) this._release = null;
      cancelAnimationFrame(frame);
      clearTimeout(until);
      const [left, top] = [box.scrollLeft, box.scrollTop];
      box.style.removeProperty('overflow');
      if (bar > 0) Object.assign(box.style, { boxSizing, paddingInlineEnd: end });
      heldBoxes.delete(box);
      // Nor does it put the box back anywhere as it may be scrolled again.
      if (box.scrollLeft !== left) box.scrollLeft = left;
      if (box.scrollTop !== top) box.scrollTop = top;
    };
    // From the first picture on: a page that takes longer to draw one would have shown it nothing. None comes
    // where nobody sees it.
    let until = setTimeout(release, LANDING.unseen);
    const frame = requestAnimationFrame(() => {
      clearTimeout(until);
      until = setTimeout(release, LANDING.brake);
    });
    this._release = release;
  }

  /**
   * Whether what a finger left the box with may still move it. A page too busy to tell of a movement until
   * the finger was gone never took it for a fling, so one still heard of counts as well.
   */
  get runsOn(): boolean {
    return this.isLeft && (this._isFlung || this._owes);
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
    if (this._observes) this._note(now);
  }

  /** Hears the same for how far the screen is ahead (`ahead`), over longer. */
  private _note(now: number): void {
    const at = this._host.at();
    const [first, last] = [this._trail[0], this._trail[this._trail.length - 1]];
    // What it did before it turned, or stood, says nothing of how fast it goes, nor what no finger does:
    // a phone that goes on with a fling undoes what the card corrected.
    const by = last ? at - last.at : 0;
    const took = last ? now - last.time : 0;
    const isOther = Math.abs(by) > LANDING.fastest * Math.max(FRAME, took);
    const isTurned = last !== undefined && by * (last.at - first.at) < 0;
    if (isOther || isTurned || took > LANDING.quiet) this._trail = [];
    this._trail.push({ time: now, at });
    while (this._trail.length > 2 && now - this._trail[1].time > LANDING.trail) this._trail.shift();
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
 * Hears a box the card only ever sends to its start, so that no fling goes on from there (`sent`).
 *
 * @param box - What scrolls up and down
 * @param signal - Ends it, with everything it listens to
 * @returns What ends a fling
 */
export function watchFlings(box: HTMLElement, signal: AbortSignal): Landing {
  const landing = new Landing({ box: () => box, at: () => box.scrollTop }, true);
  const on = { passive: true, signal };
  watchFingers(box, signal, (down) => landing.finger(down));
  box.addEventListener('scroll', () => landing.scrolled(), on);
  for (const type of ['wheel', 'keydown'] as const) {
    box.addEventListener(type, () => landing.byHand(), on);
  }
  return landing;
}
