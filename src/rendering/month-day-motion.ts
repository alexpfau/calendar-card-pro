import { ApertureCopy, capturePaint } from './aperture-copy';
import type { DayMotionHolds, DayMotionPart } from './day-motion-holds';
import { gapGround, newGapLayer } from './gap-motion';
import { blendHeading } from './heading-blend';
import {
  type ControlMotion,
  type HeldControl,
  type LeftControl,
  controlParts,
  holdControls,
} from './month-day-controls';
import {
  type DayEffectPart,
  clipsOverflow,
  dayMotionEasing,
  playDayParts,
} from './month-day-effects';
import {
  type Crossfade,
  type End,
  endsOf,
  liveDayParts,
  snapshotLive,
  toward,
  translatedY,
  travelOf,
} from './month-day-reversal';
import { type DayShotSource, captureDayShot, monthAnchors, prepareDayShot } from './month-day-shot';
import { type PaintBox, intersectPaint } from './month-paint';
import {
  type Endpoint,
  type LandReason,
  type MotionEffect,
  type MotionOwner,
  type MotionTicket,
} from './motion-ticket';
import { TileFlight, selectedElsewhere } from './tile-flight';
import { TIMING } from '../config/constants';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { staysStill } from '../utils/switch-motion';
import * as Zone from '../utils/zone';

type Route = Endpoint & { readonly route: 'month' | 'day' };

export interface DayMotionSurface {
  readonly route: Route;
  readonly content: HTMLElement;
  readonly ready: boolean;
  /**
   * What the draw shows, told apart without working out its route, where that costs more: the same
   * drawing is the same route. Without it, the routes are compared.
   */
  readonly drawing?: string;
  /**
   * The day whose words the toolbar's heading wrote in this draw, where a day is open. It is the
   * day asked for, which the heading writes at once while the day drawn can still be the last one,
   * its events loading. Without it, the route's day.
   */
  readonly heading?: string;
}

export interface DayMotionPicture {
  readonly card: HTMLElement;
  readonly outer: PaintBox;
  readonly origin: PaintBox;
  readonly layer: HTMLElement;
  readonly root: ShadowRoot;
  readonly budget: ApertureCopy;
}

/**
 * An endpoint as drawn, and the time of the frame it was drawn in: it is painted once the browser
 * has had a later frame, which needs nothing scheduled, so a card that never opens a day pays for
 * nothing.
 */
interface Draw {
  readonly surface: DayMotionSurface;
  readonly frame: number;
}

/** Whether the browser has had a frame since one drawn in at `frame`: a draw then is painted. */
const painted = (draw: Draw | undefined): draw is Draw => {
  const now = document.timeline?.currentTime;
  return draw !== undefined && typeof now === 'number' && now > draw.frame;
};

interface Request {
  readonly source: Pick<Route, 'route' | 'key'>;
  readonly destination: Route;
  readonly day: string;
  readonly visit: number;
  readonly available: boolean;
}

/**
 * What a shot keeps of its picture to reverse it by (§7.3): each copy it paints with its two ends,
 * the live pieces its cohort moves, and where each end draws the day's week.
 */
interface Recorded {
  /** Whether the cohort goes to Day. */
  readonly toDay: boolean;
  readonly pieces: ReadonlyMap<HTMLElement, End>;
  readonly live: ReadonlyArray<HTMLElement>;
  /** A live piece's own ends, where it has its own rule rather than Back's fade: the title. */
  readonly liveEnds: ReadonlyMap<HTMLElement, End>;
  /** The day's week in Month and over the Day, where each end drew one (a low card draws none over it). */
  readonly monthWeek?: PaintBox;
  readonly dayWeek?: PaintBox;
  /** How far the hours go down on Back. */
  readonly slide: number;
  /** Each end's layout, where it was drawn. */
  readonly layouts: { readonly month?: string; readonly day?: string };
  /**
   * The Day's pieces that were still to fade in when a reversal took the shot back, painting
   * nothing to copy: a reversal that turns to Day again fades them in all the same, the title by its
   * own ends.
   */
  readonly unpainted?: ReadonlyMap<Unpainted, End | undefined>;
}

/** A Day piece a reversal can find unpainted, still held under it. */
type Unpainted = Crossfade | Arrival;

/**
 * The Day's pieces that fade in by themselves, with no copy to take over from, where a turn found
 * them unpainted: the title, and the week strip over a Day whose Month drew no week to carry.
 */
type Arrival = 'title' | 'weekRow';
const ARRIVALS: Record<Arrival, { selector: string; holds: ReadonlyArray<DayMotionPart> }> = {
  title: { selector: '.toolbar-month-text', holds: ['title'] },
  weekRow: { selector: '.week-row', holds: ['weekRow', 'numerals'] },
};
const arrival = (kind: Unpainted): kind is Arrival => kind in ARRIVALS;

interface Shot {
  readonly ticket: MotionTicket;
  /** The flight's run: the tile flies for this shot alone. */
  readonly run: number;
  readonly deadline: number;
  readonly day: string;
  /** The card's time zone at admission: the source was captured in it, and both ends must agree. */
  readonly zone: string;
  captured?: {
    picture: DayMotionPicture;
    ink: DayShotSource;
    title?: Title;
    controls: HeldControl[];
  };
  layout?: string;
  candidate?: DayMotionSurface;
  watchdog?: ReturnType<typeof setTimeout>;
  input?: AbortController;
  /** Whether the destination has drawn: a source drawn after it is a route that went back. */
  reached?: boolean;
  /** What reverses it, from its install on. */
  recorded?: Recorded;
  /** Whether it is a reversal, which plays from the frozen picture of the shot before it. */
  reversed?: boolean;
  /** The header's controls as the motion left them, and the copies it put on the card (§5.2). */
  controls?: Controls;
}

interface Controls {
  readonly held: ReadonlyArray<HeldControl>;
  readonly copies: ReadonlyArray<LeftControl>;
}

/** What the transfer hands the reversal it admits, in the same task. */
interface Reversal {
  readonly from: Shot;
  readonly recorded: Recorded;
  /** Whether everything the switch takes away was copied, or the reversal must land. */
  readonly whole: boolean;
  readonly controls: Controls;
}

const same = (a: Route, b: Route): boolean =>
  a.route === b.route && a.key === b.key && a.layout === b.layout;
const routeIs = (a: Endpoint, b: Pick<Route, 'route' | 'key'>): boolean =>
  a.route === b.route && a.key === b.key;
const within = (a: PaintBox, b: PaintBox): boolean =>
  Math.abs(a.top - b.top) <= 1 &&
  Math.abs(a.left - b.left) <= 1 &&
  Math.abs(a.right - b.right) <= 1 &&
  Math.abs(a.bottom - b.bottom) <= 1;

const MONTH = ['month', 'side', 'band'] as const;
const DAY = ['grid', 'allday', 'facts', 'weekRow', 'numerals'] as const;

/** Where a reversal's copy-to-live crossfade ends: the shot's short mismatch knots (§7.3). */
const CROSSFADE = 0.35;

/** The parts a crossfade's live replacement stands for, released as it starts. */
const REPLACES = {
  grid: ['grid', 'allday'],
  facts: ['facts'],
  band: ['band'],
} as const satisfies Record<Crossfade, ReadonlyArray<DayMotionPart>>;

interface MonthDayMotionHost {
  root(): ShadowRoot | undefined;
  requestUpdate(): void;
  clearArrivals(): void;
  daysIn(box: HTMLElement, top: number, bottom: number): Iterable<HTMLElement>;
  /** Hides a day's tile wherever it is drawn, now and in every draw (`DayTile.drawing`). */
  holdTile(key: string): void;
  /** Shows it again, where the hold is still that day's. */
  releaseTile(key: string): void;
  /** Keeps a press on what moves to a swipe, as long as the ticket owns the picture. */
  lockPresses(ticket: MotionTicket): void;
  /** Lets presses through again; a press already kept still owes its click. */
  releasePresses(ticket: MotionTicket): void;
}

/** The title's visible words, which both ends draw in one place (§8.3). */
const TITLE = '.toolbar-month-text';

/**
 * The title as painted, copied: where the other end draws other words, such as a spillover date's
 * month (§8.4), the two blend where they stand. Which is read from the words both ends show, never
 * from the routes, since a Month's title names the month its weeks are scrolled to.
 */
interface Title {
  readonly copy: HTMLElement;
}

/** A day turn's title (§8.4): the words before it, copied, until a draw writes others. */
interface TitleTurn {
  /** The Day the turn leads to: only its draw may write the other words. */
  readonly day: string;
  /** The Day's layout once its blend began, which another layout invalidates. */
  layout?: string;
  readonly card: HTMLElement;
  readonly outer: PaintBox;
  readonly layer: HTMLElement;
  readonly copy: HTMLElement;
  readonly deadline: number;
  effects?: MotionEffect[];
}

/** Copies the title as painted, inside the card. */
function copyTitle(
  card: HTMLElement,
  outer: PaintBox,
  origin: PaintBox,
  budget: ApertureCopy,
): HTMLElement | undefined {
  const live = card.querySelector<HTMLElement>(TITLE);
  if (!live) return;
  const box = live.getBoundingClientRect();
  const clip = intersectPaint(outer, box);
  return (
    (clip && capturePaint(card, origin, [{ element: live, box, clip }], budget)?.ink) || undefined
  );
}

/** Plays a title's blend on the cohort's curve, the copy going and the live words coming. */
function playTitle(
  parts: ReturnType<typeof blendHeading> & object,
  live: HTMLElement,
  start: number,
): MotionEffect[] {
  return playDayParts(
    parts.map((part) => ({ ...part, live: part.element === live })),
    start,
    document.timeline,
  );
}

/** The week over a day, where the selected day's tile stands in Day. */
const WEEK_ROW = '.week-row';

/**
 * What the owner waits for beside the cohort without stopping it: the flight. The owner stops its
 * effects before it lands or releases a ticket, and the flight is read where it is painted then
 * (`TileFlight.abort`, `capture`), so only the flight's own hooks end it.
 */
const waitFor = (finished: Promise<unknown>): MotionEffect => ({
  animation: { finished, cancel: () => undefined } as unknown as Animation,
});

/**
 * Plays the header controls' parts with the cohort. They fail open: controls that can't move are
 * drawn where the new end puts them, and the rest of the motion plays.
 */
function playControls({ parts, attach, retire }: ControlMotion, start: number): MotionEffect[] {
  let effects: MotionEffect[] = [];
  try {
    if (parts.length) effects = playDayParts(parts, start, document.timeline);
  } catch {
    // The new copies were never put on the card, and the ones an earlier motion left go with it,
    // so none stands frozen over the controls the card draws.
    retire();
    return [];
  }
  // Copies go on the card once their effects hold them, and never where those failed.
  attach();
  return effects;
}

/** Records which endpoint has actually painted, and owns its still picture across the next draw. */
export class MonthDayMotion {
  private _draw?: Draw;
  private _shot?: Shot;
  private _frame?: number;

  constructor(
    private readonly _host: MonthDayMotionHost,
    private readonly _owner: MotionOwner,
    private readonly _holds: DayMotionHolds,
  ) {
    this._flight = new TileFlight({
      holdTile: (key) => _host.holdTile(key),
      releaseTile: (key) => _host.releaseTile(key),
      // A holder that shrank away by itself is no longer the owner's to drop.
      idle: () => {
        this._heldOn = null;
        this._owner.dropDetached(this._dropHolder);
      },
    });
  }

  /** The selected day's tile, which flies by itself over the copies (backlog item 1077). */
  private readonly _flight: TileFlight;
  /** Which shot the flight is for, as a plain token: each admitted is another. */
  private _run = 0;
  /** A day turn's title, between the turn and the draw that writes it. */
  private _turn?: TitleTurn;
  /** A reversal between the transfer and the shot it becomes, in one task. */
  private _reversal?: Reversal;
  /**
   * The card a holder shrinks on, and its size then: it stands where the tile was painted, which
   * another size of card moves, so a resize ends it.
   */
  private _heldOn: {
    readonly card: HTMLElement;
    readonly width: number;
    readonly height: number;
  } | null = null;

  /** The holder's drop, as the owner keeps it: one function, so it can tell it from another's. */
  private readonly _dropHolder = (): void => {
    this._heldOn = null;
    this._flight.dropDetached();
  };

  /** Admits the new route before the old route or its owed step is changed. */
  request(request: Request): void {
    const { source, destination, day, visit, available } = request;
    const draw = this._draw;
    const settled = painted(draw) && routeIs(draw.surface.route, source);
    const from = settled ? draw.surface.route : { ...source, layout: '' };
    this._host.clearArrivals();
    this._clearPaint();
    this._endTurn();
    const deadline = performance.now() + TIMING.MOTION_ENDPOINT;
    const { ticket, decision } = this._owner.admit(
      'month-day',
      visit,
      from,
      destination,
      (old) => {
        const shot = this._shot;
        const back =
          shot !== undefined &&
          shot.ticket === old &&
          old.visit === visit &&
          shot.day === day &&
          routeIs(old.source, destination) &&
          routeIs(old.destination, source);
        if (back && old.state === 'preparing') return 'abort';
        // Back while the shot plays, or forward while Back plays, goes on from where it is painted.
        if (
          back &&
          (old.state === 'playing' || old.state === 'frozen') &&
          shot.captured &&
          shot.recorded &&
          available &&
          !document.hidden
        )
          return 'reverse';
        return available && settled && !old && !document.hidden ? 'fresh' : 'land';
      },
      {
        transfer: (old, next) => this._transfer(old, next),
        requestLanding: () => this._host.requestUpdate(),
        land: (landing, reason) => {
          if (this._shot?.ticket !== landing) return;
          const card = this._shot.captured?.picture.card;
          // On a deadline or a motion found invalid, the tile shrinks where it is painted.
          if ((reason === 'deadline' || reason === 'invalid') && card && this._abortTile(card))
            return this._dropHolder;
          this._flight.drop();
          return undefined;
        },
        complete: (done) => {
          if (this._shot?.ticket === done) this._flight.complete(this._shot.run);
        },
        release: (retired) => {
          if (this._shot?.ticket === retired) {
            // First, while it is still painted: where a flight cut short stands, for the next.
            this._flight.capture();
            this._flight.drop();
            this._clearPaint();
            clearTimeout(this._shot.watchdog);
            this._shot.input?.abort();
            this._shot.captured?.picture.layer.remove();
            this._shot = undefined;
          }
          this._holds.release(retired);
          this._holds.unlock(retired);
          this._host.releasePresses(retired);
        },
      },
    );
    if (decision === 'abort') return;
    if (decision === 'reverse') {
      this._reverse(ticket, deadline, day);
      return;
    }
    const shot: Shot = { ticket, run: ++this._run, deadline, day, zone: Zone.key() };
    this._shot = shot;
    if (decision !== 'fresh' || !draw) return;
    const captured = this._capture(draw.surface, day, deadline, shot.run);
    if (!captured) {
      this._owner.land(ticket, 'invalid');
      return;
    }
    shot.captured = captured;
    shot.controls = { held: captured.controls, copies: [] };
    this._holds.hold(ticket, captured.title ? [...MONTH, ...DAY, 'title'] : [...MONTH, ...DAY]);
    this._holds.lock(ticket, ['grid', 'allday', 'facts']);
    this._host.lockPresses(ticket);
    this._guard(shot, captured.picture.card);
  }

  /** Lands the shot on a wheel over the content, and ends it should it never complete. */
  private _guard(shot: Shot, card: HTMLElement): void {
    const { ticket } = shot;
    shot.input = new AbortController();
    card.addEventListener(
      'wheel',
      (event) => {
        if (event.target instanceof Element && event.target.closest('.content-container')) {
          this._owner.land(ticket, 'user');
        }
      },
      { capture: true, passive: true, signal: shot.input.signal },
    );
    shot.watchdog = setTimeout(
      () => {
        if (ticket.state !== 'landing') this._owner.cancel(ticket, 'superseded');
      },
      TIMING.MOTION_ENDPOINT + TIMING.MONTH_DAY_TRAVEL + TIMING.MONTH_DAY_STAGGER + 250,
    );
  }

  /**
   * Hands the picture to the reversal, in the transfer task while every effect still runs (§7.3
   * steps 2 and 3): copies the live pieces the switch takes away where and as they are painted, holds
   * what they stood for under the reversal, and holds the flight where it is painted. The owner then
   * freezes the rest where it stands.
   */
  private _transfer(old: MotionTicket, next: MotionTicket): void {
    const shot = this._shot;
    if (shot?.ticket !== old || !shot.captured || !shot.recorded) return;
    const { picture } = shot.captured;
    const recorded = shot.recorded;
    // What the old ticket held is the reversal's first, so nothing below can strand it on a
    // ticket already retired.
    this._holds.transfer(old, next);
    this._holds.lock(next, ['grid', 'allday', 'facts']);
    this._host.lockPresses(next);
    clearTimeout(shot.watchdog);
    shot.input?.abort();
    const pieces = new Map(recorded.pieces);
    const unpainted = new Map(recorded.unpainted);
    const turned: Recorded = {
      ...recorded,
      toDay: !recorded.toDay,
      pieces,
      live: [],
      liveEnds: new Map(),
      unpainted,
    };
    // Going to Day, a piece that has not begun to fade in has no copy, yet stays held: it is the
    // Day's to fade in again should the shot turn back.
    const skipped = (element: HTMLElement): void => {
      if (!recorded.toDay) return;
      if (element.matches(TITLE)) unpainted.set('title', recorded.liveEnds.get(element));
      else if (element.matches('.day-facts')) unpainted.set('facts', undefined);
      else if (element.matches('.week-band')) unpainted.set('band', undefined);
      else if (element.matches(ARRIVALS.weekRow.selector))
        unpainted.set('weekRow', recorded.liveEnds.get(element));
    };
    let whole = true;
    let held: HeldControl[] = [];
    try {
      const live = recorded.live.filter((element) => element.isConnected);
      const budget = new ApertureCopy(performance.now() + TIMING.MOTION_ENDPOINT);
      if (live.length) {
        const snapshots = snapshotLive(
          picture,
          live,
          recorded.toDay,
          recorded.slide,
          budget,
          (element) => recorded.liveEnds.get(element),
          skipped,
        );
        if (snapshots) for (const { ink, end } of snapshots) pieces.set(ink, end);
        else whole = false;
      }
      held = holdControls(picture.card, picture.outer, picture.origin, budget);
      const title = live.some((element) => element.matches(TITLE)) || unpainted.has('title');
      this._holds.hold(next, title ? [...MONTH, ...DAY, 'title'] : [...MONTH, ...DAY]);
      this._flight.freeze(shot.run);
    } catch (error) {
      // The reversal lands from what is painted; its release takes the copies away with the layer.
      Logger.warn('Could not turn the Month and Day transition around', error);
      whole = false;
    }
    this._reversal = {
      from: shot,
      recorded: turned,
      whole,
      controls: { held, copies: shot.controls?.copies ?? [] },
    };
  }

  /** Becomes the reversal the transfer handed over, waiting for the other end's draw. */
  private _reverse(ticket: MotionTicket, deadline: number, day: string): void {
    const reversal = this._reversal;
    this._reversal = undefined;
    const from = reversal?.from;
    const recorded = reversal?.recorded;
    const shot: Shot = {
      ticket,
      run: from?.run ?? ++this._run,
      deadline,
      day,
      zone: from?.zone ?? Zone.key(),
      captured: from?.captured,
      layout: recorded?.toDay ? recorded.layouts.day : recorded?.layouts.month,
      recorded,
      reversed: true,
      controls: reversal?.controls,
    };
    this._shot = shot;
    if (!reversal?.whole || !shot.captured) {
      this._owner.land(ticket, 'invalid');
      return;
    }
    this._guard(shot, shot.captured.picture.card);
  }

  /** Runs after measurements, reading placement, and focus for the current Lit commit. */
  drawn(surface: DayMotionSurface | undefined, redrawPending = false): void {
    this._checkHolder();
    this._drawTurn(redrawPending ? undefined : surface, redrawPending);
    const shot = this._shot;
    if (!shot) {
      this._record(redrawPending ? undefined : surface);
      return;
    }
    const { ticket, captured, deadline } = shot;
    // A redraw of the old route before the new one commits is neither a destination nor its
    // native landing. Once the destination has drawn, the old route is another one committed.
    if (surface && !shot.reached && routeIs(ticket.source, surface.route)) return;
    if (!surface || !routeIs(ticket.destination, surface.route)) {
      // Another route has committed. Its ink is not owned by this ticket.
      this._owner.cancel(ticket, 'superseded');
      this._record(redrawPending ? undefined : surface);
      return;
    }
    shot.reached = true;
    if (ticket.state === 'landing') {
      this._owner.landingDrawn(ticket);
      this._record(redrawPending ? undefined : surface);
      return;
    }
    if (!captured) return;
    const { picture } = captured;
    const valid = (target: DayMotionSurface) =>
      Zone.key() === shot.zone &&
      picture.card.isConnected &&
      target.content.isConnected &&
      within(picture.outer, picture.card.getBoundingClientRect());
    if (!valid(surface) || (shot.layout !== undefined && shot.layout !== surface.route.layout)) {
      this._owner.land(ticket, 'layout');
      this._owner.landingDrawn(ticket);
      this._record(redrawPending ? undefined : surface);
      return;
    }
    if (ticket.state === 'frozen' && shot.reversed) {
      if (redrawPending) return;
      this._playReversal(shot, surface, valid);
      return;
    }
    if (ticket.state !== 'preparing') return;
    if (!surface.ready || performance.now() >= deadline) {
      this._owner.land(ticket, surface.ready ? 'deadline' : 'invalid');
      this._owner.landingDrawn(ticket);
      this._record(redrawPending ? undefined : surface);
      return;
    }
    // Fit passes can schedule another draw. Incidental redraws update the candidate without
    // postponing the presentation boundary or paying for a second capture.
    shot.candidate = redrawPending ? undefined : surface;
    if (redrawPending || this._frame !== undefined) return;
    shot.layout = surface.route.layout;
    this._install(shot, surface, valid);
  }

  /**
   * Installs the cohort before the Day's draw paints, at its first frame (`fill: both` before a
   * start time far ahead), so the holds can go in the same task; its clock starts at the next frame.
   */
  private _install(
    shot: Shot,
    surface: DayMotionSurface,
    valid: (target: DayMotionSurface) => boolean,
  ): void {
    const { ticket, deadline } = shot;
    const { picture, ink, title } = shot.captured!;
    if (document.hidden) {
      this._owner.land(ticket, 'hidden');
      return;
    }
    const prepared = prepareDayShot(ink, picture, surface, shot.day, this._host.daysIn, ticket.id);
    if (!prepared || performance.now() >= deadline || !valid(surface)) {
      this._owner.land(ticket, 'invalid');
      this._owner.landingDrawn(ticket);
      this._record(surface);
      return;
    }
    shot.recorded = this._recordEnds(shot, surface, prepared);
    const target = surface;
    const later = Number.MAX_SAFE_INTEGER / 2;
    const { flown, started } = this._flightTo(shot, picture.card, target);
    const controls = this._controls(shot, picture);
    this._owner.ready(ticket);
    let installed: MotionEffect[] = [];
    this._owner.play(ticket, () => {
      const effects = prepared.play(later, document.timeline);
      if (!effects) {
        this._owner.land(ticket, 'invalid');
        return [];
      }
      effects.push(...this._blendTitle(ticket, title, picture.card, later, shot));
      effects.push(...playControls(controls, later));
      installed = [...effects];
      effects.push(waitFor(flown));
      prepared.attach();
      for (const part of prepared.unveil) this._holds.release(ticket, part);
      return effects;
    });
    this._startAt(
      ticket,
      () => valid(target),
      () => installed,
      started,
    );
  }

  /**
   * The flight's landing, which it sets out on with the cohort: on the week over the Day, or in the
   * Month's content, and what the cohort waits for of it.
   */
  private _flightTo(
    shot: Shot,
    card: HTMLElement,
    target: DayMotionSurface,
  ): { flown: Promise<unknown>; started: (start: number) => void } {
    let started: (start: number) => void = () => undefined;
    const flown = new Promise<unknown>((resolve) => {
      started = (start) => {
        const to =
          target.route.route === 'day'
            ? (card.querySelector<HTMLElement>(WEEK_ROW) ?? null)
            : target.content;
        this._flight.land(shot.run, to, TIMING.MONTH_DAY_TRAVEL, dayMotionEasing(), start);
        resolve(this._flight.finished);
      };
    });
    return { flown, started };
  }

  /** Starts the installed cohort's clock at the next frame, and the flight with it. */
  private _startAt(
    ticket: MotionTicket,
    valid: () => boolean,
    installed: () => ReadonlyArray<MotionEffect>,
    started: (start: number) => void,
  ): void {
    this._frame = requestAnimationFrame((painted) => {
      this._frame = undefined;
      if (this._owner.current !== ticket || ticket.state !== 'playing') return;
      const now = document.timeline.currentTime;
      if (typeof now !== 'number' || !valid()) return this._owner.land(ticket, 'invalid');
      // Both count from the page's time origin. WebKit can hand a frame's callbacks a timeline
      // time frames old, which would start the cohort part way in; the frame's own time never is.
      const start = Math.max(now, painted);
      for (const { animation } of installed()) (animation as Animation).startTime = start;
      started(start);
    });
  }

  /** Keeps what reverses the shot about to play: its copies' ends, its live pieces, its weeks. */
  private _recordEnds(
    shot: Shot,
    surface: DayMotionSurface,
    prepared: NonNullable<ReturnType<typeof prepareDayShot>>,
  ): Recorded | undefined {
    const { monthWeek, dayWeek } = prepared;
    const toDay = shot.ticket.destination.route === 'day';
    const pieces = new Map<HTMLElement, End>();
    const live: HTMLElement[] = [];
    for (const { element, frames, live: moves } of prepared.parts) {
      if (moves) {
        live.push(element);
        continue;
      }
      const end = endsOf(frames, toDay, prepared.crossfades.get(element));
      if (end) pieces.set(element, end);
    }
    const here = surface.route.layout;
    const there = shot.ticket.source.layout || undefined;
    return {
      toDay,
      pieces,
      live,
      liveEnds: new Map(),
      monthWeek,
      dayWeek,
      slide: prepared.slide,
      layouts: toDay ? { month: there, day: here } : { month: here, day: there },
    };
  }

  /**
   * Plays a reversal once the end it goes back to has drawn where it was left (§7.3 steps 6 and 7):
   * every piece from its frozen pose to that end on the full spring, and going to Day, each Day copy
   * crossfading into its live part from the opacity it was frozen at. Anything else lands.
   */
  private _playReversal(
    shot: Shot,
    surface: DayMotionSurface,
    valid: (target: DayMotionSurface) => boolean,
  ): void {
    const { ticket, deadline } = shot;
    const recorded = shot.recorded!;
    const { card } = shot.captured!.picture;
    const { toDay } = recorded;
    const land = (reason: LandReason): void => {
      this._owner.land(ticket, reason);
      this._owner.landingDrawn(ticket);
      this._record(surface);
    };
    if (document.hidden) return land('hidden');
    if (!surface.ready || performance.now() >= deadline)
      return land(surface.ready ? 'deadline' : 'invalid');
    // The end stands where it was left: its week where it drew one, and none where it drew none.
    const week = card.querySelector<HTMLElement>(WEEK_ROW);
    const weeks = toDay
      ? []
      : monthAnchors(
          shot.captured!.picture,
          surface.content,
          shot.day,
          this._host.daysIn,
          ticket.id,
        );
    const { monthWeek, dayWeek } = recorded;
    const stands = toDay
      ? dayWeek
        ? !!week && within(week.getBoundingClientRect(), dayWeek)
        : !week
      : monthWeek
        ? weeks.some((box) => within(box, monthWeek))
        : !weeks.length;
    if (!stands) return land('invalid');
    const kinds = new Set<Crossfade>();
    let hours: HTMLElement | undefined;
    for (const [element, end] of recorded.pieces) {
      if (!toDay || !end.crossfade || !element.isConnected) continue;
      kinds.add(end.crossfade);
      if (end.crossfade === 'grid' && end.day.transform !== undefined) hours = element;
    }
    // What had not begun to fade in when the shot turned back fades in now, from no copy.
    const unpainted = toDay
      ? (recorded.unpainted ?? new Map<Unpainted, End | undefined>())
      : undefined;
    const arrivals: Array<{ element: HTMLElement; end: End; kind: Arrival }> = [];
    for (const [kind, recordedEnd] of unpainted ?? []) {
      if (!arrival(kind)) {
        kinds.add(kind);
        continue;
      }
      const element = card.querySelector<HTMLElement>(ARRIVALS[kind].selector);
      const end = recordedEnd ?? { month: { opacity: 0 }, day: { opacity: 1 }, k: CROSSFADE };
      if (element) arrivals.push({ element, end, kind });
    }
    // The live hours rise from where their copy stands, to where the Day draws them.
    const from = hours
      ? translatedY(hours) - travelOf(recorded.pieces.get(hours)!.day.transform)
      : 0;
    const replacements = kinds.size
      ? liveDayParts(card, surface.content, kinds, from, clipsOverflow())
      : [];
    if (!replacements) return land('invalid');
    shot.layout = surface.route.layout;
    const later = Number.MAX_SAFE_INTEGER / 2;
    const { flown, started } = this._flightTo(shot, card, surface);
    const controls = this._controls(shot, shot.captured!.picture);
    this._owner.ready(ticket);
    let installed: MotionEffect[] = [];
    this._owner.play(ticket, () => {
      const parts: DayEffectPart[] = [];
      for (const [element, end] of recorded.pieces) {
        if (!element.isConnected) continue;
        const fade = toDay && end.crossfade ? { opacity: 0, k: CROSSFADE } : undefined;
        const frames = toward(element, end, toDay, fade);
        if (Object.keys(frames[0]).length) parts.push({ element, frames });
      }
      parts.push(...replacements);
      for (const { element, end } of arrivals)
        parts.push({
          element,
          frames: [
            { opacity: 0 },
            ...(end.k > 0 && end.k < 1 ? [{ opacity: 1, offset: end.k }] : []),
            { opacity: 1 },
          ],
          live: true,
        });
      let effects: MotionEffect[];
      try {
        effects = playDayParts(parts, later, document.timeline);
      } catch (error) {
        Logger.warn('Could not reverse the Month and Day transition', error);
        this._owner.land(ticket, 'invalid');
        return [];
      }
      effects.push(...playControls(controls, later));
      installed = [...effects];
      effects.push(waitFor(flown));
      // Each replacement paints from its first frame, at no opacity, under the copy it takes over
      // from, so its hold goes in this task (§7.3 step 2).
      for (const kind of kinds)
        for (const part of REPLACES[kind]) this._holds.release(ticket, part);
      const live = replacements.map(({ element }) => element);
      const liveEnds = new Map(recorded.liveEnds);
      for (const { element, end, kind } of arrivals) {
        for (const part of ARRIVALS[kind].holds) this._holds.release(ticket, part);
        live.push(element);
        liveEnds.set(element, end);
      }
      shot.recorded = {
        ...recorded,
        live,
        liveEnds,
        unpainted: toDay ? new Map() : recorded.unpainted,
      };
      return effects;
    });
    this._startAt(
      ticket,
      () => valid(surface),
      () => installed,
      started,
    );
  }

  /**
   * The header's controls against those the end just drawn has (§5.2), each copy of one gone put on
   * the card: read before the cohort is written, kept on the shot for a reversal to fade out.
   */
  private _controls(shot: Shot, picture: DayMotionPicture): ControlMotion {
    const { held = [], copies = [] } = shot.controls ?? {};
    const motion = controlParts(held, picture.card, picture.root, copies);
    // Until they play, the copies are the ones already on the card.
    shot.controls = { held: [], copies };
    return {
      ...motion,
      attach: () => {
        motion.attach();
        shot.controls = { held: [], copies: motion.copies };
      },
      retire: () => {
        motion.retire();
        shot.controls = { held: [], copies: [] };
      },
    };
  }

  /** Makes the new day turn from the native Day instead of from a frozen pose. */
  settleForTurn(): void {
    const shot = this._shot;
    if (!shot) return;
    this._owner.land(shot.ticket, 'user');
    this._owner.landingDrawn(shot.ticket);
  }

  /** A disconnected card is not a presented source when it returns. */
  forget(): void {
    this._endTurn();
    this._clearPaint();
    if (this._shot) this._owner.cancel(this._shot.ticket, 'superseded');
  }

  private _capture(
    surface: DayMotionSurface,
    day: string,
    deadline: number,
    run: number,
  ): Shot['captured'] {
    const { content } = surface;
    const source = this._host.root();
    const card = content.closest<HTMLElement>('ha-card');
    if (
      !source?.adoptedStyleSheets?.length ||
      !card ||
      staysStill(content) ||
      typeof Animation !== 'function' ||
      typeof KeyframeEffect !== 'function' ||
      document.timeline?.currentTime == null ||
      !gapGround(card)
    )
      return;
    const outer = card.getBoundingClientRect();
    const origin = {
      left: outer.left + card.clientLeft,
      top: outer.top + card.clientTop,
      right: outer.right,
      bottom: outer.bottom,
    };
    if (!intersectPaint(outer, content.getBoundingClientRect())) return;
    const budget = new ApertureCopy(deadline);
    const picture = { card, outer, origin, budget, ...newGapLayer(source) };
    // Before anything is copied, so the copies are made with the day's tiles held. Day's week is
    // drawn above its content, so the one box that clips the flight holds both.
    const row = surface.route.route === 'day' ? card.querySelector<HTMLElement>(WEEK_ROW) : null;
    const from = row ?? content;
    this._flight.fly(run, day, from, card, row ? [row, content] : [content], picture.root);
    const ink = captureDayShot(picture, surface, day, this._host.daysIn);
    if (!ink || !budget.allowed) {
      this._flight.drop();
      return;
    }
    const title = this._captureTitle(picture);
    const controls = holdControls(card, outer, origin, budget);
    card.append(picture.layer);
    picture.root.adoptedStyleSheets = [...source.adoptedStyleSheets];
    return { picture, ink, title, controls };
  }

  /**
   * Copies the title as painted. The ticket then holds the live one hidden under the copy, in every
   * draw: the next one may write the other end's words, which only blend once both are there.
   */
  private _captureTitle(picture: DayMotionPicture): Title | undefined {
    const copy = copyTitle(picture.card, picture.outer, picture.origin, picture.budget);
    if (!copy) return;
    picture.root.append(copy);
    return { copy };
  }

  /**
   * Blends the title where it stands, on the cohort's clock, where the words differ after all, and
   * shows the live one again. It fails closed: a blend that can't start leaves the live title as
   * drawn and the rest of the cohort playing.
   */
  private _blendTitle(
    ticket: MotionTicket,
    title: Title | undefined,
    card: HTMLElement,
    start: number,
    shot?: Shot,
  ): MotionEffect[] {
    if (!title) return [];
    this._holds.release(ticket, 'title');
    try {
      const live = card.querySelector<HTMLElement>(TITLE);
      const parts = live && blendHeading(title.copy, live);
      if (parts) {
        const effects = playTitle(parts, live, start);
        const recorded = shot?.recorded;
        if (recorded) {
          // The blend reverses as it played, from both opacities (§7.3).
          const pieces = new Map(recorded.pieces);
          const liveEnds = new Map(recorded.liveEnds);
          for (const { element, frames } of parts) {
            const end = endsOf(frames, recorded.toDay);
            if (!end) continue;
            if (element === live) liveEnds.set(element, end);
            else pieces.set(element, end);
          }
          shot!.recorded = { ...recorded, pieces, liveEnds, live: [...recorded.live, live] };
        }
        return effects;
      }
    } catch {
      // The live title is shown already, and stays as drawn.
    }
    title.copy.remove();
    return [];
  }

  /**
   * Copies the title before a day turn draws, for the draw that writes another month in it to blend
   * the two where they stand (§8.4). Nothing is hidden: the old words stay live until that draw.
   */
  turnTitle(day: string): void {
    this._endTurn();
    const card = this._host.root()?.querySelector<HTMLElement>('ha-card');
    const source = this._host.root();
    if (
      !card ||
      !source?.adoptedStyleSheets?.length ||
      prefersReducedMotion() ||
      typeof Animation !== 'function' ||
      typeof KeyframeEffect !== 'function'
    )
      return;
    const deadline = performance.now() + TIMING.MOTION_ENDPOINT;
    const outer = card.getBoundingClientRect();
    const origin = {
      left: outer.left + card.clientLeft,
      top: outer.top + card.clientTop,
      right: outer.right,
      bottom: outer.bottom,
    };
    const copy = copyTitle(card, outer, origin, new ApertureCopy(deadline));
    if (!copy) return;
    const { layer, root } = newGapLayer(source);
    root.adoptedStyleSheets = [...source.adoptedStyleSheets];
    root.append(copy);
    this._turn = { day, card, outer, layer, copy, deadline };
  }

  /**
   * Starts a day turn's blend once the Day it leads to wrote other words, or lets the copy go. A
   * blend belongs to that Day at its layout and size: any other route, layout or size ends it.
   */
  private _drawTurn(surface: DayMotionSurface | undefined, pending = false): void {
    const turn = this._turn;
    if (!turn) return;
    const route = surface?.route;
    // The heading the turn leads to is written before the Day's events load, so a blend binds to
    // the draw that wrote it, not to the one that draws the day's body.
    const atDay = route?.route === 'day' && (surface!.heading ?? route.key) === turn.day;
    const stands = turn.card.isConnected && within(turn.outer, turn.card.getBoundingClientRect());
    if (turn.effects) {
      // A fit pass still to come is the same Day; anything else drawn is not.
      if (!stands || (!pending && (!atDay || route.layout !== turn.layout))) this._endTurn();
      return;
    }
    if (!stands || performance.now() >= turn.deadline) {
      this._endTurn();
      return;
    }
    // The day turned from, its heading drawn again before the new one, leaves the copy waiting.
    if (pending || (route?.route === 'day' && !atDay)) return;
    const live = turn.card.querySelector<HTMLElement>(TITLE);
    if (!atDay || !live) {
      this._endTurn();
      return;
    }
    turn.layout = route.layout;
    const start = document.timeline?.currentTime;
    const parts = blendHeading(turn.copy, live);
    // The same month: nothing to blend, and nothing later may.
    if (!parts) return this._endTurn();
    if (typeof start !== 'number') return this._endTurn();
    turn.card.append(turn.layer);
    try {
      turn.effects = playTitle(parts, live, start);
    } catch {
      this._endTurn();
      return;
    }
    void Promise.all(turn.effects.map(({ animation }) => animation.finished)).then(
      () => this._turn === turn && this._endTurn(),
      () => undefined,
    );
  }

  /** Ends a day turn's title where it stands: the live words, as drawn. */
  private _endTurn(): void {
    const turn = this._turn;
    if (!turn) return;
    this._turn = undefined;
    for (const { animation } of turn.effects ?? []) {
      void animation.finished.catch(() => undefined);
      animation.cancel();
    }
    turn.layer.remove();
  }

  /** Freezes the flight into a holder on the card, from where it is painted. */
  private _abortTile(card: HTMLElement): boolean {
    if (!this._flight.abort(card)) return false;
    const { width, height } = card.getBoundingClientRect();
    this._heldOn = { card, width, height };
    return true;
  }

  /** Ends a holder where a draw selects another day, or the card it stands on is another size. */
  private _checkHolder(): void {
    const day = this._flight.heldDay;
    const on = this._heldOn;
    if (day === null) return;
    const box = on?.card.isConnected ? on.card.getBoundingClientRect() : null;
    if (
      !box ||
      selectedElsewhere(this._host.root(), day) ||
      Math.abs(box.width - on!.width) > 1 ||
      Math.abs(box.height - on!.height) > 1
    )
      this._owner.dropDetached(this._dropHolder);
  }

  private _record(surface: DayMotionSurface | undefined): void {
    if (
      surface &&
      this._draw?.surface.content === surface.content &&
      (surface.drawing === undefined
        ? same(this._draw.surface.route, surface.route)
        : this._draw.surface.drawing === surface.drawing) &&
      this._draw.surface.ready === surface.ready
    )
      return;
    this._clearPaint();
    const frame = document.timeline?.currentTime;
    if (surface?.ready && typeof frame === 'number') this._draw = { surface, frame };
  }

  private _clearPaint(): void {
    if (this._frame !== undefined) cancelAnimationFrame(this._frame);
    this._frame = this._draw = undefined;
  }
}
