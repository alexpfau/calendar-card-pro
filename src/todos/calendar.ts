/**
 * To-dos on the calendar's days (spec §4): the days a card's to-dos stand on, composed into its
 * drawn days, and the leaves every layout draws them with. A row of List, Columns, the Day List
 * and the Day Panel is the to-do surfaces' row (`row.ts`) with its two targets; a wide month day's
 * to-dos are dense lines on the tracks its events leave free or yield, with its date-row mark; a narrow
 * month day's are segments of its capsule, in their lists' colors. Events are the layout's own throughout: the
 * leaves place the rows it hands them, and never draw one.
 *
 * Today leads with one overdue entry while a shown list holds an overdue to-do (spec §4.1). It
 * opens Overdue's peek beside itself (backlog item 602; `peek.ts`), whatever the sidebar and the
 * To-dos view, and in the Day Panel the panel's own overdue page; it stays drawn while its peek is
 * open, so checking off the last overdue to-do there leaves the peek where it is.
 */

import type { TemplateResult } from 'lit';
import type { ElementPart } from 'lit/directive.js';

import { deepActive, inClosedDialog } from './checkoff';
import { createColumnEntry } from './column-entry';
import { isComposing } from './composition';
import { createGrid } from './grid';
import { ICON_OVERDUE } from './icons';
import { intlLocales } from './intl-locales';
import type { TodoCalendar, TodoGridMove, TodoHost, TodoKit } from './kit';
import { labelPartsOf } from './label-parts';
import { isListOwner, listAvatar } from './list-avatar';
import { type Model, type RowModel, byDue, settled as listsSettled } from './model';
import { MOUNT_QUIET_MS, type RowMotion, createRowMotion, leaving } from './motion';
import { createPeek } from './peek';
import {
  type RowPeople,
  assigneesShown,
  drawsPeople,
  ownerNames,
  priorityMarks,
  priorityShown,
  saysList,
  slotAvatar,
  whoWords,
} from './people';
import { checkoffPress, checkoffText, itemSession } from './popover';
import {
  type DayItem,
  type DayTodo,
  type ListOverdue,
  type MonthDayRoom,
  type MonthPlan,
  budgetDays,
  composeDays,
  dayKey,
  freeTracks,
  mergeDay,
  overdueByList,
  overdueCount,
  overdueRows,
  planMonthDay,
  projectTodos,
  settledOverdueCount,
  splitByLane,
} from './project';
import { measureSoon, watchSizes } from './rests';
import { readOnly, ringChecks, ringClicked, ringDown, ringHover, ringMarks } from './ring';
import { encodeId, rowTemplate, whenEnded } from './row';
import type { Session } from './session';
import {
  countNumber,
  countText,
  dayName,
  laidOut,
  relativeDay,
  timePassedText,
  timeText,
} from './text';
import { Zone } from './zone';
import type { CalendarEventData, EventsByDay } from '../config/types';
import type {
  TodoLeaves,
  TodoMonthCell,
  TodoMonthDay,
  TodoNarrowMark,
  TodoRows,
  TodoSnippets,
} from '../rendering/todo-seam';

/** The number an overdue mark keeps while its peek is open, and the lists it counts where not all. */
interface OverdueHold {
  count: number;
  readonly lists?: ReadonlySet<string>;
}

const NONE_OVERDUE: ReadonlyMap<string, ListOverdue> = new Map();

/** A calendar day's to-dos, as `composeTodoDays` and `todosOn` attach them; opaque to the card. */
export interface CalendarDay {
  readonly session: Session;
  readonly key: string;
  readonly date: Date;
  readonly todos: readonly DayTodo[];
  /** The overdue entry's number where the day is today, else 0. */
  readonly overdue: number;
  /** Today's overdue number as Home Assistant holds the lists (`settledOverdueCount`), else 0. */
  readonly settled: number;
  /**
   * Whether today's overdue entry has its place, on today; else false: a wide month's line, Grid's
   * band row or the overdue part of Grid's mark, drawn or held unseen. It follows {@link settled},
   * and stays as it was while any check-off can still be taken back, so no press moves a line
   * under the pointer within a window (spec §4.4, §4.5).
   */
  readonly entryPlace: boolean;
  /** The same list by list, today alone. */
  readonly overdueBy: ReadonlyMap<string, ListOverdue>;
  /** Today's overdue number on every day of a page today is on, for a Day List's header. */
  readonly todayOverdue: number;
  /** This day was composed for the Columns grid, not requested by a Day Panel. */
  readonly columnHeader: boolean;
  readonly latestFirst: boolean;
  /** Whether the sidebar is open, which takes a wide month's entry to the date-row mark. */
  readonly sidebarOpen: boolean;
  /** How a List or Columns day writes an event's time, which its to-dos' times follow. */
  readonly time: TodoCalendar['time'];
}

/** The calendar to-do control focus was on after the card's last update (spec §13.3). */
interface Focused {
  readonly day: string;
  /** Its to-do, where it is a checkbox, which its row's details button follows. */
  readonly key?: string;
  /** Its place among its day's to-do controls. */
  readonly index: number;
  readonly element: HTMLElement;
  /** Its day's to-do controls as they were drawn, its own among them. */
  readonly neighbors: readonly HTMLElement[];
  /** Its day's add button, where the day draws one. */
  readonly add?: HTMLElement;
  /** Its day: a month's cell, else its column or date header. */
  readonly itself?: HTMLElement;
}

/** A day's own button: the whole of what names it, or its date alone where that opens the day. */
const DAY_BUTTON = ':is(.day-add-button, .day-opens-apart)';

/** A day slot a press there never adds on, as every event's is (`activation.ts` › `COVERED`). */
const COVERED = Object.freeze({ kind: 'covered' });

/** What the to-dos on calendar days hand the runtime. */
export interface CalendarParts {
  compose(days: EventsByDay[], host: TodoHost): EventsByDay[];
  gridMoved(host: TodoHost): boolean;
  todosOn(start: Date, days: number, host: TodoHost): unknown[];
  projects(host: TodoHost): boolean;
  readonly leaves: TodoLeaves;
  updated(host: TodoHost): void;
  /** Grid painted, moved or took away a new or dragged event's block outside an update. */
  previewed(host: TodoHost): void;
  /** The to-do a press on Grid may drag (`GridParts.lift`). */
  gridMove(host: TodoHost, press: PointerEvent): TodoGridMove | undefined;
  /** Whether the card still shows a to-do a drag moved and may change it. */
  offersMove(host: TodoHost, key: string): boolean;
  panelClosed(host: TodoHost, lost?: Date): void;
  /** Whether a to-do is on the calendar day it is due, in the lanes the layout draws. */
  holds(host: TodoHost, row: RowModel): boolean;
  /** Where Grid holds a to-do a search picked that it draws no pill or marker for (`GridParts`). */
  gridHolder(host: TodoHost, key: string): { readonly anchor: HTMLElement } | 'wait' | null;
}

/**
 * The to-dos on calendar days, for one runtime.
 *
 * @param kit - The card's kit
 * @param sessionOf - A host's session, or undefined for a card that is off the page
 * @param handoff - Opens the To-dos view on a destination, as the overdue peek's name does, and
 *   on its Overdue
 * @returns The parts
 */
export function createCalendar(
  kit: TodoKit,
  sessionOf: (host: TodoHost) => Session | undefined,
  handoff: (host: TodoHost, destination: string, anchor?: string) => void,
  panelRing: (host: TodoHost) => string | undefined = () => undefined,
): CalendarParts {
  const { html, svg, nothing, repeat, directive, Directive } = kit.lit;

  //---------------------------------------------------------------------------
  // BESIDE THE DAY LIST'S HEADER
  //---------------------------------------------------------------------------

  /** How wide the longest day of a language is in a font: its weekday, month and number, short. */
  const longestDays = new Map<string, number>();
  const longestDay = (language: string, font: string): number => {
    const key = `${language} ${font}`;
    let longest = longestDays.get(key);
    if (longest === undefined) {
      const pen = document.createElement('canvas').getContext?.('2d');
      if (!pen) return 0;
      pen.font = font;
      const format = new Intl.DateTimeFormat(intlLocales(language), {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      const widths = Array.from(
        { length: 366 },
        (_day, index) => pen.measureText(format.format(Date.UTC(2028, 0, 1 + index))).width,
      );
      longest = Math.ceil(Math.max(...widths));
      longestDays.set(key, longest);
    }
    return longest;
  };

  /**
   * The same in the list that runs on under a small month, whose first line the day's name shares
   * with the button that folds the month. The entry stands between the two, and the name takes the
   * form that then fits (`month-day-list-fit`). Only where the language's longest day would not, on any
   * day of the year alike, does the entry go under the name, in the heading still, whose rule stays
   * below both. The name keeps no room of its own for either, so it is told how much they take.
   */
  const placeInHeading = (after: Element, list: HTMLElement, heading: HTMLElement) => {
    const name = heading.querySelector('.month-day-list-date') ?? heading;
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(name);
    const of = getComputedStyle(list);
    const least =
      longestDay(name.getAttribute('lang') ?? 'en', `${fontWeight} ${fontSize} ${fontFamily}`) ||
      7 * parseFloat(fontSize);
    const fold = parseFloat(of.getPropertyValue('--calendar-card-month-fold-room')) || 0;
    const entry = getComputedStyle(after);
    const room =
      parseFloat(entry.width) + (parseFloat(entry.getPropertyValue('--todo-dl-gap')) || 0);
    const mark = name.querySelector('.day-opens-mark');
    const arrow = mark ? parseFloat(getComputedStyle(mark).width) || 0 : 0;
    const under = least + arrow + room + fold > parseFloat(of.width) + 0.5;
    if (after.hasAttribute('data-under') !== under) after.toggleAttribute('data-under', under);
    list.style.setProperty('--todo-dl-room', `${room}px`);
    list.style.setProperty('--todo-dl-head', `${heading.offsetHeight}px`);
  };

  /**
   * Whether the overdue entry beside a Day List's header goes under the day's name: where the
   * name, at its least, the gap and the entry as wide as it draws do not share the list's line
   * (spec §4.6). The least is 7em of the header's font, with the padding an add button keeps for its
   * ring, or the whole line where that is less. The
   * header and the entry are the list's own children, the header in a part the card keeps so that
   * the entry's coming and going replaces nothing of it (backlog item 507), and no box holds the
   * two that could wrap them; so the entry is measured as it draws, and marked `data-under`, which
   * the stylesheet places. Its width is its own
   * wherever it stands, so the mark never moves what decides it.
   */
  const placeBeside = (after: Element) => {
    const list = after.parentElement;
    if (!after.isConnected || !list) return;
    const heading = list.querySelector<HTMLElement>(':scope > .month-day-list-heading');
    if (heading?.closest('.month-under')) {
      placeInHeading(after, list, heading);
      return;
    }
    const header = list.querySelector(':scope > .month-day-list-header');
    const style = getComputedStyle(list);
    const line =
      parseFloat(style.width) -
      parseFloat(style.paddingInlineStart) -
      parseFloat(style.paddingInlineEnd) -
      parseFloat(style.borderInlineStartWidth) -
      parseFloat(style.borderInlineEndWidth);
    // The header's own padding, which an add button keeps for its ring, comes on top of the name's.
    const own = header ? getComputedStyle(header) : undefined;
    const padding =
      (parseFloat(own?.paddingInlineStart ?? '') || 0) +
      (parseFloat(own?.paddingInlineEnd ?? '') || 0);
    const least = Math.min(
      line,
      7 * parseFloat((own ?? getComputedStyle(list)).fontSize) + padding,
    );
    const entry = getComputedStyle(after);
    const gap = parseFloat(entry.getPropertyValue('--todo-dl-gap')) || 0;
    const under = least + gap + parseFloat(entry.width) > line + 0.5;
    if (after.hasAttribute('data-under') !== under) after.toggleAttribute('data-under', under);
  };

  /**
   * Each entry it watches, and the list the entry is in, so a list that narrows places it again
   * as an entry that widens does. An entry gone from the page is let go, and its list.
   *
   * An entry is placed as it is drawn, a microtask later, once Lit has put it in its list and
   * before the browser paints it, so it never shows on the wrong line. A change of size places it
   * again on the next frame, as the card fits its titles: placing it from the observer's own
   * callback can change the size of a box the card watches no deeper than one already reported,
   * which the browser holds to the next frame with a "ResizeObserver loop" error.
   */
  let besideWatch: ResizeObserver | undefined;
  const besideOf = new WeakMap<Element, Element>();
  /** What is due, by what its card is drawn in: a card at rest has its own wait alone. */
  const besideDue = new Map<Node, Set<Element>>();
  const placeSoon = (after: Element) => {
    const root = after.getRootNode();
    const waiting = besideDue.get(root);
    if (waiting) {
      waiting.add(after);
      return;
    }
    const due = new Set([after]);
    besideDue.set(root, due);
    measureSoon(root as ShadowRoot, () => {
      besideDue.delete(root);
      due.forEach(placeBeside);
    });
  };
  const watchBeside = (after: Element) => {
    if (typeof ResizeObserver === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    besideWatch ??= watchSizes((entries) => {
      for (const { target } of entries) {
        const watched = besideOf.get(target) ?? target;
        if (!watched.isConnected || watched.parentElement === null) {
          besideWatch?.unobserve(watched);
          besideWatch?.unobserve(target);
          continue;
        }
        placeSoon(watched);
      }
    });
    besideWatch.observe(after);
    queueMicrotask(() => {
      const list = after.parentElement;
      if (!list) return;
      if (besideOf.get(list) !== after) {
        besideOf.set(list, after);
        besideWatch?.observe(list);
        // Whose line the button beside it takes from.
        const header =
          list.closest('.month-under') &&
          list.querySelector('.month-day-list-heading > .month-day-list-header');
        if (header) {
          besideOf.set(header, after);
          besideWatch?.observe(header);
        }
      }
      placeBeside(after);
    });
  };

  /** Watches the element it is on as the entry beside a Day List's header (`placeBeside`). */
  const besideFit = directive(
    class extends Directive {
      render(): typeof nothing {
        return nothing;
      }

      update(part: ElementPart): typeof nothing {
        watchBeside(part.element);
        return nothing;
      }
    },
  );
  const projected = new WeakMap<
    Model,
    { readonly hidden: string; readonly today: string; readonly value: Projection }
  >();
  /** The to-do a card's focus was on after its last update, by session. */
  const focused = new WeakMap<Session, Focused>();
  /** The close of a popover stacked above the Day Panel. */
  const panelDetails = new WeakMap<Session, () => void>();
  /** The sessions whose calendar days hold to-dos, tracking the input modality until released. */
  const tracking = new WeakSet<Session>();
  /**
   * The overdue number today's entry keeps while its peek is open, by session: the last it drew
   * while anything was overdue, so the entry, the peek's anchor, outlives its last overdue to-do
   * checked off in the peek, as a sidebar block's "+N more" outlives its last hidden row.
   */
  const entryHolds = new WeakMap<Session, OverdueHold>();
  /** Where focus goes once the details stacked above a closed Day Panel have closed too. */
  const afterStacked = new WeakMap<Session, () => void>();

  /**
   * The motion of a session's rows on calendar days (backlog item 556): what the last update drew,
   * and what it was drawn under.
   */
  interface DayMotion {
    readonly motion: RowMotion;
    /** The layout, days, filter, Day List day and loading the last update drew under. */
    context?: string;
    /** Until when nothing plays: a layout drawing in two passes fits its rows in the second. */
    quietUntil: number;
  }
  const dayMotions = new WeakMap<Session, DayMotion>();
  const dayMotionOf = (session: Session): DayMotion => {
    let state = dayMotions.get(session);
    if (!state) {
      state = {
        // A List, Columns or Day List row; the Day Panel is a root of its own, drawn on its own.
        // Never one of the inert copy a narrow month measures its Day List by
        // (`renderListStaging`): its rows are read as drawn.
        motion: createRowMotion(() => session.host.inert(), '.todo-cell', '[inert]'),
        quietUntil: 0,
      };
      dayMotions.set(session, state);
      const made = state;
      session.onRelease(() => {
        made.motion.dispose();
        dayMotions.delete(session);
      });
    }
    return state;
  };

  /**
   * Whether a pointer's press on a calendar day's row may have missed it, the row moving under it
   * as one before it closes or opens its room (`RowMotion.moving`).
   *
   * @param session - The session
   * @param element - The control pressed
   * @param ev - The press
   * @returns Whether it may have
   */
  const missed = (session: Session, element: Element | null, ev: MouseEvent): boolean =>
    dayMotions.get(session)?.motion.moving(element, ev) ?? false;

  /**
   * Plays how the to-dos on calendar days changed in the update just drawn, as the sidebar plays
   * its own: a row that left closes its room, one that arrived opens it. Only where the same days
   * have been drawn the same way for a moment, with every list loaded: a page turned, another
   * layout, a Day List of another day, the filter, a compact list unfolding or a list's first
   * snapshot draws at once, and so does the fit a narrow month makes in the pass after. Then notes
   * the rows for the next update.
   *
   * @param session - The session
   */
  const playDays = (session: Session) => {
    const state = dayMotionOf(session);
    const { host } = session;
    const calendar = host.calendar();
    // A layout that draws no rows on its days, Grid or a wide month, is never read.
    const rows =
      calendar.view === 'list' || calendar.view === 'column' || calendar.view === 'month';
    const root = rows ? (host.root()?.querySelector('.content-container') ?? null) : null;
    const ready = listsSettled(session.model());
    // The day a narrow month's Day List lists, which a tap changes and the page's days do not.
    const list = root?.querySelector<
      HTMLElement & { calendarCardDaySlot?: { timestamp?: number } }
    >('.month-day-list');
    const context = [
      calendar.view,
      calendar.first.getTime(),
      calendar.days,
      calendar.collapsed,
      (calendar.lanes ?? []).join(','),
      session.screened().join(','),
      list?.calendarCardDaySlot?.timestamp ?? '',
      ready,
    ].join('|');
    if (context !== state.context) state.quietUntil = Date.now() + MOUNT_QUIET_MS;
    if (Date.now() < state.quietUntil || !ready) state.motion.skip();
    state.context = context;
    state.motion.after(root);
    state.motion.before(root);
  };

  /** Whether today's overdue entry last had its place, by session (`CalendarDay.entryPlace`). */
  const entryPlaces = new WeakMap<Session, boolean>();

  interface Projection {
    readonly days: Map<string, DayTodo[]>;
    readonly overdue: number;
    /** The overdue number with no check-off still pending (`settledOverdueCount`). */
    readonly settled: number;
    readonly entryPlace: boolean;
    readonly overdueBy: ReadonlyMap<string, ListOverdue>;
    readonly today: string;
  }

  /**
   * A session's to-dos by day, built once per model, filter and day; today's overdue number held
   * while the entry's peek is open (`entryHolds`).
   */
  const project = (session: Session): Projection => {
    const value = projectOnce(session);
    const hold = entryHolds.get(session);
    if (!hold) return value;
    // One lane's mark holds its own number alone (`overdueIn`), and the day while it does.
    if (hold.lists) return { ...value, overdue: value.overdue || hold.count, entryPlace: true };
    if (value.settled > 0) hold.count = value.settled;
    return { ...value, overdue: hold.count, entryPlace: true };
  };

  /** A session's to-dos by day, built once per model, filter and day. */
  const projectOnce = (session: Session): Projection => {
    // The rows the people filter shows (backlog item 823).
    const model = session.filtered();
    // The filter's lists and those `hide_when_empty` takes off (#1365): neither takes a day's room.
    const hidden = session.screened();
    const today = dayKey(new Date());
    const memo = projected.get(model);
    const hiddenKey = hidden.join('\n');
    if (memo && memo.hidden === hiddenKey && memo.today === today) return memo.value;
    const input = {
      model,
      lists: session.lists(),
      showCompleted: session.todos().show_completed,
      hidden: new Set(hidden),
    };
    const settled = settledOverdueCount(input);
    const held = model.lists.some((list) => list.rows.some((row) => row.intent?.state === 'held'));
    // Kept as it was while a check-off is held, across midnight too, which costs at most a window.
    const was = entryPlaces.get(session);
    const entryPlace = held && was !== undefined ? was : settled > 0;
    entryPlaces.set(session, entryPlace);
    const value = {
      days: projectTodos(input),
      overdue: overdueCount(input),
      settled,
      entryPlace,
      overdueBy: overdueByList(input),
      today,
    };
    projected.set(model, { hidden: hiddenKey, today, value });
    // Days holding to-dos draw their checkboxes, here and in the Day Panel, whose cancel window
    // the keyboard holds open (spec §13.1): the modality is tracked from then until the session
    // goes, which stops it (`Session.release`).
    if (value.days.size > 0 && !tracking.has(session)) {
      tracking.add(session);
      session.trackModality();
    }
    return value;
  };

  /**
   * A projection with the to-do an open add form shows on Grid (`Session.previewed`, backlog item
   * 930), as the card will draw it once added: among its day's to-dos, and counted by today's
   * overdue entry where it is due on an earlier day. Only on days Grid draws anyway, so it never
   * adds a column, and the projection itself where there is none to show.
   *
   * @param session - The session
   * @param plain - The projection of the saved to-dos
   * @param drawn - Whether Grid draws a day, by its key
   * @returns The projection to draw
   */
  const withPreview = (
    session: Session,
    plain: Projection,
    drawn: (key: string) => boolean,
  ): Projection => {
    const preview = session.previewed();
    const key = preview?.row.due.dayKey;
    if (!preview || !key || !drawn(key)) return plain;
    const days = projectTodos({
      model: preview.model,
      lists: session.lists(),
      showCompleted: session.todos().show_completed,
      hidden: new Set(preview.hidden),
    });
    if (!days.get(key)?.some((todo) => todo.row === preview.row)) return plain;
    const more = preview.row.due.overdue && drawn(plain.today) ? 1 : 0;
    const { listId } = preview.row;
    const was = plain.overdueBy.get(listId) ?? { overdue: 0, settled: 0 };
    return {
      ...plain,
      ...(more && {
        overdueBy: new Map(plain.overdueBy).set(listId, {
          overdue: was.overdue + more,
          settled: was.settled + more,
        }),
      }),
      days,
      overdue: plain.overdue + more,
      settled: plain.settled + more,
      entryPlace: plain.entryPlace || more > 0,
    };
  };

  /**
   * A day's to-dos the calendar draws: on a laned layout, a list whose lane is not drawn is on no
   * day, its panel's included, so it adds no day and no "+N more" counts it; the overdue entry still
   * counts every list. A list that has no lane is drawn across those there are, and one that goes with
   * the lane its people share is drawn nowhere, lanes or none left to draw (backlog item 970).
   * Its lane is the effective one, its profile's included (`Session.laneOf`).
   */
  const drawnOn = (session: Session, calendar: TodoCalendar) => {
    const lanes = calendar.lanes?.length ? calendar.lanes : undefined;
    // Asked beside the lanes drawn, which may be none once the filter hides everybody with one.
    const hidden = session.host.lanesHide?.();
    if (!lanes && !hidden?.size) return (todos: readonly DayTodo[]) => todos;
    return (todos: readonly DayTodo[]) =>
      todos.filter((todo) => {
        if (hidden?.has(todo.list.id)) return false;
        const lane = session.laneOf(todo.list.id);
        return !lanes || lane === undefined || lanes.includes(lane);
      });
  };

  /** A day's to-dos as the card's layouts carry them. */
  const calendarDay = (
    session: Session,
    key: string,
    todos: readonly DayTodo[],
    projection: Projection,
    calendar: TodoCalendar,
    todayOverdue?: number,
  ): CalendarDay => {
    const [y, m, d] = key.split('-').map(Number);
    return {
      session,
      key,
      date: Zone.at(y, m - 1, d),
      todos,
      overdue: key === projection.today ? projection.overdue : 0,
      settled: key === projection.today ? projection.settled : 0,
      entryPlace: key === projection.today && projection.entryPlace,
      overdueBy: key === projection.today ? projection.overdueBy : NONE_OVERDUE,
      todayOverdue: todayOverdue ?? 0,
      columnHeader: todayOverdue === undefined && calendar.view === 'column',
      latestFirst: calendar.latestFirst,
      sidebarOpen: calendar.sidebar === 'open',
      time: calendar.time,
    };
  };

  //---------------------------------------------------------------------------
  // WORDS
  //---------------------------------------------------------------------------

  /** The card's separator, ", " in English. */
  const separator = (session: Session) => session.t().separator;

  /** The overdue entry's words: "2 overdue". */
  const overdueWords = (session: Session, count: number) =>
    countText(session.strings().overdueCount, session.host.language(), count);

  /** ", 2 events, 6 to-dos": a "+N more"'s parts, a zero part left out (spec §4.1). */
  const moreParts = (session: Session, events: number, todos: number): string => {
    const t = session.t();
    const language = session.host.language();
    return [
      events
        ? (events === 1 ? t.eventCountOne : t.eventCount).replace('{count}', String(events))
        : '',
      todos ? countText(session.strings().todoCount, language, todos) : '',
    ]
      .filter(Boolean)
      .map((part) => `${separator(session)}${part}`)
      .join('');
  };

  /** "+3 more", in the card's language and its direction. */
  const moreText = (session: Session, count: number) =>
    session.inDirection(session.t().moreEvents.replace('{count}', () => String(count)));

  /**
   * A to-do's meta line: its time, an overdue one's as any other's, since its title says it is
   * overdue in the overdue ink (decision A33) and its name and description say it in words
   * (`rowTemplate`). On a List or Columns day (`time`) its time is written as the day's events write
   * theirs: by the card's clock, not at all where they show none, and under the title after the
   * event's clock, unless it is beside the title (backlog item 493). There it is the event's own
   * time row, `.time` around `.time-actual` around the clock and the text (`leaves.ts` ›
   * `renderEventContent`), so the card's rules set the clock against the text as they set an
   * event's, whatever line height the page has (backlog item 520).
   */
  const meta = (
    session: Session,
    todo: DayTodo,
    time?: CalendarDay['time'],
  ): TemplateResult | string => {
    const { row } = todo;
    const due = row.item.due;
    const clock = session.clock();
    const at = due.kind === 'datetime' ? timeText(due.at, clock) : '';
    if (!time) {
      const words = timePassedText(due, row.due, clock, session.strings().timePassed) || at;
      return words ? session.inDirection(laidOut(words)) : '';
    }
    const words = time.show
      ? timePassedText(due, row.due, clock, session.strings().timePassed) || at
      : '';
    if (!words) return '';
    const icon = time.beside ? nothing : html`<ha-icon icon="mdi:clock-outline"></ha-icon>`;
    // One line: whitespace between the row's boxes draws nothing in a flex row, but would join the
    // meta's text, which is its time and that time's direction marks alone.
    // prettier-ignore
    return html`<div class="time"><div class="time-actual">${icon}<span>${session.inDirection(laidOut(words))}</span></div></div>`;
  };

  /** The glyph of the overdue entry. */
  const glyph = () =>
    svg`<svg class="todo-entry-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d=${ICON_OVERDUE}></path></svg>`;

  //---------------------------------------------------------------------------
  // PRESSES
  //---------------------------------------------------------------------------

  /** Activates a dense Month control without giving it a separate Tab stop. */
  const activateOnKey = (ev: KeyboardEvent) => {
    if (
      ev.defaultPrevented ||
      ev.altKey ||
      ev.ctrlKey ||
      ev.metaKey ||
      isComposing(ev) ||
      (ev.key !== 'Enter' && ev.key !== ' ')
    ) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    if (!ev.repeat) (ev.currentTarget as HTMLElement).click();
  };

  /**
   * A press on a calendar to-do's checkbox: its check-off in place (spec §4.7, §13.1), its outcome
   * said in the card or the Day Panel's status region.
   */
  const press = (session: Session, ev: MouseEvent, row: RowModel) => {
    const { host } = session;
    const box = ev.currentTarget as HTMLInputElement;
    const intent = row.intent;
    if (
      missed(session, box, ev) ||
      host.inert() ||
      !row.item.uid ||
      intent?.state === 'sending' ||
      intent?.state === 'acknowledged'
    ) {
      ev.preventDefault();
      return;
    }
    const result = session.consumer.checkoffs?.press(checkoffPress(session, row, box)) ?? 'ignored';
    if (result !== 'held' && result !== 'canceled') box.checked = row.done;
    host.requestUpdate();
  };

  /**
   * A mouse click on a dense line's ring (`ring.ts`): the same deferred check-off as a checkbox's,
   * with no checkbox to hold its window open, so it is sent once the window ends. A to-do its list
   * cannot check opens its details, which say why.
   */
  const checkRing = (session: Session, todo: DayTodo, anchor: Element) => {
    const { host } = session;
    const row = todo.row;
    if (host.inert()) return;
    if (!row.checkable) {
      open(session, todo, anchor, false);
      return;
    }
    const intent = row.intent;
    if (!row.item.uid || intent?.state === 'sending' || intent?.state === 'acknowledged') return;
    session.consumer.checkoffs?.press(checkoffPress(session, row));
    host.requestUpdate();
  };

  /**
   * Opens a to-do's details beside a control; from the Day Panel stacked above it, and closed with
   * it (spec §4.7).
   */
  const open = (session: Session, todo: DayTodo, anchor: Element, inPanel: boolean) => {
    const { host } = session;
    if (host.inert()) return;
    const inner = itemSession(session, todo.row.listId, todo.row.key, () => host.requestUpdate());
    if (!inPanel) {
      // Where closing found nothing to give focus back to (spec §13.3): to the to-do's own control
      // on its day where it was only drawn anew, else down its chain, since it left under its
      // details, moved or deleted. Queued: details closed at once end before Home Assistant's
      // dialog manager hears, and it takes focus off whatever holds it as it does.
      const was = focusIn(host.root());
      host.openPopover(
        was
          ? whenEnded(inner, () =>
              queueMicrotask(() => {
                const root = host.root();
                if (was.element.isConnected || !root?.host.isConnected) return;
                const now = deepActive();
                const nowhere =
                  !now || now === document.body || now === root.host || inClosedDialog(now);
                if (!nowhere) return;
                const again = targets(root).find(
                  (element) =>
                    dayOf(element) === was.day &&
                    element.closest('[data-key]')?.getAttribute('data-key') === todo.row.key,
                );
                if (again) again.focus({ preventScroll: true });
                else chain(session, was);
              }),
            )
          : inner,
        anchor,
      );
      return;
    }
    // Stacked above the Day Panel: its close is kept, so the panel takes it along (spec §4.7).
    // Where its row left under it, closing hands focus on down the panel's chain, as above.
    const drawnIn = anchor.getRootNode();
    const was = drawnIn instanceof ShadowRoot ? focusIn(drawnIn) : undefined;
    const ended = whenEnded(inner, () => {
      panelDetails.delete(session);
      const then = afterStacked.get(session);
      afterStacked.delete(session);
      then?.();
      if (then || !was || !(drawnIn instanceof ShadowRoot)) return;
      queueMicrotask(() => {
        if (was.element.isConnected || !drawnIn.host.isConnected) return;
        const now = deepActive();
        const nowhere =
          !now || now === document.body || now === drawnIn.host || inClosedDialog(now);
        if (!nowhere) return;
        const again = targets(drawnIn).find(
          (element) =>
            dayOf(element) === was.day &&
            element.closest('[data-key]')?.getAttribute('data-key') === todo.row.key,
        );
        if (again) again.focus({ preventScroll: true });
        else panelChain(was, drawnIn);
      });
    });
    host.openPopover(
      {
        attach: ended.attach,
        render: (close, detailsExit) => {
          panelDetails.set(session, close);
          return inner.render?.(close, detailsExit) ?? nothing;
        },
        get label() {
          return ended.label;
        },
        get color() {
          return ended.color;
        },
        get busy() {
          return ended.busy;
        },
        dispose: () => ended.dispose(),
      },
      anchor,
    );
  };

  /**
   * What a day's lane, or its lists in no lane drawn, has overdue (backlog item 773): the number,
   * the number as its lists hold it, and whether its mark has its place, as the day's entry has
   * (`CalendarDay.entryPlace`).
   *
   * @param day - The day
   * @param holds - Whether a list is counted
   * @returns The numbers and the place
   */
  const overdueIn = (day: CalendarDay, holds: (listId: string) => boolean) => {
    let overdue = 0;
    let settled = 0;
    for (const [id, each] of day.overdueBy) {
      if (!holds(id)) continue;
      overdue += each.overdue;
      settled += each.settled;
    }
    const hold = entryHolds.get(day.session);
    if (hold?.lists && [...hold.lists].some(holds)) {
      if (settled > 0) hold.count = settled;
      return { overdue: hold.count, settled, place: true };
    }
    return { overdue, settled, place: settled > 0 };
  };

  /**
   * The overdue entry's press (backlog item 602): Overdue's peek beside it, the to-dos Today mode's
   * Overdue section holds, each checkable in place and opening its details above, its name opening
   * the To-dos view on Today where that is reachable. Nothing else moves: no sidebar opens, no
   * mode changes, nothing is stored. In the Day Panel the card turns the panel's own body to it.
   * The entry keeps its place while the peek is open (`entryHolds`).
   *
   * @param day - The day, its `overdue` the number pressed
   * @param ev - The press
   * @param holds - Which lists the mark pressed counts, where it is one lane's; every one without it
   */
  const pressEntry = (day: CalendarDay, ev: Event, holds?: (listId: string) => boolean) => {
    ev.stopPropagation();
    const { session } = day;
    const { host } = session;
    if (host.inert()) return;
    const every = overdueRows({ model: session.filtered(), hidden: new Set(session.screened()) });
    const rows = holds ? every.filter((row) => holds(row.listId)) : every;
    if (!rows.length) return;
    const hold: OverdueHold = {
      count: day.overdue,
      ...(holds && { lists: new Set(rows.map((row) => row.listId)) }),
    };
    entryHolds.set(session, hold);
    const peek = createPeek(session, {
      key: 'overdue',
      keys: rows.sort(byDue).map((row) => row.key),
      press: (pressed, row) => press(session, pressed, row),
      moving: (opener, pressed) => missed(session, opener, pressed),
      openDetails: (inner, opener) => host.openPopover(inner, opener),
      ...(host.setup().reachable && {
        route: (destination: string, anchor?: string) => handoff(host, destination, anchor),
      }),
      closed: () => {
        if (entryHolds.get(session) === hold) entryHolds.delete(session);
        host.requestUpdate();
      },
    });
    host.openPeek(peek, ev.currentTarget as HTMLElement);
  };

  //---------------------------------------------------------------------------
  // ROWS
  //---------------------------------------------------------------------------

  /** The prefix of a day's row ids on a surface, so no two days or surfaces share an id. */
  const prefixOf = (layout: string, day: CalendarDay, staged?: boolean) =>
    `todo-${staged ? 'staged' : layout}-${day.key}`;

  /**
   * A to-do row's content: the check cell and the details button (spec §4.1, §16), its list's label
   * before its title as an event's calendar label is, left out where its lane's header shows it.
   */
  const todoContent = (
    day: CalendarDay,
    todo: DayTodo,
    prefix: string,
    inPanel: boolean,
    label: unknown,
    time?: CalendarDay['time'],
    people?: RowPeople,
    avatar?: unknown,
    scrolls?: boolean,
  ) =>
    rowTemplate(day.session, todo.list, todo.row, meta(day.session, todo, time), {
      press: (ev) => press(day.session, ev, todo.row),
      open: (anchor, ev) => {
        if (!missed(day.session, anchor, ev)) open(day.session, todo, anchor, inPanel);
      },
      prefix,
      label,
      avatar,
      calendarRow: true,
      people,
      scrolls,
    });

  /**
   * The people an assigned shared to-do on a calendar day is drawn with (backlog item 817): its
   * faces in its list's mark's place on a day without lanes (decision D11), after its title in a
   * lane, whose header already says where it lives.
   */
  const dayPeople = (session: Session, todo: DayTodo, laned: boolean): RowPeople | undefined => {
    if (!drawsPeople(session.model())) return undefined;
    const tokens = assigneesShown(session, todo.list, todo.row);
    // In a lane, a to-do given to its list's own profile alone looks as one given to nobody, as it
    // does in the avatar's place off lanes (A17): its avatar is the lane's header's, or the row's.
    if (laned && tokens.length === 1 && isListOwner(session, todo.list.id, tokens[0])) {
      return undefined;
    }
    return tokens.length ? { tokens, at: laned ? 'after' : 'mark' } : undefined;
  };

  /**
   * Today's overdue entry: "⊙ N" on its warning tint, its words kept for assistive technology
   * alone, on today's date in List and Columns (backlog item 493), on today's line in a Summary, and
   * beside the day's title in the Day Panel and the Day List (backlog item 553). A button that opens
   * Overdue's peek (backlog item 602), wherever it is drawn.
   */
  const datedEntry = (day: CalendarDay) => {
    const { session } = day;
    const words = overdueWords(session, day.overdue);
    const count = day.columnHeader
      ? countNumber(session.host.language(), day.overdue)
      : String(day.overdue);
    const inner = html`${glyph()}<span class="todo-entry-words">${session.inDirection(words)}</span
      ><span class="todo-entry-count" aria-hidden="true">${session.inDirection(count)}</span>`;
    return html`<button
      type="button"
      class="todo-entry todo-entry-date todo-cal todo-target"
      data-todo-day=${day.key}
      data-todo-focus="entry"
      aria-haspopup="dialog"
      aria-label=${session.inDirection(words)}
      @click=${(ev: Event) => pressEntry(day, ev)}
      .calendarCardDaySlot=${COVERED}
    >
      ${inner}
    </button>`;
  };

  /** The day's items in the order a layout draws them. */
  const itemsOf = (
    layout: 'list' | 'column' | 'day-rows',
    day: CalendarDay,
    rows: TodoRows,
  ): DayItem[] => {
    const events = rows.events as readonly CalendarEventData[];
    if (rows.staged) {
      return [
        ...events.map((_event, index): DayItem => ({ kind: 'event', index })),
        ...day.todos.map((todo): DayItem => ({ kind: 'todo', todo })),
      ];
    }
    if (layout === 'day-rows') {
      const todos = rows.todos === undefined ? day.todos : day.todos.slice(0, rows.todos);
      return mergeDay(events, todos, day.key, false);
    }
    // List and Columns draw the overdue entry on the date (`dated`), and every to-do of the day,
    // as they draw every event: their days grow to hold them (backlog item 524).
    if (rows.lanes && rows.lane !== undefined) {
      const lane = laneSplit(day, rows.lanes).get(rows.lane) ?? [];
      return mergeDay(events, lane, day.key, day.latestFirst);
    }
    return mergeDay(events, day.todos, day.key, day.latestFirst);
  };

  /**
   * A laned day's kept to-dos by the lane drawing each, by '' those of a list that has none; those of
   * a list whose lane is not drawn in none (spec §5).
   */
  const laneSplit = (day: CalendarDay, lanes: readonly string[]) =>
    splitByLane(day.todos, day.latestFirst, (todo) => {
      const lane = day.session.laneOf(todo.list.id) ?? '';
      return lane === '' || lanes.includes(lane) ? lane : null;
    });

  /**
   * An item's key among the day's rows: an event's the key its layout keys it by while its day holds
   * no to-do (`rowKey` in `render.ts`, and `renderDayColumn`'s `repeat`), so its row is kept as the
   * day's to-dos come and go.
   */
  const keyOf = (events: readonly CalendarEventData[]) => (item: DayItem) =>
    item.kind === 'event'
      ? `${events[item.index]._entityId}-${events[item.index]._isEmptyDay ? '' : events[item.index].summary}-${item.index}`
      : item.todo.row.key;

  const rowsLeaf = (
    layout: 'list' | 'column' | 'day-rows',
    todos: unknown,
    rows: TodoRows,
  ): unknown => {
    const day = todos as CalendarDay;
    const every = itemsOf(layout, day, rows);
    const items = rows.part ? every.slice(rows.part.from, rows.part.to) : every;
    const count = items.length;
    // A List day holding only today's overdue entry, which its date draws, as the page adds one: its
    // date beside a row holding nothing.
    if (count === 0 && rows.date) {
      return html`<tr class="todo-tr">
        ${rows.date(1)}
        <td class="event todo-cal todo-cell todo-cell-none"></td>
      </tr>`;
    }
    const time = layout === 'day-rows' ? rows.time : day.time;
    const prefix = prefixOf(layout, day, rows.staged);
    const inPanel = layout === 'day-rows' && !!rows.panel;
    // A lane's own rows leave out the label its header shows; the day's row under the lanes, which
    // no header names, keeps every list's.
    const omit = rows.lane ? rows.laneLabel : undefined;
    // The details buttons are described by Home Assistant's "Edit item" (spec §16), once a day.
    const edit = html`<span hidden id=${`${prefix}-edit`}
      >${day.session.ha('ui.components.todo.item.edit', 'Edit item')}</span
    >`;
    const firstTodo = items.indexOf(every.find((item) => item.kind !== 'event')!);
    const isEvent = (at: number) => items[at]?.kind === 'event';
    const key = keyOf(rows.events as readonly CalendarEventData[]);
    return repeat(
      // Keep the calendar's existing rows when a day gains or loses its last to-do.
      items,
      key,
      (item, at) => {
        // A to-do's row beside an event ends its run of events, as the day's edge does, so a tinted
        // event there rounds that corner.
        if (item.kind === 'event') {
          return rows.event(item.index, at, count, {
            start: at > 0 && !isEvent(at - 1),
            end: at < count - 1 && !isEvent(at + 1),
          });
        }
        const label = rows.showLabels ? day.session.label(item.todo.list, omit) : nothing;
        const avatar = rows.showLabels
          ? listAvatar(day.session, item.todo.list.id, { lane: rows.lane })
          : undefined;
        const people = dayPeople(day.session, item.todo, !!rows.lane);
        const content = html`${todoContent(day, item.todo, prefix, inPanel, label, time, people, avatar, rows.scrolls)}${at === firstTodo ? edit : nothing}`;
        const classes = {
          event: layout !== 'column',
          'todo-cal': true,
          'todo-cell': true,
          'todo-target': true,
          [`todo-cell-${item.kind}`]: true,
          'todo-time-beside': !!time?.beside,
          'todo-scrolls': rows.scrolls,
          'event-first': at === 0,
          'event-last': at === count - 1,
          // The day's last item, where the day line ends (`styles.ts` › "The day line").
          'todo-item-last': at === count - 1,
          // A search pick the page drew only behind "+N more", ringed in its Day Panel.
          'todo-search-ring': inPanel && panelRing(day.session.host) === item.todo.row.key,
        };
        const className = Object.entries(classes)
          .filter(([, on]) => on)
          .map(([name]) => name)
          .join(' ');
        // A to-do's cell carries its row's key, so all of it, the details' description included,
        // belongs to its list (`views/pick.ts` › `todoListOf`).
        const rowKey = item.todo.row.key;
        const scaled = scaledStyle(rows.scaled(item.todo.list.scale));
        if (layout === 'column') {
          return html`<div
            class=${className}
            style=${scaled}
            data-todo-day=${day.key}
            data-key=${rowKey}
            .calendarCardDaySlot=${COVERED}
          >
            ${content}
          </div>`;
        }
        const row = html`<tr class="todo-tr">
          ${at === 0 && rows.date ? rows.date(count) : nothing}
          <td
            class=${className}
            style=${scaled}
            data-todo-day=${day.key}
            data-key=${rowKey}
            .calendarCardDaySlot=${COVERED}
          >
            ${content}
          </td>
        </tr>`;
        // One template wherever the row is, its gap row left out first, so a row that moves up to
        // the day's first place keeps its element, and focus with it.
        return rows.gap
          ? html`${
              at > 0
                ? html`<tr class="event-gap-row" aria-hidden="true">
                    <td class="event-gap-cell"></td>
                  </tr>`
                : nothing
            }${row}`
          : row;
      },
    );
  };

  //---------------------------------------------------------------------------
  // WIDE MONTH
  //---------------------------------------------------------------------------

  /**
   * Whether a wide month's line leads with what gives way to its title (`utils/month-line-fit.ts`
   * in the card): its list's avatar, or the faces in its place, and its list's label, whose tags,
   * icons and pictures give way and whose words the card leaves be (A24).
   */
  const givesWay = (session: Session, todo: DayTodo, showLabels: boolean) =>
    !!dayPeople(session, todo, false) ||
    (showLabels &&
      (listAvatar(session, todo.list.id) !== undefined ||
        labelPartsOf(todo.list.label?.label, todo.list.label?.label_type).length > 0));

  /**
   * The list label that leads a wide month's line after its ring: an assigned shared to-do's first
   * face, then "+N", in the label's place (decision D11), and its priority's marks. No status mark
   * leads it: an overdue line says so in its title's ink, and one due earlier today by its time
   * (decision A33).
   */
  const leadOf = (session: Session, todo: DayTodo, showLabels: boolean) => {
    const who = dayPeople(session, todo, false)?.tokens;
    // The faces take the avatar's place, and the list's own label follows either.
    const unassigned = showLabels ? listAvatar(session, todo.list.id) : undefined;
    const head = who
      ? (slotAvatar(session, who, todo.list.id, unassigned) ?? nothing)
      : (unassigned ?? nothing);
    const own = showLabels ? session.label(todo.list) : nothing;
    const label = head === nothing ? own : own === nothing ? head : html`${head}${own}`;
    const priority = priorityShown(todo.list, todo.row);
    const lead = label === nothing ? nothing : html`<span class="month-line-label">${label}</span>`;
    return priority === undefined ? lead : html`${lead}${priorityMarks(session, priority)}`;
  };

  /** The tracks a day's events hold, a line set larger holding each of its own. */
  const room = (cell: Pick<TodoMonthDay, 'column' | 'capacity' | 'layout'>): MonthDayRoom => {
    const taken = new Set<number>();
    for (const placement of cell.layout.placements) {
      if (!placement.visible) continue;
      const { columnIndex, span } = placement.item.placement;
      if (cell.column < columnIndex || cell.column >= columnIndex + span) continue;
      for (let line = placement.line; line < placement.line + placement.lines; line += 1) {
        taken.add(line);
      }
    }
    const day = cell.layout.days[cell.column];
    return {
      capacity: cell.capacity,
      taken,
      hidden: day?.hidden.length ?? 0,
      more: day?.more ?? false,
    };
  };

  /** The tracks each of a day's to-dos holds: as many as a line at its list's scale is tall. */
  const linesOf = (cell: Pick<TodoMonthDay, 'linesAt'>) => (todo: DayTodo) =>
    cell.linesAt(todo.list.scale);

  /** The first timed to-do still open at the provider, including a reversible check-off. */
  const firstOpenTimed = (day: CalendarDay) =>
    day.todos.find(({ row }) => row.item.state === 'open' && row.item.due.kind === 'datetime');

  /**
   * A to-do's own sizes at its list's scale, as an event of its linked calendar writes them where
   * both are drawn (backlog item 680): its style's declarations, or `nothing` at 1, so a to-do of a
   * list at the card's size keeps its markup.
   */
  const scaledStyle = (properties: Readonly<Record<string, string>>) => {
    const text = Object.entries(properties)
      .map(([property, value]) => `${property}: ${value}`)
      .join('; ');
    return text === '' ? nothing : text;
  };

  /** An id a wide month day's to-do part carries, so its cell can own it. */
  const monthId = (day: CalendarDay, part: string | number) => `month-todo-${day.key}-${part}`;

  /**
   * A to-do's name on a dense line (spec §16): "To-do, Title, due, list", its state, and what its
   * check-off ended with where it ended unsaved or unconfirmed ({@link denseStatus}).
   *
   * @param timeLeads - Whether the line has the time before the title, which its name then follows
   */
  const denseName = (session: Session, todo: DayTodo, timeLeads = false) => {
    const s = session.strings();
    const { row } = todo;
    const clock = session.clock();
    const { due } = row.item;
    const passed = timePassedText(due, row.due, clock, s.timePassed);
    const time = !passed && due.kind === 'datetime' ? timeText(due.at, clock) : '';
    const state = row.done ? s.completed : row.due.overdue ? s.overdue : '';
    // Its people and priority, which its faces and marks show (backlog item 817).
    const people = dayPeople(session, todo, false)?.tokens ?? [];
    const who = whoWords(session, people, priorityShown(todo.list, row), todo.list);
    // Whose it is, then its list where that does not name it already (backlog item 783).
    const owners = ownerNames(session, todo.list, people);
    return session.inDirection(
      [
        s.todo,
        timeLeads ? time : '',
        `${row.item.summary}${who}`,
        timeLeads ? '' : time,
        ...owners,
        saysList(owners, todo.list) ? '' : todo.list.name,
        state,
        readOnly(row) ? s.readOnly : '',
        denseStatus(session, todo),
        passed,
      ]
        .filter(Boolean)
        .join(separator(session)),
    );
  };

  /**
   * What a dense line's, pill's or marker's check-off ended with, "Not saved: {reason}" or "Not
   * confirmed yet", which a row says under its title (spec §15.3) and these, with no line to spare,
   * say in their name and tooltip, their title in the error ink. Empty while there is nothing to say.
   */
  const denseStatus = (session: Session, todo: DayTodo) =>
    checkoffText(todo.row.intent, session.strings());

  /** Where a to-do stands on a line of text with others: in a wide month's day, or a Summary's. */
  interface Dense {
    readonly name: 'month-line' | 'summary-snippet';
    /** What its day's cell owns it by; a Summary's is a Tab stop of its own instead. */
    readonly id?: string;
    readonly style: string;
    readonly scaled: Readonly<Record<string, string>>;
    readonly showLabels: boolean;
  }

  /**
   * A to-do on one line of text: its ring, what leads it, its title and its time, which a Summary's
   * snippet puts before the title, as its events do.
   */
  const denseLine = (day: CalendarDay, todo: DayTodo, dense: Dense): TemplateResult => {
    const { session } = day;
    const { row, list } = todo;
    const overdue = row.due.overdue && !row.done;
    const due = row.item.due;
    const words = due.kind === 'datetime' ? timeText(due.at, session.clock()) : '';
    const status = denseStatus(session, todo);
    const scaled = Object.entries(dense.scaled)
      .map(([property, value]) => `; ${property}: ${value}`)
      .join('');
    const lead = leadOf(session, todo, dense.showLabels);
    const time = words
      ? html`<span class="month-line-time">${session.inDirection(laidOut(words))}</span>`
      : nothing;
    const timeLeads = dense.id === undefined && time !== nothing;
    return html`<div
      class=${`${dense.name} todo-line todo-cal todo-target${overdue ? ' todo-overdue' : ''}${row.done ? ' todo-completed' : ''}${ringChecks(row) ? ' todo-checkable' : ''}${status ? ' todo-unsaved' : ''}`}
      id=${dense.id ?? nothing}
      role="button"
      tabindex=${dense.id === undefined ? '0' : '-1'}
      style=${`${dense.style}--calendar-card-todo-ring: ${list.ring}${scaled}`}
      title=${status || nothing}
      aria-label=${denseName(session, todo, timeLeads)}
      data-todo-day=${day.key}
      data-key=${row.key}
      data-gives-way=${dense.id !== undefined && givesWay(session, todo, dense.showLabels) ? '' : nothing}
      @pointerdown=${ringDown}
      @pointermove=${ringHover}
      @pointerleave=${ringHover}
      @keydown=${activateOnKey}
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        if (ringClicked(ev)) checkRing(session, todo, ev.currentTarget as Element);
        else open(session, todo, ev.currentTarget as Element, false);
      }}
      .calendarCardDaySlot=${COVERED}
    >
      <span class=${`todo-line-ring${ringMarks(row)}`}></span>${
        timeLeads ? html`${lead}${time}` : lead
      }<span class="month-line-title" dir="auto">${row.item.summary}</span>${
        timeLeads ? nothing : time
      }
    </div>`;
  };

  /** A Summary day's snippets: its events' as the card draws them, its to-dos' among them. */
  const summaryLeaf = (todos: unknown, snippets: TodoSnippets): unknown => {
    const day = todos as CalendarDay;
    const events = snippets.events as readonly CalendarEventData[];
    return repeat(mergeDay(events, day.todos, day.key, day.latestFirst), keyOf(events), (item) =>
      item.kind === 'event'
        ? snippets.event(item.index)
        : denseLine(day, item.todo, {
            name: 'summary-snippet',
            style: '',
            scaled: item.todo.list.scale === 1 ? {} : snippets.scaled(item.todo.list.scale),
            showLabels: snippets.showLabels,
          }),
    );
  };

  /** Where a wide month day's to-dos go, and the order they go in. */
  const monthPlan = (
    day: CalendarDay,
    cell: Pick<TodoMonthDay, 'column' | 'capacity' | 'layout' | 'linesAt' | 'promotedTrack'>,
  ) => {
    const promoted = cell.promotedTrack === undefined ? undefined : firstOpenTimed(day);
    // The yielded track is the only free one. Keep skipped to-dos in the overflow count.
    const ordered = promoted
      ? [promoted, ...day.todos.filter((todo) => todo !== promoted)]
      : day.todos;
    const plan = planMonthDay(
      room(cell),
      ordered,
      day.overdue,
      day.sidebarOpen,
      day.entryPlace,
      linesOf(cell),
    );
    return { ordered, plan };
  };

  const monthLeaf = (todos: unknown, cell: TodoMonthDay): TodoMonthCell => {
    const day = todos as CalendarDay;
    const { session } = day;
    const language = session.host.language();
    const { ordered, plan } = monthPlan(day, cell);
    const column = String(cell.column + 1);
    const at = (track: number) => `grid-column: ${column}; grid-row: ${track + 2}`;
    const owns: string[] = [];
    // Keyed, so a line keeps its element while the day's others come and go.
    const parts: Array<readonly [string, TemplateResult]> = [];
    const add = (key: string, part: TemplateResult): void => void parts.push([key, part]);
    // A track kept for an entry gone with its last overdue to-do holds its height, unseen: an empty
    // track would close, and move the lines under it.
    if (plan.entryTrack !== undefined && day.overdue === 0) {
      add(
        'entry',
        html`<div
          class="month-line todo-line todo-entry-line todo-month-strut"
          aria-hidden="true"
          style=${at(plan.entryTrack)}
        >
          ${glyph()}<span class="month-line-title">${'\u00a0'}</span>
        </div>`,
      );
    } else if (plan.entryTrack !== undefined) {
      const id = monthId(day, 'entry');
      owns.push(id);
      add(
        'entry',
        html`<div
          class="month-line todo-line todo-entry-line todo-cal todo-target"
          id=${id}
          role="button"
          tabindex="-1"
          aria-haspopup="dialog"
          style=${at(plan.entryTrack)}
          aria-label=${session.inDirection(overdueWords(session, day.overdue))}
          data-todo-day=${day.key}
          @keydown=${activateOnKey}
          @click=${(ev: Event) => pressEntry(day, ev)}
          .calendarCardDaySlot=${COVERED}
        >
          ${glyph()}<span class="month-line-title"
            >${session.inDirection(overdueWords(session, day.overdue))}</span
          >
        </div>`,
      );
    }
    const drawLine = ({ todo, track, lines }: MonthPlan['lines'][number], put = add) => {
      const id = monthId(day, track);
      owns.push(id);
      const scaled = todo.list.scale === 1 ? {} : cell.scaled(todo.list.scale);
      put(
        todo.row.key,
        denseLine(day, todo, {
          name: 'month-line',
          id,
          // A line set larger takes its tracks from the top, at its own height, as an event's.
          style:
            lines > 1
              ? `grid-column: ${column}; grid-row: ${track + 2} / span ${lines}; align-self: start; `
              : `${at(track)}; `,
          scaled,
          showLabels: cell.showLabels,
        }),
      );
    };
    for (const line of plan.lines) drawLine(line);
    if (plan.moreTrack) {
      const { track } = plan.moreTrack;
      // A short grid's day ends in its next to-do and "+N", as its events do (`monthLastLines`).
      const next = cell.short ? ordered[plan.lines.length] : undefined;
      const last = next && linesOf(cell)(next) === 1 ? next : undefined;
      const unnamed = cell.unnamed ?? 0;
      const left = plan.moreTrack.count - (last ? 1 : 0);
      const count = left + unnamed;
      let line: TemplateResult | undefined;
      if (last) drawLine({ todo: last, track, lines: 1 }, (_key, part) => void (line = part));
      const text = moreText(session, count);
      const drawn = last ? `+${count}` : text;
      const button = () => {
        const id = monthId(day, 'more');
        owns.push(id);
        return html`<button
          class="month-more todo-cal todo-target"
          ?data-ends=${last !== undefined}
          type="button"
          id=${id}
          data-todo-day=${day.key}
          tabindex="-1"
          style=${last ? nothing : at(track)}
          aria-label=${`${text.includes(drawn) ? '' : `${drawn} `}${text}${moreParts(session, unnamed, left)}${separator(session)}${dayName(day.date, language)}`}
          @click=${(ev: MouseEvent) => {
            ev.stopPropagation();
            cell.more?.(cell.date, ev.currentTarget as HTMLElement);
          }}
          .calendarCardDaySlot=${COVERED}
        >
          ${last ? html`<bdi dir="ltr">${drawn}</bdi>` : text}
        </button>`;
      };
      add(
        'more',
        line
          ? count > 0
            ? html`<div class="month-last" style=${at(track)}>${line}${button()}</div>`
            : line
          : button(),
      );
    }
    // The date-row mark opposite the numeral: the overdue entry on today while it is not drawn in
    // the cell (spec §4.5). What the day does not draw is counted in a "+N more". In the week's
    // first cell it starts after the row's week number, whose text it holds, unseen, for its width,
    // and it ends before an unseen copy of the date's room: the month's name a 1st draws, and the
    // number's tile.
    if (plan.markOverdue) {
      const overdueId = monthId(day, 'mark');
      owns.push(overdueId);
      const overdueName = session.inDirection(overdueWords(session, day.overdue));
      const week = cell.column === 0 && cell.weekNumber !== null ? String(cell.weekNumber) : '';
      add(
        'mark',
        html`<div
          class="todo-month-mark todo-cal"
          style=${`grid-column: ${column}; grid-row: 1`}
          data-todo-day=${day.key}
          data-week=${week || nothing}
        >
          ${html`<span
            class="todo-mark-overdue todo-target"
            id=${overdueId}
            role="button"
            tabindex="-1"
            aria-haspopup="dialog"
            aria-label=${overdueName}
            @keydown=${activateOnKey}
            @click=${(ev: Event) => pressEntry(day, ev)}
            .calendarCardDaySlot=${COVERED}
            >${glyph()}<span class="todo-mark-overdue-n"
              >${session.inDirection(String(day.overdue))}</span
            ></span
          >`}<span class="todo-mark-room" aria-hidden="true"
            >${
              cell.monthText
                ? html`<span class="todo-mark-room-month">${cell.monthText}</span>`
                : nothing
            }<span class="todo-mark-room-day"></span
          ></span>
        </div>`,
      );
    }
    return {
      owns,
      name: cellName(session, day),
      onMore: plan.onMore,
      items: repeat(
        parts,
        ([key]) => key,
        ([, part]) => part,
      ),
    };
  };

  /** A month cell's name after its events: ", 3 to-dos, 2 overdue" (spec §4.5, §4.6). */
  const cellName = (session: Session, day: CalendarDay) => {
    const language = session.host.language();
    const s = session.strings();
    return [
      day.todos.length ? countText(s.todoCount, language, day.todos.length) : '',
      day.overdue ? countText(s.overdueCount, language, day.overdue) : '',
    ]
      .filter(Boolean)
      .map((part) => `${separator(session)}${part}`)
      .join('');
  };

  //---------------------------------------------------------------------------
  // THE LEAVES
  //---------------------------------------------------------------------------

  const grid = createGrid(kit, {
    open,
    checkRing,
    pressEntry,
    overdueIn,
    overdueWords,
    separator,
    moreText,
    moreParts,
    denseName,
    denseStatus,
    glyph,
    laneOf: (session, listId) => session.laneOf(listId),
  });

  const columnEntry = createColumnEntry();

  const leaves: TodoLeaves = {
    grid: grid.leaf,
    inLane: (todos, lane, lanes) => {
      return (laneSplit(todos as CalendarDay, lanes).get(lane)?.length ?? 0) > 0;
    },
    rows: rowsLeaf,
    rowAt: (todos, events, row) => {
      const day = todos as CalendarDay;
      const item = mergeDay(events, day.todos, day.key, day.latestFirst)[row];
      return item?.kind === 'todo' ? item.todo.row.key : item?.index;
    },
    scaleAt: (todos, { events, lane, lanes }, row) => {
      const day = todos as CalendarDay;
      const own = lanes && lane !== undefined ? laneSplit(day, lanes).get(lane) : day.todos;
      const item = mergeDay(events, own ?? [], day.key, day.latestFirst)[row];
      return item?.kind === 'todo' ? item.todo.list.scale : undefined;
    },
    summary: summaryLeaf,
    count: (todos, dated) => {
      const held = (todos as CalendarDay).todos;
      return dated ? held.filter(({ minute }) => minute === null).length : held.length;
    },
    more: (todos, events, hidden) => moreParts((todos as CalendarDay).session, events, hidden),
    month: monthLeaf,
    monthKeeps: (todos, cell) => {
      const day = todos as CalendarDay;
      return planMonthDay(
        room(cell),
        day.todos,
        day.overdue,
        day.sidebarOpen,
        day.entryPlace,
        linesOf(cell),
      ).keep;
    },
    monthHolds: (todos, cell) => {
      const { plan } = monthPlan(todos as CalendarDay, cell);
      const tracks = new Set<number>();
      if (plan.entryTrack !== undefined) tracks.add(plan.entryTrack);
      if (plan.moreTrack) tracks.add(plan.moreTrack.track);
      for (const { track, lines } of plan.lines) {
        for (let at = track; at < track + lines; at += 1) tracks.add(at);
      }
      return { tracks, more: plan.moreTrack !== undefined, mark: plan.markOverdue };
    },
    monthPromotes: (todos, cell, firstStart) => {
      const day = todos as CalendarDay;
      if (day.entryPlace && !day.sidebarOpen) return false;
      const first = firstOpenTimed(day);
      const due = first?.row.item.due;
      return (
        first !== undefined &&
        due?.kind === 'datetime' &&
        due.at < firstStart &&
        linesOf(cell)(first) === 1 &&
        freeTracks(room(cell)).length === 0
      );
    },
    narrow: (todos, events) => {
      const day = todos as CalendarDay;
      return {
        name: cellName(day.session, day),
        items: day.todos.map((todo) => {
          const people = dayPeople(day.session, todo, false)?.tokens ?? [];
          const owners = ownerNames(day.session, todo.list, people);
          return {
            owner: owners.join(separator(day.session)),
            source: saysList(owners, todo.list) ? '' : todo.list.name,
            title: todo.row.item.summary,
          };
        }),
        // Each to-do the Day List lists is a segment in its list's color, in the list's order.
        marks: mergeDay(events, day.todos, day.key, false).map((item): TodoNarrowMark =>
          item.kind === 'todo' ? { color: item.todo.list.color } : { event: item.index },
        ),
      };
    },
    dated: (todos) => {
      const day = todos as CalendarDay;
      return day.overdue > 0 ? datedEntry(day) : nothing;
    },
    beside: (todos) => {
      const day = todos as CalendarDay;
      const { session } = day;
      if (day.overdue > 0) {
        return html`<span class="todo-cal todo-dl-after" ${besideFit()}>${datedEntry(day)}</span>`;
      }
      if (day.todayOverdue <= 0) return nothing;
      // Another day selected, today in the month: today's entry stays one press away (R2-15).
      const today = { ...day, overdue: day.todayOverdue };
      return html`<span class="todo-cal todo-dl-after" ${besideFit()}
        ><span class="todo-dl-today"
          ><span class="todo-dl-today-word"
            >${session.inDirection(relativeDay(session.host.language(), 0))} ·</span
          >${datedEntry(today)}</span
        ></span
      >`;
    },
  };

  //---------------------------------------------------------------------------
  // FOCUS
  //---------------------------------------------------------------------------

  /** The element of the host's root that holds focus, through shadow roots. */
  const activeIn = (root: ShadowRoot | null): HTMLElement | null => {
    let active = root?.activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement as HTMLElement;
    }
    return active ?? null;
  };

  /**
   * The chain a focused calendar to-do control that left hands focus down (spec §13.3): the next
   * to-do control on its day, the previous one, the day's add button, the next day's first, the
   * previous day's first, the day itself, then the card's terminal target. Never a checkbox.
   */
  const chain = (session: Session, was: Focused) => {
    const all = targets(session.host.root());
    const same = all.filter((element) => dayOf(element) === was.day);
    // The days as drawn: `latest_first` draws the most recent first.
    const latestFirst = session.host.calendar().latestFirst;
    const after = (element: HTMLElement) =>
      latestFirst ? dayOf(element) < was.day : dayOf(element) > was.day;
    const before = all.filter((element) => dayOf(element) !== was.day && !after(element));
    const previousDay = before.length ? dayOf(before[before.length - 1]) : undefined;
    // What slid into its place is the next one; else the one before it.
    // A List day draws its date cell in its first row, so a day's add button and date cell are
    // drawn anew as that row changes: found again by the day's label, which they carry.
    const root = session.host.root();
    const label = root?.getElementById(`calendar-card-day-${was.day}`);
    const next =
      nearest(was, same) ??
      live(was.add) ??
      (was.add ? label?.closest<HTMLElement>(DAY_BUTTON) : undefined) ??
      root?.querySelector<HTMLElement>(
        `.day-add-button[aria-describedby="calendar-card-day-${was.day}"]`,
      ) ??
      all.find(after) ??
      before.find((element) => dayOf(element) === previousDay) ??
      focusable(live(was.itself) ?? label?.closest<HTMLElement>('.date-column') ?? undefined) ??
      session.focusTarget();
    // A List day's date, and its add button with it, is drawn in a copy of its first row while that
    // plays its way out, the date Lit draws hidden (`motion.ts` › `fitSpans`): its rows draw at
    // once then, so focus lands on what is drawn.
    if (next.closest('.date-column')) {
      const motion = dayMotions.get(session)?.motion;
      motion?.settle();
      motion?.skip();
    }
    next.focus({ preventScroll: true });
  };

  /** The Day Panel's chain (spec §13.3): the next row's details, the previous row's, its Close. */
  const panelChain = (was: Focused, root: ShadowRoot) => {
    const same = targets(root).filter((element) => dayOf(element) === was.day);
    const next = nearest(was, same) ?? root.querySelector<HTMLElement>('.day-panel-close');
    next?.focus({ preventScroll: true });
  };

  /**
   * The to-do control on its day nearest the one that left, among those drawn beside it then and
   * still drawn now: the first after it, else what is now drawn in its place, as a row from behind
   * "+N more" can be, else the last before it. Where none of them is, what holds its place now.
   */
  const nearest = (was: Focused, now: readonly HTMLElement[]) => {
    // Its own row's button where the row was only drawn anew, as one whose list turned read-only.
    const own = was.key && now.find((element) => keyOfRow(element) === was.key);
    if (own) return own;
    const kept = (element: HTMLElement | undefined) => !!element && now.includes(element);
    for (let at = was.index; at < was.neighbors.length; at += 1) {
      if (was.neighbors[at] !== was.element && kept(was.neighbors[at])) return was.neighbors[at];
    }
    for (let at = was.index - 1; at >= 0; at -= 1) {
      if (!kept(was.neighbors[at])) continue;
      const instead = now[now.indexOf(was.neighbors[at]) + 1];
      return instead && !was.neighbors.includes(instead) ? instead : was.neighbors[at];
    }
    if (was.neighbors.some((element) => element.isConnected)) return undefined;
    return now[Math.min(was.index, now.length - 1)];
  };

  /**
   * An element still drawn, else undefined. Never one in a copy playing its way out, which a day's
   * add button or date, read before a draw, may be while the day's first row plays out.
   */
  const live = (element: HTMLElement | null | undefined) =>
    element?.isConnected && !leaving(element) ? element : undefined;

  /** An element focus can be moved to, given `tabindex="-1"` where it takes none of its own. */
  const focusable = (element: HTMLElement | undefined) => {
    if (element && element.tabIndex < 0 && !element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }
    return element;
  };

  /**
   * The calendar to-do controls focus may move to: details buttons, entries, "+N more" and a wide
   * month's lines, never a checkbox.
   */
  const TARGETS =
    '[data-todo-day] .todo-body, [data-todo-focus], .todo-line[data-todo-day][role="button"], ' +
    '.month-more.todo-cal[data-todo-day], [data-todo-day] .todo-mark-overdue[role="button"]';

  /** The calendar to-do controls whose leaving moves focus: the targets and the checkboxes. */
  const TRACKED = `${TARGETS}, [data-todo-day] input.todo-ring`;

  const targets = (root: ParentNode | null): HTMLElement[] =>
    // Never a copy drawn to be measured, such as the Day List's (`renderListStaging`): it is inert.
    // Nor a Summary's snippet its lines have no room for, which is hidden.
    [...(root?.querySelectorAll<HTMLElement>(TARGETS) ?? [])].filter(
      (element) => !element.closest('[inert], [hidden]'),
    );

  /** The to-do a calendar to-do control's row is of. */
  const keyOfRow = (element: HTMLElement) =>
    element.closest<HTMLElement>('[data-key]')?.dataset.key;

  /** The day a calendar to-do control is on. */
  const dayOf = (element: HTMLElement) =>
    element.closest<HTMLElement>('[data-todo-day]')?.dataset.todoDay ?? '';

  /**
   * The calendar to-do control focus is on in a root, with what its chain needs: its place among
   * its day's controls (a checkbox's being its row's details button's), and the day's add button
   * and the day itself, read now since its day may hold nothing of the to-dos once it has left.
   */
  const focusIn = (root: ShadowRoot | null): Focused | undefined => {
    const active = activeIn(root);
    if (!root || !active?.matches(TRACKED)) return undefined;
    const day = dayOf(active);
    const at = active.matches('input.todo-ring')
      ? active.closest('.todo-cell, .todo-row')?.querySelector<HTMLElement>('.todo-body')
      : active;
    const same = targets(root).filter((element) => dayOf(element) === day);
    // A wide month's line belongs to the cell that owns it; anything else to its day's box.
    const owner = active.id
      ? root.querySelector<HTMLElement>(`.month-day[aria-owns~="${CSS.escape(active.id)}"]`)
      : null;
    const box =
      owner ??
      active.closest<HTMLElement>('.lane-day') ??
      active.closest<HTMLElement>('.day-table, .day-column, .month-day-list');
    const itself =
      owner ??
      (box?.matches('.month-day-list')
        ? root.querySelector<HTMLElement>('.month-day[aria-selected="true"]')
        : box?.querySelector<HTMLElement>('.column-day-header, .date-column'));
    return {
      day,
      index: Math.max(0, at ? same.indexOf(at) : 0),
      element: active,
      key: active.matches('input.todo-ring') ? keyOfRow(active) : undefined,
      neighbors: same,
      add: box?.querySelector<HTMLElement>(DAY_BUTTON) ?? undefined,
      itself: itself ?? undefined,
    };
  };

  /**
   * Notes the calendar to-do control focus is on, as the card draws its days and before they are
   * replaced, since focusing one draws nothing.
   */
  const remember = (session: Session) => {
    const was = focusIn(session.host.root());
    if (was) focused.set(session, was);
    else focused.delete(session);
  };

  /**
   * Notes the to-do control focus is on in the Day Panel as it draws its rows, and moves focus down
   * the panel's chain once they are drawn, should it have left with its row.
   */
  const rememberInPanel = () => {
    const active = deepActive();
    const root = active?.getRootNode();
    if (!(root instanceof ShadowRoot) || !root.querySelector('.day-panel')) return;
    const was = focusIn(root);
    if (!was) return;
    const panel = root.host as HTMLElement & { updateComplete?: Promise<unknown> };
    void Promise.resolve(panel.updateComplete).then(() => {
      const now = deepActive();
      const lost = !was.element.isConnected && (!now || now === panel || !root.contains(now));
      if (lost && panel.isConnected) panelChain(was, root);
    });
  };

  return {
    compose(days, host) {
      const session = sessionOf(host);
      if (!session) return days;
      remember(session);
      const calendar = host.calendar();
      // compact_events_to_show: 0 holds every row back until the card is unfolded, a to-do's too.
      if (calendar.compact?.events === 0) return days;
      const saved = project(session);
      const first = calendar.first;
      const last = Zone.at(
        Zone.year(first),
        Zone.month(first),
        Zone.date(first) + calendar.days - 1,
      );
      const attached = new Map<string, CalendarDay>();
      const drawn = drawnOn(session, calendar);
      const projection =
        calendar.view === 'grid'
          ? withPreview(
              session,
              saved,
              (key) =>
                key >= dayKey(first) &&
                key <= dayKey(last) &&
                (days.some((day) => dayKey(new Date(day.timestamp)) === key) ||
                  drawn(saved.days.get(key) ?? []).length > 0 ||
                  (key === saved.today && (saved.overdue > 0 || saved.entryPlace))),
            )
          : saved;
      for (const [key, all] of projection.days) {
        const todos = drawn(all);
        if (todos.length > 0) {
          attached.set(key, calendarDay(session, key, todos, projection, calendar));
        }
      }
      // Today carries its overdue entry; in Grid also while the entry keeps a place it has emptied
      // (`entryPlace`), as today leaving the days would take its band row and mark with it, moving
      // the plane within a window. Elsewhere an empty day attached would lose its "No events".
      const entryDay =
        projection.overdue > 0 || (calendar.view === 'grid' && projection.entryPlace);
      if (entryDay && !attached.has(projection.today)) {
        attached.set(
          projection.today,
          calendarDay(session, projection.today, [], projection, calendar),
        );
      }
      if (calendar.view === 'grid') {
        // Only the days Grid draws: a to-do leaving one it does not draw moves nothing it draws.
        const from = dayKey(first);
        const to = dayKey(last);
        grid.composed(
          session,
          [...attached.values()].filter((day) => day.key >= from && day.key <= to),
        );
      }
      // Unfolded, a day of to-dos alone is added anywhere on the page; folded, no farther than
      // the last day grouping drew, so a folded card never reaches past what its events did.
      const stamps = days.map((day) => day.timestamp);
      const midnight = (stamp: number) => {
        const date = new Date(stamp);
        return Zone.at(Zone.year(date), Zone.month(date), Zone.date(date));
      };
      const bounds = !calendar.collapsed
        ? { first, last }
        : stamps.length === 0
          ? null
          : calendar.latestFirst
            ? { first: midnight(Math.min(...stamps)), last }
            : { first, last: midnight(Math.max(...stamps)) };
      // List and Columns draw the overdue entry on the date, so a day gaining it alone keeps its
      // "No events"; elsewhere the entry is drawn in the day.
      const inDay = calendar.view !== 'list' && calendar.view !== 'column';
      const composed = composeDays(
        days,
        attached,
        bounds,
        calendar.latestFirst,
        (date) => host.emptyDay(date),
        (day) => inDay || day.todos.length > 0,
      );
      if (!calendar.compact || composed === days) return composed;
      return budgetDays(
        composed,
        calendar.compact,
        calendar.latestFirst,
        (day) => (day.todos as CalendarDay | undefined)?.todos ?? [],
        // A day of events alone stays one: only a day composing gave a CalendarDay has to-dos to
        // cut, and keeps it, its overdue entry with it, whatever the cut leaves of them.
        (day, events, todos) =>
          day.todos === undefined
            ? { ...day, events }
            : { ...day, events, todos: { ...(day.todos as CalendarDay), todos } },
      );
    },
    todosOn(start, count, host) {
      const session = sessionOf(host);
      if (!session) return [];
      remember(session);
      // The Day Panel asks for its day's to-dos each time it draws its rows.
      rememberInPanel();
      const calendar = host.calendar();
      const projection = project(session);
      const keys = Array.from({ length: count }, (_, at) =>
        dayKey(Zone.at(Zone.year(start), Zone.month(start), Zone.date(start) + at)),
      );
      // Where today is among these days and anything is overdue, every day carries today's
      // number, so a Day List of another day keeps today's entry one press away (R2-15).
      const todayOverdue =
        projection.overdue > 0 && keys.includes(projection.today) ? projection.overdue : 0;
      const drawn = drawnOn(session, calendar);
      return keys.map((key) => {
        const on = projection.days.get(key);
        const todos = on && drawn(on);
        if (!todos?.length && !todayOverdue) return undefined;
        return calendarDay(session, key, todos ?? [], projection, calendar, todayOverdue);
      });
    },
    projects(host) {
      const session = sessionOf(host);
      if (!session) return false;
      const projection = project(session);
      return projection.days.size > 0 || projection.overdue > 0;
    },
    leaves,
    gridMoved(host) {
      const session = sessionOf(host);
      return session ? grid.moved(session) : false;
    },
    updated(host) {
      const session = sessionOf(host);
      if (!session) return;
      grid.measure(session);
      columnEntry.measure(session);
      const was = focused.get(session);
      focused.delete(session);
      const active = activeIn(host.root());
      // A focused to-do left with its row: focus follows the chain, never to the page. Read before
      // the rows play, which puts back a copy of what left, the focused control in it.
      const lost = was && !was.element.isConnected && (!active || active === host.root()?.host);
      if (lost) chain(session, was);
      playDays(session);
    },
    previewed(host) {
      const session = sessionOf(host);
      if (session) grid.measure(session);
    },
    holds(host, row) {
      const session = sessionOf(host);
      const on = session && row.due.dayKey && project(session).days.get(row.due.dayKey);
      if (!on) return false;
      return drawnOn(session, host.calendar())(on).some((todo) => todo.row.key === row.key);
    },
    gridMove(host, press) {
      const session = sessionOf(host);
      return (
        session && grid.lift(session, press, () => sessionOf(host) ?? sessionOf(session.owner()))
      );
    },
    offersMove(host, key) {
      const session = sessionOf(host);
      const open = ({ rows }: { rows: readonly RowModel[] }) =>
        rows.some((row) => row.key === key && !row.done);
      const list = session?.filtered().lists.find(open);
      return !!list?.can.edit && session!.gate(list.id, 'allow_edit')() === null;
    },
    gridHolder(host, key) {
      const session = sessionOf(host);
      return session ? grid.holder(session, key) : null;
    },
    panelClosed(host, lost) {
      const session = sessionOf(host);
      if (!session) return;
      const closeDetails = panelDetails.get(session);
      panelDetails.delete(session);
      // Its anchor gone, focus goes to the day it opened for, else the card's terminal target
      // (spec §4.7), where closing has left it nowhere: once the details stacked above it have
      // played their way out too, since until then focus is theirs.
      const toDay = () => {
        const now = deepActive();
        const root = host.root();
        const left = now?.getRootNode();
        const nowhere =
          !now ||
          now === document.body ||
          now === root?.host ||
          inClosedDialog(now) ||
          (left instanceof ShadowRoot && !!left.querySelector('.day-panel'));
        if (!lost || !nowhere) return;
        const key = dayKey(lost);
        const label = root?.getElementById(`calendar-card-day-${key}`);
        const day =
          label?.closest<HTMLElement>('.month-day, .column-day-header, .date-column') ??
          root?.querySelector<HTMLElement>(
            `.day-add-button[aria-describedby="calendar-card-day-${key}"]`,
          ) ??
          undefined;
        (focusable(day) ?? session.focusTarget()).focus({ preventScroll: true });
      };
      if (closeDetails && lost) afterStacked.set(session, toDay);
      closeDetails?.();
      if (!closeDetails) toDay();
    },
  };
}

/** A key made safe for an id, re-exported for the tests of what calendar rows are named. */
export { encodeId };
