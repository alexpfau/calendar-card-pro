import {
  ApertureCopy,
  YEAR_MAX_ELEMENTS,
  capturePaint,
  placePaint,
  sameContent,
  sameStyle,
} from './aperture-copy';
import {
  type MonthPaintPiece,
  type PaintBox,
  intersectPaint,
  monthPaintPieces,
} from './month-paint';
import {
  type LandReason,
  type Endpoint as MotionEndpoint,
  type MotionOwner,
  type MotionResources,
  type MotionTicket,
} from './motion-ticket';
import { visibleRows } from './visible-rows';
import * as Zone from '../utils/zone';

const DURATION = 450;
const EASE = 'cubic-bezier(.40, 0, .18, 1)';
const MONTHS = '.year-month, .columns-month, .year-dates-month';
/** The Day List's fold of earlier months, drawn in the track above its months. */
const FOLD = '.year-earlier';
/**
 * How long a copy may take on the tap's own path, in milliseconds. One that takes longer is given up
 * at once, so the tap goes on to the view it opens as though there were none. The clock is read
 * between pieces of the copy, never inside one, so a capture can run a few milliseconds past it.
 */
const CAPTURE_BUDGET = 24;
/** How long the observer may spend reading restyled copied elements apart, in a microtask before paint. */
const INK_BUDGET = 4;
/**
 * A card remembered as late tries a copy again on the fifth tap it would have skipped, or the first
 * one this long after it was remembered, so a miss that was the moment's and not the card's ends.
 */
const RETRY_TAPS = 5;
const RETRY_AFTER = 30_000;
/**
 * What a missed shot's copy cost stops weighing against retries once it is this old, or once it has
 * held back this many, so one dear capture cannot hold a card's retries back for good. Three vetoes
 * are fifteen skipped taps, or a minute and a half of retries every 30 seconds; the age bounds a card
 * tapped so seldom that each tap is a retry, where three vetoes could otherwise take an hour. A retry
 * the sample would have held back then copies, and what it costs is measured afresh.
 */
const COST_FOR = 120_000;
const COST_VETOES = 3;
/**
 * The opacity `_hide` veils a drawn area with. Zero would read better, but in WebKit veiling a
 * dense Year Planner at exactly 0 cost the tap 35 to 40 ms more style recalculation than any value
 * above it, measured with a forced style flush after the request. A thousandth still takes hits, so
 * Back stays pressable, and adds under one level to any channel of what is drawn over it.
 */
export const VEILED = '0.001';

export interface YearRoute {
  readonly into: boolean;
  readonly date: Date;
  readonly visit: object;
  readonly deadline: number;
  readonly name?: HTMLElement;
}

interface Endpoint {
  readonly area: HTMLElement;
  readonly port: PaintBox;
  scrollMoved(element: HTMLElement): boolean;
  /** What was captured, as measured then: what a later change to the native endpoint is held to. */
  readonly sources: ReadonlyArray<{ readonly element: HTMLElement; readonly box: PaintBox }>;
  /** The classes of every captured element and its ancestors, which carry Month's form. */
  readonly form: string;
  /** The scroll offsets of the card and every element between it and a captured one. */
  readonly scrolls: ReadonlyArray<{ readonly top: number; readonly left: number }>;
  /** Whether what was captured paints or is clipped differently from its capture. */
  repainted(): boolean;
  /** What was captured painted with when captured. */
  readonly paint: string;
  /** What the copies say and how their elements are marked, so a renamed event is told apart. */
  readonly content: string;
  /** Whether what was captured paints differently from its capture. */
  painted(): boolean;
  /** The elements whose clips each capture's shells carry. */
  readonly shells: ReadonlyArray<ReadonlyArray<Element>>;
  /** Lays the clips of another capture's elements on this one's shells where they differ. */
  relay(from: ReadonlyArray<ReadonlyArray<Element>>): boolean;
  readonly body?: HTMLElement;
  readonly parts: ReadonlyArray<MotionPart>;
  readonly edge: number;
  readonly anchor?: PaintBox;
  readonly upperX?: number;
  readonly lower?: {
    readonly copy: HTMLElement;
    readonly by: number;
    readonly horizontal: boolean;
  };
  readonly upper?: { readonly copy: HTMLElement; readonly ink: HTMLElement };
}

/** What `changesInk` holds a change against. */
export type Inked = Pick<Endpoint, 'sources' | 'port'> & Partial<Pick<Endpoint, 'repainted'>>;

interface MotionPart {
  readonly element: HTMLElement;
  readonly frames: ReadonlyArray<Keyframe>;
}

export type NativeYearRoute = Pick<YearRoute, 'into' | 'date' | 'visit'> & {
  readonly ready: boolean;
};

interface Shot {
  route: YearRoute;
  readonly card: HTMLElement;
  readonly outer: PaintBox;
  readonly origin: PaintBox;
  readonly layer: HTMLElement;
  readonly root: ShadowRoot;
  /** The focus ring of the veiled native view, drawn above every copy while the shot runs. */
  readonly ring: HTMLElement;
  year?: Endpoint;
  month?: Endpoint;
  native?: Endpoint;
  /** The destination's effects, attached at their first keyframe with the clock not yet started. */
  held?: Animation[];
  /** The effects once their clock has started. */
  effects?: Animation[];
  reverse: boolean;
  /** The card's motion owner's ticket for this shot, carried across a reversal. */
  ticket?: MotionTicket;
  /** What the card was when the tap came, which a copy that came too late is remembered by. */
  readonly drawn: Outcome;
  /** Milliseconds this shot's copies have taken on the tap's own path so far. */
  cost: number;
}

/** A card's width and how densely its Year is drawn, which a remembered fallback holds for. */
interface Outcome {
  readonly width: number;
  readonly density: string;
}

const routeMatches = (draw: NativeYearRoute, route: YearRoute): boolean =>
  draw.visit === route.visit && draw.into === route.into && sameMonth(draw.date, route.date);

const sameOutcome = (a: Outcome, b: Outcome): boolean =>
  Math.abs(a.width - b.width) < 1 && a.density === b.density;

/** A time a retry is weighed by, and the card it was measured on, which it counts for alone. */
interface Sample {
  readonly value: number;
  readonly at: Outcome;
}

/** What a missed shot's copy cost, with when it was measured and how many retries it has held back. */
interface Cost extends Sample {
  readonly when: number;
  vetoes: number;
}

type Way = 'into' | 'back';

interface Host {
  root(): ShadowRoot | undefined;
  name(first: Date): HTMLElement | undefined;
  days(box: HTMLElement, top: number, bottom: number): Iterable<HTMLElement>;
  layer(source: ShadowRoot): { layer: HTMLElement; root: ShadowRoot };
  stable(card: HTMLElement): string;
  /** How densely Year is drawn: what decides how much a copy of it takes. */
  density(): string;
}

/** The owner counts visits by number; a route's visit is the object the card keeps for it. */
const visits = new WeakMap<object, number>();
let nextVisit = 0;
const visitOf = (visit: object): number => {
  let id = visits.get(visit);
  if (id === undefined) visits.set(visit, (id = ++nextVisit));
  return id;
};

/** A Year or Month endpoint of the owner's year-month leg, keyed by the month the route opens. */
const endpointOf = (route: YearRoute, year: boolean): MotionEndpoint => {
  const key = `${Zone.year(route.date)}-${Zone.month(route.date)}`;
  return { route: year ? 'year' : 'month', key, layout: year ? 'year' : 'month' };
};

const sameBox = (a: PaintBox, b: PaintBox): boolean =>
  Math.abs(a.left - b.left) <= 1 &&
  Math.abs(a.top - b.top) <= 1 &&
  Math.abs(a.right - b.right) <= 1 &&
  Math.abs(a.bottom - b.bottom) <= 1;

/** Whether every captured piece of an endpoint is still where, and as, it was captured. */
const unchanged = (endpoint: Endpoint): boolean =>
  endpoint.sources.every(
    ({ element, box }) => element.isConnected && sameBox(box, element.getBoundingClientRect()),
  ) && !endpoint.repainted();

/**
 * Whether an endpoint drawn again looks as its capture did: form, scroll offsets, pieces, what
 * they paint with and what they say. The clips over them are the native view's to settle, and are laid on the copy as
 * they do (`relay`).
 */
const sameLook = (held: Endpoint, drawn: Endpoint, until = Infinity): boolean =>
  held.paint === drawn.paint &&
  sameBox(held.port, drawn.port) &&
  (!held.anchor || (!!drawn.anchor && sameBox(held.anchor, drawn.anchor))) &&
  held.form === drawn.form &&
  held.scrolls.length === drawn.scrolls.length &&
  held.scrolls.every(
    ({ top, left }, index) =>
      Math.abs(top - drawn.scrolls[index].top) <= 1 &&
      Math.abs(left - drawn.scrolls[index].left) <= 1,
  ) &&
  held.sources.length === drawn.sources.length &&
  held.sources.every(({ box }, index) => sameBox(box, drawn.sources[index].box)) &&
  // Last, since reading two styles apart is the one part that costs.
  sameContent(held.content, drawn.content, until);

/** Whether an element paints anything inside the port: rendered, visible and within it. */
function paintsIn(element: Element, port: PaintBox): boolean {
  if (!intersectPaint(port, element.getBoundingClientRect())) return false;
  const style = getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

/** Attributes that change no pixel of what was captured. */
const INKLESS = /^(?:data-probe|aria-.*|role|tabindex|title)$/;

/**
 * Style text without what a capture never carries from an element holding captured ones: its
 * copy is drawn opaque and keeps no scroll padding, so the veil `_hide` lays on the area changes
 * nothing it shows. Its clip, clip-path and masks are carried (`carryClip`), so the edge fade
 * changing them does.
 */
function uncarried(style: string | null): string {
  const scratch = document.createElement('div');
  scratch.style.cssText = style ?? '';
  const names = Array.from({ length: scratch.style.length }, (_, index) => scratch.style[index]);
  for (const name of names) {
    if (/^(?:opacity|scroll-padding.*)$/.test(name)) scratch.style.removeProperty(name);
  }
  return scratch.style.cssText;
}

const sameMonth = (a: Date, b: Date): boolean =>
  Zone.year(a) === Zone.year(b) && Zone.month(a) === Zone.month(b);

function monthKey(element: Element): number | string | undefined {
  return (element as Element & { calendarCardYearMonth?: number | string }).calendarCardYearMonth;
}

/** The midnight a Planner row's first day stands for. */
function cellOf(row: Element): number | undefined {
  const day = row.querySelector(':scope > .year-day');
  return (day as (Element & { calendarCardMonthCell?: number }) | null)?.calendarCardMonthCell;
}

/** Checks the activation mark, not the Year focus helper's nearest-month fallback. */
export function isExactYearMonth(month: Element, name: Element, date: Date): boolean {
  const year = Zone.year(date);
  const index = Zone.month(date);
  return month.matches('.year-dates-month')
    ? monthKey(month) === `${year}-${index + 1}`
    : monthKey(name) === Zone.at(year, index, 1).getTime();
}

/**
 * A month's row from its name, with the head the name stands in where a Planner's days scroll
 * sideways: there the name is in a row of its own, which takes the days through `aria-owns`.
 */
function monthOfName(name: HTMLElement): { own: HTMLElement; head?: HTMLElement } | undefined {
  const own = name.closest<HTMLElement>(MONTHS);
  if (own) return { own };
  const head = name.closest<HTMLElement>('.year-head');
  const id = head?.getAttribute('aria-owns');
  const root = head?.getRootNode();
  const row =
    id && (root instanceof ShadowRoot || root instanceof Document) ? root.getElementById(id) : null;
  return head && row instanceof HTMLElement && row.matches('.year-month')
    ? { own: row, head }
    : undefined;
}

/** The head a sideways Planner row's name stands in, among the heads beside the rows. */
function headOfRow(row: Element, heads: Element | undefined): HTMLElement | undefined {
  if (!heads || !row.id) return undefined;
  for (const head of heads.children)
    if (head instanceof HTMLElement && head.getAttribute('aria-owns') === row.id) return head;
  return undefined;
}

const translate = (x: number, y: number): string => `translate(${x}px,${y}px)`;

function pane(origin: PaintBox, clip: PaintBox): HTMLElement {
  const element = document.createElement('div');
  placePaint(element, clip, origin);
  element.style.overflow = 'hidden';
  return element;
}

function piece(element: HTMLElement, port: PaintBox): MonthPaintPiece[] {
  const box = element.getBoundingClientRect();
  const clip = intersectPaint(port, box);
  return clip ? [{ element, box, clip }] : [];
}

/**
 * What of a row whose days scroll sideways its scroller shows: the days and what is laid on them,
 * each where it is drawn, so the copy keeps the row's scroll offset and copies nothing the scroller
 * clips. The row's line comes with the shell it is copied in, cut where the scroller cuts it, and the
 * layer over the days draws nothing of its own.
 */
function* sideways(
  row: HTMLElement,
  scroller: HTMLElement,
  port: PaintBox,
): Iterable<MonthPaintPiece> {
  const clip = intersectPaint(port, scroller.getBoundingClientRect());
  if (!clip) return;
  for (const child of row.children) {
    if (!(child instanceof HTMLElement)) continue;
    if (!child.matches('.year-items')) {
      yield* piece(child, clip);
      continue;
    }
    for (const item of child.children) if (item instanceof HTMLElement) yield* piece(item, clip);
  }
}

/**
 * What of a sideways Planner's dates the port shows: the corner, and each date the strip shows,
 * where it is drawn. A copy of the strip whole would stand at its start, whatever the rows were
 * scrolled to.
 */
function rulerInk(ruler: HTMLElement, port: PaintBox): MonthPaintPiece[] | undefined {
  const strip = ruler.querySelector<HTMLElement>(':scope > .year-strip');
  if (!strip) return undefined;
  const found: MonthPaintPiece[] = [];
  for (const child of ruler.children)
    if (child instanceof HTMLElement && child !== strip) found.push(...piece(child, port));
  const clip = intersectPaint(port, strip.getBoundingClientRect());
  const days = strip.querySelector(':scope > .year-strip-days');
  if (clip && days)
    for (const date of days.children)
      if (date instanceof HTMLElement) found.push(...piece(date, clip));
  return found;
}

/**
 * What of a month the port shows. A planner's or a row's month is one row of at most 31 cells and is
 * copied whole. A column runs a day a row down the track, so only the days the port reaches are
 * copied, sought rather than walked, with the name over them and the events laid on them; a date the
 * month doesn't have paints nothing. The events' holder draws no box of its own, so each event is
 * its own piece.
 */
function* yearInk(month: HTMLElement, port: PaintBox): Iterable<MonthPaintPiece> {
  if (month.matches('.columns-month')) {
    for (const child of month.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (!child.matches('.columns-days')) {
        yield* piece(child, port);
        continue;
      }
      const days = child.querySelectorAll<HTMLElement>(':scope > .columns-day');
      for (const day of visibleRows(days, port.top, port.bottom)) yield* piece(day, port);
      for (const items of child.querySelectorAll(':scope > .columns-items')) {
        for (const item of items.children) {
          if (item instanceof HTMLElement) yield* piece(item, port);
        }
      }
    }
    return;
  }
  if (month.matches('.year-month') && month.parentElement?.matches('.year-across')) {
    yield* sideways(month, month.parentElement, port);
    return;
  }
  if (!month.matches('.year-dates-month')) {
    yield* piece(month, port);
    return;
  }
  for (const child of month.children) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.matches('.year-rows')) {
      for (const row of visibleRows(child.children, port.top, port.bottom)) {
        if (row instanceof HTMLElement) yield* piece(row, port);
      }
    } else yield* piece(child, port);
  }
}

/**
 * Whether a change to the hidden native endpoint changes what its capture shows: a change inside a
 * captured element, one taken away, text, new ink inside the port, or a captured element that moved.
 * A class or style on an element holding a capture, the card included, or on one out of the port is
 * judged by what it did: it changes the capture only where a captured element now stands elsewhere,
 * paints differently, or is clipped in a way its copy can't follow (`repainted`). The card and the
 * area take state classes as the view settles that change no captured pixel, and the area's edge
 * fade moves its mask, which the copy takes on again. A windowed track filling in months out
 * of sight changes none of it, and neither does the aperture's own veil on the area.
 */
export function changesInk(records: ReadonlyArray<MutationRecord>, endpoint: Inked): boolean {
  const { sources, port } = endpoint;
  const holds = (node: Node) =>
    sources.some(({ element }) => node === element || node.contains(element));
  const probe = (node: Node) => node instanceof Element && node.hasAttribute('data-probe');
  let moved = false;
  let restyled = false;
  const written = new WeakMap<Element, Set<string>>();
  // Styles read apart share one parse, and a batch too dense to read before paint lands natively.
  const read = new Map<string, string | undefined>();
  const until = performance.now() + INK_BUDGET;
  for (const record of records) {
    if (record.type === 'attributes') {
      const { target, attributeName: name, oldValue } = record;
      if (!(target instanceof Element) || !name || INKLESS.test(name)) continue;
      if (target.closest('[data-probe]')) continue;
      // The first record of an attribute holds its value before the batch: one written back to it,
      // or written again unchanged, shows nothing new.
      const names = written.get(target) ?? new Set<string>();
      written.set(target, names);
      if (names.has(name)) continue;
      names.add(name);
      const now = target.getAttribute(name);
      if (oldValue === now) continue;
      const copied = sources.some(({ element }) => element.contains(target));
      // Lit writes a style again through CSSOM, which reads differently with the same declarations.
      if (name === 'style' && copied) {
        if (performance.now() >= until) return true;
        const same = sameStyle(oldValue ?? '', now ?? '', read);
        // Checked after the read too, so one that runs past the budget lands natively, the last too.
        if (performance.now() >= until) return true;
        if (same) continue;
      }
      if (name === 'style' && !copied && uncarried(oldValue) === uncarried(now)) continue;
      if (copied) return true;
      // Read once for the whole batch below, rather than once per record.
      restyled = true;
      if (holds(target)) continue;
      // An element outside every capture shown inside the port is ink the copy lacks. One that was
      // already showing there held no ink of its own, or it would have been captured.
      if (name === 'hidden' && oldValue !== null && now === null && paintsIn(target, port))
        return true;
      continue;
    }
    if (record.type !== 'childList') return true;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    if (nodes.length && nodes.every(probe)) continue;
    const { target } = record;
    if (sources.some(({ element }) => element.contains(target))) return true;
    for (const node of record.removedNodes) {
      if (probe(node)) continue;
      if (node instanceof Text && node.data.trim()) return true;
      if (holds(node)) return true;
      if (node instanceof Element) moved = true;
    }
    for (const node of record.addedNodes) {
      if (probe(node)) continue;
      if (node instanceof Text && node.data.trim()) return true;
      if (!(node instanceof Element)) continue;
      if (intersectPaint(port, node.getBoundingClientRect())) return true;
      moved = true;
    }
  }
  if (!moved && !restyled) return false;
  if (
    sources.some(
      ({ element, box }) => !element.isConnected || !sameBox(box, element.getBoundingClientRect()),
    )
  )
    return true;
  return restyled && endpoint.repainted?.() === true;
}

/** The Year/Full Month leg owns a single reversible cohort until the matching native draw can show. */
export class YearAperture {
  private _shot?: Shot;
  private _timer?: ReturnType<typeof setTimeout>;
  private _frame?: number;
  private _veil: Array<() => void> = [];
  private _unwatch?: () => void;
  private _unfocus?: () => void;
  private _drawn?: NativeYearRoute;
  private _presented?: NativeYearRoute;
  private _paint?: number;
  private _afterPaint?: ReturnType<typeof setTimeout>;
  /**
   * A card whose copy came too late is taken straight to the view it opens from then on, until
   * its width, its configuration or how densely Year is drawn changes, or a retry plays.
   */
  private _late?: Outcome;
  /**
   * A shot that missed the route's deadline once. A copy that ran past its own budget is
   * remembered at once, since copying costs the same next time; a missed deadline only on a
   * second miss in a row, since the first tap on a card can wait on work no later tap does.
   */
  private _missed?: Outcome;
  /** Taps skipped since the card was remembered as late, and when it was (`RETRY_TAPS`). */
  private _skips = 0;
  private _lateAt = 0;
  /**
   * What the copies of the last shot that missed took on the tap's path, by direction, which a
   * retry that way would add before the view it opens draws. Each counts only for the width and
   * density it was measured at.
   */
  private _cost: { [way in Way]?: Cost } = {};
  /**
   * How long before its route's deadline the view a skipped tap opened went on screen, by
   * direction, the last time it was seen. A retry whose copy would not fit in that is not tried.
   */
  private _spare: { [way in Way]?: Sample } = {};
  /** The skipped route whose view's first paint is being waited for, and the card it was tapped on. */
  private _skipped?: { route: YearRoute; at: Outcome };

  constructor(
    private readonly _host: Host,
    private readonly _owner: MotionOwner,
  ) {}

  get runs(): boolean {
    return this._shot !== undefined;
  }

  /** Forgets a copy that came too late, for a card that was given another configuration. */
  forgetOutcome(): void {
    this._late = this._missed = this._skipped = undefined;
    this._skips = 0;
    this._spare = {};
    this._cost = {};
  }

  /**
   * Remembers that this shot's copy ran past its budget, that the native view it waited for came
   * after the route's deadline for the second time in a row.
   */
  private _cameLate(shot: Shot, why: 'budget' | 'deadline'): void {
    const missed = this._missed;
    this._cost[shot.route.into ? 'into' : 'back'] = {
      value: shot.cost,
      at: shot.drawn,
      when: performance.now(),
      vetoes: 0,
    };
    if (why === 'budget' || (missed && sameOutcome(missed, shot.drawn))) {
      this._late = shot.drawn;
      this._lateAt = performance.now();
      this._skips = 0;
      this._spare = {};
      this._missed = undefined;
    } else this._missed = shot.drawn;
  }

  /** Admits a route before any navigation state or other gap owner is changed. */
  request(route: YearRoute, available: boolean): void {
    const active = this._shot;
    if (active) {
      if (
        !document.hidden &&
        performance.now() < route.deadline &&
        active.route.visit === route.visit &&
        sameMonth(active.route.date, route.date) &&
        active.route.into !== route.into &&
        sameBox(active.outer, active.card.getBoundingClientRect())
      ) {
        if (!active.effects || this._owner.current !== active.ticket) {
          this.end();
          return;
        }
        // The owner reverses the same effects and carries them to the new ticket, whose
        // `transfer` hands it to this shot; the clock goes on and the copy on screen stays.
        const { decision } = this._admit(route, () => 'reverse', this._resources(active));
        if (decision !== 'reverse' || this._shot !== active) {
          this.end();
          return;
        }
        active.route = route;
        active.native = undefined;
        active.reverse = !active.reverse;
        this._unwatch?.();
        this._unwatch = undefined;
        this._deadline(active);
        return;
      }
      this.end();
    }
    const presented = this._presented;
    this._presented = undefined;
    this._drawn = undefined;
    if (
      !available ||
      !presented ||
      presented.into === route.into ||
      (!route.into &&
        (presented.visit !== route.visit || !sameMonth(presented.date, route.date))) ||
      document.hidden ||
      performance.now() >= route.deadline
    )
      return;
    const root = this._host.root();
    if (!root) return;
    const card = root.querySelector<HTMLElement>('ha-card');
    const area = root.querySelector<HTMLElement>('.content-container');
    if (
      !card?.isConnected ||
      !area ||
      !root.adoptedStyleSheets?.length ||
      document.timeline?.currentTime == null ||
      typeof globalThis.Animation?.prototype.reverse !== 'function'
    )
      return;
    // What the tap pays for a shot is read from here, the first layout it asks for.
    const entered = performance.now();
    const outer = card.getBoundingClientRect();
    const drawn = { width: outer.width, density: this._host.density() };
    const late = this._late;
    if (late && sameOutcome(late, drawn)) {
      const due = ++this._skips >= RETRY_TAPS || performance.now() - this._lateAt >= RETRY_AFTER;
      const way: Way = route.into ? 'into' : 'back';
      const here = (sample?: Sample) =>
        sample && sameOutcome(sample.at, drawn) ? sample.value : undefined;
      const spare = here(this._spare[way]);
      const measured = this._cost[way];
      const cost =
        measured &&
        sameOutcome(measured.at, drawn) &&
        measured.vetoes < COST_VETOES &&
        performance.now() - measured.when < COST_FOR
          ? measured
          : undefined;
      // A retry: the skip stays armed through it and counts again from here, so only a shot that
      // plays forgets it, and one that misses for any reason is skipped again at once. Where the
      // view this tap opens was last seen to draw too close to the deadline for the copies of the
      // last shot that missed that way to fit before it, no retry is made: it would miss the same
      // way, and the tap pays for copies that never show. That is learned from the card's own
      // skipped taps, so a card whose view has not been seen since it was remembered retries as
      // before. Either time counts only at the width and density it was measured at, and the
      // cost only until it is COST_FOR old or has held back COST_VETOES retries.
      if (due) {
        this._skips = 0;
        this._lateAt = performance.now();
      }
      if (!due || (spare !== undefined && spare <= (cost?.value ?? 0))) {
        if (due && cost) cost.vetoes++;
        this._skipped = { route, at: drawn };
        return;
      }
    } else {
      // What a miss cost is kept until one is remembered, then for as long as that memory is.
      if (late) this._cost = {};
      this._late = this._skipped = undefined;
      this._skips = 0;
      this._spare = {};
    }
    const ground = this._host.stable(card);
    if (!ground) return;
    const { layer, root: layerRoot } = this._host.layer(root);
    const origin = {
      left: outer.left + card.clientLeft,
      top: outer.top + card.clientTop,
      right: outer.right,
      bottom: outer.bottom,
    };
    const shot: Shot = {
      route,
      card,
      outer,
      origin,
      layer,
      root: layerRoot,
      ring: document.createElement('div'),
      reverse: false,
      drawn,
      cost: 0,
    };
    const start = performance.now();
    const limit = Math.min(route.deadline, start + CAPTURE_BUDGET);
    const source = route.into
      ? this._year(shot, area, ground, limit)
      : this._month(shot, area, limit);
    // A copy cut short by the route's deadline before its own budget ran out is a missed deadline.
    const now = performance.now();
    shot.cost = now - entered;
    if (now >= limit) {
      this._cameLate(shot, now - start >= CAPTURE_BUDGET ? 'budget' : 'deadline');
      return;
    }
    if (!source) return;
    const { ticket, decision } = this._admit(route, () => 'fresh', this._resources(shot));
    if (decision !== 'fresh' || this._owner.current !== ticket) return;
    shot.ticket = ticket;
    if (route.into) shot.year = source;
    else shot.month = source;
    if (source.body) shot.root.append(source.body);
    shot.root.append(...source.parts.map(({ element }) => element));
    this._shot = shot;
    this._deadline(shot);
    card.append(layer);
    shot.root.adoptedStyleSheets = [...root.adoptedStyleSheets];
    this._hide(source);
    const refocus = () => {
      if (this._shot === shot) this._ring(shot);
    };
    root.addEventListener('focusin', refocus);
    root.addEventListener('focusout', refocus);
    this._unfocus = () => {
      root.removeEventListener('focusin', refocus);
      root.removeEventListener('focusout', refocus);
    };
    this._ring(shot);
    // The copy's styles are resolved here rather than in the frame that first shows it, which
    // would resolve them anyway, so that what the copy adds to the tap is read whole: a retry
    // weighs it against how early the view the tap opens was last seen to draw.
    const first = source.parts[0]?.element;
    if (first) void getComputedStyle(first).opacity;
    shot.cost = performance.now() - entered;
  }

  /** Records commit separately from a chance to paint the same view without any overlay. */
  drawn(draw: NativeYearRoute): void {
    this._presented = undefined;
    this._drawn = draw;
    this._notePaint();
    const shot = this._shot;
    if (!shot) return;
    if (shot.native && !this._matches(draw, shot)) {
      this.end();
      return;
    }
    if (this._matches(draw, shot) && draw.ready) this._settle(shot);
  }

  /** Clears presentation eligibility when the view is not one of this route's endpoints. */
  left(): void {
    if (!this._drawn && !this._presented && !this._shot) return;
    this._drawn = this._presented = undefined;
    if (this._shot) this.end();
    else this._notePaint();
  }

  private _notePaint(): void {
    if (this._paint !== undefined) cancelAnimationFrame(this._paint);
    clearTimeout(this._afterPaint);
    const drawn = this._drawn;
    if (!drawn?.ready || this._shot || document.hidden) return;
    this._paint = requestAnimationFrame(() => {
      this._paint = undefined;
      this._afterPaint = setTimeout(() => {
        if (this._drawn !== drawn || this._shot || document.hidden) return;
        this._presented = drawn;
        const skipped = this._skipped;
        if (skipped && routeMatches(drawn, skipped.route)) {
          this._skipped = undefined;
          this._spare[skipped.route.into ? 'into' : 'back'] = {
            value: skipped.route.deadline - performance.now(),
            at: skipped.at,
          };
        }
      });
    });
  }

  private _matches(draw: NativeYearRoute, shot: Shot): boolean {
    return routeMatches(draw, shot.route);
  }

  /** Once the committed endpoint has settled its native fit, prepares it for the same layer. */
  private _settle(shot: Shot): void {
    if (shot.native) return;
    const { into } = shot.route;
    const area = this._host.root()?.querySelector<HTMLElement>('.content-container');
    if (!area || document.hidden || !sameBox(shot.outer, shot.card.getBoundingClientRect())) {
      this.end();
      return;
    }
    if (performance.now() >= shot.route.deadline) {
      this._cameLate(shot, 'deadline');
      this.end();
      return;
    }
    const ground = this._host.stable(shot.card);
    if (!ground) {
      this.end();
      return;
    }
    // Drawn on the way to the native view's first paint, so held to the same budget as the tap's copy.
    const start = performance.now();
    const limit = Math.min(shot.route.deadline, start + CAPTURE_BUDGET);
    const endpoint = into ? this._month(shot, area, limit) : this._year(shot, area, ground, limit);
    const held = into ? shot.month : shot.year;
    // Compared inside the budget too: reading many restyled pieces apart can cost as much as the copy.
    const looks = !!endpoint && !!held && !!shot.effects && sameLook(held, endpoint, limit);
    // Capturing and comparing read layout and styles, which can run past the deadline themselves.
    const now = performance.now();
    shot.cost += now - start;
    if (now >= limit) {
      this._cameLate(shot, now - start >= CAPTURE_BUDGET ? 'budget' : 'deadline');
      this.end();
      return;
    }
    if (!endpoint) return;
    // After a reversal the copy on screen is the one held from before, not this capture, so the
    // clips the native view settles with are laid on that copy, now and as they change.
    if (shot.effects && (!held || !looks || !held.relay(endpoint.shells))) {
      this.end();
      return;
    }
    // Relaying reads and writes styles too, so the clock is read again before anything is shown.
    if (performance.now() >= shot.route.deadline) {
      this._cameLate(shot, 'deadline');
      this.end();
      return;
    }
    shot.native = endpoint;
    this._hide(endpoint);
    this._ring(shot);
    const invalidated = () => {
      if (this._shot === shot) this.end();
    };
    const inked: Inked =
      shot.effects && held
        ? {
            ...endpoint,
            repainted: () => endpoint.painted() || !held.relay(endpoint.shells),
          }
        : endpoint;
    const watch = new MutationObserver((records) => {
      if (changesInk(records, inked)) invalidated();
    });
    watch.observe(area, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
    });
    // The card's own classes carry the form too, and its copy is drawn from them.
    watch.observe(shot.card, { attributes: true, attributeOldValue: true });
    const scrolled = ({ target }: Event) => {
      if (target instanceof HTMLElement && endpoint.scrollMoved(target)) invalidated();
    };
    area.addEventListener('scroll', scrolled, { capture: true });
    this._unwatch = () => {
      watch.disconnect();
      area.removeEventListener('scroll', scrolled, true);
    };
    if (shot.effects) clearTimeout(this._timer);
    this._owner.ready(shot.ticket!);
    if (shot.effects || this._shot !== shot) return;
    if (into) shot.month = endpoint;
    else shot.year = endpoint;
    if (!this._hold(shot)) return;
    this._ring(shot);
    // The destination stays at its first keyframe through one chance to paint, so its first
    // presented frame is the cohort as attached; the clock starts in the frame after that.
    // The clock is read last: the layout and style reads before it take time of their own.
    const current = () =>
      this._shot === shot &&
      !document.hidden &&
      sameBox(shot.outer, shot.card.getBoundingClientRect()) &&
      shot.native === endpoint &&
      unchanged(endpoint);
    // A frame that comes after the deadline is one the copy waited for too long, which counts
    // toward remembering the card as late (`_cameLate`); anything else that ends it here does not.
    const onTime = () => {
      if (performance.now() < shot.route.deadline) return true;
      this._cameLate(shot, 'deadline');
      return false;
    };
    this._frame = requestAnimationFrame(() => {
      this._frame = undefined;
      if (!current() || !onTime()) {
        this.end();
        return;
      }
      this._frame = requestAnimationFrame(() => {
        this._frame = undefined;
        if (!current() || !onTime()) {
          this.end();
          return;
        }
        // A shot that plays came in time, so a missed deadline before it was not the card's, and
        // a retry that plays shows the card no longer late.
        this._missed = this._late = undefined;
        this._skips = 0;
        this._play(shot);
      });
    });
  }

  /** Retires this shot when an outer reflow invalidates its coordinates. */
  check(): void {
    const shot = this._shot;
    if (shot && (!shot.card.isConnected || !sameBox(shot.outer, shot.card.getBoundingClientRect())))
      this.end('layout');
  }

  /**
   * Ends the shot through its owner: landing it for a reason the owner knows, otherwise canceling
   * it. Either way the owner's release or land tears it down and reveals the live view.
   */
  end(reason?: LandReason): void {
    const ticket = this._shot?.ticket;
    if (!ticket || this._owner.current !== ticket) this._teardown();
    else if (reason) this._owner.land(ticket, reason);
    else this._owner.cancel(ticket, 'superseded');
  }

  private _admit(
    route: YearRoute,
    decide: () => 'reverse' | 'fresh',
    resources: MotionResources,
  ): { ticket: MotionTicket; decision: string } {
    return this._owner.admit(
      'year-month',
      visitOf(route.visit),
      endpointOf(route, route.into),
      endpointOf(route, !route.into),
      decide,
      resources,
    );
  }

  /**
   * What the owner calls for this shot. Landing, for whatever reason, falls back to the live view:
   * the copies go and the native view, drawn beneath them all along, is revealed.
   */
  private _resources(shot: Shot): MotionResources {
    const teardown = () => {
      if (this._shot === shot) this._teardown();
    };
    return {
      transfer: (_old, next) => {
        shot.ticket = next;
      },
      land: (_ticket, reason) => {
        if (reason === 'deadline' && this._shot === shot) this._cameLate(shot, 'deadline');
        teardown();
      },
      requestLanding: (ticket) => {
        queueMicrotask(() => this._owner.landingDrawn(ticket));
      },
      release: teardown,
    };
  }

  private _teardown(): void {
    const shot = this._shot;
    if (!shot) return;
    this._shot = undefined;
    this._unwatch?.();
    this._unwatch = undefined;
    this._unfocus?.();
    this._unfocus = undefined;
    clearTimeout(this._timer);
    if (this._frame !== undefined) cancelAnimationFrame(this._frame);
    this._frame = undefined;
    shot.layer.remove();
    for (const effect of shot.held ?? shot.effects ?? []) effect.cancel();
    this._veil
      .splice(0)
      .reverse()
      .forEach((release) => release());
    this._notePaint();
  }

  private _deadline(shot: Shot): void {
    clearTimeout(this._timer);
    this._timer = setTimeout(
      () => {
        // Landing on the deadline is what counts the shot as late (`_resources`).
        if (this._shot === shot) this.end('deadline');
      },
      Math.max(0, shot.route.deadline - performance.now()),
    );
  }

  /**
   * Draws the ring of a keyboard focus inside the veiled area above the copies, where the native
   * ring would be. Keyboard Back focuses the Year label while its copy is still fading in, so a
   * ring drawn only by the native view or the copy would be missing for most of the shot.
   */
  private _ring(shot: Shot): void {
    const { ring } = shot;
    let focused = this._host.root()?.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    const area = focused?.closest<HTMLElement>('.content-container');
    const drawn =
      focused instanceof HTMLElement &&
      area?.style.opacity === VEILED &&
      focused.matches(':focus-visible')
        ? [focused, ...focused.querySelectorAll<HTMLElement>('*')].find((node) => {
            const { outlineStyle, outlineWidth } = getComputedStyle(node);
            // A computed outline width is in px, so a ring that draws nothing reads as 0px.
            return !['', 'none'].includes(outlineStyle) && !['', '0px'].includes(outlineWidth);
          })
        : undefined;
    if (!drawn) {
      ring.remove();
      return;
    }
    const style = getComputedStyle(drawn);
    placePaint(ring, drawn.getBoundingClientRect(), shot.origin);
    for (const name of [
      'outline-style',
      'outline-width',
      'outline-color',
      'outline-offset',
      'border-radius',
    ])
      ring.style.setProperty(name, style.getPropertyValue(name));
    ring.style.pointerEvents = 'none';
    // Kept last, so the copies appended after it never cover it.
    shot.root.append(ring);
  }

  private _hide(endpoint: Endpoint): void {
    const { area } = endpoint;
    const before = area.style.opacity;
    area.style.opacity = VEILED;
    this._veil.push(() => {
      if (area.style.opacity === VEILED) area.style.opacity = before;
    });
  }

  private _month(shot: Shot, area: HTMLElement, limit: number): Endpoint | undefined {
    const port = area.getBoundingClientRect();
    const budget = new ApertureCopy(limit, YEAR_MAX_ELEMENTS);
    const pieces = monthPaintPieces(area, port, this._host.days);
    let edge = Infinity;
    function* measured() {
      for (const part of pieces) {
        edge = Math.min(edge, part.clip.top);
        yield part;
      }
    }
    const held = capturePaint(shot.card, port, measured(), budget);
    if (!held || !budget.allowed || !Number.isFinite(edge)) return undefined;
    const body = pane(shot.origin, port);
    body.append(held.ink);
    return {
      area,
      port,
      body,
      parts: [],
      edge,
      sources: held.sources,
      form: held.form,
      scrolls: held.scrolls,
      scrollMoved: held.scrollMoved,
      repainted: held.repainted,
      paint: held.paint,
      content: held.content,
      painted: held.painted,
      shells: [held.shells],
      relay: (from) => from.length === 1 && held.relay(from[0]),
    };
  }

  private _year(
    shot: Shot,
    area: HTMLElement,
    ground: string,
    limit: number,
  ): Endpoint | undefined {
    const name =
      shot.route.into && shot.route.name?.isConnected
        ? shot.route.name
        : this._host.name(shot.route.date);
    const resolved = name ? monthOfName(name) : undefined;
    const own = resolved?.own;
    if (!name || !own || !area.contains(own) || !isExactYearMonth(own, name, shot.route.date))
      return undefined;
    const head = resolved?.head;
    // The name's month is checked above; the row a head takes is checked by its own days, so a row
    // the head points to that holds another month's days is never copied as this one.
    if (head && !sameMonth(new Date(cellOf(own) ?? NaN), shot.route.date)) return undefined;
    const heads = head?.parentElement ?? undefined;
    const track = own.parentElement!;
    const ruler =
      track.querySelector<HTMLElement>(':scope > .year-dates') ??
      (head
        ? track
            .closest('.year-beside')
            ?.parentElement?.querySelector<HTMLElement>(':scope > .year-dates')
        : null);
    const areaBox = area.getBoundingClientRect();
    const within = track.getBoundingClientRect();
    const horizontal = own.matches('.columns-month');
    const port = intersectPaint(areaBox, {
      left: horizontal ? within.left : areaBox.left,
      right: horizontal ? within.right : areaBox.right,
      top: Math.max(within.top, ruler?.getBoundingClientRect().bottom ?? within.top),
      bottom: within.bottom,
    });
    if (!port) return undefined;
    const ownBox = own.getBoundingClientRect();
    const headBox = head?.getBoundingClientRect();
    const anchor = intersectPaint(
      port,
      headBox
        ? {
            left: Math.min(ownBox.left, headBox.left),
            right: Math.max(ownBox.right, headBox.right),
            top: Math.min(ownBox.top, headBox.top),
            bottom: Math.max(ownBox.bottom, headBox.bottom),
          }
        : ownBox,
    );
    if (!anchor) return undefined;
    const rtl = horizontal && getComputedStyle(track).direction === 'rtl';
    const budget = new ApertureCopy(limit, YEAR_MAX_ELEMENTS);
    const months = (before: boolean) => {
      const next = (node: Element) =>
        before ? node.previousElementSibling : node.nextElementSibling;
      const found: Array<{ element: HTMLElement; box: PaintBox }> = [];
      for (let node = next(own); node; node = next(node)) {
        if (!budget.allowed) return undefined;
        if (!(node instanceof HTMLElement) || !node.matches(`${MONTHS}, ${FOLD}`)) continue;
        const box = node.getBoundingClientRect();
        const past = horizontal
          ? before !== rtl
            ? box.right <= port.left
            : box.left >= port.right
          : before
            ? box.bottom <= port.top
            : box.top >= port.bottom;
        if (past) break;
        if (!intersectPaint(port, box)) continue;
        found.push({ element: node, box });
        const nodeHead = headOfRow(node, heads);
        if (nodeHead) found.push({ element: nodeHead, box: nodeHead.getBoundingClientRect() });
      }
      return found;
    };
    const upper = months(true);
    const lower = months(false);
    if (!upper || !lower) return undefined;
    upper.reverse().push({ element: own, box: anchor });
    if (head) upper.push({ element: head, box: anchor });
    const body = pane(shot.origin, port);
    const group = (months: typeof upper, first: boolean) => {
      const copy = document.createElement('div');
      copy.style.cssText = 'position:absolute;inset:0';
      const plate = document.createElement('div');
      plate.style.background = ground;
      const { box: a } = months[0];
      const { box: b } = months[months.length - 1];
      const box = horizontal
        ? { ...port, left: Math.min(a.left, b.left), right: Math.max(a.right, b.right) }
        : { ...port, top: a.top, bottom: first ? anchor.bottom : b.bottom };
      const visible = intersectPaint(port, box);
      if (!visible) return undefined;
      placePaint(plate, visible, port);
      const held = capturePaint(
        shot.card,
        port,
        (function* () {
          for (const { element } of months) yield* yearInk(element, port);
        })(),
        budget,
      );
      if (!held) return undefined;
      copy.append(plate, held.ink);
      body.append(copy);
      return { copy, held, visible };
    };
    const above = group(upper, true);
    const below = lower.length ? group(lower, false) : undefined;
    if (!above || (lower.length && !below)) return undefined;
    const parts: MotionPart[] = [];
    let rulerCopy: ReturnType<typeof capturePaint>;
    if (ruler) {
      const dates = rulerInk(ruler, areaBox);
      rulerCopy = capturePaint(shot.card, shot.origin, dates ?? piece(ruler, areaBox), budget);
      if (!rulerCopy) return undefined;
      let element = rulerCopy.ink;
      // Copied in pieces, the dates have none of the ruler's ground under them; it is laid back.
      const under = dates && intersectPaint(areaBox, ruler.getBoundingClientRect());
      if (under) {
        element = document.createElement('div');
        element.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        const plate = document.createElement('div');
        plate.style.background = ground;
        placePaint(plate, under, shot.origin);
        element.append(plate, rulerCopy.ink);
      }
      parts.push({
        element,
        frames: [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }],
      });
    }
    if (!budget.allowed) return undefined;
    const held = [above.held, ...(below ? [below.held] : []), ...(rulerCopy ? [rulerCopy] : [])];
    return {
      area,
      port,
      edge: anchor.bottom,
      anchor,
      body,
      parts,
      ...(horizontal && {
        upperX: rtl ? port.right - above.visible.left : port.left - above.visible.right,
      }),
      upper: { copy: above.copy, ink: above.held.ink },
      // The ruler is held as the months are, so a reversal whose dates moved or scrolled falls back.
      sources: held.flatMap((each) => each.sources),
      form: [above.held.form, below?.held.form ?? '', rulerCopy?.form ?? ''].join('|'),
      scrolls: held.flatMap((each) => each.scrolls),
      scrollMoved: (element) => held.some((each) => each.scrollMoved(element)),
      repainted: () => held.some((each) => each.repainted()),
      paint: `${above.held.paint}/${below?.held.paint ?? ''}/${rulerCopy?.paint ?? ''}`,
      content: [above.held.content, below?.held.content ?? '', rulerCopy?.content ?? ''].join(
        '\u0002',
      ),
      painted: () => held.some((each) => each.painted()),
      shells: held.map((each) => each.shells),
      relay: (from) =>
        from.length === held.length && held.every((each, index) => each.relay(from[index])),
      lower: below && {
        copy: below.copy,
        horizontal,
        by: horizontal
          ? rtl
            ? port.left - below.visible.right
            : port.right - below.visible.left
          : port.bottom - below.visible.top,
      },
    };
  }

  /** Attaches the destination cohort at its first keyframe without starting its clock. */
  private _hold(shot: Shot): boolean {
    const { year, month } = shot;
    if (!year?.body || !year.upper || !month?.body) {
      this.end();
      return false;
    }
    const { port, edge, upperX, lower } = year;
    const { upper } = year;
    const into = shot.route.into;
    const mover = month.body.firstElementChild as HTMLElement;
    const nominal = Math.min(360, 0.48 * (month.port.bottom - month.port.top));
    const d = upperX === undefined ? Math.max(nominal, edge - month.edge) : nominal;
    const up = upperX === undefined ? Math.min(port.top, month.edge) - edge : 0;
    const parts: MotionPart[] = [
      {
        element: upper.copy,
        frames: [{ transform: translate(0, 0) }, { transform: translate(upperX ?? 0, up) }],
      },
      {
        element: upper.ink,
        frames: [
          { opacity: 1 },
          { opacity: 1, offset: 0.2 },
          { opacity: 0, offset: 0.85 },
          { opacity: 0 },
        ],
      },
      {
        element: mover,
        frames: [
          { transform: translate(0, d), opacity: 0 },
          { transform: translate(0, 0.98 * d), opacity: 0, offset: 0.02 },
          { transform: translate(0, 0.8 * d), opacity: 0.45, offset: 0.2 },
          { transform: translate(0, 0.22 * d), opacity: 1, offset: 0.78 },
          { transform: translate(0, 0), opacity: 1 },
        ],
      },
      ...year.parts,
    ];
    if (lower)
      parts.push({
        element: lower.copy,
        frames: [
          { transform: translate(0, 0) },
          {
            transform: translate(lower.horizontal ? lower.by : 0, lower.horizontal ? 0 : lower.by),
          },
        ],
      });
    shot.root.append(month.body, year.body, ...year.parts.map(({ element }) => element));
    // The owner creates the effects only now, admitted and with the destination validated and
    // ready. They start paused at their first keyframe; `_play` starts their clock.
    this._owner.play(shot.ticket!, () => {
      shot.held = parts.map(({ element, frames }) => {
        const motion = element.animate(
          into
            ? [...frames]
            : [...frames].reverse().map((frame) => ({
                ...frame,
                offset: frame.offset == null ? undefined : 1 - frame.offset,
              })),
          { duration: DURATION, easing: EASE, fill: 'both' },
        );
        motion.pause();
        motion.currentTime = 0;
        return motion;
      });
      return shot.held.map((animation, index) => ({
        animation,
        target: parts[index].element,
        live: false,
      }));
    });
    if (!shot.held || this._shot !== shot || shot.ticket?.state !== 'playing') {
      this.end();
      return false;
    }
    return true;
  }

  /** Starts the held cohort's clock, once its first keyframe has had a chance to paint. */
  private _play(shot: Shot): void {
    const startTime = document.timeline.currentTime;
    const effects = shot.held!;
    shot.held = undefined;
    for (const motion of effects)
      if (startTime === null) motion.play();
      else motion.startTime = startTime;
    shot.effects = effects;
    clearTimeout(this._timer);
  }
}
