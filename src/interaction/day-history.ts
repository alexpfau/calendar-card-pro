/**
 * The browser's Back closes a day opened inside the card (backlog item 772), and a dialog of the
 * card's, each a level of its own.
 *
 * A level adds one entry to the browser's history, on the press itself and at the same address, and
 * that entry is the truth: wherever the browser lands, what is open is what its entry stands for and
 * what lies under that. Everything else follows from six rules.
 *
 * - **An entry is only ever added on a press,** never while answering a Back. A browser takes one
 *   added unasked for a trap and skips it, and the next Back then leaves the dashboard.
 * - **The card draws first and the history follows.** Closing a level never waits for the browser.
 * - **An entry whose level is gone is stepped back over,** after another way out, a reload or a
 *   dashboard rebuilt around the card, so no Back seems to do nothing. But only from an entry that is
 *   the card's own (`markHere`), not one another script added with a copy of its state, and only where
 *   the step is proven to be (`_isProven`): the page shares its history with every frame on it, a
 *   web page card say, whose steps a page can't see. In doubt the entry stays, and one Back does
 *   nothing. A page cannot delete an entry, so the browser's Forward stays lit after a step, and
 *   does nothing, as after Home Assistant's own dialogs.
 * - **Turning days writes nothing:** one step back, however many days were turned.
 * - **A dialog may stay as Back asks it,** having closed a question inside it say. The page then goes
 *   forward onto the entry just left, which is there still.
 * - **A dialog never stays over another page** than it was opened on. A page navigated to under one
 *   that would stay is taken back; one the browser itself went to closes it at once, whatever it
 *   holds. What was changed in it and not saved is gone, as with Cancel. A save already pressed was
 *   asked for: its check goes on and the write follows, once, and only a failure is said, in Home
 *   Assistant's own notice.
 *
 * Home Assistant's dialog manager opens the card's dialogs without an entry of its own
 * (`addHistory: false`), so it neither asks them nor steps back for them.
 *
 * `from` and `root` are Home Assistant's own marks on an entry: `from` the page behind it, which for
 * a level's is this one, so that a subview's back arrow closes it. `dialog` and `dialogData` are its
 * dialog manager's. All are undocumented: renamed, the arrow leaves the subview.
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

/** How long the history's length may still be the old one after an entry was added. */
const COUNTED_AFTER = 50;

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
  /** Whether it is a dialog's. */
  readonly modal?: boolean;
  /** The page it was added on, and what the browser calls the entry, where it says (`markHere`). */
  readonly path?: string;
  readonly key?: string;
  readonly under: ReadonlyArray<Place>;
}

/**
 * Why a level is asked to close: the browser went back past its entry, or, `inside`, past one of a day
 * in it, which what is open over that day comes before; a page was navigated to under it; or the
 * browser is on another page already, where it can't stay.
 */
export type Asked = 'back' | 'inside' | 'route' | 'left';

/** One browser reconciliation, shared by all its visit callbacks. */
export interface HistoryVisit {
  readonly began: number;
  readonly before: ReadonlyArray<HistoryDay>;
  /** Null while a partial close or a modal still makes the final route uncertain. */
  readonly after: ReadonlyArray<HistoryDay> | null;
}

/** A level of the page, to the history: one card's opened day, or one opening of a dialog. */
export interface HistoryDay {
  isConnected(): boolean;
  /** Opens the day again as it was last shown: the browser came back to its entry. */
  showAgain(visit?: HistoryVisit): void;
  /**
   * Closes it, or what is open inside it.
   *
   * @returns False where it stays, which only a dialog may
   */
  hide(asked: Asked, visit?: HistoryVisit): boolean | void;
  /** Whether it is a dialog, a modal over the page. */
  readonly modal?: boolean;
}

/** What is known of a day while its entry may be come back to. */
interface Entry {
  readonly id: string;
  /** Held weakly: a dashboard rebuilt for weeks must not keep every card it ever drew. */
  readonly day: WeakRef<HistoryDay>;
  /** The page it was opened on, and its address in full. */
  readonly path: string;
  readonly url: string;
  /** Whether the browser has the entry yet (`settled`). */
  waiting: boolean;
}

/**
 * The Navigation API, where a browser has it: the page's own entries, and where among them it is.
 * What a frame added is in none of them, only in `history.length`.
 */
interface Navigation {
  readonly currentEntry?: { readonly index: number; readonly key?: string } | null;
  entries?(): ReadonlyArray<{ readonly url: string | null }>;
}

const navigation = (): Navigation | undefined =>
  (window as unknown as { navigation?: Navigation }).navigation;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** What an entry says of days, or undefined where it says nothing. */
function markOf(state: unknown): Mark | undefined {
  const mark = record(state)[KEY];
  if (typeof mark !== 'object' || mark === null) return undefined;
  const { modal, path, key, under } = record(mark);
  return {
    ...placeOf(mark),
    ...(modal === true && { modal }),
    ...(typeof path === 'string' && { path }),
    ...(typeof key === 'string' && { key }),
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

/**
 * What the entry the page is on says of days. Nothing where it only carries a copy, another script
 * having added it with this page's state: it has another address then, or the browser calls it
 * something else. A browser that names a restored tab's entries anew leaves them standing so.
 */
function markHere(): Mark | undefined {
  const mark = markOf(history.state);
  if (mark?.path !== undefined && mark.path !== location.pathname) return undefined;
  const key = navigation()?.currentEntry?.key;
  const isCopy = mark?.key !== undefined && key !== undefined && mark.key !== key;
  return isCopy ? undefined : mark;
}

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

  /** The step under way, which this file asked for, and what ends the wait for it. */
  private _step: {
    readonly done: Promise<void>;
    readonly end: () => void;
    readonly steps: number;
    /** The level whose entry it returns to, which stays. */
    readonly to?: string;
  } | null = null;

  /** Whether pages navigated to are heard of, once a dialog has opened. */
  private _guarding = false;

  /** Where in the history the page is, where the browser says. */
  private _index: number | undefined;

  /** The page last arrived at, and since when: a frame on it is on it only once it is drawn. */
  private _page: { readonly path: string; readonly since: number } | undefined;

  /** What the entry last arrived at says of days. */
  private _mark: Mark | undefined;

  /** The entries another page was navigated to from, with nothing between: no frame's step (`_routed`). */
  private readonly _next = new Set<string>();

  /** The search of the entry being stepped back from, as it was when that was asked for. */
  private _search: string | undefined;

  /** The gone day's entry last stepped back over, while the page is on the one under it. */
  private _over: string | undefined;

  /**
   * As the card's file loads. The page may hold entries of days opened before a reload, which it no
   * longer knows and steps over as it comes to them; where this tab never had one, nothing is heard.
   */
  resume(): void {
    if (!isOurs(markHere()?.id) && !hadEntries()) return;
    this._listen();
    this._loaded = this._page?.since;
    if (isOurs(markHere()?.id)) this._landed();
  }

  /** Hears the browser, once. */
  private _listen(): void {
    if (this._listening) return;
    this._listening = true;
    this._arrived();
    // Before what reads the address, as far as the browser lets it: WebKit asks a window's capturing
    // listeners first, Chromium all of them in the order they came.
    window.addEventListener('popstate', () => this._keepSearch(), true);
    window.addEventListener('popstate', () => this._landed());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._lookAgain(GONE_AFTER);
    });
  }

  /**
   * A day opened, or a dialog. Called on the press itself, so the browser counts the entry as asked for.
   *
   * @param day - The day
   * @param instead - The dialog whose place it takes, opened anew in the same element
   */
  async opened(day: HistoryDay, instead?: HistoryDay): Promise<void> {
    // A page with a day to press is drawn.
    this._page = { path: location.pathname, since: -DRAWN_AFTER };
    this._forget(day);
    const id = `${BUILD}${performance.timeOrigin.toString(36)}-${++this._count}`;
    const { pathname: path, search, hash } = location;
    const url = `${path}${search}${hash}`;
    const entry: Entry = { id, day: new WeakRef(day), path, url, waiting: true };
    this._entries.set(id, entry);
    this._byDay.set(day, entry);
    if (day.modal) this._guard();
    if (instead) this.closed(instead);
    // A dialog closed by the same press, the Day Panel's by Open Day, steps back first. One the card
    // opened over Home Assistant's own has their entry, and none here.
    if (this._isBusy() && !(await this._settled())) {
      this._giveUp(day);
      return;
    }
    if (this._byDay.get(day) !== entry) return;
    entry.waiting = false;
    if (!day.isConnected() || location.pathname !== entry.path) {
      if (day.modal) day.hide('left');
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
      this._giveUp(day);
    }
  }

  /** Has a day without an entry. A dialog is still watched, or it could stay over another page. */
  private _giveUp(day: HistoryDay): void {
    const entry = this._byDay.get(day);
    if (day.modal && entry) entry.waiting = true;
    else this._forget(day);
  }

  /** Adds the entry, over the one the page is on. */
  private _add(day: HistoryDay, { id }: Entry): void {
    for (const [each, { day: held }] of [...this._entries])
      if (!held.deref()) this._entries.delete(each);
    const state = record(history.state);
    const under = this._chain();
    // Past the most, a browser would drop the page's own entries for the card's. The one the page is
    // on then stands for the day opened last, and the day it stood for has none.
    if (under.length > MOST_UNDER && !day.modal && this._isProven()) {
      const lower = this._entries.get(under[under.length - 1].id)?.day.deref();
      if (lower) this._forget(lower);
      history.replaceState({ ...state, [KEY]: { ...markHere()!, id } }, '');
      return;
    }
    const own = { from: location.pathname, ...(state.root ? { root: true } : {}) };
    const mark: Mark = {
      id,
      ...(day.modal && { modal: true }),
      path: location.pathname,
      under: under.slice(-MOST_UNDER),
    };
    const most = history.length + 1;
    const ahead = pagesAhead();
    history.pushState({ ...own, [KEY]: mark }, '');
    // Added at the end, whatever was ahead being gone: its place is the history's length now.
    const key = navigation()?.currentEntry?.key;
    const isCounted = LISTS_WHAT_IS || ahead === undefined || history.length === most - ahead;
    note({ ...own, [KEY]: { ...mark, key, ...(isCounted && { at: history.length }) } });
    if (!isCounted) setTimeout(() => this._notePlace(id, most), COUNTED_AFTER);
  }

  /**
   * Notes an entry's place once the browser has counted it: WebKit gives the old length for a moment
   * where a script asked for it as the Navigation API told of the entry.
   *
   * @param id - The day whose entry it is
   * @param most - The longest the history can be with it, a frame having added a step where it is longer
   */
  private _notePlace(id: string, most: number): void {
    const mark = markHere();
    if (mark?.id !== id || history.length > most) return;
    note({ ...record(history.state), [KEY]: { ...mark, at: history.length } });
  }

  /**
   * A day closed by any other way out than the browser's; the card has drawn that already.
   *
   * @param day - The day
   */
  closed(day: HistoryDay): void {
    const id = this._byDay.get(day)?.id;
    this._forget(day);
    const chain = this._chain().map((each) => each.id);
    const at = id === undefined ? -1 : chain.indexOf(id);
    if (at < 0) return;
    // The days over a dialog are those of the card in full size, which goes with it.
    if (day.modal) {
      for (const each of chain.slice(at + 1)) {
        const above = this._entries.get(each)?.day.deref();
        if (above && !above.modal) this._forget(above);
      }
    }
    const top = chain[chain.length - 1];
    if (isOurs(top) && !this._entries.has(top) && this._isProven()) void this._stepOver();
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
    day.hide('left');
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
    const mark = markHere();
    if (mark?.id === undefined) return undefined;
    let closed = false;
    for (const { id } of this._chain().reverse()) {
      const day = this._entries.get(id)?.day.deref();
      if (!day) continue;
      // One that stays keeps the page, as Home Assistant's own dialogs do.
      if (day.modal && day.hide('route') === false) return new Promise(() => {});
      closed = true;
      this._forget(day);
      if (!day.modal) day.hide('left');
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
  private _chain(mark: Mark | null = markHere() ?? null): Place[] {
    const { id, at, under } = mark ?? { under: [] };
    return id === undefined ? [] : [...under, { id, at }];
  }

  private _arrived(): void {
    this._index = navigation()?.currentEntry?.index;
    this._mark = markHere();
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
    const { at } = markHere() ?? {};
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
      gone.hide('left');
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
    // Only on the entries right under it, which are this page's.
    if (back < 1 || back > mark!.under.length + 1) return;
    const left = navigation()?.entries?.()[before ?? -1]?.url;
    const url = left ? new URL(left) : undefined;
    const search = own ?? (url?.pathname === location.pathname ? url.search : undefined);
    if (search === undefined || search === location.search) return;
    history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`);
  }

  /** The browser arrived on an entry. */
  private _landed(): void {
    const { steps: asked, to } = this._step ?? {};
    const over = this._over;
    this._over = undefined;
    this._step?.end();
    const before = this._index;
    const beforeDays = this._chain(this._mark ?? null);
    // The same page as before is drawn; one come to is on its way in after this event.
    const stays = this._page?.path === location.pathname;
    this._arrived();
    const state = record(history.state);
    // Where the browser doesn't say, going on from an entry of ours is forward, and so is coming
    // back to the one just stepped over.
    const forward =
      this._index === undefined
        ? asked === 1 || (asked === undefined && over !== undefined && markHere()?.id === over)
        : before !== undefined && this._index > before;
    // Pressed again before the page was on that entry: the next Back, which has one thing to close.
    const again = to !== undefined && !this._chain().some(({ id }) => id === to);
    if (this._leaveBehind() && again) {
      this._go(1);
      return;
    }
    // A dialog of Home Assistant's own, which it is on its way back from itself, or a level of one.
    if (state.dialog || state.dialogData) return;
    if (stays && !document.hidden) this._prune();
    if (!this._closeAbove(again, beforeDays)) return;
    const mark = markHere();
    if (!isOurs(mark?.id)) return;
    const day = this._entries.get(mark!.id!)?.day.deref();
    // One that closed as the page went back to it, too, is not to be gone on from.
    if (!day) this._pass(forward && to === undefined, this._isNext(mark!.id!, before));
    else if (!day.isConnected()) this._lookAgain(DRAWN_AFTER);
  }

  /** The levels open, the last opened first. */
  private _openLevels(): Array<readonly [Entry, HistoryDay]> {
    const all: Array<readonly [Entry, HistoryDay]> = [];
    for (const [id, entry] of [...this._entries].reverse()) {
      const day = entry.day.deref();
      if (day) all.push([entry, day]);
      else this._entries.delete(id);
    }
    return all;
  }

  /**
   * Closes the dialogs opened on another page than the browser is on, whatever they hold.
   *
   * @returns Whether there was one
   */
  private _leaveBehind(): boolean {
    let left = false;
    for (const [{ path }, day] of this._openLevels()) {
      if (!day.modal || path === location.pathname) continue;
      left = true;
      this._forget(day);
      day.hide('left');
    }
    return left;
  }

  /**
   * Shows the days the entry the page is on stands for, and closes what lies over them, the last
   * opened first. Where one stays, the page goes back to its entry.
   *
   * @param one - Whether to close one alone, whatever the browser went back past
   * @param before - The levels named by the previous browser entry
   * @returns Whether none stayed
   */
  private _closeAbove(one: boolean, before: ReadonlyArray<Place>): boolean {
    const began = performance.now();
    const shown = this._chain().map(({ id }) => id);
    const levels = this._openLevels().filter(([{ waiting }]) => !waiting);
    const above = levels.filter(([{ id }]) => !shown.includes(id));
    // A menu over a day in full size comes before the day.
    const modal = levels.find(([, day]) => day.modal);
    if (above.length && modal && !above.includes(modal) && modal[1].hide('inside') === false) {
      this._go(above.length, above[0][0].id);
      return false;
    }
    const days = new Map(levels.map(([{ id }, day]) => [id, day]));
    const visits = (ids: ReadonlyArray<string>) =>
      ids.flatMap((id) => {
        const day = days.get(id);
        return day ? [day] : [];
      });
    const target = visits(shown);
    let resolved = !(one && above.length > 1) && !above.some(([, day]) => day.modal);
    const visit: HistoryVisit = {
      began,
      before: visits(before.map(({ id }) => id)),
      get after() {
        return resolved ? target : null;
      },
    };
    for (const [at, [{ id }, day]] of above.entries()) {
      if (one && at > 0) {
        this._go(above.length - at, id);
        return false;
      }
      if (day.modal) {
        if (day.hide('back') === false) {
          this._go(above.length - at, id);
          return false;
        }
        this._forget(day);
      } else if (day.isConnected()) {
        resolved = !(one && above.length > 1) && !above.slice(at + 1).some(([, day]) => day.modal);
        day.hide('back', visit);
      }
    }
    resolved = true;
    for (const [{ id }, day] of levels.reverse())
      if (shown.includes(id) && day.isConnected()) day.showAgain(visit);
    return true;
  }

  /** Hears of a page navigated to under a dialog, and of one shown again as it was left. */
  private _guard(): void {
    this._listen();
    if (this._guarding) return;
    this._guarding = true;
    window.addEventListener('location-changed', (ev) =>
      this._routed((ev as CustomEvent<{ replace?: boolean } | null>).detail?.replace === true),
    );
    window.addEventListener('pageshow', (ev) => ev.persisted && this._landed());
  }

  /**
   * A page was navigated to. Home Assistant asks its own dialogs first and stays where one does; the
   * card's it doesn't know of, so they are asked now, and where one stays the page is put back before
   * anything is drawn.
   *
   * @param replaced - Whether the page took the place of the dialog's entry, rather than follow it
   */
  private _routed(replaced: boolean): void {
    const { id, at, path } = this._mark ?? {};
    const isAway = path !== undefined && path !== location.pathname;
    if (id !== undefined && at !== undefined && isAway && !replaced) {
      if (history.length === at + 1) this._next.add(id);
      else this._next.delete(id);
    }
    for (const [entry, day] of this._openLevels()) {
      if (!day.modal || entry.path === location.pathname) continue;
      if (day.hide('route') !== false) {
        this._forget(day);
        continue;
      }
      const under = this._openLevels()
        .filter((each) => each[0].path === entry.path && each[0] !== entry && !each[0].waiting)
        .map(([{ id }]): Place => ({ id }))
        .reverse();
      const key = navigation()?.currentEntry?.key;
      const mark: Mark = { id: entry.id, modal: true, path: entry.path, key, under };
      history.replaceState({ from: entry.path, [KEY]: mark }, '', entry.url);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: true } }));
      if (!replaced) this._go(-1, entry.id);
      return;
    }
    if (isAway) this._arrived();
  }

  /**
   * Whether the browser came one entry on or back to one that another page follows with nothing between.
   * It is on the entry itself then, not on a step a frame took over it, whatever the page now draws.
   */
  private _isNext(id: string, before = NaN): boolean {
    return this._next.has(id) && Math.abs(before - (this._index ?? NaN)) === 1;
  }

  /**
   * Steps over the entry of a day that is gone, once it is proven to be the card's own step.
   *
   * @param forward - Whether the browser came to it going forward
   * @param isOn - Whether it is known to be on that entry itself
   */
  private _pass(forward: boolean, isOn: boolean): void {
    if (isOn || this._isProven()) void this._stepOver(forward);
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
      const mark = markHere();
      const gone = isOurs(mark?.id) && !this._isAlive(mark!.id!);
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
    const mark = markHere();
    const { under = [], at = NaN } = mark ?? {};
    let steps = -1;
    for (let each = under.length - 1; each >= 0; each -= 1) {
      const { id, at: place } = under[each];
      if (!isOurs(id) || this._isAlive(id)) break;
      if (place !== at + steps && !this._hasNoFrame()) break;
      steps -= 1;
    }
    // The lowest of them, which Forward would come to first.
    const lowest = (under[under.length + steps + 1] ?? mark)?.id;
    if (forward && (pagesAhead() ?? 1) > 0) steps = 1;
    return this._go(steps, undefined, (arrived) => {
      if (steps < 0) this._over = lowest;
      if (arrived) return;
      // Nothing ahead of it, where the browser didn't say.
      if (steps === 1) {
        void this._stepOver();
        return;
      }
      // Nothing behind it: an app cleared its history. The entry stays, as one like any other.
      const id = markHere()?.id;
      if (id === undefined || this._entries.has(id)) return;
      const rest = { ...record(history.state) };
      delete rest[KEY];
      history.replaceState(rest, '');
    });
  }

  /**
   * Has the browser go some steps, which `_landed` then hears of.
   *
   * @param steps - How many, back where negative
   * @param to - The level whose entry that is, where it stays
   * @param over - Told once it is over, whether the browser has arrived
   * @returns Resolves then
   */
  private _go(
    steps: number,
    to?: string,
    over: (arrived: boolean) => void = () => {},
  ): Promise<void> {
    this._step?.end();
    let resolve: () => void = () => {};
    const done = new Promise<void>((settle) => (resolve = settle));
    const finish = (arrived: boolean) => {
      clearTimeout(timer);
      this._step = null;
      over(arrived);
      resolve();
    };
    const timer = setTimeout(() => finish(false), STEP_TIMEOUT);
    this._step = { done, end: () => finish(true), steps, to };
    this._search = to === undefined && steps < 0 ? location.search : undefined;
    history.go(steps);
    return done;
  }

  /** Whether a step back is under way: ours, or a dialog's that is closing. */
  private _isBusy(): boolean {
    return this._step !== null || Boolean(record(history.state).dialog);
  }

  /** Waits until no step back is under way. */
  private async _settled(): Promise<boolean> {
    const until = performance.now() + SETTLE_TIMEOUT;
    while (this._isBusy()) {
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
}

/** The one history of the page's opened days and dialogs. */
export const dayHistory = new DayHistory();
