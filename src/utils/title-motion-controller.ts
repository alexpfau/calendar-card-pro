/**
 * One geometrically visible title cohort per card. CSS owns movement and pausing.
 */

import * as Logger from './logger';
import { TitleMotionCohort, type TitleMotionInput, titleMotionCurve } from './title-motion';
import { TITLE_SCROLL } from '../config/constants';

export interface TitleScrollMeasurement extends TitleMotionInput {
  readonly title: HTMLElement;
  readonly content: HTMLElement;
}

interface TitleTarget {
  visible: boolean;
  measurement?: TitleScrollMeasurement;
}

interface ActiveTitle {
  readonly title: HTMLElement;
  readonly animation: CSSAnimation;
}

const MODE = 'data-title-motion';
const PERIOD = '--calendar-card-title-cohort-period';
const CURVE = '--calendar-card-title-cohort-curve';
const PAUSED = 'calendar-card-title-scroll-paused';
const NAMES = ['calendar-card-title-cohort-a', 'calendar-card-title-cohort-b'] as const;

/** Whether the browser can enhance the existing independent CSS marquee without a polyfill. */
export function supportsTitleMotion(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    CSS.supports('animation-timing-function', 'linear(0, 1, 0)') &&
    typeof CSSAnimation !== 'undefined' &&
    typeof Animation !== 'undefined' &&
    typeof AnimationEffect !== 'undefined' &&
    typeof AnimationEffect.prototype.getComputedTiming === 'function' &&
    typeof Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime')?.set === 'function' &&
    typeof Element.prototype.getAnimations === 'function' &&
    typeof IntersectionObserver !== 'undefined' &&
    typeof matchMedia === 'function' &&
    typeof matchMedia('(prefers-reduced-motion: reduce)').addEventListener === 'function' &&
    document.timeline !== undefined
  );
}

/** Coordinates admission and one-time native clock alignment, never frame-by-frame movement. */
export class TitleMotionController {
  private readonly _targets = new Map<HTMLElement, TitleTarget>();
  private readonly _activeTitles = new Map<HTMLElement, ActiveTitle>();
  private readonly _cohort = new TitleMotionCohort<HTMLElement>();
  private readonly _intersections: IntersectionObserver;
  private readonly _motion = matchMedia('(prefers-reduced-motion: reduce)');
  private _hostVisible = false;
  private _hostHasBox = true;
  private _frame: number | null = null;
  private _generation = 0;
  private _nameIndex = 0;
  private _leader: HTMLElement | undefined;
  private _stopLeader: (() => void) | undefined;
  private _disposed = false;
  private _fallback = false;

  /** Whether measurements should use the enhanced moving-box geometry. */
  get enhanced(): boolean {
    return !this._fallback;
  }

  constructor(
    private readonly _host: HTMLElement,
    private readonly _remeasure: () => void,
  ) {
    this._intersections = new IntersectionObserver((entries) => {
      // Process the host first regardless of callback order: all-false title entries
      // when the whole card leaves the screen mean freeze, not an empty cohort.
      const hostEntry = entries.find((entry) => entry.target === _host);
      if (hostEntry) {
        this._hostHasBox =
          hostEntry.boundingClientRect.width > 0 && hostEntry.boundingClientRect.height > 0;
        this._hostVisible = this._visible(hostEntry);
      }
      for (const entry of entries) {
        const target = this._targets.get(entry.target as HTMLElement);
        if (target) target.visible = this._visible(entry);
      }
      this.refresh();
    });
    this._intersections.observe(_host);
    this._motion.addEventListener('change', this._motionChanged);
    _host.ownerDocument.addEventListener('visibilitychange', this._visibilityChanged);
  }

  private _visible(entry: IntersectionObserverEntry): boolean {
    return (
      entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0
    );
  }

  private get _paused(): boolean {
    if (!this._hostVisible || this._host.ownerDocument.hidden) return true;
    // A header can reenter before any title does. Keep the frozen scene until a
    // viewport is visible rather than clearing it on that intermediate IO callback.
    for (const target of this._targets.values()) {
      if (target.visible) return false;
    }
    return true;
  }

  /** Rebinds only new viewports; ordinary renders preserve intersections and native effects. */
  sync(titles: Iterable<HTMLElement>): void {
    const current = new Set(titles);
    for (const title of this._targets.keys()) {
      if (!current.has(title)) this._release(title);
    }
    for (const title of current) {
      if (this._targets.has(title)) continue;
      this._targets.set(title, { visible: false });
      if (!this._fallback) title.setAttribute(MODE, 'pending');
      this._intersections.observe(title);
    }
    this.refresh();
  }

  /** Lets go of one viewport. */
  private _release(title: HTMLElement): void {
    this._intersections.unobserve(title);
    this._targets.delete(title);
    this._clearTitle(title);
  }

  /** Merges partial Grid recovery measurements into the complete observed scene. */
  measure(measurements: ReadonlyArray<TitleScrollMeasurement>): void {
    for (const measurement of measurements) {
      const target = this._targets.get(measurement.title);
      if (target) target.measurement = measurement;
    }
    this.refresh();
  }

  /** Reconciles visibility, static Grid modes, and canceled effects in bounded O(N) work. */
  refresh(): void {
    if (this._disposed) return;
    // A to-do that leaves is put back for its leaving animation, and goes for good after the
    // render that last named the titles: its own intersection, ended, brings this about.
    for (const title of this._targets.keys()) if (!title.isConnected) this._release(title);
    this._host.classList.toggle(PAUSED, this._paused);
    if (this._fallback) return;
    if (this._motion.matches || !this._hostHasBox) {
      this._reset();
      return;
    }
    if (this._paused) {
      this._cancelFrame();
      return;
    }

    const desired = new Map<HTMLElement, TitleMotionInput>();
    for (const [title, { visible, measurement }] of this._targets) {
      const mode = title.closest<HTMLElement>('.grid-event')?.dataset.gridTitleFit;
      if (
        visible &&
        measurement &&
        title.isConnected &&
        title.contains(measurement.content) &&
        title.classList.contains('title-scrollable') &&
        !title.classList.contains('empty-day-title') &&
        measurement.distance > TITLE_SCROLL.MIN_OVERFLOW_PX &&
        mode !== 'blank' &&
        mode !== 'measuring' &&
        // A to-do in Grid with no room for its title keeps it still (`todos/marker-fit.ts`): waited
        // for, its missing animation would take the whole card off its one clock.
        !title.parentElement?.matches("[data-yields~='none']")
      ) {
        desired.set(measurement.content, measurement);
      }
    }

    const retired = [...this._activeTitles]
      .filter(([, { animation }]) => animation.playState === 'idle')
      .map(([content]) => content);
    for (const content of retired) {
      this._cohort.retire(content);
      this._withdraw(content);
    }
    for (const content of this._cohort.update(desired)) this._withdraw(content);
    this._bindLeader();
    if (this._cohort.empty) {
      this._reset();
    } else if (this._cohort.members.size === 0) {
      this._scheduleCommit();
    }
  }

  private _withdraw(content: HTMLElement): void {
    const active = this._activeTitles.get(content);
    if (active && this._targets.has(active.title)) active.title.setAttribute(MODE, 'pending');
    this._clearTiming(content);
    this._activeTitles.delete(content);
  }

  private _bindLeader(): void {
    const leader = this._cohort.members.keys().next().value;
    if (leader === this._leader) return;
    this._stopLeader?.();
    this._stopLeader = undefined;
    this._leader = leader;
    if (!leader) return;
    const generation = this._generation;
    const name = NAMES[this._nameIndex];
    const onIteration = (event: AnimationEvent): void => {
      if (
        generation === this._generation &&
        event.target === leader &&
        event.animationName === name &&
        this._cohort.pending &&
        !this._paused
      ) {
        this._scheduleCommit();
      }
    };
    leader.addEventListener('animationiteration', onIteration);
    this._stopLeader = () => leader.removeEventListener('animationiteration', onIteration);
  }

  private _scheduleCommit(): void {
    if (this._frame !== null) return;
    this._frame = requestAnimationFrame(() => {
      this._frame = null;
      if (this._disposed || this._fallback || this._paused || this._motion.matches) return;
      this.refresh();
      // refresh may schedule the initial commit again; this callback already owns it.
      this._cancelFrame();
      if (!this._cohort.pending || this._cohort.empty) return;
      if (this._leader) {
        const timing = this._activeTitles.get(this._leader)?.animation.effect?.getComputedTiming();
        if (
          typeof timing?.progress !== 'number' ||
          !Number.isFinite(timing.progress) ||
          typeof timing.duration !== 'number' ||
          !Number.isFinite(timing.duration) ||
          timing.duration <= 0
        ) {
          this._useFallback('Native title animation phase is unavailable.');
          return;
        }
        // Native duration/progress share the engine's precision. Modulo of a rounded
        // currentTime and the requested JS period can label every new cycle as its end.
        const phaseMs = timing.progress * timing.duration;
        // A delayed iteration event must not interrupt a forward pass. Wait for the
        // next native boundary rather than polling or advancing an independent clock.
        if (phaseMs > TITLE_SCROLL.START_PAUSE_S * 1000) return;
      }
      this._commit();
    });
  }

  private _commit(): void {
    this._stopLeader?.();
    this._stopLeader = undefined;
    this._leader = undefined;
    this._generation += 1;
    this._nameIndex = 1 - this._nameIndex;
    this._cohort.commit();
    const period = this._cohort.period;
    const targets = new Map<HTMLElement, HTMLElement>();
    for (const [title, target] of this._targets) {
      if (target.measurement) targets.set(target.measurement.content, title);
    }
    for (const [content, input] of this._cohort.members) {
      const title = targets.get(content)!;
      // The viewport's inline color is a Lit-owned string attribute. Keep timing on the
      // inner span so changing that color cannot erase a surviving animation's period.
      content.style.setProperty(PERIOD, `${period}s`);
      content.style.setProperty(CURVE, titleMotionCurve(input.distance, period));
      title.setAttribute(MODE, this._nameIndex === 0 ? 'a' : 'b');
    }
    // Read all effects after the batch of style writes, then align once. Equal durations
    // alone do not align late-created CSSAnimation clocks.
    const effects = [...this._cohort.members.keys()].map((content) => ({
      content,
      animation: content
        .getAnimations()
        .find(
          (animation): animation is CSSAnimation =>
            animation instanceof CSSAnimation && animation.animationName === NAMES[this._nameIndex],
        ),
    }));
    const epoch = this._host.ownerDocument.timeline.currentTime;
    if (typeof epoch !== 'number' || effects.some(({ animation }) => !animation)) {
      this._useFallback('Native title animation effects or document clock are unavailable.');
      return;
    }
    try {
      for (const { animation } of effects) animation!.startTime = epoch;
    } catch (error) {
      this._useFallback('Native title animation clocks could not be aligned.', error);
      return;
    }
    this._activeTitles.clear();
    for (const { content, animation } of effects) {
      this._activeTitles.set(content, { title: targets.get(content)!, animation: animation! });
    }
    this._bindLeader();
    Logger.debug('Title motion cohort committed; native startTime aligned once per member', {
      generation: this._generation,
      members: effects.length,
      periodSeconds: period,
      startTime: epoch,
    });
  }

  private _useFallback(message: string, error?: unknown): void {
    Logger.warn(`${message} Keeping independent legacy title scrolling.`, error);
    this._reset();
    this._fallback = true;
    for (const title of this._targets.keys()) this._clearTitle(title);
  }

  private readonly _motionChanged = (): void => {
    if (!this._fallback) this._reset();
    this.refresh();
    if (!this._motion.matches) this._remeasure();
  };

  private readonly _visibilityChanged = (): void => {
    this.refresh();
  };

  private _cancelFrame(): void {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
  }

  private _reset(): void {
    this._cancelFrame();
    this._stopLeader?.();
    this._stopLeader = undefined;
    this._leader = undefined;
    this._generation += 1;
    for (const content of this._activeTitles.keys()) this._clearTiming(content);
    this._activeTitles.clear();
    this._cohort.clear();
    for (const title of this._targets.keys()) {
      title.setAttribute(MODE, 'pending');
      this._clearTiming(title.querySelector<HTMLElement>('.event-title-scroll'));
    }
  }

  private _clearTiming(content: HTMLElement | null): void {
    content?.style.removeProperty(PERIOD);
    content?.style.removeProperty(CURVE);
  }

  private _clearTitle(title: HTMLElement): void {
    title.removeAttribute(MODE);
    this._clearTiming(title.querySelector<HTMLElement>('.event-title-scroll'));
  }

  /** Removes observers, media listeners, effects, and pending work owned by this card. */
  dispose(): void {
    this._disposed = true;
    this._reset();
    this._intersections.disconnect();
    this._motion.removeEventListener('change', this._motionChanged);
    this._host.ownerDocument.removeEventListener('visibilitychange', this._visibilityChanged);
    for (const title of this._targets.keys()) this._clearTitle(title);
    this._targets.clear();
    this._host.classList.remove(PAUSED);
  }
}
