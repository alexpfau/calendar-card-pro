import { ApertureCopy } from './aperture-copy';
import type { DayMotionHolds } from './day-motion-holds';
import { gapGround, newGapLayer } from './gap-motion';
import { captureDayShot, prepareDayShot, type DayShotSource } from './month-day-shot';
import { type PaintBox, intersectPaint } from './month-paint';
import { type Endpoint, type MotionOwner, type MotionTicket } from './motion-ticket';
import { TIMING } from '../config/constants';
import { staysStill } from '../utils/switch-motion';

type Route = Endpoint & { readonly route: 'month' | 'day' };

export interface DayMotionSurface {
  readonly route: Route;
  readonly content: HTMLElement;
  readonly ready: boolean;
}

export interface DayMotionPicture {
  readonly card: HTMLElement;
  readonly outer: PaintBox;
  readonly origin: PaintBox;
  readonly layer: HTMLElement;
  readonly root: ShadowRoot;
  readonly budget: ApertureCopy;
}

interface Draw {
  readonly surface: DayMotionSurface;
  presented: boolean;
}

interface Request {
  readonly source: Pick<Route, 'route' | 'key'>;
  readonly destination: Route;
  readonly day: string;
  readonly visit: number;
  readonly available: boolean;
}

interface Shot {
  readonly ticket: MotionTicket;
  readonly deadline: number;
  readonly day: string;
  captured?: { picture: DayMotionPicture; ink: DayShotSource };
  layout?: string;
  candidate?: DayMotionSurface;
  watchdog?: ReturnType<typeof setTimeout>;
  input?: AbortController;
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

interface MonthDayMotionHost {
  root(): ShadowRoot | undefined;
  requestUpdate(): void;
  clearArrivals(): void;
  daysIn(box: HTMLElement, top: number, bottom: number): Iterable<HTMLElement>;
}

/** Records which endpoint has actually painted, and owns its still picture across the next draw. */
export class MonthDayMotion {
  private _draw?: Draw;
  private _shot?: Shot;
  private _frame?: number;
  private _task?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly _host: MonthDayMotionHost,
    private readonly _owner: MotionOwner,
    private readonly _holds: DayMotionHolds,
  ) {}

  /** Admits the new route before the old route or its owed step is changed. */
  request(request: Request): void {
    const { source, destination, day, visit, available } = request;
    const draw = this._draw;
    const settled = draw?.presented === true && routeIs(draw.surface.route, source);
    const from = settled ? draw.surface.route : { ...source, layout: '' };
    this._host.clearArrivals();
    this._clearPaint();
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
        release: (retired) => {
          if (this._shot?.ticket === retired) {
            this._clearPaint();
            clearTimeout(this._shot.watchdog);
            this._shot.input?.abort();
            this._shot.captured?.picture.layer.remove();
            this._shot = undefined;
          }
          this._holds.release(retired);
          this._holds.unlock(retired);
        },
      },
    );
    if (decision === 'abort') return;
    const shot: Shot = { ticket, deadline, day };
    this._shot = shot;
    if (decision !== 'fresh' || !draw) return;
    const captured = this._capture(draw.surface, day, deadline);
    if (!captured) {
      this._owner.land(ticket, 'invalid');
      return;
    }
    shot.captured = captured;
    this._holds.hold(ticket, [...MONTH, ...DAY]);
    this._holds.lock(ticket, ['grid', 'allday', 'facts']);
    shot.input = new AbortController();
    captured.picture.card.addEventListener(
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

  /** Runs after measurements, reading placement, and focus for the current Lit commit. */
  drawn(surface: DayMotionSurface | undefined, redrawPending = false): void {
    const shot = this._shot;
    if (!shot) {
      this._record(redrawPending ? undefined : surface);
      return;
    }
    const { ticket, captured, deadline } = shot;
    // A redraw of the old route is neither a destination nor its native landing.
    if (surface && routeIs(ticket.source, surface.route)) return;
    if (!surface || !routeIs(ticket.destination, surface.route)) {
      // Another route has committed. Its ink is not owned by this ticket.
      this._owner.cancel(ticket, 'superseded');
      this._record(redrawPending ? undefined : surface);
      return;
    }
    if (ticket.state === 'landing') {
      this._owner.landingDrawn(ticket);
      this._record(redrawPending ? undefined : surface);
      return;
    }
    if (!captured) return;
    const { picture, ink } = captured;
    const valid = (target: DayMotionSurface) =>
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
    if (redrawPending || this._frame !== undefined || this._task !== undefined) return;
    shot.layout = surface.route.layout;
    this._afterPaint(() => {
      if (this._owner.current !== ticket || ticket.state !== 'preparing') return;
      const target = shot.candidate;
      if (!target) return;
      if (document.hidden || performance.now() >= deadline || !valid(target)) {
        this._owner.land(ticket, document.hidden ? 'hidden' : 'invalid');
        return;
      }
      const prepared = prepareDayShot(ink, picture, target, shot.day, this._host.daysIn, ticket.id);
      if (!prepared || performance.now() >= deadline || !valid(target)) {
        this._owner.land(ticket, 'invalid');
        return;
      }
      const start = document.timeline.currentTime;
      if (typeof start !== 'number') return this._owner.land(ticket, 'invalid');
      this._owner.ready(ticket);
      this._owner.play(ticket, () => {
        const effects = prepared.play(start, document.timeline);
        if (!effects) {
          this._owner.land(ticket, 'invalid');
          return [];
        }
        prepared.attach();
        for (const part of prepared.unveil) this._holds.release(ticket, part);
        return effects;
      });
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
    this._clearPaint();
    if (this._shot) this._owner.cancel(this._shot.ticket, 'superseded');
  }

  private _capture(
    surface: DayMotionSurface,
    day: string,
    deadline: number,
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
    const ink = captureDayShot(picture, surface, day, this._host.daysIn);
    if (!ink || !budget.allowed) return;
    card.append(picture.layer);
    picture.root.adoptedStyleSheets = [...source.adoptedStyleSheets];
    return { picture, ink };
  }

  private _record(surface: DayMotionSurface | undefined): void {
    if (
      surface &&
      this._draw?.surface.content === surface.content &&
      same(this._draw.surface.route, surface.route) &&
      this._draw.surface.ready === surface.ready
    )
      return;
    this._clearPaint();
    if (
      !surface?.ready ||
      typeof Animation !== 'function' ||
      document.hidden ||
      staysStill(surface.content)
    )
      return;
    const draw: Draw = { surface, presented: false };
    this._draw = draw;
    this._afterPaint(() => {
      if (this._draw === draw && !document.hidden) draw.presented = true;
      else if (this._draw === draw) this._draw = undefined;
    });
  }

  private _afterPaint(run: () => void): void {
    this._frame = requestAnimationFrame(() => {
      this._frame = undefined;
      this._task = setTimeout(() => {
        this._task = undefined;
        run();
      });
    });
  }

  private _clearPaint(): void {
    if (this._frame !== undefined) cancelAnimationFrame(this._frame);
    clearTimeout(this._task);
    this._frame = this._task = this._draw = undefined;
  }
}
