/**
 * What of a view goes on leaving while the card draws the next one and that comes in (`relay.ts`): its
 * own elements, those in sight, taken out of the card right before the draw and put into a layer with it.
 * They are moved rather than copied, which costs a browser less, and stand in as few groups as there are
 * ways to go. The layer is a root of its own with the card's stylesheets (`newLayer`): nothing the card
 * looks for in itself is found there, and neither a press, focus nor a screen reader gets to it.
 */

import { Motions } from './relay-motions';

/** Stands for the card around its copies: a second `ha-card` would start over, and card-mod with it. */
const CARD = 'relay-card';

/** What a copy's surroundings draw beside themselves, as a cell its tint. */
const BARE_TOO = '[data-bare]::before,[data-bare]::after{content:none!important}';

/** The card where a style names it, and not a property such as `--ha-card-border-radius`. */
const CARD_NAMED = /(^|[^-\w])ha-card(?![-\w])/g;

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
  background: 'none',
  boxShadow: 'none',
  contain: 'none',
  opacity: '1',
  outline: 'none',
  transition: 'none',
  animation: 'none',
} as const;

/** And what they cut off or fade, but for those that go on doing so. */
const UNCUT = {
  overflow: 'visible',
  mask: 'none',
  webkitMask: 'none',
  clipPath: 'none',
} as const;

/** What scrolls a view, and what of a view scrolls in that. */
const AREA = '.content-container';
const SCROLLERS = [
  '.month-weeks',
  '.month-days',
  '.month-day-list-rows',
  '.year-track',
  '.year-across',
  '.year-strip',
  '.columns-track',
  '.columns-down',
].join();

/** Something with fewer elements goes whole, whatever of it shows. */
const WHOLE = 200;
/** And so does something with no more than this share of its elements out of sight. */
const SPARE = 0.2;
/** With more than this in sight the browser would have more to lay out twice than the move is worth. */
const MOST = 2500;

/** A place on the screen, in pixels. */
export type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** What goes one way together. */
export interface Group {
  readonly els: readonly HTMLElement[];
  /** What it is seen through, which stands still. */
  readonly clip?: Box;
  /** What it covers with the card's own ground, so that no other view shows through. */
  readonly covers?: Box;
  /** Where what closes over it ends, for a card without a ground to cover it with: it is cut there. */
  readonly cuts?: readonly Cut[];
}

/** An edge that moves over something: all of what shows of it to one side, and how far that goes. */
export interface Cut {
  readonly shows: Box;
  readonly x?: number;
  readonly y?: number;
}

/** A box that goes with an edge, and what in it goes back by as much, so only the edge moves. */
export interface CutBox {
  readonly box: HTMLElement;
  readonly inner: HTMLElement;
  readonly cut: Cut;
}

/** One element to move, or to stand for bare around those in it that do. */
interface Part {
  readonly el: HTMLElement;
  readonly box: DOMRect;
  /** How many elements go with it. */
  readonly size: number;
  /** The tracks it shares with the grid around it, which it has no part in once it is out of that. */
  readonly tracks?: Partial<CSSStyleDeclaration>;
  /** What of it moves, where it doesn't go whole. */
  readonly parts?: readonly Part[];
}

/** What is in sight of the groups, each part where it stands at rest. */
export interface Plan<G extends Group = Group> {
  readonly card: HTMLElement;
  readonly groups: ReadonlyArray<{ readonly group: G; readonly parts: readonly Part[] }>;
  /** What the card goes on using, as its heading: a copy of it leaves. */
  readonly copies: readonly Part[];
  /** Where everything between them and the card stands, and the card itself. */
  readonly around: ReadonlyMap<HTMLElement, DOMRect>;
  /** What of that cuts off what doesn't fit in it, as a list does the days it is scrolled past. */
  readonly cutting: ReadonlySet<HTMLElement>;
  /** The card inside its border, which what is put in it is measured from. */
  readonly origin: Box;
}

/** Whether an element shows in a box at all. */
export const showsIn = (box: Box, { left, top, right, bottom }: Box): boolean =>
  right > left &&
  bottom > top &&
  bottom > box.top &&
  top < box.bottom &&
  right > box.left &&
  left < box.right;

/** What two boxes share. */
export const within = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/** How `clip-path` cuts an element where a box or what scrolls it there ends, or nothing where all of it is in. */
export function cutAt(seen: Box, el: Element): string | undefined {
  const box = el.getBoundingClientRect();
  const frame = el.parentElement?.closest(SCROLLERS)?.getBoundingClientRect();
  const { left, top, right, bottom } = frame ? within(seen, frame) : seen;
  const over = [top - box.top, box.right - right, box.bottom - bottom, left - box.left];
  // What an element draws beside itself stays where nothing cuts it.
  const cuts = over.map((px) => (px > 1 ? px : -100));
  return over.some((px) => px > 1) ? `inset(${cuts.map((px) => `${px}px`).join(' ')})` : undefined;
}

const cutsOff = ({ overflowX, overflowY }: CSSStyleDeclaration): boolean =>
  [overflowX, overflowY].every((each) => each && each !== 'visible');

/** Whether anything in an element is scrolled, which it forgets once it is taken out of the page. */
const isScrolled = (el: HTMLElement): boolean =>
  [el, ...el.querySelectorAll(SCROLLERS)].some(
    ({ scrollTop, scrollLeft }) => scrollTop || scrollLeft,
  );

const childrenOf = (el: Element) => [...(el.children as HTMLCollectionOf<HTMLElement>)];

/** The tracks an element has of a grid around it, in pixels, from the one it starts in. */
function tracksOf(el: HTMLElement): Partial<CSSStyleDeclaration> | undefined {
  const isShared = (tracks: string) => /^subgrid\b/.test(tracks);
  const along = (
    template: 'gridTemplateColumns' | 'gridTemplateRows',
    begins: 'gridColumnStart' | 'gridRowStart',
    gap: 'columnGap' | 'rowGap',
  ): Partial<CSSStyleDeclaration> | undefined => {
    let grid = getComputedStyle(el);
    if (!isShared(grid[template])) return undefined;
    let start = 0;
    // The grid right around it may share its own, as a day among those that scroll on does.
    for (let at = el; isShared(grid[template]) && at.parentElement; at = at.parentElement) {
      start += Math.max(1, Number(grid[begins]) || 1) - 1;
      grid = getComputedStyle(at.parentElement);
    }
    const tracks = grid[template]
      .replace(/\[[^\]]*\]/g, '')
      .trim()
      .split(/\s+/)
      .slice(start);
    return { [template]: tracks.join(' '), [gap]: grid[gap] };
  };
  const columns = along('gridTemplateColumns', 'gridColumnStart', 'columnGap');
  const rows = along('gridTemplateRows', 'gridRowStart', 'rowGap');
  return columns || rows ? { ...columns, ...rows } : undefined;
}

/** What of an element shows, with what of it cuts off the rest. */
function partOf(el: HTMLElement, seen: Box, cutting: Set<HTMLElement>): Part | null {
  const box = el.getBoundingClientRect();
  if (!showsIn(seen, box)) return null;
  const size = el.getElementsByTagName('*').length + 1;
  const whole = { el, box, size, tracks: tracksOf(el) };
  const goesWhole = !isScrolled(el);
  if (goesWhole && size < WHOLE) return whole;
  const style = getComputedStyle(el);
  // A table lays its rows out together.
  if (style.display.includes('table')) return whole;
  const cuts = cutsOff(style);
  if (cuts) cutting.add(el);
  const inside = cuts ? within(seen, box) : seen;
  const parts = childrenOf(el).flatMap((each) => partOf(each, inside, cutting) ?? []);
  const count = parts.reduce((sum, part) => sum + part.size, 1);
  if (goesWhole && count > (1 - SPARE) * size) return whole;
  return parts.length > 0 ? { el, box, size: count, parts } : null;
}

/**
 * Reads what will move, before anything does.
 *
 * @param card - The card
 * @param groups - What goes, by the way it goes
 * @param copied - What leaves as a copy, since the card goes on using it
 * @returns What is in sight of them, or null where that is too much
 */
export function planOf<G extends Group>(
  card: HTMLElement,
  groups: readonly G[],
  copied: readonly HTMLElement[],
): Plan<G> | null {
  const seen = card.getBoundingClientRect();
  const cutting = new Set<HTMLElement>();
  const found = groups.map((group) => ({
    group,
    parts: group.els.flatMap((el) => partOf(el, group.clip ?? seen, cutting) ?? []),
  }));
  const all = found.flatMap(({ parts }) => parts);
  const count = all.reduce((sum, { size }) => sum + size, 0);
  if (count === 0 || count > MOST) return null;
  const copies = copied.flatMap((el): Part[] => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 ? [{ el, box, size: 0 }] : [];
  });
  const around = new Map<HTMLElement, DOMRect>();
  for (const { el } of [...all, ...copies]) {
    for (let each = el.parentElement; each; each = each === card ? null : each.parentElement) {
      if (around.has(each)) continue;
      around.set(each, each.getBoundingClientRect());
      if (each.closest(AREA) && cutsOff(getComputedStyle(each))) cutting.add(each);
    }
  }
  const { left, top, right, bottom } = around.get(card)!;
  const origin = { left: left + card.clientLeft, top: top + card.clientTop, right, bottom };
  return { card, groups: found, copies, around, cutting, origin };
}

/** A neighbor of something that moves, out of sight, for what a stylesheet says of the first or the last. */
function besideOf(el: Element | null): HTMLElement | null {
  if (!el || el.localName.includes('-')) return null;
  const still = el.cloneNode(false) as HTMLElement;
  still.removeAttribute('id');
  still.style.display = 'none';
  return still;
}

/** Stands something at a place, measured from another. */
function put(el: HTMLElement, box: Box, on: Box): void {
  Object.assign(el.style, {
    position: 'absolute',
    inset: 'auto',
    left: `${box.left - on.left}px`,
    top: `${box.top - on.top}px`,
    width: `${box.right - box.left}px`,
    height: `${box.bottom - box.top}px`,
    margin: '0',
    boxSizing: 'border-box',
    minWidth: '0',
    minHeight: '0',
    maxWidth: 'none',
    maxHeight: 'none',
  });
}

/**
 * What the weeks are backed by, so no other view shows through them: the card's own color.
 *
 * @param card - The card
 * @returns The color, or nothing for a card one sees through or with a picture on it, where any would
 *   show as a patch
 */
export function groundOf(card: HTMLElement): string {
  const { backgroundColor, backgroundImage } = getComputedStyle(card);
  // The fourth value, after a comma or a slash: a color without one is opaque, black among them.
  const alpha = /(?:^rgba\(.*,|\/)\s*([\d.]+)\s*\)$/.exec(backgroundColor)?.[1] ?? '1';
  const seenThrough = alpha !== '1';
  return seenThrough || (backgroundImage && backgroundImage !== 'none') ? '' : backgroundColor;
}

/** Makes the layer, inert, without putting it on the page or giving it the adopted sheets yet. */
function newLayer(source: ParentNode): { layer: HTMLElement; root: ShadowRoot } {
  const layer = document.createElement('div');
  layer.className = 'relay-layer';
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

/** What moves of a layer, with where it goes. */
export interface Mover<G extends Group = Group> {
  readonly el: HTMLElement;
  readonly group: G;
}

/** A view on its way out, with the one that comes. */
export class LeavingLayer<G extends Group = Group> {
  readonly motions = new Motions();
  readonly movers: ReadonlyArray<Mover<G>>;
  /** The copies of what the card goes on using. */
  readonly copies: readonly HTMLElement[];
  readonly cuts: CutBox[] = [];
  private readonly _covers: HTMLElement[] = [];
  /** What brings each element back to where it was. */
  private readonly _returns: Array<() => void> = [];
  private readonly _marks: Comment[] = [];
  private readonly _layer: HTMLElement;
  private readonly _root: ShadowRoot;
  private readonly _origin: Box;

  /**
   * Moves them, before the card draws. Writes alone: the browser lays it all out once, with the draw.
   *
   * @param plan - What to move
   * @param root - The card's shadow root
   * @param ground - The card's ground, or nothing where one sees through it
   * @param isUnder - Whether it lies under the view that comes, rather than over it
   */
  constructor(
    { card, groups, copies, around, cutting, origin }: Plan<G>,
    root: ShadowRoot,
    private readonly _ground: string,
    isUnder: boolean,
  ) {
    const { layer, root: own } = newLayer(root);
    if (isUnder) layer.style.zIndex = '0';
    [this._layer, this._root] = [layer, own];
    this._origin = origin;

    const holderIn = (into: HTMLElement, on: Box) => {
      const [shells, boxes] = [
        new Map<HTMLElement, HTMLElement>(),
        new Map<HTMLElement, Box>(around),
      ];
      const shellOf = (el: HTMLElement): HTMLElement => {
        const known = shells.get(el);
        if (known) return known;
        const isCard = el === card;
        // Never another card of Home Assistant's: that would start over, and card-mod with it.
        const shell = isCard ? document.createElement('div') : (el.cloneNode(false) as HTMLElement);
        shell.removeAttribute('id');
        shell.dataset.bare = '';
        if (isCard) {
          shell.className = `${el.className} ${CARD}`;
          shell.style.cssText = el.style.cssText;
        }
        Object.assign(shell.style, BARE, cutting.has(el) ? { overflow: 'hidden' } : UNCUT);
        const parent = isCard ? null : el.parentElement!;
        put(shell, boxes.get(el)!, parent ? boxes.get(parent)! : on);
        (parent ? shellOf(parent) : into).append(shell);
        shells.set(el, shell);
        return shell;
      };
      return { shellOf, boxes };
    };

    try {
      this.movers = groups.map(({ group, parts }) => {
        const mover = this._moverIn(group);
        const { shellOf, boxes } = holderIn(mover, group.clip ?? this._origin);
        const move = ({ el, box, tracks, parts: inside }: Part): void => {
          if (inside) {
            boxes.set(el, box);
            for (const part of inside) move(part);
            return;
          }
          const parent = el.parentElement!;
          const holder = shellOf(parent);
          const mark = document.createComment('');
          this._marks.push(mark);
          const style = el.getAttribute('style');
          const [before, after] = [
            besideOf(el.previousElementSibling),
            besideOf(el.nextElementSibling),
          ];
          this._returns.push(() => {
            mark.replaceWith(el);
            if (style === null) el.removeAttribute('style');
            else el.setAttribute('style', style);
          });
          el.replaceWith(mark);
          // What the stylesheet says of the first, the last or the one after another holds as it did.
          if (!holder.childElementCount && before) holder.append(before);
          holder.append(el);
          if (after) holder.append(after);
          put(el, box, boxes.get(parent)!);
          Object.assign(el.style, tracks);
        };
        for (const part of parts) move(part);
        return { el: mover, group };
      });

      this.copies = copies.map(({ el, box }) => {
        const mover = this._moverIn({});
        const copy = el.cloneNode(true) as HTMLElement;
        for (const each of [copy, ...copy.querySelectorAll('[id]')]) each.removeAttribute('id');
        const { shellOf, boxes } = holderIn(mover, this._origin);
        shellOf(el.parentElement!).append(copy);
        put(copy, box, boxes.get(el.parentElement!)!);
        return mover;
      });
      if (isUnder) card.prepend(layer);
      else card.append(layer);
      // Only now: WebKit measures without sheets given to a root that is not on the page yet.
      own.adoptedStyleSheets = [...root.adoptedStyleSheets];
    } catch (error) {
      // Nobody has the layer yet, so nobody else could.
      this.giveBack();
      throw error;
    }
  }

  /** Something in the layer that moves as one, in what it is seen through, over what it covers. */
  private _moverIn({ clip, covers, cuts = [] }: Omit<Group, 'els'>): HTMLElement {
    let into: ShadowRoot | HTMLElement = this._root;
    const on = clip ?? this._origin;
    if (clip) {
      into = document.createElement('div');
      into.style.overflow = 'hidden';
      put(into, clip, this._origin);
      this._root.append(into);
    }
    for (const cut of this._ground ? [] : cuts) {
      const [box, inner] = [document.createElement('div'), document.createElement('div')];
      box.style.overflow = 'hidden';
      put(box, cut.shows, on);
      // Laid out as if it were not in there, whatever part of it shows.
      put(inner, on, cut.shows);
      box.append(inner);
      into.append(box);
      this.cuts.push({ box, inner, cut });
      into = inner;
    }
    const mover = document.createElement('div');
    mover.style.cssText = 'position:absolute;inset:0';
    into.append(mover);
    if (covers && this._ground) {
      const cover = document.createElement('div');
      cover.style.background = this._ground;
      put(cover, covers, on);
      mover.append(cover);
    }
    return mover;
  }

  /**
   * Lays the card's ground under pieces of the view that comes, over what leaves.
   *
   * @param group - What it covers, and through what it is seen
   * @returns What moves it
   */
  cover(group: Pick<Group, 'clip' | 'covers'>): HTMLElement {
    const mover = this._moverIn(group);
    this._covers.push(mover);
    return mover;
  }

  /** Takes that ground off again, as for another draw of the same view or for one that turns around. */
  uncover(): void {
    for (const cover of this._covers.splice(0)) {
      this.motions.drop(cover);
      cover.remove();
    }
  }

  /** Whether the card still has a place for any of it, as after a draw of the same view. */
  get isMissed(): boolean {
    return this._marks.some(({ isConnected }) => isConnected);
  }

  /** Puts all of it back where it was, for a draw that showed the same view after all. */
  giveBack(): void {
    for (const back of this._returns) back();
    this.end();
  }

  /** Moves all of it up or down, as the card under it moved the other way. */
  shift(by: number): void {
    const { right, bottom, left, top } = this._origin;
    Object.assign(this._layer.style, {
      inset: 'auto',
      left: '0',
      top: `${by}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
    });
  }

  end(): void {
    this.motions.cancel();
    this._layer.remove();
  }
}
