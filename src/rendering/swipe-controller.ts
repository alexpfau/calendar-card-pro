/**
 * Swiping the card to another page: where a swipe may start, its nudge under the finger, its spring
 * back, and the short slide a page, a view or a body beside the sidebar arrives with. The week over a
 * single day goes along where it turns (`week-slide.ts`).
 */

import { type GapAt, GapMotion, gapGround, newGapLayer } from './gap-motion';
import { MotionOwner, type MotionTicket } from './motion-ticket';
import type { StepClaim } from './owed-step';
import type { WeekSlide } from './week-slide';
import { type NativeYearRoute, YearAperture, type YearRoute } from './year-aperture';
import * as Constants from '../config/constants';
import * as ScrollEdge from '../interaction/scroll-edge';
import * as Logger from '../utils/logger';
import { prefersReducedMotion } from '../utils/media';
import { type SwitchSide, arrive, arriveFrom, step } from '../utils/switch-motion';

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
  motion.currentTime = Constants.TIMING.STEP;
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

/** A place in the days, in their own pixels, and where the days stood on the card as it was read. */
export interface StepPlace {
  readonly x: number;
  readonly y: number;
  readonly days: { readonly left: number; readonly top: number };
}

/**
 * A point of what moves in one of its parts, so all of them grow out of the same one.
 *
 * @param part - The part
 * @param whole - What moves
 * @param at - The point, in the whole's own pixels, or null for its middle
 * @returns The point in the part's own pixels, which may lie outside it
 */
function pointIn(
  part: HTMLElement,
  whole: HTMLElement,
  at: { readonly x: number; readonly y: number } | null,
): { x: number; y: number } {
  const { left, top, width, height } = whole.getBoundingClientRect();
  const own = part.getBoundingClientRect();
  const { x, y } = at ?? { x: width / 2, y: height / 2 };
  return { x: Math.round(left + x - own.left), y: Math.round(top + y - own.top) };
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
  /** Draws the card again, with everything it measures of what is drawn. */
  measureAgain(): void;
  isInitialLoad(): boolean;
  pageRequested(): string | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  scrollsSideways(): boolean;
  /** Whether Grid's days slide under the finger themselves, and so have no edge to turn at. */
  gridSlides(): boolean;
  /** Which way those days came to the page just drawn, as they slid there: 0 where they did not. */
  gridCame(): -1 | 0 | 1;
  /** The name of a month in the year drawn. */
  yearNameOf(first: Date): HTMLElement | undefined;
  monthDaysIn(box: HTMLElement, top: number, bottom: number): Iterable<HTMLElement>;
  /** Has the rows over Grid's hours stay at its top now, if they do (`ScrollController.pinNow`). */
  pinHead(): void;
  /** Whether the week over an opened day stays drawn (`WeekRow.shown`). */
  weekShown(): boolean;
  /** Hides a day's tile wherever it is drawn, now and in every draw, while a gap paints it. */
  holdTile(key: string): void;
  /** Shows it again, where the hold is still that day's. */
  releaseTile(key: string): void;
  /** Turns to the next page or the one before; whether it turned. */
  turnPage(direction: -1 | 1): boolean;
  /** Whether a month turns by sliding up or down, whatever turns it (`MonthController.turnsDown`). */
  monthTurnsDown(): boolean;
  /** Whether a finger up or down on its weeks turns it too (`MonthController.swipesDown`). */
  monthSwipesDown(): boolean;
  /** The week over a single day, which turns with it. */
  weekSlide(): WeekSlide;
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
   * offset last written, with the week over it while that goes along. Written straight onto their
   * styles, which no render binds.
   */
  private _swipeNudge: {
    readonly element: HTMLElement;
    readonly ticket: MotionTicket;
    offset: number;
    /** Which way it is moved: sideways, or up and down on a month a finger turns that way too. */
    axis: 'X' | 'Y';
    week: HTMLElement | null;
  } | null = null;

  /** The motion last started on the content container, and the week over it: a spring-back or an arrival. */
  private _swipeMotion: Motion | null = null;

  readonly motionOwner = new MotionOwner(() => this._host.measureAgain());

  private _owed: StepClaim | null = null;
  private _draw: { readonly before: number; through: number } | null = null;

  private readonly _gap = new GapMotion(
    {
      renderRoot: () => this._host.renderRoot(),
      yearNameOf: (first) => this._host.yearNameOf(first),
      pinHead: () => this._host.pinHead(),
      weekShown: () => this._host.weekShown(),
      holdTile: (key) => this._host.holdTile(key),
      releaseTile: (key) => this._host.releaseTile(key),
    },
    this.motionOwner,
  );

  private readonly _aperture = new YearAperture(
    {
      root: () => {
        const root = this._host.renderRoot();
        return root instanceof ShadowRoot ? root : undefined;
      },
      name: (first) => this._host.yearNameOf(first),
      days: (box, top, bottom) => this._host.monthDaysIn(box, top, bottom),
      layer: newGapLayer,
      stable: gapGround,
    },
    this.motionOwner,
  );

  /** Decides the Year leg before a route change can cancel its existing owner. */
  requestYearRoute(route: YearRoute, eligible: boolean): void {
    const admitted = !this.moves && !this._gap.runs;
    this._retire();
    if (!eligible || this._host.isBeingEdited()) {
      this._aperture.left();
      return;
    }
    this._aperture.request(route, admitted);
  }

  /**
   * Ends whatever moved before a Year route, its effects and what it holds, so none of it plays on
   * over Year: a step back from a day still under way, an arrival, or a month apart around a day.
   */
  private _retire(): void {
    this._begun = null;
    this.bodyArrival = undefined;
    this.swipeArrival = null;
    this._columnsGo = null;
    this.forgetStep();
    this._step?.cancel();
    this._step = null;
    const owner = this.motionOwner;
    const ticket = owner.current;
    if (ticket?.leg === 'legacy') owner.end(ticket);
    // A Year shot's own admission decides whether it is reversed or superseded.
    else if (ticket && ticket.leg !== 'year-month') owner.cancel(ticket, 'superseded');
    owner.dropDetached();
  }

  /** Supplies the fitted native layout, or clears its eligibility if the card is elsewhere. */
  yearRouteDrawn(endpoint: NativeYearRoute | undefined): void {
    if (endpoint && !this._host.isBeingEdited()) {
      this._aperture.drawn(endpoint);
    } else this._aperture.left();
  }

  /** What the next draw waits for, a frame at most: a month on its way apart. */
  get gapHeld(): Promise<void> | null {
    return this._gap.handedOver;
  }

  /** Keeps the draw's own arrivals below the owed step, as before legacy ticketing. */
  draw(run: () => void): void {
    const before = this.motionOwner.revision;
    this._draw = { before, through: before };
    try {
      run();
    } finally {
      this._draw = null;
    }
  }

  /** Claims the step even when there is no gap, or the gap declined to open. */
  claimStep(into: boolean, gap?: GapAt): StepClaim {
    const ticket = gap && this.startGap(into, gap) ? this.motionOwner.current : null;
    return (this._owed = { revision: this.motionOwner.revision, ticket });
  }

  /** Has a month open around a day, or close, before the card draws that. */
  startGap(into: boolean, at: GapAt): boolean {
    if (this._host.isBeingEdited()) return false;
    this._aperture.left();
    this.swipeArrival = null;
    this.bodyArrival = undefined;
    return this.motionOwner.wrap(
      (ticket) => this._gap.start(ticket, into, at),
      () => this._gap.release(),
      !into && at.kind === 'columns' ? () => this._gap.interruptedGridOpening() : undefined,
    );
  }

  /** A route admission replaces pending page and body arrivals. */
  clearArrivals(): void {
    this.swipeArrival = null;
    this.bodyArrival = undefined;
    this.formFade = false;
  }

  /** Handles immediate card-wide changes without routing them through a retired step. */
  stopMotion(reason: 'disconnect' | 'edit' | 'layout' | 'hidden' | 'reduced-motion'): void {
    if (reason === 'disconnect' || reason === 'edit') this.forgetStep();
    const owner = this.motionOwner;
    const ticket = owner.current;
    if (ticket) {
      if (reason === 'disconnect' || reason === 'edit') owner.cancel(ticket, reason);
      else if (reason === 'layout' || ticket.leg !== 'legacy') owner.land(ticket, reason);
    }
    owner.dropDetached();
    // And a tile a legacy gap gave up on, left shrinking on the card, which no ticket holds.
    this._gap.dropDetached();
  }

  /** Takes back an owed step when its requested route no longer survives. */
  forgetStep(): void {
    this._owed = null;
  }

  private _legacy<T>(run: (ticket: MotionTicket) => T, arriving = false): T {
    const before = this.motionOwner.revision;
    const result = this.motionOwner.wrap(run, () => {
      const motion = this._swipeMotion;
      this._swipeMotion = null;
      motion?.cancel();
    });
    const draw = this._draw;
    if (arriving && draw?.through === before) draw.through = this.motionOwner.revision;
    return result;
  }

  /**
   * Has several days of Grid give way to one, or come back, with the next draw, as a mode picked does.
   *
   * @param into - Whether one day comes
   * @returns Whether it began
   */
  startColumns(into: boolean): boolean {
    this._columnsGo = this.startGap(into, { kind: 'columns' }) ? this.motionOwner.current : null;
    return this._columnsGo !== null;
  }

  /**
   * After every draw, once the days stand and are scrolled where they will be: has several days and one
   * change places, or ends a gap whose place has moved since.
   */
  syncGap(): void {
    if (!this._columnsGo) {
      this._gap.check();
      return;
    }
    const ticket = this._columnsGo;
    this._columnsGo = null;
    this._gap.goOn(ticket);
  }

  /** Ends a gap whose place has moved, as the card may have another width. */
  checkGap(): void {
    this._gap.check();
    this._aperture.check();
  }

  /** Takes a step back without ending a replacement. */
  dropStep(claim: StepClaim): void {
    if (this._owed === claim) this._owed = null;
    const { ticket } = claim;
    if (!ticket) return;
    if (ticket.leg === 'legacy') this.motionOwner.end(ticket);
    else this.motionOwner.cancel(ticket, 'superseded');
  }

  /** Lets go of the year kept for the way back out of a month. */
  forgetGap(): void {
    this._gap.forget();
    this._aperture.left();
  }

  /** Whether the next draw is the one a change between several days and one waits for. */
  private _columnsGo: MotionTicket | null = null;

  /** The step into what was opened or out of it while it plays (`playStep`). */
  private _step: Motion | null = null;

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
    // Read before the turn, which may draw another mode.
    const down = this._host.monthTurnsDown();
    const direction = this._swipeDirection(deltaX, deltaY);
    // Asked again rather than trusted from pointer-down: the configuration or the layout may
    // have taken swiping away while the finger was down.
    if (direction === 0 || !this._mayTurn(edge)) return;

    Logger.debug(`Swipe pages ${direction > 0 ? 'forward' : 'back'}`);
    if (!this._host.turnPage(direction) || prefersReducedMotion()) return;
    // A month comes in from below or above, whichever way the finger went.
    this.swipeArrival = {
      page: this._host.pageRequested(),
      from: down ? direction : deltaX < 0 ? 1 : -1,
      ...(edge && { edge: true }),
      ...(down && { down: true }),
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
        (ticket) => (this._swipeNudge = { element, ticket, offset: 0, axis: 'X', week: null }),
        () => {
          if (!nudge || nudge.offset === 0) return;
          shift(element, 0);
          if (nudge.week) shift(nudge.week, 0);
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
    if (nudge.axis === 'Y') {
      if (nudge.week) shift(nudge.week, 0);
      nudge.week = null;
      return;
    }
    const forward = offset < 0 !== this._host.cardRightToLeft();
    const week = offset === 0 ? null : this._host.weekSlide().turnsToo(forward ? 1 : -1);
    if (nudge.week && nudge.week !== week) shift(nudge.week, 0);
    if (week) shift(week, offset);
    nudge.week = week;
  }

  /** Springs the days a swipe moved back to where they belong, as its gesture ends. */
  springBackSwipe(): void {
    const nudge = this._swipeNudge;
    if (!nudge) return;
    this._swipeNudge = null;
    if (this.motionOwner.current !== nudge.ticket) return;
    const { element, offset, axis, week } = nudge;
    const moved = week ? [element, week] : [element];
    if (offset === 0 || this._host.isBeingEdited()) {
      this.motionOwner.end(nudge.ticket);
      return;
    }

    const motion = this._legacy(() => {
      if (typeof element.animate !== 'function' || prefersReducedMotion()) return null;
      const motions = moved.map((part) =>
        part.animate(
          [
            { transform: `translate${axis}(${offset.toFixed(1)}px)` },
            { transform: `translate${axis}(0)` },
          ],
          { duration: Constants.TIMING.SWIPE_SPRING_BACK, easing: 'ease-out' },
        ),
      );
      for (const each of motions) each.finished?.catch(() => undefined);
      return (this._swipeMotion = together(motions));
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
   * Days that slide are there by themselves, and only the week over one of them comes in after it.
   *
   * Through the Web Animations API, so nothing is added to the card's DOM or attributes: the
   * observers that refit the grid when its structure changes see nothing.
   */
  syncSwipeArrival(): void {
    if (this.motionOwner.current?.leg === 'month-day') {
      this.swipeArrival = null;
      return;
    }
    const arrival = this.swipeArrival;
    const came = this._host.gridCame();
    if (!arrival) {
      const week = came === 0 ? [] : this._host.weekSlide().arrivesToo;
      const from =
        (this._host.cardRightToLeft() ? -came : came) * Constants.UI.SWIPE_ARRIVAL_OFFSET;
      if (week.length > 0) this._play(week, (part) => arrive(part, from, 'X'));
      return;
    }
    // A page the arrows asked for slides in wherever they do, a crammed grid's included.
    if (arrival.step ? this._host.isBeingEdited() : !this._mayTurn(arrival.edge)) {
      this.swipeArrival = null;
      return;
    }
    if (this._host.pageShown() !== arrival.page || this._host.isInitialLoad()) return;

    this.swipeArrival = null;
    const root = this._host.renderRoot();
    // Weeks that scroll slide there by themselves, up or down (`MonthTrack`). The list beside a small
    // month's fades in place meanwhile: moved as well, it would cost a slow tablet frames.
    if (arrival.down && root.querySelector('.month-track')) {
      const list = root.querySelector<HTMLElement>('.month-days');
      if (list) this._play([list], (part) => arrive(part));
      return;
    }
    const element = root.querySelector<HTMLElement>('.content-container');
    if (!element) return;

    const offset =
      arrival.from *
      (arrival.step ? Constants.UI.STEP_ARRIVAL_OFFSET : Constants.UI.SWIPE_ARRIVAL_OFFSET);
    const parts = [element, ...this._host.weekSlide().arrivesToo];
    this._play(parts, (part) => arrive(part, offset, arrival.down ? 'Y' : 'X'));
  }

  /** What stands under the toolbar's row now, if the card is drawn. */
  private get _body(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>(BODY) ?? null;
  }

  /** The card's title as it is drawn now, over the heading or alone. */
  private get _title(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.card-header') ?? null;
  }

  /**
   * The middle of something in the days, or the nearest place in them where it lies outside. A line as
   * wide as its list has its words at its start.
   *
   * @param element - It
   * @returns The place, or null where either has no box
   */
  stepPlace(element: HTMLElement): StepPlace | null {
    const days = this._host.renderRoot()?.querySelector<HTMLElement>(DAYS);
    return days ? atEnd(this._swipeMotion, () => this._placeInDays(days, element)) : null;
  }

  private _placeInDays(days: HTMLElement, element: HTMLElement): StepPlace | null {
    const area = days.getBoundingClientRect();
    const card = days.closest('ha-card')?.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    if (area.width <= 0 || box.width <= 0) return null;
    const within = (at: number, size: number) => Math.round(Math.min(Math.max(at, 0), size));
    const inset = Math.min(box.width / 2, Constants.UI.STEP_WORDS);
    const x = this._host.cardRightToLeft() ? box.right - inset : box.left + inset;
    return {
      x: within(x - area.left, area.width),
      y: within((box.top + box.bottom) / 2 - area.top, area.height),
      days: { left: area.left - (card?.left ?? 0), top: area.top - (card?.top ?? 0) },
    };
  }

  /** What stands now: read before a change, it says afterwards what is new. */
  get stands(): Stood {
    const title = this._title;
    return { body: this._body, title: atEnd(this._swipeMotion, () => this._placeOf(title)) };
  }

  /**
   * What stands as a step is asked for. A change of view still at its first frame is over with that: a
   * draw before the step plays begins it no more.
   */
  standsNow(): Stood {
    this._begun = null;
    return this.stands;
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
    return this._gap.runs || state === 'running' || state === 'paused';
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
    play: (part: HTMLElement, whole: HTMLElement) => Animation | undefined,
    again: () => void,
    arriving = false,
  ): { whole: HTMLElement; motion: Motion } | null {
    const moving = () => this._arriving(all ? null : stood.body);
    const whole = moving();
    if (!whole) return null;
    let parts: HTMLElement[] = [];
    const motion = this._legacy(() => {
      parts = this._pieces(stood, whole);
      return this._playParts(parts, (part) => play(part, whole));
    }, arriving);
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
    return this._legacy(() => this._playParts(parts, play), true);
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
    this._columnsGo = null;
    const { stood } = this.bodyArrival ?? { stood: this.stands };
    this.bodyArrival = { side, stood, whole };
  }

  /** Plays before the paint of the new layout, without replaying on its later data updates. */
  syncBodyArrival(): boolean {
    if (this.motionOwner.current?.leg === 'month-day') {
      this.bodyArrival = undefined;
      return false;
    }
    if (this._columnsGo) return true;
    const arrival = this.bodyArrival;
    if (!arrival) return false;
    this.bodyArrival = undefined;
    if (this._host.isBeingEdited()) return false;
    const { side, stood, whole } = arrival;
    const begin = (): boolean =>
      this._begin(stood, whole, (part) => arriveFrom(part, side), begin, true) !== null;
    return begin();
  }

  /**
   * Plays the step into what was opened in the card, a day or a month out of Year, or back out of it,
   * over the days just drawn, the lists beside them with it where they came or went (`_arriving`).
   *
   * @param into - Whether it was opened
   * @param at - Where in the days, or null for the middle
   * @param stood - What stood before (`stands`)
   * @param claim - The ownership recorded when this step was asked for
   */
  playStep(into: boolean, at: StepPlace | null, stood: Stood, claim: StepClaim): void {
    if (this._owed !== claim) return;
    this._owed = null;
    const { ticket, revision } = claim;
    const now = this.motionOwner.revision;
    const draw = this._draw;
    if (revision !== now && !(revision === draw?.before && now === draw.through)) return;
    this.bodyArrival = undefined;
    if (this._host.isBeingEdited()) return;
    if (ticket?.step === 'motion' || (ticket && this._gap.goOn(ticket))) return;
    this._playStep(into, at, stood);
  }

  private _playStep(into: boolean, at: StepPlace | null, stood: Stood): void {
    const begun = this._begin(
      stood,
      false,
      (part, whole) => {
        const within = at && this._body !== stood.body ? this._placeIn(whole, at) : at;
        return step(part, into, part === whole ? within : pointIn(part, whole, within));
      },
      () => this._playStep(into, at, stood),
    );
    this._step = begun?.motion ?? null;
    if (!begun) return;
    const { whole: pane, motion } = begun;
    const stepTicket = this.motionOwner.current;
    // What measures between two draws, as a font that arrives does, measures again at rest.
    const rest = () => {
      if (this._step === motion) this._step = null;
      if (this.motionOwner.current !== stepTicket) return;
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
    atEnd(this._step, run);
  }

  /**
   * Fades in the form a month just took as the sidebar beside it opened or closed
   * (`_reconcileLeft`). The column's slide already moves the calendar, so the new form fades
   * in place, from the first frame that paints it (backlog item 607).
   */
  syncFormFade(): void {
    if (!this.formFade) return;
    this.formFade = false;
    if (this.motionOwner.current?.leg === 'month-day') return;
    const element = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!element || this._host.isBeingEdited()) return;
    this._play([element], (part) => arrive(part));
  }
}
