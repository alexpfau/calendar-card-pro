/**
 * The header toolbar: the card's own controls, in the header above the events.
 *
 * The toolbar exists only while it holds a control, so a card with none renders exactly as
 * it did before there was a toolbar. With one it is two rows. The action row holds what acts
 * on the card, each in a fixed place: the calendar filter and add at its start, then any
 * buttons the configuration adds of its own, the view switcher in its middle, reset, refresh
 * and search at its end. The heading row comes last, right above the days: the month the page on screen
 * starts in, under the card's title, which shrinks to a small label over it, the date
 * navigation (previous, home and next) at the row's end, and, where they fit, a chip per
 * calendar in its middle, under the switcher.
 * The month opens a date picker. Where the chips do not all fit, the filter folds into a button
 * at the start of the action row instead (`legend.ts`). Where the start of the action row runs
 * out of room, its last controls fold into one menu button after the ones it still draws
 * (`utils/toolbar-fold.ts`).
 *
 * Every control shares one look: a neutral gray pill, the selected view raised out of its track,
 * so the bar never competes with the events for attention. Color shows only on the control in
 * use: the card's hover color, its accent, laid over the gray under the pointer and while
 * pressed, and the theme's primary color as the keyboard focus ring.
 *
 * Each control is either an icon or words, never both, and which is fixed per control rather
 * than configured. The commands (the filter, add, the configuration's own buttons, reset,
 * refresh, search and the arrows) are icons, named by Home Assistant's own words in their tooltips and
 * for assistive technology, or by the configuration's own for its buttons. The views are
 * words, which say what a pictogram cannot, until the card is too narrow for them; then they too
 * are pictograms. The month and the chips are words.
 */

import {
  mdiAlertCircleOutline,
  mdiCheck,
  mdiChevronLeft,
  mdiChevronRight,
  mdiClose,
  mdiDockLeft,
  mdiDotsVertical,
  mdiFullscreen,
  mdiHome,
  mdiHomeOutline,
  mdiMagnify,
  mdiMenuDown,
  mdiPlus,
  mdiRefresh,
  mdiUndoVariant,
} from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';
import { AsyncDirective } from 'lit/async-directive.js';
import { Directive, type DirectiveResult, type ElementPart, directive } from 'lit/directive.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import { fadeEdges } from './edge-fade';
import {
  CalendarLegend,
  drawsFilterButton,
  renderLegendButton,
  renderLegendChips,
  renderLegendStatus,
  renderOnlyLine,
} from './legend';
import * as Menu from './menu';
import { type ModeMenu, renderModeMenu, renderTitleModes } from './mode-menu';
import { renderPictogram } from './pictogram';
import { setSurfaceColor, surfaceColor } from './surface';
import { TODOS_PICTOGRAM, VIEW_PICTOGRAMS } from './view-pictograms';
import { TIMING } from '../config/constants';
import * as Types from '../config/types';
import type { View } from '../config/v8/types';
import { UNLOCALIZED_ADD_EVENT_NAME } from '../interaction/add-event';
import { startSwitcherSwipe } from '../interaction/switcher-swipe';
import { prefersReducedMotion } from '../utils/media';
import type { MonthHeadingText } from '../utils/paging';
import { type SwitchSide, switchSide } from '../utils/switch-motion';
import * as TextDirection from '../utils/text-direction';
import type { StartControl, StartPlan } from '../utils/toolbar-fold';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** A pointer's press on a toolbar button: where it was, in viewport coordinates, and by what. */
export interface ButtonPress {
  x: number;
  y: number;
  pointerType: string;
}

/** What the card hands the wrapper when it should draw an add-event button. */
export interface AddEventButton {
  /** Home Assistant's own words for the button, or undefined when it offers none. */
  label: string | undefined;
  /**
   * Runs on activation, handed the button, and for a pointer's press where it was and the kind
   * of pointer (`mouse`, `touch`, `pen`); undefined for a key.
   */
  onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
}

/** One button the configuration adds to the toolbar, as the card hands it to the wrapper. */
export interface CustomButton {
  /** The icon it draws, as configured, such as `mdi:arrow-left`. */
  icon: string;
  /** Its accessible name, and its row's words in the menu where it folds into one. */
  label: string;
  /**
   * Its tooltip: the configured name or Home Assistant's own word; undefined where `label` is
   * English for assistive technology alone.
   */
  tooltip: string | undefined;
  /**
   * Runs on activation, handed the button to point at, and for a pointer's press where it was and
   * the kind of pointer; undefined for a key. From the menu, the button handed over is the menu
   * button, since the row pressed goes with the menu.
   */
  onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
}

/**
 * What the card hands the wrapper where the start of the action row cannot hold all its controls:
 * which it draws, which fold into the menu button after them, and the menu's name.
 */
export interface StartFold {
  /** The planner's answer (`planStartGroup`), two or more controls in its menu. */
  plan: StartPlan;
  /** Home Assistant's own word for the menu button, or undefined when it offers none. */
  menuName: string | undefined;
  /** True while the card is being edited: everything is drawn, and the menu opens nothing. */
  inert: boolean;
}

/**
 * Where a refresh stands. `turning` while the card loads, and after a refresh someone asked
 * for for at least one turn, however quickly the load ends; then `done`, or `failed` when a
 * calendar could not be loaded, for a moment; `idle` otherwise.
 */
export type RefreshPhase = 'idle' | 'turning' | 'done' | 'failed';

/** What the card hands the wrapper when it should draw the refresh button. */
export interface RefreshButton {
  /** Home Assistant's own word for it, or undefined when it offers none. */
  label: string | undefined;
  /** Where the refresh stands; in any phase but `idle`, a press does nothing. */
  phase: RefreshPhase;
  /**
   * True while it turns for a load the card started itself, such as a page not loaded yet or a
   * scheduled refresh, rather than one someone asked for. The icon then turns only once the load
   * has lasted a moment, so one that ends at once never flickers it.
   */
  unasked?: boolean;
  onActivate: () => void;
}

/** What the card hands the wrapper when it should draw the search button. */
export interface SearchButton {
  /** Home Assistant's own word for it, or undefined when it offers none. */
  label: string | undefined;
  /**
   * Runs on activation, handed the button, and for a pointer's press where it was and the kind
   * of pointer (`mouse`, `touch`, `pen`); undefined for a key.
   */
  onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
}

/** What the card hands the wrapper when it should draw the button that opens it full size. */
export interface OverlayButton {
  /** The card's own words for it: "Open full size". */
  label: string;
  /**
   * Runs on activation, handed the button, and for a pointer's press where it was and the kind
   * of pointer; undefined for a key.
   */
  onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
}

/** What the card in an overlay hands the wrapper for the button that closes it. */
export interface CloseButton {
  /** Home Assistant's own word for it, or undefined when it offers none. */
  label: string | undefined;
  onActivate: () => void;
}

/** What the card hands the wrapper when it should draw the reset button. */
export interface ResetButton {
  /** Home Assistant's own word for it, or undefined when it offers none. */
  label: string | undefined;
  /**
   * True while the card shows something its configuration does not: a press then undoes it.
   * False hides the button, keeping its room, and a press does nothing.
   */
  active: boolean;
  /**
   * Set for a moment after a press did its work: `showing` while the button shows a check instead
   * of hiding, so the press is seen to have worked, then `leaving` while it fades out still
   * showing it, so the U-turn never reappears on the way out.
   */
  confirmation?: 'showing' | 'leaving';
  onActivate: () => void;
}

/**
 * An empty, inert slot of a control's width, where one body keeps a control's room without drawing
 * it: `◧` where it is not drawn but may be in the other, + where its body has nothing to add to. The plan is the calendar body's, so the start group
 * keeps its width and the switcher stays where it is on a switch (spec §7.10).
 * `renderStartGroup` decides where it goes.
 */
const SLOT = html`<span class="todos-slot" aria-hidden="true" inert></span>`;

/**
 * The + the row draws: the calendar's, or in the To-dos body the to-do one, where a list can take
 * a to-do.
 *
 * @param toolbar - The controls the card wants
 * @returns The button, or undefined for none
 */
function addButtonOf(toolbar: Omit<HeaderToolbar, 'labeled'>): AddEventButton | undefined {
  return toolbar.body === 'todos' ? toolbar.todoAdd : toolbar.addEvent;
}

/** The to-do sidebar's button, `◧`, first in the action row on a card with to-do lists. */
export interface TodosButton {
  /** Pressed while the sidebar, or the To-dos view's rail, shows. */
  pressed: boolean;
  /** "To-do lists". */
  name: string;
  /** The id of the region it shows and hides. */
  controls: string;
  /** Overdue to-dos in words, which it says and marks with a dot, where it is what does. */
  overdue?: string;
  /** True while the card is being edited: drawn, and pressing it does nothing. */
  inert: boolean;
  onActivate: () => void;
}

/** One entry of the switcher: a layout, whichever of its modes is drawn, or To-do. */
export interface ViewOption {
  view: View;
  /** Its name in the card's language. */
  label: string;
  /** The view its pictogram shows, where that is not the layout's own: the minimal switcher's. */
  drawnAs?: Types.EffectiveView;
}

/** What the card hands the wrapper when it should draw the view switcher. */
export interface ViewSwitcher {
  /** Every entry, in the switcher's order. */
  views: ReadonlyArray<ViewOption>;
  /**
   * The entry marked as current: the layout drawn, which is Agenda where a narrow card draws the
   * list in place of the layout asked for and the switcher offers it, or To-do while that view
   * shows.
   */
  selected: View;
  /** Position in the swipe order when the marked layout is a stand-in for the requested one. */
  swipeFrom?: View;
  /**
   * The layout under the To-dos view, which the collapsed switcher's pill always shows and names;
   * `selected` where it is a layout.
   */
  layout?: View;
  /** The switcher's name in the card's language, "Layout", for its group and its menu. */
  name: string;
  /** The collapsed switcher's name and tooltip, the selected view's included: "Layout: Month". */
  currentName: string;
  /**
   * True where the row has no room for a segment per view, after every start control that can
   * fold has: one button then stands for the switcher, opening a menu of the views
   * (`utils/toolbar-fold.ts`).
   */
  collapsed?: boolean;
  /** True while the card is being edited: everything is drawn, and the menu opens nothing. */
  inert: boolean;
  /** The collapsed pill's pressed state, where To-dos sits beside it; absent otherwise. */
  pillPressed?: 'true' | 'false';
  /**
   * The minimal switcher: the layout underneath and To-dos, on a card with lists whose toolbar
   * draws no switcher of its own. Its layout segment returns to the calendar and changes no
   * layout, so it has no menu and never collapses.
   */
  fixed?: boolean;
  /** Overdue to-dos in words, which the To-do entry says and marks with a dot, where it does. */
  overdue?: string;
  onSelect: (view: View, side?: SwitchSide) => void;
  /**
   * The split pill's press while To-dos shows, which returns to the calendar and picks nothing:
   * the pill shows the layout drawn, the list where it stands in for a held pick, so a press on
   * it is no choice of the list (backlog item 663). It carries the pill's side for the motion, as
   * `onSelect` does; `onSelect` with the pill's layout where absent.
   */
  onReturn?: (side?: SwitchSide) => void;
}

/** What the card hands the wrapper for the month heading, drawn whenever the toolbar is. */
export interface MonthHeading {
  /** The month and year the page on screen starts in, in the form drawn. */
  text: MonthHeadingText;
  /**
   * Every month's heading in the form drawn. The heading keeps the room of the widest, so
   * paging changes the words and never moves a control.
   */
  reserve: ReadonlyArray<MonthHeadingText>;
  /**
   * Every month in full, which the card measures to decide whether the full form fits
   * (`_syncMonthFit`), whichever form is drawn.
   */
  full: ReadonlyArray<MonthHeadingText>;
  /** True while a shorter form is drawn, because the full one does not fit. */
  short: boolean;
  /** The heading in full, which assistive technology hears while a shorter form is drawn. */
  spoken?: string;
  /** Where the words may change without a draw, what changes them ({@link HeadingWords}). */
  words?: HeadingWords;
  /** Month and Day share these words, their picker space, and the same ink nodes. */
  sharedTitle?: boolean;
  titleBudget?: number;
  /**
   * The room the widest month and the most a day may say take, which the title keeps beside chips that
   * scroll, so paging moves none of them. In CSS pixels.
   */
  titleRoom?: number;
  /** All an opened day may say beside its month, for the card to measure (`facts-probe.ts`). */
  factsProbe?: TemplateResult;
  titleModes?: Parameters<typeof renderTitleModes>[0];
  /** True beside the mode button's pictogram, where the row's spacing closes up. */
  tight?: boolean;
  /** True where even the shortest leaves the controls beside it no room, which then stand below. */
  wraps?: boolean;
  /** True where the widest day takes two lines there, which every day then keeps. */
  doubled?: boolean;
  /** Every month in its shorter forms, measured as {@link full} is, once the full one does not fit. */
  shorter?: ReadonlyArray<ReadonlyArray<MonthHeadingText>>;
  /**
   * What follows the heading's words on their line, where the heading names a single day: what
   * that day's own header would say besides its date (`opened-day.ts`).
   */
  after?: TemplateResult;
  /**
   * The dates on screen, in the card's language: the heading's tooltip, and what assistive
   * technology announces when they change.
   */
  range: string;
  /** What is announced in its place, where a press said more than the dates; the dates otherwise. */
  said?: string;
  /**
   * Whether they changed as a reader scrolled on, which nobody announces. They are heard again without
   * a draw (`PagesController._leaveOff`), so the binding reads what the element says (`live`).
   */
  unsaid?: boolean;
  /**
   * The mark the dates are drawn between, in the tooltip and the hidden live region, where the
   * card's language runs against the dashboard. Both are laid out in the dashboard's direction,
   * so without it "16.–22. Nov." read ".Nov .22–.16" there. `''` or absent everywhere else,
   * which draws them as they always were. See `TextDirection.languageMark`.
   */
  languageMark?: TextDirection.LanguageMark;
}

/** What the card hands the wrapper when it should draw the date navigation. */
export interface DateNavigation {
  /** The home button's name: "Today", or the day the card's own window starts on. */
  homeName: string;
  /**
   * The mark the home button's name is drawn between, as its tooltip and accessible name, where
   * the card's language runs against the dashboard: a tooltip is laid out in the button's
   * direction, so without it "tors. 12. nov." read ".tors. 12. nov" there. `''` or absent
   * everywhere else. The arrows' names are Home Assistant's, in the dashboard's own language,
   * and take none. See `TextDirection.languageMark`.
   */
  languageMark?: TextDirection.LanguageMark;
  /**
   * Home Assistant's names for the arrows, shown as their tooltips, or undefined when it has
   * none; the arrows are then named in English for assistive technology alone.
   */
  previousName: string | undefined;
  nextName: string | undefined;
  /** True while the card is being edited: everything is drawn, and nothing opens or moves. */
  inert: boolean;
  /** Which way there is no other page; absent where pages go on both ways. */
  ends?: { readonly previous: boolean; readonly next: boolean };
  /** Which way a press has still to be answered; absent where every one is at once. */
  waits?: { readonly previous: boolean; readonly next: boolean };
  /**
   * There for a moment after a press on home brought the card back: home then shows a filled
   * house on the success wash, as reset and refresh show a check, until it is told to end.
   */
  homeConfirming?: HomeMark;
  onPrevious: () => void;
  /** Hears a press begin on one of them, before it turns anything. */
  onPress?: () => void;
  /** `keyboard` says that a key pressed it, not a pointer. */
  onHome: (keyboard: boolean) => void;
  onNext: () => void;
  onOpenPicker: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
  /** Hears a pointer come down on the picker's button itself. */
  onPressPicker?: () => void;
}

/** The controls the card wants in its header toolbar. No control draws no toolbar. */
export interface HeaderToolbar {
  /**
   * Whether the card is wide enough for the view switcher to name its views in words. Its
   * pictograms otherwise, each named by its view's word for assistive technology and as its
   * tooltip. The commands are icons either way.
   */
  labeled?: boolean;
  /**
   * Whether the heading row draws its date navigation and chips nearly as large as the action
   * row's buttons (`toolbar.size: large`), for a touch screen. They are smaller otherwise.
   */
  large?: boolean;
  /** The month heading, which the heading row carries whenever the toolbar is drawn. */
  heading?: MonthHeading;
  /** Previous, home and next beside the month, which then opens a date picker. */
  navigation?: DateNavigation;
  /** The mode button before them, where the layout on screen has something to choose. */
  modes?: ModeMenu;
  /** The way back from what was opened inside the card, before both. */
  wayBack?: TemplateResult;
  /**
   * The calendar filter: chips in the middle of the heading row, or, folded, a button leading the
   * action row.
   */
  legend?: CalendarLegend;
  /** The view switcher, in the middle of the action row. */
  viewSwitcher?: ViewSwitcher;
  /** `◧`, the to-do sidebar's button, first in the action row. */
  todos?: TodosButton;
  /**
   * Room kept where `◧` is not drawn but will be, so a switch between the calendar and the To-dos
   * view leaves the switcher where it is (`utils/toolbar-fold.ts` › `ActionRow.spacerPx`).
   */
  todosSlot?: boolean;
  /**
   * The To-dos view's body (spec §7.10): the calendar body's controls and fold plan, unchanged, the
   * filter included, which hides lists there too (backlog item 670) and is always its button there
   * (backlog item 708); the heading row holding the title, `◧` toggling the rail, + adding a to-do,
   * and search finding the to-dos (backlog item 530).
   */
  body?: 'todos';
  /** `◧` for the To-dos view's rail, where the rail can show; its slot stays empty otherwise. */
  railButton?: TodosButton;
  /** + in the To-dos view, where a list can take a to-do; its slot stays empty otherwise. */
  todoAdd?: AddEventButton;
  /**
   * +'s room, where the calendar body has no calendar to write to but the To-dos view's lists can
   * take a to-do: kept empty in the calendar, filled by `todoAdd` in the To-dos view, so one fold
   * plan serves both.
   */
  addSlot?: boolean;
  /** Whether the card has a title, without which the To-dos body draws no heading row. */
  titled?: boolean;
  /** The reset button, at the end of the action row, before refresh. */
  reset?: ResetButton;
  /** The refresh button, at the end of the action row, before search. */
  refresh?: RefreshButton;
  /** The search button, last in the action row, after refresh. */
  search?: SearchButton;
  /** The button opening the card full size, after search, where the overlay draws Close. */
  overlay?: OverlayButton;
  /**
   * In an overlay, the button closing it: last in the action row, after search, or at the end of
   * the heading row where the action row would hold nothing else (`closeInActionRow`).
   */
  close?: CloseButton;
  /** The add-event button, at the start of the action row, after a folded filter. */
  addEvent?: AddEventButton;
  /** The configuration's own buttons, after add, in the order written. */
  customButtons?: ReadonlyArray<CustomButton>;
  /**
   * Where the start of the action row cannot hold all its controls, the ones it draws and the
   * ones folded into its menu; undefined draws every one.
   */
  startFold?: StartFold;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * The arrows' accessible names when Home Assistant has none, under the rule the add button's
 * follows (`UNLOCALIZED_ADD_EVENT_NAME`).
 */
const UNLOCALIZED_PREVIOUS_NAME = 'Previous';
const UNLOCALIZED_NEXT_NAME = 'Next';

/** The refresh button's accessible name when Home Assistant has none, under the same rule. */
export const UNLOCALIZED_REFRESH_NAME = 'Refresh';

/** The reset button's accessible name when Home Assistant has none, under the same rule. */
export const UNLOCALIZED_RESET_NAME = 'Reset';

/** The search button's accessible name when Home Assistant has none, under the same rule. */
export const UNLOCALIZED_SEARCH_NAME = 'Search';

/** The close button's accessible name when Home Assistant has none, under the same rule. */
export const UNLOCALIZED_CLOSE_NAME = 'Close';

/** The close button's class, by which the overlay finds it to start focus there. */
export const CLOSE_BUTTON_CLASS = 'close-button';

/**
 * The accessible name of a button of the configuration's own that runs `back` and has no name,
 * when Home Assistant has no word for it, under the same rule.
 */
export const UNLOCALIZED_BACK_NAME = 'Back';

/** The menu button's accessible name when Home Assistant has none, under the same rule. */
const UNLOCALIZED_MENU_NAME = 'Menu';

/**
 * The menu the start of the action row folds its last controls into, to the controller every
 * toolbar menu shares (`menu.ts`): its kind, and the stand-ins its surface is read off.
 */
const OVERFLOW_MENU: Menu.MenuParts = {
  kind: 'overflow',
  surface: 'custom-menu-surface',
  page: 'custom-menu-page',
};

/** The menu the collapsed view switcher opens, to the same controller. */
const LAYOUT_MENU: Menu.MenuParts = {
  kind: 'layout',
  surface: 'layout-menu-surface',
  page: 'layout-menu-page',
};

/** The view whose pictogram stands for each layout in the switcher. */
const ENTRY_PICTOGRAMS = {
  agenda: 'list',
  time_grid: 'grid',
  month: 'month',
  year: 'year',
} as const satisfies Record<Exclude<View, 'todos'>, Types.EffectiveView>;

/** The card string naming each entry of the switcher. */
export const ENTRY_LABEL_KEYS = {
  agenda: 'viewAgenda',
  time_grid: 'viewGrid',
  month: 'viewMonth',
  year: 'viewYear',
  todos: 'viewTodos',
} as const satisfies Record<View, keyof Types.Translations>;

/** The card string naming each view by itself, List and Day Cards by their modes. */
export const VIEW_LABEL_KEYS = {
  list: 'viewList',
  column: 'modeDayCards',
  grid: 'viewGrid',
  month: 'viewMonth',
  year: 'viewYear',
} as const satisfies Record<Types.EffectiveView, keyof Types.Translations>;

//-----------------------------------------------------------------------------
// RENDERING
//-----------------------------------------------------------------------------

/**
 * Keep a press on a toolbar control from also becoming a press on the card. Month view's
 * "+N more" keeps its presses the same way.
 *
 * Only the controls keep their presses: each button, and the two groups drawn as one, the view
 * switcher's track and the date arrows, whose gaps are a near miss rather than room. The rows
 * around them are the card's, as the space around an event is, so a press there runs the card's
 * tap and hold and can swipe, and the ripple answers it.
 *
 * `pointerdown` is what arms the card's tap and hold gesture, and the card captures the
 * pointer there, so stopping it is what keeps the card's `tap_action` and `hold_action`
 * out of a press on the control. `click` is stopped so nothing above the card mistakes
 * the press for a tap on the card. `keydown` is deliberately left alone: the card already
 * ignores keys aimed at anything but itself, and stopping every key would hide them from
 * Home Assistant's own keyboard shortcuts.
 *
 * @param ev - The event to keep inside the control
 */
export function stopCardGesture(ev: Event): void {
  ev.stopPropagation();
}

/**
 * Keeps a mouse's press on a button among the days from the card. A finger's may turn the page from there
 * (`Activation.startsOnMore`).
 *
 * @param ev - The press
 */
export function keepsMouse(ev: PointerEvent): void {
  if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') stopCardGesture(ev);
}

/**
 * Where a press on a button was and by what, or undefined for a key: a click a key made on a
 * button has no detail, while a pointer's counts its clicks.
 *
 * @param ev - The button's click
 * @returns The press, for a pointer's click
 */
function pressOf(ev: MouseEvent): ButtonPress | undefined {
  const pointerType = (ev as Partial<PointerEvent>).pointerType || 'mouse';
  return ev.detail > 0 ? { x: ev.clientX, y: ev.clientY, pointerType } : undefined;
}

/**
 * Render the add-event button.
 *
 * A native button rather than `ha-button`, styled from Home Assistant's theme variables:
 * the card names as few of Home Assistant's elements as it can, because their names and
 * attributes change without notice.
 *
 * An icon, a plus. Home Assistant's own words name it and show as its tooltip; the English
 * fallback names it and nothing else.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderAddEventButton(button: AddEventButton): TemplateResult {
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    button.onActivate(ev.currentTarget as HTMLElement, pressOf(ev));
  };

  return html`<button
    type="button"
    class="toolbar-button add-event-button"
    aria-label=${button.label ?? UNLOCALIZED_ADD_EVENT_NAME}
    title=${button.label ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiPlus}></path>
    </svg>
  </button>`;
}

/**
 * Render one of the configuration's own buttons.
 *
 * A command like every other: the same pill, the same 20px icon, the same hover, focus ring and
 * touch target, through the same classes. The icon is the configuration's, drawn by Home
 * Assistant's own `ha-icon`, as the card's labels are, so any icon Home Assistant can draw works
 * here. Named by its configured name, which is also its tooltip.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderCustomButton(button: CustomButton): TemplateResult {
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    button.onActivate(ev.currentTarget as HTMLElement, pressOf(ev));
  };

  return html`<button
    type="button"
    class="toolbar-button custom-button"
    aria-label=${button.label}
    title=${button.tooltip ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <ha-icon class="custom-button-icon" icon=${button.icon} aria-hidden="true"></ha-icon>
  </button>`;
}

/**
 * The start group's controls in the order the action row draws them: `◧` on a card with to-do
 * lists, the filter's button where the filter is folded or drawn beside the chips, add, then the
 * configuration's own buttons in the order written, in both bodies (backlog item 670). The planner
 * folds from the end of this list, and never its pinned controls.
 *
 * @param toolbar - The controls the card wants
 * @returns The start group's controls
 */
export function startControls(toolbar: Omit<HeaderToolbar, 'labeled'>): StartControl[] {
  return [
    ...(toolbar.todos ? [{ kind: 'todos' as const }] : []),
    ...(foldedLegend(toolbar) ? [{ kind: 'filter' as const }] : []),
    ...(toolbar.addEvent || toolbar.addSlot ? [{ kind: 'add' as const }] : []),
    ...(toolbar.customButtons ?? []).map((_button, index) => ({ kind: 'button' as const, index })),
  ];
}

/**
 * Render one control of the start group in the row.
 *
 * @param toolbar - The controls the card wants
 * @param control - Which control
 * @returns The control, or nothing for one the toolbar does not hold
 */
function renderStartControl(
  toolbar: HeaderToolbar,
  control: StartControl,
): TemplateResult | typeof nothing {
  const todosBody = toolbar.body === 'todos';
  switch (control.kind) {
    case 'todos':
      if (todosBody) return toolbar.railButton ? renderTodosButton(toolbar.railButton) : SLOT;
      if (toolbar.todos) return renderTodosButton(toolbar.todos);
      return toolbar.todosSlot ? SLOT : nothing;
    case 'filter': {
      const legend = foldedLegend(toolbar);
      return legend ? renderLegendButton(legend, drawsLegendChips(toolbar)) : nothing;
    }
    case 'add': {
      const add = addButtonOf(toolbar);
      if (add) return renderAddEventButton(add);
      return (todosBody && toolbar.addEvent) || toolbar.addSlot ? SLOT : nothing;
    }
    case 'button': {
      const button = toolbar.customButtons?.[control.index];
      return button ? renderCustomButton(button) : nothing;
    }
  }
}

/**
 * The folded controls the start group's menu draws a row for, in its order: those of the plan's
 * that the toolbar holds, as a body that offers no add leaves add out.
 *
 * @param toolbar - The controls the card draws
 * @returns The controls, none where nothing folds
 */
export function menuControls(toolbar: HeaderToolbar): StartControl[] {
  return (toolbar.startFold?.plan.overflow ?? []).filter(
    (control) => menuRowFor(toolbar, control) !== undefined,
  );
}

/**
 * What a row of the menu shows and runs for one folded control: its icon, its name in words, and
 * the action its button runs, handed the menu button to point at, since the row goes with the
 * menu. Add folded in opens the event popover under the menu button, as a button of the
 * configuration's own that adds an event does.
 *
 * @param toolbar - The controls the card wants
 * @param control - Which control
 * @returns The row, or undefined for one the toolbar does not hold
 */
function menuRowFor(
  toolbar: HeaderToolbar,
  control: StartControl,
):
  | {
      icon: TemplateResult;
      label: string;
      onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void;
    }
  | undefined {
  const add = addButtonOf(toolbar);
  if (control.kind === 'add' && add) {
    return {
      icon: html`<svg
        class="toolbar-button-icon custom-menu-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d=${mdiPlus}></path>
      </svg>`,
      label: add.label ?? UNLOCALIZED_ADD_EVENT_NAME,
      onActivate: add.onActivate,
    };
  }
  const button = control.kind === 'button' ? toolbar.customButtons?.[control.index] : undefined;
  if (!button) return undefined;
  return {
    icon: html`<ha-icon class="custom-menu-icon" icon=${button.icon} aria-hidden="true"></ha-icon>`,
    label: button.label,
    onActivate: button.onActivate,
  };
}

/**
 * Render the menu button the start group folds its last controls into, after the ones it still
 * draws, and the menu it opens, a row per folded control in the order the row would draw them.
 *
 * The menu is the calendar filter's: a modal `<dialog>` in the top layer, placed, painted and
 * closed by the controller every toolbar menu shares (`menu.ts`). Each row is the control's icon
 * and its name in words, which a folded control has room for. A press on a row closes the menu
 * and then runs the control's action, handed the menu button to point at. Focus follows the
 * filter menu's rules: a key that opens it focuses the first row, a press the menu itself, and
 * Escape the menu button. It reads as a menu of items, since the arrows, Home and End move between
 * them (`moveInMenu`).
 *
 * `aria-expanded` is written once by the template and then kept by the menu itself, so a
 * re-render while the menu is open does not reset it.
 *
 * @param toolbar - The controls the card wants
 * @param fold - Which controls fold, and the menu's name
 * @returns The menu button and its menu
 */
function renderStartMenu(toolbar: HeaderToolbar, fold: StartFold): TemplateResult {
  const name = fold.menuName ?? UNLOCALIZED_MENU_NAME;
  const dialogOf = (button: HTMLElement): HTMLDialogElement | null =>
    button.parentElement?.querySelector<HTMLDialogElement>('dialog.custom-menu') ?? null;
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = dialogOf(ev.currentTarget as HTMLElement);
    if (dialog) Menu.pressMenuButton(ev, dialog, fold.inert, OVERFLOW_MENU);
  };
  const pick =
    (onActivate: (button: HTMLElement, pressed: ButtonPress | undefined) => void) =>
    (ev: MouseEvent) => {
      ev.stopPropagation();
      const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
      const opener = dialog?.previousElementSibling;
      if (!dialog || !(opener instanceof HTMLElement)) return;
      Menu.closeMenu(dialog, 'picked', ev.detail > 0);
      onActivate(opener, pressOf(ev));
    };

  return html`<button
      type="button"
      class="toolbar-button custom-menu-button"
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-label=${name}
      title=${fold.menuName ?? nothing}
      @pointerdown=${stopCardGesture}
      @click=${onClick}
    >
      <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${mdiDotsVertical}></path>
      </svg>
    </button>
    <dialog
      class="custom-menu"
      tabindex="-1"
      aria-label=${name}
      @pointerdown=${stopCardGesture}
      @click=${Menu.closeOnPressOutside}
      @keydown=${moveInStartMenu}
    >
      <div class="custom-menu-list" role="menu" aria-label=${name} ${fadeEdges({ axis: 'y' })}>
        ${fold.plan.overflow.map((control) => {
          const row = menuRowFor(toolbar, control);
          return row
            ? html`<button
                type="button"
                class="custom-menu-row"
                role="menuitem"
                @click=${pick(row.onActivate)}
              >
                ${row.icon}
                <span class="custom-menu-label">${row.label}</span>
              </button>`
            : nothing;
        })}
      </div>
      <span class="custom-menu-surface" aria-hidden="true"></span>
      <span class="custom-menu-page" aria-hidden="true"></span>
    </dialog>`;
}

/**
 * Render the start group's controls: every one, or, where the row cannot hold them all, the ones
 * the plan draws and the menu button holding the rest.
 *
 * The room a body keeps for `◧` or + without drawing it goes at the group's end, after the menu
 * button: there it reads as the space before the switcher, where in its place it would be a gap
 * between two buttons (backlog item 549), or before the first (1085). The group keeps its width, so
 * the switcher stays where it is, and the controls after a room's place close up by one.
 *
 * Each control is drawn by its key rather than its place, so a control that comes or goes before
 * another, as `◧` does once the card is wide enough to dock its sidebar, leaves the others'
 * elements in place, and focus on them with it (backlog item 675). A control that turns into its
 * room keeps its place, empty, and the room is added at the end, so that the two never trade
 * places: a keyed list moves a lone button of the configuration's own to make the swap, and a
 * moved element loses focus (backlog item 678).
 *
 * @param toolbar - The controls the card wants
 * @returns The controls
 */
function renderStartGroup(toolbar: HeaderToolbar): unknown {
  const fold = toolbar.startFold;
  const folded = fold !== undefined && fold.plan.overflow.length > 0;
  const drawn: Keyed[] = [];
  const rooms: Keyed[] = [];
  const place = (key: string, rendered: TemplateResult | typeof nothing): void => {
    // A control not drawn keeps its place, empty, beside its room's at the end.
    drawn.push([key, rendered === SLOT ? nothing : rendered]);
    if (rendered === SLOT) rooms.push([`room:${key}`, rendered]);
  };
  // The To-dos body draws its rail's `◧` first, where the rail can show, on a card whose calendar
  // draws none.
  if (toolbar.todosSlot) place('todos', renderStartControl(toolbar, { kind: 'todos' }));
  for (const control of folded ? fold.plan.visible : startControls(toolbar)) {
    const key = control.kind === 'button' ? `button:${control.index}` : control.kind;
    place(key, renderStartControl(toolbar, control));
  }
  const menu: Keyed[] = folded ? [['menu', renderStartMenu(toolbar, fold)]] : [];
  return repeat(
    [...drawn, ...menu, ...rooms],
    ([key]) => key,
    ([, rendered]) => rendered,
  );
}

/** A start control drawn, by the key that keeps its element across renders. */
type Keyed = [string, TemplateResult | typeof nothing];

/**
 * The name of a control that opens the to-dos: its own, and the overdue ones it says.
 *
 * @param name - Its name
 * @param overdue - The overdue to-dos in words, where it is what says them
 * @returns "To-do", or "To-do, 2 overdue"
 */
const withOverdue = (name: string, overdue: string | undefined): string =>
  overdue === undefined ? name : `${name}, ${overdue}`;

/**
 * Render `◧`, the to-do sidebar's button: the toolbar's round command with a docked-sidebar
 * glyph, mirrored on a right-to-left dashboard, pressed while the sidebar shows, with the
 * filter's dot while it is what says the overdue to-dos.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderTodosButton(button: TodosButton): TemplateResult {
  const onClick = (ev: Event) => {
    ev.stopPropagation();
    if (!button.inert) button.onActivate();
  };
  const name = withOverdue(button.name, button.overdue);
  return html`<button
    type="button"
    class=${`toolbar-button todos-button${button.pressed ? ' pressed' : ''}${button.overdue ? ' overdue' : ''}`}
    aria-label=${name}
    title=${name}
    aria-expanded=${button.pressed ? 'true' : 'false'}
    aria-controls=${button.controls}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiDockLeft}></path>
    </svg>
  </button>`;
}

/**
 * Render the reset button.
 *
 * Drawn whether or not there is anything to undo, so it keeps its room and never moves the
 * controls beside it. With nothing to undo it is `.unavailable`, which the stylesheet hides and
 * fades out, so it appears only once there is something to undo, and `aria-disabled`, and a
 * press does nothing. A press that did its work shows a check on a green wash for a moment, as
 * refresh does, and the button then hides by itself. A keyboard that pressed it keeps it, dimmed,
 * until focus moves on, so focus is never left on nothing. Alone in its row it is never hidden,
 * only dimmed (`.alone`): hidden, it would leave the row an empty strip over the month. Named as
 * the add button is. Its icon is a U-turn, not a circular arrow: two circular arrows side by side
 * read as one control turned round.
 *
 * @param button - Button description from the card
 * @param alone - Whether it is the only control in its row
 * @returns The button
 */
function renderResetButton(button: ResetButton, alone: boolean): TemplateResult {
  const confirmation = button.active ? undefined : button.confirmation;
  const className = [
    'toolbar-button',
    'reset-button',
    alone ? 'alone' : '',
    confirmation ? 'reset-done' : '',
    button.active || confirmation === 'showing' ? '' : 'unavailable',
  ]
    .filter((cls) => cls !== '')
    .join(' ');
  const onClick = (ev: Event) => {
    ev.stopPropagation();
    if (button.active) button.onActivate();
  };

  return html`<button
    type="button"
    class=${className}
    aria-disabled=${button.active ? nothing : 'true'}
    aria-label=${button.label ?? UNLOCALIZED_RESET_NAME}
    title=${button.label ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${confirmation ? mdiCheck : mdiUndoVariant}></path>
    </svg>
  </button>`;
}

/** The class each refresh phase gives the button, and the corner where there is no button. */
export const REFRESH_PHASE_CLASS: Readonly<Record<RefreshPhase, string>> = {
  idle: '',
  turning: 'busy',
  done: 'refresh-done',
  failed: 'refresh-failed',
};

/** The icon each refresh phase draws: the refresh arrow until it shows how the refresh ended. */
export const REFRESH_PHASE_ICON: Readonly<Record<RefreshPhase, string>> = {
  idle: mdiRefresh,
  turning: mdiRefresh,
  done: mdiCheck,
  failed: mdiAlertCircleOutline,
};

/**
 * Render the refresh button.
 *
 * Its icon turns while the card loads, whatever started the load, and the card's corner
 * spinner is left out meanwhile: it would sit right beside it saying the same thing. A
 * refresh someone asked for turns it for at least one turn, then shows a check, or an alert
 * where a calendar could not be loaded, before the button is itself again. A press in any
 * of that does nothing (the card decides that), so the button keeps its look rather than
 * flickering to disabled and back with every scheduled refresh. Named as the add button is.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderRefreshButton(button: RefreshButton): TemplateResult {
  const className = [
    'toolbar-button',
    'refresh-button',
    REFRESH_PHASE_CLASS[button.phase],
    button.unasked ? 'unasked' : '',
  ]
    .filter((cls) => cls !== '')
    .join(' ');
  const onClick = (ev: Event) => {
    ev.stopPropagation();
    button.onActivate();
  };

  return html`<button
    type="button"
    class=${className}
    aria-label=${button.label ?? UNLOCALIZED_REFRESH_NAME}
    title=${button.label ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${REFRESH_PHASE_ICON[button.phase]}></path>
    </svg>
  </button>`;
}

/**
 * Render the search button: a magnifier, last in the action row, right of refresh.
 *
 * A press opens the search panel below it, its beak pointing up at the button, as the add
 * button opens the event popover, by pointer or key. Named as the add button is: by Home
 * Assistant's own word, which is its tooltip, or in English for assistive technology alone.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderSearchButton(button: SearchButton): TemplateResult {
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    button.onActivate(ev.currentTarget as HTMLElement, pressOf(ev));
  };

  return html`<button
    type="button"
    class="toolbar-button search-button"
    aria-haspopup="dialog"
    aria-label=${button.label ?? UNLOCALIZED_SEARCH_NAME}
    title=${button.label ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiMagnify}></path>
    </svg>
  </button>`;
}

/**
 * Render the button that opens the card full size: corner brackets, the usual sign for showing
 * something on the whole screen, last in the action row, where the overlay's own toolbar draws
 * Close. Named by the card's own words, which are its tooltip too: Home Assistant has none for it.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderOverlayButton(button: OverlayButton): TemplateResult {
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    button.onActivate(ev.currentTarget as HTMLElement, pressOf(ev));
  };

  return html`<button
    type="button"
    class="toolbar-button overlay-button"
    aria-haspopup="dialog"
    aria-label=${button.label}
    title=${button.label}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiFullscreen}></path>
    </svg>
  </button>`;
}

/**
 * Render the close button: a cross, last in the action row, or at the end of the heading row where
 * it would stand there alone, in the overlay alone. A command like every other, the same pill and
 * icon, tinted with the theme's error color so it reads apart from them. Named as the add button
 * is: by Home Assistant's own word, which is its tooltip, or in English for assistive technology
 * alone.
 *
 * @param button - Button description from the card
 * @returns The button
 */
function renderCloseButton(button: CloseButton): TemplateResult {
  const onClick = (ev: Event) => {
    ev.stopPropagation();
    button.onActivate();
  };

  return html`<button
    type="button"
    class="toolbar-button ${CLOSE_BUTTON_CLASS}"
    aria-label=${button.label ?? UNLOCALIZED_CLOSE_NAME}
    title=${button.label ?? nothing}
    @pointerdown=${stopCardGesture}
    @click=${onClick}
  >
    <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d=${mdiClose}></path>
    </svg>
  </button>`;
}

/**
 * Render an entry's pictogram, in the current text color.
 *
 * @param option - The switcher's entry
 * @returns The icon
 */
function renderEntryPictogram({ view, drawnAs }: ViewOption): TemplateResult {
  if (view === 'todos') {
    return html`<svg
      class="view-switcher-icon"
      viewBox=${TODOS_PICTOGRAM.viewBox}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d=${TODOS_PICTOGRAM.path}></path>
    </svg>`;
  }
  return renderPictogram(VIEW_PICTOGRAMS[drawnAs ?? ENTRY_PICTOGRAMS[view]]);
}

/**
 * Render the view switcher: one segment per view, the current one raised.
 *
 * Native buttons in a group, each a toggle with `aria-pressed`, so every segment is its own
 * tab stop and Enter and Space work without any key handling of ours. Every view stays
 * pressable at any width, so the bar keeps its shape as a tablet turns and never strands a view;
 * the one raised is the one drawn, List where the list stands in for a layout the card is too
 * narrow for.
 *
 * Each view is its word, which says what a pictogram cannot, wherever the card is wide enough for
 * all three; narrower, each is its pictogram, named by its word for assistive technology and as
 * its tooltip. Never both, so the switcher reads as words beside the icon commands around it.
 *
 * @param switcher - Switcher description from the card
 * @param labeled - Whether the card is wide enough for the words
 * @returns The switcher
 */
function renderViewSwitcher(switcher: ViewSwitcher, labeled: boolean): TemplateResult {
  if (switcher.collapsed) return renderCollapsedSwitcher(switcher);
  // A tap on the track between segments still presses nothing.
  return html`<div
    class="view-switcher"
    role="group"
    aria-label=${switcher.name}
    data-minimal=${switcher.fixed ? '' : nothing}
    @pointerdown=${(ev: PointerEvent) => swipeView(ev, switcher)}
    @click=${stopCardGesture}
  >
    ${switcher.views.map((option) => renderSegment(switcher, option, labeled))}
  </div>`;
}

/**
 * Render one entry of the switcher as a segment of its track: every entry of the switcher in full,
 * or To-do beside the pill of a collapsed one. To-do says the overdue to-dos and carries their dot,
 * in a word's segment as in a pictogram's, where it is what does; the dot takes no room.
 *
 * @param switcher - Switcher description from the card
 * @param option - The entry
 * @param labeled - Whether it is drawn as its word
 * @returns The segment
 */
function renderSegment(
  switcher: ViewSwitcher,
  option: ViewOption,
  labeled: boolean,
): TemplateResult {
  const pressed = option.view === switcher.selected;
  const todos = option.view === 'todos';
  const overdue = todos ? switcher.overdue : undefined;
  const name = labeled && overdue === undefined ? nothing : withOverdue(option.label, overdue);
  const className = [
    'view-switcher-segment',
    pressed ? 'selected' : '',
    labeled ? '' : 'icon-only',
    // The hairline before To-dos, which sets it apart from the layouts at no width.
    todos ? 'todos-entry' : '',
    overdue === undefined ? '' : 'overdue',
  ]
    .filter((cls) => cls !== '')
    .join(' ');
  const onClick = (ev: Event) => {
    ev.stopPropagation();
    switcher.onSelect(option.view, switcherSide(ev.currentTarget));
  };

  // Indented as it was within the switcher's own template, so a card without lists keeps every
  // space of its segments.
  // prettier-ignore
  return html`<button
        type="button"
        class=${className}
        data-view=${option.view}
        aria-pressed=${pressed ? 'true' : 'false'}
        aria-label=${name}
        title=${name}
        @click=${onClick}
      >
        ${
          labeled
            ? html`<span class="toolbar-button-label">${option.label}</span>`
            : renderEntryPictogram(option)
        }${pressed ? SURFACE_PROBES : nothing}
      </button>`;
}

/** Swipe through the offered order, even when the track has folded into a menu button. */
function swipeView(ev: PointerEvent, switcher: ViewSwitcher, split = false): void {
  ev.stopPropagation();
  if (switcher.inert || !(ev.currentTarget instanceof HTMLElement)) return;
  const surface = ev.currentTarget;
  const selected = switcher.selected;
  const at = switcher.views.findIndex(({ view }) => view === (switcher.swipeFrom ?? selected));
  if (at < 0) return;
  startSwitcherSwipe(ev, surface, (side) => {
    const current =
      surface.dataset.view ??
      surface.querySelector<HTMLElement>(
        ':is(.view-switcher-segment, .view-switcher-pill)[aria-pressed="true"]',
      )?.dataset.view;
    if (current !== selected) return;
    const offset = getComputedStyle(surface).direction === 'rtl' ? -side : side;
    const next = switcher.views[at + offset]?.view;
    if (!next) return;
    if (split && selected === 'todos' && next === switcher.layout && switcher.onReturn)
      switcher.onReturn(side);
    else switcher.onSelect(next, side);
  });
}

/** Whether this press heads toward the left or right segment, never for a menu row. */
function switcherSide(target: EventTarget | null): SwitchSide | undefined {
  if (!(target instanceof HTMLElement)) return undefined;
  const group = target.closest('.view-switcher');
  const current = group?.querySelector(
    ':is(.view-switcher-segment, .view-switcher-pill)[aria-pressed="true"]',
  );
  return switchSide(
    current?.closest('.view-switcher > *') ?? null,
    target.closest('.view-switcher > *'),
  );
}

/**
 * The side an entry picked from the collapsed switcher's menu arrives from: where its button would
 * stand from the one marked, had the card room for both.
 *
 * @param switcher - The switcher
 * @param view - The entry picked
 * @param button - The collapsed switcher's button, whose reading direction it goes by
 * @returns Its side, or undefined for the one marked
 */
function entrySide(
  { views, selected }: ViewSwitcher,
  view: View,
  button: Element | null | undefined,
): SwitchSide | undefined {
  const at = (entry: View) => views.findIndex((option) => option.view === entry);
  const by = at(view) - at(selected);
  if (by === 0 || !button) return undefined;
  return by > 0 !== (getComputedStyle(button).direction === 'rtl') ? 1 : -1;
}

/**
 * Moves focus between the rows of a toolbar menu with the arrow keys, Home and End, wrapping at
 * either end: the collapsed switcher's and the start group's. Only those keys, and only in the
 * menu: Tab, Enter, Space and Escape keep their native meaning, and every other key reaches Home
 * Assistant's shortcuts.
 *
 * @param ev - A key pressed in the menu
 * @param selector - The menu's rows
 */
function moveInMenu(ev: KeyboardEvent, selector: string): void {
  const rows = [...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(selector)];
  if (rows.length === 0) return;
  const at = rows.indexOf(ev.target as HTMLButtonElement);
  let next: number;
  switch (ev.key) {
    case 'ArrowDown':
      next = at < 0 ? 0 : (at + 1) % rows.length;
      break;
    case 'ArrowUp':
      next = at < 0 ? rows.length - 1 : (at - 1 + rows.length) % rows.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = rows.length - 1;
      break;
    default:
      return;
  }
  ev.preventDefault();
  rows[next].focus();
}

/** The collapsed switcher's menu's keys (`moveInMenu`). */
const moveInLayoutMenu = (ev: KeyboardEvent): void => moveInMenu(ev, '.layout-menu-row');

/** The start group's menu's keys (`moveInMenu`). */
const moveInStartMenu = (ev: KeyboardEvent): void => moveInMenu(ev, '.custom-menu-row');

/**
 * Render the view switcher collapsed into one button, and the menu it opens: a narrow card's
 * switcher, once its start group has folded all it can (`utils/toolbar-fold.ts`).
 *
 * The button is a pill, wider than the round commands, holding the selected view's pictogram, the
 * one the switcher raises, and the month's caret, the toolbar's sign for a control that opens a
 * picker. Named "Layout: Month", which is its tooltip too, and marked as opening a dialog.
 *
 * The menu is the toolbar's: a modal `<dialog>` in the top layer, placed, painted and closed by
 * the controller every toolbar menu shares (`menu.ts`), a row per view in the switcher's order,
 * its pictogram and its word, the selected one checked. It reads as a list of options, the
 * selected one selected, since it picks one value; the full-width switcher's segments stay toggles
 * with `aria-pressed`. A key that opens it focuses the selected row, a press the menu itself; the
 * arrows, Home and End move between rows (`moveInLayoutMenu`); Escape focuses the button. A row picked closes the menu and selects
 * its view, and a key's pick hands focus back to the button, which a press's leaves to the
 * browser, as every toolbar menu does.
 *
 * The two share one wrapper, so the row still holds three parts, the start group, the switcher
 * and the end group, whichever form the switcher takes.
 *
 * `aria-expanded` is written once by the template and then kept by the menu itself, so a
 * re-render while the menu is open does not reset it.
 *
 * @param switcher - Switcher description from the card
 * @param returns - True where a press returns to the selected layout instead of opening the
 *   menu: the split pill while To-dos shows, which then names no popup (`popupWhile`), and whose
 *   caret the split hides
 * @returns The button and its menu
 */
function renderCollapsedSwitcher(switcher: ViewSwitcher, returns = false): TemplateResult {
  const todos = switcher.views.find((option) => option.view === 'todos');
  if (todos) return renderSplitSwitcher(switcher, todos);
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    if (returns) {
      if (switcher.inert) return;
      const side = switcherSide(ev.currentTarget);
      if (switcher.onReturn) switcher.onReturn(side);
      else switcher.onSelect(switcher.selected, side);
      return;
    }
    const dialog = (ev.currentTarget as HTMLElement).nextElementSibling;
    if (dialog instanceof HTMLDialogElement) {
      Menu.pressMenuButton(ev, dialog, switcher.inert, LAYOUT_MENU);
    }
  };
  const pick = (view: View) => (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
    const opener = dialog?.previousElementSibling;
    if (!dialog) return;
    Menu.closeMenu(dialog, 'picked', ev.detail > 0);
    if (ev.detail === 0 && opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    switcher.onSelect(view, entrySide(switcher, view, opener));
  };

  const shown = switcher.views.find((option) => option.view === switcher.selected);
  const pictogram = shown ? renderEntryPictogram(shown) : nothing;

  return html`<div class="view-switcher-collapsed">
    <button
      type="button"
      class="toolbar-button view-switcher-pill"
      data-view=${switcher.selected}
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-pressed=${switcher.pillPressed ?? nothing}
      aria-label=${switcher.currentName}
      title=${switcher.currentName}
      @pointerdown=${
        switcher.pillPressed === undefined ? (ev: PointerEvent) => swipeView(ev, switcher) : nothing
      }
      @click=${onClick}
      ${popupWhile(!returns)}
    >
      ${
        // The raised split pill's stand-ins share its pictogram's binding, so a card without lists
        // draws the pill exactly as before.
        switcher.pillPressed === 'true' ? html`${pictogram}${SURFACE_PROBES}` : pictogram
      }
      <svg class="view-switcher-caret" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${mdiMenuDown}></path>
      </svg>
    </button>
    <dialog
      class="layout-menu"
      tabindex="-1"
      aria-label=${switcher.name}
      @pointerdown=${stopCardGesture}
      @click=${Menu.closeOnPressOutside}
      @keydown=${moveInLayoutMenu}
    >
      <div
        class="layout-menu-list"
        role="listbox"
        aria-label=${switcher.name}
        ${fadeEdges({ axis: 'y' })}
      >
        ${switcher.views.map((option) => {
          const selected = option.view === switcher.selected;
          return html`<button
            type="button"
            class=${selected ? 'layout-menu-row selected' : 'layout-menu-row'}
            data-view=${option.view}
            role="option"
            aria-selected=${selected ? 'true' : 'false'}
            ?autofocus=${selected}
            @click=${pick(option.view)}
          >
            ${renderEntryPictogram(option)}
            <span class="layout-menu-label">${option.label}</span>
            ${
              selected
                ? html`<svg
                    class="layout-menu-check"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d=${mdiCheck}></path>
                  </svg>`
                : nothing
            }
          </button>`;
        })}
      </div>
      <span class="layout-menu-surface" aria-hidden="true"></span>
      <span class="layout-menu-page" aria-hidden="true"></span>
    </dialog>
  </div>`;
}

/**
 * Names the collapsed pill's menu while a press opens it, and drops the name while a press returns
 * to the layout instead (`renderCollapsedSwitcher`'s `returns`). The template writes both
 * attributes, so the pill of a card without lists keeps them where they always were; this only
 * takes them away and puts them back, `aria-expanded` as the closed menu has it.
 */
const popupWhile = directive(
  class extends Directive {
    render(_opens: boolean): typeof nothing {
      return nothing;
    }

    update(part: ElementPart, [opens]: [boolean]): typeof nothing {
      const pill = part.element;
      if (!opens) {
        pill.removeAttribute('aria-haspopup');
        pill.removeAttribute('aria-expanded');
      } else if (!pill.hasAttribute('aria-haspopup')) {
        pill.setAttribute('aria-haspopup', 'dialog');
        pill.setAttribute('aria-expanded', 'false');
      }
      return nothing;
    }
  },
);

/**
 * Render the collapsed switcher of a card that offers To-dos: the layout pill, which always shows
 * and names the layout underneath, and the To-dos segment beside it on one track, so a phone card
 * keeps To-dos one tap away (`UI.TOOLBAR_SWITCHER_SPLIT_WIDTH`). The pair is one group named
 * "Layout"; the pill is pressed while a layout shows, the segment while To-dos does. While To-dos
 * shows, a press on the pill returns to the layout, so the calendar and To-dos are one tap apart
 * both ways; on the calendar it opens the menu, which lists the layouts alone.
 *
 * @param switcher - Switcher description from the card
 * @param todos - The To-dos entry
 * @returns The pair
 */
function renderSplitSwitcher(switcher: ViewSwitcher, todos: ViewOption): TemplateResult {
  const showing = switcher.selected === 'todos';
  const layout = switcher.layout ?? switcher.selected;
  return html`<div
    class=${showing ? 'view-switcher split returns' : 'view-switcher split'}
    role="group"
    aria-label=${switcher.name}
    @pointerdown=${(ev: PointerEvent) => swipeView(ev, switcher, true)}
    @click=${stopCardGesture}
  >
    ${renderCollapsedSwitcher(
      {
        ...switcher,
        views: switcher.views.filter((option) => option !== todos),
        selected: layout,
        pillPressed: showing ? 'false' : 'true',
      },
      showing,
    )}${renderSegment(switcher, todos, false)}
  </div>`;
}

/**
 * The custom property the selected segment's opaque color is handed to the stylesheet in, which
 * paints the segment's background color in it, under any image its own
 * `--calendar-card-toolbar-selected` draws.
 */
const SELECTED_SURFACE = '--calendar-card-toolbar-selected-surface';

/**
 * Two hidden stand-ins inside the selected segment, or the split's raised layout pill, which the
 * stylesheet gives that segment's own colors and the theme's page color, so `paintSelectedView`
 * can read both as the browser resolves them. They are drawn with the segment rather than added when read: the card's
 * mutation observers take an element added or removed anywhere in the card for a change of the
 * grid's structure, and refit every block for it.
 */
const SURFACE_PROBES = html`<span class="view-switcher-probe" aria-hidden="true"></span
  ><span class="view-switcher-probe view-switcher-page" aria-hidden="true"></span>`;

/**
 * Paints the view switcher's selected segment opaque where the card background it is drawn in
 * is see-through, and takes that paint off every other segment. The split's layout pill counts as
 * a segment here, raised while a layout shows, as it is drawn.
 *
 * The segment is raised out of its track in the card's own background. A theme made for a
 * wallpaper makes that see-through, so the segment let the track and the wallpaper show through
 * it and read as part of the track rather than above it. Where it is see-through, its color is
 * laid over the theme's page color as the calendar filter's menu is (`surfaceColor` in
 * `surface.ts`); where it is opaque, nothing is written, so an opaque theme's switcher is exactly
 * what it was. The one exception is a selected color that is no background color, such as a
 * card-mod rule's `#1c1c1c no-repeat`: the stylesheet's background color cannot fall back to that,
 * so the color it draws is handed back, and the segment stays opaque.
 *
 * The color is read off the stand-ins and handed back as a custom property for the segment's
 * background color, rather than written over the segment's background. A gradient the segment
 * draws stays, over the opaque color. The segment's own background is never touched, so a
 * card-mod rule that sets it, under the pointer or anywhere else, wins as it would against the
 * stylesheet, and a transition on it cannot be read halfway. A card-mod rule that changes
 * `--calendar-card-toolbar-selected` instead is followed at the card's next update. The segments
 * are reused from one render to the next, so the one the selection left loses its color. Called
 * after every update, which is what follows a theme change.
 *
 * @param root - The card's shadow root
 */
export function paintSelectedView(root: ParentNode): void {
  for (const segment of root.querySelectorAll<HTMLElement>(
    '.view-switcher-segment, .view-switcher.split .view-switcher-pill',
  )) {
    const [own, page] = segment.matches('.selected, .view-switcher-pill[aria-pressed="true"]')
      ? segment.querySelectorAll<HTMLElement>(':scope > .view-switcher-probe')
      : [];
    setSurfaceColor(
      segment,
      SELECTED_SURFACE,
      own && page ? surfaceColor(own, page, segment) : undefined,
    );
  }
}

/** Ends home's filled house without a draw, which is the whole card's; nothing where none is drawn. */
export interface HomeMark {
  end?: () => void;
}

/** Home as it is confirmed, which changes back between draws as well. */
const confirmedHome = directive(
  class extends AsyncDirective {
    render(done: TemplateResult, home: TemplateResult, mark: HomeMark) {
      mark.end = () => {
        if (this.isConnected) this.setValue(home);
      };
      return done;
    }
  },
);

/**
 * Render previous, home and next, side by side.
 *
 * Three small round buttons close together, each a pill of its own like the action row's, in
 * one group: a step back, a way home and a step forward. The group is named by the dates on
 * screen, so a screen reader entering it hears where it is before which way it can go. Home is
 * always an icon, a house, named by its tooltip: it leads to the days the card opens with, which
 * are not always today, so neither the word "Today" nor a calendar glyph, which beside the month
 * reads as the date picker's, would say where it goes. A press that brings the card home shows
 * a filled house on the success wash for a moment, as reset and refresh show a check. The group
 * is the same width in every language and at every card width. The arrows are drawn for left-to-right reading and
 * mirrored in a right-to-left one, where "previous" points right.
 *
 * @param nav - Navigation description from the card
 * @returns The group
 */
function renderDateNavigation(nav: DateNavigation): TemplateResult {
  const homeName = TextDirection.inLanguageDirection(nav.homeName, nav.languageMark ?? '');
  const press = (handler: (keyboard: boolean) => void) => (ev: MouseEvent) => {
    ev.stopPropagation();
    handler(ev.detail === 0);
  };
  const segment = (
    name: string | undefined,
    fallback: string,
    path: string,
    handler: (keyboard: boolean) => void,
    direction: boolean,
    done = false,
    ended = false,
    waits = false,
  ) =>
    html`<button
      type="button"
      class=${`date-navigation-segment${done ? ' home-done' : ''}${waits ? ' busy' : ''}`}
      aria-label=${name ?? fallback}
      aria-disabled=${ended ? 'true' : nothing}
      title=${name ?? nothing}
      @pointerdown=${stopCardGesture}
      @click=${press(handler)}
    >
      <svg
        class=${direction ? 'toolbar-button-icon date-navigation-direction' : 'toolbar-button-icon'}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d=${path}></path>
      </svg>
    </button>`;

  const home = segment(homeName, homeName, mdiHomeOutline, nav.onHome, false);
  // The arrows stand 4px apart, one group, so a press between two of them is a near miss and
  // does nothing.
  return html`<div
    class="date-navigation"
    role="group"
    aria-labelledby="toolbar-range-text"
    @pointerdown=${(ev: Event) => {
      stopCardGesture(ev);
      nav.onPress?.();
    }}
    @click=${stopCardGesture}
  >
    ${segment(nav.previousName, UNLOCALIZED_PREVIOUS_NAME, mdiChevronLeft, nav.onPrevious, true, false, nav.ends?.previous, nav.waits?.previous)}
    ${
      nav.homeConfirming
        ? confirmedHome(
            segment(homeName, homeName, mdiHome, nav.onHome, false, true),
            home,
            nav.homeConfirming,
          )
        : home
    }
    ${segment(nav.nextName, UNLOCALIZED_NEXT_NAME, mdiChevronRight, nav.onNext, true, false, nav.ends?.next, nav.waits?.next)}
  </div>`;
}

/**
 * Render a month heading's words, the month's name in a span of its own, which the stylesheet
 * sets bold, and the year and whatever stands around it as plain text. Only inline markup, so
 * the words read, and are announced, exactly as the string they join into.
 *
 * @param heading - The heading, in runs
 * @returns The words
 */
function renderHeadingText(heading: MonthHeadingText): Array<TemplateResult | string> {
  return heading.map((part) =>
    part.month ? html`<span class="toolbar-month-name">${part.text}</span>` : part.text,
  );
}

/** The same words with the plain ones in spans as well, as the title Month and Day share draws them. */
function renderTitleText(heading: MonthHeadingText): TemplateResult[] {
  return heading.map((part) =>
    part.month
      ? html`<span class="toolbar-month-name">${part.text}</span>`
      : html`<span>${part.text}</span>`,
  );
}

/** Changes something drawn to other words, for as long as it is; none before that. */
interface Words<Text> {
  say?: (text: Text) => void;
}

/** Changes the words of a heading, and what it is called where a shorter form is drawn. */
export interface HeadingWords extends Words<MonthHeadingText> {
  spoken?: Words<string>;
}

/** A heading's words that change between draws as well, as a reader scrolls on through the months. */
const changingWords = directive(
  class extends AsyncDirective {
    render<Text>(text: Text, words: Words<Text>, draw: (text: Text) => unknown) {
      words.say = (next) => {
        if (this.isConnected) this.setValue(draw(next));
      };
      return draw(text);
    }
  },
) as <Text>(text: Text, words: Words<Text>, draw: (text: Text) => unknown) => DirectiveResult;

/**
 * Render each heading in a set, laid over one another by the stylesheet, so the set is as wide
 * as the widest of them. Each is drawn as the visible heading is, its month as heavy, so the
 * widest copy is as wide as the month it stands for.
 *
 * @param headings - The headings, in runs
 * @returns One span per heading
 */
function renderOverlaid(headings: ReadonlyArray<MonthHeadingText>): TemplateResult[] {
  return headings.map((heading) => html`<span>${renderHeadingText(heading)}</span>`);
}

/**
 * Render the month heading: the month the page on screen starts in. It opens the card's date
 * picker where the card has date navigation, and is plain text where it has none.
 *
 * The button has a caret after the month and keeps the same range description as the plain heading.
 *
 * The month names the page by its first day, so the exact dates live beside it: in its
 * tooltip, and in a polite live region, visually hidden, that describes the button and names
 * the row, so a screen reader hears the dates on reaching it and again after every press. Both
 * are laid out in the dashboard's direction, so where the card's language runs the other way the
 * dates are written between its marks, as the card's other dates and times are
 * (`TextDirection`).
 *
 * Behind the month, in the same grid cell, invisible copies of every month in the form drawn
 * keep the room of the widest, so paging changes the words and never moves the controls after
 * them. Out of the flow, the months in full are laid over one another once more, for the card
 * to measure whichever form is drawn (`_syncMonthFit`). An empty box at the start of the words,
 * one capital tall and standing on their baseline, is what the card reads to center the controls
 * beside the month on its capitals (`_syncHeadingMiddle`).
 *
 * @param heading - Heading description from the card
 * @param nav - The date navigation, when the card draws it
 * @returns The heading
 */
function renderMonth(heading: MonthHeading, nav: DateNavigation | undefined): TemplateResult {
  const range = TextDirection.inLanguageDirection(heading.range, heading.languageMark ?? '');
  const reserve = html`<span class="toolbar-month-reserve" aria-hidden="true"
    >${renderOverlaid(heading.reserve)}</span
  >`;
  const measure = html`<span class="toolbar-month-measure" aria-hidden="true"
    ><span class="toolbar-month-probe">${renderOverlaid(heading.full)}</span>${heading.shorter?.map(
      (form) => html`<span class="toolbar-month-probe">${renderOverlaid(form)}</span>`,
    )}</span
  >`;
  const dates = html`<span
    id="toolbar-range-text"
    class="toolbar-range-text"
    aria-live=${live(heading.unsaid ? 'off' : 'polite')}
    >${TextDirection.inLanguageDirection(heading.said ?? heading.range, heading.languageMark ?? '')}</span
  >`;
  const draw = heading.sharedTitle ? renderTitleText : renderHeadingText;
  const drawn = heading.words
    ? changingWords(heading.text, heading.words, draw)
    : draw(heading.text);
  const spoken =
    heading.words && heading.spoken !== undefined
      ? changingWords(heading.spoken, (heading.words.spoken ??= {}), (name) => name)
      : heading.spoken;
  // A shorter form is only drawn; the full one is what the button is called and what is read out.
  const words =
    heading.spoken === undefined
      ? drawn
      : html`<span aria-hidden="true">${drawn}</span><span class="label-name">${spoken}</span>`;

  if (heading.sharedTitle) {
    const picker = nav
      ? html`<button
          type="button"
          class="toolbar-month-button"
          title=${range}
          aria-labelledby="toolbar-month-label"
          aria-describedby="toolbar-range-text"
          aria-haspopup="dialog"
          @pointerdown=${(ev: Event) => {
            stopCardGesture(ev);
            nav.onPressPicker?.();
          }}
          @click=${(ev: MouseEvent) => {
            ev.stopPropagation();
            if (!nav.inert) nav.onOpenPicker(ev.currentTarget as HTMLElement, pressOf(ev));
          }}
        >
          <svg
            class="toolbar-month-icon"
            viewBox="0 0 24 24"
            preserveAspectRatio=${heading.tight ? 'xMidYMid slice' : nothing}
            aria-hidden="true"
            focusable="false"
          >
            <path d=${mdiMenuDown}></path>
          </svg>
        </button>`
      : nothing;
    return html`<div
      class="toolbar-month shared-month-title"
      style=${heading.titleBudget === undefined ? nothing : `--month-title-budget: ${heading.titleBudget}px`}
    >
      <span class="toolbar-month-slot">
        <span
          class="toolbar-month-label"
          id="toolbar-month-label"
          title=${range}
          aria-describedby="toolbar-range-text"
        >
          <bdi class="toolbar-month-text" aria-hidden=${heading.spoken ? 'true' : nothing}
            ><span class="toolbar-month-cap"></span>${drawn}</bdi
          >${
            heading.spoken === undefined ? nothing : html`<span class="label-name">${spoken}</span>`
          }
        </span>
        ${picker}
      </span>
      ${measure}${renderTitleModes(heading.titleModes ?? [])}${dates}
    </div>`;
  }

  if (!nav) {
    return html`<div class="toolbar-month">
      ${reserve}
      <span class="toolbar-month-slot">
        <span class="toolbar-month-label" title=${range}
          ><bdi class="toolbar-month-text"
            ><span class="toolbar-month-cap"></span>${words}</bdi
          ></span
        >
      </span>
      ${measure}${dates}
    </div>`;
  }

  const openPicker = (ev: MouseEvent) => {
    ev.stopPropagation();
    if (!nav.inert) nav.onOpenPicker(ev.currentTarget as HTMLElement, pressOf(ev));
  };
  const pressPicker = (ev: Event) => {
    stopCardGesture(ev);
    nav.onPressPicker?.();
  };

  return html`<div class="toolbar-month with-picker">
    ${reserve}
    <span class="toolbar-month-slot">
      <button
        type="button"
        class="toolbar-month-button"
        title=${range}
        aria-describedby="toolbar-range-text"
        aria-haspopup="dialog"
        @pointerdown=${pressPicker}
        @click=${openPicker}
      >
        <span class="toolbar-month-label"
          ><bdi class="toolbar-month-text"><span class="toolbar-month-cap"></span>${words}</bdi
          ><svg
            class="toolbar-month-icon"
            viewBox="0 0 24 24"
            preserveAspectRatio=${heading.tight ? 'xMidYMid slice' : nothing}
            aria-hidden="true"
            focusable="false"
          >
            <path d=${mdiMenuDown}></path></svg
        ></span>
      </button>
    </span>
    ${measure}${dates}
  </div>`;
}

/** The heading's slide under way in each text, which the next one ends. */
const monthSlides = new WeakMap<HTMLElement, ReadonlyArray<Animation>>();

/**
 * Slides the month's name in, once a reader moved into another month: up from below as time goes
 * forward, down as it goes back. The words alone, never the picker's arrow beside them, and nothing
 * for a viewer who asked for less motion. It can be read from the first frame on, which a page busy
 * drawing that month may show for a while.
 *
 * @param root - What the heading is drawn in
 * @param forward - Whether the month is a later one
 */
export function slideMonth(root: ParentNode, forward: boolean): void {
  const text = root.querySelector<HTMLElement>('.toolbar-month-text');
  if (!text || prefersReducedMotion() || typeof text.animate !== 'function') return;
  for (const slide of monthSlides.get(text) ?? []) slide.cancel();
  const slide = (part: HTMLElement, by: number, opacity: number): Animation => {
    const motion = part.animate(
      [
        { transform: `translateY(${by}em)`, opacity },
        { transform: 'none', opacity: 1 },
      ],
      { duration: TIMING.MONTH_SLIDE, easing: 'ease-out' },
    );
    motion.finished?.catch(() => undefined);
    return motion;
  };
  const by = forward ? 0.8 : -0.8;
  // The mark the controls beside the month are centered by stays where it is meanwhile, or a draw
  // during the slide would set them by it (`_syncHeadingMiddle`).
  const cap = text.querySelector<HTMLElement>('.toolbar-month-cap');
  monthSlides.set(text, [slide(text, by, 0.4), ...(cap ? [slide(cap, -by, 1)] : [])]);
}

/**
 * Render the heading: the month, or an opened day with what its own header would say after it.
 *
 * @param heading - Heading description from the card
 * @param nav - The date navigation, when the card draws it
 * @returns The heading
 */
function renderHeading(heading: MonthHeading, nav: DateNavigation | undefined): TemplateResult {
  const name = renderMonth(heading, nav);
  if (heading.sharedTitle) {
    return html`<div
      class="toolbar-title"
      style=${heading.titleRoom === undefined ? nothing : `min-inline-size: ${heading.titleRoom}px`}
    >
      ${heading.factsProbe ? html`${name}${heading.factsProbe}` : name}<span class="toolbar-facts"
        >${heading.after ?? nothing}</span
      >
    </div>`;
  }
  return heading.after ? html`<div class="toolbar-day">${name}${heading.after}</div>` : name;
}

/**
 * The legend, when its button is drawn in the action row: folded, beside chips that scroll or hold
 * a person's (`drawsFilterButton`), or in the To-dos body, which draws the button alone whatever
 * `legend` says (backlog item 708).
 *
 * @param toolbar - The controls the card wants
 * @returns The legend, or undefined when it draws no button or is not drawn at all
 */
function foldedLegend(toolbar: HeaderToolbar): CalendarLegend | undefined {
  if (!toolbar.legend) return undefined;
  return toolbar.body === 'todos' || drawsFilterButton(toolbar.legend) ? toolbar.legend : undefined;
}

/**
 * Whether the toolbar draws the legend's chips, in the middle of the heading row: never in the
 * To-dos body, where they crowded the view's title (backlog item 708).
 *
 * @param toolbar - The controls the card wants
 * @returns True when the legend is on and not folded, in the calendar body
 */
export function drawsLegendChips(toolbar: HeaderToolbar): boolean {
  return toolbar.legend !== undefined && !toolbar.legend.folded && toolbar.body !== 'todos';
}

/**
 * Whether the toolbar draws an action row.
 *
 * @param toolbar - The controls the card wants
 * @returns True when it holds at least one control besides Close, which alone goes to the heading
 *   row instead
 */
export function drawsActionRow(toolbar: HeaderToolbar): boolean {
  return Boolean(
    startControls(toolbar).length > 0 ||
    toolbar.viewSwitcher ||
    toolbar.reset ||
    toolbar.refresh ||
    toolbar.search ||
    toolbar.overlay,
  );
}

/**
 * Whether Close is drawn last in the action row: there is one, and the row holds something else.
 * Otherwise it ends the heading row, so a toolbar holding Close alone is one row, not two.
 *
 * @param toolbar - The controls the card wants
 * @returns True to draw it in the action row
 */
export function closeInActionRow(toolbar: HeaderToolbar): boolean {
  return toolbar.close !== undefined && drawsActionRow(toolbar);
}

/**
 * Render the action row: a folded filter, add and the configuration's own buttons at its start,
 * the view switcher in its middle, reset, refresh, search, Open Full Size and, in an overlay, Close
 * at its end.
 *
 * The start and the end are groups of their own, there even when empty, so the stylesheet
 * can share the room left beside the switcher out equally between them and the switcher sits
 * in the middle of the card while there is room for that. Both groups space their icons alike,
 * so the end reads as the start does. The configuration's own buttons sit at the start group's
 * inner edge, toward the switcher, so they move nothing that was there before them.
 *
 * The row itself is the card's: a press between its controls runs the card's tap and hold, as
 * one beside an event does. Only the controls keep theirs (`stopCardGesture`).
 *
 * @param toolbar - The controls the card wants
 * @param labeled - Whether the view switcher names its views in words
 * @returns The row, or nothing when it holds no control
 */
function renderActionRow(
  toolbar: HeaderToolbar,
  labeled: boolean,
): TemplateResult | typeof nothing {
  if (!drawsActionRow(toolbar)) return nothing;
  const resetAlone =
    startControls(toolbar).length === 0 &&
    !toolbar.viewSwitcher &&
    !toolbar.refresh &&
    !toolbar.search &&
    !toolbar.overlay &&
    !toolbar.close;

  return html`<div class="card-toolbar toolbar-actions">
    <div class="toolbar-start">${renderStartGroup(toolbar)}</div>
    ${toolbar.viewSwitcher ? renderViewSwitcher(toolbar.viewSwitcher, labeled) : nothing}
    <div class="toolbar-end">
      ${toolbar.reset ? renderResetButton(toolbar.reset, resetAlone) : nothing}
      ${toolbar.refresh ? renderRefreshButton(toolbar.refresh) : nothing}
      ${toolbar.search ? renderSearchButton(toolbar.search) : nothing}
      ${toolbar.overlay ? renderOverlayButton(toolbar.overlay) : nothing}
      ${toolbar.close ? renderCloseButton(toolbar.close) : nothing}
    </div>
  </div>`;
}

/**
 * Render the heading row: the title over the month at its start, the chips where they fit or
 * where three of them do, in a strip that scrolls (`chip-strip.ts`), and the date navigation at its
 * end.
 *
 * The title and the month are one block, the title a small label over the month, so a long
 * title wraps within it and the controls beside it never move. Those controls are smaller than
 * the action row's, unless `toolbar.size` is `large`, and centered on the month's capitals, so
 * they read as level with its words rather than raised above them. The arrows keep to the row's
 * end in every layout, so a press on
 * next lands on the same spot page after page however long each month's name is. The chips sit
 * between, in the middle of the card under the view switcher while there is room for that, by
 * the switcher's own rule: the title's block and the group holding the arrows share the room
 * beside them equally.
 *
 * The row is no group of its own, since it holds the card's heading; the arrows' group is,
 * named by the dates on screen. The row is the card's, as the action row is: the title, the
 * month's words where they are no button, and the space between them run the card's tap and
 * hold. Only its controls keep their presses: the month's date picker, the chips and the arrows.
 *
 * @param toolbar - The controls the card wants
 * @param title - The header's title block: the `h1`, or the empty placeholder without a title
 * @returns The row
 */
function renderHeadingRow(toolbar: HeaderToolbar, title: TemplateResult): TemplateResult {
  // The To-dos body's heading row holds the title alone: the filter is its button there (backlog
  // item 708), and the month and the dates act on the calendar (spec §7.10). The title
  // stays the small label it is over the month, over the To-dos view's own heading, so a switch
  // restyles nothing.
  const todos = toolbar.body === 'todos';
  const chips = drawsLegendChips(toolbar) ? toolbar.legend : undefined;
  const heading = toolbar.heading;
  const backBelow = heading?.sharedTitle && heading.wraps && !todos ? toolbar.wayBack : undefined;
  // One binding before the arrows' own, so a card with nothing to choose draws the row as before.
  const steps = (nav: DateNavigation | undefined) =>
    toolbar.modes
      ? html`${renderModeMenu(toolbar.modes)}${nav ? renderDateNavigation(nav) : nothing}`
      : nav
        ? renderDateNavigation(nav)
        : nothing;
  const end = (nav: DateNavigation | undefined) =>
    toolbar.wayBack && !todos && !backBelow ? html`${toolbar.wayBack}${steps(nav)}` : steps(nav);
  const className = [
    'card-toolbar',
    'toolbar-heading',
    chips ? 'chips-shown' : '',
    // Chips that scroll stand further from the title and the arrows (`chip-strip.ts`).
    chips?.scrolls ? 'chips-scroll' : '',
    // Only the overlay's Close, alone, draws the row without a month (`closeInActionRow`).
    heading || todos ? '' : 'no-month',
    todos ? 'todos-body' : '',
    heading?.short ? 'short-month' : '',
    // Neither fits beside the other at their shortest (`HeadingFit`).
    heading?.wraps ? 'wraps' : '',
    heading?.doubled ? 'two-lines' : '',
    heading?.sharedTitle ? 'shared-title-row' : '',
    heading?.tight && toolbar.navigation ? 'tight' : '',
    toolbar.large ? 'large-controls' : '',
  ]
    .filter((cls) => cls !== '')
    .join(' ');

  // A card that offers Only draws the line saying what it shows under the row while the chips are
  // not drawn (backlog item 823); Only itself is chosen in the filter's menu (RD3 §8). Two
  // templates, so a card without it draws the row node for node as it always did.
  const line = onlyLine(toolbar);
  if (toolbar.legend?.only) {
    return html`<div class=${className}>
        <div class="toolbar-identity">
          ${title}${heading ? renderHeading(heading, toolbar.navigation) : nothing}
        </div>
        ${chips ? renderLegendChips(chips) : nothing}
        <div class="toolbar-heading-end">
          ${end(toolbar.navigation)}
          ${toolbar.close && !closeInActionRow(toolbar) ? renderCloseButton(toolbar.close) : nothing}
        </div>
        ${backBelow ?? nothing}
      </div>
      ${line}`;
  }
  return html`<div class=${className}>
    <div class="toolbar-identity">
      ${title}${heading ? renderHeading(heading, toolbar.navigation) : nothing}
    </div>
    ${chips ? renderLegendChips(chips) : nothing}
    <div class="toolbar-heading-end">
      ${end(toolbar.navigation)}
      ${toolbar.close && !closeInActionRow(toolbar) ? renderCloseButton(toolbar.close) : nothing}
    </div>
    ${backBelow ?? nothing}
  </div>`;
}

/**
 * The line saying what Only shows, where its control is not drawn: the chips folded, or the To-dos
 * body (backlog item 823).
 *
 * @param toolbar - The controls the card wants
 * @returns The line, or nothing
 */
function onlyLine(toolbar: HeaderToolbar): TemplateResult | typeof nothing {
  const legend = toolbar.legend;
  return legend?.only?.chosen !== undefined && !drawsLegendChips(toolbar)
    ? renderOnlyLine(legend)
    : nothing;
}

/**
 * Whether the header toolbar is drawn at all: only while it holds a control. Its heading row, and
 * the month in it, come with it. The mode button counts but over an opened day (`ModeMenu.alone`).
 *
 * @param toolbar - The controls the card wants
 * @returns True when `renderHeaderToolbar` draws it
 */
export function drawsToolbar(toolbar: HeaderToolbar): boolean {
  return Boolean(
    toolbar.addEvent ||
    toolbar.customButtons?.length ||
    toolbar.viewSwitcher ||
    toolbar.todos ||
    toolbar.navigation ||
    toolbar.modes?.alone ||
    toolbar.reset ||
    toolbar.refresh ||
    toolbar.search ||
    toolbar.overlay ||
    toolbar.legend ||
    toolbar.close,
  );
}

/**
 * The toolbar's two rows apart, for a card whose heading row moves into the calendar column
 * beside the docked to-do sidebar; undefined where no toolbar is drawn.
 *
 * @param toolbar - The controls the card wants
 * @param title - The header's title block
 * @returns The action row and the heading row
 */
export function toolbarRows(
  toolbar: HeaderToolbar,
  title: TemplateResult,
): [TemplateResult | typeof nothing, TemplateResult] | undefined {
  if (!drawsToolbar(toolbar)) return undefined;
  const line = drawsHeadingRow(toolbar) ? undefined : onlyLine(toolbar);
  const actions = renderActionRow(toolbar, toolbar.labeled === true);
  return [
    toolbar.legend ? html`${actions}${renderLegendStatus(toolbar.legend)}` : actions,
    drawsHeadingRow(toolbar)
      ? renderHeadingRow(toolbar, title)
      : line === undefined || line === nothing
        ? html``
        : html`${line}`,
  ];
}

/**
 * Render the title row of a card with lists drawn without a toolbar: the title at its start, and
 * at its end the minimal switcher and, in an overlay, Close.
 *
 * @param title - The title block
 * @param switcher - The minimal switcher, or none
 * @param close - The overlay's Close, or none
 * @param wayBack - The way back from what was opened inside the card, before both, or none
 * @returns The row
 */
export function renderTitleRow(
  title: TemplateResult,
  switcher: ViewSwitcher | undefined,
  close?: CloseButton,
  wayBack?: TemplateResult,
): TemplateResult {
  return html`<div class="todo-title-row">
    ${title}
    <div class="todo-title-end card-toolbar">
      ${wayBack ?? nothing}${switcher ? renderViewSwitcher(switcher, false) : nothing}${close ? renderCloseButton(close) : nothing}
    </div>
  </div>`;
}

/**
 * Render the header toolbar, or nothing when it would hold no control.
 *
 * Where it sits is the layout rule. With no control the header is exactly as it was before
 * there was a toolbar, and the caller draws the title itself. With one, the header is two rows
 * above the events: the action row, when it holds a control, then the heading row, which takes
 * the title in, as a small label over the month. The title keeps its element and classes there,
 * inside `.header-container` still. Which row a control sits on depends on the configuration
 * and, for the chips alone, on whether all of them fit; never on the dates.
 *
 * @param toolbar - The controls the card wants
 * @param title - The header's title block: the `h1`, or the empty placeholder without a title
 * @returns The toolbar, title included, or undefined when it would be empty
 */
export function renderHeaderToolbar(
  toolbar: HeaderToolbar,
  title: TemplateResult,
): TemplateResult | undefined {
  if (!drawsToolbar(toolbar)) return undefined;

  const labeled = toolbar.labeled === true;
  const actions = renderActionRow(toolbar, labeled);
  const heading = drawsHeadingRow(toolbar) ? renderHeadingRow(toolbar, title) : onlyLine(toolbar);
  // Two templates, so a card without the filter keeps its header node for node.
  return toolbar.legend
    ? html`${actions}${heading}${renderLegendStatus(toolbar.legend)}`
    : html`${actions}${heading}`;
}

/**
 * Whether the heading row is drawn: always, but in the To-dos body of a card without a title,
 * where it would hold nothing (spec §7.10).
 *
 * @param toolbar - The controls the card wants
 * @returns True to draw it
 */
function drawsHeadingRow(toolbar: HeaderToolbar): boolean {
  return toolbar.body !== 'todos' || toolbar.titled === true;
}
