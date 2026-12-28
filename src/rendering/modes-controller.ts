/**
 * How each layout is drawn on this device: its mode, how many days or weeks, its lanes, List's
 * columns. It keeps
 * what someone chose in the menu beside the date, hands the card the configuration with it
 * (`config/v8/shown.ts`), and says what the menu holds (`mode-menu.ts`).
 *
 * It also takes the start `narrow` gives a narrow card, once, since that is the author's own start
 * for that width and everything here is measured against it.
 */

import type { LaneHead } from './lanes';
import type { ModeMenu, ModeMenuRow } from './mode-menu';
import type { MonthController } from './month-controller';
import type { PagesController } from './pages-controller';
import type { SwitcherController } from './switcher-controller';
import { ENTRY_LABEL_KEYS } from './toolbar';
import * as Config from '../config/config';
import type * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import { viewOf } from '../config/v8/layouts';
import {
  LAYOUT_OF,
  type MenuChoice,
  PICKABLE,
  type PickableMode,
  choiceRow,
  modeRow,
  offeredModes,
  openingMode,
  viewsOfModes,
} from '../config/v8/modes';
import { type Raw, narrowStart, nearest } from '../config/v8/resolve';
import { type YearOptions, openingView, toRuntime, yearOptions } from '../config/v8/runtime';
import {
  type LaneMode,
  MOST_DAYS,
  NO_PICKS,
  type PickedLanes,
  type Picks,
  isLaneMode,
  modeIn,
  picksNothing,
  reachableModes,
  shownConfig,
} from '../config/v8/shown';
import type { Layout } from '../config/v8/types';
import * as ViewConfig from '../config/view';
import { countedText, intlCache, intlLocales, utcCalendarDay } from '../translations/intl-locales';
import * as Localize from '../translations/localize';
import type { ChosenLayouts } from '../utils/device-choices';
import { isConfigBlock } from '../utils/helpers';
import { laneUniverse } from '../utils/lanes';
import { columnsLimit } from '../utils/list-columns';
import * as Logger from '../utils/logger';
import * as Paging from '../utils/paging';
import { canonicalJson } from '../utils/view-choice';

/** What the modes ask of the card. */
export interface ModesHost {
  dayIsOpen(): boolean;
  /** Whether the opened day draws lanes, or undefined where fewer than two have room. */
  dayLanes(): boolean | undefined;
  /** Whether the card itself is a narrow one for Year, whatever its lists take of it. */
  yearNarrow(): boolean;
  /** How many months Year has side by side for a number asked for, and could; undefined before it can say. */
  yearMonths(months: unknown): { readonly count: number; readonly most: number } | undefined;
  config(): Types.Config;
  /** Hands the card the configuration it draws. */
  setShownConfig(config: Types.Config): void;
  cardWidthPx(): number | null;
  /** The width Grid is fitted to, or would be: what a sidebar beside it leaves. */
  gridWidthPx(): number | null;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  fitConfig(): Types.Config;
  /** Whether List has room for two columns side by side, or would have once they are picked. */
  listColumnsFit(): boolean;
  /** The same with the to-do lists closed. */
  listColumnsFitAlone(): boolean;
  /** Whether nothing but the height keeps them out. */
  listColumnsLow(): boolean;
  /** Whether to-do lists are open beside the calendar that this viewer can close. */
  listsYield(): boolean;
  /** Closes them, to be drawn with what is drawn next, for a pick a key made or a press. */
  closeLists(keyed: boolean): void;
  /** Asks anew whether they fit, which nothing watches while they can't be drawn at once. */
  judgeListColumns(): void;
  /**
   * A configuration as Grid's width is fitted to it, with the lanes it would draw for this viewer.
   *
   * @param filtered - Without those the filter hides
   */
  gridFitConfig(config: Types.Config, filtered: boolean): Types.Config;
  /** How many lanes a layout could draw for this viewer, whoever the filter hides. */
  lanesToHave(view: Types.EffectiveView): number;
  /** Whether List draws lanes at this width, or would, or at the card's with the to-do lists closed. */
  listLanesFit(alone?: boolean): boolean;
  isBeingEdited(): boolean;
  /** Remembers what a press in the menu changed, where the card remembers anything. */
  keepPicks(was: Picks, picks: Picks): void;
  /** Every lane a layout could draw for this viewer, whoever is left out or hidden. */
  lanesToChoose(view: Types.EffectiveView): ReadonlyArray<LaneHead>;
  /** The same by key, for the layout on screen. */
  laneKeysToChoose(): ReadonlyArray<string>;
  /** Whether the layout on screen draws lanes now. */
  lanesDrawnIn(view: Types.EffectiveView): boolean;
  measuredWidthPx(): number | null;
  modeMenuOpen(): boolean;
  previewCanSwitch(): boolean;
  /** Day columns drawn, 0 for none. */
  shownColumnCount(): number;
  /** The layout on screen. */
  shownFit(): ViewConfig.ColumnFit;
  /** Starts the card on the To-dos view, or in the calendar, where nothing on this device says. */
  startOnTodos(todos: boolean, goes: boolean): void;
  todoSetup(): TodoConfig.TodoSetup;
}

const NO_LANE_KEYS: ReadonlyArray<string> = Object.freeze([]);

/** Whether a viewer asked for Several Days: the mode, its number or its lanes, as the author has them or not. */
const asksForDays = ({ modes, counts, lanes }: Picks): boolean =>
  modes?.time_grid === 'days' || counts?.days !== undefined || lanes?.days !== undefined;

/** Several Days and Weeks as the author has them, which the menu names numbers of. */
const AUTHORS_DAYS: Picks = { modes: { time_grid: 'days' } };
const AUTHORS_WEEKS: Picks = { modes: { month: 'weeks' } };

const dayFormats = intlCache<string, Intl.DateTimeFormat>();

/** One card's modes. */
export class ModesController {
  constructor(
    private readonly _host: ModesHost,
    private readonly _pages: PagesController,
    private readonly _month: MonthController,
    private readonly _switcher: SwitcherController,
  ) {}

  /** The author's configuration in the form the views read, and in v8's shape. */
  private _card: Types.Config | null = null;
  private _config: Raw = {};
  private _older = false;

  /** What this device chose, and what the editor's preview did, which is kept nowhere. */
  private _picks: Picks = NO_PICKS;
  private _previewPicks: Picks = NO_PICKS;

  /** The configuration last worked out, and from what. */
  private _shown: {
    readonly card: Types.Config;
    readonly picks: Picks;
    readonly narrowMonth: boolean;
    readonly narrowed: boolean;
    /** Every lane there was, by key, where somebody may be left out. */
    readonly lanes: ReadonlyArray<string>;
    readonly several: 'plain' | 'day' | undefined;
    readonly columns: boolean;
    readonly result: Types.Config;
  } | null = null;

  /** The card as `narrow` starts it, and from what. */
  private _narrowStartCard: {
    readonly card: Types.Config;
    readonly config: Raw;
    readonly result: Types.Config;
  } | null = null;

  /** Where the card starts: open until a width says, or in the layout this device picked. */
  private _start: 'open' | 'wide' | 'narrow' | 'picked' = 'open';

  /** Whether the author's start for this card is `narrow`'s, once a width has said so. */
  private _narrowHere: boolean | undefined;

  /** The mode whose number the open menu shows, which keeps its line until the menu closes. */
  private _countHeld: PickableMode | null = null;

  /** Whether the menu shows who has a lane, which starts folded each time it opens. */
  private _lanesListed = false;

  /** What a press in the menu came to, for the page it was made on. */
  private _said: {
    readonly choice: MenuChoice;
    readonly text: string;
    readonly page: string | null;
  } | null = null;

  /** The mode the lists were opened beside, and its name then, until the card has drawn itself again. */
  private _besideLists: { readonly choice: MenuChoice; readonly name: string } | null = null;

  //---------------------------------------------------------------------------
  // THE CONFIGURATION
  //---------------------------------------------------------------------------

  /**
   * Takes the author's configuration, as the card has read it.
   *
   * @param card - In the form the views read
   * @param config - In v8's shape
   * @param older - Whether it was written for an older version
   */
  takeAuthored(card: Types.Config, config: Raw, older: boolean): void {
    this._card = card;
    this._config = config;
    // The author's object can be the one from last time, changed since.
    this._narrowOf = undefined;
    this._older = older;
  }

  /** The same with another start date, which the page's address moved. */
  moveStartDate(startDate: string): void {
    if (this._card) this._card = { ...this._card, start_date: startDate };
  }

  /**
   * Starts from what this device keeps for a configuration, and from the width where it is known.
   *
   * @param kept - What it keeps about the layouts, or null where it is not asked
   * @param cardPx - The card's width, or null before it is measured
   * @returns The layout the device picked, where the card still offers it; it wins over a narrow
   *   start
   */
  startFromDevice(
    kept: ChosenLayouts | null,
    cardPx: number | null,
  ): Types.EffectiveView | undefined {
    this._start = 'open';
    this._narrowHere = undefined;
    const stored = kept?.view;
    const view = stored !== undefined && this.offersView(stored) ? stored : undefined;
    this._picks = kept?.picks ?? NO_PICKS;
    // A choice from before the menu names Agenda's mode with the layout alone. Where the mode the card
    // opens in is drawn by the same view, it is that one.
    const { layout, mode } = view ? LAYOUT_OF[view] : {};
    if (
      this.keepsPicks &&
      layout &&
      mode &&
      this._picks.modes?.[layout] === undefined &&
      viewOf({ layout, mode: openingMode(this._authored, layout)! }) !== view
    ) {
      this._picks = this._withMode(layout, mode, this._picks);
    }
    this._previewPicks = NO_PICKS;
    this._said = null;
    this._start = view === undefined ? 'open' : 'picked';
    this.decideStart(cardPx);
    this.settleShown();
    return view;
  }

  /** `narrow`'s start for this card, and the width it is for; undefined where it names none. */
  private get _narrow(): { readonly config: Raw; readonly below: number } | undefined {
    const config = this._config;
    if (!isConfigBlock(config.narrow)) return undefined;
    if (this._narrowOf?.from !== config) this._narrowOf = { from: config, ...narrowStart(config) };
    return this._narrowOf.config === config ? undefined : this._narrowOf;
  }

  /** That start, and what it was read from: the same object until the card is configured again. */
  private _narrowOf?: { readonly from: Raw; readonly config: Raw; readonly below: number };

  /**
   * Decides, at the first width, whether the card starts as `narrow` says. Once per configuration:
   * a turned tablet keeps what it opened with. A layout this device picked is never decided over, but
   * the start it stands in for is offered beside it.
   *
   * @param cardPx - The card's own width, once the dashboard has settled at it
   * @returns Whether the card waited for it
   */
  decideStart(cardPx: number | null): boolean {
    if (this._narrowHere !== undefined || cardPx === null || cardPx <= 0) return false;
    const narrow = this._narrow;
    this._narrowHere = narrow !== undefined && cardPx < narrow.below;
    if (this._start !== 'picked') this._start = this._narrowHere ? 'narrow' : 'wide';
    if (!narrow) return false;
    this.startTodos(true);
    if (this._narrowHere) {
      Logger.debug(
        `Starting as a card under ${narrow.below}px does, in ${String(this._authored.view)}`,
      );
      this.settleShown();
    }
    return true;
  }

  /**
   * Hands the card's to-dos the start `narrow` left it with, once that is decided.
   *
   * @param goes - Whether the card's body follows, rather than only what it offers
   */
  startTodos(goes: boolean): void {
    if (this._narrowHere === undefined || !this.hasNarrowStart) return;
    if (this._host.todoSetup().kind !== 'mixed') return;
    this._host.startOnTodos(this._authored.view === 'todos', goes);
  }

  /** The author's configuration as the card starts from it, narrow or not, in v8's shape. */
  private get _authored(): Raw {
    return (this._narrowHere && this._narrow?.config) || this._config;
  }

  /** What Year goes by, for the start the card took. */
  get yearOptions(): YearOptions {
    const options = yearOptions(this._authored, this._yearMode(this._activePicks.modes?.year));
    const months = this._activePicks.counts?.month_columns;
    return months === undefined ? options : { ...options, months };
  }

  /**
   * The mode Year is drawn in. A narrow card draws Dates in the Planner's place, until somebody asks
   * it for the Planner: its viewer, or its author in `narrow`.
   *
   * @param picked - What this device picked for Year, if anything
   */
  private _yearMode(picked: PickableMode | undefined): PickableMode {
    const modes = picked && { year: picked };
    const mode = modeIn(this._authored, 'year', { modes })!;
    if (!this._yearAddsDates) return mode;
    if (picked === 'dates') return picked;
    const { narrow } = this._config;
    const isAsked =
      picked === 'planner' ||
      (this._narrowHere && isConfigBlock(narrow) && narrow.mode === 'planner');
    return mode === 'planner' && !isAsked ? 'dates' : mode;
  }

  /** Whether Year has Dates here whether or not its author offers them: on a narrow card, beside the Planner. */
  private get _yearAddsDates(): boolean {
    return this._host.yearNarrow() && offeredModes(this._authored, 'year').includes('planner');
  }

  /** The same in the form the views read, which `narrow` starts in another layout or mode. */
  private get _startCard(): Types.Config | null {
    const card = this._card;
    if (!card || !this._narrowHere) return card;
    if (this._narrowStartCard?.card !== card || this._narrowStartCard.config !== this._config) {
      const result = this._narrowCard(card, this._authored);
      this._narrowStartCard = { card, config: this._config, result };
    }
    return this._narrowStartCard.result;
  }

  /** The picks that count now: the preview's while the card is being edited. */
  private get _activePicks(): Picks {
    return this._host.isBeingEdited() ? this._previewPicks : this._picks;
  }

  /**
   * Hands the card the configuration with this device's picks, where it differs from the one the
   * card has.
   *
   * @returns Whether it did
   */
  settleShown(): boolean {
    const card = this._card;
    if (!card) return false;
    const picks = this._activePicks;
    const narrowed = this._narrowHere === true;
    const narrowMonth = this._monthNarrowAlone;
    // Left to the author, the one day there is room for is drawn as it always was: only its name in
    // the menu is Day's.
    const several =
      asksForDays(picks) || picks.lanes?.day !== undefined || !this._offersDay
        ? this._severalAs(picks)
        : undefined;
    const last = this._shown;
    const lanes = this._laneKeys(card, picks);
    // List's lanes give way to its columns where those have the room, and nothing else of the
    // configuration, which the place read is kept by.
    const columns =
      picks.columns === 'picked' &&
      this._mayPickColumns &&
      this._asksLanes('list', picks) &&
      this._host.listColumnsFit();
    const same =
      last?.card === card &&
      last.columns === columns &&
      last.picks.modes === picks.modes &&
      last.picks.counts === picks.counts &&
      last.picks.lanes === picks.lanes &&
      last.picks.who === picks.who &&
      last.narrowMonth === narrowMonth &&
      last.several === several &&
      last.narrowed === narrowed &&
      last.lanes.join('\n') === lanes.join('\n');
    if (!same) {
      const config = this._authored;
      const narrow = this._narrow?.config;
      const others = narrow === undefined ? [] : [narrowed ? this._config : narrow];
      this._shown = {
        card,
        picks,
        narrowMonth,
        narrowed,
        lanes,
        several,
        columns,
        result: shownConfig({
          card: this._startCard!,
          config,
          picks,
          starts: others,
          narrowMonth,
          lanes,
          several,
          columns,
        }),
      };
    }
    const { result } = this._shown!;
    if (result === this._host.config()) return false;
    this._host.setShownConfig(result);
    return true;
  }

  /** The card as `narrow` starts it: its layout, the modes' blocks, and that layout offered. */
  private _narrowCard(card: Types.Config, config: Raw): Types.Config {
    const { list, column, time_grid, month, toolbar } = toRuntime(config);
    const offered = isConfigBlock(toolbar) ? toolbar.view_switcher_layouts : undefined;
    return {
      ...card,
      view: openingView(config),
      list,
      column,
      time_grid,
      month,
      ...(offered !== undefined && {
        toolbar: { ...card.toolbar, view_switcher_layouts: offered },
      }),
    } as Types.Config;
  }

  //---------------------------------------------------------------------------
  // WHAT IS PICKED
  //---------------------------------------------------------------------------

  /**
   * Whether the card draws a menu anywhere, whose picks it keeps: with the view switcher, unless
   * `mode_button` says otherwise.
   */
  get keepsPicks(): boolean {
    const { show, modeButton } = Config.resolveToolbar(this._card ?? this._host.config());
    return show && modeButton && this._host.todoSetup().kind !== 'todo-only';
  }

  /** Whether the author gave narrow cards a start of their own (`narrow`). */
  get hasNarrowStart(): boolean {
    return this._narrow !== undefined;
  }

  /**
   * Whether the card still waits for a width to say where it starts (`narrow`). A layout this device
   * picked needs none, but with To-dos beside the calendar the width says which of the two is drawn.
   */
  get startOpen(): boolean {
    return (
      this._narrowHere === undefined &&
      this._narrow !== undefined &&
      (this._start === 'open' || this._host.todoSetup().kind === 'mixed')
    );
  }

  /**
   * Whether the menu ever has something to choose on this card, whatever fits now: a second mode, a
   * number of days or weeks, lanes, which an opened day offers over any layout, or List's columns.
   */
  get offersChoice(): boolean {
    if (!this._card || !this.keepsPicks) return false;
    if (!this._lanesFixed && laneUniverse({ ...this._card, lanes: true }, 'grid').length > 1) {
      return true;
    }
    const modes = reachableModes(this._card, this._authored);
    return modes.some(
      (mode) =>
        modeRow(mode).count !== undefined ||
        // A narrow card has Dates beside it.
        mode === 'planner' ||
        (mode === 'list' && this._columnsWritten !== 1) ||
        modes.some((other) => other !== mode && modeRow(other).layout === modeRow(mode).layout),
    );
  }

  /** The author's configuration in the form the views read, the same object whatever is picked. */
  get authored(): Types.Config | null {
    return this._startCard;
  }

  /** The configuration List is drawn from once it is picked, whatever Agenda draws now. */
  get listConfig(): Types.Config {
    const card = this._startCard;
    if (!card) return this._host.config();
    return this._askedFor(
      card,
      this._made('list', (picks) => this._withMode('agenda', 'list', picks)),
    );
  }

  /** Whether anything is chosen that a reset undoes. */
  get picksDiffer(): boolean {
    return !picksNothing(this._picks) || (this._start === 'picked' && this._narrow !== undefined);
  }

  /**
   * Whether the author's start for this card is `narrow`'s: it started so, or a layout picked on this
   * device stands in for it at that width.
   */
  get startsNarrow(): boolean {
    return this._narrowHere === true;
  }

  /** Forgets every pick and lets the width decide the start again, for a reset. */
  forgetPicks(cardPx: number | null): void {
    this._picks = NO_PICKS;
    this._said = null;
    this._start = 'open';
    this._narrowHere = undefined;
    this.decideStart(cardPx);
    this.settleShown();
  }

  /** Draws the author's modes again, once the editor's preview no longer switches. */
  forgetPreview(): void {
    this._previewPicks = NO_PICKS;
    this.settleShown();
  }

  /**
   * The view a layout is drawn by here, in the mode this device picked for it or the author's.
   *
   * @param layout - The layout
   * @returns The view, or undefined for a layout nothing draws yet
   */
  viewIn(layout: Layout): Types.EffectiveView | undefined {
    const mode = modeIn(this._authored, layout, this._activePicks);
    return mode === undefined ? undefined : viewOf({ layout, mode });
  }

  /**
   * Whether viewers can bring a view on screen: a mode of a layout the switcher offers, or of the
   * one the card opens in.
   */
  offersView(view: Types.EffectiveView): boolean {
    const { layout } = LAYOUT_OF[view];
    return (
      this._host.todoSetup().kind !== 'todo-only' &&
      viewsOfModes(this._authored, layout).includes(view) &&
      (this._switcher.offersLayout(layout) ||
        LAYOUT_OF[(this._card ?? this._host.config()).view].layout === layout)
    );
  }

  /**
   * Notes the mode a view is, for the way back to its layout from another.
   *
   * @param view - The view picked
   * @param picked - The mode it was picked as; without one, the mode the layout is in where the view
   *   draws it
   * @returns Whether the layout is in another mode than it was
   */
  noteView(view: Types.EffectiveView, picked?: PickableMode): boolean {
    const { layout, mode } = LAYOUT_OF[view];
    if (mode === undefined) return false;
    const was = modeIn(this._authored, layout, this._activePicks);
    const now = picked ?? (this.viewIn(layout) === view ? was : undefined) ?? mode;
    this._keep(this._withMode(layout, now));
    return now !== was;
  }

  /** The mode a view's layout is in here, whether this device picked it or the author did. */
  modeOf(view: Types.EffectiveView): PickableMode | undefined {
    return modeIn(this._authored, LAYOUT_OF[view].layout, this._activePicks);
  }

  private _withMode(layout: Layout, mode: PickableMode, picks: Picks = this._activePicks): Picks {
    const modes = { ...picks.modes };
    // Several Days left to the author may come to a Day for want of room, and asked for they don't. So
    // in Grid the author's own mode is a choice as well, at any width.
    const own = layout === 'year' ? this._yearMode(undefined) : openingMode(this._authored, layout);
    if (layout !== 'time_grid' && mode === own) delete modes[layout];
    else modes[layout] = mode;
    return { ...picks, modes };
  }

  /** Keeps picks, on the device or for the preview. */
  private _keep(picks: Picks): void {
    if (this._host.isBeingEdited()) {
      this._previewPicks = picks;
      return;
    }
    const was = this._picks;
    this._picks = picksNothing(picks) ? NO_PICKS : picks;
    this._host.keepPicks(was, picks);
  }

  /** Takes picks and draws them, keeping the date in view. */
  private _draw(
    picks: Picks,
    motion: { fade: boolean; loadsSoon?: boolean },
    first?: () => void,
  ): void {
    this._switcher.redraw(() => {
      first?.();
      this._keep(picks);
      this.settleShown();
    }, motion);
    this._say();
  }

  /**
   * A press on a mode in the menu, or on List in Columns.
   *
   * @param shown - What was pressed
   */
  private _pick(shown: MenuChoice, keyed: boolean): void {
    // Lists that leave it no room beside them close with the same press.
    const closes = shown !== this._drawnChoice && !this._draws(shown) && this._drawsAlone(shown);
    const change = closes ? () => this._host.closeLists(keyed) : undefined;
    if (shown === 'list' || shown === 'list_columns') {
      this._pickList(shown === 'list_columns', change);
      return;
    }
    const { layout } = modeRow(shown);
    const view = viewOf({ layout, mode: shown })!;
    // Agenda's modes are views of their own, or two of one. The one drawn may stand in for one this
    // device asked for; a press on it asks for it.
    if (LAYOUT_OF[view].mode !== undefined) {
      this._switcher.chooseLayout(view, undefined, shown, change);
      this._say();
    } else this._draw(this._withMode(layout, shown), { fade: shown !== this._drawnMode }, change);
  }

  /**
   * List, in columns or in one. The place read stays, since the columns are measured where they stand,
   * and Lanes keeps what was chosen for List while the columns take its place.
   */
  private _pickList(columns: boolean, first?: () => void): void {
    const columnsIn = (picks: Picks) => this._withColumns(picks, columns);
    const picks = this._activePicks;
    const same = columnsIn(picks).columns === picks.columns;
    this._switcher.chooseLayout(
      'list',
      undefined,
      'list',
      same
        ? first
        : () => {
            first?.();
            this._keep(columnsIn(this._activePicks));
          },
    );
    this._say();
  }

  /** Picks with List in Columns or List chosen: none where that is how the author's List is drawn. */
  private _withColumns(picks: Picks, columns: boolean): Picks {
    const rest = { ...picks };
    delete rest.columns;
    const written = this._columnsWritten !== undefined;
    const lanes = this._asksLanes('list', picks);
    if (columns) return written && !lanes ? rest : { ...rest, columns: 'picked' };
    // Lanes stand before the author's columns, where they have the room.
    return !written || (lanes && this._host.listLanesFit()) ? rest : { ...rest, columns: false };
  }

  private _askFor(mode: PickableMode, count: number | undefined): void {
    const counts = { ...this._activePicks.counts };
    if (count === undefined) delete counts[mode];
    else counts[mode] = count;
    const picks = mode === 'days' ? this._several : this._activePicks;
    this._draw({ ...picks, counts }, { fade: false, loadsSoon: true });
  }

  //---------------------------------------------------------------------------
  // LANES
  //---------------------------------------------------------------------------

  /** Whether a mode is asked for in lanes: as this device has it, else as the author does. */
  private _asksLanes(mode: LaneMode, picks: Picks = this._activePicks): boolean {
    const picked = this._lanesFixed ? undefined : picks.lanes?.[mode];
    if (picked !== undefined) return picked;
    const { layout } = modeRow(mode);
    return nearest(this._authored, { layout, mode }, 'lanes')?.value === true;
  }

  /**
   * What Several Days comes to where they would be one day, which says nothing Day doesn't: their
   * days without the lanes, once somebody asked for them, and Day where that is one day too, or where
   * the author starts there with lanes and nobody asked for anything else. Undefined where they are
   * as asked, where another mode is, and where the author offers no Day and leaves nothing to give up.
   *
   * The lanes are counted before the filter, so that a press there never turns them on or off, and at
   * the width Grid is fitted to, beside a sidebar or not.
   *
   * @param picks - The picks to answer for
   * @param alone - Whether with the to-do lists beside the calendar closed
   */
  private _severalAs(picks: Picks, alone = false): 'plain' | 'day' | undefined {
    const card = this._startCard;
    const width = alone ? this._host.cardWidthPx() : this._host.gridWidthPx();
    if (!card || width === null || width <= 0) return undefined;
    if (modeIn(this._authored, 'time_grid', picks) !== 'days') return undefined;
    const asked = this._askedFor(card, picks);
    const drawn = this._host.shownFit();
    const drawnLanes = this._host.lanesDrawnIn('grid');
    const oneDay = (lanes: boolean) =>
      ViewConfig.leavesOneDay(
        this._host.gridFitConfig(
          { ...asked, time_grid: { ...asked.time_grid, lanes } } as Types.Config,
          false,
        ),
        width,
        drawn.view === 'grid' && drawn.columns > 1 && drawnLanes === lanes ? drawn : null,
      );
    const lanes = this._asksLanes('days', picks);
    if (lanes && !oneDay(true)) return undefined;
    const day = this._offersDay ? 'day' : undefined;
    if (lanes && day && !asksForDays(picks)) return day;
    // Without a Day to give way to, one day in lanes is better than one without.
    if (oneDay(false)) return day;
    return lanes ? 'plain' : undefined;
  }

  /**
   * Every lane there is, by key, of which two always stay. Asked for only where somebody may be left
   * out: a card with everybody in a lane needs no count.
   */
  private _laneKeys(card: Types.Config, { who }: Picks): ReadonlyArray<string> {
    return who || card._profiles?.others ? this._host.laneKeysToChoose() : NO_LANE_KEYS;
  }

  /** The configuration with picks, wherever it fits, worked out once for each. */
  private _askedFor(card: Types.Config, picks: Picks): Types.Config {
    const config = this._authored;
    const lanes = this._laneKeys(card, picks);
    const from = [card, config, lanes.join('\n')];
    const known = this._asked.get(picks);
    if (known && from.every((part, at) => part === known.from[at])) return known.result;
    const result = shownConfig({ card, config, picks, lanes });
    this._asked.set(picks, { from, result });
    return result;
  }

  private readonly _asked = new WeakMap<
    Picks,
    { readonly from: ReadonlyArray<unknown>; readonly result: Types.Config }
  >();

  /** Whether the author offers Day beside Several Days. */
  private get _offersDay(): boolean {
    return offeredModes(this._authored, 'time_grid').includes('day');
  }

  /** Turns the lanes of the mode on screen on or off, for this mode alone. */
  private _toggleLanes(mode: LaneMode, keyed: boolean): void {
    const on = !this._host.lanesDrawnIn(viewOf({ layout: modeRow(mode).layout, mode })!);
    const { lanes: chosen, ...rest } = this._activePicks;
    const others = { ...chosen };
    delete others[mode];
    // What is drawn without it is no choice: the author's, or in a Day in Several Days' place theirs.
    const without = this._drawnAsDay ? 'days' : mode;
    const same = this._asksLanes(without, { ...rest, lanes: others }) === on;
    const lanes = same ? others : { ...others, [mode]: on };
    const picks = Object.keys(lanes).length === 0 ? rest : { ...rest, lanes };
    const closes = on && !this._lanesFit(mode) && this._lanesFitAlone(mode);
    this._draw(
      mode === 'list' ? this._besideLanes(picks, on) : picks,
      { fade: true },
      closes ? () => this._host.closeLists(keyed) : undefined,
    );
  }

  /**
   * Picks with List's lanes just turned on or off, which are List's own: without them it is List in
   * one column, and never the author's columns that lanes had stood before.
   */
  private _besideLanes(picks: Picks, on: boolean): Picks {
    // List in Columns, waiting for a wider card, stays picked.
    if (picks.columns === 'picked') return picks;
    const rest = { ...picks };
    delete rest.columns;
    const own = picks.lanes?.list === undefined;
    if (on) return own ? rest : picks;
    if (this._columnsWritten === undefined) return rest;
    return own && !this._host.listColumnsFit() ? picks : { ...rest, columns: false };
  }

  /** Whether Several Days, as the card starts, is one day here, which goes by Day's name. */
  private get _drawnAsDay(): boolean {
    const picks = this._activePicks;
    return (
      this._host.effectiveView() === 'grid' &&
      this._host.shownColumnCount() < 2 &&
      modeIn(this._authored, 'time_grid', picks) === 'days' &&
      this._severalAs(picks) === 'day'
    );
  }

  /**
   * Who has a lane of their own, where the layout on screen draws lanes and three or more could be:
   * with two, there is nothing to leave out. Two lanes always stay, the one the others share counting
   * as one, since a single lane is none.
   *
   * @param view - The layout whose lanes are drawn, Grid for an opened day
   */
  private _ownLanes(view: Types.EffectiveView): ModeMenu['ownLanes'] {
    if (this._lanesFixed) return undefined;
    const heads = this._host.lanesToChoose(view);
    if (heads.length < 3) return undefined;
    const words = this._words;
    const { without = [], others = true } = this._shown?.result._shown?.lanesShown ?? {};
    const left = heads.filter(({ key }) => without.includes(key));
    const own = heads.length - left.length;
    return {
      label: words.ownLane,
      value: words.ownLaneCount
        .replace('{count}', () => String(own))
        .replace('{total}', () => String(heads.length)),
      open: this._lanesListed,
      hint: words.ownLaneHint,
      rows: heads.map((head) => {
        const on = !without.includes(head.key);
        return { head, on, possible: !on || own - 1 + (others ? 1 : 0) >= 2 };
      }),
      ...(left.length > 0 && {
        others: {
          label: words.othersLane,
          who: left.map(({ name }) => name).join(words.separator),
          on: others,
          possible: !others || own >= 2,
        },
      }),
      least: words.twoLanesAtLeast,
      ...(left.length > 0 && !others && { hiding: words.othersHidden }),
      onList: () => {
        this._lanesListed = !this._lanesListed;
        this._switcher.redraw(() => undefined, { fade: false });
      },
      onLane: (key) => {
        const on = without.includes(key);
        const own = this._ownAsDrawn(heads, without, key);
        // Once nobody shares the lane any more, whoever does next finds it drawn.
        this._pickWho(own, others || (on && without.length === 1));
      },
      onOthers: () => this._pickWho(this._ownAsDrawn(heads, without), !others),
    };
  }

  /**
   * Who has a lane as the menu shows it, one of them turned over: a lane drawn only because two stay
   * (`Lanes.keepTwoLanes`) is kept as drawn, and doesn't go again with the next press on another.
   */
  private _ownAsDrawn(
    heads: ReadonlyArray<LaneHead>,
    without: ReadonlyArray<string>,
    turned?: string,
  ): Record<string, boolean> {
    const own = { ...this._activePicks.who?.own };
    for (const { key } of heads) {
      const on = without.includes(key) === (key === turned);
      // As the author starts it, it is no choice.
      if (on === (this._card?._profiles?.others?.includes(key) === true)) own[key] = on;
      else delete own[key];
    }
    return own;
  }

  /** Keeps who has a lane, and whether the others' is drawn, in every layout with lanes. */
  private _pickWho(own: Readonly<Record<string, boolean>>, others: boolean): void {
    const who = { own, ...(!others && { others }) };
    this._draw(this._withWho(this._activePicks, who), { fade: true });
  }

  private _withWho(picks: Picks, { own = {}, others }: PickedLanes = {}): Picks {
    const rest = { ...picks };
    delete rest.who;
    const who: PickedLanes = {
      ...(Object.keys(own).length > 0 && { own }),
      ...(others === false && { others }),
    };
    return Object.keys(who).length === 0 ? rest : { ...rest, who };
  }

  /** Takes who has a lane as another card kept it on this device, the full size of this one. */
  adoptWho(who?: PickedLanes): void {
    if (canonicalJson(who ?? null) === canonicalJson(this._picks.who ?? null)) return;
    const picks = this._withWho(this._picks, who);
    this._switcher.redraw(
      () => {
        this._picks = picksNothing(picks) ? NO_PICKS : picks;
        this.settleShown();
      },
      { fade: false },
    );
  }

  //---------------------------------------------------------------------------
  // WHAT IS SAID
  //---------------------------------------------------------------------------

  /** Notes what a press came to, said with the range until the page is turned. */
  private _say(): void {
    this._pages.sayDates();
    const choice = this._drawnChoice;
    if (choice !== undefined)
      this._said = { choice, text: this._spoken(choice), page: this._pages.pageRequested };
  }

  /**
   * The dates on screen as the heading says them: with the mode after a press in the menu, so one
   * sentence says both, and alone again once the page is turned.
   *
   * @param range - The dates
   * @returns What is said
   */
  sayRange(range: string): string {
    const said = this._said;
    if (!said || said.page !== this._pages.pageRequested) return range;
    // Only List itself can measure whether its columns have the room, which may leave it in one.
    const text =
      said.choice === 'list_columns' && this._drawnChoice === 'list'
        ? this._spoken('list')
        : said.text;
    return `${text}${this._words.separator}${range}`;
  }

  /** Notes what is drawn as somebody opens the lists, or forgets it as they close them. */
  listsPressed(open: boolean): void {
    const choice = open ? this._drawnChoice : undefined;
    this._besideLists = choice === undefined ? null : { choice, name: this._nameOf(choice) };
  }

  /**
   * What to say once the card is drawn beside the lists just opened: where they left its mode no room,
   * and another took its place, how it comes back. Asked once.
   *
   * @returns The sentence, or undefined where the mode stayed
   */
  modeLeftToLists(): string | undefined {
    const was = this._besideLists;
    this._besideLists = null;
    const now = this._drawnChoice;
    if (!was || now === undefined || now === was.choice) return undefined;
    return this._words.listsOver.replace('{mode}', () => was.name);
  }

  private get _words(): Types.Translations {
    return Localize.getTranslations(this._host.effectiveLanguage());
  }

  //---------------------------------------------------------------------------
  // WHAT FITS
  //---------------------------------------------------------------------------

  /** The mode on screen, or undefined where what is drawn is no mode anyone picks. */
  private get _drawnMode(): PickableMode | undefined {
    const view = this._host.effectiveView();
    const { layout, mode } = LAYOUT_OF[view];
    if (view === 'list' && ViewConfig.summaryLines(this._host.config()) !== undefined) {
      return 'summary';
    }
    if (mode !== undefined) return mode;
    if (view === 'month') return this._month.drawnMode;
    if (view === 'year') return this._yearMode(this._activePicks.modes?.year);
    if (this._drawnAsDay) return 'day';
    return modeIn(this._authored, layout, this._activePicks);
  }

  /**
   * What the menu marks as drawn, for telling whether a press changed it. The configuration does not say:
   * Year reads its mode apart from it, and List in Columns is List's.
   */
  get modeDrawn(): string | undefined {
    return this._drawnChoice;
  }

  /** What is on screen as the menu lists it: List in Columns apart from List. */
  private get _drawnChoice(): MenuChoice | undefined {
    const mode = this._drawnMode;
    return mode === 'list' && this._columnsDrawn ? 'list_columns' : mode;
  }

  /** Whether the list on screen has its days in columns. */
  private get _columnsDrawn(): boolean {
    return (
      this._columnsWritten !== 1 &&
      (this.columnsPicked ?? this._columnsWritten !== undefined) &&
      !this._host.lanesDrawnIn('list') &&
      this._host.listColumnsFit()
    );
  }

  /** Whether there is no width for titles in Month's days, whatever mode was asked for. */
  private get _monthTooNarrow(): boolean {
    return this._month.modeFits('full_month') === 'width';
  }

  /** Whether the card itself has none, open to-do lists aside: Month then has its one small mode. */
  private get _monthNarrowAlone(): boolean {
    return this._month.modeFitsAlone('full_month') === 'width';
  }

  /**
   * How a side-by-side view would be drawn with a number of days, or with as many as are asked for.
   *
   * @param mode - Its mode
   * @param days - The number, or undefined for the device's or the author's
   * @param alone - Whether with the to-do lists beside the calendar closed
   * @returns The view and its columns
   */
  private _fitOf(mode: PickableMode, days?: number, alone = false): ViewConfig.ColumnFit {
    const view = viewOf({ layout: modeRow(mode).layout, mode })!;
    // Another layout's columns are fitted to the whole card: a sidebar that leaves them no room
    // gives way to them (`_layoutKeeps`).
    const width =
      view === this._host.effectiveView() && !alone
        ? this._host.measuredWidthPx()
        : this._host.cardWidthPx();
    const fit =
      mode === 'days' && this._drawnMode !== 'days'
        ? this._severalFit(alone)
        : this._host.fitConfig();
    const key = view === 'grid' ? 'time_grid' : 'column';
    const asked = days ?? (mode === 'day' ? 1 : this._activePicks.counts?.[mode]);
    const config = {
      ...fit,
      ...(asked !== undefined && {
        [key]: { ...fit[key], days_to_show: Math.max(asked, ViewConfig.configuredDays(fit, view)) },
      }),
      _shown: { ...fit._shown, atMost: asked === undefined ? {} : { [view]: asked } },
    } as Types.Config;
    if (days === undefined) return ViewConfig.resolveColumnFitIfPicked(view, config, width);
    const drawn = this._host.shownFit();
    const next = ViewConfig.resolveColumnFit(view, config, width, drawn);
    // Days that would have to scroll sideways count as fitting only up to the author's number.
    return next.columns > this._authoredDays(view) &&
      ViewConfig.columnFitCrams(view, config, width, next)
      ? drawn
      : next;
  }

  /** What Grid's width would be fitted to in Several Days, picked in the menu from another mode. */
  private _severalFit(alone: boolean): Types.Config {
    const picks = this._several;
    const card = this._startCard!;
    const config =
      this._severalAs(picks, alone) === 'plain'
        ? shownConfig({
            card,
            config: this._authored,
            picks,
            lanes: this._laneKeys(card, picks),
            several: 'plain',
          })
        : this._askedFor(card, picks);
    return this._host.gridFitConfig(config, true);
  }

  /** The author's number of days for a view. */
  private _authoredDays(view: Types.EffectiveView): number {
    const card = this._startCard!;
    const { layout } = LAYOUT_OF[view];
    if (layout !== 'time_grid') return ViewConfig.configuredDays(card, view);
    return ViewConfig.configuredDays(this._askedFor(card, AUTHORS_DAYS), view);
  }

  /** Whether a choice draws at this size, and not something in its place. */
  private _draws(mode: MenuChoice): boolean {
    if (mode === 'list_columns') return this._host.listColumnsFit();
    const view = viewOf({ layout: modeRow(mode).layout, mode })!;
    if (view === 'month') {
      // A narrow card draws one mode: the Day List, or its own Weeks over it. A wide one draws either
      // small beside open lists.
      if (this._monthNarrowAlone) return mode === this._month.drawnMode;
      return this._monthTooNarrow
        ? mode !== 'full_month'
        : this._month.modeFits(mode as ViewConfig.MonthMode) === true;
    }
    return view === 'year' || view === 'list' || this._drawsDays(mode, view);
  }

  /** The same of days side by side, which one day alone isn't: that is Day, and Several Days wait. */
  private _drawsDays(mode: PickableMode, view: Types.EffectiveView, alone = false): boolean {
    const fit = this._fitOf(mode, undefined, alone);
    const single =
      mode === 'days' && fit.columns < 2 && this._severalAs(this._several, alone) === 'day';
    return fit.view === view && !single;
  }

  /**
   * Whether a choice that has no room beside the open to-do lists draws once they are closed, as a
   * press on it does: opening them never takes a mode from the menu that the card itself has room for.
   */
  private _drawsAlone(choice: MenuChoice): boolean {
    if (this._host.cardWidthPx() === null || !this._host.listsYield()) return false;
    if (choice === 'list_columns') return this._host.listColumnsFitAlone();
    const view = viewOf({ layout: modeRow(choice).layout, mode: choice })!;
    if (view === 'month') {
      return this._month.modeFitsAlone(choice as ViewConfig.MonthMode) === true;
    }
    return view === 'year' || view === 'list' || this._drawsDays(choice, view, true);
  }

  /** The picks with Several Days among them. */
  private get _several(): Picks {
    return this._made('several', (picks) => this._withMode('time_grid', 'days', picks));
  }

  /**
   * Picks made from the ones that count now, the same object as long as those are, so what is worked
   * out for them ({@link _askedFor}) is worked out once.
   */
  private _made(name: string, make: (picks: Picks) => Picks): Picks {
    const picks = this._activePicks;
    let made = this._madePicks.get(picks);
    if (!made) this._madePicks.set(picks, (made = new Map<string, Picks>()));
    let result = made.get(name);
    if (!result) made.set(name, (result = make(picks)));
    return result;
  }

  private readonly _madePicks = new WeakMap<Picks, Map<string, Picks>>();

  /** Whether a choice the card can't draw waits for a taller one, rather than a wider. */
  private _tooLow(choice: MenuChoice): boolean {
    if (choice === 'list_columns') return this._host.listColumnsLow();
    if (choiceRow(choice).layout !== 'month') return this._dayCardsLow;
    const lacks = this._host.listsYield()
      ? this._month.modeFitsAlone('full_month')
      : this._month.modeFits('full_month');
    return lacks === 'height';
  }

  /** Whether nothing but the height keeps Day Cards from being drawn. */
  private get _dayCardsLow(): boolean {
    const fit = this._host.fitConfig();
    const tall = { ...fit, _shown: { ...fit._shown, low: false } };
    const width = this._host.measuredWidthPx();
    return (
      fit._shown?.low === true &&
      ViewConfig.resolveColumnFitIfPicked('column', tall, width).view === 'column'
    );
  }

  /** The months side by side, drawn now or not. */
  private get _months(): { readonly count: number; readonly most: number } | undefined {
    const asked = this._activePicks.counts?.month_columns;
    return this._host.yearMonths(asked ?? yearOptions(this._authored, 'month_columns').months);
  }

  /** How many days, weeks or months a mode is drawn with, or would be. */
  private _numberOf(mode: PickableMode): number {
    if (mode === 'month_columns') return this._months?.count ?? 1;
    if (mode === this._drawnMode && mode !== 'weeks') return this._host.shownColumnCount();
    if (mode !== 'weeks') return Math.max(1, this._fitOf(mode).columns);
    const asked = this._activePicks.counts?.weeks;
    if (asked !== undefined) return asked;
    return ViewConfig.monthWeekRows(this._askedFor(this._startCard!, AUTHORS_WEEKS));
  }

  /** The count's line for a mode, or undefined where there is one number to have. */
  private _count(mode: PickableMode): ModeMenu['count'] {
    const { count } = modeRow(mode);
    if (!count || !this._hasNumber(mode)) return undefined;
    const words = this._words;
    const value = this._numberOf(mode);
    const asked = this._activePicks.counts?.[mode];
    const view = viewOf({ layout: modeRow(mode).layout, mode })!;
    const least = count.most === undefined ? this._leastDays(view, count.least) : count.least;
    const more =
      count.most === undefined
        ? value < MOST_DAYS && this._fitOf(mode, value + 1).columns > value
        : value < Math.min(count.most, (view === 'year' && this._months?.most) || count.most);
    const fewer = value > least;
    if (!fewer && !more && asked === undefined && this._countHeld !== mode) return undefined;
    return {
      name: words[count.words.name] as string,
      spoken: [
        words[count.words.name],
        value,
        ...(asked === undefined ? [words.automatic] : []),
      ].join(words.separator),
      value,
      auto: { label: words.auto, spoken: words.automatic, on: asked === undefined },
      fewer: { label: words[count.words.fewer] as string, possible: fewer },
      more: { label: words[count.words.more] as string, possible: more },
      ...(asked !== undefined &&
        asked > value && { room: words.whereRoom.replace('{count}', () => String(asked)) }),
    };
  }

  /** Whether a mode's number is known: Year says its own once its file is in. */
  private _hasNumber(mode: MenuChoice): boolean {
    return mode !== 'month_columns' || this._months !== undefined;
  }

  /** The fewest days − goes down to: the author's own least, where one is written. */
  private _leastDays(view: Types.EffectiveView, least: number): number {
    const card = this._startCard!;
    const block = view === 'grid' ? card.time_grid : card.column;
    return isConfigBlock(block) && 'min_days_to_show' in block
      ? Math.max(least, ViewConfig.resolveMinDaysToShow(card, view))
      : least;
  }

  //---------------------------------------------------------------------------
  // THE MENU
  //---------------------------------------------------------------------------

  /** A mode's name on the button and in the menu: with its number, where it goes by one. */
  private _nameOf(mode: MenuChoice): string {
    const words = this._words;
    const { name, counted } = choiceRow(mode);
    if (mode === 'list_columns' || counted === undefined || !this._hasNumber(mode)) {
      return words[name] as string;
    }
    return countedText(
      words[counted] as string,
      this._numberOf(mode),
      this._host.effectiveLanguage(),
    );
  }

  /** The same for assistive technology, which hears what the number counts first. */
  private _spoken(mode: MenuChoice): string {
    const { name, counted } = choiceRow(mode);
    const own = this._words[name] as string;
    return counted === undefined || !this._hasNumber(mode)
      ? own
      : `${own}${this._words.separator}${this._nameOf(mode)}`;
  }

  /** The day a press on Day opens, short: "Thu 10", or the language's own word for today. */
  private _dayName(): string {
    const language = this._host.effectiveLanguage();
    const now = new Date();
    const day = this._pages.dayForOneDay(now);
    if (Paging.pageKey(day) === Paging.pageKey(now)) return Paging.todayWord(language);
    let format = dayFormats.get(language);
    if (!format) {
      format = new Intl.DateTimeFormat(intlLocales(language), {
        weekday: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      dayFormats.set(language, format);
    }
    return format.format(utcCalendarDay(day));
  }

  private _row(mode: MenuChoice, checked: boolean): ModeMenuRow {
    const words = this._words;
    const row = choiceRow(mode);
    const name = this._nameOf(mode);
    return {
      mode,
      label: mode === 'day' && !checked ? `${name} · ${this._dayName()}` : name,
      ...(row.counted && { spoken: this._spoken(mode) }),
      line: words[row.line] as string,
      pictogram:
        ((checked ? this._lanesDrawn : this._wouldDrawLanes(mode)) && row.lanes) || row.pictogram,
      checked,
      // List in Columns has no switch and no number of its own.
      leadsOn: mode !== 'list_columns' && (this._hasLanes(mode) || this._count(mode) !== undefined),
    };
  }

  /** Whether Grid is on screen in lanes. */
  private get _lanesDrawn(): boolean {
    return this._host.effectiveView() === 'grid' && this._host.lanesDrawnIn('grid');
  }

  /** Whether a mode of Grid's that is not on screen would come in lanes. */
  private _wouldDrawLanes(mode: MenuChoice): boolean {
    if (mode === 'day') return this._asksLanes('day');
    return mode === 'days' && this._asksLanes('days') && this._severalAs(this._several) !== 'plain';
  }

  /** Whether the author keeps lanes from viewers, in every layout: one line in Grid's block says so. */
  private get _lanesFixed(): boolean {
    const block = this._config.time_grid;
    return isConfigBlock(block) && block.lanes_switch === false;
  }

  /**
   * A mode's switch for lanes, where two or more could be drawn and the author leaves it to viewers.
   * Off and unavailable, with the reason, where the card is too narrow for them in this mode.
   */
  private _lanes(mode: PickableMode): ModeMenu['lanes'] {
    if (!isLaneMode(mode) || !this._hasLanes(mode)) return undefined;
    const view = viewOf({ layout: modeRow(mode).layout, mode })!;
    if (this._host.effectiveView() !== view) return undefined;
    const label = this._words.lanes;
    const on = this._host.lanesDrawnIn(view);
    if (on || this._lanesFit(mode) || this._lanesFitAlone(mode)) return { label, on };
    return { label, on, note: this._words.widerCard.replace('{modes}', () => label) };
  }

  /** Whether a mode has that switch, on screen or once it is picked. */
  private _hasLanes(mode: PickableMode): boolean {
    if (!isLaneMode(mode) || this._lanesFixed) return false;
    return this._host.lanesToHave(viewOf({ layout: modeRow(mode).layout, mode })!) >= 2;
  }

  /**
   * Whether the button is there for lanes alone, where it names a way of drawing nobody can change: on
   * a card whose author wrote `lanes`, never on one from before there was a button, and wherever this
   * device chose something about them, so that there is a way back.
   */
  private _offersLanesAlone(mode: PickableMode): boolean {
    if (!isLaneMode(mode)) return false;
    const { lanes, who } = this._activePicks;
    if (lanes?.[mode] !== undefined || who !== undefined) return true;
    const line = nearest(this._authored, { layout: modeRow(mode).layout, mode }, 'lanes');
    return !this._older && line !== undefined;
  }

  /**
   * Whether the mode on screen has room for lanes, asked while it draws none.
   *
   * @param mode - The mode
   * @param alone - Whether with the to-do lists beside the calendar closed
   */
  private _lanesFit(mode: LaneMode, alone = false): boolean {
    if (mode === 'list') return this._host.listLanesFit(alone);
    if (mode !== 'days') return true;
    const picks = this._made('lanes', (picks) => ({
      ...picks,
      lanes: { ...picks.lanes, days: true },
    }));
    return this._severalAs(picks, alone) === undefined;
  }

  /** Whether it has once the open to-do lists are closed, as turning lanes on does then. */
  private _lanesFitAlone(mode: LaneMode): boolean {
    return this._host.listsYield() && this._lanesFit(mode, true);
  }

  /** The most columns the author lets List have, or undefined where no line says. */
  private get _columnsWritten(): number | undefined {
    const place = { layout: 'agenda', mode: 'list' } as const;
    return columnsLimit(nearest(this._authored, place, 'columns')?.value);
  }

  /**
   * Whether this viewer picked List in Columns or List; undefined where they did neither or may not,
   * and while Agenda draws another mode.
   */
  get columnsPicked(): boolean | undefined {
    const { columns } = this._activePicks;
    if (columns === undefined || !this._mayPickColumns || this._drawnMode !== 'list') {
      return undefined;
    }
    return columns !== false;
  }

  /** Whether List, as Agenda is asked for, has its days in columns where they fit without lanes. */
  get asksColumns(): boolean {
    if (this._columnsWritten === 1 || this.modeOf('list') !== 'list') return false;
    const picked = this._mayPickColumns ? this._activePicks.columns : undefined;
    return picked === undefined ? this._columnsWritten !== undefined : picked !== false;
  }

  /**
   * Whether the menu over the layout drawn has List in Columns beside Agenda's modes, or says what it
   * waits for.
   */
  get offersColumns(): boolean {
    return LAYOUT_OF[this._host.effectiveView()].layout === 'agenda' && this._mayPickColumns;
  }

  /** Whether viewers may pick it at all: with List offered, unless the author keeps one column. */
  private get _mayPickColumns(): boolean {
    return (
      this.keepsPicks &&
      this._columnsWritten !== 1 &&
      offeredModes(this._authored, 'agenda').includes('list')
    );
  }

  /**
   * The button over an opened day, whose modes are those of the view behind it: Day's switch for
   * lanes alone. A press is this viewer's choice for Grid's Day, as it is there.
   */
  private _dayMenu(): ModeMenu | undefined {
    const on = this._host.dayLanes();
    if (on === undefined || this._lanesFixed) return undefined;
    const words = this._words;
    const day = words.modeDay as string;
    const row = modeRow('day');
    const ownLanes = on ? this._ownLanes('grid') : undefined;
    if (!this._host.modeMenuOpen()) this._lanesListed = false;
    return {
      label: on ? `${day} · ${words.lanes}` : day,
      ...(on && { brief: words.lanes }),
      pictogram: (on && row.lanes) || row.pictogram,
      form: 'full',
      name: words.modeNow.replace('{mode}', () => (on ? day + words.separator + words.lanes : day)),
      inert: false,
      alone: false,
      rows: [],
      lanes: { label: words.lanes, on },
      ...(ownLanes && { ownLanes }),
      said: '',
      onPick: () => undefined,
      onStep: () => undefined,
      onAuto: () => undefined,
      onLanes: () =>
        this._switcher.redraw(
          () => {
            const picks = this._activePicks;
            this._keep({ ...picks, lanes: { ...picks.lanes, day: !on } });
            this.settleShown();
          },
          { fade: true },
        ),
    };
  }

  /**
   * What the way back from an opened day calls the view it leads to: the switcher's name for it, for
   * Grid too, whose number of days would read as another mode beside the day's own.
   */
  get layoutName(): string {
    const view = this._host.effectiveView();
    return this._words[ENTRY_LABEL_KEYS[LAYOUT_OF[view].layout]];
  }

  /** Whether this viewer turned a Day's lanes on or off; undefined where they did neither or may not. */
  get dayLanesPicked(): boolean | undefined {
    return this._lanesFixed ? undefined : this._activePicks.lanes?.day;
  }

  /**
   * What the mode button and its menu hold now, or undefined where there is nothing to choose: one
   * mode that draws, no number and no switch.
   *
   * @returns The menu, for the toolbar, its button drawn in full
   */
  modeMenu(): ModeMenu | undefined {
    if (!this._card || !this.keepsPicks) return undefined;
    if (this._host.dayIsOpen()) return this._dayMenu();
    const words = this._words;
    const drawn = this._drawnMode;
    if (drawn === undefined) return undefined;
    const shown = this._drawnChoice!;
    const { layout } = modeRow(drawn);
    const offered = PICKABLE.filter(
      (mode) =>
        offeredModes(this._authored, layout).includes(mode) ||
        (mode === 'dates' && layout === 'year' && this._yearAddsDates),
    ).flatMap((mode): MenuChoice[] =>
      mode === 'list' && this.offersColumns ? [mode, 'list_columns'] : [mode],
    );
    const drawable = offered.filter(
      (each) => each === shown || this._draws(each) || this._drawsAlone(each),
    );
    const open = this._host.modeMenuOpen();
    if (!open) {
      this._countHeld = null;
      this._lanesListed = false;
    }
    const count = this._count(drawn);
    this._countHeld = count ? drawn : null;
    // Columns have no lanes beside them: they are List's.
    const lanes = shown === 'list_columns' ? undefined : this._lanes(drawn);
    const view = this._host.effectiveView();
    const ownLanes = this._host.lanesDrawnIn(view) ? this._ownLanes(view) : undefined;
    if (drawable.length < 2 && !count) {
      if (!(lanes || ownLanes) || !this._offersLanesAlone(drawn)) return undefined;
    }

    const single = drawn === 'days' && this._numberOf(drawn) === 1;
    const name = single ? (words.modeDay as string) : this._nameOf(shown);
    // Said whether or not this viewer may switch them.
    const laned = this._lanesDrawn;
    const label = laned ? `${name} · ${words.lanes}` : name;
    // The Day List is there in a narrow card's own Weeks, as their list: nothing to widen for.
    const missing = offered.filter((each) => !drawable.includes(each) && each !== 'day_list');
    const needs = (['widerCard', 'tallerCard'] as const).flatMap((need) => {
      const these = missing.filter((each) => this._tooLow(each) === (need === 'tallerCard'));
      const names = these.map((each) => words[choiceRow(each).name]).join(words.separator);
      return these.length === 0 ? [] : [words[need].replace('{modes}', () => names)];
    });
    const row = choiceRow(shown);
    return {
      label,
      ...(laned && { brief: single || drawn === 'day' ? words.lanes : name }),
      pictogram: (laned && row.lanes) || row.pictogram,
      form: 'full',
      name: words.modeNow.replace(
        '{mode}',
        () => `${this._spoken(shown)}${laned ? words.separator + words.lanes : ''}`,
      ),
      inert: this._host.isBeingEdited() && !this._host.previewCanSwitch(),
      alone: true,
      // Twice as long as List's, whose place it takes: chips that stand beside that one would fold.
      ...(shown === 'list_columns' && { yields: true }),
      rows: drawable.length < 2 ? [] : drawable.map((each) => this._row(each, each === shown)),
      ...(count && { count }),
      ...(lanes && { lanes }),
      ...(ownLanes && { ownLanes }),
      ...(needs.length > 0 && { missing: needs }),
      said: open && this._said ? this.sayRange(this._pages.rangeShown()) : '',
      onOpen: () => this._host.judgeListColumns(),
      onPick: (choice, keyed) => this._pick(choice as MenuChoice, keyed),
      onStep: (by) => this._askFor(drawn, this._numberOf(drawn) + by),
      onAuto: () => this._askFor(drawn, undefined),
      onLanes: (keyed) => {
        if (isLaneMode(drawn)) this._toggleLanes(drawn, keyed);
      },
    };
  }
}
