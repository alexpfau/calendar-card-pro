/**
 * Today's overdue entry in a Columns header: beside the number, as in Grid.
 *
 * The entry is a part of its own after the header and its rule, so its coming and going replaces
 * nothing of the header, a focused add button included, and it is never a button inside one. The
 * date's slot is measured after each update (`date-line.ts`), with a second line below the date
 * when it cannot fit. The
 * entry takes its offsets as `--calendar-card-todo-entry-inline` and `--calendar-card-todo-entry-rise`
 * and says which place it took in `data-todo-place`. Until it is measured it stands under the
 * date, where it overlaps nothing.
 */

import { type DateButton, fitDateButtons, layoutScale, placeDateMark } from './date-line';
import { isAnew, measureSoon, watchSizes } from './rests';
import type { Session } from './session';

/** The entries Columns draws on its days' headers. */
const ENTRIES = '.column-grid > .day-column > .todo-entry-date';

/** What is watched for one card, and what it has written on the page. */
interface ColumnEntryState {
  observer?: ResizeObserver;
  observed: Set<Element>;
  sizes: WeakMap<Element, string>;
  /** A measurement waiting for the next frame. */
  frame?: () => void;
  /** Stops listening for fonts that load, which change a date's width and no size observed. */
  fonts?: () => void;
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
      state = { observed: new Set(), sizes: new WeakMap() };
      states.set(session, state);
      session.onRelease(() => stop(state!));
    }
    return state;
  };

  /** Lets go of a card's observer. */
  const stop = (state: ColumnEntryState) => {
    state.frame?.();
    state.frame = undefined;
    state.fonts?.();
    state.fonts = undefined;
    state.observer?.disconnect();
    state.observer = undefined;
    state.observed.clear();
    state.sizes = new WeakMap();
  };

  /** Writes an entry's property, or takes it away for an empty value, only where it differs. */
  const write = (entry: HTMLElement, name: string, value: string) => {
    if (entry.style.getPropertyValue(name) === value) return;
    if (value === '') entry.style.removeProperty(name);
    else entry.style.setProperty(name, value);
  };

  /** Measures in the next frame, once however often it is asked. */
  const later = (session: Session, state: ColumnEntryState) => {
    if (state.frame !== undefined) return;
    state.frame = measureSoon(session.host.root(), () => {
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
    state.observer ??= watchSizes((entries) => {
      // An element's first report, which comes as it is first watched, is its size to compare
      // with: the measurement that began watching it has just read it.
      let moved = false;
      for (const entry of entries) {
        const size = `${entry.contentRect.width}x${entry.contentRect.height}`;
        if (state.sizes.get(entry.target) !== size || isAnew(entry.target)) moved = true;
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
    const buttons = new Map<Element, DateButton>();
    for (const entry of entries) {
      const day = entry.parentElement;
      const header = day?.querySelector<HTMLElement>('.column-day-header');
      const date = header?.querySelector<HTMLElement>('.column-date-content');
      if (!day || !header || !date) continue;
      // Every box below in layout pixels, whatever transform draws the card scaled.
      const scale = layoutScale(day);
      const laid = (box: DOMRect) =>
        scale === 1
          ? box
          : new DOMRect(box.x / scale, box.y / scale, box.width / scale, box.height / scale);
      watched.push(header, date, entry, ...entry.children);
      const cell = laid(header.getBoundingClientRect());
      // Nothing is laid out, in a card that is not shown: what it last drew stays until it is.
      if (cell.width <= 0) continue;
      // Its width on one line, which a font or a theme can change with nothing redrawn.
      const box = laid(entry.getBoundingClientRect());
      const width = Math.max(box.width, entry.scrollWidth);
      const rtl = getComputedStyle(header).direction === 'rtl';
      const found = placeDateMark(cell, date, width, box.height, rtl, laid);
      watched.push(...found.parts);
      if (found.button !== undefined) buttons.set(date, found.button);
      // Under the date, at the line's start, but never past the room its day has for the entry.
      const inline =
        found.place === 'date'
          ? found.inline
          : Math.min(found.inline, Math.max(0, cell.width - width));
      write(entry, '--calendar-card-todo-entry-inline', `${inline}px`);
      // This offset from the date is independent of the header's fallback padding.
      write(
        entry,
        '--calendar-card-todo-entry-rise',
        found.place === 'date' ? `${found.rise}px` : '',
      );
      if (entry.getAttribute('data-todo-place') !== found.place) {
        entry.setAttribute('data-todo-place', found.place);
      }
    }
    if (root && session.host.calendar().view === 'column') fitDateButtons(root, buttons);
    observe(session, state, watched);
  };

  return { measure };
}
