/**
 * One slide up or down of what belongs together, as a month that is turned: its weeks as one sheet, the days
 * of its list each by itself, all by one clock. The browser plays it, so a page that is busy drawing what
 * comes holds nothing up. Nothing is moved for good meanwhile: what scrolls stays where it is until the
 * slide is over, and only then is put there, in one go with the transforms' end. So a finger that scrolls
 * meanwhile does that on top of it, and another turn bends the same slide on (`slide-path.ts`).
 */

import { type Leg, bent, betweenFrames, framesOf, lasts, placeAt, speedAt } from './slide-path';

/** How long a turn takes, in milliseconds, and how fast it sets off, by its average speed (`carried`). */
export const TURN = { ms: 320, pace: 0.6 } as const;

/**
 * How much later than it is asked for a slide under way changes its way, in milliseconds. Safari shows the
 * way it had for up to that long, and would fall back from there.
 */
const SCREEN_LAGS = 80;

/** How much later than it should it is taken to be over, where the browser says nothing of it. */
const OVERDUE = 200;

/** How far apart its places are looked at, in milliseconds. */
const FRAME = 16;

/** After how long it is there on a page that shows nobody a frame, in milliseconds. */
const UNSEEN = 2000;

/** What the to-dos' stylesheet names its anchors by in place of their own names (`todos/styles.ts`). */
const ANCHOR = '--calendar-card-moving-anchor';

interface Part {
  /** How far from its own place it stands while nothing has gone yet. */
  readonly off: number;
  motion?: Animation;
}

export class SheetSlide {
  private readonly _parts = new Map<HTMLElement, Part>();
  private _legs: Leg[] = [];
  private _began: number | null = null;
  private _to = 0;
  private _next: (() => void) | undefined;
  private _over?: ReturnType<typeof setTimeout>;

  /** @param _rests - Hears that it is over: what moved is to be put there, and then let go of (`end`) */
  constructor(private readonly _rests: () => void) {}

  /** Whether it is on its way, or about to be. */
  get runs(): boolean {
    return this._next !== undefined || this._legs.length > 0;
  }

  /** How far it goes in all, in pixels, up above 0. */
  get way(): number {
    return this._to;
  }

  /** What moves. */
  get parts(): Iterable<HTMLElement> {
    return this._parts.keys();
  }

  has(el: Element): boolean {
    return this._parts.has(el as HTMLElement);
  }

  /** How far under its own place something on the sheet stands. */
  offOf(el: HTMLElement): number {
    return this._parts.get(el)?.off ?? 0;
  }

  /**
   * Has something go along.
   *
   * @param el - It
   * @param off - How far under its own place it stands on the sheet, in pixels
   */
  add(el: HTMLElement, off = 0): void {
    if (this._parts.has(el)) return;
    const part: Part = { off };
    this._parts.set(el, part);
    // Its layer is painted where it is before anything moves, or the first of the way would go unseen.
    el.style.transform = this._at(part, this._gone(0));
    el.style.willChange = 'transform';
    // WebKit leaves it to the page to move what holds an anchor, as the day line's rings are: a busy one stands.
    if ((el.shadowRoot ?? el).querySelector('.todo-cell')) el.style.setProperty(ANCHOR, 'none');
    if (this._legs.length > 0) this._play(el, part);
  }

  /** Has something go along no longer. */
  drop(el: HTMLElement): void {
    this._parts.get(el)?.motion?.cancel();
    this._parts.delete(el);
    letGo(el);
  }

  /**
   * Sets off, or goes on from a slide under way.
   *
   * @param by - How far, in pixels: up above 0, down below
   */
  go(by: number): void {
    this._to += by;
    const { ms, pace } = TURN;
    // Where a browser plays nothing it is there at once.
    if (![...this._parts.keys()].some((el) => typeof el.animate === 'function')) {
      this._rests();
      return;
    }
    if (this._legs.length === 0) {
      clearTimeout(this._over);
      this._over = setTimeout(() => this._rests(), UNSEEN);
      // Asked for again before it set off, it does so as soon all the same.
      if (this._next) return;
      // Once its layers were painted, which the second frame comes after however long that takes.
      this._next = betweenFrames(2, () => {
        this._next = undefined;
        this._legs = [{ at: 0, ms, from: 0, to: this._to, sets: (pace * this._to) / ms, ends: 0 }];
        this._began = performance.now();
        for (const [el, part] of this._parts) this._play(el, part);
        this._wait();
      });
      return;
    }
    const time = performance.now() - this._began! + SCREEN_LAGS;
    const sets = speedAt(this._legs, time);
    this._legs = bent(this._legs, time, { to: this._to, ms, sets });
    for (const part of this._parts.values()) {
      const effect = part.motion?.effect as KeyframeEffect | undefined;
      const { frames, duration } = this._frames(part);
      effect?.setKeyframes(frames);
      effect?.updateTiming({ duration });
    }
    this._wait();
  }

  /** Lets go of all that moved, which stands in its own place from then on. */
  end(): void {
    this._next?.();
    this._next = undefined;
    clearTimeout(this._over);
    for (const [el, { motion }] of this._parts) {
      motion?.cancel();
      letGo(el);
    }
    this._parts.clear();
    this._legs = [];
    this._began = null;
    this._to = 0;
  }

  /** How far it has gone for sure, as the screen is late to show it. */
  get seen(): number {
    return this._gone(SCREEN_LAGS);
  }

  /** The same by the next frames and a while ago: what the screen shows lies between. */
  get shows(): readonly [number, number] {
    const [was, goes] = [this.seen, this._gone(-SCREEN_LAGS)];
    return [Math.min(was, goes), Math.max(was, goes)];
  }

  /** The least and the most it will have gone from now on: one turned back goes on for a while first. */
  get passes(): readonly [number, number] {
    const gone = [this.seen, this._to];
    const until = this._legs.length > 0 ? lasts(this._legs) : 0;
    const now = performance.now() - this._began!;
    for (let time = now; time < until; time += FRAME)
      gone.push(placeAt(this._legs, Math.max(0, time)));
    return [Math.min(...gone), Math.max(...gone)];
  }

  /** How far it had gone so long ago. */
  private _gone(ago: number): number {
    const time = performance.now() - this._began! - ago;
    return this._legs.length === 0 ? 0 : placeAt(this._legs, Math.max(0, time));
  }

  private _at({ off }: Part, gone: number): string {
    return `translateY(${off - gone}px)`;
  }

  private _frames(part: Part): ReturnType<typeof framesOf> {
    return framesOf(this._legs, (gone) => this._at(part, gone));
  }

  private _play(el: HTMLElement, part: Part): void {
    const { frames, duration } = this._frames(part);
    // Held at either end: a frame may have a time from before it began, and show what the style says.
    part.motion = el.animate(frames, { duration, fill: 'both' });
    // All by one clock, and from now on: left to the browser, each stands for one more frame of the page's.
    part.motion.startTime = this._began;
    part.motion.finished?.catch(() => undefined);
  }

  /** Waits for its end, by the browser's word or the clock's. */
  private _wait(): void {
    clearTimeout(this._over);
    const legs = this._legs;
    const over = (): void => {
      if (this._legs === legs) this._rests();
    };
    const [motion] = [...this._parts.values()].flatMap((part) => part.motion ?? []);
    this._over = setTimeout(over, lasts(legs) - (performance.now() - this._began!) + OVERDUE);
    if (motion) motion.onfinish = over;
  }
}

/** Leaves something where it is laid out. */
function letGo(el: HTMLElement): void {
  for (const name of ['transform', 'will-change', ANCHOR]) el.style.removeProperty(name);
  if (!el.getAttribute('style')) el.removeAttribute('style');
}
