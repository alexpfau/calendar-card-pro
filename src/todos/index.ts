/**
 * `todos.js`, the card's third bundle: what a card with a to-do list draws and keeps its lists
 * with, loaded only by such a card (spec §20.1). The card fetches it by a URL it computes beside
 * its own (`utils/todos-loader.ts`), checks {@link VERSION} and {@link KIT_VERSION} against its
 * own, and calls {@link install} with its kit. Nothing here imports the card at run time.
 */

import { KIT_VERSION as KIT, type TodoKit, type TodoRuntime } from './kit';
import { createTodoStore } from './store';
import { todoStrings } from './strings';
import { todoStyles } from './styles';

/** Rewritten to the package version by the build, as `constants.ts` is. */
const STAMP = { CURRENT: 'vPLACEHOLDER' };

/** The card version this file was built with. */
export const VERSION: string = STAMP.CURRENT;

/** The kit version this file was built against. */
export const KIT_VERSION: number = KIT;

let runtime: TodoRuntime | undefined;

/**
 * Builds the runtime from the card's kit, once per module: every card on the page with lists
 * shares it, and a second call answers the first's.
 *
 * @param kit - The card's kit
 * @returns The runtime
 */
export function install(kit: TodoKit): TodoRuntime {
  if (runtime) return runtime;
  const styles = todoStyles(kit.lit.css);
  const attached = new WeakSet<ShadowRoot | Document>();
  runtime = {
    styles,
    attachStyles(root) {
      if (attached.has(root)) return;
      attached.add(root);
      const sheet = styles.styleSheet;
      if (sheet) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        return;
      }
      const style = document.createElement('style');
      style.textContent = styles.cssText;
      style.dataset.todos = '';
      (root instanceof Document ? root.head : root).appendChild(style);
    },
    detachStyles(root) {
      if (!attached.delete(root)) return;
      const sheet = styles.styleSheet;
      if (sheet) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => each !== sheet);
      root.querySelector('style[data-todos]')?.remove();
    },
    strings: todoStrings,
    store: createTodoStore(kit.Logger),
  };
  return runtime;
}
