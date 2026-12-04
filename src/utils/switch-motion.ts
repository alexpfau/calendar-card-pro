import { motionAllowed } from '../todos/motion';

const EXIT_MS = 100;
const ENTER_DELAY = 70;
const ENTER_MS = 240;
const FADE_MS = 150;
const EXIT_EASING = 'cubic-bezier(0.4, 0, 0.6, 1)';
const ENTER_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const FADE_EASING = 'cubic-bezier(0, 0, 0.2, 1)';

export type SwitchSide = -1 | 1;

/** A pending or playing horizontal switch for one surface. */
export interface SwitchMotion {
  cancel(): void;
  capture(card: HTMLElement, source: HTMLElement, side: SwitchSide, fixed: string): boolean;
  play(card: HTMLElement, incoming: HTMLElement): boolean;
}

/** Returns the physical side of the destination in a horizontal group, including in RTL. */
export function switchSide(from: Element | null, to: Element | null): SwitchSide | undefined {
  const group = from?.parentElement;
  if (!from || !to || from === to || !group || group !== to.parentElement) return undefined;
  const after = !!(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING);
  return after !== (getComputedStyle(group).direction === 'rtl') ? 1 : -1;
}

/** Takes the largest groups that can move without moving a still part or a picture. */
function movingParts(root: HTMLElement, still: string): HTMLElement[] {
  if (root.matches(still)) return [];
  if (!root.querySelector(still)) return [root];
  return [...root.children].flatMap((child) =>
    child instanceof HTMLElement ? movingParts(child, still) : [],
  );
}

interface Painted {
  readonly layer: HTMLDivElement;
  readonly clip: HTMLDivElement;
  readonly rect: DOMRect;
  readonly side: SwitchSide;
  readonly still: string;
  readonly scrolls: readonly { element: Element; top: number; left: number }[];
}

/** Pairs the trees before pruning, retaining state the DOM's copy operation does not carry. */
function retainPaintedState(source: HTMLElement, copy: HTMLElement): Painted['scrolls'] {
  const originals = [source, ...source.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  const scrolls: { element: Element; top: number; left: number }[] = [];
  for (const [index, original] of originals.entries()) {
    const element = copies[index];
    if (original.scrollTop || original.scrollLeft) {
      scrolls.push({ element, top: original.scrollTop, left: original.scrollLeft });
    }
    if (
      original.localName === 'ha-icon' &&
      'icon' in original &&
      typeof original.icon === 'string'
    ) {
      (element as Element & { icon: string }).icon = original.icon;
    }
  }
  return scrolls;
}

/**
 * Plays a horizontal switch before the first paint of the new pane. The outgoing copy lives in
 * its own shadow root: none of its old rows, controls or ids can be found by the live card.
 * Only the live replacement can receive input.
 */
export function createSwitchMotion(): SwitchMotion {
  let painted: Painted | undefined;
  let ghost: HTMLElement | undefined;
  const animations = new Set<Animation>();

  const cancel = () => {
    painted = undefined;
    ghost?.remove();
    ghost = undefined;
    for (const animation of animations) animation.cancel();
    animations.clear();
  };

  const track = (animation: Animation, done?: () => void) => {
    animations.add(animation);
    const finish = () => {
      animations.delete(animation);
      done?.();
    };
    void animation.finished.then(finish, finish);
  };

  return {
    cancel,
    capture(card: HTMLElement, source: HTMLElement, side: SwitchSide, fixed: string): boolean {
      cancel();
      const root = card.getRootNode();
      if (!(root instanceof ShadowRoot)) return false;
      const rect = source.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !motionAllowed()) return false;
      const doc = card.ownerDocument;
      const layer = doc.createElement('div');
      layer.setAttribute('data-switch-exit', '');
      layer.setAttribute('aria-hidden', 'true');
      layer.inert = true;
      layer.style.cssText =
        'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1';
      const shadow = layer.attachShadow({ mode: 'closed' });
      if (root.adoptedStyleSheets) shadow.adoptedStyleSheets = root.adoptedStyleSheets;
      for (const style of root.children) {
        if (style.localName === 'style') shadow.append(style.cloneNode(true));
      }

      // Prepare the copy before it can connect or start decoding a picture.
      const inertDoc = doc.createElement('template').content.ownerDocument;
      const copy = inertDoc.importNode(source, true);
      const scrolls = retainPaintedState(source, copy);
      for (const element of copy.querySelectorAll<HTMLElement>(fixed)) {
        element.style.visibility = 'hidden';
        for (const image of element.querySelectorAll('img, source')) {
          image.removeAttribute('src');
          image.removeAttribute('srcset');
        }
      }
      for (const element of copy.querySelectorAll('dialog, [data-motion], [data-switch-exit]')) {
        element.remove();
      }
      for (const image of copy.querySelectorAll('img')) image.decoding = 'sync';
      copy.style.visibility = 'hidden';
      for (const part of movingParts(copy, fixed)) part.style.visibility = 'visible';
      // The old layout's classes and custom properties still govern the copied pane after a
      // switch to another layout. Its wrapper chain is just styling context, not a second card.
      let context = copy;
      for (let parent = source.parentElement; parent; parent = parent.parentElement) {
        const shell = inertDoc.importNode(parent, false);
        shell.style.display = 'block';
        shell.style.position = 'static';
        shell.style.padding = '0';
        shell.style.border = '0';
        shell.style.margin = '0';
        shell.style.width = '100%';
        shell.style.height = '100%';
        shell.style.overflow = 'visible';
        shell.style.background = 'none';
        shell.style.boxShadow = 'none';
        shell.append(context);
        context = shell;
        if (parent === card) break;
      }
      const clip = doc.createElement('div');
      clip.style.cssText = 'position:absolute;overflow:hidden';
      clip.style.width = `${rect.width}px`;
      clip.style.height = `${rect.height}px`;
      copy.style.width = '100%';
      copy.style.height = '100%';
      copy.style.maxHeight = 'none';
      copy.style.animation = 'none';
      clip.append(context);
      shadow.append(clip);
      painted = {
        layer,
        clip,
        rect,
        side,
        still: fixed,
        scrolls,
      };
      return true;
    },
    play(card: HTMLElement, incoming: HTMLElement): boolean {
      const before = painted;
      painted = undefined;
      if (!before || !motionAllowed()) return false;
      const { layer, clip, rect, side, still, scrolls } = before;
      const box = card.getBoundingClientRect();
      clip.style.top = `${rect.top - box.top - card.clientTop}px`;
      clip.style.left = `${rect.left - box.left - card.clientLeft}px`;
      const distance = Math.min(32, Math.max(20, rect.width * 0.06));
      const outgoing = clip.firstElementChild as HTMLElement;
      card.append(layer);
      ghost = layer;
      const restoreScrolls = () => {
        let restored = true;
        for (const { element, top, left } of scrolls) {
          if (!element.isConnected) continue;
          if (element.scrollTop !== top) element.scrollTop = top;
          if (element.scrollLeft !== left) element.scrollLeft = left;
          if (element.scrollTop !== top || element.scrollLeft !== left) restored = false;
        }
        return restored;
      };
      const exit = outgoing.animate(
        [
          { transform: 'translateX(0px)', opacity: 1 },
          { transform: `translateX(${-side * Math.round(distance / 3)}px)`, opacity: 0 },
        ],
        { duration: EXIT_MS, easing: EXIT_EASING, fill: 'forwards' },
      );
      track(exit, () => {
        layer.remove();
        if (ghost === layer) ghost = undefined;
      });
      if (!restoreScrolls()) {
        // WebKit can defer the new scroll boxes to the animation frame. Retry before it paints.
        requestAnimationFrame(() => {
          if (ghost === layer) restoreScrolls();
        });
      }
      for (const part of movingParts(incoming, still)) {
        for (const image of part.querySelectorAll('img')) image.decoding = 'sync';
        const slide = part.animate(
          [{ transform: `translateX(${side * distance}px)` }, { transform: 'translateX(0px)' }],
          { delay: ENTER_DELAY, duration: ENTER_MS, easing: ENTER_EASING, fill: 'backwards' },
        );
        const fade = part.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay: ENTER_DELAY,
          duration: FADE_MS,
          easing: FADE_EASING,
          fill: 'backwards',
        });
        track(slide);
        track(fade);
      }
      return true;
    },
  };
}
