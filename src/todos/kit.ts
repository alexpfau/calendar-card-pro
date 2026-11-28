/**
 * The contract between the card and `todos.js`, its third bundle, which only a card with a to-do
 * list loads (spec §20.1).
 *
 * `todos.js` imports nothing of the card at run time: no Lit, no formatter, no logger. The card
 * hands it what it needs as a kit, values and pure functions only, so the file carries no second
 * Lit and draws with the card's own. The card imports {@link KIT_VERSION} from here and the
 * module exports it; a module whose kit version or card version differs is refused, since a
 * mismatched kit would draw with another build's Lit.
 */

import type { CSSResult, css, html, nothing, svg } from 'lit';
import type { classMap } from 'lit/directives/class-map.js';
import type { repeat } from 'lit/directives/repeat.js';
import type { styleMap } from 'lit/directives/style-map.js';

import type { TodoStore } from './store';
import type { TodoStrings } from './strings';

/** The kit's shape; a change to it is a new version, which the card and module must share. */
export const KIT_VERSION = 1;

/**
 * What the card hands `todos.js`: the card's own Lit, and its logger. Only what the card already
 * bundles, so handing it over costs the card nothing; `live`, which only the editor uses, is not.
 */
export interface TodoKit {
  readonly lit: {
    readonly html: typeof html;
    readonly svg: typeof svg;
    readonly css: typeof css;
    readonly nothing: typeof nothing;
    readonly repeat: typeof repeat;
    readonly classMap: typeof classMap;
    readonly styleMap: typeof styleMap;
  };
  readonly Logger: {
    warn(message: string, ...data: unknown[]): void;
    error(message: string, ...data: unknown[]): void;
    debug(message: string, ...data: unknown[]): void;
  };
}

/** What `install` hands back: everything a card with lists draws and keeps through. */
export interface TodoRuntime {
  /** The to-do surfaces' one stylesheet. */
  readonly styles: CSSResult;
  /**
   * Adds the to-do stylesheet to a root once, after the sheets it already has, never replacing
   * them; where constructable style sheets are missing, as on iOS 15, as a `<style>` element.
   */
  attachStyles(root: ShadowRoot | Document): void;
  /** The to-do strings in a card language, English where it has none. */
  strings(language: string): TodoStrings;
  /** The page's one store: every card's lists, their snapshots and the write coordinator. */
  readonly store: TodoStore;
}

/** What `todos.js` exports. */
export interface TodoModule {
  /** The card version it was built with; it must equal the card's. */
  readonly VERSION: string;
  /** The kit version it was built against; it must equal the card's {@link KIT_VERSION}. */
  readonly KIT_VERSION: number;
  /** Builds the runtime, once per module: a second call answers the first's. */
  install(kit: TodoKit): TodoRuntime;
}
