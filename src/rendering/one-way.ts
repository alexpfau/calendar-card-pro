/**
 * Has a finger scroll a box one way at a time where it scrolls both: a browser holds a straight movement to
 * its axis, but takes a slanted one, between about 40 and 50 degrees, both ways at once. The way it went
 * farther is the way it goes, until it has come to rest.
 *
 * Not on an iPhone or an iPad, which take a slanted finger both ways: there a box that may no longer scroll
 * one way goes back to its start that way, the days of a Grid by years, and one written back to its place
 * loses the finger's momentum. Both were seen on iOS 27.
 */

/** How far a movement goes before its way is told, in pixels. */
const TOLD = 4;

/** How long after the last scroll it has come to rest, in milliseconds. */
const QUIET = 150;

const isApple = (): boolean =>
  typeof CSS !== 'undefined' && CSS.supports?.('-webkit-touch-callout', 'none') === true;

export class OneWay {
  private _from: readonly [left: number, top: number] | null = null;
  private _down = false;
  private _timer: ReturnType<typeof setTimeout> | undefined;
  /** The way it was kept from, which is all it lets go of: whatever else keeps the box is not its own. */
  private _held: 'overflow-x' | 'overflow-y' | null = null;

  constructor(private readonly _box: HTMLElement) {}

  /** Hears a finger come onto the box, or the last one lift. */
  finger(down: boolean): void {
    this._down = down;
    if (down) {
      this.free();
      if (isApple()) return;
      this._from = [this._box.scrollLeft, this._box.scrollTop];
    } else this._wait();
  }

  /** Hears the box scroll. */
  scrolled(): void {
    this._wait();
    if (!this._from || !this._down) return;
    const { scrollLeft, scrollTop, style } = this._box;
    const [across, down] = [
      Math.abs(scrollLeft - this._from[0]),
      Math.abs(scrollTop - this._from[1]),
    ];
    if (Math.max(across, down) < TOLD) return;
    this._held = across > down ? 'overflow-y' : 'overflow-x';
    style.setProperty(this._held, 'hidden');
    this._from = null;
  }

  private _wait(): void {
    clearTimeout(this._timer);
    if (!this._down) this._timer = setTimeout(() => this.free(), QUIET);
  }

  /** Has it scroll both ways again. */
  free(): void {
    clearTimeout(this._timer);
    this._from = null;
    if (this._held) this._box.style.removeProperty(this._held);
    this._held = null;
  }
}
