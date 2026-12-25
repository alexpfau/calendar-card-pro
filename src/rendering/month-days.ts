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
  readonly box: HTMLElement;
  /** What was selected, by identity, on which page. */
  readonly selection: unknown;
  readonly page: string | null;
  readonly day: string;
  /** The day's own place in the list, which moves as the days above it change. */
  top: number;
}

/** A day of the list as drawn, by its place among them. */
const dayOf = (section: Element): string => (section as HTMLElement).dataset.day ?? '';

/** The list's days, and where it stands among them. */
export class MonthDays {
  private _place: Place | null = null;
  /** Where the card itself last scrolled the list to, which is no reading. */
  private _put: number | null = null;
  private _settling?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;
  private _watched: Element | null = null;

  constructor(private readonly _host: MonthDaysHost) {}

  /** The list, where one is drawn. */
  get box(): HTMLElement | null {
    return this._host.root().querySelector<HTMLElement>('.month-days');
  }

  private _sections(box: HTMLElement): HTMLElement[] {
    return [...box.querySelectorAll<HTMLElement>(':scope > .month-days-run > [data-day]')];
  }

  /**
   * Brings the list to the day selected where the selection or the page is another than it last
   * stood for, and otherwise keeps the reader's place where the days above it have changed. Called
   * after every update.
   *
   * @param selection - What is selected, by identity, or null for the page's own day
   * @param page - The page shown
   * @param day - The day selected, `YYYY-MM-DD`
   */
  sync(selection: unknown, page: string | null, day: string): void {
    const box = this.box;
    this._observe(box);
    if (!box) {
      this._place = null;
      return;
    }
    if (box.clientHeight === 0) return;
    this._room(box);
    const was = this._place;
    const section = this._sections(box).find((each) => dayOf(each) === day);
    if (!section) return;
    if (was?.box === box && was.selection === selection && was.page === page && was.day === day) {
      this._keep();
      return;
    }
    this._place = { box, selection, page, day, top: section.offsetTop };
    this._scrollTo(box, section.offsetTop);
  }

  /** Keeps the reader's place in its day where the days above it are taller or shorter than they were. */
  private readonly _keep = (): void => {
    const place = this._place;
    if (place) this._room(place.box);
    const section = place && this._sections(place.box).find((each) => dayOf(each) === place.day);
    if (!place || !section) return;
    const moved = section.offsetTop - place.top;
    if (moved === 0) return;
    place.top = section.offsetTop;
    this._scrollTo(place.box, place.box.scrollTop + moved);
  };

  /**
   * The first thing the keyboard can go to in the list from a day on.
   *
   * @param from - The day, `YYYY-MM-DD`
   * @returns It, or undefined
   */
  firstTarget(from: string): HTMLElement | undefined {
    const box = this.box;
    for (const section of box ? this._sections(box) : []) {
      if (dayOf(section) < from) continue;
      const target = section.querySelector<HTMLElement>('button, a[href], [tabindex="0"]');
      if (target) return target;
    }
    return undefined;
  }

  private _scrollTo(box: HTMLElement, top: number): void {
    if (Math.abs(box.scrollTop - top) >= 1) box.scrollTop = top;
    this._put = box.scrollTop;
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
    if (this._put !== null && Math.abs(box.scrollTop - this._put) < 1) return;
    this._put = null;
    const sections = this._sections(box);
    const first = sections[0];
    if (!first) return;
    // A day is read once its name has pushed the one before it halfway out.
    const line =
      box.scrollTop + (first.querySelector('.month-day-list-header')?.clientHeight ?? 0) / 2;
    let at = 0;
    for (let from = 0, to = sections.length - 1; from <= to;) {
      const middle = (from + to) >> 1;
      if (sections[middle].offsetTop <= line) {
        at = middle;
        from = middle + 1;
      } else {
        to = middle - 1;
      }
    }
    const day = dayOf(sections[at]);
    const top = sections[at].offsetTop;
    const read = this._host.read(day);
    if (this._place) this._place = { ...this._place, box, day, top, selection: READ };
    if (!read && this._settling === undefined) return;
    clearTimeout(this._settling);
    this._settling = setTimeout(() => {
      this._settling = undefined;
      this._host.settled();
    }, SETTLED);
  };

  /** Lets go of the list, as the card leaves the page. */
  stop(): void {
    clearTimeout(this._settling);
    this._settling = undefined;
    this._watch?.disconnect();
    this._watched = null;
    this._place = null;
  }
}

/** What the selection is, by identity, while it is the day being read. */
export const READ = Symbol('read');
