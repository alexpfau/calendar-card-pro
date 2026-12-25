/**
 * The browser's Back closes a day opened inside the card (backlog item 772).
 *
 * An opened day adds one entry to the browser's history, on the press itself and at the same
 * address, and that entry is the truth: wherever the browser lands, each card on the page shows the
 * day its entry stands for, or none. Everything else follows from four rules.
 *
 * - **An entry is only ever added on a press,** never while answering a Back. A browser takes one
 *   added unasked for a trap and skips it, and the next Back then leaves the dashboard.
 * - **The card draws first and the history follows.** Closing a day never waits for the browser.
 * - **An entry whose day is gone is stepped back over at once,** after another way out, a reload or
 *   a dashboard rebuilt around the card, so no Back ever seems to do nothing. A page cannot delete
 *   an entry, so the browser's Forward stays lit after that, and does nothing, as after Home
 *   Assistant's own dialogs.
 * - **Turning days writes nothing:** one step back, however many days were turned.
 *
 * `from` and `root` are Home Assistant's own marks on an entry, for its back arrow, and are carried
 * over. `dialog` and `dialogData` are its dialog manager's. All are undocumented: renamed, a Back
 * closes full size along with its day, and nothing else changes.
 */

import * as Logger from '../utils/logger';

/** ES2021's, which the card's own library setting leaves out and every browser it runs in has. */
declare class WeakRef<T extends object> {
  constructor(value: T);
  deref(): T | undefined;
}

/** What an entry of the card's is marked with: one name for every build, each telling its own. */
const KEY = 'calendar-card-pro-day';

/** This build's own days, so the dev build and the release on one page leave each other's alone. */
const BUILD = 'calendar-card-pro-dev:';

/** How long after a card leaves the page its entry is stepped over, if it is still gone. */
const GONE_AFTER = 1000;

/** How long a step back may take before the browser is taken not to answer. */
const STEP_TIMEOUT = 1000;

/** How long a day waits for a closing dialog's own step back before it opens without an entry. */
const SETTLE_TIMEOUT = 1500;

/** What an entry says: its day, and the days open under it, the first opened first. */
interface Mark {
  readonly id?: string;
  /** Whose full size the entry stands for: that dialog's own, without a day, or a day's in it. */
  readonly by?: string;
  readonly under: ReadonlyArray<string>;
}

/** One card's opened day, to the history. */
export interface HistoryDay {
  isConnected(): boolean;
  /** Whether the card is the one opened full size, a dialog of Home Assistant's. */
  inFullSize(): boolean;
  /** Whether Home Assistant hands a dialog the levels inside it, so Back can close the day alone. */
  dialogLevels(): boolean;
  /** Opens the day again as it was last shown: the browser came back to its entry. */
  showAgain(): void;
  /** Closes the day: the browser went back past its entry. */
  hide(): void;
}

/** What is known of a day while its entry may be come back to. */
interface Entry {
  readonly id: string;
  /** Held weakly: a dashboard rebuilt for weeks must not keep every card it ever drew. */
  readonly day: WeakRef<HistoryDay>;
  /** The address it was opened at. */
  readonly path: string;
  /** Whether the browser has the entry yet (`settled`). */
  waiting: boolean;
}

/** The Navigation API, where a browser has it: where in its history the page is. */
interface Navigation {
  readonly currentEntry?: { readonly index: number } | null;
  readonly canGoForward?: boolean;
}

const navigation = (): Navigation | undefined =>
  (window as unknown as { navigation?: Navigation }).navigation;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** What an entry says of days, or undefined where it says nothing. */
function markOf(state: unknown): Mark | undefined {
  const mark = record(state)[KEY] ?? record(record(state).dialogData)[KEY];
  if (typeof mark !== 'object' || mark === null) return undefined;
  const { id, by, under } = mark as { id?: unknown; by?: unknown; under?: unknown };
  return {
    ...(typeof id === 'string' && { id }),
    ...(typeof by === 'string' && { by }),
    under: Array.isArray(under) ? under.filter((each) => typeof each === 'string') : [],
  };
}

const isOurs = (id: string | undefined): boolean => id?.startsWith(BUILD) ?? false;

/** Whether an entry is this build's, a day's or that of its full size. */
const isMine = (mark: Mark | undefined): boolean => isOurs(mark?.id) || mark?.by === BUILD;

/** Every day open on the page, and the browser's history. */
export class DayHistory {
  private readonly _entries = new Map<string, Entry>();
  private readonly _byDay = new WeakMap<HistoryDay, Entry>();
  private _count = 0;
  private _listening = false;

  /** The day of the full size on the page, once one was opened in it. */
  private _frame: WeakRef<HistoryDay> | null = null;

  /** The step back under way, which this file asked for, and what ends the wait for it. */
  private _step: {
    readonly done: Promise<void>;
    readonly end: () => void;
    readonly steps: number;
  } | null = null;

  /**
   * How long the history was on the entry last arrived at or added: longer since, and a frame on the
   * page, a web page card say, has added steps of its own.
   */
  private _length = 0;

  /** Where in the history the page is, where the browser says. */
  private _index: number | undefined;

  /** The gone day's entry last stepped back over, while the page is on the one under it. */
  private _over: string | undefined;

  /**
   * Hears the browser, once, as the card's file loads: a page may hold entries of days opened before
   * a reload, which it no longer knows and steps over as it comes to them.
   */
  listen(): void {
    if (this._listening) return;
    this._listening = true;
    this._arrived();
    window.addEventListener('popstate', () => this._landed());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._lookAgain(GONE_AFTER);
    });
    if (isMine(markOf(history.state))) this._landed();
  }

  /**
   * A day opened. Called on the press itself, so the browser counts the entry as asked for.
   *
   * @param day - The day
   */
  async opened(day: HistoryDay): Promise<void> {
    this.listen();
    this._forget(day);
    if (day.inFullSize() && !day.dialogLevels()) return;
    const id = `${BUILD}${performance.timeOrigin.toString(36)}-${++this._count}`;
    const entry: Entry = { id, day: new WeakRef(day), path: location.pathname, waiting: true };
    this._entries.set(id, entry);
    this._byDay.set(day, entry);
    // A dialog closed by the same press, the Day Panel's by Open Day, steps back first.
    if (this._isBusy(day) && !(await this._settled(day))) {
      this._forget(day);
      return;
    }
    if (this._byDay.get(day) !== entry) return;
    entry.waiting = false;
    if (!day.isConnected() || location.pathname !== entry.path) {
      this._forget(day);
      return;
    }
    try {
      this._add(day, entry);
      this._arrived();
    } catch (error) {
      // Safari takes a hundred entries in ten seconds. The day opens all the same, without Back.
      Logger.debug('No history entry for the opened day', error);
      this._forget(day);
    }
  }

  /** Adds the entry, over the one the page is on. */
  private _add(day: HistoryDay, entry: Entry): void {
    const mark: Mark = { id: entry.id, under: this._chain() };
    if (day.inFullSize()) {
      // Home Assistant steps back from any entry marked `dialog`, which would close full size with
      // the day. One marked `dialogData` it hands to the dialog instead (`frameKeepsOpen`).
      const own: Mark = { by: BUILD, under: [] };
      history.replaceState({ ...record(history.state), dialogData: { [KEY]: own } }, '');
      history.pushState({ dialogData: { [KEY]: { ...mark, by: BUILD } } }, '');
      this._frame = new WeakRef(day);
      return;
    }
    const { from, root } = record(history.state);
    history.pushState(
      { ...(from !== undefined && { from }), ...(root ? { root } : {}), [KEY]: mark },
      '',
    );
  }

  /**
   * A day closed by any other way out than the browser's; the card has drawn that already.
   *
   * @param day - The day
   */
  closed(day: HistoryDay): void {
    const id = this._byDay.get(day)?.id;
    this._forget(day);
    if (id === undefined || markOf(history.state)?.id !== id) return;
    // A frame has gone on since, and a step back would be its own. The entry is stepped over when
    // the browser comes to it.
    if (history.length > this._length) return;
    void this._stepOver();
  }

  /**
   * The card is on the page again: put back, or shown again with its view. On its day's own entry
   * the day is open; on another it is over.
   *
   * @param day - The card's day, open or not
   */
  attached(day: HistoryDay): void {
    const entry = this._byDay.get(day);
    if (!entry || entry.waiting || record(history.state).dialog) return;
    if (location.pathname === entry.path && this._chain().includes(entry.id)) {
      day.showAgain();
      return;
    }
    this._forget(day);
    day.hide();
  }

  /**
   * The card left the page. Its entry stays while another page is shown, or this one is hidden,
   * which Home Assistant sets aside and brings back.
   *
   * @param day - The card's day, open or not
   * @returns Whether it has an entry to be come back to by
   */
  detached(day: HistoryDay): boolean {
    if (!this._byDay.has(day)) return false;
    this._lookAgain(GONE_AFTER);
    return true;
  }

  /**
   * Before the card itself swaps this page for another, or leaves it by its `back` action: every day
   * open on it closes, and is stepped back over first, or their entries would stay under the new page.
   *
   * @returns Resolves once the browser has stepped back, or undefined where there is nothing to do
   */
  leaving(): Promise<void> | undefined {
    if (this._step) return this._step.done;
    const mark = markOf(history.state);
    if (mark?.id === undefined || record(history.state).dialogData) return undefined;
    let closed = false;
    for (const id of this._chain()) {
      const day = this._entries.get(id)?.day.deref();
      if (!day) continue;
      closed = true;
      this._forget(day);
      day.hide();
    }
    return closed ? this._stepOver() : undefined;
  }

  /** The step back under way, which a page changed before its answer would lose again. */
  get stepping(): Promise<void> | undefined {
    return this._step?.done;
  }

  private _forget(day: HistoryDay): void {
    const entry = this._byDay.get(day);
    if (!entry) return;
    this._byDay.delete(day);
    this._entries.delete(entry.id);
  }

  /** The days the entry the page is on stands for, the first opened first. */
  private _chain(): string[] {
    const mark = markOf(history.state);
    return mark?.id === undefined ? [] : [...mark.under, mark.id];
  }

  private _arrived(): void {
    this._length = history.length;
    this._index = navigation()?.currentEntry?.index;
  }

  /** The browser arrived on an entry. */
  private _landed(): void {
    const asked = this._step?.steps;
    const over = this._over;
    this._over = undefined;
    this._step?.end();
    const before = this._index;
    this._arrived();
    const state = record(history.state);
    // Where the browser doesn't say, going on from an entry of ours is forward, and so is coming
    // back to the one just stepped over.
    const forward =
      this._index === undefined
        ? asked === 1 || (asked === undefined && over !== undefined && markOf(state)?.id === over)
        : before !== undefined && this._index > before;
    // Home Assistant is on its way back from this one itself.
    if (state.dialog && !state.dialogData) return;
    const mark = markOf(state);
    if (state.dialogData) {
      // Full size's own, which Home Assistant has just handed to it. Come back to by Forward, or
      // left behind by a reload or under another dialog, with no full size on the page, it is
      // stepped over, and so is its day's.
      const gone = mark?.id !== undefined && !this._entries.get(mark.id)?.day.deref();
      if (isMine(mark) && (gone || !this._frame?.deref()?.isConnected()))
        void this._stepOver(forward);
      return;
    }
    const shown = this._chain();
    for (const [id, entry] of [...this._entries]) {
      const day = entry.day.deref();
      if (!day) this._entries.delete(id);
      if (!day?.isConnected() || day.inFullSize() || entry.waiting) continue;
      if (shown.includes(id)) day.showAgain();
      else day.hide();
    }
    if (!isOurs(mark?.id)) return;
    const day = this._entries.get(mark!.id!)?.day.deref();
    if (!day) void this._stepOver(forward);
    // Its view may still be on its way in: Home Assistant draws a page after this event.
    else if (!day.isConnected()) this._lookAgain(3 * GONE_AFTER);
  }

  /**
   * Steps over the entry the page is on where, a moment from now, its card is still not there. Not
   * while the page is hidden: Home Assistant sets a hidden page aside and brings the same card back.
   */
  private _lookAgain(after: number): void {
    const id = markOf(history.state)?.id;
    if (!isOurs(id)) return;
    setTimeout(() => {
      if (document.hidden || markOf(history.state)?.id !== id) return;
      const day = this._entries.get(id!)?.day.deref();
      if (day?.isConnected()) return;
      if (day) {
        this._forget(day);
        day.hide();
      }
      void this._stepOver();
    }, after);
  }

  /**
   * Steps back over the entry the page is on and those right under it whose day is gone; onward
   * where the browser came to it going forward and there is more ahead.
   *
   * @param forward - Whether it came going forward
   * @returns Resolves once the browser has arrived, or has not answered
   */
  private _stepOver(forward = false): Promise<void> {
    if (this._step) return this._step.done;
    const under = markOf(history.state)?.under ?? [];
    let steps = -1;
    for (let at = under.length - 1; at >= 0 && isOurs(under[at]); at -= 1) {
      if (this._entries.get(under[at])?.day.deref()) break;
      steps -= 1;
    }
    // The lowest of them, which Forward would come to first.
    const lowest = steps === -1 ? markOf(history.state)?.id : under[under.length + steps + 1];
    if (forward && navigation()?.canGoForward !== false) steps = 1;
    let resolve: () => void = () => {};
    const done = new Promise<void>((settle) => (resolve = settle));
    const end = () => {
      clearTimeout(timer);
      this._step = null;
      if (steps < 0) this._over = lowest;
      resolve();
    };
    const timer = setTimeout(() => {
      // Nothing ahead of it, where the browser didn't say.
      if (steps === 1) {
        end();
        void this._stepOver();
        return;
      }
      // Nothing behind it: an app cleared its history. The entry stays, as one like any other.
      const { [KEY]: mark, ...rest } = record(history.state);
      if (mark && !this._entries.has(String(record(mark).id))) history.replaceState(rest, '');
      end();
    }, STEP_TIMEOUT);
    this._step = { done, end, steps };
    history.go(steps);
    return done;
  }

  /** Whether a step back is under way: ours, or a dialog's that is closing. */
  private _isBusy(day: HistoryDay): boolean {
    if (this._step) return true;
    const { dialog } = record(history.state);
    return Boolean(dialog) && !(day.inFullSize() && dialog === FULL_SIZE);
  }

  /** Waits until no step back is under way. */
  private async _settled(day: HistoryDay): Promise<boolean> {
    const until = performance.now() + SETTLE_TIMEOUT;
    while (this._isBusy(day)) {
      if (performance.now() > until) return false;
      await new Promise<void>((resolve) => {
        const look = () => {
          clearTimeout(timer);
          window.removeEventListener('popstate', look);
          resolve();
        };
        const timer = setTimeout(look, 50);
        window.addEventListener('popstate', look);
      });
    }
    return true;
  }

  //---------------------------------------------------------------------------
  // FULL SIZE
  //---------------------------------------------------------------------------

  /**
   * Home Assistant asks full size to close, handing it the entry the browser arrived on where that
   * is one of the dialog's own levels.
   *
   * @param day - The day of the card in it
   * @param state - What Home Assistant handed over
   * @returns Whether full size stays, the day closed alone
   */
  frameKeepsOpen(day: HistoryDay, state: unknown): boolean {
    const mark = markOf(state);
    if (!mark) return false;
    if (mark.id === undefined && this._byDay.has(day)) {
      this._forget(day);
      day.hide();
    }
    return true;
  }

  /**
   * Full size closes, however it was asked: every entry over the page's own goes with it.
   *
   * @param day - The day of the card in it
   */
  frameCloses(day: HistoryDay): void {
    const mark = record(history.state).dialogData ? markOf(history.state) : undefined;
    this._forget(day);
    if (this._frame?.deref() === day) this._frame = null;
    if (!mark) return;
    // Home Assistant holds a navigation back while the entry says `dialog`, and steps back by itself
    // only for the closing dialog's own name.
    history.replaceState({ dialog: `${KEY}-closing` }, '');
    history.go(mark.id === undefined ? -1 : -2);
  }
}

/** Full size's name, by which Home Assistant's dialog manager marks its entry. */
const FULL_SIZE = 'calendar-card-pro-dev-overlay';

/** The one history of the page's opened days. */
export const dayHistory = new DayHistory();

/** The first release whose dialogs are handed their own levels (`closeDialog(state)`). */
const LEVELS_FROM = 2027;

/**
 * Whether Home Assistant hands a dialog the levels inside it.
 *
 * @param version - `hass.config.version`, such as `2027.1.0`
 * @returns True from 2027.1 on
 */
export function handsDialogLevels(version: string | undefined): boolean {
  return Number.parseInt(version ?? '', 10) >= LEVELS_FROM;
}
