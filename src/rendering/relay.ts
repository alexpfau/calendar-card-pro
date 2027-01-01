/**
 * How a view and what opens under it give way to one another: a relay. A year and its month, and any view
 * and its day. The view one goes deeper from lies over the one it opens and parts at what was pressed,
 * rows up and down and columns to the sides (`relay-parts.ts`). On the way back it closes over it.
 *
 * All of it goes by one progress, on one curve and one clock (`relay-motions.ts`). Only how far each part
 * goes differs. What lies underneath is one sheet, never faded: under rows it rises by the whole opening as
 * that grows, under columns it stands still. What parts above it has the card's own ground and fades on the
 * way in. On the way back it covers the sheet from the first frame on.
 *
 * - **Leave.** `begin` runs before the card draws. The pieces in sight set out in the next frame, and
 *   the draw waits for no more than that (`held`): the browser moves `transform` and `opacity` by itself
 *   and goes on while the card draws.
 * - **Draw.** Right before it the pieces in sight are taken out of the card, into a layer with it
 *   (`lift`, `relay-layer.ts`), where they go on over what the card draws, or under it. Nothing is tried
 *   against a clock, so nothing is ever refused.
 * - **Enter.** Until the draw the clock slows down all along, and never comes further than a small part of
 *   the way: nothing is there yet to be uncovered (`waiting`). With the draw all of it is played anew from
 *   where it is by then, the new view's pieces too, and goes on at its own pace (`goingOn`). So nothing that
 *   plays is changed while the page is busy, and no draw is too long.
 *
 * Every view has one pose away from its place for each move (`_away`): leaving it goes there, entering
 * it comes from there, so a way back is the way in, backward. What both views draw, a week's dates
 * above all, goes on from where it stood (`_carry`).
 *
 * Whatever comes in between ends with the finished view: a press the other way turns what is still there
 * around where it is painted, and anything else (`stop`) shows what the card draws.
 */

import * as Activation from './activation';
import {
  type Box,
  type Cut,
  type Group,
  LeavingLayer,
  type Plan,
  cutAt,
  groundOf,
  planOf,
  showsIn,
  within,
} from './relay-layer';
import {
  type Clock,
  LASTS,
  Motions,
  type Way,
  fades,
  goingOn,
  paced,
  progress,
  waiting,
} from './relay-motions';
import {
  type Hours,
  type Opening,
  type Stand,
  VIEWS,
  type View,
  clamp,
  datesIn,
  hoursIn,
  openingOf,
  portOf,
  standOf,
  wayTo,
  weekIn,
} from './relay-parts';
import { TIMING } from '../config/constants';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { pageKey } from '../utils/paging';
import { isScaled } from '../utils/row-fit';

/** A move from one view to the next. */
export interface Move {
  /** The view that parts, and the one that opens under it: a month out of a year, a day out of any. */
  readonly over: Exclude<View, 'day'>;
  readonly under: 'month' | 'day';
  /** Whether the card goes deeper: to the month, or to the day. */
  readonly into: boolean;
  /** The day opened or left, or any of the month. */
  readonly date: Date;
  /** Whether the heading names something else afterwards, in whatever form. A year's always does. */
  readonly renames?: boolean;
  /** What was pressed for the day. */
  readonly pressed?: Element;
}

/** Whether the heading's words go and come with a move, or stand through it. */
const renames = (move: Move): boolean => move.under === 'month' || move.renames === true;

/** What the relay asks of the card. */
export interface RelayHost {
  /** The card's shadow root, once it is on the page. */
  root(): HTMLElement | DocumentFragment | undefined;
  isBeingEdited(): boolean;
}

const AREA = '.content-container';
/** The heading's words, in every view. */
const TITLE = '.toolbar-month-slot';
/** What in the heading belongs to one view: its way back, its mode and what is said of a day. */
const OWN = '.day-way-back, .mode-button:not(.mode-measure *), .toolbar-facts';
/** What stands at an edge while the days come in under it. */
const AT_EDGE = '.month-weekdays, .grid-axis, .with-lanes > .lane-header';
/** A day's events without an hour. */
const ALL_DAY_ROW = '.grid-allday-row';
/** What both views draw, though not in the same place where the heading wraps in one of them. */
const SHARED = ['.date-navigation', '.month-weekdays', TITLE] as const;
/** One of the weekdays. */
const WEEKDAY = '.month-weekday';

/** The tray of a week under weekdays, which reaches up behind those. */
const TRAY = '.week-tray';

/**
 * How much of a move's time may be over once the view that comes is there: an eighth of the way for one
 * that is uncovered, and less for one that closes, which would show with a leap. From the sides it is more:
 * until then only two dark strips come in over a dark card, and slowly nobody sees them.
 */
const OPENS_BY = 0.21;
const CLOSES_BY = 0.15;
const CLOSES_IN_BY = 0.23;
/** What turned around is itself again early. */
const AGAIN = 0.3;
/** When the heading changes hands: what stood there is gone before anything else shows. */
const HEADING_GOES = { ends: 0.33, isEven: true } as const;
const HEADING_COMES = { starts: 0.33, ends: 0.6 } as const;
/** By when a week has turned into the same in the other view, or its dates would be there twice. */
const CROSSED = 0.45;
/** From where in a move an all-day row shows: last, as its day has nearly come to rest. */
const ALL_DAY = 0.5;

/**
 * Whether what a browser takes over begins late by as long as the frame that hands it over takes to paint,
 * as in WebKit. It then ends as much later than the page is told.
 */
const startsLate = (): boolean => 'GestureEvent' in window;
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
  /**
   * How it fades as it goes: all the way `along`, solid from the first on its way back, or `early`, where
   * something else takes its place at once.
   */
  readonly fades?: 'along' | 'early';
  /** Whether it is all of a view, which nothing parts. */
  readonly isAll?: boolean;
  /** Whether it closes over the sheet with the ground under it (`_closeGround`). */
  readonly closes?: boolean;
}

/** A view that has left for another, with the one that comes. */
interface Left {
  readonly view: View;
  readonly to: View;
  readonly layer: LeavingLayer<Side>;
}

/** Something that goes on from the view before, and the way it comes. */
interface Arrival {
  readonly el: HTMLElement;
  readonly comes: Way;
  /** The day of a date. */
  readonly day?: string;
  /** How it fades with that, if it does. */
  readonly fades?: Way;
  /** Whether it goes to the side by itself: a date or a name of a month's. */
  readonly isAside?: boolean;
}

/** How far to the side something is from its place, and how much larger than there. */
interface Aside {
  readonly x: number;
  readonly scale: number;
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
  readonly frame: Box;
  readonly isSideways?: boolean;
  readonly strips: ReadonlyArray<{
    readonly from: number;
    readonly size: number;
    /** How far away it starts. */
    readonly goes: number;
  }>;
}

/** The frame a month's weeks scroll in, over a list (`_frameOf`). */
interface Frame {
  readonly el: HTMLElement;
  readonly by: number;
  readonly further: readonly HTMLElement[];
}

/** What stands in both views, as it stood before the move. */
interface Carried {
  /** A week's dates, by day. */
  readonly dates: ReadonlyMap<string, Stand>;
  /** The parts of the heading and the weekdays, by selector. */
  readonly shared: ReadonlyMap<string, DOMRect>;
  /** The middle of each weekday's name. */
  readonly names: readonly number[];
  /** Where the card stood on the screen, which may move for the day it opens. */
  readonly top: number;
  /** Where the hours stood. */
  readonly hours?: Hours;
}

/** Where a view parted, or will, on the card. */
interface Split extends Pick<Opening, 'isSideways' | 'clip' | 'from' | 'to'> {
  /** How far up what was pressed goes, where that goes on in what comes. */
  readonly up: number;
  /** How far the dashboard moved the card for what opened, and moves it back. */
  moved?: number;
  /** How far the hours underneath are from where the days over them have the same ones. */
  by?: number;
}

/** The way something goes, or a share of it. */
const wayOf = ({ x, y = 0 }: By, share = 1): string =>
  x === undefined ? `translateY(${y * share}px)` : `translateX(${x * share}px)`;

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
  private _clock: Clock = paced(LASTS);
  /** The clock last shown, and when it began, which the one after the draw goes on from. */
  private _seen: { readonly clock: Clock; readonly since: number } = {
    clock: this._clock,
    since: 0,
  };
  /** Whether a frame has shown the next view, and what of the move's time was over as it was drawn for that. */
  private _isSeen = false;
  private _drawnBy = 0;
  /** What of the view drawn leaves, and what of that to take out of the card. */
  private _going: Side[] = [];
  private _cuts: Array<readonly [HTMLElement, string]> = [];
  private _plan: Plan<Side> | null = null;
  /** What the draw under way has taken out of the card. */
  private _fresh: Left | null = null;
  /** The views on their way out. */
  private _left: Left[] = [];
  /** The one of them that comes home, for the card to draw anew, and how far away it was. */
  private _back: { readonly left: Left; readonly share: number } | null = null;
  private _carried: Carried | null = null;
  /** The dates of the view that leaves, by day, which others may take the place of. */
  private _sources: ReadonlyMap<string, HTMLElement> = new Map();
  /** Those another has taken the place of. */
  private _handed: HTMLElement[] = [];
  /** How far from its place what leaves was as it began to, and how strongly what of the heading leaves. */
  private _from = 0;
  private _headed = new Map<HTMLElement, number>();
  /** What goes to the side by itself, and where it stood as the move turned around, until the draw. */
  private _aside: HTMLElement[] = [];
  private _stops: ReadonlyMap<HTMLElement, Aside> = new Map();
  /** What plays on the card itself. */
  private readonly _motions = new Motions();
  /** The card's ground, closing over the sheet that leaves. */
  private _ground: HTMLElement | null = null;
  /** What that sheet is seen through, on the card. */
  private _port: Box | null = null;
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
  /** Where the view just read parts, if anywhere. */
  private _opens: Opening | undefined;
  /** Where each view last drawn parts, by what opens there (`_keyOf`). */
  private _splits = new Map<string, Split>();

  /**
   * What the next draw waits for, if anything: the pieces on their way to the browser, for a few frames
   * at most.
   */
  held: Promise<void> | null = null;
  private _release: (() => void) | null = null;

  /** How often a grid was taken out for another, which is then drawn anew rather than in what is left. */
  lifted = 0;

  /** Resolves once nothing moves, for what can wait until then. */
  settled: Promise<void> | null = null;
  private _settle: (() => void) | null = null;

  /** Whether a view leaves or enters. */
  get runs(): boolean {
    return this._phase !== 'idle';
  }

  /** When what leaves set out, by the browser's own word once it has shown it. */
  private get _began(): number {
    const shown = this._motions.all.find(({ startTime }) => startTime !== null)?.startTime;
    return (shown as number | undefined) ?? this._setOut;
  }

  private get _area(): HTMLElement | null {
    return this._host.root()?.querySelector<HTMLElement>(AREA) ?? null;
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
      this._inPlace(run);
    } catch (error) {
      this.stop();
      Logger.error(error, 'A change of view could not be played');
    }
  }

  /**
   * Runs what puts something in the card or takes it out, with the days scrolled to where they were.
   * Whenever WebKit lays out a card of a height of its own, it takes the days for taller on the way, by what
   * else the card holds, and scrolls them back that far from their end.
   */
  private _inPlace(run: () => void): void {
    const area = this._area;
    const top = area?.scrollTop ?? 0;
    const others = top > 0 ? this._cardBox.height - area!.clientHeight : 0;
    const isNear = top > 0 && area!.scrollHeight - area!.clientHeight - top < others;
    run();
    // Read right away, the browser lays it all out now, and no frame shows it elsewhere.
    if (isNear && area === this._area && area!.scrollTop !== top) area!.scrollTop = top;
  }

  private _begin(move: Move): void {
    const area = this._area;
    if (!area || this._staysStill(area)) return this.stop();
    const was = this._move;
    if (this._phase === 'leaving' && was && isWayBack(was, move)) return this._turnBack();
    const [view, target] = [sourceOf(move), targetOf(move)];
    // A day may have no hours yet.
    if (view !== 'day' && !area.querySelector(VIEWS[view])) return this.stop();
    this._cancelWaits();
    this._move = move;
    this._setOut = performance.now();
    this._stops = new Map(this._aside.splice(0).map((el) => [el, this._asideOf(el)]));
    // At rest, by the clock it still goes by: a view that is coming in leaves from its place, though not from
    // where it is seen.
    this.atRest(() => {
      this._going = this._away(area, view, move);
      this._cuts = this._cutsOf(this._going);
      this._carried = this._carry(area, view, move);
      this._plan = this._planOf(area);
      const { left, top } = this._cardBox;
      this._port = moved(portOf(area), -left, -top);
    });
    this._phase = 'leaving';
    // Nobody knows the first time: too short a guess has it set out faster, and no further.
    const took = this._took[target] ?? this._longest;
    const closesBy = this._splits.get(keyOf(move))?.isSideways ? CLOSES_IN_BY : CLOSES_BY;
    this._clock = waiting(took, move.into ? OPENS_BY : closesBy);
    this._from = this._shareOf(this._going);
    const left = this._left.find((each) => each.view === target && each.to === view);
    this._back = left ? { left, share: 1 - this._from } : null;
    this._headed = new Map(this._headingGoes.map((el) => [el, this._shown(el)]));
    const painted = left && this._paintedOf(left);
    const closes = !left && !move.into ? this._closingOf(move, this._port) : null;
    // All of it is read by now: what is read after something is written has the browser lay the card out anew.
    this._leave();
    // To the side nothing goes before the draw, which sends it from there.
    for (const [el, at] of this._stops) {
      this._motions.play(el, 'transform', { at: () => asideBy(at) }, this._clock);
    }
    this._openGround();
    if (left) this._comeHome(left, painted!);
    if (closes) this._closeGround(closes);
    if (move.over === 'month' && move.into) this._markDay(area, move.date);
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
    return [OWN, ...(renames(this._move!) ? [TITLE] : [])].flatMap((each) => this._all(each));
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
    this._seen = { clock: this._clock, since: this._began };
    this._isSeen = false;
    this._speedUp();
    if (!plan || !root) return;
    this._plan = null;
    const move = this._move!;
    if (move.over === 'days') this.lifted += 1;
    const ground = groundOf(plan.card);
    this._clear();
    const allDay = this._all(ALL_DAY_ROW);
    const trays = this._trayGoes;
    const layer = new LeavingLayer(plan, root as ShadowRoot, ground, !move.into);
    // Before anything plays there: from here on what ends the move finds the card's elements in it.
    this._fresh = { view: sourceOf(move), to: targetOf(move), layer };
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
        const ends = group.fades === 'along' ? 1 : CROSSED;
        layer.motions.play(el, 'opacity', fades(1, 0, { ends, waits: true }), this._clock);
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
      const within = { ends: CROSSED, waits: true };
      layer.motions.play(el, 'opacity', fades(1, 0, within), this._clock);
    }
    for (const [el, at] of this._stops) {
      if (el.getRootNode() === root || !el.isConnected) continue;
      layer.motions.play(el, 'transform', { at: () => asideBy(at) }, this._clock);
    }
    for (const el of trays) {
      layer.motions.play(el, 'opacity', fades(1, 0, HEADING_GOES), this._clock);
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
      const shows = (view: View) => area?.querySelector(VIEWS[view]) !== null;
      // Another way out of this than was asked for shows what it drew, with what it still has of it: that
      // may be all of the view, which is then not in the card to be found.
      const stays = ANY.some(shows) || this._fresh?.layer.isMissed;
      if (!area || !move || (stays && !shows(targetOf(move)))) return this.stop();
      this._fresh = null;
      this._phase = 'waiting';
      this._comeIn();
    } else if (this._phase !== 'waiting') return;
    // Each time anew, for where things stand now: no frame has shown any of it.
    this._clear();
    if (again) {
      this._veil = area!.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'both' });
      this._veil.finished?.catch(() => undefined);
      this._veil.pause();
    } else this._entering(area!, move!);
  }

  /** Notes when the new view is painted, and ends with all that plays. */
  private _comeIn(): void {
    const target = targetOf(this._move!);
    this._limit();
    this._inFrame(() => {
      const paints = performance.now();
      // Drawn once more after this, it goes on from there.
      this._seen = { clock: this._clock, since: paints };
      this._isSeen = true;
      this._after(0, () => {
        const now = performance.now();
        this._took[target] = now - this._setOut;
        this._paints[target] = startsLate() ? now - paints : 0;
        this._phase = 'entering';
        const motions = [this._motions, ...this._left.map(({ layer }) => layer.motions)];
        this._endWith(
          motions.flatMap(({ all }) => all),
          this._paints[target],
        );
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
    this._inPlace(() => this._end());
  }

  private _end(): void {
    clearTimeout(this._limited);
    this._cancelWaits();
    this._clear();
    this._openGround();
    this._fresh?.layer.giveBack();
    for (const { layer } of this._left) layer.end();
    this._phase = 'idle';
    this._move = this._carried = this._plan = this._back = this._fresh = null;
    this._going = [];
    this._cuts = [];
    this._left = [];
    // Nothing of a view that is gone is kept.
    this._handed = [];
    this._sources = new Map();
    this._headed = new Map();
    this._aside = [];
    this._stops = new Map();
    this._opens = undefined;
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
    const card = area.closest<HTMLElement>('ha-card');
    return (
      // What is taken out is laid out in the card's own pixels, and measured in the screen's.
      (card !== null && isScaled(card)) ||
      document.hidden ||
      typeof area.animate !== 'function' ||
      area.clientHeight <= 0 ||
      this._host.isBeingEdited() ||
      prefersReducedMotion()
    );
  }

  //---------------------------------------------------------------------------
  // WHERE THINGS GO
  //---------------------------------------------------------------------------

  /**
   * What of a view is where while another view of the move is there: the sheet underneath as one, what
   * lies over it by the way it goes.
   */
  private _away(area: HTMLElement, view: View, move: Move): Side[] {
    const port = portOf(area);
    if (view === move.over) return this._apart(area, port, move);
    // The sheet: it begins where the other parts, and stands still where that is to the sides or unknown.
    const split = this._splits.get(keyOf(move));
    const y = split && (split.isSideways ? split.by : split.to + this._topOf(split) - port.top);
    const sheet = {
      els: childrenIn(area, port),
      clip: port,
      ...(split && { cuts: this._cutsAt(split, port) }),
      ...(y && { goes: { y: Math.round(y) } }),
    };
    if (view !== 'day' || move.into) return [sheet];
    // Out of a day to its month, the week over the day goes with it.
    const goes = split?.up ? { y: -split.up } : undefined;
    return [sheet, { els: this._all('.week-row'), goes, fades: 'early' }];
  }

  /** The edges of what closes over a sheet, from where they are while it is all there to where they meet. */
  private _cutsAt(split: Split, shows: Box): Cut[] {
    const { from, to, isSideways } = split;
    const [left, top] = [this._cardBox.left, this._topOf(split)];
    return isSideways
      ? [
          { shows, x: from + left - shows.left },
          { shows, x: to + left - shows.right },
        ]
      : [shows.top, shows.bottom].map((edge) => ({ shows, y: to + top - edge }));
  }

  private get _cardBox(): DOMRect {
    return this._all('ha-card')[0]?.getBoundingClientRect() ?? new DOMRect();
  }

  private get _cardTop(): number {
    return this._cardBox.top;
  }

  /** Where the card stood on the screen as a view parted, or stands as that closes. */
  private _topOf({ moved = 0 }: Split): number {
    return this._cardTop - moved;
  }

  /**
   * A view open around a day or a month: what comes before that gone one way, what comes after it the
   * other, each over the ground it covers. In rows what was pressed goes up with those before it, to where
   * the week over its day stands if it is a week.
   */
  private _apart(area: HTMLElement, port: Box, move: Move): Side[] {
    const { over, under, date, pressed } = move;
    const opens = openingOf(area, port, over, date, under === 'month', pressed);
    this._opens = opens;
    if (!opens) {
      // Nor is it known from before, when something stood there.
      this._splits.delete(keyOf(move));
      return [
        { els: childrenIn(area, port), clip: port, covers: port, fades: 'along', isAll: true },
      ];
    }
    const { isSideways, clip, from, to, before, after, goesOn, names, beside } = opens;
    const up = over === 'month' ? Math.round(clip.top - from) : 0;
    this._keep(move, opens, up);
    if (over === 'month') this._keepWeeks(area, port, move, opens);
    const [there, back]: [By, By] = isSideways
      ? [{ x: Math.round(clip.left - from) }, { x: Math.round(clip.right - to) }]
      : [
          { y: over === 'month' ? up : Math.round(clip.top - to) },
          { y: Math.round(clip.bottom - to) },
        ];
    const covers = isSideways
      ? [
          { ...clip, right: from },
          { ...clip, left: to },
        ]
      : [
          { ...clip, bottom: to },
          { ...clip, top: to },
        ];
    // What stands still gives way to what the day has there, by itself; what has nothing there goes along.
    const own: Side = {
      els: opens.within,
      goes: isSideways ? undefined : there,
      clip,
      covers: isSideways ? { ...clip, left: from, right: to } : undefined,
      fades: 'early',
    };
    const sides: Side[] = [
      {
        els: goesOn ? before : [...before, ...opens.within],
        goes: there,
        clip,
        covers: covers[0],
        fades: 'along',
        closes: true,
      },
      ...(goesOn ? [own] : []),
      { els: after, goes: back, clip, covers: covers[1], fades: 'along', closes: true },
    ];
    if (opens.across.length > 0) {
      // Over the ground, and under what goes.
      const grounds = sides.filter((side) => side.covers).map((side) => ({ ...side, els: [] }));
      const bare = sides.map((side) => ({ ...side, covers: undefined }));
      sides.splice(
        0,
        sides.length,
        ...grounds,
        { els: opens.across, clip, fades: 'early' },
        ...bare,
      );
    }
    if (names.length > 0) {
      const at = isSideways
        ? {
            ...port,
            [clip.left > port.left ? 'right' : 'left']:
              clip.left > port.left ? clip.left : clip.right,
          }
        : { ...port, bottom: clip.top };
      sides.push({ els: names, clip: port, covers: at, fades: 'along' });
    }
    if (opens.heads.length > 0) sides.push({ els: opens.heads, clip: port, fades: 'early' });
    if (beside.length > 0) {
      const isAfter = clip.right < port.right - 1;
      const at = isAfter ? { ...port, left: clip.right } : { ...port, right: clip.left };
      // Out at its own side: up or down its rows would pass over the weekdays and the day.
      const goes = { x: isAfter ? port.right - clip.right : port.left - clip.left };
      sides.push({ els: beside, goes, clip: port, covers: at, fades: 'along' });
    }
    return sides;
  }

  /** Keeps where a view parts, for the sheet underneath to know. */
  private _keep(
    move: Move,
    { isSideways, clip, from, to }: Opening,
    up: number,
    day?: string,
  ): void {
    const { left, top } = this._cardBox;
    const by = isSideways ? left : top;
    const at = { left: clip.left - left, right: clip.right - left };
    const on = { ...at, top: clip.top - top, bottom: clip.bottom - top };
    const key = keyOf(move, day);
    const { by: hours, moved } = (!move.into && this._splits.get(key)) || {};
    this._splits.set(key, {
      isSideways,
      clip: on,
      from: from - by,
      to: to - by,
      up,
      by: hours,
      moved,
    });
  }

  /** The same for each week of a month in sight, as the day may turn to one of another. */
  private _keepWeeks(area: HTMLElement, port: Box, move: Move, opens: Opening): void {
    for (const week of area.querySelectorAll<HTMLElement>('.month-week')) {
      const { top: from, bottom: to } = week.getBoundingClientRect();
      if (to <= port.top || from >= port.bottom) continue;
      const up = Math.round(opens.clip.top - from);
      for (const day of datesIn(week).keys()) this._keep(move, { ...opens, from, to }, up, day);
    }
  }

  /** The dates that go on in the next view, or come from the one before. */
  private _dates(area: HTMLElement, view: View, move: Move): Map<string, HTMLElement> {
    const { over, under, date } = move;
    const key = pageKey(date);
    if (under === 'month' || over === 'year') return new Map();
    if (view === 'day') {
      const row = this._all('.week-row')[0];
      const dates = row ? datesIn(row) : new Map<string, HTMLElement>();
      return dates.has(key) ? dates : new Map();
    }
    const port = portOf(area);
    if (view === 'month') {
      const week = weekIn(area, key);
      return week && showsIn(port, week.getBoundingClientRect()) ? datesIn(week) : new Map();
    }
    if (!this._opens) return new Map();
    const { clip, heads, block } = this._opens;
    const on = heads.length > 0 ? heads : [block];
    return new Map(
      on.flatMap((each) =>
        [...datesIn(each)].filter(([, el]) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          const isBetween = left >= clip.left - 1 && right <= clip.right + 1;
          return isBetween && top >= port.top - 1 && bottom <= port.bottom + 1;
        }),
      ),
    );
  }

  /** What the next view goes on with, and where it stands. */
  private _carry(area: HTMLElement, view: View, move: Move): Carried {
    const dates = new Map<string, Stand>();
    const found = this._dates(area, view, move);
    // To the side they are as seen: nothing brings those home from where a move still under way has them.
    const seen = (el: HTMLElement): Aside => this._stops.get(el) ?? { x: 0, scale: 1 };
    for (const [day, el] of found) {
      const [stand, { x, scale }] = [standOf(el), seen(el)];
      dates.set(day, { ...stand, x: stand.x + x, size: stand.size * scale });
    }
    this._sources = found;
    const shared = new Map<string, DOMRect>();
    for (const selector of SHARED) {
      const el = this._all(selector)[0];
      const box = el?.getBoundingClientRect();
      // Not from out of sight, where the card is moved for what comes.
      if (box && box.bottom > 0) shared.set(selector, box);
    }
    const hours = move.over === 'days' ? hoursIn(area) : undefined;
    const names = this._all(WEEKDAY).map((el) => middleOf(el) + seen(el).x);
    return { dates, shared, names, top: this._cardTop, hours };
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
    this._cut(this._cuts);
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
    for (const el of this._trayGoes) {
      this._write(el, 'opacity', '0');
      this._motions.play(el, 'opacity', fades(1, 0, HEADING_GOES), this._clock);
    }
  }

  /** The tray of a day's week on its way out: as it is asked to, for the month's weekdays cover it with the draw. */
  private get _trayGoes(): HTMLElement[] {
    return this._move!.into ? [] : this._all(TRAY);
  }

  /** Where the pieces are cut that stand across an edge of what scrolls, as far as they move. */
  private _cutsOf(sides: readonly Side[]): Array<readonly [HTMLElement, string]> {
    return sides.flatMap(({ els, goes, clip }) =>
      (goes && clip ? els : []).flatMap((el) => {
        const cut = cutAt(clip!, el);
        return cut ? [[el, cut] as const] : [];
      }),
    );
  }

  /** Cuts pieces there and has the cut go with them, so that nothing out of view comes into it. */
  private _cut(cuts: ReadonlyArray<readonly [HTMLElement, string]>): void {
    for (const [el, cut] of cuts) this._write(el, 'clip-path', cut);
  }

  /**
   * The frame a month's weeks scroll in over their list, with how far it is from its foot to the area's
   * and the weeks further down in it.
   */
  private _frameOf(area: HTMLElement): Frame | null {
    const el = this._opens?.block.closest<HTMLElement>('.month-track');
    if (!el) return null;
    const { bottom } = el.getBoundingClientRect();
    const by = Math.floor(portOf(area).bottom - bottom);
    const further = [...el.querySelectorAll<HTMLElement>('.month-week')].filter(
      (week) => week.getBoundingClientRect().top >= bottom - 2,
    );
    return by > 1 ? { el, by, further } : null;
  }

  /**
   * Has that frame reach down to the area's foot while weeks come back from there, or it would cut them
   * until they are home and leave a gap over the list. What it holds keeps its size, and its place.
   */
  private _deepen({ el, by, further }: Frame): void {
    this._write(el, 'padding-bottom', `${by}px`);
    this._write(el, 'margin-bottom', `${-by}px`);
    for (const week of further) this._write(week, 'visibility', 'hidden');
  }

  /** Where something is painted, by how far it is from its place. */
  private _painted(el: HTMLElement): { x: number; y: number } {
    const [, x, y] =
      /matrix\(1, 0, 0, 1, (-?[\d.e-]+), (-?[\d.e-]+)\)/.exec(getComputedStyle(el).transform) ?? [];
    return { x: Number(x ?? 0), y: Number(y ?? 0) };
  }

  /** The same to the side alone, with how large it is. */
  private _asideOf(el: HTMLElement): Aside {
    const [, scale = 1, x = 0] =
      /matrix\((-?[\d.e-]+), 0, 0, -?[\d.e-]+, (-?[\d.e-]+),/.exec(
        getComputedStyle(el).transform,
      ) ?? [];
    return { x: Number(x), scale: Number(scale) };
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

  /**
   * Reads where the card's ground closes in, if it has one and it is known where.
   *
   * @param port - What the sheet is seen through, on the card
   * @param isDrawn - Whether the view that closes over it is drawn
   */
  private _closingOf(move: Move, port: Box | null, isDrawn = false): Closing | null {
    const card = this._all('ha-card')[0];
    const split = this._splits.get(keyOf(move));
    const ground = card && split ? groundOf(card) : '';
    if (!card || !port || !split || !ground) return null;
    const { isSideways } = split;
    // Until the draw the card stands where it was moved to for what had opened.
    const down = isDrawn ? 0 : this._topOf(split) - this._cardTop;
    const { left, top, right, bottom } = within(moved(split.clip, 0, down), port);
    if (right <= left || bottom <= top) return null;
    const most = isSideways ? right - left : bottom - top;
    const [first, last] = (
      isSideways ? [split.from - left, split.to - left] : [split.to + down - top]
    ).map((edge) => clamp(edge, { least: 0, most }));
    const rest = most - (last ?? first);
    return {
      card,
      ground,
      isSideways,
      frame: moved({ left, top, right, bottom }, -card.clientLeft, -card.clientTop),
      strips: [
        { from: 0, size: first, goes: -first },
        { from: most - rest, size: rest, goes: rest },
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
    const { left, top, right, bottom } = frame;
    pane.style.cssText = `position:absolute;overflow:hidden;pointer-events:none;z-index:1;left:${left}px;top:${top}px;width:${
      right - left
    }px;height:${bottom - top}px`;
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
    const layer = card.firstElementChild;
    if (layer?.classList.contains('relay-layer')) layer.after(pane);
    else card.prepend(pane);
    this._ground = pane;
  }

  /**
   * Has the sheet fade from now on, where one sees through the card and where it parts was not known in time
   * to cut it there.
   */
  private _fadeSheet({ movers, motions }: LeavingLayer<Side>): void {
    const starts = clamp(this._clock.timeAt(0), {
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
    for (const source of this._handed.splice(0)) source.style.visibility = '';
    for (const { el, at, shows } of painted) {
      if (motions.has(el, 'transform')) {
        motions.play(el, 'transform', homeFrom(at), this._clock);
        el.style.transform = '';
      }
      if (motions.has(el, 'opacity')) {
        motions.play(el, 'opacity', fades(shows, 1, { ends: AGAIN }), this._clock);
      }
    }
    // A month's dates are seen to the side of there, where the draw takes them up.
    for (const { el } of this._move!.over === 'month' ? layer.movers : []) {
      for (const [day, date] of datesIn(el)) {
        if (this._carried!.dates.has(day)) date.style.visibility = 'hidden';
      }
    }
    // The heading is the card's own by now, which leaves with the rest of it.
    for (const copy of copies) copy.remove();
  }

  /** Brings the pieces home from where they are painted: the draw to come shows the view they are of. */
  private _turnBack(): void {
    const passed = clamp(this._clock.timeAt(performance.now() - this._began), {
      least: 0.3,
      most: 1,
    });
    this._cancelWaits();
    const moved = this._going.flatMap(({ els }) =>
      els
        .filter((el) => this._motions.has(el, 'transform'))
        .map((el) => [el, this._painted(el)] as const),
    );
    const faded = [...this._headed.keys(), ...this._trayGoes].map(
      (el) => [el, this._shown(el)] as const,
    );
    this._giveBack();
    this._openGround();
    this._phase = 'turning';
    this._plan = null;
    this._clock = paced(passed * LASTS);
    this._cut(this._cuts);
    for (const [el, from] of moved) {
      this._motions.play(el, 'transform', homeFrom(from), this._clock);
    }
    for (const [el, from] of faded) {
      this._motions.play(el, 'opacity', fades(from, 1), this._clock);
    }
    for (const [el, from] of this._stops) {
      this._motions.play(el, 'transform', { at: (gone) => asideBy(from, gone) }, this._clock);
    }
    // The next move may begin while they are on their way.
    this._aside = [...this._stops.keys()];
    // What was coming home gives way again to what is there.
    if (this._back) this._drop(this._back.left);
    this._back = null;
    this._move = { ...this._move!, into: !this._move!.into };
    this._hold();
    this._watch();
    this._endWith(this._motions.all);
  }

  /** Has the clock take up a move's own pace, from where what is shown will be as this draw is painted. */
  private _speedUp(): void {
    const { clock, since } = this._seen;
    const paints = this._paints[targetOf(this._move!)] ?? 0;
    this._clock = goingOn(clock, performance.now() - since + paints);
    if (!this._isSeen) this._drawnBy = this._clock.timeAt(0);
  }

  /** Has the view just drawn join in where the clock is. */
  private _entering(area: HTMLElement, move: Move): void {
    this._speedUp();
    const view = targetOf(move);
    const carried = this._carried!;
    const back = this._back;
    const share = back?.share ?? 1;
    const split = this._splits.get(keyOf(move));
    const by = this._cardTop - carried.top;
    if (!near(by) && move.into && split) split.moved = by;
    if (split) this._alignHours(area, move, split, carried.hours);
    const sides = this._away(area, view, move);
    const goesOn = this._goOn(area, view, move, carried, sides);
    // A week is the same in both. Any other date goes over at once, and what is around it fades.
    const taken =
      move.over === 'month' || back ? [] : goesOn.flatMap(({ el, day }) => (day ? [el] : []));
    const fading: Array<readonly [HTMLElement, Omit<Way, 'at'>?]> = [];
    // What fades begins as the view is handed over, or it would be half there or half gone at once.
    const fade = (els: readonly HTMLElement[], within?: Omit<Way, 'at'>) =>
      els.forEach((el) =>
        around(el, taken).forEach((each) =>
          fading.push([each, { starts: this._drawnBy, ...within }]),
        ),
      );
    fade(this._all(OWN), HEADING_COMES);
    if (renames(move)) fade(this._all(TITLE), HEADING_COMES);
    if (!back) {
      // What closes over the sheet does so at full strength, but for what is new in its place.
      for (const { els, fades, isAll } of sides) if (fades === 'early' || isAll) fade(els);
      const settles = move.over === 'month' ? { ends: CROSSED } : { starts: ALL_DAY };
      if (move.into && view === 'day') fade(this._all('.week-row'), settles);
      if (view === 'day') fade(this._all(ALL_DAY_ROW), { starts: ALL_DAY });
    }
    const strengths = fading.map(([el]) => Number(getComputedStyle(el).opacity || 1));
    const card = area.closest<HTMLElement>('ha-card');
    const ground = card ? groundOf(card) : '';
    const layer = this._left[this._left.length - 1]?.layer;
    const closes = !move.into && !back;
    // What comes over the sheet takes the ground with it: two layers are never quite in step. Not Grid's
    // days, which have their hours drawn under them.
    const solid = new Set(
      !move.into && ground && move.over !== 'days'
        ? sides
            .filter(({ goes, covers }) => goes && covers)
            .flatMap(({ els }) => els)
            // What lies over the list would hide its heading, and has the list's ground.
            .filter((el) => !el.matches('.month-under > .month-foot'))
            .filter((el) => BARE_COLOR.test(getComputedStyle(el).backgroundColor))
        : [],
    );
    const cuts = move.into ? [] : this._cutsOf(sides);
    const frame = move.into ? null : this._frameOf(area);
    const closing = closes
      ? this._closingOf(move, this._port && moved(this._port, 0, -by), true)
      : null;
    const edges = (move.into ? [] : this._all(AT_EDGE)).map((el) => ({
      el,
      isStatic: getComputedStyle(el).position === 'static',
    }));
    // All of it is read by now, so nothing written below is measured again.
    for (const each of this._left) each.layer.motions.goOn(this._clock, this._drawnBy);
    this._openGround();
    // The dashboard moved the card for what comes. What leaves stays where it is on the screen.
    if (!near(by)) for (const each of this._left) each.layer.shift(-by);
    if (closing) this._closeGround(closing);
    layer?.uncover();
    if (closes && layer && !ground && layer.cuts.length === 0) this._fadeSheet(layer);
    this._cut(cuts);
    if (frame) this._deepen(frame);
    for (const side of sides) {
      const comes = side.goes && home(side.goes, share);
      for (const el of side.els) {
        if (comes) this._motions.play(el, 'transform', comes, this._clock);
        if (solid.has(el)) this._write(el, 'background-color', ground);
      }
      // What moves has the ground that closes under it, and what was on its way out its own, as it went.
      if (move.into || !side.covers || !layer || (closes && side.closes)) continue;
      const cover = layer.cover(side);
      if (comes) layer.motions.play(cover, 'transform', comes, this._clock);
      if (side.isAll || side.fades === 'early') {
        layer.motions.play(cover, 'opacity', fades(0, 1), this._clock);
      }
    }
    fading.forEach(([el, within], at) =>
      this._motions.play(el, 'opacity', fades(0, strengths[at], within), this._clock),
    );
    if (taken.length > 0) {
      for (const { day } of goesOn) if (day) this._hand(day);
      // They pass over what still leaves.
      for (const el of move.into ? this._all('.week-row') : []) {
        this._write(el, 'position', 'relative');
        this._write(el, 'z-index', '2');
      }
    }
    this._aside = goesOn.flatMap(({ el, isAside }) => (isAside ? [el] : []));
    for (const { el, comes, fades: own } of goesOn) {
      this._motions.play(el, 'transform', comes, this._clock);
      if (own) this._motions.play(el, 'opacity', own, this._clock);
    }
    // What came home is the card's own again, drawn just where that is.
    if (back) this._drop(back.left);
    if (move.into) return;
    // Over the ground, and the sheet that leaves, which lie first in the card.
    if (this._ground) this._ground.style.zIndex = '0';
    this._write(area, 'isolation', 'isolate');
    // What stands at an edge stays over what comes in under it.
    for (const { el, isStatic } of edges) {
      if (isStatic) this._write(el, 'position', 'relative');
      if (!el.matches('.grid-axis')) this._write(el, 'z-index', '1');
      if (el.matches('.lane-header')) this._write(el, 'align-self', 'stretch');
      this._write(el, 'background', ground);
    }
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
    // What was not seen to move before the draw sets out with it, or it would be some of the way on at once.
    const starts = this._drawnBy;
    const dates = this._dates(area, view, move);
    // Turned around, it is drawn just where it is on its way home, and a month's dates only not to the side.
    const isBack = this._back !== null;
    const isMonth = move.over === 'month';
    if ((!isBack || isMonth) && carried.dates.size > 0) {
      const day = isBack ? undefined : dates.get(pageKey(move.date));
      // The day's tile, which a month draws only where it has the day selected, shrinks away, and grows
      // where the day comes from had none.
      const mark = day?.querySelector<HTMLElement>('.day-tile');
      if (mark) {
        const { transform, opacity } = getComputedStyle(mark);
        const rests = Number(/matrix\((-?[\d.e-]+),/.exec(transform)?.[1] ?? 1);
        const from = isMonth ? 1 : 0;
        if (rests !== from) {
          const within = { starts, ends: CROSSED };
          const at = (gone: number) =>
            `translate(-50%, -50%) scale(${from + (rests - from) * gone})`;
          goes.push({
            el: mark,
            comes: { at, ...within },
            fades: fades(from, Number(opacity), within),
          });
        }
      }
      for (const [day, el] of dates) {
        // What one of the two views alone marks a day with comes with its date.
        const [of] = day.split(' ');
        const own = carried.dates.get(day);
        const stood = own ?? carried.dates.get(of);
        const now = stood && standOf(own ? el : dates.get(of)!);
        if (!stood || !now) continue;
        // Within what it stands in, which is that far away.
        const { x = 0, y = 0 } =
          sides.find(({ els }) => els.some((each) => each.contains(el)))?.goes ?? {};
        const stands = { ...now, x: now.x + x, y: now.y + y };
        const was = isBack ? { ...stood, y: stands.y } : stood;
        if (isAt(was, stands)) continue;
        const at = (gone: number) => between(was, stands, gone);
        // A month's week is on its way up or down by now, and its weekdays keep to it. To the side its dates
        // stood still.
        const comes: Way = isMonth
          ? {
              isEven: true,
              at: (time) =>
                wayTo(
                  { ...at(progress((time - starts) / (1 - starts))), y: at(progress(time)).y },
                  stands,
                ),
            }
          : { at: (gone) => wayTo(at(gone), stands) };
        goes.push({ el, day: own && day, comes, isAside: isMonth });
      }
    }
    for (const [selector, was] of carried.shared) {
      const el = this._all(selector)[0];
      if (!el || (selector === TITLE && renames(move))) continue;
      // Within a month that comes in as one, its weekdays come with it.
      if (move.under === 'month' && area.contains(el)) continue;
      const now = el.getBoundingClientRect();
      const [x, y] = [was.left - now.left, was.top - now.top];
      const holds = selector === TITLE || selector === '.month-weekdays';
      const at = { x: holds ? 0 : x, y };
      if (!near(at.x) || !near(at.y)) goes.push({ el, comes: homeFrom(at) });
    }
    // A wide month has each name at its column's end, the week over a day over the middle of its date.
    const names = this._all(WEEKDAY);
    if (names.length !== carried.names.length) return goes;
    names.forEach((el, at) => {
      if (move.under === 'month' && area.contains(el)) return;
      const x = carried.names[at] - middleOf(el);
      if (!near(x)) goes.push({ el, comes: { ...homeFrom({ x, y: 0 }), starts }, isAside: true });
    });
    return goes;
  }

  /** Has a date that is in what comes no longer drawn in what leaves, or each would be seen twice. */
  private _hand(day: string): void {
    const source = this._sources.get(day);
    if (!source) return;
    // The tile of the day selected is the week's alone and fades with that.
    const number = source.matches('.today-tile')
      ? null
      : source.querySelector<HTMLElement>('.day-n');
    this._handed.push(number ?? source);
    (number ?? source).style.visibility = 'hidden';
  }

  /**
   * How far a day's hours are from where the days over them have the same ones: none of it is to jump, so
   * they go that way with the rest.
   */
  private _alignHours(area: HTMLElement, { over, into }: Move, split: Split, was?: Hours): void {
    const now = was && over === 'days' && into ? hoursIn(area) : undefined;
    if (!was || !now) return;
    const minute = Math.max(was.minuteAt, now.minuteAt);
    split.by = yOf(was, minute) - yOf(now, minute);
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

  /**
   * Ends with the last of the effects, each at rest by then: what left first, in a frame of its own.
   *
   * @param late - By how much later than the page is told they are shown
   */
  private _endWith(animations: ReadonlyArray<Animation>, late = 0): void {
    const { signal } = this._waits;
    this._limit();
    void Promise.allSettled(animations.map(({ finished }) => finished)).then(() => {
      if (signal.aborted) return;
      const end = () => {
        this._inPlace(() => this._left.forEach((left) => this._drop(left)));
        this._inFrame(() => this.stop());
      };
      if (late > 0) this._after(late, end);
      else end();
    });
  }

  /**
   * Gives a step of a move so long, or it ends: a draw that never comes, a browser that says nothing of an
   * effect it dropped or that shows no frame at all doesn't keep what waits for it.
   */
  private _limit(): void {
    clearTimeout(this._limited);
    this._limited = setTimeout(() => this.stop(), 2 * TIMING.RELAY_LOST);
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

/** The middle of what is written in something, wherever that is in it. */
const middleOf = (el: HTMLElement): number => {
  const words = document.createRange();
  words.selectNodeContents(el);
  const { left, right } = words.getBoundingClientRect();
  return (left + right) / 2;
};

/** What of an area shows, which moves as one. */
const childrenIn = (area: HTMLElement, port: Box): HTMLElement[] =>
  [...(area.children as HTMLCollectionOf<HTMLElement>)].filter((el) =>
    showsIn(port, el.getBoundingClientRect()),
  );

/** Everything of an element but what goes by itself, in as few pieces as hold none of that. */
const around = (el: HTMLElement, without: readonly HTMLElement[]): HTMLElement[] => {
  if (without.includes(el)) return [];
  if (!without.some((each) => el.contains(each))) return [el];
  return [...(el.children as HTMLCollectionOf<HTMLElement>)].flatMap((each) =>
    around(each, without),
  );
};

const moved = ({ left, top, right, bottom }: Box, x: number, y: number): Box => ({
  left: left + x,
  top: top + y,
  right: right + x,
  bottom: bottom + y,
});

const ANY = Object.keys(VIEWS) as View[];

/** The view a move leads to, and the one it leaves. */
const targetOf = ({ into, over, under }: Move): View => (into ? under : over);
const sourceOf = ({ into, over, under }: Move): View => (into ? over : under);

const isWayBack = (one: Move, other: Move): boolean =>
  one.over === other.over && one.under === other.under && one.into !== other.into;

/** What a view parts for: a day, or a month by its first. */
const keyOf = ({ over, under, date }: Move, day = pageKey(date)): string =>
  `${over} ${under === 'month' ? day.slice(0, 7) : day}`;

const yOf = ({ top, perMinute, from }: Hours, minute: number): number =>
  top + (minute - from) * perMinute;

/** Less than a pixel says nothing. */
const near = (px: number): boolean => Math.abs(px) < 0.5;

/** The way to its place from somewhere beside it. */
const homeFrom = ({ x, y }: { x: number; y: number }): Way => ({
  at: (gone) => `translate(${x * (1 - gone)}px, ${y * (1 - gone)}px)`,
});

/** What keeps something as far to the side as it was, and as large, or some of its way home from there. */
const asideBy = ({ x, scale }: Aside, gone = 0): string =>
  wayTo({ x: x * (1 - gone), y: 0, size: 1 + (scale - 1) * (1 - gone) }, { x: 0, y: 0, size: 1 });

/** Where something stands on its way from one place to another. */
const between = (from: Stand, to: Stand, gone: number): Stand => ({
  x: from.x + (to.x - from.x) * gone,
  y: from.y + (to.y - from.y) * gone,
  size: from.size + (to.size - from.size) * gone,
});

const isAt = (one: Stand, other: Stand): boolean =>
  near(one.x - other.x) && near(one.y - other.y) && Math.abs(one.size / other.size - 1) < 0.01;
