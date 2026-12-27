/**
 * The browser's Back while a dialog of the card's stays open.
 *
 * Home Assistant adds one entry to the browser's history for the dialogs it has open. A Back leaves
 * it before Home Assistant asks the dialog, so one that stays, having closed a question inside it
 * say, is left without an entry, and the next Back leaves the dashboard under it. For a dialog under
 * one that closes, Home Assistant adds a new entry, but a browser skips one added while a Back is
 * answered (`day-history.ts`), and the next Back may leave Home Assistant.
 *
 * So the page goes forward again, onto the entry just left. It is still there, and a press added it.
 * A dialog over another closes there, as by its own Close, and Home Assistant hands the entry to the
 * one under it. For a dialog that closes alone nothing is different.
 *
 * Home Assistant steps back from an entry of a dialog it comes to, taking the dialog for closed, and
 * from 2027.1 on adds an entry for one that stays over a level of another's. Both would undo this,
 * and neither can be told: its listener is the page's first, and a browser asks a window's listeners
 * in their order, whatever their phase. So until the page has arrived, those two calls do nothing.
 */

/** The dialogs open through Home Assistant's dialog manager, the last opened last. */
const open: Array<{ readonly dialog: HTMLElement; readonly path: string }> = [];

/** How long the browser may take to arrive before it is taken not to. */
const ARRIVES_WITHIN = 1000;

type State = { dialog?: unknown; opensDialog?: unknown } | null;

const entryOf = (): unknown => (history.state as State)?.dialog;

const isOpen = (dialog: HTMLElement): boolean => open.some((each) => each.dialog === dialog);

/**
 * Notes a dialog that has opened.
 *
 * @param dialog - The dialog
 * @returns Forgets it, as it closes
 */
export function noteBack(dialog: HTMLElement): () => void {
  const one = { dialog, path: location.pathname };
  open.push(one);
  return () => {
    const at = open.indexOf(one);
    if (at >= 0) open.splice(at, 1);
  };
}

/**
 * Whether a dialog that is asked to close is asked by a Back, which has left its entry.
 *
 * @param dialog - The dialog
 * @returns `over` where another of the card's is open under it, `alone` where none is
 */
export function leftByBack(dialog: HTMLElement): 'over' | 'alone' | undefined {
  const top = open[open.length - 1];
  if (top?.dialog !== dialog || location.pathname !== top.path) return undefined;
  const on = entryOf();
  // The page's own, or a level of the one under it.
  const left =
    on === undefined
      ? (history.state as State)?.opensDialog
      : on !== dialog.localName && open.some((each) => each.dialog.localName === on);
  if (!left) return undefined;
  return open.length > 1 ? 'over' : 'alone';
}

/** Leaves both calls to the browser again. */
function yieldHistory(): void {
  Reflect.deleteProperty(history, 'back');
  Reflect.deleteProperty(history, 'pushState');
}

/**
 * Goes forward onto the entry a Back has left.
 *
 * @param dialog - The dialog whose entry it is
 * @param then - What to do there, the dialog still open
 */
export function takeBack(dialog: HTMLElement, then?: () => void): void {
  yieldHistory();
  const { back, pushState } = history;
  history.back = () => {
    // With no dialog left, the step back is due.
    if (entryOf() !== dialog.localName || !open.length) back.call(history);
  };
  history.pushState = (state: unknown, ...rest: [string, (string | URL | null)?]) => {
    if ((state as State)?.dialog !== dialog.localName) pushState.call(history, state, ...rest);
  };
  const arrived = (): void => {
    window.removeEventListener('popstate', later);
    clearTimeout(timer);
    yieldHistory();
    if (isOpen(dialog)) then?.();
    else if (open.length && entryOf() === dialog.localName) {
      // It closed on the way: its entry is that of the one under it, as where it closes on it.
      history.replaceState({ dialog: open[open.length - 1].dialog.localName }, '');
    }
  };
  // Once Home Assistant has heard of it, too.
  const later = (): void => void setTimeout(arrived);
  const timer = setTimeout(arrived, ARRIVES_WITHIN);
  window.addEventListener('popstate', later, { once: true });
  history.forward();
}
