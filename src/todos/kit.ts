/**
 * The contract between the card and `todos.js`, its third bundle, which only a card with a to-do
 * list loads (spec §20.1).
 *
 * `todos.js` imports nothing of the card at run time: no Lit, no formatter, no logger. The card
 * hands it what it needs as a kit, values and pure functions only, so the file carries no second
 * Lit and draws with the card's own. The card imports {@link KIT_VERSION} from here and the
 * module exports it; a module whose kit version or card version differs is refused, since a
 * mismatched kit would draw with another build's Lit.
 */

import type { CSSResult, TemplateResult, css, html, nothing, svg } from 'lit';
import type { Directive, directive } from 'lit/directive.js';
import type { classMap } from 'lit/directives/class-map.js';
import type { repeat } from 'lit/directives/repeat.js';
import type { styleMap } from 'lit/directives/style-map.js';

import type { AvatarData } from './avatar';
import type { CompactBudget } from './project';
import type { SidebarResize } from './resize';
import type { TodoStore } from './store';
import type { TodoStrings } from './strings';
import type { ZoneLayer } from './zone';
import type { OverlayTodos, TodoSetup } from '../config/todo-config';
import type {
  Config,
  EffectiveView,
  EventsByDay,
  Hass,
  TodoListConfig,
  Translations,
} from '../config/types';
import type { AddMode, SharedAdd, TodoPopoverSession } from '../interaction/popover-model';
import type { resolveAvatar } from '../rendering/avatar-shape';
import type { ChipStrip } from '../rendering/chip-strip';
import type { renderChoice } from '../rendering/choice-menu';
import type { renderDateField, renderTimeField } from '../rendering/date-field';
import type { fadeEdges, measureEdges } from '../rendering/edge-fade';
import type { CloseReason, MenuKind, MenuParts } from '../rendering/menu';
import type { holdPicture, renderPicture } from '../rendering/picture';
import type { TimeAsk } from '../rendering/time-picker';
import type { TodoLeaves } from '../rendering/todo-seam';
import type { LabelType } from '../utils/helpers';
import type { FoldedText, SearchRow } from '../utils/search';
import type { arriveFrom, switchSide } from '../utils/switch-motion';
import type { ChoiceMembers, TodoChoice } from '../utils/todo-choice';

/** The kit's shape; a change to it is a new version, which the card and module must share. */
export const KIT_VERSION = 269;

/**
 * What the card hands `todos.js`: the card's own Lit, and its logger. Only what the card already
 * bundles, so handing it over costs the card nothing; `live`, which only the editor uses, is not.
 */
export interface TodoKit {
  readonly lit: {
    readonly html: typeof html;
    readonly svg: typeof svg;
    readonly css: typeof css;
    readonly nothing: typeof nothing;
    readonly repeat: typeof repeat;
    readonly classMap: typeof classMap;
    readonly styleMap: typeof styleMap;
    /** Lit's directive API, for an element the to-dos measure (the Day List's overdue entry). */
    readonly directive: typeof directive;
    readonly Directive: typeof Directive;
  };
  readonly Logger: {
    warn(message: string, ...data: unknown[]): void;
    error(message: string, ...data: unknown[]): void;
    debug(message: string, ...data: unknown[]): void;
  };
  /** The card's menu controller (`rendering/menu.ts`), which the To-dos view's title menu uses. */
  readonly menu: {
    press(ev: MouseEvent, dialog: HTMLDialogElement, inert: boolean, parts: MenuParts): void;
    closeOnPressOutside(ev: MouseEvent): void;
    closeMenu(dialog: HTMLDialogElement, reason: CloseReason, pressed?: boolean): void;
    closeMenus(root: ParentNode, kind?: MenuKind): void;
    /**
     * The one dropdown every popover choice opens (`rendering/choice-menu.ts`, backlog item 843):
     * a button and its listbox menu, drawn and answering keys as the card's own.
     */
    readonly choice: typeof renderChoice;
    /** That menu's look, which the to-do stylesheet carries for the card's own surfaces. */
    readonly choiceStyles: CSSResult;
  };
  /** The event popover's date field, also used for a to-do's Due. */
  readonly dateField: typeof renderDateField;
  /** Its time field, for a to-do's due time. */
  readonly timeField: typeof renderTimeField;
  /** The calendar switcher's motion and direction, shared with the sidebar. */
  readonly arriveFrom: typeof arriveFrom;
  readonly switchSide: typeof switchSide;
  /** The calendar pager's touch thresholds, also used to switch sidebar modes. */
  readonly swipe: { readonly distance: number; readonly ratio: number; readonly edge: number };
  /**
   * The filter chips' sideways strip (`rendering/chip-strip.ts`), which the List Switcher scrolls
   * as: its listeners for items of a class.
   */
  readonly strip: { make(itemClass: string): ChipStrip };
  /**
   * The card's one fade (`rendering/edge-fade.ts`), which everything that scrolls here takes on its
   * scroller, and what has one read again as what stays in place over it moves.
   */
  readonly fade: { readonly edges: typeof fadeEdges; readonly measure: typeof measureEdges };
  /** What an avatar as written draws (`rendering/avatar-shape.ts`), for a list with none of its own. */
  readonly avatarShape: typeof resolveAvatar;
  /**
   * The mark the card's own text is drawn between where the dashboard runs the other way
   * (`utils/text-direction.ts` › `languageMark`).
   */
  languageMark(language: string, hass: Hass | undefined): string;
  /** The dashboard's reading direction, independent of the card's language. */
  dashboardDirection(hass: Hass | undefined): 'ltr' | 'rtl' | undefined;
  /** The direction a title reads in, from its first letter or direction mark. */
  titleDirection(title: string): 'ltr' | 'rtl' | undefined;
  /** The card's own strings in a language (`translations/localize.ts` › `getTranslations`). */
  translations(language: string): Translations;
  /**
   * A loaded language's to-do table, unread, from the card's language file
   * (`translations/card-language-files.ts` › `todoLanguageTable`): `todos.js` checks it against its
   * own keys (`todos/strings.ts`). `undefined` in English, and while none has loaded.
   */
  todoLanguage(language: string): { readonly k: unknown; readonly s: unknown } | undefined;
  /** The fingerprint the build stamps a language file's keys with (`language-file.ts`). */
  keyFingerprint(keys: ReadonlyArray<string>): string;
  /**
   * Notes as text and links, through the card's guarded link path (`utils/links.ts` ›
   * `linkText`), so a to-do's notes link as an event's description does.
   */
  linkText(raw: string | null | undefined): ReadonlyArray<{ text: string; href?: string }>;
  /**
   * Text as written with its web addresses found (`utils/links.ts` › `linkPlainText`): its pieces
   * join to the text, so a row's notes link without a word of them changing.
   */
  linkPlainText(text: string): ReadonlyArray<{ text: string; href?: string }>;
  /**
   * The locales the card hands `Intl` for a language (`translations/intl-locales.ts` ›
   * `intlLocales`), so `todos.js` falls back as the card does.
   */
  intlLocales(language: string): string[];
  /**
   * The card's time-zone layer (`utils/zone.ts`), so a to-do's day and time are read in the zone
   * the card draws in (`todos/zone.ts`).
   */
  zone: ZoneLayer;
  /**
   * A clock reading as the card writes an event's (`utils/format.ts` › `formatTime`), so a to-do's
   * time follows `time_24h` and `time_two_digit_hours` on every surface, as an event's does.
   */
  formatTime(date: Date, use24h: boolean, twoDigitHours: boolean, language: string): string;
  /**
   * Each 12-hour reading in a line laid out as an event row's is (`utils/format.ts` ›
   * `isolateClockReadings`), so "9:00 AM" reads as one unit beside right-to-left words.
   */
  isolateClockReadings(text: string): string;
  /**
   * A day and its time as the event popover's closed date row says them (`utils/paging.ts` ›
   * `dayTime`), so a to-do's reads the same.
   */
  dayTime(day: Date, time: string, language: string, now: Date, separator: string): string;
  /** Whether the browser has color-mix(), as the card measures it (`utils/color-mix.ts`). */
  supportsColorMix(): boolean;
  /**
   * Each calendar's color in Home Assistant's registry, resolved for CSS
   * (`utils/entity-colors.ts` › `entityColors`): a new map after each read of the registry.
   */
  entityColors(): ReadonlyMap<string, string>;
  /**
   * A list's label, drawn as the card draws a calendar's before an event's title
   * (`utils/todos-loader.ts` › `todoListLabel`): each part resolved as `resolveLabelParts` resolves
   * a calendar's, `home-assistant` to the icon Home Assistant holds for `entityId`, the list or
   * its linked calendar. `nothing` where no part draws, and where the only part is the one a
   * lane's header already shows (`omit`).
   */
  label(
    list: TodoListLabel,
    entityId: string,
    hass: Hass | undefined,
    omit?: LaneLabel,
  ): TemplateResult | typeof nothing;
  /**
   * A picture as the card draws every picture, decoded as it paints (`rendering/picture.ts`):
   * a person's face (backlog item 817).
   */
  readonly picture: typeof renderPicture;
  /**
   * The card's one holder of avatar pictures (`rendering/picture.ts` › `holdPicture`), so a
   * picture the to-dos draw is held once for the page, beside the card's own (backlog item 850).
   */
  readonly holdPicture: typeof holdPicture;
  /**
   * Words folded for matching as the card's search folds them (`utils/search.ts` › `foldText`), and
   * a month's heading as its results head a month (`utils/paging.ts` › `monthHeading`), so a to-do
   * found beside the events is matched and grouped as they are (backlog item 530).
   */
  readonly search: {
    fold(text: string, language: string): FoldedText;
    monthHeading(date: Date, language: string): string;
  };
}

/**
 * Whom a card's to-dos can be assigned to (backlog items 817, 821): every profile this viewer sees,
 * once each, in profile order, and which of its lists take assignees. Resolved by the card from its profiles.
 */
export interface TodoRoster {
  /**
   * Every profile this viewer sees, in the card's order, each with the token a to-do's notes store for it: the
   * profile's id. One Home Assistant person linked by two profiles is two people here.
   */
  readonly people: ReadonlyArray<RosterPerson>;
  /**
   * Whether a list takes assignees: one whose integration keeps notes, which hold them, on a card
   * with two or more profiles; none on a card with one, where there is nobody else to give a to-do
   * to.
   *
   * @param listId - The list
   */
  takesAssignees(listId: string): boolean;
  /**
   * Whose list it is: the id of the profile it sits under, which is also that profile's token.
   *
   * @param listId - The list
   */
  ownerOf?(listId: string): string | undefined;
}

/** One profile a card's to-dos can be assigned to, as its roster names it (backlog item 817). */
export interface RosterPerson {
  /** What an assignment stores: the profile's id. */
  readonly token: string;
  /** The profile's id, the same as `token`. */
  readonly profile: string;
  /**
   * The Home Assistant person the profile links, where it is the first of the card's profiles to: an
   * older build stored this as the token, which reads as that profile (`canonicalToken`), and as
   * no one while it is hidden from this viewer.
   */
  readonly person?: string;
  /** Its name as the card shows it: written, else its person's, else its first calendar's or list's. */
  readonly name: string;
  /** Its avatar, resolved by the card (`AvatarData`), where it has one to draw. */
  readonly avatar?: AvatarData;
}

/**
 * One profile as the to-do surfaces group by it (backlog item 821): its id, name, color, avatar
 * and the lists under it that this viewer's visibility conditions show, in order, whatever the
 * filter's chips or `hide_when_empty` say.
 */
export interface TodoProfile {
  readonly id: string;
  readonly name: string;
  /** Its color as written; unset draws neutral chrome. */
  readonly color?: string;
  /** Its lists, in order, those Who Sees It hides left out. */
  readonly lists: ReadonlyArray<string>;
  readonly avatar?: AvatarData;
  /** Its `avatar_size` as written, which a to-do row draws its avatar at as an event row does. */
  readonly avatarSize?: string;
}

/**
 * Whose to-dos the card's filter shows (backlog item 823), on a list the filter shows: one with
 * assignees shows while one of their chips is on, and under Only, a list not Only's own shows the
 * to-dos assigned to the person Only shows, or those nobody took. Resolved by the card; `todos.js`
 * only applies it, to the rows of the lists that assign.
 */
export interface TodoPeopleFilter {
  /**
   * The people whose chips are off, by token: a to-do every one of whose assignees is among them
   * is hidden. An assignee the card does not know is never among them.
   */
  readonly off: ReadonlySet<string>;
  /** Under Only: what it shows of a list that is not its own. Undefined while Only is off. */
  readonly only?: {
    /** The lists Only shows whole: its own. */
    readonly whole: ReadonlySet<string>;
    /** The person whose to-dos it shows from every other list, by token. */
    readonly assignedTo?: string;
    /** Whether it shows the to-dos nobody is assigned, from every other list. */
    readonly unassigned?: boolean;
  };
}

/** What a list's label is read from: its entry's three label members. */
export type TodoListLabel = Pick<TodoListConfig, 'label' | 'label_type' | 'label_icon_color'>;

/** A label as a lane's header draws it alone, which an item in the lane then leaves out. */
export interface LaneLabel {
  readonly value: string;
  readonly type: LabelType;
}

/**
 * One card, Day Panel, popover or overlay card, as the to-do surfaces reach it. The runtime holds
 * no reference to one after its surfaces are disposed, so it keeps no card alive.
 */
export interface TodoHost {
  /** The dashboard card that owns the check-offs made here. */
  readonly cardId: string;
  /**
   * Whether check-offs made here are this card's own, which it flushes when it goes away: false
   * for the overlay's card, whose check-offs are its opener's (spec §8.6, §13.1).
   */
  readonly ownsCheckoffs: boolean;
  /**
   * What keeps the card's add-row drafts: a token of its own, or for the overlay's card its
   * opener's, so the two share them. Only the card and the frames it hands out hold it, so its
   * drafts go once they do (RV1 finding 60).
   */
  readonly draftOwner: object;
  hass(): Hass | undefined;
  setup(): TodoSetup;
  /** The card's configuration, merged. */
  config(): Config;
  /** Names the configuration by what it says, the same for an equal one set again. */
  configKey(): string | null;
  /** The overlay's frame for its card: the opener's to-do state, which it takes whole. */
  frame(): OverlayTodos | undefined;
  /** The color the card resolves, or undefined while a template has no usable result. */
  templateColor?(value?: string): string | undefined;
  /** Moves when rendered template values change, even without a new `hass`. */
  templateVersion?(): number;
  language(): string;
  /** Whether the card writes times in 24 hours. */
  hour24(): boolean;
  /**
   * Whether the layout on screen writes hours with two digits (`time_two_digit_hours`), which every
   * to-do time follows, as the events beside it do (backlog item 594).
   */
  twoDigitHours(): boolean;
  /**
   * Whether the layout on screen leads a title with its labels and avatars (`show_labels`), which
   * a search result's people follow as its row there does (A43); the card's own value where a host
   * does not say.
   */
  showLabels?(): boolean;
  /** The card's width as last measured, or null before. */
  width(): number | null;
  /** Whether the card is being edited, when every to-do control is drawn and does nothing. */
  inert(): boolean;
  /**
   * Whether the To-dos view fills a height the card has, rather than growing it (spec §7.9): the
   * card's answer for the draw being made, which the flex basis it writes on `ha-card` gives only
   * once that draw is committed.
   */
  fillsHeight(): boolean;
  /** The card's shadow root, where its surfaces are drawn. */
  root(): ShadowRoot | null;
  /** What this device chose for the card's to-dos, the members asked for. */
  stored(members: ChoiceMembers): TodoChoice;
  /**
   * Records a viewer's choice on this device; nothing while edited or in the overlay. The card
   * holds the sidebar's mode for its own life all the same (`heldSidebarMode`).
   */
  store(patch: TodoChoice): void;
  /**
   * The sidebar's mode on this card, whether or not storage took it: the overlay's card stores
   * nothing, and a device may refuse. It outlives the sidebar it was chosen in, which the To-dos
   * view, a layout without one, a narrow width and a reconnect all dispose. `undefined` until it is
   * read for the card's configuration, `null` where none was chosen; a new configuration reads it
   * afresh, and Reset holds the author's (spec §6.3).
   */
  heldSidebarMode(): TodoChoice['sidebarMode'] | null;
  /**
   * Holds a mode on the card without storing it: the device's or the opener's, once
   * `Session.sidebarMode` has read it for this configuration, or `null` for none.
   */
  holdSidebarMode(mode: TodoChoice['sidebarMode'] | null): void;
  /** The block the sidebar's List Switcher shows alone, held as its mode is; `null` for All. */
  heldSidebarList(): TodoChoice['sidebarList'] | null;
  /** Holds that block, or `null` for All, without storing it. */
  holdSidebarList(key: TodoChoice['sidebarList'] | null): void;
  /** Opens the card's popover on a to-do session, beside a control. */
  openPopover(session: TodoPopoverSession, anchor?: Element): void;
  /** Opens the card's picker beside an inline row and returns a function to discard the modal. */
  openDatePicker(
    field: HTMLButtonElement,
    value: string,
    pick: (value: string) => void,
    didClose: () => void,
    openerRect: DOMRectReadOnly,
    keyboard: boolean,
  ): (() => void) | undefined;
  /** Opens the card's time picker the same way. */
  openTimePicker(
    field: HTMLButtonElement,
    value: string,
    ask: TimeAsk,
    pick: (value: string) => void,
    didClose: () => void,
    openerRect: DOMRectReadOnly,
    keyboard: boolean,
  ): (() => void) | undefined;
  /** Whether the card can add an event now, which draws the add form's switch (spec §10.1). */
  addsEvents(): boolean;
  /**
   * Opens the add form shared with a new event starting on a day, beside a control: the To-dos
   * view's + on a card that adds both (spec §10.3).
   */
  openShared(add: SharedAdd, day: Date, anchor?: Element): void;
  /**
   * Draws the card again for its to-dos. A status update: Grid refits its events only where what
   * it draws of the to-dos moved, which `TodoRuntime.gridMoved` says (spec §4.4).
   */
  requestUpdate(): void;
  /** Says something in the card's status region. */
  announce(text: string): void;
  /** The live region for a press in the current Day Panel opening, if any. */
  panelAnnouncement?(
    anchor: Element,
  ): ((text: string, sayOutside: (text: string) => void) => void) | undefined;
  /** The day the card's weeks start on, 0 for Sunday, as its calendar draws them. */
  firstDayOfWeek(): number;
  /**
   * The days of the home's weekend, 0 for Sunday, as the calendar tints them: the card's one
   * resolver (`utils/week.ts`), from Home Assistant's country, else its language. The date menu's
   * This Weekend reads it, so a to-do lands on the weekend the calendar shows (RV2 finding 11).
   */
  weekendDays(): readonly number[];
  /** The card itself, where focus goes when nothing of it nearer is left (`Session.focusTarget`). */
  focusTarget(): HTMLElement;
  /**
   * The lists the card's filter hides now (spec §9.6): its live set, which storage may not hold
   * where it refused a write; the opener's in the overlay; none while the card is edited.
   */
  hiddenLists(): ReadonlyArray<string>;
  /**
   * The lists that go with the lane their people share, hidden here (backlog item 970), among other
   * keys: no calendar day draws them and search doesn't find them, while the sidebar and the To-dos
   * view hold them as before. None while no lanes are drawn, and none where a host does not say.
   */
  lanesHide?(): ReadonlySet<string>;
  /**
   * The lists this viewer's visibility conditions hide (backlog item 671): taken off the card as
   * though it did not hold them, so no surface draws, counts, searches or writes to them. None
   * while the card is edited, and none where a host does not say.
   */
  goneLists?(): ReadonlySet<string>;
  /**
   * Whom the card's to-dos can be assigned to, as the card resolves its people and shared spaces
   * (backlog item 817): the same object while it stays the same, as the model is built again
   * whenever it changes. No one where a host does not say, which leaves assigning off.
   */
  roster?(): TodoRoster;
  /**
   * Judges the viewer's visibility conditions as they are at this moment, which a write asks for
   * before it reads whom it gives a to-do to (backlog item 953): the card judges them as it draws,
   * a moment after a resize or a time crossed one. It draws again where that changed anything.
   */
  judge?(): void;
  /**
   * The card's profiles, in order, each with the lists under it (backlog item 821): the same
   * array while it stays the same. None where a host does not say.
   */
  profiles?(): ReadonlyArray<TodoProfile>;
  /**
   * Whose to-dos the filter shows (backlog item 823), the same object while it stays the same.
   * Undefined while it hides no one and Only is off, and where a host does not say: every to-do of
   * a list shown is then shown.
   */
  peopleFilter?(): TodoPeopleFilter | undefined;
  /**
   * Shows the To-dos view and remembers it with its destination in one write, as a handoff does
   * (spec §8.7, §8.8); the view itself is told the destination by `todos.js`.
   */
  openTodos(destination: string, headline?: true): void;
  /** Opens the sidebar if it is available on this card, returning whether it shows. */
  openSearchSidebar(): boolean;
  /** Pages to a to-do's day without opening its details. */
  openSearchDay(day: string): void;
  /** Whether the page the calendar was last asked for is loaded. */
  settled(): boolean;
  /**
   * Opens the Day Panel of a day on the page, for a search pick it draws only behind the day's
   * "+N more" (backlog item 680), focus starting on the row ringed there, as an event's pick does.
   * Month opens it from the day's cell, or a narrow month's from its Day List's "+N more"; Grid
   * from `anchor`, the "+N more" or collapsed marker that holds the to-do. Where no day drawn has
   * it, the day opens inside the card first, or on a card too low for one its panel. Whether the
   * panel opened.
   */
  openSearchPanel(day: string, anchor?: HTMLElement): boolean;
  /**
   * Lets go of an open peek (`openPeek`) whose every row the filter has since hidden (backlog item
   * 670): turned back to the day where it is a page over one, else closed.
   */
  closePeek(): void;
  /** Shows every list the filter hides, leaving hidden calendars hidden (spec §6.8). */
  showLists(): void;
  /** The calendar's days as the body on screen draws them, for its to-dos (spec §4.1). */
  calendar(): TodoCalendar;
  /** A day holding no event, as grouping makes one, for a day only to-dos are on. */
  emptyDay(date: Date): EventsByDay;
  /** Opens a day's Day Panel beside the control pressed, from any layout (spec §4.7). */
  openDay(date: Date, anchor: HTMLElement): void;
  /**
   * Opens a peek into a sidebar block beside its "+N more" (backlog item 559): the Day Panel, fed
   * the block's to-dos rather than a day's. Nothing while the card is being edited.
   */
  openPeek(peek: TodoPeek, anchor: HTMLElement): void;
  /**
   * Whether the left column is open: the sidebar beside the calendar, the rail beside the To-dos
   * view, one state for both (spec §6.3, §7.2).
   */
  leftOpen(): boolean;
  /** Opens or closes it, as `◧` does, and remembers it on this device. */
  toggleLeft(): void;
}

/**
 * A sidebar block as the Day Panel draws it (backlog item 559), read live while it is open: a
 * list, or a section of Today mode, with every to-do it holds.
 */
export interface TodoPeek {
  /** Its name: the list's, or the section's word. */
  title(): string;
  /**
   * The name's color, a rule of the to-do stylesheet's, which mixes the heading ink on the panel's
   * title as it does on a header; undefined for the panel's own.
   */
  titleColor(): string | undefined;
  /** The color the heading ink is mixed from, a list's or a token; undefined for the primary. */
  ring(): string | undefined;
  /** What the panel's head shows before Close: the block's counts. */
  head(): unknown;
  /** Its rows, which the to-do stylesheet draws in the panel's root. */
  rows(): unknown;
  /** Where its name leads, run once the panel has gone; absent where the To-dos view is not. */
  route?(): void;
  /** Called once the panel has closed, however it closed. */
  closed(): void;
}

/** What the to-dos on calendar days read of the body on screen (spec §4.1). */
export interface TodoCalendar {
  readonly view: EffectiveView;
  /** The first day the page draws and how many, inside which a day of to-dos alone is added. */
  readonly first: Date;
  readonly days: number;
  /** Whether a compact list is collapsed. */
  readonly collapsed: boolean;
  /**
   * A collapsed compact List's limits, which its to-do rows count against as its events do; absent
   * while it is unfolded, and in every other layout.
   */
  readonly compact?: CompactBudget;
  /**
   * The lanes the layout on screen draws, by key; empty or absent for none. A to-do whose list is
   * drawn in none of them is drawn on no calendar day (spec §5, amended).
   */
  readonly lanes?: ReadonlyArray<string>;
  /**
   * How a List or Columns day writes an event's time, which its timed to-dos follow: whether it
   * shows times (`show_time`) and whether beside the title (`time_position: title`). The clock
   * itself is {@link TodoHost.twoDigitHours}'s, as on every surface.
   */
  readonly time: {
    readonly show: boolean;
    readonly beside: boolean;
  };
  /** Whether the list reads latest first. */
  readonly latestFirst: boolean;
  /**
   * The sidebar beside the calendar: `open` while it is drawn, which takes a wide month's and
   * Grid's overdue entry to the date's mark (spec §4.4, §4.5); `closed` where `◧` opens it; or
   * undefined where it does not fit or no viewer may open it.
   */
  readonly sidebar?: 'open' | 'closed';
}

/** A to-do surface one host draws: the sidebar or the To-dos view. */
export interface TodoSurfaceHandle {
  /**
   * Its markup.
   *
   * @param heading - The toolbar's heading row, the card's title, which the To-dos view draws
   * over its pane; the sidebar takes none
   */
  render(heading?: TemplateResult, separator?: TemplateResult): TemplateResult;
  /** After the card's every update: its measurements, observers and focus. */
  updated?(): void;
  /** Forgets list-page sort overrides held by a mounted To-dos view. */
  resetSorts?(): void;
  /**
   * Releases its leases, observers, timers and listeners.
   *
   * @param underFocus - Whether it goes with focus in it, which the sidebar then says
   */
  dispose(underFocus?: boolean): void;
}

/** What the card's own controls show once `todos.js` counts: `◧`'s dot, the rail and +. */
export interface TodoChrome {
  /** Whether a shown list holds an overdue to-do. */
  overdue: boolean;
  /** The To-dos view's rail, for `◧` while the view shows: whether it fits, is open, and its toggle. */
  rail?: { readonly fits: boolean; readonly open: boolean; toggle(): void };
  /**
   * Whether a list can take a new to-do, the filter's hidden ones included: what the toolbar keeps
   * +'s room for, so the filter never moves the switcher.
   */
  canAdd: boolean;
  /**
   * Whether a list the filter shows can take a new to-do (backlog item 670): what + in the To-dos
   * view and a day's add need to add one. As `canAdd` where absent.
   */
  shownCanAdd?: boolean;
  /** "2 overdue" over the shown lists, which `◧`'s name adds while its dot shows (spec §9.1). */
  overdueText: string;
  /** "Add to-do" in the card's language: +'s name where it adds to-dos alone, as its form says. */
  addText: string;
  /**
   * Whether the sidebar, where it is drawn, shows a mode other than the author's would draw now,
   * which lights Reset (spec §6.3). An author's Today that no list can offer draws Lists either way.
   */
  sidebarDiffers?: boolean;
  /** Whether a list page's chosen sort differs from its starting order. */
  sortDiffers?: boolean;
  /**
   * Every list on the card as its surfaces name and color it, the automatic palette included,
   * which the filter's list rows take (spec §9.4), and its label as it draws it: its members and
   * the entity `home-assistant` reads its icon from, the list or its linked calendar. A lane of a
   * list's own heads itself with them (`rendering/lanes.ts` › `laneHeads`, backlog item 494).
   * Whether it can take a new to-do, which decides whether a press in a lane of its own adds one
   * (`calendar-card-pro.ts` › `_tapsAddTodoIn`, backlog item 503).
   */
  lists?: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly color: string;
    readonly canAdd?: boolean;
    readonly label?: { readonly members: TodoListLabel; readonly entity: string };
  }>;
  /**
   * Whether a list drawn in a lane has yet to answer, or can't: the lane is then never said to hold
   * nothing (backlog item 773).
   *
   * @param lane - The lane's key
   */
  laneWaits?(lane: string): boolean;
}

/** A press on the calendar that opens the add form (spec §10.3). */
export interface AddPress {
  /** The day a new event starts on, which a new to-do is due on. */
  readonly day: Date;
  /** Whether the day came from the press rather than the toolbar's today (spec §10.2). */
  readonly seeded: boolean;
  /** Whether the card can add an event now, which draws the switch. */
  readonly events: boolean;
  /** The mode it opens in for this press alone, which it then never remembers. */
  readonly mode?: AddMode;
  /**
   * The lists of the list's own lane the press was in (backlog item 503), in the lane's order: the
   * to-do goes on the first of them that can take one, the filter's shown lists first, and the
   * form opens nowhere where none can.
   */
  readonly lists?: ReadonlyArray<string>;
  /** Whether `day` holds the time pressed, Grid's quarter hour, which a list keeping times takes. */
  readonly timed?: boolean;
}

/** What a search of the card finds of its to-dos (backlog item 530). */
export interface TodoSearch {
  /**
   * Every to-do it can find, list by list in the order written, each list's in its own order, as
   * the search panel draws it (`SearchRow.todo`). The same array until what the panel would draw
   * of them changes, so a redraw of the card is told apart from a change by identity.
   */
  readonly rows: ReadonlyArray<SearchRow>;
  /** Whether a list searched has not answered yet. */
  readonly loading: boolean;
}

/**
 * A to-do a press on Grid may drag (backlog item 1129): the card recognizes the press, paints what it
 * carries and says where it went, as for an event; the to-do's look, its details and its write are
 * here.
 */
export interface TodoGridMove {
  /** Names it among the pills and markers Grid draws (`data-key`). */
  readonly key: string;
  /** Whether it has no time, and so moves by days alone. */
  readonly allDay: boolean;
  /** The instant it is due, or the first moment of its day. */
  readonly start: Date;
  /** Its words, and its list's color, for the message about the drop. */
  readonly title: string;
  readonly color: string;
  /**
   * Draws it where a drag has it: a marker for a day's plane, with its time, or a pill for the
   * all-day band, in the row it was lifted from.
   *
   * @param at - Where the drag has it, as {@link start}
   * @param column - The day's column of the grid, from 0
   */
  draw(at: Date, column: number): unknown;
  /** Opens its details, as a tap on it does. */
  open(): void;
  /**
   * Saves it where it was let go.
   *
   * @param at - Where, as {@link start}
   * @param told - Told once it is saved, and with why where it is not
   * @returns Puts it back, telling only why it could not
   */
  drop(
    at: Date,
    told: (result: 'moved' | { readonly failed: string }) => void,
  ): (told: (result: 'moved' | { readonly failed: string }) => void) => void;
}

/** What `install` hands back: everything a card with lists draws and keeps through. */
export interface TodoRuntime {
  /** The to-do surfaces' one stylesheet. */
  readonly styles: CSSResult;
  /**
   * Adds the to-do stylesheet to a root once, after the sheets it already has, never replacing
   * them; where constructable style sheets are missing, as on iOS 15, as a `<style>` element.
   */
  attachStyles(root: ShadowRoot | Document): void;
  /** Takes the to-do stylesheet off a root again, for a card that no longer has lists. */
  detachStyles(root: ShadowRoot | Document): void;
  /** The to-do strings in a card language, English where it has none. */
  strings(language: string): TodoStrings;
  /** The page's one store: every card's lists, their snapshots and the write coordinator. */
  readonly store: TodoStore;
  /** The shared resize control for a card's dock and rail. */
  sidebarResize?(host: TodoHost, change: SidebarResize['change']): SidebarResize;
  /** A surface for a host, from the landing that draws it; absent until then. */
  createSurface?(host: TodoHost, form: 'sidebar' | 'view'): TodoSurfaceHandle;
  /** The counts the card's own controls show, from the landing that counts them. */
  chrome?(host: TodoHost): TodoChrome;
  /**
   * The lists `hide_when_empty` takes off the display now (#1365): those that set it and hold no
   * open to-do in their loaded snapshot. A lane of a list's own draws only while one of its lists
   * is neither these nor hidden by the filter; the filter's rows keep them. In Grid (`view`), never
   * the list whose first to-do an open add form shows there. The same set while nothing moved, and
   * an empty one on a card where no list sets it.
   */
  veiledLists?(host: TodoHost, view: EffectiveView): ReadonlySet<string>;
  /**
   * Reconciles a host's leases with its lists and `hass` (spec §3.1): on connecting, on each
   * change of its lists or `hass`, and once `todos.js` is here.
   */
  sync?(host: TodoHost): void;
  /**
   * The card drew again: where the filter's hidden lists changed since, from this card, another or
   * another tab, or whom the viewer sees did, an open add form or details of the host are told on a channel of their own
   * (`Session.filterWatchers`), so they read the lists the filter shows now (backlog item 670).
   */
  filtered?(host: TodoHost): void;
  /**
   * A host goes away: a dashboard card flushes the check-offs it made and still holds, then lets
   * go of its lists, its surfaces and every timer (spec §13.1); the overlay's card flushes nothing.
   */
  release?(host: TodoHost): void;
  /** The toolbar's + while the To-dos view shows: the add form in To-do mode, seeded (spec §7.10). */
  add?(host: TodoHost, anchor?: Element): void;
  /**
   * The add form's to-do half for a press on the calendar (spec §10.1, §10.3): undefined where no
   * list can take a to-do now; else a session on the default list, or on the lane's where the press
   * names its lists, due on the day, and where the card can add an event too, the Event | To-do
   * switch and the mode it opens in.
   */
  sharedAdd?(host: TodoHost, press: AddPress): SharedAdd | undefined;
  /** Refresh: every list the host holds subscribed afresh (spec §3.1, §7.10). */
  refresh?(host: TodoHost): void;
  /**
   * A card's drawn days with its on-the-days to-dos, from the landing that projects them: it
   * adds a `todos` member and to-do-only days inside the page, and never removes, reorders or
   * changes an event day (spec §4.1).
   */
  composeTodoDays?(days: EventsByDay[], host: TodoHost): EventsByDay[];
  /** How the layouts draw a day holding to-dos (`rendering/todo-seam.ts`). */
  readonly leaves?: TodoLeaves;
  /**
   * The to-dos of days given by their first day and their count, as the narrow month and the Day
   * Panel hold them, from the landing that projects them (spec §4.6, §4.7).
   */
  todosOn?(start: Date, days: number, host: TodoHost): unknown[];
  /**
   * Whether the lists put anything on the calendar's days: a to-do due on a day, or today's
   * overdue count. A Month day's rows stand on the to-do axis while they do (backlog item 553), so
   * a card whose lists put nothing there draws its days as one without lists.
   */
  projects?(host: TodoHost): boolean;
  /**
   * After the card's every update while its calendar's days hold to-dos: focus a route moved,
   * and the chain a focused to-do that left hands focus down (spec §8.7, §13.3).
   */
  calendarUpdated?(host: TodoHost): void;
  /**
   * Whether what Grid draws of the host's to-dos moved since the card last asked: an item added,
   * removed or moved to another day or minute, or the day headers' second line coming or going.
   * Grid refits its events then, and only then, for its to-dos: a check-off or a pending state
   * never runs its refits (spec §4.4).
   */
  gridMoved?(host: TodoHost): boolean;
  /**
   * Grid took away the block of an event being drawn or dragged, outside the card's update: its
   * to-dos, which stood still while it was drawn, are placed again (spec §4.4).
   */
  gridPreviewed?(host: TodoHost): void;
  /** The to-do a press on Grid landed on, where it may drag it (backlog item 1129). */
  gridMove?(host: TodoHost, press: PointerEvent): TodoGridMove | undefined;
  /**
   * Whether the card still shows a to-do a drag moved and may change it, for the message that says so
   * and offers Undo. Asked in every frame.
   */
  offersMove?(host: TodoHost, key: string): boolean;
  /**
   * The host's Day Panel closed: a to-do's details stacked above it close with it, and where its
   * anchor went (`lost`, the day it opened for) focus goes to that day (spec §4.7).
   */
  panelClosed?(host: TodoHost, lost?: Date): void;
  /**
   * The to-dos a search of the card finds (backlog item 530): every one on its lists but those the
   * filter hides, the same in either body (backlog items 670, 673), and completed ones only where
   * the card shows them, in a To-dos view it offers or on their days. The same answer until the
   * to-dos, the filter or the minute change.
   */
  searchTodos?(host: TodoHost): TodoSearch;
  /**
   * Reveals a picked to-do in its list or on its calendar day, or says it is gone.
   */
  revealSearchTodo?(host: TodoHost, picked: SearchRow): void;
  /** Rings and focuses the picked row once its destination draws it. */
  searchUpdated?(host: TodoHost): void;
  /** Cancels a pending row reveal when a new search starts. */
  cancelSearchReveal?(host: TodoHost): void;
  /**
   * What the overlay's card takes of the host's To-dos view beyond the eager state: its
   * destination, sidebar mode, rail and add mode (spec §8.6).
   */
  overlayState?(host: TodoHost): Partial<OverlayTodos>;
  /**
   * Measures the left column before ◧ opens or closes it, then slides it after the draw.
   */
  slideLeft?(host: TodoHost): void;
}

/** What `todos.js` exports. */
export interface TodoModule {
  /** The card version it was built with; it must equal the card's. */
  readonly VERSION: string;
  /** The kit version it was built against; it must equal the card's {@link KIT_VERSION}. */
  readonly KIT_VERSION: number;
  /** Builds the runtime, once per module: a second call answers the first's. */
  install(kit: TodoKit): TodoRuntime;
}
