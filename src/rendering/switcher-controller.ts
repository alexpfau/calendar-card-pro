/**
 * The toolbar's view switcher: what it offers, which entry it marks, and what a press on one does.
 * The toolbar draws it (`toolbar.ts`), in words, as pictograms or folded into a button.
 */

import type { MonthController } from './month-controller';
import type { PagesController } from './pages-controller';
import * as Toolbar from './toolbar';
import * as Config from '../config/config';
import type * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import * as Logger from '../utils/logger';
import type { SwitchSide } from '../utils/switch-motion';
import * as ViewChoice from '../utils/view-choice';

/** What the switcher asks of the card. */
export interface SwitcherHost {
  config(): Types.Config;
  configFingerprint(): string | null;
  drawsSidebar(): boolean;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  fitConfig(): Types.Config;
  focusedInCard(): Element | null;
  headerToolbar(): Toolbar.HeaderToolbar;
  isBeingEdited(): boolean;
  isHidden(): boolean;
  /** The layout the dashboard draws and its day columns, whatever editing shows. */
  layoutDrawn(): ViewConfig.ColumnFit;
  setLayoutDrawn(fit: ViewConfig.ColumnFit): void;
  /** Whether this viewer's conditions leave them a list. */
  listsShown(): boolean;
  measuredWidthPx(): number | null;
  /** Whether the editor lets its preview switch layouts, and the one it draws. */
  previewCanSwitch(): boolean;
  previewLayout(): Types.EffectiveView;
  setPreviewChoice(choice: Types.SwitcherEntry): void;
  /** Has the card's body arrive as it is next drawn (`SwipeController.queueBodyArrival`). */
  queueBodyArrival(side: SwitchSide | undefined, dockWas: boolean): void;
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
        { view: layout, label },
        { view: 'todos', label: translations.viewTodos },
      ],
      selected: this._host.showsTodos() ? 'todos' : layout,
      layout,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => label),
      inert: this._host.isBeingEdited(),
      fixed: true,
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
   * Whether the configuration asks for the view switcher, offering two layouts or more. The card
   * then draws it at every width (`fullSwitcher`).
   */
  get wantsViewSwitcher(): boolean {
    return this._switcherEntries.length > 0;
  }

  /** What the switcher draws: its layouts, and To-dos on a card that offers them. */
  private get _switcherEntries(): ReadonlyArray<Types.SwitcherEntry> {
    return Config.switcherEntries(this._host.config(), this.viewerTodoSetup);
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

  /**
   * The views the switcher offers: `view` and those `view_switcher_layouts` names, in `VIEWS`
   * order (`Config.switcherOffers`). Empty without a switcher, and where that would offer one
   * layout alone.
   */
  get switcherLayouts(): ReadonlyArray<Types.EffectiveView> {
    return Config.switcherOffers(this._host.config());
  }

  /**
   * The view switcher, when the card asks for one.
   *
   * It offers `view` and the views `view_switcher_layouts` names (`switcherLayouts`), every one of
   * them pressable at any width, and marks the layout drawn (`effectiveView`): where the card is
   * too narrow for the layout asked for and the list draws in its place, List is marked, so the
   * bar never says one layout while another draws (backlog item 663). The layout asked for stays
   * pressable, and comes back by itself once there is room. Where the switcher does not offer the
   * list, it marks the layout asked for, as it has no segment for what draws. The switcher never
   * hides a layout and never strands one that fits: a card offering Columns and Month alone still
   * reaches Month on a phone, and comes back to Columns from it. While the card is being edited it
   * marks the layout the preview draws.
   *
   * @returns Switcher description for the wrapper, or undefined for none
   */
  fullSwitcher(): Toolbar.ViewSwitcher | undefined {
    if (!this.wantsViewSwitcher) return undefined;

    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    const views = this._switcherEntries.map((view) => ({
      view,
      label: translations[view === 'todos' ? 'viewTodos' : Toolbar.VIEW_LABEL_KEYS[view]],
    }));

    const asked = this._host.isBeingEdited()
      ? this._host.previewLayout()
      : this._host.requestedView();
    const drawn = this._host.effectiveView();
    const layout = drawn !== asked && this.switcherLayouts.includes(drawn) ? drawn : asked;
    const current = views.find((option) => option.view === layout)?.label ?? '';
    return {
      views,
      selected: this._host.showsTodos() ? 'todos' : layout,
      layout,
      swipeFrom: !this._host.showsTodos() && layout !== asked ? asked : undefined,
      name: translations.layout,
      currentName: translations.layoutCurrent.replace('{view}', () => current),
      inert: this._host.isBeingEdited() && !this._host.previewCanSwitch(),
      onSelect: (view, side) => this.chooseLayout(view, side),
      onReturn: (side) => this.chooseLayout(layout, side, true),
    };
  }

  /**
   * Shows another view on this device, and remembers it there.
   *
   * A pick is fitted by `resolveColumnFitIfPicked`, which draws the list where the card is too
   * narrow for the view; the switcher then marks List, which draws, and the pick is drawn once
   * there is room (backlog item 663). Pressing List there makes the list the choice, which on a
   * card whose `view` is List is the way back to it, from the To-dos view too. The collapsed
   * pill's press back from To-dos (`returning`) only returns to the calendar and keeps the pick,
   * since the pill shows the list without naming it as a choice.
   *
   * The date in view comes along (`_pages.dateInView`, `_pages.openOnDate`) whenever the drawn layout changes,
   * and from home with nothing selected the next view opens on its own home. Every view draws from
   * one load, as far as the longest view the card can show, and a page's load holds the weeks of
   * the month its day falls in, so a switch fetches nothing unless it carries a day to a page no
   * load has named yet, as a day selected on a narrow month at home does.
   *
   * @param view - The view picked
   * @param side - Where its horizontal segment sits, absent on a menu pick
   * @param returning - True for the collapsed pill's press back from To-dos, which picks nothing
   */
  chooseLayout(view: Types.SwitcherEntry, side?: SwitchSide, returning = false): void {
    if (this._host.isBeingEdited()) {
      if (this._host.previewCanSwitch() && this._switcherEntries.includes(view)) {
        this._host.setPreviewChoice(view);
        return;
      }
      Logger.debug('Not switching views while the card is being edited');
      return;
    }
    // To-dos, or a layout from the To-dos view, switches the body; a layout then goes on to be
    // chosen as ever, the one already asked for included. The body arrives once (`_showTodos`);
    // the layout does not animate on top of it.
    const fromTodos = this._host.todosAsked();
    const dockWas = this._host.drawsSidebar();
    if (view === 'todos' || this._host.todosAsked()) {
      if (!this._switcherEntries.includes(view)) return;
      this._host.showTodosBody(view === 'todos', side);
      if (view === 'todos') return;
    }
    if (!this.switcherLayouts.includes(view)) return;
    // The collapsed pill's press back from To-dos onto the list standing in for the layout asked
    // for: the calendar is back, and the pick stays for when there is room (backlog item 663).
    // The pill shows the layout drawn, so its press names the list, not a new pick; the List
    // segment of a switcher that has room for one is a pick, from To-dos as anywhere.
    if (returning && view === this._host.layoutDrawn().view && view !== this._host.requestedView())
      return;

    const choice = view === this._host.config().view ? null : view;
    const fingerprint = this._host.configFingerprint();
    if (fingerprint !== null) ViewChoice.writeViewChoice(fingerprint, choice ?? undefined);
    const before = this._host.layoutDrawn();
    if (choice === this._host.viewChoice() && view === before.view) return;

    // Read before the view changes: each view names the date in view its own way.
    const now = new Date();
    const headingDay = this._pages.canCarryHeadingDay()
      ? this._month.headingDayOnPage(this._pages.pageRequested, now)
      : null;
    const carried = headingDay ?? this._pages.dateInView(now);

    this._pages.clearExpiredHeadingAnchor(now);
    this._host.setViewChoice(choice);
    const fit = ViewConfig.resolveColumnFitIfPicked(
      this._host.requestedView(),
      this._host.fitConfig(),
      this._host.measuredWidthPx(),
    );
    Logger.debug(`Switched to ${view}, drawn as ${fit.view}/${fit.columns}`);
    this._host.setLayoutDrawn(fit);
    // The sidebar may change the fit. Open the carried date only in the layout that will draw it.
    this._host.reconcileDock(true);
    const after = this._host.layoutDrawn();
    if (after.view !== before.view) {
      this._month.headingSelection = null;
      this._pages.openOnDate(carried);
      if (headingDay !== null) this._pages.keepHeadingDay(headingDay);
    } else if (after.columns !== before.columns) this._host.refitPage();
    if (after.view !== before.view && !fromTodos) this._host.queueBodyArrival(side, dockWas);
    this._host.requestUpdate();
  }
}
