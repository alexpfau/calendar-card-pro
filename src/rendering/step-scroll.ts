/**
 * Scrolls a list of days by ‹ and › in the room it has, for a list that has an end: a page of List or
 * Summary, and a year's dates. What there is to see is read off the page at each press
 * (`utils/day-steps.ts` says how far a step goes), and nothing is watched before the first.
 */

import { FADE, drawnScale, offRest } from './edge-fade';
import { TIMING } from '../config/constants';
import { type DaySpan, SLACK, type Span, stepBack, stepOn } from '../utils/day-steps';
import { prefersReducedMotion } from '../utils/media';

/** The room a focus ring keeps beyond the fade, which a row that a tall day goes on with has as well. */
const RING = 4;

/** The most of a list a step goes on to show with the rest, rather than leave it for another. */
const LITTLE = 2 * (FADE + RING);

/** What a hand scrolls with. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/** What a list says of its days. */
export interface StepDays {
  readonly days: ReadonlyArray<DaySpan>;
  /** How much of the area's top is covered by what stays there. */
  readonly top: number;
  /** The same of what is in view, where a day takes it in: the name of a month over its rows. */
  readonly over?: number;
}

/** What is in view once a step has ended: the first of the days and the last, by their places. */
export interface Stepped {
  readonly first: number;
  readonly last: number;
}

/** One list's steps. */
export class StepScroll {
  private _area: HTMLElement | null = null;
  /** Where a step under way ends, which the next one goes on from. */
  private _aim: number | null = null;
  /** Where the list was put last, and whether that is a day's own start, whose first line no fade pales. */
  private _put = 0;
  private _rests = false;
  /** Holds a list opened at its end there, until it is scrolled. */
  private _ends: ResizeObserver | null = null;
  private _settling?: ReturnType<typeof setTimeout>;

  /**
   * @param _measure - Reads the days of an area as they are laid out
   * @param _left - Hears that the list was scrolled on from where a step had put it
   */
  constructor(
    private readonly _measure: (area: HTMLElement) => StepDays,
    private readonly _left: () => void,
  ) {}

  /** Where the list stands, or will once a step under way has ended. */
  private _at(area: HTMLElement): number {
    return this._area === area && this._aim !== null ? this._aim : area.scrollTop;
  }

  /**
   * Whether there is more of the list that way.
   *
   * @param area - What scrolls
   * @param direction - `-1` for back, `1` for on
   */
  leadsOn(area: HTMLElement | null, direction: -1 | 1): boolean {
    if (!area || area.clientHeight <= 0) return false;
    const at = this._at(area);
    return direction < 0 ? at > 1 : at < area.scrollHeight - area.clientHeight - 1;
  }

  /**
   * Goes on or back in the list.
   *
   * @param area - What scrolls
   * @param direction - `-1` for back, `1` for on
   * @returns What is in view then, or null at that end of it
   */
  step(area: HTMLElement | null, direction: -1 | 1): Stepped | null {
    if (!area || !this.leadsOn(area, direction)) return null;
    const read = this._measure(area);
    const { view, fade } = this._view(area, read, this._at(area));
    const step = direction > 0 ? stepOn : stepBack;
    const to = step(read.days, view, fade + Math.min(RING, fade / 4)) - read.top;
    const most = area.scrollHeight - area.clientHeight;
    let at = Math.min(Math.max(0, to), most);
    // Not a last press for a line or two, where all that cuts off at the top has just been in view.
    const rest = most - at;
    const isDay = read.days.some(({ from }) => Math.abs(from - read.top - at) < 1);
    const wasSeen = rest <= LITTLE && at + read.top + rest + fade <= view.to;
    if (direction > 0 && (rest <= SLACK || wasSeen)) at = most;
    this._go(area, at, isDay && (at < most || rest <= SLACK), !prefersReducedMotion());
    return this._stepped(area, read, at);
  }

  /**
   * Puts a list just drawn at its top or, as somebody comes back to it from what follows, at its end.
   *
   * @param area - What scrolls
   * @param atEnd - Whether at its end
   * @returns What is in view there, or null where all of the list is
   */
  open(area: HTMLElement, atEnd: boolean): Stepped | null {
    const most = area.scrollHeight - area.clientHeight;
    if (area.clientHeight <= 0 || most <= 1) return null;
    const at = atEnd ? most : 0;
    this._go(area, at, false, false);
    if (atEnd) this._holdEnd(area);
    return this._stepped(area, this._measure(area), at);
  }

  /** Has a scroll under way end where it is, which a browser would go on with in what is drawn next. */
  private _halt(): void {
    const area = this._area;
    if (area && this._settling !== undefined) {
      area.scrollTo?.({ top: area.scrollTop, behavior: 'instant' });
    }
    this._aim = null;
  }

  /** Lets go of the list. */
  leave(): void {
    this._halt();
    clearTimeout(this._settling);
    this._settling = undefined;
    this._ends?.disconnect();
    this._ends = null;
    const area = this._area;
    if (!area) return;
    this._area = null;
    area.removeEventListener('scroll', this._scrolled);
    for (const type of HANDS) area.removeEventListener(type, this._hand);
    offRest.delete(area);
  }

  /** Keeps a list at its end while what is measured once it is drawn makes it longer. */
  private _holdEnd(area: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    this._ends = new ResizeObserver(() => {
      const most = area.scrollHeight - area.clientHeight;
      if (most <= this._put + 1 || Math.abs(area.scrollTop - this._put) > 1) return;
      area.scrollTop = this._put = most;
      this._aim = null;
    });
    for (const each of [area, ...area.children]) this._ends.observe(each);
  }

  /** What is in view under what stays at the top, and the fade at either end of that. */
  private _view(area: HTMLElement, { top }: StepDays, at: number): { view: Span; fade: number } {
    const room = Math.max(1, area.clientHeight - top);
    // As long as `edge-fade.ts` draws it. At the foot a day counts as read to where half of it shows.
    const fade = Math.min(FADE, room / 3);
    return { view: { from: at + top, to: at + top + room - fade / 2 }, fade };
  }

  /** What is drawn and clear once the list stands somewhere. */
  private _stepped(area: HTMLElement, read: StepDays, at: number): Stepped {
    const { days, over = 0 } = read;
    const { view, fade } = this._view(area, read, at);
    const rests = days.some(({ from }) => Math.abs(from - view.from) <= SLACK);
    const from = view.from + over;
    const isClear = ({ to, line }: DaySpan): boolean =>
      line ? line.from >= from - SLACK : to > from + (rests ? 1 : fade);
    const first = Math.max(0, days.findIndex(isClear));
    let last = first;
    while (last + 1 < days.length && days[last + 1].to <= view.to + 1) last += 1;
    const atEnd = at >= area.scrollHeight - area.clientHeight - 1;
    return { first, last: atEnd ? days.length - 1 : last };
  }

  private _go(area: HTMLElement, at: number, isDay: boolean, smooth: boolean): void {
    this._ends?.disconnect();
    this._ends = null;
    if (area !== this._area) {
      this.leave();
      this._area = area;
      area.addEventListener('scroll', this._scrolled, { passive: true });
      for (const type of HANDS) area.addEventListener(type, this._hand, { passive: true });
      offRest.set(area, () =>
        this._rests && Math.abs(area.scrollTop - this._put) < 1 ? 0 : Infinity,
      );
    }
    this._aim = this._put = at;
    this._rests = isDay;
    area.scrollTo?.({ top: at, behavior: smooth ? 'smooth' : 'instant' });
    this._settle();
  }

  /** A hand takes over from a step under way. */
  private readonly _hand = (ev: Event): void => {
    if (this._aim === null || !this._area) return;
    if (ev.type === 'pointerdown' && ev.target !== this._area) return;
    // A browser ignores the wheel until such a scroll has ended.
    if (ev.type === 'wheel') this._halt();
    this._aim = null;
  };

  private readonly _scrolled = (ev: Event): void => {
    if (ev.target === this._area) this._settle();
  };

  private _settle(): void {
    clearTimeout(this._settling);
    this._settling = setTimeout(() => {
      this._settling = undefined;
      const area = this._area;
      this._aim = null;
      if (area && Math.abs(area.scrollTop - this._put) > 1) this._left();
    }, TIMING.READING_SETTLED);
  }
}

/**
 * A box in the list as laid out, whatever transform draws the card scaled.
 *
 * @param area - What scrolls
 * @returns Reads a box from the list's own top
 */
export function spansIn(area: HTMLElement): (box: Element) => Span {
  const scale = drawnScale(area);
  const top = area.getBoundingClientRect().top;
  const at = (y: number): number => (y - top) / scale + area.scrollTop;
  return (box) => {
    const { top: from, bottom: to } = box.getBoundingClientRect();
    return { from: at(from), to: at(to) };
  };
}
