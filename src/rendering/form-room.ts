/**
 * The room a form that scrolls inside the card is judged by, read so that it does not depend on
 * which form is drawn (List's columns, Day Cards).
 *
 * What stands on the card is read from the card, and one part of it follows from the answer: the
 * mode button can be all that a row of the toolbar is there for, and the button can be there for the
 * form alone. So the room is always judged with that row, drawn or not. Where CSS from outside makes
 * the room follow the form after all, a form given up waits as `GivenUp` has it.
 */

import {
  EventsRoom,
  GivenUp,
  type RoomLine,
  hasRoom,
  unusedUnder,
  withoutPadding,
} from '../utils/events-room';
import { watchSizes } from '../utils/rests';

/** One form's reading of its room, and what it is drawn by. */
export class FormRoom {
  /**
   * @param root - The card's root
   * @param _moved - Hears that the height a card may take moved with the screen, or the events area
   *   with what stands above it: a font arriving late, a toolbar that wraps
   */
  constructor(
    root: () => ShadowRoot | null,
    private readonly _moved: () => void,
  ) {
    this._room = new EventsRoom(root, () => this._moved());
  }

  private readonly _room: EventsRoom;
  private readonly _givenUp = new GivenUp();
  /** What the row of the menu's button takes, as learned where the button came or went alone. */
  private _buttonPx = 0;
  private _read: { button: boolean; aroundPx: number; given: ReadonlyArray<unknown> } | null = null;
  /** What the last reading found empty under the area. */
  private _unusedPx = 0;
  /** What is watched: the events area, which what stands above it leaves lower or higher. */
  private _watched: ReadonlyArray<Element> = [];
  private _watch: ResizeObserver | null = null;

  /**
   * What the events area could take (`EventsRoom.read`), which is watched from here on.
   *
   * With `uncapped` it is what the card has for the area, though the form drawn caps it lower
   * (`max_height`). The card is watched as well then, since an area at its cap doesn't move with it.
   *
   * A card that doesn't fill a height it is given is as high as its days, unless a taller neighbor or
   * the box around it stretches it. What that leaves empty stands in nobody's way, so it is no part
   * of what is taken off the card's own height.
   *
   * @param card - `ha-card`
   * @param area - The events area
   * @param height - The card's height as a CSS length, or null where it fills one it is given
   * @param uncapped - Whether a cap on the area counts for nothing
   * @returns The room, or null where nothing is laid out
   */
  read(
    card: HTMLElement,
    area: HTMLElement,
    height: string | null,
    uncapped = false,
  ): number | null {
    const roomPx = this._room.read(card, area, height);
    if (roomPx === null) return null;
    this._observe(uncapped ? [area, card] : [area]);
    this._unusedPx = uncapped || height !== null ? unusedUnder(area, card, height === null) : 0;
    return Math.floor(roomPx + this._unusedPx);
  }

  /**
   * What the box around the events area has for it and what stands above it, in a card as high as it
   * was last read to be: what a percentage of the area's is one of.
   *
   * @param area - The events area
   * @param roomPx - Its room, as read
   * @returns The height without padding
   */
  aroundPx(area: HTMLElement, roomPx: number): number {
    const box = area.parentElement ?? area;
    const grownPx = roomPx - this._unusedPx - withoutPadding(area, area.offsetHeight);
    return withoutPadding(box, box.clientHeight) + grownPx;
  }

  /**
   * Whether the form is drawn next.
   *
   * @param card - `ha-card`
   * @param area - The events area
   * @param roomPx - Its room, as read
   * @param now - Whether the form had the room when last judged, whether it is drawn now, and whether
   *   it was let back in and is still to be, which can take an update of its own
   * @param given - What no form can change: the configuration and the width
   * @param choice - What this viewer chose, which tries a form given up again
   * @param line - The form's line
   * @returns True where it is
   */
  holds(
    card: HTMLElement,
    area: HTMLElement,
    roomPx: number,
    now: { readonly held: boolean; readonly drawn: boolean; readonly coming?: boolean },
    given: ReadonlyArray<unknown>,
    choice?: unknown,
    line?: RoomLine,
  ): boolean {
    const px = this._withButton(card, area, roomPx, given);
    const enough = hasRoom(px, now.held, line);
    if (now.coming) return enough;
    return this._givenUp.settle(enough, now.drawn, px, [...given, choice], '');
  }

  /** The room with the row of the menu's button on the card, whether or not it is drawn now. */
  private _withButton(
    card: HTMLElement,
    area: HTMLElement,
    roomPx: number,
    given: ReadonlyArray<unknown>,
  ): number {
    const button = card.querySelector('.mode-button') !== null;
    const aroundPx = card.offsetHeight - withoutPadding(area, area.offsetHeight) - this._unusedPx;
    const last = this._read;
    if (last && last.button !== button && last.given.every((each, at) => each === given[at])) {
      this._buttonPx = Math.max(0, (aroundPx - last.aroundPx) * (button ? 1 : -1));
    }
    this._read = { button, aroundPx, given };
    return button ? roomPx : roomPx - this._buttonPx;
  }

  /** The boxes alone and none of the area's rows, which only a form drawn has to know of. */
  private _observe(boxes: ReadonlyArray<Element>): void {
    const last = this._watched;
    const same = last.length === boxes.length && boxes.every((box, at) => box === last[at]);
    if (same || typeof ResizeObserver === 'undefined') return;
    this._watch ??= watchSizes(() => this._moved());
    for (const box of last) if (!boxes.includes(box)) this._watch.unobserve(box);
    this._watched = boxes;
    for (const box of boxes) if (!last.includes(box)) this._watch.observe(box);
  }

  /** Lets go of what it measures with, as the form or the card goes. */
  release(): void {
    this._room.release();
    this._watch?.disconnect();
    this._watch = null;
    this._watched = [];
    this._read = null;
  }
}
