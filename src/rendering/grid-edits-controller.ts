/**
 * Changing events in Grid itself: a new event drawn by a press on an empty hour, and one lifted and
 * dragged to another time or day. The times are worked out in `interaction/grid-draft.ts` and
 * `interaction/grid-move.ts`, the writes made by `interaction/calendar-writes.ts`.
 */

import { render as litRender } from 'lit';

import * as Activation from './activation';
import { holdEdges } from './edge-fade';
import { EdgeScroll, SideStep, edgeSpeed, hoursSeen, sideOf } from './edge-scroll';
import * as GridRender from './grid';
import type { GridController } from './grid-controller';
import type { Box, Notice } from './notice';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as AddEvent from '../interaction/add-event';
import * as CalendarChanges from '../interaction/calendar-changes';
import * as Writes from '../interaction/calendar-writes';
import * as EventActions from '../interaction/event-actions';
import * as EventDetails from '../interaction/event-details';
import * as EventMoves from '../interaction/event-moves';
import * as Times from '../interaction/event-times';
import * as Feedback from '../interaction/feedback';
import * as GridDraft from '../interaction/grid-draft';
import * as GridMove from '../interaction/grid-move';
import type * as PopoverModel from '../interaction/popover-model';
import type { TodoGridMove, TodoHost, TodoRuntime } from '../todos/kit';
import * as Localize from '../translations/localize';
import { fitCarriedTodo } from '../utils/carried-time';
import { getCalendarDayDiff } from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as GridUtils from '../utils/grid';
import * as Lanes from '../utils/lanes';
import * as Logger from '../utils/logger';
import type { PageRange } from '../utils/paging';
import * as PrivateEvents from '../utils/private-events';
import * as Zone from '../utils/zone';

/** When what a press in Grid holds starts, as a CSS string on what it is drawn into. */
const CARRIED_TIME = '--calendar-card-grid-carried-time';

/** What a press holds in Grid, and where the pointer takes it (`heldMove`). */
interface HeldDrag {
  /** Its span: an event's, a to-do's due date and time, or a to-do's day where it has no time. */
  readonly times: Times.EventTimes;
  /** When it was pressed. */
  readonly began: number;
  /** Where the pointer grabbed it, or would have where the hours are now (`_keepTime`). */
  grab: GridMove.MovePoint;
  /** Whether the press has lifted it, so it follows the pointer. */
  started: boolean;
  /** Whether the pointer has had it anywhere but where it was. */
  left: boolean;
  /** Whether the event cannot fit on the day under the pointer. */
  blocked: boolean;
  /** The day element under the pointer, for the popover to open beside. */
  under: Element | null;
}

/** An event a press holds (`moveFrom`). */
interface EventDrag extends HeldDrag {
  /** The block pressed, and the event and color it carries. */
  readonly element: Element;
  /**
   * What a browser aims the click it derives from the press at: the event a touch was handed
   * to, where the press is read from under the finger (`_pressPath`), else the block.
   */
  readonly clickOwner: EventTarget;
  readonly target: Activation.EventTapTarget;
  /** The event as stored. */
  readonly entry: EventDetails.DetailEntry;
  readonly key: GridMove.MoveKey;
  readonly todo?: undefined;
}

/** A to-do a press holds (`moveTodoFrom`). */
interface TodoDrag extends HeldDrag {
  readonly todo: TodoGridMove;
  /** The contact pressing it, captured once it is lifted. */
  readonly contact: number;
  /**
   * Whether it has a time and was taken from the all-day band, where it stands for want of room among
   * the events: it keeps its time until the pointer is on the hours.
   */
  readonly fromBand: boolean;
}

type HeldMove = EventDrag | TodoDrag;

/** The new or moved event Grid shows as a block of its own (`newShown`). */
export interface NewShown {
  times: Times.EventTimes;
  /** The title typed so far; until there is one, the block says "New event". */
  title: string;
  /** The calendar it would be added to, whose options draw it as they draw its events. */
  calendarId?: string;
  /** The location and description typed so far, which an event's block may show. */
  location?: string;
  description?: string;
  /**
   * What the grid showed when it was first drawn (`draftContext`). A block on days the card
   * no longer shows, after a page turn, a view switch or anything else that redrew other days,
   * is taken away, and a press drawing it is thrown away rather than added on dates nobody can
   * see.
   */
  context: string;
  /**
   * Whether the block is off the grid for now: while the form it is added in shows its to-do half,
   * or while the press drawing it is off the calendar (`follow`).
   */
  aside?: boolean;
  /** Whether the add popover is open on it, which it outlives the press that drew it for. */
  inPopover: boolean;
  /** Whether the popover saved it, so it stays until the card's events bring the real one. */
  saved: boolean;
  /** Whether the refresh after its save has put the card's events on it (`newArrived`). */
  arrived: boolean;
  /** A complete response older than this write cannot replace the block. */
  writeGeneration?: number;
  /**
   * For an event a drag moves rather than a new one: which it is, and the event as Home
   * Assistant returned it, which the block is drawn from at its new times.
   */
  moving?: { key: GridMove.MoveKey; source: Types.SourceEvent };
  /** The to-do a drag moves, in place of an event (`moveTodoFrom`). */
  todo?: TodoGridMove;
  /**
   * The lane it belongs to where the grid draws lanes: the one the press drew it in, or the
   * lane of the event it moves. Its block is drawn in that lane's slice while the lane holds
   * its calendar (`LanesController.newLane`).
   */
  lane?: string;
}

/** The days a grid shows, and where they stand (`_groundNow`). */
interface GridGround {
  /** Each day, and the hours it draws. */
  readonly days: string;
  /** The card's left and top in the viewport. */
  readonly card: readonly [number, number];
  /** Each day's left and width, and its top and height, beside the card's own left and top. */
  readonly boxes: ReadonlyArray<readonly number[]>;
  /** What scrolls them. */
  readonly scrolls: ReadonlyMap<Element, GridScroll>;
}

/** How far an element has scrolled, how far it can, and how large it is drawn beside its own pixels. */
interface GridScroll {
  readonly left: number;
  readonly top: number;
  readonly most: { readonly left: number; readonly top: number };
  readonly scale: number;
}

/** Where a day's hours begin, and how high they are. */
interface HourBox {
  readonly top: number;
  readonly height: number;
}

/** Where the days' hours stand in the card, and the first day's on screen (`_hoursNow`). */
interface HoursAt {
  readonly days: ReadonlyArray<HourBox>;
  readonly onScreen: number;
}

/** How long after a banner came or went the browser's own scroll for it may arrive. */
const ANCHOR_WINDOW = 500;

/** Marks where what a press's own steps move on begins in `draftContext`. */
const PAGE_PART = '\u0001';

/** Where `_standsNow` has the top of the hours. */
const HOURS_TOP = 4;

/** Where a press's pointer was, and where the calendar stood under it (`_standsNow`). */
interface PressRead {
  readonly at: PointerEvent;
  readonly stands: ReadonlyArray<number>;
}

/** What the edits in Grid ask of the card. */
export interface GridEditsHost {
  activePointerId(): number | null;
  addEventHiddenIds(): ReadonlySet<string>;
  canAddEvents(): boolean;
  /** Has the card hear a contact to its end, wherever it goes, in place of what it went down on. */
  capturePointer(contact: number): void;
  config(): Types.Config;
  detailsParams(
    event: Types.CalendarEventData,
    color: string | undefined,
    origin?: Feedback.PressOrigin,
  ): Omit<PopoverModel.PopoverParams, 'language' | 'hour24' | 'dark'> | undefined;
  effectiveConfig(): Types.Config;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  /** The card itself. */
  element(): HTMLElement;
  /** Ends the press with none of what it would have run, its click included. */
  dropPress(): void;
  endGesture(): void;
  /** The card's events, as they are loaded or pushed. */
  events(): ReadonlyArray<Types.CalendarEventData>;
  eventPermissions(
    event: Types.CalendarEventData,
    entry: EventDetails.DetailEntry,
  ): { canEdit: boolean; canDelete: boolean };
  hass(): Types.Hass | undefined;
  holdIndicator(): HTMLElement | null;
  /** Whether an hour is set to take a new event, whichever calendars could take one now. */
  hoursAdd(): boolean;
  /** The days in view where more of them are drawn beside those, or null. */
  slidDays(): PageRange | null;
  /** Notes that a press scrolls the hours, so they stay where it leaves them. */
  hoursHandled(): void;
  /** Has the days that slide back where they rest, where a browser scrolled them of its own accord. */
  keepDays(): void;
  /** Hears that what the press draws or moves was drawn, which days on their way slide under. */
  heldDrawn(): void;
  /** Whether those days stand, so that the one a press begins on is where it stays. */
  daysStand(): boolean;
  /**
   * Moves those days on by one, as an event held at their side edge has them.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether they move
   */
  stepDays(direction: -1 | 1): boolean;
  /** Takes the finger on those days for the press, so that lifting it leaves them where they are. */
  holdDays(): void;
  cardRightToLeft(): boolean;
  isBeingEdited(): boolean;
  isExpanded(): boolean;
  laneCalendars(lane: string | undefined): ReadonlyArray<string>;
  newLane(shown: {
    readonly calendarId?: string;
    readonly lane?: string;
  }): { key: string; index: number; count: number } | undefined;
  notifyUser(notice: Notice): void;
  openEventPopover(
    params: Omit<PopoverModel.PopoverParams, 'language' | 'cardLanguage' | 'hour24' | 'dark'>,
  ): void;
  pageShown(): string | null;
  pointerDayHit(): Activation.DayHit | null;
  refreshAfterWrite(changed: CalendarChanges.ChangedCalendars, shown?: NewShown): undefined;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  /** Keeps the click a browser derives from a contact's press from the whole card. */
  refuseClickOf(contact: number): void;
  safeHass(): Types.Hass | null;
  setDerivedClick(value: { element: EventTarget | null; deadline: number } | null): void;
  setHoldIndicator(value: HTMLElement | null): void;
  setSwallowTouchEndUntil(value: number): void;
  lanesDrawn(): ReadonlyArray<Lanes.Lane>;
  /** Whether the card draws an event: neither the filter nor its conditions hide it. */
  showsEvent(event: Types.CalendarEventData): boolean;
  syncTitleScroll(): void;
  todoDays(): boolean;
  todoHost(): TodoHost;
  todos(): TodoRuntime | null | undefined;
  washDay(hit: Activation.DayHit | undefined): void;
  weatherForecasts(): Types.WeatherForecasts;
  writableCalendars(): string[];
}

/**
 * One card's draft and move. The card's pointer and key handlers start, follow and end them; what is
 * drawn meanwhile is drawn by Grid's own templates, into elements of its own.
 */
export class GridEditsController {
  constructor(
    private readonly _host: GridEditsHost,
    private readonly _grid: GridController,
  ) {}

  /**
   * Where a new event may be drawn from, for the active press: a grid's time area or all-day
   * band, while a tap on a day adds. Such a press has a hold of its own, which draws instead of
   * running `hold_action` (`startDraft`).
   */
  pointerDraftFrom: GridDraft.DraftAnchor | null = null;

  /** Where the grid's days stood as the active press began, if it may draw or move (`_groundNow`). */
  private _ground: GridGround | null = null;

  /**
   * Begins a press that may draw an event, or move one or a to-do.
   *
   * @param at - The pointer-down
   * @param draftFrom - Where it may draw a new one from
   * @param move - The event or to-do it may move
   */
  pressBegan(
    at: PointerEvent,
    draftFrom: GridDraft.DraftAnchor | undefined,
    move: HeldMove | undefined,
  ): void {
    this.pointerDraftFrom = draftFrom ?? null;
    this.heldMove = move ?? null;
    this._ground = this.pressHeld ? this._groundNow() : null;
    this._ownRoom = [];
    this._beforeRoom = this._mayAnchor = null;
    this._dragged = this.isOff = false;
    this._began = this._read = { at, stands: this._standsNow() };
  }

  /** Where the active press began, and where its pointer was, and the calendar with it, when last read. */
  private _began: PressRead | null = null;
  private _read: PressRead | null = null;

  /**
   * Whether the pointer itself has moved what the active press lifted or draws. Until it has, the
   * press is a hold, whatever scrolls by under it.
   */
  private _dragged = false;

  /** Whether the pointer is off the calendar, where letting go changes nothing (`_offNow`). */
  isOff = false;

  /**
   * How far the hours moved on screen, and grew, for the room the draft's own banner takes while it is
   * drawn, by day. A time is read against the hours without it, or the banner a draft turns into would
   * push its own end to another time under a pointer that rests.
   */
  private _ownRoom: ReadonlyArray<HourBox> = [];
  /** Where the hours were before the draft's block was last painted, until that has been drawn. */
  private _beforeRoom: HoursAt | null = null;
  /**
   * Where they were, and until when a scroll that puts them back there is the browser's: it keeps what
   * is on screen where it is as something above that grows or goes (scroll anchoring).
   */
  private _mayAnchor: {
    readonly before: HoursAt;
    /** The push there was before. */
    readonly had: number;
    readonly until: number;
  } | null = null;

  /** Where each day's hours begin in the card, how high they are, and where the first begins on screen. */
  private _hoursNow(): HoursAt {
    const card = this._host.element().getBoundingClientRect();
    const boxes = this._bodiesShown().map((body) => body.getBoundingClientRect());
    return {
      days: boxes.map(({ top, height }) => ({ top: top - card.top, height })),
      onScreen: boxes[0]?.top ?? 0,
    };
  }

  /** Paints what a press draws at new times, and takes note of the room that needs. */
  private _paintAnew(): void {
    this._beforeRoom ??= this._hoursNow();
    this.paintNew();
    // Else a render opens or closes the band first, and `syncNewShown` reads them.
    if (this._ground) this._readGround();
  }

  /** Reads where the days stand anew, once the draft's own block has moved them. */
  private _readGround(): void {
    this._ground = this._groundNow();
    const before = this._beforeRoom;
    if (!before) return;
    const had = this._ownRoom[0]?.top ?? 0;
    this._ownRoom = this._roomNow();
    this._beforeRoom = null;
    const pushed = this._hoursNow().days[0]?.top !== before.days[0]?.top;
    // WebKit has scrolled by now, where it does, and Chromium will before its next frame.
    if (pushed) this._mayAnchor = { before, had, until: Date.now() + ANCHOR_WINDOW };
    if (pushed && this._takeAnchored()) this._mayAnchor = null;
    this._standAsRead();
  }

  /** Takes where the calendar stands now as where it was read, since the drawing itself moved it. */
  private _standAsRead(): void {
    if (this._read) this._read = { at: this._read.at, stands: this._standsNow() };
  }

  /** The room the draft's banner takes now, one just painted and not drawn yet included. */
  private _roomNow(): ReadonlyArray<HourBox> {
    if (!this.bandOpenForNew) return [];
    const before = this._beforeRoom;
    if (!before) return this._ownRoom;
    return this._hoursNow().days.map(({ top, height }, day) => ({
      top: (this._ownRoom[day]?.top ?? 0) + top - (before.days[day]?.top ?? top),
      height: (this._ownRoom[day]?.height ?? 0) + height - (before.days[day]?.height ?? height),
    }));
  }

  /**
   * Takes back a banner's push where the browser has scrolled the hours to where they were on screen
   * before it.
   *
   * @returns Whether it has
   */
  private _takeAnchored(): boolean {
    const due = this._mayAnchor;
    if (!due || Date.now() > due.until) return false;
    const by = this._hoursNow().onScreen - due.before.onScreen;
    // The browser scrolls by whole pixels.
    if (Math.abs(by) > 1) return false;
    this._ownRoom = this._ownRoom.map(({ height }) => ({ top: due.had + by, height }));
    return true;
  }

  /** Whether a scroll was only that. */
  private _wasAnchored(): boolean {
    const wasIt = this._takeAnchored();
    this._mayAnchor = null;
    if (wasIt) this._standAsRead();
    return wasIt;
  }

  /** A day's hours as the press found them, wherever they have scrolled since (`_ownRoom`). */
  private _hoursOf(body: Element): HourBox {
    const { top, height } = body.getBoundingClientRect();
    const room = this._roomNow();
    // A day beside those in view has its hours level with theirs.
    const own = room[this._bodiesShown().indexOf(body)] ?? room[0];
    return { top: top - (own?.top ?? 0), height: height - (own?.height ?? 0) };
  }

  /** Where the card, its days, their hours and the sidebar stand in the window. */
  private _standsNow(): number[] {
    const root = this._host.renderRoot();
    const [body] = this._bodiesShown();
    const card = root.querySelector('ha-card')?.getBoundingClientRect();
    const sidebar = root.querySelector('.todo-dock > .todo-sidebar')?.getBoundingClientRect();
    return [
      card?.left ?? 0,
      card?.top ?? 0,
      card?.right ?? 0,
      body?.getBoundingClientRect().left ?? 0,
      body ? this._hoursOf(body).top : 0,
      sidebar?.left ?? 0,
      sidebar?.right ?? 0,
    ];
  }

  /** What the days scroll in, heard while a press draws or moves. */
  private _scrollers: ReadonlyArray<EventTarget> = [];

  /** Whether a press is on an hour or an event it may draw or move. */
  get pressHeld(): boolean {
    return Boolean(this.pointerDraftFrom || this.heldMove || this.heldDraft);
  }

  /**
   * The days in view, and where they and their hours stand. An all-day event is drawn by its day
   * alone, and a to-do without a time moved by it, so there the hours don't count.
   *
   * @returns The days, their boxes, and what scrolls them
   */
  private _groundNow(): GridGround {
    const bodies = this._bodiesShown();
    const scrolls = new Map<Element, GridScroll>();
    let at: Node | null = bodies[0] ?? null;
    while (at) {
      if (at instanceof Element) {
        const own = (at as HTMLElement).offsetWidth;
        const { width } = at.getBoundingClientRect();
        // `offsetWidth` is rounded, so within a pixel of it nothing is scaled.
        const scale = own && Math.abs(width - own) >= 1 ? width / own : 1;
        const most = {
          left: at.scrollWidth - at.clientWidth,
          top: at.scrollHeight - at.clientHeight,
        };
        scrolls.set(at, { left: at.scrollLeft, top: at.scrollTop, most, scale });
      }
      at = (at as Element).assignedSlot ?? at.parentNode ?? (at as ShadowRoot).host ?? null;
    }
    const hours = !(this.pointerDraftFrom?.allDay || this.heldMove?.times.allDay);
    const days = bodies.map((body) => {
      const slot = Activation.daySlotOn(body);
      if (slot?.kind !== 'time') return '';
      const day = GridDraft.dayOf(slot.timestamp);
      return hours ? `${day} ${slot.startMin}-${slot.endMin}` : day;
    });
    const card = (this._host.renderRoot() as ShadowRoot).host.getBoundingClientRect();
    const boxes = bodies.map((body) => {
      const { left, width, top, height } = body.getBoundingClientRect();
      const across = [left - card.left, width];
      return hours ? [...across, top - card.top, height] : across;
    });
    return { days: days.join(), card: [card.left, card.top], boxes, scrolls };
  }

  /** The days the grid shows, in its order: of those that slide, not the ones beside them. */
  private _daysShown(): Array<number | string> {
    return this._bodiesInView().map((body) => {
      const slot = Activation.daySlotOn(body);
      return slot?.kind === 'time' ? GridDraft.dayOf(slot.timestamp) : '';
    });
  }

  private _bodiesInView(): Element[] {
    const inView = this._host.slidDays();
    const bodies = [...this._host.renderRoot().querySelectorAll('.grid-day-body')];
    if (!inView) return bodies;
    return bodies.filter((body) => {
      const slot = Activation.daySlotOn(body);
      if (slot?.kind !== 'time') return true;
      const at = getCalendarDayDiff(inView.start, new Date(slot.timestamp));
      return at >= 0 && at < inView.days;
    });
  }

  /**
   * What a press tells where the days stand by: the days in view, or all there are while none of those
   * is drawn. Any draw may add days beside them or take some away, a finger on the days alone asks for
   * more, and that moves nothing under it.
   */
  private _bodiesShown(): Element[] {
    const inView = this._bodiesInView();
    return inView.length > 0
      ? inView
      : [...this._host.renderRoot().querySelectorAll('.grid-day-body')];
  }

  /**
   * Whether the grid's days, or their hours, are not where the active press found them. A press tells
   * the day and the hour by where they lie, so all-day events that push the hours down under it, or
   * midnight, would have it write a time nobody chose. A scroll is no such move, but one the browser
   * cuts short, as in a card that grows, is nobody's.
   *
   * Two questions, asked apart, so that neither move can hide in the other: whether the hours moved
   * inside the card, where they go exactly as far as the events area scrolled, and whether the card
   * moved in the window, no further than the page scrolled, as a pinned card stays.
   */
  private get _groundMoved(): boolean {
    const was = this._ground;
    if (!was) return false;
    const now = this._groundNow();
    if (now.days !== was.days || now.boxes.length !== was.boxes.length) return true;
    return (
      this._strays(was, now, 'left') || (now.boxes[0]?.length > 2 && this._strays(was, now, 'top'))
    );
  }

  /**
   * Whether the days moved one way since a press found them, beyond what scrolled them (`_groundMoved`).
   *
   * @param was - Where they stood
   * @param now - Where they stand
   * @param axis - Which way
   * @param sameDays - Whether each day is the one the press found at its place; where not, as after a
   *   step at the side edge (`_rebaseOnStep`), every day is held to the first it found, which all share
   *   their top and height
   * @returns True where they moved
   */
  private _strays(
    was: GridGround,
    now: GridGround,
    axis: 'left' | 'top',
    sameDays = true,
  ): boolean {
    const side = axis === 'left' ? 0 : 1;
    const [within, around] = [
      { by: 0, near: 0.1 },
      { by: 0, near: 0.1 },
    ];
    for (const [element, before] of was.scrolls) {
      const after = now.scrolls.get(element) ?? before;
      const by = (before[axis] - after[axis]) * before.scale;
      if (by === 0) continue;
      const most = after.most[axis];
      if (most < before.most[axis] && Math.abs(after[axis]) >= most - 1) return true;
      const part = this._host.renderRoot().contains(element) ? within : around;
      part.by += by;
      // The scale is read off a rounded size, and WebKit rounds how far a zoomed page scrolled.
      if (before.scale !== 1) part.near += 1 + Math.abs(by) / 500;
    }
    const card = now.card[side] - was.card[side];
    return (
      card < Math.min(0, around.by) - around.near ||
      card > Math.max(0, around.by) + around.near ||
      now.boxes.some((box, day) => {
        const found = was.boxes[sameDays ? day : 0];
        if (!found) return true;
        const [start, size] = [2 * side, 2 * side + 1].map((edge) => box[edge] - found[edge]);
        return Math.abs(start - within.by) > within.near || Math.abs(size) > 0.1;
      })
    );
  }

  /** The new event the active press is drawing, if any; see `startDraft`. */
  heldDraft: {
    readonly anchor: GridDraft.DraftAnchor;
    /** Whether the pointer has left the slot the draft began in. */
    moved: boolean;
    /** The day element under the pointer, for the popover to open beside. */
    under: Element | null;
  } | null = null;

  /**
   * The event or to-do the active press may move, from pointer-down on a block a drag moves
   * (`moveFrom`, `moveTodoFrom`), and once the press lifts it (`startMove`), where the pointer is
   * taking it.
   */
  heldMove: HeldMove | null = null;

  /**
   * The new event a grid shows as a block of its own: while a press draws it, and then while
   * the popover adds it, following what is typed and chosen there, as Calendar on macOS shows
   * a "New Event" until it is saved or thrown away (`paintNew`).
   */
  newShown: NewShown | null = null;

  /**
   * What the new event is drawn into, by the element holding each: a day's plane for a timed
   * one, the all-day band for an all-day one (`paintNew`).
   */
  private _newHosts = new Map<Element, HTMLElement>();

  /**
   * What is lifting, while its pointer-up runs what the press does: `touch`, `pen` or `mouse`;
   * null otherwise.
   */
  lifting: string | null = null;

  /**
   * Whether the grid draws the new event as a banner (`paintNew`), which opens its all-day
   * band, one row, on days that hold no all-day event of their own (`_openBandForNew`).
   */
  bandOpenForNew = false;

  /**
   * Keeps the new event's block in step with a render: painted again, so its label follows the
   * language and the time format, and taken away once the grid shows other days (and a press
   * drawing it thrown away).
   */
  syncNewShown(): void {
    EventMoves.noteShown(this._host.events());
    this._yieldToMoved();
    this._paintShown();
    if (this.pressHeld && !this._ground) this._readGround();
  }

  /**
   * Takes a dropped event's block away once the card's events no longer hold it where it was: they
   * have it from its calendar since, in the place it has there, or it is gone.
   */
  private _yieldToMoved(): void {
    const shown = this.newShown;
    const key = shown?.moving?.key;
    if (!key || !shown.saved || shown.inPopover) return;
    const there = this._host.events().some((event) => this._isOrigin(shown, key, event));
    if (!there) this.dropNew();
  }

  /**
   * Whether an event the card has is the one a block moves, where it was: at its old times, or, until
   * the move is written, at those an older move of it wrote meanwhile (`EventMoves.onItsWay`).
   */
  private _isOrigin(
    shown: NewShown,
    key: GridMove.MoveKey,
    event: Types.CalendarEventData,
  ): boolean {
    const entry = EventDetails.buildDetailEntry(event);
    if (GridMove.isMoveOrigin(key, event._entityId, entry)) return true;
    if (!entry || shown.writeGeneration !== undefined) return false;
    const times = Times.timesFromEntry(entry.dtstart, entry.dtend);
    return (
      times !== undefined &&
      EventMoves.onItsWay(key.entityId, key.uid, times) &&
      GridMove.isMoveOrigin({ ...key, times }, event._entityId, entry)
    );
  }

  /** The new event's block as `syncNewShown` keeps it. */
  private _paintShown(): void {
    const shown = this.newShown;
    // Off the grid while the form shows its to-do half, whose to-do may open a lane meanwhile: it
    // is held to the days and lanes shown again once it is back.
    if (!shown || shown.aside) return;
    if (
      (this.heldDraft && !this.drawsNewEvents) ||
      (this.draftContext() !== shown.context && !(this.drawingPress && this._rebaseOnStep()))
    ) {
      if (this.drawingPress) this.draftStillShown();
      else this.dropNew();
      return;
    }
    this.paintNew();
  }

  /**
   * Whether the active press is drawing on the grid: a new event (`heldDraft`), or an event it
   * moves, once lifted (`heldMove`). Escape, a second contact, and the days giving way to others
   * end either, and a finger's scroll is refused while either is under way.
   */
  get drawingPress(): boolean {
    return Boolean(this.heldDraft || this.heldMove?.started);
  }

  /**
   * Where a press may draw a new event from: a grid's time area or its all-day band, while a
   * tap on a day adds an event there (`drawsNewEvents`), so the same switch turns both on. A day
   * tap that runs another action draws nothing, and a hold there is the card's.
   *
   * @param hit - The day the press landed on, if any
   * @returns The draft's anchor, or undefined where nothing may be drawn, as while the days still move
   */
  draftAnchorFor(hit: Activation.DayHit | undefined): GridDraft.DraftAnchor | undefined {
    if (!hit || !this.drawsNewEvents || !this._host.daysStand()) return undefined;
    if (hit.allDay) return { allDay: true, timestamp: hit.timestamp };
    if (hit.minute === undefined) return undefined;
    return { allDay: false, point: { timestamp: hit.timestamp, minute: hit.minute } };
  }

  /**
   * Begins drawing a new event, from the slot or day the press is on: what a tap there would
   * add, until the pointer moves (`follow`). Escape throws it away.
   */
  startDraft(): void {
    const anchor = this.pointerDraftFrom;
    if (!anchor || this.heldDraft) return;
    if (this._groundMoved) {
      this._host.dropPress();
      return;
    }
    this.dropNew();
    this.heldDraft = { anchor, moved: false, under: this._host.pointerDayHit()?.element ?? null };
    this.newShown = {
      times: anchor.allDay
        ? GridDraft.allDayDraft(anchor.timestamp, anchor.timestamp)
        : GridDraft.timedDraft(anchor.point, anchor.point, false),
      title: '',
      calendarId: this._draftCalendarId(this._host.pointerDayHit()?.lane),
      lane: this._host.pointerDayHit()?.lane,
      context: this.draftContext(),
      inPopover: false,
      saved: false,
      arrived: false,
    };
    this._hearWhileDrawing();
    this.paintNew();
  }

  /**
   * What the grid shows now, as far as a draft depends on it: the view, page, edit mode,
   * day action and slots. A load failure may disable new Adds but does not displace a saved
   * block on the same slots.
   *
   * @returns A string that changes whenever any of them does
   */
  draftContext(): string {
    // The lanes too, so hiding or regrouping one ends a press drawing or moving in it.
    const lanes = this._host
      .lanesDrawn()
      .map((lane) => lane.key)
      .join('\u0000');
    const kept = [
      this._host.effectiveView(),
      this._host.isBeingEdited(),
      this._host.hoursAdd(),
      lanes,
    ];
    // Apart from what the press's own steps at the side edge move on (`_rebaseOnStep`).
    return [...kept, PAGE_PART, this._host.pageShown(), ...this._daysShown()].join('|');
  }

  /**
   * Takes the days a press's own steps at their side edge moved on to (`SideStep`) as where it stands:
   * a draft or a move goes on over them, to the day the pointer is over there. Anything else that
   * changed throws it away, as before.
   *
   * @returns Whether it did, where the press has stepped and nothing else changed
   */
  private _rebaseOnStep(): boolean {
    const shown = this.newShown;
    if (!this._hasStepped || !shown) return false;
    const now = this.draftContext();
    const kept = (context: string) => context.slice(0, context.indexOf(`|${PAGE_PART}|`));
    if (kept(now) !== kept(shown.context)) return false;
    // A step moves the days across. The card stands where it did, and so do the hours, unless the days
    // it came to need another number of rows above them: then what a press moves keeps its time.
    const was = this._ground;
    const ground = this._groundNow();
    if (was) {
      if (Math.abs(ground.card[0] - was.card[0]) > 0.1) return false;
      if (ground.boxes.length === 0 || was.boxes.length === 0) return false;
      const hours = ground.boxes[0].length > 2;
      if (hours && this._strays(was, ground, 'top', false) && !this._keepTime(was, ground)) {
        return false;
      }
      if (ground.boxes.some((box) => Math.abs(box[1] - was.boxes[0][1]) > 0.1)) return false;
    }
    shown.context = now;
    if (was) this._ground = ground;
    if (this._read) this._read = { at: this._read.at, stands: this._standsNow() };
    return true;
  }

  /**
   * Has the event or to-do a press moves keep its time where the hours moved up or down, or grew,
   * under a pointer that rests: it was grabbed at the minute that is as far from the pointer now.
   *
   * @param was - Where the days stood
   * @param now - Where they stand
   * @returns Whether it does: not where the card moved too, nor for a new event, whose end is the
   *   pointer's own minute
   */
  private _keepTime(was: GridGround, now: GridGround): boolean {
    const move = this.heldMove;
    const read = this._read;
    const body = this._host.renderRoot().querySelector('.grid-day-body');
    const slot = Activation.daySlotOn(body ?? undefined);
    if (!move?.started || !read || !body || slot?.kind !== 'time') return false;
    const [, , top, height] = now.boxes[0];
    const isLevel = now.boxes.every(
      (box) => Math.abs(box[2] - top) <= 0.1 && Math.abs(box[3] - height) <= 0.1,
    );
    if (!isLevel || Math.abs(now.card[1] - was.card[1]) > 0.1) return false;
    const y = this._onHours(read.at.clientY);
    const minuteOn = (hours: HourBox) =>
      GridMove.preciseMinuteAt(hours, y, slot.startMin, slot.endMin);
    const minute = minuteOn(this._hoursOf(body));
    const before = { top: read.stands[HOURS_TOP], height: was.boxes[0][3] };
    if (!move.todo || !move.fromBand || !this._isOverHours(read.at.clientY, before)) {
      move.grab = { ...move.grab, minute: move.grab.minute + minute - minuteOn(before) };
    } else if (!this._isOverHours(read.at.clientY)) {
      // The hours came up under it.
      move.grab = { ...move.grab, minute };
    }
    return true;
  }

  /** Whether the press has moved the days on at their side edge (`_side`), since it began. */
  private _hasStepped = false;

  /** Moves the days on while a drag is held at their side edge. */
  private readonly _side = new SideStep(
    () => {
      const area = this.daysArea();
      const at = this._read?.at;
      if (!area || !at || !this.drawingPress || !this._dragged) return 0;
      if (this._host.slidDays() === null) return 0;
      // Off the card beside the days still moves them on, though letting go there changes nothing.
      if (this.isOff) {
        const box = area.getBoundingClientRect();
        const beside = at.clientX < box.left || at.clientX > box.right;
        if (!beside || at.clientY < box.top || at.clientY > box.bottom) return 0;
      }
      return sideOf(at.clientX, area, this._host.cardRightToLeft());
    },
    (way) => {
      if (!this._host.stepDays(way)) return false;
      this._hasStepped = true;
      return true;
    },
  );

  /**
   * Whether the draft, or the event a press moves, still stands on the days the grid shows, where
   * the press found them; throws it away, and the press with it, where it does not.
   *
   * @returns True while the draft may go on
   */
  draftStillShown(): boolean {
    if (!this.drawingPress || !this.newShown) return false;
    if (
      (!this.heldDraft || this.drawsNewEvents) &&
      ((this.draftContext() === this.newShown.context && !this._groundMoved) ||
        this._rebaseOnStep())
    )
      return true;
    Logger.debug('The days an event was drawn on are gone or moved; throwing the press away');
    this._host.dropPress();
    return false;
  }

  /**
   * A second contact anywhere while a new event is drawn, or an event moved, throws it away.
   * Heard on the window in the capture phase, because the toolbar's controls keep their presses
   * from the card (`stopCardGesture`) and a second finger on one would otherwise never be heard.
   */
  private readonly _draftSecondContact = (ev: PointerEvent): void => {
    if (this.drawingPress && ev.pointerId !== this._host.activePointerId()) this._host.endGesture();
  };

  /** Hears what may end the drawing press, and what scrolls the days under a pointer that rests. */
  private _hearWhileDrawing(): void {
    this._host.holdDays();
    window.addEventListener('keydown', this._draftKeyDown, true);
    window.addEventListener('pointerdown', this._draftSecondContact, true);
    // Each by itself: a scroll inside a shadow root is heard nowhere above it.
    this._scrollers = [document, ...(this._ground?.scrolls.keys() ?? [])];
    for (const each of this._scrollers) each.addEventListener('scroll', this._scrolled);
  }

  private _stopHearing(): void {
    window.removeEventListener('keydown', this._draftKeyDown, true);
    window.removeEventListener('pointerdown', this._draftSecondContact, true);
    for (const each of this._scrollers) each.removeEventListener('scroll', this._scrolled);
    this._scrollers = [];
    this._edge.stop();
    this._side.stop();
    this._hasStepped = false;
  }

  /** Moves the hours on while a drag is held at their edge. */
  private readonly _edge = new EdgeScroll(
    () => {
      const area = this.daysArea();
      const at = this._read?.at;
      const move = this.heldMove;
      const isTimed = this.heldDraft
        ? !this.heldDraft.anchor.allDay
        : move?.started && !move.times.allDay;
      if (!area || !at || !isTimed || !this._dragged || this.isOff) return 0;
      if (move?.todo && move.fromBand && this._isOverHours(at.clientY)) return 0;
      return edgeSpeed(at.clientY, hoursSeen(area));
    },
    () => this._host.hoursHandled(),
    () => this._scrolled(),
  );

  /** Where the pointer is on the hours in view, which an hour under the dates or past the end isn't. */
  private _onHours(y: number): number {
    const area = this.daysArea();
    if (!area) return y;
    const { top, bottom } = hoursSeen(area);
    return bottom > top ? Math.min(bottom, Math.max(top, y)) : y;
  }

  /** Whether the pointer is over the hours in view, as on the all-day band or the dates. */
  private _isOverHours(y: number, hours?: HourBox): boolean {
    const area = this.daysArea();
    const body = this._host.renderRoot().querySelector('.grid-day-body');
    if (!area || !body) return false;
    return y < Math.max(hoursSeen(area).top, (hours ?? this._hoursOf(body)).top);
  }

  /** The days came to stand elsewhere under the press: what it holds is read anew where it is over them. */
  daysMoved(): void {
    if (this.drawingPress && this._read) this.follow(this._read.at, true);
  }

  private readonly _scrolled = (): void => {
    if (this._wasAnchored()) return;
    if (this._read) this.follow(this._read.at);
  };

  /**
   * Follows the pointer with what the active press draws or moves, as it moves, is let go, or the
   * days scroll under it.
   *
   * What is written is what was shown: a pointer where it was last read, over a calendar that stands
   * where it stood, changes nothing. And only the pointer's own movement makes a drag. A hold that
   * stays put stays the hold it was, whatever scrolls by; carried off the calendar, it ends in nothing
   * unless it is brought back.
   *
   * @param at - The pointer
   * @param isMoved - Whether the days are known to stand elsewhere than where it was last read
   */
  follow(at: PointerEvent, isMoved = false): void {
    this._host.keepDays();
    if (!this.draftStillShown()) return;
    const began = this._began;
    const last = this._read;
    if (!began || !last) return;
    const stands = this._standsNow();
    const isStanding = (where: ReadonlyArray<number>) =>
      stands.every((edge, index) => Math.abs(edge - where[index]) < 0.5);
    const { clientX: x, clientY: y } = at;
    const isSame = x === last.at.clientX && y === last.at.clientY;
    if (!isMoved && isSame && isStanding(last.stands)) return;
    this._read = { at, stands };
    this._dragged ||=
      Math.hypot(x - began.at.clientX, y - began.at.clientY) > Constants.UI.POINTER_MOVE_TOLERANCE;
    const wasOff = this.isOff;
    this.isOff = this._offNow(at);
    // A finger that trembles within the tolerance draws by it, but not by what scrolled meanwhile.
    const mayDrag = this._dragged || isStanding(began.stands);
    if (this.heldDraft) this._followDraft(at, wasOff, mayDrag);
    else this._followMove(at, mayDrag);
    this._dragged ||= Boolean(this.heldDraft ? this.heldDraft.moved : this.heldMove?.left);
    this._edge.follow(this.daysArea());
    this._side.follow();
  }

  /**
   * Follows the pointer while a new event is drawn: the slot under it in the time area of the
   * day whose column is nearest, or that day in the all-day band, which may be another day
   * than the one the press began on. Off the calendar there is no new event: its block goes, and
   * comes back with the pointer.
   *
   * @param at - The pointer
   * @param wasOff - Whether it was off the calendar before
   * @param mayDrag - Whether it may change what is drawn, rather than only leave it
   */
  private _followDraft(at: PointerEvent, wasOff: boolean, mayDrag: boolean): void {
    const draft = this.heldDraft;
    const shown = this.newShown;
    if (!draft || !shown) return;
    shown.aside = this.isOff;
    if (this.isOff || !mayDrag) {
      if (this.isOff && this._dragged) draft.moved = true;
      if (this.isOff !== wasOff) this._paintAnew();
      return;
    }
    const { clientX: x, clientY: y } = at;
    const anchor = draft.anchor;
    const before = shown.times;
    if (anchor.allDay) {
      const day = Activation.nearestDayAt(
        this._host.renderRoot().querySelectorAll('.grid-day-header'),
        x,
        this._gridDaysInView(),
      );
      if (!day) return;
      if (day.timestamp !== anchor.timestamp) draft.moved = true;
      shown.times = GridDraft.allDayDraft(anchor.timestamp, day.timestamp);
      draft.under = day.element;
    } else {
      const day = Activation.nearestDayAt(
        this._host.renderRoot().querySelectorAll('.grid-day-body'),
        x,
        this._gridDaysInView(),
      );
      if (!day?.band) return;
      const { startMin, endMin } = day.band;
      const point = {
        timestamp: day.timestamp,
        minute: Activation.minuteAt(this._hoursOf(day.element), this._onHours(y), startMin, endMin),
      };
      if (!GridDraft.sameSlot(point, anchor.point)) draft.moved = true;
      shown.times = GridDraft.timedDraft(anchor.point, point, draft.moved);
      draft.under = day.element;
    }
    // A pointer moves many times within one quarter hour; only a new span is drawn again.
    if (wasOff || !GridDraft.sameSpan(before, shown.times)) this._paintAnew();
  }

  /**
   * Draws the new event as the grid draws its events: on each day it covers, the timed block it
   * will be once saved, or for an all-day one the banner, through the grid's own templates, so
   * every option that styles an event styles it. Each is rendered into an element of its own,
   * `NEW_EVENT_HOST_CLASS`, put into the day's plane or the all-day band, which the grid's
   * structure observer leaves alone: that it comes and goes changes nothing else the grid
   * draws, and its block is fitted on its own (`_fitNewBlocks`). Every render paints it again.
   * A banner on days with no all-day event of their own opens the band it is drawn into
   * (`_openBandForNew`).
   */
  paintNew(): void {
    this._paintNewBlocks();
    this._holdFades();
  }

  /** Keeps the events area's fades off what a press draws or moves, until the press ends. */
  private _holdFades(): void {
    holdEdges(this.daysArea(), !!this.heldDraft || !!this.heldMove?.started);
  }

  /** The new event's blocks as `paintNew` paints them. */
  private _paintNewBlocks(): void {
    const shown = this.newShown;
    if (!shown || shown.aside) {
      this._clearNewDrawing();
      this._openBandForNew(false);
      this._markMoveOrigin();
      return;
    }
    const config = this._host.effectiveConfig();
    const language = this._host.effectiveLanguage();
    const hass = this._host.safeHass();
    const daysOn = (selector: string, kind: 'day' | 'time') =>
      [...this._host.renderRoot().querySelectorAll(selector)].flatMap((element) => {
        const slot = Activation.daySlotOn(element);
        return slot?.kind === kind ? [{ element, slot, day: GridDraft.dayOf(slot.timestamp) }] : [];
      });
    const wanted = new Map<Element, unknown>();
    // One day's band is divided among its lanes, once it is open; that of the day in view.
    const root = this._host.renderRoot();
    const laneBands = [...root.querySelectorAll('.grid-band-lanes')];
    const drawnDays = daysOn('.grid-day-header', 'day');
    if (shown.todo) {
      this._wantTodo(shown.todo, shown.times, drawnDays, laneBands, wanted);
      this._paintWanted(shown, wanted);
      return;
    }
    const inView = new Set(laneBands.length > 1 ? this._daysShown() : []);
    const headers = drawnDays.filter(({ day }) => laneBands.length < 2 || inView.has(day));
    const shownAt = GridRender.columnOf(headers[0]?.element);
    const laneBand =
      laneBands.find((each) => GridRender.columnOf(each) === shownAt) ?? laneBands[0] ?? null;
    const dayStarts = headers.map(({ day }) => day);
    // Days that slide have columns of the grid before them.
    const before = shownAt;
    const byHeaderDay = this._newEventByDay(shown, dayStarts);
    // A timed event a full day or longer is drawn as the banner it will be once saved
    // (`multiday_banners`), so drawing or editing it across that length moves it to the band.
    if (shown.times.allDay || [...byHeaderDay.values()].some((event) => event._gridBanner)) {
      const byDay = byHeaderDay;
      const columns = dayStarts.flatMap((day, column) => (byDay.has(day) ? [column] : []));
      const shownAs = byDay.values().next().value;
      const banners: unknown[] = [];
      const lanes = laneBand
        ? {
            count: this._host.lanesDrawn().length,
            index: this._host.newLane(shown)?.index,
          }
        : undefined;
      if (shownAs && columns.length) {
        // As the grid lays out a banner: the event's whole span, over each run of its days.
        const event = { ...shownAs, ...(shownAs._gridSource ?? {}) };
        let runStart = 0;
        for (let index = 1; index <= columns.length; index++) {
          if (index < columns.length && columns[index] === columns[index - 1] + 1) continue;
          const first = columns[runStart];
          const run = dayStarts.slice(first, columns[index - 1] + 1).map((day) => new Date(day));
          const placement = GridUtils.computeBannerPlacement(event, run);
          if (placement) {
            banners.push(
              GridRender.renderNewBanner(
                event,
                { ...placement, columnIndex: placement.columnIndex + first + before },
                config,
                language,
                hass,
                lanes,
              ),
            );
          }
          runStart = index;
        }
      }
      // Where the days shown hold no all-day event there is no band yet: the render this asks
      // for opens one, and paints the banner into it.
      this._openBandForNew(banners.length > 0);
      const band = laneBand ?? root.querySelector('.grid-allday-band');
      if (band && banners.length) wanted.set(band, banners);
    } else {
      this._openBandForNew(false);
      const bodies = daysOn('.grid-day-body', 'time');
      const byDay = this._newEventByDay(
        shown,
        bodies.map(({ day }) => day),
      );
      const showNowLine = ViewConfig.resolveTimeGridOption(config, 'show_now_line');
      const now = new Date();
      Zone.setSeconds(now, 0, 0);
      // Where the grid draws lanes, the block keeps to its calendar's slice of each day.
      const lane = this._host.newLane(shown);
      for (const { element, slot, day } of bodies) {
        const plane = element.querySelector(':scope > .grid-day-plane');
        const event = byDay.get(day);
        const extent = event && GridUtils.segmentMinutes(event);
        if (slot.kind !== 'time' || !plane || !event || !extent) continue;
        const band = { startMin: slot.startMin, endMin: slot.endMin, usedFallback: false };
        // As the grid marks the block under way, on today's column only.
        const nowMin =
          showNowLine &&
          day === GridDraft.dayOf(now.getTime()) &&
          GridUtils.computeNowLinePct(now, band) !== null
            ? GridUtils.minutesFromMidnight(now)
            : null;
        // What a press holds stands on a ground of its own wherever it is.
        const raised =
          (!shown.saved && !shown.inPopover) ||
          this._coversAnEvent(plane, extent.startMin, extent.endMin, band, lane?.key);
        wanted.set(
          plane,
          GridRender.renderNewTimedEvent(
            { ...event, ...extent },
            band,
            raised,
            nowMin,
            config,
            language,
            this._host.weatherForecasts(),
            hass,
            lane,
          ),
        );
      }
    }

    this._paintWanted(shown, wanted);
  }

  /**
   * Finds where a to-do a drag carries is drawn: on its day, the all-day band where it has no time, else
   * the day's hours. The band opens for it where the days it was carried to have
   * none.
   *
   * @param todo - The to-do
   * @param times - Where the drag has it
   * @param headers - The dates of the days drawn
   * @param laneBands - Each day's own band, where a single day's lanes share it out
   * @param wanted - Takes what holds it, and it
   */
  private _wantTodo(
    todo: TodoGridMove,
    { allDay, start }: Times.EventTimes,
    headers: ReadonlyArray<{ readonly element: Element; readonly day: number }>,
    laneBands: readonly Element[],
    wanted: Map<Element, unknown>,
  ): void {
    const root = this._host.renderRoot();
    const day = GridDraft.dayOf(start.getTime());
    if (allDay) {
      const header = headers.find((each) => each.day === day)?.element;
      const column = GridRender.columnOf(header);
      const band =
        laneBands.find((each) => laneBands.length === 1 || GridRender.columnOf(each) === column) ??
        root.querySelector('.grid-allday-band');
      this._openBandForNew(header !== undefined && (this.bandOpenForNew || band === null));
      if (band && header) wanted.set(band, todo.draw(start, column));
      return;
    }
    this._openBandForNew(false);
    const body = this._bodyOf(day);
    const plane = body?.querySelector(':scope > .grid-day-plane');
    if (plane) wanted.set(plane, todo.draw(start, GridRender.columnOf(body)));
  }

  /** The hours of a day the grid draws, in view or beside those. */
  private _bodyOf(day: number): Element | undefined {
    return [...this._host.renderRoot().querySelectorAll('.grid-day-body')].find((each) => {
      const slot = Activation.daySlotOn(each);
      return slot?.kind === 'time' && GridDraft.dayOf(slot.timestamp) === day;
    });
  }

  /** Puts each block where it is wanted, and takes away those no longer. */
  private _paintWanted(shown: NewShown, wanted: ReadonlyMap<Element, unknown>): void {
    for (const [holder, host] of this._newHosts) {
      if (!wanted.has(holder) || host.parentNode !== holder) this._removeNewHost(holder);
    }
    for (const [holder, template] of wanted) {
      let host = this._newHosts.get(holder);
      if (!host) {
        host = document.createElement('div');
        host.className = GridRender.NEW_EVENT_HOST_CLASS;
        host.setAttribute('data-add-draft', '');
        host.setAttribute('aria-hidden', 'true');
        litRender(template, host, { host: this._host.element() });
        holder.append(host);
        this._newHosts.set(holder, host);
      } else {
        litRender(template, host, { host: this._host.element() });
      }
      // While a press holds it, drawing or moving it, it floats over the now line, ringed in its own
      // color, and says when it starts where it has no time row (.grid-new-event).
      host.toggleAttribute('data-lifted', !shown.saved && !shown.inPopover);
      // What a drag carries keeps to its place while the days move under it (`grid-track.ts`).
      host.toggleAttribute('data-carried', !!(shown.moving ?? shown.todo) && !shown.saved);
      this._sayStart(host, holder, shown.times);
      // Home Assistant has taken what it stands for.
      host.toggleAttribute('data-written', shown.writeGeneration !== undefined);
      fitCarriedTodo(host);
    }
    this._fitNewBlocks();
    this._markMoveOrigin();
    this._host.heldDrawn();
  }

  /**
   * Hands the stylesheet when what a press holds starts, which a block too short for a time row
   * draws after its title (`markUntimed`), and a to-do's marker, which has none, always: on the
   * day it starts on alone, and never for one without a time, which the all-day band holds.
   *
   * @param host - What it is drawn into
   * @param holder - The day's plane, or the all-day band
   * @param times - Its times
   */
  private _sayStart(host: HTMLElement, holder: Element, times: Times.EventTimes): void {
    const slot = Activation.daySlotOn(holder.parentElement);
    const here =
      slot?.kind === 'time' &&
      GridDraft.dayOf(slot.timestamp) === GridDraft.dayOf(times.start.getTime());
    const config = this._host.effectiveConfig();
    const words = FormatUtils.formatTime(
      times.start,
      FormatUtils.resolveTimeFormat24h(config, this._host.safeHass()),
      config.time_two_digit_hours,
      this._host.effectiveLanguage(),
    );
    if (here && !times.allDay) host.style.setProperty(CARRIED_TIME, JSON.stringify(words));
    else host.style.removeProperty(CARRIED_TIME);
  }

  /**
   * Whether the new event's piece of a day lies over an event or a to-do the day draws, which is when it
   * is drawn raised, hiding what is beneath it as a block over another does.
   *
   * @param plane - The day's plane
   * @param fromMin - Where the piece starts, in minutes of the day
   * @param untilMin - Where it ends
   * @param band - The day's visible band
   * @param lane - The lane it is drawn in, where the grid draws lanes: only that lane's blocks
   *   lie under it
   * @returns True where it covers part of one
   */
  private _coversAnEvent(
    plane: Element,
    fromMin: number,
    untilMin: number,
    band: { startMin: number; endMin: number },
    lane?: string,
  ): boolean {
    const { topPct, heightPct } = Activation.spanPct(fromMin, untilMin, band);
    const body = plane.parentElement;
    const markers =
      body && this._host.todoDays()
        ? this._host
            .renderRoot()
            .querySelectorAll<HTMLElement>(
              `.todo-grid-day[data-column="${GridRender.columnOf(body)}"] > .todo-grid-at`,
            )
        : [];
    const blocks = [...plane.querySelectorAll<HTMLElement>(':scope > .grid-event'), ...markers];
    // A to-do whose list has no lane lies across them all.
    const under =
      lane === undefined
        ? blocks
        : blocks.filter(
            (block) => block.dataset.lane === lane || block.classList.contains('todo-grid-across'),
          );
    return under.some((block) => {
      const { top, height: own } = GridUtils.blockSpanPct(block);
      // A to-do's marker is as tall as its line, whatever the hours are.
      const height =
        own || (100 * block.getBoundingClientRect().height) / body!.getBoundingClientRect().height;
      return top < topPct + heightPct && topPct < top + height;
    });
  }

  /**
   * Has the new event's blocks fitted as any block is: its title clamped to the room it has,
   * and fitted again whenever it is resized or its text changes, as the grid's observers do for
   * every block, with its title scrolling where long titles scroll. The full refit a block's
   * arrival sets off elsewhere would measure every block on the grid, twice a press, for one
   * that changes nothing about them (`GridController.fitDrawnBlocks`).
   */
  private _fitNewBlocks(): void {
    const blocks = [...this._newHosts.values()].flatMap((host) => [
      ...host.querySelectorAll<HTMLElement>(':scope > .grid-event'),
    ]);
    if (this._grid.fitDrawnBlocks(blocks)) this._host.syncTitleScroll();
  }

  /**
   * Takes the new event out of one element.
   *
   * @param holder - The day's plane or the all-day band it is drawn into
   */
  private _removeNewHost(holder: Element): void {
    this._newHosts.get(holder)?.remove();
    this._newHosts.delete(holder);
  }

  /** Takes the new event off the grid, and its blocks off the observers. */
  private _clearNewDrawing(): void {
    for (const holder of [...this._newHosts.keys()]) this._removeNewHost(holder);
    this._fitNewBlocks();
  }

  /**
   * Ends the press drawing a new event. Its block goes with it, unless the popover has just
   * opened on it, which keeps it until the popover closes (`newClosed`).
   */
  endDraft(): void {
    if (!this.heldDraft) return;
    this.heldDraft = null;
    this._holdFades();
    this._stopHearing();
    if (!this.newShown?.inPopover) this.dropNew();
  }

  /** Takes the new event's block away, whatever it was waiting for. */
  dropNew(): void {
    this._clearNewDrawing();
    this.newShown = null;
    this._markMoveOrigin();
    this._openBandForNew(false);
  }

  /**
   * Opens the grid's all-day band for the new event's banner, or closes it once the banner goes.
   * A grid draws its band for the all-day events of the days it shows, and a new one is not
   * among them until it is saved and the card's events bring it, so on days without one the
   * band opens, one row, while the banner is drawn: switched to all-day in the popover, the new
   * event would otherwise have nowhere to be drawn. That row is the banner's own, as every row
   * of the band is, so it costs the height one all-day event does. A grid whose days hold an
   * all-day event draws its band anyway, and is unchanged by this. Renders only where it changes.
   *
   * @param open - Whether the new event is drawn as a banner
   */
  private _openBandForNew(open: boolean): void {
    if (open === this.bandOpenForNew) return;
    this.bandOpenForNew = open;
    // The band's row moves the hours, so a press reads them anew once it is drawn (`syncNewShown`).
    this._ground = null;
    this._host.requestUpdate();
  }

  /**
   * Follows the popover adding the new event: its block moves with the times, takes the
   * calendar's color, and is titled as it is typed.
   *
   * @param draft - The popover's draft
   */
  followNew(draft: PopoverModel.Draft): void {
    const shown = this.newShown;
    if (!shown?.inPopover) return;
    shown.times = draft.times;
    shown.title = draft.summary;
    shown.calendarId = draft.calendarId;
    shown.location = draft.location;
    shown.description = draft.description;
    this.paintNew();
  }

  /**
   * The popover adding the new event has closed. Thrown away, its block goes at once; saved,
   * it stays until a successful load replaces it or the card leaves those Grid slots.
   */
  newClosed(): void {
    const shown = this.newShown;
    if (!shown?.inPopover) return;
    shown.inPopover = false;
    if (!shown.saved || shown.arrived) this.dropNew();
  }

  /**
   * A full load committed the saved calendar's answer without carrying its stale events.
   * The block goes, or goes as the popover closes if it is still open.
   *
   * @param shown - The block the saved event was added from
   */
  newArrived(shown: NewShown): void {
    if (this.newShown !== shown) return;
    shown.arrived = true;
    if (!shown.inPopover) this.dropNew();
  }

  /**
   * Refuses the `touchend` of the finger lifting now, for a moment (`_swallowTouchEnd`), as what
   * its press runs opens a panel over the card: the popover or the overlay. The finger lifts onto
   * that panel, where the mouse events and click a browser derives from the touch would act. Not
   * a click, whose touch has ended already, nor a pen, which sends no touch events.
   */
  refuseLiftingTouch(): void {
    if (this.lifting === 'touch') {
      this._host.setSwallowTouchEndUntil(Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW);
    }
  }

  /**
   * Escape while a new event is drawn, or an event moved, throws it away, and the press with
   * it. Heard on the window, since a pointer press leaves no focus in the card for a key to
   * reach it by.
   */
  private readonly _draftKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Escape' || !this.drawingPress) return;
    ev.preventDefault();
    ev.stopPropagation();
    this._host.endGesture();
  };

  /**
   * Whether a press on this card may draw a new event: a grid whose day taps add, and a calendar
   * that takes one, since the form a length drawn opens starts on an event.
   */
  get drawsNewEvents(): boolean {
    return this.gridDaysAdd && this._host.canAddEvents();
  }

  /** Whether a press on this card's day adds in Grid, which shows there what the form is adding. */
  get gridDaysAdd(): boolean {
    return this._host.effectiveView() === 'grid' && this._host.hoursAdd();
  }

  /**
   * The calendar a new event would be added to, as the popover will preselect it.
   *
   * @param lane - The lane the press was in, where the grid draws lanes
   * @returns Its entity id, or undefined where no calendar takes one
   */
  private _draftCalendarId(lane?: string): string | undefined {
    return AddEvent.preselectedCalendarId(
      this._host.writableCalendars(),
      this._host.addEventHiddenIds(),
      this._host.laneCalendars(lane),
    );
  }

  /**
   * The new event as Home Assistant will return it once saved: its title, or "New event", its
   * times, location and description, on its calendar.
   *
   * @param shown - The new event
   * @returns Its event data, before the card has matched it to a calendar entry
   */
  private _newEventSource(shown: NewShown): Types.CalendarEventData {
    const { times } = shown;
    const dayAfter = (date: Date) =>
      Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) + 1);
    const span = {
      start: times.allDay
        ? { date: FormatUtils.getLocalDateKey(times.start) }
        : { dateTime: times.start.toISOString() },
      end: times.allDay
        ? { date: FormatUtils.getLocalDateKey(dayAfter(times.end)) }
        : { dateTime: times.end.toISOString() },
    };
    // An event a drag moves is drawn as itself, at its new times.
    if (shown.moving) return { ...shown.moving.source, ...span, _entityId: shown.calendarId };
    return {
      summary:
        shown.title.trim() || Localize.getTranslations(this._host.effectiveLanguage()).newEvent,
      ...span,
      ...(shown.location?.trim() && { location: shown.location }),
      ...(shown.description?.trim() && { description: shown.description }),
      _entityId: shown.calendarId,
    };
  }

  /**
   * The new event as the card will show it once saved, by day: matched to the calendar entry
   * that will admit it (`processEvents`) and grouped into days as the card's events are
   * (`groupEventsByDay`), so that entry's options, its text replacements and every rule about
   * which days show what apply as they will. Where the card would not show it at all, as a
   * title an entry's filter turns away or a time a hidden past covers, it is split into days as
   * it stands, with the entry it matched, else its calendar's first entry, so a press drawing it
   * still sees where it goes.
   *
   * @param shown - The new event
   * @param dayStarts - The days the grid shows, as the start of each
   * @returns Its pieces, by the start of the day each is on
   */
  private _newEventByDay(
    shown: NewShown,
    dayStarts: readonly number[],
  ): Map<number, Types.CalendarEventData> {
    const config = this._host.effectiveConfig();
    const source = this._newEventSource(shown);
    const byDay = new Map<number, Types.CalendarEventData>();
    const [matched] = EventUtils.processEvents([source], config);
    if (matched) {
      const days = EventUtils.groupEventsByDay(
        [matched],
        config,
        this._host.isExpanded(),
        this._host.effectiveLanguage(),
        this._host.effectiveView(),
        this._host.hass(),
      );
      for (const day of days) {
        const event = day.events.find((candidate) => !candidate._isEmptyDay);
        if (event) byDay.set(GridDraft.dayOf(day.timestamp), event);
      }
      if (byDay.size) return byDay;
    }
    if (!dayStarts.length) return byDay;
    // The entry it matched where one admits it, a private one included, which the first may not be.
    const calendarEntry = config.entities.find(
      (candidate) => typeof candidate === 'object' && candidate.entity === source._entityId,
    );
    const entry =
      matched?._matchedConfig ??
      (typeof calendarEntry === 'object'
        ? EventUtils.entryForTitle(calendarEntry, (source._source ?? source).summary)
        : calendarEntry);
    const asItStands: Types.CalendarEventData = {
      ...source,
      ...(typeof entry === 'object' && { _matchedConfig: entry }),
    };
    // A private entry keeps its words off the card even here, as `groupEventsByDay` does.
    if (PrivateEvents.isPrivate(asItStands)) {
      const shown = PrivateEvents.privateText(
        source,
        asItStands._matchedConfig,
        this._host.effectiveLanguage(),
      );
      asItStands.summary = shown.title;
      asItStands.location = '';
      asItStands.description = '';
      asItStands._privateTitle = shown.locked.title || undefined;
    }
    asItStands._entityLabel = EventUtils.getEntityLabel(source._entityId, config, asItStands);
    const first = new Date(Math.min(...dayStarts));
    const last = new Date(Math.max(...dayStarts));
    const end = Zone.at(Zone.year(last), Zone.month(last), Zone.date(last) + 1);
    const asBanner = EventUtils.drawsAsGridBanner(asItStands, config);
    for (const piece of GridUtils.splitGridEventByDay(asItStands, first, end)) {
      const day = piece.start.dateTime
        ? Zone.parse(piece.start.dateTime)
        : FormatUtils.parseAllDayDate(piece.start.date ?? '');
      byDay.set(GridDraft.dayOf(day.getTime()), asBanner ? { ...piece, _gridBanner: true } : piece);
    }
    return byDay;
  }

  /**
   * The box of the draft's piece on one day, for the popover to open beside.
   *
   * @param element - A day's time area, or its header for an all-day draft
   * @returns The box, in viewport coordinates
   */
  draftBoxOn(element: Element): Feedback.PressOrigin['rect'] {
    const rect = element.getBoundingClientRect();
    const slot = Activation.daySlotOn(element);
    const times = this.newShown?.times;
    const piece =
      times && !times.allDay && slot?.kind === 'time'
        ? GridDraft.pieceOnDay(times, slot.timestamp)
        : undefined;
    if (!piece || slot?.kind !== 'time') return rect;
    const { topPct, heightPct } = Activation.spanPct(piece.fromMin, piece.untilMin, slot);
    const top = rect.top + (rect.height * topPct) / 100;
    return {
      left: rect.left,
      right: rect.right,
      top,
      bottom: top + (rect.height * heightPct) / 100,
    };
  }

  /**
   * Whether a press on this card may move an event by drag: a grid whose events open their
   * popover (`event_tap_action` or `event_hold_action` is `details`), where it may change them.
   * Which events, among those, is each event's own (`moveFrom`).
   */
  get movesEvents(): boolean {
    if (this._host.effectiveView() !== 'grid' || this._host.isBeingEdited()) return false;
    if (this._host.config().allow_event_edit === false) return false;
    return [this._host.config().event_tap_action, this._host.config().event_hold_action].some(
      (action) => EventActions.eventActionKind(action) === 'details',
    );
  }

  /**
   * The event a press may move, read at pointer-down: a grid's timed block for an event that
   * starts and ends on one day (`movableTimes`) and that the popover may change. Repeating
   * events included; their drop asks which occurrences it moves (`dropMove`).
   *
   * @param ev - A pointer-down on `ha-card`
   * @param hit - The event it landed on, if any
   * @param path - The path the press is read from (`_pressPath`)
   * @param handedTo - The event the browser handed a touch to, where that is not `hit`
   * @returns The move it arms, not yet started, or undefined, as while the days still move
   */
  moveFrom(
    ev: PointerEvent,
    hit: Activation.EventTapHit | undefined,
    path: ReadonlyArray<EventTarget>,
    handedTo?: EventTarget,
  ): EventDrag | undefined {
    if (!hit || !this.movesEvents || !this._host.daysStand()) return undefined;
    const element = hit.element;
    if (!(element instanceof Element) || !element.classList.contains('grid-event')) {
      return undefined;
    }
    const { event } = hit.target;
    const entityId = event._entityId;
    const entry = EventDetails.buildDetailEntry(event);
    if (!entityId || !entry?.uid) return undefined;
    const times = GridMove.movableTimes(entry);
    if (!times || !this._host.eventPermissions(event, entry).canEdit) return undefined;

    const body = path.find((node) => Activation.daySlotOn(node)?.kind === 'time') as
      Element | undefined;
    const slot = Activation.daySlotOn(body);
    if (!body || slot?.kind !== 'time') return undefined;
    return {
      element,
      clickOwner: handedTo ?? element,
      target: hit.target,
      entry,
      times,
      began: Date.now(),
      key: {
        entityId,
        uid: entry.uid,
        recurrenceId: entry.recurrence_id,
        times,
      },
      grab: {
        timestamp: slot.timestamp,
        minute: GridMove.preciseMinuteAt(
          body.getBoundingClientRect(),
          ev.clientY,
          slot.startMin,
          slot.endMin,
        ),
      },
      started: false,
      left: false,
      blocked: false,
      under: body,
    };
  }

  /**
   * Whether a press on this card may move a to-do by drag: Grid, its days holding to-dos. Which of
   * them, each press asks (`moveTodoFrom`).
   */
  get movesTodos(): boolean {
    return (
      this._host.effectiveView() === 'grid' && this._host.todoDays() && !this._host.isBeingEdited()
    );
  }

  /**
   * The to-do a press may move, read at pointer-down: a pill or a marker of Grid's whose due date
   * its details could change (`TodoRuntime.gridMove`). A to-do with a time moves as an event of no
   * length does, one without by days alone.
   *
   * @param ev - A pointer-down on `ha-card`
   * @returns The move it arms, not yet started, or undefined, as while the days still move
   */
  moveTodoFrom(ev: PointerEvent): TodoDrag | undefined {
    if (!this.movesTodos || !this._host.daysStand()) return undefined;
    const todo = this._host.todos()?.gridMove?.(this._host.todoHost(), ev);
    if (!todo) return undefined;
    const { allDay, start } = todo;
    const body = this._bodyOf(GridDraft.dayOf(start.getTime()));
    const slot = Activation.daySlotOn(body);
    if (!body || slot?.kind !== 'time') return undefined;
    const fromBand =
      !allDay &&
      ev
        .composedPath()
        .some((node) => node instanceof Element && node.matches('.grid-allday-band'));
    return {
      todo,
      contact: ev.pointerId,
      fromBand,
      times: { allDay, start, end: start },
      began: Date.now(),
      grab: {
        timestamp: slot.timestamp,
        minute: fromBand
          ? GridUtils.minutesFromMidnight(start)
          : GridMove.preciseMinuteAt(
              body.getBoundingClientRect(),
              ev.clientY,
              slot.startMin,
              slot.endMin,
            ),
      },
      started: false,
      left: false,
      blocked: false,
      under: body,
    };
  }

  /**
   * Lifts the event or to-do the press is on: drawn as itself, where it is, raised over its own block,
   * which fades (`_markMoveOrigin`), to follow the pointer from here (`follow`). Escape
   * puts it back.
   */
  startMove(): void {
    const move = this.heldMove;
    if (!move || move.started || this.heldDraft) return;
    if (this._groundMoved) {
      this._host.dropPress();
      return;
    }
    this.dropNew();
    move.started = true;
    // A to-do's own click opens its details, so its press was not captured until now.
    if (move.todo) this._host.capturePointer(move.contact);
    this._host.washDay(undefined);
    const indicator = this._host.holdIndicator();
    if (indicator) {
      Feedback.removeHoldIndicator(indicator);
      this._host.setHoldIndicator(null);
    }
    this.newShown = {
      times: move.times,
      title: '',
      context: this.draftContext(),
      inPopover: false,
      saved: false,
      arrived: false,
      ...(move.todo
        ? { todo: move.todo }
        : {
            calendarId: move.key.entityId,
            moving: {
              key: move.key,
              source: move.target.event._source ?? move.target.event,
            },
            lane: Lanes.eventLaneKey(move.target.event, this._host.effectiveConfig()),
          }),
    };
    this._hearWhileDrawing();
    this.paintNew();
  }

  /**
   * The span the grid's days are seen in, so a drag never lands on a day scrolled out of view
   * or under the pinned hour axis (`Activation.daysInView`).
   *
   * @returns The viewport span, or undefined without an events area
   */
  private _gridDaysInView(): { left: number; right: number } | undefined {
    const area = this.daysArea();
    return Activation.daysInView(
      area,
      this._host.renderRoot().querySelector('.grid-container > .grid-axis'),
    );
  }

  /**
   * The events area, which scrolls a crammed grid's days sideways.
   *
   * @returns The area, or null before it is drawn
   */
  daysArea(): Element | null {
    return this._host.renderRoot().querySelector('.content-container');
  }

  /**
   * Whether the pointer of a press that draws or moves is off the calendar, where letting go changes
   * nothing (`GridMove.isOffCalendar`).
   */
  private _offNow(at: PointerEvent): boolean {
    const root = this._host.renderRoot();
    const card = root.querySelector('ha-card');
    const sidebar = root.querySelector('.todo-dock > .todo-sidebar')?.getBoundingClientRect();
    if (card === null) return false;
    return GridMove.isOffCalendar(card.getBoundingClientRect(), at, sidebar, this._hoursEnd());
  }

  /**
   * Where the last hour ends on screen, where a height leaves room under it (`default-height.ts` ›
   * `keepsHours`). Hours that fill their area, or scroll in it, end with the card.
   */
  private _hoursEnd(): number | undefined {
    const day = this._host.renderRoot().querySelector<HTMLElement>('.grid-day-body');
    const area = this.daysArea()?.getBoundingClientRect();
    if (!day || !area) return undefined;
    const { top, height } = this._hoursOf(day);
    return area.bottom - (top + height) > Constants.UI.DROP_SLIP ? top + height : undefined;
  }

  /**
   * Follows the pointer with the event a press moves: the time area of the day whose column is
   * nearest, and as many quarter hours up or down as the pointer went (`movedTimes`). A to-do without a
   * time takes the day alone. Off the calendar it is back where it was taken from, which is where letting go there leaves it.
   *
   * @param at - The pointer
   * @param mayDrag - Whether it may move the event, rather than only leave the calendar
   */
  private _followMove(at: PointerEvent, mayDrag: boolean): void {
    const move = this.heldMove;
    const shown = this.newShown;
    if (!move || !shown || !mayDrag) return;
    if (this.isOff) {
      move.left = true;
      move.blocked = false;
      if (GridDraft.sameSpan(shown.times, move.times)) return;
      shown.times = move.times;
      this.paintNew();
      return;
    }
    const { clientX: x, clientY: y } = at;
    const day = Activation.nearestDayAt(
      this._host.renderRoot().querySelectorAll('.grid-day-body'),
      x,
      this._gridDaysInView(),
    );
    if (!day?.band) return;
    if (move.times.allDay) {
      // Carried down its own day it is where it was, and still no press that stayed put.
      move.left ||= this._dragged;
      move.under = day.element;
      this._moveTo(move, shown, GridDraft.allDayDraft(day.timestamp, day.timestamp));
      return;
    }
    const { startMin, endMin } = day.band;
    const keepsTime = move.todo && move.fromBand && this._isOverHours(y);
    // As for a to-do without a time.
    if (keepsTime) move.left ||= this._dragged;
    const point = {
      timestamp: day.timestamp,
      minute: keepsTime
        ? move.grab.minute
        : GridMove.preciseMinuteAt(this._hoursOf(day.element), this._onHours(y), startMin, endMin),
    };
    const times = GridMove.movedTimes(move.times, move.grab, point, day.band);
    move.under = day.element;
    move.blocked = times === undefined;
    if (!times) {
      move.left = true;
      return;
    }
    this._moveTo(move, shown, times);
  }

  /** Draws what a press moves at other times. */
  private _moveTo(move: HeldMove, shown: NewShown, times: Times.EventTimes): void {
    if (GridDraft.sameSpan(shown.times, times)) return;
    shown.times = times;
    if (!GridDraft.sameSpan(times, move.times)) move.left = true;
    this.paintNew();
  }

  /**
   * Saves a to-do where a press let it go, and says so as for an event: where it went, with Undo, or
   * why it is back. Every surface draws it there already (`TodoOps.dueShown`), so its block goes with
   * the press.
   *
   * @param move - The move
   * @param times - Where it was let go
   */
  private _dropTodo({ todo, times: from }: TodoDrag, times: Times.EventTimes): void {
    const { key, title, color } = todo;
    const about = `todo\n${key}`;
    const tell = (result: 'moved' | { readonly failed: string }): void => {
      const { undo: text } = Localize.getTranslations(this._host.effectiveLanguage());
      this._host.notifyUser(
        result === 'moved'
          ? {
              text: this._movedText(from, times),
              action: { text, run: () => undo(tell) },
              event: { title, color },
              about,
              movedTodo: key,
            }
          : { text: result.failed, failed: true, about, movedTodo: key },
      );
    };
    const undo = todo.drop(times.start, tell);
  }

  /** The words that say where a drop put an event or a to-do. */
  private _movedText(from: Times.EventTimes, to: Times.EventTimes): string {
    const config = this._host.effectiveConfig();
    const language = this._host.effectiveLanguage();
    return GridMove.movedMessage(
      from,
      to,
      Localize.getTranslations(language),
      FormatUtils.resolveTimeFormat24h(config, this._host.safeHass() ?? undefined),
      config.time_two_digit_hours,
      language,
    );
  }

  /**
   * Moves what the press let go to where it is. A to-do is saved at once (`_dropTodo`). A single event is written at once, as Calendar
   * on macOS moves one, and stays drawn there until the refresh after the write. A repeating one
   * opens its popover at the new times: an occurrence asks first whether the move is for it or
   * for it and every later one, a series stored with its rule offers Save, and either puts it
   * back on Cancel.
   *
   * @param move - The move
   * @param shown - Its block
   * @param ev - The pointer-up
   */
  dropMove(move: HeldMove, shown: NewShown, ev: PointerEvent): void {
    if (move.todo) {
      this._dropTodo(move, shown.times);
      return;
    }
    // An event that repeats, an occurrence of a series or a series stored with its rule, is moved
    // in the popover, which keeps the rule and moves it with the event; written here, the rule
    // would be lost.
    if (!move.entry.recurrence_id && !move.entry.rrule) {
      shown.saved = true;
      this._markMoveOrigin();
      void this._writeMove(move, shown);
      return;
    }
    const box = move.under ? this.draftBoxOn(move.under) : undefined;
    const params = this._host.detailsParams(move.target.event, move.target.color, {
      x: ev.clientX,
      y: ev.clientY,
      pointerType: ev.pointerType,
      rect: box,
    });
    if (!params) return;
    shown.inPopover = true;
    this._host.openEventPopover({
      ...params,
      moved: shown.times,
      updated: (...ids) => {
        if (this.newShown === shown) {
          shown.saved = true;
          shown.calendarId = ids[0] ?? move.key.entityId;
          this._markMoveOrigin();
        }
        return this._host.refreshAfterWrite(
          { ids: ids.length ? ids : [move.key.entityId] },
          this.newShown === shown ? shown : undefined,
        );
      },
      closed: () => {
        if (this.newShown === shown) this.newClosed();
        return undefined;
      },
    });
  }

  /**
   * Writes a single event at other times, for a drop and for its Undo (`EventMoves.moveEvent`), and
   * has its calendar read again where it may stand elsewhere now. Not written, the card says why; superseded by a newer move of the event, that one says what came of it.
   *
   * @param move - The move
   * @param event - The event as its calendar returned it
   * @param shown - Its block, kept until that reading where it stays there
   * @param again - For an Undo, a button that tries again where the calendar didn't answer
   * @returns What came of it
   */
  private async _writeTimes(
    move: EventMoves.EventMove,
    event: Types.CalendarEventData,
    shown?: NewShown,
    again?: Notice['action'],
  ): Promise<EventMoves.MoveOutcome> {
    const hass = this._host.safeHass();
    const outcome: EventMoves.MoveOutcome = hass
      ? await EventMoves.moveEvent(hass, move)
      : { kind: 'failed', error: new Error('Home Assistant is not connected') };
    const { kind, untold } = outcome;
    if (kind === 'superseded') return outcome;
    const stays = kind === 'moved' || kind === 'there';
    if (stays || kind === 'changed' || untold) {
      this._host.refreshAfterWrite(
        { ids: [move.entityId] },
        stays && this.newShown === shown ? shown : undefined,
      );
    }
    const { eventGone, eventUnchecked } = Localize.getTranslations(this._host.effectiveLanguage());
    const { entityId, uid, from: times } = move;
    const failed = (text: string, action?: Notice['action']) =>
      this._host.notifyUser({
        text,
        action,
        failed: true,
        about: EventMoves.aboutEvent(move),
        moved: { key: { entityId, uid, times }, event },
      });
    if (kind === 'changed') failed(eventGone);
    if (kind === 'unchecked') failed(eventUnchecked, again);
    if (kind === 'failed') {
      Logger.warn('Moving the event failed', outcome.error);
      failed(Writes.writeErrorMessage(outcome.error) ?? 'Unknown error');
    }
    return outcome;
  }

  /**
   * Writes a single event at the times it was dropped at. Refused, it goes back where it was. Saved,
   * the card says where it went and offers Undo, since a drop is written with nothing asked
   * first: once, and as long as the event isn't moved again.
   *
   * @param move - The move
   * @param shown - Its block, drawn where it was dropped
   */
  private async _writeMove(move: EventDrag, shown: NewShown): Promise<void> {
    const { entityId, uid } = move.key;
    const { event, color } = move.target;
    // As its calendar returned it, whose end `movableTimes` read; what is drawn may read otherwise.
    const source = {
      ...(event._source ?? event),
      _entityId: entityId,
    } as Types.CalendarEventData;
    const outcome = await this._writeTimes(
      { entityId, uid, from: move.times, to: shown.times, began: move.began },
      source,
      shown,
    );
    if (outcome.kind !== 'moved') {
      if (outcome.kind === 'superseded' && outcome.untold) {
        // Written before a newer move, it stands there until that one has the calendar read again,
        // which brings the event wherever it is by then, back where it was taken from even.
        shown.writeGeneration = EventUtils.currentWriteGeneration() + 1;
        this._host.requestUpdate();
      } else if (outcome.kind !== 'there' && this.newShown === shown) {
        this.dropNew();
      }
      return;
    }
    Logger.debug('Moved an event of ' + entityId);
    const { number, was, is } = outcome;
    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    // Back at the times it had before the move, and nothing else of it.
    const undo = async () => {
      const back = await this._writeTimes(
        { entityId, uid, from: is, to: was, began: Date.now(), undoes: number },
        source,
        undefined,
        { ...button, text: translations.retry },
      );
      if ((back.kind === 'moved' || back.kind === 'there') && this.newShown === shown) {
        this.dropNew();
      }
    };
    const button = { text: translations.undo, run: () => void undo() };
    this._host.notifyUser({
      text: this._movedText(move.times, shown.times),
      action: button,
      event: { title: event.summary ?? '', color: color ?? 'var(--primary-color)' },
      about: EventMoves.aboutEvent(move.key),
      moved: { key: { ...move.key, times: shown.times }, event: source },
    });
  }

  /** The entries of the configuration that show an event `offersMove` was asked about, by its name. */
  private _namedBy?: {
    readonly event: Types.CalendarEventData;
    readonly config: Types.Config;
    readonly as: ReadonlyArray<Types.CalendarEventData>;
  };

  /**
   * Whether the card still shows an event it moved by its name and may change it, for the message that
   * says so and offers Undo: its calendar may be private or filtered out by now, or changes turned off.
   * Asked in every frame, so what the configuration makes of the event is kept while neither changes.
   *
   * @param event - The event as its calendar returned it
   * @returns False where the message has to go
   */
  offersMove(event: Types.CalendarEventData): boolean {
    const config = this._host.config();
    const hass = this._host.safeHass();
    const id = event._entityId ?? '';
    if (config.allow_event_edit === false) return false;
    // A calendar Home Assistant doesn't know for the moment says so itself, once it is asked.
    if (hass?.states?.[id] && !Writes.calendarSupports(hass, id, Writes.UPDATE_EVENT_FEATURE)) {
      return false;
    }
    if (this._namedBy?.event !== event || this._namedBy.config !== config) {
      const as = EventUtils.processEvents([event], config);
      this._namedBy = { event, config, as: as.filter((each) => !PrivateEvents.isPrivate(each)) };
    }
    return this._namedBy.as.some((each) => this._host.showsEvent(each));
  }

  /**
   * Finds where a moved event is drawn as often as it is asked, for the message about it to keep
   * clear of, in whichever card says it: full size hands its message to the one that opened it. Its
   * own block or row, or the block it was dropped as until the card's events bring it. What is found
   * is asked first, since a card may hold hundreds.
   *
   * @param key - The event at its new times
   * @returns Asks for its box in client coordinates, as far as the events area shows it
   */
  whereabouts(key: GridMove.MoveKey): () => Box | undefined {
    let last: Element | undefined;
    const draws = (block: Element): boolean => {
      if (block.closest(`.${GridRender.NEW_EVENT_HOST_CLASS}`)) {
        const { moving, times } = this.newShown ?? {};
        return (
          moving?.key.uid === key.uid &&
          moving.key.entityId === key.entityId &&
          times !== undefined &&
          Times.sameTimes(times, key.times)
        );
      }
      const event = Activation.tapTargetOn(block)?.event;
      if (!event) return false;
      return GridMove.isMoveOrigin(key, event._entityId, EventDetails.buildDetailEntry(event));
    };
    return () => {
      if (!last?.isConnected || !draws(last)) {
        last = [
          ...this._host.renderRoot().querySelectorAll('.grid-event, .event-interactive'),
        ].find(draws);
      }
      return this._seenBox(last?.closest('.event') ?? last);
    };
  }

  /**
   * As `whereabouts`, for a moved to-do: its pill, marker or row among the days.
   *
   * @param key - The to-do (`TodoGridMove.key`)
   * @returns Asks for its box
   */
  todoWhereabouts(key: string): () => Box | undefined {
    let last: HTMLElement | undefined;
    return () => {
      if (!last?.isConnected || last.dataset.key !== key) {
        last = [
          ...(this.daysArea()?.querySelectorAll<HTMLElement>('.todo-target[data-key]') ?? []),
        ].find((each) => each.dataset.key === key);
      }
      return this._seenBox(last);
    };
  }

  /** An element's box in client coordinates, as far as the events area shows it. */
  private _seenBox(element: Element | undefined): Box | undefined {
    const area = this.daysArea()?.getBoundingClientRect();
    const box = element?.getBoundingClientRect();
    if (!area || !box) return undefined;
    const seen = {
      left: Math.max(box.left, area.left),
      top: Math.max(box.top, area.top),
      right: Math.min(box.right, area.right),
      bottom: Math.min(box.bottom, area.bottom),
    };
    return seen.right > seen.left && seen.bottom > seen.top ? seen : undefined;
  }

  /**
   * Ends the press moving an event or a to-do. Its block goes with it, unless it was dropped, which keeps
   * it while the popover asks about it or until the refresh after its write brings it.
   */
  endMove(): void {
    const move = this.heldMove;
    if (!move) return;
    this.heldMove = null;
    if (!move.started) return;
    this._holdFades();
    // However it ended, the click a browser derives from the press is not a tap on the event:
    // thrown away by Escape or a second contact before the pointer lifted, it would otherwise
    // open the event the press set out to move. Pointer-up guards the same element already,
    // which for a touch handed to an event beside the finger is that event, not the block. A to-do's
    // may land on whatever it was carried over, so there it is kept from the whole card.
    if (move.todo) this._host.refuseClickOf(move.contact);
    else {
      this._host.setDerivedClick({
        element: move.clickOwner,
        deadline: Date.now() + Constants.TIMING.DERIVED_CLICK_WINDOW,
      });
    }
    if (!this.heldDraft) this._stopHearing();
    const shown = this.newShown;
    if ((shown?.moving || shown?.todo) && !shown.inPopover && !shown.saved) this.dropNew();
  }

  /**
   * Fades the block of the event or to-do a drag moves while it is lifted, and hides it once it is
   * dropped, through an attribute on the block the grid drew, which its structure observers do
   * not see. Found by the event it draws rather than kept from the press, since a render may
   * draw another event in that element meanwhile, and the refresh after the move draws the
   * event in its new place.
   */
  private _markMoveOrigin(): void {
    const shown = this.newShown;
    const key = shown?.moving?.key;
    const todo = shown?.todo?.key;
    const state = shown?.saved ? 'dropped' : 'lifted';
    const blocks = this._host
      .renderRoot()
      .querySelectorAll<HTMLElement>(
        key
          ? '.grid-event'
          : todo === undefined
            ? '[data-move-origin]'
            : '[data-todo-focus="grid"][data-key]',
      );
    for (const block of blocks) {
      const tap =
        key && !block.closest(`.${GridRender.NEW_EVENT_HOST_CLASS}`)
          ? Activation.tapTargetOn(block)
          : undefined;
      const origin =
        todo === undefined
          ? shown && key && tap && this._isOrigin(shown, key, tap.event)
          : block.dataset.key === todo;
      if (!origin) block.removeAttribute('data-move-origin');
      else if (block.getAttribute('data-move-origin') !== state) {
        block.setAttribute('data-move-origin', state);
      }
    }
  }
}
