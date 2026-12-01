/**
 * Rows that leave and arrive in a to-do surface's rows, played out instead of jumping (backlog item
 * 459): a row that left stays in its place a moment, fades, then closes its gap; a row that arrived
 * opens its room and fades in. Both change the room the rows take, so everything after them, a
 * Completed fold's heading, a later section, a list card's edge, moves with them by layout and
 * nothing jumps or overlaps for a frame. A whole block that left or arrived with them, a section, a
 * fold's rows, an "All done" line, does the same.
 *
 * Before a surface draws again, its rows are noted by structure alone: what is there, and where each
 * sat among its siblings. No layout is read then. After the draw, a row no longer there is put back
 * where it sat, inert and out of every query the surface makes, and only then is anything measured.
 * Nothing plays where the system asks for less motion, on a surface nothing is laid out for, right
 * after the surface was made, across a change of pane, mode or measurement the surface says it made,
 * or when too much changed at once.
 */

/** How long a row that left takes to fade. */
export const LEAVE_MS = 150;
/** How long a gap takes to close or open. */
export const GLIDE_MS = 280;
/** When a gap starts closing after its row starts to fade, and room opens where both happen. */
export const GLIDE_DELAY_MS = 120;
/** How long a row that arrived takes to fade in. */
export const ARRIVE_MS = 200;
/** When it starts to, after its room starts opening. */
export const ARRIVE_DELAY_MS = 80;
/** The glide's curve, the popovers' opening one: fast out of the start, no overshoot. */
export const GLIDE_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';
/** The most blocks one draw plays; past it, the surface simply draws. */
export const MOST_BLOCKS = 12;
/** How long a new surface fills itself before its rows move. */
export const MOUNT_QUIET_MS = 600;
/**
 * How long past its end a copy waits for its animation to say it finished before it goes anyway:
 * generous, so a slow device's late frames never cut one short.
 */
export const LATE_MS = 1_000;

/** What a surface's rows are made of, each a block that can leave or arrive. */
const ITEMS =
  '[data-key], [data-slot], .todo-pending-row, .todo-empty, .todo-more, .todo-sb-more, .todo-sb-status, .todo-hairline, .todo-fold-row';
/** Where an item is not one: a block on its way out, a probe, a drag's copy, a menu. */
const OUTSIDE = '[data-motion], [data-measure], .todo-sb-probes, .todo-drag-ghost, dialog';
/** What a block that left keeps none of, so nothing finds it by them. */
const NAMES = [
  'id',
  'data-key',
  'data-slot',
  'data-group',
  'data-block-key',
  'data-at',
  'data-list',
];

/**
 * Whether motion plays: the browser can animate and can make an element inert, which is what keeps
 * a copy on its way out out of reach (Safari before 15.5 and Chromium before 102 cannot), and the
 * system does not ask for less motion.
 *
 * @returns Whether it does
 */
export function motionAllowed(): boolean {
  return (
    typeof Element.prototype.animate === 'function' &&
    'inert' in HTMLElement.prototype &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Whether an element is on its way out: a copy, or inside one. A surface's own queries by class
 * pass over it with this.
 *
 * @param element - The element
 * @returns Whether it is
 */
export function leaving(element: Element | null): boolean {
  return !!element?.closest('[data-motion]');
}

/**
 * Takes an element the surface no longer draws out of reach and out of every query the surfaces
 * make, while it plays its way out: inert, hidden from assistive technology, and without the ids
 * and the names the surfaces find their rows, groups and choices by.
 *
 * @param element - The element
 */
export function retire(element: Element): void {
  element.setAttribute('data-motion', 'leave');
  element.setAttribute('aria-hidden', 'true');
  (element as HTMLElement).inert = true;
  for (const each of [element, ...element.querySelectorAll('*')]) {
    for (const name of NAMES) each.removeAttribute(name);
  }
}

/** Where a block sat before the draw. */
interface Place {
  readonly parent: Node;
  readonly index: number;
}

/** What a surface's rows were before it drew. */
interface Snapshot {
  readonly items: readonly Element[];
  /** Every element under the root then. */
  readonly known: WeakSet<Element>;
  /** Each item and each of its ancestors, with where it sat. */
  readonly places: Map<Element, Place>;
  /** The child nodes of each parent those sat in, in order. */
  readonly siblings: Map<Node, readonly Node[]>;
  /** Loading spinners then: one coming or going is a load, not a change. */
  readonly spinners: readonly Element[];
}

/** A block's box, read once, which its motion starts or ends at. */
interface Box {
  readonly height: string;
  readonly paddingTop: string;
  readonly paddingBottom: string;
  readonly borderTopWidth: string;
  readonly borderBottomWidth: string;
  readonly marginTop: string;
  readonly marginBottom: string;
}

/** The motion of one surface's rows. */
export interface RowMotion {
  /** Notes the rows under a root, before the surface draws again. */
  before(root: Element | null): void;
  /** Plays what changed under it, once the surface has drawn. */
  after(root: Element | null): void;
  /** Plays nothing on the next draw: a new pane, mode or measurement, not a change in one. */
  skip(): void;
  /**
   * Whether a pointer's press on an element may have missed: the element is moving, as a block
   * arriving holds it or one before it is closing or opening its room. A press from the keyboard or
   * assistive technology, a click whose `detail` is 0, lands on the focused control wherever it is
   * drawn, so it never is.
   */
  moving(element: Element | null, ev: MouseEvent): boolean;
  /** Ends everything playing and forgets the root. */
  dispose(): void;
}

/**
 * Makes the motion of one surface's rows.
 *
 * @param quiet - Whether nothing should play now, as while the card is edited
 * @returns The motion
 */
export function createRowMotion(quiet: () => boolean = () => false): RowMotion {
  let snapshot: Snapshot | undefined;
  let skipping = false;
  let lastRoot: Element | null = null;
  let quietUntil = 0;
  /**
   * What plays now, each until it ends, blocks leaving and arriving, with the play that started
   * it: an earlier play's end, canceled by a later one, must not end the later one.
   */
  const playing = new Map<Element, { readonly until: number; readonly play: object }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  /** The animations this motion started on each element, which a later one replaces. */
  const started = new WeakMap<Element, Animation[]>();

  const items = (root: Element): Element[] =>
    [...root.querySelectorAll(ITEMS)].filter((each) => !each.closest(OUTSIDE));

  const own = (element: Element, animations: Animation[]) => {
    started.set(element, [...(started.get(element) ?? []), ...animations]);
  };

  const cancelOwn = (element: Element) => {
    for (const animation of started.get(element) ?? []) animation.cancel();
    started.delete(element);
  };

  /**
   * Holds an element as playing.
   *
   * @param element - The element
   * @param ms - For how long
   * @returns The play, which only its own end lets go of
   */
  const hold = (element: Element, ms: number): object => {
    const play = {};
    playing.set(element, { until: Date.now() + ms, play });
    return play;
  };

  /**
   * Lets go of an element once a play has ended, unless a later one holds it now.
   *
   * @param element - The element
   * @param play - The play that ended
   */
  const ended = (element: Element, play: object) => {
    if (playing.get(element)?.play !== play) return;
    playing.delete(element);
    started.delete(element);
  };

  /** Forgets what has stopped playing or left the page, so nothing holds a gone row. */
  const prune = () => {
    const time = Date.now();
    for (const [block, { until }] of [...playing]) {
      if (until <= time || !block.isConnected) playing.delete(block);
    }
  };

  /**
   * Whether a change of height in one block moves an element after it now. Where the nearest
   * element holding both stacks its children, as blocks or a column, everything after the block
   * moves. Where it is a grid or a row, its children may stand side by side: a card beside the one
   * holding the block never moves, and a card below it moves only while that one sets the height of
   * their row, its own content reaching its bottom, as on a board narrow enough to stack its list
   * cards. A taller card beside it holds the row still, stretching it.
   *
   * @param block - The block that changes height
   * @param element - The element
   * @returns Whether it moves
   */
  const follows = (block: Element, element: Element): boolean => {
    if (!(block.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
    for (
      let holder: Element = block, at = block.parentElement;
      at;
      holder = at, at = at.parentElement
    ) {
      if (!at.contains(element)) continue;
      const style = getComputedStyle(at);
      const stacked =
        !style.display.endsWith('grid') &&
        !(style.display.endsWith('flex') && !style.flexDirection.startsWith('column'));
      if (stacked) return true;
      let cell = element;
      while (cell.parentElement && cell.parentElement !== at) cell = cell.parentElement;
      const held = holder.getBoundingClientRect();
      if (cell.getBoundingClientRect().top < held.bottom - 1) return false;
      const own = getComputedStyle(holder);
      const content =
        Math.max(
          held.top,
          ...[...holder.children].map((each) => each.getBoundingClientRect().bottom),
        ) +
        (parseFloat(own.paddingBottom) || 0) +
        (parseFloat(own.borderBottomWidth) || 0);
      return held.bottom - content < 1.5;
    }
    return false;
  };

  /** Takes a block that left out of the page, once it has played. */
  const drop = (ghost: Element) => {
    cancelOwn(ghost);
    playing.delete(ghost);
    ghost.remove();
  };

  /**
   * Reads a block's box as it is painted now.
   *
   * @param element - The block
   * @param height - Its border box's height, read with the rest
   * @returns The box
   */
  const boxOf = (element: Element, height: number): Box => {
    const style = getComputedStyle(element);
    const px = (value: string) => parseFloat(value) || 0;
    const inner =
      style.boxSizing === 'border-box'
        ? height
        : height -
          px(style.paddingTop) -
          px(style.paddingBottom) -
          px(style.borderTopWidth) -
          px(style.borderBottomWidth);
    return {
      height: `${Math.max(0, inner)}px`,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      borderTopWidth: style.borderTopWidth,
      borderBottomWidth: style.borderBottomWidth,
      marginTop: style.marginTop,
      marginBottom: style.marginBottom,
    };
  };

  /**
   * The box a block takes no room in: its gap to the next block taken back as well, where its
   * parent spaces its children by a gap of its own.
   *
   * @param element - The block
   * @returns The box
   */
  const noRoom = (element: Element): Keyframe => {
    const parent = element.parentElement;
    const style = parent ? getComputedStyle(parent) : undefined;
    const gap = style && style.display.endsWith('flex') ? parseFloat(style.rowGap) || 0 : 0;
    const neighbor = (start: Element | null, step: (at: Element) => Element | null) => {
      for (let at = start; at; at = step(at)) if (!at.hasAttribute('data-motion')) return true;
      return false;
    };
    const after = neighbor(element.nextElementSibling, (at) => at.nextElementSibling);
    const before = neighbor(element.previousElementSibling, (at) => at.previousElementSibling);
    return {
      height: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      marginTop: gap && !after && before ? `${-gap}px` : '0px',
      marginBottom: gap && after ? `${-gap}px` : '0px',
    };
  };

  /** The keyframes a block's room plays through, clipped to its box and free of its least height. */
  const roomFrames = (from: Keyframe, to: Keyframe): Keyframe[] => [
    { ...from, minHeight: '0px', clipPath: 'inset(0px)' },
    { ...to, minHeight: '0px', clipPath: 'inset(0px)' },
  ];

  /**
   * Puts a block that left back where it sat, out of every query and out of reach.
   *
   * @param ghost - The block
   * @param place - Where it sat
   * @param was - The snapshot
   */
  const putBack = (ghost: Element, place: Place, was: Snapshot) => {
    const nodes = was.siblings.get(place.parent) ?? [];
    const parent = place.parent;
    let next: Node | null = null;
    for (let at = place.index + 1; at < nodes.length && !next; at += 1) {
      if (nodes[at].parentNode === parent) next = nodes[at];
    }
    if (!next) {
      let previous: Node | null = null;
      for (let at = place.index - 1; at >= 0 && !previous; at -= 1) {
        if (nodes[at].parentNode === parent) previous = nodes[at];
      }
      next = previous ? previous.nextSibling : parent.firstChild;
    }
    parent.insertBefore(ghost, next);
    retire(ghost);
    Object.assign((ghost as HTMLElement).style, { pointerEvents: 'none', overflow: 'hidden' });
  };

  /** The title a single row block shows, which tells a pending row from the one that replaced it. */
  const titleOf = (element: Element): string | undefined => {
    const titles = element.querySelectorAll('.todo-title');
    return titles.length === 1 ? (titles[0].textContent ?? '').trim() : undefined;
  };

  /** Plays one draw's changes. */
  const play = (root: Element, was: Snapshot) => {
    const now = items(root);
    const spinners = [...root.querySelectorAll('.todo-spinner')];
    // A list loading or loaded draws its rows at once, as everything does when the surface is new.
    if (
      was.spinners.some((spinner) => !spinner.isConnected) ||
      spinners.some((spinner) => !was.known.has(spinner))
    ) {
      return;
    }
    // A block that left: the outermost element that went with an item, which sat in one still here.
    const leaving = new Map<Element, Place>();
    for (const item of was.items) {
      if (item.isConnected && root.contains(item)) continue;
      let block = item;
      let place = was.places.get(block);
      while (
        place &&
        place.parent !== root &&
        !(place.parent.isConnected && root.contains(place.parent))
      ) {
        block = place.parent as Element;
        place = was.places.get(block);
      }
      if (place && block.parentNode !== place.parent && !block.isConnected)
        leaving.set(block, place);
    }
    // A block that arrived: the outermost new element holding an item, in one that was here.
    const arriving = new Set<Element>();
    for (const item of now) {
      if (was.known.has(item)) continue;
      let block = item;
      while (
        block.parentElement &&
        block.parentElement !== root &&
        !was.known.has(block.parentElement)
      ) {
        block = block.parentElement;
      }
      arriving.add(block);
    }
    if (!leaving.size && !arriving.size) return;
    if (leaving.size + arriving.size > MOST_BLOCKS) return;
    const area = root.getBoundingClientRect();
    if (area.width < 1 || area.height < 1) return;

    // Grid cells are placed by the grid, not by their room: they come and go as drawn.
    const stacked = (parent: Node | null) =>
      parent instanceof Element && !getComputedStyle(parent).display.endsWith('grid');
    const ghosts = [...leaving]
      .filter(([, place]) => stacked(place.parent))
      .sort(([, a], [, b]) => a.index - b.index);
    for (const [ghost, place] of ghosts) putBack(ghost, place, was);
    const arrivals = [...arriving].filter((block) => stacked(block.parentNode));

    // Read together, once: each block's box as painted, a ghost's with what it was playing.
    const read = new Map<Element, { rect: DOMRect; box: Box; opacity: number; growing: boolean }>();
    for (const block of [...ghosts.map(([ghost]) => ghost), ...arrivals]) {
      const rect = block.getBoundingClientRect();
      read.set(block, {
        rect,
        box: boxOf(block, rect.height),
        opacity: parseFloat(getComputedStyle(block).opacity) || 0,
        // Still opening its room: a pending row Home Assistant answered for at once.
        growing: started.has(block),
      });
    }
    for (const [ghost] of ghosts) cancelOwn(ghost);

    // A row that took the place of one that left, in the same room: a pending row turned real, a
    // slot's placeholder. Of one title, nothing moves, or, where the one that left was still
    // opening its room, the new one opens the rest of it; else the two cross-fade there.
    const replaced = new Set<Element>();
    const stays = new Set<Element>();
    for (const [ghost] of ghosts) {
      const was = read.get(ghost)!;
      const g = was.rect;
      if (g.height < 1) continue;
      const taken = arrivals.find((arrival) => {
        if (stays.has(arrival)) return false;
        const a = read.get(arrival)!.rect;
        return (
          Math.abs(a.left - g.left) < 1.5 &&
          Math.abs(a.width - g.width) < 2 &&
          (Math.abs(a.height - g.height) <= 2 || (was.growing && g.height < a.height)) &&
          (Math.abs(g.bottom - a.top) < 1.5 || Math.abs(a.bottom - g.top) < 1.5)
        );
      });
      if (!taken) continue;
      replaced.add(ghost);
      stays.add(taken);
      const title = titleOf(ghost);
      if (title !== undefined && title === titleOf(taken)) {
        drop(ghost);
        const now = read.get(taken)!;
        if (now.rect.height - g.height < 1) continue;
        // The rest of the room the pending row was opening, from where it stood.
        const left = GLIDE_MS * (1 - g.height / now.rect.height);
        const open = taken.animate(roomFrames({ ...was.box }, { ...now.box }), {
          duration: left,
          easing: GLIDE_EASING,
        });
        const fade = taken.animate([{ opacity: was.opacity }, { opacity: 1 }], {
          duration: left,
          easing: 'ease-out',
        });
        own(taken, [open, fade]);
        const play = hold(taken, left);
        void Promise.allSettled([open.finished, fade.finished]).then(() => ended(taken, play));
        continue;
      }
      const style = (ghost as HTMLElement).style;
      if (read.get(taken)!.rect.top < g.top) style.marginTop = `${-g.height}px`;
      else style.marginBottom = `${-g.height}px`;
      const out = ghost.animate([{ opacity: read.get(ghost)!.opacity }, { opacity: 0 }], {
        duration: LEAVE_MS,
        easing: 'ease-out',
        fill: 'forwards',
      });
      own(ghost, [out]);
      hold(ghost, LEAVE_MS);
      out.finished.then(
        () => drop(ghost),
        () => undefined,
      );
      const fadeIn = taken.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: LEAVE_MS,
        easing: 'ease-out',
      });
      own(taken, [fadeIn]);
      const play = hold(taken, LEAVE_MS);
      fadeIn.finished.then(
        () => ended(taken, play),
        () => ended(taken, play),
      );
    }

    const closing = ghosts.filter(([ghost]) => !replaced.has(ghost));
    for (const [ghost] of closing) {
      const { box, opacity } = read.get(ghost)!;
      const fade = ghost.animate([{ opacity }, { opacity: 0 }], {
        duration: LEAVE_MS,
        easing: 'ease-out',
        fill: 'forwards',
      });
      const close = ghost.animate(roomFrames({ ...box }, noRoom(ghost)), {
        duration: GLIDE_MS,
        delay: GLIDE_DELAY_MS,
        easing: GLIDE_EASING,
        fill: 'both',
      });
      own(ghost, [fade, close]);
      hold(ghost, GLIDE_DELAY_MS + GLIDE_MS);
      close.finished.then(
        () => drop(ghost),
        () => undefined,
      );
    }

    const roomDelay = closing.length ? GLIDE_DELAY_MS : 0;
    for (const arrival of arrivals) {
      if (stays.has(arrival)) continue;
      const { box } = read.get(arrival)!;
      if (parseFloat(box.height) < 1 && !read.get(arrival)!.rect.height) continue;
      cancelOwn(arrival);
      const open = arrival.animate(roomFrames(noRoom(arrival), { ...box }), {
        duration: GLIDE_MS,
        delay: roomDelay,
        easing: GLIDE_EASING,
        fill: 'backwards',
      });
      const fade = arrival.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: ARRIVE_MS,
        delay: roomDelay + ARRIVE_DELAY_MS,
        easing: 'ease-out',
        fill: 'backwards',
      });
      own(arrival, [open, fade]);
      const play = hold(arrival, roomDelay + Math.max(GLIDE_MS, ARRIVE_DELAY_MS + ARRIVE_MS));
      void Promise.allSettled([open.finished, fade.finished]).then(() => ended(arrival, play));
    }

    // However an animation ends, or fails to, what left is gone once it would have.
    if (closing.length || replaced.size) {
      const timer = setTimeout(
        () => {
          timers.delete(timer);
          for (const [ghost] of ghosts) if (ghost.isConnected) drop(ghost);
        },
        GLIDE_DELAY_MS + GLIDE_MS + LATE_MS,
      );
      timers.add(timer);
    }
  };

  return {
    skip() {
      skipping = true;
    },

    before(root) {
      snapshot = undefined;
      if (!root || quiet() || !motionAllowed()) return;
      const found = items(root);
      const known = new WeakSet<Element>([root, ...root.querySelectorAll('*')]);
      const places = new Map<Element, Place>();
      const siblings = new Map<Node, readonly Node[]>();
      for (const item of found) {
        for (let at: Element | null = item; at && at !== root; at = at.parentElement) {
          if (places.has(at)) break;
          const parent = at.parentNode;
          if (!parent) break;
          let nodes = siblings.get(parent);
          if (!nodes) siblings.set(parent, (nodes = [...parent.childNodes]));
          places.set(at, { parent, index: nodes.indexOf(at) });
        }
      }
      snapshot = {
        items: found,
        known,
        places,
        siblings,
        spinners: [...root.querySelectorAll('.todo-spinner')],
      };
    },

    after(root) {
      const was = snapshot;
      snapshot = undefined;
      prune();
      if (skipping) {
        skipping = false;
        lastRoot = root;
        return;
      }
      if (root !== lastRoot) {
        lastRoot = root;
        quietUntil = Date.now() + MOUNT_QUIET_MS;
        return;
      }
      if (!root || !was || Date.now() < quietUntil || quiet() || !motionAllowed()) return;
      // A row lifted or held by the keyboard keeps everything where it is.
      if (root.closest('[data-drag]') || root.querySelector('[data-grabbed]')) return;
      play(root, was);
    },

    moving(element, ev) {
      prune();
      if (!element || ev.detail === 0) return false;
      for (const block of playing.keys()) {
        if (block.contains(element) || follows(block, element)) return true;
      }
      return false;
    },

    dispose() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const block of [...playing.keys()]) {
        if (block.hasAttribute('data-motion')) drop(block);
        else cancelOwn(block);
      }
      playing.clear();
      snapshot = undefined;
      lastRoot = null;
    },
  };
}
