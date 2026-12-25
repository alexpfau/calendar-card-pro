/**
 * Keeps the bar saying which mode is edited in view where `position: sticky` cannot: on a phone and
 * in any dialog under 900px, whose editor sits in a pane that could scroll and never does
 * (`scroll.ts` › `sticksToScroller`).
 *
 * There the bar is fixed at the top of what scrolls while its own place is above it, and its place
 * keeps its height. It is moved only as it crosses that edge, never along with the scroll, which
 * would lag behind a finger.
 */

import { scrollContainer, sticksToScroller } from './scroll';

/** The bar's class while it is fixed. */
const PINNED = 'pinned';

/** Pins one editor's bar. */
export class PinnedBar {
  private _scroller?: Element;
  private _bar?: HTMLElement;
  /** What the bar was pinned by: a dialog that moves or widens pins it anew. */
  private _by = '';

  constructor(private readonly _editor: Element) {}

  /**
   * Takes up the bar drawn now, if any, after a render or a change of size.
   *
   * @param bar - The bar
   */
  sync(bar: HTMLElement | null): void {
    const needed = bar !== null && !sticksToScroller(this._editor);
    const scroller = needed ? scrollContainer(this._editor) : undefined;
    if (this._bar !== undefined && (this._bar !== bar || !needed)) this._release(this._bar);
    this._bar = needed ? bar : undefined;
    if (scroller !== this._scroller) {
      this._scroller?.removeEventListener('scroll', this._place);
      window.removeEventListener('resize', this._place);
      this._scroller = scroller;
      scroller?.addEventListener('scroll', this._place, { passive: true });
      if (scroller) window.addEventListener('resize', this._place, { passive: true });
    }
    this._place();
  }

  /** Lets go of the bar and what scrolls it. */
  stop(): void {
    this.sync(null);
  }

  private _release(bar: HTMLElement): void {
    bar.classList.remove(PINNED);
    bar.removeAttribute('style');
    bar.parentElement?.style.removeProperty('height');
  }

  /** Fixes the bar while its place is above what scrolls and the page still under it, else lets go. */
  private _place = (): void => {
    // Read one by one: a name destructured here keeps every class of the card from shortening it.
    const bar = this._bar;
    const scroller = this._scroller;
    const slot = bar?.parentElement;
    if (!bar || !scroller || !slot) return;
    const own = slot.ownerDocument;
    const top = scroller === own.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
    const place = slot.getBoundingClientRect();
    const { height } = bar.getBoundingClientRect();
    const end = slot.parentElement?.getBoundingClientRect().bottom ?? place.bottom;
    if (place.top >= top || end <= top + height) {
      if (bar.classList.contains(PINNED)) this._release(bar);
      return;
    }
    const by = `${top}|${place.left}|${place.width}|${height}`;
    if (bar.classList.contains(PINNED) && by === this._by) return;
    bar.classList.add(PINNED);
    Object.assign(bar.style, { top: '0', left: '0', width: `${place.width}px` });
    // Its choices may wrap otherwise at the new width, and it is fixed to the dialog rather than the
    // window where that is transformed: measured, then moved.
    const from = bar.getBoundingClientRect();
    slot.style.height = `${from.height}px`;
    Object.assign(bar.style, { top: `${top - from.top}px`, left: `${place.left - from.left}px` });
    this._by = `${top}|${place.left}|${place.width}|${from.height}`;
  };
}
