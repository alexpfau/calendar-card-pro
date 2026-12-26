/**
 * The day panel: one day's events, as a month lists them, opened from a "+N more": a wide day's,
 * or the one that ends a narrow month's day list.
 *
 * It is the event popover's kind of panel (`popover-shell.ts`): opened through Home Assistant's
 * dialog manager (`show-dialog` with this element's tag), which gives it Back to close and puts
 * focus back on the "+N more" that opened it, and drawn as a native modal `<dialog>` in the top
 * layer beside that button, or as a sheet from the bottom of a narrow screen, in the popover's
 * glass and palette. Under the day's name, in full, it lists the day as the day model does
 * (`utils/month-day.ts`): List's rows, drawn by the card's own renderer in the card's own
 * stylesheet and custom properties, so a row reads here as it does in the card.
 *
 * Each row's time is beside its title, as in the card's own day list, and the panel fits it there
 * as the card fits its rows (`TitleFit.fitTitlesBesideTime`): the card's measuring stops at its
 * own shadow root, which the panel is outside. Until a row is measured, and in a row that cannot
 * be, its time takes a line of its own under the title.
 *
 * A row that is a button in the card is one here. Pressing it runs what a tap on the event runs on
 * the card: `event_tap_action`, or `event_hold_action` where only that is set, as the card's
 * keyboard does. Holding it runs what a hold on the event runs on the card, where a hold runs
 * anything there: `event_hold_action`, else the card's `hold_action`. Either runs above the panel,
 * which stays (backlog item 604): the details popover opens beside the row, which is marked while
 * it is open, and the panel takes it along as it closes; Home Assistant's dialogs open above it,
 * and an action run in place leaves it as it is. Only an action that takes the viewer elsewhere, a
 * page, a link, full size or Back, closes the panel first, and runs once it has gone and focus is
 * back on "+N more". A link in a row stays a link. The only words of its own are Home Assistant's
 * "Close" and "Back".
 */

import { mdiChevronLeft, mdiChevronRight, mdiClose } from '@mdi/js';
import { PropertyValues, TemplateResult, css, html, nothing, render } from 'lit';
import { state } from 'lit/decorators.js';
import { Directive, type ElementPart, directive } from 'lit/directive.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { DAY_PANEL_TAG } from './dialog-names';
import { fadeEdges } from './edge-fade';
import { FULL_FEEDBACK, type PointerFeedback } from './pointer-feedback';
import * as Shell from './popover-shell';
import { cardStyles } from './styles';
import { DAY_LINK_INK } from './styles/opened-day';
import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from './styles/wash';
import * as Constants from '../config/constants';
import { dayRowsClasses } from '../config/day-line';
import * as Feedback from '../interaction/feedback';
import type * as Model from '../interaction/popover-model';
import { deepActiveElement } from '../utils/focus';
import { reserveScrollingLabelWidths } from '../utils/grid-title-fit';
import { type RingTarget, isRingTarget, ringTargetOf } from '../utils/search';
import type { SecondaryText } from '../utils/secondary-date';
import * as TitleFit from '../utils/title-fit';

export { DAY_PANEL_TAG } from './dialog-names';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** What the panel can ask of the card's side while it is open. */
export interface DayPanelHandle {
  /** What the day lists, or how it is drawn, changed: draw it again. */
  changed(): void;
  /** Close, as for Escape: the card is about to be edited, hidden, resized or taken away. */
  close(): void;
  /** The panel's shadow root once it draws, where a day's to-dos add their stylesheet. */
  root(): ShadowRoot | null;
  /** Says a to-do outcome here, or once this opening is gone, in the card that opened it. */
  announce(text: string, sayOutside: (text: string) => void): void;
  /**
   * Turns the panel's body to another source, a page over the one it draws (backlog item 602):
   * the day's overdue to-dos from its overdue entry, the day's own page kept under it. A back
   * button above the page's head, Escape and Home Assistant's Back return to the page under it,
   * its rows' scroll as it was; Close and a press outside close the panel with every page.
   *
   * @param source - The page, which the panel attaches as it does a day
   * @param back - What the back button says, and what takes focus on the way back
   */
  open(source: DayPanelSource, back: DayPanelBack): void;
  /**
   * Turns back the page on top, as its back button does, its rows' scroll as it was.
   *
   * @returns Whether there was a page to turn back
   */
  back(): boolean;
}

/** The back button from a page to the one under it (`DayPanelHandle.open`). */
export interface DayPanelBack {
  /** What it shows: the day under the page, short ("Wed, Dec 2"). */
  readonly label: string;
  /** What takes focus once the page under it is drawn again, where it is drawn; else Close. */
  refocus(): HTMLElement | null;
}

/** How the rows' titles are fitted beside their times, as the card decides it for its own. */
export interface DayPanelTitleFit {
  /** The lines a title beside its time is cut at (`title_max_lines`), or 0 for none. */
  readonly cutLines: number;
  /** Whether `title_max_lines` caps titles across lines, so a cut may fall inside a word. */
  readonly capped: boolean;
  /** Whether titles are kept to one line, beside their labels. */
  readonly oneLine: boolean;
}

/** What the day panel reads from the card, live, while it is open. */
export interface DayPanelSource {
  /** The day's rows, as the card draws them (`renderMonthDayRows`). */
  rows(): TemplateResult | typeof nothing;
  /** Whether the rows need their own tab stop because events cannot take focus. */
  scrollRowsWithKeys?(): boolean;
  /** How the rows' titles are fitted, which the card works out from its configuration. */
  titleFit(): DayPanelTitleFit;
  /** The card's custom properties, which the rows' stylesheet reads. */
  styles(): Readonly<Record<string, string>>;
  /**
   * The day, named in full in the card's language as it is now, so a language changed while the
   * panel is open renames it with its rows; the panel keeps `DayPanelParams.title` without it.
   */
  title?(): string;
  /**
   * The day in the card's second calendar, in full, for a line under the title; `null` or absent
   * for a card that sets no `secondary_calendar`.
   */
  secondary?(): SecondaryText | null;
  /** The card's language as it is now, which the title and the rows are marked with. */
  language?(): string;
  /**
   * Whether the panel's rows stand on the to-do axis (`DayLine.DAY_AXIS_CLASS`): while the card's
   * lists put to-dos on its days. Neither of the two below is asked otherwise.
   */
  axis?(): boolean;
  /**
   * Whether the panel's rows draw the day line (`config/day-line.ts`) through their items, in its
   * stem form: as List would draw it, on a card with lists, whichever layout opened the panel.
   */
  dayLine?(): boolean;
  /**
   * Whether the rows' events are tinted, as `rows()` draws them, which the line's classes say
   * beside it (`dayRowsClasses`).
   */
  tinted?(): boolean;
  /**
   * What the panel's head shows before its close button: on a card with lists, today's overdue
   * count as List puts it on today's date, else nothing.
   */
  head?(): unknown;
  /**
   * The color the card sets for its day names (`weekday_color`), which the panel's title takes as
   * the narrow list's does; `undefined` while the card leaves it at its default, and the title
   * keeps the panel's own text color.
   */
  titleColor?(): string | undefined;
  /**
   * Called as the panel opens, so the card can tell it about changes and close it.
   *
   * @param panel - The open panel
   * @returns What the panel calls once it has closed
   */
  attach(panel: DayPanelHandle): () => void;
  /**
   * Runs what a tap or a hold on a row's event runs on the card: at once, above the panel, where
   * `stacks` says so, else once the panel has gone.
   *
   * @param target - The event, and the accent it is drawn in
   * @param origin - The row, for what opens above the panel to open beside it, or nothing where
   *   none of the row is in sight; where the panel opened, for what runs once it has gone to open
   *   in its place
   * @param gesture - A tap, the default, or a hold where `holds` says one runs anything
   * @param stack - Where it runs above the panel, what tells the panel that its popover is open
   */
  activate(
    target: Activation.EventTapTarget,
    origin: Feedback.PressOrigin | undefined,
    gesture?: 'tap' | 'hold',
    stack?: DayPanelStack,
  ): void;
  /**
   * Whether a tap or a hold on a row's event runs what it runs above the panel, which stays, rather
   * than taking the viewer elsewhere, which closes it first (backlog item 604): its details,
   * Home Assistant's more-info or an action run in place stay; a page, a link, the card full size
   * or Back leave. Where it is absent, every press closes the panel first.
   *
   * @param target - The event
   * @param gesture - A tap or a hold
   * @returns Whether the panel stays
   */
  stacks?(target: Activation.EventTapTarget, gesture: 'tap' | 'hold'): boolean;
  /**
   * Whether a hold on a row's event runs anything on the card, as a hold on the event there
   * would; where it does not, a long press is a tap, as on the card.
   */
  holds?(): boolean;
  /** Whether that is something beside its tap, so its button says which keys hold it. */
  holdsBeside?(): boolean;
  /**
   * While a tap on a day runs something (`day_tap_action`), how the panel's title is drawn as the
   * button that runs it on its day, as the narrow month's day name is: named Home Assistant's "Add
   * event" where it adds, and by the day itself otherwise. Undefined while a tap on a day runs
   * nothing.
   */
  dayButton?(): Activation.DayAddButtons | undefined;
  /**
   * Runs `day_tap_action` on the day: at once, above the panel, where `dayStacks` says so, else
   * once the panel has gone.
   *
   * @param origin - The title, for the add form to open beside it; where the panel opened, for
   *   what runs once it has gone to open in its place
   * @param stack - Where it runs above the panel, what tells the panel that its popover is open
   */
  tapDay?(origin: Feedback.PressOrigin, stack?: DayPanelStack): void;
  /**
   * Whether `tapDay` runs above the panel, which stays: the add form, or an action run in place,
   * rather than one that leaves (`stacks`).
   */
  dayStacks?(): boolean;
  /**
   * The way on from the panel to the day itself, inside the card (backlog item 772), which ends the
   * panel; undefined where the day is open already or the card has no room for one. `run` is called
   * once the panel has gone, and told whether a key asked for it.
   */
  openDay?(): { readonly name: string; run(keyboard: boolean): void } | undefined;
}

/**
 * What opens above the panel from a press in it tells the panel (backlog item 604): the panel
 * closes it as it closes itself, marks the row it opened from while it is open, and once it has
 * closed, moves focus down the rows where the row it opened from has gone.
 */
export interface DayPanelStack {
  /**
   * Called as the popover opens above the panel.
   *
   * @param close - Closes it, as Back does
   * @returns What to call once it has closed
   */
  opened(close: () => void): () => void;
}

/** What the card hands the day panel, through Home Assistant's `show-dialog`. */
export interface DayPanelParams {
  /** The card that opens it (`utils/open-dialogs.ts`). */
  opener?: Element;
  source: DayPanelSource;
  /** The day, named in full, as the panel opens (`DayPanelSource.title`). */
  title: string;
  /** The "+N more" it opens beside. */
  anchor?: Model.PopoverAnchor;
  /** Whether it is drawn dark, as Home Assistant's dark mode chooses. */
  dark: boolean;
  /** Which answers to the pointer it draws, the card's (`hover_highlight`, `press_animation`). */
  feedback?: PointerFeedback;
  /** The card's language, which its title and rows are written in, as the panel opens. */
  language: string;
  /** Whether this panel needs a live region for to-do outcomes. */
  todoStatus?(): boolean;
  /**
   * Opened for a search's pick hidden behind "+N more": focus starts on the row it rings, where
   * that row is a button, rather than on Close.
   */
  focusRinged?: boolean;
  /** Called once the panel has closed, however it closed. Returns nothing. */
  closed?: () => undefined;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** The panel's width beside "+N more". */
const PANEL_WIDTH = 360;

/** Home Assistant's word for closing, and the English it falls back to for assistive technology. */
const CLOSE = ['ui.common.close', 'Close'] as const;

/** How long after a hold lets go its derived click may still arrive (`_heldRow`). */
const HELD_CLICK_MS = 600;

/** Home Assistant's word for going back, and the English it falls back to. */
const BACK = ['ui.common.back', 'Back'] as const;

/**
 * The rows' class: on the to-do axis, its class and, where the line is drawn, its stem form's
 * beside it (`DayLine.dayRowsClasses`); the source asked nothing more off it.
 *
 * @param source - What the panel draws
 * @returns The class attribute
 */
function rowsClass(source: DayPanelSource): string {
  const axis = !!source.axis?.();
  const line = axis && !!source.dayLine?.();
  const classes = dayRowsClasses(axis, line, line && !!source.tinted?.());
  return classes ? `day-panel-rows ${classes}` : 'day-panel-rows';
}

/** The close button each panel head's own part is drawn before (`beforeClose`). */
const closeAnchors = new WeakMap<Element, Element>();

/**
 * Draws what the card puts in the panel's head, before its close button: on a card with lists,
 * today's overdue count. In a part Lit's `render` keeps there rather than one of the panel's
 * template, which would add a node to every panel, lists or none; until there is something to
 * draw, it adds nothing, as `besideHeader` adds nothing to a Day List.
 */
const beforeClose = directive(
  class extends Directive {
    render(_value: unknown): typeof nothing {
      return nothing;
    }

    update(part: ElementPart, [value]: [unknown]): typeof nothing {
      const head = part.element as HTMLElement;
      let close = closeAnchors.get(head);
      if (!close) {
        if (value === nothing) return nothing;
        close = head.querySelector(':scope > .day-panel-close') ?? undefined;
        if (!close) return nothing;
        closeAnchors.set(head, close);
      }
      render(value, head, { host: part.options?.host, renderBefore: close });
      return nothing;
    }
  },
);

/** The head each panel's back button is drawn before (`beforeHead`). */
const headAnchors = new WeakMap<Element, Element>();

/**
 * Draws a page's back button and the to-do live region before the head, as `beforeClose` draws
 * the head's own part. With neither, it adds no node to the panel.
 */
const beforeHead = directive(
  class extends Directive {
    render(_value: unknown): typeof nothing {
      return nothing;
    }

    update(part: ElementPart, [value]: [unknown]): typeof nothing {
      const panel = part.element as HTMLElement;
      let head = headAnchors.get(panel);
      if (!head) {
        if (value === nothing) return nothing;
        head = panel.querySelector(':scope > .day-panel-head') ?? undefined;
        if (!head) return nothing;
        headAnchors.set(panel, head);
      }
      render(value, panel, { host: part.options?.host, renderBefore: head });
      return nothing;
    }
  },
);

/**
 * A box as a press beside it: its center, and the box.
 *
 * @param rect - The box, in viewport pixels
 * @returns The press
 */
function boxOrigin(rect: DOMRect): Feedback.PressOrigin {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
  };
}

//-----------------------------------------------------------------------------
// ELEMENT
//-----------------------------------------------------------------------------

/**
 * The day panel. Home Assistant's dialog manager creates it, hands it `hass`, calls `showDialog`
 * before attaching it, and calls `closeDialog` for Back; the shell it shares with the event
 * popover opens, places and closes it (`PopoverShell`).
 */
export class DayPanel extends Shell.PopoverShell {
  @state() private _params?: DayPanelParams;
  /** Bumped when the card says what the day lists changed, so the rows are drawn again. */
  @state() private _version = 0;

  private _detach?: () => void;
  /** What the panel hands each source it attaches: a day's, and each page's. */
  private _handle?: DayPanelHandle;
  @state() private _todoStatus: Text | typeof nothing = nothing;
  private _pendingTodoStatus?: { text: string; sayOutside: (text: string) => void };
  /**
   * The pages turned over the day, last on top (`DayPanelHandle.open`): each with the source it
   * covers, the rows' scroll there, its back button, and what lets go of the page itself.
   */
  @state() private _pages: ReadonlyArray<{
    under: DayPanelSource;
    scroll: number;
    back: DayPanelBack;
    detach: () => void;
  }> = [];
  /** What takes focus once the panel has drawn a page turned or turned back. */
  private _pageFocus?: 'back' | DayPanelBack;
  /** The rows' scroll to restore once the panel has drawn the page under one turned back. */
  private _pageScroll?: number;
  /** Whether the emptied day's Show all held focus as this draw began (`_handFocusFromShowAll`). */
  private _showAllHeldFocus = false;
  /** The row pressed, whose action runs once the panel has gone, and whether it was held. */
  private _picked?: {
    target: Activation.EventTapTarget;
    origin: Feedback.PressOrigin;
    gesture: 'tap' | 'hold';
  };
  /** A pointer's press on a row, while it may still become a hold (`_onRowPointerDown`). */
  private _press?: {
    pointerId: number;
    x: number;
    y: number;
    hit: Activation.EventTapHit;
    timer: number;
    held: boolean;
  };
  /** Where the day's tap action runs once the panel has gone, its title having been pressed. */
  private _adding?: Feedback.PressOrigin;

  /** The day to open inside the card once the panel has gone (`_onOpenDay`). */
  private _opensDay?: () => void;
  /** What closes each popover open above the panel from a press in it (`DayPanelStack`). */
  private readonly _stacked = new Set<() => void>();
  /**
   * The row whose details above the panel have closed, while focus may still have to move off it
   * (`_handFocusOn`): its element, its event as search names one (`ringTargetOf`), and where it
   * was among the rows. Named rather than held: every draw of the card builds each row's event
   * anew, so the object a row carries changes while the event it stands for does not.
   */
  private _handOff?: { row: HTMLElement; event: RingTarget | undefined; at: number };
  /** Whether a look at `_handOff` is waiting for its frame (`_settleHandOff`). */
  private _handOffQueued = false;
  /**
   * The row a hold has just run on, and until when, whose derived click picks nothing: the panel
   * stays for a hold that runs above it or in place (backlog item 604), so that click would
   * otherwise run the tap as well.
   */
  private _heldRow?: { element: EventTarget; until: number };
  /** Watches the rows' titles and times while they are fitted (`_syncTitleFits`). */
  private _titleWatch?: ResizeObserver;
  /** The fit asked for on the next frame, if one is. */
  private _titleFitFrame: number | null = null;
  /** Stops listening for fonts loading, while the rows' titles are fitted. */
  private _titleFontsCleanup?: () => void;

  protected readonly _logName = 'Day panel';

  protected readonly _panelWidth = PANEL_WIDTH;

  protected get _opener(): Element | undefined {
    return this._params?.opener;
  }

  protected get _anchor(): Model.PopoverAnchor | undefined {
    return this._params?.anchor;
  }

  protected get _feedback(): PointerFeedback {
    return this._params?.feedback ?? FULL_FEEDBACK;
  }

  /** Drops what the panel showed, and runs the action of the row pressed, after it has gone. */
  protected _clear(): void {
    this._stopTitleFits();
    this._closeStacked();
    this._dropPages();
    const detach = this._detach;
    const source = this._params?.source;
    const picked = this._picked;
    const adding = this._adding;
    const opensDay = this._opensDay;
    this._opensDay = undefined;
    this._detach = undefined;
    this._params = undefined;
    this._handle = undefined;
    this._todoStatus = nothing;
    const pending = this._pendingTodoStatus;
    this._pendingTodoStatus = undefined;
    this._picked = undefined;
    this._adding = undefined;
    detach?.();
    pending?.sayOutside(pending.text);
    // After the dialog manager has heard the panel close, so the popover a details action opens
    // is the dialog it opens next, and focus goes back to "+N more" when that one closes.
    if (source && picked) {
      setTimeout(() => source.activate(picked.target, picked.origin, picked.gesture));
    }
    if (source && adding) setTimeout(() => source.tapDay?.(adding));
    if (opensDay) setTimeout(opensDay);
  }

  //---------------------------------------------------------------------------
  // HOME ASSISTANT'S DIALOG CONTRACT
  //---------------------------------------------------------------------------

  /**
   * Opens the panel on a day. Called before the element is attached, so the modal opens once it
   * is (`updated`).
   *
   * @param params - What the card handed over
   */
  public showDialog(params: DayPanelParams): void {
    // Opened again while still playing its way out: gone at once, so it opens afresh. Whatever
    // was pressed in it then is dropped, since another day is what was asked for now.
    if (this._closing) {
      this._picked = undefined;
      this._adding = undefined;
      this._opensDay = undefined;
      this._closeNow();
    }
    this._closeStacked();
    this._dropPages();
    this._detach?.();
    this._params = params;
    this._onClosed = params.closed;
    this._picked = undefined;
    this._adding = undefined;
    this._place = undefined;
    this._maxHeight = undefined;
    this._todoStatus = nothing;
    const handle: DayPanelHandle = {
      changed: () => {
        this._version += 1;
      },
      close: () => this._close(),
      root: () => (this.renderRoot as ShadowRoot | undefined) ?? null,
      announce: (text, sayOutside) => {
        if (this._handle !== handle || !this.isConnected || !this._dialog?.open) {
          sayOutside(text);
        } else if (this._closing) {
          const pending = this._pendingTodoStatus;
          this._pendingTodoStatus = pending
            ? { ...pending, text: `${pending.text} ${text}` }
            : { text, sayOutside };
        } else {
          this._todoStatus = document.createTextNode(text);
        }
      },
      open: (source, back) => this._openPage(source, back),
      back: () => {
        const turned = this._turnBack();
        if (turned) this.requestUpdate();
        return turned;
      },
    };
    this._handle = handle;
    this._detach = params.source.attach(handle);
    this._wantOpen = true;
    this.requestUpdate();
  }

  /**
   * Closes the panel for Home Assistant's Back, or turns back the page on top of it. Back has taken
   * the panel's history entry by the time it asks, and Home Assistant puts none back for a dialog
   * that stays open, so a turned page puts it back as Home Assistant does when a dialog opens: the
   * next Back closes the panel rather than leaving the dashboard. Asked before it navigates, with
   * the entry still there, the panel closes, pages and all.
   *
   * @returns False where a page was turned back, which keeps the panel open; else true
   */
  public closeDialog(): boolean {
    if (this._pages.length && window.history.state?.opensDialog && this._turnBack()) {
      window.history.pushState({ dialog: this.localName }, '');
      return false;
    }
    this._close();
    return true;
  }

  //---------------------------------------------------------------------------
  // PAGES
  //---------------------------------------------------------------------------

  /**
   * Turns the panel's body to a page over the source it draws (`DayPanelHandle.open`), focus on its
   * back button once drawn, its rows from their top.
   *
   * @param source - The page
   * @param back - Its back button
   */
  private _openPage(source: DayPanelSource, back: DayPanelBack): void {
    const params = this._params;
    if (!params || this._closing || !this._handle) return;
    const rows = this.renderRoot?.querySelector<HTMLElement>('.day-panel-rows');
    const detach = source.attach(this._handle);
    this._pages = [
      ...this._pages,
      { under: params.source, scroll: rows?.scrollTop ?? 0, back, detach },
    ];
    this._params = { ...params, source };
    this._pageFocus = 'back';
    this._pageScroll = 0;
  }

  /**
   * Turns back the page on top, to the source under it, its rows' scroll as it was, focus on
   * what the page's back button names, else Close.
   *
   * @returns Whether there was a page to turn back
   */
  private _turnBack(): boolean {
    const params = this._params;
    const page = this._pages[this._pages.length - 1];
    if (!params || !page || this._closing) return false;
    this._pages = this._pages.slice(0, -1);
    this._params = { ...params, source: page.under };
    this._pageFocus = page.back;
    this._pageScroll = page.scroll;
    page.detach();
    return true;
  }

  /** Lets go of every page, last first, as the panel closes or opens afresh. */
  private _dropPages(): void {
    const pages = this._pages;
    this._pages = [];
    this._pageFocus = undefined;
    this._pageScroll = undefined;
    for (const page of [...pages].reverse()) page.detach();
  }

  /** Puts focus and the rows' scroll where a page turned, or turned back, leaves them. */
  private _settlePage(): void {
    const focus = this._pageFocus;
    const scroll = this._pageScroll;
    this._pageFocus = undefined;
    this._pageScroll = undefined;
    const rows = this.renderRoot?.querySelector<HTMLElement>('.day-panel-rows');
    if (rows && scroll !== undefined) rows.scrollTop = scroll;
    if (!focus || !this._dialog?.open) return;
    const target =
      focus === 'back'
        ? this.renderRoot.querySelector<HTMLElement>('.day-panel-back')
        : (focus.refocus() ?? this.renderRoot.querySelector<HTMLElement>('.day-panel-close'));
    target?.focus({ preventScroll: true });
  }

  /** Closes the panel, once, playing its way out. */
  private _close(): void {
    if (this._closing || !this._params) return;
    this._closeStacked();
    this._finish();
  }

  protected override _dismiss(): boolean {
    this._close();
    return true;
  }

  //---------------------------------------------------------------------------
  // ABOVE THE PANEL
  //---------------------------------------------------------------------------

  /**
   * What a popover opened above the panel from a row, or from its title, tells the panel
   * (`DayPanelStack`): the row is marked with the hover wash while it is open, and once it has
   * closed, focus that found nowhere to go back to moves down the rows from where the row was, as a
   * to-do's does (spec §13.3): to the row now in its place, the one before it, then Close.
   *
   * @param row - The row pressed, or the title
   * @returns What the card hands the popover
   */
  private _stackFrom(row: HTMLElement): DayPanelStack {
    return {
      opened: (close) => {
        const rows = this._eventRows();
        const at = rows.indexOf(row);
        this._handOff = undefined;
        this._stacked.add(close);
        if (at >= 0) row.toggleAttribute('data-stacked', true);
        let done = false;
        return () => {
          if (done) return;
          done = true;
          this._stacked.delete(close);
          row.removeAttribute('data-stacked');
          if (at >= 0) this._handFocusOn(row, at);
        };
      },
    };
  }

  /** The rows' events that answer a press, in order. */
  private _eventRows(): HTMLElement[] {
    const rows = this.renderRoot?.querySelector('.day-panel-rows');
    return rows
      ? [...rows.querySelectorAll<HTMLElement>('.event-button')].filter((row) =>
          Activation.tapTargetOn(row),
        )
      : [];
  }

  /**
   * Once a popover above the panel has closed, keeps watch on the row it opened from for as long as
   * focus may have to move off it: until the row leaves, deleted or moved to another day, or focus
   * goes somewhere of the viewer's choosing. A write's refresh can draw the panel well after its
   * details have closed and Home Assistant has put focus back on the row, which then leaves with
   * focus in it; so the panel looks again each time it draws (`updated`), not once.
   *
   * @param row - The row pressed
   * @param at - Where it was among the rows
   */
  private _handFocusOn(row: HTMLElement, at: number): void {
    const target = Activation.tapTargetOn(row);
    this._handOff = { row, event: target && ringTargetOf(target.event), at };
    this._queueHandOff();
  }

  /**
   * Looks at the row being watched (`_handOff`) after the next frame and a task, the time Home
   * Assistant takes to put focus back where it was once a dialog has closed: focus moved before
   * that would be taken off again.
   */
  private _queueHandOff(): void {
    if (!this._handOff || this._handOffQueued) return;
    this._handOffQueued = true;
    requestAnimationFrame(() =>
      setTimeout(() => {
        this._handOffQueued = false;
        this._settleHandOff();
      }),
    );
  }

  /**
   * Moves focus down the rows where the row being watched has left with focus in it, or where
   * closing its details found nowhere to put focus back: to the row now in its place, the one
   * before it, then Close. Keeps watching while the row is still there with focus on it or nowhere,
   * and stops once focus is elsewhere, the row has left, or Lit has drawn another event in its
   * element, which is then the row in its place.
   */
  private _settleHandOff(): void {
    const watched = this._handOff;
    if (!watched) return;
    if (!this._dialog?.open || this._closing) {
      this._handOff = undefined;
      return;
    }
    const { row, event, at } = watched;
    const active = deepActiveElement();
    const nowhere =
      !active ||
      active === document.body ||
      active === this ||
      active.localName === 'dialog' ||
      !active.isConnected;
    if (row.isConnected) {
      const now = Activation.tapTargetOn(row);
      const same = !!event && !!now && isRingTarget(now.event, event);
      if (!same || (active !== row && !nowhere)) this._handOff = undefined;
      return;
    }
    this._handOff = undefined;
    if (!nowhere) return;
    const rows = this._eventRows();
    const next =
      rows[at] ?? rows[at - 1] ?? this.renderRoot.querySelector<HTMLElement>('.day-panel-close');
    next?.focus({ preventScroll: true });
  }

  /** Closes every popover open above the panel, as Back closes it, and stops watching its row. */
  private _closeStacked(): void {
    for (const close of [...this._stacked]) close();
    this._stacked.clear();
    this._handOff = undefined;
  }

  /**
   * Puts focus where the panel starts: on Close, or on the row a search rang where it was opened
   * for one and the row is a button, scrolled into the rows' view.
   */
  protected _focusStart(): void {
    // An event's row is its button; a to-do's ring is its cell's, its details its body's.
    const ringed = this._params?.focusRinged
      ? this.renderRoot.querySelector<HTMLElement>(
          '.day-panel-rows .search-ring [role="button"][tabindex], .day-panel-rows .todo-search-ring .todo-body',
        )
      : null;
    if (!ringed || !this._dialog?.open) {
      super._focusStart();
      return;
    }
    ringed.focus({ preventScroll: true });
    ringed.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  //---------------------------------------------------------------------------
  // TITLES BESIDE THEIR TIMES
  //---------------------------------------------------------------------------

  protected override get _spokenLanguage(): string {
    return this._params?.source.language?.() ?? this._params?.language ?? '';
  }

  protected willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this._showAllHeldFocus =
      this.shadowRoot?.activeElement?.matches('.calendars-hidden-show') === true;
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    Activation.sayHoldKeys(this.renderRoot, this._params?.source.holdsBeside?.() === true);
    this._syncTitleFits();
    this._handFocusFromShowAll();
    if (this._pageFocus !== undefined || this._pageScroll !== undefined) this._settlePage();
    // A row drawn away with focus in it, its details closed before the write's refresh drew it.
    this._queueHandOff();
  }

  /**
   * Gives focus somewhere to go where Show all held it and went with the rows it brought back: the
   * first of them, else Close (backlog item 782).
   */
  private _handFocusFromShowAll(): void {
    if (!this._showAllHeldFocus || this.shadowRoot?.activeElement) return;
    const rows = this.renderRoot.querySelector('.day-panel-rows');
    const target =
      rows?.querySelector<HTMLElement>('[role="button"], button, a[href]') ??
      this.renderRoot.querySelector<HTMLElement>('.day-panel-close');
    target?.focus({ preventScroll: true });
  }

  /**
   * Places the panel beside its press once its rows are fitted, at the height it is drawn at.
   * Unfitted, a title wraps under a time it has no room beside, so the panel measures taller
   * than it draws, and keeps the top it was placed at as it shrinks: above its "+N more" rather
   * than beside it, where the popover of a row pressed in it then opens.
   *
   * @param room - The part of the screen in sight
   * @param width - The screen's width
   */
  protected _placeBeside(room: Shell.Room, width: number): void {
    this._fitTitles();
    super._placeBeside(room, width);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopTitleFits();
    this._endPress();
  }

  /**
   * Fits each row's time beside its title after every render, as the card fits its own rows:
   * sized to the time, cut at `title_max_lines`, a cut inside a word without its hyphen, and the
   * labels of a title kept to one line on that line. Then again on the next frame whenever a title,
   * a time or the rows change size, as placing the panel or a sheet does, and once fonts load.
   * Measuring a row again leaves it exactly as it was, so nothing here resizes the panel twice.
   */
  private _syncTitleFits(): void {
    this._stopTitleFits();
    const source = this._params?.source;
    const rows = this.renderRoot?.querySelector<HTMLElement>('.day-panel-rows');
    if (!source || !rows || !this.isConnected) return;
    const fit = source.titleFit();
    const wrapping = Array.from(rows.querySelectorAll<HTMLElement>('.summary-row.title-wrap'));
    const oneLine = fit.oneLine
      ? Array.from(rows.querySelectorAll<HTMLElement>('.event-title.title-scrollable'))
      : [];
    if (!wrapping.length && !fit.capped && !oneLine.length) return;
    this._fitTitles();

    if (typeof ResizeObserver !== 'undefined') {
      const watch = new ResizeObserver(() => this._scheduleTitleFits());
      this._titleWatch = watch;
      watch.observe(rows);
      wrapping.forEach((row) =>
        row
          .querySelectorAll<HTMLElement>(':scope > .summary, :scope > .title-aside')
          .forEach((part) => watch.observe(part)),
      );
    }
    const fonts = document.fonts;
    if (fonts) {
      let active = true;
      const onFonts = (): void => {
        if (active) this._scheduleTitleFits();
      };
      void fonts.ready.then(onFonts);
      fonts.addEventListener?.('loadingdone', onFonts);
      this._titleFontsCleanup = () => {
        active = false;
        fonts.removeEventListener?.('loadingdone', onFonts);
      };
    }
  }

  /** Measures every row's title and time at once, then writes what it measured. */
  private _fitTitles(): void {
    const source = this._params?.source;
    const rows = this.renderRoot?.querySelector<HTMLElement>('.day-panel-rows');
    if (!source || !rows) return;
    const fit = source.titleFit();
    rows
      .querySelectorAll<HTMLElement>(`[${TitleFit.TITLE_UNHYPHENATED}]`)
      .forEach((summary) => summary.removeAttribute(TitleFit.TITLE_UNHYPHENATED));
    TitleFit.fitTitlesBesideTime(
      rows.querySelectorAll<HTMLElement>('.summary-row.title-wrap'),
      fit.cutLines,
    );
    if (fit.capped) {
      TitleFit.unhyphenateTitleCuts(
        rows.querySelectorAll<HTMLElement>('.summary:not(.summary-scroll)'),
      );
    }
    if (fit.oneLine) {
      reserveScrollingLabelWidths(
        rows.querySelectorAll<HTMLElement>('.event-title.title-scrollable'),
      );
    }
  }

  /** Fits again on the next frame, once a resize or a font load has settled. */
  private _scheduleTitleFits(): void {
    if (this._titleFitFrame !== null) cancelAnimationFrame(this._titleFitFrame);
    this._titleFitFrame = requestAnimationFrame(() => {
      this._titleFitFrame = null;
      if (this.isConnected) this._fitTitles();
    });
  }

  /** Stops watching the rows, leaving every fit in place. */
  private _stopTitleFits(): void {
    this._titleWatch?.disconnect();
    this._titleWatch = undefined;
    this._titleFontsCleanup?.();
    this._titleFontsCleanup = undefined;
    if (this._titleFitFrame !== null) {
      cancelAnimationFrame(this._titleFitFrame);
      this._titleFitFrame = null;
    }
  }

  //---------------------------------------------------------------------------
  // ROWS
  //---------------------------------------------------------------------------

  /**
   * The row an input event is on, as a button of its own: a press on a link in it is the link's.
   *
   * @param ev - A click or a key in the rows
   * @returns The row's button and its event, or undefined
   */
  private _rowAt(ev: Event): Activation.EventTapHit | undefined {
    const path = ev.composedPath();
    const link = path.findIndex(
      (node) => node instanceof Element && node.classList.contains(Activation.ROW_LINK_CLASS),
    );
    const hit = Activation.findEventTap(path, ev.currentTarget);
    if (!hit) return undefined;
    return link >= 0 && link < path.indexOf(hit.element) ? undefined : hit;
  }

  /**
   * Picks a row: the panel closes, and its event's action runs once the panel has gone, opening
   * where the panel opened, from its "+N more" or its day's cell, rather than beside a row that is
   * no longer there. Without the pointer that opened the panel: a popover reads that as its own
   * opening press, whose touch may still send it events (`EventPopover`), and the row's click,
   * which opens this one, has none left to send.
   *
   * @param hit - The row's button and its event
   * @param gesture - Whether the row was tapped or held
   */
  private _pick(hit: Activation.EventTapHit, gesture: 'tap' | 'hold' = 'tap'): void {
    if (this._closing || !this._params) return;
    const source = this._params.source;
    const row = hit.element as HTMLElement;
    if (source.stacks?.(hit.target, gesture)) {
      // Beside the row as a whole, its accent bar included, as a to-do's opens (`detailsBox`);
      // centered where none of the row is in sight.
      const box = Feedback.detailsBox(row);
      source.activate(
        hit.target,
        box && { ...boxOrigin(row.getBoundingClientRect()), ...box },
        gesture,
        this._stackFrom(row),
      );
      return;
    }
    this._picked = {
      target: hit.target,
      origin: this._whereOpened(hit.element as Element),
      gesture,
    };
    this._close();
  }

  /**
   * Where the panel opened, for what runs once it has gone to open in its place, without the
   * pointer that opened it (`_pick`), in client coordinates as they are now (`_anchorNow`).
   *
   * @param pressed - What was pressed in the panel, where it opened beside nothing
   * @returns The press
   */
  private _whereOpened(pressed: Element): Feedback.PressOrigin {
    const anchor = this._anchorNow();
    return anchor
      ? { x: anchor.x, y: anchor.y, rect: anchor.rect, below: anchor.below }
      : boxOrigin(pressed.getBoundingClientRect());
  }

  /**
   * The title pressed while a tap on a day adds: the panel closes, and an event is added on its day
   * once it has gone, opening where the panel opened, as a row's popover does (`_pick`).
   *
   * @param ev - The title's click, from a press, Enter or Space
   */
  private readonly _onAdd = (ev: MouseEvent): void => {
    if (this._closing || !this._params) return;
    const source = this._params.source;
    const title = ev.currentTarget as HTMLElement;
    if (source.dayStacks?.()) {
      source.tapDay?.(boxOrigin(title.getBoundingClientRect()), this._stackFrom(title));
      return;
    }
    this._adding = this._whereOpened(title);
    this._close();
  };

  /** Open Day: the panel goes, and the day opens inside the card. */
  private readonly _onOpenDay = (ev: MouseEvent): void => {
    const day = this._params?.source.openDay?.();
    if (this._closing || !day) return;
    const keyboard = ev.detail === 0;
    this._opensDay = () => day.run(keyboard);
    this._close();
  };

  private readonly _onRowClick = (ev: MouseEvent): void => {
    const hit = this._rowAt(ev);
    if (!hit) return;
    ev.preventDefault();
    // The click a held press derives picks nothing: it finds the panel closing for the hold, or
    // the row the hold has just run on.
    const held = this._heldRow;
    this._heldRow = undefined;
    if (held && held.element === hit.element && Date.now() <= held.until) return;
    this._pick(hit);
  };

  /**
   * A pointer's press on a row's button, where a hold on it runs anything: held still for as long
   * as the card waits for a hold, it is a hold, which its pointer-up picks (`_onRowPointerUp`).
   * Its primary button only, as on the card.
   */
  private readonly _onRowPointerDown = (ev: PointerEvent): void => {
    this._endPress();
    if (ev.isPrimary === false || (typeof ev.button === 'number' && ev.button !== 0)) return;
    if (this._closing || !this._params?.source.holds?.()) return;
    const hit = this._rowAt(ev);
    if (!hit) return;
    const press = {
      pointerId: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      hit,
      held: false,
      timer: window.setTimeout(() => {
        press.held = true;
      }, Constants.TIMING.HOLD_THRESHOLD),
    };
    this._press = press;
  };

  /** A press that moves, as a finger scrolling the rows does, is no hold. */
  private readonly _onRowPointerMove = (ev: PointerEvent): void => {
    const press = this._press;
    if (!press || press.held || ev.pointerId !== press.pointerId) return;
    if (
      Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > Constants.UI.POINTER_MOVE_TOLERANCE
    ) {
      this._endPress();
    }
  };

  /** A held press picks its row as a hold as it lets go; any other is left to its click. */
  private readonly _onRowPointerUp = (ev: PointerEvent): void => {
    const press = this._press;
    if (!press || ev.pointerId !== press.pointerId) return;
    this._endPress();
    if (!press.held) return;
    this._heldRow = { element: press.hit.element, until: Date.now() + HELD_CLICK_MS };
    this._pick(press.hit, 'hold');
  };

  /** Forgets the press on a row, if one is under way. */
  private _endPress(): void {
    if (this._press) clearTimeout(this._press.timer);
    this._press = undefined;
  }

  private readonly _onRowPointerCancel = (ev: PointerEvent): void => {
    if (ev.pointerId === this._press?.pointerId) this._endPress();
  };

  /**
   * Enter and Space on a row's button press it, as on a native button; Shift+Enter holds it, where a
   * hold runs anything.
   */
  private readonly _onRowKey = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    if (ev.repeat || ev.isComposing) return;
    const hit = this._rowAt(ev);
    if (!hit || ev.composedPath()[0] !== hit.element) return;
    ev.preventDefault();
    const held = ev.key === 'Enter' && ev.shiftKey && this._params?.source.holds?.();
    this._pick(hit, held ? 'hold' : 'tap');
  };

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  /**
   * One of Home Assistant's strings, or the English for assistive technology where it has none.
   *
   * @param key - The string's key
   * @param fallback - The English
   * @returns The words
   */
  private _named(key: string, fallback: string): string {
    const value = this.hass?.localize?.(key);
    return value && value !== key ? value : fallback;
  }

  /**
   * The panel's title, under it the day in the card's second calendar on a line of its own, for a
   * card that sets `secondary_calendar`. For any other card it is the title it was handed, the very
   * value the binding had before the option existed. Its styles are its own, so the panel's
   * stylesheet is the same with the option set or not. A Hebrew date drawn in letters is read in
   * digits.
   *
   * @param title - The day, or the add button around it
   * @param params - What the card handed the panel
   * @param language - The card's language
   * @returns What the title draws
   */
  private _withSecondaryLine(
    title: TemplateResult,
    params: DayPanelParams,
    language: string,
  ): TemplateResult {
    const secondary = params.source.secondary?.();
    if (!secondary) return title;
    const hidden = {
      position: 'absolute',
      width: '1px',
      height: '1px',
      margin: '-1px',
      padding: '0',
      overflow: 'hidden',
      'clip-path': 'inset(50%)',
      'white-space': 'nowrap',
      border: '0',
    };
    return html`${title}<span
        class="day-panel-secondary"
        lang=${language}
        style=${styleMap({
          display: 'block',
          'margin-top': '2px',
          'font-size': '0.8em',
          'font-weight': '400',
          color: 'var(--secondary-text-color)',
        })}
        >${
          secondary.spoken === undefined
            ? secondary.text
            : html`<span aria-hidden="true">${secondary.text}</span
                ><span style=${styleMap(hidden)}>${secondary.spoken}</span>`
        }</span
      >`;
  }

  protected render(): TemplateResult {
    const params = this._params;
    if (!params) return html`<dialog></dialog>`;
    // Read so a change the card reports draws the rows again.
    void this._version;

    const place = this._place;
    const panelStyle = [
      this._roomStyle,
      place?.arrow ? `transform-origin:${Shell.arrowPoint(place.arrow)}` : '',
    ]
      .filter((part) => part !== '')
      .join(';');
    const close = this._named(...CLOSE);
    const dayButton = params.source.dayButton?.();
    const page = this._pages[this._pages.length - 1];
    const openDay = params.source.openDay?.();
    // Marked with the card's language, which may not be the page's; the add button around it is
    // named in Home Assistant's.
    const language = params.source.language?.() ?? params.language;
    const day = html`<span id="day-panel-day" lang=${language}
      >${params.source.title?.() ?? params.title}</span
    >`;
    // The card's custom properties reach the rows alone, read once for both; the title washes as
    // the rows do, so it takes the card's hover and press colors they mix and the shares a dark
    // theme writes (backlog item 732), and a sidebar block's peek the color its title's ink is mixed
    // from (backlog item 559), unset for a day.
    const card = params.source.styles();
    const headStyle = Object.fromEntries(
      Object.entries(card).filter(
        ([property]) =>
          /^--ha-ripple-(hover|pressed)-color$/.test(property) ||
          property === '--calendar-card-todo-ring' ||
          /^--calendar-card-(wash|disc)-(hover|pressed)-share$/.test(property),
      ),
    );
    const back = page
      ? html`<button
          type="button"
          class="day-panel-back"
          aria-label=${`${this._named(...BACK)}, ${page.back.label}`}
          @click=${() => this._turnBack()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d=${mdiChevronLeft}></path></svg
          ><span lang=${params.language}>${page.back.label}</span>
        </button>`
      : nothing;
    const before = params.todoStatus?.()
      ? [html`<span class="day-panel-todo-status" role="status">${this._todoStatus}</span>`, back]
      : back;

    return html`
      <dialog
        class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${this._lifted ? ' lifted' : ''}"
        ?data-placed=${this._sheet || !!place}
        style=${Shell.placedStyle(this._sheet, place, this._lift)}
        aria-labelledby="day-panel-day"
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @keydown=${this._keepKeys}
      >
        <div
          class="panel day-panel"
          style=${panelStyle}
          ?inert=${this._closing}
          ${beforeHead(before)}
        >
          ${Shell.renderGrabber(this._sheet)}
          <div
            class="day-panel-head"
            data-sheet-drag
            style=${styleMap(headStyle)}
            ${beforeClose(params.source.head?.() ?? nothing)}
          >
            <h2
              class="day-panel-title"
              id="day-panel-title"
              style=${styleMap({ color: params.source.titleColor?.() })}
            >
              ${this._withSecondaryLine(
                dayButton
                  ? html`<button
                      type="button"
                      class="day-panel-add"
                      aria-label=${dayButton.label ?? nothing}
                      aria-describedby=${dayButton.label ? 'day-panel-day' : nothing}
                      @click=${this._onAdd}
                    >
                      ${day}
                    </button>`
                  : day,
                params,
                language,
              )}
            </h2>
            <button
              type="button"
              class="day-panel-close"
              autofocus
              aria-label=${close}
              title=${close}
              @click=${() => this._close()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d=${mdiClose}></path>
              </svg>
            </button>
          </div>
          <div
            class=${rowsClass(params.source)}
            tabindex=${params.source.scrollRowsWithKeys?.() ? '0' : nothing}
            lang=${language}
            style=${styleMap(card)}
            @click=${this._onRowClick}
            @keydown=${this._onRowKey}
            @pointerdown=${this._onRowPointerDown}
            @pointermove=${this._onRowPointerMove}
            @pointerup=${this._onRowPointerUp}
            @pointercancel=${this._onRowPointerCancel}
            ${fadeEdges({ axis: 'y', says: 'dialog' })}
          >
            ${params.source.rows()}
          </div>
          ${
            openDay
              ? html`<button type="button" class="day-panel-open" @click=${this._onOpenDay}>
                  <span lang=${language}>${openDay.name}</span
                  ><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d=${mdiChevronRight}></path>
                  </svg>
                </button>`
              : nothing
          }
        </div>
        ${Shell.renderBeak(place?.arrow)}
      </dialog>
    `;
  }

  //---------------------------------------------------------------------------
  // INPUT
  //---------------------------------------------------------------------------

  /** Escape, wherever focus is in the panel, turns back a page, else closes it. */
  private readonly _onCancel = (ev: Event): void => {
    ev.preventDefault();
    if (!this._turnBack()) this._close();
  };

  /** When the panel came up under a press, or was last pressed as soon after one. */
  private _pressedAt = 0;

  /** Lets the next click through again, where a double tap's was to be refused. */
  private _allowClick?: () => void;

  /**
   * Where a press begins: on the backdrop, it may close the panel (`_onClick`). One that begins as the
   * panel comes up is the next tap of a double tap on a day or a "+N more", and so is one as soon
   * after that: its click reaches nothing, or it would open whichever event came up under the finger.
   */
  private readonly _onPointerDown = (ev: PointerEvent): void => {
    this._backdropDown = ev.target === this._dialog;
    this._allowClick?.();
    const dialog = this._dialog;
    const now = Date.now();
    const last = Math.max(this._openedAt, this._pressedAt);
    if (!dialog || now - last >= Constants.TIMING.DOUBLE_PRESS) return;
    this._pressedAt = now;
    const refuse = (click: MouseEvent): void => {
      // Assistive technology's click counts no press, and is one of its own.
      if (click.detail === 0) return;
      click.preventDefault();
      click.stopPropagation();
      this._allowClick?.();
    };
    this._allowClick = () => {
      dialog.removeEventListener('click', refuse, true);
      this._allowClick = undefined;
    };
    dialog.addEventListener('click', refuse, true);
  };

  /** A press that starts and ends outside the panel closes it. */
  private readonly _onClick = (ev: MouseEvent): void => {
    if (this._isBackdropPress(ev)) this._close();
  };

  /*
   * The card's own stylesheet comes after the shell's, so a row reads here as in the card, and
   * the panel's own rules come last. The card's sets its host as a block as tall as its slot,
   * which a dialog's host must not be.
   */
  static styles = [
    Shell.shellStyles,
    Shell.cellStyles,
    cardStyles,
    css`
      :host {
        display: inline;
        height: auto;
      }
      .panel.day-panel {
        width: 360px;
        gap: 10px;
        overflow: hidden;
      }
      .sheet .panel.day-panel {
        width: 100%;
      }
      .day-panel-head {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .day-panel-title {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: 15px;
        font-weight: 600;
        line-height: 1.3;
        color: var(--text);
      }
      /* While a tap on a day runs something, the title is a button that runs it on the day, as the
         narrow month's day name is: the title as it is, with the name's washes, which are the
         rows' under it too (backlog item 558). Without color-mix() the wash's gray stands in. */
      .day-panel-add {
        display: block;
        width: 100%;
        margin: -4px -6px;
        padding: 4px 6px;
        border: 0;
        border-radius: 6px;
        background: none;
        font: inherit;
        color: inherit;
        text-align: start;
        cursor: pointer;
        box-sizing: content-box;
      }
      @media (hover: hover) {
        .day-panel-add:hover {
          background-color: ${EVENT_WASH_HOVER};
        }
      }
      .day-panel-add:active {
        background-color: ${EVENT_WASH_PRESSED};
      }
      @supports not (color: color-mix(in srgb, red, blue)) {
        @media (hover: hover) {
          .day-panel-add:hover {
            background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
          }
        }
        .day-panel-add:active {
          background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
        }
      }
      /* The row whose popover is open above the panel, in its hover wash (backlog item 604). */
      .event-button[data-stacked]::before {
        background-color: ${EVENT_WASH_HOVER};
      }
      @supports not (color: color-mix(in srgb, red, blue)) {
        .event-button[data-stacked]::before {
          background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
        }
      }
      .day-panel-close {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: var(--button);
        color: var(--text);
        cursor: pointer;
      }
      /* Close answers as the popover's buttons do, the accent's wash over its fill. */
      @media (hover: hover) {
        .day-panel-close:hover {
          background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
        }
      }
      .day-panel-close:active {
        background-image: linear-gradient(var(--press-wash), var(--press-wash));
      }
      /* The title's and Open Day's washes fade as the card's do, and in forced colors they and Close
         outline their hover and press as the card's controls do (HOVER MOTION in the card's stylesheet,
         backlog item 732). Close's step is a gradient, which cannot fade. */
      .day-panel-add,
      .day-panel-open {
        transition-property: background-color, box-shadow;
        transition-duration: var(--calendar-card-motion-out, 15ms);
        transition-timing-function: linear;
      }
      @media (hover: hover) {
        .day-panel-add:hover,
        .day-panel-open:hover {
          transition-duration: var(--calendar-card-motion-in, 15ms);
        }
      }
      .day-panel-add:active,
      .day-panel-open:active {
        transition-duration: var(--calendar-card-motion-press, 15ms);
      }
      @media (forced-colors: active) {
        @media (hover: hover) {
          .day-panel-add:hover:not(:focus-visible),
          .day-panel-close:hover:not(:focus-visible),
          .day-panel-open:hover:not(:focus-visible) {
            outline: 1px dashed Highlight;
            outline-offset: -1px;
          }
        }
        .day-panel-add:active:not(:focus-visible),
        .day-panel-close:active:not(:focus-visible),
        .day-panel-open:active:not(:focus-visible) {
          outline: 3px double Highlight;
          outline-offset: -3px;
        }
      }
      .day-panel-close svg {
        width: 16px;
        height: 16px;
        fill: currentColor;
      }
      /* The rows are the card's, in the card's font and colors, on the panel's glass. */
      .day-panel-rows {
        flex: 0 1 auto;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, inherit));
        color: var(--primary-text-color);
      }
      .day-panel-rows .month-day-table {
        margin: 0;
      }
      /* The way on to the day, last in the panel, under a rule that stays put as the rows scroll. */
      .day-panel-open {
        display: flex;
        flex: none;
        align-items: center;
        gap: 2px;
        min-height: 44px;
        margin: 0 -6px -8px;
        padding: 0 6px;
        border: 0;
        border-top: 1px solid var(--divider-color);
        background: none;
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        color: ${DAY_LINK_INK};
        text-align: start;
        cursor: pointer;
      }
      .day-panel-open svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
      }
      .day-panel-open:dir(rtl) svg {
        transform: scaleX(-1);
      }
      @media (hover: hover) {
        .day-panel-open:hover {
          background-color: ${EVENT_WASH_HOVER};
        }
      }
      .day-panel-open:active {
        background-color: ${EVENT_WASH_PRESSED};
      }
    `,
  ];
}

if (!customElements.get(DAY_PANEL_TAG)) {
  customElements.define(DAY_PANEL_TAG, DayPanel);
}
