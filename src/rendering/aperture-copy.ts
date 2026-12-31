import type { MonthPaintPiece, PaintBox } from './month-paint';
import { computedPx } from '../utils/content-box';

/** How many elements a capture may walk, for every motion but Year ↔ Month. */
const MAX_ELEMENTS = 1200;
/**
 * Year ↔ Month's own cap: a wide Planner on a card with a few profiles shows ten rows of about 150
 * elements each. That capture has a work budget and the route deadline of its own, which bound its
 * time; Month ↔ Day copies synchronously within its press and keeps the shared cap.
 */
export const YEAR_MAX_ELEMENTS = 2400;
const MAX_TEXT = 64 * 1024;
const OMIT = '.label-name, .visually-hidden, .month-list-probe, [data-probe]';
/**
 * What sticks further down a copied piece than its own children, and so is pinned too: the name of a
 * Planner trip, which sticks inside its bar to the edge of the scroller the bar's row runs in.
 */
const STICKY_WITHIN = '.year-label';
/** The attributes of a copied element that change what it paints, besides its text. */
const CONTENT_ATTRIBUTES = ['class', 'style', 'hidden', 'src', 'icon', 'href', 'd'];

/**
 * The separators `ApertureCopy` writes its content with, and the escape that keeps them out of what
 * it records, so no text or attribute reads as another record or an element's fields.
 */
const SEPARATOR = /[\u0000-\u0004]/;
const escaped = (text: string): string =>
  SEPARATOR.test(text)
    ? text.replace(/[\u0000-\u0004]/g, (mark) => `\u0004${mark.charCodeAt(0)}`)
    : text;

/** Text a style can hold whose spacing around its punctuation says nothing: no function, quote, escape or priority. */
const PLAIN_STYLE = /^[-\w#.%,:; \t\n\r\f]*$/;
/** A plain style without the spacing around its punctuation. */
const squeezed = (text: string): string =>
  text
    .replace(/[ \t\n\r\f]*([:;])[ \t\n\r\f]*/g, '$1')
    .replace(/^[ \t\n\r\f;]+|[ \t\n\r\f;]+$/g, '');

/**
 * A style's declarations as CSSOM reads them, in its order, or undefined where it can't say: a
 * longhand of a shorthand that waits on `var()` reads empty whatever it resolves to.
 */
function declared(text: string): string | undefined {
  const { style } = document.createElement('div');
  style.cssText = text;
  const declarations: string[] = [];
  for (let index = 0; index < style.length; index++) {
    const name = style[index];
    const value = style.getPropertyValue(name);
    if (value === '') return undefined;
    declarations.push(`${name}:${value}${style.getPropertyPriority(name) ? '!important' : ''}`);
  }
  return declarations.join(';');
}

/**
 * Whether two inline styles say the same. Lit's `styleMap` writes a style as one string on its
 * first render and through CSSOM after that, which serializes the same declarations with other
 * spacing, so the raw text of a Year bar updated once never matched the same bar drawn afresh. It
 * updates in place, so the order stays and nothing is ever reordered here: an order decides which of
 * two declarations wins, in ways no list of properties settles. A plain style is compared without
 * its spacing, which costs little; any other is read through CSSOM.
 */
export function sameStyle(
  one: string,
  two: string,
  read = new Map<string, string | undefined>(),
): boolean {
  if (one === two) return true;
  if (PLAIN_STYLE.test(one) && PLAIN_STYLE.test(two) && squeezed(one) === squeezed(two))
    return true;
  const of = (text: string) => {
    if (!read.has(text)) read.set(text, declared(text));
    return read.get(text);
  };
  const first = of(one);
  return first !== undefined && first === of(two);
}

const STYLE_FIELD = 1 + CONTENT_ATTRIBUTES.indexOf('style');

/**
 * Whether two copies' content (`ApertureCopy.content`, or several joined by U+0002) says the same,
 * reading a style that is written differently by its declarations (`sameStyle`). The capture keeps
 * the attribute as written, which costs nothing, and only a record whose text differs is read,
 * here, once the two are compared. Past `until` it stops and says no, since that comparison came
 * too late to be shown anyway.
 */
export function sameContent(held: string, drawn: string, until = Infinity): boolean {
  if (held === drawn) return true;
  const pieces = held.split('\u0002');
  const others = drawn.split('\u0002');
  if (pieces.length !== others.length) return false;
  const read = new Map<string, string | undefined>();
  let checked = 0;
  for (const [at, piece] of pieces.entries()) {
    const ones = piece.split('\u0000');
    const twos = others[at].split('\u0000');
    if (ones.length !== twos.length) return false;
    for (const [index, one] of ones.entries()) {
      const two = twos[index];
      if (one === two) continue;
      if ((checked += 1) % 32 === 0 && performance.now() >= until) return false;
      const a = one.split('\u0001');
      const b = two.split('\u0001');
      if (
        a.length !== b.length ||
        !a.every((field, fieldAt) => fieldAt === STYLE_FIELD || field === b[fieldAt]) ||
        // A style holding an escaped separator is not CSS any more; only its exact text matches.
        SEPARATOR.test(a[STYLE_FIELD] + b[STYLE_FIELD]) ||
        !sameStyle(a[STYLE_FIELD], b[STYLE_FIELD], read)
      )
        return false;
    }
  }
  return true;
}

/** A detached endpoint capture may walk no more than this much already drawn material. */
export class ApertureCopy {
  private _elements = 0;
  private _text = 0;
  /** What every copied node says and how each copied element is marked, in copy order. */
  private readonly _content: string[] = [];
  /** Each element matching `STICKY_WITHIN` that the last `copy` copied, with its copy. */
  private _stuck: Array<[HTMLElement, HTMLElement]> = [];

  constructor(
    private readonly _deadline: number,
    private readonly _maxElements = MAX_ELEMENTS,
  ) {}

  /** Where the next copy's content starts, for `content`. */
  get mark(): number {
    return this._content.length;
  }

  /**
   * What the copies made since a `mark` hold: each text and the attributes of each element that
   * change its paint. It grows only as far as the budget lets the copy grow.
   */
  content(from: number): string {
    return this._content.slice(from).join('\u0000');
  }

  /**
   * The elements the last `copy` copied that may stick inside its piece, with their copies, once:
   * a later `copy`, or a later call, starts empty, so a piece never pins another's.
   */
  stuck(): Array<[HTMLElement, HTMLElement]> {
    const taken = this._stuck;
    this._stuck = [];
    return taken;
  }

  get allowed(): boolean {
    return (
      this._elements <= this._maxElements &&
      this._text <= MAX_TEXT &&
      performance.now() < this._deadline
    );
  }

  /** Charges a geometry visit even when the element won't be cloned. */
  visit(): boolean {
    this._elements += 1;
    return this.allowed;
  }

  /** Copies visible content, stopping before allocating the first branch outside the budget. */
  copy(element: HTMLElement): HTMLElement | undefined {
    this._stuck = [];
    const node = this._node(element);
    return node instanceof HTMLElement && this.allowed ? node : undefined;
  }

  /** Shallow positioning context costs the same as any other visited element. */
  shell(element: HTMLElement): HTMLElement | undefined {
    if (!this.visit()) return undefined;
    const shell = element.cloneNode(false) as HTMLElement;
    unbindCopy(shell);
    return shell;
  }

  private _node(original: Node): Node | null {
    if (original instanceof Text) {
      this._text += original.length;
      if (!this.allowed) return null;
      this._content.push(escaped(original.data));
      return original.cloneNode();
    }
    if (!(original instanceof Element)) return null;
    if (!this.visit() || original.matches(OMIT)) return null;
    this._content.push(
      [
        original.localName,
        ...CONTENT_ATTRIBUTES.map((name) => escaped(original.getAttribute(name) ?? '')),
      ].join('\u0001'),
    );
    if (original instanceof HTMLImageElement) return this._image(original);
    if (original.localName === 'ha-icon') return this._icon(original);
    // Cloning a custom element would run its constructor and can fetch its content again.
    if (original.localName.includes('-')) return null;
    const copy = original.cloneNode(false) as Element;
    unbindCopy(copy);
    if (
      original instanceof HTMLElement &&
      copy instanceof HTMLElement &&
      original.matches(STICKY_WITHIN)
    )
      this._stuck.push([original, copy]);
    for (let child = original.firstChild; child && this.allowed; child = child.nextSibling) {
      const node = this._node(child);
      if (node) copy.append(node);
    }
    return copy;
  }

  private _image(original: HTMLImageElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = original.className;
    canvas.style.cssText = original.style.cssText;
    if (!original.complete || !original.naturalWidth) return canvas;
    const { width, height } = original.getBoundingClientRect();
    canvas.width = Math.min(512, Math.ceil(width * devicePixelRatio));
    canvas.height = Math.min(512, Math.ceil(height * devicePixelRatio));
    if (canvas.width && canvas.height) {
      canvas.getContext('2d')?.drawImage(original, 0, 0, canvas.width, canvas.height);
    }
    return canvas;
  }

  private _icon(original: Element): HTMLElement {
    const replacement = document.createElement('span');
    replacement.className = original.className;
    const { width, height } = original.getBoundingClientRect();
    const { color, display, margin, verticalAlign } = getComputedStyle(original);
    Object.assign(replacement.style, {
      color,
      display: display === 'inline' ? 'inline-block' : display,
      margin,
      verticalAlign,
      width: `${width}px`,
      height: `${height}px`,
      fill: 'currentcolor',
    });
    const inner = original.shadowRoot?.querySelector('ha-svg-icon');
    const svg = (inner?.shadowRoot ?? original.shadowRoot)?.querySelector('svg');
    const copy = svg && this._node(svg);
    if (copy instanceof SVGElement) {
      Object.assign(copy.style, { display: 'block', width: '100%', height: '100%' });
      replacement.append(copy);
    }
    return replacement;
  }
}

function unbindCopy(copy: Element): void {
  copy.removeAttribute('id');
  copy.removeAttribute('data-gap-held');
  copy.removeAttribute('data-gap-locked');
}

/** Places a snapshot at a measured rectangle relative to the viewport origin of its parent. */
export function placePaint(
  element: HTMLElement,
  box: PaintBox,
  origin: Pick<PaintBox, 'left' | 'top'>,
): void {
  Object.assign(element.style, {
    position: 'absolute',
    inset: 'auto',
    boxSizing: 'border-box',
    margin: '0',
    left: `${box.left - origin.left}px`,
    top: `${box.top - origin.top}px`,
    width: `${box.right - box.left}px`,
    height: `${box.bottom - box.top}px`,
  });
}

/** A selected table row keeps the live column widths when put in a table by itself. */
export function placeRow(copy: HTMLElement, piece: MonthPaintPiece): void {
  if (!(copy instanceof HTMLTableRowElement) || !(piece.element instanceof HTMLTableRowElement))
    return;
  for (let index = 0; index < copy.cells.length; index += 1) {
    const width = piece.element.cells[index].getBoundingClientRect().width;
    Object.assign(copy.cells[index].style, { width: `${width}px`, boxSizing: 'border-box' });
  }
}

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'] as const;
const MASK = ['image', 'position', 'size', 'repeat', 'composite', 'origin', 'clip', 'mode'];

/**
 * Carries what a native ancestor does to the paint inside it onto its shell, which stands at the
 * same border box: its clip to the padding box (overflow other than visible, or paint containment),
 * with its corners; its clip-path; its mask, Year's edge fades among them; and its borders, the
 * rules between a region and the next. Returns how far its borders move what it holds.
 */
export function carryClip(copy: HTMLElement, element: Element): Borders {
  const style = getComputedStyle(element);
  const contained = /\b(?:paint|strict|content)\b/.test(style.contain);
  const clips = (overflow: string) =>
    contained || (!!overflow && overflow !== 'visible') ? 'clip' : 'visible';
  copy.style.overflowX = clips(style.overflowX);
  copy.style.overflowY = clips(style.overflowY);
  for (const corner of CORNERS) {
    const radius = style[`border${corner}Radius`];
    if (radius && !/^0(?:px)?$/.test(radius)) copy.style[`border${corner}Radius`] = radius;
  }
  const width = (side: (typeof SIDES)[number]) =>
    style[`border${side}Style`] === 'none' || style[`border${side}Style`] === 'hidden'
      ? 0
      : computedPx(style[`border${side}Width`]);
  for (const side of SIDES) {
    if (!width(side)) continue;
    copy.style[`border${side}Width`] = style[`border${side}Width`];
    copy.style[`border${side}Style`] = style[`border${side}Style`];
    copy.style[`border${side}Color`] = style[`border${side}Color`];
  }
  if (style.clipPath && style.clipPath !== 'none') copy.style.clipPath = style.clipPath;
  const image =
    style.getPropertyValue('mask-image') || style.getPropertyValue('-webkit-mask-image');
  if (image && image !== 'none') {
    const prefixed = !style.getPropertyValue('mask-image');
    for (const name of MASK) {
      const value = style.getPropertyValue(`${prefixed ? '-webkit-' : ''}mask-${name}`);
      if (value) copy.style.setProperty(`${prefixed ? '-webkit-' : ''}mask-${name}`, value);
    }
  }
  return {
    top: width('Top'),
    right: width('Right'),
    bottom: width('Bottom'),
    left: width('Left'),
  };
}

/** The width of each of an ancestor's borders, as `carryClip` laid them on its shell. */
interface Borders {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

const sameBorders = (a: Borders, b: Borders | undefined): boolean =>
  !!b && a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;

const maskImage = (style: CSSStyleDeclaration): string => {
  const image =
    style.getPropertyValue('mask-image') || style.getPropertyValue('-webkit-mask-image');
  return image && image !== 'none' ? image : '';
};

/** The mask a shell carries now, inline, to lay on it again (`relay`). */
const maskOf = (copy: HTMLElement): Array<[string, string]> | undefined =>
  maskImage(copy.style)
    ? MASK.flatMap((name) => [`mask-${name}`, `-webkit-mask-${name}`])
        .map((name): [string, string] => [name, copy.style.getPropertyValue(name)])
        .filter(([, value]) => !!value)
    : undefined;

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * What `carryClip` reads off an ancestor, so a change to any of it changes the copy's clip, and
 * whether the ancestor is drawn at all.
 */
const CLIP_PRINT = [
  'display',
  'overflow-x',
  'overflow-y',
  'contain',
  ...CORNERS.map((corner) => `border-${kebab(corner)}-radius`),
  ...SIDES.flatMap((side) =>
    ['width', 'style', 'color'].map((part) => `border-${side.toLowerCase()}-${part}`),
  ),
  'clip-path',
  ...MASK.flatMap((name) => [`mask-${name}`, `-webkit-mask-${name}`]),
];

/** What a captured element paints with that its ancestors' classes can change under it. */
const PAINT_PRINT = [
  'color',
  'background-color',
  'opacity',
  'visibility',
  'font-size',
  'font-weight',
  'transform',
];

// The inline value and `hidden` too: an engine may compute a prefixed alias, -webkit-mask among
// them, as nothing, and one without a default stylesheet draws a hidden element all the same.
const printOf = (element: Element, names: ReadonlyArray<string>): string => {
  const style = getComputedStyle(element);
  const own = element as Partial<HTMLElement>;
  return `${own.hidden};${names
    .map((name) => `${style.getPropertyValue(name)},${own.style?.getPropertyValue(name) ?? ''}`)
    .join(';')}`;
};

/** What a shell starts from before `carryClip` lays its ancestor's clip on it. */
const BARE_SHELL = {
  display: 'block',
  minHeight: '0',
  maxHeight: 'none',
  minWidth: '0',
  maxWidth: 'none',
  background: 'none',
  padding: '0',
  border: '0',
  boxShadow: 'none',
  overflow: 'visible',
  transform: 'none',
  mask: 'none',
  clipPath: 'none',
  contain: 'none',
  opacity: '1',
} as const;

/** The clip a shell carries, cleared so `carryClip` can lay its ancestor's again. */
function bareClip(copy: HTMLElement): void {
  for (const name of MASK) {
    copy.style.removeProperty(`mask-${name}`);
    copy.style.removeProperty(`-webkit-mask-${name}`);
  }
  for (const corner of CORNERS) copy.style[`border${corner}Radius`] = '';
  Object.assign(copy.style, {
    border: BARE_SHELL.border,
    overflow: BARE_SHELL.overflow,
    mask: BARE_SHELL.mask,
    clipPath: BARE_SHELL.clipPath,
  });
}

/**
 * Holds sticky elements where they stand natively. In the copy one would stick to whichever copied
 * box scrolls, or to none, so each is made relative and offset by how far it stands from where it
 * would be at rest, which is zero for one that isn't stuck. Every position is read before any is
 * let go, and all are let go at once, so the card is laid out twice however many there are; one that
 * sticks inside another is offset by what it moved past the other.
 */
function pinSticky(pairs: ReadonlyArray<readonly [HTMLElement, HTMLElement]>): void {
  const sticky = pairs.filter(([element]) => getComputedStyle(element).position === 'sticky');
  if (!sticky.length) return;
  const stuck = sticky.map(([element]) => element.getBoundingClientRect());
  // Written back exactly, so a watcher reading the batch sees the attribute it began with.
  const styles = sticky.map(([element]) => element.getAttribute('style'));
  for (const [element] of sticky) element.style.setProperty('position', 'static', 'important');
  const rest = sticky.map(([element]) => element.getBoundingClientRect());
  sticky.forEach(([element], index) => {
    const style = styles[index];
    if (style === null) element.removeAttribute('style');
    else element.setAttribute('style', style);
  });
  const moved = sticky.map((_, index) => ({
    left: stuck[index].left - rest[index].left,
    top: stuck[index].top - rest[index].top,
  }));
  sticky.forEach(([element, held], index) => {
    // One sticking inside another moved with it, which its copy's offset already carries.
    let within = -1;
    sticky.forEach(([other], at) => {
      if (other === element || !other.contains(element)) return;
      if (within < 0 || sticky[within][0].contains(other)) within = at;
    });
    const by = within < 0 ? { left: 0, top: 0 } : moved[within];
    Object.assign(held.style, {
      position: 'relative',
      inset: 'auto',
      left: `${moved[index].left - by.left}px`,
      top: `${moved[index].top - by.top}px`,
    });
  });
}

/**
 * A piece's own children, each with its copy: where a month's name sticks. Further down, only what
 * `STICKY_WITHIN` names is asked, which the copy records as it goes, so the walk stays as long as the
 * piece is wide and a sticky element's place is read only for a few known ones.
 */
function stickyChildren(
  copy: HTMLElement,
  element: HTMLElement,
): Array<[HTMLElement, HTMLElement]> {
  const pairs: Array<[HTMLElement, HTMLElement]> = [];
  for (let index = 0; index < element.children.length; index += 1) {
    const child = element.children[index];
    const held = copy.children[index];
    if (child instanceof HTMLElement && held instanceof HTMLElement) pairs.push([child, held]);
  }
  return pairs;
}

/**
 * Draws the native focus ring on the copy of the focused element, which is never focused itself, so
 * the ring the native view settles with is in the copy from the start.
 */
function pinFocus(copy: HTMLElement, element: HTMLElement): void {
  const root = element.getRootNode() as Document | ShadowRoot;
  const focused = root.activeElement;
  if (!(focused instanceof HTMLElement) || !element.contains(focused)) return;
  if (!focused.matches(':focus-visible')) return;
  const path: number[] = [];
  for (let node: Element = focused; node !== element; node = node.parentElement!) {
    path.unshift(Array.prototype.indexOf.call(node.parentElement!.children, node));
  }
  let held: Element | undefined = copy;
  for (const index of path) held = held?.children[index];
  if (!(held instanceof HTMLElement)) return;
  const style = getComputedStyle(focused);
  for (const name of ['outline-style', 'outline-width', 'outline-color', 'outline-offset']) {
    held.style.setProperty(name, style.getPropertyValue(name));
  }
}

/** Captures separated ink with enough of its native ancestors for the same CSS to apply. */
export function capturePaint(
  card: HTMLElement,
  origin: PaintBox,
  pieces: Iterable<MonthPaintPiece>,
  budget: ApertureCopy,
):
  | {
      ink: HTMLElement;
      copies: ReadonlyMap<HTMLElement, HTMLElement>;
      /** Each captured element, with the box it was measured at. */
      sources: ReadonlyArray<{ readonly element: HTMLElement; readonly box: PaintBox }>;
      /** The classes and states of the card, every captured element and each element between. */
      form: string;
      /** Where the card and each element between it and a captured one were scrolled to. */
      scrolls: ReadonlyArray<{ readonly top: number; readonly left: number }>;
      scrollMoved: (element: HTMLElement) => boolean;
      /**
       * Whether what was captured paints differently from its capture, or an ancestor's clip changed in
       * a way its shell can't take: it stopped being drawn, or its borders moved what it holds. Any
       * other clip change, a mask or a clip-path, is laid on the shell again and keeps the shot.
       */
      repainted: () => boolean;
      /** What each captured element painted with when captured. */
      paint: string;
      /** What the copies say and how their elements are marked: their text and paint attributes. */
      content: string;
      /** Whether what was captured paints differently from its capture. */
      painted: () => boolean;
      /** The elements each shell carries the clip of, in an order the same form keeps. */
      shells: ReadonlyArray<Element>;
      /**
       * Lays the clip of each of these elements on the shell in the same place where it changed,
       * for a copy on screen that another capture of the same form now stands for. Whether each
       * could be followed: not one that stopped being drawn or whose borders moved what it holds.
       */
      relay: (from: ReadonlyArray<Element>) => boolean;
    }
  | undefined {
  const ink = document.createElement('div');
  ink.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  const mark = budget.mark;
  const copies = new Map<HTMLElement, HTMLElement>();
  const sources: Array<{ element: HTMLElement; box: PaintBox }> = [];
  const shells = new Map<
    HTMLElement,
    { copy: HTMLElement; box: PaintBox; origin: PaintBox; top: number; left: number }
  >();
  const inertCard = document.createElement('div');
  inertCard.className = `${card.className} gap-card`;
  inertCard.style.cssText = card.style.cssText;
  inertCard.style.background = 'none';
  placePaint(inertCard, card.getBoundingClientRect(), origin);
  ink.append(inertCard);
  const cardBox = card.getBoundingClientRect();
  shells.set(card, {
    copy: inertCard,
    box: cardBox,
    origin: cardBox,
    top: card.scrollTop,
    left: card.scrollLeft,
  });
  // Copies go in among their copied siblings in the native document order, whatever order the
  // pieces come in, so sibling selectors (the rule under the weekday names) and paint order hold.
  const sourceOf = new WeakMap<Element, Element>();
  const insert = (into: HTMLElement, copy: HTMLElement, source: Element) => {
    sourceOf.set(copy, source);
    const next = [...into.children].find((child) => {
      const other = sourceOf.get(child);
      return other && source.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
    });
    into.insertBefore(copy, next ?? null);
  };
  const borders = new Map<HTMLElement, Borders>();
  const sticky: Array<[HTMLElement, HTMLElement]> = [];
  const context = (element: HTMLElement): { copy: HTMLElement; origin: PaintBox } | undefined => {
    const known = shells.get(element);
    if (known) return known;
    const above = element.parentElement;
    if (!above || element === card) return undefined;
    const parent = context(above);
    const copy = parent && budget.shell(element);
    if (!parent || !copy) return undefined;
    const box = element.getBoundingClientRect();
    copy.dataset.bare = '';
    Object.assign(copy.style, BARE_SHELL);
    const border = carryClip(copy, element);
    borders.set(element, border);
    placePaint(copy, box, parent.origin);
    insert(parent.copy, copy, element);
    const inner = { ...box, left: box.left + border.left, top: box.top + border.top };
    const found = { copy, box, origin: inner, top: element.scrollTop, left: element.scrollLeft };
    shells.set(element, found);
    return found;
  };
  for (const piece of pieces) {
    const { element, box, clip } = piece;
    const row = element instanceof HTMLTableRowElement;
    const table = row ? element.closest('table') : null;
    const above = (table ?? element).parentElement;
    if (!above) return undefined;
    const parent = context(above);
    const copy = budget.copy(element);
    if (!parent || !copy) return undefined;
    const within = budget
      .stuck()
      .filter(([found]) => found !== element && found.parentElement !== element);
    sticky.push(...stickyChildren(copy, element), ...within);
    pinFocus(copy, element);
    let positioned = copy;
    if (table) {
      const wrapper = budget.shell(table);
      if (!(wrapper instanceof HTMLTableElement)) return undefined;
      wrapper.style.tableLayout = 'fixed';
      wrapper.style.borderSpacing = '0';
      wrapper.createTBody().append(copy);
      placeRow(copy, piece);
      positioned = wrapper;
    }
    placePaint(positioned, box, parent.origin);
    const edges = [
      clip.top - box.top,
      box.right - clip.right,
      box.bottom - clip.bottom,
      clip.left - box.left,
    ];
    if (edges.some((edge) => edge > 0)) {
      positioned.style.clipPath = `inset(${edges.map((edge) => `${edge}px`).join(' ')})`;
    }
    insert(parent.copy, positioned, table ?? element);
    copies.set(element, copy);
    sources.push({ element, box });
  }
  if (!budget.allowed) return undefined;
  pinSticky(sticky);
  // Each ancestor's clip, which a change re-lays on its shell (the edge fade moves its mask as a
  // view settles), and what each captured element paints with, which a change ends the shot for.
  const carried = [...shells]
    .filter(([element]) => element !== card)
    .map(([element, { copy }]) => ({
      element,
      copy,
      drawn: printOf(element, ['display']),
      clip: printOf(element, CLIP_PRINT),
    }));
  const captured = sources.map(({ element }) => element);
  const painted = captured.map((element) => printOf(element, PAINT_PRINT)).join('|');
  const relay = (from: ReadonlyArray<Element>) =>
    from.length === carried.length &&
    carried.every((shell, index) => {
      const element = from[index];
      const clip = printOf(element, CLIP_PRINT);
      if (clip === shell.clip) return true;
      if (printOf(element, ['display']) !== shell.drawn) return false;
      const before = borders.get(shell.element);
      // A view drawn again lays its edge fade a few frames after the rest, so a mask on screen is
      // kept while the native element has none, and laid again once it has one.
      const kept = maskOf(shell.copy);
      bareClip(shell.copy);
      const border = carryClip(shell.copy, element);
      if (kept && !maskImage(getComputedStyle(element))) {
        for (const [name, value] of kept) shell.copy.style.setProperty(name, value);
      }
      shell.clip = clip;
      return sameBorders(border, before);
    });
  const shellElements = carried.map(({ element }) => element);
  const paintNow = () => captured.map((element) => printOf(element, PAINT_PRINT)).join('|');
  const formOf = (element: HTMLElement) =>
    `${element.localName}.${element.className}${element.hidden ? '[hidden]' : ''}${element.inert ? '[inert]' : ''}`;
  return {
    ink,
    copies,
    sources,
    form: [...shells.keys(), ...sources.map(({ element }) => element)].map(formOf).join(' '),
    scrolls: [...shells.values()].map(({ top, left }) => ({ top, left })),
    scrollMoved: (element) => {
      const before = shells.get(element);
      return !!before && (element.scrollTop !== before.top || element.scrollLeft !== before.left);
    },
    repainted: () => paintNow() !== painted || !relay(shellElements),
    paint: painted,
    content: budget.content(mark),
    painted: () => paintNow() !== painted,
    shells: shellElements,
    relay,
  };
}
