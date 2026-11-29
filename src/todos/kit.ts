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

import type { CSSResult, TemplateResult, css, html, nothing, svg } from 'lit';
import type { classMap } from 'lit/directives/class-map.js';
import type { repeat } from 'lit/directives/repeat.js';
import type { styleMap } from 'lit/directives/style-map.js';

import type { TodoStore } from './store';
import type { TodoStrings } from './strings';
import type { OverlayTodos, TodoSetup } from '../config/todo-config';
import type { EventsByDay, Hass } from '../config/types';
import type { TodoLeaves } from '../rendering/todo-seam';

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

/**
 * One card, Day Panel, popover or overlay card, as the to-do surfaces reach it. The runtime holds
 * no reference to one after its surfaces are disposed, so it keeps no card alive.
 */
export interface TodoHost {
  /** The dashboard card that owns the check-offs made here. */
  readonly cardId: string;
  hass(): Hass | undefined;
  setup(): TodoSetup;
  language(): string;
  requestUpdate(): void;
  /** Says something in the card's status region. */
  announce(text: string): void;
  focusTarget(): HTMLElement;
}

/** A to-do surface one host draws: the sidebar or the To-dos view. */
export interface TodoSurfaceHandle {
  render(): TemplateResult;
  /** Releases its leases, observers, timers and listeners. */
  dispose(): void;
}

/** What the card's own controls show once `todos.js` counts: `◧`'s dot and the capsule's count. */
export interface TodoChrome {
  /** Open to-dos overdue or due today in the shown lists, and whether any is overdue. */
  count: number;
  overdue: boolean;
  /** The capsule's accessible name, "To-dos 4, 2 due today, 2 overdue". */
  capsuleName: string;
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
  /** Takes the to-do stylesheet off a root again, for a card that no longer has lists. */
  detachStyles(root: ShadowRoot | Document): void;
  /** The to-do strings in a card language, English where it has none. */
  strings(language: string): TodoStrings;
  /** The page's one store: every card's lists, their snapshots and the write coordinator. */
  readonly store: TodoStore;
  /** A surface for a host, from the landing that draws it; absent until then. */
  createSurface?(host: TodoHost, form: 'sidebar' | 'view'): TodoSurfaceHandle;
  /** The counts the card's own controls show, from the landing that counts them. */
  chrome?(host: TodoHost): TodoChrome;
  /**
   * A card's drawn days with its on-the-days to-dos, from the landing that projects them: it
   * adds a `todos` member and to-do-only days inside the page, and never removes, reorders or
   * changes an event day (spec §4.1).
   */
  composeTodoDays?(days: EventsByDay[], host: TodoHost): EventsByDay[];
  /** How the layouts draw a day holding to-dos (`rendering/todo-seam.ts`). */
  readonly leaves?: TodoLeaves;
  /**
   * The to-dos of days given by their first day and their count, as the narrow month and the Day
   * Panel hold them, from the landing that projects them (spec §4.6, §4.7).
   */
  todosOn?(start: Date, days: number, host: TodoHost): unknown[];
  /**
   * What the overlay's card takes of the host's To-dos view beyond the eager state: its
   * destination, sidebar mode, rail and add mode (spec §8.6).
   */
  overlayState?(host: TodoHost): Partial<OverlayTodos>;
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
