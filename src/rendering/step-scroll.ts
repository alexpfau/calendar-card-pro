/**
 * Scrolls a list of days in the room it has, for a list that has an end: a page of List or Summary, and
 * a year's dates. ‹ and › go by what is in view (`utils/day-steps.ts` says how far), and a hand's scroll
 * comes to rest as in any other view (`landing.ts`). What there is to see is read off the page at a press
 * and as a scroll begins.
 */

import { FADE, drawnScale, offRest } from './edge-fade';
import { glide, keepNotch, notchOf } from './glide';
import { LANDING, Landing, type Way } from './landing';
import { TIMING } from '../config/constants';
import { type DaySpan, SLACK, type Span, stepBack, stepOn } from '../utils/day-steps';
import { watchFingers } from '../utils/fingers';
import { watchSizes } from '../utils/rests';

/** The room a focus ring keeps beyond the fade, which a row that a tall day goes on with has as well. */
const RING = 4;

/** The most of a list a step goes on to show with the rest, rather than leave it for another. */
const LITTLE = 2 * (FADE + RING);

/** The least room a step goes by: a line of a list, where less than that is left under what stays. */
const LINE = 24;

/** What a hand scrolls with, and what has the browser scroll: focus coming in. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown', 'focusin'] as const;

/** A day with what it is known by, however the list is drawn. */
export interface StepDay extends DaySpan {
  readonly key: string;
}

/** What a list says of its days. */
export interface StepDays {
  readonly days: ReadonlyArray<StepDay>;
  /** How much of the area's top is covered by what stays there. */
  readonly top: number;
  /** Whether each is a row of its own, so that only one wholly in view is said to be. */
  readonly areLines?: boolean;
}

/** What is in view once a step has ended: the first of the days and the last, by their places. */
export interface Stepped {
  readonly first: number;
  readonly last: number;
}

/** What a step brings to the top: a day or a place in it, not so many pixels, which change with what is drawn. */
interface Goal {
  /** The day and those after it, for one that is gone by then; none for the list's end. */
  readonly keys: ReadonlyArray<string>;
  readonly within: Within;
  /** Which of a tall day's rows that is in: by what it draws, else as one of how many. */
  readonly row?: {
    readonly key?: string;
    readonly at: number;
    readonly of: number;
    readonly within: Within;
  };
}

/** How far into something, in pixels before it and as a part of it from there on. */
interface Within {
  readonly px: number;
  readonly part: number;
}

const within = ({ from, to }: Span, y: number): Within => ({
  px: Math.min(SLACK, y - from),
  part: y - from > SLACK ? (y - from) / (to - from) : 0,
});
const placeIn = ({ from, to }: Span, { px, part }: Within): number =>
  from + (part > 0 ? part * (to - from) : px);

/** One list's steps. */
export class StepScroll {
  private _area: HTMLElement | null = null;
  /** Where a step under way ends, which the next one goes on from. */
  private _aim: number | null = null;
  /** Ends its scroll where it is, or one's to where it comes to rest. */
  private _glides: (() => number) | null = null;
  /** Where the list was put last, and whether that is a day's own start, whose first line no fade pales. */
  private _put = 0;
  private _rests = false;
  /** What it was put at, until somebody scrolls it, and how far down that was as last laid out. */
  private _goal: Goal | null = null;
  private _aimed = 0;
  /** Where the card last had the list stand, which a hand's scroll leaves (`_left`). */
  private _stood = 0;
  /**
   * Whether a hand has the list, from its first scroll until it rests: what is in view is read at each of
   * its scrolls, and the list is put back by it at most once, where what is drawn above moves.
   */
  private _byHand = false;
  private _wrote = false;
  /** When the hand last moved the list or wheeled it: a wheel after a quiet that long is another gesture. */
  private _handAt = -Infinity;
  /** Hears that what is drawn is another size, and of what. */
  private _sizes: ResizeObserver | null = null;
  private _sized = new WeakSet<Element>();
  private _settling?: ReturnType<typeof setTimeout>;
  private _listens = new AbortController();
  /**
   * Hears a hand's scrolls, which end where the browser ends them: nothing brings the list anywhere. Where
   * one comes to rest, the list keeps that place as what is drawn changes, as it keeps a step's.
   */
  private readonly _landing = new Landing(
    {
      box: () => this._area,
      at: () => this._area?.scrollTop ?? 0,
      stays: () => this._keepHere(),
    },
    true,
  );

  /**
   * @param _measure - Reads the days of an area as they are laid out
   * @param _left - Hears that the list was scrolled on from where a step had put it
   * @param _again - Hears what is in view where that was put in its place again, as something else is drawn
   */
  constructor(
    private readonly _measure: (area: HTMLElement) => StepDays,
    private readonly _left: () => void,
    private readonly _again: (stepped: Stepped) => void,
  ) {}

  /**
   * Where the list stands, or will once a step under way has ended. One at rest counts from where it was
   * put, less than a pixel from where a browser that rounds has it, so that the next step leads to the same
   * place whether it comes during the last one or after it.
   */
  private _at(area: HTMLElement): number {
    const { scrollTop } = area;
    if (this._area !== area) return scrollTop;
    if (this._aim !== null) return this._aim;
    // Under a fling it is on from where that was last heard of.
    const { ahead } = this._landing;
    if (ahead !== 0) {
      return Math.min(Math.max(0, scrollTop + ahead), area.scrollHeight - area.clientHeight);
    }
    return Math.abs(scrollTop - this._aimed) < 1 ? this._aimed : scrollTop;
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
    // From where a fling really ends, which a browser may round.
    if (area === this._area) this._landing.sent();
    const read = this._measure(area);
    const { view, fade } = this._view(area, read, this._at(area));
    const step = direction > 0 ? stepOn : stepBack;
    const to = step(read.days, view, fade + Math.min(RING, fade / 4), read.top) - read.top;
    const most = area.scrollHeight - area.clientHeight;
    let at = Math.min(Math.max(0, to), most);
    // Not a last press for a line or two, where all that cuts off at the top has just been in view.
    const rest = most - at;
    const wasSeen = rest <= LITTLE && at + read.top + rest + fade <= view.to;
    if (direction > 0 && (rest <= SLACK || wasSeen)) at = most;
    this._go(area, read, at, LANDING.slide);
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
    const read = this._measure(area);
    this._go(area, read, at, 0, atEnd);
    return this._stepped(area, read, at);
  }

  /**
   * Hears a list's scrolls from here on, after every update that may have drawn others.
   *
   * @param area - What scrolls
   */
  watch(area: HTMLElement): void {
    if (area === this._area) return;
    this.leave();
    this._area = area;
    this._put = this._aimed = this._stood = area.scrollTop;
    const { signal } = this._listens;
    area.addEventListener('scroll', this._scrolled, { passive: true, signal });
    for (const type of HANDS) area.addEventListener(type, this._hand, { passive: true, signal });
    watchFingers(area, signal, (down) => {
      if (down) this._catch();
      this._landing.finger(down);
    });
    offRest.set(area, () =>
      this._rests && Math.abs(area.scrollTop - this._put) < 1 ? 0 : Infinity,
    );
  }

  /**
   * Scrolls the list back to its top.
   *
   * @param area - What scrolls
   * @returns Whether it does
   */
  toStart(area: HTMLElement | null): boolean {
    if (!this.leadsOn(area, -1)) return false;
    this._go(area!, this._measure(area!), 0, LANDING.slide);
    return true;
  }

  /** Whether the list is on its way somewhere. */
  get slides(): boolean {
    return this._glides !== null;
  }

  /**
   * Has the list slide to where it was just put.
   *
   * @param area - What scrolls
   * @param from - How far down it was before
   */
  slideFrom(area: HTMLElement, from: number): void {
    const to = area.scrollTop;
    if (Math.abs(to - from) < 1) return;
    area.scrollTop = from;
    this._go(area, this._measure(area), to, LANDING.slide);
  }

  private _stop(): void {
    this._halt();
    this._landing.stop();
  }

  /** Has the list stay where it is, whatever scrolls it by itself. */
  private _halt(): void {
    this._glides?.();
    this._glides = this._aim = null;
  }

  /** A hand takes the list on its way somewhere, or anywhere else. */
  private _catch(ev?: Event): void {
    const area = this._area;
    const [aim, last] = [this._aim, this._glides?.()];
    this._halt();
    if (!area || aim === null || last === undefined) return;
    this._landing.takenOver(Math.sign(notchOf(area, ev) || aim - area.scrollTop) as Way);
    keepNotch(area, ev, last, 'scrollTop', this._listens.signal);
  }

  /** The list is sent somewhere by something else than a step, which a hand's fling is not to go on from. */
  sent(): void {
    this._landing.sent();
  }

  /** Lets go of the list. */
  leave(): void {
    clearTimeout(this._settling);
    this._settling = undefined;
    this.letGo();
    this._halt();
    this._landing.leave();
    this._rests = this._byHand = this._wrote = false;
    if (!this._area) return;
    this._listens.abort();
    this._listens = new AbortController();
    offRest.delete(this._area);
    this._area = null;
  }

  /** Has the list stay wherever it is from here on, whatever is drawn. */
  letGo(): void {
    this._goal = null;
    this._sizes?.disconnect();
    this._sizes = null;
  }

  /**
   * Puts the list back where a step had put it, or has the one under way go there, as its days are drawn
   * anew or are another size: before anything is painted, and with what is in view then said again.
   */
  keep(): void {
    const area = this._area;
    if (!area || !this._goal || area.clientHeight <= 0) return;
    const read = this._measure(area);
    // Another view is drawn there by now, which is not this one's to scroll.
    if (read.days.length === 0) return this.letGo();
    const at = this._placeOf(this._goal, area, read);
    // A browser that anchors its scrolls may have put it there itself, which no write takes over from.
    const isThere = Math.abs(at - area.scrollTop) < 1;
    const hasMoved = Math.abs(at - this._aimed) >= 1;
    if (this._glides) this._aim = at;
    else if (this._byHand) {
      // The browser carries it on from what moved above it, which only a write can take back: once, as
      // that ends WebKit's momentum, and from there on the hand's way goes from wherever that is.
      if (hasMoved && isThere) {
        this._landing.moved(at - this._aimed);
        this._note(area);
      } else if (hasMoved && !this._wrote) {
        this._wrote = true;
        this._landing.moved(at - this._aimed);
        this._set(area, at);
        // Once: another draw may come before the scroll this makes is heard of.
        this._aimed = at;
      } else if (hasMoved) this._note(area);
      this._watchSizes(area);
      return;
    } else if (hasMoved && isThere) this._put = this._stood = area.scrollTop;
    else if (hasMoved || Number.isNaN(this._put)) this._set(area, at);
    // Something else in the card scrolled it.
    else if (Math.abs(area.scrollTop - this._put) > 1) {
      this.letGo();
      return;
    }
    this._aimed = at;
    this._rests = isStart(area, read, at);
    this._watchSizes(area);
    this._again(this._stepped(area, read, at));
  }

  /**
   * Keeps the list where a hand left it, by the day there and how far into it, so that what is drawn anew
   * or another size moves nothing in view: it is never put on a day's start.
   */
  private _keepHere(): void {
    const area = this._area;
    if (!area || this._glides || area.clientHeight <= 0) return;
    const at = area.scrollTop;
    if (Math.abs(at - this._stood) > 1) {
      clearTimeout(this._settling);
      this._settling = undefined;
      this._left();
    }
    this._byHand = this._wrote = false;
    const read = this._measure(area);
    this._goal = this._goalAt(read, at);
    this._put = this._aimed = this._stood = at;
    this._rests = isStart(area, read, at);
    this._watchSizes(area);
  }

  /** Reads where a hand has the list as it goes, by the day there and how far into it. */
  private _note(area: HTMLElement): void {
    if (area.clientHeight <= 0) return;
    const at = area.scrollTop;
    this._goal = this._goalAt(this._measure(area), at);
    this._put = this._aimed = at;
  }

  private _watchSizes(area: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    if (!this._sizes) {
      this._sizes = watchSizes(() => this.keep());
      this._sized = new WeakSet();
    }
    for (const each of [area, ...area.children]) {
      if (this._sized.has(each)) continue;
      this._sized.add(each);
      this._sizes.observe(each);
    }
  }

  private _goalAt({ days, top }: StepDays, at: number): Goal | null {
    const y = at + top;
    const day = days.findIndex(({ to }) => to > y + 1);
    if (day < 0) return null;
    const rows = days[day].rows?.() ?? [];
    const row = y - days[day].from > SLACK ? rows.findIndex(({ to }) => to > y + 1) : -1;
    return {
      keys: days.slice(day).map(({ key }) => key),
      within: within(days[day], y),
      row:
        row < 0
          ? undefined
          : { key: rows[row].key, at: row, of: rows.length, within: within(rows[row], y) },
    };
  }

  private _placeOf({ keys, within, row }: Goal, area: HTMLElement, read: StepDays): number {
    const most = area.scrollHeight - area.clientHeight;
    const { days, top } = read;
    const key = keys.find((each) => days.some((day) => day.key === each));
    const day = days.find((each) => each.key === key);
    if (!day) return most;
    let y = key === keys[0] ? placeIn(day, within) : day.from;
    const rows = row && key === keys[0] ? (day.rows?.() ?? []) : [];
    if (row && rows.length > 0) {
      // One that is gone may have stood before it: rather some of it again than a row passed over.
      const at = Math.max(0, row.at - Math.max(0, row.of - rows.length));
      const own = row.key === undefined ? undefined : rows.find(({ key }) => key === row.key);
      y = placeIn(own ?? rows[at], row.within);
    }
    return Math.min(Math.max(0, y - top), most);
  }

  /** What is in view under what stays at the top, and the fade at either end of that. */
  private _view(area: HTMLElement, { top }: StepDays, at: number): { view: Span; fade: number } {
    const room = Math.max(LINE, area.clientHeight - top);
    // As long as `edge-fade.ts` draws it. At the foot a day counts as read to where half of it shows.
    const fade = Math.min(FADE, room / 3);
    return { view: { from: at + top, to: at + top + room - fade / 2 }, fade };
  }

  /** What is drawn and clear once the list stands somewhere. */
  private _stepped(area: HTMLElement, read: StepDays, at: number): Stepped {
    const { days, areLines } = read;
    const { view, fade } = this._view(area, read, at);
    const isEnd = at >= area.scrollHeight - area.clientHeight - 1;
    const [top, foot] = [view.from, isEnd ? Infinity : view.to];
    const seen = days.map(({ from, to }) => Math.min(to, foot) - Math.max(from, top));
    const counts = days.map(({ from, to }, day) => {
      if (from >= top - SLACK) return to <= foot + 1;
      // The rest of a day that began above.
      return !areLines && seen[day] > fade;
    });
    const first = counts.indexOf(true);
    // Where none is whole, the one there is most of.
    const most = seen.indexOf(Math.max(...seen));
    return first < 0 ? { first: most, last: most } : { first, last: counts.lastIndexOf(true) };
  }

  private _go(area: HTMLElement, read: StepDays, at: number, ms: number, atEnd = false): void {
    this.watch(area);
    this.letGo();
    this._halt();
    this._landing.sent();
    this._byHand = this._wrote = false;
    this._goal = atEnd ? { keys: [], within: { px: 0, part: 0 } } : this._goalAt(read, at);
    this._put = this._aimed = this._stood = at;
    this._rests = isStart(area, read, at);
    this._watchSizes(area);
    if (ms > 0) {
      this._aim = at;
      this._glides = glide(
        area,
        () => this._aim ?? at,
        ms,
        () => {
          this._set(area, this._aim ?? at);
          this._glides = this._aim = null;
          // One that rounds may have stood there for some frames: the fade over a day at rest goes.
          if (Math.abs(this._put - this._aimed) >= 1) area.dispatchEvent(new Event('scroll'));
          this._settle();
        },
        'scrollTop',
      );
    } else this._set(area, at);
    this._settle();
  }

  /** Puts the list somewhere, and notes where a browser that rounds has it then: nowhere while it is hidden. */
  private _set(area: HTMLElement, at: number): void {
    area.scrollTop = at;
    this._put = area.clientHeight > 0 ? area.scrollTop : NaN;
    if (!this._byHand) this._stood = this._put;
  }

  /**
   * A hand takes over from a step or from the way to where a scroll rests, and focus from either under
   * way, which would carry it out of view.
   */
  private readonly _hand = (ev: Event): void => {
    if (ev.type === 'pointerdown' && ev.target !== this._area) return;
    if (ev.type === 'focusin' && !this._glides) return;
    if (ev.type === 'focusin') this._stop();
    else this._catch(ev);
    // The list is the hand's: what it reads from here on, nothing puts it anywhere. One gesture's wheels
    // and moves share its one write; a press, a key or a wheel after a quiet starts another.
    const now = Date.now();
    const isOn = this._byHand && now - this._handAt < LANDING.quiet;
    if (!isOn || (ev.type !== 'wheel' && ev.type !== 'touchmove')) this._wrote = false;
    this._byHand = true;
    this._handAt = now;
    if (this._area) this._watchSizes(this._area);
    if (ev.type !== 'touchmove' && ev.type !== 'focusin') this._landing.byHand();
  };

  private readonly _scrolled = (ev: Event): void => {
    if (ev.target !== this._area) return;
    if (!this._glides && this._byHand) {
      this._handAt = Date.now();
      this._note(this._area!);
      this._rests = false;
      this._landing.scrolled();
    } else if (!this._glides) {
      // Something else in the card may have put it back in its place, too.
      if (Math.abs(this._area!.scrollTop - this._put) > 1) this.keep();
      if (!this._goal) {
        this._rests = false;
        this._landing.scrolled();
      }
    }
    this._settle();
  };

  private _settle(): void {
    clearTimeout(this._settling);
    this._settling = setTimeout(() => {
      this._settling = undefined;
      if (this._glides) return;
      const area = this._area;
      if (area && Math.abs(area.scrollTop - this._stood) > 1) this._left();
    }, TIMING.READING_SETTLED);
  }
}

/** Whether a day's own start is at the top there, and can be: at the list's end it seldom is. */
function isStart(area: HTMLElement, { days, top }: StepDays, at: number): boolean {
  const most = area.scrollHeight - area.clientHeight;
  return days.some(({ from }) => Math.abs(from - top - at) < 1 && at > 0 && from - top <= most);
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
