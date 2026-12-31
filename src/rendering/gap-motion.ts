/**
 * Opens a day out of a month, and a month out of the year, like a gap. For a day, the weeks before its
 * own leave upward, those after it downward with the list under them. Its own week fades, but for its
 * dates: each goes to its place in the week over the day (`week-row.ts`), wherever that is, as that week
 * may be wider or narrower than the month. The way back closes the gap.
 *
 * What moves is copies, in as few groups as there are ways to go, over a view that is out of sight
 * until they are done. On the way in they are made and under way before the card works out the day, on
 * the way back what stood there fades meanwhile: only `transform` and `opacity` change, so the browser
 * goes on moving them however long the card takes. The next draw waits for the one frame that hands
 * them over (`handedOver`).
 *
 * The copies stand in a root of their own with the card's stylesheets, so nothing the card looks for in
 * itself finds them, no id is there twice, and neither a press, focus nor a screen reader gets to them.
 *
 * The year comes apart the same way around the month pressed, whose months stand in rows or side by
 * side. It takes several times as long to draw as a month, so its copies are kept for the way back,
 * where they close at once, and the year drawn meanwhile takes their place.
 *
 * Between several days of Grid and one, the day opens from its column, and the dates over them go to the
 * week over the one day, or back.
 */

import * as Activation from './activation';
import { SELECTED_TILE } from './day-tile';
import type { LandReason, MotionOwner, MotionTicket } from './motion-ticket';
import { TileFlight } from './tile-flight';
import { TIMING } from '../config/constants';
import { computedPx } from '../utils/content-box';
import * as Dates from '../utils/dates';
import { pageKey } from '../utils/paging';
import { fromFirstFrame, staysStill } from '../utils/switch-motion';

/** Fast at once, slow to arrive. */
const EASING = 'cubic-bezier(0.25, 0.1, 0.1, 1)';

/** How a date travels: from rest, since it sets out once what it goes to is drawn (backlog item 1058). */
const TRAVELS = 'ease-in-out';

/** How much farther than out of sight the weeks before a day's go, in pixels: its dates come close behind. */
const AHEAD = 32;

/** How much of a day stays in sight until the month it goes back to is there. */
const STAYS = 0.35;

/** What stands beside or under a small month's weeks, its list of days that scrolls on left aside. */
const AROUND = '.month-foot, .month-hint, .month-day-list';

/** Stands for the card around its copies: a second `ha-card` would start over, and card-mod with it. */
const CARD = 'gap-card';

/** What a copy's surroundings draw beside themselves, as a cell its tint. */
const BARE_TOO = '[data-bare]::before,[data-bare]::after{content:none!important}';

/** The card where a style names it, and not a property such as `--ha-card-border-radius`. */
const CARD_NAMED = /(^|[^-\w])ha-card(?![-\w])/g;

/** What stays in view while what it names goes by. */
const PINNED =
  '.month-day-list-header, .year-dates-name, .year-name, .year-label, .year-says, .columns-name, .columns-label';

/** A month in the year, in each of its modes. */
const MONTHS = '.year-month, .columns-month, .year-dates-month';

/** What a week or a row of names never holds, so nobody looks for it there: something scrolled. */
const NEVER_SCROLLS =
  '.month-week, .month-weekdays, .week-row, .month-days-day, .year-month, .year-dates, .year-dates-month';

/** What draws the pale ends of something that scrolls. */
const MASK = ['image', 'position', 'size', 'repeat', 'composite'].map((name) => `mask-${name}`);

/** The rest of such a mask: what it leaves out. Each in front of the mask's own. */
const LEFT_OUT = ['linear-gradient(#000 0 0)', '0 0', '100% 100%', 'no-repeat', 'exclude'];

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
  clipPath: 'none',
  contain: 'none',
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
  /** Has the dates over Grid's days stay at its top now, if they do (`ScrollController.pinNow`). */
  pinHead(): void;
  /** Whether the week over the day stays drawn: one a low card gives up goes before a frame paints. */
  weekShown(): boolean;
  /** Hides a day's tile wherever it is drawn, now and in every draw (`DayTile.drawing`). */
  holdTile(key: string): void;
  /** Shows it again, where the hold is still that day's, and draws nothing for that. */
  releaseTile(key: string): void;
}

/** What opens or closes: a day's week in a month, a month in the year, or a day out of several beside it. */
export type GapAt = GapAround | { readonly kind: 'columns'; readonly date?: Date };

interface GapAround {
  readonly kind: 'week' | 'month';
  readonly date: Date;
  /** For a month: what the year is drawn from, or undefined where that may not be known any more. */
  readonly from?: ReadonlyArray<unknown>;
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

/** The copies a year came apart in, which close again on the way back to it. */
interface Kept {
  readonly date: Date;
  readonly from: ReadonlyArray<unknown>;
  readonly layer: HTMLElement;
  /** What went away, and how far. */
  readonly ways: ReadonlyArray<{ what: HTMLElement; by: number; sideways: boolean }>;
  /** What faded: the month itself, and the names over the year. */
  readonly month: HTMLElement;
  readonly names: HTMLElement | null;
  /** The card's color over the ends that pale. */
  ends: HTMLElement[];
  /** How large the card was, and where on it the month stood. */
  readonly size: string;
  readonly place: { readonly left: number; readonly top: number };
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

/** How far something shows, with all that it stands in as far as another element. */
function palenessOf(element: HTMLElement, within: HTMLElement): number {
  let shows = 1;
  for (let each = element; each !== within; each = each.parentElement!) {
    shows *= Number(getComputedStyle(each).opacity || 1);
  }
  return shows;
}

/** Where a date stands on the screen, by its middle, and how large it is written. */
interface Stand {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

function standOf(date: HTMLElement): Stand {
  const { left, right, top, bottom } = boxOf(date);
  const size = computedPx(getComputedStyle(date).fontSize) || 1;
  return { x: (left + right) / 2, y: (top + bottom) / 2, size };
}

/** The same on its card, wherever that is on the screen. */
function standOn(card: HTMLElement, date: HTMLElement): Stand {
  const [{ left, top }, { x, y, size }] = [boxOf(card), standOf(date)];
  return { x: x - left, y: y - top, size };
}

/** What takes a date from where it stands to another place, in the size of that. */
function wayTo(to: Stand, from: Stand): string {
  const by = `translate(${to.x - from.x}px, ${to.y - from.y}px)`;
  const scale = to.size / from.size;
  return Math.abs(scale - 1) < 0.01 ? by : `${by} scale(${scale})`;
}

/** The days of a week, in a month or in the week over a day, and their numbers and marks, each after its day. */
const DAYS = '.month-day, .week-day, .grid-day-header';
const DATES = `${DAYS}, .month-date .day, .week-day > .day, .grid-day-header .day, .month-narrow-marks`;

/**
 * The numbers of a week and the marks under them, in a month or in the week over a day.
 *
 * @param week - The week
 * @param copy - A copy of it to take them from instead, which knows no day itself
 * @returns Each by its date, never by what it says: a 1st may name its month first
 */
/** Whether a day other than one is drawn selected, and that one is not. */
function selectedElsewhere(root: ParentNode | undefined, key: string): boolean {
  const days = [...(root?.querySelectorAll<HTMLElement>(SELECTED_TILE) ?? [])].map(
    (tile) => tile.dataset.day,
  );
  return days.length > 0 && !days.includes(key);
}

function datesIn(week: HTMLElement, copy?: HTMLElement): Map<string, HTMLElement> {
  const dates = new Map<string, HTMLElement>();
  const copies = copy?.querySelectorAll<HTMLElement>(DATES);
  let day: string | undefined;
  week.querySelectorAll<HTMLElement>(DATES).forEach((each, at) => {
    if (each.matches(DAYS)) {
      const cell = Activation.monthCellOn(each) ?? Activation.dayNamedBy(each);
      day = each.dataset.day ?? (cell === undefined ? undefined : pageKey(new Date(cell)));
      return;
    }
    const isNumber = each.matches('.day');
    if (!day || !(isNumber || each.childElementCount)) return;
    dates.set(isNumber ? day : `${day} marks`, copies?.[at] ?? each);
  });
  return dates;
}

/**
 * The dates over several days beside one another, of those wholly on the screen: days that scroll sideways
 * go under the hour axis, which their copies would not.
 */
function headsIn(area: HTMLElement): Map<string, HTMLElement> {
  const port = boxOf(area);
  const axis = area.querySelector<HTMLElement>('.grid-axis');
  const hours = axis && boxOf(axis);
  const isLeft = hours && hours.left + hours.right < port.left + port.right;
  const from = (hours && isLeft ? hours.right : port.left) - 0.5;
  const to = (hours && !isLeft ? hours.left : port.right) + 0.5;
  return new Map(
    [...datesIn(area)].filter(([, date]) => {
      const box = boxOf(date);
      return showsIn(port, box) && box.left >= from && box.right <= to;
    }),
  );
}

interface GridFrame {
  readonly area: HTMLElement;
  readonly port: Box;
  readonly field: Box;
  readonly gutterOnLeft: boolean | null;
  readonly days: ReadonlyArray<{ readonly key: string; readonly box: Box }>;
}

/** The visible columns, including an undated Day and its lanes, by the key on each full-width cell. */
function gridFrame(area: HTMLElement, card: HTMLElement, only?: string): GridFrame {
  const axis = area.querySelector('.grid-axis');
  const origin = boxOf(card);
  const relative = (element: Element): Box => {
    const { left, right, top, bottom } = boxOf(element);
    return {
      left: left - origin.left,
      right: right - origin.left,
      top: top - origin.top,
      bottom: bottom - origin.top,
    };
  };
  const port = relative(area);
  const gutter = axis && relative(axis);
  const gutterOnLeft = gutter && gutter.left + gutter.right < port.left + port.right;
  const visible = {
    ...port,
    left: gutter && gutterOnLeft ? Math.max(port.left, gutter.right) : port.left,
    right: gutter && !gutterOnLeft ? Math.min(port.right, gutter.left) : port.right,
  };
  const days = [...area.querySelectorAll('.grid-day-header')].flatMap((head) => {
    const slot = Activation.daySlotOn(head);
    if (slot?.kind !== 'day') return [];
    const key = pageKey(new Date(slot.timestamp));
    if (only && key !== only) return [];
    const box = relative(head.closest('.grid-day-named') ?? head);
    return box.right > visible.left + 1 && box.left < visible.right - 1 ? [{ key, box }] : [];
  });
  return { area, port, field: visible, gutterOnLeft, days };
}

function sameWidthAt(a: Box, b: Box): boolean {
  return Math.abs(a.left - b.left) <= 1 && Math.abs(a.right - b.right) <= 1;
}

/** The aperture and the stationary hour gutter, joined along the top edge of the clip. */
function gridClip(frame: GridFrame, left: number, right: number, gutter: boolean): string {
  const x = (n: number) => `${n - frame.port.left}px`;
  if (!gutter || frame.gutterOnLeft === null) {
    return `inset(0px ${frame.port.right - right}px 0px ${x(left)})`;
  }
  const [a, b, c, d] = frame.gutterOnLeft
    ? [frame.port.left, frame.field.left, left, right]
    : [left, right, frame.field.right, frame.port.right];
  return `polygon(${x(a)} 0%, ${x(d)} 0%, ${x(d)} 100%, ${x(c)} 100%, ${x(c)} 0%, ${x(b)} 0%, ${x(b)} 100%, ${x(a)} 100%)`;
}

/** Leaves something out of a copy that goes by itself. */
function hide(parts: Iterable<HTMLElement>): void {
  for (const part of parts) part.style.visibility = 'hidden';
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
  // The fourth value, after a comma or a slash: a color without one is opaque, black among them.
  const alpha = /(?:^rgba\(.*,|\/)\s*([\d.]+)\s*\)$/.exec(backgroundColor)?.[1] ?? '1';
  const seenThrough = alpha !== '1';
  return seenThrough || (backgroundImage && backgroundImage !== 'none') ? '' : backgroundColor;
}

/** How large a card is, as far as what is drawn on it depends on that. */
const sizeOf = ({ clientWidth, clientHeight }: HTMLElement): string =>
  `${clientWidth} ${clientHeight}`;

/** Where something stands on its card. */
function placeOn(card: HTMLElement, element: HTMLElement): { left: number; top: number } {
  const [on, own] = [boxOf(card), boxOf(element)];
  return { left: own.left - on.left, top: own.top - on.top };
}

/** Whether something around a card draws it larger or smaller than it is laid out. */
function isScaled(card: HTMLElement): boolean {
  const { width, height } = card.getBoundingClientRect();
  return Math.abs(width - card.offsetWidth) > 1 || Math.abs(height - card.offsetHeight) > 1;
}

/** Returns the opaque backing a copy can reproduce, or no backing for an incompatible card. */
export function gapGround(card: HTMLElement): string {
  return !isScaled(card) && !staysStill(card) ? backing(card) : '';
}

/** Builds the shared inert copy layer without attaching it or its adopted sheets yet. */
export function newGapLayer(source: ParentNode): { layer: HTMLElement; root: ShadowRoot } {
  const layer = document.createElement('div');
  layer.className = 'gap-copies';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    'position:absolute;inset:0;margin:0;overflow:hidden;pointer-events:none;z-index:1';
  const root = layer.attachShadow({ mode: 'open' });
  const bare = document.createElement('style');
  bare.textContent = BARE_TOO;
  root.append(bare);
  for (const { textContent } of source.querySelectorAll('style')) {
    const style = document.createElement('style');
    style.textContent = (textContent ?? '').replace(CARD_NAMED, `$1.${CARD}`);
    root.append(style);
  }
  return { layer, root };
}

/** One card's gap: one at a time. */
export class GapMotion {
  constructor(
    private readonly _host: GapHost,
    private readonly _owner: MotionOwner,
  ) {
    this._flight = new TileFlight({
      holdTile: (key) => _host.holdTile(key),
      releaseTile: (key) => _host.releaseTile(key),
      // A holder gone, with no gap left: nothing is left to hear an end for.
      idle: () => {
        this._heldOn = null;
        this._owner.dropDetached(this._dropHolder);
        if (this.runs) return;
        this._unwatch?.();
        this._unwatch = null;
      },
    });
  }

  /** The selected day's tile, which flies by itself between a month and the week over its day. */
  private readonly _flight: TileFlight;

  /**
   * Which flight is the tile's now, as a plain token: a flight or holder from an earlier one does
   * nothing. Each gap begun, and each let go of, is another.
   */
  private _run = 0;

  /** The copies, their root, and all that moves. */
  private _layer: HTMLElement | null = null;
  private _root: ShadowRoot | null = null;
  private _motions: Animation[] = [];

  /** What it opens or closes around, and which way. */
  private _at: GapAt | null = null;
  private _into = false;
  private _gridFrom: GridFrame | null = null;
  private _gridOpening: Animation | null = null;
  private _skipClose = false;
  private _gridLanding: {
    readonly card: HTMLElement;
    readonly frame: GridFrame;
    readonly key: string;
    readonly box: Box;
    readonly interrupt: (event: Event) => void;
  } | null = null;
  private _closingGrid: { readonly copy: HTMLElement; readonly held: HTMLElement } | null = null;

  /** Keep the view itself, or the parts of it that copies stand for, out of sight. */
  private _veils: Animation[] = [];

  /** The week's dates, each on its own way: their copies as one, and where each stands without that way. */
  private _dates: HTMLElement | null = null;
  private _stand = new Map<string, { readonly what: HTMLElement; at: Stand }>();

  /** The dates that copies go to, and where on the card each stood as they set out for it. */
  private _landing: ReadonlyArray<{ readonly on: HTMLElement; readonly at: Stand }> = [];
  /**
   * The card a holder was put on, and its size then: a holder stands where the tile was painted, which
   * another size of card moves, so a resize ends it. Kept apart from the gap's own, which it outlives.
   */
  private _heldOn: {
    readonly card: HTMLElement;
    readonly width: number;
    readonly height: number;
  } | null = null;

  /** Where the filters stood in the toolbar, where they may have another place now. */
  private _chips: Box | null = null;

  /** Where that week's numbers stand once it has moved, or stood in the week over the day. */
  private _numbers: number | null = null;

  /** The year of a visited month, in the copies it came apart in: kept, as it opens, and as it closes. */
  private _kept: Kept | null = null;
  private _apart: Kept | null = null;
  private _closing: Kept | null = null;

  /** What has begun to go, and does once what comes next is there. */
  private _going: HTMLElement[] = [];

  /** What leaves on the way into a month: it goes on until it is out of sight, however soon the rest is there. */
  private _leaving: Animation[] = [];

  private _ticket: MotionTicket | null = null;

  /** Copies made while others are on the page: each put there by itself would have it laid out again. */
  private _made: DocumentFragment | null = null;

  /** What is left to do on the copies once they are on the page. */
  private _owed: Owed[] = [];

  /** Ends one whose next draw never came. */
  private _lost: ReturnType<typeof setTimeout> | undefined;

  /** While the copies are being handed to the browser: resolves once it has had its frame. */
  handedOver: Promise<void> | null = null;

  /** Lets a draw waiting on `handedOver` go at once, when the copies it waited for are taken away. */
  private _releaseHandOver: (() => void) | null = null;

  /** Lets go of the year kept for the way back: the visit to its month is over. */
  forget(): void {
    this._kept = this._apart = null;
  }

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
  start(ticket: MotionTicket, into: boolean, at: GapAt): boolean {
    this._ticket = ticket;
    this._skipClose = ticket.consumeWithoutMotion;
    if (this._skipClose) return true;
    const area = this._find('.content-container');
    const card = this._find('ha-card');
    const sheets = (this._host.renderRoot() as ShadowRoot | undefined)?.adoptedStyleSheets;
    if (!area || !card || !sheets?.length || document.hidden || staysStill(area)) return false;
    if (!area.offsetWidth || !area.offsetHeight) return false;
    // A copy is put where its original is on the screen, which is elsewhere in a card drawn at a scale,
    // and what lies behind shows through one without a ground of its own.
    if (isScaled(card) || !backing(card)) return false;
    const isYear = at.kind === 'month';
    const kept = !into && at.kind === 'month' ? this._keptFor(card, at) : null;
    if (isYear) this._kept = null;
    const blocks = into && at.kind !== 'columns' ? this._blocksAround(area, at) : null;
    const heads = into && at.kind === 'columns' ? headsIn(area) : null;
    if ((into && !blocks && !heads?.size) || (!into && isYear && !kept)) return false;

    this.dropDetached();
    this._run += 1;
    this._at = at;
    this._into = into;
    if (at.kind === 'columns') this._gridFrom = gridFrame(area, card);
    if (kept) this._closeKept(card, area, kept);
    else {
      this._makeLayer();
      // Read before anything is copied, so the copies are made with the day's tiles held.
      if (into && at.kind === 'week') {
        this._flight.fly(this._run, pageKey(at.date), area, card, [area], this._root!);
      }
      if (blocks) this._part(card, area, blocks);
      else if (heads) this._leaveColumns(card, area, heads);
      else this._fadeDay(card, area);
    }
    const chips = at.kind === 'columns' ? this._find('.legend-chips') : null;
    this._chips = chips && boxOf(chips);
    this._hide(area);
    card.append(this._layer!);
    // Only now: WebKit measures without sheets given to a root that is not on the page yet.
    this._root!.adoptedStyleSheets = [...sheets];
    this._finish();
    this._lost = setTimeout(() => this._abortLost(ticket), TIMING.GAP_LOST);
    this._handOver();
    this._watch();
    return true;
  }

  /** Stops hearing what ends a gap or its holder of its own accord. */
  private _unwatch: (() => void) | null = null;

  /**
   * Hears what ends a gap, or a holder a gap given up on left, of its own accord: the page hidden, and
   * reduced motion asked for meanwhile. Each ends it at once, with the holds.
   */
  private _watch(): void {
    this._unwatch?.();
    const listens = new AbortController();
    const end = () => {
      if (document.hidden) this.end();
    };
    document.addEventListener('visibilitychange', end, { signal: listens.signal });
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    calm?.addEventListener?.('change', () => this.end(), { signal: listens.signal });
    this._unwatch = () => listens.abort();
  }

  /** Takes Back straight to Several Days rather than copying a still-clipped Day at full width. */
  interruptedGridOpening(): boolean {
    const state = this._gridOpening?.playState;
    return state === 'running' || state === 'paused' || this._gridOpening?.pending === true;
  }

  private _makeLayer(): void {
    const { layer, root } = newGapLayer(this._host.renderRoot()!);
    this._layer = layer;
    this._root = root;
  }

  /** Has the next draw wait until the browser has had a frame, or for a while where it gives none. */
  private _handOver(): void {
    const handed = new Promise<void>((resolve) => {
      const go = () => {
        clearTimeout(late);
        if (this.handedOver === handed) this.handedOver = this._releaseHandOver = null;
        resolve();
      };
      const late = setTimeout(go, TIMING.FRAME_WAIT);
      // After the frame rather than in it: the browser takes over what moves as it paints.
      requestAnimationFrame(() => setTimeout(go));
      this._releaseHandOver = go;
    });
    this.handedOver = handed;
  }

  /**
   * Goes on over what the card has drawn since, before a frame paints that.
   *
   * @returns Whether there was one to go on with
   */
  goOn(ticket: MotionTicket): boolean {
    if (this._owner.current !== ticket || this._ticket !== ticket) return false;
    if (this._skipClose) {
      this._skipClose = false;
      this._owner.end(ticket);
      return true;
    }
    const area = this._find('.content-container');
    const card = this._find('ha-card');
    const layer = this._layer;
    if (!layer || !area || !card) return false;
    const run = this._run;
    clearTimeout(this._lost);
    if (this._closing) return this._goOnKept(ticket, card, area, this._closing);
    const at = this._at!;
    const blocks = this._into || at.kind === 'columns' ? null : this._blocksAround(area, at);
    const from = this._motions.length;
    this._made = document.createDocumentFragment();
    // A month out of the year takes the place of the one pressed in one fade, as long as the months
    // around it take to leave. Each faster, a month of many days showed at once over what was there.
    const crosses = this._into && at.kind === 'month';
    const going = crosses
      ? { duration: TIMING.GAP, easing: 'ease-in-out' }
      : { duration: 0.6 * TIMING.GAP_FADE };
    if (!this._into && at.kind === 'columns') this._host.pinHead();
    const aperture = at.kind === 'columns' && this._gridAperture(ticket, area, card, at.date);
    for (const each of this._going) {
      if (aperture && each === this._closingGrid?.held) continue;
      this._play(each, [{ opacity: 1 }, { opacity: 0 }], going);
    }
    if (blocks) this._close(card, area, blocks);
    else {
      // A month with no week of the day's to close around: its tile has nowhere to go.
      if (!this._into && at.kind === 'week') this._flight.land(run, null, TIMING.GAP, TRAVELS);
      this._show();
      if (!aperture || this._into) {
        this._play(area, [{ opacity: aperture ? 0.55 : 0 }, { opacity: 1 }], {
          ...(crosses
            ? going
            : { duration: (aperture ? 0.6 : 1) * TIMING.GAP_FADE, easing: 'ease-out' }),
          fill: 'backwards',
        });
      }
      if (this._into) this._land();
      else if (at.kind === 'columns') this._returnToColumns(card, area);
    }
    this._moveChips();
    this._root!.append(this._made);
    this._made = null;
    this._finish();
    const comes = this._motions.slice(from);
    comes.forEach(fromFirstFrame);
    const done: Promise<unknown>[] = [...comes, ...this._leaving].map((each) => each.finished);
    const flies = this._flight.finished;
    if (flies) done.push(flies);
    void Promise.allSettled(done).then(() => {
      if (this._ticket !== ticket || this._run !== run) return;
      this._complete(run);
      this._owner.end(ticket);
    });
    return true;
  }

  /** Reveal the laid-out Day, or close its existing copy over the restored Several Days. */
  private _gridAperture(
    ticket: MotionTicket,
    area: HTMLElement,
    card: HTMLElement,
    date?: Date,
  ): boolean {
    const was = this._gridFrom;
    if (!was) return false;
    const now = gridFrame(area, card);
    const [day, several] = this._into ? [now, was] : [was, now];
    if (day.days.length !== 1) return false;
    const key = day.days[0].key;
    if (date && pageKey(date) !== key) return false;
    const column = several.days.find((each) => each.key === key)?.box;
    if (!column || column.left < several.field.left - 1 || column.right > several.field.right + 1) {
      return false;
    }
    const { left, right } = column;
    if (left < day.field.left || right > day.field.right) return false;
    if (right - left <= 1 || right - left >= day.field.right - day.field.left - 1) return false;
    const closing = this._closingGrid;
    if (!this._into && !closing) return false;
    const open = gridClip(day, day.field.left, day.field.right, this._into);
    const narrow = gridClip(day, left, right, this._into);
    const interrupt = (event: Event): void => {
      if (!(event instanceof WheelEvent) || event.deltaX !== 0 || event.shiftKey) {
        this._owner.end(ticket);
      }
    };
    this._gridLanding = {
      card,
      frame: now,
      key,
      box: this._into ? day.days[0].box : column,
      interrupt,
    };
    card.addEventListener('touchmove', interrupt, { passive: true, capture: true });
    card.addEventListener('wheel', interrupt, { passive: true, capture: true });
    if (this._into) {
      this._gridOpening = this._play(area, [{ clipPath: narrow }, { clipPath: open }], {
        duration: TIMING.GAP,
        easing: TRAVELS,
      });
    } else if (closing) {
      closing.copy.style.backgroundColor = backing(card);
      this._play(closing.copy, [{ clipPath: open }, { clipPath: narrow }], {
        duration: TIMING.GAP,
        easing: TRAVELS,
      });
      this._fade(closing.held, 1, 0, 0.25 * TIMING.GAP, 0.75 * TIMING.GAP);
    }
    return true;
  }

  /** Notes the dates that copies go to, before anything there moves. */
  private _landOn(dates: Iterable<HTMLElement>): void {
    const card = this._find('ha-card');
    if (card) this._landing = [...dates].map((on) => ({ on, at: standOn(card, on) }));
  }

  /** Ends it where one of those has moved since: by another width, a later draw or a later scroll. */
  check(): void {
    // A holder shrinks the day that was selected; a draw that selects another, or a resize, ends it.
    const held = this._flight.heldDay;
    if (held !== null && (selectedElsewhere(this._host.renderRoot(), held) || this._heldMoved())) {
      this.dropDetached();
    }
    const ticket = this._ticket;
    if (!ticket) return;
    const landing = this._gridLanding;
    const card = (this._landing.length > 0 || landing) && this._find('ha-card');
    if (!card) return;
    if (landing) {
      const { frame, key, box } = landing;
      const area = this._find('.content-container');
      const now = area === frame.area && gridFrame(area, card, key);
      if (
        !now ||
        !sameWidthAt(frame.port, now.port) ||
        Math.abs(frame.port.top - now.port.top) > 1 ||
        !sameWidthAt(frame.field, now.field) ||
        now.days.length !== 1 ||
        !sameWidthAt(box, now.days[0].box)
      ) {
        this._owner.end(ticket);
        return;
      }
    }
    const hasMoved = this._landing.some(({ on, at }) => {
      const { x, y, size } = standOn(card, on);
      return (
        Math.abs(x - at.x) > 1 || Math.abs(y - at.y) > 1 || Math.abs(size / at.size - 1) > 0.01
      );
    });
    if (hasMoved) this._owner.end(ticket);
  }

  /** The filters in the toolbar have another place beside a longer heading, and go there. */
  private _moveChips(): void {
    const [was, chips] = [this._chips, this._find('.legend-chips')];
    if (!was || !chips) return;
    const now = boxOf(chips);
    const [x, y] = [was.left - now.left, was.top - now.top];
    if (x || y) this._go(chips, `translate(${x}px, ${y}px)`, 'none', TIMING.GAP);
  }

  /** Where a copy goes as it is made. */
  private get _holder(): DocumentFragment {
    return this._made ?? this._root!;
  }

  private _finish(): void {
    // All of it is read before any is written, or each would lay the copies out again.
    for (const write of this._owed.map((read) => read())) write?.();
    this._owed = [];
  }

  /**
   * Hands the day's tile from its flight to the tile drawn where it landed, and shows what was kept out
   * of sight, in the one task that ends the gap: no frame shows both tiles, or neither.
   */
  private _complete(run: number): void {
    this._show();
    this._flight.complete(run);
  }

  /**
   * Gives up on a draw that never came, leaving the tile to shrink where it is painted: the one way
   * out that hands it on, to a holder on the card that the gap's end does not take away with it. The
   * gap's ticket ends after it. The holder is the gap's to drop, not the owner's: the late draw it
   * outlives comes with a step the owner admits, which would drop it mid-shrink.
   */
  private _abortLost(ticket: MotionTicket): void {
    this._abortTile();
    this._owner.end(ticket);
    // A ticket the owner no longer holds: the gap goes all the same.
    if (this._ticket === ticket) this.release();
    if (this._flight.holds) this._watch();
  }

  /** Freezes the flight into a holder on the card, from where it is painted. */
  private _abortTile(): boolean {
    const card = this._find('ha-card');
    if (!card || !this._flight.abort(card)) return false;
    const { left, top, right, bottom } = boxOf(card);
    this._heldOn = { card, width: right - left, height: bottom - top };
    return true;
  }

  /**
   * What a leg's `MotionResources.land` does for the tile: on a deadline or a motion found invalid, the
   * flight is frozen where it is painted and shrinks in a holder, whose drop it returns for the owner
   * to keep (`MotionOwner.land`), and to call from `dropDetached`; anything else leaves it to the gap.
   *
   * @param reason - Why the leg lands
   * @returns The holder's drop, where it made one
   */
  landTile(reason: LandReason): (() => void) | void {
    if ((reason === 'deadline' || reason === 'invalid') && this._abortTile())
      return this._dropHolder;
  }

  /** The holder's drop, as the owner keeps it: one function, so it can tell it from another's. */
  private readonly _dropHolder = (): void => this.dropDetached();

  /** Takes a tile a gap given up on left to shrink on the card away, and lets go of its day. */
  dropDetached(): void {
    this._flight.dropDetached();
    this._heldOn = null;
    if (this.runs) return;
    this._unwatch?.();
    this._unwatch = null;
  }

  /**
   * Takes it all away, wherever it is: the gap, through its ticket, and a tile a gap given up on left
   * to shrink on the card, with the day each held. What the gap hears of its own accord comes here:
   * the page hidden, reduced motion asked for.
   */
  end(): void {
    const ticket = this._ticket;
    if (ticket) this._owner.end(ticket);
    // A ticket another owns, or none: the gap goes all the same.
    if (this._ticket || this.runs) this.release();
    this.dropDetached();
  }

  /** Whether the card a holder stands on is another size now, or another card. */
  private _heldMoved(): boolean {
    const on = this._heldOn;
    const card = this._find('ha-card');
    if (!on || !card) return true;
    const { left, top, right, bottom } = boxOf(card);
    return (
      card !== on.card ||
      Math.abs(right - left - on.width) > 1 ||
      Math.abs(bottom - top - on.height) > 1
    );
  }

  /** Takes the gap away, wherever it is, as its ticket ends; a holder on the card stays. */
  release(): void {
    this._ticket = null;
    if (!this._flight.holds) {
      this._unwatch?.();
      this._unwatch = null;
    }
    // First, while it is still painted: where a flight cut short stands, for the next to go on from.
    this._flight.capture();
    this._flight.drop();
    this._run += 1;
    clearTimeout(this._lost);
    const release = this._releaseHandOver;
    this.handedOver = this._releaseHandOver = null;
    release?.();
    this._layer?.remove();
    for (const each of this._motions) each.cancel();
    this._show();
    if (this._apart) this._kept = this._apart;
    this._motions = [];
    this._owed = [];
    this._going = [];
    this._leaving = [];
    this._layer = this._root = this._made = this._dates = this._numbers = null;
    this._chips = null;
    this._landing = [];
    const landing = this._gridLanding;
    landing?.card.removeEventListener('touchmove', landing.interrupt, true);
    landing?.card.removeEventListener('wheel', landing.interrupt, true);
    this._gridFrom = this._gridLanding = this._closingGrid = null;
    this._gridOpening = null;
    this._skipClose = false;
    this._stand.clear();
    this._at = this._apart = this._closing = null;
  }

  //---------------------------------------------------------------------------
  // THE WAY IN AND BACK
  //---------------------------------------------------------------------------

  /** Has the month come apart around the day's week. */
  private _part(card: HTMLElement, area: HTMLElement, blocks: Blocks): void {
    const { names, before, own, after, under, beside, port, low, side, up, down, sideways } =
      blocks;
    const { kind, date, from } = this._at as GapAround;
    this._ebb(this._copy(card, beside, side ?? undefined));
    const first = this._copy(card, before, port);
    const rest = this._copy(card, [...after, ...under], low);
    const leaving = [
      this._slide(first, 0, kind === 'week' ? up - AHEAD : up, sideways),
      this._slide(rest, 0, down, sideways),
    ];
    // Only a month out of the year waits for them; a day's gap keeps its own timing.
    if (kind === 'month') this._leaving = leaving.filter((each) => each !== null);
    const block = this._copy(card, [own], area.getBoundingClientRect())!;
    // It has no place to go to in what opens: only its dates have, in the week over a day.
    this._ebb(block);
    if (kind === 'week') {
      this._slide(block, 0, up);
      this._takeDates(card, datesIn(own), own);
      hide(datesIn(own, block).values());
      this._slide(this._dates, 0, up);
      this._flight.shift(up, { duration: TIMING.GAP, easing: EASING });
      for (const each of this._stand.values()) each.at = { ...each.at, y: each.at.y + up };
      this._numbers = numbersAt(own) + up;
    }
    const over = names && this._copy(card, [names]);
    this._ebb(over);
    const ends = this._pale(card, own);
    for (const each of ends) this._fade(each, 1, 0);
    // A year that couldn't be told from another later is not kept for the way back.
    if (kind === 'week' || !from) return;
    this._apart = {
      date,
      from,
      layer: this._layer!,
      ways: [
        { what: first, by: up, sideways },
        { what: rest, by: down, sideways },
      ].flatMap(({ what, ...way }) => (what ? [{ what, ...way }] : [])),
      month: block,
      names: over,
      ends,
      size: sizeOf(card),
      place: placeOn(card, own),
    };
  }

  /**
   * The year kept, where it is the one to go back to: the card has the size it was drawn for, and it would
   * be drawn from the same. Asked before a frame shows it close, as nobody could take that back.
   */
  private _keptFor(card: HTMLElement, { date, from }: GapAround): Kept | null {
    const kept = this._kept;
    if (kept?.date.getTime() !== date.getTime() || kept.size !== sizeOf(card)) return null;
    return from?.every((each, at) => each === kept.from[at]) ? kept : null;
  }

  /** Has the year close as it was kept, over the month going. */
  private _closeKept(card: HTMLElement, area: HTMLElement, kept: Kept): void {
    const { layer, ways, month: own, names, ends } = kept;
    this._layer = layer;
    this._closing = kept;
    this._root = layer.shadowRoot;
    const month = this._copy(card, [area])!;
    // Under what closes over it.
    this._root!.prepend(month);
    this._fade(month, 1, 0);
    for (const { what, by, sideways } of ways) this._slide(what, by, 0, sideways);
    this._fade(own, 0, 1);
    for (const each of ends) this._fade(each, 0, 1);
    this._fade(names, 0, 1, TIMING.GAP_FADE, 0.4 * TIMING.GAP_FADE);
  }

  /** Has the year just drawn take the copies' place once they have closed, where it is the same. */
  private _goOnKept(
    ticket: MotionTicket,
    card: HTMLElement,
    area: HTMLElement,
    { date, place }: Kept,
  ): boolean {
    const own = this._host.yearNameOf(date)?.closest<HTMLElement>(MONTHS);
    const now = own && placeOn(card, own);
    if (!now || Math.abs(now.left - place.left) > 1 || Math.abs(now.top - place.top) > 1) {
      return false;
    }
    const moving = this._motions.map((each) => each.finished);
    // The area may be another one than the month's.
    this._show();
    this._hide(area);
    void Promise.allSettled(moving).then(() => this._owner.end(ticket));
    return true;
  }

  /** Copies dates once more, each by itself, out of what they stand in. */
  private _takeDates(card: HTMLElement, from: Map<string, HTMLElement>, within: HTMLElement): void {
    const dates = [...from];
    const parts = dates.map(([, date]) => date);
    // All read first. What pales a day of another month stands around it, and is left out of its copy.
    const stood = parts.map(standOf);
    const paleness = parts.map((date) => palenessOf(date, within));
    const copies: HTMLElement[] = [];
    this._dates = this._copy(card, parts, undefined, copies);
    this._stand.clear();
    dates.forEach(([day, date], at) => {
      const copy = copies[at];
      copy.style.opacity = `${paleness[at]}`;
      // A number takes its marks along in what both stand in: half as many ways for the browser to draw.
      const what = copy.closest<HTMLElement>('.month-day') ?? copy;
      if (date.matches('.day')) this._stand.set(day, { what, at: stood[at] });
    });
  }

  /** Has several days fade, but for their dates, which go to the week over the one day. */
  private _leaveColumns(
    card: HTMLElement,
    area: HTMLElement,
    heads: Map<string, HTMLElement>,
  ): void {
    const block = this._copy(card, [area])!;
    this._ebb(block);
    this._takeDates(card, heads, area);
    const copies = datesIn(area, block);
    hide([...heads.keys()].map((day) => copies.get(day)!));
    this._numbers = [...this._stand.values()][0].at.y;
  }

  /** Has the dates of the week over the one day go to the several they stand over, while those come in. */
  private _returnToColumns(card: HTMLElement, area: HTMLElement): void {
    const stood = new Map(this._stand);
    const heads = new Map([...headsIn(area)].filter(([day]) => stood.has(day)));
    if (!heads.size) return;
    this._landOn(heads.values());
    this._takeDates(card, heads, area);
    this._hide(...heads.values());
    for (const [day, { what, at }] of this._stand) {
      const from = stood.get(day)!;
      from.what.style.visibility = 'hidden';
      this._go(what, wayTo(from.at, at), 'none', TIMING.GAP, TRAVELS);
      // Its month stands where others pass on their way, and comes behind them.
      const month = heads.get(day)!.parentElement?.querySelector<HTMLElement>('.month');
      const shows = month ? Number(getComputedStyle(month).opacity || 1) : 1;
      this._fade(month ?? null, 0, shows, 0.4 * TIMING.GAP, 0.5 * TIMING.GAP);
    }
  }

  /** Has each of the week's dates go to its place in the week over the day, or all go where none is drawn. */
  private _land(): void {
    const row = this._host.weekShown() ? this._find('.week-row') : null;
    const dates = this._dates?.firstElementChild as HTMLElement | undefined;
    // A whole way from wherever each stands, however long the draw took: squeezed into what it left of the
    // parting, the way was a leap where the draw was slow (backlog item 1058).
    const left = TIMING.GAP;
    // Where no week is drawn over the day there is nowhere to go, and nothing to keep them for.
    const last = { duration: 0.2 * left, delay: row ? 0.8 * left : 0 };
    this._play(dates ?? null, [{ opacity: 1 }, { opacity: 0 }], last);
    // Several days reach into another week than the one over the day, and a low card has none.
    const landing = row ? datesIn(row) : new Map<string, HTMLElement>();
    this._landOn([...landing].flatMap(([day, place]) => (this._stand.has(day) ? [place] : [])));
    if (this._at!.kind === 'week') this._flight.land(this._run, row, 0.8 * left, TRAVELS);
    if (this._at!.kind === 'columns') {
      for (const [day, { what }] of this._stand) {
        if (!landing.has(day)) this._fade(what, Number(what.style.opacity), 0, 0.4 * left);
      }
    }
    if (!row) return;
    // All read before anything moves.
    const down = numbersAt(row) - this._numbers!;
    const places = [...landing].map(([day, place]) => ({
      place,
      each: this._stand.get(day),
      to: standOf(place),
      shows: getComputedStyle(place).opacity || 1,
    }));
    this._play(row, [{ opacity: 0 }, { opacity: 1 }], {
      duration: 0.4 * left,
      delay: 0.5 * left,
      fill: 'backwards',
    });
    // Up or down together, and late, so they don't run into the week before them.
    this._play(dates ?? null, [{ transform: 'none' }, { transform: `translateY(${down}px)` }], {
      duration: 0.8 * left,
      easing: 'ease-in-out',
    });
    for (const { place, each, to, shows } of places) {
      // The row's own come once the others are there, or each would be seen twice.
      this._play(place, [{ opacity: 0 }, { opacity: shows }], { ...last, fill: 'backwards' });
      if (!each) continue;
      const way = wayTo({ ...to, y: to.y - down }, each.at);
      this._go(each.what, 'none', way, 0.8 * left, TRAVELS);
    }
  }

  private _go(
    what: HTMLElement,
    from: string,
    to: string,
    duration: number,
    easing: string = EASING,
  ): void {
    this._play(what, [{ transform: from }, { transform: to }], { duration, easing });
  }

  /** Has the day begin to go while the card works out the month. */
  private _fadeDay(card: HTMLElement, area: HTMLElement): void {
    const row = this._find('.week-row');
    if (row && this._at?.kind === 'week') {
      // The week is drawn above the content, so the one box that clips the flight holds both.
      this._flight.fly(this._run, pageKey(this._at.date), row, card, [row, area], this._root!);
    }
    const body: HTMLElement[] = [];
    const blockCopy = this._copy(card, [area], undefined, body);
    this._ebb(blockCopy);
    if (blockCopy && this._at?.kind === 'columns') {
      this._closingGrid = { copy: body[0], held: blockCopy.firstElementChild as HTMLElement };
    }
    if (!row) return;
    this._numbers = numbersAt(row);
    const block = this._copy(card, [row])!;
    this._ebb(block);
    // Where the month's dates set out from, and what gives way to them.
    const copies = datesIn(row, block);
    for (const [day, date] of datesIn(row)) {
      this._stand.set(day, { what: copies.get(day)!, at: standOf(date) });
    }
  }

  /**
   * Has what the copies go by under pale at its ends as what scrolls does (`edge-fade.ts`): the card's
   * color over them, where a mask would have to be drawn again with every frame they move in.
   */
  private _pale(card: HTMLElement, from: HTMLElement): HTMLElement[] {
    const covers: HTMLElement[] = [];
    const on = card.getBoundingClientRect();
    for (let each = from.parentElement; each && each !== card; each = each.parentElement) {
      const { style } = each;
      if (!style.getPropertyValue(MASK[0])) continue;
      const { left, top, width, height } = each.getBoundingClientRect();
      const cover = document.createElement('div');
      cover.style.cssText = `position:absolute;left:${left - on.left - card.clientLeft}px;top:${
        top - on.top - card.clientTop
      }px;width:${width}px;height:${height}px;background:${backing(card)};will-change:opacity`;
      MASK.forEach((name, at) => {
        cover.style.setProperty(name, `${LEFT_OUT[at]}, ${style.getPropertyValue(name)}`);
      });
      covers.push(cover);
    }
    this._holder.append(...covers);
    return covers;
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
  private _close(card: HTMLElement, area: HTMLElement, blocks: Blocks): void {
    const { names, before, own, after, under, port, low, up, down } = blocks;
    const side = area.querySelector<HTMLElement>('.month-side');
    this._slide(this._copy(card, before, port), up - AHEAD, 0);
    this._slide(this._copy(card, [...after, ...under], low), down, 0);
    const week = this._copy(card, [own], area.getBoundingClientRect())!;
    const from = this._numbers === null ? up : this._numbers - numbersAt(own);
    const dates = datesIn(own);
    this._landOn([...dates.values()].filter((date) => date.matches('.day')));
    this._flight.land(this._run, own, TIMING.GAP, TRAVELS);
    this._slide(week, from, 0);
    this._fade(week, 0, 1, TIMING.GAP_FADE, 0.4 * TIMING.GAP_FADE);
    const stood = new Map(this._stand);
    this._takeDates(card, datesIn(own), own);
    hide(datesIn(own, week).values());
    for (const day of datesIn(own).keys()) {
      const left = stood.get(day);
      if (left) left.what.style.visibility = 'hidden';
    }
    for (const [day, { what, at }] of this._stand) {
      const was = stood.get(day);
      this._go(
        what,
        was ? wayTo(was.at, at) : `translateY(${from}px)`,
        'none',
        TIMING.GAP,
        // One with no place over the day comes with its week, and as it does.
        was ? TRAVELS : EASING,
      );
    }
    if (!stood.size) this._fade(this._dates, 0, 1);
    for (const each of this._pale(card, own)) this._fade(each, 0, 1);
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

  private _slide(
    what: HTMLElement | null,
    from: number,
    to: number,
    sideways = false,
  ): Animation | null {
    const way = sideways ? 'X' : 'Y';
    return this._play(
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

  private _blocksAround(area: HTMLElement, { kind, date }: GapAround): Blocks | null {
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
      // A name may hang out of its list at the side, as today's month does.
      left: sideways ? Math.max(on.left, within.left) : on.left,
      right: sideways ? Math.min(on.right, within.right) : on.right,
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
      up: sideways ? port.left - box.left : port.top - box.top,
      down: sideways ? port.right - box.right : port.bottom - box.bottom,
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
   * @param seen - What the copies are seen through, which stands still, or undefined for the whole card
   * @param copies - Takes each part's copy, in order
   * @returns What moves them as one, or null without any
   */
  private _copy(
    card: HTMLElement,
    parts: readonly HTMLElement[],
    seen?: Box,
    copies: HTMLElement[] = [],
  ): HTMLElement | null {
    if (!parts.length) return null;
    const on = card.getBoundingClientRect();
    const origin = { left: on.left + card.clientLeft, top: on.top + card.clientTop };
    // By whole pixels from the card, or what it holds would be drawn a pixel off its original.
    const port = seen && {
      left: origin.left + Math.floor(seen.left - origin.left),
      top: origin.top + Math.floor(seen.top - origin.top),
      right: origin.left + Math.ceil(seen.right - origin.left),
      bottom: origin.top + Math.ceil(seen.bottom - origin.top),
    };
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
      this._holder.append(pane);
    } else this._holder.append(mover);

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
      shell.dataset.bare = '';
      shell.className = element === card ? `${element.className} ${CARD}` : element.className;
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
      const shell = shellOf(parent);
      // What the stylesheet says of the first, the last or the one after another holds as it did.
      const beside = (each: Element | null) => {
        const still = each?.cloneNode(false) as HTMLElement | undefined;
        still?.removeAttribute('id');
        if (still) still.style.display = 'none';
        return still ?? '';
      };
      const next = part.nextElementSibling as HTMLElement | null;
      const previous = part.previousElementSibling as HTMLElement | null;
      if (!parts.includes(previous!)) shell.append(beside(previous));
      shell.append(copy);
      copies.push(copy);
      if (!parts.includes(next!)) shell.append(beside(next));
      this._owed.push(...finish(part, copy));
    }
    return mover;
  }
}
