/**
 * Loads `todos.js`, the card's third bundle, for a card with a to-do list (spec §20.1).
 *
 * The URL is computed beside the card's own at run time, as the editor's is (`editor-url.ts`), so
 * no emitted file imports another and HACS's `?hacstag=` cannot make the card evaluate twice; the
 * card's query is copied on, so the file is fetched afresh whenever the card is. One load per
 * module URL and kit version: a dev and a production card on one page never share an install. A
 * module of another card version or kit version is refused, not warned about. A card without lists
 * never calls this.
 */

import { css, html, nothing, svg } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { supportsColorMix } from './color-mix';
import { linkText } from './links';
import * as Logger from './logger';
import { languageMark } from './text-direction';
import { VERSION } from '../config/constants';
import { closeMenu, closeMenus, closeOnPressOutside, pressMenuButton } from '../rendering/menu';
import { KIT_VERSION, type TodoKit, type TodoModule, type TodoRuntime } from '../todos/kit';
import { intlLocales } from '../translations/intl-locales';
import { getTranslations } from '../translations/localize';

/**
 * The URL of `todos.js` beside the card, with the card's query.
 *
 * @param cardUrl - The card module's own URL (`import.meta.url`)
 * @returns The URL
 */
export function todosModuleUrl(cardUrl: string): string {
  const url = new URL('./todos-dev.js', cardUrl);
  url.search = new URL(cardUrl).search;
  return url.href;
}

/**
 * The card's kit: its own Lit, logger, menu controller, text direction, strings and locale rule, which
 * `todos.js` draws and reports with. Only what the card already bundles, so the kit itself adds
 * no code to it but the references.
 */
const cardKit = (): TodoKit => ({
  lit: { html, svg, css, nothing, repeat, classMap, styleMap },
  Logger,
  menu: { press: pressMenuButton, closeOnPressOutside, closeMenu, closeMenus },
  languageMark,
  translations: getTranslations,
  linkText,
  intlLocales,
  supportsColorMix,
});

const loads = new Map<string, Promise<TodoRuntime>>();

/**
 * The runtime `todos.js` builds, loaded once per URL and kit version, however many cards ask.
 * A failed or refused load is forgotten, so the next card to ask tries again.
 *
 * @param url - From {@link todosModuleUrl}
 * @param load - How a module is fetched; a test passes its own
 * @param kit - What the module is installed with
 * @returns The runtime
 */
export function loadTodos(
  url: string,
  load = (href: string) => import(/* @vite-ignore */ href) as Promise<TodoModule>,
  kit = cardKit,
): Promise<TodoRuntime> {
  const key = `${url} ${KIT_VERSION}`;
  let runtime = loads.get(key);
  if (!runtime) {
    runtime = load(url).then((module) => {
      if (module.VERSION !== VERSION.CURRENT || module.KIT_VERSION !== KIT_VERSION) {
        throw new Error(`todos.js ${module.VERSION}/${module.KIT_VERSION} refused`);
      }
      return module.install(kit());
    });
    runtime.catch(() => loads.delete(key));
    loads.set(key, runtime);
  }
  return runtime;
}
