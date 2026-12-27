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

  /** Waits from now on, as it is asked to scroll and each time it did. */
  wait(): void {
    clearTimeout(this._timer);
    const from = this._at();
    const timer = (this._timer = setTimeout(() => {
      // A page too busy to say so may still be scrolling: two frames tell.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const at = this._at();
          if (this._timer !== timer || at === undefined) return;
          if (Math.abs(at - (from ?? at)) >= 1) this.wait();
          else this._done();
        }),
      );
    }, STILL));
  }

  /** Waits no longer. */
  end(): void {
    clearTimeout(this._timer);
    this._timer = undefined;
  }
}
