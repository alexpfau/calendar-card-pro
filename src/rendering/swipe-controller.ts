/**
 * Swiping the card to another page: where a swipe may start, its nudge under the finger, its spring
 * back, and the short slide a page, a view or a body beside the sidebar arrives with. The week over a
 * single day takes a finger on it itself (`week-slide.ts`).
 */

import { MotionOwner, type MotionTicket } from './motion-ticket';
import * as Constants from '../config/constants';
import type * as Types from '../config/types';
import * as ScrollEdge from '../interaction/scroll-edge';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { movesWithout } from '../utils/moving';
import { type SwitchSide, arrive, arriveFrom } from '../utils/switch-motion';

/** What stands under the toolbar's row: To-do, the calendar beside its lists, or the days alone. */
const BODY = 'ha-card > :is(.todo-view, .todo-dock, .content-container)';

/** The days alone. */
const DAYS = '.content-container';

/** Where the card's title starts, in from the card's inline start and top edges. */
interface TitlePlace {
  readonly start: number;
  readonly top: number;
}

/** What stood before a change of view, which says afterwards what of it is new. */
export interface Stood {
  /** What stood under the toolbar's row; none on a card not drawn yet, as at full size on a day. */
  readonly body: Element | null;
  readonly title: TitlePlace | null;
}

/** Motions that play as one, each on a part of what moves. */
interface Motion {
  readonly playState: AnimationPlayState;
  currentTime: Animation['currentTime'];
  readonly finished: Promise<unknown> | undefined;
  cancel(): void;
}

/**
 * Has motions begun together be read, held and ended as one.
 *
 * @param motions - The motions, all of the same length
 * @returns Them as one, or null without any
 */
function together(motions: ReadonlyArray<Animation>): Motion | null {
  const [first] = motions;
  if (motions.length < 2) return first ?? null;
  return {
    get playState() {
      return first.playState;
    },
    get currentTime() {
      return first.currentTime;
    },
    set currentTime(at) {
      for (const motion of motions) motion.currentTime = at;
    },
    get finished() {
      return Promise.all(motions.map((motion) => motion.finished));
    },
    cancel: () => {
      for (const motion of motions) motion.cancel();
    },
  };
}

/**
 * Reads the card with a motion held where it ends, so everything has its own size and place, and lets
 * the motion go on from where it was. No frame is painted in between.
 *
 * @param motion - The motion, if one plays or waits
 * @param read - What reads
 * @returns What was read
 */
function atEnd<T>(motion: Motion | null, read: () => T): T {
  const at =
    motion?.playState === 'running' || motion?.playState === 'paused' ? motion.currentTime : null;
  if (!motion || at === null) return read();
  // The longest of them; past its end a shorter one is at rest as well.
  motion.currentTime = Constants.TIMING.SWIPE_ARRIVAL;
  try {
    return read();
  } finally {
    if (motion.playState !== 'idle') motion.currentTime = at;
  }
}

/**
 * Everything of a part of the card but one element in it, in as few pieces as hold none of it.
 *
 * @param whole - The part of the card
 * @param still - What is left out
 * @returns The pieces
 */
function around(whole: HTMLElement, still: HTMLElement): HTMLElement[] {
  const parts: HTMLElement[] = [];
  for (let at = still; at !== whole; at = at.parentElement!) {
    for (const each of at.parentElement!.children) {
      if (each !== at) parts.push(each as HTMLElement);
    }
  }
  return parts;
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

/** Draws an element that far to the side, or up or down, or where it belongs. */
function shift(element: HTMLElement, offset: number, axis: 'X' | 'Y' = 'X'): void {
  if (offset === 0) clearInlineTransform(element);
  else element.style.transform = `translate${axis}(${offset.toFixed(1)}px)`;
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

/** Days asked for that slide in once they are drawn. */
export interface Arrival {
  readonly page: string | null;
  /**
   * The side they come from: `1` from the right, `-1` from the left. Physical rather than logical: a
   * swipe's come from where the finger came from, in either reading direction.
   */
  readonly from: -1 | 1;
  /** Whether a press asked for them, and not a swipe. */
  readonly step?: true;
  /** Whether the swipe took over at a horizontal scroll edge. */
  readonly edge?: true;
  /** Whether they go up and down, as the view scrolls: `1` from below, `-1` from above. */
  readonly down?: boolean;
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
  isInitialLoad(): boolean;
  pageRequested(): string | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  scrollsSideways(): boolean;
  /** Whether Grid's days slide under the finger themselves, and so have no edge to turn at. */
  gridSlides(): boolean;
  /** Turns to the next page or the one before; whether it turned. */
  turnPage(direction: -1 | 1): boolean;
  effectiveView(): Types.EffectiveView;
  /** Whether what is drawn has a turn of its own, which no finger sideways can take along. */
  turnsAlone(): boolean;
  /** Turns that as its arrow does. */
  turnByArrow(direction: -1 | 1): void;
  /** Has the page that way at hand, as a stroke is about to turn there (`PagesController.readAhead`). */
  readAhead(direction: -1 | 1): void;
  /** Whether a finger up or down on its weeks turns it too (`MonthController.swipesDown`). */
  monthSwipesDown(): boolean;
  /** The days just drawn come in from the side, as the week over a single one does where it is another. */
  daysArrive(): void;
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
  get pointerSwipeable(): boolean {
    return this._isSwipeable;
  }
  set pointerSwipeable(swipeable: boolean) {
    this._isSwipeable = swipeable;
    this._downAt = performance.now();
    this._readsAhead = false;
  }
  private _isSwipeable = false;
  private _downAt = 0;
  private _readsAhead = false;
  /**
   * Whether that press began on a month's weeks that a finger up or down turns as well. Decided at
   * pointer-down, and lost for the rest of the stroke once the card stops turning that way.
   */
  get pointerSwipesDown(): boolean {
    return this._swipesDown;
  }
  set pointerSwipesDown(down: boolean) {
    this._swipesDown = down;
    this._strokeAxis = null;
  }
  private _swipesDown = false;
  /** The axis a stroke on such weeks took once it went far enough to tell, which it keeps to its end. */
  private _strokeAxis: 'X' | 'Y' | null = null;
  edgeSwipe: {
    edges: ReturnType<typeof ScrollEdge.scrollEdges>;
    direction: -1 | 0 | 1;
  } | null = null;

  /**
   * The content container the active swipe nudges, while its days follow the finger, and the
   * offset last written. Written straight onto its style, which no render binds.
   */
  private _swipeNudge: {
    readonly element: HTMLElement;
    readonly ticket: MotionTicket;
    offset: number;
    /** Which way it is moved: sideways, or up and down on a month a finger turns that way too. */
    axis: 'X' | 'Y';
  } | null = null;

  /** The motion last started on the content container: a spring-back or an arrival. */
  private _swipeMotion: Motion | null = null;

  readonly motionOwner = new MotionOwner();

  /**
   * Ends whatever moves or waits to, as another view comes in (`Relay`): an arrival, a spring-back or a
   * change of view.
   */
  retire(): void {
    this._begun = null;
    this.bodyArrival = undefined;
    this.swipeArrival = null;
    this.formFade = false;
    this.stopMotion();
  }

  /** Ends what moves as the card leaves the page, is edited or is laid out anew. */
  stopMotion(): void {
    this._endFade();
    this.motionOwner.stop();
  }

  /** What fades in beside whatever else moves, until the next motion begins. */
  private _fades: ReadonlyArray<Animation | undefined> = [];

  private _endFade(): void {
    for (const fade of this._fades) fade?.cancel();
    this._fades = [];
  }

  /**
   * Fades something in where it stands, as a day's events once they are loaded.
   *
   * @param elements - What fades in
   */
  fadeIn(elements: ReadonlyArray<HTMLElement>): void {
    this._endFade();
    this._fades = elements.map((element) => arrive(element));
  }

  private _begins<T>(run: (ticket: MotionTicket) => T): T {
    this._endFade();
    return this.motionOwner.wrap(run, () => {
      const motion = this._swipeMotion;
      this._swipeMotion = null;
      motion?.cancel();
    });
  }

  /** The change of view last begun, what moves in it, and how it begins again (`syncPieces`). */
  private _begun: {
    readonly motion: Motion;
    readonly parts: ReadonlyArray<HTMLElement>;
    readonly pieces: () => ReadonlyArray<HTMLElement>;
    readonly again: () => void;
  } | null = null;

  /** The page a swipe or a step asked for, until it is drawn. */
  swipeArrival: Arrival | null = null;
  /**
   * What the next draw has arrive: the side it comes from, none for a fade in place, and what stood
   * as it was asked for (`_arriving`); `whole` where all under the toolbar's row is new though it still
   * stands.
   */
  bodyArrival?: { side?: SwitchSide; stood: Stood; whole: boolean };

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
      this._host.canSwipeDates() &&
      this._host.scrollsSideways() &&
      !this._host.dayLanesScroll() &&
      !this._host.gridSlides()
    );
  }

  /**
   * Whether a swipe turns the page only from around the days: from the card's heading over days that slide
   * under a finger themselves, and from a day's date too over lanes that scroll.
   */
  get headSwipeAvailable(): boolean {
    return this._host.canSwipeDates() && (this._host.dayLanesScroll() || this._host.gridSlides());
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
   * swipes, and over scrolling lanes or days that slide anywhere but on them.
   *
   * @param path - The elements the press fell on, innermost first
   * @returns True where it may
   */
  swipesFrom(path: ReadonlyArray<EventTarget>): boolean {
    if (this.swipeAvailable) return true;
    if (!this.headSwipeAvailable) return false;
    const onDays = (each: EventTarget) => each instanceof Element && each.matches(DAYS);
    if (this._host.gridSlides()) return !path.some(onDays);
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
    this._lockAxis(deltaX, deltaY);
    const axis = this._strokeAxis;
    // Up turns to the next month, as it comes from below, and down to the one before.
    if (axis !== 'X' && this._isUpright(deltaX, deltaY)) {
      return Math.abs(deltaY) < Constants.UI.SWIPE_MIN_DISTANCE ? 0 : deltaY < 0 ? 1 : -1;
    }
    if (axis === 'Y') return 0;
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
    if (this._host.turnsAlone()) {
      this._host.turnByArrow(direction);
      return;
    }
    if (!this._host.turnPage(direction) || prefersReducedMotion()) return;
    this.swipeArrival = {
      page: this._host.pageRequested(),
      from: deltaX < 0 ? 1 : -1,
      ...(edge && { edge: true }),
    };
  }

  /**
   * Whether a stroke goes up or down, on weeks a finger turns that way as well: as far beyond sideways
   * as a swipe has to be beyond upright, so a slanted one is neither.
   */
  private _isUpright(deltaX: number, deltaY: number): boolean {
    // Asked again on every move and at the lift: the mode or the card's height may have changed under
    // the finger, and a card that no longer turns up or down doesn't for the rest of the stroke.
    if (this._swipesDown && !this._host.monthSwipesDown()) this._swipesDown = false;
    return (
      this._swipesDown && Math.abs(deltaY) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaX)
    );
  }

  /**
   * Fixes the axis of a stroke on weeks that turn both ways, once it has gone `SWIPE_AXIS_LOCK` and
   * clearly one way: a stroke that bends afterwards keeps to it, in its nudge and at the lift.
   */
  private _lockAxis(deltaX: number, deltaY: number): void {
    if (this._strokeAxis || !this._swipesDown) return;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < Constants.UI.SWIPE_AXIS_LOCK) return;
    const ratio = Constants.UI.SWIPE_MIN_SLOPE_RATIO;
    if (Math.abs(deltaX) >= ratio * Math.abs(deltaY)) this._strokeAxis = 'X';
    else if (this._isUpright(deltaX, deltaY)) this._strokeAxis = 'Y';
  }

  /**
   * Whether a press may turn a month up or down: one on its weeks, where a finger that way turns them.
   *
   * @param path - The elements the press fell on, innermost first
   * @returns True where it may
   */
  swipesDownFrom(path: ReadonlyArray<EventTarget>): boolean {
    return (
      this._host.monthSwipesDown() &&
      path.some((each) => each instanceof Element && each.matches('.month-container'))
    );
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
    // Keep a retired nudge until the finger lifts, so another move of the same press can't take
    // ownership back from the transition that interrupted it.
    if (this._host.turnsAlone()) {
      this._flicks(deltaX, deltaY);
      return;
    }
    let nudge = this._swipeNudge;
    if (this._host.isBeingEdited() || (nudge && this.motionOwner.current !== nudge.ticket)) return;
    this._lockAxis(deltaX, deltaY);
    const locked = this._strokeAxis;
    const sideways =
      locked !== 'Y' && Math.abs(deltaX) >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(deltaY);
    const upright = !sideways && locked !== 'X' && this._isUpright(deltaX, deltaY);
    if (!nudge) {
      if ((!sideways && !upright) || prefersReducedMotion()) return;
      const element = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
      if (!element) return;
      this.bodyArrival = undefined;
      nudge = this.motionOwner.wrap(
        (ticket) => (this._swipeNudge = { element, ticket, offset: 0, axis: 'X' }),
        () => {
          if (nudge && nudge.offset !== 0) shift(element, 0);
        },
      );
    }

    const axis = upright ? 'Y' : 'X';
    const offset = sideways
      ? resistedSwipeOffset(deltaX)
      : upright
        ? resistedSwipeOffset(deltaY)
        : 0;
    if (offset === nudge.offset && (offset === 0 || axis === nudge.axis)) return;
    nudge.offset = offset;
    if (offset !== 0) nudge.axis = axis;
    shift(nudge.element, offset, nudge.axis);
  }

  /**
   * Turns what has a turn of its own as soon as a flick is clear, and not again in the same touch. Nothing of
   * it follows the finger, as a month goes up or down while that goes sideways: a slower one is waited for to
   * lift, and may still be taken back.
   */
  private _flicks(deltaX: number, deltaY: number): void {
    if (!this.pointerSwipeable) return;
    const [across, along] = [deltaX, deltaY].map(Math.abs);
    if (!this._swipesDown && along > across && along > Constants.UI.SWIPE_AXIS_LOCK) {
      // It scrolls, whatever it does next.
      this.pointerSwipeable = false;
      return;
    }
    this._lockAxis(deltaX, deltaY);
    const isAcross = this._swipesDown
      ? this._strokeAxis === 'X'
      : across >= Constants.UI.SWIPE_AXIS_LOCK &&
        across >= Constants.UI.SWIPE_MIN_SLOPE_RATIO * along;
    // Loaded only once it is no stroke that scrolls.
    if (!this._readsAhead && (isAcross || this._strokeAxis === 'Y')) {
      this._readsAhead = true;
      const isOn = isAcross ? deltaX < 0 !== this._host.cardRightToLeft() : deltaY < 0;
      this._host.readAhead(isOn ? 1 : -1);
    }
    if (performance.now() - this._downAt > Constants.TIMING.FLICK) return;
    if (this._swipeDirection(deltaX, deltaY) === 0) return;
    this.pointerSwipeable = false;
    this._keepsStroke();
    this.swipeEnded(deltaX, deltaY, false);
  }

  /**
   * Has nothing else in the card hear the rest of a stroke that turned it before the finger lifts: to what
   * scrolls there, its next move would be a hand that takes the list from where the turn leads.
   */
  private _keepsStroke(): void {
    this._kept?.abort();
    const kept = (this._kept = new AbortController());
    const root = this._host.renderRoot();
    const options = { capture: true, passive: true, signal: kept.signal };
    root.addEventListener('touchmove', (ev) => ev.stopPropagation(), options);
    // Until no finger is left: one that lifts says nothing of the one that turned. Its own end may go unheard,
    // its day gone with the page, but not the next press.
    const ends = (ev: Event): void => {
      const { isPrimary, touches } = ev as PointerEvent & TouchEvent;
      if (ev.type === 'pointerdown' ? isPrimary : touches.length === 0) kept.abort();
    };
    for (const type of ['touchend', 'touchcancel', 'pointerdown']) {
      window.addEventListener(type, ends, options);
    }
  }

  private _kept?: AbortController;

  /** Lets go of the window as the card leaves the page. */
  release(): void {
    this._kept?.abort();
  }

  /** Springs the days a swipe moved back to where they belong, as its gesture ends. */
  springBackSwipe(): void {
    const nudge = this._swipeNudge;
    if (!nudge) return;
    this._swipeNudge = null;
    if (this.motionOwner.current !== nudge.ticket) return;
    const { element, offset, axis } = nudge;
    if (offset === 0 || this._host.isBeingEdited()) {
      this.motionOwner.end(nudge.ticket);
      return;
    }

    const motion = this._begins(() => {
      if (typeof element.animate !== 'function' || prefersReducedMotion()) return null;
      const motion = movesWithout(element, () =>
        element.animate(
          [
            { transform: `translate${axis}(${offset.toFixed(1)}px)` },
            { transform: `translate${axis}(0)` },
          ],
          { duration: Constants.TIMING.SWIPE_SPRING_BACK, easing: 'ease-out' },
        ),
      );
      motion.finished?.catch(() => undefined);
      return (this._swipeMotion = motion);
    });
    if (!motion) return;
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
   * Days that slide are there by themselves.
   *
   * Through the Web Animations API, so nothing is added to the card's DOM or attributes: the
   * observers that refit the grid when its structure changes see nothing.
   */
  syncSwipeArrival(): void {
    const arrival = this.swipeArrival;
    // A month that turns is its own to slide in (`MonthController.syncTurn`).
    if (!arrival || (arrival.down && this._host.effectiveView() === 'month')) return;
    // A page the arrows asked for slides in wherever they do, a crammed grid's included.
    if (arrival.step ? this._host.isBeingEdited() : !this._mayTurn(arrival.edge)) {
      this.swipeArrival = null;
      return;
    }
    if (this._host.pageShown() !== arrival.page || this._host.isInitialLoad()) return;

    this.swipeArrival = null;
    const root = this._host.renderRoot();
    const element = root.querySelector<HTMLElement>('.content-container');
    if (!element) return;

    const offset =
      arrival.from *
      (arrival.step ? Constants.UI.STEP_ARRIVAL_OFFSET : Constants.UI.SWIPE_ARRIVAL_OFFSET);
    this._play([element], (part) => arrive(part, offset, arrival.down ? 'Y' : 'X'));
    this._host.daysArrive();
  }

  /** What stands under the toolbar's row now, if the card is drawn. */
  private get _body(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>(BODY) ?? null;
  }

  /** The card's title as it is drawn now, over the heading or alone. */
  private get _title(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.card-header') ?? null;
  }

  /** What stands now: read before a change, it says afterwards what is new. */
  get stands(): Stood {
    const title = this._title;
    return { body: this._body, title: atEnd(this._swipeMotion, () => this._placeOf(title)) };
  }

  /** Where the title starts on the card. How it wraps from there is not its place. */
  private _placeOf(title: HTMLElement | null): TitlePlace | null {
    const card = title?.closest('ha-card');
    if (!title || !card) return null;
    const on = card.getBoundingClientRect();
    const own = title.getBoundingClientRect();
    const rtl = getComputedStyle(card).direction === 'rtl';
    return { start: rtl ? on.right - own.right : own.left - on.left, top: own.top - on.top };
  }

  /** Whether a change of view is on its way in, its first frame still to come included. */
  get moves(): boolean {
    const state = this._swipeMotion?.playState;
    return state === 'running' || state === 'paused';
  }

  /**
   * What moves for a change of view, the one rule for every change: all of what stands under the
   * toolbar's row where another part took its place, as to or from To-do or as the lists beside the
   * calendar come or go, and the days alone where it is the one that stood there.
   *
   * @param stood - What stood there before the change, or null where all of it is new
   * @returns What moves, if the card draws any of it
   */
  private _arriving(stood: Element | null): HTMLElement | null {
    const { _body: body } = this;
    return body !== stood
      ? body
      : this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  /**
   * The pieces a change of view moves in: all of what moves as one, or everything around the title
   * where that is drawn in it and starts where it did. Words that were there already stand still; in
   * another place they are as new as the heading under them, and come with it.
   *
   * @param stood - What stood before the change
   * @param whole - What moves
   * @returns The pieces
   */
  private _pieces(stood: Stood, whole: HTMLElement): HTMLElement[] {
    const now = this._title;
    if (!stood.title || !now || !whole.contains(now)) return [whole];
    const { start, top } = this._placeOf(now)!;
    const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
    return near(start, stood.title.start) && near(top, stood.title.top)
      ? around(whole, now)
      : [whole];
  }

  /**
   * Begins a change of view over what is drawn now.
   *
   * @param stood - What stood before it
   * @param all - Whether all under the toolbar's row is new, though it still stands
   * @param play - Plays it on one piece of what moves
   * @param again - Begins it once more, where a draw before its first frame changes the pieces
   * @returns What moves, and the motion, or null where none plays
   */
  private _begin(
    stood: Stood,
    all: boolean,
    play: (part: HTMLElement) => Animation | undefined,
    again: () => void,
  ): { whole: HTMLElement; motion: Motion } | null {
    const moving = () => this._arriving(all ? null : stood.body);
    const whole = moving();
    if (!whole) return null;
    let parts: HTMLElement[] = [];
    const motion = this._begins(() => {
      parts = this._pieces(stood, whole);
      return this._playParts(parts, play);
    });
    if (!motion) return null;
    const pieces = () => {
      const now = moving();
      return now ? this._pieces(stood, now) : [];
    };
    this._begun = { motion, parts, pieces, again };
    return { whole, motion };
  }

  /**
   * Begins a change of view again where a draw before its first frame changed what moves in it: To-do
   * drops its rail there on a card too low for it, and the title with that starts somewhere else.
   */
  syncPieces(): void {
    const begun = this._begun;
    if (!begun) return;
    if (begun.motion !== this._swipeMotion || begun.motion.playState !== 'paused') {
      this._begun = null;
      return;
    }
    const pieces = atEnd(begun.motion, begun.pieces);
    const { parts } = begun;
    if (pieces.length === parts.length && pieces.every((part, at) => part === parts[at])) return;
    begun.again();
  }

  /**
   * Has a motion take the place of whatever still plays or waits.
   *
   * @param parts - What moves, in the pieces it moves in
   * @param play - Plays it on one of them
   * @returns The motion, or null where none plays
   */
  private _play(
    parts: ReadonlyArray<HTMLElement>,
    play: (part: HTMLElement) => Animation | undefined,
  ): Motion | null {
    return this._begins(() => this._playParts(parts, play));
  }

  private _playParts(
    parts: ReadonlyArray<HTMLElement>,
    play: (part: HTMLElement) => Animation | undefined,
  ): Motion | null {
    this.swipeArrival = null;
    const motions = parts.map(play);
    return (this._swipeMotion = together(motions.filter((motion) => motion !== undefined)));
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
    const { stood } = this.bodyArrival ?? { stood: this.stands };
    this.bodyArrival = { side, stood, whole };
  }

  /** Plays before the paint of the new layout, without replaying on its later data updates. */
  syncBodyArrival(): boolean {
    const arrival = this.bodyArrival;
    if (!arrival) return false;
    this.bodyArrival = undefined;
    if (this._host.isBeingEdited()) return false;
    const { side, stood, whole } = arrival;
    const begin = (): boolean =>
      this._begin(stood, whole, (part) => arriveFrom(part, side), begin) !== null;
    return begin();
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
    this._play([element], (part) => arrive(part));
  }
}
