/**
 * Home Assistant's dialog manager and the listener that hands it a Back, as far as the browser's
 * history goes: `dialogs/make-dialog-manager.ts` and `state/url-sync-mixin.ts`. The same from its
 * release 2026.5 on but for a dialog opened over a level of another's, which 2027.1 knows.
 */
import { onTestFinished } from 'vitest';

interface Dialog extends HTMLElement {
  hass?: unknown;
  showDialog(params: unknown): void;
  closeDialog(state?: unknown): boolean;
}

interface Shown {
  readonly tag: string;
  /** The level of the dialog below whose entry it took. */
  level?: unknown;
}

type State = { dialog?: string; dialogData?: unknown; opensDialog?: boolean } | null;

const TICK = () => new Promise((resolve) => setTimeout(resolve));

export function fakeDialogManager(levels: boolean) {
  const elements = new Map<string, Dialog>();
  const stack: Shown[] = [];
  const now = () => history.state as State;

  const closed = (ev: Event): void => {
    const { dialog } = (ev as CustomEvent<{ dialog: string }>).detail;
    const at = stack.findIndex(({ tag }) => tag === dialog);
    const [gone] = at < 0 ? [] : stack.splice(at, 1);
    if (now()?.dialog !== dialog) return;
    const below = stack[stack.length - 1];
    if (below) history.replaceState(gone?.level ?? { dialog: below.tag }, '');
    else if (gone) history.back();
  };

  const closeLast = async (state?: State): Promise<void> => {
    const last = stack.pop();
    if (!last) return;
    await null;
    if ((await elements.get(last.tag)!.closeDialog(state ?? undefined)) === false) {
      stack.push(last);
      if (last.level && state) history.pushState({ dialog: last.tag }, '');
    } else if (last.level && state) {
      history.pushState(last.level, '');
    } else if (stack.length && now()?.opensDialog) {
      history.pushState({ dialog: stack[stack.length - 1].tag }, '');
    }
  };

  const heard = (ev: PopStateEvent): void => {
    const state = ev.state as State;
    if (!state) return;
    if (state.opensDialog) void closeLast();
    if ('dialogData' in state) void closeLast(state);
    else if ('dialog' in state) history.back();
  };
  window.addEventListener('popstate', heard);
  onTestFinished(() => {
    window.removeEventListener('popstate', heard);
    elements.forEach((element) => element.remove());
  });

  return {
    /**
     * Goes to another page, as Home Assistant's `navigate` does: its own dialogs close first, and
     * one of the card's has no say in it.
     */
    navigate(path: string, replace = false): void {
      const state = { from: location.pathname };
      if (replace) history.replaceState(state, '', path);
      else history.pushState(state, '', path);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace } }));
    },
    /** Opens a dialog, as `show-dialog` has it do. */
    async show<T extends Dialog>(
      tag: string,
      params: unknown,
      hass: unknown,
      addHistory = true,
    ): Promise<T> {
      if (addHistory) {
        while (now()?.dialog && !stack.length) await TICK();
        const level = levels && stack.length && now()?.dialogData ? now() : undefined;
        stack.push({ tag, ...(level && { level }) });
        if (now()?.dialog || level) history.replaceState({ dialog: tag }, '');
        else {
          history.replaceState({ ...now(), opensDialog: true }, '');
          history.pushState({ dialog: tag }, '');
        }
      }
      const element = elements.get(tag) ?? (document.createElement(tag) as Dialog);
      if (!elements.has(tag)) element.addEventListener('dialog-closed', closed);
      elements.set(tag, element);
      element.hass = hass;
      element.showDialog(params);
      document.body.append(element);
      return element as T;
    },
  };
}
