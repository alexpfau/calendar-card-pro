/** How long after the card's code ran what it wrote is on the screen. */

/** A frame of the screen, in milliseconds. */
export const FRAME = 1000 / 60;

/** The most the page's own work for a frame counts for, and a draw waits for one, in milliseconds. */
export const WAITS_MOST = 180;

/**
 * Runs something once the next frame is on its way to the screen, with all a page does for it done.
 *
 * @param then - What to run
 * @param frames - How many frames to let go by
 * @returns What calls it off
 */
export function afterFrame(then: () => void, frames = 1): () => void {
  let isDone = false;
  const cancel = (): void => {
    isDone = true;
    clearTimeout(late);
  };
  const done = (): void => {
    if (isDone) return;
    cancel();
    then();
  };
  // A page out of sight gets no frame.
  const late = setTimeout(done, WAITS_MOST);
  const next = (left: number): void => {
    requestAnimationFrame(() => {
      if (!isDone) setTimeout(() => (left > 1 ? next(left - 1) : done()));
    });
  };
  next(frames);
  return cancel;
}

/**
 * How late the page is, as measured while it is at work. A motion that starts as it is made has played part
 * of its way by the time the screen first shows it, half of a quick one on a page busy with a fling.
 */
export class Lateness {
  /** In milliseconds. */
  ms = FRAME;
  private _waits?: () => void;

  /** Measures the frame now made, in place of one still waited for. */
  watch(): void {
    const from = performance.now();
    this._waits?.();
    this._waits = afterFrame(() => {
      this._waits = undefined;
      // A hidden page gets no frame, which says nothing of how long it takes for one.
      if (document.hidden) return;
      const late = Math.min(WAITS_MOST, performance.now() - from);
      // One short frame says little of the next.
      this.ms = Math.max(late, this.ms * 0.8);
    });
  }

  /** Waits for no frame any more, which says nothing of how long the page takes for one. */
  drop(): void {
    this._waits?.();
    this._waits = undefined;
  }

  /** Starts over, as for a page that was hidden. */
  reset(): void {
    this.drop();
    this.ms = FRAME;
  }
}
