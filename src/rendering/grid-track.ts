/**
 * Grid's days as a track that is scrolled sideways: the events area over years of days, all one width, of
 * which a few are drawn. A day's place is its number times that width, so nothing drawn is measured for
 * it, and the area's own scroll position is the only place there is.
 *
 * Unlike the weeks and columns that slide by a transform (`month-track.ts`), the days share their box with
 * the hour axis and the rows pinned over them, which stay while the area scrolls and would go along with a
 * transform. So what the card moves itself it scrolls, frame by frame (`glide.ts`). A hand scrolls the
 * area as the browser does it, and the days come to rest on one after (`landing.ts`).
 */

import { glide, keepNotch, notchOf, paceOf } from './glide';
import { LANDING, Landing, type Way, landsOn } from './landing';
import { OneWay } from './one-way';
import { swipeMs } from './swipe';
import { watchFingers } from '../utils/fingers';

/** How far off a place, in pixels, still counts as on it: a browser may hold a scroll to its own. */
const NEAR = 1.5;

/** How many days on at once is no hand's doing, on a card too busy to hear all of a fling either. */
const JUMP = 200;

/** How long a frame takes, in milliseconds. */
const FRAME = 16;
/** How far a finger goes, in pixels, before it moved the days rather than touched them. */
const SLOP = 10;

/**
 * How far along the track a day is: in whole pixels, as browsers hold a scroll to theirs in different ways.
 *
 * @param day - Its number
 * @param step - How wide a day is, with the room before it
 */
export const placeOn = (day: number, step: number): number => Math.round(day * step);

/** What the track tells of itself. */
export interface GridTrackHost {
  /**
   * Hears where the days are, by the number of the one at the start of what is in view.
   *
   * @param at - The number, with the part of it that is out of view
   * @param rests - Whether they rest there
   */
  moved(at: number, rests: boolean): void;
  /** Hears that a hand is on them, or that the last one left them where they rest. */
  held(isHeld: boolean): void;
  /**
   * Where a finger lifting leaves them (`swipe.ts` › `swipeTo`).
   *
   * @param from - The day first in view as it came down, or the one they were on their way to then
   * @param down - Where they were as it came down, by the number of the first in view
   * @param at - Where they are, by the number of the first in view
   * @param speed - How fast they moved, in pixels a millisecond, onward above 0
   * @param way - Which way they went last
   * @returns The day to rest on first in view
   */
  swiped(from: number, down: number, at: number, speed: number, way: Way): number;
  /**
   * Has them go to a day a hand left them for, once the days on the way there are drawn: then with
   * `goTo`, taking so long and setting off so fast.
   *
   * @param day - Its number
   * @param ms - How long the slide takes
   * @param speed - How fast they moved as it began, in pixels a millisecond
   */
  slide(day: number, ms: number, speed: number): void;
}

export class GridTrack {
  private _area: HTMLElement | null = null;
  private _listens = new AbortController();
  private _oneWay: OneWay | null = null;
  /** How wide a day is, with the room before it. */
  private _step = 0;
  /** Which way the area's own scroll position goes as the days go on: down from 0 from right to left. */
  private _sign: 1 | -1 = 1;
  /** Where the days were last seen. */
  private _last = 0;
  /** The day the track was put on, or is on its way to. */
  private _goal = 0;
  /** Ends the card's own way there, while there is one. */
  private _ends: (() => number) | null = null;
  /** Whether a hand moved the days, until they rest. */
  private _hand = false;
  private _touched = false;
  /** Whether what was on the days last scrolls: a finger or a wheel, and no mouse, which only presses. */
  private _scrolls = false;
  /** The day a finger set off from, and where the days were as it came down. */
  private _from = 0;
  private _down = 0;
  /** Whether they are to go to `_goal` once the days on the way are drawn, which the host says. */
  private _waits = false;
  /** When the card's own way there ends. */
  private _endsAt = 0;
  /** Where the card last put the days itself, along them, so that a scroll it did not make is told apart. */
  private _wrote: number | undefined;
  /**
   * Where the finger was lately, where it came down and where it was last, and how far across the days it
   * went from there.
   */
  private _strokes: Array<{ readonly time: number; readonly x: number; readonly y: number }> = [];
  private _stroke = { id: -1, x: 0, y: 0, lastX: 0, lastY: 0, far: 0, isVoid: false };
  /**
   * The fingers on what the area holds. Where another came down beside the first, or the first was taken
   * from the page rather than lifted, what that one did is no swipe (`_swept`).
   */
  private readonly _contacts = new Set<number>();
  /** Whether the fingers on the days are a press's, which holds an event, until the last one lifts. */
  private _isPressed = false;

  private readonly _landing = new Landing({
    box: () => this._area,
    at: () => this._place,
    rests: (end, way, isStill) => {
      if (!this._area || this._step === 0) return null;
      const [to, at] = [end / this._step, this._place / this._step];
      const from = Math.floor(to);
      const day = from + landsOn(to - from, at - from, way, isStill);
      return () => placeOn(day, this._step);
    },
    land: (rest, ms, speed) => this._handOff(Math.round(rest() / this._step), ms, speed),
    release: (speed, way) => {
      if (!this._area || this._step === 0) return null;
      // A finger that held an event leaves the days where its steps took them, or are taking them.
      if (this._isPressed) return null;
      const { at } = this;
      if (!this._isDecided()) {
        const day = this._host.swiped(this._from, this._down, at, speed, way);
        return { rest: () => placeOn(day, this._step), ms: swipeMs(day - at) };
      }
      // A finger that went up or down scrolled the page, whatever the days did under it: they go back.
      // One that was joined by another, or taken away, turns no page whatever they did: what it moved
      // them by ends on the nearest day. Days that have not moved yet may still, as the browser carries
      // on where the finger left off; then, and only then, that is ended as well (`Landing.drifted`).
      const moved = Math.abs(at - this._down) * this._step >= LANDING.drift;
      const day = this._stroke.isVoid && moved ? Math.round(at) : this._from;
      // Where only the card had them on their way, it takes them on to the day by itself, unbraked.
      return {
        rest: () => placeOn(day, this._step),
        ms: swipeMs(day - at),
        holds: moved ? 'now' : 'drift',
      };
    },
    swept: () => this._swept(),
    decides: () => this._isDecided(),
  });

  constructor(private readonly _host: GridTrackHost) {}

  private get _at(): number {
    return this._sign * (this._area?.scrollLeft ?? 0);
  }

  /** Has the area scrolled to a place along the days. */
  private _scrollTo(place: number): void {
    if (!this._area) return;
    this._area.scrollLeft = this._sign * place;
    this._wrote = this._at;
  }

  /** Whether something put the area at its start, years from where the days were last seen. */
  private get _isLost(): boolean {
    return Math.abs(this.at - this._last) > JUMP;
  }

  /** Where a hand has them, also before an area put elsewhere tells of that and is put back. */
  private get _place(): number {
    return this._isLost ? placeOn(this._last, this._step) : this._at;
  }

  /** Whether a hand has the days, or is on them. */
  get held(): boolean {
    return this._hand || this._touched;
  }

  /** The day they rest on, or will where the card moves them. */
  get goal(): number {
    return this._goal;
  }

  /**
   * The day they rest on, or will from where they are: where a hand has them, the one it would leave them
   * on. What scrolls them besides counts for nothing, as they are put back (`keep`).
   */
  get lands(): number {
    const rest = this._hand && !this._ends && this._step > 0 ? this._landing.restFromHere() : null;
    return rest ? Math.round(rest() / this._step) : this._goal;
  }

  /** Where they are, by the number of the first in view. */
  get at(): number {
    return this._step > 0 ? this._at / this._step : this._goal;
  }

  /** Whether they stand on an area. */
  get isLaid(): boolean {
    return this._area !== null;
  }

  /** Whether the card moves them now, or is about to once what comes is drawn. */
  get glides(): boolean {
    return this._ends !== null || this._waits;
  }

  /**
   * After every update: takes the area drawn, and has the days stand where they did at the width they have.
   *
   * @param area - The events area
   * @param step - How wide a day is, with the room before it
   * @param isRtl - Whether the days go from right to left
   */
  lay(area: HTMLElement, step: number, isRtl = false): void {
    const { at } = this;
    const isNew = area !== this._area;
    const sign = isRtl ? -1 : 1;
    if (!isNew && step === this._step && sign === this._sign) {
      this.keep();
      return;
    }
    // What a hand did so far was seen at the old width: it is read at this one, as the days stay.
    if (!isNew && this._step > 0) this._landing.rescale(step / this._step);
    // On their way as another area takes this one's place, they are there at once.
    const day = this._ends || this._waits ? this._goal : this._hand ? Math.round(this._last) : null;
    if (isNew) this._bind(area);
    this._step = step;
    this._sign = sign;
    if (!isNew) {
      const left = this._endsAt - performance.now();
      this._ends?.();
      this._scrollTo(placeOn(day === null ? this._goal : at, step));
      this._landing.rebase();
      // On their way, they go on from where they are at this width, as the way there is another.
      if (this._ends) this._go(this._goal, Math.max(FRAME, left));
      return;
    }
    this.put(day ?? this._goal);
    if (day !== null) queueMicrotask(() => this._area === area && this._host.moved(day, true));
  }

  /**
   * Has the days back where they rest, if no hand scrolled them. Of its own accord a browser scrolls to
   * what has focus, and WebKit after a mouse that drags an event past the edge, for as long as it is held
   * there: years away. It tells of that only in the next frame, when a day may have been read by then.
   *
   * @returns Whether no hand moves them
   */
  keep(): boolean {
    if (
      !this._area ||
      this._step === 0 ||
      this._hand ||
      this._scrolls ||
      this._ends ||
      this._waits
    ) {
      return false;
    }
    const place = placeOn(this._goal, this._step);
    if (Math.abs(this._at - place) > NEAR) this._scrollTo(place);
    return true;
  }

  /**
   * Has a day stand first at once.
   *
   * @param day - Its number
   */
  put(day: number): void {
    this._stop();
    this._goal = this._last = day;
    if (this._step > 0) this._scrollTo(placeOn(day, this._step));
  }

  /**
   * Has a day come first, sliding there from where the days are.
   *
   * @param day - Its number
   * @param ms - How long that takes
   * @param speed - How fast they move as it begins, for a hand's movement it carries on
   */
  goTo(day: number, ms: number = LANDING.slide, speed?: number): void {
    // The slide a hand left them for, once the days on its way are drawn, is still that hand's: what the
    // browser goes on to move them by meanwhile is watched for as before.
    this._landing.stop(this._waits && day === this._goal);
    this._go(day, ms, speed);
  }

  /** Where a hand left the days for a day, the host has them go there once the way is drawn. */
  private _handOff(day: number, ms: number, speed: number): void {
    this._ends?.();
    this._ends = null;
    this._goal = day;
    this._hand = false;
    this._waits = true;
    this._wrote = this._at;
    this._host.slide(day, ms, speed);
  }

  private _go(day: number, ms: number, speed?: number): void {
    const area = this._area;
    this._ends?.();
    this._ends = null;
    this._waits = false;
    this._goal = day;
    if (!area || this._step === 0) return;
    this._hand = false;
    const there = (): void => {
      this._ends = null;
      this._scrolls = this._touched;
      this._last = day;
      this._landing.followed();
      this._host.moved(day, true);
    };
    if (Math.abs(this._at - placeOn(day, this._step)) < 1) {
      this._scrollTo(placeOn(day, this._step));
      there();
      return;
    }
    const pace =
      speed === undefined ? undefined : paceOf(speed, placeOn(day, this._step) - this._at, ms);
    const to = (): number => this._sign * placeOn(day, this._step);
    const ends = glide(area, to, ms, there, 'scrollLeft', pace, (left) => {
      this._wrote = this._sign * left;
    });
    this._endsAt = performance.now() + ms;
    this._ends = () => this._sign * ends();
  }

  private _stop(): void {
    this._ends?.();
    this._ends = null;
    this._waits = false;
    this._hand = false;
    this._landing.stop();
  }

  private _bind(area: HTMLElement): void {
    this.leave();
    this._area = area;
    const oneWay = (this._oneWay = new OneWay(area));
    const { signal } = this._listens;
    area.addEventListener('scroll', this._scrolled, { passive: true, signal });
    area.addEventListener('wheel', this._wheel, { passive: false, signal });
    // A mouse scrolls nothing, so days on their way go on under it: nothing would tell where they rest.
    area.addEventListener(
      'pointerdown',
      ({ pointerType }) => (this._scrolls = pointerType === 'touch'),
      { capture: true, passive: true, signal },
    );
    area.addEventListener('touchstart', this._strokeStarts, {
      capture: true,
      passive: true,
      signal,
    });
    watchFingers(area, signal, (down) => {
      if (down) {
        this._scrolls = true;
        // What kept the days from moving lets go first, so that they are read where it left them.
        this._landing.unbrake();
        this._catch();
        this._from = this._goal;
        this._down = this.at;
      }
      oneWay.finger(down);
      this._touched = down;
      this._landing.finger(down);
      if (!down) this._contacts.clear();
      this._host.held(down);
    });
  }

  /** A finger came down: what it does from here is followed, on what it touched, which may leave the area. */
  private readonly _strokeStarts = (ev: TouchEvent): void => {
    const touches = Array.from(ev.changedTouches);
    const [touch] = touches;
    if (!touch) return;
    const isAlone = this._contacts.size === 0 && touches.length === 1 && !(ev.touches?.length > 1);
    const { signal } = this._listens;
    if (this._contacts.size === 0) this._isPressed = false;
    for (const { identifier, target } of touches) {
      this._contacts.add(identifier);
      for (const end of ['touchend', 'touchcancel'] as const) {
        target.addEventListener(end, this._strokeEnds as EventListener, { passive: true, signal });
      }
    }
    if (!isAlone) {
      this._stroke.isVoid = true;
      this._strokes = [];
      return;
    }
    const { clientX: x, clientY: y } = touch;
    this._stroke = { id: touch.identifier, x, y, lastX: x, lastY: y, far: 0, isVoid: false };
    this._strokes = [{ time: performance.now(), x, y }];
    touch.target.addEventListener('touchmove', this._stroked as EventListener, {
      passive: true,
      signal,
    });
  };

  private readonly _stroked = (ev: TouchEvent): void => {
    const touch = Array.from(ev.changedTouches).find(
      ({ identifier }) => identifier === this._stroke.id,
    );
    if (touch && !this._stroke.isVoid) this._follow(touch);
  };

  /** Where the finger is now, which a lift says as a move does. */
  private _follow({ clientX: x, clientY: y }: Touch): void {
    const time = performance.now();
    this._stroke.far = Math.max(this._stroke.far, Math.abs(x - this._stroke.x));
    [this._stroke.lastX, this._stroke.lastY] = [x, y];
    // A finger that stood a while set off no sooner than a frame before it is heard to move again.
    const last = this._strokes[this._strokes.length - 1];
    if (last && time - last.time > LANDING.look) {
      this._strokes = [{ time: time - FRAME, x: last.x, y: last.y }];
    }
    this._strokes.push({ time, x, y });
    while (this._strokes.length > 2 && time - this._strokes[1].time > LANDING.look) {
      this._strokes.shift();
    }
  }

  /** A finger lifted, or was taken from the page, which a lift is not. */
  private readonly _strokeEnds = (ev: TouchEvent): void => {
    for (const touch of Array.from(ev.changedTouches)) {
      this._contacts.delete(touch.identifier);
      if (touch.identifier !== this._stroke.id) continue;
      if (ev.type === 'touchcancel') this._stroke.isVoid = true;
      else if (this._stroke.isVoid) continue;
      // Where it lifted is where it last went, unless it went on since, which no move said.
      else if (touch.clientX !== this._stroke.lastX || touch.clientY !== this._stroke.lastY) {
        this._follow(touch);
      }
    }
  };

  /**
   * Whether the finger that lifted is no swipe, whatever the days did under it or go on to do: it went up
   * or down, another joined it, or the browser took it away.
   */
  private _isDecided(): boolean {
    return this._isPressed || this._stroke.isVoid || this._isUpright();
  }

  /**
   * Whether the finger, on its own, went more up or down than across: that scrolls the page and is never
   * a swipe, though a box that scrolls both ways, as an iPad's does, may take the days a little way with it.
   */
  private _isUpright(): boolean {
    const { x, y, lastX, lastY, isVoid } = this._stroke;
    const [across, upright] = [Math.abs(lastX - x), Math.abs(lastY - y)];
    return !isVoid && upright >= SLOP && upright >= across;
  }

  /**
   * How fast the finger took the days on as it lifted, by where it was; null for one that barely moved,
   * that another finger joined, or that went up or down rather than across.
   */
  private _swept(): number | null {
    const strokes = this._strokes;
    this._strokes = [];
    const [first] = strokes;
    const last = strokes[strokes.length - 1];
    if (
      !last ||
      this._isPressed ||
      this._stroke.isVoid ||
      !(this._stroke.far >= SLOP) ||
      this._isUpright()
    ) {
      return null;
    }
    if (performance.now() - last.time >= LANDING.look || last.time <= first.time) return 0;
    return (-this._sign * (last.x - first.x)) / (last.time - first.time);
  }

  /**
   * A press took the fingers on the days, to draw or move an event: lifting them is no swipe, and leaves
   * the days where its steps had them go.
   */
  pressed(): void {
    this._isPressed = true;
  }

  /**
   * The card takes the days to another, as ‹ or › does: whatever a finger that lifted left them to do is
   * over, and the browser moving them meanwhile takes nothing back.
   */
  navigates(): void {
    this._landing.unkeep();
  }

  /** Lets go of the area, as the card draws other days in it or leaves the page. */
  leave(): void {
    this._stop();
    this._landing.leave();
    this._listens.abort();
    this._listens = new AbortController();
    this._oneWay?.free();
    this._area = this._oneWay = null;
    this._contacts.clear();
    this._touched = this._scrolls = this._isPressed = false;
    this._step = 0;
  }

  private readonly _scrolled = (ev: Event): void => {
    const area = this._area;
    if (!area || ev.target !== area || this._step === 0) return;
    this._oneWay?.scrolled();
    if (this._ends || this._waits) {
      // What the card wrote moves where a finger left them; anything else is the browser's, and is ended.
      const ours = this._wrote ?? this._at;
      if (Math.abs(this._at - ours) < LANDING.drift) this._landing.followed();
      else {
        this._landing.followed(ours);
        if (this._landing.drifted()) return;
      }
      this._host.moved(this.at, false);
      return;
    }
    if (this._landing.drifted()) return;
    if (!this._hand && Math.abs(this._at - placeOn(this._goal, this._step)) <= NEAR) return;
    if (this.keep()) return;
    if (this._isLost) {
      this._scrollTo(placeOn(this._last, this._step));
      return;
    }
    this._last = this.at;
    this._hand = true;
    this._host.moved(this.at, false);
    this._landing.scrolled();
  };

  /**
   * A wheel, or two fingers on a trackpad, along the days. Where a mouse is, the area leaves that to the
   * card, as it would draw a scroll bar years long under the hours (`styles/grid-slide.ts`).
   */
  private readonly _wheel = (ev: WheelEvent): void => {
    const area = this._area;
    if (!area || ev.ctrlKey) return;
    // A wheel is no finger: what one that lifted left the days to do is over, whichever way this goes.
    this._landing.unkeep();
    const by = notchOf(area, ev, 'scrollLeft');
    if (by === 0 || Math.abs(by) < Math.abs(ev.shiftKey ? 0 : ev.deltaY)) return;
    const had = area.scrollLeft;
    this._scrolls = true;
    this._catch((this._sign * Math.sign(by)) as Way);
    this._landing.byHand();
    if (getComputedStyle(area).overflowX !== 'hidden') {
      keepNotch(area, ev, had, 'scrollLeft', this._listens.signal);
      return;
    }
    ev.preventDefault();
    area.scrollLeft += by;
  };

  /** A hand takes the days on their way, where it sees them, and they come to rest from there. */
  private _catch(way: Way = 0): void {
    if (!this._ends && !this._waits) return;
    const at = this._ends?.() ?? this._at;
    const ahead = placeOn(this._goal, this._step) - at;
    this._ends = null;
    this._waits = false;
    this._last = at / this._step;
    this._hand = true;
    this._landing.takenOver(way || (Math.sign(ahead) as Way));
  }
}
