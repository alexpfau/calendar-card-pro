/**
 * The toolbar's view switcher: what it offers, which entry it marks, and what a press on one does.
 * The toolbar draws it (`toolbar.ts`), in words, as pictograms or folded into a button.
 */

import type { MonthController } from './month-controller';
import type { PagesController } from './pages-controller';
import type { ReadingRow } from './reading-place';
import * as Toolbar from './toolbar';
import * as Config from '../config/config';
import type * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import { LAYOUT_OF, type PickableMode } from '../config/v8/modes';
import type { Layout, View } from '../config/v8/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import * as Logger from '../utils/logger';
import type { SwitchSide } from '../utils/switch-motion';

/** What the switcher asks of the card. */
export interface SwitcherHost {
  config(): Types.Config;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  fitConfig(): Types.Config;
  focusedInCard(): Element | null;
  headerToolbar(): Toolbar.HeaderToolbar;
  /**
   * The place read (`ReadingPlace`): noted before the days are drawn another way, and then aimed. A day
   * open over the view goes before what is read behind it.
   */
  holdPlace(opened?: Date): ReadingRow | null;
  /** The day Grid's days are on their way to (`GridRun.dayAhead`). */
  gridDayAhead(): Date | null;
  aimPlace(): void;
  /** Has the layout asked for stand where it stood last (`ReadingPlace.standAgain`). */
  goBackToPlace(): boolean;
  /** Opens the page on a day read, where the one asked for would leave it out. */
  keepDayRead(day: string | null): void;
  /** Opens the view about to be drawn on what is read. */
  openOnRead(read: ReadingRow): void;
  isBeingEdited(): boolean;
  isHidden(): boolean;
  /** The day opened over the view, or null (`opened-day.ts`), and the ways back from it. */
  dayAsked(): Date | null;
  leaveDay(): void;
  /** Ends it for another view, which opens at it. */
  carryOpenedDay(day: Date): void;
  /** Whether Month is visited out of Year (`opened-month.ts`), the way back, and its end. */
  monthVisited(): boolean;
  leaveMonth(): void;
  forgetMonth(): void;
  /** The layout the dashboard draws and its day columns, whatever editing shows. */
  layoutDrawn(): ViewConfig.ColumnFit;
  setLayoutDrawn(fit: ViewConfig.ColumnFit): void;
  /** Whether this viewer's conditions leave them a list. */
  listsShown(): boolean;
  /** Remembers the layout picked, where the card remembers anything. */
  keepView(view: Types.EffectiveView): void;
  measuredWidthPx(): number | null;
  /**
   * What is on screen beside the layout: the mode as the menu marks it (`ModesController.modeDrawn`) and
   * whether the lists stand beside it. A mode that closes them has its room only once it is drawn.
   */
  drawnIn(): string;
  /**
   * Notes which of a layout's modes a view is, or was picked as, for the way back to it, and says
   * whether that changed.
   */
  noteView(view: Types.EffectiveView, mode?: PickableMode): boolean;
  /** Has the card draw with what was picked. */
  settleShown(): void;
  /** Whether viewers can bring a view on screen. */
  offersView(view: Types.EffectiveView): boolean;
  /** "2 overdue", where To-do is what says so (`CalendarCardPro._overdueOn`). */
  overdueOnEntry(): string | undefined;
  /** Whether the editor lets its preview switch layouts, and the one it draws. */
  previewCanSwitch(): boolean;
  previewLayout(): Types.EffectiveView;
  setPreviewChoice(choice: Types.SwitcherEntry, again?: boolean): void;
  /** Has the card's body arrive as it is next drawn (`SwipeController.queueBodyArrival`). */
  queueBodyArrival(side: SwitchSide | undefined): void;
  /** Has Grid's several days and its one give way to one another (`relay.ts`); whether they do. */
  startColumns(into: boolean): boolean;
  reconcileDock(switchingView: boolean): void;
  refitPage(): void;
  renderRoot(): HTMLElement | DocumentFragment;
  requestedView(): Types.EffectiveView;
  requestUpdate(): void;
  showsTodos(): boolean;
  /** Switches the body between the calendar and the To-dos view. */
  showTodosBody(shown: boolean, side: SwitchSide | undefined): void;
  todoSetup(): TodoConfig.TodoSetup;
  /** Whether the To-dos view is asked for, whatever editing shows. */
  todosAsked(): boolean;
  /** The layout this device picked, or null to follow `view`. */
  viewChoice(): Types.EffectiveView | null;
  setViewChoice(choice: Types.EffectiveView | null): void;
  /** Has the year that holds a day shown, with the day in view. */
  yearToDay(day: Date): void;
  /** The view a layout is drawn by on this device; undefined where nothing draws it yet. */
  viewIn(layout: Layout): Types.EffectiveView | undefined;
}

/** One card's view switcher. */
export class SwitcherController {
  constructor(
    private readonly _host: SwitcherHost,
    private readonly _pages: PagesController,
    private readonly _month: MonthController,
  ) {}

  /**
   * The view switcher's form that held focus as the coming render began, a segment or the
   * collapsed switcher's button, which the other form takes over where that render swaps them
   * (`handFocusAcrossSwitcher`).
   */
  switcherFocusBefore: 'segment' | 'pill' | null = null;

  /** The setup as a viewer who sees no list meets it (`viewerTodoSetup`), and the one it was made from. */
  private _unreachableSetup?: { from: TodoConfig.TodoSetup; setup: TodoConfig.TodoSetup };

  /**
   * The minimal switcher: the layout underneath and To-dos, the To-dos view's way in on a mixed
   * card whose toolbar draws no switcher of its own, in its title row without a toolbar and in
   * the switcher's slot with one. Its layout segment returns to the calendar and changes no
   * layout, so it has no menu and never collapses.
   *
   * @returns The switcher, or undefined for none
   */
  minimalSwitcher(): Toolbar.ViewSwitcher | undefined {
    const setup = this.viewerTodoSetup;
    if (setup.kind !== 'mixed' || !setup.reachable) {
      return undefined;
    }
    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    const layout = this._host.isBeingEdited()
      ? this._host.config().view
      : this._host.requestedView();
    const label = translations[Toolbar.VIEW_LABEL_KEYS[layout]];
    return {
      views: [
        { view: LAYOUT_OF[layout].layout, label, drawnAs: layout },
        { view: 'todos', label: translations.viewTodos },
      ],
      selected: this._host.showsTodos() ? 'todos' : LAYOUT_OF[layout].layout,
      layout: LAYOUT_OF[layout].layout,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => label),
      inert: this._host.isBeingEdited(),
      fixed: true,
      overdue: this._host.overdueOnEntry(),
      onSelect: (view, side) => {
        const todos = view === 'todos';
        if (!this._host.isBeingEdited() && todos !== this._host.showsTodos()) {
          this._host.showTodosBody(todos, side);
        }
      },
    };
  }

  /**
   * The view switcher's form holding focus: one of its segments, or the button it collapses into.
   *
   * @returns The form, or null where focus is elsewhere
   */
  focusedSwitcherForm(): 'segment' | 'pill' | null {
    const active = this._host.focusedInCard();
    if (!(active instanceof HTMLElement)) return null;
    if (active.classList.contains('view-switcher-segment')) return 'segment';
    if (active.classList.contains('view-switcher-pill')) return 'pill';
    return null;
  }

  /**
   * Hands focus across where the render just made swapped the switcher's forms while one held
   * it: a segment's to the button it collapsed into, the button's to the selected segment, so a
   * keyboard is not dropped at the start of the page.
   */
  handFocusAcrossSwitcher(): void {
    const before = this.switcherFocusBefore;
    this.switcherFocusBefore = null;
    if (before === null || this.focusedSwitcherForm() !== null) return;
    const target =
      before === 'segment'
        ? this._host.renderRoot().querySelector<HTMLElement>('.view-switcher-pill')
        : this._host.renderRoot().querySelector<HTMLElement>('.view-switcher-segment.selected');
    target?.focus({ preventScroll: true });
  }

  /**
   * Whether an open menu of the collapsed switcher still has its button after the coming render.
   *
   * @returns False where the switcher draws its segments again or goes, the card is hidden or
   *   editing makes the switcher inert, and where the pill beside To-dos returns to the layout
   */
  layoutMenuMayStayOpen(): boolean {
    if (this._host.isHidden() || (this._host.isBeingEdited() && !this._host.previewCanSwitch()))
      return false;
    const switcher = this._host.headerToolbar().viewSwitcher;
    return switcher?.collapsed === true && switcher.selected !== 'todos';
  }

  /**
   * Whether the configuration asks for the view switcher, offering two entries or more. The card
   * then draws it at every width (`fullSwitcher`).
   */
  get wantsViewSwitcher(): boolean {
    return this._switcherEntries.length > 0;
  }

  /** What the switcher draws: its layouts, and To-do on a card that offers it. */
  private get _switcherEntries(): ReadonlyArray<View> {
    const views = Config.switcherEntries(this._host.config(), this.viewerTodoSetup);
    const entries = new Set(
      views.map((view): View => (view === 'todos' ? view : LAYOUT_OF[view].layout)),
    );
    return entries.size >= 2 ? [...entries] : [];
  }

  /** Whether the switcher has an entry for a layout. */
  offersLayout(layout: Layout): boolean {
    return this._switcherEntries.includes(layout);
  }

  /**
   * The card's setup as this viewer meets it: its own, but with the To-dos view out of reach where
   * the viewer's conditions hide every list, as on a card that does not offer it (backlog item 671).
   * Read only for what the viewer can reach; what the card stores and filters reads its own setup.
   */
  get viewerTodoSetup(): TodoConfig.TodoSetup {
    const setup = this._host.todoSetup();
    if (!setup.reachable || this._host.listsShown()) return setup;
    if (this._unreachableSetup?.from !== setup) {
      this._unreachableSetup = { from: setup, setup: { ...setup, reachable: false } };
    }
    return this._unreachableSetup.setup;
  }

  /** The layouts the switcher offers, in its order; none without a switcher. */
  get switcherLayouts(): ReadonlyArray<Layout> {
    return this._switcherEntries.filter((entry): entry is Layout => entry !== 'todos');
  }

  /**
   * The layout asked for, and the one the switcher marks: the one drawn, or behind the opened day,
   * where it offers it, else the one asked for.
   */
  private get _markedLayout(): { readonly asked: Layout; readonly marked: Layout } {
    const view = this._host.isBeingEdited()
      ? this._host.previewLayout()
      : this._host.requestedView();
    const asked = LAYOUT_OF[view].layout;
    const drawn = LAYOUT_OF[this._host.effectiveView()].layout;
    return { asked, marked: this.offersLayout(drawn) ? drawn : asked };
  }

  /**
   * The view switcher, when the card asks for one.
   *
   * It offers the card's own layout and those its list names, every one of them pressable at any
   * width, and marks the layout drawn (`effectiveView`): where the card is too narrow for the one
   * asked for and the list draws in its place, Agenda is marked, so the bar never says one layout
   * while another draws (backlog item 663). The layout asked for stays pressable, and comes back by
   * itself once there is room. Where the switcher does not offer Agenda, it marks the layout asked
   * for, as it has no segment for what draws. The switcher never hides a layout and never strands
   * one that fits. How a layout is drawn is the mode menu's, never the switcher's. While the card is
   * being edited it marks the layout the preview draws.
   *
   * @returns Switcher description for the wrapper, or undefined for none
   */
  fullSwitcher(): Toolbar.ViewSwitcher | undefined {
    if (!this.wantsViewSwitcher) return undefined;

    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    const views = this._switcherEntries.map((view) => ({
      view,
      label: translations[Toolbar.ENTRY_LABEL_KEYS[view]],
    }));

    const { asked, marked: layout } = this._markedLayout;
    const current = views.find((option) => option.view === layout)?.label ?? '';
    const todos = this._host.showsTodos();
    return {
      views,
      selected: todos ? 'todos' : layout,
      layout,
      swipeFrom: !todos && layout !== asked ? asked : undefined,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => current),
      inert: this._host.isBeingEdited() && !this._host.previewCanSwitch(),
      overdue: this._host.overdueOnEntry(),
      onSelect: (view, side) => this._chooseEntry(view, side),
      onReturn: (side) => this._host.showTodosBody(false, side),
    };
  }

  /**
   * A press on the switcher: To-do, or a layout in the mode this device last had it in, else the
   * author's.
   *
   * @param entry - The entry pressed
   * @param side - Where its segment sits, absent on a menu pick
   */
  private _chooseEntry(entry: View, side?: SwitchSide): void {
    const view = entry === 'todos' ? entry : this._host.viewIn(entry);
    if (view !== undefined) this.chooseLayout(view, side);
  }

  /**
   * Shows another view on this device, and remembers it there: the switcher's press on a layout, or
   * the mode menu's on one of Agenda's modes.
   *
   * A pick is fitted by `resolveColumnFitIfPicked`, which draws the list where the card is too
   * narrow for the view; the switcher then marks Agenda, whose list draws, and the pick is drawn
   * once there is room (backlog item 663). A press on Agenda there makes it the choice.
   *
   * @param view - The view picked
   * @param side - Where its horizontal segment sits, absent on a menu pick
   * @param mode - Which of the view's modes a menu pick is, where it draws two
   * @param change - What else a menu pick changes, made with the view
   */
  chooseLayout(
    view: Types.SwitcherEntry,
    side?: SwitchSide,
    mode?: PickableMode,
    change?: () => void,
  ): void {
    if (this._host.isBeingEdited()) {
      if (this._host.previewCanSwitch() && this._mayShow(view)) {
        this._pages.sayDates();
        if (view !== 'todos') this._host.noteView(view, mode);
        change?.();
        this._host.settleShown();
        this._host.setPreviewChoice(view);
        return;
      }
      Logger.debug('Not switching views while the card is being edited');
      return;
    }
    if (!this._mayShow(view)) return;
    // The view behind an opened day, picked again, goes back to it, and any other opens at it.
    const openedDay = this._host.dayAsked();
    if (openedDay) {
      if (view !== 'todos' && LAYOUT_OF[view].layout === this._markedLayout.marked) {
        this._host.leaveDay();
        return;
      }
      this._host.carryOpenedDay(openedDay);
    }
    // A month out of Year is a visit: Year is the way back from it, Month is where it is already,
    // and any other view ends it, at the date in view. To-dos end it as they show.
    if (this._host.monthVisited() && view !== 'todos') {
      const { layout } = LAYOUT_OF[view];
      if (layout === 'year') this._host.leaveMonth();
      if (layout === 'year' || layout === 'month') return;
      this._host.forgetMonth();
    }
    // To-dos, or a layout from the To-dos view, switches the body; a layout then goes on to be
    // chosen as ever, the one already asked for included. Both ask for one arrival.
    const fromTodos = this._host.todosAsked();
    if (view === 'todos' || fromTodos) {
      this._host.showTodosBody(view === 'todos', side);
      if (view === 'todos') return;
    }

    const choice = view === this._host.config().view ? null : view;
    const other = this._host.noteView(view, mode);
    this._host.keepView(view);
    const same = choice === this._host.viewChoice() && view === this._host.layoutDrawn().view;
    if (!other && !change && same) return;

    this._pages.sayDates();
    this.redraw(
      () => {
        this._host.setViewChoice(choice);
        change?.();
        this._host.settleShown();
      },
      { side, fade: true, ...(openedDay && { day: openedDay }) },
    );
    Logger.debug(`Switched to ${view}`);
  }

  /** Whether viewers can bring a view, or To-do, on screen. */
  private _mayShow(view: Types.SwitcherEntry): boolean {
    return view === 'todos' ? this._switcherEntries.includes(view) : this._host.offersView(view);
  }

  /**
   * Draws what a press asked for: another view, another mode of it, or more or fewer of its days.
   *
   * The date in view comes along (`PagesController.dateInView`, `openOnDate`) whenever the drawn
   * layout changes, and from home with nothing selected the next view opens on its own home. Where
   * somebody has scrolled the days, the row read comes along instead (`ReadingPlace`). Every
   * view draws from one load, as far as the longest view the card can show, and a page's load holds
   * the weeks of the month its day falls in, so nothing is fetched unless a press asks for more days
   * than the author shows, or carries a day to a page no load has named yet, as a day selected on a
   * narrow month at home does.
   *
   * @param change - Makes the change
   * @param motion - Which side the body arrives from, and whether it arrives where it changes; the
   *   opened day it leaves, which comes along; and whether more presses may follow, so what it needs
   *   is loaded a moment later
   */
  redraw(
    change: () => void,
    motion: {
      side?: SwitchSide;
      fade: boolean;
      day?: Date;
      loadsSoon?: boolean;
    },
  ): void {
    if (this._host.isBeingEdited()) {
      change();
      this._host.setPreviewChoice(this._host.previewLayout(), true);
      return;
    }
    // Read before the view changes: each view names the date in view its own way.
    const now = new Date();
    // Grid's days still on their way go on in whatever is drawn, another of its own modes too.
    const isAhead = !motion.day && this._host.gridDayAhead() !== null;
    const headingDay =
      !isAhead && this._pages.canCarryHeadingDay()
        ? this._month.headingDayOnPage(this._pages.pageRequested, now)
        : null;
    const carried = motion.day ?? headingDay ?? this._pages.dateInView(now);
    const held = this._host.holdPlace(motion.day);
    const read = motion.day ? null : held;
    const before = this._host.layoutDrawn();
    const drawnIn = this._host.drawnIn();
    const config = this._host.config();
    const load = this._pages.instanceIdForPage(this._pages.pageRequested);
    const byWeeks = this._month.monthStartsAtWeek;

    this._pages.clearExpiredHeadingAnchor(now);
    change();
    this._host.setLayoutDrawn(
      ViewConfig.resolveColumnFitIfPicked(
        this._host.requestedView(),
        this._host.fitConfig(),
        this._host.measuredWidthPx(),
        before,
      ),
    );
    // The sidebar may change the fit. Open the carried date only in the layout that will draw it.
    this._host.reconcileDock(true);
    const after = this._host.layoutDrawn();
    const page = this._pages.pageRequested;
    const other =
      after.view !== before.view ||
      (after.view === 'month' && byWeeks !== this._month.monthStartsAtWeek);
    const back = !motion.day && this._host.goBackToPlace();
    if ((other || isAhead) && !back) {
      const picked = this._month.headingSelection;
      this._month.headingSelection = null;
      if (read) {
        this._host.openOnRead(read);
        // A date somebody picked keeps its mark, where the month still shows it.
        if (picked && after.view === 'month') this._month.keepPick(picked);
      } else {
        this._pages.openOnDate(carried);
        // The year has no page: it shows the day carried, or its home.
        if (after.view === 'year') this._host.yearToDay(carried ?? now);
        if (headingDay !== null) this._pages.keepHeadingDay(headingDay);
      }
    } else if (!back && after.columns !== before.columns) {
      this._host.refitPage();
      this._host.keepDayRead(read?.day ?? null);
    }
    // A day or a page the caller asks for next is where the card goes, whatever was read.
    this._host.aimPlace();
    const configured = this._host.config() !== config;
    if (motion.fade && (other || configured || this._host.drawnIn() !== drawnIn)) {
      const isOne = after.columns === 1;
      const inGrid = before.view === 'grid' && after.view === 'grid';
      const goes = inGrid && isOne !== (before.columns === 1) && this._host.startColumns(isOne);
      if (!goes) this._host.queueBodyArrival(motion.side);
    }
    // More days than were loaded; a page asked for just now is loading already.
    if (
      configured &&
      this._pages.pageRequested === page &&
      this._pages.instanceIdForPage(page) !== load
    ) {
      if (motion.loadsSoon) this._pages.loadPageSoon();
      else this._pages.loadPage();
    }
    this._host.requestUpdate();
  }
}
