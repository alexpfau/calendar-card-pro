/** What moves on the card for a swipe or a change of view, told apart from what moved before it. */
export type MotionTicket = object;

/** Owns one motion at a time: whatever begins ends the one before it, with all it holds. */
export class MotionOwner {
  private _active: { readonly ticket: MotionTicket; readonly cleanup: () => void } | null = null;

  get current(): MotionTicket | null {
    return this._active?.ticket ?? null;
  }

  /**
   * Begins a motion in the place of the one that plays.
   *
   * @param run - Begins it; false or null where nothing moves
   * @param cleanup - Takes away what it holds, however it ends
   * @returns What `run` did
   */
  wrap<T>(run: (ticket: MotionTicket) => T, cleanup: () => void): T {
    const ticket: MotionTicket = {};
    this.stop();
    this._active = { ticket, cleanup };
    const result = run(ticket);
    if (result === false || result === null) this.end(ticket);
    return result;
  }

  /** Ends a motion, unless another took its place. */
  end(ticket: MotionTicket): void {
    if (this.current === ticket) this.stop();
  }

  /** Ends whatever plays. */
  stop(): void {
    const active = this._active;
    this._active = null;
    active?.cleanup();
  }
}
