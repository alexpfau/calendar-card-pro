/**
 * Every `<img>` the card and its editor draw: calendar and to-do list labels, lane heads, an
 * all-day pill's picture, a picture today indicator, an event's map tiles, and the editor's
 * calendar rows and layout pictures. One template, so a rule every picture needs is written once.
 *
 * **The rule: a picture is decoded when it is painted** (`decoding="sync"`). Left to choose,
 * WebKit may decode a still picture whose decoded bitmap is over 500 KB, as a 512 × 512 person
 * picture's is, asynchronously, and paint nothing in its place until the decode lands. One route
 * there is an `<img>` that has never painted, painted into a compositing layer's first paint
 * (`RenderBoxModelObject::decodingModeForImageDraw`), which is what a picture drawn anew under a
 * fade or a slide can meet. In Safari a lane's face painted blank that way for 40 to 85 ms on
 * every layout switch, while its ring and name painted at once (backlog item 698).
 * `decoding="sync"` makes WebKit and Firefox decode the picture as they paint it, whatever the
 * layer; the cost is a decode at full size on the paint that needs it, kept for later paints
 * until the browser frees it. Chromium
 * decodes while rastering and drew these pictures whole; the attribute changes nothing there.
 *
 * It cannot draw what has not arrived: a picture still loading is held in its square
 * (`.label-image` in the stylesheet, backlog item 616).
 *
 * **An avatar's picture, and a picture label, is held once, for the card, `todos.js` and the
 * editor** ({@link holdPicture}, backlog item 850). The browser already shares a picture between every `<img>` that draws its
 * address, at every size: in Chromium and WebKit a session drawing a person's picture in a dozen
 * places at once asked the server for it once, and Chromium's memory held one encoded and one
 * decoded copy. What a holder adds is a reference no view owns, so switching views, which draws new
 * elements, never finds the picture gone. The card holds; it hands the same function to `todos.js`
 * through the kit and to its editor (`getConfigElement`), so a page holds each address once, and
 * lets a person's old picture go once Home Assistant no longer gives it ({@link settlePictures}).
 *
 * `tests/picture-surfaces.test.ts` fails on a picture drawn any other way.
 */

import { type TemplateResult, html, nothing } from 'lit';
import type { DirectiveResult } from 'lit/directive.js';

/** What a picture is drawn with, beyond its address. */
export interface PictureOptions {
  /** Its classes. */
  readonly className?: string;
  /** Its text alternative; `''` marks it as decorative. */
  readonly alt: string;
  /**
   * Whether something beside it says its name: it is hidden from assistive technology, and its text
   * alternative is only what the browser draws where it fails to load.
   */
  readonly quiet?: boolean;
  /** Inline style: as written, or a `styleMap`. A call site always passes the same kind. */
  readonly style?: string | DirectiveResult;
  /** `false` keeps a drag from picking the picture up. */
  readonly draggable?: boolean;
  /** Called when the picture fails to load. */
  readonly onError?: (ev: Event) => void;
  /** Called when the picture loads. */
  readonly onLoad?: (ev: Event) => void;
}

/**
 * A picture, decoded before it paints (the module's rule).
 *
 * @param src - Its address
 * @param options - Its classes, text alternative and the rest
 * @returns The `<img>`
 */
export function renderPicture(src: string, options: PictureOptions): TemplateResult {
  return html`<img
    src=${src}
    class=${options.className ?? nothing}
    alt=${options.alt}
    aria-hidden=${options.quiet ? 'true' : nothing}
    style=${options.style ?? nothing}
    draggable=${options.draggable === false ? 'false' : nothing}
    decoding="sync"
    @error=${options.onError ?? nothing}
    @load=${options.onLoad ?? nothing}
  />`;
}

/** An avatar picture held, and whose picture it is (backlog item 850). */
interface Held {
  readonly image: HTMLImageElement;
  /** The Home Assistant people it was drawn as the picture of. */
  readonly people: Set<string>;
  /** Whether it was drawn as an address written as an avatar, which no person's change lets go. */
  written: boolean;
}

/** Avatar pictures held, by address, most recently drawn last. */
const held = new Map<string, Held>();

/** Addresses that failed to load, so a draw does not ask for them again. */
const failed = new Set<string>();

/**
 * Each person's picture as Home Assistant last gave it ({@link settlePictures}), undefined for none,
 * so a surface still drawing an older one does not hold it again.
 */
const settled = new Map<string, string | undefined>();

/** At most this many people's pictures are remembered: far more than any page's profiles. */
const MOST_SETTLED = 512;

/** At most this many of each: more than a dashboard's profiles, so only addresses long out of use leave. */
const MOST_HELD = 32;

/**
 * Holds one decoded copy of an avatar's or a label's picture (backlog item 850). Each view draws its
 * own `<img>` elements, so leaving the To-dos view for Grid or Month draws new ones; where nothing else held
 * the picture, Safari could let it go from memory meanwhile, and the new elements then painted
 * blank until it loaded and decoded again, for seconds with a dashboard's other pictures in memory.
 * A held image keeps the picture in the browser's memory cache, decoded, so every new element finds
 * it ready.
 *
 * One holder for the page: the card's, which `todos.js` reaches through the kit and the editor
 * through `getConfigElement`; an editor handed none holds with its own copy of this module. Drawing
 * a picture only keeps it and notes whose it is: what lets a person's picture go is Home
 * Assistant's word that it is no longer theirs ({@link settlePictures}), never a draw, so a surface
 * drawing older data cannot undo it. Otherwise only a picture that loads stays held, so the
 * addresses an editor's field passes through while someone types one never take a place; the
 * `MOST_HELD` most recently drawn are kept, drawing one again keeps it, and the one drawn longest
 * ago gives up its place. Not held in a page without `Image`.
 *
 * @param src - The picture's address
 * @param person - The Home Assistant person it is drawn as the picture of; unset for an address
 *   written as an avatar
 */
export function holdPicture(src: string, person?: string): void {
  // Drawn from older data than Home Assistant's last word on the person: the <img> still draws it.
  if (person !== undefined && settled.has(person) && settled.get(person) !== src) return;
  let kept = held.get(src);
  if (kept !== undefined) {
    held.delete(src);
    held.set(src, kept);
  } else {
    if (typeof Image === 'undefined' || failed.has(src)) return;
    // Not an <img> drawn: an image no element shows, which holds the picture in memory.
    const image = new Image();
    image.decoding = 'async';
    image.src = src;
    const made: Held = { image, people: new Set(), written: false };
    kept = made;
    held.set(src, made);
    if (held.size > MOST_HELD) held.delete(held.keys().next().value!);
    const release = () => {
      if (held.get(src) === made) held.delete(src);
      failed.add(src);
      if (failed.size > MOST_HELD) failed.delete(failed.values().next().value!);
    };
    if (typeof image.decode === 'function') image.decode().catch(release);
    else image.addEventListener('error', release, { once: true });
  }
  if (person === undefined) kept.written = true;
  else kept.people.add(person);
}

/**
 * Lets go of the pictures Home Assistant no longer gives the people named, as events are dropped
 * when their calendar changes (backlog item 850): a picture held as one of theirs that is not their
 * picture now, at a new address or none, stops counting as theirs, one that is counts as theirs,
 * and a picture goes once it is nobody's and was never drawn as a written address. Every person is
 * read before anything goes, so two people trading pictures in one change keep both. Each card asks
 * for the people its own profiles name whose state Home Assistant holds, so it reads no other
 * entity, and none it cannot answer for.
 *
 * @param people - The Home Assistant people to settle
 * @param pictureOf - A person's picture's address now, or undefined for none
 */
export function settlePictures(
  people: Iterable<string>,
  pictureOf: (person: string) => string | undefined,
): void {
  const now = new Map<string, string | undefined>();
  for (const person of people) {
    const src = pictureOf(person);
    now.set(person, src);
    settled.delete(person);
    settled.set(person, src);
    if (settled.size > MOST_SETTLED) settled.delete(settled.keys().next().value!);
  }
  for (const [src, kept] of held) {
    for (const [person, current] of now) {
      if (current === src) kept.people.add(person);
      else kept.people.delete(person);
    }
    if (kept.people.size === 0 && !kept.written) held.delete(src);
  }
}

/**
 * The addresses held now, drawn longest ago first: for the tests.
 *
 * @returns The addresses
 */
export function heldPictures(): string[] {
  return [...held.keys()];
}

/** The longest a panel's first paint waits for its pictures to be decoded. */
export const PICTURE_DECODE_WAIT_MS = 120;

/**
 * Decodes the pictures a panel is about to show, so its first paint draws them whole (backlog item
 * 850). Every picture the card draws is decoded as it is painted (the module's rule), yet in Safari
 * a Day Panel opened after a few layout switches drew its faces after the rest of it, although
 * every one of them had loaded by its first frame. Asking for each picture's
 * decode before the panel shows, and showing it once they are done or `wait` has passed, means a
 * decode never lands after the panel has painted, and costs nothing where the browser already
 * holds them decoded. Only pictures already loaded are waited for: one still on its way would hold
 * the panel for the network, which is what its square is for (`.label-image`, `.ccp-avatar`).
 * Open shadow roots inside are searched too, a full-size card's among them.
 *
 * @param root - What the panel draws into
 * @param wait - The longest to wait, in milliseconds
 * @returns A promise settled once they are decoded or the wait is over; undefined where there is
 *   nothing to wait for, so the panel shows at once
 */
export function picturesDecoded(root: ParentNode, wait: number): Promise<void> | undefined {
  const decoding: Promise<unknown>[] = [];
  const search = (node: ParentNode) => {
    for (const element of node.querySelectorAll('*')) {
      if (
        element instanceof HTMLImageElement &&
        element.complete &&
        element.naturalWidth > 0 &&
        typeof element.decode === 'function'
      ) {
        decoding.push(element.decode().catch(() => undefined));
      }
      if (element.shadowRoot) search(element.shadowRoot);
    }
  };
  search(root);
  if (decoding.length === 0) return undefined;
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, wait);
    void Promise.all(decoding).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
