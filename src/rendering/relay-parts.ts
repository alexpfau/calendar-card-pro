/**
 * Where each view parts for what opens under it (`relay.ts`), and what of it is on which side. A view says
 * one thing alone: the band that opens, the row or the column of the day or the month pressed. The rest
 * is told by where things stand, the same for every view: what lies before that band goes one way,
 * what lies after it the other, and what reaches over it stays and fades.
 */

import * as Activation from './activation';
import { type Box, showsIn } from './relay-layer';
import { computedPx } from '../utils/content-box';
import { pageKey } from '../utils/paging';
import * as Zone from '../utils/zone';

/** The views as the relay tells them apart: `agenda` all of Agenda's, `days` Grid with several days. */
export type View = 'year' | 'month' | 'agenda' | 'days' | 'day';

/** What each is known by in the events area. */
export const VIEWS: Readonly<Record<View, string>> = {
  year: '.year',
  month: '.month-container',
  agenda: '.day-table, .lane-matrix, .column-grid, .list-columns',
  days: '.grid-container',
  day: '.grid-container',
};

/** A day's own row or column, where a view has one. */
const BLOCKS = '.day-table, .lane-day, .day-column, .year-item, .grid-day-header';
/** Those that stand beside one another. */
const BESIDE = '.columns-month, .day-column, .list-part, .grid-day-header';
/** A month's row or column in a year, or its name where the names stand in a column of their own. */
const MONTHS = '.year-month, .year-head, .columns-month, .year-dates-month';
/** A month as a list of dates has it, over the days in it that have something. */
const DATED = '.year-dates-month';
/** What stays at an edge while the rest scrolls under it, and names that. */
const NAMES = '.year-dates, .lane-heads, .with-lanes > .lane-header';
/** The dates over Grid's days, and its hours at the side, which one day has in the same place. */
const HEAD = '.grid-head';
const AXIS = '.grid-axis';
/** What goes whole: the list with a month's weeks, wherever it stands. */
const LISTS = '.month-foot, .month-side, .month-day-list';
/**
 * What only holds others, and what a scroll comes to rest by. A list measures its days from the one and
 * WebKit scrolls to where the other went, so both stay where they are.
 */
const HOLDERS = '.days-part, .list-part';
const STOPS = '.columns-stops';
/** What is never taken apart, however much of it lies on either side. */
const WHOLE = '.event, .year-item, table, svg';

/** How far something may reach over an edge and still be on one side of it, in pixels. */
const SLACK = 1.5;

/** Where a view parts and what of it goes where. */
export interface Opening {
  /** Whether it parts to the sides, and not up and down. */
  readonly isSideways: boolean;
  /** What parts, which what stays at its edges is no part of. */
  readonly clip: Box;
  /** The band that opens, from where to where on the way it parts. */
  readonly from: number;
  readonly to: number;
  /** What was pressed goes on in what comes: it goes to where that has it, or stays where it is. */
  readonly goesOn: boolean;
  /** What was pressed: the row or the column of the day or the month. */
  readonly block: HTMLElement;
  readonly before: readonly HTMLElement[];
  readonly within: readonly HTMLElement[];
  readonly after: readonly HTMLElement[];
  readonly across: readonly HTMLElement[];
  /** What names it at an edge, and goes with it but in its place. */
  readonly names: readonly HTMLElement[];
  /** The dates over it, which come or go with nothing under them. */
  readonly heads: readonly HTMLElement[];
  /** The list beside it. */
  readonly beside: readonly HTMLElement[];
}

export const edgesOf = ({ left, top, right, bottom }: Box) => ({ left, top, right, bottom });

export const within = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

export const clamp = (value: number, { least, most }: { least: number; most: number }): number =>
  Math.min(Math.max(value, least), most);

/** What of an area is on the screen. */
export const portOf = (area: Element): Box =>
  within(edgesOf(area.getBoundingClientRect()), {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  });

/** The name of a month as a year draws it, on the month or in a column beside them. */
export function monthNameIn(year: HTMLElement, date: Date): HTMLElement | undefined {
  const first = Zone.at(Zone.year(date), Zone.month(date), 1).getTime();
  // As a list of dates names its months (`dates-rows.ts` › `monthKey`), in a file of its own.
  const key = `${Zone.year(date)}-${Zone.month(date) + 1}`;
  type Named = HTMLElement & { calendarCardYearMonth?: number | string };
  for (const each of year.querySelectorAll<Named>('.year-month-name, .year-dates-month')) {
    if (each.calendarCardYearMonth === first) return each;
    if (each.calendarCardYearMonth === key) return each.querySelector<HTMLElement>('h3') ?? each;
  }
  return undefined;
}

/** The week of a month a day is in, by its cell. */
export function weekIn(area: ParentNode, key: string): HTMLElement | undefined {
  for (const week of area.querySelectorAll<HTMLElement>('.month-week')) {
    if (datesIn(week).has(key)) return week;
  }
  return undefined;
}

/** A day's own row or column on the screen, the one pressed where it has several. */
export function blockOf(
  area: HTMLElement,
  port: Box,
  key: string,
  pressed?: Element,
): HTMLElement | undefined {
  const found = [...area.querySelectorAll<HTMLElement>(`${BLOCKS}, .year-item-day`)].flatMap(
    (each) => {
      const slot = Activation.daySlotOn(each);
      const block = each.closest<HTMLElement>(BLOCKS);
      if (slot?.kind !== 'day' || !block || pageKey(new Date(slot.timestamp)) !== key) return [];
      return showsIn(port, block.getBoundingClientRect()) ? [block] : [];
    },
  );
  return found.find((each) => pressed && each.contains(pressed)) ?? found[0];
}

/**
 * Where a view parts for a day or a month, read at rest.
 *
 * @param area - The events area
 * @param port - What of it is on the screen
 * @param view - The view that parts
 * @param date - The day, or any of the month
 * @param opensMonth - Whether a month opens there, and not a day
 * @param pressed - What was pressed for it, if anything
 * @returns It, or undefined where nothing on the screen stands for it
 */
export function openingOf(
  area: HTMLElement,
  port: Box,
  view: View,
  date: Date,
  opensMonth: boolean,
  pressed?: Element,
): Opening | undefined {
  const all = (selector: string) => [...area.querySelectorAll<HTMLElement>(selector)];
  const seen = (selector: string) =>
    all(selector).filter((el) => showsIn(port, el.getBoundingClientRect()));
  const key = pageKey(date);
  const year = view === 'year' ? area.querySelector<HTMLElement>('.year') : null;
  // The month a day is in, where that is a row or a column. In a list of dates it is as tall as they are.
  const month = year && monthNameIn(year, date)?.closest<HTMLElement>(MONTHS);
  const block =
    view === 'month'
      ? weekIn(area, key)
      : opensMonth
        ? month
        : (blockOf(area, port, key, pressed) ?? (month?.matches(DATED) ? null : month));
  if (!block) return undefined;

  const own = (block.closest('.grid-day-named') ?? block).getBoundingClientRect();
  // One column of a list that goes on in others may be all there is, and is a list then.
  const isAlone = view === 'agenda' && own.width > 0.9 * (port.right - port.left);
  const isSideways = block.closest(BESIDE) !== null && !isAlone;
  const names = seen(NAMES);
  const heads = seen(`${HEAD} > *`);
  const clip = { ...port };
  // What stands at an edge takes that off what parts.
  for (const el of [...names, ...heads, ...seen(AXIS), ...seen('.month-weekdays')]) {
    const box = el.getBoundingClientRect();
    if (!el.matches(AXIS) && !(isSideways && names.includes(el)))
      clip.top = Math.max(clip.top, box.bottom);
    else if (box.left + box.right < port.left + port.right)
      clip.left = Math.max(clip.left, box.right);
    else clip.right = Math.min(clip.right, box.left);
  }
  const frame = view === 'month' ? area.querySelector('.month-container') : null;
  const on = frame?.getBoundingClientRect();
  const lists = seen(LISTS).filter((el) => !el.parentElement?.closest(LISTS));
  const beside = lists.filter((el) => {
    const { left, right, top } = el.getBoundingClientRect();
    return on && top < on.bottom - 1 && (left >= on.right - 1 || right <= on.left + 1);
  });
  // A list beside the weeks has the ground under it to itself.
  if (on && beside.length > 0) [clip.left, clip.right] = [on.left, on.right];

  if (
    !showsIn(clip, {
      ...edgesOf(own),
      ...(heads.length > 0 && { top: clip.top, bottom: clip.bottom }),
    })
  ) {
    return undefined;
  }
  const [least, most] = isSideways ? [clip.left, clip.right] : [clip.top, clip.bottom];
  let [from, to] = isSideways ? [own.left, own.right] : [own.top, own.bottom];
  // One of several beside one another that has nothing of its own in what comes goes to its nearer side.
  const goesOn = view !== 'year' && !block.closest('.list-columns');
  if (isSideways && !goesOn) from = to = from + to < least + most ? to : from;
  const [start, end] = [from, to].map((edge) => clamp(edge, { least, most }));

  const found = { before: [], within: [], after: [], across: [] } as Record<
    'before' | 'within' | 'after' | 'across',
    HTMLElement[]
  >;
  const sort = (el: HTMLElement): void => {
    if (names.includes(el) || beside.includes(el) || el.matches(`${HEAD}, ${AXIS}, ${STOPS}`))
      return;
    const box = el.getBoundingClientRect();
    const children = el.children as HTMLCollectionOf<HTMLElement>;
    // Something without a box of its own, as what `display: contents` leaves of it.
    const isBare = el.matches(HOLDERS) || (box.width === 0 && box.height === 0);
    // A month's weeks scroll in a frame of their own, over a list that stands under it.
    const isSeen = showsIn(on && frame?.contains(el) ? within(clip, on) : clip, box);
    if (!isSeen && (!isBare || box.height > 0)) return;
    const [a, b] = isSideways ? [box.left, box.right] : [box.top, box.bottom];
    if (!isBare && b <= from + SLACK) found.before.push(el);
    else if (!isBare && a >= to - SLACK) found.after.push(el);
    else if (!isBare && a >= from - SLACK && b <= to + SLACK) found.within.push(el);
    else if (children.length > 0 && !el.matches(WHOLE)) for (const each of children) sort(each);
    else if (!isBare) found.across.push(el);
  };
  for (const each of area.children as HTMLCollectionOf<HTMLElement>) sort(each);
  return { ...found, block, isSideways, clip, from: start, to: end, goesOn, names, heads, beside };
}

/** Where a grid has its hours on the screen. */
export interface Hours {
  readonly top: number;
  readonly perMinute: number;
  /** The first minute there is, and the first in sight. */
  readonly from: number;
  readonly minuteAt: number;
}

/** Where the days in view have their hours, and the first minute in sight. */
export function hoursIn(area: HTMLElement): Hours | undefined {
  const body = area.querySelector<HTMLElement>('.grid-day-body:not([aria-hidden])');
  const slot = Activation.daySlotOn(body);
  if (!body || slot?.kind !== 'time') return undefined;
  const { top, height } = body.getBoundingClientRect();
  const perMinute = height / (slot.endMin - slot.startMin);
  if (!(perMinute > 0)) return undefined;
  const pinned = [...area.querySelectorAll('.grid-head, .grid-allday-row')];
  const under = Math.max(
    portOf(area).top,
    ...pinned.map((el) => el.getBoundingClientRect().bottom),
  );
  const from = slot.startMin;
  return { top, perMinute, from, minuteAt: from + Math.max(0, under - top) / perMinute };
}

/** Where a date stands on the screen, by its middle, and how large it is written. */
export interface Stand {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export function standOf(date: HTMLElement): Stand {
  const { left, right, top, bottom } = date.getBoundingClientRect();
  const size = computedPx(getComputedStyle(date).fontSize) || 1;
  return { x: (left + right) / 2, y: (top + bottom) / 2, size };
}

/** What takes a date from where it stands to another place, in the size of that. */
export function wayTo(to: Stand, from: Stand): string {
  const by = `translate(${to.x - from.x}px, ${to.y - from.y}px)`;
  const scale = to.size / from.size;
  return Math.abs(scale - 1) < 0.01 ? by : `${by} scale(${scale})`;
}

/** The days a view names, and their numbers and marks, each after its day. */
const DAYS = '.month-day, .week-day, .date-column, .column-day-header';
const DATES = [
  DAYS,
  '.month-date .day',
  '.week-day > .day',
  '.date-column .day:not(.date-again *)',
  '.column-day-header .day',
  '.month-narrow-marks',
].join();

/**
 * The numbers of days and the marks under them, in any view or in the week over a day.
 *
 * @param within - What draws them
 * @returns Each by its date, never by what it says: a 1st may name its month first
 */
export function datesIn(within: Element): Map<string, HTMLElement> {
  const dates = new Map<string, HTMLElement>();
  let day: string | undefined;
  for (const each of within.querySelectorAll<HTMLElement>(DATES)) {
    if (each.matches(DAYS)) {
      const cell = Activation.monthCellOn(each) ?? Activation.dayNamedBy(each);
      day = each.dataset.day ?? (cell === undefined ? undefined : pageKey(new Date(cell)));
      continue;
    }
    const isNumber = each.matches('.day');
    if (day && (isNumber || each.childElementCount))
      dates.set(isNumber ? day : `${day} marks`, each);
  }
  return dates;
}
