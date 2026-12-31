import { TIMING } from '../config/constants';

export interface Endpoint {
  readonly route: 'year' | 'month' | 'day' | 'columns' | 'other';
  readonly key: string;
  readonly layout: string;
}

export type MotionLeg = 'year-month' | 'month-day' | 'legacy';
export type LandReason =
  'land' | 'deadline' | 'invalid' | 'layout' | 'user' | 'hidden' | 'reduced-motion';
export type EndReason = 'superseded' | 'legacy-takeover' | 'disconnect' | 'edit';
export type Admission = 'reverse' | 'abort' | 'fresh' | 'land';

export interface MotionTicket {
  readonly id: number;
  readonly leg: MotionLeg;
  readonly visit: number;
  readonly source: Endpoint;
  readonly destination: Endpoint;
  readonly state: 'preparing' | 'playing' | 'frozen' | 'settling' | 'landing' | 'done';
  readonly landReason?: LandReason;
  readonly endpointReady: boolean;
  readonly step: 'motion' | 'legacy';
  readonly consumeWithoutMotion: boolean;
}

type InlineNode = HTMLElement | SVGElement;
/**
 * What a frozen pose keeps until the run finishes. `overflow-y` holds a clip an effect gave, so
 * what still stands translated inside it adds nothing to a scroll range read before the landing;
 * `transform-origin` keeps a scale about the point it was animated about.
 */
const PROPERTIES = ['transform', 'transform-origin', 'opacity', 'overflow-y'] as const;

/**
 * Runs an effect the other way from where it stands. At the edge it would leave from,
 * `reverse()` rewinds it to the far end first, which shows the destination's pose for a
 * frame. Setting the rate keeps the time, so a turn at the very start ends at the start.
 */
function turnAround(
  animation: Pick<Animation, 'reverse'> &
    Partial<Pick<Animation, 'currentTime' | 'playbackRate' | 'effect'>>,
): void {
  const time = animation.currentTime == null ? null : Number(animation.currentTime);
  const rate = animation.playbackRate ?? 0;
  const end = Number(animation.effect?.getComputedTiming().endTime ?? 0);
  if ((rate > 0 && (time === null || time <= 0)) || (rate < 0 && time !== null && time >= end))
    animation.playbackRate = -rate;
  else animation.reverse();
}
type InlineValues = ReadonlyArray<{ value: string; priority: string }>;

/** Targets not supplied here are canceled without committing an inline pose. */
export interface MotionEffect {
  readonly animation: Pick<Animation, 'finished' | 'reverse' | 'cancel'>;
  readonly target?: InlineNode;
  readonly live?: boolean;
}

export interface MotionResources {
  /** Transfers holds and the tile; in freeze mode, reads live paint before effects are canceled. */
  transfer?(old: MotionTicket, next: MotionTicket, mode: 'keep' | 'freeze'): void;
  /** Stops the flight; deadline and invalid may return its separately owned holder cleanup. */
  land?(ticket: MotionTicket, reason: LandReason): (() => void) | void;
  /** Requests the leg's authoritative draw, which may differ from the original destination. */
  requestLanding?(ticket: MotionTicket): void;
  /** Hands off the tile before releasing the leg's holds and copies. */
  complete?(ticket: MotionTicket): void;
  /** Releases holds and copies on every exit; cancels the flight on an immediate exit. */
  release?(ticket: MotionTicket): void;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface Run {
  ticket: Mutable<MotionTicket>;
  resources: MotionResources;
  effects: ReadonlyArray<MotionEffect>;
  inline: Map<InlineNode, InlineValues>;
  timer?: ReturnType<typeof setTimeout>;
  legacyCleanup?: () => void;
}

const LEGACY_ENDPOINT: Endpoint = { route: 'other', key: '', layout: '' };

/** Owns the picture until the shot completes or its authoritative draw takes over. */
export class MotionOwner {
  private _nextId = 0;
  private _active: Run | null = null;
  private _detached: (() => void) | undefined;
  private _media?: MediaQueryList;

  constructor(private readonly _requestUpdate: () => void) {}

  get current(): MotionTicket | null {
    return this._active?.ticket ?? null;
  }

  /** The last admission, even if its motion has already ended. */
  get revision(): number {
    return this._nextId;
  }

  /** Admits a route before tearing down the picture it may reverse. */
  admit(
    leg: Exclude<MotionLeg, 'legacy'>,
    visit: number,
    source: Endpoint,
    destination: Endpoint,
    decide: (current: MotionTicket | null) => Admission,
    resources: MotionResources,
  ): { ticket: MotionTicket; decision: Admission } {
    this.dropDetached();
    const old = this._active;
    const decision = decide(this.current);
    if (
      decision === 'reverse' &&
      (!old ||
        old.ticket.leg !== leg ||
        old.ticket.visit !== visit ||
        (old.ticket.state !== 'preparing' &&
          old.ticket.state !== 'playing' &&
          old.ticket.state !== 'frozen' &&
          old.ticket.state !== 'settling'))
    ) {
      throw new Error('Cannot reverse a motion outside its active visit');
    }
    if (old && decision !== 'reverse') this.cancel(old.ticket, 'superseded');
    const run = this._create(leg, visit, source, destination, resources);
    if (decision === 'abort') {
      this._finish(run);
      return { ticket: run.ticket, decision };
    }
    this._media ??= window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this._media?.addEventListener('change', this._reduce);
    if (decision !== 'land') this._deadline(run);
    if (old && decision === 'reverse') this._transfer(old, run);
    if (decision === 'land') this.land(run.ticket, 'land');
    return { ticket: run.ticket, decision };
  }

  /** Runs a legacy swipe or gap without changing its admission outcome. */
  wrap<T>(run: (ticket: MotionTicket) => T, cleanup: () => void, probe?: () => boolean): T {
    this.dropDetached();
    const consume = probe?.() ?? false;
    if (this.current) this.cancel(this.current, 'legacy-takeover');
    const entry = this._create('legacy', 0, LEGACY_ENDPOINT, LEGACY_ENDPOINT, {});
    entry.legacyCleanup = cleanup;
    entry.ticket.consumeWithoutMotion = consume;
    const result = run(entry.ticket);
    if (result === false || result === null) this.end(entry.ticket);
    return result;
  }

  /** Creates and owns the required effects only after checking that the ticket may play. */
  play(ticket: MotionTicket, start: () => ReadonlyArray<MotionEffect>): void {
    const run = this._active;
    if (
      run?.ticket !== ticket ||
      (ticket.state !== 'preparing' && !(ticket.state === 'frozen' && ticket.endpointReady))
    )
      return;
    const effects = start();
    if (this._active !== run || run.ticket.state === 'landing') {
      for (const { animation } of effects) {
        void animation.finished.catch(() => {});
        animation.cancel();
      }
      return;
    }
    run.effects = effects;
    this._watch(run);
  }

  /** Records that the leg validated its committed destination. */
  ready(ticket: MotionTicket): void {
    const run = this._active;
    if (run?.ticket !== ticket || ticket.leg === 'legacy' || ticket.state === 'landing') return;
    run.ticket.endpointReady = true;
    clearTimeout(run.timer);
    this.complete(ticket);
  }

  /** Completes only once playback and the committed endpoint are both ready. */
  complete(ticket: MotionTicket): void {
    const run = this._active;
    if (run?.ticket !== ticket || ticket.state !== 'settling' || !ticket.endpointReady) return;
    run.resources.complete?.(ticket);
    this._finish(run);
  }

  /** Stops playback without exposing an uncommitted destination. */
  land(ticket: MotionTicket, reason: LandReason): void {
    const run = this._active;
    if (run?.ticket !== ticket || ticket.state === 'landing') return;
    if (ticket.leg === 'legacy') {
      this.end(ticket);
      return;
    }
    clearTimeout(run.timer);
    run.ticket.state = 'landing';
    run.ticket.landReason = reason;
    this._freeze(run);
    const drop = run.resources.land?.(ticket, reason);
    if (drop) this._detached = drop;
    run.timer = setTimeout(() => {
      if (this.current !== ticket) return;
      this._finish(run);
      this._requestUpdate();
    }, TIMING.LAND_GUARD);
    run.resources.requestLanding?.(ticket);
  }

  /** Accepts the authoritative commit without revalidating its geometry. */
  landingDrawn(ticket: MotionTicket): void {
    const run = this._active;
    if (run?.ticket === ticket && ticket.state === 'landing') this._finish(run);
  }

  /** Ends the current picture immediately when its owner can no longer hand it off. */
  cancel(ticket: MotionTicket, reason: EndReason): void {
    const run = this._active;
    if (run?.ticket !== ticket) return;
    if (reason === 'disconnect' || reason === 'edit') this.dropDetached();
    this._finish(run);
  }

  /** Legacy ends immediately, including when its old 1,500 ms timer expires. */
  end(ticket: MotionTicket): void {
    const run = this._active;
    if (run?.ticket === ticket && ticket.leg === 'legacy') this._finish(run);
  }

  /**
   * Drops a holder that outlived its ticket.
   *
   * @param only - Drops it only where it is this one: a holder that ended by itself clears its own
   */
  dropDetached(only?: () => void): void {
    if (only && this._detached !== only) return;
    const drop = this._detached;
    this._detached = undefined;
    drop?.();
    this._unwatchMedia();
  }

  private readonly _reduce = (event: MediaQueryListEvent): void => {
    if (!event.matches) return;
    const ticket = this.current;
    if (ticket && ticket.leg !== 'legacy') this.land(ticket, 'reduced-motion');
    this.dropDetached();
  };

  private _unwatchMedia(): void {
    if (this._detached || (this._active && this._active.ticket.leg !== 'legacy')) return;
    this._media?.removeEventListener('change', this._reduce);
    this._media = undefined;
  }

  private _create(
    leg: MotionLeg,
    visit: number,
    source: Endpoint,
    destination: Endpoint,
    resources: MotionResources,
  ): Run {
    const ticket: Mutable<MotionTicket> = {
      id: ++this._nextId,
      leg,
      visit,
      source,
      destination,
      state: 'preparing',
      endpointReady: false,
      step: leg === 'legacy' ? 'legacy' : 'motion',
      consumeWithoutMotion: false,
    };
    return (this._active = { ticket, resources, effects: [], inline: new Map() });
  }

  private _deadline(run: Run): void {
    const { ticket } = run;
    run.timer = setTimeout(() => {
      if (!ticket.endpointReady) this.land(ticket, 'deadline');
    }, TIMING.MOTION_ENDPOINT);
  }

  private _watch(run: Run): void {
    const { ticket } = run;
    ticket.state = 'playing';
    void Promise.all(run.effects.map(({ animation }) => animation.finished)).then(
      () => {
        if (this.current !== ticket || ticket.state !== 'playing') return;
        ticket.state = 'settling';
        this.complete(ticket);
      },
      () => this.land(ticket, 'invalid'),
    );
  }

  private _transfer(old: Run, next: Run): void {
    clearTimeout(old.timer);
    next.inline = old.inline;
    const mode = next.ticket.leg === 'year-month' ? 'keep' : 'freeze';
    if (mode === 'freeze') {
      next.ticket.state = 'frozen';
      old.resources.transfer?.(old.ticket, next.ticket, mode);
      this._freeze(old);
    } else {
      next.effects = old.effects;
      for (const { animation } of next.effects) turnAround(animation);
      if (old.ticket.state === 'playing' || old.ticket.state === 'settling') this._watch(next);
      old.resources.transfer?.(old.ticket, next.ticket, mode);
    }
    old.ticket.state = 'done';
  }

  private _freeze(run: Run): void {
    // Sample the whole cohort before changing any inline style or canceling any effect.
    const poses = new Map<InlineNode, string[]>();
    for (const { target, live } of run.effects) {
      if (!target) continue;
      if (live && !run.inline.has(target)) {
        run.inline.set(
          target,
          PROPERTIES.map((name) => ({
            value: target.style.getPropertyValue(name),
            priority: target.style.getPropertyPriority(name),
          })),
        );
      }
      if (!poses.has(target)) {
        const style = getComputedStyle(target);
        poses.set(
          target,
          PROPERTIES.map((name) => style.getPropertyValue(name)),
        );
      }
    }
    for (const [node, values] of poses) {
      PROPERTIES.forEach((name, at) => node.style.setProperty(name, values[at]));
    }
    this._stop(run);
  }

  private _stop(run: Run): void {
    for (const { animation } of run.effects) animation.cancel();
    run.effects = [];
  }

  private _finish(run: Run): void {
    const { ticket } = run;
    clearTimeout(run.timer);
    this._active = null;
    ticket.state = 'done';
    this._stop(run);
    run.legacyCleanup?.();
    for (const [node, values] of run.inline) {
      PROPERTIES.forEach((name, at) => {
        const { value, priority } = values[at];
        if (value) node.style.setProperty(name, value, priority);
        else node.style.removeProperty(name);
      });
    }
    run.inline.clear();
    run.resources.release?.(ticket);
    this._unwatchMedia();
  }
}
