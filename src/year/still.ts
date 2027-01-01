/** Hears that a scroller has come to stand still, wherever that is. */

/** How long it may stand still before a scroll is taken to have ended. */
export const STILL = 160;

export class Still {
  /**
   * @param _at - How far it is scrolled, or undefined once nobody waits for it any more
   * @param _done - Hears that it stands
   */
  constructor(
    private readonly _at: () => number | undefined,
    private readonly _done: () => void,
  ) {}

  private _timer: ReturnType<typeof setTimeout> | undefined;
  /** The frame it waits for after that, which a hidden page gives only once it shows again. */
  private _frame = 0;

  /** Whether it still waits. */
  get waits(): boolean {
    return this._timer !== undefined;
  }

  /** Waits from now on, as it is asked to scroll and each time it did. */
  wait(): void {
    this.end();
    const from = this._at();
    const look = (): void => {
      this._timer = undefined;
      const at = this._at();
      if (at === undefined) return;
      if (Math.abs(at - (from ?? at)) >= 1) this.wait();
      else this._done();
    };
    const timer = (this._timer = setTimeout(() => {
      // A page too busy to say so may still be scrolling: two frames tell.
      this._frame = requestAnimationFrame(() => {
        if (this._timer === timer) this._frame = requestAnimationFrame(look);
      });
    }, STILL));
  }

  /** Waits no longer. */
  end(): void {
    clearTimeout(this._timer);
    cancelAnimationFrame(this._frame);
    this._timer = undefined;
  }
}
