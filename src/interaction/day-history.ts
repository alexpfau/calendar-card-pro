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
 * - **An entry whose day is gone is stepped back over,** after another way out, a reload or a
 *   dashboard rebuilt around the card, so no Back seems to do nothing. But only where the step is
 *   proven to be the card's own (`_isProven`): the page shares its history with every frame on it, a
 *   web page card say, whose steps a page can't see. In doubt the entry stays, and one Back does
 *   nothing. A page cannot delete an entry, so the browser's Forward stays lit after a step, and
 *   does nothing, as after Home Assistant's own dialogs.
 * - **Turning days writes nothing:** one step back, however many days were turned.
 *
 * `from` and `root` are Home Assistant's own marks on an entry: `from` the page behind it, which for
 * a day's is this one, so that a subview's back arrow closes the day. `dialog` and `dialogData` are
 * its dialog manager's. All are undocumented: renamed, a Back closes full size along with its day,
 * and the arrow leaves the subview.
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

/** How long a card taken off a page that stays has to be put back, as one that is moved is. */
const MOVED_WITHIN = 200;

/** How long after the page is seen again Home Assistant has to put back the cards it set aside. */
const GONE_AFTER = 1000;

/** How long a page arrived at has to draw itself. */
const DRAWN_AFTER = 3000;

/** The entries a browser keeps, at the least of them: past it, its history no longer grows. */
const KEPT = 50;

/** How many days may lie under one, those closed since included, for it to get an entry too. */
const MOST_UNDER = 10;

/** How long a step back may take before the browser is taken not to answer. */
const STEP_TIMEOUT = 1000;

/** How long a day waits for a closing dialog's own step back before it opens without an entry. */
const SETTLE_TIMEOUT = 1500;

/** A day's entry: its day, and how long the history was once it was added, which is its place. */
interface Place {
  readonly id: string;
  /** Missing where the browser took the entry and not its place, which it learns once added. */
  readonly at?: number;
}

/** What an entry says: its day, and the days open under it, the first opened first. */
interface Mark extends Partial<Place> {
  /** Whose full size the entry stands for: that dialog's own, without a day, or a day's in it. */
  readonly by?: string;
  /** Whether full size's own entry lies right under its day's. */
  readonly next?: boolean;
  readonly under: ReadonlyArray<Place>;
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

/**
 * The Navigation API, where a browser has it: the page's own entries, and where among them it is.
 * What a frame added is in none of them, only in `history.length`.
 */
interface Navigation {
  readonly currentEntry?: { readonly index: number } | null;
  entries?(): ReadonlyArray<{ readonly url: string | null }>;
}

const navigation = (): Navigation | undefined =>
  (window as unknown as { navigation?: Navigation }).navigation;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** What an entry says of days, or undefined where it says nothing. */
function markOf(state: unknown): Mark | undefined {
  const mark = record(state)[KEY] ?? record(record(state).dialogData)[KEY];
  if (typeof mark !== 'object' || mark === null) return undefined;
  const { by, next, under } = record(mark);
  return {
    ...placeOf(mark),
    ...(next === true && { next }),
    ...(typeof by === 'string' && { by }),
    under: Array.isArray(under)
      ? under.map(placeOf).filter((each): each is Place => each.id !== undefined)
      : [],
  };
}

function placeOf(value: unknown): Partial<Place> {
  const { id, at } = record(value);
  return { ...(typeof id === 'string' && { id }), ...(typeof at === 'number' && { at }) };
}

const isOurs = (id: string | undefined): boolean => id?.startsWith(BUILD) ?? false;

/** Whether an entry is this build's, a day's or that of its full size. */
const isMine = (mark: Mark | undefined): boolean => isOurs(mark?.id) || mark?.by === BUILD;

/** Whether this tab ever had an entry of the card's, before a reload or since. */
function hadEntries(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Notes that this tab has one, for a reload to hear of it on whatever page that is. */
function noteEntry(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage is off: a reload steps over an entry only where it lands on it.
  }
}

/** Writes what the entry the page is on says, where the browser takes it: it stands without, too. */
function note(state: unknown): void {
  try {
    history.replaceState(state, '');
  } catch (error) {
    // Safari takes a hundred writes in ten seconds.
    Logger.debug('The history took no note', error);
  }
}

/**
 * Whether a frame is on the page, which may have added steps of its own to the history. One inside a
 * closed shadow root is out of anyone's reach and isn't seen; no card of Home Assistant's has one.
 */
const hasFrame = (root: ParentNode): boolean =>
  root.querySelector('iframe') !== null ||
  Array.from(root.querySelectorAll('*')).some(
    ({ shadowRoot }) => shadowRoot !== null && hasFrame(shadowRoot),
  );

/**
 * Whether the browser's list of the page's own entries can be relied on. WebKit goes on listing one
 * that a frame's step has taken the place of, so there it proves nothing; Chromium takes it off.
 */
const LISTS_WHAT_IS = /Chrom(e|ium)\//.test(navigator.userAgent);

/** How many of the page's own entries lie ahead of the one it is on, where the browser says. */
function pagesAhead(): number | undefined {
  const at = navigation()?.currentEntry?.index;
  const all = navigation()?.entries?.().length;
  return at === undefined || all === undefined ? undefined : all - 1 - at;
}

/** Every day open on the page, and the browser's history. */
export class DayHistory {
  private readonly _entries = new Map<string, Entry>();
  private readonly _byDay = new WeakMap<HistoryDay, Entry>();
  private _count = 0;
  private _listening = false;

  /** Since when the page the file loaded on was there, where it was heard from then on. */
  private _loaded: number | undefined;

  /** The day of the full size on the page, once one was opened in it. */
  private _frame: WeakRef<HistoryDay> | null = null;

  /** The step back under way, which this file asked for, and what ends the wait for it. */
  private _step: {
    readonly done: Promise<void>;
    readonly end: () => void;
    readonly steps: number;
  } | null = null;

  /** Where in the history the page is, where the browser says. */
  private _index: number | undefined;

  /** The page last arrived at, and since when: a frame on it is on it only once it is drawn. */
  private _page: { readonly path: string; readonly since: number } | undefined;

  /** What the entry last arrived at says of days. */
  private _mark: Mark | undefined;

  /** The search of the entry being stepped back from, as it was when that was asked for. */
  private _search: string | undefined;

  /** The gone day's entry last stepped back over, while the page is on the one under it. */
  private _over: string | undefined;

  /**
   * As the card's file loads. The page may hold entries of days opened before a reload, which it no
   * longer knows and steps over as it comes to them; where this tab never had one, nothing is heard.
   */
  resume(): void {
    if (!isMine(markOf(history.state)) && !hadEntries()) return;
    this._listen();
    this._loaded = this._page?.since;
    if (isMine(markOf(history.state))) this._landed();
  }

  /** Hears the browser, once. */
  private _listen(): void {
    if (this._listening) return;
    this._listening = true;
    this._arrived();
    // On the way down, before anything on the page reads the address.
    window.addEventListener('popstate', () => this._keepSearch(), true);
    window.addEventListener('popstate', () => this._landed());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._lookAgain(GONE_AFTER);
    });
  }

  /**
   * A day opened. Called on the press itself, so the browser counts the entry as asked for.
   *
   * @param day - The day
   */
  async opened(day: HistoryDay): Promise<void> {
    // A page with a day to press is drawn.
    this._page = { path: location.pathname, since: -DRAWN_AFTER };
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
      noteEntry();
      this._listen();
      this._arrived();
    } catch (error) {
      // Safari takes a hundred entries in ten seconds. The day opens all the same, without Back.
      Logger.debug('No history entry for the opened day', error);
      this._forget(day);
    }
  }

  /** Adds the entry, over the one the page is on. */
  private _add(day: HistoryDay, { id }: Entry): void {
    for (const [each, { day: held }] of [...this._entries])
      if (!held.deref()) this._entries.delete(each);
    const state = record(history.state);
    if (day.inFullSize()) {
      this._addInFrame(day, id, state);
      return;
    }
    const under = this._chain();
    // Past the most, a browser would drop the page's own entries for the card's. The one the page is
    // on then stands for the day opened last, and the day it stood for has none.
    if (under.length > MOST_UNDER && this._isProven()) {
      const lower = this._entries.get(under[under.length - 1].id)?.day.deref();
      if (lower) this._forget(lower);
      history.replaceState({ ...state, [KEY]: { ...markOf(state)!, id } }, '');
      return;
    }
    const own = { from: location.pathname, ...(state.root ? { root: true } : {}) };
    const mark: Mark = { id, under: under.slice(-MOST_UNDER) };
    history.pushState({ ...own, [KEY]: mark }, '');
    // Added at the end, whatever was ahead being gone: its place is the history's length now.
    note({ ...own, [KEY]: { ...mark, at: history.length } });
  }

  /** Adds the entry of a day in full size, over that dialog's own. */
  private _addInFrame(day: HistoryDay, id: string, state: Record<string, unknown>): void {
    this._frame = new WeakRef(day);
    // Home Assistant steps back from any entry marked `dialog`, which would close full size with the
    // day. One marked `dialogData` it hands to the dialog instead (`frameKeepsOpen`). It added this
    // one itself, so its place is known only where no frame may lie over it.
    const at = hasFrame(document) ? undefined : history.length - (pagesAhead() ?? 0);
    const own: Mark = { by: BUILD, at, under: [] };
    history.replaceState({ ...state, dialogData: { [KEY]: own } }, '');
    const mark: Mark = { id, by: BUILD, under: [] };
    try {
      history.pushState({ dialogData: { [KEY]: mark } }, '');
    } catch (error) {
      note(state);
      throw error;
    }
    const place = { at: history.length, next: at === history.length - 1 };
    note({ dialogData: { [KEY]: { ...mark, ...place } } });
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
    if (this._isProven()) void this._stepOver();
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
    if (location.pathname === entry.path && this._chain().some(({ id }) => id === entry.id)) {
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
    const entry = this._byDay.get(day);
    if (!entry) return false;
    // Home Assistant changes the address before it takes a page away, so here the card alone went.
    if (location.pathname === entry.path && !document.hidden) this._lookAgain(MOVED_WITHIN);
    this._seePage();
    return true;
  }

  /**
   * Before the card itself swaps this page for another, or leaves it by its `back` action: every day
   * open on it closes, and is stepped back over first, or their entries would stay under the new page.
   *
   * @returns Resolves once the browser has stepped back, or undefined where there is nothing to do
   */
  leaving(): Promise<void> | undefined {
    if (this._step) return this.stepping;
    const mark = markOf(history.state);
    if (mark?.id === undefined || record(history.state).dialogData) return undefined;
    let closed = false;
    for (const { id } of this._chain()) {
      const day = this._entries.get(id)?.day.deref();
      if (!day) continue;
      closed = true;
      this._forget(day);
      day.hide();
    }
    if (!closed || !this._isProven()) return undefined;
    void this._stepOver();
    return this.stepping;
  }

  /** The steps back under way, which a page changed before their answer would lose again. */
  get stepping(): Promise<void> | undefined {
    return this._step?.done.then(() => this.stepping);
  }

  private _forget(day: HistoryDay): void {
    const entry = this._byDay.get(day);
    if (!entry) return;
    this._byDay.delete(day);
    this._entries.delete(entry.id);
  }

  /** The days the entry the page is on stands for, the first opened first. */
  private _chain(): Place[] {
    const { id, at, under } = markOf(history.state) ?? { under: [] };
    return id === undefined ? [] : [...under, { id, at }];
  }

  private _arrived(): void {
    this._index = navigation()?.currentEntry?.index;
    this._mark = markOf(history.state);
    this._seePage();
  }

  private _seePage(): void {
    if (this._page?.path !== location.pathname)
      this._page = { path: location.pathname, since: performance.now() };
  }

  /**
   * Whether a step back from the entry the page is on is the card's own: whether nothing lies between
   * it and what the browser would leave. The history was as long as its place says when it was added,
   * so where it still is, nothing has been added over it, and where the page's own entries ahead are
   * all there is beyond, no frame has. Neither tells once the history is full; then, as where the
   * browser says too little, a page without a frame does, drawn long enough to have shown one.
   */
  private _isProven(): boolean {
    const at = markOf(history.state)?.at;
    if (at !== undefined && history.length < KEPT) {
      if (history.length === at) return true;
      if (LISTS_WHAT_IS && history.length === at + (pagesAhead() ?? NaN)) return true;
    }
    return this._hasNoFrame();
  }

  private _hasNoFrame(): boolean {
    const page = this._page;
    return (
      page?.path === location.pathname &&
      performance.now() - page.since >= DRAWN_AFTER &&
      !hasFrame(document)
    );
  }

  /** Whether an entry's day is still there, or on another page, which may bring it back. */
  private _isAlive(id: string): boolean {
    const entry = this._entries.get(id);
    const day = entry?.day.deref();
    return day !== undefined && (day.isConnected() || entry!.path !== location.pathname);
  }

  /** Lets go of the days whose card is gone from the page they were opened on. */
  private _prune(): void {
    for (const { id, day, waiting } of [...this._entries.values()]) {
      if (waiting || this._isAlive(id)) continue;
      const gone = day.deref();
      this._entries.delete(id);
      if (!gone) continue;
      this._byDay.delete(gone);
      gone.hide();
    }
  }

  /**
   * Keeps what was written into the address while the day was open, a filter's choice say, as Home
   * Assistant does for its own dialogs: the entry under the day's still has the address from before.
   */
  private _keepSearch(): void {
    const mark = this._mark;
    const now = navigation()?.currentEntry?.index;
    const [before, asked, own] = [this._index, this._step?.steps, this._search];
    this._search = undefined;
    if (!isOurs(mark?.id)) return;
    const back = now !== undefined && before !== undefined ? before - now : -(asked ?? 0);
    // Only on the entries right under it, which are this page's; under full size's day, two.
    if (back < 1 || back > mark!.under.length + (mark!.by ? 2 : 1)) return;
    // In full size a dialog of Home Assistant's may have taken the entry over, its own address with
    // it, such as the entity More Info shows.
    const left = mark!.by ? undefined : navigation()?.entries?.()[before ?? -1]?.url;
    const url = left ? new URL(left) : undefined;
    const search = own ?? (url?.pathname === location.pathname ? url.search : undefined);
    if (search === undefined || search === location.search) return;
    history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`);
  }

  /** The browser arrived on an entry. */
  private _landed(): void {
    const asked = this._step?.steps;
    const over = this._over;
    this._over = undefined;
    this._step?.end();
    const before = this._index;
    // The same page as before is drawn; one come to is on its way in after this event.
    const stays = this._page?.path === location.pathname;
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
      if (isMine(mark) && (gone || !this._frame?.deref()?.isConnected())) this._pass(forward);
      return;
    }
    if (stays && !document.hidden) this._prune();
    const shown = this._chain().map(({ id }) => id);
    for (const [id, entry] of [...this._entries]) {
      const day = entry.day.deref();
      if (!day) this._entries.delete(id);
      if (!day?.isConnected() || day.inFullSize() || entry.waiting) continue;
      if (shown.includes(id)) day.showAgain();
      else day.hide();
    }
    if (!isOurs(mark?.id)) return;
    const day = this._entries.get(mark!.id!)?.day.deref();
    if (!day) this._pass(forward);
    else if (!day.isConnected()) this._lookAgain(DRAWN_AFTER);
  }

  /** Steps over the entry of a day that is gone, once it is proven to be the card's own step. */
  private _pass(forward: boolean): void {
    if (this._isProven()) void this._stepOver(forward);
    // Not as the file has just loaded: what a frame did before that the page can't say.
    else if (this._page!.since !== this._loaded) this._lookAgain(DRAWN_AFTER, forward);
  }

  /**
   * A moment from now, lets go of the days whose card is still not there, and steps over the entry
   * the page is on where it was one's. Not while the page is hidden: Home Assistant sets a hidden
   * page aside and brings the same card back.
   */
  private _lookAgain(after: number, forward = false): void {
    setTimeout(() => {
      if (document.hidden) return;
      this._prune();
      const mark = markOf(history.state);
      const gone = record(history.state).dialogData
        ? isMine(mark) && !this._frame?.deref()?.isConnected()
        : isOurs(mark?.id) && !this._isAlive(mark!.id!);
      if (gone && this._isProven()) void this._stepOver(forward);
    }, after);
  }

  /**
   * Steps back over the entry the page is on and those right under it whose day is gone; onward
   * where the browser came to it going forward and there is more ahead. The caller has proven the
   * first step; each more is proven by its place, one before the last.
   *
   * @param forward - Whether it came going forward
   * @returns Resolves once the browser has arrived, or has not answered
   */
  private _stepOver(forward = false): Promise<void> {
    if (this._step) return this._step.done;
    const { under = [], at = NaN, next } = markOf(history.state) ?? {};
    // Full size gone with its day, as by a reload: its own entry, right under, too.
    let steps = next && !this._frame?.deref()?.isConnected() ? -2 : -1;
    for (let each = under.length - 1; each >= 0; each -= 1) {
      const { id, at: place } = under[each];
      if (!isOurs(id) || this._isAlive(id)) break;
      if (place !== at + steps && !this._hasNoFrame()) break;
      steps -= 1;
    }
    // The lowest of them, which Forward would come to first.
    const lowest = (under[under.length + steps + 1] ?? markOf(history.state))?.id;
    if (forward && (pagesAhead() ?? 1) > 0) steps = 1;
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
    this._search = steps < 0 ? location.search : undefined;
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
    // In doubt the entry stays, as any other day's that is gone, and is passed as the browser comes
    // to it.
    if (!this._isProven()) {
      note({ [KEY]: { id: `${BUILD}gone`, at: mark.at, under: [] } });
      return;
    }
    // Home Assistant holds a navigation back while the entry says `dialog`, and steps back by itself
    // only for the closing dialog's own name.
    note({ dialog: `${KEY}-closing` });
    this._search = location.search;
    history.go(mark.next ? -2 : -1);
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
