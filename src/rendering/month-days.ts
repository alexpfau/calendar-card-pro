/**
 * The Day List beside a small month or under it, where it runs on through the days without an end: which day is
 * being read, and where a day pressed in the weeks, a page turned or a change of what the days hold
 * leaves the list.
 *
 * The list leads. A reader's scroll makes the day at its top the selected one, which the weeks mark;
 * the weeks never move the list, and only a day chosen does, at once. A day read this way is marked on
 * the cells themselves, as a render of the card for every day a scroll passes would cost an old tablet
 * its frames; what else of the card depends on it waits for the scroll to settle.
 *
 * Only the days near those in view have boxes (`_rests`, backlog item 1084). Three months of them made
 * some 14,000, and Safari walks every one on the page for each step of a scroll, twice on a phone: the
 * card heard of a scroll three times a second there, and passed over the days between.
 */

import { FADE, drawnScale } from './edge-fade';
import { keepNotch, notchOf } from './glide';
import { Landing, type Way } from './landing';
import { copyOf, dress } from './page-turn';
import { rowKey } from './reading-place';
import { SheetSlide } from './sheet-slide';
import { spansIn } from './step-scroll';
import { TIMING } from '../config/constants';
import * as Dates from '../utils/dates';
import { SLACK, type Span, dayAt, stepBack, stepOn } from '../utils/day-steps';
import { watchFingers } from '../utils/fingers';
import * as FormatUtils from '../utils/format';
import { prefersReducedMotion } from '../utils/media';
import * as Paging from '../utils/paging';
import { RESTS, watchSizes } from '../utils/rests';

/** The room above the first day, which the list writes on itself. */
const LEAD = '--calendar-card-month-days-lead';

/** The least height of the last day drawn, written alike. */
const ROOM = '--calendar-card-month-days-room';

/** Writes a style where it is another. */
function put(element: Element | null | undefined, name: string, px: number): void {
  const { style } = (element ?? {}) as Partial<HTMLElement>;
  if (style && style.getPropertyValue(name) !== `${px}px`) style.setProperty(name, `${px}px`);
}

/**
 * How much room stands empty above the first day drawn, in pixels. Days added above take theirs from
 * it, and give it back as they go, so what a reader sees never moves and the list is never scrolled
 * for it: a browser stops or jerks a finger's momentum where a script scrolls. More than one fling
 * covers; at rest it is made that much again (`even`). A scroll into it is a day further back
 * (`_readAbove`).
 */
const LEAD_PX = 40_000;

/**
 * How far past what is in view the days have boxes, in pixels at the least and in lists of its height:
 * more than a fling goes between two frames, and more than a reader or a key goes at once.
 */
const REACH_PX = 1_500;
const REACH_LISTS = 3;

/** How many steps like the last one of a scroll that covers besides. */
const REACH_STEPS = 6;

/** A day of such a list. Something on it may name its day as well. */
const DAY = '.month-days-day';

/** What the card itself writes on a day, which changes nothing of its height. */
const OWN = new Set([RESTS, 'style', 'data-pinned', 'data-turns']);

/** The least a day is taken to be high, in pixels, for how many a list holds. */
const LEAST_DAY = 8;

/** Where the days stand, for days that are no Day List: Agenda's Summary (`days-run.ts`). */
export interface DayParts {
  /** What scrolls. */
  readonly box: string;
  /**
   * Its days, each with its date in `data-day` and the day itself last in it. They stand in the one thing
   * it holds, with the room above them (`above`).
   */
  readonly days: string;
  readonly above: string;
  /** What of a day stands at the top as the day does, its rules above that. */
  readonly top: string;
  /** How tall a day is taken for that may be read. */
  readonly name: number;
  /**
   * Whether each is a few lines, so that a scroll always rests on one that fits (`landing.ts`). One taller
   * than its room ‹ and › go through by its rows, as they do through all of List's (`utils/day-steps.ts`).
   */
  readonly bySteps?: boolean;
  /** What stays over them at the top, as the names of List's lanes: how high it is, with the room under it. */
  readonly over?: (box: HTMLElement) => number;
}

/** What the list asks of the month. */
export interface MonthDaysHost {
  root(): ParentNode;
  /** The day a reader's scroll has brought to the top, `YYYY-MM-DD`; false where it was already. */
  read(day: string): boolean;
  /**
   * The scroll that read other days has come to rest.
   *
   * @param arrived - Whether at the day the card itself was scrolling to, if it was
   * @param into - How far into that day it was going
   */
  settled(arrived: boolean, into: number): void;
  /** The list is another height, whose days stand where they did. */
  resized?(): void;
  /** A turn (`turnTo`) is over. */
  turned?(): void;
  /** Days have boxes again: what is measured in them has to be before their heights are read. */
  woke?(days: ReadonlyArray<HTMLElement>): void;
  readonly parts?: DayParts;
  /** The day so many before one that is drawn, and how many that is, where not every date has one. */
  before?(day: string, count: number): { readonly day: string; readonly count: number };
}

/** Where the list stands for a selection: what it was brought to, and where that was then. */
interface Place {
  /** The list as drawn, or null while none is: a day opened inside the card takes its place. */
  box: HTMLElement | null;
  /** What was selected, by identity, and where the reader was put last. */
  readonly selection: unknown;
  readonly put: unknown;
  readonly day: string;
  /** The day's own place in the list, which moves as the days above it change, and its height. */
  top: number;
  height: number;
  /** Whether its events were still to come. */
  waits?: boolean;
  /**
   * The first day drawn and where it stood, while it was in view under a day read above it, which is
   * only drawn next: what is on screen stays, and the day at the top is read again.
   */
  under?: { readonly day: string; readonly top: number };
  /** How far the list was scrolled. */
  at: number;
}

/** Days a turn goes through that lie under one another as in the list, right under those of the one before. */
interface Stretch {
  days: HTMLElement[];
  /** The one that comes to the top, where it was turned to one of them. */
  goal?: HTMLElement;
  /** How far down in it. */
  within?: number;
}

/** The list's days as laid out, read once per layout so that a scroll only compares numbers. */
interface Laid {
  readonly box: HTMLElement;
  readonly sections: ReadonlyArray<HTMLElement>;
  readonly days: ReadonlyArray<string>;
  /** Where each day begins, and after the last where it ends. */
  readonly tops: ReadonlyArray<number>;
  /** Where each day itself begins, under its rules, and ends, before the room to the next. */
  readonly bodies: ReadonlyArray<number>;
  /** What of a pixel each of those is laid out past that, or NaN where it is drawn elsewhere, as on its way in. */
  readonly rests: ReadonlyArray<number>;
  readonly ends: ReadonlyArray<number>;
  /** Where the room under the days is measured from: their end, or the last one, which has it. */
  readonly foot: number;
  /** The days whose events are still to come. */
  readonly waits: ReadonlySet<string>;
  /** How tall a day's name is, which stays at the top. */
  readonly name: number;
}

/** What is on a day, one after another. */
interface Row extends Span {
  readonly row: Element;
}

/** Something that was in view: its day, what it is (`rowKey`), and how far down the list's box it began. */
interface Seen {
  readonly day: string;
  readonly key: string;
  readonly at: number;
}

/** A day of the list as drawn, by its place among them. */
const dayOf = (section: Element): string => (section as HTMLElement).dataset.day ?? '';

/** The line of a day's name while the way back stands over it: the name, and a to-do entry in it. */
export const COVERED_NAME =
  '.month-days-covered :is(.month-day-list-header, .todo-dl-after:not([data-under]))';

/** What the keyboard can go to. */
const TARGETS = 'button, a[href], [tabindex="0"]';

/** Those of a day, but for its name while the way back stands over it. */
const targetsOf = (day: Element | null | undefined): HTMLElement[] =>
  [...(day?.querySelectorAll<HTMLElement>(TARGETS) ?? [])].filter(
    (target) => !target.closest(COVERED_NAME),
  );

function giveBoxes(day: HTMLElement): void {
  day.removeAttribute(RESTS);
  day.style.removeProperty('height');
}

/** How tall a day is laid out, as CSS, to the fraction of a pixel where the browser says so. */
function heightOf(day: HTMLElement): string {
  const { height } = getComputedStyle(day);
  return /^[\d.]+px$/.test(height) ? height : `${day.offsetHeight}px`;
}

/** How much of a day has to be in view for something on it to be read, in pixels: a title's line. */
const READABLE = 24;

/** The list's days, and where it stands among them. */
export class MonthDays {
  private _place: Place | null = null;
  private _laid: Laid | null = null;
  /** Where the card itself last scrolled the list to, which is no reading. */
  private _put: number | null = null;
  /** The last wheel, and where the list stood, until the scroll it led to is heard. */
  private _wheel: { readonly ev: Event; readonly at: number } | null = null;
  /** Whether a reader's scroll before that is still to be heard of (`_hearLater`). */
  private _isUnheard = false;
  /** The day whose name stays over its rows. */
  private _pinned?: HTMLElement;
  private _settling?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;
  private _watched: Element | null = null;
  /** What is heard of the fingers on that list, and goes with it. */
  private _listens = new AbortController();
  /** The day at which the keyboard came in from the weeks, whose first target leads back to them. */
  private _entered: string | null = null;
  /** What the list was last to show while it was hidden, as on a tab turned away from. */
  private _hidden: Parameters<MonthDays['sync']> | null = null;
  /** How far the list was scrolled as the draw under way began (`beforeDraw`). */
  private _stood: number | null = null;
  /** What was wholly in view then, and how far down each of it, for one who reads on inside a day. */
  private _seen: ReadonlyArray<Seen> = [];
  /** Whether the list was hidden since it was last kept, whose place the browser may have lost. */
  private _gone = false;
  /**
   * Whether a finger is on the list, under which it is never scrolled but at a start that it can't go
   * past (`DayParts` alone). The room above the first day may
   * be less than none meanwhile, where the browser's own start was reached: the days then begin above it.
   */
  private _touched = false;
  /** The room left above the first day (`LEAD_PX`). */
  private _lead = LEAD_PX;
  /** Whether the list ends with its days, with no room above the first, and the last one as tall as it. */
  private _ends = false;
  /** Whether nothing comes before the first day drawn, so that no room is left above it once at rest. */
  begins = false;
  /** Whether the days drawn are all there is to scroll, with no room after them for another to stand at the top. */
  closes = false;
  /** The day the card brought to the top last, which stays able to stand there. */
  private _set: string | null = null;
  /** The day a scroll of the card's own ends at (`slideTo`), and how far down in it. */
  private _slides: { readonly day: string; readonly within: number } | null = null;
  /** Hears a hand's scrolls, which end where the browser ends them: nothing brings the list anywhere. */
  private readonly _landing = new Landing(
    { box: () => this.box, at: () => this.box?.scrollTop ?? 0 },
    true,
  );
  /** How high what stays over the days is, from under which each of their places is told. */
  private _over = 0;
  /** How tall the list was as it was last placed, and how tall what it holds. */
  private _tall: readonly [number, number] = [0, 0];
  /** The days without boxes, with how tall each and its name were as they went. */
  private readonly _rests = new Map<
    HTMLElement,
    { readonly height: string; readonly name: number }
  >();
  /** Hears what changes in the days, whose heights are read anew then. */
  private _changes: MutationObserver | null = null;
  private readonly _changed = new Set<Element>();
  /** How tall the days with boxes were as last read, in a list how wide. */
  private _heights: ReadonlyMap<HTMLElement, string> = new Map();
  private _wide = 0;
  /** How far the list was scrolled as the days in reach were last seen to. */
  private _reached: number | null = null;

  /** A turn to a day farther away: what is in view leaves, and that day comes right behind it. */
  private readonly _turn = new SheetSlide(() => this._turned());
  /** The day it goes to, how far down in it, and how far the list was scrolled as it set off, which it stays. */
  private _turnsTo: {
    readonly day: string;
    readonly within: number;
    readonly from: number;
  } | null = null;
  /** What a turn goes through, from the top down. */
  private _stretches: Stretch[] = [];
  /** How far down each day stands on the sheet that moves, and how far it was moved for that since it joined. */
  private _stands = new Map<HTMLElement, number>();
  private readonly _moved = new Map<HTMLElement, number>();
  /** Copies of what a turn leaves that goes against the list (`turnTo`), with where each was in it. */
  private readonly _copies = new Map<
    HTMLElement,
    { readonly top: number; readonly height: number }
  >();
  /** Whether a hand scrolled the list since a turn set off: a finger, its momentum, keys or the scrollbar. */
  private _isHeld = false;
  /** Whether one came to it since: a finger, a wheel, a key or a press on its bar. */
  private _isHanded = false;

  constructor(private readonly _host: MonthDaysHost) {}

  /** The days drawn of which something would be in view with the list scrolled so far. */
  private _inView(at: number): HTMLElement[] {
    const { box, sections, tops } = this._laid!;
    const until = at + this._roomIn(box);
    return sections.filter((_day, index) => tops[index + 1] > at + 1 && tops[index] < until - 1);
  }

  private _placeOfDay(day: HTMLElement, ends = false): number {
    const copy = this._copies.get(day);
    if (copy) return copy.top + (ends ? copy.height : 0);
    const { sections, tops } = this._laid!;
    return tops[sections.indexOf(day) + (ends ? 1 : 0)];
  }

  /** Whether a day is drawn, so that the list can turn to it. */
  draws(day: string): boolean {
    const { box } = this;
    return !!box?.clientHeight && this._sections(box).some((each) => dayOf(each) === day);
  }

  /** Whether a day is drawn without its events, which are still to come. */
  waitsFor(day: string): boolean {
    const { box } = this;
    return !!box?.querySelector(`[data-day="${day}"][data-waits]`);
  }

  /**
   * Turns to a day, as a page is turned: all of it slides by what is in view, whole days on either side of
   * the join, or the way there really is where that is less. The list itself is scrolled there once it is
   * over, which is no reading.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @param within - How far down in it, for one taller than the list
   * @param way - Which way the weeks go with it, `1` on and `-1` back, where they do. A day that lies the
   *   other way in the list, as one read on to before, comes from there all the same: what is in view leaves
   *   as a copy, as the day may be in view already
   * @returns Whether it does; not to a day that isn't drawn
   */
  turnTo(day: string, within = 0, way = 0): boolean {
    const { box } = this;
    if (!box?.clientHeight) return false;
    if (this._turn.runs && !this._laid) return false;
    // First what a draw just made moved.
    this._keep(this._stood);
    this._stood = null;
    const { days } = this._measure(box);
    const index = days.indexOf(day);
    if (index < 0) return false;
    this._ready(box, this._laid!.tops[index] + within);
    const from = this._turnsTo?.from ?? box.scrollTop;
    const at = this._turnsTo ? this._goalOf(box) : from;
    this._turnsTo = { day, within, from };
    const goal = this._goalOf(box);
    const [leaves, comes] = [this._inView(at), this._inView(goal)];
    const away = goal - at;
    const isAgainst = way * away < 0 && !this._turn.runs;
    const most =
      away > 0
        ? this._placeOfDay(leaves[leaves.length - 1], true) - at
        : this._placeOfDay(comes[comes.length - 1], true) - goal + at - this._placeOfDay(leaves[0]);
    this._stopLanding();
    this._slides = null;
    this._isUnheard = false;
    if (!this._turn.runs) {
      this._isHeld = false;
      this._isHanded = this._touched;
      const goes = isAgainst ? [this._copy(box, leaves)] : leaves;
      this._stretches = [{ days: goes }];
      // Only what moves is seen: with the days left gone, others would stand where the list is scrolled to.
      const run = this._run(box);
      run?.style.setProperty('visibility', 'hidden');
      run?.setAttribute('data-turns', '');
      for (const each of goes) {
        this._joins(each, 0);
        // The name of the one at the top may hang there; no other is to take its day for one that is scrolled.
        if (this._placeOfDay(each) > from - 1) each.setAttribute('data-turns', '');
        this._stands.set(each, this._placeOfDay(each) - from);
      }
    }
    // One that is on the sheet already stands where it does, and so do those beside it in the list.
    const on = (day: HTMLElement | undefined) =>
      this._stretches.find(({ days }) => days.includes(day!));
    const known = on(comes.find((each) => this._turn.has(each)));
    const last = on(leaves.find((each) => this._turn.has(each))) ?? this._stretches[0];
    const to = isAgainst ? undefined : (known ?? (Math.abs(away) <= most ? last : undefined));
    const comesTo = this._laid!.sections[index];
    if (to) Object.assign(to, { goal: comesTo, within });
    else {
      const beside = this._stretches.indexOf(last) + ((isAgainst ? way : away) > 0 ? 1 : 0);
      this._stretches.splice(beside, 0, { days: [], goal: comesTo, within });
    }
    this._hold(true);
    return true;
  }

  /** Puts a copy of days over them, which are free then to come in from elsewhere. */
  private _copy(box: HTMLElement, days: ReadonlyArray<HTMLElement>): HTMLElement {
    const [day, list] = [days[0], box].map((each) => each.getBoundingClientRect());
    const scale = drawnScale(box);
    // To the part of a pixel, which the list's own places leave out.
    const top = (day.top - list.top) / scale + box.scrollTop;
    const left = (day.left - list.left) / scale;
    const { holder, height } = copyOf(days);
    Object.assign(holder.style, { insetInlineStart: 'auto', left: `${left}px`, top: `${top}px` });
    box.append(holder);
    dress(holder, box.getRootNode() as ShadowRoot);
    this._copies.set(holder, { top, height });
    return holder;
  }

  /** How far the list is scrolled where a turn ends. */
  private _goalOf(box: HTMLElement): number {
    const { days, tops } = this._laid!;
    const { day, within } = this._turnsTo!;
    return this._atMost(box, tops[days.indexOf(day)] + within);
  }

  /** As far as the list goes, which ends with its last day but for a month's. */
  private _atMost(box: HTMLElement, at: number): number {
    return this._host.parts ? Math.min(at, box.scrollHeight - box.clientHeight) : at;
  }

  /**
   * Has the days a turn goes through stay one under another, and what is seen of them where it is on its way,
   * though a draw made others taller or lower, as events that come do.
   *
   * @param isNew - Whether it goes somewhere else from now on
   */
  private _hold(isNew = false): void {
    if (!this._turnsTo || !this._laid) return;
    const { box, sections, days } = this._laid;
    const now = box.scrollTop;
    // Not without a hand: the browser moves a list up that a draw left shorter.
    this._isHeld ||= this._isHanded && Math.abs(now - this._turnsTo.from) >= 1;
    if (!this._isHeld) this._turnsTo = { ...this._turnsTo, from: now };
    const { from, day } = this._turnsTo;
    const goal = sections[days.indexOf(day)];
    if (!goal) return;
    const [stands, turn] = [this._stands, this._turn];
    const placeOf = (each: HTMLElement) => this._placeOfDay(each);
    const tallOf = (each: HTMLElement) => this._placeOfDay(each, true) - placeOf(each);
    const isIn =
      ([from, until]: readonly [number, number]) =>
      (each: HTMLElement) => {
        const at = stands.get(each);
        return at !== undefined && at < until + this._roomIn(box) && at + tallOf(each) > from;
      };
    const [isSeen, isPassed] = [isIn(turn.shows), isIn(turn.passes)];
    const taken = new Set(this._stretches.flatMap((each) => each.days));
    for (const stretch of this._stretches) {
      const isLaid = stretch.goal && sections.includes(stretch.goal);
      const top = isLaid ? this._atMost(box, placeOf(stretch.goal!) + (stretch.within ?? 0)) : null;
      const view = top === null ? [] : this._inView(top);
      if (stretch.goal === goal || stretch.days.length === 0) {
        stretch.days.push(...view.filter((each) => !taken.has(each)));
      }
      stretch.days = stretch.days
        .filter((each) => sections.includes(each) || this._copies.has(each))
        .sort((one, other) => placeOf(one) - placeOf(other));
      // It is no longer than it has to be: without what grew out of the view it goes to before it was seen.
      // Nor does what has focus go, which would lose it unseen.
      const isIdle = (each: HTMLElement) =>
        !view.includes(each) && !isPassed(each) && !each.matches(':focus-within');
      while (top !== null && stretch.days.length > 1) {
        const [first, last] = [stretch.days[0], stretch.days[stretch.days.length - 1]];
        if (isIdle(last)) stretch.days.pop();
        else if (isIdle(first)) stretch.days.shift();
        else break;
        this._letGo(isIdle(last) ? last : first);
      }
    }
    this._stretches = this._stretches.filter((each) => each.days.length > 0);
    const all = this._stretches.flatMap((each) => each.days);
    const still = isSeen(goal) ? goal : (all.find(isSeen) ?? all.find((each) => stands.has(each)));
    if (!still) return;
    // One under another from the first, and then all by as much as leaves that one where it is.
    let [at, by] = [0, stands.get(still)!];
    for (const stretch of this._stretches) {
      const top = placeOf(stretch.days[0]);
      for (const each of stretch.days) stands.set(each, at + placeOf(each) - top);
      const last = stretch.days[stretch.days.length - 1];
      at = stands.get(last)! + tallOf(last);
    }
    by -= stands.get(still)!;
    for (const each of all) {
      const stood = stands.get(each)! + by;
      stands.set(each, stood);
      const off = stood - (placeOf(each) - from);
      if (!turn.has(each)) {
        // Above what is in view its name would hang at its foot.
        each.setAttribute('data-turns', '');
        this._joins(each, off);
      }
      this._moveOn(each, off - turn.offOf(each));
    }
    const more = stands.get(goal)! + this._goalOf(box) - placeOf(goal) - turn.way;
    if (Math.abs(more) >= 1 || (isNew && turn.runs)) turn.go(more);
    else if (isNew) this._turned();
  }

  private _run(box: HTMLElement | null): HTMLElement | null {
    return box?.querySelector<HTMLElement>(':scope > .month-days-run, :scope > .days-run') ?? null;
  }

  private _joins(day: HTMLElement, off: number): void {
    day.style.visibility = 'visible';
    this._turn.add(day, off);
  }

  /** Moves a day by its box, as what it makes good moved it too: both are drawn in one. */
  private _moveOn(day: HTMLElement, by: number): void {
    if (Math.abs(by - (this._moved.get(day) ?? 0)) < 0.01) return;
    this._moved.set(day, by);
    const copy = this._copies.get(day);
    if (copy) {
      day.style.top = `${copy.top + by}px`;
      return;
    }
    Object.assign(day.style, { position: 'relative', top: `${by}px` });
  }

  /** Leaves a day where the list has it. */
  private _letGo(day: HTMLElement): void {
    day.removeAttribute('data-turns');
    for (const name of ['position', 'top', 'visibility']) day.style.removeProperty(name);
    this._turn.drop(day);
    this._stands.delete(day);
    this._moved.delete(day);
    if (this._copies.delete(day)) day.remove();
  }

  /** Whether it is on its way there. */
  get turns(): boolean {
    return this._turnsTo !== null;
  }

  /**
   * The day on a turn's way that is the farthest from where it goes and still seen, or null where none is.
   *
   * @param way - Which way it goes: `1` on, `-1` back
   */
  seenOn(way: -1 | 1): string | null {
    const { box, tops, sections } = this._laid ?? {};
    if (!box || !this._turnsTo) return null;
    const [from, until] = [box.scrollTop, box.scrollTop + this._roomIn(box)];
    const seen = [...this._turn.parts].filter((each) => {
      const index = sections!.indexOf(each);
      if (index < 0) return false;
      const by = (this._stands.get(each) ?? 0) + this._turnsTo!.from - this._turn.seen;
      return by + tops![index + 1] - tops![index] > from && by < until;
    });
    const days = seen.map(dayOf).sort();
    return (way > 0 ? days[0] : days[days.length - 1]) ?? null;
  }

  /** Ends a turn, with the list where it was as that set off. */
  private _endTurn(): void {
    for (const each of [...this._turn.parts]) this._letGo(each);
    const run = this._run(this.box);
    run?.style.removeProperty('visibility');
    run?.removeAttribute('data-turns');
    if (run?.getAttribute('style') === '') run.removeAttribute('style');
    this._turn.end();
    this._stretches = [];
    this._turnsTo = null;
  }

  /** The days are there: the list is scrolled there, with what a finger scrolled it meanwhile. */
  private _turned(): void {
    const { box } = this;
    const { day, from } = this._turnsTo ?? {};
    const index = box && day !== undefined ? (this._laid?.days.indexOf(day) ?? -1) : -1;
    const by = box && this._isHeld ? box.scrollTop - (from ?? 0) : 0;
    const at = index >= 0 ? this._goalOf(box!) + by : 0;
    this._endTurn();
    if (!box || day === undefined || !this._laid) return;
    if (index >= 0 && this._host.parts) {
      // Read there as after any scroll.
      box.scrollTop = at;
    } else if (index >= 0) {
      const { tops, bodies } = this._laid;
      const top = bodies[index];
      const { put = null } = this._place ?? {};
      const height = tops[index + 1] - top;
      this._set = day;
      this._place = { box, selection: READ, put, day, top, height, at };
      // Scrolled on by a hand meanwhile, it is read there as after any scroll.
      if (Math.abs(by) >= 1) box.scrollTop = at;
      else this._scrollTo(box, at);
    }
    this._host.turned?.();
    this._settle();
  }

  /** Whatever was heard of a hand's scroll counts no more. */
  private _stopLanding(): void {
    this._landing.stop();
  }

  private readonly _byHand = (ev: Event): void => {
    this._leapsTo = null;
    this._isHanded = true;
    if (this._touched) return;
    const at = this.box?.scrollTop ?? 0;
    this._hearLater(at);
    // One the list has moved by already is not lost.
    if (ev.type === 'wheel') this._wheel = this._isUnheard ? null : { ev, at };
    this._landing.byHand();
  };

  /** Whether the list was hidden as it was last drawn, so that nothing of it could be measured. */
  get isHidden(): boolean {
    return this._hidden !== null;
  }

  /** Whether the list is taken to a day at once, by the card or by a key, rather than scrolled by hand. */
  get leaps(): boolean {
    const { box } = this;
    const isThere = this._leapsTo !== null && box && Math.abs(box.scrollTop - this._leapsTo) < 1;
    return isThere || (this._slides !== null && !this._touched);
  }

  /** Where a key took the list at once, until that is read or a hand goes on from there. */
  private _leapsTo: number | null = null;

  /** Whether a reader's scroll has not come to rest yet. */
  get scrolls(): boolean {
    return this._settling !== undefined || (this.turns && this._host.parts !== undefined);
  }

  /** The list, where one is drawn. */
  get box(): HTMLElement | null {
    return this._host.root().querySelector<HTMLElement>(this._host.parts?.box ?? '.month-days');
  }

  private _sections(box: HTMLElement): HTMLElement[] {
    return [
      ...box.querySelectorAll<HTMLElement>(
        this._host.parts?.days ?? ':scope > .month-days-run > .month-days-month > [data-day]',
      ),
    ];
  }

  /**
   * Reads where each day is laid out: after an update and as a size changes, never on a scroll. Days that
   * rest keep the height they had, unless something in them changed or the list is another width. And
   * where a day with boxes is another height though nothing in it changed, as in another font, so may be
   * all of them.
   */
  private _measure(box: HTMLElement): Laid {
    const sections = this._sections(box);
    if (this._rests.size > 0) {
      for (const day of this._rests.keys()) if (!day.isConnected) this._rests.delete(day);
      this._noteChanges(this._changes?.takeRecords() ?? []);
      const changed = this._changed;
      const isWide = box.clientWidth === this._wide;
      this._wake(isWide ? sections.filter((each) => changed.has(each)) : sections);
      // Not one the relay between a month and a day has out of the list, where it is given a height.
      const isOther = ([day, height]: [HTMLElement, string]) =>
        !changed.has(day) && !this._rests.has(day) && box.contains(day) && heightOf(day) !== height;
      if (this._rests.size > 0 && [...this._heights].some(isOther)) this._wake(sections);
    }
    this._changed.clear();
    this._wide = box.clientWidth;
    this._heights = new Map(
      this._host.parts
        ? []
        : sections.filter((each) => !this._rests.has(each)).map((each) => [each, heightOf(each)]),
    );
    const last = sections[sections.length - 1];
    const { parts } = this._host;
    // Where the list has it, whatever a turn makes of that. A day that moves is what its own parts are placed in.
    const downTo = (each: HTMLElement): number => {
      let down = 0;
      for (let at: Element | null = each; at instanceof HTMLElement; at = at.offsetParent) {
        if (at === box || (at !== each && !box.contains(at))) break;
        down += at.offsetTop - (this._moved.get(at) ?? 0);
      }
      return down;
    };
    this._over = parts?.over?.(box) ?? 0;
    const placeOf = (each: HTMLElement): number => downTo(each) - this._over;
    const topOf = (section: HTMLElement): number =>
      placeOf((parts && section.querySelector<HTMLElement>(parts.top)) || section);
    const endOf = (each: HTMLElement): number => placeOf(each) + each.offsetHeight;
    const tops = sections.map(topOf);
    const scale = drawnScale(box);
    const from = box.getBoundingClientRect().top - box.scrollTop * scale;
    const restOf = (each: HTMLElement): number => {
      const rest = (each.getBoundingClientRect().top - from) / scale - downTo(each);
      return Math.abs(rest) < 1 ? rest : NaN;
    };
    const own = parts ? sections.map((each) => (each.lastElementChild ?? each) as HTMLElement) : [];
    const foot = last?.parentElement?.lastElementChild as HTMLElement | undefined;
    this._laid = {
      box,
      sections,
      days: sections.map(dayOf),
      tops: [...tops, ...(last ? [endOf(last)] : [])],
      bodies: parts ? own.map(placeOf) : tops,
      rests: (parts ? own : sections).map(restOf),
      ends: own.map(endOf),
      foot: parts ? (foot ? endOf(foot) : 0) : last ? placeOf(last) : 0,
      waits: new Set(sections.filter((each) => each.hasAttribute('data-waits')).map(dayOf)),
      // The tallest, as today's is where a to-do entry goes under its name.
      name: Math.max(
        parts?.name ?? 0,
        ...[...box.querySelectorAll<HTMLElement>('.month-day-list-heading')].map(
          (heading) => heading.offsetHeight,
        ),
        ...[...this._rests.values()].map(({ name }) => name),
      ),
    };
    return this._laid;
  }

  /** Notes the days something changed in, but for what the card writes on them. */
  private _noteChanges(records: ReadonlyArray<MutationRecord>): void {
    for (const { target, attributeName } of records) {
      const day = (target instanceof Element ? target : target.parentElement)?.closest(DAY);
      if (!day || (day === target && attributeName !== null && OWN.has(attributeName))) continue;
      this._changed.add(day);
    }
  }

  /** Gives days their boxes back, and says whether one of them is another height than it kept. */
  private _wake(days: ReadonlyArray<HTMLElement>): boolean {
    const resting = days.filter((day) => this._rests.has(day));
    if (resting.length === 0) return false;
    const kept = resting.map((day) => this._rests.get(day)!.height);
    for (const day of resting) {
      this._rests.delete(day);
      giveBoxes(day);
    }
    this._host.woke?.(resting);
    return resting.some((day, index) => heightOf(day) !== kept[index]);
  }

  /** How much of the list's height days are seen in: all of it but what stays over them at its top. */
  private _roomIn(box: HTMLElement): number {
    return box.clientHeight - this._over;
  }

  /** How tall the list is, as last placed: a scroll reads no layout for it. */
  private _high(box: HTMLElement): number {
    return this._tall[0] || box.clientHeight;
  }

  /** How far past what is in view days have boxes. */
  private _reach(box: HTMLElement): number {
    return Math.max(REACH_PX, REACH_LISTS * this._high(box));
  }

  /**
   * Has the days around a place have boxes before anything there is read or painted, and lays them all
   * out anew where one of them is another height than it kept.
   *
   * @param at - How far the list is scrolled, or will be
   * @param by - How far a scroll went since this was last asked, which leads on that way
   * @returns Whether the days stand elsewhere now
   */
  private _ready(box: HTMLElement, at: number, by = 0): boolean {
    if (this._rests.size === 0 || !this._laid) return false;
    const { sections, tops } = this._laid;
    const reach = this._reach(box) / 2;
    const from = at - reach + REACH_STEPS * Math.min(0, by);
    const until = at + this._high(box) + reach + REACH_STEPS * Math.max(0, by);
    const near = sections.filter((_day, index) => tops[index + 1] > from && tops[index] < until);
    if (!near.some((day) => this._rests.has(day))) return false;
    // A fling through months leaves no more behind it than a list at rest has.
    const all = this._reach(box);
    if (by !== 0) {
      this._restBeyond(Math.min(from, at - all), Math.max(until, at + this._high(box) + all));
    }
    if (!this._wake(near)) return false;
    this._measure(box);
    return true;
  }

  /**
   * Has the days far from those in view give up their boxes, once everything that measures them after an
   * update has: each keeps its height to the fraction, so that nothing moves. Never the last one, which is
   * as tall as the list needs it (`_fill`).
   */
  restFar(): void {
    const box = this._place?.box;
    if (!box || !this._laid || this._host.parts || box.clientHeight === 0) return;
    const at = box.scrollTop;
    this._restBeyond(at - this._reach(box), at + box.clientHeight + this._reach(box));
  }

  private _restBeyond(from: number, until: number): void {
    const { sections, tops } = this._laid!;
    const far = sections.filter(
      (day, index) =>
        index < sections.length - 1 &&
        !this._rests.has(day) &&
        !this._turn.has(day) &&
        (tops[index + 1] <= from || tops[index] >= until) &&
        !day.matches(':focus-within'),
    );
    const read = far.map((day) => ({
      height: heightOf(day),
      name: day.querySelector<HTMLElement>('.month-day-list-heading')?.offsetHeight ?? 0,
    }));
    far.forEach((day, index) => {
      if (read[index].height === '0px') return;
      this._rests.set(day, read[index]);
      // A browser names a height to fewer digits than it lays out by, and rounds what it is given down.
      day.style.height = `calc(${read[index].height} + 0.005px)`;
      day.setAttribute(RESTS, '');
    });
  }

  /**
   * Notes how far the list is scrolled as a draw begins. Days laid out before they are placed here get
   * room under them until then, or the browser would scroll a list back that is shorter meanwhile.
   */
  beforeDraw(): void {
    const box = this._place?.box;
    this._stood = box ? (this._isCut(box) ? this._place!.at : box.scrollTop) : null;
    // Right up to the end of that draw, within which no browser says of a scroll: a finger's goes on after it.
    queueMicrotask(() => (this._stood = null));
    this._seen = box ? this._wholeIn(box, this._stood!) : [];
    if (box && this._host.parts) put(box.firstElementChild, 'padding-bottom', LEAD_PX);
  }

  /**
   * What is wholly in view inside a day read on, for what comes in over it not to carry it away. At a day's
   * own start that stays instead, and a scroll under way ends where it was to: a hand's until it rests,
   * the card's own until it is there.
   *
   * @param at - How far the list is scrolled
   */
  private _wholeIn(box: HTMLElement, at: number): Seen[] {
    const { days, bodies, tops } = this._laid ?? {};
    if (!this._host.parts || !days || box.clientHeight === 0) return [];
    const isThere = this._slides && !this._touched && Math.abs(this._heads(box) - at) < 1;
    if (this.scrolls && !isThere) return [];
    const first = dayAt(tops!, at + 1);
    if (at <= bodies![first] + SLACK) return [];
    const foot = at + this._roomIn(box);
    const drawn = days.slice(first).filter((_day, index) => tops![first + index] < foot);
    return drawn.flatMap((day, index) =>
      this._rowsOf(box, first + index)
        .filter(({ from, to }) => from >= at - SLACK && to <= foot + 1)
        .flatMap(({ from, row }) => {
          const key = rowKey(row);
          return key === undefined ? [] : [{ day, key, at: from - at }];
        }),
    );
  }

  /** How far the list is scrolled with the first of what was in view where it stood, if any is still drawn. */
  private _whereSeen(box: HTMLElement): number | null {
    const { days } = this._laid!;
    const rows = new Map<string, Row[]>();
    for (const { day, key, at } of this._seen) {
      const index = days.indexOf(day);
      if (index < 0) continue;
      if (!rows.has(day)) rows.set(day, this._rowsOf(box, index));
      const row = rows.get(day)!.find((each) => rowKey(each.row) === key);
      if (row) return row.from - at;
    }
    return null;
  }

  /**
   * Whether the browser moved the list up rather than a hand: it is another height than it was placed
   * in, or what it holds is, and it stands at the end of that. Or the card put it no further than it went
   * then, before the days came that it takes to stand where it is to.
   */
  private _isCut(box: HTMLElement): boolean {
    const at = box.scrollTop;
    if (this._touched || !this._place || at >= this._place.at) return false;
    const { at: wanted } = this._place;
    if (this.closes && this._put !== null && wanted - at >= 1 && Math.abs(at - this._put) < 1)
      return true;
    const { clientHeight: height, scrollHeight: held } = box;
    const isSame = height === this._tall[0] && held === this._tall[1];
    return (this._gone || !isSame) && (this._gone || at + height >= held - 1);
  }

  /**
   * Brings the list to the day selected where the selection is another than it last stood for, or
   * the reader was put somewhere else, and otherwise keeps the reader's place where the days above it
   * have changed, or where the list was away for a while. Called after every update.
   *
   * @param selection - What is selected, by identity, or null for the page's own day
   * @param put - Where the reader was put last, by identity: a page turned, not one scrolled into
   * @param day - The day selected, `YYYY-MM-DD`
   * @param ends - Whether the list ends with the days drawn
   * @param into - How far into that day it is brought
   */
  sync(selection: unknown, put: unknown, day: string, ends = false, into = 0): void {
    const box = this.box;
    const stood = this._stood;
    this._stood = null;
    this._observe(box);
    if (!box) {
      this.leave();
      return;
    }
    this._hidden = box.clientHeight === 0 ? [selection, put, day, ends, into] : null;
    if (this._hidden) {
      this._gone = true;
      return;
    }
    if (ends !== this._ends) {
      this._ends = ends;
      this._lead = ends ? 0 : LEAD_PX;
      this._place = null;
    }
    const was = this._place;
    const same = was !== null && was.put === put && was.day === day;
    // On its way, it stays where it is, and goes where it was told last: on to a day pressed meanwhile.
    if (this._turnsTo && (same || !this._host.parts)) {
      const isPressed = !this._host.parts && selection !== READ && day !== this._turnsTo.day;
      if (!isPressed || !this.turnTo(day)) this._keep(stood);
      return;
    }
    if (this._turnsTo) this._endTurn();
    this._leave(box);
    if (was && same && was.box === box && was.selection === selection) {
      this._keep(stood);
      return;
    }
    this._seen = [];
    this._measure(box);
    if (this._host.before) this._shift(box, this._above() - this._lead);
    const { days } = this._laid!;
    let { tops, bodies } = this._laid!;
    const index = days.indexOf(day);
    if (index < 0) {
      this._fill(box, box.scrollTop);
      return;
    }
    // The day it goes to and those around it have boxes before their places are read.
    if (this._ready(box, tops[index])) ({ tops, bodies } = this._laid!);
    this._stopLanding();
    this._isUnheard = false;
    this._set = day;
    this._slides = null;
    const top = bodies[index];
    const height = tops[index + 1] - top;
    // Another box for the same day is the list drawn again, where the reader left it.
    const drawnAgain = was && same && was.box !== box;
    const at = drawnAgain ? top + this._within(was, height) : (into > 0 ? top : tops[index]) + into;
    const waits = this._laid?.waits.has(day);
    this._place = { box, selection, put, day, top, height, waits, at };
    this._scrollTo(box, at);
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
    // A day whose events have come grows over the reader who came up to it from below, so that what is
    // under it stays.
    if (place.waits && !this._laid?.waits.has(place.day) && offset > 0) {
      return offset + height - place.height;
    }
    const name = this._laid?.name ?? 0;
    if (height >= place.height || offset < height - name / 2) return offset;
    return Math.max(0, height - 2 * name);
  }

  /**
   * Keeps the reader's place in its day where the days above it, or the day, changed their heights.
   *
   * @param stood - How far the list was scrolled before the draw just made, if noted: nobody scrolls it
   *   during one, so any other place is the browser's, of a list that was shorter for a moment
   */
  private _keep(stood: number | null = null): void {
    this._keepPlace(stood);
    this._hold();
    // Once the room above is what it takes: less under the days would have the browser scroll them.
    const { box, at } = this._place ?? {};
    if (!box || !this._laid || box.clientHeight === 0) return;
    this._bound(box);
    if (this._ready(box, at!)) this._keepPlace(null);
    const stands = box.scrollTop;
    this._fill(box, this._place!.at);
    // Days that are too few for a moment leave it no further than they go, which is no reading either.
    if (this.closes && !this._isUnheard && box.scrollTop < stands - 1) this._put = box.scrollTop;
    this._note(box);
  }

  private _note(box: HTMLElement): void {
    // Whichever hears of it first: a scroll the browser made for it, or the observer.
    if (this._tall[0] > 0 && box.clientHeight !== this._tall[0]) this._host.resized?.();
    this._tall = [box.clientHeight, box.scrollHeight];
  }

  /**
   * Where nothing is known above the first day drawn yet, or ever, the days go up with a scroll past it
   * rather than leave the reader with the empty room there. What comes in above is added there.
   */
  private _bound(box: HTMLElement): void {
    const { days, tops } = this._laid ?? this._measure(box);
    const by = Math.min(this._lead, tops[0] ?? 0) - Math.max(0, box.scrollTop);
    if (by < 1 || this._ends || this._host.before?.(days[0], 1).count !== 0) return;
    this._shift(box, -by);
    if (this._place) this._place.top -= by;
    this._note(box);
  }

  /** Moves the days down by some pixels, by the room above them. */
  private _shift(box: HTMLElement, by: number): void {
    if (by === 0) return;
    const to = (each: number): number => each + by;
    const { tops, bodies, ends, foot, ...laid } = this._laid!;
    this._lead += by;
    this._leave(box);
    const [moved, starts, stops] = [tops, bodies, ends].map((each) => each.map(to));
    this._laid = { ...laid, tops: moved, bodies: starts, ends: stops, foot: to(foot) };
  }

  /**
   * The room to leave above the first day drawn: what the days known before it take, by how tall those
   * drawn are, so that a scroll never comes to where nothing is loaded; for a month's, which are drawn
   * before they are loaded, more than a fling covers.
   */
  private _above(): number {
    const { days, tops } = this._laid!;
    const { before } = this._host;
    if (this._ends) return 0;
    if (!before) return LEAD_PX;
    const each = (tops[days.length] - tops[0]) / days.length;
    return Math.round(before(days[0], Infinity).count * (each || 0));
  }

  /** How far the room above is from some height, in the whole pixels a list is scrolled by. */
  private _toLead(height: number): number {
    return height === 0 ? -this._lead : Math.round(height - this._lead);
  }

  /**
   * The part of a pixel by which a day was moved besides the whole ones its place is kept by.
   *
   * @param before - The days as laid out then
   * @param day - The day
   * @param by - How far it was moved in whole pixels
   */
  private _partLost(before: Laid | null, day: string, by: number): number {
    const at = ({ days, bodies, rests }: Laid): number => {
      const index = days.indexOf(day);
      return index < 0 ? NaN : bodies[index] + rests[index];
    };
    const part = before ? at(this._laid!) - at(before) - by : NaN;
    return Math.abs(part) < 1 ? part : 0;
  }

  private _keepPlace(stood: number | null): void {
    const place = this._place;
    const box = place?.box;
    // Hidden, the days have no height and the list no place.
    if (!place || !box) return;
    if (box.clientHeight === 0) {
      this._gone = true;
      return;
    }
    // A list that got shorter is moved up by the browser, or to its start by having been hidden, which
    // is no reading. Asked before the days are measured, which may make it longer again.
    const cut = this._isCut(box);
    this._leave(box);
    const before = this._laid;
    const { days, tops, bodies } = this._measure(box);
    const index = days.indexOf(place.day);
    if (index < 0) return;
    const moved = stood !== null && !this._touched && Math.abs(box.scrollTop - stood) >= 1;
    const at = moved ? stood : box.scrollTop;
    if (!cut && !moved) this._hearLater(at);
    this._gone = false;
    // The day itself stays, whatever rule comes to stand over it.
    const top = bodies[index];
    const height = tops[index + 1] - top;
    const under = place.under && days.indexOf(place.under.day);
    const hangs = under !== undefined && under >= 0;
    const seen = hangs ? null : this._whereSeen(box);
    const target = hangs
      ? tops[under] - (place.under!.top - at)
      : (seen ?? top + this._within(place, height, cut ? place.at : at));
    // A row is kept by where it is laid out, and a day by whole pixels.
    const part = hangs
      ? this._partLost(before, place.under!.day, tops[under] - place.under!.top)
      : seen === null
        ? this._partLost(before, place.day, top - place.top)
        : 0;
    // A scroll of the card's own that is there already ends where that is now.
    const to = this._seen.length > 0 && this._slides ? days.indexOf(this._slides.day) : -1;
    if (to >= 0) this._slides = { ...this._slides!, within: target - tops[to] };
    this._seen = [];
    const by = target - at;
    place.height = height;
    place.waits = this._laid?.waits.has(place.day);
    place.under = undefined;
    // A scroll under way goes on as long as there is any of the days above to go through. At its very
    // start none does, whoever holds it, and only the card can let it go on.
    const isStuck = this._host.before && at < 1;
    const waits = this._host.before ? !isStuck && (this.scrolls || this._touched) : this._touched;
    if (cut || moved || this._ends || (this._lead < by && !waits)) {
      // Used up: the room above is given anew.
      const more = !this._ends && this._lead < by ? this._toLead(this._above()) : 0;
      this._shift(box, more);
      place.top = top + more;
      place.at = target + more;
      this._alongBy(target + more - at);
      this._scrollTo(box, target + more);
      this._keepWheel(box, at);
      if (under !== undefined) this._read(box);
      return;
    }
    // The days move under the reader rather than the reader over the days, and a scroll still to be
    // heard stays the reader's. By the part of a pixel too, which a screen with two to one shows.
    place.top = top - by;
    place.at = at;
    this._shift(box, -by - part);
    if (under !== undefined) this._read(box);
    this._pin(box);
  }

  /**
   * Makes the room above what it should be, once the list is at rest and much of it was taken or given
   * back, or once a scroll came to its very start with more above.
   *
   * @param isStuck - Whether a scroll did
   */
  even(isStuck = false): void {
    const box = this._place?.box;
    if (!box || !this._laid || this._ends || (!isStuck && (this._touched || this.scrolls))) return;
    // Hidden, it stands nowhere, and its place is the one it is to come back to.
    if (box.clientHeight === 0) return;
    const lead = this._above();
    const more = this._toLead(lead);
    const least = this._host.before ? (lead === 0 ? 1 : box.clientHeight / 2) : LEAD_PX / 2;
    if (Math.abs(more) < least) return;
    // Read first: a list left shorter than it was is moved up by the browser.
    const at = (this._isCut(box) ? this._place!.at : box.scrollTop) + more;
    if (!isStuck) this._hearLater(box.scrollTop);
    this._shift(box, more);
    this._place = { ...this._place!, top: this._place!.top + more, at };
    this._alongBy(more);
    this._scrollTo(box, at);
  }

  /**
   * Has a wheel's notch scroll the list that came just before the card moved it along with its days: WebKit
   * drops that (`keepNotch`), which on a card nobody had come to yet was the first there was.
   *
   * @param at - How far the list was scrolled before the card did
   */
  private _keepWheel(box: HTMLElement, at: number): void {
    const { ev, at: was } = this._wheel ?? {};
    this._wheel = null;
    const isJustNow = ev && performance.now() - ev.timeStamp < TIMING.READING_SETTLED;
    if (isJustNow && Math.abs(at - was!) < 1) {
      keepNotch(box, ev, box.scrollTop, 'scrollTop', this._listens.signal);
    }
  }

  /**
   * Notes that a reader has moved the list and the browser is still to say so, as WebKit is for a frame
   * after a wheel: it stands where neither the card put it nor a scroll was read. Where the card moves it
   * along with its days meanwhile, what is said then would pass for the card's own.
   *
   * @param at - How far it is scrolled
   */
  private _hearLater(at: number): void {
    const isAt = (put: number | null | undefined) => put != null && Math.abs(at - put) < 1;
    this._isUnheard ||= !isAt(this._place?.at) && !isAt(this._put);
  }

  /**
   * Slides to a day drawn (`turnTo`), which is read there as after a hand's scroll.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @param within - How far down in it, for one taller than the list
   * @returns Whether it is drawn
   */
  slideTo(day: string, within = 0): boolean {
    const box = this.box;
    if (!box) return false;
    const { days, tops } = this._laid ?? this._measure(box);
    const index = days.indexOf(day);
    if (index < 0) return false;
    this._stopLanding();
    const turns = !prefersReducedMotion() && this.turnTo(day, within);
    this._slides = { day, within };
    if (turns) return true;
    box.scrollTop = tops[index] + within;
    this._settle();
    return true;
  }

  /**
   * Has what the card itself slides to be nowhere to go any more: a hand has the list. What is left of the
   * slide goes on under what that scrolls.
   *
   * @param ev - What it did
   */
  halt(ev: Event): void {
    this._slides = null;
    const { box } = this;
    if (!box) return;
    // Which way it goes on is told by what the hand does.
    this._landing.takenOver(Math.sign(notchOf(box, ev)) as Way);
    if (!this._touched) this._landing.byHand();
  }

  /** How far into its day that scroll goes, 0 to the start or for none. */
  private get _slidesInto(): number {
    const { days, tops, bodies } = this._laid ?? {};
    const at = days?.indexOf(this._slides?.day ?? '') ?? -1;
    return at < 0 ? 0 : Math.max(0, tops![at] + this._slides!.within - bodies![at]);
  }

  /** Reads a scroll the browser is still to tell of. */
  hearNow(): void {
    const box = this._place?.box;
    if (!box || this._slides || !this._laid) return;
    this._hearLater(box.scrollTop);
    if (this._isUnheard) this._read(box);
  }

  /**
   * Where the list stands once a scroll of the card's own has ended: how far it is scrolled, the day at its
   * top, and how far into that, from its rule (`slideTo`) and from the day itself (`sync`).
   */
  get stands(): {
    readonly at: number;
    readonly day: string;
    readonly within: number;
    readonly into: number;
  } | null {
    const { box } = this;
    if (!box || !this._laid?.days.length) return null;
    const { days, tops, bodies } = this._laid;
    const at = this._heads(box);
    const index = Math.min(days.length - 1, dayAt(tops, at + 1));
    const [within, into] = [at - tops[index], at - bodies[index]];
    return { at, day: days[index], within: Math.max(0, within), into: Math.max(0, into) };
  }

  /** How far the list is scrolled at some depth of a day, or null where that isn't drawn or not as tall. */
  placeOf(day: string, within: number): number | null {
    const { days, tops } = this._laid ?? {};
    const index = days?.indexOf(day) ?? -1;
    const at = index < 0 ? 0 : tops![index] + within;
    return index < 0 || at >= tops![index + 1] ? null : at;
  }

  /** How far the list is scrolled once a scroll of the card's own has ended. */
  private _heads(box: HTMLElement): number {
    const { days, tops } = this._laid!;
    const at = this._slides === null ? -1 : days.indexOf(this._slides.day);
    return at < 0 ? box.scrollTop : tops[at] + this._slides!.within;
  }

  /**
   * Turns by the days in view: on to the first that isn't wholly, back so that the first in view is the
   * next after the last.
   *
   * @param direction - `-1` for back, `1` for forward
   * @param isLast - Whether no day comes after the last one drawn
   * @returns The day it went to, or null where the days drawn end before
   */
  turnDays(direction: -1 | 1, isLast: boolean): string | null {
    const box = this.box;
    if (!box) return null;
    const { days, tops, ends } = this._laid ?? this._measure(box);
    const at = this._heads(box);
    const height = this._roomIn(box);
    const now = dayAt(tops, at + 1);
    // Back, one cut at the top is the first to come whole.
    const last = at > tops[now] + 1 ? now : now - 1;
    if (this._host.parts?.bySteps === false || this._isTall(direction > 0 ? now : last)) {
      return this._turnThrough(box, at, direction, isLast);
    }
    let to: number;
    if (direction > 0) {
      to = this._lastWhole(at) + 1;
      if (!isLast && (to >= days.length || tops[to] + height > ends[days.length - 1])) return null;
      // As far as it scrolls, with the last day at its foot.
      const most = box.scrollHeight - box.clientHeight;
      while (to > now && (to >= days.length || tops[to] > most)) to -= 1;
    } else {
      to = last;
      while (to > 0 && ends[last] - tops[to - 1] <= height + 1) to -= 1;
      if (to <= 0 && !this.begins) return null;
    }
    const day = days[Math.max(0, to)] as string | undefined;
    if (day === undefined || !this.slideTo(day)) return null;
    return day;
  }

  /** Whether days enough are drawn to fill the list from some depth of a day on, where that is drawn. */
  fillsFrom(day: string, within: number): boolean {
    const { box } = this;
    const { days, tops, ends } = this._laid ?? {};
    const index = days?.indexOf(day) ?? -1;
    if (!box || index < 0) return true;
    return tops![index] + within + this._roomIn(box) <= ends![days!.length - 1] + 1;
  }

  /** Whether a day is taller than the list. */
  private _isTall(index: number): boolean {
    const { tops, ends } = this._laid!;
    return ends[index] - tops[index] > this._roomIn(this.box!) + 1;
  }

  /** What is on a day, row by row, where the list has it: a line of a Summary holds an entry or more. */
  private _rowsOf(box: HTMLElement, index: number): Row[] {
    const day = this._sections(box)[index]?.lastElementChild;
    if (!day) return [];
    const entries = [...day.querySelectorAll('.summary-line > *')];
    // A day with lanes has a table for each that holds anything.
    const tables = day instanceof HTMLTableElement ? [day] : [...day.querySelectorAll('table')];
    const rows = tables.flatMap((table) =>
      [...table.rows].filter((row) => !row.matches('.event-gap-row')),
    );
    const span = spansIn(box);
    // What stays over the days counts for none of it, and a turn under way has the day somewhere else.
    const away = span(day).from - this._laid!.bodies[index];
    const by = Math.abs(away) < 1 ? 0 : away;
    return (entries.length > 0 ? entries : rows)
      .map((row) => ({ row, from: span(row).from - by, to: span(row).to - by }))
      .filter(({ from, to }) => to > from)
      .sort((one, other) => one.from - other.from);
  }

  /** The same for days of any height: one taller than the list is gone through by its rows. */
  private _turnThrough(
    box: HTMLElement,
    at: number,
    direction: -1 | 1,
    isLast: boolean,
  ): string | null {
    const { days, tops, ends } = this._laid!;
    if (days.length === 0) return null;
    const height = this._roomIn(box);
    const spans = days.map((_day, index) => ({
      from: tops[index],
      to: ends[index],
      rows: () => this._rowsOf(box, index),
    }));
    // Back from the end it leads to where a fade is over the foot again.
    const isAtEnd = direction > 0 && this.closes && box.scrollHeight - box.clientHeight - at <= 1;
    // Inside a tall day the fade lies over its first rows, and half of it over its last.
    const keep = Math.min(FADE, height / 3);
    const view = { from: at, to: at + height - (isAtEnd ? 0 : keep / 2) };
    let to: number;
    if (direction > 0) {
      to = stepOn(spans, view, keep);
      if (!isLast && to + height > ends[days.length - 1]) return null;
      to = Math.min(to, box.scrollHeight - box.clientHeight);
      if (to <= at + 1) return null;
    } else {
      to = stepBack(spans, view, keep, tops[0]);
      // One day more may have the room.
      if (to <= tops[0] + 1 && !this.begins) return null;
      if (to >= at - 1) return null;
    }
    const index = dayAt(tops, to + 1);
    const day = days[index];
    return this.slideTo(day, Math.max(0, to - tops[index])) ? day : null;
  }

  /**
   * Whether something stands between those in view here and those that would be at another place, wholly
   * in view at neither. A row of a day that is too tall for either may go on from one to the other.
   *
   * @param to - How far the list would be scrolled
   */
  passesOver(to: number): boolean {
    const { box } = this;
    if (!box || !this._laid) return false;
    const { tops, ends } = this._laid;
    const height = this._roomIn(box);
    const [upper, lower] = [to, this._heads(box)].sort((a, b) => a - b);
    const keep = Math.min(FADE, height / 3);
    const index = dayAt(tops, lower + 1);
    const isCut = lower > tops[index] + SLACK;
    if (isCut && this._isTall(index)) {
      const foot = upper + height - keep / 2;
      const last = this._rowsOf(box, index)
        .filter(({ from }) => from < lower + keep - 1)
        .pop();
      if (!last || last.to <= foot + 1) return false;
      return last.to - last.from <= height / 3 || lower + keep > foot + 1;
    }
    const last = isCut ? index : index - 1;
    // One pixel as a turn allows, and one as what is laid out is told in whole pixels: the same days
    // may measure one more at another place.
    return last >= 0 && ends[last] > upper + height - this._fade + 2;
  }

  /**
   * Whether what is drawn before a day is in view up to it.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  reaches(day: string): boolean {
    const { box } = this;
    const { days, ends } = this._laid ?? {};
    if (!box || !days || !ends) return true;
    const last = days.filter((each) => each < day).length - 1;
    return last >= 0 && ends[last] <= this._heads(box) + this._roomIn(box) - this._pale + 1;
  }

  /** Half the fade at the foot of days of any height: what lies in it is too pale to count as read. */
  private get _fade(): number {
    const height = this.box ? this._roomIn(this.box) : 0;
    return this._host.parts?.bySteps === false ? Math.min(FADE, height / 3) / 2 : 0;
  }

  /** How much of that there is now: none where the days end. */
  private get _pale(): number {
    const { box } = this;
    if (!box || !this.closes || !this._laid) return this._fade;
    return box.scrollHeight - box.clientHeight - this._heads(box) <= 1 ? 0 : this._fade;
  }

  /** The last day wholly in view, by its place among those drawn, or the first in view where none is. */
  private _lastWhole(at: number): number {
    const { tops, ends } = this._laid!;
    const foot = at + this._roomIn(this.box!) - this._pale;
    let last = dayAt(tops, at + 1);
    while (last + 1 < ends.length && ends[last + 1] <= foot + 1) last += 1;
    return last;
  }

  /** The last day wholly in view, or the first where none is, `YYYY-MM-DD`; null before any is laid out. */
  get lastInView(): string | null {
    const box = this._place?.box;
    if (!box || !this._laid) return null;
    return this._laid.days[this._lastWhole(this._heads(box))] ?? null;
  }

  /** The last day of which something can be read, which may be cut, `YYYY-MM-DD`; null before any is laid out. */
  get lastReadable(): string | null {
    const box = this._place?.box;
    if (!box || !this._laid) return null;
    const { days, bodies } = this._laid;
    const at = this._heads(box);
    const foot = at + this._roomIn(box) - this._pale;
    let last = this._lastWhole(at);
    while (last + 1 < days.length && bodies[last + 1] + READABLE <= foot) last += 1;
    return days[last] ?? null;
  }

  /** How far into the day at its top the list is scrolled. */
  get into(): number {
    const { box } = this;
    if (!box || !this._laid?.days.length) return 0;
    const { tops } = this._laid;
    return box.scrollTop - tops[dayAt(tops, box.scrollTop + 1)];
  }

  /** Whether the day at its top is taller than the list. */
  get isTall(): boolean {
    const { box } = this;
    if (!box || !this._laid?.days.length) return false;
    return this._isTall(dayAt(this._laid.tops, box.scrollTop + 1));
  }

  /** How far the list is scrolled from where a day rests at its top. */
  get offRest(): number {
    const { box } = this;
    if (!box || !this._laid) return 0;
    const { tops, bodies } = this._laid;
    const at = box.scrollTop;
    const index = dayAt(tops, at);
    return Math.min(at - tops[index], tops[index + 1] - at, Math.abs(at - bodies[index]));
  }

  /**
   * How far the days drawn reach on either side, in lists of its height: above the day at its top, and
   * below as that day has left it.
   */
  get beyond(): readonly [above: number, below: number] {
    const { box } = this;
    const { ends, tops } = this._laid ?? {};
    if (!box?.clientHeight || !tops?.length || !ends?.length) return [Infinity, Infinity];
    const at = dayAt(tops, box.scrollTop + 1);
    const height = this._roomIn(box);
    return [(tops[at] - tops[0]) / height, (ends[ends.length - 1] - tops[at + 1]) / height - 1];
  }

  /** Whether a day in view, or the next ones to be, waits for its events. */
  get waitsInView(): boolean {
    const { box } = this;
    if (!box || !this._laid || this._laid.waits.size === 0) return false;
    const { days, tops, waits } = this._laid;
    const [at, high] = [box.scrollTop, this._high(box)];
    return days.some(
      (day, index) => waits.has(day) && tops[index + 1] > at - high && tops[index] < at + 2 * high,
    );
  }

  /** Whether the days drawn may end before a scroll does: less than has boxes at rest is left on a side. */
  get nearsEnd(): boolean {
    const { box } = this;
    if (!box || !this._laid) return false;
    const { days, tops } = this._laid;
    const at = box.scrollTop;
    const left = Math.min(at - tops[0], tops[days.length] - at - this._high(box));
    return left < this._reach(box);
  }

  /** How many days a list of its height holds, by those drawn from the first in view on. */
  get holds(): number {
    const { box } = this;
    const { ends, tops } = this._laid ?? {};
    if (!box || !tops?.length || !ends?.length) return 0;
    const from = dayAt(tops, box.scrollTop + 1);
    const until = box.scrollTop + this._roomIn(box);
    const drawn = tops.slice(from, -1).filter((top) => top < until - 1).length;
    // Never by days that take no room, as one hidden by a style of the author's own.
    const each = Math.max(LEAST_DAY, (ends[ends.length - 1] - tops[0]) / ends.length);
    return drawn + Math.max(0, Math.ceil((until - ends[ends.length - 1]) / each));
  }

  /**
   * How many of the days drawn a list of its height takes to be full, from the first on to where it is read,
   * or from the last back; more than are drawn, by how tall those are, where they don't fill it. Null while
   * it has no height.
   *
   * @param way - `1` from the first, `-1` from the last
   */
  fills(way: -1 | 1): number | null {
    const { box } = this;
    const { ends, tops } = this._laid ?? {};
    const height = box && this._roomIn(box);
    if (!height || !tops || !ends?.length) return null;
    const count = ends.length;
    // Not by how far it is scrolled: a list that is too short yet can't stand where it is to.
    const at = this._slides ? this._heads(box) : (this._place?.at ?? 0);
    const foot = height + (way > 0 ? at - tops[0] : 0);
    // With the room after the last one, down to which it scrolls.
    const until = (index: number) =>
      (index < count ? tops[index] : Math.max(tops[index], box.scrollHeight - this._over)) -
      tops[0];
    for (let index = 0; index < count; index += 1) {
      const taken = way > 0 ? ends[index] - tops[0] : ends[count - 1] - tops[count - 1 - index];
      if (taken >= height - 1 && (way < 0 || until(index + 1) >= foot - 1)) return index + 1;
    }
    const all = ends[count - 1] - tops[0];
    return count + Math.max(1, Math.ceil((foot - all) / Math.max(LEAST_DAY, all / count)));
  }

  /**
   * How the last of the days drawn are read by one who comes back to them: how many of them the list has
   * room for wholly, at least one, and how far into the last one it stands with that at its foot.
   */
  get foot(): { readonly whole: number; readonly into: number } | null {
    const { box } = this;
    if (!box || !this._laid?.days.length) return null;
    const { tops, ends, bodies } = this._laid;
    const last = ends.length - 1;
    let whole = 1;
    // The days after these follow, so the last one stands clear of the fade.
    const room = this._roomIn(box) - this._fade;
    while (whole <= last && ends[last] - tops[last - whole] <= room + 1) whole += 1;
    return { whole, into: Math.max(0, ends[last] - this._roomIn(box) - bodies[last]) };
  }

  /**
   * What of the days drawn lies past those in view: how far the list can go on, whether the day at its top
   * is taller than what is left of it, and else the first that isn't wholly in it, or null after the last.
   */
  get ahead(): {
    readonly left: number;
    readonly isTall: boolean;
    readonly day: string | null;
  } | null {
    const { box } = this;
    if (!box || !this._laid?.days.length) return null;
    const { days, tops, ends } = this._laid;
    const at = this._heads(box);
    const isWhole = ends[dayAt(tops, at + 1)] <= at + this._roomIn(box) - this._pale + 1;
    const left = box.scrollHeight - box.clientHeight - at;
    return {
      left,
      isTall: !isWhole,
      day: isWhole ? (days[this._lastWhole(at) + 1] ?? null) : null,
    };
  }

  /** Whether the list is, or will be, scrolled down from the first day drawn. */
  get isDown(): boolean {
    const { box } = this;
    return !!box && !!this._laid && this._heads(box) > 1;
  }

  /**
   * Which of the days drawn are in view, wholly or not.
   *
   * @returns Each day's box and whether it is
   */
  daysSeen(): ReadonlyArray<readonly [HTMLElement, boolean]> {
    const box = this._place?.box;
    if (!box) return [];
    const { tops, ends } = this._laid ?? this._measure(box);
    const from = box.scrollTop;
    const until = from + this._roomIn(box);
    return this._sections(box).map((section, at) => [
      section,
      ends[at] > from + 1 && tops[at] < until - 1,
    ]);
  }

  /** Leaves as much room under the days as the place needs, and the day brought to the top last. */
  private _fill(box: HTMLElement, at: number): void {
    const { days, tops, foot } = this._laid!;
    const top = Math.max(at, tops[days.indexOf(this._set ?? '')] ?? 0);
    // At its very start it needs none.
    const under = top < 1 || this.closes ? 0 : this._roomIn(box) + top - foot;
    const room = Math.max(this._ends ? box.clientHeight : 0, Math.ceil(under));
    if (this._host.parts) put(box.firstElementChild, 'padding-bottom', room);
    else if (box.style.getPropertyValue(ROOM) !== `${room}px`) {
      put(box, ROOM, room);
      this._measure(box);
    }
  }

  /**
   * Home and End in the list: to the first day of the month being read, or its last, and from there to
   * the month's before or after. The browser's own start of a list without one would be years away.
   *
   * @param read - The day being read, `YYYY-MM-DD`
   * @param end - Whether to its last day
   */
  toMonthEnd(read: string, end: boolean): void {
    const box = this.box;
    if (!box) return;
    this._stopLanding();
    const { days, tops } = this._measure(box);
    const month = read.slice(0, 7);
    const own = days.filter((day) => day.startsWith(month));
    const day = own[end ? own.length - 1 : 0];
    let index = days.indexOf(day);
    if (index < 0) return;
    if (day === read && Math.abs(box.scrollTop - tops[index]) < 1) {
      const next = days[end ? index + 1 : index - 1]?.slice(0, 7);
      const there = days.filter((each) => next !== undefined && each.startsWith(next));
      index = there.length > 0 ? days.indexOf(there[end ? there.length - 1 : 0]) : index;
    }
    if (tops[index] <= box.scrollHeight - box.clientHeight) {
      box.scrollTop = (this._ready(box, tops[index]) ? this._laid! : { tops }).tops[index];
      this._leapsTo = box.scrollTop;
      return;
    }
    // Too near the end of what is drawn to come to the top yet: the next draw brings it there.
    this._place = null;
    this._leapsTo = box.scrollTop;
    this._host.read(days[index]);
    this._leapsTo = null;
  }

  /** The first event wholly in view under the day's name, where the list stands. */
  itemInView(): Element | null {
    const box = this.box;
    if (!box) return null;
    const { top, bottom } = box.getBoundingClientRect();
    const under = top + (this._laid ?? this._measure(box)).name - 1;
    const items = [...box.querySelectorAll('.event-interactive')];
    const inView = items.find((item) => {
      const { top: from, bottom: to } = item.getBoundingClientRect();
      return from >= under && to > from && to <= bottom + 1;
    });
    return inView ?? null;
  }

  /**
   * Brings an item of the list right under its day's name, which is no reading.
   *
   * @param item - The item, as drawn
   * @param under - How far under the list's top it may stay instead, where it stands there
   */
  bringItem(item: Element, under?: number): void {
    const box = this.box;
    if (!box?.contains(item) || this._touched || !this._place) return;
    const { name } = this._laid ?? this._measure(box);
    this._readyFor(item.closest(DAY));
    const down = item.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (under !== undefined && Math.abs(down - under) <= 2) return;
    this._stopLanding();
    this._place.at = box.scrollTop + down - name;
    this._scrollTo(box, this._place.at);
  }

  /**
   * Gives focus to what in a day stands for something that went with its month: the way back to the
   * weeks for the way back, else the first thing the keyboard can go to.
   *
   * @param gone - What had focus
   * @param day - The day, `YYYY-MM-DD`
   */
  focusInstead(gone: Element, day: string): void {
    const section = this.box?.querySelector(`[data-day="${day}"]`);
    this._readyFor(section);
    const back = section?.querySelector<HTMLElement>('.month-days-back');
    const first = targetsOf(section)[0];
    (gone.matches('.month-days-back') ? back : (first ?? back))?.focus({ preventScroll: true });
  }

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
      const targets = targetsOf(section);
      // Its rows before the way back, on a day whose name takes no focus.
      const target = targets.find((each) => !each.matches('.month-days-back')) ?? targets[0];
      if (!target) continue;
      this._readyFor(section);
      this._entered = dayOf(section);
      return target;
    }
    return undefined;
  }

  /**
   * The day's name, where Shift+Tab leads to it: it stands at the top already, and the browser would
   * bring its place in the list to the middle, away from the day being read.
   *
   * @param target - What has focus
   * @returns What in the name takes focus, or undefined where Shift+Tab leads elsewhere
   */
  nameBefore(target: EventTarget | null): HTMLElement | undefined {
    if (!(target instanceof HTMLElement)) return undefined;
    const targets = targetsOf(target.closest('.month-days-day'));
    const before = targets[targets.indexOf(target) - 1];
    return before?.closest('.month-day-list-heading') ? before : undefined;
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
    if (targetsOf(section)[0] !== target) return false;
    this._entered = null;
    const box = this.box;
    return box?.tabIndex === 0 ? box : true;
  }

  /**
   * Whether it is the last thing the keyboard can go to in its month, behind which a list without an
   * end leads out rather than on.
   *
   * @param target - What has focus
   */
  endsMonth(target: EventTarget | null): boolean {
    const day = target instanceof Element ? target.closest('.month-days-day') : null;
    return !!day && day.parentElement!.lastElementChild === day && targetsOf(day).pop() === target;
  }

  /** Has a day have boxes, and those around it, for something in it to be measured or focused. */
  private _readyFor(day: Element | null | undefined): void {
    const { box, days, tops } = this._laid ?? {};
    const index = days?.indexOf((day as HTMLElement | null)?.dataset.day ?? '') ?? -1;
    if (box && index >= 0 && this._ready(box, tops![index])) this._keep();
  }

  /** Has a turn under way count the list as moved along with its days, which is none of a hand's way. */
  private _alongBy(px: number): void {
    if (this._turnsTo) this._turnsTo = { ...this._turnsTo, from: this._turnsTo.from + px };
  }

  private _scrollTo(box: HTMLElement, top: number): void {
    this._fill(box, top);
    if (Math.abs(box.scrollTop - top) >= 1) box.scrollTop = top;
    this._put = this._isUnheard ? null : box.scrollTop;
    this._landing.stop();
    this._note(box);
    this._pin(box);
  }

  /**
   * Marks the day whose name stays over its own rows, which then has a ground under it
   * (`styles/pinned.ts`); a name still in its place has nothing under it.
   */
  private _pin(box: HTMLElement): void {
    if (this._host.parts) return;
    const { tops } = this._laid ?? this._measure(box);
    const at = box.scrollTop;
    const index = dayAt(tops, at);
    const pinned = at > tops[index] ? this._sections(box)[index] : undefined;
    if (pinned === this._pinned) return;
    this._pinned?.removeAttribute('data-pinned');
    pinned?.setAttribute('data-pinned', '');
    this._pinned = pinned;
  }

  /**
   * Leaves the room above the first day. Not by a property the days inherit where they are many: each
   * change has all of them styled anew.
   */
  private _leave(box: HTMLElement): void {
    if (!this._host.parts) {
      put(box, LEAD, this._lead);
      return;
    }
    const run = box.firstElementChild;
    put(run, 'margin-top', Math.min(0, this._lead));
    put(run?.querySelector(this._host.parts.above), 'height', Math.max(0, this._lead));
  }

  /** The list and what its days take are heard as a font loads or a size changes, with no update. */
  private _observe(box: HTMLElement | null): void {
    if (box === this._watched) return;
    this._unwatch();
    this._watched = box;
    const run = box?.firstElementChild;
    if (!box || !run || typeof ResizeObserver === 'undefined') return;
    this._watch ??= watchSizes(() => {
      if (!this._hidden) {
        this._keep();
        this.restFar();
      } else {
        this.sync(...this._hidden);
        // What goes by the days in view was left as it was meanwhile.
        if (!this._hidden) this._host.resized?.();
      }
    });
    this._watch.observe(box);
    this._watch.observe(run);
    if (!this._host.parts && typeof MutationObserver !== 'undefined') {
      this._changes = new MutationObserver((records) => this._noteChanges(records));
      const all = { subtree: true, childList: true, characterData: true, attributes: true };
      this._changes.observe(run, all);
    }
    const { signal } = this._listens;
    for (const type of ['wheel', 'keydown', 'pointerdown'] as const) {
      box.addEventListener(type, this._byHand, { passive: true, signal });
    }
    watchFingers(box, signal, (down) => {
      this._touched = down;
      this._isHanded = true;
      this._leapsTo = null;
      this._landing.finger(down);
      // Lifted without another scroll, the list is made even all the same.
      if (!down && this._place) this._settle();
    });
  }

  private _unwatch(): void {
    this._watch?.disconnect();
    this._changes?.disconnect();
    this._changes = null;
    // What changes from here on goes unheard.
    for (const day of this._rests.keys()) giveBoxes(day);
    this._rests.clear();
    this._changed.clear();
    this._heights = new Map();
    this._reached = null;
    this._leapsTo = null;
    this._listens.abort();
    this._listens = new AbortController();
    this._touched = false;
  }

  /** A scroll of the list: the day now at its top is the one being read. */
  readonly scrolled = (ev: Event): void => {
    const box = ev.currentTarget as HTMLElement;
    if (this._turnsTo) {
      this._hold();
      return;
    }
    // A list taken off the page is scrolled to its top by the browser, which says so afterward.
    if (box !== this._watched) return;
    this._pin(box);
    if (this._isCut(box)) {
      this._keep();
      return;
    }
    const at = box.scrollTop;
    // At its very start it may have been hidden.
    if (this._gone || (at === 0 && box.clientHeight === 0)) return;
    if (this._put !== null && Math.abs(at - this._put) < 1) return;
    this._put = this._wheel = null;
    this._isUnheard = false;
    const isPast = at < this._lead;
    if (at < 1 && this._host.before) this.even(true);
    this._bound(box);
    const isOther = this._read(box);
    this._leapsTo = null;
    const by = at - (this._reached ?? at);
    this._reached = at;
    if (this._ready(box, at, by)) this._keep();
    this._landing.scrolled();
    // Of the Summary's days another may be in view with the same one at the top.
    if (isOther || isPast || this._host.parts || this._settling !== undefined) this._settle();
  };

  private _settle(): void {
    clearTimeout(this._settling);
    this._settling = setTimeout(() => {
      this._settling = undefined;
      const box = this._place?.box;
      const arrived = !box || !this._laid || Math.abs(this._heads(box) - box.scrollTop) < 1;
      const into = this._slidesInto;
      this._slides = null;
      this.even();
      this._host.settled(arrived, into);
      this.restFar();
    }, TIMING.READING_SETTLED);
  }

  /** Reads the day at the top of the list, and says whether it is another one. */
  private _read(box: HTMLElement): boolean {
    const at = box.scrollTop;
    const { days, tops, bodies, waits: waiting, name } = this._laid ?? this._measure(box);
    if (days.length === 0) return false;
    const { put } = this._place ?? {};
    if (at + name / 2 < tops[0] && !this._ends && !this.begins) return this._readAbove(box);
    // A day is read once its name has pushed the one before it halfway out.
    const index = dayAt(tops, at + name / 2);
    const day = days[index];
    const read = this._host.read(day);
    if (this._place) {
      const top = bodies[index];
      const height = tops[index + 1] - top;
      const waits = waiting.has(day);
      this._place = { put, box, day, top, height, waits, at, selection: READ };
    }
    return read;
  }

  /**
   * Reads a day not drawn yet, where a hard fling or a scroll bar went past the first one: as many days
   * before it as fit between. It is drawn next, right there, with no scroll of the card's own.
   */
  private _readAbove(box: HTMLElement): boolean {
    const at = box.scrollTop;
    const { days, tops, name } = this._laid!;
    const height = Math.max(name, 1, (tops[days.length] - tops[0]) / days.length);
    const count = Math.max(1, Math.ceil((tops[0] - at - name / 2) / height));
    const { day, count: back } = this._host.before?.(days[0], count) ?? {
      day: FormatUtils.getLocalDateKey(Dates.addDays(Paging.pageStart(days[0]), -count)),
      count,
    };
    const read = this._host.read(day);
    if (this._place) {
      const { put } = this._place;
      const top = tops[0] - back * height;
      const under = tops[0] - at < this._roomIn(box) ? { day: days[0], top: tops[0] } : undefined;
      this._place = { put, box, day, top, height, at, selection: READ, under };
    }
    return read;
  }

  /**
   * Lets go of the list, as the card draws none or leaves the page. The reader's place stays, for the
   * list drawn again on the same day.
   */
  leave(): void {
    this._endTurn();
    this._stopLanding();
    this._landing.leave();
    clearTimeout(this._settling);
    this._settling = undefined;
    this._unwatch();
    this._watched = null;
    this._laid = null;
    this._entered = null;
    if (this._place) this._place.box = null;
  }

  /** Takes what it wrote off the list, where something else is to scroll there. */
  clear(): void {
    const { box } = this;
    for (const name of [LEAD, ROOM]) box?.style.removeProperty(name);
    if (box) box.scrollTop = 0;
  }

  /** Forgets where the reader was, so the next draw stands at the day selected. */
  toStart(): void {
    this._place = null;
  }
}

/** What the selection is, by identity, while it is the day being read. */
export const READ = Symbol('read');
