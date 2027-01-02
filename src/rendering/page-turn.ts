/**
 * A page turned where only that page is drawn: a month whose weeks stand still, and the one day listed under
 * a small one. What goes is taken out of the card right before it draws what comes, the elements themselves,
 * and goes on beside it on one sheet (`sheet-slide.ts`). What both pages hold, as the week two months share,
 * stays where it is on that sheet and is there once.
 *
 * At rest the pane and the sheet in it have no boxes of their own (`display: contents`), so a page is laid out
 * as if neither were there. They get them for as long as it turns, in the size the new page has without.
 */

import { SheetSlide } from './sheet-slide';
import { ownSize } from '../utils/content-box';

/** What holds what turns: it is cut where that ends. */
const PANE = '.month-pane';
const SHEET = '.month-sheet';

/** Set on a pane for as long as it turns. */
const TURNS = 'data-turns';

interface Box {
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** What was taken out for the draw under way. */
interface Taken {
  readonly items: ReadonlyArray<{
    readonly el: HTMLElement;
    readonly key: string | null;
    readonly box: Box;
  }>;
  /** Where each item stood that the next page may hold as well, by its key. */
  readonly tops: ReadonlyMap<string | null, number>;
  readonly height: number;
}

/** A pane whose page may turn. */
export class PageTurn {
  private readonly _slide = new SheetSlide(() => this._rests());
  /** What is on its way out. */
  private readonly _gone = new Map<HTMLElement, number>();
  private _taken: Taken | null = null;
  private _pane: HTMLElement | null = null;
  private _boxes: readonly Box[] = [];
  /** How far the page drawn stands under the one the turn began with. */
  private _down = 0;

  /**
   * @param _find - The pane, where one is drawn
   * @param _items - What is on its page, one under another
   * @param _keyOf - What one shows, alike on both pages where they share it; null where they never do
   * @param _rested - Hears that a turn is over
   */
  constructor(
    private readonly _find: () => HTMLElement | null,
    private readonly _items: (pane: HTMLElement) => HTMLElement[],
    private readonly _keyOf: (item: HTMLElement) => string | null,
    private readonly _rested: () => void,
  ) {}

  /** Whether it turns, or is about to. */
  get runs(): boolean {
    return this._slide.runs || this._taken !== null;
  }

  /** Whether it is laid out as it turns, and moved. */
  get moves(): boolean {
    return this._slide.runs;
  }

  /**
   * Reads what the next page doesn't hold, right before that is drawn.
   *
   * @param stays - What it holds too, by its key
   * @returns Takes it out of the card, once all that is to be read was
   */
  take(stays: ReadonlySet<string>): (() => void) | undefined {
    const pane = this._find();
    if (!pane) return undefined;
    const drawn = this._items(pane);
    const boxes = boxesOf(drawn);
    const items = drawn.map((el, at) => ({ el, key: this._keyOf(el), box: boxes[at] }));
    const [first, last] = [items[0], items[items.length - 1]];
    if (!first || first.box.height === 0) return undefined;
    this._taken = {
      items: items.filter(({ key }) => key === null || !stays.has(key)),
      tops: new Map(items.flatMap(({ key, box }) => (key ? [[key, box.top]] : []))),
      height: last.box.top + last.box.height,
    };
    const taken = this._taken;
    return () => {
      const shell = shellsOf(first.el.parentElement!);
      for (const { el, box } of taken.items) {
        Object.assign(el.style, {
          position: 'absolute',
          boxSizing: 'border-box',
          insetInlineStart: '0',
          top: `${box.top}px`,
          width: '100%',
          height: `${box.height}px`,
        });
        shell.append(el);
      }
      this._holder = holderOf(shell, first.box.width, taken.height);
    };
  }

  private _holder: HTMLElement | null = null;

  /**
   * Sets off once that page is drawn: the old one goes, and it comes right behind.
   *
   * @param way - `1` where it comes after the one before, `-1` before it
   */
  go(way: -1 | 1): void {
    const taken = this._taken;
    const holder = this._holder;
    this._taken = this._holder = null;
    const pane = this._find();
    const sheet = pane?.querySelector<HTMLElement>(`:scope > ${SHEET}`);
    if (!taken || !holder || !pane || !sheet) {
      this.end();
      return;
    }
    const items = this._items(pane);
    if (this._pane !== pane || this._boxes.length !== items.length) this.end();
    this._pane = pane;
    // Laid out as at rest before its first turn, and as then for another on top: what moves would stop for
    // a moment without a box of its own.
    if (!this._slide.runs) this._boxes = boxesOf(items);
    const boxes = this._boxes;
    const height = boxes[boxes.length - 1].top + boxes[boxes.length - 1].height;
    const shared = items.findIndex((item) => taken.tops.has(this._keyOf(item)));
    const by =
      shared >= 0
        ? taken.tops.get(this._keyOf(items[shared]))! - boxes[shared].top
        : way > 0
          ? taken.height
          : -height;

    if (this._slide.runs) this._down += by;
    else this._slide.add(sheet, by);
    // Each page a layer of its own: on one for all of them Safari draws them anew once that is too tall.
    this._gone.set(holder, taken.height);
    pane.append(holder);
    dress(holder, sheet.getRootNode() as ShadowRoot);
    Object.assign(pane.style, { height: `${height}px`, width: `${boxes[0].width}px` });
    Object.assign(sheet.style, {
      height: `${height}px`,
      marginBlockStart: `${this._down}px`,
      gridTemplateRows: boxes.map((box) => `${box.height}px`).join(' '),
    });
    pane.setAttribute(TURNS, '');
    this._slide.add(holder, this._slide.way);
    this._slide.go(by);
    this._dropPassed(height);
  }

  /** Lets go of the pages that went which are out of the pane for the rest of the way. */
  private _dropPassed(tall: number): void {
    const [from, most] = this._slide.passes;
    const until = most + tall;
    for (const [holder, high] of this._gone) {
      const at = this._slide.offOf(holder);
      if (at < until && at + high > from) continue;
      this._slide.drop(holder);
      holder.remove();
      this._gone.delete(holder);
    }
  }

  /** Ends a turn: the page is there, and what went is gone. */
  end(): void {
    this._slide.end();
    for (const holder of this._gone.keys()) holder.remove();
    this._gone.clear();
    this._taken = this._holder = null;
    this._down = 0;
    this._boxes = [];
    const sheet = this._pane?.querySelector<HTMLElement>(`:scope > ${SHEET}`);
    for (const el of [this._pane, sheet]) {
      el?.removeAttribute(TURNS);
      el?.removeAttribute('style');
    }
    this._pane = null;
  }

  private _rests(): void {
    this.end();
    this._rested();
  }
}

/** The panes of a month: its weeks', and the one of the day listed under them. */
export const WEEKS_PANE = `:is(.month-container, .month-weeks) > ${PANE}`;
export const DAY_PANE = `:is(.content-container, .month-side) > ${PANE}`;

/** Where things one under another are laid out, from the first one's top, to the part of a pixel and unscaled. */
function boxesOf(items: ReadonlyArray<HTMLElement>): Box[] {
  const rects = items.map((el) => el.getBoundingClientRect());
  const sizes = items.map(ownSize);
  const scale = sizes[0]?.height > 0 ? rects[0].height / sizes[0].height : 1;
  return sizes.map((size, at) => ({ ...size, top: (rects[at].top - rects[0].top) / scale }));
}

/**
 * What stands around something up to the card, without any of it drawn: the stylesheet goes by it.
 *
 * @param parent - What held it
 * @returns The innermost of them
 */
function shellsOf(parent: HTMLElement): HTMLElement {
  const shell = bare(parent);
  let at = shell;
  for (let each = parent.parentElement; each; each = each.parentElement) {
    const around = bare(each);
    around.append(at);
    at = around;
  }
  return shell;
}

function bare(el: HTMLElement): HTMLElement {
  // Never another element of Home Assistant's, which would start over.
  const isOwn = !el.localName.includes('-');
  const shell = isOwn ? (el.cloneNode(false) as HTMLElement) : document.createElement('div');
  if (!isOwn) for (const { name, value } of el.attributes) shell.setAttribute(name, value);
  shell.removeAttribute('id');
  shell.removeAttribute(TURNS);
  shell.style.setProperty('display', 'contents', 'important');
  for (const name of ['transform', 'height', 'margin-block-start'])
    shell.style.removeProperty(name);
  return shell;
}

/**
 * A root of its own for what goes: nothing the card looks for in itself is found there, and neither a press,
 * focus nor a screen reader gets to it.
 */
function holderOf(inner: HTMLElement, width: number, height: number): HTMLElement {
  const holder = document.createElement('div');
  holder.className = 'month-gone';
  holder.inert = true;
  holder.setAttribute('aria-hidden', 'true');
  Object.assign(holder.style, {
    position: 'absolute',
    display: 'block',
    insetInlineStart: '0',
    top: '0',
    width: `${width}px`,
    height: `${height}px`,
    minHeight: '0',
    pointerEvents: 'none',
  });
  const root = holder.attachShadow({ mode: 'open' });
  let outer: HTMLElement = inner;
  while (outer.parentElement) outer = outer.parentElement;
  root.append(outer);
  return holder;
}

/**
 * Copies what goes where it stays drawn until the next page is, each of it as far under the first as it is.
 *
 * @param items - What goes, one under another
 * @returns What holds the copies, still to be put on the page and dressed (`dress`), and how tall they are
 */
export function copyOf(items: ReadonlyArray<HTMLElement>): { holder: HTMLElement; height: number } {
  const boxes = boxesOf(items);
  const shell = shellsOf(items[0].parentElement!);
  items.forEach((item, at) => {
    const copy = item.cloneNode(true) as HTMLElement;
    Object.assign(copy.style, {
      position: 'absolute',
      boxSizing: 'border-box',
      insetInlineStart: '0',
      top: `${boxes[at].top}px`,
      width: '100%',
      height: `${boxes[at].height}px`,
    });
    shell.append(copy);
  });
  const last = boxes[boxes.length - 1];
  const height = last.top + last.height;
  return { holder: holderOf(shell, boxes[0].width, height), height };
}

/**
 * Gives what goes the card's stylesheets, once it is on the page: WebKit measures without sheets given sooner.
 *
 * @param holder - What holds it
 * @param root - The card's shadow root
 */
export function dress(holder: HTMLElement, root: ShadowRoot): void {
  const own = holder.shadowRoot!;
  for (const style of root.querySelectorAll('style')) own.append(style.cloneNode(true));
  // Safari before 16.4 has none, and its stylesheets are the elements above.
  if (root.adoptedStyleSheets) own.adoptedStyleSheets = [...root.adoptedStyleSheets];
}
