/**
 * The one fade (backlog items 765 and 860): how every region that scrolls inside the card says that
 * it goes on. Its content fades out at each edge where more waits, over 32px, or 24px on a row of
 * small controls, never over more than a third of the region, shorter as that end nears and gone at
 * it. Nothing else is drawn there.
 *
 * It is a mask on what scrolls, so the content pales and what is behind it never changes: a
 * see-through card, a theme's picture and dark mode look as they are. So a region never has a
 * background, a border or a shadow of its own; a menu's or a panel's frame is a box around it.
 *
 * Where a fade cannot be seen, or was asked not to be drawn (forced colors, more contrast, less
 * transparency), a 2px dashed line runs along the same edges in its place. A screen reader hears
 * where more waits in the region's description.
 *
 * A region is its scroller with {@link fadeEdges} on it. Sizes are read by a resize observer, after
 * layout; a scroll reads its position alone and writes only while a fade changes its length, so it
 * costs nothing between the ends.
 */

import { noChange } from 'lit';
import { AsyncDirective } from 'lit/async-directive.js';
import { type DirectiveResult, type ElementPart, directive } from 'lit/directive.js';

import { cardGround, setSurfaceColor } from './surface';
import * as Localize from '../translations/localize';
import { boxesIn } from '../utils/content-box';
import { onceBoxed, watchSizes } from '../utils/rests';

/** How long a fade is where content scrolls, in CSS pixels. */
export const FADE = 32;

/** How long it is on a row of small controls: the filter's chips, the List Switcher, a to-do's pickers. */
export const SMALL_FADE = 24;

/** The room a focus ring keeps beyond the fade, which what takes focus is scrolled clear of. */
const RING = 4;

/**
 * How far from an end, in CSS pixels, a region counts as at it: positions can be fractional while
 * sizes are whole, and Chromium settles a mirrored strip a pixel short of its range.
 */
const EDGE_TOLERANCE = 1;

/**
 * Set on a region while something of it has scrolled past its top, for the ground of what stays there
 * (`styles/pinned.ts`) and for a line under what stands over it, as the day's name over a narrow
 * month's list.
 */
const SCROLLED = 'data-scrolled-under';

/** Set on a region while something of it has scrolled past its start, under what stays there. */
const SCROLLED_BESIDE = 'data-scrolled-beside';

/** The color what stays in place stands on, written on the region (`styles/pinned.ts`). */
const GROUND = '--calendar-card-ground';

/** How long after its last scroll a region's description is written, in milliseconds. */
const SETTLED = 200;

/** Where a fade is a line instead. */
const LINES =
  '(forced-colors: active), (prefers-contrast: more), (prefers-reduced-transparency: reduce)';

/** What stays in place over a region while the rest scrolls, in CSS pixels, which never fades. */
export interface FadePins {
  /** Whether something lies under what stays at its start though nothing has scrolled, as days laid before the first. */
  readonly beside?: boolean;
  /** What stays at its top, as pinned day headers. */
  readonly top?: number;
  /**
   * How much of its top stays in place while the rest scrolls sideways, which that fade leaves
   * alone, as a day's date over its lanes.
   */
  readonly still?: number;
  /** How long the fade under that is at most, where what lies there says itself that it goes on. */
  readonly under?: number;
  /** The same for the one at the foot. */
  readonly over?: number;
  /** What stays at its foot, as a panel's buttons. */
  readonly bottom?: number;
  /** What stays at its inline start, as the hour axis or List's dates. */
  readonly start?: number;
  /**
   * How far from its inline start nothing is drawn at all once it has scrolled that way: the
   * room before what stays there, which what scrolls would otherwise show in.
   */
  readonly cut?: number;
  /**
   * The same before its inline end, while more waits there: the card's own room, which the region
   * takes in for what is drawn past its last column. The fade ends where that begins.
   */
  readonly cutEnd?: number;
  /**
   * How long the fade at its inline start is at most, in a region that rests on whole columns:
   * the room before the first one in view, which what is scrolled into view keeps, and no more.
   */
  readonly lead?: number;
  /** The same at its inline end: the room after the last whole column in view. */
  readonly trail?: number;
  /** The room there while a key has something focused in it, whose ring the fade leaves clear. */
  readonly trailFocused?: number;
  /**
   * The room what is scrolled into view keeps from the top besides the fade: `top`, unless what
   * scrolls keeps it by a scroll margin of its own.
   */
  readonly clearTop?: number;
  /** Whether what stays at its foot already says that more waits, so no line is drawn there. */
  readonly footSays?: boolean;
}

/** How one region fades. */
export interface FadeOptions {
  /** Which ways it scrolls. */
  readonly axis: 'x' | 'y' | 'both';
  /** Whether it is a row of small controls. */
  readonly small?: boolean;
  /** Whether it does not scroll now, as chips that fit. */
  readonly off?: boolean;
  /**
   * How much it keeps at its top, at rest, of what came before, where it rests on whole rows: the
   * fade there covers no more, and a row comes to rest right under it, so its first line is whole.
   */
  readonly before?: number;
  /** The same at its foot, of what comes after. */
  readonly after?: number;
  /**
   * Whether what draws it brings what takes focus into view itself, as one on its way to another
   * page does, which a scroll from here would stop.
   */
  readonly follows?: boolean;
  /**
   * Whether it rests on whole columns, or whole rows where it scrolls down alone, so that nothing of
   * it changes while it is scrolled along them: WebKit snaps at once where a scroller's mask does, and
   * then goes one too far.
   */
  readonly snaps?: boolean;
  /** Reads what stays in place over it. */
  readonly pins?: (region: HTMLElement) => FadePins;
  /**
   * What the color under what stays there is written on, where something beside the region stands over
   * it as well: a box around both. The region itself otherwise.
   */
  readonly ground?: (region: HTMLElement) => HTMLElement | null;
  /**
   * What it is called where neither it nor `says` has a role of its own: it is a group of that name
   * while more waits past any edge, or while `group` says so, since a description is heard only on
   * a named element.
   */
  readonly name?: string;
  /** Whether it is that group whether or not it scrolls. */
  readonly group?: boolean;
  /** Whether it is a region of that name instead, always: a place to go to, as the events area. */
  readonly region?: boolean;
  /** The named element around it that says what waits in its place, as the dialog it fills. */
  readonly says?: string;
}

/** An edge, by its physical side: a mask, a line and "to the left" alike need no mirroring. */
type Side = 'top' | 'right' | 'bottom' | 'left';

const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];

const NO_FADE: Readonly<Record<Side, number>> = { top: 0, right: 0, bottom: 0, left: 0 };

/** The words for each side, in the order they are said. */
const WORDS = {
  top: 'moreAbove',
  bottom: 'moreBelow',
  left: 'moreLeft',
  right: 'moreRight',
} as const satisfies Record<Side, keyof Localize.CardTranslations>;

/** A region's sizes, read once after layout. */
interface Measured {
  /** How far it scrolls down, and sideways. */
  readonly maxY: number;
  readonly maxX: number;
  /** Whether it reads from right to left, where `scrollLeft` runs from 0 to minus its range. */
  readonly rtl: boolean;
  /** What stays in place at each side, and how long a fade is at most along each axis. */
  readonly pin: Readonly<Record<Side, number>>;
  /** What of it at the top no sideways fade covers. */
  readonly still: number;
  /** What of it at the top `scroll-padding` keeps clear of. */
  readonly clearTop: number;
  /** The longest a fade at the top is, and what rests under it stands clear of besides. */
  readonly before: number | undefined;
  readonly after: number | undefined;
  readonly longY: number;
  readonly longX: number;
  /** How far from its inline start nothing is drawn once it has scrolled, and before its end. */
  readonly cut: number;
  readonly cutEnd: number;
  /** How long a fade is at most at its inline start and end, or Infinity where nothing says. */
  readonly lead: number;
  readonly trail: number;
  readonly trailFocused: number;
  readonly footSays: boolean;
  /** Whether something lies under what stays at its start, scrolled or not. */
  readonly beside: boolean;
  /** The scroll bars it draws beside its content: the upright one's width, the level one's height. */
  readonly barX: number;
  readonly barY: number;
}

/**
 * A region but for a strip at either side, where nothing is drawn: without its scroll bars, which stand
 * at the far side of a strip or run under both.
 *
 * @param cut - How wide each strip is, the left one first
 * @param bars - How wide the upright scroll bar is at either side, 0 for the one without
 * @param level - How high the level one is
 * @returns The shape, or nothing where no strip is cut
 */
function uncut(
  cut: readonly [number, number],
  bars: readonly [number, number],
  level: number,
): string {
  if (!cut[0] && !cut[1]) return '';
  const end = (length: number) => (length ? `calc(100% - ${px(length)})` : '100%');
  const [left, right] = [px(cut[0] + bars[0]), end(cut[1] + bars[1])];
  const [barLeft, barRight, foot] = [px(bars[0]), end(bars[1]), end(level)];
  const corners = [
    [left, '0px'],
    [right, '0px'],
    [right, foot],
    [barRight, foot],
    [barRight, '0px'],
    ['100%', '0px'],
    ['100%', '100%'],
    ['0px', '100%'],
    ['0px', '0px'],
    [barLeft, '0px'],
    [barLeft, foot],
    [left, foot],
  ];
  return `polygon(${corners.map((corner) => corner.join(' ')).join(', ')})`;
}

/** Where more waits past the regions that say so on one element, as one inside another does. */
const told = new WeakMap<Element, Map<Region, string>>();

/** Says on an element where more waits past any of its regions, and gives what it says. */
function tell(named: Element): string {
  const waiting = [...(told.get(named)?.values() ?? [])].join();
  const words = Localize.getTranslations(languages.get(named.getRootNode())?.() ?? '');
  const said = (Object.keys(WORDS) as Side[])
    .filter((side) => waiting.includes(side))
    .map((side) => words[WORDS[side]])
    .join(', ');
  if (said !== (named.getAttribute('aria-description') ?? '')) {
    if (said) named.setAttribute('aria-description', said);
    else named.removeAttribute('aria-description');
  }
  return said;
}

/**
 * How far a region is scrolled from where it rests on a whole row, for one whose top has no fade there:
 * it grows with the row that is cut.
 */
export const offRest = new WeakMap<Element, () => number>();

/** The language the regions of each root describe themselves in (`speakEdges`). */
const languages = new WeakMap<Node, () => string>();

/** The regions fading now, which a change of `LINES` draws again. */
const fading = new Set<Region>();

let lines: MediaQueryList | null | undefined;

/** Whether a line stands in for the fade. */
function drawsLines(): boolean {
  if (lines === undefined) {
    lines = (typeof window !== 'undefined' && window.matchMedia?.(LINES)) || null;
    lines?.addEventListener?.('change', () => {
      for (const region of [...fading]) region.redraw();
    });
  }
  return lines?.matches ?? false;
}

/** A length as CSS, to a hundredth of a pixel: a pinned row's height keeps its fraction. */
const px = (length: number): string => `${Math.round(length * 100) / 100}px`;

/**
 * One axis's fade as a gradient: from its first side to its last, clear where something stays in
 * place, and paling to nothing toward an edge where more waits.
 *
 * @param way - The gradient's direction
 * @param first - What stays at its first side and how long the fade there is
 * @param last - The same at its last side
 * @param bar - The scroll bar beside its last side, which a fade ends before
 * @param cut - How much of its first side is not drawn, and of its last
 * @returns The gradient
 */
function gradient(
  way: string,
  first: readonly [number, number],
  last: readonly [number, number],
  bar: number,
  cut: readonly [number, number],
): string {
  const stops: string[] = [];
  const end = (length: number) => (length ? `calc(100% - ${px(length)})` : '100%');
  if (cut[0]) stops.push(`#0000 ${px(cut[0])}`, `#000 ${px(cut[0])}`);
  if (first[1]) {
    stops.push(`#000 ${px(first[0])}`, `#0000 ${px(first[0])}`, `#000 ${px(first[0] + first[1])}`);
  }
  if (last[1]) {
    const from = last[0] + bar;
    stops.push(`#000 ${end(from + last[1])}`, `#0000 ${end(from)}`, `#000 ${end(from)}`);
  }
  if (cut[1]) stops.push(`#000 ${end(cut[1] + bar)}`, `#0000 ${end(cut[1] + bar)}`);
  return `linear-gradient(${way}, ${stops.join(', ')})`;
}

let inRound = false;

/** The regions first drawn in that round, which are observed once it is over. */
const unobserved = new Set<() => void>();

/**
 * Said by a resize observer whose callback may have the card draw, inside a region or on it. What the
 * browser hears of then has to be further in than what it told of first, so a region observed again
 * there would be put off to the next frame, with an error on the page ("ResizeObserver loop completed
 * with undelivered notifications"). Until the round is over, regions are measured at once instead.
 */
export function inSizeRound(): void {
  if (inRound) return;
  inRound = true;
  setTimeout(() => {
    inRound = false;
    for (const observe of unobserved) observe();
    unobserved.clear();
  }, 0);
}

/** One region that scrolls, and its fade. */
class Region {
  private _options!: FadeOptions;
  private _measured: Measured | null = null;
  /** The sides more waits past, joined, as last drawn, and as its description last said. */
  private _waiting = '';
  private _said = '';
  /** The element it says so on, maybe with others ({@link told}). */
  private _named: Element | null = null;
  private _settling?: ReturnType<typeof setTimeout>;
  /** How far it is from each end, up to a fade's length: what a scroll compares with. */
  private readonly _near = [-1, -1, -1, -1];
  /** How far along them it was scrolled as it was last drawn, and what waits for one that snaps to rest. */
  private _from = 0;
  private _resting?: ReturnType<typeof setTimeout>;
  /** Whether it scrolled since its description began to wait for that to settle. */
  private _scrolled = false;
  private _drawn = '';
  private _padding = '';
  /** Whether what it holds has scrolled under what is over it ({@link SCROLLED}). */
  private _under = false;
  /** Whether it has scrolled under what stays at its start ({@link SCROLLED_BESIDE}). */
  private _beside = false;
  /** The card whose color the ground under what stays has, while there is one (`_ground`). */
  private _card: HTMLElement | null = null;
  /** How long a fade is at most while something focused needs the room (`_onFocus`). */
  private _roomY = Infinity;
  private _roomX = Infinity;
  /** Whether something held over it follows a pointer, which no fade may pale (`holdEdges`). */
  private _held = false;
  private _line: HTMLElement | null = null;
  private _listens = false;
  private _children: Element[] = [];
  private _due = false;
  private _sizes?: ResizeObserver;
  /** Whether the region's own box is among what that observes. */
  private _observed = false;

  constructor(private readonly _element: HTMLElement) {}

  /**
   * Takes what its template says, and has it measured once the template is drawn and laid out:
   * observing an element again reports it again, in this frame, before it is painted.
   *
   * @param options - How it fades
   */
  update(options: FadeOptions): void {
    this._options = options;
    this._group();
    if (this._due) return;
    this._due = true;
    queueMicrotask(() => this._watch());
  }

  /** Takes what it keeps at its ends by now, without its template drawn again. */
  keep(ends: Pick<FadeOptions, 'before' | 'after'>): void {
    this._options = { ...this._options, ...ends };
    this.measure();
  }

  /** Observes the region and what it draws directly, once its template has drawn it. */
  private _watch(): void {
    this._due = false;
    const element = this._element;
    if (typeof ResizeObserver === 'undefined' || !element.isConnected) return;
    const sizes = (this._sizes ??= watchSizes(() => this.measure()));
    const children: Element[] = this._options.off ? [] : boxesIn(element);
    for (const child of this._children) if (!children.includes(child)) sizes.unobserve(child);
    for (const child of children) if (!this._children.includes(child)) sizes.observe(child);
    this._children = children;
    if (inRound) {
      this.measure();
      if (!this._observed) unobserved.add(this._observe);
      return;
    }
    this._observed = true;
    sizes.unobserve(element);
    sizes.observe(element);
  }

  /** Observes the region itself, once the round it was first drawn in is over. */
  private readonly _observe = (): void => {
    this._observed = true;
    this._sizes!.observe(this._element);
  };

  /** Reads the region's sizes and draws its fade for them. */
  measure(): void {
    const element = this._element;
    const { axis, off, small, pins } = this._options;
    const down = off || axis === 'x' ? 0 : element.scrollHeight - element.clientHeight;
    const across = off || axis === 'y' ? 0 : element.scrollWidth - element.clientWidth;
    const maxY = down > EDGE_TOLERANCE && element.clientHeight > 0 ? down : 0;
    const maxX = across > EDGE_TOLERANCE && element.clientWidth > 0 ? across : 0;
    const stays = pins?.(element) ?? {};
    // Days that slide lie beside those in view whether the area could be scrolled to them or not.
    if (!maxY && !maxX && !stays.beside) {
      this._measured = null;
      this._listen(false);
      this._draw();
      this._keepClear();
      return;
    }
    const rtl = getComputedStyle(element).direction === 'rtl';
    const { start = 0, cutEnd = 0 } = stays;
    const pin = {
      top: stays.top ?? 0,
      right: rtl ? start : cutEnd,
      bottom: stays.bottom ?? 0,
      left: rtl ? cutEnd : start,
    };
    const length = small ? SMALL_FADE : FADE;
    const longest = (room: number) => Math.max(0, Math.min(length, room / 3));
    const longY = longest(element.clientHeight - pin.top - pin.bottom);
    const longX = longest(element.clientWidth - start - cutEnd);
    this._measured = {
      maxY,
      maxX,
      rtl,
      pin,
      longY,
      longX,
      still: stays.still ?? 0,
      clearTop: stays.clearTop ?? pin.top,
      before: stays.under ?? this._options.before,
      after: stays.over ?? this._options.after,
      cut: stays.cut ?? 0,
      cutEnd,
      lead: stays.lead ?? Infinity,
      trail: stays.trail ?? Infinity,
      trailFocused: stays.trailFocused ?? Infinity,
      footSays: stays.footSays ?? false,
      beside: stays.beside ?? false,
      barX: Math.max(0, element.offsetWidth - element.clientWidth),
      barY: Math.max(0, element.offsetHeight - element.clientHeight),
    };
    this._keepClear();
    this._listen(true);
    // The next scroll compares with what this drew, not with where the last one was.
    this._near.fill(-1);
    // The line stands where the region does, which may have moved.
    this._drawn = '';
    this._draw();
    // A theme changed since redraws the card, which measures this.
    this._ground();
  }

  /** Stops watching it, as it leaves the page. A return measures it anew (`update`). */
  release(): void {
    this._sizes?.disconnect();
    this._observed = false;
    unobserved.delete(this._observe);
    if (this._named && told.get(this._named)?.delete(this)) tell(this._named);
    this._children = [];
    clearTimeout(this._settling);
    clearTimeout(this._resting);
    this._settling = this._resting = undefined;
    this._listen(false);
    this._followCard(false);
    this._drawLine(null, []);
    this._drawn = '';
  }

  /** Draws it again as it stands, for a change of what stands in for the fade. */
  readonly redraw = (): void => {
    if (onceBoxed(this._element.getRootNode() as ShadowRoot, this.redraw)) return;
    this._drawn = '';
    this._draw();
  };

  /** Draws no fade while something is held over the region, and the fades again after. */
  hold(held: boolean): void {
    if (held === this._held) return;
    this._held = held;
    this._draw();
  }

  /**
   * How far what takes focus stays from either side, the left one first: the fade there and a ring's room.
   * A browser scrolls for it before the region hears of the focus, so this goes by the fade as it is then
   * (`trailFocused`): by the longer one, a column at rest would move on and come back.
   */
  private _clearX(m: Measured): [number, number] {
    const most = Math.min(m.longX, this._roomX) + RING;
    const start = Math.min(most, m.lead);
    const end = Math.min(most, m.trail, m.trailFocused);
    return m.rtl ? [end, start] : [start, end];
  }

  /** Writes the room what is scrolled into view keeps from its edges: the fades as they are now. */
  private _keepClear(): void {
    const m = this._measured;
    let padding = '';
    if (m) {
      const y = m.maxY ? Math.min(m.longY, this._roomY) + RING : 0;
      const [left, right] = m.maxX ? this._clearX(m) : [0, 0];
      const { pin } = m;
      padding = [
        m.maxY ? m.clearTop + (m.before ?? y) : 0,
        pin.right + right,
        m.maxY ? pin.bottom + y : 0,
        pin.left + left,
      ]
        .map(px)
        .join(' ');
    }
    if (padding === this._padding) return;
    this._padding = padding;
    if (padding) this._element.style.setProperty('scroll-padding', padding);
    else this._element.style.removeProperty('scroll-padding');
  }

  /** Follows its position and its focus only while there is anywhere to scroll. */
  private _listen(on: boolean): void {
    if (on === this._listens) return;
    this._listens = on;
    const element = this._element;
    const change = on ? 'addEventListener' : 'removeEventListener';
    element[change]('scroll', this._onScroll, { passive: true });
    element[change]('focusin', this._onFocus);
    element[change]('focusout', this._onBlur);
    if (on) fading.add(this);
    else fading.delete(this);
    this._roomY = this._roomX = Infinity;
  }

  /** Every frame of a scroll: its position, and nothing else until an end is near enough to tell. */
  private readonly _onScroll = (ev: Event): void => {
    const m = this._measured;
    if (!m || ev.target !== this._element) return;
    this._scrolled = true;
    if (this._snapsOn()) return;
    const top = m.maxY ? this._element.scrollTop : 0;
    const from = m.maxX ? Math.abs(this._element.scrollLeft) : 0;
    const near = this._near;
    const now = [
      Math.min(top, offRest.get(this._element)?.() ?? top),
      m.maxY - top,
      from,
      m.maxX - from,
    ];
    let same = true;
    for (let at = 0; at < 4; at += 1) {
      const length = Math.min(now[at], FADE);
      if (near[at] === length) continue;
      near[at] = length;
      same = false;
    }
    if (!same) this._draw(true);
  };

  /**
   * Shortens the fades while something a key focused in the region needs the room between them,
   * to what it leaves (WCAG 2.4.11), and brings it there itself: a browser leaves in place what is
   * taller than the room was as it took focus.
   */
  private readonly _onFocus = (ev: Event): void => {
    const target = ev.target as HTMLElement;
    const measured = this._measured;
    if (!measured || target === this._element || !target.matches(':focus-visible')) return;
    const element = this._element;
    const { pin } = measured;
    const left = (room: number, size: number) => Math.max(0, (room - size - 2 * RING) / 2);
    this._roomY = left(element.clientHeight - pin.top - pin.bottom, target.offsetHeight);
    this._roomX = left(element.clientWidth - pin.left - pin.right, target.offsetWidth);
    this._keepClear();
    this._draw();
    if (this._options.follows) return;
    const scale = drawnScale(element);
    const region = element.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    /** How far to scroll for the item to stand between two edges, its start first. */
    const past = (from: number, to: number, start: number, end: number) =>
      start < from ? start - from : Math.max(0, Math.min(end - to, start - from));
    const top = (item.top - region.top) / scale;
    // What stays at the top is in view where it is, however far the rest is scrolled.
    const stays = top + target.offsetHeight <= pin.top && staysIn(element, target);
    if (measured.maxY && this._roomY < measured.longY && !stays) {
      const clear = this._roomY + RING;
      element.scrollTop += past(
        pin.top + clear,
        element.clientHeight - pin.bottom - clear,
        top,
        top + target.offsetHeight,
      );
    }
    // Sideways always: Chromium leaves what is cut by the edge where it is.
    if (measured.maxX) {
      const start = (item.left - region.left) / scale;
      const [left, right] = this._clearX(measured);
      element.scrollLeft += past(
        pin.left + left,
        element.clientWidth - pin.right - right,
        start,
        start + target.offsetWidth,
      );
    }
  };

  private readonly _onBlur = (): void => {
    if (this._roomY === Infinity) return;
    this._roomY = this._roomX = Infinity;
    this._keepClear();
    this._draw();
  };

  /**
   * Draws each edge's fade, or its line, for where the region stands. Only a length that changed
   * writes anything, so a scroll between the ends writes nothing.
   *
   * @param scrolling - Whether it is scrolling, when its description waits until it has settled
   */
  private _draw(scrolling = false): void {
    const m = this._measured;
    if (m && this._resting !== undefined) return;
    this._from = this._along;
    const wait: Record<Side, number> = { ...NO_FADE };
    const long = { ...wait };
    if (m) {
      const element = this._element;
      if (m.maxY) {
        wait.top = element.scrollTop;
        wait.bottom = m.maxY - wait.top;
      }
      if (m.maxX) {
        const from = m.rtl ? -element.scrollLeft : element.scrollLeft;
        wait.left = m.rtl ? m.maxX - from : from;
        wait.right = m.maxX - wait.left;
      }
      const focused = this._roomX !== Infinity;
      for (const side of SIDES) {
        if (wait[side] <= EDGE_TOLERANCE || this._held) continue;
        const most =
          side === 'top' || side === 'bottom'
            ? Math.min(m.longY, this._roomY)
            : Math.min(m.longX, this._roomX);
        const kept =
          side === 'top'
            ? Math.min(m.before ?? Infinity, offRest.get(this._element)?.() ?? Infinity)
            : side === 'bottom'
              ? (m.after ?? Infinity)
              : (side === 'right') === m.rtl
                ? m.lead
                : focused
                  ? Math.min(m.trail, Math.max(0, m.trailFocused - RING))
                  : m.trail;
        long[side] = Math.min(wait[side], most, kept);
      }
    }
    const waiting = SIDES.filter((side) => wait[side] > EDGE_TOLERANCE);
    this._waiting = waiting.join();
    this._describe(scrolling);
    // Under what stays from the first pixel on, where a fade allows one; never for a rubber band.
    const { scrollTop, scrollLeft } = this._element;
    const under = !!m?.maxY && scrollTop > 0;
    if (under !== this._under) {
      this._under = under;
      this._element.toggleAttribute(SCROLLED, under);
    }
    const beside = !!m && (m.beside || (!!m.maxX && (m.rtl ? -scrollLeft : scrollLeft) > 0));
    if (beside !== this._beside) {
      this._beside = beside;
      this._element.toggleAttribute(SCROLLED_BESIDE, beside);
    }
    this._followCard(under || beside);

    const asLine = waiting.length > 0 && drawsLines();
    // Which sides wait as well as how long each fades: what is cut goes by that, with no fade drawn too.
    const fades = asLine ? 'line' : SIDES.map((side) => px(long[side])).join();
    const drawn = `${fades} ${this._waiting}`;
    if (drawn === this._drawn) return;
    this._drawn = drawn;
    // A line stands in for the fades alone: what is not drawn at all stays away.
    this._mask(m, asLine ? NO_FADE : long, wait);
    this._drawLine(asLine ? m : null, waiting);
  }

  /** How far it is scrolled along what it rests on. */
  private get _along(): number {
    return this._options.axis === 'y' ? this._element.scrollTop : this._element.scrollLeft;
  }

  /** Whether it snaps and is on its way there: what it is drawn with waits until it rests. */
  private _snapsOn(): boolean {
    if (!this._options.snaps || this._along === this._from) return false;
    clearTimeout(this._resting);
    this._resting = setTimeout(() => {
      this._resting = undefined;
      this._draw();
    }, SETTLED);
    return true;
  }

  /**
   * Has what stays in place stand on the card's color while something is scrolled under it, read as
   * that begins and once the card has faded into another, as with a theme.
   */
  private _followCard(on: boolean): void {
    if (!this._options.pins || on === !!this._card) return;
    this._card?.removeEventListener('transitionend', this._ground);
    this._card = on ? this._element.closest<HTMLElement>('ha-card') : null;
    this._card?.addEventListener('transitionend', this._ground);
    this._ground();
  }

  /** Writes that color, on the region or on what `ground` names (`styles/pinned.ts`). */
  private readonly _ground = (ev?: Event): void => {
    const card = this._card;
    if (card && (!ev || ev.target === card)) {
      const on = this._options.ground?.(this._element) ?? this._element;
      setSurfaceColor(on, GROUND, cardGround(card));
    }
  };

  /**
   * Masks the region, or takes its mask away where no edge fades. What it cuts is clipped as well: a mask
   * hides what stands there and leaves it to be pressed.
   */
  private _mask(
    m: Measured | null,
    long: Readonly<Record<Side, number>>,
    wait: Readonly<Record<Side, number>>,
  ): void {
    const layers: string[] = [];
    const places: string[] = [];
    const sizes: string[] = [];
    const joins: string[] = [];
    let clip = '';
    const layer = (image: string, place = '0 0', size = '100% 100%', join = 'add') => {
      layers.push(image);
      places.push(place);
      sizes.push(size);
      joins.push(join);
    };
    if (m) {
      const { pin, rtl } = m;
      // Right to left the upright scroll bar stands at the left, before the gradient's first side.
      const barLeft = rtl ? m.barX : 0;
      const barRight = rtl ? 0 : m.barX;
      const cut: [number, number] = rtl ? [m.cutEnd, m.cut] : [m.cut, m.cutEnd];
      if (wait.left <= EDGE_TOLERANCE) cut[0] = 0;
      if (wait.right <= EDGE_TOLERANCE) cut[1] = 0;
      clip = uncut(cut, [barLeft, barRight], m.barY);
      const y = long.top || long.bottom;
      const x = long.left || long.right || cut[0] || cut[1];
      if (y || x) {
        const whole = 'linear-gradient(#000 0 0)';
        if (m.barX) layer(whole, rtl ? '0 0' : '100% 0', `${px(m.barX)} 100%`);
        if (m.barY) layer(whole, '0 100%', `100% ${px(m.barY)}`);
      }
      if (y) {
        const down = gradient(
          'to bottom',
          [pin.top, long.top],
          [pin.bottom, long.bottom],
          m.barY,
          [0, 0],
        );
        layer(down, undefined, undefined, x ? 'intersect' : 'add');
      }
      if (x) {
        if (m.still) layer('linear-gradient(#000 0 0)', '0 0', `100% ${px(m.still)}`);
        layer(
          gradient('to right', [pin.left + barLeft, long.left], [pin.right, long.right], barRight, [
            cut[0] && cut[0] + barLeft,
            cut[1],
          ]),
        );
      }
    }
    const { style } = this._element;
    if (clip) style.setProperty('clip-path', clip);
    else style.removeProperty('clip-path');
    const write = (property: string, value: string, prefixed = value) => {
      // The prefixed name first: browsers that know both keep the standard one, written last.
      for (const [name, set] of [
        [`-webkit-mask-${property}`, prefixed],
        [`mask-${property}`, value],
      ]) {
        if (layers.length) style.setProperty(name, set);
        else style.removeProperty(name);
      }
    };
    write('image', layers.join(', '));
    write('position', places.join(', '));
    write('size', sizes.join(', '));
    write('repeat', 'no-repeat');
    write(
      'composite',
      joins.join(', '),
      joins.map((join) => (join === 'intersect' ? 'source-in' : 'source-over')).join(', '),
    );
  }

  /**
   * Draws the dashed line along the edges where more waits, in a box of its own over the region:
   * what scrolls would carry one inside it along. Every color is the popover's or the card's
   * secondary text; forced colors make it the system's text color.
   */
  private _drawLine(m: Measured | null, waiting: readonly Side[]): void {
    const element = this._element;
    if (!m || !element.parentNode) {
      this._line?.remove();
      this._line = null;
      return;
    }
    const line = (this._line ??= document.createElement('div'));
    if (element.nextSibling !== line) element.after(line);
    line.className = 'edge-line';
    line.setAttribute('aria-hidden', 'true');
    const { pin } = m;
    const width = (side: Side) =>
      waiting.includes(side) && !(side === 'bottom' && m.footSays) ? '2px' : '0';
    line.style.cssText =
      'position:absolute;box-sizing:border-box;margin:0;pointer-events:none;z-index:9;' +
      `left:${px(element.offsetLeft + pin.left + (m.rtl ? m.barX : 0))};` +
      `top:${px(element.offsetTop + pin.top)};` +
      `width:${px(element.clientWidth - pin.left - pin.right)};` +
      `height:${px(element.clientHeight - pin.top - pin.bottom)};` +
      'border-style:dashed;border-color:var(--dim-text, var(--secondary-text-color));' +
      `border-width:${SIDES.map(width).join(' ')}`;
  }

  /**
   * Says where more waits, for a screen reader: at once as the region is measured, and once a
   * scroll has settled, never while it moves.
   *
   * @param scrolling - Whether it is scrolling
   */
  private _describe(scrolling: boolean): void {
    if (scrolling) {
      // One timer from when an end came or went, armed again while the scroll goes on.
      if (this._settling !== undefined) return;
      this._scrolled = false;
      this._settling = setTimeout(() => {
        this._settling = undefined;
        this._describe(this._scrolled);
      }, SETTLED);
      return;
    }
    const { says } = this._options;
    const named = says ? this._element.closest(says) : this._element;
    if (!named) return;
    told.set(named, (told.get(named) ?? new Map<Region, string>()).set(this, this._waiting));
    this._named = named;
    const said = tell(named);
    if (said === this._said) return;
    this._said = said;
    this._group();
  }

  /** Makes a region without a role a named group while it has something to say (`FadeOptions.name`). */
  private _group(): void {
    const { name, group, region } = this._options;
    if (name === undefined) return;
    const element = this._element;
    if (group || region || this._said) {
      const role = region ? 'region' : 'group';
      if (element.getAttribute('role') !== role) element.setAttribute('role', role);
      if (element.getAttribute('aria-label') !== name) element.setAttribute('aria-label', name);
    } else if (element.hasAttribute('role')) {
      element.removeAttribute('role');
      element.removeAttribute('aria-label');
    }
  }
}

/** Whether something in a region, or what holds it there, stays in place as the region scrolls down. */
function staysIn(region: HTMLElement, target: HTMLElement): boolean {
  for (let at: HTMLElement | null = target; at && at !== region; at = at.parentElement) {
    const { position, top } = getComputedStyle(at);
    if (position === 'sticky' && top !== 'auto') return true;
  }
  return false;
}

/**
 * How much larger an element is drawn than it is laid out, while a transform scales it, as the
 * full-size card grows: what a box read from the page is divided by, since a fade is laid out.
 * `offsetWidth` is rounded, and half a pixel of a width comes to more than one along a list, so a width no
 * more than that apart is no scale, and one that is scaled is read to the fraction.
 *
 * @param element - The element
 * @returns The scale, 1 where nothing is laid out
 */
export function drawnScale(element: HTMLElement): number {
  const laid = element.offsetWidth;
  const drawn = element.getBoundingClientRect().width;
  if (laid <= 0 || Math.abs(drawn - laid) < 1) return 1;
  const style = getComputedStyle(element);
  const edges = [
    style.paddingLeft,
    style.paddingRight,
    style.borderLeftWidth,
    style.borderRightWidth,
  ];
  const exact = [style.width, ...(style.boxSizing === 'border-box' ? [] : edges)]
    .map(parseFloat)
    .reduce((sum, each) => sum + each);
  // Not where a scroll bar takes some of the width.
  return drawn / (Math.abs(exact - laid) < 1 ? exact : laid) || 1;
}

/** Each region, by its scroller. */
const regions = new WeakMap<Element, Region>();

/**
 * Says which language the regions drawn in a root describe themselves in: the card's, in the card
 * and in each panel it opens. Said once, and asked as a description is written.
 *
 * @param root - The card's or the panel's root
 * @param language - Answers the language
 */
export function speakEdges(root: Node, language: () => string): void {
  languages.set(root, language);
}

/**
 * Measures a region again now, where something outside it moved what stays in place over it, or
 * before something is scrolled into view in it. Nothing for an element that is no region.
 *
 * @param element - Its scroller
 */
export function measureEdges(element: Element | null | undefined): void {
  if (element) regions.get(element)?.measure();
}

/**
 * Has a region keep other room at its ends than it was drawn with, until it is drawn again: as it is
 * scrolled, where a draw is the whole card's.
 *
 * @param element - Its scroller
 * @param ends - How much of what comes before and after it shows at rest (`FadeOptions`)
 */
export function keepEdges(
  element: Element | null | undefined,
  ends: Pick<FadeOptions, 'before' | 'after'>,
): void {
  if (element) regions.get(element)?.keep(ends);
}

/**
 * Writes the ground of what stays in place over the events area before it is scrolled, for one that is
 * from its first picture on: everything in it inherits the color, and is styled once more where that
 * comes after it is laid out.
 *
 * @param area - The events area
 * @returns Writes it, once whoever asked has read what they need too
 */
export function groundFor(area: HTMLElement): () => void {
  const card = area.closest('ha-card');
  const color = card ? cardGround(card) : undefined;
  return () => setSurfaceColor(area, GROUND, color);
}

/**
 * Has a region draw no fade while a pointer holds something over it that is drawn inside it, as an
 * event being moved or drawn in Grid: a mask pales everything in the region, whatever lies on top.
 *
 * @param element - Its scroller
 * @param held - Whether something is held
 */
export function holdEdges(element: Element | null | undefined, held: boolean): void {
  if (element) regions.get(element)?.hold(held);
}

/** Fades what a region scrolls at the edges where more waits: `<div ${fadeEdges({ … })}>`. */
export const fadeEdges: (options: FadeOptions) => DirectiveResult = directive(
  class extends AsyncDirective {
    private _region?: Region;
    private _options?: FadeOptions;

    render(_options: FadeOptions): typeof noChange {
      return noChange;
    }

    override update(part: ElementPart, [options]: [FadeOptions]): typeof noChange {
      const element = part.element as HTMLElement;
      this._options = options;
      if (!this._region) regions.set(element, (this._region = new Region(element)));
      this._region.update(options);
      return noChange;
    }

    protected override disconnected(): void {
      this._region?.release();
    }

    protected override reconnected(): void {
      if (this._options) this._region?.update(this._options);
    }
  },
);
