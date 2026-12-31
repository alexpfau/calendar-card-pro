import { ApertureCopy, capturePaint } from './aperture-copy';
import type { DayMotionHolds } from './day-motion-holds';
import { gapGround, newGapLayer } from './gap-motion';
import { blendHeading } from './heading-blend';
import { dayMotionEasing, playDayParts } from './month-day-effects';
import { type DayShotSource, captureDayShot, prepareDayShot } from './month-day-shot';
import { type PaintBox, intersectPaint } from './month-paint';
import {
  type Endpoint,
  type MotionEffect,
  type MotionOwner,
  type MotionTicket,
} from './motion-ticket';
import { TileFlight, selectedElsewhere } from './tile-flight';
import { TIMING } from '../config/constants';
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

interface Shot {
  readonly ticket: MotionTicket;
  /** The flight's run: the tile flies for this shot alone. */
  readonly run: number;
  readonly deadline: number;
  readonly day: string;
  /** The card's time zone at admission: the source was captured in it, and both ends must agree. */
  readonly zone: string;
  captured?: { picture: DayMotionPicture; ink: DayShotSource; title?: Title };
  layout?: string;
  candidate?: DayMotionSurface;
  watchdog?: ReturnType<typeof setTimeout>;
  input?: AbortController;
  /** Whether the destination has drawn: a source drawn after it is a route that went back. */
  reached?: boolean;
}

const same = (a: Route, b: Route): boolean =>
  a.route === b.route && a.key === b.key && a.layout === b.layout;
/**
 * Whether the browser has `overflow: clip`, which keeps the Day's rising hours out of the area's
 * scroll range. Safari before 16 has not; there a vertical touch lands the shot instead.
 */
const clipsOverflow = (): boolean =>
  typeof CSS === 'undefined' ||
  typeof CSS.supports !== 'function' ||
  CSS.supports('overflow', 'clip');

const routeIs = (a: Endpoint, b: Pick<Route, 'route' | 'key'>): boolean =>
  a.route === b.route && a.key === b.key;
const within = (a: PaintBox, b: PaintBox): boolean =>
  Math.abs(a.top - b.top) <= 1 &&
  Math.abs(a.left - b.left) <= 1 &&
  Math.abs(a.right - b.right) <= 1 &&
  Math.abs(a.bottom - b.bottom) <= 1;

const MONTH = ['month', 'side', 'band'] as const;
const DAY = ['grid', 'allday', 'facts', 'weekRow', 'numerals'] as const;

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
        if (
          this._shot?.ticket === old &&
          old?.state === 'preparing' &&
          old.visit === visit &&
          this._shot.day === day &&
          routeIs(old.source, destination) &&
          routeIs(old.destination, source)
        )
          return 'abort';
        return available && settled && !old && !document.hidden ? 'fresh' : 'land';
      },
      {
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
    const shot: Shot = { ticket, run: ++this._run, deadline, day, zone: Zone.key() };
    this._shot = shot;
    if (decision !== 'fresh' || !draw) return;
    const captured = this._capture(draw.surface, day, deadline, shot.run);
    if (!captured) {
      this._owner.land(ticket, 'invalid');
      return;
    }
    shot.captured = captured;
    this._holds.hold(ticket, captured.title ? [...MONTH, ...DAY, 'title'] : [...MONTH, ...DAY]);
    this._holds.lock(ticket, ['grid', 'allday', 'facts']);
    this._host.lockPresses(ticket);
    shot.input = new AbortController();
    const listens = { capture: true, passive: true, signal: shot.input.signal } as const;
    const inArea = (event: Event): boolean =>
      event.target instanceof Element && !!event.target.closest('.content-container');
    const card = captured.picture.card;
    card.addEventListener(
      'wheel',
      (event) => {
        if (inArea(event)) this._owner.land(ticket, 'user');
      },
      listens,
    );
    if (destination.route === 'day' && !clipsOverflow()) {
      // Without `overflow: clip` the rising hours widen the area's scroll range, so a finger that
      // would scroll it lands the shot first, at its first vertical move, before the scroll does.
      let start: { x: number; y: number } | undefined;
      card.addEventListener(
        'touchstart',
        (event) => {
          const touch = event.touches[0];
          start = touch && inArea(event) ? { x: touch.clientX, y: touch.clientY } : undefined;
        },
        listens,
      );
      card.addEventListener(
        'touchmove',
        (event) => {
          const touch = event.touches[0];
          if (!start || !touch) return;
          const dy = Math.abs(touch.clientY - start.y);
          if (dy > 0 && dy >= Math.abs(touch.clientX - start.x)) this._owner.land(ticket, 'user');
        },
        listens,
      );
    }
    shot.watchdog = setTimeout(
      () => {
        if (ticket.state !== 'landing') this._owner.cancel(ticket, 'superseded');
      },
      TIMING.MOTION_ENDPOINT + TIMING.MONTH_DAY_TRAVEL + TIMING.MONTH_DAY_STAGGER + 250,
    );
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
    const target = surface;
    const later = Number.MAX_SAFE_INTEGER / 2;
    let started: ((start: number) => void) | undefined;
    const flown = new Promise<unknown>((resolve) => {
      started = (start) => {
        const to =
          target.route.route === 'day'
            ? (picture.card.querySelector<HTMLElement>(WEEK_ROW) ?? null)
            : target.content;
        this._flight.land(shot.run, to, TIMING.MONTH_DAY_TRAVEL, dayMotionEasing(), start);
        resolve(this._flight.finished);
      };
    });
    this._owner.ready(ticket);
    let installed: MotionEffect[] = [];
    this._owner.play(ticket, () => {
      const effects = prepared.play(later, document.timeline);
      if (!effects) {
        this._owner.land(ticket, 'invalid');
        return [];
      }
      effects.push(...this._blendTitle(ticket, title, picture.card, later));
      installed = [...effects];
      effects.push(waitFor(flown));
      prepared.attach();
      for (const part of prepared.unveil) this._holds.release(ticket, part);
      return effects;
    });
    this._frame = requestAnimationFrame((painted) => {
      this._frame = undefined;
      if (this._owner.current !== ticket || ticket.state !== 'playing') return;
      const now = document.timeline.currentTime;
      if (typeof now !== 'number' || !valid(target)) return this._owner.land(ticket, 'invalid');
      // Both count from the page's time origin. WebKit can hand a frame's callbacks a timeline
      // time frames old, which would start the cohort part way in; the frame's own time never is.
      const start = Math.max(now, painted);
      for (const { animation } of installed) (animation as Animation).startTime = start;
      started?.(start);
    });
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
    card.append(picture.layer);
    picture.root.adoptedStyleSheets = [...source.adoptedStyleSheets];
    return { picture, ink, title };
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
  ): MotionEffect[] {
    if (!title) return [];
    this._holds.release(ticket, 'title');
    try {
      const live = card.querySelector<HTMLElement>(TITLE);
      const parts = live && blendHeading(title.copy, live);
      if (parts) return playTitle(parts, live, start);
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
