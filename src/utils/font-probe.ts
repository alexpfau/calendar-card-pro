/**
 * Text nobody sees, in the sizes the author wrote for Grid, where only the page can say how large
 * they are: `1.5rem`, `calc()` or a variable. It says what each is in pixels, and calls when one is
 * drawn at another size, which a theme or the page can do without an update of the card.
 */

import { SCALE_PROBE_CLASS } from './grid-cascade-threshold';
import { watchSizes } from './rests';

/** One card's probe. */
export class FontProbe {
  constructor(private readonly _changed: () => void) {}

  private _element: HTMLElement | null = null;
  private _observer: ResizeObserver | null = null;

  /**
   * Puts it into the card, and takes it out where nothing needs it.
   *
   * @param card - The card's `ha-card`, whose font a relative size is of
   * @param sizes - Each size as the author wrote it
   */
  sync(card: Element | null, sizes: ReadonlyArray<string>): void {
    if (!card || sizes.length === 0) {
      this.release();
      return;
    }
    const probe = (this._element ??= make());
    while (probe.children.length > sizes.length) probe.lastElementChild!.remove();
    sizes.forEach((size, index) => {
      const line = (probe.children[index] ?? probe.appendChild(makeLine())) as HTMLElement;
      if (line.dataset.size === size) return;
      line.dataset.size = size;
      line.style.fontSize = size;
    });
    if (probe.parentElement !== card) card.appendChild(probe);
    if (this._observer || typeof ResizeObserver === 'undefined') return;
    this._observer = watchSizes(this._changed);
    this._observer.observe(probe);
  }

  /**
   * How large a size is drawn.
   *
   * @param size - The size, one of those it was given
   * @returns Pixels, or undefined where it isn't drawn
   */
  px(size: string): number | undefined {
    const line = [...(this._element?.children ?? [])].find(
      (each) => (each as HTMLElement).dataset.size === size,
    );
    const px = line?.isConnected ? Number.parseFloat(getComputedStyle(line).fontSize) : NaN;
    return px > 0 ? px : undefined;
  }

  /** Takes it out. */
  release(): void {
    this._observer?.disconnect();
    this._observer = null;
    this._element?.remove();
    this._element = null;
  }
}

function make(): HTMLElement {
  const probe = document.createElement('div');
  probe.className = SCALE_PROBE_CLASS;
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:absolute;visibility:hidden;pointer-events:none;inset-inline-start:0;top:0;' +
    'width:max-content;white-space:nowrap;line-height:1;';
  return probe;
}

function makeLine(): HTMLElement {
  const line = document.createElement('div');
  line.textContent = '+8';
  return line;
}
