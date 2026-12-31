import type { MonthPaintPiece, PaintBox } from './month-paint';

const MAX_ELEMENTS = 1200;
const MAX_TEXT = 64 * 1024;
const OMIT = '.label-name, .visually-hidden, .month-list-probe, [data-probe]';

/** A detached endpoint capture may walk no more than this much already drawn material. */
export class ApertureCopy {
  private _elements = 0;
  private _text = 0;

  constructor(private readonly _deadline: number) {}

  get allowed(): boolean {
    return (
      this._elements <= MAX_ELEMENTS && this._text <= MAX_TEXT && performance.now() < this._deadline
    );
  }

  /** Copies visible content, stopping before allocating the first branch outside the budget. */
  copy(element: HTMLElement): HTMLElement | undefined {
    const node = this._node(element);
    return node instanceof HTMLElement && this.allowed ? node : undefined;
  }

  /** Shallow positioning context costs the same as any other visited element. */
  shell(element: HTMLElement): HTMLElement | undefined {
    this._elements += 1;
    if (!this.allowed) return undefined;
    const shell = element.cloneNode(false) as HTMLElement;
    shell.removeAttribute('id');
    return shell;
  }

  private _node(original: Node): Node | null {
    if (original instanceof Text) {
      this._text += original.length;
      return this.allowed ? original.cloneNode() : null;
    }
    if (!(original instanceof Element)) return null;
    this._elements += 1;
    if (!this.allowed || original.matches(OMIT)) return null;
    if (original instanceof HTMLImageElement) return this._image(original);
    if (original.localName === 'ha-icon') return this._icon(original);
    // Cloning a custom element would run its constructor and can fetch its content again.
    if (original.localName.includes('-')) return null;
    const copy = original.cloneNode(false) as Element;
    copy.removeAttribute('id');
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
    }
  | undefined {
  const ink = document.createElement('div');
  ink.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  const copies = new Map<HTMLElement, HTMLElement>();
  const sources: Array<{ element: HTMLElement; box: PaintBox }> = [];
  const shells = new Map<
    HTMLElement,
    { copy: HTMLElement; box: PaintBox; top: number; left: number }
  >();
  const inertCard = document.createElement('div');
  inertCard.className = `${card.className} gap-card`;
  inertCard.style.cssText = card.style.cssText;
  inertCard.style.background = 'none';
  placePaint(inertCard, card.getBoundingClientRect(), origin);
  ink.append(inertCard);
  shells.set(card, {
    copy: inertCard,
    box: card.getBoundingClientRect(),
    top: card.scrollTop,
    left: card.scrollLeft,
  });
  const context = (element: HTMLElement): { copy: HTMLElement; box: PaintBox } | undefined => {
    const known = shells.get(element);
    if (known) return known;
    const above = element.parentElement;
    if (!above || element === card) return undefined;
    const parent = context(above);
    const copy = parent && budget.shell(element);
    if (!parent || !copy) return undefined;
    const box = element.getBoundingClientRect();
    copy.dataset.bare = '';
    Object.assign(copy.style, {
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
    });
    placePaint(copy, box, parent.box);
    parent.copy.append(copy);
    const found = { copy, box, top: element.scrollTop, left: element.scrollLeft };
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
    placePaint(positioned, box, parent.box);
    const edges = [
      clip.top - box.top,
      box.right - clip.right,
      box.bottom - clip.bottom,
      clip.left - box.left,
    ];
    if (edges.some((edge) => edge > 0)) {
      positioned.style.clipPath = `inset(${edges.map((edge) => `${edge}px`).join(' ')})`;
    }
    parent.copy.append(positioned);
    copies.set(element, copy);
    sources.push({ element, box });
  }
  const formOf = (element: HTMLElement) =>
    `${element.localName}.${element.className}${element.hidden ? '[hidden]' : ''}${element.inert ? '[inert]' : ''}`;
  return budget.allowed
    ? {
        ink,
        copies,
        sources,
        form: [...shells.keys(), ...sources.map(({ element }) => element)].map(formOf).join(' '),
        scrolls: [...shells.values()].map(({ top, left }) => ({ top, left })),
        scrollMoved: (element) => {
          const before = shells.get(element);
          return (
            !!before && (element.scrollTop !== before.top || element.scrollLeft !== before.left)
          );
        },
      }
    : undefined;
}
