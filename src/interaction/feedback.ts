/**
 * Visual feedback helpers for Calendar Card Pro interactions.
 */

import * as Constants from '../config/constants';
import * as Types from '../config/types';
import { readViewport } from '../rendering/pinch-zoom';
import { cardAccentColor } from '../rendering/styles';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import * as Logger from '../utils/logger';

//-----------------------------------------------------------------------------
// VISUAL INDICATORS
//-----------------------------------------------------------------------------

/**
 * Create a visual hold indicator at pointer position.
 *
 * Fixed positioning and client coordinates use the same viewport coordinate space. With
 * `press_animation: false` the circle still says the hold has taken, but at its full size at once,
 * and it goes at once (`removeHoldIndicator`), as nothing else answering a press moves then.
 *
 * @param event - Pointer event that triggered the hold
 * @param config - Card configuration to use for styling
 * @param card - The card's `ha-card`, whose theme its accent is resolved in and whose dialog, if
 *   it is drawn in one, the circle is drawn in
 * @returns The created hold indicator element
 */
export function createHoldIndicator(
  event: PointerEvent,
  config: Types.Config,
  card?: Element | null,
): HTMLElement {
  const holdIndicator = document.createElement('div');

  holdIndicator.style.position = 'fixed';
  holdIndicator.style.pointerEvents = 'none';
  holdIndicator.style.borderRadius = '50%';
  holdIndicator.style.backgroundColor = accentOf(card, config);
  holdIndicator.style.opacity = `${Constants.UI.HOLD_INDICATOR_OPACITY}`;
  const still = config.press_animation === false;
  if (still) holdIndicator.dataset.still = '';
  holdIndicator.style.transform = `translate(-50%, -50%) scale(${still ? 1 : 0})`;
  if (!still) {
    holdIndicator.style.transition = `transform ${Constants.TIMING.HOLD_INDICATOR_TRANSITION}ms ease-out`;
  }

  holdIndicator.style.left = event.clientX + 'px';
  holdIndicator.style.top = event.clientY + 'px';

  const isTouchEvent = event.pointerType === 'touch';
  const size = isTouchEvent
    ? Constants.UI.HOLD_INDICATOR.TOUCH_SIZE
    : Constants.UI.HOLD_INDICATOR.POINTER_SIZE;

  holdIndicator.style.width = `${size}px`;
  holdIndicator.style.height = `${size}px`;

  (dialogAround(card) ?? document.body).appendChild(holdIndicator);
  showOnTop(holdIndicator);
  keepAtPress(holdIndicator, event);

  if (!still) {
    setTimeout(() => {
      holdIndicator.style.transform = 'translate(-50%, -50%) scale(1)';
    }, 10);
  }

  Logger.debug('Created hold indicator');
  return holdIndicator;
}

/**
 * The card's accent as a color, resolved where the card is drawn: `home-assistant` names none and
 * drew no circle at all, and a theme a dashboard view sets reaches the card but not the page the
 * circle is drawn on. The card writes its accent as `--ha-ripple-hover-color` on `ha-card`, read
 * there resolved; without the card, the accent as the card resolves it (`cardAccentColor`).
 *
 * @param card - The card's `ha-card`
 * @param config - Card configuration
 * @returns The color
 */
function accentOf(card: Element | null | undefined, config: Types.Config): string {
  const resolved = card
    ? getComputedStyle(card).getPropertyValue('--ha-ripple-hover-color').trim()
    : '';
  return resolved || cardAccentColor(config);
}

/**
 * The open dialog the card is drawn in, if any, across shadow roots: the card opened full size, or
 * one of Home Assistant's dialogs. Drawn on the page, the circle sat under it where the browser has
 * no popovers to lift it, as Safari before 17.
 *
 * @param card - The card's `ha-card`
 * @returns The dialog
 */
function dialogAround(card: Element | null | undefined): HTMLDialogElement | undefined {
  let at: Node | null = card ?? null;
  while (at) {
    if (at instanceof HTMLDialogElement && at.open) return at;
    at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null);
  }
  return undefined;
}

/**
 * Moves the circle by what its containing block shifts it, so its middle is on the press wherever
 * it is drawn: a dialog that is transformed contains it as the screen does not. Measured once,
 * where the browser has laid it out.
 *
 * @param indicator - The circle, drawn
 * @param event - The press
 */
function keepAtPress(indicator: HTMLElement, event: PointerEvent): void {
  const box = indicator.getBoundingClientRect();
  if (!box.width && !box.height && !box.x && !box.y) return;
  const dx = event.clientX - (box.x + box.width / 2);
  const dy = event.clientY - (box.y + box.height / 2);
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
  indicator.style.left = `${event.clientX + dx}px`;
  indicator.style.top = `${event.clientY + dy}px`;
}

/**
 * Lifts the hold circle above everything on the page, a modal dialog included: the card opened
 * full size is one, and drawn on the page, under it, the circle of a hold there never showed. A
 * popover shown now goes on top of the page's top layer. Its own box and inset, which a browser
 * gives a popover, are taken back, so it sits where the press is as it would on the page. Where
 * the browser has no popovers, as Safari before 17, or the popover does not open, it stays where
 * it was drawn: in the card's dialog, if any (`dialogAround`), or on the page.
 *
 * @param indicator - The hold circle, on the page
 */
function showOnTop(indicator: HTMLElement): void {
  if (typeof indicator.showPopover !== 'function') return;
  indicator.popover = 'manual';
  Object.assign(indicator.style, {
    right: 'auto',
    bottom: 'auto',
    margin: '0',
    padding: '0',
    border: '0',
    overflow: 'visible',
  });
  let open = false;
  try {
    indicator.showPopover();
    open = indicator.matches(':popover-open');
  } catch {
    // Not lifted; drawn where it is.
  }
  // A popover that did not open is not drawn at all, so it is drawn where it is instead.
  if (!open) indicator.removeAttribute('popover');
}

/**
 * Remove a hold indicator with animation, or at once where it was drawn still
 *
 * @param indicator - Hold indicator element to remove
 */
export function removeHoldIndicator(indicator: HTMLElement): void {
  if (indicator.dataset.still !== undefined) {
    indicator.remove();
    Logger.debug('Removed hold indicator');
    return;
  }
  indicator.style.opacity = '0';
  indicator.style.transition = `opacity ${Constants.TIMING.HOLD_INDICATOR_FADEOUT}ms ease-out`;

  setTimeout(() => {
    if (indicator.parentNode) {
      indicator.parentNode.removeChild(indicator);
      Logger.debug('Removed hold indicator');
    }
  }, Constants.TIMING.HOLD_INDICATOR_FADEOUT);
}

/**
 * Where a press was, in viewport coordinates, and how it was made: the event popover opens
 * beside it, and beside the pressed element's box where the press was on one.
 */
export interface PressOrigin {
  readonly x: number;
  readonly y: number;
  readonly pointerType?: string;
  /**
   * What can be seen of the event or button pressed (`originOf`, `eventBox`). A press with no
   * event under it, on a day or an empty slot, has none: the popover opens at its point.
   */
  readonly rect?: { left: number; top: number; right: number; bottom: number };
  /**
   * Where the words lie in a pressed row, as far as they can be seen (`detailsBox`), for details to
   * open beside, on either side, where no side of `rect` has room for them.
   */
  readonly words?: { left: number; top: number; right: number; bottom: number };
  /** Open below the box rather than beside it, as for a toolbar button. */
  readonly below?: boolean;
}

/**
 * The widest gap, in pixels, inside an event's text that still reads as one block. Anything
 * past a wider one is a part pinned to the row's far edge, such as a weather badge or a
 * countdown.
 */
const TEXT_GAP_PX = 48;

/** A box in viewport coordinates. */
interface Box {
  left: number;
  right: number;
}

/**
 * Where a block of text ends: the right edge of the boxes that start at its leftmost one and
 * follow each other with no gap wider than `TEXT_GAP_PX`.
 *
 * @param boxes - The text's line boxes, in any order
 * @returns The block's right edge, or undefined for no text
 */
export function textBlockRight(boxes: readonly Box[]): number | undefined {
  return textBlock(boxes, false)?.right;
}

/**
 * Where a block of text lies across a line: from the box at its start, the leftmost, or the
 * rightmost right to left, through the boxes that follow it with no gap wider than
 * `TEXT_GAP_PX`, so a part pinned to the row's far edge is left out.
 *
 * @param boxes - The text's line boxes, in any order
 * @param rtl - Whether the text runs right to left
 * @returns The block's two edges, or undefined for no text
 */
export function textBlock(
  boxes: readonly Box[],
  rtl: boolean,
): { left: number; right: number } | undefined {
  const drawn = boxes.filter((box) => box.right > box.left);
  if (!drawn.length) return undefined;
  if (rtl) {
    const sorted = drawn.sort((a, b) => b.right - a.right);
    let left = sorted[0].left;
    for (const box of sorted.slice(1)) {
      if (box.right < left - TEXT_GAP_PX) break;
      left = Math.min(left, box.left);
    }
    return { left, right: sorted[0].right };
  }
  const sorted = drawn.sort((a, b) => a.left - b.left);
  let right = sorted[0].right;
  for (const box of sorted.slice(1)) {
    if (box.left > right + TEXT_GAP_PX) break;
    right = Math.max(right, box.right);
  }
  return { left: sorted[0].left, right };
}

/**
 * Whether a computed background color can be seen: any alpha above 0. A form this cannot read
 * counts as seen, which keeps the event's box.
 *
 * @param color - A computed `background-color`
 * @returns Whether it paints anything
 */
export function paints(color: string): boolean {
  const value = color.trim().toLowerCase();
  if (!value || value === 'transparent') return false;
  const alpha =
    /\/\s*([\d.]+%?)\s*\)$/.exec(value) ??
    /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+%?)\s*\)$/.exec(value);
  if (!alpha) return true;
  const number = Number.parseFloat(alpha[1]);
  return Number.isNaN(number) || number > 0;
}

/**
 * What can be seen of an event, for the popover to open beside it, as macOS opens one beside an
 * event. A tinted event, a grid block or any event under `event_background_opacity`, is a box,
 * and ends where its box does. An untinted one draws no box of its own, so it ends where its
 * text does; an untinted list row's box stretches across the card, far from its words.
 *
 * @param element - The event pressed, or an element inside it
 * @returns Its box, its right edge brought in to the end of its text where it draws no box
 */
export function eventBox(element: Element): NonNullable<PressOrigin['rect']> {
  const rect = element.getBoundingClientRect();
  const box = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  const event = element.closest('.event');
  if (!event || paints(getComputedStyle(event).backgroundColor)) return box;
  // Measured from the left only: a right-to-left row keeps its box rather than be anchored at
  // the start of its words, or at a part pinned to its far edge.
  if (getComputedStyle(event).direction === 'rtl') return box;
  return toWordsEnd(element, box);
}

/**
 * What can be seen of a button that draws no box of its own and is wider than its words, for a
 * panel to open beside its words, as it opens beside an untinted event's: the narrow month list's
 * "+N more", which spans the list.
 *
 * @param element - The button
 * @returns Its box, its right edge brought in to the end of its text, except right to left
 */
export function wordsBox(element: Element): NonNullable<PressOrigin['rect']> {
  const rect = element.getBoundingClientRect();
  const box = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  if (getComputedStyle(element).direction === 'rtl') return box;
  return toWordsEnd(element, box);
}

/** A box in viewport coordinates, with all four edges. */
type Rect = NonNullable<PressOrigin['rect']>;

/**
 * The row a press on an element belongs to, which details open beside (backlog item 624): a
 * to-do's row (`.todo-row`), its check ring and its wash included, which on a calendar day reach
 * past the cell it sits in; an event's with its accent bar; else the element itself, a row of its
 * own, such as a Grid pill, a month's to-do line or a search result.
 *
 * @param element - The element pressed, or an element inside its row
 * @returns The row
 */
export function rowOf(element: Element): Element {
  return element.closest('.todo-row') ?? element.closest('.event') ?? element;
}

/**
 * An element's rendered parent, through its slot or past the shadow root it is drawn in.
 *
 * @param node - The node
 * @returns Its slot, parent element or shadow host, or null at the top
 */
function parentAcross(node: Node): Element | null {
  if (node instanceof Element && node.assignedSlot) return node.assignedSlot;
  const parent = node.parentNode;
  if (parent instanceof ShadowRoot) return parent.host;
  return parent instanceof Element ? parent : null;
}

/** Properties whose non-none value makes fixed descendants local rather than viewport-fixed. */
const FIXED_BLOCK_PROPERTIES = [
  'transform',
  'translate',
  'rotate',
  'scale',
  'perspective',
  'filter',
  'backdrop-filter',
];

/** Top-layer elements escape even transformed ancestors. */
const inTopLayer = (node: Element) =>
  [':modal', ':popover-open', ':fullscreen'].some(
    (selector) => CSS.supports(`selector(${selector})`) && node.matches(selector),
  );

/** The containing block of a fixed element, or null where it belongs to the viewport. */
function fixedParent(node: Element, until?: Element): Element | null {
  if (inTopLayer(node)) return null;
  for (let at = parentAcross(node); at; at = parentAcross(at)) {
    const style = getComputedStyle(at);
    if (
      FIXED_BLOCK_PROPERTIES.some((property) => {
        const value = style.getPropertyValue(property);
        return value && value !== 'none';
      }) ||
      /(?:^|\s)(?:layout|paint|strict|content)(?:\s|$)/.test(style.contain) ||
      style.contentVisibility === 'auto' ||
      style.contentVisibility === 'hidden' ||
      style.willChange
        .split(',')
        .some((property) => FIXED_BLOCK_PROPERTIES.includes(property.trim()))
    )
      return at;
    if (at === until || inTopLayer(at)) break;
  }
  return null;
}

/**
 * The offset border box, including classic scrollbar gutters. Computed lengths recover its
 * rounded fractions only where they agree with that box; a content-box size can omit a gutter.
 */
function borderLength(
  style: CSSStyleDeclaration,
  axis: 'width' | 'height',
  offset: number,
): number {
  let length = parseFloat(style[axis]);
  if (style.boxSizing !== 'border-box') {
    length = (axis === 'width' ? ['left', 'right'] : ['top', 'bottom']).reduce(
      (total, side) =>
        total +
        (parseFloat(style.getPropertyValue(`padding-${side}`)) || 0) +
        (parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0),
      length,
    );
  }
  return Math.abs(length - offset) <= 0.5 ? length : offset;
}

/** Computed styles round fractional pixels when serialized; that is not a transform. */
const viewportScale = (drawn: number, length: number) =>
  length && Math.abs(drawn - length) > 0.001 ? drawn / length : 1;

/**
 * The part of a box left in sight by the elements around it that clip what overflows them, a
 * scrolling list above all, from `from` outward: up to `until` where it is given, else to the
 * viewport, or the part of a pinch-zoomed page in sight. A fixed element escapes the clips before its containing block, or all outer clips
 * where it belongs to the viewport, such as a panel's dialog. An element with no box of its own,
 * inline or not laid out, clips nothing. The card's events area clips below the rows pinned at
 * its top (`PINNED_HEAD_HEIGHT_PROPERTY`), which cover what scrolls under them, unless the box is
 * in those rows, which stick. Client lengths, borders and pinned heights are scaled into the
 * viewport coordinates of the box.
 *
 * @param box - The box
 * @param from - The innermost element that may clip it
 * @param until - The outermost, where only the elements inside a row are asked
 * @returns What is left of it, which may be nothing: a right edge at or before its left
 */
function inSight(box: Rect, from: Element | null, until?: Element): Rect {
  let { left, top, right, bottom } = box;
  let sticks = false;
  for (let at = from; at;) {
    const style = getComputedStyle(at);
    const clipsX = style.overflowX !== 'visible';
    const clipsY = style.overflowY !== 'visible';
    if ((clipsX || clipsY) && (at.clientWidth > 0 || at.clientHeight > 0)) {
      const outer = at.getBoundingClientRect();
      const width = borderLength(style, 'width', (at as HTMLElement).offsetWidth);
      const height = borderLength(style, 'height', (at as HTMLElement).offsetHeight);
      const scaleX = viewportScale(outer.width, width);
      const scaleY = viewportScale(outer.height, height);
      const x = outer.left + at.clientLeft * scaleX;
      const pinned = sticks
        ? 0
        : parseFloat((at as HTMLElement).style?.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY)) || 0;
      const y = outer.top + at.clientTop * scaleY;
      if (clipsX) [left, right] = [Math.max(left, x), Math.min(right, x + at.clientWidth * scaleX)];
      if (clipsY)
        [top, bottom] = [
          Math.max(top, y + pinned * scaleY),
          Math.min(bottom, y + at.clientHeight * scaleY),
        ];
    }
    if (at === until) return { left, top, right, bottom };
    if (style.position === 'sticky') sticks = true;
    // Overflow between a fixed element and its containing block cannot clip that element.
    at = style.position === 'fixed' ? fixedParent(at, until) : parentAcross(at);
  }
  if (until) return { left, top, right, bottom };
  // While the page is pinch-zoomed, the part of it in sight, where WebKit's window size is the
  // magnified part's and would cut a box elsewhere (`readViewport`). The box is in client
  // coordinates, so the part in sight is moved to them from the layout viewport's.
  const { width, height, sight, origin } = readViewport();
  if (sight) {
    const x = origin?.x ?? 0;
    const y = origin?.y ?? 0;
    return {
      left: Math.max(left, sight.left + x),
      top: Math.max(top, sight.top + y),
      right: Math.min(right, sight.right + x),
      bottom: Math.min(bottom, sight.bottom + y),
    };
  }
  return {
    left: Math.max(left, 0),
    top: Math.max(top, 0),
    right: Math.min(right, width),
    bottom: Math.min(bottom, height),
  };
}

/**
 * Whether a box holds anything to see: at least 2 pixels each way, so a visually hidden label
 * clipped to a pixel is not taken for words.
 *
 * @param box - The box
 * @returns Whether it does
 */
const holds = (box: Rect) => box.right - box.left >= 2 && box.bottom - box.top >= 2;

/**
 * Where the words lie in a row, as far as they can be seen: across the row's visible text from
 * its start, a part pinned to the far edge left out (`textBlock`), whatever was pressed in it,
 * its words or its (i). Text clipped inside the row, or around it, counts only as far as it is
 * seen; text hidden counts not at all.
 *
 * @param row - The row
 * @param seen - What can be seen of it (`inSight`)
 * @param rtl - Whether it runs right to left
 * @returns Its words' box, top to bottom the row's, or undefined where it has none to measure
 */
function wordsIn(row: Element, seen: Rect, rtl: boolean): Rect | undefined {
  const range = document.createRange();
  if (typeof range.getClientRects !== 'function') return undefined;
  const lines: Rect[] = [];
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.nodeValue?.trim() || !parent) continue;
    if (getComputedStyle(parent).visibility === 'hidden') continue;
    range.selectNodeContents(node);
    for (const line of Array.from(range.getClientRects())) {
      const inRow = inSight(line, parent, row);
      const shown = {
        left: Math.max(inRow.left, seen.left),
        top: Math.max(inRow.top, seen.top),
        right: Math.min(inRow.right, seen.right),
        bottom: Math.min(inRow.bottom, seen.bottom),
      };
      if (holds(shown)) lines.push(shown);
    }
  }
  const block = textBlock(lines, rtl);
  return block && { left: block.left, top: seen.top, right: block.right, bottom: seen.bottom };
}

/**
 * Where an event's or a to-do's details open (backlog item 624), the same for both wherever they
 * meet: beside the pressed row as a whole, its check ring or accent bar included, which they grow
 * out of. Only List keeps the box its events always opened beside (`eventBox`), as its rows run the
 * card's width: the end of their words where they draw no box, which would put details beside the
 * card's far edge, past it or nowhere, and their box where they are tinted. A to-do among them
 * follows its events, which a to-do's own row cannot say, since it is never tinted.
 *
 * Either box is what can be seen of it, in its scrolling list, below the rows pinned over it and on
 * the screen, so details grow out of the middle of what is in sight rather than out of a part
 * scrolled away (`inSight`); where none of it is, they have nothing to open beside. Where
 * no side of the row has room, details open beside its words instead, on either side (`words`);
 * not in List, which keeps its rule.
 *
 * @param element - The element pressed, or an element inside its row
 * @param tinted - Whether the layout's events are tinted, which List's to-dos follow; asked only
 *   of one of them, so a press anywhere else reads nothing more
 * @returns The box, and its words' box where that differs; nothing where none of the row is in
 *   sight
 */
export function detailsBox(
  element: Element,
  tinted: () => boolean = () => false,
): (Pick<PressOrigin, 'words'> & { rect: Rect }) | undefined {
  const row = rowOf(element);
  const rtl = getComputedStyle(row).direction === 'rtl';
  const box = (of: Element) => {
    const rect = of.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  };
  // What is in sight of a box. Nothing, where a key pressed a row scrolled out of sight: details
  // then open with nothing to point at. A box not laid out, with no size, is kept as it is.
  const seen = (rect: Rect) => {
    const left = inSight(rect, parentAcross(row));
    return holds(left) ? left : holds(rect) ? undefined : rect;
  };
  if (row.closest('.day-table')) {
    if (!row.classList.contains('todo-row')) {
      const rect = seen(eventBox(element));
      return rect && { rect };
    }
    const rect = seen(rtl || tinted() ? box(element) : toWordsEnd(element, box(element)));
    return rect && { rect };
  }
  const rect = seen(box(row));
  if (!rect) return undefined;
  const words = wordsIn(row, rect, rtl);
  return words && (words.left > rect.left || words.right < rect.right) ? { rect, words } : { rect };
}

/**
 * A box with its right edge brought in to the end of the text inside an element.
 *
 * @param element - Where the text is
 * @param box - The element's box
 * @returns The box, ending where the text does, or as it was where there is none to measure
 */
function toWordsEnd(
  element: Element,
  box: NonNullable<PressOrigin['rect']>,
): NonNullable<PressOrigin['rect']> {
  const lines: Box[] = [];
  const range = document.createRange();
  if (typeof range.getClientRects !== 'function') return box;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue?.trim()) continue;
    range.selectNodeContents(node);
    for (const line of Array.from(range.getClientRects())) lines.push(line);
  }
  const right = textBlockRight(lines);
  return right === undefined ? box : { ...box, right: Math.min(box.right, right) };
}
