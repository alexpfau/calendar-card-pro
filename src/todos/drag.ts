/**
 * The pointer half of drag and drop for to-dos (backlog items 460 and 551): a press on a row's
 * body that travels 4 px with a mouse or pen, or a finger held 500 ms without traveling 8 px,
 * lifts the row. A copy of it follows the pointer while the row stays in place, dimmed; over the
 * row's own run a line marks where it would land, and a list that can take it is marked while the
 * pointer is over it. What a drop means, which rows and lists qualify, and where the surface draws
 * its lists and scrolls its rows, is the surface's (`DragHooks`, `row-drag.ts`).
 *
 * Nothing is moved in the DOM and nothing Lit binds is touched: the marks are attributes the
 * templates never write, so a render during a drag disturbs nothing. A finger that moves before the
 * hold scrolls as it always did; once the row is lifted, the surface's own `touchmove` listener,
 * registered before any touch starts so the browser waits for it, keeps the page still.
 */

import { edgeSpeed, landing } from './reorder';

/** How far a mouse or pen travels before a press becomes a drag, in px. */
export const SLOP = 4;
/** How long a finger is held before the row lifts, in ms. */
export const HOLD_MS = 500;
/** How far a finger may travel during the hold before it scrolls instead, in px. */
export const TOUCH_SLOP = 8;

/** What a lifted row can do, as the view decides when it is pressed. */
export interface DragSource {
  /** The row's key (`data-key`). */
  readonly key: string;
  /** Its list: its own board card is where its run is, not a list to drop it on. */
  readonly listId: string;
  /**
   * The run it can be dropped among, in the order drawn, itself included, and what holds them;
   * absent where it keeps its place.
   */
  readonly run?: { readonly rows: readonly HTMLElement[]; readonly container: HTMLElement };
  /** The lists it can be dropped on, by id. */
  readonly lists: ReadonlySet<string>;
}

/** Where a row was dropped: a place among the others of its run, or onto a list. */
export type Drop =
  | { readonly kind: 'place'; readonly at: number }
  | { readonly kind: 'list'; readonly listId: string };

/** What the surface decides. */
export interface DragHooks {
  /** The lists it draws as somewhere to drop a row, each naming its list ({@link targetList}). */
  readonly targets: string;
  /** What scrolls its rows: a drag scrolls it near its edges, and lands only inside it. */
  readonly scroller: string;
  /** What a row pressed can do; undefined where it cannot be dragged. */
  source(row: HTMLElement): DragSource | undefined;
  /** The row was dropped. */
  drop(source: DragSource, drop: Drop): void;
  /**
   * Whether a lifted row's run is still drawn as it was when pressed: one that changed under it,
   * a to-do added, gone or moved from elsewhere, puts the row back rather than land by a stale
   * order.
   */
  current?(source: DragSource): boolean;
  /** A row lifted, or the drag ended, whether dropped or put back. */
  moved?(lifted: boolean): void;
}

/** What a press holds. */
interface Gesture {
  readonly pointerId: number;
  readonly touch: boolean;
  readonly body: HTMLElement;
  readonly row: HTMLElement;
  readonly source: DragSource;
  readonly x0: number;
  readonly y0: number;
  x: number;
  y: number;
  lifted: boolean;
  timer?: ReturnType<typeof setTimeout>;
  frame?: number;
  ghost?: HTMLElement;
  /** Where the pointer held the row, from its top-left corner. */
  grip?: { readonly x: number; readonly y: number };
  /** The ghost's fixed origin, where an ancestor makes one other than the viewport's. */
  origin?: { readonly x: number; readonly y: number };
  drop?: Drop;
}

/**
 * The list a target element names: a rail row of My Lists by `data-at`, a sidebar list's block by
 * `data-block-key`, each `list:` and the id, or a board card by `data-group`, `board:` and the id.
 * A sidebar profile's block names its profile instead, `profile:` and the id (backlog item 821).
 *
 * @param target - A rail row, a sidebar block or a board card
 * @returns The list's id, or the profile's key
 */
export function targetList(target: Element): string {
  const at = target.getAttribute('data-at') ?? target.getAttribute('data-block-key');
  // A sidebar profile's block names the profile (backlog item 821).
  if (at?.startsWith('profile:')) return at;
  return at?.startsWith('list:') ? at.slice(5) : (target.getAttribute('data-group') ?? '').slice(6);
}

/**
 * Lets a surface's rows be dragged.
 *
 * @param surface - The To-dos view's surface
 * @param hooks - What the view decides
 * @returns Lets go of the surface, ending any drag; and swallows the click a key's release is
 *   about to make, as the keyup of a Space that dropped a row held by the keyboard
 */
export function attachDrag(
  surface: HTMLElement,
  hooks: DragHooks,
): { readonly detach: () => void; readonly swallow: () => void } {
  let gesture: Gesture | undefined;
  /** A drag just ended on this pointer: the click its release makes opens nothing. */
  let swallow = false;
  /** The waits for releases still to come, each of a drag put back while its pointer was down. */
  const releases = new Set<() => void>();
  const root = surface.getRootNode() as ShadowRoot | Document;

  const marked = (name: string) => [...surface.querySelectorAll<HTMLElement>(`[${name}]`)];
  const unmark = () => {
    for (const each of marked('data-drop')) each.removeAttribute('data-drop');
    for (const each of marked('data-drop-over')) each.removeAttribute('data-drop-over');
  };

  /** What lies under the pointer: a list that takes the row, or a place in its run. */
  const aim = (g: Gesture): Drop | undefined => {
    const under = root.elementFromPoint?.(g.x, g.y);
    const target = under?.closest?.(hooks.targets);
    const listId = target && surface.contains(target) ? targetList(target) : undefined;
    if (listId !== undefined && listId !== g.source.listId) {
      return g.source.lists.has(listId) ? { kind: 'list', listId } : undefined;
    }
    const run = g.source.run;
    if (!run) return undefined;
    // A list's add row and the copies it sent sit in its group after the rows (backlog item 848):
    // neither is a place to drop.
    if (under?.closest?.('.todo-add-row, .todo-pending')) return undefined;
    const box = run.container.getBoundingClientRect();
    const first = run.rows[0].getBoundingClientRect();
    const last = run.rows[run.rows.length - 1].getBoundingClientRect();
    // Only where the run can be seen: rows scrolled out of the pane are not somewhere to drop.
    const pane = surface.querySelector(hooks.scroller)?.getBoundingClientRect();
    const top = Math.max(Math.min(box.top, first.top) - first.height / 2, pane?.top ?? -Infinity);
    const bottom = Math.min(
      Math.max(box.bottom, last.bottom) + last.height / 2,
      pane?.bottom ?? Infinity,
    );
    if (g.x < box.left || g.x > box.right || g.y < top || g.y > bottom) return undefined;
    const middles = run.rows
      .filter((row) => row !== g.row)
      .map((row) => {
        const rect = row.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
    return { kind: 'place', at: landing(middles, g.y) };
  };

  /** Marks where the row would land, and moves its copy to the pointer. */
  const show = (g: Gesture) => {
    if (hooks.current && !hooks.current(g.source)) {
      end(false, false);
      return;
    }
    if (g.ghost && g.grip && g.origin) {
      g.ghost.style.transform = `translate(${g.x - g.grip.x - g.origin.x}px, ${g.y - g.grip.y - g.origin.y}px)`;
    }
    g.drop = aim(g);
    unmark();
    if (g.drop?.kind === 'list') {
      const listId = g.drop.listId;
      for (const target of surface.querySelectorAll<HTMLElement>(hooks.targets)) {
        if (targetList(target) === listId) target.setAttribute('data-drop-over', '');
      }
    } else if (g.drop?.kind === 'place' && g.source.run) {
      const others = g.source.run.rows.filter((row) => row !== g.row);
      const at = g.drop.at;
      if (at < others.length) others[at].setAttribute('data-drop', 'before');
      else others[others.length - 1]?.setAttribute('data-drop', 'after');
    }
  };

  /** Scrolls the rows while the pointer is near their scroller's top or bottom, a frame at a time. */
  const tick = () => {
    const g = gesture;
    if (!g?.lifted) return;
    if (!g.row.isConnected || !g.body.isConnected) {
      end(false, false);
      return;
    }
    const pane = surface.querySelector<HTMLElement>(hooks.scroller);
    if (pane) {
      const box = pane.getBoundingClientRect();
      const speed = g.x >= box.left && g.x <= box.right ? edgeSpeed(g.y, box.top, box.bottom) : 0;
      if (speed !== 0) {
        pane.scrollTop += speed;
        show(g);
      }
    }
    g.frame = requestAnimationFrame(tick);
  };

  /** The row lifts: its copy appears under the pointer and the marks begin. */
  const lift = (g: Gesture) => {
    if (!g.row.isConnected) {
      end(false, false);
      return;
    }
    g.lifted = true;
    clearTimeout(g.timer);
    try {
      g.body.setPointerCapture(g.pointerId);
    } catch {
      // A pointer the browser no longer tracks: the drag follows it anyway while it can.
    }
    const rect = g.row.getBoundingClientRect();
    g.grip = { x: g.x0 - rect.left, y: g.y0 - rect.top };
    // The copy in rows of its own, so the rules that lay a surface's rows out reach it as well.
    const copy = g.row.cloneNode(true) as HTMLElement;
    for (const each of [copy, ...copy.querySelectorAll('[id]')]) each.removeAttribute('id');
    copy.removeAttribute('data-key');
    const ghost = document.createElement('div');
    ghost.className = 'todo-rows todo-drag-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.setAttribute('inert', '');
    ghost.append(copy);
    ghost.style.inlineSize = `${rect.width}px`;
    surface.appendChild(ghost);
    // Where a fixed box's origin is: the viewport's, unless an ancestor's transform makes its own.
    const placed = ghost.getBoundingClientRect();
    g.origin = { x: placed.left, y: placed.top };
    g.ghost = ghost;
    g.row.setAttribute('data-dragging', '');
    surface.setAttribute('data-drag', '');
    if (g.touch) {
      unselect();
      navigator.vibrate?.(10);
    }
    hooks.moved?.(true);
    show(g);
    g.frame = requestAnimationFrame(tick);
  };

  /**
   * The press ends: dropped where the pointer let go, or put back.
   *
   * @param dropped - Whether it was let go, rather than canceled
   * @param released - Whether the pointer itself ended it, let go or canceled by the browser;
   *   otherwise it is still down, and its release, whenever it comes, opens nothing
   */
  function end(dropped: boolean, released = true): void {
    const g = gesture;
    if (!g) return;
    gesture = undefined;
    clearTimeout(g.timer);
    if (g.frame !== undefined) cancelAnimationFrame(g.frame);
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', cancel, true);
    removeEventListener('keydown', escape, true);
    g.body.removeEventListener('lostpointercapture', lost);
    if (g.touch) {
      surface.removeAttribute('data-press');
      for (const each of [root, document]) {
        each.removeEventListener('selectstart', unselectable, true);
      }
    }
    if (!g.lifted) return;
    if (!released) {
      try {
        if (g.body.hasPointerCapture?.(g.pointerId)) g.body.releasePointerCapture(g.pointerId);
      } catch {
        // A pointer the browser no longer tracks holds nothing.
      }
      swallowRelease(g.pointerId);
    }
    g.ghost?.remove();
    g.row.removeAttribute('data-dragging');
    surface.removeAttribute('data-drag');
    unmark();
    if (g.touch) unselect();
    // Its release clicks what it was pressed on, which would open the row's details.
    if (released) swallowClick();
    hooks.moved?.(false);
    if (dropped && g.drop && g.row.isConnected && (!hooks.current || hooks.current(g.source))) {
      hooks.drop(g.source, g.drop);
    }
  }

  const move = (ev: PointerEvent) => {
    const g = gesture;
    if (!g || ev.pointerId !== g.pointerId) return;
    g.x = ev.clientX;
    g.y = ev.clientY;
    const traveled = Math.hypot(g.x - g.x0, g.y - g.y0);
    if (!g.lifted) {
      if (g.touch) {
        // A finger that moves before the hold scrolls, as it always did.
        if (traveled > TOUCH_SLOP) end(false);
        return;
      }
      if (traveled < SLOP) return;
      lift(g);
      return;
    }
    ev.preventDefault();
    show(g);
  };
  const up = (ev: PointerEvent) => {
    if (gesture && ev.pointerId === gesture.pointerId) end(true);
  };
  const cancel = (ev: PointerEvent) => {
    if (gesture && ev.pointerId === gesture.pointerId) end(false);
  };
  const lost = (ev: PointerEvent) => {
    if (gesture?.lifted && ev.pointerId === gesture.pointerId) end(false, false);
  };
  const escape = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape' || !gesture?.lifted) return;
    ev.preventDefault();
    ev.stopPropagation();
    end(false, false);
  };

  const down = (ev: PointerEvent) => {
    if (gesture || !ev.isPrimary || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const body = (ev.target as Element | null)?.closest?.<HTMLElement>('.todo-body');
    const row = body?.closest<HTMLElement>('[data-key]');
    if (!body || !row || !surface.contains(row) || ev.ctrlKey || ev.metaKey) return;
    const source = hooks.source(row);
    if (!source) return;
    const touch = ev.pointerType === 'touch';
    const g: Gesture = {
      pointerId: ev.pointerId,
      touch,
      body,
      row,
      source,
      x0: ev.clientX,
      y0: ev.clientY,
      x: ev.clientX,
      y: ev.clientY,
      lifted: false,
    };
    gesture = g;
    if (touch) {
      // A finger held on the row lifts it: nothing on the page is selected meanwhile, which
      // WebKit on iOS would at the same moment, or after it, wherever the finger goes (backlog
      // item 606). A finger that moves off to scroll ends this.
      surface.setAttribute('data-press', '');
      // `selectstart` does not leave the shadow root a selection starts in.
      for (const each of [root, document]) each.addEventListener('selectstart', unselectable, true);
      g.timer = setTimeout(() => gesture === g && lift(g), HOLD_MS);
    }
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', cancel, true);
    addEventListener('keydown', escape, true);
    body.addEventListener('lostpointercapture', lost);
  };

  // Registered before any touch starts, so the browser waits for it and a lifted row's finger
  // moves the row rather than the page.
  const still = (ev: TouchEvent) => {
    if (gesture?.lifted && ev.cancelable) ev.preventDefault();
  };
  // A held finger opens no context menu: Android's long press, or a callout.
  const menu = (ev: Event) => {
    if (gesture?.touch) ev.preventDefault();
  };
  /** A selection a held finger would start, refused while it holds a row. */
  const unselectable = (ev: Event) => {
    if (gesture?.touch) ev.preventDefault();
  };
  /** Takes away a selection a held finger made before the card could refuse it. */
  const unselect = () => {
    const selection = document.getSelection();
    if (selection && selection.rangeCount) selection.removeAllRanges();
  };
  /** The next click, made by the release under way, opens nothing. */
  function swallowClick(): void {
    swallow = true;
    setTimeout(() => (swallow = false));
  }

  /**
   * A drag put back while its pointer is still down: the click its release makes, whenever that
   * comes, opens nothing either.
   *
   * @param pointerId - The pointer
   */
  function swallowRelease(pointerId: number): void {
    const stop = () => {
      releases.delete(stop);
      removeEventListener('pointerup', release, true);
      removeEventListener('pointercancel', release, true);
    };
    const release = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop();
      if (ev.type === 'pointerup') swallowClick();
    };
    releases.add(stop);
    addEventListener('pointerup', release, true);
    addEventListener('pointercancel', release, true);
  }
  const click = (ev: Event) => {
    if (!swallow) return;
    swallow = false;
    ev.preventDefault();
    ev.stopPropagation();
  };

  surface.addEventListener('pointerdown', down);
  surface.addEventListener('touchmove', still, { passive: false });
  surface.addEventListener('contextmenu', menu);
  surface.addEventListener('click', click, true);
  return {
    detach: () => {
      // The surface goes, its rows with it: nothing is left to swallow a release for.
      end(false);
      for (const stop of [...releases]) stop();
      surface.removeEventListener('pointerdown', down);
      surface.removeEventListener('touchmove', still);
      surface.removeEventListener('contextmenu', menu);
      surface.removeEventListener('click', click, true);
    },
    swallow: swallowClick,
  };
}
