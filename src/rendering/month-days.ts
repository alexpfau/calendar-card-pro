/**
 * The Day List beside a small month, where it runs through every day the weeks show: which day is
 * being read, and where a day pressed in the weeks, a page turned or a change of what the days hold
 * leaves the list.
 *
 * The list leads. A reader's scroll makes the day at its top the selected one, which the weeks mark;
 * the weeks never move the list, and only a day chosen does, at once. A day read this way is marked on
 * the cells themselves, as a render of the card for every day a scroll passes would cost an old tablet
 * its frames; what else of the card depends on it waits for the scroll to settle.
 */

/** How long after its last scroll a list counts as at rest, in milliseconds. */
const SETTLED = 200;

/** How tall the list is, which it hands its last day. */
const ROOM = '--calendar-card-month-days-room';

/** What the list asks of the month. */
export interface MonthDaysHost {
  root(): ParentNode;
  /** The day a reader's scroll has brought to the top, `YYYY-MM-DD`; false where it was already. */
  read(day: string): boolean;
  /** The scroll that read other days has come to rest. */
  settled(): void;
}

/** Where the list stands for a selection: what it was brought to, and where that was then. */
interface Place {
  /** The list as drawn, or null while none is: a day opened inside the card takes its place. */
  box: HTMLElement | null;
  /** What was selected, by identity, on which page. */
  readonly selection: unknown;
  readonly page: string | null;
  readonly day: string;
  /** The day's own place in the list, which moves as the days above it change, and its height. */
  top: number;
  height: number;
  /** How far the list was scrolled. */
  at: number;
}

/** The list's days as laid out, read once per layout so that a scroll only compares numbers. */
interface Laid {
  readonly days: ReadonlyArray<string>;
  /** Where each day begins, and after the last where it ends. */
  readonly tops: ReadonlyArray<number>;
  /** How tall a day's name is, which stays at the top. */
  readonly name: number;
}

/** A day of the list as drawn, by its place among them. */
const dayOf = (section: Element): string => (section as HTMLElement).dataset.day ?? '';

/**
 * The day a height of the list falls in, by its place among them.
 *
 * @param tops - Where each day begins, and after the last where it ends
 * @param y - The height
 * @returns The last day that begins there or before, or the first
 */
function dayAt(tops: ReadonlyArray<number>, y: number): number {
  let index = 0;
  for (let from = 0, to = tops.length - 2; from <= to;) {
    const middle = (from + to) >> 1;
    if (tops[middle] <= y) {
      index = middle;
      from = middle + 1;
    } else {
      to = middle - 1;
    }
  }
  return index;
}

/** What the keyboard can go to. */
const TARGETS = 'button, a[href], [tabindex="0"]';

/** The list's days, and where it stands among them. */
export class MonthDays {
  private _place: Place | null = null;
  private _laid: Laid | null = null;
  /** Where the card itself last scrolled the list to, which is no reading. */
  private _put: number | null = null;
  /** The day whose name stays over its rows. */
  private _pinned?: HTMLElement;
  private _settling?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;
  private _watched: Element | null = null;
  /** The day at which the keyboard came in from the weeks, whose first target leads back to them. */
  private _entered: string | null = null;

  constructor(private readonly _host: MonthDaysHost) {}

  /** The list, where one is drawn. */
  get box(): HTMLElement | null {
    return this._host.root().querySelector<HTMLElement>('.month-days');
  }

  private _sections(box: HTMLElement): HTMLElement[] {
    return [...box.querySelectorAll<HTMLElement>(':scope > .month-days-run > [data-day]')];
  }

  /** Reads where each day is laid out: after an update and as a size changes, never on a scroll. */
  private _measure(box: HTMLElement): Laid {
    const sections = this._sections(box);
    const last = sections[sections.length - 1];
    this._laid = {
      days: sections.map(dayOf),
      tops: [
        ...sections.map((section) => section.offsetTop),
        ...(last ? [last.offsetTop + last.offsetHeight] : []),
      ],
      name: box.querySelector<HTMLElement>('.month-day-list-heading')?.offsetHeight ?? 0,
    };
    return this._laid;
  }

  /**
   * Brings the list to the day selected where the selection or the page is another than it last
   * stood for, and otherwise keeps the reader's place where the days above it have changed, or where
   * the list was away for a while. Called after every update.
   *
   * @param selection - What is selected, by identity, or null for the page's own day
   * @param page - The page shown
   * @param day - The day selected, `YYYY-MM-DD`
   */
  sync(selection: unknown, page: string | null, day: string): void {
    const box = this.box;
    this._observe(box);
    if (!box) {
      this.leave();
      return;
    }
    if (box.clientHeight === 0) return;
    this._room(box);
    const was = this._place;
    const same = was?.page === page && was.day === day;
    if (was && same && was.box === box && was.selection === selection) {
      this._keep();
      return;
    }
    const { days, tops } = this._measure(box);
    const index = days.indexOf(day);
    if (index < 0) return;
    const top = tops[index];
    const height = tops[index + 1] - top;
    // Another box for the same day is the list drawn again, where the reader left it.
    const offset = was && same && was.box !== box ? this._within(was, height) : 0;
    this._place = { box, selection, page, day, top, height, at: top + offset };
    this._scrollTo(box, top + offset);
  }

  /**
   * How far into its day a place still is once the day is another height: where it was, unless the day
   * no longer reaches that far, then as far as its last row.
   *
   * @param place - The place
   * @param height - The day's height now
   * @param at - How far the list was scrolled then
   * @returns The distance from the day's start
   */
  private _within(place: Place, height: number, at = place.at): number {
    const offset = at - place.top;
    const name = this._laid?.name ?? 0;
    if (height >= place.height || offset < height - name / 2) return offset;
    return Math.max(0, height - 2 * name);
  }

  /** Keeps the reader's place in its day where the days above it, or the day, changed their heights. */
  private readonly _keep = (): void => {
    const place = this._place;
    const box = place?.box;
    if (!place || !box) return;
    this._room(box);
    const { days, tops } = this._measure(box);
    const index = days.indexOf(place.day);
    if (index < 0) return;
    const at = box.scrollTop;
    // A list that got shorter is moved up by the browser, which is no reading.
    const cut = at < place.at && at + box.clientHeight >= box.scrollHeight - 1;
    const top = tops[index];
    const height = tops[index + 1] - top;
    const target = top + this._within(place, height, cut ? place.at : at);
    place.top = top;
    place.height = height;
    place.at = target;
    // Where nothing moves, a scroll still to be heard stays the reader's.
    if (Math.abs(target - at) >= 1) this._scrollTo(box, target);
    else this._pin(box);
  };

  /**
   * Where Tab goes in the list from the weeks: the list itself where it takes focus, else the first
   * thing it can go to from a day on.
   *
   * @param from - The day, `YYYY-MM-DD`
   * @param at - Whether focus is on the list itself already
   * @returns It, or undefined
   */
  enter(from: string, at = false): HTMLElement | undefined {
    const box = this.box;
    if (!at && box?.tabIndex === 0) return box;
    for (const section of box ? this._sections(box) : []) {
      if (dayOf(section) < from) continue;
      const target = section.querySelector<HTMLElement>(TARGETS);
      if (!target) continue;
      this._entered = dayOf(section);
      return target;
    }
    return undefined;
  }

  /**
   * Whether Shift+Tab leads out of the list, back to where Tab came in: from the first target of the
   * day it came in at, or of the day read where focus came in another way.
   *
   * @param target - What has focus
   * @param read - The day being read, `YYYY-MM-DD`
   * @returns The list where it takes focus itself, true for the weeks, or false
   */
  leavesFrom(target: EventTarget | null, read: string): HTMLElement | boolean {
    if (!(target instanceof HTMLElement)) return false;
    const section = target.closest<HTMLElement>('.month-days-day');
    const day = section && dayOf(section);
    if (!section || day !== (this._entered ?? read)) return false;
    if (section.querySelector(TARGETS) !== target) return false;
    this._entered = null;
    const box = this.box;
    return box?.tabIndex === 0 ? box : true;
  }

  private _scrollTo(box: HTMLElement, top: number): void {
    if (Math.abs(box.scrollTop - top) >= 1) box.scrollTop = top;
    this._put = box.scrollTop;
    this._pin(box);
  }

  /**
   * Marks the day whose name stays over its own rows, which then has a ground under it
   * (`styles/pinned.ts`); a name still in its place has nothing under it.
   */
  private _pin(box: HTMLElement): void {
    const { tops } = this._laid ?? this._measure(box);
    const at = box.scrollTop;
    const index = dayAt(tops, at);
    const pinned = at > tops[index] ? this._sections(box)[index] : undefined;
    if (pinned === this._pinned) return;
    this._pinned?.removeAttribute('data-pinned');
    pinned?.setAttribute('data-pinned', '');
    this._pinned = pinned;
  }

  /** Tells the last day how tall the list is, which it is at least, so it too can come to the top. */
  private _room(box: HTMLElement): void {
    const height = `${box.clientHeight}px`;
    if (box.style.getPropertyValue(ROOM) !== height) box.style.setProperty(ROOM, height);
  }

  /** The list and what its days take are heard as a font loads or a size changes, with no update. */
  private _observe(box: HTMLElement | null): void {
    if (box === this._watched) return;
    this._watch?.disconnect();
    this._watched = box;
    const run = box?.firstElementChild;
    if (!box || !run || typeof ResizeObserver === 'undefined') return;
    this._watch ??= new ResizeObserver(this._keep);
    this._watch.observe(box);
    this._watch.observe(run);
  }

  /** A scroll of the list: the day now at its top is the one being read. */
  readonly scrolled = (ev: Event): void => {
    const box = ev.currentTarget as HTMLElement;
    // A list taken off the page is scrolled to its top by the browser, which says so afterward.
    if (box !== this._watched) return;
    this._pin(box);
    const at = box.scrollTop;
    if (this._put !== null && Math.abs(at - this._put) < 1) return;
    this._put = null;
    const { days, tops, name } = this._laid ?? this._measure(box);
    if (days.length === 0) return;
    // A day is read once its name has pushed the one before it halfway out.
    const index = dayAt(tops, at + name / 2);
    const day = days[index];
    const read = this._host.read(day);
    if (this._place) {
      const top = tops[index];
      const height = tops[index + 1] - top;
      this._place = { page: this._place.page, box, day, top, height, at, selection: READ };
    }
    if (!read && this._settling === undefined) return;
    clearTimeout(this._settling);
    this._settling = setTimeout(() => {
      this._settling = undefined;
      this._host.settled();
    }, SETTLED);
  };

  /**
   * Lets go of the list, as the card draws none or leaves the page. The reader's place stays, for the
   * list drawn again on the same day.
   */
  leave(): void {
    clearTimeout(this._settling);
    this._settling = undefined;
    this._watch?.disconnect();
    this._watched = null;
    this._laid = null;
    this._entered = null;
    if (this._place) this._place.box = null;
  }

  /** Forgets where the reader was, so the next draw stands at the day selected. */
  toStart(): void {
    this._place = null;
  }
}

/** What the selection is, by identity, while it is the day being read. */
export const READ = Symbol('read');
