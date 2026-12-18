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
 * **An avatar's picture is held once, for the card, `todos.js` and the editor** ({@link holdPicture},
 * backlog item 850). The browser already shares a picture between every `<img>` that draws its
 * address, at every size: in Chromium and WebKit a session drawing a person's picture in a dozen
 * places at once asked the server for it once, and Chromium's memory held one encoded and one
 * decoded copy. What a holder adds is a reference no view owns, so switching views, which draws new
 * elements, never finds the picture gone. The card holds; it hands the same function to `todos.js`
 * through the kit and to its editor (`getConfigElement`), so a page holds each address once, and
 * lets a person's old picture go the next time the person is drawn.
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
    style=${options.style ?? nothing}
    draggable=${options.draggable === false ? 'false' : nothing}
    decoding="sync"
    @error=${options.onError ?? nothing}
    @load=${options.onLoad ?? nothing}
  />`;
}

/** Avatar pictures held, by address, most recently drawn last (backlog item 850). */
const held = new Map<string, HTMLImageElement>();

/** Addresses that failed to load, so a draw does not ask for them again. */
const failed = new Set<string>();

/**
 * Who draws each held address, most recently drawn last: a person, by the address their picture was
 * last drawn from, and an address written as an avatar, by itself.
 */
const drawnBy = new Map<string, string>();

/** At most this many of each: more than a dashboard's profiles, so only addresses long out of use leave. */
const MOST_HELD = 32;

/**
 * Holds one decoded copy of an avatar's picture (backlog item 850). Each view draws its own `<img>`
 * elements, so leaving the To-dos view for Grid or Month draws new ones; where nothing else held
 * the picture, Safari could let it go from memory meanwhile, and the new elements then painted
 * blank until it loaded and decoded again, for seconds with a dashboard's other pictures in memory.
 * A held image keeps the picture in the browser's memory cache, decoded, so every new element finds
 * it ready.
 *
 * One holder for the page: the card's, which `todos.js` reaches through the kit and the editor
 * through `getConfigElement`; an editor handed none holds with its own copy of this module. A
 * person's picture is held by the person as well as by its address, as events are cached by their
 * calendar: when Home Assistant gives the person a new picture, at a new address, or takes it away,
 * the old one is let go as the person is next drawn, unless something else still draws it.
 * Otherwise only a picture that loads stays held, so the addresses an editor's field passes through
 * while someone types one never take a place; the `MOST_HELD` most recently drawn are kept, drawing
 * one again keeps it, and the one drawn longest ago gives up its place. Not held in a page without
 * `Image`.
 *
 * @param src - The picture's address; undefined where a person is drawn without one
 * @param person - The Home Assistant person it is the picture of, where it is one
 */
export function holdPicture(src: string | undefined, person?: string): void {
  const by = person ?? src;
  if (by !== undefined) draws(by, src);
  if (src === undefined) return;
  const kept = held.get(src);
  if (kept !== undefined) {
    held.delete(src);
    held.set(src, kept);
    return;
  }
  if (typeof Image === 'undefined' || failed.has(src)) return;
  // Not an <img> drawn: an image no element shows, which holds the picture in memory.
  const image = new Image();
  image.decoding = 'async';
  image.src = src;
  held.set(src, image);
  if (held.size > MOST_HELD) held.delete(held.keys().next().value!);
  const release = () => {
    if (held.get(src) === image) held.delete(src);
    failed.add(src);
    if (failed.size > MOST_HELD) failed.delete(failed.values().next().value!);
  };
  if (typeof image.decode === 'function') image.decode().catch(release);
  else image.addEventListener('error', release, { once: true });
}

/**
 * Notes what a person or a written address draws now, and lets the address it drew before go where
 * nothing else draws it.
 *
 * @param by - The person, or the address written as an avatar
 * @param src - The address it draws now; undefined for none
 */
function draws(by: string, src: string | undefined): void {
  const before = drawnBy.get(by);
  drawnBy.delete(by);
  if (src !== undefined) {
    drawnBy.set(by, src);
    if (drawnBy.size > MOST_HELD) drawnBy.delete(drawnBy.keys().next().value!);
  }
  if (before === undefined || before === src) return;
  for (const address of drawnBy.values()) if (address === before) return;
  held.delete(before);
}

/**
 * The addresses held now, drawn longest ago first: for the tests.
 *
 * @returns The addresses
 */
export function heldPictures(): string[] {
  return [...held.keys()];
}
