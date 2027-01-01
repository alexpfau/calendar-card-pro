/**
 * How Year, Month and Day give way to one another: a relay. The view one goes deeper from lies over the
 * one it opens: a month's weeks part and uncover the day, a year's months part and uncover the month. On
 * the way back they close over it.
 *
 * All of it goes by one progress, on one curve and one clock (`relay-motions.ts`). Only how far each part
 * goes differs. What lies underneath is one sheet, never faded: it rises by the whole opening as that
 * grows. What parts above it has the card's own ground and fades on the way in. On the way back it covers
 * the sheet from the first frame on.
 *
 * - **Leave.** `begin` runs before the card draws. The pieces in sight set out in the next frame, and
 *   the draw waits for no more than that (`held`): the browser moves `transform` and `opacity` by itself
 *   and goes on while the card draws.
 * - **Draw.** Right before it the pieces in sight are taken out of the card, into a layer with it
 *   (`lift`, `relay-layer.ts`), where they go on over what the card draws, or under it. Nothing is tried
 *   against a clock, so nothing is ever refused.
 * - **Enter.** The new view's pieces join where the clock is by then. That is known from the start: until
 *   about when the last draw was painted it runs slowly, so the opening is still narrow, and at its own
 *   pace after that (`clockFor`). So nothing that plays is changed while the page is busy with the draw.
 *
 * Every view has one pose away from its place for each move (`_away`): leaving it goes there, entering
 * it comes from there, so a way back is the way in, backward. What both views draw, a week's dates
 * above all, goes on from where it stood (`_carry`).
 *
 * Whatever comes in between ends with the finished view: a press the other way turns what is still there
 * around where it is painted, and anything else (`stop`) shows what the card draws.
 */

import * as Activation from './activation';
import { type Stand, datesIn, gapGround, standOf, wayTo } from './gap-motion';
import {
  type Box,
  type Cut,
  type Group,
  LeavingLayer,
  type Plan,
  planOf,
  showsIn,
} from './relay-layer';
import { type Clock, LASTS, Motions, type Way, clockFor, fades, paced } from './relay-motions';
import { TIMING } from '../config/constants';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { pageKey } from '../utils/paging';
import * as Zone from '../utils/zone';

/** Where a month opens out of a year, or a day out of a month. */
export type Leg = 'year' | 'day';
type View = 'year' | 'month' | 'day';

/** A move from one view to the next. */
export interface Move {
  readonly leg: Leg;
  /** Whether the card goes deeper: to the month, or to the day. */
  readonly into: boolean;
  /** The day opened or left, or any of the month. */
  readonly date: Date;
  /** Whether the heading names another month afterwards. A year's always does. */
  readonly renames?: boolean;
}

/** What the relay asks of the card. */
export interface RelayHost {
  /** The card's shadow root, once it is on the page. */
  root(): HTMLElement | DocumentFragment | undefined;
  isBeingEdited(): boolean;
  /** Whether the week over a day has room there (`WeekRow.shown`). */
  weekShown(): boolean;
}

/** What a view is known by in the events area. */
const VIEWS: ReadonlyArray<readonly [View, string]> = [
  ['year', '.year'],
  ['day', '.grid-container'],
  ['month', '.month-container'],
];

const AREA = '.content-container';
/** The heading's words, in every view. */
const TITLE = '.toolbar-month-slot';
/** What in the heading belongs to one view: its way back, its mode and what is said of a day. */
const OWN = '.day-way-back, .mode-button:not(.mode-measure *), .toolbar-facts';
/** A day's events without an hour. */
const ALL_DAY_ROW = '.grid-allday-row';
/** What both views draw, though not in the same place where the heading wraps in one of them. */
const SHARED = ['.date-navigation', '.month-weekdays', TITLE] as const;

/**
 * How much of a move's time may be over once the view that comes is there: an eighth of the way for one
 * that is uncovered, and less for one that closes, which would show with a leap.
 */
const OPENS_BY = 0.21;
const CLOSES_BY = 0.15;
/** What turned around is itself again early. */
const AGAIN = 0.3;
/** When the heading changes hands: what stood there is gone before anything else shows. */
const HEADING_GOES = { ends: 0.33, isEven: true } as const;
const HEADING_COMES = { starts: 0.33, ends: 0.6 } as const;
/** By when a week has turned into the same in the other view, or its dates would be there twice. */
const CROSSED = 0.45;
/** When a day's tile shrinks away in a month that doesn't have the day selected. */
const TILE_GOES = { starts: CLOSES_BY, ends: CROSSED } as const;
/** From where in a move an all-day row shows: last, as its day has nearly come to rest. */
const ALL_DAY = 0.5;

/**
 * Whether what a browser takes over begins late by as long as the frame that hands it over takes to paint,
 * as in WebKit. The clock is set ahead by that, going by the last time.
 */
const STARTS_LATE = typeof window !== 'undefined' && 'GestureEvent' in window;
/** No color of its own. */
const BARE_COLOR = /^(transparent|rgba\(.*,\s*0\))?$/;

/** How far to the side or down something goes, in pixels. */
interface By {
  readonly x?: number;
  readonly y?: number;
}

/** What of a view goes one way while the view is away. */
interface Side extends Group {
  readonly goes?: By;
  /** Whether it fades with that, or shows with it, whichever way the move goes. */
  readonly fades?: boolean;
}

/** A view that has left, with the one that comes. */
interface Left {
  readonly view: View;
  readonly leg: Leg;
  readonly layer: LeavingLayer<Side>;
}

/** Something that goes on from the view before, and the way it comes. */
interface Arrival {
  readonly el: HTMLElement;
  readonly comes: Way;
  /** How it fades with that, if it does. */
  readonly fades?: Way;
}

/** A week as a view draws it. */
interface Week {
  readonly el: HTMLElement;
  readonly dates: ReadonlyMap<string, HTMLElement>;
  /** The date of the day the move is about. */
  readonly day: HTMLElement;
}

/** Something as it is painted: how far from its place, and how strongly. */
interface Painted {
  readonly el: HTMLElement;
  readonly at: { readonly x: number; readonly y: number };
  readonly shows: number;
}

/** The card's ground closing in over a sheet: where that is seen, and a strip for each of its edges. */
interface Closing {
  readonly card: HTMLElement;
  readonly ground: string;
  /** Where the sheet is, in the card. */
  readonly frame: DOMRect;
  readonly isSideways?: boolean;
  readonly strips: ReadonlyArray<{
    readonly from: number;
    readonly size: number;
    /** How far away it starts. */
    readonly goes: number;
  }>;
}

/** What stands in both views, as it stood before the move. */
interface Carried {
  /** A week's dates, by day. */
  readonly dates: ReadonlyMap<string, Stand>;
  /** The parts of the heading and the weekdays, by selector. */
  readonly shared: ReadonlyMap<string, DOMRect>;
  readonly title: string;
}

/** Where a view parted, or will: under the week or the month pressed, from the top of the card. */
interface Split {
  readonly at: number;
  /** How far up the week pressed goes, to where the week over its day stands. */
  readonly up: number;
  /** Whether it parts to the sides, and what lies under it stands still. */
  readonly isSideways?: boolean;
}

/** The way something goes, or a share of it. */
const wayOf = ({ x, y = 0 }: By, share = 1): string =>
  x === undefined ? `translateY(${y * share}px)` : `translateX(${x * share}px)`;

const clamp = (value: number, { least, most }: { least: number; most: number }): number =>
  Math.min(Math.max(value, least), most);

/** All of a way out, from how much of it is behind already. */
const out = (goes: By, from = 0): Way => ({ at: (gone) => wayOf(goes, from + (1 - from) * gone) });
/** The way home from how much of it something is away. */
const home = (goes: By, from = 1): Way => ({ at: (gone) => wayOf(goes, from * (1 - gone)) });

/** One card's relay. */
export class Relay {
  constructor(private readonly _host: RelayHost) {}

  /**
   * `leaving`: the pieces of the view drawn go, and the next draw is the one they go for. `turning`:
   * they come back, as that draw will show the same view. `waiting`: the new view is drawn and not yet
   * painted. `entering`: it comes in.
   */
  private _phase: 'idle' | 'leaving' | 'turning' | 'waiting' | 'entering' = 'idle';
  private _move: Move | null = null;
  private _clock: Clock = paced(0, LASTS);
  /** What of the view drawn leaves, and what of that to take out of the card. */
  private _going: Side[] = [];
  private _plan: Plan<Side> | null = null;
  /** What the draw under way has taken out of the card. */
  private _fresh: Left | null = null;
  /** The views on their way out. */
  private _left: Left[] = [];
  /** The one of them that comes home, for the card to draw anew, and how far away it was. */
  private _back: { readonly left: Left; readonly share: number } | null = null;
  private _carried: Carried | null = null;
  /** How far from its place what leaves was as it began to, and how strongly what of the heading leaves. */
  private _from = 0;
  private _headed = new Map<HTMLElement, number>();
  /** What plays on the card itself. */
  private readonly _motions = new Motions();
  /** The card's ground, closing over the sheet that leaves. */
  private _ground: HTMLElement | null = null;
  /** What that sheet is seen through. */
  private _port: DOMRect | null = null;
  private readonly _closing = new Motions();
  /** Gives back what was written on elements as their view left. */
  private _restores: Array<() => void> = [];
  /** Keeps a view that is drawn and not yet measured out of sight. */
  private _veil: Animation | null = null;
  /** Ends whatever still waits: for a frame, a time or the browser's word. */
  private _waits = new AbortController();
  private _limited: ReturnType<typeof setTimeout> | undefined;
  /** When the move began, and the card's last draw. */
  private _setOut = 0;
  private _drewAt = 0;
  /** How long it took last time until each view was painted, and the card's longest draw. */
  private readonly _took: Partial<Record<View, number>> = {};
  private _longest = 0;
  /** How long the frame takes that first paints each view, as it did last time. */
  private readonly _paints: Partial<Record<View, number>> = {};
  /** Where the month last drawn parts, by its days, and the year, by its months. */
  private _splits = new Map<string, Split>();

  /**
   * What the next draw waits for, if anything: the pieces on their way to the browser, for a few frames
   * at most.
   */
  held: Promise<void> | null = null;
  private _release: (() => void) | null = null;

  /** Resolves once nothing moves, for what can wait until then. */
  settled: Promise<void> | null = null;
  private _settle: (() => void) | null = null;

  /** Whether a view leaves or enters. */
  get runs(): boolean {
    return this._phase !== 'idle';
  }

  /** When the move began, by the browser's own word once it has shown it. */
  private get _began(): number {
    const shown = this._motions.all.find(({ startTime }) => startTime !== null)?.startTime;
    return this._clock.start ?? (shown as number | undefined) ?? this._setOut;
  }

  private get _area(): HTMLElement | null {
    return this._host.root()?.querySelector<HTMLElement>(AREA) ?? null;
  }

  /** The view on the card as it is drawn now. */
  private _viewIn(area: HTMLElement): View | undefined {
    return VIEWS.find(([, selector]) => area.querySelector(selector))?.[0];
  }

  private _all(selector: string): HTMLElement[] {
    return [...(this._host.root()?.querySelectorAll<HTMLElement>(selector) ?? [])];
  }

  //---------------------------------------------------------------------------
  // THE THREE STEPS
  //---------------------------------------------------------------------------

  /**
   * Has the view on the card leave for another, before the card draws that. The way back of a view that
   * is still leaving brings it home instead.
   *
   * @param move - Where the card goes
   */
  begin(move: Move): void {
    this._safely(() => this._begin(move));
  }

  /** Runs a step of a move. One that fails ends it with what the card draws, and takes no draw with it. */
  private _safely(run: () => void): void {
    try {
      run();
    } catch (error) {
      this.stop();
      Logger.error(error, 'A change of view could not be played');
    }
  }

  private _begin(move: Move): void {
    const area = this._area;
    if (!area || this._staysStill(area)) return this.stop();
    const view = this._viewIn(area) ?? (move.into ? undefined : 'day');
    if (!view) return this.stop();
    const was = this._move;
    if (this._phase === 'leaving' && was?.leg === move.leg && was.into !== move.into) {
      this._turnBack();
      return;
    }
    this._cancelWaits();
    this._move = move;
    this._phase = 'leaving';
    const target = this._target(move);
    const took = this._took[target] ?? 1.5 * this._longest + 120;
    this._setOut = performance.now();
    this._clock = clockFor(null, took, move.into ? OPENS_BY : CLOSES_BY);
    // At rest: a view that is still coming in leaves from its place, though not from where it is seen.
    this.atRest(() => {
      this._going = this._away(area, view, move);
      this._carried = this._carry(area, view, move);
      this._plan = this._planOf(area);
      this._port = area.getBoundingClientRect();
    });
    this._from = this._shareOf(this._going);
    const left = this._left.find((each) => each.view === target && each.leg === move.leg);
    this._back = left ? { left, share: 1 - this._from } : null;
    this._headed = new Map(this._headingGoes.map((el) => [el, this._shown(el)]));
    const painted = left && this._paintedOf(left);
    const closes = !left && !move.into ? this._closingOf(move) : null;
    // All of it is read by now: what is read after something is written has the browser lay the card out anew.
    this._leave();
    this._openGround();
    if (left) this._comeHome(left, painted!);
    if (closes) this._closeGround(closes);
    if (move.leg === 'day' && move.into) this._markDay(area, move.date);
    this._hold();
    this._watch();
  }

  /** What of the pieces can go on leaving while the card draws. */
  private _planOf(area: HTMLElement): Plan<Side> | null {
    const card = area.closest<HTMLElement>('ha-card');
    return card && planOf(card, this._going, this._headingGoes);
  }

  /** What of the heading is the view's that leaves, its words too where they name something else after. */
  private get _headingGoes(): HTMLElement[] {
    const { leg, renames } = this._move!;
    return [OWN, ...(leg === 'year' || renames ? [TITLE] : [])].flatMap((each) => this._all(each));
  }

  /** Notes that the card begins to draw. */
  drawing(): void {
    this._drewAt = performance.now();
  }

  /** Right before the card's elements change: takes what leaves out of them. */
  lift(): void {
    this._safely(() => this._lift());
  }

  private _lift(): void {
    const plan = this._plan;
    const root = this._host.root();
    if (this._phase !== 'leaving') return;
    this._clock = { ...this._clock, start: this._began };
    if (!plan || !root) return;
    this._plan = null;
    const move = this._move!;
    const ahead = this._paints[this._target(move)] ?? 0;
    this._clock = { ...this._clock, start: this._began - ahead };
    const ground = gapGround(plan.card);
    this._clear();
    const allDay = this._all(ALL_DAY_ROW);
    const layer = new LeavingLayer(plan, root as ShadowRoot, ground, !move.into);
    // Before anything plays there: from here on what ends the move finds the card's elements in it.
    this._fresh = { view: this._viewLeft(move), leg: move.leg, layer };
    this._left.push(this._fresh);
    for (const { el, group } of layer.movers) {
      const { goes } = group;
      if (goes) {
        layer.motions.play(el, 'transform', out(goes, this._from), this._clock);
        el.style.transform = wayOf(goes);
      }
      // Under the view that comes it is still seen over what that covers it with.
      if (group.fades) {
        el.style.zIndex = '1';
        const ends = group.covers ? 1 : CROSSED;
        layer.motions.play(el, 'opacity', fades(1, 0, { ends }), this._clock);
      }
    }
    for (const { box, inner, cut } of layer.cuts) {
      const { x, y } = cut;
      layer.motions.play(box, 'transform', out({ x, y }), this._clock);
      layer.motions.play(inner, 'transform', out({ x: x && -x, y: y && -y }), this._clock);
    }
    // First of a day to go, as it was the last to come.
    for (const el of allDay) {
      if (el.getRootNode() === root) continue;
      layer.motions.play(el, 'opacity', fades(1, 0, { ends: CROSSED }), this._clock);
    }
    layer.copies.forEach((copy, at) => {
      const from = this._headed.get(plan.copies[at].el) ?? 1;
      copy.style.zIndex = '1';
      layer.motions.play(copy, 'opacity', fades(from, 0, HEADING_GOES), this._clock);
    });
  }

  /**
   * After every draw, once it is measured: has the view the pieces left for come in.
   *
   * @param again - Whether the card draws once more before the browser gets a frame, as to fit
   */
  drawn(again: boolean): void {
    this._safely(() => this._drawn(again));
  }

  private _drawn(again: boolean): void {
    this._longest = Math.max(this._longest, performance.now() - this._drewAt);
    const area = this._area;
    const move = this._move;
    if (this._phase === 'leaving') {
      const view = area && this._viewIn(area);
      // Another way out of this than was asked for shows what it drew, with what it still has of it.
      if (!area || !move || (view && view !== this._target(move))) return this.stop();
      this._fresh = null;
      this._phase = 'waiting';
      this._comeIn();
    } else if (this._phase !== 'waiting') return;
    // Each time anew, for where things stand now: no frame has shown any of it.
    this._clear();
    if (again) {
      this._veil = area!.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'both' });
      this._veil.pause();
    } else this._entering(area!, move!);
  }

  /** Notes when the new view is painted, and ends with all that plays. */
  private _comeIn(): void {
    const target = this._target(this._move!);
    this._limit();
    this._inFrame(() => {
      const paints = performance.now();
      this._after(0, () => {
        const now = performance.now();
        this._took[target] = now - this._setOut;
        this._paints[target] = STARTS_LATE ? now - paints : 0;
        this._phase = 'entering';
        const motions = [this._motions, ...this._left.map(({ layer }) => layer.motions)];
        this._endWith(motions.flatMap(({ all }) => all));
      });
    });
  }

  private _drop(left: Left): void {
    left.layer.end();
    this._left = this._left.filter((each) => each !== left);
  }

  /**
   * Ends it at once with what the card draws, wherever it is. Where that is still drawing, or failed to,
   * what was taken out for it goes back to wherever it is still wanted.
   */
  stop(): void {
    clearTimeout(this._limited);
    this._cancelWaits();
    this._clear();
    this._openGround();
    this._fresh?.layer.giveBack();
    for (const { layer } of this._left) layer.end();
    this._phase = 'idle';
    this._move = this._carried = this._plan = this._back = this._fresh = null;
    this._going = [];
    this._left = [];
    this._letGo();
    this._settle?.();
    this.settled = this._settle = null;
  }

  /**
   * Runs what measures with every piece where it ends, so all of it has its own size and place, and lets
   * them go on from where they were. No frame is painted in between.
   *
   * @param run - What measures
   */
  atRest(run: () => void): void {
    const ways = this._phase === 'leaving' ? [] : this._motions.ways;
    const stood = ways.map(({ startTime, currentTime }) => ({ startTime, currentTime }));
    for (const way of ways) way.currentTime = this._clock.lasts;
    try {
      run();
    } finally {
      ways.forEach((way, at) => {
        const { startTime, currentTime } = stood[at];
        // Not one that was ended meanwhile, which would play again.
        if (way.playState === 'idle') return;
        if (startTime === null) way.currentTime = currentTime;
        else way.startTime = startTime;
      });
    }
  }

  private _staysStill(area: HTMLElement): boolean {
    return (
      document.hidden ||
      typeof area.animate !== 'function' ||
      area.clientHeight <= 0 ||
      this._host.isBeingEdited() ||
      prefersReducedMotion()
    );
  }

  private _target({ leg, into }: Move): View {
    if (leg === 'year') return into ? 'month' : 'year';
    return into ? 'day' : 'month';
  }

  private _viewLeft(move: Move): View {
    return this._target({ ...move, into: !move.into });
  }

  //---------------------------------------------------------------------------
  // WHERE THINGS GO
  //---------------------------------------------------------------------------

  /**
   * What of a view is where while another view of the move is there: the sheet underneath as one, what
   * lies over it by the way it goes.
   */
  private _away(area: HTMLElement, view: View, { leg, date, into }: Move): Side[] {
    const port = area.getBoundingClientRect();
    if (view === 'year') return this._yearApart(area, port, date);
    if (view === 'month' && leg === 'day') return this._monthApart(area, port, date);
    // The sheet: it begins where the other parts, as far as that is known.
    const split = this._splitOf(leg, date);
    const y = split ? split.at + this._cardTop - port.top : 0.6 * port.height;
    const sheet = {
      els: childrenIn(area, port),
      clip: port,
      ...(split && { cuts: this._cutsAt(split, port) }),
      ...(!split?.isSideways && { goes: { y: Math.round(y) } }),
    };
    if (view !== 'day' || into) return [sheet];
    const row = this._all('.week-row');
    // Out of a day to its year, the week over the day goes with it.
    const goes = leg === 'day' && split ? { y: -split.up } : undefined;
    return [sheet, { els: row, goes, fades: true }];
  }

  /** Where the view around a day or a month parts, as far as that is known. */
  private _splitOf(leg: Leg, date: Date): Split | undefined {
    return this._splits.get(leg === 'day' ? pageKey(date) : monthKey(date));
  }

  /** The edges of what closes over a sheet, from where they are while it is all there to where they meet. */
  private _cutsAt({ at, isSideways }: Split, port: DOMRect): Cut[] {
    const shows = edgesOf(port);
    if (isSideways) {
      const x = at + this._cardBox.left;
      return [port.left, port.right].map((edge) => ({ shows, x: x - edge }));
    }
    const y = at + this._cardTop;
    return [port.top, port.bottom].map((edge) => ({ shows, y: y - edge }));
  }

  private get _cardBox(): DOMRect {
    return this._all('ha-card')[0]?.getBoundingClientRect() ?? new DOMRect();
  }

  private get _cardTop(): number {
    return this._cardBox.top;
  }

  /**
   * A year open under a month: the months up to it, itself last, gone up under what stays at the top,
   * those after it gone down; to the sides where they stand beside one another.
   */
  private _yearApart(area: HTMLElement, port: DOMRect, date: Date): Side[] {
    const year = area.querySelector<HTMLElement>('.year')!;
    const all = (selector: string) => [...year.querySelectorAll<HTMLElement>(selector)];
    const name = monthNameIn(year, date);
    // Where its days scroll sideways, the Planner's names stand in a column of their own beside them.
    const lines = ['.year-month', '.year-head', '.columns-month', '.year-dates-month'].map(all);
    const months = name && lines.find((each) => each.some((month) => month.contains(name)));
    if (!name || !months) return [{ els: [year], clip: port, covers: port, fades: true }];
    const at = months.findIndex((month) => month.contains(name));
    const boxes = months.map((el) => el.getBoundingClientRect());
    const side = (from: number, to: number) =>
      lines.flatMap((line) => (line.length === months.length ? line.slice(from, to) : []));
    if (months[at].matches('.columns-month')) {
      return this._columnsApart(year, port, boxes, at, date, side);
    }
    const names = all('.year-dates').filter((el) => showsIn(port, el.getBoundingClientRect()));
    const top = Math.max(port.top, ...names.map((el) => el.getBoundingClientRect().bottom));
    const clip = { ...edgesOf(port), top };
    const split = clamp(boxes[at + 1]?.top ?? boxes[at].bottom, { least: top, most: port.bottom });
    this._splits.set(monthKey(date), { at: split - this._cardTop, up: top - split });
    return [
      {
        els: side(0, at + 1),
        goes: { y: Math.round(top - split) },
        clip,
        covers: { ...clip, bottom: split },
        fades: true,
      },
      {
        els: side(at + 1, months.length),
        goes: { y: Math.round(port.bottom - split) },
        clip,
        covers: { ...clip, top: split },
        fades: true,
      },
      { els: names, clip: port, covers: { ...edgesOf(port), bottom: top }, fades: true },
    ];
  }

  /** The months of a year beside one another: they part at the month pressed, on its nearer side. */
  private _columnsApart(
    year: HTMLElement,
    port: DOMRect,
    boxes: readonly DOMRect[],
    at: number,
    date: Date,
    side: (from: number, to: number) => HTMLElement[],
  ): Side[] {
    const isRtl = getComputedStyle(year).direction === 'rtl';
    const { left, right } = boxes[at];
    const goesLeft = left + right < port.left + port.right;
    const split = clamp(goesLeft ? right : left, { least: port.left, most: port.right });
    this._splits.set(monthKey(date), { at: split - this._cardBox.left, up: 0, isSideways: true });
    // Those on the left come first, but where a line is read from the right.
    const first = goesLeft === !isRtl ? at + 1 : at;
    const [before, after] = [side(0, first), side(first, boxes.length)];
    const [onLeft, onRight] = isRtl ? [after, before] : [before, after];
    const clip = edgesOf(port);
    return [
      {
        els: onLeft,
        goes: { x: Math.round(port.left - split) },
        clip,
        covers: { ...clip, right: split },
        fades: true,
      },
      {
        els: onRight,
        goes: { x: Math.round(port.right - split) },
        clip,
        covers: { ...clip, left: split },
        fades: true,
      },
    ];
  }

  /**
   * A month open under a day: the week where the week over the day stands, right under the weekdays, the
   * weeks before it up with it, those after it down, and a list under them with those.
   */
  private _monthApart(area: HTMLElement, port: DOMRect, date: Date): Side[] {
    const month = area.querySelector<HTMLElement>('.month-container')!;
    const frame = month.getBoundingClientRect();
    const seen = within(port, frame);
    const weeks = [...month.querySelectorAll<HTMLElement>('.month-week')]
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => showsIn(seen, box));
    const names = month.querySelector('.month-weekdays')?.getBoundingClientRect();
    const clip = { ...edgesOf(port), top: names?.bottom ?? frame.top };
    const under = [
      ...area.querySelectorAll<HTMLElement>('.month-foot, .month-side, .month-day-list'),
    ]
      .filter((el) => !el.parentElement?.closest('.month-side, .month-day-list'))
      .filter((el) => showsIn(port, el.getBoundingClientRect()));
    const week = this._weekOf('month', date);
    const at = weeks.findIndex(({ el }) => el === week?.el);
    if (at < 0) {
      const els = [...weeks.map(({ el }) => el), ...under];
      return [{ els, clip: port, covers: clip, fades: true }];
    }
    const cardTop = this._cardTop;
    for (const { el, box } of weeks) {
      const split = { at: box.bottom - cardTop, up: Math.round(clip.top - box.top) };
      for (const day of datesIn(el).keys()) this._splits.set(day, split);
    }
    const { box } = weeks[at];
    const isBeside = (el: HTMLElement) => {
      const { left, top } = el.getBoundingClientRect();
      return top < box.bottom && left >= frame.right - 1;
    };
    const beside = under.filter(isBeside);
    const up = Math.round(clip.top - box.top);
    // A list beside the weeks has the ground under it to itself.
    const right = beside.length > 0 ? frame.right : clip.right;
    const cut = { ...clip, right };
    return [
      {
        els: weeks.slice(0, at).map(({ el }) => el),
        goes: { y: up },
        clip: cut,
        covers: { ...cut, bottom: box.bottom },
        fades: true,
      },
      { els: [weeks[at].el], goes: { y: up }, clip: cut, fades: true },
      {
        els: [...weeks.slice(at + 1).map(({ el }) => el), ...under.filter((el) => !isBeside(el))],
        goes: { y: Math.round(port.bottom - box.bottom) },
        clip: cut,
        covers: { ...cut, top: box.bottom },
        fades: true,
      },
      ...(beside.length > 0
        ? [{ els: beside, clip: port, covers: { ...edgesOf(port), left: right }, fades: true }]
        : []),
    ];
  }

  /** The week a day is in, as a view draws it, with its dates. */
  private _weekOf(view: View, date: Date): Week | undefined {
    const key = pageKey(date);
    for (const el of this._all(view === 'day' ? '.week-row' : '.month-week')) {
      const dates = datesIn(el);
      if (dates.has(key)) return { el, dates, day: dates.get(key)! };
    }
    return undefined;
  }

  /** The heading's words. */
  private get _words(): string {
    return this._all(`${TITLE} .toolbar-month-text`)[0]?.textContent?.trim() ?? '';
  }

  /** What the next view goes on with, and where it stands. */
  private _carry(area: HTMLElement, view: View, move: Move): Carried {
    const dates = new Map<string, Stand>();
    const week = move.leg === 'day' ? this._weekOf(view, move.date) : undefined;
    const port = area.getBoundingClientRect();
    if (week && (view === 'day' || showsIn(port, week.el.getBoundingClientRect()))) {
      for (const [day, el] of week.dates) dates.set(day, standOf(el));
    }
    const shared = new Map<string, DOMRect>();
    for (const selector of SHARED) {
      const el = this._all(selector)[0];
      if (el) shared.set(selector, el.getBoundingClientRect());
    }
    return { dates, shared, title: this._words };
  }

  /** Has the day pressed marked at once, on the month it leaves, as the week over the day marks it. */
  private _markDay(area: HTMLElement, date: Date): void {
    const day = pageKey(date);
    const narrow = area.querySelector('.month-narrow') !== null;
    const mark = (el: HTMLElement, chosen: boolean) => {
      const had = el.getAttribute('aria-selected');
      el.setAttribute('aria-selected', String(chosen));
      const wasMarked = el.classList.contains('month-selected');
      if (narrow) el.classList.toggle('month-selected', chosen);
      this._restores.push(() => {
        if (had === null) el.removeAttribute('aria-selected');
        else el.setAttribute('aria-selected', had);
        el.classList.toggle('month-selected', wasMarked);
      });
    };
    for (const el of area.querySelectorAll<HTMLElement>('.month-day')) {
      const at = Activation.monthCellOn(el);
      const isIt = at !== undefined && pageKey(new Date(at)) === day;
      const isMarked = el.matches("[aria-selected='true'], .month-selected");
      if (isIt !== isMarked) mark(el, isIt);
    }
  }

  //---------------------------------------------------------------------------
  // PLAYING
  //---------------------------------------------------------------------------

  /**
   * Has pieces leave. Where each goes is also what it is styled as, written before it moves: WebKit lets
   * go of an effect that is over while the page is busy, and shows the style under it. None fades until it
   * is taken out of the card, since what comes is not there to be seen; only what the heading has of the
   * view does, which also shows at once that a press was heard where nothing else moves yet.
   */
  private _leave(): void {
    for (const { els, goes } of this._going) {
      if (!goes) continue;
      for (const el of els) {
        this._write(el, 'transform', wayOf(goes));
        this._motions.play(el, 'transform', out(goes, this._from), this._clock);
      }
    }
    for (const [el, from] of this._headed) {
      this._write(el, 'opacity', '0');
      this._motions.play(el, 'opacity', fades(from, 0, HEADING_GOES), this._clock);
    }
  }

  /** Where something is painted, by how far it is from its place. */
  private _painted(el: HTMLElement): { x: number; y: number } {
    const [, x, y] =
      /matrix\(1, 0, 0, 1, (-?[\d.e-]+), (-?[\d.e-]+)\)/.exec(getComputedStyle(el).transform) ?? [];
    return { x: Number(x ?? 0), y: Number(y ?? 0) };
  }

  /** How strongly something is painted. */
  private _shown(el: HTMLElement): number {
    return this._motions.has(el, 'opacity') ? Number(getComputedStyle(el).opacity) : 1;
  }

  /** How far what leaves already is from its place, where it had not come home yet, as a share of its way. */
  private _shareOf(sides: readonly Side[]): number {
    for (const { els, goes } of sides) {
      const whole = goes?.x || goes?.y;
      const el = els.find((each) => this._motions.has(each, 'transform'));
      if (!whole || !el) continue;
      const { x, y } = this._painted(el);
      return clamp((goes?.x ? x : y) / whole, { least: 0, most: 1 });
    }
    return 0;
  }

  /** Reads where the card's ground closes in, if it has one and it is known where. */
  private _closingOf({ leg, date }: Move): Closing | null {
    const card = this._all('ha-card')[0];
    const split = this._splitOf(leg, date);
    const port = this._port;
    const ground = card && split ? gapGround(card) : '';
    if (!card || !port || !split || !ground) return null;
    const on = card.getBoundingClientRect();
    const { isSideways } = split;
    const [whole, edge] = isSideways
      ? [port.width, on.left - port.left]
      : [port.height, on.top - port.top];
    const at = clamp(split.at + edge, { least: 0, most: whole });
    return {
      card,
      ground,
      isSideways,
      frame: new DOMRect(
        port.left - on.left - card.clientLeft,
        port.top - on.top - card.clientTop,
        port.width,
        port.height,
      ),
      strips: [
        { from: 0, size: at, goes: -at },
        { from: at, size: whole - at, goes: whole - at },
      ],
    };
  }

  /**
   * Has the card's ground close in over the sheet from both edges, before what comes to lie on it is drawn
   * too: until then little else would move, and nothing at all where the sheet has no way to go. Once that
   * is drawn it goes on with it, by the same edges, and nothing else that moves covers the sheet.
   */
  private _closeGround({ card, ground, frame, strips, isSideways }: Closing): void {
    const pane = document.createElement('div');
    const { left, top, width, height } = frame;
    pane.style.cssText = `position:absolute;overflow:hidden;pointer-events:none;z-index:1;left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
    for (const { from, size, goes } of strips) {
      const strip = document.createElement('div');
      strip.style.cssText = `position:absolute;background:${ground};${
        isSideways
          ? `inset:0 auto;left:${from}px;width:${size}px`
          : `inset:auto 0;top:${from}px;height:${size}px`
      }`;
      pane.append(strip);
      this._closing.play(
        strip,
        'transform',
        home(isSideways ? { x: goes } : { y: goes }),
        this._clock,
      );
    }
    // Over the sheet, where that is a layer of its own by now.
    const first = card.firstElementChild;
    if (first?.classList.contains('gap-copies')) first.after(pane);
    else card.prepend(pane);
    this._ground = pane;
  }

  /**
   * Has the sheet fade from now on, where one sees through the card and where it parts was not known in time
   * to cut it there.
   */
  private _fadeSheet({ movers, motions }: LeavingLayer<Side>): void {
    const starts = clamp(this._clock.timeAt(performance.now() - this._began), {
      least: 0,
      most: 0.9,
    });
    const ends = Math.min(1, starts + AGAIN);
    for (const { el, group } of movers) {
      if (!group.fades) motions.play(el, 'opacity', fades(1, 0, { starts, ends }), this._clock);
    }
  }

  private _openGround(): void {
    this._closing.cancel();
    this._ground?.remove();
    this._ground = null;
  }

  /** Reads where what is on its way out is painted, and how strongly. */
  private _paintedOf({ layer: { movers, cuts } }: Left): Painted[] {
    const all = [...movers.map(({ el }) => el), ...cuts.flatMap(({ box, inner }) => [box, inner])];
    return all.map((el) => ({
      el,
      at: this._painted(el),
      shows: Number(getComputedStyle(el).opacity),
    }));
  }

  /** Has a view that is on its way out come home, where the card is about to draw it. */
  private _comeHome({ layer }: Left, painted: readonly Painted[]): void {
    const { copies, motions } = layer;
    // What was closing over it is what leaves now, with ground of its own.
    layer.uncover();
    for (const { el, at, shows } of painted) {
      if (motions.has(el, 'transform')) {
        motions.play(el, 'transform', homeFrom(at), this._clock);
        el.style.transform = '';
      }
      if (motions.has(el, 'opacity')) {
        motions.play(el, 'opacity', fades(shows, 1, { ends: AGAIN }), this._clock);
      }
    }
    // The heading is the card's own by now, which leaves with the rest of it.
    for (const copy of copies) copy.remove();
  }

  /** Brings the pieces home from where they are painted: the draw to come shows the view they are of. */
  private _turnBack(): void {
    const passed = clamp((performance.now() - this._began) / this._clock.lasts, {
      least: 0.3,
      most: 1,
    });
    this._cancelWaits();
    const moved = this._going.flatMap(({ els }) =>
      els
        .filter((el) => this._motions.has(el, 'transform'))
        .map((el) => [el, this._painted(el)] as const),
    );
    const headed = [...this._headed.keys()].map((el) => [el, this._shown(el)] as const);
    this._giveBack();
    this._openGround();
    this._phase = 'turning';
    this._plan = null;
    this._clock = paced(null, passed * LASTS);
    for (const [el, from] of moved) {
      this._motions.play(el, 'transform', homeFrom(from), this._clock);
    }
    for (const [el, from] of headed) {
      this._motions.play(el, 'opacity', fades(from, 1), this._clock);
    }
    // What was coming home gives way again to what is there.
    if (this._back) this._drop(this._back.left);
    this._back = null;
    this._move = { ...this._move!, into: !this._move!.into };
    this._hold();
    this._watch();
    this._endWith(this._motions.all);
  }

  /** Has the view just drawn join in where the clock is. */
  private _entering(area: HTMLElement, move: Move): void {
    const view = this._viewIn(area) ?? this._target(move);
    const carried = this._carried!;
    const back = this._back;
    const share = back?.share ?? 1;
    const sides = this._away(area, view, move);
    const goesOn = this._goOn(area, view, move, carried, sides);
    const heading = this._all(OWN).concat(this._words !== carried.title ? this._all(TITLE) : []);
    const row = move.into && move.leg === 'day' ? this._all('.week-row') : [];
    const allDay = view === 'day' && !back ? this._all(ALL_DAY_ROW) : [];
    const strengths = new Map(
      [...heading, ...row, ...allDay, ...sides.flatMap(({ els }) => els)].map((el) => [
        el,
        Number(getComputedStyle(el).opacity || 1),
      ]),
    );
    const shows = (el: HTMLElement, within?: Omit<Way, 'at'>) =>
      this._motions.play(el, 'opacity', fades(0, strengths.get(el) ?? 1, within), this._clock);
    const card = area.closest<HTMLElement>('ha-card');
    const ground = card ? gapGround(card) : '';
    const layer = this._left[this._left.length - 1]?.layer;
    const closes = !move.into && !back;
    // What comes over the sheet takes the ground with it: two layers are never quite in step.
    const solid = new Set(
      !move.into && ground
        ? sides
            .filter(({ goes, covers }) => goes && covers)
            .flatMap(({ els }) => els)
            .filter((el) => BARE_COLOR.test(getComputedStyle(el).backgroundColor))
        : [],
    );
    const closing = closes ? this._closingOf(move) : null;
    // All of it is read by now, so nothing written below is measured again.
    this._openGround();
    if (closing) this._closeGround(closing);
    layer?.uncover();
    if (closes && layer && !ground && layer.cuts.length === 0) this._fadeSheet(layer);
    for (const side of sides) {
      const comes = side.goes && home(side.goes, share);
      for (const el of side.els) {
        if (comes) this._motions.play(el, 'transform', comes, this._clock);
        if (solid.has(el)) this._write(el, 'background-color', ground);
        // What closes over the sheet does so at full strength, but for what is new in its place.
        if (side.fades && !side.covers && !back) shows(el);
      }
      // What moves has the ground that closes under it, and what was on its way out its own, as it went.
      if (move.into || !side.covers || !layer || (closes && comes)) continue;
      const cover = layer.cover(side);
      if (comes) layer.motions.play(cover, 'transform', comes, this._clock);
    }
    for (const el of heading) shows(el, HEADING_COMES);
    for (const el of back ? [] : row) shows(el, { ends: CROSSED });
    for (const el of allDay) shows(el, { starts: ALL_DAY });
    for (const { el, comes, fades: fading } of goesOn) {
      this._motions.play(el, 'transform', comes, this._clock);
      if (fading) this._motions.play(el, 'opacity', fading, this._clock);
    }
    // What came home is the card's own again, drawn just where that is.
    if (back) this._drop(back.left);
    if (move.into) return;
    // Over the ground, and the sheet that leaves, which lie first in the card.
    if (this._ground) this._ground.style.zIndex = '0';
    this._write(area, 'isolation', 'isolate');
    const names = view === 'month' ? area.querySelector<HTMLElement>('.month-weekdays') : null;
    if (!names) return;
    this._write(names, 'position', 'relative');
    this._write(names, 'z-index', '1');
    this._write(names, 'background', ground);
  }

  /**
   * What of the view before goes on in this one, with where it comes from: the dates of the week, and
   * what the heading and the weekdays moved by.
   *
   * @returns Each with the way it comes
   */
  private _goOn(
    area: HTMLElement,
    view: View,
    move: Move,
    carried: Carried,
    sides: readonly Side[],
  ): Arrival[] {
    const goes: Arrival[] = [];
    const week = move.leg === 'day' ? this._weekOf(view, move.date) : undefined;
    // Turned around, it is drawn just where it is on its way home.
    if (week && !this._back && carried.dates.size > 0) {
      // The day's tile, which a month draws only where it has the day selected, shrinks away.
      const mark = view === 'month' && week.day.querySelector<HTMLElement>('.day-tile');
      if (mark) {
        const { transform, opacity } = getComputedStyle(mark);
        const rests = Number(/matrix\((-?[\d.e-]+),/.exec(transform)?.[1] ?? 1);
        if (rests !== 1) {
          const at = (gone: number) => `translate(-50%, -50%) scale(${1 + (rests - 1) * gone})`;
          goes.push({
            el: mark,
            comes: { at, ...TILE_GOES },
            fades: fades(1, Number(opacity), TILE_GOES),
          });
        }
      }
      const y = sides.find(({ els }) => els.includes(week.el))?.goes?.y ?? 0;
      for (const [day, el] of week.dates) {
        // What one of the two views alone marks a day with comes with its date.
        const [of] = day.split(' ');
        const own = carried.dates.get(day);
        const was = own ?? carried.dates.get(of);
        const now = was && standOf(own ? el : week.dates.get(of)!);
        if (!was || !now) continue;
        // Within its week, which is that far away.
        const stands = { ...now, y: now.y + y };
        if (isAt(was, stands)) continue;
        goes.push({ el, comes: { at: (gone) => wayTo(between(was, stands, gone), stands) } });
      }
    }
    for (const [selector, was] of carried.shared) {
      const el = this._all(selector)[0];
      if (!el || (selector === TITLE && this._words !== carried.title)) continue;
      // Within a month that comes in as one, its weekdays come with it.
      if (view === 'month' && move.leg === 'year' && area.contains(el)) continue;
      const now = el.getBoundingClientRect();
      const [x, y] = [was.left - now.left, was.top - now.top];
      const holds = selector === TITLE || selector === '.month-weekdays';
      const at = { x: holds ? 0 : x, y };
      if (!near(at.x) || !near(at.y)) goes.push({ el, comes: homeFrom(at) });
    }
    return goes;
  }

  /** Writes a style on an element for as long as its view is away. */
  private _write(el: HTMLElement, name: string, value: string): void {
    const had = el.getAttribute('style');
    const was = el.style.getPropertyValue(name);
    el.style.setProperty(name, value);
    this._restores.push(() => {
      if (was) el.style.setProperty(name, was);
      else el.style.removeProperty(name);
      if (had === null && !el.getAttribute('style')) el.removeAttribute('style');
    });
  }

  /** Ends with the last of the effects, each at rest by then: what left first, in a frame of its own. */
  private _endWith(animations: ReadonlyArray<Animation>): void {
    const { signal } = this._waits;
    this._limit();
    void Promise.allSettled(animations.map(({ finished }) => finished)).then(() => {
      if (signal.aborted) return;
      for (const left of this._left) this._drop(left);
      this._inFrame(() => this.stop());
    });
  }

  /**
   * Gives a step of a move so long, or it ends: a draw that never comes, a browser that says nothing of an
   * effect it dropped or that shows no frame at all doesn't keep what waits for it.
   */
  private _limit(): void {
    clearTimeout(this._limited);
    this._limited = setTimeout(() => this.stop(), 2 * TIMING.GAP_LOST);
  }

  //---------------------------------------------------------------------------
  // WAITING
  //---------------------------------------------------------------------------

  /**
   * Holds the next draw until the browser had a frame to take over what moves, or for a while where it
   * gives none.
   */
  private _hold(): void {
    const release = this._release;
    this.held = new Promise((resolve) => (this._release = resolve));
    const { signal } = this._waits;
    // After the frame rather than in it: the browser takes over what moves as it paints.
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (!signal.aborted) this._letGo();
      }),
    );
    this._after(TIMING.FRAME_WAIT, () => this._letGo());
    // A draw that waits already looks again, and waits for this.
    release?.();
  }

  private _letGo(): void {
    const release = this._release;
    this.held = this._release = null;
    release?.();
  }

  /** Runs something in the next frame, or a while later where the browser gives none. */
  private _inFrame(run: () => void): void {
    const { signal } = this._waits;
    let isDone = false;
    const once = () => {
      if (isDone || signal.aborted) return;
      isDone = true;
      run();
    };
    requestAnimationFrame(once);
    this._after(TIMING.FIRST_FRAME_WAIT, once);
  }

  private _after(wait: number, run: () => void): void {
    const { signal } = this._waits;
    const timer = setTimeout(run, Math.max(0, wait));
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  }

  /** Hears what ends it of its own accord: the page hidden, or less motion asked for. */
  private _watch(): void {
    this.settled ??= new Promise((resolve) => (this._settle = resolve));
    this._limit();
    const { signal } = this._waits;
    const end = () => this.stop();
    document.addEventListener('visibilitychange', () => document.hidden && end(), { signal });
    window
      .matchMedia?.('(prefers-reduced-motion: reduce)')
      ?.addEventListener?.('change', end, { signal });
  }

  private _cancelWaits(): void {
    this._waits.abort();
    this._waits = new AbortController();
  }

  private _giveBack(): void {
    for (const restore of this._restores.reverse()) restore();
    this._restores = [];
  }

  private _dropVeil(): void {
    this._veil?.cancel();
    this._veil = null;
  }

  /** Takes off every effect, and all that was written, of what is the card's own. */
  private _clear(): void {
    this._giveBack();
    this._motions.cancel();
    this._dropVeil();
  }
}

/** What of an area shows, which moves as one. */
const childrenIn = (area: HTMLElement, port: DOMRect): HTMLElement[] =>
  [...(area.children as HTMLCollectionOf<HTMLElement>)].filter((el) =>
    showsIn(port, el.getBoundingClientRect()),
  );

const edgesOf = ({ left, top, right, bottom }: Box): Box => ({ left, top, right, bottom });

const within = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/** A month by its first day. */
const monthKey = (date: Date): string => pageKey(date).slice(0, 7);

/** Less than a pixel says nothing. */
const near = (px: number): boolean => Math.abs(px) < 0.5;

/** The way to its place from somewhere beside it. */
const homeFrom = ({ x, y }: { x: number; y: number }): Way => ({
  at: (gone) => `translate(${x * (1 - gone)}px, ${y * (1 - gone)}px)`,
});

/** Where something stands on its way from one place to another. */
const between = (from: Stand, to: Stand, gone: number): Stand => ({
  x: from.x + (to.x - from.x) * gone,
  y: from.y + (to.y - from.y) * gone,
  size: from.size + (to.size - from.size) * gone,
});

const isAt = (one: Stand, other: Stand): boolean =>
  near(one.x - other.x) && near(one.y - other.y) && Math.abs(one.size / other.size - 1) < 0.01;

/** The name of a month as a year draws it, on the month or in a column beside them. */
export function monthNameIn(year: HTMLElement, date: Date): HTMLElement | undefined {
  const first = Zone.at(Zone.year(date), Zone.month(date), 1).getTime();
  // As a list of dates names its months (`dates-rows.ts` › `monthKey`), in a file of its own.
  const key = `${Zone.year(date)}-${Zone.month(date) + 1}`;
  type Named = HTMLElement & { calendarCardYearMonth?: number | string };
  for (const each of year.querySelectorAll<Named>('.year-month-name, .year-dates-month')) {
    if (each.calendarCardYearMonth === first) return each;
    if (each.calendarCardYearMonth === key) return each.querySelector<HTMLElement>('h3') ?? each;
  }
  return undefined;
}
