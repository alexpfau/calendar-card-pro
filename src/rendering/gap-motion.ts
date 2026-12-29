/**
 * Opens a day out of a month like a gap: the weeks before its own leave upward, those after it
 * downward with the list under them, and its own week goes to where the week over the day stands
 * (`week-row.ts`), which takes its place. The way back closes the gap.
 *
 * What moves is copies, in as few groups as there are ways to go, over a view that is out of sight
 * until they are done. On the way in they are made and under way before the card works out the day, on
 * the way back what stood there fades meanwhile: only `transform` and `opacity` change, so the browser
 * goes on moving them however long the card takes. The next draw waits for the one frame that hands
 * them over (`handedOver`).
 *
 * The copies stand in a root of their own with the card's stylesheets, so nothing the card looks for in
 * itself finds them, no id is there twice, and neither a press, focus nor a screen reader gets to them.
 */

import * as Activation from './activation';
import { TIMING } from '../config/constants';
import * as Dates from '../utils/dates';
import { fromFirstFrame, staysStill } from '../utils/switch-motion';

/** Fast at once, slow to arrive. */
const EASING = 'cubic-bezier(0.25, 0.1, 0.1, 1)';

/** How much of a day stays in sight until the month it goes back to is there. */
const STAYS = 0.35;

/** What stands beside or under a small month's weeks, its list of days that scrolls on left aside. */
const AROUND = '.month-foot, .month-hint, .month-day-list';

/** What of it stands over the days. */
const OVER = '.month-foot, .month-hint';

/** Stands for the card around its copies: a second `ha-card` would start over, and card-mod with it. */
const CARD = 'gap-card';

/** The card where a style names it, and not a property such as `--ha-card-border-radius`. */
const CARD_NAMED = /(^|[^-\w])ha-card(?![-\w])/g;

/** What stays in view while what it names goes by. */
const PINNED = '.month-day-list-header';

/** What a week or a row of names never holds, so nobody looks for it there: something scrolled. */
const NEVER_SCROLLS = '.month-week, .month-weekdays, .week-row, .month-days-day';

/** Takes off a copy's surroundings what they draw themselves: they are there for the stylesheet alone. */
const BARE = {
  position: 'absolute',
  display: 'block',
  boxSizing: 'border-box',
  margin: '0',
  padding: '0',
  border: '0',
  minWidth: '0',
  minHeight: '0',
  maxWidth: 'none',
  maxHeight: 'none',
  overflow: 'visible',
  background: 'none',
  boxShadow: 'none',
  mask: 'none',
  webkitMask: 'none',
  opacity: '1',
  outline: 'none',
  transition: 'none',
  animation: 'none',
} as const;

/** What a gap asks of the card. */
export interface GapHost {
  renderRoot(): HTMLElement | DocumentFragment | undefined;
}

/** A place on the screen, in pixels. */
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** The weeks on the screen around one of them. */
interface Weeks {
  readonly names: HTMLElement | null;
  readonly before: HTMLElement[];
  readonly own: HTMLElement;
  readonly after: HTMLElement[];
  /** What leaves with the weeks after it, and what stands beside them all. */
  readonly under: HTMLElement[];
  readonly beside: HTMLElement[];
  /** Where weeks show: under their names, down to the end of what scrolls. */
  readonly port: Box;
  /** Where the weeks after it leave, and the list under them. */
  readonly low: Box;
  /** Where the list beside them shows. */
  readonly side: Box | null;
  /** How far the weeks before it go until none shows, and those after it. */
  readonly up: number;
  readonly down: number;
}

/** Where something stands on the screen. */
function boxOf(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

/** Whether something shows in a box. */
const showsIn = (port: Box, { left, top, right, bottom }: Box): boolean =>
  bottom > port.top + 0.5 && top < port.bottom - 0.5 && right > port.left && left < port.right;

/** The middle of a week's numbers on the screen, in a month or in the week over a day. */
function numbersAt(week: HTMLElement): number {
  const number = week.querySelector('.month-date .day, .month-date, .week-day > .day') ?? week;
  const { top, bottom } = number.getBoundingClientRect();
  return (top + bottom) / 2;
}

/** The picture a Home Assistant icon has drawn, however deep in it. */
function drawnIcon(icon: Element): SVGElement | null {
  const root = icon.shadowRoot;
  const inner = root?.querySelector('ha-svg-icon');
  return root?.querySelector('svg') ?? (inner ? drawnIcon(inner) : null);
}

/**
 * Has a copy show at once what its original does: an icon as it is drawn, since a copied one starts over
 * and asks for its picture again, and a list where it was scrolled to.
 *
 * @param original - What was copied
 * @param copy - The copy
 * @returns What is left to do once it is on the page
 */
function finish(original: HTMLElement, copy: HTMLElement): Array<() => void> {
  const owed: Array<() => void> = [];
  const pinned = original.querySelector(PINNED);
  if (pinned && getComputedStyle(pinned).position === 'sticky') {
    const still = copy.querySelector<HTMLElement>(PINNED)!;
    // In its own place first, which is measured from.
    Object.assign(still.style, { position: 'relative', top: '0' });
    owed.push(() => {
      const below = (name: Element, whole: Element) =>
        name.getBoundingClientRect().top - whole.getBoundingClientRect().top;
      still.style.top = `${below(pinned, original) - below(still, copy)}px`;
    });
  }
  if (!original.matches(NEVER_SCROLLS)) {
    const copies = [copy, ...copy.querySelectorAll('*')];
    [original, ...original.querySelectorAll('*')].forEach(({ scrollTop, scrollLeft }, at) => {
      if (scrollTop || scrollLeft) owed.push(() => void copies[at].scrollTo(scrollLeft, scrollTop));
    });
  }
  const icons = copy.querySelectorAll('ha-icon');
  original.querySelectorAll<HTMLElement>('ha-icon').forEach((icon, at) => {
    const picture = drawnIcon(icon)?.cloneNode(true) as SVGElement | undefined;
    if (!picture) return;
    const { width, height } = icon.getBoundingClientRect();
    const { color, display, margin, verticalAlign } = getComputedStyle(icon);
    const still = document.createElement('span');
    still.className = icon.className;
    still.style.cssText = icon.style.cssText;
    Object.assign(still.style, {
      display: display === 'inline' ? 'inline-block' : display,
      verticalAlign,
      boxSizing: 'border-box',
      margin,
      width: `${width}px`,
      height: `${height}px`,
      color,
      fill: 'currentcolor',
    });
    Object.assign(picture.style, { display: 'block', width: '100%', height: '100%' });
    still.append(picture);
    icons[at].replaceWith(still);
  });
  for (const named of [copy, ...copy.querySelectorAll('[id]')]) named.removeAttribute('id');
  for (const picture of copy.querySelectorAll('img')) picture.decoding = 'sync';
  return owed;
}

/**
 * What the weeks are backed by, so no other view shows through them: the card's own color.
 *
 * @param card - The card
 * @returns The color, or nothing for a card one sees through or with a picture on it, where any would
 *   show as a patch
 */
function backing(card: HTMLElement): string {
  const { backgroundColor, backgroundImage } = getComputedStyle(card);
  const seenThrough = /[,/]\s*(0|0?\.\d+)\s*\)$/.test(backgroundColor);
  return seenThrough || (backgroundImage && backgroundImage !== 'none') ? '' : backgroundColor;
}

/** Whether something around a card draws it larger or smaller than it is laid out. */
function isScaled(card: HTMLElement): boolean {
  const { width, height } = card.getBoundingClientRect();
  return Math.abs(width - card.offsetWidth) > 1 || Math.abs(height - card.offsetHeight) > 1;
}

/** One card's gap: one at a time. */
export class GapMotion {
  constructor(private readonly _host: GapHost) {}

  /** The copies, their root, and all that moves. */
  private _layer: HTMLElement | null = null;
  private _root: ShadowRoot | null = null;
  private _motions: Animation[] = [];

  /** The day it opens or closes around, which way, and when it began. */
  private _day = new Date(0);
  private _into = false;
  private _began = 0;

  /** Keep the view itself, or the parts of it that copies stand for, out of sight. */
  private _veils: Animation[] = [];

  /** On the way in: the copy of the day's week, which goes last. */
  private _own: HTMLElement | null = null;

  /** Where that week's numbers stand once it has moved, or stood in the week over the day. */
  private _numbers: number | null = null;

  /** What has begun to go, and does once what comes next is there. */
  private _going: HTMLElement[] = [];

  /** What is left to do on the copies once they are on the page. */
  private _owed: Array<() => void> = [];

  /** Ends one whose next draw never came. */
  private _lost: ReturnType<typeof setTimeout> | undefined;

  /** While the copies are being handed to the browser: resolves once it has had its frame. */
  handedOver: Promise<void> | null = null;

  /** Whether one is under way. */
  get runs(): boolean {
    return this._layer !== null;
  }

  private _find(selector: string): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>(selector) ?? null;
  }

  /**
   * Begins one, before the card draws what comes next.
   *
   * @param into - Whether the day opens
   * @param day - The day
   * @returns Whether it began: not where nothing moves, or no week of the month shows
   */
  start(into: boolean, day: Date): boolean {
    this.end();
    const area = this._find('.content-container');
    const card = this._find('ha-card');
    const sheets = (this._host.renderRoot() as ShadowRoot | undefined)?.adoptedStyleSheets;
    if (!area || !card || !sheets?.length || document.hidden || staysStill(area)) return false;
    if (!area.offsetWidth || !area.offsetHeight) return false;
    // A copy is put where its original is on the screen, which is elsewhere in a card drawn at a scale,
    // and what lies behind shows through one without a ground of its own.
    if (isScaled(card) || !backing(card)) return false;
    const weeks = into ? this._weeksAround(area, day) : null;
    if (into && !weeks) return false;

    this._day = day;
    this._into = into;
    this._layer = document.createElement('div');
    this._layer.className = 'gap-copies';
    this._layer.inert = true;
    this._layer.setAttribute('aria-hidden', 'true');
    this._layer.style.cssText =
      'position:absolute;inset:0;margin:0;overflow:hidden;pointer-events:none;z-index:1';
    this._root = this._layer.attachShadow({ mode: 'open' });
    // What somebody else has put into the card, as card-mod does.
    for (const { textContent } of this._host.renderRoot()!.querySelectorAll('style')) {
      const style = document.createElement('style');
      style.textContent = (textContent ?? '').replace(CARD_NAMED, `$1.${CARD}`);
      this._root.append(style);
    }
    if (weeks) this._part(card, area, weeks);
    else this._fadeDay(card, area);
    this._hide(area);
    card.append(this._layer);
    // Only now: WebKit measures without sheets given to a root that is not on the page yet.
    this._root.adoptedStyleSheets = [...sheets];
    this._finish();
    this._began = performance.now();
    this._lost = setTimeout(() => this.end(), TIMING.GAP_LOST);
    this._handOver();
    return true;
  }

  /** Has the next draw wait until the browser has had a frame, or for a while where it gives none. */
  private _handOver(): void {
    const handed = new Promise<void>((resolve) => {
      const go = () => {
        clearTimeout(late);
        if (this.handedOver === handed) this.handedOver = null;
        resolve();
      };
      const late = setTimeout(go, TIMING.FRAME_WAIT);
      // After the frame rather than in it: the browser takes over what moves as it paints.
      requestAnimationFrame(() => setTimeout(go));
    });
    this.handedOver = handed;
  }

  /**
   * Goes on over what the card has drawn since, before a frame paints that.
   *
   * @returns Whether there was one to go on with
   */
  goOn(): boolean {
    const area = this._find('.content-container');
    const card = this._find('ha-card');
    const layer = this._layer;
    if (!layer || !area || !card) return false;
    clearTimeout(this._lost);
    const weeks = this._into ? null : this._weeksAround(area, this._day);
    const from = this._motions.length;
    for (const each of this._going) {
      this._play(each, [{ opacity: 1 }, { opacity: 0 }], { duration: 0.6 * TIMING.GAP_FADE });
    }
    if (weeks) this._close(card, area, weeks);
    else {
      this._show();
      this._play(area, [{ opacity: 0 }, { opacity: 1 }], {
        duration: TIMING.GAP_FADE,
        easing: 'ease-out',
        fill: 'backwards',
      });
      if (this._into) this._land();
    }
    this._finish();
    const comes = this._motions.slice(from);
    comes.forEach(fromFirstFrame);
    void Promise.allSettled(comes.map((each) => each.finished)).then(() => {
      if (this._layer === layer) this.end();
    });
    return true;
  }

  private _finish(): void {
    for (const each of this._owed) each();
    this._owed = [];
  }

  /** Takes it all away, wherever it is. */
  end(): void {
    clearTimeout(this._lost);
    this._layer?.remove();
    for (const each of this._motions) each.cancel();
    this._show();
    this._motions = [];
    this._owed = [];
    this._going = [];
    this._layer = this._root = this._own = this._numbers = null;
  }

  //---------------------------------------------------------------------------
  // THE WAY IN AND BACK
  //---------------------------------------------------------------------------

  /** Has the month come apart around the day's week. */
  private _part(card: HTMLElement, area: HTMLElement, weeks: Weeks): void {
    const { names, before, own, after, under, beside, port, low, side, up, down } = weeks;
    this._ebb(this._copy(card, beside, side ?? undefined));
    this._slide(this._copy(card, before, port), 0, up);
    this._slide(this._copy(card, [...after, ...under], low), 0, down);
    const week = this._copy(card, [own], area.getBoundingClientRect());
    this._slide(week, 0, up);
    this._own = week!.firstElementChild as HTMLElement;
    this._numbers = numbersAt(own) + up;
    if (names) this._ebb(this._copy(card, [names]));
  }

  /** Has the day's week give way to the week over the day, on its numbers, or go where none is drawn. */
  private _land(): void {
    const row = this._find('.week-row');
    const own = this._own!;
    const left = Math.max(1, TIMING.GAP - (performance.now() - this._began));
    const timing = { duration: TIMING.GAP_FADE, delay: row ? left / 2 : 0 };
    this._play(own, [{ opacity: 1 }, { opacity: 0 }], { ...timing, easing: 'ease-in' });
    if (!row) return;
    this._play(row, [{ opacity: 0 }, { opacity: 1 }], { ...timing, fill: 'backwards' });
    const by = numbersAt(row) - this._numbers!;
    this._play(
      own.firstElementChild as HTMLElement,
      [{ transform: 'none' }, { transform: `translateY(${by}px)` }],
      { duration: left, easing: EASING },
    );
  }

  /** Has the day begin to go while the card works out the month. */
  private _fadeDay(card: HTMLElement, area: HTMLElement): void {
    const row = this._find('.week-row');
    this._ebb(this._copy(card, [area]));
    if (!row) return;
    this._numbers = numbersAt(row);
    this._ebb(this._copy(card, [row]));
  }

  /**
   * Has something begin to go. Not for good: what comes next can take a slow device longer than any fade,
   * and nothing would be there then.
   */
  private _ebb(copy: HTMLElement | null): void {
    if (!copy) return;
    this._play(copy, [{ opacity: 1 }, { opacity: STAYS }], {
      duration: 3 * TIMING.GAP_FADE,
      easing: 'ease-out',
    });
    this._going.push(copy.firstElementChild as HTMLElement);
  }

  /** Has the month close around the day's week. Its weeks are hidden under their copies; the rest comes itself. */
  private _close(card: HTMLElement, area: HTMLElement, weeks: Weeks): void {
    const { names, before, own, after, under, port, low, up, down } = weeks;
    const side = area.querySelector<HTMLElement>('.month-side');
    this._slide(this._copy(card, before, port), up, 0);
    this._slide(this._copy(card, [...after, ...under], low), down, 0);
    const week = this._copy(card, [own], area.getBoundingClientRect());
    this._slide(week, this._numbers === null ? up : this._numbers - numbersAt(own), 0);
    this._fade(week, 0, 1, 0.6 * TIMING.GAP_FADE);
    this._show();
    this._hide(...before, own, ...after, ...under);
    if (side && !under.length) this._fade(side, 0, 1, TIMING.GAP);
    // The week over the day had names of its own there, which go first.
    this._fade(names, 0, 1, TIMING.GAP_FADE, 0.4 * TIMING.GAP_FADE);
  }

  private _hide(...parts: HTMLElement[]): void {
    for (const part of parts) {
      this._veils.push(
        part.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 2 * TIMING.GAP_LOST }),
      );
    }
  }

  private _show(): void {
    for (const each of this._veils) each.cancel();
    this._veils = [];
  }

  private _slide(what: HTMLElement | null, from: number, to: number): void {
    this._play(
      what,
      [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
      { duration: TIMING.GAP, easing: EASING },
    );
  }

  private _fade(
    what: HTMLElement | null,
    from: number,
    to: number,
    duration: number = TIMING.GAP_FADE,
    delay = 0,
  ): void {
    this._play(what, [{ opacity: from }, { opacity: to }], { duration, delay });
  }

  private _play(
    what: HTMLElement | null,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ): Animation | null {
    if (!what) return null;
    const motion = what.animate(frames, { fill: 'both', ...options });
    motion.finished?.catch(() => undefined);
    this._motions.push(motion);
    return motion;
  }

  //---------------------------------------------------------------------------
  // WHAT MOVES
  //---------------------------------------------------------------------------

  /** The weeks on the screen around a day's, or null where that one does not show. */
  private _weeksAround(area: HTMLElement, day: Date): Weeks | null {
    const weeks = [...area.querySelectorAll<HTMLElement>('.month-week')];
    const at = Dates.startOfDay(day).getTime();
    const holds = (week: HTMLElement) =>
      [...week.querySelectorAll(Activation.DAYS_NAMED)].some((each) => {
        const drawn = Activation.dayControlOn(each) ?? Activation.dayNamedBy(each);
        return drawn !== undefined && Dates.startOfDay(new Date(drawn)).getTime() === at;
      });
    const own = weeks.find(holds);
    if (!own) return null;
    const names = area.querySelector<HTMLElement>('.month-weekdays');
    const boxes = [area, own.closest('.month-track') ?? area].map((e) => e.getBoundingClientRect());
    const port: Box = {
      left: Math.max(...boxes.map(({ left }) => left)),
      right: Math.min(...boxes.map(({ right }) => right)),
      top: Math.max(...boxes.map(({ top }) => top), names?.getBoundingClientRect().bottom ?? 0),
      bottom: Math.min(...boxes.map(({ bottom }) => bottom)),
    };
    const box = own.getBoundingClientRect();
    if (!showsIn(port, box)) return null;
    const shown = weeks.filter((week) => showsIn(port, week.getBoundingClientRect()));
    const list = area.querySelector('.month-days');
    const side = list?.getBoundingClientRect() ?? null;
    // Of a list that scrolls on through months, the days in view.
    const days = [...(list?.querySelectorAll<HTMLElement>('.month-days-day') ?? [])].filter(
      (each) => showsIn(side!, each.getBoundingClientRect()),
    );
    const around = [...area.querySelectorAll<HTMLElement>(AROUND)].filter(
      (each) =>
        !list?.contains(each) &&
        showsIn(area.getBoundingClientRect(), each.getBoundingClientRect()),
    );
    const isUnder = (each: HTMLElement) => {
      const { left, right } = each.getBoundingClientRect();
      return left < box.right - 1 && right > box.left + 1;
    };
    // A foot stands over the days that go by under it.
    const others = [...days, ...around];
    const under = others.filter(isUnder);
    const low = under.length ? { ...boxOf(area), top: port.top } : port;
    return {
      names,
      before: shown.slice(0, shown.indexOf(own)),
      own,
      after: shown.slice(shown.indexOf(own) + 1),
      under,
      beside: others.filter((each) => !under.includes(each)),
      port,
      low,
      side,
      up: port.top - box.top,
      down: low.bottom - box.bottom,
    };
  }

  /**
   * Copies parts of the card, each where it stands, in bare copies of what it stands in, which the
   * stylesheet reads it by.
   *
   * @param card - The card
   * @param parts - The parts
   * @param port - What the copies are seen through, which stands still, or undefined for the whole card
   * @returns What moves them as one, or null without any
   */
  private _copy(card: HTMLElement, parts: readonly HTMLElement[], port?: Box): HTMLElement | null {
    if (!parts.length) return null;
    const on = card.getBoundingClientRect();
    const origin = { left: on.left + card.clientLeft, top: on.top + card.clientTop };
    const put = (what: HTMLElement, box: Box, from: Pick<Box, 'left' | 'top'>) =>
      Object.assign(what.style, {
        position: 'absolute',
        left: `${box.left - from.left}px`,
        top: `${box.top - from.top}px`,
        right: 'auto',
        bottom: 'auto',
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });

    const mover = document.createElement('div');
    mover.style.willChange = 'transform, opacity';
    put(mover, on, port ?? origin);
    if (port) {
      const pane = document.createElement('div');
      pane.style.overflow = 'hidden';
      put(pane, port, origin);
      pane.append(mover);
      this._root!.append(pane);
    } else this._root!.append(mover);

    const shells = new Map<Element, HTMLElement>();
    const shellOf = (element: HTMLElement): HTMLElement => {
      const known = shells.get(element);
      if (known) return known;
      // Never another card of Home Assistant's: that would start over, and card-mod with it.
      const shell =
        element === card
          ? document.createElement('div')
          : (element.cloneNode(false) as HTMLElement);
      shell.removeAttribute('id');
      shell.className = element === card ? `${element.className} ${CARD}` : element.className;
      shell.style.cssText = element.style.cssText;
      Object.assign(shell.style, BARE);
      const parent = element === card ? null : element.parentElement!;
      put(shell, element.getBoundingClientRect(), (parent ?? card).getBoundingClientRect());
      (parent ? shellOf(parent) : mover).append(shell);
      shells.set(element, shell);
      return shell;
    };

    for (const part of parts) {
      const copy = part.cloneNode(true) as HTMLElement;
      const parent = part.parentElement!;
      Object.assign(copy.style, { margin: '0', boxSizing: 'border-box' });
      // What stands over the days that go by leaves the name beside it to be seen.
      if (port && !part.matches(OVER)) copy.style.backgroundColor = backing(card);
      put(copy, part.getBoundingClientRect(), parent.getBoundingClientRect());
      shellOf(parent).append(copy);
      this._owed.push(...finish(part, copy));
    }
    return mover;
  }
}
