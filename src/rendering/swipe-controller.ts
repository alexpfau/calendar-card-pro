/**
 * Swiping the card to another page: where a swipe may start, its nudge under the finger, its spring
 * back, and the short slide a page, a view or a body beside the sidebar arrives with.
 */

import * as Constants from '../config/constants';
import * as ScrollEdge from '../interaction/scroll-edge';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { type SwitchSide, arrive, arriveFrom, step } from '../utils/switch-motion';

/** What stands under the toolbar's row: To-do, the calendar beside its lists, or the days alone. */
const BODY = 'ha-card > :is(.todo-view, .todo-dock, .content-container)';

/** A place in the days, in their own pixels, and where the days stood on the card as it was read. */
export interface StepPlace {
  readonly x: number;
  readonly y: number;
  readonly days: { readonly left: number; readonly top: number };
}

/**
 * How far the days follow a swipe's finger: half its pace at first, easing toward
 * `SWIPE_NUDGE_MAX` and never past it, so the hint stays a hint however far the finger goes.
 *
 * @param deltaX - Horizontal travel from pointer-down, positive to the right
 * @returns The offset to draw the days at, in CSS pixels, with the finger's sign
 */
function resistedSwipeOffset(deltaX: number): number {
  const max = Constants.UI.SWIPE_NUDGE_MAX;
  return Math.sign(deltaX) * max * (1 - Math.exp(-Math.abs(deltaX) / (2 * max)));
}

/**
 * Takes a swipe's offset off an element, and its `style` attribute with it when nothing else
 * is left in it, so the card's markup reads as it did before the swipe.
 *
 * @param element - The content container the swipe moved
 */
function clearInlineTransform(element: HTMLElement): void {
  element.style.removeProperty('transform');
  if (!element.getAttribute('style')) element.removeAttribute('style');
}

/** What the swipe asks of the card. */
export interface SwipeHost {
  activePointerId(): number | null;
  canSwipeDates(): boolean;
  cardRightToLeft(): boolean;
  /** Whether Grid's lanes scroll sideways under one day's date. */
  dayLanesScroll(): boolean;
  endGesture(): void;
  isBeingEdited(): boolean;
  /** Draws the card again, with everything it measures of what is drawn. */
  measureAgain(): void;
  isInitialLoad(): boolean;
  pageRequested(): string | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  scrollsSideways(): boolean;
  /** Turns to the next page or the one before; whether it turned. */
  turnPage(direction: -1 | 1): boolean;
}

/**
 * One card's swipe. The card's pointer handlers hand it a press that may be one, and it turns the
 * page through the card.
 */
export class SwipeController {
  constructor(private readonly _host: SwipeHost) {}

  /**
   * Whether the active gesture may end as a swipe that pages: a touch or pen press, away from
   * the screen's edges, on a card that swipes (`swipeAvailable`). Decided at pointer-down.
   */
  pointerSwipeable = false;
  edgeSwipe: {
    edges: ReturnType<typeof ScrollEdge.scrollEdges>;
    direction: -1 | 0 | 1;
  } | null = null;

  /**
   * The content container the active swipe nudges, while its days follow the finger, and the
   * offset last written. Written straight onto that element's style, which no render binds.
   */
  private _swipeNudge: { element: HTMLElement; offset: number } | null = null;

  /** The motion last started on the content container: a spring-back or an arrival. */
  swipeMotion: Animation | null = null;

  /** The step into a day or out of one while it plays (`playStep`). */
  private _step: Animation | null = null;

  /**
   * The page a swipe asked for, until it is drawn, and the side its days arrive from: `1` from
   * the right, `-1` from the left. Physical rather than logical: the days arrive from where the
   * finger came from, in either reading direction.
   */
  swipeArrival: { page: string | null; from: -1 | 1; step?: true; edge?: true } | null = null;
  /**
   * What the next draw has arrive: the side it comes from, none for a fade in place, and what stood
   * under the toolbar's row as it was asked for (`_arriving`); `whole` where all of that is new though
   * it still stands.
   */
  bodyArrival?: { side?: SwitchSide; stood: Element | null; whole: boolean };

  /**
   * Whether the next update fades in the form a month just took as the sidebar beside it opened or
   * closed (`syncFormFade`).
   */
  formFade = false;

  /** Whether the card can reserve horizontal pans for date paging through `touch-action`. */
  get swipeAvailable(): boolean {
    return this._host.canSwipeDates() && !this._host.scrollsSideways();
  }

  /**
   * Whether a fresh touch at a native horizontal scroll edge can page instead. Never over Grid's
   * scrolling lanes: they scroll through people, and reaching the last must not move the date.
   */
  get edgeSwipeAvailable(): boolean {
    return (
      this._host.canSwipeDates() && this._host.scrollsSideways() && !this._host.dayLanesScroll()
    );
  }

  /** Whether a swipe turns the day from its date or the card's heading, over lanes that scroll. */
  get headSwipeAvailable(): boolean {
    return this._host.canSwipeDates() && this._host.dayLanesScroll();
  }

  /**
   * Whether a swipe turns the page as the card stands, wherever it started: asked as the finger
   * lifts and again as the page it turned to arrives.
   *
   * @param edge - Whether it took over at a horizontal scroll edge
   * @returns True where it does
   */
  private _mayTurn(edge = false): boolean {
    return edge ? this.edgeSwipeAvailable : this.swipeAvailable || this.headSwipeAvailable;
  }

  /**
   * Whether a swipe that starts on a path of elements may turn the page: anywhere on a card that
   * swipes, and over scrolling lanes anywhere but on them.
   *
   * @param path - The elements the press fell on, innermost first
   * @returns True where it may
   */
  swipesFrom(path: ReadonlyArray<EventTarget>): boolean {
    if (this.swipeAvailable) return true;
    if (!this.headSwipeAvailable) return false;
    const over = path.find(
      (each) =>
        each instanceof Element &&
        each.matches('.grid-head, .grid-band-lanes, .grid-allday-row, .content-container'),
    ) as Element | undefined;
    return over === undefined || !over.matches('.grid-band-lanes, .content-container');
  }

  readonly edgeSecondContact = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch' && ev.pointerId !== this._host.activePointerId())
      this._host.endGesture();
  };

  clearEdgeSwipe(): void {
    if (!this.edgeSwipe) return;
    this.edgeSwipe = null;
    window.removeEventListener('pointerdown', this.edgeSecondContact, true);
  }

  /**
   * Whether a press may end as a swipe that pages: a touch or a pen, on a card that can page,
   * away from the screen's edges. A mouse never swipes: it has the
   * arrows, and a drag with it selects text. The edges belong to the host's own swipes
   * (`SWIPE_EDGE_GUARD`).
   *
   * @param ev - The pointer-down
   * @returns Whether the gesture it starts may page
   */
  swipeStartsAt(ev: PointerEvent): boolean {
    if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return false;
    if (!this._host.canSwipeDates()) return false;

    const guard = Constants.UI.SWIPE_EDGE_GUARD;
    const width = window.innerWidth;
    return ev.clientX >= guard && (!(width > 0) || ev.clientX <= width - guard);
  }

  /**
   * Which way a swipe pages once its finger lifts: far enough sideways
   * (`SWIPE_MIN_DISTANCE`), and mostly sideways (`SWIPE_MIN_SLOPE_RATIO`).
   *
   * A finger moving left turns to the next page, as a page of a book turns, and right to the
   * previous one. Reading right to left, the days run the other way and so does the swipe,
   * as the arrows do: the direction is the card's own, the authority its `:dir(rtl)` rules
   * follow too.
   *
   * @param deltaX - Horizontal travel from pointer-down to pointer-up, positive to the right
   * @param deltaY - Vertical travel, positive downward
   * @returns `1` forward, `-1` back, `0` for a gesture that does not page
   */
  private _swipeDirection(deltaX: number, deltaY: number): -1 | 0 | 1 {
    const across = Math.abs(deltaX);
    if (across < Constants.UI.SWIPE_MIN_DISTANCE) return 0;
    if (across < Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaY)) return 0;

    return deltaX < 0 !== this._host.cardRightToLeft() ? 1 : -1;
  }

  /**
   * Ends a gesture that moved and could swipe: pages the card through the arrows' own path,
   * when it went far enough and mostly sideways, and remembers the page asked for so its days
   * slide in from the side the finger came from once they are drawn (`syncSwipeArrival`).
   *
   * @param deltaX - Horizontal travel from pointer-down to pointer-up, positive to the right
   * @param deltaY - Vertical travel, positive downward
   * @param edge - Whether the swipe took over at a horizontal scroll edge
   */
  swipeEnded(deltaX: number, deltaY: number, edge: boolean): void {
    const direction = this._swipeDirection(deltaX, deltaY);
    // Asked again rather than trusted from pointer-down: the configuration or the layout may
    // have taken swiping away while the finger was down.
    if (direction === 0 || !this._mayTurn(edge)) return;

    Logger.debug(`Swipe pages ${direction > 0 ? 'forward' : 'back'}`);
    if (!this._host.turnPage(direction) || prefersReducedMotion()) return;
    this.swipeArrival = {
      page: this._host.pageRequested(),
      from: deltaX < 0 ? 1 : -1,
      ...(edge && { edge: true }),
    };
  }

  /**
   * Lets the days follow a swipe's finger while it moves mostly sideways: with resistance and
   * no further than `SWIPE_NUDGE_MAX`, a hint at the page to come rather than a drag of this
   * one. Back where they belong once the finger turns mostly vertical, and never under
   * `prefers-reduced-motion`.
   *
   * The offset is written straight onto the content container's style, which no render binds,
   * and only while a swipe is under way: a transform left standing would make the container a
   * containing block and a stacking context for everything drawn in it.
   *
   * @param deltaX - Horizontal travel from pointer-down, positive to the right
   * @param deltaY - Vertical travel, positive downward
   */
  nudgeSwipe(deltaX: number, deltaY: number): void {
    const sideways = Math.abs(deltaX) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaY);
    let nudge = this._swipeNudge;
    if (!nudge) {
      if (!sideways || prefersReducedMotion()) return;
      const element = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
      if (!element) return;
      this.bodyArrival = undefined;
      this.swipeMotion?.cancel();
      this.swipeMotion = null;
      nudge = this._swipeNudge = { element, offset: 0 };
    }

    const offset = sideways ? resistedSwipeOffset(deltaX) : 0;
    if (offset === nudge.offset) return;
    nudge.offset = offset;
    if (offset === 0) {
      clearInlineTransform(nudge.element);
    } else {
      nudge.element.style.transform = `translateX(${offset.toFixed(1)}px)`;
    }
  }

  /** Springs the days a swipe moved back to where they belong, as its gesture ends. */
  springBackSwipe(): void {
    const nudge = this._swipeNudge;
    if (!nudge) return;
    this._swipeNudge = null;
    clearInlineTransform(nudge.element);
    if (nudge.offset === 0) return;

    const { element, offset } = nudge;
    this.swipeMotion?.cancel();
    this.swipeMotion = null;
    if (typeof element.animate !== 'function' || prefersReducedMotion()) return;
    const motion = element.animate(
      [{ transform: `translateX(${offset.toFixed(1)}px)` }, { transform: 'translateX(0)' }],
      { duration: Constants.TIMING.SWIPE_SPRING_BACK, easing: 'ease-out' },
    );
    motion.finished?.catch(() => undefined);
    this.swipeMotion = motion;
    for (const running of element.getAnimations?.() ?? []) {
      if ((running as Partial<CSSTransition>).transitionProperty === 'opacity') running.cancel();
    }
  }

  /**
   * Slides in the page a swipe or a step asked for once its days are drawn: at once for a page
   * already loaded, after its events arrive for one that is not.
   * A page asked for any other way since, by the arrows, the picker, home or another swipe,
   * takes the arrival with it (`PagesController.requestPage`), and so does the card ceasing to swipe.
   *
   * A page already loaded is drawn in the update straight after the finger lifts, before the
   * days have sprung back, and the arrival takes over from the spring-back. That is the turn of
   * a page rather than a jump: the days that followed the finger are gone by then, and the new
   * ones come in from the other side.
   *
   * Through the Web Animations API, so nothing is added to the card's DOM or attributes: the
   * observers that refit the grid when its structure changes see nothing.
   */
  syncSwipeArrival(): void {
    const arrival = this.swipeArrival;
    if (!arrival) return;
    // A page the arrows asked for slides in wherever they do, a crammed grid's included.
    if (arrival.step ? this._host.isBeingEdited() : !this._mayTurn(arrival.edge)) {
      this.swipeArrival = null;
      return;
    }
    if (this._host.pageShown() !== arrival.page || this._host.isInitialLoad()) return;

    this.swipeArrival = null;
    const element = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!element) return;

    const offset =
      arrival.from *
      (arrival.step ? Constants.UI.STEP_ARRIVAL_OFFSET : Constants.UI.SWIPE_ARRIVAL_OFFSET);
    this._play(arrive(element, offset));
  }

  /**
   * What stands under the toolbar's row now: read before a change, it says afterwards what is new. Null
   * on a card not drawn yet, as one at full size that opens on a day.
   */
  get body(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>(BODY) ?? null;
  }

  /** Whether a change of view is on its way in, its first frame still to come included. */
  get moves(): boolean {
    const state = this.swipeMotion?.playState;
    return state === 'running' || state === 'paused';
  }

  /**
   * What moves for a change of view, the one rule for every change: all of what stands under the
   * toolbar's row where another part took its place, as to or from To-do or as the lists beside the
   * calendar come or go, and the days alone where it is the one that stood there.
   *
   * @param stood - What stood there before the change
   * @returns What moves, if the card draws any of it
   */
  private _arriving(stood: Element | null): HTMLElement | null {
    const { body } = this;
    return body !== stood
      ? body
      : this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  /** Has a motion take the place of whatever still plays or waits. */
  private _play(motion: Animation | undefined): void {
    this.swipeArrival = null;
    this.swipeMotion?.cancel();
    this.swipeMotion = motion ?? null;
  }

  /**
   * Has the next draw arrive (`_arriving`). Asked for before it is drawn, and by a second press before
   * that as well, which moves what the first changed.
   *
   * @param side - The side it comes from, or undefined to fade in place
   * @param whole - Whether the lists beside the days are new as well, though they stay
   */
  queueBodyArrival(side?: SwitchSide, whole = false): void {
    this.swipeArrival = null;
    const { stood } = this.bodyArrival ?? { stood: this.body };
    this.bodyArrival = { side, stood, whole };
  }

  /** Plays before the paint of the new layout, without replaying on its later data updates. */
  syncBodyArrival(): boolean {
    const arrival = this.bodyArrival;
    if (!arrival) return false;
    this.bodyArrival = undefined;
    if (this._host.isBeingEdited()) return false;
    const pane = this._arriving(arrival.whole ? null : arrival.stood);
    if (!pane) return false;
    this._play(arriveFrom(pane, arrival.side));
    return true;
  }

  /**
   * Plays the step into a day or out of one, over the days just drawn, the lists beside them with it
   * where they came or went (`_arriving`).
   *
   * @param into - Whether a day was opened
   * @param at - Where in the days, or null for the middle
   * @param stood - What stood under the toolbar's row before (`body`)
   */
  playStep(into: boolean, at: StepPlace | null, stood: Element | null): void {
    this.bodyArrival = undefined;
    if (this._host.isBeingEdited()) return;
    const pane = this._arriving(stood);
    if (!pane) return;
    const motion = step(pane, into, at && this.body !== stood ? this._placeIn(pane, at) : at);
    this._play(motion);
    this._step = motion ?? null;
    if (!motion) return;
    // What measures between two draws, as a font that arrives does, measures again at rest.
    const rest = () => {
      if (this._step === motion) this._step = null;
      // Chromium keeps an avatar's letter as it laid it out while scaled, until its place is written again.
      for (const letter of pane.querySelectorAll('svg text')) {
        letter.setAttribute('y', letter.getAttribute('y') ?? '');
      }
      this._host.measureAgain();
    };
    motion.finished?.then(rest, rest);
  }

  /** A place in the days as it lies in what moves now, which stands elsewhere on the card. */
  private _placeIn(pane: HTMLElement, { x, y, days }: StepPlace): { x: number; y: number } {
    const card = this._host.renderRoot().querySelector('ha-card')!.getBoundingClientRect();
    const now = pane.getBoundingClientRect();
    const within = (at: number, size: number) => Math.round(Math.min(Math.max(at, 0), size));
    return {
      x: within(x + days.left - (now.left - card.left), now.width),
      y: within(y + days.top - (now.top - card.top), now.height),
    };
  }

  /**
   * Runs what measures, a draw above all, with a step held where it ends, so everything has its own size
   * and place, and lets the step go on from where it was. No frame is painted in between.
   *
   * @param run - What measures
   */
  atRest(run: () => void): void {
    const motion = this._step;
    const at =
      motion?.playState === 'running' || motion?.playState === 'paused' ? motion.currentTime : null;
    if (!motion || at === null) return run();
    motion.currentTime = Constants.TIMING.STEP;
    try {
      run();
    } finally {
      if (motion.playState !== 'idle') motion.currentTime = at;
    }
  }

  /**
   * Fades in the form a month just took as the sidebar beside it opened or closed
   * (`_reconcileLeft`). The column's slide already moves the calendar, so the new form fades
   * in place, from the first frame that paints it (backlog item 607).
   */
  syncFormFade(): void {
    if (!this.formFade) return;
    this.formFade = false;
    const element = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!element || this._host.isBeingEdited()) return;
    this._play(arrive(element));
  }
}
