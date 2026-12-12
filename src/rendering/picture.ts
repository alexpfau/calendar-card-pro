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
