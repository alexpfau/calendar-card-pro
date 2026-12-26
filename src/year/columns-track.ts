/**
 * The track the months of a year stand on, side by side or one under another: four years of them, a
 * year before the one holding today to two after it, scrolled and resting on whole months. It says
 * which month is the first in view, and brings another one there.
 *
 * Months are counted in months since year 0, so that a page is a sum.
 */

const YEAR = 12;

/**
 * How many months on each side have their days with the first picture and with a page turned: what one
 * flick brings.
 */
const NEAR = 4;

/** How many pages at most a scroll begun here passes. */
const FAR = 2;

/** How long a scroll begun here may stand still before it is taken to have ended somewhere else. */
const STILL = 160;

/** Months from the first of them to the last. */
export type MonthRange = readonly [first: number, last: number];

/** What the track is laid out by. */
export interface TrackLayout {
  /** The first month of the year that holds today, and today's. */
  readonly start: number;
  readonly now: number;
  /** How many whole months are in view from a month on, one at least. */
  whole(first: number): number;
  /** The first month in view where one is the last. */
  upTo(last: number): number;
  /** The first month to show one from where that is in view: itself, or the first of its year. */
  lands(month: number): number;
  /** How far it is from one month to a later one, in pixels. */
  between(from: number, to: number): number;
  /**
   * How many months on each side have their days before a scroll begins, since none is drawn on its way
   * (`TrackForm._monthsNow`): more than a strong turn of a mouse's wheel or a flick brings.
   */
  readonly ahead: number;
  /** Whether it rests on whole years alone, each from where years begin. */
  readonly byYear: boolean;
  /** How much of the months is in view, where one of them may be longer than that. */
  readonly view?: number;
  /** Whether how high a month is may still change, as its events are still to come. */
  waits?(month: number): boolean;
  /** What it was laid out for, however much its months hold. */
  readonly room: string;
  /** What its months' places come from: it stands where it did as long as this is the same. */
  readonly places: string;
}

/**
 * Where a track stands, as months rather than pixels. A year's events may arrive once it is there and
 * change how many months fit, so it is held by what was asked for: a month at its top, and maybe one
 * that is to be in view with it, or the last one in view. A page turned from one that still waits for
 * its events is the page after that or before it, whatever that turns out to hold; without a stop to
 * count from that is home.
 */
type Stop =
  | { readonly from: number; readonly keeps?: number }
  | { readonly to: number }
  | { readonly by: -1 | 1; readonly of: Stop | undefined };

/**
 * The layout of months all as wide as one another.
 *
 * @param by - Where the year begins and today is, how many months are in view, and how wide one is
 * @returns It
 */
export const evenly = ({
  start,
  now,
  count,
  month,
}: {
  readonly start: number;
  readonly now: number;
  readonly count: number;
  readonly month: number;
}): TrackLayout => ({
  start,
  now,
  whole: () => count,
  upTo: (last) => last - count + 1,
  lands: (month) => month,
  between: (from, to) => (to - from) * month,
  // Of the narrowest there are, a thousand pixels pass ten; and a whole year goes on to all of the next.
  ahead: 12,
  byYear: count === YEAR,
  room: `${count} ${month}`,
  places: String(month),
});

/** What it asks of the view. */
export interface TrackHost {
  rightToLeft(): boolean;
  /** Whether it is scrolled up and down. */
  readonly down?: boolean;
  /** Another month is the first in view. */
  moved(): void;
}

export class Track {
  constructor(private readonly _host: TrackHost) {}

  /** Where it stands, or undefined at home. */
  private _stop: Stop | undefined;
  /** Whether somebody turned or scrolled it since a month was last brought into view. */
  private _isRead = false;
  /** Whether the months further out are drawn too, once what is in view stands ({@link TrackLayout.ahead}). */
  isFilled = false;
  /** How many years on the track's own four begin, for a day that lies past them. */
  private _around = 0;
  private _layout: TrackLayout | undefined;
  private _element: HTMLElement | undefined;
  /** What the element was last placed for, and on which month. */
  private _placed = '';
  private _at: number | undefined;
  /** Whether the next place is scrolled to, rather than stood on. */
  private _glides = false;
  /** Where a scroll begun here leads, and what ends it where it doesn't arrive. */
  private _leads: number | undefined;
  private _still: ReturnType<typeof setTimeout> | undefined;
  /** The month that was first before, while the track scrolls from it. */
  private _from: number | undefined;

  /**
   * Takes what the months are drawn with.
   *
   * @param layout - How many fit, how far apart they are, and where today is
   */
  lay(layout: TrackLayout): void {
    // In another room the month at the top stays there.
    if (this._stop && this._layout && this._layout.room !== layout.room) {
      this._stop = { from: this.first, ...('keeps' in this._stop && { keeps: this._stop.keeps }) };
    }
    this._layout = layout;
  }

  private get _laid(): TrackLayout {
    return this._layout!;
  }

  /** The first and the last month of the track. */
  get ends(): readonly [first: number, last: number] {
    const first = this._laid.start + (this._around - 1) * YEAR;
    return [first, first + 4 * YEAR - 1];
  }

  /**
   * The month home begins with, in the year that holds today: the year's first while today's is in view
   * beside it, else today's, or an earlier one so that the year's last ends the page.
   */
  get home(): number {
    const { start, now } = this._laid;
    const inView = now < start + this._laid.whole(start);
    return inView ? start : Math.min(now, this._laid.upTo(start + YEAR - 1));
  }

  /** The first month in view. */
  get first(): number {
    return this._firstAt(this._stop);
  }

  private _firstAt(stop: Stop | undefined): number {
    if (!stop) return this._aligned(this.home);
    if ('from' in stop) {
      const { from, keeps = from } = stop;
      const isKept = keeps >= from && keeps < from + this._laid.whole(from);
      return this._aligned(isKept ? from : keeps);
    }
    return 'to' in stop
      ? this._aligned(this._laid.upTo(stop.to))
      : this._firstAt(this._beside(stop.of, stop.by));
  }

  /** The page before one or after it, by the months that one holds now: none between is left out. */
  private _beside(stop: Stop | undefined, by: -1 | 1): Stop {
    const first = this._firstAt(stop);
    return by > 0 ? { from: first + this.countFrom(first) } : { to: first - 1 };
  }

  /** Whether the months of a page may still take another height. */
  private _waits(stop: Stop | undefined): boolean {
    if (!this._laid.waits) return false;
    const first = this._firstAt(stop);
    return Array.from({ length: this.countFrom(first) }, (_, at) => first + at).some((month) =>
      this._laid.waits!(month),
    );
  }

  /** The same place by months of its own, as far as what it is counted from has its events. */
  private _settled(stop: Stop | undefined): Stop | undefined {
    if (!stop || !('of' in stop)) return stop;
    const of = this._settled(stop.of);
    return (of && 'of' in of) || this._waits(of)
      ? { by: stop.by, of }
      : this._standing(this._beside(of, stop.by));
  }

  /** Has it stand by months of its own once the pages it was turned from have their events. */
  settle(): void {
    if (!this.moves) this._stop = this._settled(this._stop);
  }

  /** The months of the pages it is counted from, whose events it waits for though they are out of view. */
  get awaited(): number[] {
    const months: number[] = [];
    for (let stop = this._stop; stop && 'of' in stop; stop = stop.of) {
      const first = this._firstAt(stop.of);
      months.push(first, first + this.countFrom(first) - 1);
    }
    return months;
  }

  /** The page before the months in view or after them. */
  private _page(by: -1 | 1): Stop {
    return this._waits(this._stop) ? { by, of: this._stop } : this._beside(this._stop, by);
  }

  /** How many whole months are in view. */
  get count(): number {
    return this.countFrom(this.first);
  }

  /** How many would be, with another one first. */
  countFrom(first: number): number {
    return this._laid.whole(first);
  }

  /** The first month of the last page there is. */
  get lastPage(): number {
    return this._laid.upTo(this.ends[1]);
  }

  /**
   * The months to draw days for: those in view, those a scroll passes, and those one may bring. Until
   * nothing moves that is the nearest of these alone, and what is drawn of the others stays.
   *
   * @param drawn - The first and the last month drawn before, where they were as large
   * @returns The first and the last
   */
  reach(drawn?: MonthRange): MonthRange {
    const [from, to] = [this.first, this._from ?? this.first].sort((a, b) => a - b);
    const last = to + this._laid.whole(to) - 1;
    const { ahead } = this._laid;
    if (this.isFilled) return [from - ahead, last + ahead];
    const near = [from - NEAR, last + NEAR] as const;
    if (!drawn || drawn[0] > near[1] || drawn[1] < near[0]) return near;
    return [
      Math.min(near[0], Math.max(drawn[0], from - ahead)),
      Math.max(near[1], Math.min(drawn[1], last + ahead)),
    ];
  }

  /** Whether a scroll begun here is still on its way. */
  get glides(): boolean {
    return this._leads !== undefined;
  }

  /** Whether it is still to be brought where it was turned to, or on its way there. */
  get moves(): boolean {
    return this._glides || this.glides;
  }

  /** How many years on the years of the track begin and end. */
  get span(): readonly [first: number, last: number] {
    return [this._around - 1, this._around + 2];
  }

  /** The month that was first before, while the track scrolls from it. */
  get passing(): number | undefined {
    return this._from;
  }

  /** Whether somebody turned or scrolled it since a month was last brought into view. */
  get isRead(): boolean {
    return this._isRead;
  }

  /** Whether other months are in view than at home. */
  get away(): boolean {
    return this._layout !== undefined && this.first !== this._aligned(this.home);
  }

  /** A whole year in view begins where years do, and no page leaves the track. */
  private _aligned(month: number): number {
    const { byYear, start } = this._laid;
    const at = byYear ? start + Math.floor((month - start) / YEAR) * YEAR : month;
    const [first, last] = this.ends;
    return Math.min(this._laid.upTo(last), Math.max(first, at));
  }

  /**
   * Turns a page of the months in view.
   *
   * @param by - -1 for back, 1 for on
   * @param glides - Whether it is scrolled to, rather than there at once
   * @returns Whether there was one to turn to
   */
  turn(by: -1 | 1, glides = true): boolean {
    const before = this.first;
    if (this.pageBeside(by) === undefined) return false;
    this._go(this._page(by));
    this._glides &&= glides;
    this._isRead ||= this.first !== before;
    return this.first !== before;
  }

  /** The first month of the page that way, or undefined where there is none. */
  pageBeside(by: -1 | 1): number | undefined {
    const first = this._firstAt(this._page(by));
    return first === this.first ? undefined : first;
  }

  /** Goes back to the months of today, the track with it. */
  goHome(): void {
    const before = this.first;
    this._around = 0;
    this._isRead = false;
    this._go(undefined, before);
  }

  /**
   * Brings a month into view: as the first one, unless it is in view already.
   *
   * @param month - The month
   */
  show(month: number): void {
    const { start } = this._laid;
    const before = this.first;
    this._isRead = false;
    const [first, last] = this.ends;
    if (month < first || month > last) this._around = Math.floor((month - start) / YEAR);
    if (month < before || month >= before + this.count) {
      this._go({ from: this._laid.lands(month), keeps: month }, before);
    }
  }

  /**
   * Brings a month into view with as few others turned as it takes, for a reader who goes there.
   *
   * @param month - The month
   * @returns Whether the track holds it
   */
  bring(month: number): boolean {
    const [first, last] = this.ends;
    if (month < first || month > last) return false;
    const before = this.first;
    if (month >= before && month < before + this.count) return true;
    this._isRead = true;
    // A whole year is turned to; of fewer months it comes in from its side.
    this._go(month < before || this._laid.byYear ? { from: month } : { to: month }, before);
    return true;
  }

  /** Where to stand: nowhere of its own where that is home, which goes on with the days. */
  private _standing(stop: Stop): Stop | undefined {
    const { home } = this;
    const [first, last] = this.ends;
    const isHome = home >= first && home <= last && this._firstAt(stop) === this._aligned(home);
    return isHome ? undefined : stop;
  }

  private _go(stop: Stop | undefined, before = this.first): void {
    this._stop = stop && this._standing(stop);
    const { first } = this;
    if (first === before) return;
    // From far away it comes in over its last pages alone: what is between is worth no drawing.
    const far = FAR * this.count;
    this._from = Math.min(first + far, Math.max(first - far, before));
    this._glides = true;
    this.isFilled = false;
    this._host.moved();
  }

  /**
   * Has the track stand where it should, once the months are drawn.
   *
   * @param element - What scrolls
   * @param top - Where the days of months side by side should stand, or undefined to leave them
   */
  place(element: HTMLElement, top?: number): void {
    if (element !== this._element) {
      this._element?.removeEventListener('scroll', this._scrolled);
      element.addEventListener('scroll', this._scrolled, { passive: true });
      this._element = element;
      this._placed = '';
    }
    const laid = this._laidOn(element);
    const left = this._way * this._laid.between(this.ends[0], this.first);
    const stays = laid === this._placed && this.first === this._at;
    const glides = this._glides && laid === this._placed;
    this._glides = false;
    // Both ways in one: a scroller asked for its days alone would stop on its way to a month.
    if (glides || (stays && top !== undefined && this._leads !== undefined)) {
      this._leads = left;
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const passes = this._laid.between(this.ends[0], this._from ?? this.first) * this._way;
      if (!calm && glides && Math.abs(this._along - left) > Math.abs(passes - left) + 1) {
        this._along = passes;
      }
      const to = this._host.down ? { top: left } : { left, top };
      element.scrollTo({ ...to, behavior: calm ? 'auto' : 'smooth' });
      this._waitStill();
    } else {
      if (!stays) {
        this._end();
        this._along = left;
      }
      if (top !== undefined) element.scrollTop = top;
    }
    this._placed = laid;
    this._at = this.first;
  }

  /** Lets go of what scrolls, as the card shows something else. */
  leave(): void {
    this._element?.removeEventListener('scroll', this._scrolled);
    this._element = undefined;
    this._placed = '';
    this._from = undefined;
    this.isFilled = false;
    this._end();
  }

  /** Which way the months run: a scroller counts back from 0 where they run to the left. */
  private get _way(): 1 | -1 {
    return this._host.rightToLeft() && !this._host.down ? -1 : 1;
  }

  /** What the months were laid out for on it. */
  private _laidOn({ clientWidth, clientHeight }: HTMLElement): string {
    const { places } = this._laid;
    return `${this._host.down ? clientHeight : clientWidth} ${places} ${this.ends[0]}`;
  }

  /** How far it is scrolled along the months. */
  private get _along(): number {
    const { scrollTop, scrollLeft } = this._element!;
    return this._host.down ? scrollTop : scrollLeft;
  }

  private set _along(px: number) {
    if (this._host.down) this._element!.scrollTop = px;
    else this._element!.scrollLeft = px;
  }

  /** A scroll is over: the months it passed are drawn no longer. */
  private _end(): void {
    clearTimeout(this._still);
    this._leads = undefined;
    if (this._from === undefined) return;
    this._from = undefined;
    this._host.moved();
  }

  private _waitStill(): void {
    clearTimeout(this._still);
    const from = this._along;
    const still = (this._still = setTimeout(() => {
      // A page too busy to say so may still be scrolling: two frames tell.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (this._still !== still || this._leads === undefined || !this._element) return;
          if (Math.abs(this._along - from) >= 1) {
            this._waitStill();
            return;
          }
          this._end();
          this._read();
        }),
      );
    }, STILL));
  }

  private readonly _scrolled = (): void => {
    if (this._leads === undefined) {
      this._read();
      return;
    }
    // The month it leads to is said to be first already.
    if (Math.abs(this._along - this._leads) >= 1) {
      this._waitStill();
      return;
    }
    // Its last fraction of a pixel too, which drawing the months anew would stop it short of.
    if (this._host.down) this._along = this._leads;
    this._end();
  };

  /** Takes in where somebody scrolled it. */
  private _read(): void {
    const element = this._element;
    const { byYear, start } = this._laid;
    // What a browser moves while the months take another size says nothing of a reader.
    if (!element || this._placed !== this._laidOn(element)) return;
    const at = this._nearest(Math.abs(this._along));
    const near = byYear ? start + Math.round((at - start) / YEAR) * YEAR : at;
    const first = this._aligned(near);
    if (first === this.first) return;
    this._stop = this._standing({ from: first });
    this._at = first;
    this._isRead = true;
    this._host.moved();
  }

  /**
   * The month that begins nearest to a place on the track, or the one that fills the view there: a
   * month longer than that is read on from its start until the next one is at the top.
   */
  private _nearest(px: number): number {
    const [begins, ends] = this.ends;
    const { view = Infinity } = this._laid;
    let at = 0;
    for (let month = begins; month < ends; month++) {
      const next = at + this._laid.between(month, month + 1);
      if (px - at <= next - px || (next - at > view && next - px >= 1)) return month;
      at = next;
    }
    return ends;
  }
}
