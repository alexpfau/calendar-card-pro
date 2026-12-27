/**
 * The days of a Planner on a card with no room for 31 of them, which scroll sideways in a scroller of
 * their own inside the one of the months: one for both ways would let a swipe up drift sideways in
 * WebKit. The dates over them stay at the top of the other one, so they follow by script.
 *
 * How far the days are scrolled is held as days, so that it is found again in another width: at a day
 * they were brought to, today as a rule, or wherever somebody scrolled them.
 */

import type { Across } from './planner-fit';
import { FADE, fadeEdges } from '../rendering/edge-fade';
import { getLocalDateKey } from '../utils/dates';
import * as Zone from '../utils/zone';

/** The dates there are, whatever a month has of them. */
const DATES = 31;

/**
 * How long the days fade beside the names. Shorter than elsewhere: a trip that began earlier has its
 * title there.
 */
const LEAD = 16;

/** How long a scroll begun here may stand still before it is taken to have ended somewhere else. */
const STILL = 160;

/** What it asks of the view. */
export interface SidewaysHost {
  rightToLeft(): boolean;
}

export class Sideways {
  /**
   * @param _host - The view
   * @param _moved - Hears that the days were scrolled
   * @param _brings - Whether a day a key goes to is brought into view by {@link bring}, not as focus comes
   */
  constructor(
    private readonly _host: SidewaysHost,
    private readonly _moved: () => void,
    private readonly _brings: boolean,
  ) {}

  /** The day still to be brought into view, and whether only as far as it takes. */
  private _to: { readonly day: Date; readonly near: boolean } | undefined = {
    day: new Date(),
    near: false,
  };
  /** The day last brought into view, until somebody scrolls: another width keeps it there. */
  private _kept: Date | undefined;
  /** The day it was last drawn on: as another one begins, today comes into view again. */
  private _drawnOn = getLocalDateKey(new Date());
  /** How many days are scrolled past the start. */
  private _days = 0;
  /** Where they were put, in pixels, and in which room. */
  private _put = 0;
  private _room = '';
  /** Whether they are still on their way there, and what ends that where they don't arrive. */
  private _still: ReturnType<typeof setTimeout> | undefined;
  /** What scrolls, and the dates that follow it. */
  private _element: HTMLElement | undefined;
  private _dates: HTMLElement | undefined;
  private _across: Across | undefined;

  /** What fades the days' edges, and the dates' with them. */
  readonly fades = () =>
    fadeEdges({
      axis: 'x',
      pins: () => ({ lead: LEAD }),
      says: '.year-planner',
      follows: this._brings,
    });

  /**
   * Has a day in view at the next draw.
   *
   * @param day - Any moment of the day
   * @param near - Whether to scroll only as far as that takes, rather than to have it in the middle
   */
  bring(day: Date, near = false): void {
    this._to = { day, near };
  }

  /**
   * Has the days stand where they should, once they are drawn.
   *
   * @param planner - The Planner
   * @param across - What its days are measured by, or undefined where all of them are in view
   * @param held - The day that has focus
   */
  place(planner: HTMLElement, across: Across | undefined, held?: Date): void {
    const today = getLocalDateKey(new Date());
    if (today !== this._drawnOn && this._kept && getLocalDateKey(this._kept) === this._drawnOn) {
      this._to ??= { day: new Date(), near: false };
    }
    this._drawnOn = today;
    const element = planner.querySelector<HTMLElement>('.year-across') ?? undefined;
    const wasSeen = element === this._element;
    this._element = element;
    this._dates = planner.querySelector<HTMLElement>('.year-strip') ?? undefined;
    this._across = across;
    if (!across || !element) {
      // A day waits for a width at which the days scroll, and all of them are in view until then.
      this._kept = this._to?.day ?? this._kept;
      this._to = undefined;
      this._room = '';
      return;
    }
    const { day } = across;
    const room = this._roomOf(element);
    const isSame = wasSeen && room === this._room;
    if (!isSame && !this._to && (held || this._kept)) {
      this._to = held ? { day: held, near: true } : { day: this._kept!, near: false };
    }
    this._room = room;
    if (isSame && !this._to) return;
    let px = isSame ? Math.abs(element.scrollLeft) : this._days * day;
    let glides = false;
    if (this._to) {
      const date = Zone.date(this._to.day);
      const view = this._view(element);
      px = this._to.near
        ? Math.max(date * day + FADE - view, Math.min(px, (date - 1) * day - LEAD))
        : (date - 0.5) * day - view / 2;
      glides = isSame && !this._to.near;
      this._kept = this._to.day;
      this._to = undefined;
    }
    this._put = Math.round(Math.max(0, Math.min(px, DATES * day - this._view(element))));
    this._days = this._put / day;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const left = this._put * (this._host.rightToLeft() ? -1 : 1);
    if (glides && !calm && Math.abs(element.scrollLeft - left) >= 1) {
      this._waitStill();
      element.scrollTo({ left, behavior: 'smooth' });
      return;
    }
    element.scrollLeft = left;
    this._follow();
  }

  /** The days were scrolled: the dates go along, and where somebody went is taken in. */
  readonly scrolled = (): void => {
    this._follow();
    this._moved();
    const element = this._element;
    // What a browser moves as the room changes says nothing of a reader.
    if (!element || !this._across || this._to || this._roomOf(element) !== this._room) return;
    const at = Math.abs(element.scrollLeft);
    if (Math.abs(at - this._put) < 1) {
      this._end();
      return;
    }
    if (this._still !== undefined) {
      this._waitStill();
      return;
    }
    this._kept = undefined;
    this._put = at;
    this._days = at / this._across.day;
  };

  /** The first and the last date in sight between the fades; undefined until it stands where it should. */
  get sight(): readonly [first: number, last: number] | undefined {
    const [element, across] = [this._element, this._across];
    if (!across) return [1, DATES];
    if (!element || this._to || this._still !== undefined) return undefined;
    const at = Math.abs(element.scrollLeft);
    const view = this._view(element);
    const left = Math.max(0, DATES * across.day - view - at);
    const first = Math.ceil((at + Math.min(at, LEAD) - 1) / across.day) + 1;
    // What follows the 31st fades like a day, so the fade is measured from where the scroller ends.
    const last = Math.floor((at + element.clientWidth - Math.min(left, FADE) + 1) / across.day);
    return [first, Math.max(first, Math.min(DATES, last))];
  }

  /** Lets go, as the card shows something else; the place is kept for the way back. */
  leave(): void {
    this._end();
    this._element = this._dates = undefined;
  }

  private _follow(): void {
    if (this._element && this._dates) this._dates.scrollLeft = this._element.scrollLeft;
  }

  private _waitStill(): void {
    this._end();
    this._still = setTimeout(() => {
      this._still = undefined;
      this.scrolled();
    }, STILL);
  }

  private _end(): void {
    clearTimeout(this._still);
    this._still = undefined;
  }

  /** How much of the days is in view. */
  private _view(element: HTMLElement): number {
    return Math.max(0, element.clientWidth - this._across!.room);
  }

  private _roomOf(element: HTMLElement): string {
    return [element.clientWidth, this._across!.day].join();
  }
}
