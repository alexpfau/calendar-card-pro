/**
 * The left column's slide (backlog item 459). On `◧`, the to-do sidebar beside
 * the calendar, or the rail beside the To-dos view's pane, slides in from the card's inline start
 * and what stands beside it moves over with it; on closing, it slides out and they follow. What
 * beside it does not move with it stays put: the toolbar's date navigation keeps its place at the
 * row's end, and only the title, the chips and the calendar or pane move. The layout is final from
 * the first frame, so nothing reflows while it plays.
 *
 * Everything is measured as painted before the change and played in the frame after it, before
 * that frame paints: a second press while it plays starts from where things are.
 */

import type { TodoHost } from './kit';
import { LATE_MS, motionAllowed, retire } from './motion';

/** How long the left column takes to open, and to close. */
export const OPEN_MS = 300;
export const CLOSE_MS = 240;
/** Opening: the popovers' opening curve, fast out of the start, no overshoot. */
export const OPEN_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';
/** Closing: the popovers' closing curve, eased at both ends. */
export const CLOSE_EASING = 'cubic-bezier(0.37, 0, 0.63, 1)';

/** The left column, in either body; never one on its way out. */
const LEFT = '.todo-sidebar:not([data-motion]), .todo-rail:not([data-motion])';
/**
 * What moves over with it: each part of the toolbar's heading row on its own, so the date
 * navigation, which stays where it is, never moves; Now & Next; the calendar; the To-dos view's
 * pane, its heading row inside it.
 */
const BESIDE =
  '.header-container > .toolbar-heading > *, .todo-calendar > .toolbar-heading > *, .now-next, ha-card > .content-container, .todo-calendar > .content-container, .todo-pane';

/** What was painted before a change. */
interface Painted {
  readonly card: HTMLElement;
  /** Each part beside the column by what it is, where it is anchored (`anchorOf`). */
  readonly parts: Map<string, number>;
  readonly chips?: { element: HTMLElement; rect: DOMRect };
  readonly left?: {
    readonly element: HTMLElement;
    readonly rect: DOMRect;
    /** What held it, which its inherited colors come from. */
    readonly parent: HTMLElement | null;
  };
}

/** One host's slide and fade. */
export interface Slide {
  /** `◧` is about to open or close the left column. */
  left(): void;
  /** Ends what plays, and the frame it waits for. */
  dispose(): void;
}

/**
 * A part's name, which finds it again in the new layout, where it may be a new element.
 *
 * @param element - The part
 * @returns Its name
 */
const nameOf = (element: Element): string =>
  element.matches('.content-container')
    ? 'content'
    : element.matches('.todo-pane')
      ? 'pane'
      : `heading ${element.classList[0] ?? element.localName}`;

/**
 * Where a part is held in its row, which is what moves when it moves: the date navigation's group
 * by its inline end, where its arrows sit however wide the group grows beside the chips; the chips
 * by their middle; anything else by its inline start.
 *
 * @param part - The part
 * @param rect - Its box
 * @param rtl - Whether the card runs right to left
 * @returns Its anchor's horizontal place
 */
const anchorOf = (part: Element, rect: DOMRect, rtl: boolean): number =>
  part.matches('.toolbar-heading-end')
    ? rtl
      ? rect.left
      : rect.right
    : part.matches('.toolbar-legend')
      ? (rect.left + rect.right) / 2
      : rtl
        ? rect.right
        : rect.left;

/**
 * Makes a host's slide and fade.
 *
 * @param host - The host
 * @returns Them
 */
export function createSlide(host: TodoHost): Slide {
  let frame: number | undefined;
  let painted: Painted | undefined;
  const started = new Map<Element, Animation[]>();
  /** What is on its way out, and what takes it away should its motion never end. */
  const ghosts = new Map<HTMLElement, ReturnType<typeof setTimeout> | undefined>();

  /** The card, where it is laid out: nothing plays on one that is not, as while it is hidden. */
  const card = () => {
    const at = host.root()?.querySelector<HTMLElement>('ha-card') ?? null;
    return at && at.getBoundingClientRect().width >= 1 ? at : null;
  };
  const allowed = () => !host.inert() && motionAllowed();

  const own = (element: Element, animation: Animation) => {
    started.set(element, [...(started.get(element) ?? []), animation]);
    const ended = () => {
      const left = (started.get(element) ?? []).filter((each) => each !== animation);
      if (left.length > 0) started.set(element, left);
      else started.delete(element);
    };
    animation.finished?.then(ended, ended);
  };
  const cancelOwn = (element: Element) => {
    for (const animation of started.get(element) ?? []) animation.cancel();
    started.delete(element);
  };
  const drop = (ghost: HTMLElement) => {
    cancelOwn(ghost);
    clearTimeout(ghosts.get(ghost));
    ghosts.delete(ghost);
    ghost.remove();
  };

  /** Whether the card runs right to left, which puts the column at its right. */
  const rtl = (at: HTMLElement) => getComputedStyle(at).direction === 'rtl';

  /**
   * Reads the column and what stands beside it, as painted now.
   *
   * @param at - The card
   * @returns What was painted
   */
  const measure = (at: HTMLElement): Painted => {
    const right = rtl(at);
    const parts = new Map<string, number>();
    let chips: Painted['chips'];
    for (const part of at.querySelectorAll<HTMLElement>(BESIDE)) {
      if (part.closest('[data-motion]')) continue;
      // The To-dos view's heading row moves with its pane.
      if (!part.matches('.todo-pane') && part.closest('.todo-pane')) continue;
      const rect = part.getBoundingClientRect();
      parts.set(nameOf(part), anchorOf(part, rect, right));
      if (part.matches('.toolbar-legend')) chips = { element: part, rect };
    }
    const element = at.querySelector<HTMLElement>(LEFT);
    return {
      card: at,
      parts,
      chips,
      ...(element && {
        left: { element, rect: element.getBoundingClientRect(), parent: element.parentElement },
      }),
    };
  };

  const stand = (element: HTMLElement, rect: DOMRect, parent: HTMLElement) => {
    retire(element);
    Object.assign(element.style, {
      position: 'absolute',
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      pointerEvents: 'none',
    });
    parent.appendChild(element);
    const origin = (element.offsetParent as HTMLElement | null) ?? parent;
    const box = origin.getBoundingClientRect();
    element.style.top = `${rect.top - box.top - origin.clientTop + origin.scrollTop}px`;
    element.style.left = `${rect.left - box.left - origin.clientLeft + origin.scrollLeft}px`;
    ghosts.set(element, undefined);
  };

  const retireAfter = (element: HTMLElement, animation: Animation, duration: number) => {
    own(element, animation);
    void animation.finished.then(
      () => drop(element),
      () => undefined,
    );
    ghosts.set(
      element,
      setTimeout(() => drop(element), duration + LATE_MS),
    );
  };

  /** Plays the column's change from what was painted. */
  const playLeft = (was: Painted) => {
    const at = card();
    if (!at || at !== was.card || !allowed()) return;
    // Where things are laid out now, free of what a press before set playing.
    for (const part of at.querySelectorAll<HTMLElement>(`${BESIDE}, ${LEFT}`)) cancelOwn(part);
    const now = measure(at);
    const opening = !was.left && !!now.left;
    const closing = !!was.left && !was.left.element.isConnected;
    if (!opening && !closing) return;
    const timing: KeyframeAnimationOptions = opening
      ? { duration: OPEN_MS, easing: OPEN_EASING }
      : { duration: CLOSE_MS, easing: CLOSE_EASING };
    // How far the calendar or the pane moved: the column moves with them.
    let shift: number | undefined;
    for (const key of ['content', 'pane']) {
      const before = was.parts.get(key);
      const after = now.parts.get(key);
      if (before !== undefined && after !== undefined) shift ??= before - after;
    }
    for (const ghost of [...ghosts.keys()]) drop(ghost);
    for (const part of at.querySelectorAll<HTMLElement>(BESIDE)) {
      if (part.closest('[data-motion]')) continue;
      if (!part.matches('.todo-pane') && part.closest('.todo-pane')) continue;
      const before = was.parts.get(nameOf(part));
      const after = now.parts.get(nameOf(part));
      const chips = part.matches('.toolbar-legend');
      if (after === undefined || (before === undefined && !chips)) continue;
      const dx = before === undefined ? 0 : before - after;
      if (Math.abs(dx) < 1 && !chips) continue;
      own(
        part,
        part.animate(
          [
            { transform: `translateX(${dx}px)`, ...(chips && { opacity: 0.25 }) },
            { transform: 'translateX(0px)', ...(chips && { opacity: 1 }) },
          ],
          timing,
        ),
      );
    }
    if (was.chips && !now.chips && !was.chips.element.isConnected) {
      const { element, rect } = was.chips;
      stand(element, rect, at);
      retireAfter(
        element,
        element.animate([{ opacity: 1 }, { opacity: 0 }], {
          ...timing,
          fill: 'forwards',
        }),
        opening ? OPEN_MS : CLOSE_MS,
      );
    }
    if (opening && now.left) {
      const width = now.left.rect.width + 16;
      const dx = shift ?? (rtl(at) ? width : -width);
      if (Math.abs(dx) >= 1) {
        own(
          now.left.element,
          now.left.element.animate(
            [
              { transform: `translateX(${dx}px)`, opacity: 0 },
              { transform: 'translateX(0px)', opacity: 1 },
            ],
            timing,
          ),
        );
      }
      return;
    }
    if (!closing || !was.left) return;
    // The column itself slides out, laid where it was painted, out of reach: back in what held it
    // where that is still drawn, as the rail's surface is, so it keeps the colors it inherits there;
    // else over the card.
    const { element, rect, parent } = was.left;
    cancelOwn(element);
    const width = rect.width + 16;
    const dx = shift ?? (rtl(at) ? -width : width);
    stand(element, rect, parent?.isConnected && at.contains(parent) ? parent : at);
    const out = element.animate(
      [
        { transform: 'translateX(0px)', opacity: 1 },
        { transform: `translateX(${-dx}px)`, opacity: 0 },
      ],
      { ...timing, fill: 'forwards' },
    );
    retireAfter(element, out, CLOSE_MS);
  };

  /** Plays in the next frame, after the card has drawn the change and before it paints. */
  const schedule = () => {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      const was = painted;
      painted = undefined;
      if (was) playLeft(was);
    });
  };

  return {
    left() {
      if (!allowed()) return;
      const at = card();
      if (!at) return;
      // A second press before the frame keeps the first reading: the frame plays both at once.
      painted ??= measure(at);
      schedule();
    },
    dispose() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      painted = undefined;
      for (const ghost of [...ghosts.keys()]) drop(ghost);
      for (const element of [...started.keys()]) cancelOwn(element);
    },
  };
}
