/** What moves on the card for a swipe, a change of view or a gap, told apart from what moved before it. */
export interface MotionTicket {
  /** Whether it ends with the next draw, playing nothing: what it would copy is still opening. */
  readonly consumeWithoutMotion: boolean;
}

/** Owns one motion at a time: whatever begins ends the one before it, with all it holds. */
export class MotionOwner {
  private _active: { readonly ticket: MotionTicket; readonly cleanup: () => void } | null = null;
  private _begun = 0;

  get current(): MotionTicket | null {
    return this._active?.ticket ?? null;
  }

  /** Which motion began last, even if it has already ended. */
  get revision(): number {
    return this._begun;
  }

  /**
   * Begins a motion in the place of the one that plays.
   *
   * @param run - Begins it; false or null where nothing moves
   * @param cleanup - Takes away what it holds, however it ends
   * @param probe - Asks what plays, before that ends, whether this one is to play nothing
   * @returns What `run` did
   */
  wrap<T>(run: (ticket: MotionTicket) => T, cleanup: () => void, probe?: () => boolean): T {
    const ticket = { consumeWithoutMotion: probe?.() ?? false };
    this.stop();
    this._begun += 1;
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
