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
 * - **A scroll** wakes what it leads to, more than a window ahead and further the faster it goes, one card a
 *   frame, and in the frame the browser tells of it what is in view. So a jump is never seen without its card.
 * - **Anything else that brings it near**, such as a card above that got shorter, is heard from the browser
 *   (`IntersectionObserver`), at the same distance.
 * - **A draw** wakes its card first, so nothing is measured without boxes, and its height is the one its
 *   content has. It rests again after. One the passing time alone asks for, a clock or an event's end, is
 *   put off (`FarCard.putsOff`), as all of them at each full minute had Safari's page stand for 200 ms:
 *   until nobody scrolls, one card after the other, or until the card wakes before that. Another day isn't.
 * - **A window of another height** has each measured again, one after the other, as a card's height may go
 *   by it. A font that loads wakes them all.
 * - **Tab, or a search in the page,** wakes them all for a while: both go through what has boxes.
 * - **A screen reader** does too, until the next scroll by hand. It has what it comes to scrolled into view,
 *   and that is one scroll no finger, pointer, wheel or key made, with none right after it. Until the first
 *   of those it is among the cards near the window, which are whole. And whatever order it goes in, a card at
 *   rest has its heading and an element of its name at its end to come to, which wakes it like any scroll.
 * - **Printed,** they all have their boxes.
 *
 * A page with one card has no listener, no timer and no observer here. Nor has Firefox, which scrolls a page
 * of many as well as one of few. Chromium puts all of a page's layers together anew for a scroll in a card,
 * 260 ms for seventeen cards.
 */

import { computedPx } from '../utils/content-box';
import { ANEW, BOXED, RESTS } from '../utils/rests';

/** What its height is kept in. */
const HEIGHT = '--calendar-card-rest-height';

/** How far out of the window a card has its boxes, and how far out it gives them up, in windows. */
const WAKES_WITHIN = 1.25;
const RESTS_BEYOND = 1.5;

/**
 * How long a scroll is taken to go on for at the speed it has, in ms. A card takes 20 to 50 ms to have its boxes back, so one has them at a time and early: several in one frame are a frame a
 * fling shows nothing in.
 */
const AHEAD = 600;

/** Not one that is this near the window by the next step, which has its boxes at once. */
const MAY_WAIT = 0.1;

/** What the time between two steps is taken for at least and at most: the first has been a while. */
const STEP = [16, 200] as const;

/**
 * A page goes on being scrolled: most who flick once do again. So in the pause after a scroll those further on
 * that way have their boxes back as well, this many windows out, one after the other, while nobody waits for a
 * frame.
 */
const PAUSE = 100;
const WAITING = 3.5;

/**
 * How long after the last scroll of the page, and after a draw, it is looked over for cards to rest, and how far
 * apart two of them begin to.
 */
const SCROLLED = 1500;
const SETTLED = 400;
const ONE_BY_ONE = 60;

/**
 * In a scroll that goes on and on, one left this many windows behind rests, and how long until the next. None
 * does at more windows a second than that: a fling has no time for it, and often comes back.
 */
const LEFT_BEHIND = 2;
const WHILE_SCROLLING = 120;
const SLOWLY = 2;

/**
 * While nobody scrolls, one card at rest at a time draws what the time changed on it: how far apart two of them
 * are, and how long the page has to have stood still. Each takes Safari some 60 ms, a third of that to wake.
 */
const CATCHES_UP = 1500;
const STOOD_STILL = 1000;

/** How long they all keep their boxes for somebody who goes through the page other than by hand. */
const LOOKED_THROUGH = 5 * 60_000;

/** How long after a finger, a wheel or a key a scroll is its doing, and after one of those scrolls the next. */
const BY_HAND = 1000;
const GOES_ON = 500;

/**
 * How long after a scroll of nobody's hand none comes that goes on with it, and of how many at most a screen
 * reader's is. More are a scroll bar that is dragged, which Safari tells the page nothing else of.
 */
const ON_ITS_OWN = 150;
const AT_MOST = 3;

/** Whether a page scrolls better for it, and a card can be told of whatever brings it near. */
const pays = (): boolean =>
  typeof IntersectionObserver !== 'undefined' && !CSS.supports('-moz-appearance', 'none');

/** What the text in a card is set in: in its body, and in a title, which may have a size of its own. */
const typeOf = (frame: HTMLElement): string =>
  [':scope > :not(.header-container)', '.event-title']
    .map((which) => {
      const item = frame.querySelector(which);
      const type = item && getComputedStyle(item);
      return [type?.font, type?.letterSpacing, type?.wordSpacing, type?.direction].join();
    })
    .join() + document.documentElement.lang;

/** What a card tells of itself. */
export interface FarCardHost {
  /** The card, and what it draws everything in. */
  card(): HTMLElement;
  frame(): HTMLElement | null;
  /** Whether it has to keep its boxes: edited, on its way, or with focus in it. */
  keepsBoxes(): boolean;
  /** What a screen reader calls it. */
  name(): string;
}

interface Away {
  readonly now: number;
  readonly next: number;
  readonly soon: number;
  readonly speed: number;
  readonly side: -1 | 0 | 1;
}

/** A card's part in it. */
export class FarCard {
  constructor(private readonly _host: FarCardHost) {}

  private _frame: HTMLElement | null = null;
  private _width = 0;
  private _height = 0;
  /** Which of the page's sizes its height is of. */
  private _of = 0;
  /** What its text is set in, which changes what fits at the same size. */
  private _type = '';
  /** What was scrolled in it, and to where. */
  private _scrolled: ReadonlyArray<readonly [Element, number, number]> = [];
  /** Where its top was when last asked, and when that was, which tells how fast a scroll goes. */
  private _top?: number;
  private _asked = 0;
  /** The draws the passing time asked for since it came to rest. */
  private readonly _owed = new Set<() => void>();
  /** The minute of the first of them. */
  since = 0;
  /** When it was last drawn. */
  private _drawn = -Infinity;
  /** Its name at its end, for a screen reader to come to. */
  private _end: HTMLElement | null = null;
  /** Whether it is as wide as what is in it, as in a container that goes by its content. */
  private _isContentWide = false;

  /** Whether its body has no boxes. */
  get rests(): boolean {
    return this._frame !== null;
  }

  join(): void {
    if (pays()) page.add(this);
  }

  leave(): void {
    page.remove(this);
    this._end?.remove();
    this._end = null;
    this._isContentWide = false;
  }

  /** Puts in what it ends with for a screen reader, before it ever rests: an element is no news while it does. */
  prepare(): void {
    const root = this._host.frame()?.parentNode;
    if (this._end || !root) return;
    this._end = document.createElement('span');
    this._end.hidden = true;
    // Its name goes in here as it rests, which what watches the card's text then hears nothing of.
    this._end.attachShadow({ mode: 'open' });
    // Where the card ends, and no larger than it takes to be scrolled to.
    this._end.style.cssText =
      'position:absolute;width:1px;height:1px;margin-top:-1px;overflow:hidden;clip-path:inset(50%)';
    root.append(this._end);
  }

  /** Takes its name away again, once whoever came to it has gone on. */
  unname(): void {
    if (this._end && !this.rests) this._end.hidden = true;
  }

  /** It draws, and what that has measured comes in the frames after. */
  draws(): void {
    this._drawn = performance.now();
    this._owed.clear();
  }

  /**
   * Puts off a draw the passing time alone asks for, where its body has no boxes.
   *
   * @param draw - Asks for it, once however often the same function is put off
   * @returns Whether it does
   */
  putsOff(draw: () => void): boolean {
    if (!this.rests) return false;
    if (this._owed.size === 0) this.since = Math.floor(Date.now() / 60_000);
    this._owed.add(draw);
    page.putOff();
    return true;
  }

  /** Whether it is at rest and the time changed something on it. */
  get isBehind(): boolean {
    return this.rests && this._owed.size > 0;
  }

  /** Whether it has its boxes and not yet what the time changed on it. */
  get owes(): boolean {
    return !this.rests && this._owed.size > 0;
  }

  /** Draws what was put off. */
  catchUp(): void {
    const owed = [...this._owed];
    this._owed.clear();
    for (const draw of owed) draw();
  }

  /** It is done with an update, which may have drawn nothing, and may rest again. */
  drawn(): void {
    if (page.isSeveral) this.prepare();
    page.look();
  }

  /** Whether all a draw has measured in the frames after it has been, which is cheaper than as it wakes. */
  get isSettled(): boolean {
    return performance.now() - this._drawn >= SETTLED;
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

  /**
   * Gives the body its boxes back, before anything is measured in it.
   *
   * @param isReached - Whether a screen reader may be at its end, which then stays until it goes on
   */
  wake(isReached = false): void {
    if (this.rises(isReached)) this.restore();
  }

  /**
   * The first half of waking, which reads nothing, so that several have their boxes in one layout.
   *
   * @param isReached - As for `wake`
   * @returns Whether it was at rest, and is to be restored
   */
  rises(isReached = false): boolean {
    const frame = this._frame;
    if (!frame) return false;
    this._frame = null;
    frame.removeAttribute(RESTS);
    frame.style.removeProperty(HEIGHT);
    if (!isReached) this.unname();
    page.woke(this._host.card());
    return true;
  }

  /** The second: what was scrolled in it is where it was, and what waited to measure it does. */
  restore(): void {
    // Safari has some of them back short of where they were, by what it lays out first.
    for (const [item, top, left] of this._scrolled) {
      if (item.scrollTop !== top) item.scrollTop = top;
      if (item.scrollLeft !== left) item.scrollLeft = left;
    }
    this._scrolled = [];
    const frame = this._host.frame();
    if (frame && typeOf(frame) !== this._type) frame.setAttribute(ANEW, '');
    frame?.dispatchEvent(new Event(BOXED));
    if (this.owes) page.catchUp();
  }

  /** Gives them up, where nothing keeps it from that. */
  rest(): void {
    const frame = this._host.frame();
    if (this.rests || !frame || this._isContentWide || this._host.keepsBoxes()) return;
    const { height } = getComputedStyle(frame);
    if (!(computedPx(height) > 0)) return;
    frame.removeAttribute(ANEW);
    this._type = typeOf(frame);
    const box = this._host.card().getBoundingClientRect();
    [this._width, this._height, this._of] = [box.width, box.height, page.size];
    this._frame = frame;
    this._scrolled = [...frame.querySelectorAll('*')]
      .map((item) => [item, item.scrollTop, item.scrollLeft] as const)
      .filter(([, top, left]) => top !== 0 || left !== 0);
    // A browser names a height to fewer digits than it lays out by, and rounds what it is given down.
    frame.style.setProperty(HEIGHT, `calc(${height} + 0.005px)`);
    frame.setAttribute(RESTS, '');
    if (Math.abs(this._host.card().getBoundingClientRect().width - this._width) > 0.5) {
      this._isContentWide = true;
      this.wake();
      return;
    }
    if (this._end) {
      this._end.shadowRoot!.textContent = this._host.name();
      this._end.hidden = false;
    }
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
   * @returns In windows, 0 for in view: now, a step on, and as far ahead as is looked. And how fast it goes down,
   *   in windows a second, and on which side of the window it is: 1 for under it, -1 for over it
   */
  away(): Away {
    const { top, bottom } = this._host.card().getBoundingClientRect();
    const high = window.innerHeight || 1;
    const now = performance.now();
    const ms = Math.min(STEP[1], Math.max(STEP[0], now - this._asked));
    const step = top - (this._top ?? top);
    [this._top, this._asked] = [top, now];
    const after = (by: number) =>
      Math.max(0, Math.min(top, top + by) - high, -Math.max(bottom, bottom + by)) / high;
    return {
      now: after(0),
      next: after(step),
      soon: after((step * AHEAD) / ms),
      speed: Math.abs(step) > 0.5 ? (step * 1000) / ms / high : 0,
      side: top > high ? 1 : bottom < 0 ? -1 : 0,
    };
  }
}

/** The cards on the page. */
class Page {
  private readonly _cards = new Set<FarCard>();
  private _listens: AbortController | null = null;
  private _heard = new WeakSet<Node>();
  private readonly _followed = new WeakSet<Node>();
  private _near: IntersectionObserver | null = null;
  private _timer?: ReturnType<typeof setTimeout>;
  /** Until when somebody goes through the page: by key, and with a screen reader. */
  private _lookedThrough = 0;
  private _readUntil = 0;
  private _restedAt = 0;
  private _paused?: ReturnType<typeof setTimeout>;
  private _idle?: ReturnType<typeof setTimeout>;
  private _movedAt = -Infinity;
  private _isPrinted = false;
  /** Whether a finger or a button is down, and until when a scroll is a hand's. */
  private _isTouched = false;
  private _isPressed = false;
  private _handUntil = 0;
  /** How many scrolls of nobody's hand came one right after the other. */
  private _inARow = 0;
  private _alone?: ReturnType<typeof setTimeout>;
  /** Counts the window's sizes. */
  size = 0;

  add(card: FarCard): void {
    // What was put off as it left the page.
    card.catchUp();
    this._cards.add(card);
    if (this._cards.size < 2) return;
    if (!this._listens) {
      this._listens = new AbortController();
      this._heard = new WeakSet();
      const { signal } = this._listens;
      const all = { capture: true, passive: true, signal };
      window.addEventListener('keydown', this._key, all);
      for (const type of ['wheel', 'keydown']) window.addEventListener(type, this._hand, all);
      // The last of them for a scroll bar let go of, which not every browser says.
      for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'pointermove']) {
        window.addEventListener(type, this._pointer as EventListener, all);
      }
      for (const type of ['touchstart', 'touchend', 'touchcancel']) {
        window.addEventListener(type, this._finger as EventListener, all);
      }
      window.addEventListener('resize', this._resized, { passive: true, signal });
      window.addEventListener('beforeprint', this._printed, { signal });
      window.addEventListener('afterprint', this._printed, { signal });
      // Every card measures its text anew then.
      document.fonts?.addEventListener?.('loadingdone', this._wakeAll, { signal });
    }
    for (const each of this._cards) {
      each.prepare();
      this._hear(each);
    }
    this.look();
  }

  remove(card: FarCard): void {
    card.wake();
    this._cards.delete(card);
    if (this._cards.size > 1 || !this._listens) return;
    for (const each of this._cards) {
      each.wake();
      each.catchUp();
    }
    this._listens.abort();
    this._listens = null;
    this._near?.disconnect();
    this._near = null;
    clearTimeout(this._timer);
    clearTimeout(this._alone);
    clearTimeout(this._paused);
    clearTimeout(this._idle);
    this._timer = this._paused = this._idle = undefined;
    this._lookedThrough = this._readUntil = this._handUntil = this._inARow = 0;
    this._isPrinted = this._isTouched = this._isPressed = false;
    this._movedAt = -Infinity;
  }

  get isSeveral(): boolean {
    return this._listens !== null;
  }

  /** Has those awake draw what the time changed on them, unless a scroll goes on, which does in its pause. */
  catchUp(): void {
    if (this._listens) this._paused ??= setTimeout(this._wakeOn, 0, 0);
  }

  /** One at rest has put a draw off: it is made while nobody scrolls. */
  putOff(): void {
    this._idle ??= setTimeout(this._catchUpIdle, CATCHES_UP);
  }

  /** Whether a finger is on the page, or anything in the window was scrolled less than this long ago. */
  private _isBusy(still: number): boolean {
    return this._isTouched || this._isPressed || performance.now() - this._movedAt < still;
  }

  /**
   * Wakes the next one the time has changed something on, if the page stands still, and has it draw a moment
   * later, so that nothing takes the page for long. It rests again as after any draw. The nearest goes first,
   * but for those left over from the minute before: on a page of many a minute isn't enough for all of them.
   */
  private readonly _catchUpIdle = (): void => {
    this._idle = undefined;
    const [next] = [...this._cards]
      .filter((card) => card.isBehind || card.owes)
      .map((card) => ({ card, ...card.away() }))
      .sort((one, other) => one.card.since - other.card.since || one.now - other.now);
    // In a tab nobody sees the clocks stand still, and set out again with it.
    if (!next || document.hidden) return;
    if (!this._isBusy(STOOD_STILL) && this._paused === undefined) {
      this._paused = setTimeout(this._wakeOn, ONE_BY_ONE, 0);
      next.card.wake();
    }
    this.putOff();
  };

  /** Looks the page over once it has settled. */
  look(after = SETTLED): void {
    if (!this._listens || this._timer !== undefined) return;
    this._timer = setTimeout(this._settle, after);
  }

  rested(card: HTMLElement): void {
    this._near ??= new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this._wakeNear(true);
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
    const now = (this._movedAt = performance.now());
    const isHeld = this._isTouched || this._isPressed || now < this._handUntil;
    const speed = this._wakeNear(false, !isHeld);
    clearTimeout(this._alone);
    if (isHeld) {
      this._handUntil = Math.max(this._handUntil, now + GOES_ON);
      this._inARow = this._readUntil = 0;
    } else if (speed) {
      this._inARow++;
      this._alone = setTimeout(this._wasAlone, ON_ITS_OWN);
    }
    if (speed && Math.abs(speed) < SLOWLY && now - this._restedAt > WHILE_SCROLLING) {
      this._restOne(LEFT_BEHIND, Math.sign(speed));
    }
    if (!speed) return;
    clearTimeout(this._paused);
    this._paused = setTimeout(this._wakeOn, PAUSE, -Math.sign(speed));
  };

  /**
   * Wakes the next one on the side the page went to, and then the one after, each once those awake have drawn
   * what the time changed on them, all in view at once. None rests until the last of them is done, or the two
   * would go on and on with the same cards. Under a finger, or while a list is scrolled, those out of view are
   * left for when the page stands still.
   */
  private readonly _wakeOn = (side: number): void => {
    const cards = [...this._cards]
      .map((card) => ({ card, ...card.away() }))
      .sort((one, other) => one.now - other.now);
    const isBusy = this._isBusy(ONE_BY_ONE);
    const owing = cards.filter(({ card }) => card.owes);
    const due = owing.filter(({ now }, index) => now === 0 || (index === 0 && !isBusy));
    const next = cards.find((each) => each.card.rests && each.side === side && each.now < WAITING);
    for (const { card } of due) card.catchUp();
    if (due.length === 0) next?.card.wake();
    if (due.length > 0 || next) {
      this._paused = setTimeout(this._wakeOn, ONE_BY_ONE, side);
      return;
    }
    this._paused = undefined;
    // After a scroll only once that is a while ago. Else it goes on as it was about to.
    if (side !== 0) {
      clearTimeout(this._timer);
      this._timer = undefined;
    }
    this.look(SCROLLED);
  };

  /**
   * In a scroll, has what is in view by the next step draw what the time changed on it, and else the next one
   * to come there, in a step no card woke in, so that no frame has the work of both.
   */
  private _catchUpAhead(cards: ReadonlyArray<Away & { card: FarCard }>, hasWoken: boolean): void {
    const owing = cards
      .filter(({ card }) => card.owes)
      .sort((one, other) => one.soon - other.soon || one.now - other.now);
    const due = owing.filter(({ next }) => next < MAY_WAIT);
    for (const { card } of due.length > 0 || hasWoken ? due : owing.slice(0, 1)) card.catchUp();
  }

  private readonly _wasAlone = (): void => {
    const isRead = this._inARow <= AT_MOST;
    this._inARow = 0;
    if (!isRead) return;
    this._readUntil = Date.now() + LOOKED_THROUGH;
    this._wakeAll();
  };

  /**
   * Wakes the cards a scroll leads to, the next one first, and those that can wait in its next steps.
   *
   * @param all - Whether none waits
   * @param isRead - Whether it may be a screen reader's, which has come to what is in view
   * @returns How fast the cards go down, in windows a second, 0 where none moved
   */
  private _wakeNear(all = false, isRead = false): number {
    const cards = [...this._cards].map((card) => ({ card, ...card.away() }));
    const speed = cards.find((card) => card.speed !== 0)?.speed ?? 0;
    // A reader that had come to one's end has gone on.
    if (speed && !all) for (const { card } of cards) card.unname();
    const near = cards
      .filter(({ card, soon }) => card.rests && soon < WAKES_WITHIN)
      .sort((one, other) => one.now - other.now);
    const waking = near
      .filter(({ next }, index) => all || index === 0 || next < MAY_WAIT)
      .filter(({ card, now }) => card.rises(isRead && now === 0));
    for (const { card } of waking) card.restore();
    if (!all && speed) this._catchUpAhead(cards, waking.length > 0);
    return speed;
  }

  private readonly _settle = (): void => {
    this._timer = undefined;
    // The page is looked over again once the last one is awake.
    if (this._paused !== undefined) return;
    const left = this._goneThrough - Date.now();
    if (left > 0) {
      this.look(left);
      return;
    }
    if (this._isPrinted) return;
    this._wakeNear(true);
    const dated = [...this._cards].find((card) => card.isDated);
    if (dated) {
      dated.wake();
      dated.rest();
      this.look(ONE_BY_ONE);
      return;
    }
    if (this._restOne(RESTS_BEYOND)) this.look(ONE_BY_ONE);
    else if ([...this._cards].some((card) => !card.isSettled)) this.look();
  };

  /** Until when somebody goes through the page one way or the other. */
  private get _goneThrough(): number {
    return Math.max(this._lookedThrough, this._readUntil);
  }

  /**
   * Has one card rest, the furthest first, so that no frame has the work of them all.
   *
   * @param beyond - Only one further out than that
   * @param step - Which way the cards go in a scroll, 1 for down, which leaves those behind that are on that side
   * @returns Whether one does
   */
  private _restOne(beyond: number, step = 0): boolean {
    if (this._isPrinted || this._goneThrough > Date.now()) return false;
    const far = [...this._cards]
      .filter((card) => !card.rests && card.isSettled)
      .map((card) => ({ card, ...card.away() }))
      .filter(({ now, side }) => now > beyond && (!step || side === step))
      .sort((one, other) => other.now - one.now);
    for (const { card } of far) {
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

  private readonly _hand = (event: Event): void => {
    const now = performance.now();
    this._handUntil = now + BY_HAND;
    // A key may be Tab, which has them all drawn at once.
    if (event.type !== 'keydown') this._movedAt = now;
    for (const root of event.composedPath()) {
      if (!(root instanceof ShadowRoot) || this._followed.has(root)) continue;
      this._followed.add(root);
      // Without the signal, which would keep what a dialog was in: it hears nothing once the cards are gone.
      root.addEventListener('scroll', this._stirred, { capture: true, passive: true });
    }
  };

  /** Something was scrolled that may move no card, as a list in one. One out of view only comes back to its place. */
  private readonly _stirred = ({ target }: Event): void => {
    if (!this._listens) return;
    const box = target instanceof Element && target.getBoundingClientRect();
    if (box && box.bottom > 0 && box.top < window.innerHeight) this._movedAt = performance.now();
  };

  private readonly _pointer = (event: PointerEvent): void => {
    const { type, buttons } = event;
    if (type === 'pointermove' && (!this._isPressed || buttons > 0)) return;
    this._isPressed = type === 'pointerdown';
    this._hand(event);
  };

  private readonly _finger = (event: TouchEvent): void => {
    this._isTouched = event.touches.length > 0;
    this._hand(event);
  };

  private readonly _printed = ({ type }: Event): void => {
    this._isPrinted = type === 'beforeprint';
    this._wakeAll();
    if (this._isPrinted) for (const card of this._cards) card.catchUp();
  };

  private readonly _wakeAll = (): void => {
    [...this._cards].filter((card) => card.rises()).forEach((card) => card.restore());
    this.look();
  };

  private readonly _resized = (): void => {
    this.size++;
    this.look();
  };
}

const page = new Page();
