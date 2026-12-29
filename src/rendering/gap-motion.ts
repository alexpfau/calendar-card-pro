/**
 * Opens a day out of a month, and a month out of the year, like a gap. For a day the weeks before its own leave upward, those after it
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

/** What stands beside or under a small month's weeks, its list of days that scrolls on left aside. */
const AROUND = '.month-foot, .month-hint, .month-day-list';

/** What stays in view while what it names goes by. */
const PINNED =
  '.month-day-list-header, .year-dates-name, .year-name, .year-label, .year-says, .columns-name, .columns-label';

/** A month in the year, in each of its modes. */
const MONTHS = '.year-month, .columns-month, .year-dates-month';

/** What a week or a row of names never holds, so nobody looks for it there: something scrolled. */
const NEVER_SCROLLS =
  '.month-week, .month-weekdays, .week-row, .month-days-day, .year-month, .year-dates, .year-dates-month';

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
  /** The name of a month in the year drawn. */
  yearNameOf(first: Date): HTMLElement | undefined;
}

/** What opens or closes: a day's week in a month, or a month in the year. */
export interface GapAt {
  readonly kind: 'week' | 'month';
  readonly date: Date;
}

/** A place on the screen, in pixels. */
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** The weeks of a month on the screen around one of them, or the months of a year. */
interface Blocks {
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
  /** Whether they stand side by side, and go left and right. */
  readonly sideways: boolean;
}

/** Where something stands on the screen. */
function boxOf(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

/** Reads something of a copy on the page, and may give back what is to be written on it for that. */
type Owed = () => (() => void) | void;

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
function finish(original: HTMLElement, copy: HTMLElement): Owed[] {
  const owed: Owed[] = [];
  const stills = copy.querySelectorAll<HTMLElement>(PINNED);
  original.querySelectorAll(PINNED).forEach((pinned, at) => {
    if (getComputedStyle(pinned).position !== 'sticky') return;
    const still = stills[at];
    // In its own place first, which is measured from.
    Object.assign(still.style, { position: 'relative', inset: '0 auto auto 0' });
    owed.push(() => {
      const [from, to] = [pinned, still].map((name, copied) => {
        const own = name.getBoundingClientRect();
        const whole = (copied ? copy : original).getBoundingClientRect();
        return { left: own.left - whole.left, top: own.top - whole.top };
      });
      return () =>
        Object.assign(still.style, {
          left: `${from.left - to.left}px`,
          top: `${from.top - to.top}px`,
        });
    });
  });
  if (!original.matches(NEVER_SCROLLS)) {
    const copies = [copy, ...copy.querySelectorAll('*')];
    [original, ...original.querySelectorAll('*')].forEach(({ scrollTop, scrollLeft }, at) => {
      if (scrollTop || scrollLeft) owed.push(() => copies[at].scrollTo(scrollLeft, scrollTop));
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
  for (const picture of copy.querySelectorAll('img')) picture.decoding = 'sync';
  return owed;
}

/**
 * What the weeks are backed by, so none shows through another view: the card's own color. A card one
 * sees through, or with a picture behind it, has none that would not show as a patch.
 *
 * @param card - The card
 * @returns The color, or nothing
 */
function backing(card: HTMLElement): string {
  const { backgroundColor, backgroundImage } = getComputedStyle(card);
  const seenThrough = /[,/]\s*(0|0?\.\d+)\s*\)$/.test(backgroundColor);
  return seenThrough || (backgroundImage && backgroundImage !== 'none') ? '' : backgroundColor;
}

/** One card's gap: one at a time. */
export class GapMotion {
  constructor(private readonly _host: GapHost) {}

  /** The copies, their root, and all that moves. */
  private _layer: HTMLElement | null = null;
  private _root: ShadowRoot | null = null;
  private _motions: Animation[] = [];

  /** What it opens or closes around, which way, and when it began. */
  private _at: GapAt | null = null;
  private _into = false;
  private _began = 0;

  /** Keeps the view itself out of sight. */
  private _veil: Animation | null = null;

  /** On the way in: the copy of the day's week, or of the month, which goes last. */
  private _own: HTMLElement | null = null;

  /** Where that week's numbers stand once it has moved, or stood in the week over the day. */
  private _numbers: number | null = null;

  /** On the way back: what stood there, of which a trace stays until what comes next is drawn. */
  private _old: HTMLElement[] = [];

  /** What is left to do on the copies once they are on the page. */
  private _owed: Owed[] = [];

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
   * @param at - What opens or closes
   * @returns Whether it began: not where nothing moves, or no week of the month shows
   */
  start(into: boolean, at: GapAt): boolean {
    this.end();
    const area = this._find('.content-container');
    const card = this._find('ha-card');
    const sheets = (this._host.renderRoot() as ShadowRoot | undefined)?.adoptedStyleSheets;
    if (!area || !card || !sheets?.length || document.hidden || staysStill(area)) return false;
    if (!area.offsetWidth || !area.offsetHeight) return false;
    const blocks = into ? this._blocksAround(area, at) : null;
    if (into && !blocks) return false;

    this._at = at;
    this._into = into;
    this._layer = document.createElement('div');
    this._layer.className = 'gap-copies';
    this._layer.inert = true;
    this._layer.setAttribute('aria-hidden', 'true');
    this._layer.style.cssText =
      'position:absolute;inset:0;margin:0;overflow:hidden;pointer-events:none;z-index:1';
    this._root = this._layer.attachShadow({ mode: 'open' });
    // What somebody else has put into the card, as card-mod does.
    for (const style of this._host.renderRoot()!.querySelectorAll('style')) {
      this._root.append(style.cloneNode(true));
    }
    if (blocks) this._part(card, area, blocks);
    else this._fadeOut(card, area);
    this._veil = this._play(area, [{ opacity: 0 }, { opacity: 0 }], {
      duration: 2 * TIMING.GAP_LOST,
    });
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
    const blocks = this._into ? null : this._blocksAround(area, this._at!);
    const from = this._motions.length;
    for (const each of this._old) {
      this._play(each, [{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.GAP_FADE / 2 });
    }
    if (blocks) this._close(card, area, blocks);
    else {
      this._veil?.cancel();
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
    // All of it is read before any is written, or each would lay the copies out again.
    for (const write of this._owed.map((read) => read())) write?.();
    this._owed = [];
  }

  /** Takes it all away, wherever it is. */
  end(): void {
    clearTimeout(this._lost);
    this._layer?.remove();
    for (const each of this._motions) each.cancel();
    this._motions = [];
    this._owed = [];
    this._old = [];
    this._at = null;
    this._layer = this._root = this._veil = this._own = this._numbers = null;
  }

  //---------------------------------------------------------------------------
  // THE WAY IN AND BACK
  //---------------------------------------------------------------------------

  /** Has the month come apart around the day's week. */
  private _part(card: HTMLElement, area: HTMLElement, blocks: Blocks): void {
    const { names, before, own, after, under, beside, port, low, side, up, down, sideways } =
      blocks;
    this._fade(this._copy(card, beside, side ?? undefined), 1, 0);
    this._slide(this._copy(card, before, port), 0, up, sideways);
    this._slide(this._copy(card, [...after, ...under], low), 0, down, sideways);
    const week = this._copy(card, [own], area.getBoundingClientRect());
    this._own = week;
    // A month has no place to go to in what it opens, and stays until that is there.
    if (this._at!.kind === 'week') {
      this._slide(week, 0, up);
      this._numbers = numbersAt(own) + up;
    }
    if (names) this._fade(this._copy(card, [names]), 1, 0);
  }

  /** Has the day's week give way to the week over the day, on its numbers, or go where none is drawn. */
  private _land(): void {
    const row = this._find('.week-row');
    const own = this._own!;
    const left = Math.max(1, TIMING.GAP - (performance.now() - this._began));
    // A month goes at once: it lies across the one it opens.
    const isMonth = this._at!.kind === 'month';
    const duration = isMonth ? TIMING.GAP_FADE / 2 : TIMING.GAP_FADE;
    const timing = { duration, delay: row ? left / 2 : 0 };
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

  /** Has what stands there go while the card works out what comes back. */
  private _fadeOut(card: HTMLElement, area: HTMLElement): void {
    const row = this._find('.week-row');
    // The year takes longer to work out than the fade: a trace of the month bridges that.
    const rest = this._at!.kind === 'month' ? 0.35 : 0;
    const old = this._copy(card, [area]);
    this._fade(old, 1, rest);
    if (rest) this._old = [old!.firstElementChild as HTMLElement];
    if (!row) return;
    this._numbers = numbersAt(row);
    this._fade(this._copy(card, [row]), 1, 0, 0.6 * TIMING.GAP_FADE);
  }

  /** Has the month close around the day's week. */
  private _close(card: HTMLElement, area: HTMLElement, blocks: Blocks): void {
    const { names, before, own, after, under, beside, port, low, side, up, down, sideways } =
      blocks;
    this._fade(this._copy(card, beside, side ?? undefined), 0, 1, TIMING.GAP);
    this._slide(this._copy(card, before, port), up, 0, sideways);
    this._slide(this._copy(card, [...after, ...under], low), down, 0, sideways);
    const week = this._copy(card, [own], area.getBoundingClientRect());
    if (this._at!.kind === 'week') {
      this._slide(week, this._numbers === null ? up : this._numbers - numbersAt(own), 0);
    }
    this._fade(week, 0, 1, 0.6 * TIMING.GAP_FADE);
    // The week over the day had names of its own there, which go first.
    if (names) this._fade(this._copy(card, [names]), 0, 1, TIMING.GAP_FADE, 0.4 * TIMING.GAP_FADE);
  }

  private _slide(what: HTMLElement | null, from: number, to: number, sideways = false): void {
    const way = sideways ? 'X' : 'Y';
    this._play(
      what,
      [{ transform: `translate${way}(${from}px)` }, { transform: `translate${way}(${to}px)` }],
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

  private _blocksAround(area: HTMLElement, { kind, date }: GapAt): Blocks | null {
    return kind === 'week' ? this._weeksAround(area, date) : this._monthsAround(area, date);
  }

  /** The months on the screen around one, in whichever mode the year is, or null where it does not show. */
  private _monthsAround(area: HTMLElement, first: Date): Blocks | null {
    const own = this._host.yearNameOf(first)?.closest<HTMLElement>(MONTHS);
    if (!own || !area.contains(own)) return null;
    const track = own.parentElement!;
    const sideways = own.matches('.columns-month');
    const names = track.querySelector<HTMLElement>(':scope > .year-dates');
    const [on, within] = [boxOf(area), boxOf(track)];
    const port: Box = {
      left: Math.max(on.left, within.left),
      right: Math.min(on.right, within.right),
      top: Math.max(on.top, within.top, names ? boxOf(names).bottom : 0),
      bottom: Math.min(on.bottom, within.bottom),
    };
    const box = boxOf(own);
    if (!showsIn(port, box)) return null;
    const others = [...(track.children as HTMLCollectionOf<HTMLElement>)].filter(
      (each) => each !== own && each !== names && showsIn(port, boxOf(each)),
    );
    const isBefore = (each: HTMLElement) =>
      sideways ? boxOf(each).left < box.left : boxOf(each).top < box.top;
    return {
      names,
      before: others.filter(isBefore),
      own,
      after: others.filter((each) => !isBefore(each)),
      under: [],
      beside: [],
      port,
      low: port,
      side: null,
      up: sideways ? port.left - box.right : port.top - box.top,
      down: sideways ? port.right - box.left : port.bottom - box.bottom,
      sideways,
    };
  }

  /** The weeks on the screen around a day's, or null where that one does not show. */
  private _weeksAround(area: HTMLElement, day: Date): Blocks | null {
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
      sideways: false,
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
    // Two, so that one can go on moving while the other lands or goes.
    const held = document.createElement('div');
    held.style.cssText = 'position:absolute;inset:0;will-change:transform,opacity';
    mover.append(held);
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
      shell.className = element.className;
      shell.style.cssText = element.style.cssText;
      Object.assign(shell.style, BARE);
      const parent = element === card ? null : element.parentElement!;
      put(shell, element.getBoundingClientRect(), (parent ?? card).getBoundingClientRect());
      (parent ? shellOf(parent) : held).append(shell);
      shells.set(element, shell);
      return shell;
    };

    const color = port ? backing(card) : '';
    if (color) {
      const boxes = parts.map(boxOf);
      const plate = document.createElement('div');
      plate.style.background = color;
      put(
        plate,
        {
          left: Math.min(...boxes.map(({ left }) => left)),
          top: Math.min(...boxes.map(({ top }) => top)),
          right: Math.max(...boxes.map(({ right }) => right)),
          bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
        },
        on,
      );
      held.append(plate);
    }
    for (const part of parts) {
      const copy = part.cloneNode(true) as HTMLElement;
      const parent = part.parentElement!;
      Object.assign(copy.style, { margin: '0', boxSizing: 'border-box' });
      put(copy, part.getBoundingClientRect(), parent.getBoundingClientRect());
      shellOf(parent).append(copy);
      this._owed.push(...finish(part, copy));
    }
    return mover;
  }
}
