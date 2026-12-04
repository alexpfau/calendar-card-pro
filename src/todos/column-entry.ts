/**
 * Today's overdue entry on a Columns day's header (backlog items 493 and 632): after the date's
 * line, where Grid puts its own, so it reads as that day's and never the next day's.
 *
 * The entry is a part of its own after the header and its rule, so its coming and going replaces
 * nothing of the header, a focused add button included, and it is never a button inside one. The
 * header's date line is read off the page after each update, as Grid's is (`date-line.ts`): the
 * entry goes a gap after the line's last part, the day's weather, where one is drawn, giving way
 * to it, else on a second line under the date, which the header keeps room for (todo styles). The
 * entry takes its offsets as `--calendar-card-todo-entry-inline` and `--calendar-card-todo-entry-block`
 * and says which place it took in `data-todo-place`. Until it is measured it stands under the
 * date, where it overlaps nothing.
 */

import { MARK_GAP, layoutScale, onDateLine } from './date-line';
import type { Session } from './session';

/** The entries Columns draws on its days' headers. */
const ENTRIES = '.column-grid > .day-column > .todo-entry-date';

/** What is watched for one card, and what it has written on the page. */
interface ColumnEntryState {
  observer?: ResizeObserver;
  observed: Set<Element>;
  sizes: WeakMap<Element, string>;
  /** A measurement waiting for the next frame. */
  frame?: number;
  /** Stops listening for fonts that load, which change a date's width and no size observed. */
  fonts?: () => void;
  /** The dates that keep room at their end for the entry. */
  roomed: Set<HTMLElement>;
}

/** Columns' overdue entry, for one runtime. */
export interface ColumnEntryParts {
  /** After the card's update: where each day's entry goes, read off the page. */
  measure(session: Session): void;
}

/**
 * Columns' overdue entry, for one runtime.
 *
 * @returns The parts
 */
export function createColumnEntry(): ColumnEntryParts {
  const states = new WeakMap<Session, ColumnEntryState>();

  const stateOf = (session: Session): ColumnEntryState => {
    let state = states.get(session);
    if (!state) {
      state = { observed: new Set(), sizes: new WeakMap(), roomed: new Set() };
      states.set(session, state);
      session.onRelease(() => stop(state!));
    }
    return state;
  };

  /** Lets go of a card's observer, and gives back every date's room. */
  const stop = (state: ColumnEntryState) => {
    if (state.frame !== undefined) cancelAnimationFrame(state.frame);
    state.frame = undefined;
    state.fonts?.();
    state.fonts = undefined;
    state.observer?.disconnect();
    state.observer = undefined;
    state.observed.clear();
    state.sizes = new WeakMap();
    giveBack(state, new Set());
  };

  /** Takes the room kept for the entry from every date but these. */
  const giveBack = (state: ColumnEntryState, keep: ReadonlySet<HTMLElement>) => {
    for (const date of state.roomed) {
      if (keep.has(date)) continue;
      date.style.removeProperty('padding-inline-end');
      date.removeAttribute('data-todo-room');
      state.roomed.delete(date);
    }
  };

  /** Measures in the next frame, once however often it is asked. */
  const later = (session: Session, state: ColumnEntryState) => {
    if (state.frame !== undefined) return;
    state.frame = requestAnimationFrame(() => {
      state.frame = undefined;
      measure(session);
    });
  };

  /**
   * Measures again once fonts load: a font that lands widens a date without changing a size the
   * observer watches, and the entry after it would overlap it.
   *
   * @returns Stops listening
   */
  const watchFonts = (session: Session, state: ColumnEntryState): (() => void) => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (!fonts) return () => {};
    // `ready` is a promise, which nothing cancels: a late one finds the listener stopped.
    let active = true;
    const loaded = () => {
      if (active) later(session, state);
    };
    void fonts.ready?.then(loaded);
    fonts.addEventListener?.('loadingdone', loaded);
    return () => {
      active = false;
      fonts.removeEventListener?.('loadingdone', loaded);
    };
  };

  /** Watches what a measurement read, so a size that changes is measured again. */
  const observe = (session: Session, state: ColumnEntryState, elements: readonly Element[]) => {
    if (typeof ResizeObserver === 'undefined') return;
    const wanted = new Set(elements);
    for (const element of state.observed) {
      if (!wanted.has(element)) {
        state.observer?.unobserve(element);
        state.observed.delete(element);
        state.sizes.delete(element);
      }
    }
    if (wanted.size === 0) {
      stop(state);
      return;
    }
    state.observer ??= new ResizeObserver((entries) => {
      // An element's first report, which comes as it is first watched, is its size to compare
      // with: the measurement that began watching it has just read it.
      let moved = false;
      for (const entry of entries) {
        const size = `${entry.contentRect.width}x${entry.contentRect.height}`;
        if (state.sizes.get(entry.target) !== size) moved = true;
        state.sizes.set(entry.target, size);
      }
      // In the next frame, never inside this delivery: the writes a measurement makes change sizes
      // this observer watches, which the browser reports as a loop it could not finish.
      if (moved) later(session, state);
    });
    for (const element of wanted) {
      if (state.observed.has(element)) continue;
      state.observed.add(element);
      state.observer.observe(element);
    }
    state.fonts ??= watchFonts(session, state);
  };

  const measure = (session: Session) => {
    const root = session.host.root();
    const entries =
      root && session.host.calendar().view === 'column'
        ? [...root.querySelectorAll<HTMLElement>(ENTRIES)]
        : [];
    const state = entries.length > 0 ? stateOf(session) : states.get(session);
    if (!state) return;
    const watched: Element[] = [];
    const roomed = new Set<HTMLElement>();
    for (const entry of entries) {
      const day = entry.parentElement;
      const header = day?.querySelector<HTMLElement>(':scope > .column-day-header');
      const date = header?.querySelector<HTMLElement>('.column-date-content');
      if (!day || !header || !date) continue;
      // Every box below in layout pixels, whatever transform draws the card scaled.
      const scale = layoutScale(day);
      const laid = (box: DOMRect) =>
        scale === 1
          ? box
          : new DOMRect(box.x / scale, box.y / scale, box.width / scale, box.height / scale);
      watched.push(header, entry, ...entry.children);
      const cell = laid(header.getBoundingClientRect());
      // Nothing is laid out, in a card that is not shown: what it last drew stays until it is.
      if (cell.width <= 0) {
        if (state.roomed.has(date)) roomed.add(date);
        continue;
      }
      // Its width on one line, which a font or a theme can change with nothing redrawn.
      const width = Math.max(laid(entry.getBoundingClientRect()).width, entry.scrollWidth);
      // Its width and a gap on either side, clear of the weather and of the next day: which holds
      // the weather to its track (todo styles), so it truncates there.
      const room = `${Math.ceil(width + 2 * MARK_GAP)}px`;
      if (date.style.getPropertyValue('padding-inline-end') !== room) {
        date.style.setProperty('padding-inline-end', room);
      }
      date.toggleAttribute('data-todo-room', true);
      const found = onDateLine(
        cell,
        date,
        width,
        getComputedStyle(header).direction === 'rtl',
        laid,
      );
      watched.push(...found.parts);
      if (found.place === 'date') {
        roomed.add(date);
        state.roomed.add(date);
      } else {
        // Off the date's line, which keeps no room for it then.
        date.style.removeProperty('padding-inline-end');
        date.removeAttribute('data-todo-room');
      }
      entry.setAttribute('data-todo-place', found.place);
      // Under the date, at the line's start, but never past the room its day has for the entry.
      const inline =
        found.place === 'date'
          ? found.inline
          : Math.min(found.inline, Math.max(0, cell.width - width));
      entry.style.setProperty('--calendar-card-todo-entry-inline', `${inline}px`);
      // On the line, at the line's own bottom, whatever room the header keeps below it.
      if (found.place === 'date') {
        entry.style.setProperty('--calendar-card-todo-entry-block', `${found.block}px`);
      } else {
        entry.style.removeProperty('--calendar-card-todo-entry-block');
      }
    }
    giveBack(state, roomed);
    observe(session, state, watched);
  };

  return { measure };
}
