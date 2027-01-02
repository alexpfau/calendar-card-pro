/**
 * The weeks of a small month as a track: a box over many years of weeks, all one height, of which a
 * few are drawn. It is as tall as the weeks it shows, six or, folded over a list, one. A week's place is its number times that height, so nothing drawn is ever measured;
 * a move sets the box's scroll position once, on a whole week, and slides the weeks there. A hand may
 * scroll it too, as the browser does it. Weeks up and down then rest wherever the browser ends that, part
 * of one on top (`native`, backlog item 1077); weeks sideways come to rest on whole ones after. Neither
 * snaps by CSS: the browser follows what it snapped to, and the weeks drawn are exchanged under it.
 *
 * List's columns are a track of the same kind that runs sideways (`list-run.ts`), all one width.
 */

import { drawnScale } from './edge-fade';
import { carriedCurve, keepNotch, notchOf, paceOf } from './glide';
import { LANDING, LANDING_CURVE, Landing, type Way, landsOn } from './landing';
import { copyOf, dress } from './page-turn';
import { SheetSlide } from './sheet-slide';
import * as ViewConfig from '../config/view';
import * as Dates from '../utils/dates';
import { watchFingers } from '../utils/fingers';
import * as FormatUtils from '../utils/format';
import { FRAME, Lateness } from '../utils/lateness';
import { prefersReducedMotion } from '../utils/media';
import { FOLLOW, TRACK_WEEKS, WEEKS_DRAWN } from '../utils/month-follow';
import { movesWithout } from '../utils/moving';
import { watchSizes } from '../utils/rests';
import * as Zone from '../utils/zone';

/** The height of a week in the track, which the card writes on the box. */
export const WEEK = '--calendar-card-month-week';

/** How the weeks slide, and their box grows. */
const GLIDE = {
  duration: LANDING.slide,
  easing: LANDING_CURVE,
  // Begun between two frames it would show where it ends in the first of them.
  fill: 'backwards',
} as const;

/** How late it is on the screen at the least, in milliseconds: Safari shows a picture some time after the page made it. */
const LATE = 3 * FRAME;

/** Which way a track runs, and what slides in its box. */
export interface TrackLine {
  /** How far its box is scrolled from the track's start. */
  at(box: HTMLElement): number;
  /** Scrolls it there at once. */
  put(box: HTMLElement, px: number): void;
  /** The same as its box says it. */
  readonly axis: 'scrollTop' | 'scrollLeft';
  /** The transform that has what is drawn stand that much further on. */
  shift(px: number): string;
  /** How far a transform of that kind has it. */
  shifted(matrix: DOMMatrixReadOnly): number;
  /** What is drawn of the track. */
  readonly drawn: string;
  /** From how many away what comes arrives over the last one alone. */
  readonly far: number;
  /** Writes the size of one on the box, for the stylesheet. */
  size(box: HTMLElement, px: number): void;
  /**
   * Whether the card itself moves it by a key, where that has any: no hand that takes it from where it is
   * seen then, as each goes on from where the last one led.
   */
  turnsBy?(ev: KeyboardEvent): boolean;
}

/** A track of weeks, one under another. */
export const DOWN: TrackLine = {
  at: (box) => box.scrollTop,
  put: (box, px) => (box.scrollTop = px),
  axis: 'scrollTop',
  shift: (px) => `translateY(${px}px)`,
  shifted: (matrix) => matrix.m42,
  drawn: '.month-track-weeks',
  far: FOLLOW.far,
  size: (box, px) => box.style.setProperty(WEEK, `${px}px`),
};

/**
 * Where a hand left weeks that scroll natively: how far past the week nearest the top, in weeks. The run
 * keeps that week by its first day, through a zone or a first weekday moved, so this is a place by date.
 */
interface Anchor {
  /** Between -0.5 and 0.5 of a week, which holds at any height a week has. */
  readonly part: number;
}

/** The weeks of a track by their numbers, counted from a day years before. */
export class WeekCount {
  /** The track's first day, and what weeks were counted by then. */
  private _origin: { readonly by: string; readonly day: Date } | null = null;

  /**
   * @param _firstWeekday - The first day of the week
   * @param _laid - Hears that the track is laid anew, so every number is another
   */
  constructor(
    private readonly _firstWeekday: () => number,
    private readonly _laid: () => void,
  ) {}

  /**
   * A week's number, by any of its days.
   *
   * @param day - The day
   * @returns The number
   */
  weekNumber(day: Date): number {
    const by = this._by;
    const count = (origin: Date) => Math.floor(FormatUtils.getCalendarDayDiff(origin, day) / 7);
    const number = this._origin?.by === by ? count(this._origin.day) : -1;
    const near = ViewConfig.MONTH_ROWS + FOLLOW.beyond;
    if (number >= FOLLOW.beyond && number <= TRACK_WEEKS - near) return number;
    const start = ViewConfig.monthRowsStart(day, this._firstWeekday());
    this._origin = { by, day: Dates.addDays(start, (-7 * TRACK_WEEKS) / 2) };
    this._laid();
    return count(this._origin.day);
  }

  private get _by(): string {
    return `${this._firstWeekday()} ${Zone.currentRevision()}`;
  }

  /**
   * The number of a week that is not to be shown, however far away: the track stays as it is laid, so it
   * may lie outside.
   *
   * @param day - Any of its days
   * @returns The number
   */
  weekOutside(day: Date): number {
    if (this._origin?.by !== this._by) return this.weekNumber(day);
    return Math.floor(FormatUtils.getCalendarDayDiff(this._origin.day, day) / 7);
  }

  /**
   * The first day of a day's week, wherever that is: no number is asked for it, which lays the track anew
   * for a day far off. Two such days asked for in every draw did so in turns, and no draw was the last.
   *
   * @param day - The day
   * @returns The first day of its week
   */
  weekOf(day: Date): Date {
    return ViewConfig.monthRowsStart(day, this._firstWeekday());
  }

  /** A week's first day. */
  weekStart(number: number): Date {
    return Dates.addDays(this._origin!.day, number * 7);
  }
}

/**
 * The week a turn set off from, or the last of those on its way that are out of view by now: what lies
 * before that is drawn no longer as another turn comes.
 *
 * @param from - The one it is drawn from so far
 * @param passes - The one at the top by now
 * @returns The one to draw from
 */
export const stillSeen = (from: number, passes: number): number => {
  const by = passes - from;
  return Math.abs(by) <= 1 ? from : passes - Math.sign(by);
};

/**
 * Keeps the weeks drawn outside their box from a screen reader, which knows nothing of the box: those
 * of which nothing is in view. One that holds focus stays until focus has left it.
 *
 * @param weeks - The weeks drawn
 * @param top - How many of them, and which part of the next, are over the box
 * @param rows - How many weeks are in view
 * @param held - The week with focus
 */
export function veilWeeks(
  weeks: NodeListOf<Element>,
  top: number,
  rows: number,
  held: Element | null | undefined,
): void {
  weeks.forEach((week, index) => {
    // A hundredth of a week is what the browser rounds by.
    const veiled = (index + 1 <= top + 0.01 || index >= top + rows - 0.01) && week !== held;
    if (veiled === week.hasAttribute('aria-hidden')) return;
    if (veiled) week.setAttribute('aria-hidden', 'true');
    else week.removeAttribute('aria-hidden');
  });
}

export class MonthTrack {
  private _box: HTMLElement | null = null;
  private _week = 0;
  /** The first week in view, or null before one was. */
  private _top: number | null = null;
  /**
   * How many weeks down a hand left them where they scroll freely, part of one on top, until they are
   * moved: what is read stays in view as a week's height changes, though `_top` is the week counted on.
   */
  private _read: number | null = null;
  private _slide: Animation | null = null;
  /** How long that one waits to set out, in milliseconds. */
  private _waits = 0;
  /**
   * How long after they are sent somewhere the screen shows it. Of their own, as a picture that moves them
   * takes a page longer than the others of a scroll.
   */
  private readonly _late = new Lateness();
  /** How tall the box was as it was asked to show another number of weeks, until it does. */
  private _was: number | null = null;
  private _growth: Animation | null = null;
  private _movedAt = 0;
  private _later?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;
  /** Whether a hand scrolls the weeks, how many weeks down it has them, and whether a finger is on them. */
  private _hand = false;
  private _at = 0;
  private _touched = false;
  /** Has the weeks come to rest on whole ones. */
  private readonly _landing = new Landing(
    {
      box: () => this._box,
      at: () => (this._box ? this._line.at(this._box) : 0),
      rests: (end, way, isStill) => {
        if (!this._box || this._week === 0) return null;
        const at = this._weeksDown(this._box);
        const to = at + (end - this._line.at(this._box)) / this._week;
        const from = Math.floor(to);
        const week = from + landsOn(to - from, at - from, way, isStill);
        this._lands = this._rests(week);
        return () => this._place(this._lands);
      },
      land: (_rest, ms, speed) => {
        // Never for weeks that scroll natively, which are only watched.
        const week = this._lands;
        const away = this._box ? this._place(week) - this._line.at(this._box) : 0;
        this.moveTo(week, ms, paceOf(speed, away, ms));
        // By then nothing of the hand's own movement is left, and what scrolls is somebody again.
        clearTimeout(this._over);
        this._over = setTimeout(() => (this._taken = false), ms);
        this._browsed(week, true);
      },
      stays: () => {
        // Where it scrolls natively, the weeks rest where the hand left them, part of one on top.
        this._wrote = false;
        if (!this._hand || !this._box || this._week === 0) return;
        this._hand = false;
        this._top = Math.round(this._at);
        this._read = this._at;
        this._browsed(this._at, true);
      },
    },
    this._native,
  );
  /** The week they are to rest on. */
  private _lands = 0;
  /** What is heard of that box, and goes with it. */
  private _listens = new AbortController();
  /**
   * Set once the card took the weeks from a hand, whose momentum may run on, until another scrolls. Weeks
   * that scroll natively are held against it only while the card's slide runs (`_driving`).
   */
  private _taken = false;
  /** Whether the card slides weeks that scroll natively somewhere itself, until that slide ends. */
  private _driving = false;
  /** Where a hand left weeks that scroll natively, kept by date, until the card puts them anywhere. */
  private _anchor: Anchor | null = null;
  /** Whether the card wrote a place for them since a hand last took them, which it does once at most. */
  private _wrote = false;
  /** When a hand last wheeled or scrolled the weeks: a wheel after a quiet that long is another gesture. */
  private _handAt = -Infinity;
  private _over?: ReturnType<typeof setTimeout>;
  /**
   * A month or a page of weeks turned: a slide of its own, under which the box stays where it is until the
   * weeks are there, and is put there then.
   */
  private readonly _turn = new SheetSlide(() => this._turned());
  /** Whether the next update turns to its week. */
  private _turnsNext = false;
  /** The weeks a turn leaves that is too far to go through, which slide out with others right beside them. */
  private _leaving: {
    readonly way: -1 | 1;
    readonly holder: HTMLElement;
    readonly height: number;
    /** How far under the box's top they begin, and how far the box was scrolled then. */
    readonly at: number;
    readonly scrolled: number;
    /** How far under that they stand on the sheet, where one is on its way already. */
    readonly off: number;
  } | null = null;
  private readonly _aside = new SheetSlide(() => {
    this._endAside();
    this._arrived();
  });

  /**
   * @param _find - The box, where one is drawn
   * @param _weekPx - How tall a week is in the box, in whole pixels, or 0 while it is hidden
   * @param _browsed - Hears how many weeks down a hand has them, and whether they rest there
   * @param _sized - Hears that the box may have another height
   * @param _before - How much of the week before a week on top is in view at rest, in pixels
   * @param _line - Which way the track runs
   * @param _rests - Where the weeks come to rest from a week a hand left on top, which may be past the
   *   last one there is
   * @param _lifted - Hears that the last finger went and left the weeks where they rest
   * @param _native - Whether they scroll natively, as weeks up and down do, resting wherever a hand leaves
   *   them: the card only watches, and writes a place only to keep them where they were (`syncTrack`)
   * @param _arrived - Hears that a turn is over (`turnTo`)
   */
  constructor(
    private readonly _find: () => HTMLElement | null,
    private readonly _weekPx: (box: HTMLElement) => number,
    private readonly _browsed: (at: number, rests: boolean) => void,
    private readonly _sized: () => void,
    private readonly _before: (top: number) => number = () => 0,
    private readonly _line: TrackLine = DOWN,
    private readonly _rests: (top: number) => number = (top) => top,
    private readonly _lifted: () => void = () => undefined,
    private readonly _native = false,
    private readonly _arrived: () => void = () => undefined,
  ) {}

  /**
   * Puts a week first in view after an update: at once in a box just drawn, else sliding there.
   *
   * @param top - The week, by its number in the track
   */
  syncTrack(top: number): void {
    const box = this._find();
    if (box !== this._box) {
      this.leaveTrack();
      this._box = box;
      if (box && typeof ResizeObserver !== 'undefined') {
        this._watch ??= watchSizes(() => {
          this._measure();
          this._sized();
        });
        this._watch.observe(box);
      }
      if (box) {
        const { signal } = this._listens;
        box.addEventListener('scroll', this._scrolled, { passive: true, signal });
        for (const type of ['wheel', 'keydown', 'pointerdown'] as const) {
          box.addEventListener(type, this._byHand, { passive: true, signal });
        }
        watchFingers(box, signal, (down) => {
          if (down) {
            this._catch();
            this._wrote = false;
          }
          this._touched = down;
          this._landing.finger(down);
          if (!down && !this._hand) this._lifted();
        });
      }
    }
    if (!box) return;
    // Weeks a draw put there since.
    if (this._aside.runs) this._veilAside();
    const measured = this._measure();
    const was = this._was;
    this._was = null;
    if (was !== null) {
      this._grow(top, was);
      return;
    }
    if (this._hand) return;
    // Where a hand left them, they stay at another height, as `_measure` put them.
    if (measured && this._read !== null && top === this._top) return;
    // Laid anew or drawn again where a hand left them: they stay there, by date, never on a week's start.
    if (this._top === null && this._keepAnchor(top)) return;
    const turns = this._turnsNext;
    const leaving = this._leaving;
    this._turnsNext = false;
    this._leaving = null;
    if (measured || this._top === null) this._put(top);
    else if (leaving) this._comeBeside(top, leaving);
    else if (!turns || !this.turnTo(top)) this.moveTo(top);
  }

  /**
   * Puts weeks that scroll natively back where a hand left them: as far past the week the run has on top
   * as they were, a share of a week, so at another height too.
   *
   * @param top - The week the run has on top, which it keeps by date
   * @returns Whether they were
   */
  private _keepAnchor(top: number): boolean {
    const [box, anchor] = [this._box, this._anchor];
    if (!box || !anchor || this._week === 0) return false;
    this._slide?.cancel();
    this._slide = null;
    this._driving = false;
    this._line.put(box, this._readAt(top + anchor.part));
    this._wrote = true;
    this._read = this._weeksDown(box);
    this._top = Math.round(this._read);
    this._anchorHere(box);
    this._browsed(this._read, true);
    return true;
  }

  /** Reads where a hand has weeks that scroll natively. */
  private _anchorHere(box: HTMLElement): void {
    if (!this._native || this._week === 0) return;
    const at = this._weeksDown(box);
    this._anchor = { part: at - Math.round(at) };
  }

  /**
   * Has the box take its next height sliding, and the weeks go with it: before the update that draws it
   * with more or fewer weeks in view.
   */
  growTrack(): void {
    if (this._box) this._was = this._box.offsetHeight;
  }

  private _grow(top: number, was: number): void {
    const box = this._box!;
    clearTimeout(this._later);
    this._landing.stop();
    this._taken = this._hand;
    this._hand = false;
    const from = this._line.at(box) - this._offset();
    this._growth?.cancel();
    this._put(top);
    if (prefersReducedMotion() || typeof box.animate !== 'function') return;
    const heights = [was, box.offsetHeight].map((px) => ({ height: `${px}px` }));
    this._growth = box.animate(heights, GLIDE);
    this._growth.finished?.catch(() => undefined);
    // From where they stood only while weeks are drawn all over the box, as tall as it was.
    const weeks = box.querySelector<HTMLElement>(this._line.drawn);
    const above = weeks ? from - weeks.offsetTop : -1;
    const covers = above >= 0 && above + was <= weeks!.offsetHeight + 1;
    this._glide(this._line.at(box) - from, covers ? Infinity : 0);
  }

  /** The box, where one is drawn by now. */
  get found(): HTMLElement | null {
    return this._find();
  }

  /** Whether a hand has the weeks, which then come to rest later. */
  get held(): boolean {
    return this._hand;
  }

  /** Whether a finger is on the weeks or a hand has them, a finger that has not moved them yet too. */
  get grasped(): boolean {
    return this._hand || this._touched;
  }

  /** What scrolls the weeks from here on is no momentum of a finger's, unless one is on them. */
  private readonly _byHand = (ev: Event): void => {
    if (ev.type !== 'keydown' || !this._line.turnsBy?.(ev as KeyboardEvent)) this._catch(ev);
    if (!this._touched) {
      // One gesture's wheels share its one write; a press, a key or a wheel after a quiet starts another.
      const now = Date.now();
      if (ev.type !== 'wheel' || now - this._handAt >= LANDING.quiet) this._wrote = false;
      this._handAt = now;
      this._landing.byHand();
    }
  };

  /**
   * A hand takes the weeks. On their way somewhere the box has been there from the start, and what is drawn
   * comes after: both stand where they are seen now, and the hand scrolls them from there.
   */
  private _catch(ev?: Event): void {
    const box = this._box;
    this._taken = false;
    const left = this._offset();
    // A turn goes on to its end, with what the hand scrolls on top of it.
    if (this._turn.runs) return;
    if (!box || this._week === 0 || Math.abs(left) < 1) return;
    const { axis } = this._line;
    const [goal, had] = [this._place(this._top ?? 0), this._line.at(box)];
    this._slide?.cancel();
    this._slide = null;
    this._driving = false;
    clearTimeout(this._later);
    clearTimeout(this._over);
    // The one place a hand has the card write: where the weeks are painted, which it scrolls on from.
    this._line.put(box, had - left);
    this._hand = true;
    this._at = this._weeksDown(box);
    this._anchorHere(box);
    // From right to left a browser counts the other way.
    const by = notchOf(box, ev, axis) * (box[axis] < 0 ? -1 : 1);
    this._landing.takenOver(Math.sign(by || left) as Way);
    this._browsed(this._at, false);
    if (Math.abs(had - goal) <= 1.5) {
      keepNotch(box, ev, box[axis], axis, this._listens.signal);
    }
  }

  private readonly _scrolled = (): void => {
    const box = this._box;
    if (!box || this._week === 0 || this._turn.runs) return;
    const put = this._read === null ? this._place(this._top ?? 0) : this._readAt(this._read);
    if (!this._hand && Math.abs(this._line.at(box) - put) <= 1.5) return;
    // Momentum of a hand the card took the weeks from moves them nowhere: weeks that scroll natively
    // only while the card's own slide runs, after which they are a hand's again. A hand that comes takes
    // them over from where they are painted (`_byHand`, `_catch`).
    if (this._taken && (!this._native || this._driving)) {
      this._line.put(box, put);
      return;
    }
    this._hand = true;
    this._handAt = Date.now();
    this._at = this._weeksDown(box);
    this._anchorHere(box);
    this._browsed(this._at, false);
    this._landing.scrolled();
  };

  /**
   * Reads how tall a week is; whether that changed, which puts the weeks where they stood, or where a
   * hand has them, which goes on from there.
   */
  private _measure(): boolean {
    const box = this._box;
    // Whole pixels, so a week's place is the same number to the card and to the browser.
    const week = box ? this._weekPx(box) : 0;
    if (!box || week === this._week) return false;
    // None while hidden, after which the browser may have the box at its start.
    this._week = week;
    if (this._turn.runs) this._put(this._top!);
    if (week === 0) return false;
    this._line.size(box, week);
    // Kept where they were, part of a week and all: under a finger each time, and once at most while
    // momentum carries weeks that scroll natively on.
    if (this._hand) {
      if (!this._native || this._touched || !this._wrote)
        this._line.put(box, this._readAt(this._at));
      this._wrote = !this._touched;
    } else if (this._read !== null) this._line.put(box, this._readAt(this._read));
    else if (this._top !== null) this._put(this._top);
    else return true;
    this._anchorHere(box);
    return true;
  }

  /**
   * Turns to a week, as one does a page: all the way there, or on from a turn under way.
   *
   * @param top - The week to put first in view
   * @returns Whether it does; not where nobody would see it go there
   */
  turnTo(top: number): boolean {
    const weeks = this._box?.querySelector<HTMLElement>(this._line.drawn);
    const from = this._top;
    if (!this._box || !weeks || this._week === 0 || from === null || prefersReducedMotion()) {
      return false;
    }
    if (top === from && !this._hand) return true;
    if (this._aside.runs) this._endAside();
    if (!this._turn.runs) this._landing.sent();
    const was = this._turn.runs ? this._place(from) : this._line.at(this._box) - this._offset();
    if (!this._turn.runs) {
      clearTimeout(this._later);
      clearTimeout(this._over);
      this._slide?.cancel();
      this._slide = null;
      this._driving = this._hand = this._taken = false;
      this._line.put(this._box, was);
      this._turn.add(weeks);
    }
    this._anchor = this._read = null;
    this._top = top;
    this._turn.go(this._place(top) - was);
    return true;
  }

  /** Whether weeks slide in with others right beside them, and not what lies between. */
  get comesBeside(): boolean {
    return this._aside.runs;
  }

  /**
   * Keeps the weeks in view for the next update to have them slide out, as it puts others there from too far
   * away to go through what lies between. Those still on their way in stay on the sheet, for the others to
   * follow them: the same slide goes on.
   *
   * @param way - Which way the others lie: `1` on, `-1` back
   */
  takeLeaving(way: -1 | 1): void {
    this._leaving = null;
    const box = this._box;
    const weeks = box?.querySelector<HTMLElement>(this._line.drawn);
    if (!box || !weeks || this._week === 0 || prefersReducedMotion()) return;
    const all = [...weeks.children] as HTMLElement[];
    const scrolled = this._line.at(box);
    if (this._aside.runs) {
      const comes = all.filter((week) => week.style.visibility !== 'hidden');
      if (comes.length === 0) return;
      const [at, off] = [this._comes[0] - scrolled, this._aside.offOf(weeks)];
      // On the way it is on, whichever they lie: beside them on the other side is what left.
      this._leaving = { way: this._aside.way < 0 ? -1 : 1, at, off, scrolled, ...copyOf(comes) };
      return;
    }
    const view = box.getBoundingClientRect();
    const isIn = (week: Element): boolean => {
      const { top, bottom } = week.getBoundingClientRect();
      // One cut at the end the others come in at would end in the middle of itself.
      return way > 0
        ? bottom > view.top + 1 && bottom < view.bottom + 1
        : top < view.bottom - 1 && top > view.top - 1;
    };
    const goes = all.filter(isIn);
    if (goes.length === 0) return;
    const at = (goes[0].getBoundingClientRect().top - view.top) / drawnScale(box);
    this._leaving = { way, at, off: 0, scrolled, ...copyOf(goes) };
  }

  /** Puts a week on top, with those that leave right beside it, and has both slide. */
  private _comeBeside(
    top: number,
    { way, holder, height, at, off, scrolled }: NonNullable<typeof this._leaving>,
  ): void {
    this._stand(top);
    const box = this._box;
    const weeks = box?.querySelector<HTMLElement>(this._line.drawn);
    if (!box || !weeks) return;
    const now = this._line.at(box);
    const before = this._before(top);
    const until = before + Math.floor((box.clientHeight - before) / this._week) * this._week;
    const stands = off + (way > 0 ? at + height - before : at - until);
    this._comes = [now + before, now + until];
    this._veilAside();
    holder.style.insetInlineStart = `${weeks.offsetLeft}px`;
    box.append(holder);
    dress(holder, box.getRootNode() as ShadowRoot);
    for (const gone of this._gone) gone.at += now - scrolled;
    this._gone.push({ holder, at: now + at });
    for (const gone of this._gone) gone.holder.style.top = `${gone.at}px`;
    this._aside.drop(weeks);
    this._aside.add(weeks, stands);
    this._aside.add(holder, off);
    this._aside.go(stands - this._aside.way);
  }

  /** Copies of the weeks that left, or are about to, and how far down the track each begins. */
  private _gone: Array<{ readonly holder: HTMLElement; at: number }> = [];
  /** Where in the track the weeks that come begin and end. */
  private _comes: readonly [from: number, until: number] = [0, 0];

  /** Hides what is drawn around the weeks that come, which would lie over the ones that go. */
  private _veilAside(): void {
    const weeks = this._box?.querySelector<HTMLElement>(this._line.drawn);
    if (!weeks) return;
    const [from, until] = this._comes;
    for (const week of weeks.children as HTMLCollectionOf<HTMLElement>) {
      const at = weeks.offsetTop + week.offsetTop;
      const isIn = at > from - 2 && at < until - 2;
      week.style.visibility = isIn ? '' : 'hidden';
    }
  }

  /** Ends that where it is: what came is there. */
  private _endAside(): void {
    this._aside.end();
    for (const { holder } of this._gone) holder.remove();
    this._gone = [];
    const weeks = this._box?.querySelector(this._line.drawn)?.children ?? [];
    for (const week of weeks as Iterable<HTMLElement>) week.style.removeProperty('visibility');
  }

  /** The week at the top by now on the way there. */
  get passes(): number {
    const at = this._box ? this._line.at(this._box) + this._turn.seen : 0;
    return this._week > 0 ? Math.floor(at / this._week) : 0;
  }

  /** Whether the weeks are on their way there. */
  get turns(): boolean {
    return this._turn.runs || this._aside.runs;
  }

  /** The weeks are there: the box is put there, a finger's own scroll meanwhile included. */
  private _turned(): void {
    const box = this._box;
    const at = box ? this._line.at(box) + this._turn.way : 0;
    this._turn.end();
    if (!box) return;
    this._line.put(box, at);
    // A finger on the weeks or its momentum has them from here on.
    if (Math.abs(at - this._place(this._top!)) > 1.5) this._scrolled();
    this._arrived();
  }

  /**
   * Moves the weeks on: sliding, one move taking over from another where it stands. For a viewer who
   * asked for less motion they change at once, and not more often than an eye follows.
   *
   * @param top - The week to put first in view
   * @param ms - How long that takes
   * @param pace - How fast it sets off, for a hand's movement it carries on (`carried`)
   * @param follows - Whether they follow another scroll, whose frames keep the page busy: the slide sets
   *   out with the picture that first shows it then, and until then the one it takes over from goes on.
   *   Nobody waits for that one, as for a key or a press, which is answered at once
   */
  moveTo(top: number, ms: number = LANDING.slide, pace?: number, follows = false): void {
    if (this._turn.runs && this.turnTo(top)) return;
    if (top !== this._top) this._anchor = null;
    if ((top === this._top && !this._hand) || !this._box) return;
    clearTimeout(this._later);
    if (this._hand) {
      this._landing.sent();
      this._hand = false;
      this._taken = true;
    }
    const still = prefersReducedMotion();
    const wait = still ? FOLLOW.still - (performance.now() - this._movedAt) : 0;
    if (wait > 0) {
      this._later = setTimeout(() => this.moveTo(top, ms, pace), wait);
      return;
    }
    const ahead = follows ? this._waitsFor() : 0;
    const now = this._offset();
    const then = this._offset(ahead);
    const from = this._line.at(this._box) - then;
    this._put(top);
    this._movedAt = performance.now();
    if (still) return;
    if (follows) this._late.watch();
    this._glide(this._line.at(this._box) - from, this._line.far, ms, pace, {
      ms: ahead,
      px: now - then,
    });
  }

  /**
   * In how long a slide that follows a scroll sets out. Where the last one has not yet, that is when it was
   * to: each new wait would hold weeks still that go by faster than it lasts.
   */
  private _waitsFor(): number {
    const slide = this._slide;
    const left = slide?.playState === 'running' ? this._waits - Number(slide.currentTime) : 0;
    return left > 0 ? left : Math.max(LATE, this._late.ms);
  }

  /**
   * Slides the weeks to where they were put, from as far away as they were, or from too far over the
   * last week alone, as those they were at are not drawn any more.
   *
   * @param away - How far away that is, in pixels
   * @param far - From how many weeks on it is too far
   * @param ms - How long it takes
   * @param pace - How fast it sets off, where it carries a hand's movement on
   * @param before - How long it waits to set out, and how far it still comes meanwhile
   */
  private _glide(
    away: number,
    far = this._line.far,
    ms: number = LANDING.slide,
    pace?: number,
    before = { ms: 0, px: 0 },
  ): void {
    // What is seen of the week before one on top is no week more.
    const most = far * this._week + WEEKS_DRAWN.before;
    const by = Math.abs(away) > most ? Math.sign(away) * this._week : away;
    // Where it is on the way to that, which it may be passing just as it sets out.
    const comes = by === away ? by + before.px : by;
    const weeks = this._box?.querySelector<HTMLElement>(this._line.drawn);
    const isThere = Math.abs(by) < 1 && Math.abs(comes) < 1;
    if (isThere || typeof weeks?.animate !== 'function') return;
    const easing = pace === undefined ? GLIDE.easing : carriedCurve(pace);
    const duration = before.ms + ms;
    const frames: Keyframe[] = [
      { transform: this._line.shift(by), offset: before.ms / duration, easing },
      { transform: 'none' },
    ];
    if (before.ms > 0) frames.unshift({ transform: this._line.shift(comes), easing: 'linear' });
    const slide = movesWithout(weeks, () => weeks.animate(frames, { duration, fill: GLIDE.fill }));
    // The wait is from now on. Any other slide is left to begin with its first picture.
    if (before.ms > 0) slide.startTime = performance.now();
    this._slide = slide;
    this._waits = before.ms;
    if (this._native) this._driving = true;
    const ended = (): void => {
      if (this._slide === slide) this._driving = false;
    };
    slide.finished?.then(ended, ended);
  }

  private _put(top: number): void {
    const turned = this._turn.runs || this._aside.runs;
    if (this._aside.runs) this._endAside();
    this._stand(top);
    if (turned) this._arrived();
  }

  /** Has the box stand with a week on top. */
  private _stand(top: number): void {
    this._turn.end();
    this._slide?.cancel();
    this._slide = null;
    this._driving = false;
    this._anchor = null;
    this._top = top;
    this._read = null;
    if (this._box && this._week > 0) this._line.put(this._box, this._place(top));
    this._landing.stop();
  }

  /** How far the box is scrolled with a week on top. */
  private _place(top: number): number {
    return top * this._week - this._before(top);
  }

  /** How far the box is scrolled with the weeks so many down, part of one on top. */
  private _readAt(at: number): number {
    return at * this._week - this._before(Math.round(at));
  }

  /** How many weeks down the box is. */
  private _weeksDown(box: HTMLElement): number {
    const at = this._line.at(box) / this._week;
    return at + this._before(Math.round(at)) / this._week;
  }

  /**
   * Has the next update put its week in view at once, as a page turned, which slides in as a whole.
   *
   * @param slides - Whether it slides there instead, for a page asked for along the track. For a viewer
   *   who asked for less motion it is there at once
   * @param turns - Whether it goes all the way there, rather than over the last week alone from far away
   */
  jump(slides = false, turns = slides): void {
    this._turnsNext = turns;
    this._landing.sent();
    this._anchor = null;
    if (!slides || prefersReducedMotion()) this._top = null;
    // Where a hand has them no week is on top, and the way goes on from there.
    else if (this._hand) this._top = NaN;
    this._taken = this._hand;
    this._hand = false;
  }

  /** Forgets where a hand left the weeks, as the card puts them somewhere of its own. */
  forget(): void {
    this._anchor = null;
  }

  /**
   * How far the weeks still are from where they come to rest.
   *
   * @param ahead - In how long, for a slide that takes over from this one then
   */
  private _offset(ahead = 0): number {
    const slide = this._slide;
    const target = (slide?.effect as KeyframeEffect | undefined)?.target;
    if (slide?.playState !== 'running' || !target) return 0;
    if (ahead > 0 && typeof slide.currentTime === 'number') {
      const at = slide.currentTime;
      // One that hasn't set out never does: the weeks don't go toward where nobody sends them any more.
      slide.currentTime = at < this._waits ? Math.min(at + ahead, this._waits) : at + ahead;
    }
    const at = getComputedStyle(target).transform;
    return at === 'none' ? 0 : this._line.shifted(new DOMMatrixReadOnly(at));
  }

  /**
   * Lets go of the box, as the card draws none or leaves the page, or the track is laid anew. Where a hand
   * left weeks that scroll natively stays kept, by date, for the box drawn next.
   */
  leaveTrack(): void {
    this._late.reset();
    clearTimeout(this._later);
    this._landing.stop();
    this._hand = this._touched = this._taken = false;
    this._landing.leave();
    clearTimeout(this._over);
    this._listens.abort();
    this._listens = new AbortController();
    this._turn.end();
    this._endAside();
    this._leaving = null;
    this._slide?.cancel();
    this._slide = null;
    this._driving = false;
    this._growth?.cancel();
    this._growth = this._was = null;
    this._watch?.disconnect();
    this._box = null;
    this._week = 0;
    this._top = this._read = null;
  }
}
