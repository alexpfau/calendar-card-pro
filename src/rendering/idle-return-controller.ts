/**
 * Brings a card nobody touches back to its start, on the devices its author names (`idle_return`):
 * a wall in a kitchen, that shows today again for whoever comes next.
 *
 * It says when, and the card does it (`returnCard`), as its Reset does. Three times:
 *
 * - **At idle**, `minutes` after the last press, touch, wheel or key in the card or in a dialog it
 *   opened. Never under somebody: while a finger is down, the keyboard's focus is in either, words
 *   somebody typed stand in either, something moves, or the dashboard is being edited. What is left
 *   open above the card keeps it waiting longer, and is closed then.
 * - **As a sleeping page wakes.** Its timers stood still, so the clock is read before it is drawn.
 * - **On a reload**, before the first draw.
 *
 * Grid asks here as well whether somebody is there, before it goes on to the next day by itself
 * (`quietIn`, `next-day-controller.ts`) and before its all-day band gets lower
 * (`GridController.decideBand`), in full size too, where nothing ever returns. A card that asks for
 * none of these has no listener, no timer and no clock here.
 */

import {
  type IdleReturnProblem,
  type IdleReturnSetup,
  type ReturnPart,
  readIdleReturn,
} from '../config/idle-return';
import type * as Types from '../config/types';
import { deepActiveElement } from '../utils/focus';
import * as Logger from '../utils/logger';
import { mediaMatches } from '../utils/media';
import { type OpenDialog, dialogsAbove } from '../utils/open-dialogs';
import {
  type CoreAnswer,
  type CoreCondition,
  coreConditions,
  evaluateVisibility,
} from '../utils/visibility';

const MINUTE = 60_000;

/** What is left open keeps a card waiting this many times as long, and this many minutes at least. */
const ABANDONED_TIMES = 3;
const ABANDONED_MINUTES = 15;

/** How long nobody has to have touched a card before it changes what it shows for the hour alone. */
const QUIET = MINUTE;

/** How soon a card that is moving is looked at again, in milliseconds. */
const WHILE_MOVING = 1000;

/** The longest a timer runs; past it, one ends at once. */
const LONGEST_TIMER = 2 ** 31 - 1;

/** What of the user's says that somebody is there. */
const INPUTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'touchstart',
  'touchmove',
  'touchend',
  'touchcancel',
  'wheel',
  'keydown',
] as const;

const LISTENING = { capture: true, passive: true } as const;

/** Why a card that is due does not return yet. */
type Wait = 'busy' | 'moving' | 'open';

/** What the return asks of the card. */
export interface IdleReturnHost {
  /** The card. */
  returningCard(): HTMLElement;
  hass(): Types.Hass | undefined;
  isBeingEdited(): boolean;
  /** Whether something else than the return asks whether somebody is there. */
  asksForQuiet(): boolean;
  /** What only Home Assistant can judge, as far as it has answered. */
  answerFor(key: string): CoreAnswer | undefined;
  /** Whether a page, a layout or the body is on its way in. */
  bodyMoves(): boolean;
  /** Whether a menu is open in the card, and closing it. */
  menuStandsOpen(): boolean;
  shutMenus(): void;
  /** The state of the dashboard around the card, and when this page first saw it so. */
  dashboardSeen(): { readonly path: string; readonly since: number } | undefined;
  /**
   * Brings the card's parts back to their start.
   *
   * @param parts - Which
   * @param reload - Whether it is a reload, before the first draw
   */
  returnCard(parts: ReadonlySet<ReturnPart>, reload: boolean): void;
  /** Whether what a reload took from the card is still in the storage. */
  owesReturn(): boolean;
}

/** When a card was last touched. One element of it goes on with what the last one left. */
interface Clock {
  last: number;
  /** Whether it has returned since. */
  returned: boolean;
  /** Whether a card on the page has it: two equal cards have one each. */
  taken: boolean;
  /** Whether the next element of the card starts over as after a reload, which is not done yet. */
  owed: boolean;
}

/** The clocks by page and card, so leaving a view and coming back, or an edit, is no reload. */
const clocks = new Map<string, Clock[]>();

/** Which card an element is or was, by the same page and card. */
const places = new WeakMap<Element, string>();

/** When this page first saw each dashboard. */
const firstSeen = new Map<string, number>();

/** The cards whose problem was said, which every edit of the dashboard would say again. */
const told = new Set<string>();

/** What keeps `idle_return` from ever happening, and what to write. */
const RETURNS_NOTHING: Readonly<Record<IdleReturnProblem, string>> = {
  minutes:
    'minutes has to be a whole number of at least 1, so the card never returns to its start.',
  to: 'to names nothing the card knows, so nothing returns. It takes view, today and calendars.',
  devices:
    'devices names no device, so the card never returns to its start. Write "all", or a list of ' +
    'conditions the device has to meet.',
};

/** Forgets what the page knows, as loading it anew does, for a test. */
export function loadPageAnew(): void {
  clocks.clear();
  firstSeen.clear();
  told.clear();
}

/** A field that takes words, a date, a time or a number, rather than a press. */
const takesWords = (field: unknown): field is HTMLInputElement | HTMLTextAreaElement =>
  field instanceof HTMLTextAreaElement ||
  (field instanceof HTMLInputElement &&
    !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file'].includes(field.type));

/** One card's return to its start. */
export class IdleReturnController {
  constructor(private readonly _host: IdleReturnHost) {}

  private _setup?: IdleReturnSetup;
  private _clock: Clock = { last: 0, returned: false, taken: false, owed: false };
  private _place = '';
  private _timer?: ReturnType<typeof setTimeout>;
  private _listens = false;
  /** Whether a mouse button or a pen is held, and whether a finger is. */
  private _pressed = false;
  private _touched = false;
  /**
   * Whether somebody last used the page by a key. Safari shows focus wherever a script puts it, as a
   * dialog does after a tap as well, so what it says of focus is not enough.
   */
  private _byKey = false;
  /** The fields of the card somebody typed in. */
  private readonly _typedIn = new Set<HTMLInputElement | HTMLTextAreaElement>();
  /** Whether the card was just loaded with its page, and has not been drawn. */
  private _reloads = false;

  /**
   * Takes up a configuration.
   *
   * @param written - `idle_return` as written, or undefined for a card that never returns, as in
   *   full size
   * @param who - What tells the card from others, an edited one from itself where it can
   */
  readReturn(written: unknown, who: string): void {
    const read = readIdleReturn(written);
    this._setup = typeof read === 'object' ? read : undefined;
    if (typeof read !== 'string') return;
    const place = `${window.location?.pathname}|${who}|${read}`;
    if (told.has(place)) return;
    told.add(place);
    Logger.deprecation(`idle_return: ${RETURNS_NOTHING[read]}`);
  }

  /** Whether the card is looked after here, so what it opens has to say that it is open. */
  get looksAfter(): boolean {
    return this._setup !== undefined || this._host.asksForQuiet();
  }

  /**
   * How long to wait before asking again whether anybody is there: nobody has touched the card for a
   * minute, and nothing is open above it, held or typed in, by the return's own rules (`_waitsFor`).
   *
   * @returns Milliseconds, or 0 where nobody is
   */
  quietIn(): number {
    const left = QUIET - (Date.now() - this._clock.last);
    if (left > 0) return left;
    const wait = this._waitsFor(this._above);
    // A window closed by a press is asked about again within the minute that press starts.
    return wait === undefined ? 0 : wait === 'moving' ? WHILE_MOVING : QUIET;
  }

  /** The questions about this device that only Home Assistant can answer. */
  get returnQuestions(): ReadonlyArray<CoreCondition> {
    const devices = this._setup?.devices;
    return devices === undefined || devices === 'all' ? [] : coreConditions(devices, '');
  }

  /**
   * Starts to look after the card, which is on the page.
   *
   * @param key - What tells the card from others on the page
   */
  watchCard(key: string): void {
    if (!this.looksAfter) {
      this.leaveCard();
      return;
    }
    const place = `${window.location?.pathname}|${key}`;
    const here = clocks.get(place) ?? [];
    clocks.set(place, here);
    if (this._listens) {
      // Another configuration of the same element is an edit, which goes on with its clock.
      if (place !== this._place) {
        this._dropClock();
        here.push(this._clock);
      }
    } else {
      const known = here.find((clock) => !clock.taken);
      const seen = this._host.dashboardSeen();
      const since = seen && (firstSeen.get(seen.path) ?? seen.since);
      if (seen && since !== undefined) firstSeen.set(seen.path, since);
      // An edited card is new to the page as well, on a dashboard that is in a later state by then.
      // Off any dashboard, as in a pop-up, only the first of a page is.
      const loaded = seen ? seen.since === since : here.length === 0;
      this._reloads = this._setup !== undefined && (known ? known.owed : loaded);
      this._clock = known ?? { last: Date.now(), returned: false, taken: true, owed: false };
      if (!known) here.push(this._clock);
      this._clock.taken = true;
      this._clock.owed = false;
      this._listens = true;
      for (const type of INPUTS) window.addEventListener(type, this._onInput, LISTENING);
      window.addEventListener('input', this._onTyping, LISTENING);
      window.addEventListener('pageshow', this.lookNow);
      document.addEventListener('visibilitychange', this.lookNow);
    }
    this._place = place;
    places.set(this._host.returningCard(), place);
    this.lookNow();
  }

  /** The dialogs open above the card, whichever element of it opened them. */
  private get _above(): OpenDialog[] {
    return dialogsAbove(
      this._host.returningCard(),
      (element) => places.get(element) === this._place,
    );
  }

  private _dropClock(): void {
    const at = clocks.get(this._place);
    const index = at?.indexOf(this._clock) ?? -1;
    if (index >= 0) at!.splice(index, 1);
  }

  /** Lets go of the card, which has left the page or returns no more. Its clock goes on. */
  leaveCard(): void {
    clearTimeout(this._timer);
    this._timer = undefined;
    if (!this._listens) return;
    this._listens = false;
    this._clock.taken = false;
    this._clock.owed = this._reloads || this._host.owesReturn();
    // A preview's is no card's.
    if (this._host.isBeingEdited()) this._dropClock();
    this._pressed = this._touched = false;
    this._typedIn.clear();
    for (const type of INPUTS) window.removeEventListener(type, this._onInput, LISTENING);
    window.removeEventListener('input', this._onTyping, LISTENING);
    window.removeEventListener('pageshow', this.lookNow);
    document.removeEventListener('visibilitychange', this.lookNow);
  }

  /** Starts the time over: somebody was there, or was editing the dashboard until now. */
  somebodyThere(): void {
    if (!this._listens) return;
    this._clock.last = Date.now();
    this._clock.returned = false;
    // A timer under way finds out when it ends, so a pointer moving costs none.
    if (this._setup && this._timer === undefined) this._lookIn(this._idle);
  }

  /**
   * Brings a card that was loaded with its page to its start, before it is first drawn, whether or
   * not Home Assistant is there by then. What only it can tell may come later, and waits for the next
   * idle, so nothing jumps under somebody reading.
   *
   * @param drawn - Whether the card has been drawn
   */
  returnOnReload(drawn: boolean): void {
    if (!this._reloads || !this._setup) return;
    if (drawn || this._host.isBeingEdited()) this._reloads = false;
    else if (this._isNamed() === true) {
      this._reloads = false;
      Logger.debug('Returning to the start after a reload');
      this._clock.returned = true;
      this._host.returnCard(this._setup.parts, true);
    }
  }

  /** Looks whether the card is due, and returns it. Before anything is drawn where a page wakes. */
  readonly lookNow = (): void => {
    const setup = this._setup;
    clearTimeout(this._timer);
    this._timer = undefined;
    if (!setup || !this._listens || this._clock.returned) return;
    const since = Date.now() - this._clock.last;
    if (since < this._idle) return this._lookIn(this._idle - since);

    const above = this._above;
    const wait = this._waitsFor(above);
    if (wait === 'busy') return this._lookIn(this._idle);
    if (wait === 'moving') return this._lookIn(WHILE_MOVING);
    const abandoned = this._abandoned;
    if (wait === 'open' && since < abandoned) return this._lookIn(abandoned - since);
    // Only a clear yes. A condition may hold another time, such as one on the hour.
    if (this._isNamed() !== true) return this._lookIn(this._idle);
    if (wait === 'open' && !this._closes(above)) return this._lookIn(this._idle);

    Logger.debug('Returning to the start: nobody touched the card');
    this._clock.returned = true;
    this._host.returnCard(setup.parts, false);
  };

  private get _idle(): number {
    return (this._setup?.minutes ?? 0) * MINUTE;
  }

  private get _abandoned(): number {
    return Math.max(ABANDONED_TIMES * this._idle, ABANDONED_MINUTES * MINUTE);
  }

  private _lookIn(ms: number): void {
    clearTimeout(this._timer);
    this._timer = setTimeout(this.lookNow, Math.min(ms, LONGEST_TIMER));
  }

  /** Whether the author names this device; undefined where nobody can say yet. */
  private _isNamed(): boolean | undefined {
    const devices = this._setup?.devices;
    if (devices === 'all') return true;
    if (devices === undefined) return false;
    return evaluateVisibility(devices, {
      hass: this._host.hass(),
      now: Date.now(),
      matches: mediaMatches,
      core: (key) => this._host.answerFor(key),
    });
  }

  /** What keeps a card that is due, or undefined for nothing. */
  private _waitsFor(above: ReadonlyArray<OpenDialog>): Wait | undefined {
    if (this._pressed || this._touched || this._host.isBeingEdited()) return 'busy';
    for (const field of this._typedIn) if (!field.isConnected) this._typedIn.delete(field);
    if (
      [...this._typedIn].some((field) => field.value.trim() !== '') ||
      above.some((dialog) => dialog.holdsInput())
    ) {
      return 'busy';
    }
    const focused = this._focusedIn(above);
    // A field somebody touched and left takes the keyboard's focus for as long as it is there.
    const left = takesWords(focused);
    if (this._byKey && focused && !left && isFocusVisible(focused)) return 'busy';
    if (above.length > 0 || left || this._host.menuStandsOpen()) return 'open';
    return this._host.bodyMoves() ? 'moving' : undefined;
  }

  /** What has focus in the card, or in a dialog above it. */
  private _focusedIn(above: ReadonlyArray<OpenDialog>): Element | null {
    const focused = deepActiveElement();
    const ours = new Set<Node>([
      this._host.returningCard(),
      ...above.map(({ element }) => element),
    ]);
    for (let node: Node | null = focused; node;) {
      if (ours.has(node)) return focused;
      node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
    }
    return null;
  }

  /** Closes what was left open, the last first; false where something stays. */
  private _closes(above: ReadonlyArray<OpenDialog>): boolean {
    for (const dialog of [...above].reverse()) if (dialog.isOpen() && !dialog.close()) return false;
    this._host.shutMenus();
    const focused = this._focusedIn([]);
    if (focused instanceof HTMLElement) focused.blur();
    return true;
  }

  /** Whether an input is in the card, or in a dialog above it. */
  private _isOurs(ev: Event): boolean {
    const path = ev.composedPath();
    return (
      path.includes(this._host.returningCard()) ||
      this._above.some(({ element }) => path.includes(element))
    );
  }

  private readonly _onInput = (ev: Event): void => {
    // Wherever it is: Tab comes into the card from beside it.
    if (ev.type === 'keydown') this._byKey = true;
    else if (ev.type === 'pointerdown' || ev.type === 'touchstart') this._byKey = false;
    const ours = this._isOurs(ev);
    const held = this._pressed || this._touched;
    if (ev.type === 'pointerup' || ev.type === 'pointercancel') this._pressed = false;
    if (ev.type.startsWith('touch')) {
      const fingers = (ev as TouchEvent).touches?.length ?? 0;
      this._touched = fingers > 0 && (this._touched || ours);
    }
    // A press that began here may end anywhere.
    if (!ours && !held) return;
    if (ev.type === 'pointerdown') this._pressed = (ev as PointerEvent).pointerType !== 'touch';
    this.somebodyThere();
  };

  private readonly _onTyping = (ev: Event): void => {
    if (!this._isOurs(ev)) return;
    const [field] = ev.composedPath();
    if (takesWords(field) && ev.composedPath().includes(this._host.returningCard())) {
      this._typedIn.add(field);
    }
    this.somebodyThere();
  };
}

/** Whether focus shows on an element, as the keyboard's does and a tap's does not. */
function isFocusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    // Told by nobody, it might be the keyboard's.
    return true;
  }
}
