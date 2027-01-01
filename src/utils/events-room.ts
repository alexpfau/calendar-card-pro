/**
 * How tall the events area could be: what a form that scrolls inside the card asks before it is
 * drawn (List's columns, the Day List beside its month).
 *
 * It is judged by the height available and never by the height drawn. A quiet week keeps its form,
 * and a form that makes the card lower or taller cannot take itself away.
 *
 * What is available is the card's height, less everything on it but the events area: its title, its
 * toolbar, its notices and its padding. The card's height is the one it is given (a Sections slot,
 * full size), the one its author wrote, or else the most a card takes by itself: a month's default
 * height, and never more than the screen leaves under Home Assistant's header.
 */

import { watchSizes } from './rests';
import { UI } from '../config/constants';

/** What the card says of the screen it can't have, where that is not `UI.SCREEN_CHROME`. */
export const SCREEN_CHROME_PROPERTY = '--calendar-card-screen-chrome';

/** What the screen leaves a card, inside a CSS calculation. */
const SCREEN = `100svh - var(${SCREEN_CHROME_PROPERTY}, ${UI.SCREEN_CHROME}px)`;

/**
 * The most a card without a height of its own takes, as a CSS length: a month's default height, or
 * what the screen leaves. `svh`, so a phone's sliding browser bars never change it.
 *
 * @param toolbar - Whether the card draws a toolbar
 * @returns The length
 */
export function screenCap(toolbar: boolean): string {
  return `min(${UI.MONTH_CARD_HEIGHT[toolbar ? 'toolbar' : 'plain']}, ${SCREEN})`;
}

/** The screen's height under Home Assistant's header, which a panel view gives its one card. */
export const PANEL_HEIGHT = 'calc(100svh - var(--header-height, 56px))';

/** What the screen leaves a card, for a view that is as high as it needs up to there. */
export const SCREEN_ROOM = `calc(${SCREEN})`;

/**
 * A card's height as its author wrote it, or the most it takes by itself, as one CSS length.
 *
 * @param size - The height and the cap as `ViewConfig.resolveCardSize` gives them
 * @param toolbar - Whether the card draws a toolbar
 * @returns The length to measure
 */
export function roomHeight(
  size: { readonly height: string; readonly max: string },
  toolbar: boolean,
): string {
  const height = size.height === 'auto' ? screenCap(toolbar) : size.height;
  return size.max === 'none' ? height : `min(${height}, ${size.max})`;
}

/**
 * A length as this browser draws it: the older unit where it knows no `svh` (Safari before 15.4),
 * which would drop the whole declaration.
 *
 * @param length - A CSS length
 * @returns The length to write in a style
 */
export function drawnLength(length: string): string {
  const knows = typeof CSS === 'undefined' || CSS.supports?.('height', '1svh') !== false;
  return knows ? length : length.replace(/svh\b/g, 'vh');
}

/** The two heights a form needs of the events area: to be drawn, and to stay once it is. */
export interface RoomLine {
  readonly enter: number;
  readonly stay: number;
}

/** The line of every form that scrolls inside the card. */
export const ROOM_LINE: RoomLine = { enter: UI.EVENTS_ROOM_ENTER, stay: UI.EVENTS_ROOM_STAY };

/** Full Month's, in a height a host sets. */
export const MONTH_ROOM_LINE: RoomLine = { enter: UI.MONTH_ROOM_ENTER, stay: UI.MONTH_ROOM_STAY };

/** Day Cards', in a height a host sets. */
export const DAY_CARDS_ROOM_LINE: RoomLine = {
  enter: UI.DAY_CARDS_ROOM_ENTER,
  stay: UI.DAY_CARDS_ROOM_STAY,
};

/** The same with three days or more across. */
export const DAY_CARDS_WIDE_ROOM_LINE: RoomLine = {
  enter: UI.DAY_CARDS_WIDE_ROOM_ENTER,
  stay: UI.DAY_CARDS_WIDE_ROOM_STAY,
};

/** The least a form that scrolls needs in a height the card was given: two rows of what it lists. */
export const SCROLL_ROOM_LINE: RoomLine = {
  enter: UI.SCROLL_ROOM_ENTER,
  stay: UI.SCROLL_ROOM_STAY,
};

/**
 * Whether a form has the height it needs. It takes a little more to enter than to stay, so a card
 * resting at the line keeps one form.
 *
 * @param roomPx - What the events area could take
 * @param held - Whether the form is drawn now
 * @param line - The form's line
 * @returns True where it has
 */
export function hasRoom(roomPx: number, held: boolean, line: RoomLine = ROOM_LINE): boolean {
  return roomPx >= (held ? line.stay : line.enter);
}

/**
 * A form that was drawn and given up, and what has to change before it is tried again.
 *
 * The room is no form's as long as the events area fills the card. CSS from outside can end that,
 * from card-mod or a theme (`display: block` on the card, a height on the area): then it is what the
 * form drawn takes, and two forms that each read themselves would take turns without end, each
 * asking for the other before the browser gets to paint. So what one form reads never answers for the
 * other. The form that took over notes the room it reads first, and the one given up comes back only
 * once that form reads more than it ever did since, which can't go on for ever, or once the width,
 * the configuration or that form's own font is another.
 */
export class GivenUp {
  private _given: ReadonlyArray<unknown> | null = null;
  private _read: { roomPx: number; look: string } | null = null;

  /**
   * Settles whether the form is drawn next.
   *
   * @param fits - Whether it has the room by its own line
   * @param drawn - Whether it is drawn now, and `roomPx` was read from it
   * @param roomPx - What the events area could take, as read now
   * @param given - What no form can change: the configuration and the width
   * @param look - The font of the form that is drawn
   * @returns True where it is
   */
  settle(
    fits: boolean,
    drawn: boolean,
    roomPx: number,
    given: ReadonlyArray<unknown>,
    look: string,
  ): boolean {
    const same = this._given?.every((each, index) => each === given[index]) ?? false;
    if (!same || (drawn && fits)) this._read = null;
    if (drawn) {
      this._given = fits ? null : given;
      return fits;
    }
    if (!same) this._given = null;
    if (!this._given) return fits;
    if (!this._read) {
      this._read = { roomPx, look };
      return false;
    }
    if (this._read.look === look && roomPx <= this._read.roomPx) return false;
    this._read = { roomPx: Math.max(roomPx, this._read.roomPx), look };
    return fits;
  }
}

/**
 * A CSS length in pixels, for a height no box is drawn with now.
 *
 * @param length - The length
 * @param area - The box to read it in, whose font size and custom properties it may name
 * @param aroundPx - What a percentage is one of: the height the box around the area has for it, or
 *   null where that box is as high as what it holds, where CSS lets a percentage size nothing
 * @returns The pixels, or null for a length that sizes nothing, such a percentage or a keyword
 */
export function lengthIn(length: string, area: Element, aroundPx: number | null): number | null {
  if (length === 'auto' || length === 'none') return null;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;visibility:hidden';
  box.style.maxHeight = drawnLength(length);
  area.append(box);
  let drawn = getComputedStyle(box).maxHeight;
  if (aroundPx !== null && drawn.includes('%')) {
    // A percentage stays one in `max-height`. As the height of a box in one that high, it is drawn.
    const around = document.createElement('div');
    around.style.cssText = `position:fixed;visibility:hidden;height:${aroundPx}px`;
    box.style.cssText = `height:${drawn}`;
    around.append(box);
    area.append(around);
    drawn = getComputedStyle(box).height;
    around.remove();
  }
  box.remove();
  return drawn.endsWith('px') ? parseFloat(drawn) : null;
}

/**
 * What a box leaves its content.
 *
 * @param box - The box
 * @param height - Its height, `offsetHeight` or `clientHeight`
 * @returns The height without its padding
 */
export function withoutPadding(box: HTMLElement, height: number): number {
  const { paddingTop, paddingBottom } = getComputedStyle(box);
  return height - (parseFloat(paddingTop) || 0) - (parseFloat(paddingBottom) || 0);
}

/**
 * What a card leaves empty under its events area, where a cap keeps the area from filling it, or
 * where something beside the card made it higher than its few days: the room under the last box laid
 * out in each box around the area, up to the card.
 *
 * @param area - The events area
 * @param card - `ha-card`
 * @param cappedOnly - Whether only an area with a cap counts
 * @returns The room in the card's own CSS pixels
 */
export function unusedUnder(area: HTMLElement, card: HTMLElement, cappedOnly = false): number {
  if (cappedOnly && !/px|%/.test(getComputedStyle(area).maxHeight)) return 0;
  let px = 0;
  for (let box: HTMLElement = area; box !== card;) {
    const around = box.parentElement;
    if (!around) return 0;
    const style = getComputedStyle(around);
    const foot =
      around.getBoundingClientRect().bottom -
      (parseFloat(style.paddingBottom) || 0) -
      (parseFloat(style.borderBottomWidth) || 0);
    const last = [...around.children].reduce((bottom, child) => {
      const own = getComputedStyle(child);
      const laid = own.display !== 'none' && !/^(absolute|fixed)$/.test(own.position);
      return laid
        ? Math.max(
            bottom,
            child.getBoundingClientRect().bottom + (parseFloat(own.marginBottom) || 0),
          )
        : bottom;
    }, box.getBoundingClientRect().bottom);
    px += Math.max(0, foot - last);
    box = around;
  }
  // The boxes are measured as drawn, a scaled dialog or dashboard included.
  const scale = card.getBoundingClientRect().height / card.offsetHeight || 1;
  return px / scale;
}

/**
 * One card's reading of the room its events area could take. The length is measured on an element
 * of its own, drawn nowhere, so it holds whatever the card draws now, and is heard when the screen
 * changes it.
 */
export class EventsRoom {
  private _probe: HTMLElement | null = null;
  private _watch: ResizeObserver | null = null;

  /**
   * @param _root - The card's root
   * @param _changed - Hears that the length measured last came out differently
   */
  constructor(
    private readonly _root: () => ShadowRoot | null,
    private readonly _changed: () => void,
  ) {}

  /**
   * Reads the room.
   *
   * @param card - `ha-card`
   * @param area - The events area
   * @param height - The card's height as a CSS length ({@link roomHeight}), or null where it fills
   *   one it is given
   * @returns The room in the card's own CSS pixels, or null where nothing is laid out
   */
  read(card: HTMLElement, area: HTMLElement, height: string | null): number | null {
    if (card.offsetHeight <= 0 || area.offsetWidth <= 0) return null;
    const cardPx = height === null ? card.offsetHeight : this._measure(height);
    return Math.floor(cardPx - (card.offsetHeight - withoutPadding(area, area.offsetHeight)));
  }

  /** Lets go of the element and its observer, as the card leaves the page or needs no room. */
  release(): void {
    this._watch?.disconnect();
    this._watch = null;
    this._probe?.remove();
    this._probe = null;
  }

  /** A CSS length in pixels, as the card would resolve it. */
  private _measure(length: string): number {
    const root = this._root();
    if (!root) return 0;
    let probe = this._probe;
    if (!probe) {
      probe = this._probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      root.append(probe);
      if (typeof ResizeObserver !== 'undefined') {
        this._watch = watchSizes(() => this._changed());
        this._watch.observe(probe);
      }
    }
    const hidden =
      'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;width:0;';
    // The older unit first, for a browser that knows no `svh` (Safari before 15.4).
    const style = `${hidden}height:${length.replace(/svh\b/g, 'vh')};height:${length}`;
    if (probe.dataset.length !== length) {
      probe.dataset.length = length;
      probe.style.cssText = style;
    }
    return probe.offsetHeight;
  }
}
