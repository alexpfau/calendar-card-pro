/**
 * Cards far out of the window, on a page with several of them (backlog item 1090).
 *
 * Safari goes through every layer and every box on the page for each step of any scroll, and through them
 * all once more for the places to touch, as Home Assistant listens for touches on all of it. Eleven cards
 * made that 25 ms, so a dashboard of them scrolled at 30 frames a second. Nothing but having no boxes takes
 * a card out of that: one with `content-visibility: hidden` costs what it did.
 *
 * So a card well out of the window gives up the boxes of its body, and keeps its height, its heading and
 * its toolbar: Tab and a screen reader find it where it is. It has them back before it comes into view:
 *
 * - **A scroll** wakes what it leads to, more than a window ahead and further the faster it goes, in the
 *   frame the browser tells of it. So a jump is never seen without its card either.
 * - **Anything else that brings it near**, such as a card above that got shorter, is heard from the browser
 *   (`IntersectionObserver`), at the same distance.
 * - **A draw** wakes its card first, so nothing is measured without boxes, and its height is the one its
 *   content has. It rests again after.
 * - **A window of another height** has each measured again, one after the other, as a card's height may go
 *   by it. A font that loads wakes them all.
 * - **Tab, or a search in the page,** wakes them all for a while: both go through what has boxes.
 *
 * A page with one card has no listener, no timer and no observer here. Printed, every card is whole.
 */

import { computedPx } from '../utils/content-box';
import { RESTS } from '../utils/rests';

/** What its height is kept in. */
const HEIGHT = '--calendar-card-rest-height';

/** How far out of the window a card has its boxes, and how far out it gives them up, in windows. */
const WAKES_WITHIN = 1.25;
const RESTS_BEYOND = 1.5;

/** As many of its last steps a scroll is taken to go on for. */
const STEPS_AHEAD = 6;

/** How far out of the window one may be that waits for the next step, where several come near at once. */
const MAY_WAIT = 0.75;

/** How long after the last scroll or draw the page is looked over, and how far apart two cards begin to rest. */
const SETTLED = 400;
const ONE_BY_ONE = 60;

/** In a scroll that goes on and on, one left this many windows behind rests, and how long until the next. */
const LEFT_BEHIND = 2;
const WHILE_SCROLLING = 120;

/** How long they all keep their boxes for somebody who goes through the page by Tab or searches it. */
const LOOKED_THROUGH = 5 * 60_000;

/** What a card tells of itself. */
export interface FarCardHost {
  /** The card, and what it draws everything in. */
  card(): HTMLElement;
  frame(): HTMLElement | null;
  /** Whether it has to keep its boxes: edited, on its way, or with focus in it. */
  keepsBoxes(): boolean;
}

/** A card's part in it. */
export class FarCard {
  constructor(private readonly _host: FarCardHost) {}

  private _frame: HTMLElement | null = null;
  private _width = 0;
  private _height = 0;
  /** Which of the page's sizes its height is of. */
  private _of = 0;
  /** What was scrolled in it, and to where. */
  private _scrolled: ReadonlyArray<readonly [Element, number, number]> = [];
  /** Where its top was when last asked, which tells how fast a scroll goes. */
  private _top = 0;

  /** Whether its body has no boxes. */
  get rests(): boolean {
    return this._frame !== null;
  }

  join(): void {
    page.add(this);
  }

  leave(): void {
    page.remove(this);
  }

  /** It was drawn, and may rest again. */
  drawn(): void {
    page.look();
  }

  /**
   * The card was given another size, by which it has to be laid out.
   *
   * @returns Whether it rests on, where the size is the one it had but for rounding
   */
  sized(): boolean {
    if (!this.rests) return false;
    const { width, height } = this._host.card().getBoundingClientRect();
    if (Math.abs(width - this._width) > 0.5 || Math.abs(height - this._height) > 0.5) this.wake();
    return this.rests;
  }

  /** Gives the body its boxes back, before anything is measured in it. */
  wake(): void {
    const frame = this._frame;
    if (!frame) return;
    this._frame = null;
    frame.removeAttribute(RESTS);
    frame.style.removeProperty(HEIGHT);
    // Safari has some of them back short of where they were, by what it lays out first.
    for (const [item, top, left] of this._scrolled) {
      if (item.scrollTop !== top) item.scrollTop = top;
      if (item.scrollLeft !== left) item.scrollLeft = left;
    }
    this._scrolled = [];
    page.woke(this._host.card());
  }

  /** Gives them up, where nothing keeps it from that. */
  rest(): void {
    const frame = this._host.frame();
    if (this.rests || !frame || this._host.keepsBoxes()) return;
    const { height } = getComputedStyle(frame);
    if (!(computedPx(height) > 0)) return;
    const box = this._host.card().getBoundingClientRect();
    [this._width, this._height, this._of] = [box.width, box.height, page.size];
    this._frame = frame;
    this._scrolled = [...frame.querySelectorAll('*')]
      .map((item) => [item, item.scrollTop, item.scrollLeft] as const)
      .filter(([, top, left]) => top !== 0 || left !== 0);
    // A browser names a height to fewer digits than it lays out by, and rounds what it is given down.
    frame.style.setProperty(HEIGHT, `calc(${height} + 0.005px)`);
    frame.setAttribute(RESTS, '');
    page.rested(this._host.card());
  }

  /** Whether the window was another size when it began to rest, by which its height may go. */
  get isDated(): boolean {
    return this.rests && this._of !== page.size;
  }

  /** The roots around it, where the scrolls that move it are heard. */
  get around(): Node[] {
    const roots: Node[] = [];
    for (let node: Node = this._host.card(); ; node = (node as ShadowRoot).host) {
      node = node.getRootNode();
      roots.push(node);
      if (!(node instanceof ShadowRoot)) return roots;
    }
  }

  /**
   * How far out of the window it is, and will be if a scroll goes on.
   *
   * @returns Both in windows, 0 for in view
   */
  away(): { readonly now: number; readonly soon: number } {
    const { top, bottom } = this._host.card().getBoundingClientRect();
    const ahead = STEPS_AHEAD * (top - this._top);
    this._top = top;
    const high = window.innerHeight || 1;
    const out = (from: number, until: number) => Math.max(0, from - high, -until) / high;
    return {
      now: out(top, bottom),
      soon: out(Math.min(top, top + ahead), Math.max(bottom, bottom + ahead)),
    };
  }
}

/** The cards on the page. */
class Page {
  private readonly _cards = new Set<FarCard>();
  private _listens: AbortController | null = null;
  private _heard = new WeakSet<Node>();
  private _near: IntersectionObserver | null = null;
  private _timer?: ReturnType<typeof setTimeout>;
  /** Until when somebody goes through the page. */
  private _lookedThrough = 0;
  private _restedAt = 0;
  /** Counts the window's sizes. */
  size = 0;

  add(card: FarCard): void {
    this._cards.add(card);
    if (this._cards.size < 2) return;
    if (!this._listens) {
      this._listens = new AbortController();
      this._heard = new WeakSet();
      const { signal } = this._listens;
      window.addEventListener('keydown', this._key, { capture: true, passive: true, signal });
      window.addEventListener('resize', this._resized, { passive: true, signal });
      // Every card measures its text anew then.
      document.fonts?.addEventListener?.('loadingdone', this._wakeAll, { signal });
    }
    for (const each of this._cards) this._hear(each);
    this.look();
  }

  remove(card: FarCard): void {
    card.wake();
    this._cards.delete(card);
    if (this._cards.size > 1 || !this._listens) return;
    for (const each of this._cards) each.wake();
    this._listens.abort();
    this._listens = null;
    this._near?.disconnect();
    this._near = null;
    clearTimeout(this._timer);
    this._timer = undefined;
    this._lookedThrough = 0;
  }

  /** Looks the page over once it has settled. */
  look(after = SETTLED): void {
    if (!this._listens || this._timer !== undefined) return;
    this._timer = setTimeout(this._settle, after);
  }

  rested(card: HTMLElement): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this._near ??= new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        this._wakeNear();
        this.look();
      },
      { rootMargin: `${WAKES_WITHIN * 100}% 0px` },
    );
    this._near.observe(card);
  }

  woke(card: HTMLElement): void {
    this._near?.unobserve(card);
  }

  private _hear(card: FarCard): void {
    const { signal } = this._listens!;
    // A scroll in a shadow root is heard nowhere else.
    for (const root of card.around) {
      if (this._heard.has(root)) continue;
      this._heard.add(root);
      root.addEventListener('scroll', this._scrolled, { capture: true, passive: true, signal });
    }
  }

  private readonly _scrolled = (): void => {
    this._wakeNear();
    if (performance.now() - this._restedAt > WHILE_SCROLLING) this._restOne(LEFT_BEHIND);
    clearTimeout(this._timer);
    this._timer = undefined;
    this.look();
  };

  /** Wakes the cards a scroll leads to, the next one first, and those that can wait in its next steps. */
  private _wakeNear(all = false): void {
    const near = [...this._cards]
      .filter((card) => card.rests)
      .map((card) => ({ card, ...card.away() }))
      .filter(({ soon }) => soon < WAKES_WITHIN)
      .sort((one, other) => one.now - other.now);
    near.forEach(({ card, now }, index) => {
      if (all || index === 0 || now < MAY_WAIT) card.wake();
    });
  }

  private readonly _settle = (): void => {
    this._timer = undefined;
    const left = this._lookedThrough - Date.now();
    if (left > 0) {
      this.look(left);
      return;
    }
    this._wakeNear(true);
    const dated = [...this._cards].find((card) => card.isDated);
    if (dated) {
      dated.wake();
      dated.rest();
      this.look(ONE_BY_ONE);
      return;
    }
    if (this._restOne(RESTS_BEYOND)) this.look(ONE_BY_ONE);
  };

  /** Has one card further out than that rest, so that no frame has the work of them all; whether one does. */
  private _restOne(beyond: number): boolean {
    if (this._lookedThrough > Date.now()) return false;
    for (const card of this._cards) {
      if (card.rests || card.away().now <= beyond) continue;
      card.rest();
      if (!card.rests) continue;
      this._restedAt = performance.now();
      return true;
    }
    return false;
  }

  private readonly _key = ({ key, ctrlKey, metaKey }: KeyboardEvent): void => {
    const searches = key === 'F3' || ((ctrlKey || metaKey) && /^[fg]$/i.test(key));
    if (key !== 'Tab' && !searches) return;
    this._lookedThrough = Date.now() + LOOKED_THROUGH;
    this._wakeAll();
  };

  private readonly _wakeAll = (): void => {
    for (const card of this._cards) card.wake();
    this.look();
  };

  private readonly _resized = (): void => {
    this.size++;
    this.look();
  };
}

const page = new Page();
