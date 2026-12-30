/**
 * The step into something opened in the card, a day or a month out of Year, or back out of it, from what
 * asks for it to the draw that plays it (`SwipeController.playStep`).
 */

import type { GapAt } from './gap-motion';
import type { MotionTicket } from './motion-ticket';
import type { StepPlace, Stood } from './swipe-controller';

/** What a step owed asks of the card. */
export interface OwedStepHost {
  playStep(into: boolean, at: StepPlace | null, stood: Stood, ticket?: MotionTicket): void;
  /** Has the view open around something, or close, before the card draws that (`GapMotion`). */
  startGap(into: boolean, at: GapAt): boolean;
  currentMotion(): MotionTicket | null;
  endGap(ticket: MotionTicket): void;
  /** What the step may leave standing, as it stands now (`SwipeController.standsNow`). */
  standsNow(): Stood;
  /** Where something in the events area is, for a step out of it or around it. */
  stepPlace(element: HTMLElement): StepPlace | null;
}

/** One step at a time: another one asked for, or its owner closing, takes it back. */
export class OwedStep {
  constructor(private readonly _host: OwedStepHost) {}

  private _step: {
    readonly into: boolean;
    at: StepPlace | null;
    readonly stood: Stood;
    /** Whether it opens or closes a gap in a month (`GapMotion`). */
    readonly ticket?: MotionTicket;
  } | null = null;

  /** Whether what it leads to is drawn and in its place. */
  private _isDrawn = false;

  /**
   * Asks for it, before anything it changes is drawn.
   *
   * @param into - Whether it is one deeper into the card
   * @param at - Where it grows from, or null for the middle
   * @param gap - What the view opens or closes around, or undefined where it is no gap
   */
  askStep(into: boolean, at: StepPlace | null, gap?: GapAt): void {
    const stood = this._host.standsNow();
    const opens = gap !== undefined && this._host.startGap(into, gap);
    const ticket = opens ? (this._host.currentMotion() ?? undefined) : undefined;
    this._step = { into, at, stood, ticket };
    this._isDrawn = false;
  }

  /** Has it settle around something, known only once that is drawn. */
  settleAround(element: HTMLElement): StepPlace | null {
    const at = this._host.stepPlace(element);
    if (this._step) this._step.at = at;
    return at;
  }

  /** Says that what it leads to is drawn and stands where it stays. */
  stepDrawn(): void {
    this._isDrawn = true;
  }

  /** Takes it back. */
  dropStep(): void {
    if (this._step?.ticket) this._host.endGap(this._step.ticket);
    this._step = null;
  }

  /**
   * Plays it over what was just drawn, measured and put in its place, before a frame can paint it:
   * whatever draws the card, a press, a size or a frame of the browser's, it is asked for right after.
   */
  playStep(): void {
    const step = this._step;
    if (!step || !this._isDrawn) return;
    this._step = null;
    this._host.playStep(step.into, step.at, step.stood, step.ticket);
  }
}
