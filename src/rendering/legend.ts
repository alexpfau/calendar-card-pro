/**
 * The calendar filter, which the configuration calls the legend: each calendar hides or shows
 * its events on this device.
 *
 * It takes one of two forms. As a menu, a button at the start of the action row opens a
 * checkbox per calendar under Show all and Hide all, floating over the events. As chips, one per
 * calendar sits in the middle of the heading row, tinted in its color, so the chips are also the
 * key to the colors below; where they do not all fit beside the month and the arrows, the chips
 * give way to exactly the menu's layout. The card decides which; this module draws either, and
 * runs the menu.
 *
 * The menu is a native `<dialog>` opened with `showModal()`, placed, painted opaque and closed
 * by the controller every toolbar menu shares (`menu.ts`).
 *
 * A profile's chip stands for everything under it: one press shows or hides the profile, and the
 * menu splits a profile holding two or more calendars and lists into each of them, which hide one
 * at a time (backlog item 563, A23). Chips and menu rows follow the order the profiles are written.
 * Where one profile is all there is, the menu lists its calendars and lists directly and no chip is
 * drawn, and where a single one of those is, neither is the filter (`FilterController.filterLegend`).
 */

import {
  mdiAccountMinusOutline,
  mdiCalendarBlankOutline,
  mdiCalendarFilter,
  mdiChevronDown,
  mdiClose,
  mdiFormatListChecks,
} from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { ChipStrip } from './chip-strip';
import { fadeEdges } from './edge-fade';
import { FILTER_MENU_CHECK, type FilterMenuCheck } from './filter-menu-check';
import * as Menu from './menu';
import * as Profiles from '../config/profiles';

export { placeMenu, type MenuPlacement, type Rect } from './menu';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** One calendar the legend lists. */
export interface LegendCalendar {
  /** The calendar's entity id, or a written identity's unit key (`identity:<id>`). */
  id: string;
  /** Its name, as Home Assistant holds it. */
  name: string;
  /** Its accent color, which tints its chip. */
  color: string;
  /** False while the legend hides it. */
  shown: boolean;
  /**
   * The lists under this profile, which share its chip: the chip is then a person's, and the menu
   * splits it into its calendars and each of them.
   */
  parts?: ReadonlyArray<LegendCalendar>;
  /**
   * A profile's calendars, each once, where it holds two or more calendars and lists: rows of their
   * own in its menu split, each hidden on its own (A23). One alone carries the profile's key; two or
   * more each carry their own (`Profiles.sourceKey`), and keep it where the viewer's conditions
   * leave one of them, which is then the profile's one row (`sole`).
   */
  calendars?: ReadonlyArray<LegendCalendar>;
  /** True for a chip drawn as a list's: a profile of lists alone, or a list whose profile has no chip. */
  listish?: boolean;
  /**
   * For a shared space without a look of its own, what it holds in words ("From Anna, Ben and
   * Mia"): a second line in the menu, and the chip's tooltip and description. Undefined for
   * everything else.
   */
  sources?: string;
  /**
   * An identity's face, drawn at the start of its chip: its picture, icon or mark, or a person's
   * initial. Undefined for a calendar, a list and a shared space without a mark.
   */
  face?: TemplateResult;
  /**
   * True for an identity's chip that holds lists alone: the chip is its lists, and the id hides
   * nothing of its own.
   */
  bare?: boolean;
}

/**
 * The filter's Only (backlog item 823): a selection of its own beside the chips, which shows one
 * chip's calendars and lists, and a person's to-dos on every list, or the to-dos nobody took. Every
 * card with two profiles or more offers it (backlog item 782).
 */
export interface LegendOnly {
  /** What it shows: a chip's id, or {@link LegendOnly.unassignedKey}; undefined for everyone. */
  chosen?: string;
  /** The key of Not assigned, the to-dos nobody took. */
  unassignedKey: string;
  /** Whether the picker offers Not assigned: on a card that assigns to-dos to its people. */
  unassigned: boolean;
  /**
   * Whether the filter's button is drawn beside chips that all fit, for Only alone: always on a card
   * with lists, else from three chips on (`drawsFilterButton`).
   */
  besideChips: boolean;
  /** The words: the control's, the picker's heading and Not assigned's. */
  label: string;
  heading: string;
  notAssigned: string;
  /** "Only {name}", the line saying what it shows while the chips are not drawn. */
  onlyName: string;
  /** "Show only {name}", a menu row's Only button's name. */
  showOnlyName: string;
  /** The control's name while it shows everyone, and while it shows one ("…{name}…"). */
  everyoneName: string;
  chosenName: string;
  /** Shows one chip's, or Not assigned, or everyone again for undefined. */
  onOnly: (key: string | undefined) => void;
}

/** What the card hands the wrapper when it should draw the legend. */
export interface CalendarLegend {
  /**
   * Every calendar the legend lists (`legendCalendarIds`), in the order the configuration first
   * names it.
   */
  calendars: ReadonlyArray<LegendCalendar>;
  /** Home Assistant's name for a list of calendars, or undefined when it offers none. */
  name: string | undefined;
  /**
   * On a card whose filter offers its to-do lists, the lists no profile holds, after the profiles:
   * rows and chips like a calendar's, the list's ring color for its tint (spec §9.4, §9.5). Its
   * presence, empty or not, is what says the card has lists.
   */
  lists?: ReadonlyArray<LegendCalendar>;
  /** "Profiles": the menu's heading over every profile, on a card with lists (A23). */
  profilesName?: string;
  /** "{name}: calendars and lists", a profile's disclosure button's name in the menu. */
  sourcesName?: string;
  /** "To-do lists": the heading over a list no profile holds, and what a list's chip is described by. */
  listsName?: string;
  /** "Calendar": a person's calendar named as the person, in the menu's split. */
  calendarLabel?: string;
  /** "To-dos": a person's list whose name repeats theirs, in the menu's split. */
  todosLabel?: string;
  /** The people whose split the viewer opened or closed in the menu, by calendar id. */
  opened?: ReadonlyMap<string, boolean>;
  /**
   * True when the legend is a button opening a menu: always under `menu`, and under `chips`
   * while neither they all fit nor three of them do (`utils/toolbar-fold.ts` › `chipStripPlan`).
   */
  folded: boolean;
  /**
   * True while the chips scroll in a strip: they do not all fit, and three of them do. The filter's
   * button is drawn beside them then, so every calendar is a press away (`drawsFilterButton`).
   */
  scrolls?: boolean;
  /** The strip's listeners, bound to the chips' box while they scroll (`chip-strip.ts`). */
  strip?: ChipStrip;
  /**
   * The filter's button's name while the chips are folded into it or scroll beside it, with every
   * calendar and list it lists counted ("Calendar filter, 10 calendars"): folded, it shows none of
   * them, and a strip shows some, its fade saying nothing to a screen reader.
   */
  totalName?: string;
  /**
   * What the configuration starts hidden (`hidden_by_default`), by key: hidden by its author rather
   * than by anyone at this device, so the filter's button does not mark it.
   */
  startsHidden: ReadonlySet<string>;
  /** "Hidden: {names}", what the button says after its name while this device hides something. */
  hiddenName: string;
  /** How far the filter reaches, the line at the menu's foot. */
  scopeText: string;
  /** What the filter's status regions say after Show all, Hide all or Only; empty before. */
  status: string;
  /** True while the card is being edited: everything is drawn, and nothing toggles or opens. */
  inert: boolean;
  /** The words on the menu's two buttons, in the card's language. */
  showAllLabel: string;
  hideAllLabel: string;
  onToggle: (id: string) => void;
  /** Runs once the menu has closed, however it was. */
  onClosed?: () => void;
  /** Shows or hides every id of a person's chip together. */
  onSetMany?: (ids: ReadonlyArray<string>, shown: boolean) => void;
  /** Opens or closes a person's split in the menu. */
  onDisclose?: (id: string, open: boolean) => void;
  /** Shows every calendar listed, or hides every one: the menu's Show all and Hide all. */
  onSetAll: (shown: boolean) => void;
  /** The filter's Only, on a card that offers it (backlog item 823). */
  only?: LegendOnly;
}

/**
 * What a card announces when its legend hides or shows a calendar, so another card with the
 * same configuration, which shares the remembered choice, can take it up.
 */
export interface LegendChange {
  /** The configuration's fingerprint, which keys the remembered choice. */
  fingerprint: string;
  /** Every calendar now hidden. */
  hidden: ReadonlyArray<string>;
  /** What the filter's Only shows now, null for everyone (backlog item 823). */
  only?: string | null;
  /**
   * Whether `localStorage` took the change. A card taking up the set takes this up with it, or
   * it would catch up with a storage that never held the set and show the calendars again.
   */
  stored: boolean;
  /** The card that changed it, which ignores its own announcement. */
  source: unknown;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * The legend's accessible name when Home Assistant has no string for it. Only ever an
 * `aria-label`, under the toolbar's rule for English fallbacks.
 */
const UNLOCALIZED_LEGEND_NAME = 'Calendars';

/** The window event a {@link LegendChange} travels on. */
export const LEGEND_CHANGED_EVENT = 'calendar-card-pro-legend-changed';

export { FILTER_MENU_CHECK } from './filter-menu-check';

/**
 * The menu's class for the filter menu's marks (`filter-menu-check.ts`), read as the menu is
 * drawn.
 *
 * @param look - The marks
 * @returns The dialog's class
 */
export function legendMenuClass(look: FilterMenuCheck): string {
  return {
    box: 'legend-menu',
    check: 'legend-menu checks',
    accent: 'legend-menu checks accent',
  }[look];
}

/** The legend's menu, to the controller: its kind, and the stand-ins its surface is read off. */
const LEGEND_MENU: Menu.MenuParts = {
  kind: 'legend',
  surface: 'legend-menu-surface',
  page: 'legend-menu-page',
};

//-----------------------------------------------------------------------------
// RENDERING
//-----------------------------------------------------------------------------

/**
 * Keep a press inside the legend from also becoming a press on the card, as the toolbar's
 * controls do (`stopCardGesture` in `toolbar.ts`).
 *
 * @param ev - The event to keep inside
 */
function stopCardGesture(ev: Event): void {
  ev.stopPropagation();
}

/**
 * A chip's or a row's color, as the custom property its stylesheet rules read.
 *
 * @param calendar - The calendar
 * @returns The inline style
 */
function legendColor(calendar: LegendCalendar) {
  return styleMap({ '--calendar-card-legend-color': calendar.color });
}

/**
 * Everything a legend lists, in its order: each calendar with the lists that share its chip, then
 * the lists with chips of their own. The card judges a fold by these (`FilterController.legendSignature`), in the
 * render that draws the legend and in the measurement that folds it alike: the two once judged
 * different chips, and folded and unfolded the chips on every render.
 *
 * @param legend - The legend's calendars and lists
 * @returns Every item, each once
 */
export function legendItems(legend: Pick<CalendarLegend, 'calendars' | 'lists'>): LegendCalendar[] {
  return [...legend.calendars, ...(legend.lists ?? [])].flatMap((calendar) =>
    calendar.parts || calendar.calendars ? membersOf(calendar) : [calendar],
  );
}

/** A calendar or list the menu lists on its own, under no profile's name. */
interface DirectRow {
  item: LegendCalendar;
  list: boolean;
  label: string;
}

/**
 * The menu's rows where one profile is all it lists: that profile's calendars and lists themselves,
 * since one row over them would only repeat the card. Each goes by its own name; a calendar and a
 * list of the same name by "Calendar" and "To-dos".
 *
 * @param legend - Legend description from the card
 * @returns The rows, or undefined where the menu lists profiles
 */
function directRows(legend: CalendarLegend): DirectRow[] | undefined {
  const [profile, ...others] = legend.calendars;
  if (!profile || others.length > 0 || legend.only || !grouped(profile)) return undefined;
  const loose = legend.lists ?? [];
  const members = [...membersOf(profile), ...loose];
  return members.map((item) => {
    const list = profile.parts?.includes(item) === true || loose.includes(item);
    const twin = members.some((other) => other !== item && other.name === item.name);
    const generic = list ? legend.todosLabel : legend.calendarLabel;
    return { item, list, label: (twin ? generic : undefined) ?? item.name };
  });
}

/**
 * What the filter hides, by name: each profile, calendar or list the menu lists, once however much
 * of it is hidden, and where only a part of it is, that part after it ("Family (School holidays)").
 * Where the menu lists one profile's own calendars and lists, those.
 *
 * @param legend - Legend description from the card
 * @param since - Keys left out, as those the configuration starts hidden
 * @returns The names, in the menu's order
 */
export function hiddenNames(
  legend: CalendarLegend,
  since: ReadonlySet<string> = new Set(),
): string[] {
  const direct = directRows(legend);
  if (direct) {
    return direct
      .filter(({ item }) => !item.shown && !Profiles.keyHidden(since, item.id))
      .map(({ label }) => label);
  }
  return [...legend.calendars, ...(legend.lists ?? [])].flatMap((unit) => {
    const one = sole(unit);
    const members = one ? [one] : grouped(unit) ? membersOf(unit) : [unit];
    const hidden = members.filter(
      (member) => !member.shown && !Profiles.keyHidden(since, member.id),
    );
    if (hidden.length === 0) return [];
    if (members.every((member) => !member.shown)) return [unit.name];
    const parts = hidden.map((part) =>
      part.name !== unit.name
        ? part.name
        : unit.parts?.includes(part)
          ? legend.todosLabel
          : legend.calendarLabel,
    );
    return [`${unit.name} (${parts.join(', ')})`];
  });
}

/**
 * Render what says to a screen reader what a press outside the menu did, such as Only's ×, a chip
 * that leaves Only or the emptied days' Show all: what the filter shows since.
 *
 * @param legend - Legend description from the card
 * @returns The status, drawn for no eye
 */
export function renderLegendStatus(legend: CalendarLegend): TemplateResult {
  return html`<span class="legend-status" role="status">${legend.status}</span>`;
}

/**
 * What the filter does, in words: whom Only shows, which can hide a profile the menu does not list,
 * else who is hidden.
 *
 * @param legend - Legend description from the card
 * @param since - Keys left out, as those the configuration starts hidden
 * @returns The words, or undefined where it hides nobody
 */
export function filterState(
  legend: CalendarLegend,
  since?: ReadonlySet<string>,
): string | undefined {
  const only = onlyChosenName(legend);
  if (legend.only && only !== undefined) return legend.only.onlyName.replace('{name}', () => only);
  const names = hiddenNames(legend, since);
  return names.length > 0
    ? legend.hiddenName.replace('{names}', () => names.join(', '))
    : undefined;
}

/**
 * Whether the filter's button is drawn: while the legend is folded, and beside the chips while they
 * scroll, while a chip with a split is among them, or where Only, whose choices live in the filter's
 * menu rather than on the strip (RD3 §8), saves something beside them (`LegendOnly.besideChips`), so
 * every calendar, a profile's split in the menu and Only are reachable at every width. A profile
 * that is one list alone has no split.
 *
 * @param legend - Legend description from the card
 * @returns True to draw the button
 */
export function drawsFilterButton(legend: CalendarLegend): boolean {
  return (
    legend.folded ||
    legend.scrolls === true ||
    legend.only?.besideChips === true ||
    [...legend.calendars, ...(legend.lists ?? [])].some(
      // A chip that is one list alone has no split to reach.
      (calendar) => grouped(calendar),
    )
  );
}

/**
 * How much of a person is shown: all of them, none, or part.
 *
 * @param members - Their calendar and their lists
 * @returns The value of `aria-checked`
 */
function checkedOf(members: ReadonlyArray<LegendCalendar>): 'true' | 'false' | 'mixed' {
  const shown = members.filter((member) => member.shown).length;
  return shown === members.length ? 'true' : shown === 0 ? 'false' : 'mixed';
}

/**
 * A person's calendars and their lists, which their chip and their menu row show and hide
 * together.
 *
 * @param calendar - A calendar with parts or calendars
 * @returns The calendars, then the lists
 */
function membersOf(calendar: LegendCalendar): LegendCalendar[] {
  const own = calendar.bare ? [] : (calendar.calendars ?? [calendar]);
  return [...own, ...(calendar.parts ?? [])];
}

/**
 * Whether a chip stands for several things the menu splits it into: a profile's calendars and
 * lists, two or more of them. A profile that is one list alone is that list.
 *
 * @param calendar - The chip
 * @returns True for a chip with a split
 */
function grouped(calendar: LegendCalendar): boolean {
  return (calendar.parts !== undefined || calendar.calendars !== undefined) && !sole(calendar);
}

/**
 * Whether a chip or a row is drawn as a list's.
 *
 * @param legend - Legend description from the card
 * @param calendar - The chip or row
 * @returns True for a list's
 */
function listLike(legend: CalendarLegend, calendar: LegendCalendar): boolean {
  return (
    calendar.listish === true ||
    legend.lists?.includes(calendar) === true ||
    soleList(calendar) !== undefined
  );
}

/**
 * The one list a profile holds and nothing else, which its chip and its menu row are, as a list's
 * chip was (backlog item 821); undefined for any other chip.
 *
 * @param calendar - The chip
 * @returns The list, or undefined
 */
function soleList(calendar: LegendCalendar): LegendCalendar | undefined {
  return calendar.bare && calendar.parts?.length === 1 ? calendar.parts[0] : undefined;
}

/**
 * The one thing a profile's chip and menu row stand for where its split would hold a single row:
 * its one list ({@link soleList}), or the one calendar of several its viewer's conditions leave
 * it, with no list beside it. Such a profile draws as one of a single calendar does, with no
 * split to open, while its row hides and shows that calendar's own key, so the calendars the
 * conditions hide keep what they were set to. Undefined for any other chip.
 *
 * @param calendar - The chip
 * @returns The one row, or undefined
 */
function sole(calendar: LegendCalendar): LegendCalendar | undefined {
  return (
    soleList(calendar) ??
    (!calendar.bare && !calendar.parts?.length && calendar.calendars?.length === 1
      ? calendar.calendars[0]
      : undefined)
  );
}

/**
 * A chip's classes: gray while hidden, ringed for a list; a person's is ringed too, the ring gray
 * while none of their lists show.
 *
 * @param legend - Legend description from the card
 * @param calendar - The chip's calendar or list
 * @returns The class attribute
 */
function chipClass(legend: CalendarLegend, calendar: LegendCalendar): string {
  // A chip with members is hidden once all of them are, as its checkbox counts them: its own key
  // can stay shown while every list of a profile of lists is hidden, or hide while its lists show.
  const shown = grouped(calendar)
    ? checkedOf(membersOf(calendar)) !== 'false'
    : (sole(calendar) ?? calendar).shown;
  return (
    (shown ? 'legend-chip' : 'legend-chip hidden-calendar') +
    (listLike(legend, calendar) ? ' todo-list' : '') +
    (calendar.face ? ' faced' : '') +
    (calendar.parts && !soleList(calendar)
      ? calendar.parts.some((part) => part.shown)
        ? ' person'
        : ' person todos-off'
      : '')
  );
}

/**
 * A press on a chip: a calendar's or a list's toggles it; a person's shows all of them unless all
 * of them show, and then hides all of them, as a checkbox for a group does.
 *
 * @param legend - Legend description from the card
 * @param calendar - The chip's calendar or list
 */
function pressChip(legend: CalendarLegend, calendar: LegendCalendar): void {
  if (legend.inert) return;
  if (!calendar.parts && !calendar.calendars) {
    legend.onToggle(calendar.id);
    return;
  }
  const members = membersOf(calendar);
  legend.onSetMany?.(
    members.map((member) => member.id),
    checkedOf(members) !== 'true',
  );
}

/**
 * What a chip says after its name: that it is hidden, since a button that isn't pressed doesn't say
 * what that means, and what it stands for.
 *
 * @param legend - Legend description from the card
 * @param calendar - The chip's calendar, person or list
 * @returns The words, or undefined for none
 */
function chipDescription(legend: CalendarLegend, calendar: LegendCalendar): string | undefined {
  const hidden = grouped(calendar)
    ? checkedOf(membersOf(calendar)) === 'false'
    : !(sole(calendar) ?? calendar).shown;
  const words = [
    hidden ? legend.hiddenName.replace('{names}', () => calendar.name) : undefined,
    listLike(legend, calendar) ? legend.listsName : calendar.sources,
  ].filter(Boolean);
  return words.length > 0 ? words.join('. ') : undefined;
}

/**
 * Render the legend's chips: one per calendar, in the middle of the heading row.
 *
 * Each chip is a native toggle button, pressed while its calendar is shown, so it is a tab
 * stop of its own and Enter and Space work without key handling of ours. A hidden calendar's
 * chip stays in place, gray, so a filtered card always shows that it is filtered. A person's chip,
 * a calendar with the lists that belong to it, is a checkbox instead, mixed while they are partly
 * shown: `aria-pressed="mixed"` is announced by too few screen readers to carry that.
 *
 * @param legend - Legend description from the card
 * @returns The chips
 */
export function renderLegendChips(legend: CalendarLegend): TemplateResult {
  const name = legend.name ?? UNLOCALIZED_LEGEND_NAME;
  // Two templates, so a chip without a face draws exactly as it always did: a binding for an
  // absent face would leave a marker of its own in every chip. Kept at the indentation each had
  // inline, since the whitespace beside their text is drawn.
  // prettier-ignore
  const chip = (calendar: LegendCalendar) =>
    calendar.face
      ? html`<button
            type="button"
            role=${grouped(calendar) ? 'checkbox' : nothing}
            class=${chipClass(legend, calendar)}
            style=${legendColor(calendar)}
            data-calendar=${calendar.id}
            data-sources=${calendar.sources ?? nothing}
            title=${calendar.sources ?? nothing}
            aria-pressed=${grouped(calendar) ? nothing : (sole(calendar) ?? calendar).shown ? 'true' : 'false'}
            aria-checked=${grouped(calendar) ? checkedOf(membersOf(calendar)) : nothing}
            aria-description=${chipDescription(legend, calendar) ?? nothing}
            @click=${() => pressChip(legend, calendar)}
          >
            <span class="legend-chip-face" aria-hidden="true">${calendar.face}</span
            ><span class="legend-chip-label">${calendar.name}</span>
          </button>`
      : html`<button
            type="button"
            role=${grouped(calendar) ? 'checkbox' : nothing}
            class=${chipClass(legend, calendar)}
            style=${legendColor(calendar)}
            data-calendar=${calendar.id}
            data-sources=${calendar.sources ?? nothing}
            title=${calendar.sources ?? nothing}
            aria-pressed=${grouped(calendar) ? nothing : (sole(calendar) ?? calendar).shown ? 'true' : 'false'}
            aria-checked=${grouped(calendar) ? checkedOf(membersOf(calendar)) : nothing}
            aria-description=${chipDescription(legend, calendar) ?? nothing}
            @click=${() => pressChip(legend, calendar)}
          >
            <span class="legend-chip-label">${calendar.name}</span>
          </button>`;

  // A scrolling strip's listeners are bound only while it scrolls (`chip-strip.ts`). Its role is
  // bound as its class is, so chips that fit keep their attributes in the order they always had.
  const strip = legend.scrolls ? legend.strip : undefined;
  // The chips' container keeps its lines, the whitespace either side of the chips included.
  // prettier-ignore
  return html`<div
    class=${strip ? 'toolbar-legend scrolls' : 'toolbar-legend'}
    role=${'group'}
    aria-label=${name}
    @pointerdown=${strip?.pointerdown ?? stopCardGesture}
    @click=${stopCardGesture}
    @pointermove=${strip?.pointermove ?? nothing}
    @pointerup=${strip?.pointerend ?? nothing}
    @pointercancel=${strip?.pointerend ?? nothing}
    @lostpointercapture=${strip?.pointerend ?? nothing}
    @wheel=${strip?.wheel ?? nothing}
    @focusin=${strip?.focusin ?? nothing}
    ${fadeEdges({ axis: 'x', small: true, off: !strip })}
  >
    <div class="legend-chips" @click=${strip?.click ?? nothing}>
      ${[...legend.calendars, ...(legend.lists ?? [])].map(chip)}
    </div>
  </div>`;
}

/**
 * A shared space's label in the menu: its name, and under it what it holds.
 *
 * @param calendar - Its row
 * @returns The label's content
 */
function groupLabel(calendar: LegendCalendar): TemplateResult {
  return html`${calendar.name}<span class="legend-menu-sources">${calendar.sources}</span>`;
}

/**
 * What leads a row of the filter's menu, after its checkbox (A40): a profile's avatar, as its chip
 * draws it, else an icon saying what the row is, a calendar or a list, as the editor's All
 * Calendars & Lists draws them.
 *
 * @param calendar - The row's profile, calendar or list
 * @param list - Whether the row is a list's
 * @returns The mark, decorative
 */
function rowLead(calendar: LegendCalendar, list: boolean): TemplateResult {
  return calendar.face
    ? html`<span class="legend-menu-face legend-chip-face" aria-hidden="true"
        >${calendar.face}</span
      >`
    : html`<span class="legend-menu-kind" aria-hidden="true"
        ><svg viewBox="0 0 24 24" focusable="false">
          <path d=${list ? mdiFormatListChecks : mdiCalendarBlankOutline}></path></svg
      ></span>`;
}

/**
 * Render one of the menu's two buttons, Show all or Hide all.
 *
 * A button that would change nothing, Show all with every calendar shown or Hide all with every
 * one hidden, is unavailable: dimmed as the switcher's views too wide for the card are, and
 * doing nothing. It stays a tab stop rather than being disabled, so a press that makes it
 * unavailable leaves focus where it is.
 *
 * The other one, never unavailable at the same time, is where a key that opens the menu leaves
 * focus: `autofocus` is what the dialog's own focusing reads (`openMenu` in `menu.ts`), so a
 * keyboard lands on a button that does something rather than on a dimmed one. A press that
 * opens the menu focuses the menu itself, as before.
 *
 * @param legend - Legend description from the card
 * @param shown - Whether the button shows every calendar, rather than hides them
 * @param idle - Whether every calendar is already as the button would leave it
 * @param first - Whether a keyboard that opens the menu lands on it
 * @returns The button
 */
function renderSetAllButton(
  legend: CalendarLegend,
  shown: boolean,
  idle: boolean,
  first: boolean,
): TemplateResult {
  return html`<button
    type="button"
    class=${idle ? 'legend-menu-action unavailable' : 'legend-menu-action'}
    data-action=${shown ? 'show-all' : 'hide-all'}
    aria-disabled=${idle ? 'true' : nothing}
    ?autofocus=${first}
    @click=${() => {
      if (!legend.inert && !idle) legend.onSetAll(shown);
    }}
  >
    ${shown ? legend.showAllLabel : legend.hideAllLabel}
  </button>`;
}

/**
 * Render the folded legend: a button leading the action row, and the menu it opens.
 *
 * The menu lists every calendar as a checkbox, tinted as its chip would be, under two buttons
 * that show every calendar it lists or hide every one; a calendar it does not list is not
 * theirs to hide. It stays open for both, as it does for a checkbox, so Hide all and then one
 * calendar shows that calendar alone. It closes on a press outside it, on Escape, on a scroll
 * or a resize, and on a second press on the button.
 * The button carries a dot while this device hides something the configuration does not start
 * hidden, so a folded legend still says the card is filtered; beside chips it carries none, since
 * they show it themselves. Its name and its tooltip say who is hidden, or whom Only shows, either
 * way (backlog item 782). An icon, a calendar with a funnel: Home Assistant's name for it names it
 * and shows as its tooltip, and the English fallback names it and nothing else until it says more.
 *
 * `aria-expanded` is written once by the template and then kept by the menu itself, so a
 * re-render while the menu is open does not reset it.
 *
 * The menu says what a press in it did in a status of its own, since its dialog makes the card's
 * (`renderLegendStatus`) inert while it is open.
 *
 * @param legend - Legend description from the card
 * @param chipsDrawn - Whether the chips are drawn too, which show what is hidden themselves
 * @returns The button and its menu
 */
export function renderLegendButton(legend: CalendarLegend, chipsDrawn = false): TemplateResult {
  const name = legend.name ?? UNLOCALIZED_LEGEND_NAME;
  const every = legendItems(legend);
  // Only can hide a profile the menu does not list, which Show all brings back too.
  const hides = legend.only?.chosen !== undefined || every.some((calendar) => !calendar.shown);
  const emptied = every.every((calendar) => !calendar.shown);
  // Kept at the indentation it had inline, since the whitespace beside its text is drawn. A list's
  // row is marked as its chip is, so what names a list is never its entity's domain: a `todo.*`
  // entity can be a calendar entry too.
  // A row of a person's split carries the person, whose split stays open while it is used.
  // prettier-ignore
  const row = (
    calendar: LegendCalendar,
    split?: { label?: string; person: string; list: boolean },
    list = false,
    lead: TemplateResult | typeof nothing = rowLead(calendar, list || listLike(legend, calendar) || split?.list === true),
    label: string = calendar.name,
    named = false,
  ) =>
    html`<label
              class=${(calendar.shown ? 'legend-menu-row' : 'legend-menu-row hidden-calendar') + (list || listLike(legend, calendar) || split?.list ? ' todo-list' : '')}
              style=${legendColor(calendar)}
              data-calendar=${calendar.id}
            >
              <input
                type="checkbox"
                class="legend-menu-check"
                .checked=${calendar.shown}
                @change=${(ev: Event) => {
                  const input = ev.currentTarget as HTMLInputElement;
                  if (legend.inert) {
                    input.checked = calendar.shown;
                    return;
                  }
                  if (split) legend.onDisclose?.(split.person, true);
                  legend.onToggle(calendar.id);
                }}
              />
              ${lead}<span class=${named ? 'legend-menu-label legend-menu-name' : split ? 'legend-menu-label legend-menu-member' : 'legend-menu-label'}>${calendar.sources ? groupLabel(calendar) : (split?.label ?? label)}</span>
            </label>`;
  // A person: a checkbox for all of them, mixed while partly shown, and a disclosure button that
  // opens their split, each of their calendars and lists by name, each hidden on its own (A23). It
  // opens by itself while they are partly shown, so a device's odd state is never folded away, and
  // stays as the viewer leaves it.
  // Only, beside a chip's row (backlog item 823): outside its checkbox's label, so a press on it
  // never toggles the chip, and named for it, so eight of them never read as eight "Only"s.
  const only = legend.only;
  const onlyButton = (id: string, name: string) =>
    only
      ? html`<button
          type="button"
          class="legend-menu-only"
          aria-label=${only.showOnlyName.replace('{name}', () => name)}
          aria-pressed=${only.chosen === id ? 'true' : 'false'}
          @click=${() => {
            if (!legend.inert) only.onOnly(only.chosen === id ? undefined : id);
          }}
        >
          ${only.label}
        </button>`
      : nothing;
  let index = 0;
  // A profile's own name, `named`, as against a calendar or list in its split or a list no profile
  // holds: bold under the menu's checks (A41), in the text color, as is every row; the profile's
  // color is the ring on its avatar (A42).
  const person = (calendar: LegendCalendar, inProfiles = true) => {
    // A list's chip among the profiles, as one whose profile the filter leaves out, is no profile;
    // a profile of lists alone, drawn as a list's chip too, carries its profile's key.
    const named = inProfiles && (calendar.listish !== true || Profiles.isProfileUnit(calendar.id));
    // A profile holding one list and nothing else is that list, as a list's chip was: its row,
    // and Only beside it for the profile.
    const list = soleList(calendar);
    if (list) {
      // Its row is the list's, its wash the list's color; its name is the profile's.
      const own = row(list, undefined, true, rowLead(calendar, true), calendar.name, named);
      return only
        ? html`<div class="legend-menu-only-row">
            ${own}${onlyButton(calendar.id, calendar.name)}
          </div>`
        : own;
    }
    // A profile its viewer's conditions leave one calendar of several, and no list, is drawn as a
    // profile of one calendar: its name, color and avatar, with no split to open. Its row hides
    // and shows that calendar alone.
    const one = sole(calendar);
    if (one) {
      const own = row(
        {
          ...one,
          name: calendar.name,
          color: calendar.color,
          ...(calendar.sources !== undefined && { sources: calendar.sources }),
        },
        undefined,
        undefined,
        rowLead(calendar, false),
        undefined,
        named,
      );
      return only
        ? html`<div class="legend-menu-only-row">
            ${own}${onlyButton(calendar.id, calendar.name)}
          </div>`
        : own;
    }
    if (!grouped(calendar)) {
      const own = row(calendar, undefined, undefined, undefined, undefined, named);
      return only
        ? html`<div class="legend-menu-only-row">
            ${own}${onlyButton(calendar.id, calendar.name)}
          </div>`
        : own;
    }
    const members = membersOf(calendar);
    const checked = checkedOf(members);
    const open = legend.opened?.get(calendar.id) ?? checked === 'mixed';
    const headLabel = calendar.sources ? groupLabel(calendar) : calendar.name;
    // Named for its split, so it never reads as the checkbox beside it; it controls the split while
    // the split is drawn.
    const splitId = `legend-split-${index++}`;
    return html`<div class="legend-menu-person">
      <div class="legend-menu-person-head">
        <label
          class=${checked === 'false' ? 'legend-menu-row hidden-calendar' : checked === 'mixed' ? 'legend-menu-row partly' : 'legend-menu-row'}
          style=${legendColor(calendar)}
          data-person=${calendar.id}
        >
          <input
            type="checkbox"
            class="legend-menu-check"
            .checked=${checked === 'true'}
            .indeterminate=${checked === 'mixed'}
            @change=${(ev: Event) => {
              const input = ev.currentTarget as HTMLInputElement;
              if (legend.inert) {
                input.checked = checked === 'true';
                input.indeterminate = checked === 'mixed';
                return;
              }
              pressChip(legend, calendar);
            }}
          />
          ${rowLead(calendar, false)}<span
            class=${named ? 'legend-menu-label legend-menu-name' : 'legend-menu-label'}
            >${headLabel}</span
          >
        </label>
        <button
          type="button"
          class="legend-menu-disclose"
          aria-label=${legend.sourcesName?.replace('{name}', calendar.name) ?? calendar.name}
          aria-expanded=${open ? 'true' : 'false'}
          aria-controls=${open ? splitId : nothing}
          @click=${() => {
            if (!legend.inert) legend.onDisclose?.(calendar.id, !open);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d=${mdiChevronDown}></path>
          </svg>
        </button>
        ${onlyButton(calendar.id, calendar.name)}
      </div>
      ${
        open
          ? html`<div
              class="legend-menu-split"
              id=${splitId}
              role="group"
              aria-label=${calendar.name}
            >
              ${
                calendar.bare
                  ? nothing
                  : (calendar.calendars ?? [calendar]).map((own) =>
                      row(own, {
                        label:
                          own === calendar || own.name === calendar.name
                            ? legend.calendarLabel
                            : own.name,
                        person: calendar.id,
                        list: false,
                      }),
                    )
              }
              ${(calendar.parts ?? []).map((part) =>
                row(part, {
                  label: part.name === calendar.name ? legend.todosLabel : part.name,
                  person: calendar.id,
                  list: true,
                }),
              )}
            </div>`
          : nothing
      }
    </div>`;
  };
  // With lists, one section, "Profiles", every profile in the order written, each a group named by
  // the heading it shows (A23); a list no profile holds, if any, in a section of its own after it.
  const section = (heading: string, items: ReadonlyArray<LegendCalendar>, named: boolean) =>
    html`<div class="legend-menu-section" role="group" aria-label=${heading}>
      <div class="legend-menu-heading" aria-hidden="true">${heading}</div>
      ${items.map((item) => person(item, named))}
    </div>`;
  // Not assigned's row, standing on its own after the profiles, on a card that offers it.
  const unassigned = only?.unassigned
    ? html`<div class="legend-menu-only-row legend-menu-unassigned">
        <span class="legend-menu-row legend-menu-plain"
          >${unassignedMark()}<span class="legend-menu-label">${only.notAssigned}</span></span
        >${onlyButton(only.unassignedKey, only.notAssigned)}
      </div>`
    : nothing;
  const onlyTail =
    legend.lists && only?.unassigned
      ? html`<div class="legend-menu-section legend-menu-own">${unassigned}</div>`
      : unassigned;
  const direct = directRows(legend);
  const sections = legend.lists !== undefined && direct === undefined;
  const showAll = renderSetAllButton(legend, true, !hides, hides);
  const hideAll = renderSetAllButton(legend, false, emptied, !hides);
  const state = filterState(legend, legend.startsHidden);
  const className =
    state === undefined || chipsDrawn
      ? 'toolbar-button legend-button'
      : 'toolbar-button legend-button filtered';
  const label = legend.totalName ?? name;

  const dialogOf = (button: HTMLElement): HTMLDialogElement | null =>
    button.parentElement?.querySelector<HTMLDialogElement>('dialog.legend-menu') ?? null;
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = dialogOf(ev.currentTarget as HTMLElement);
    if (dialog) Menu.pressMenuButton(ev, dialog, legend.inert, LEGEND_MENU);
  };

  return html`<button
      type="button"
      class=${className}
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-label=${state === undefined ? label : `${label}. ${state}`}
      title=${state === undefined ? (legend.name ?? nothing) : `${name}. ${state}`}
      @pointerdown=${stopCardGesture}
      @click=${onClick}
    >
      <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${mdiCalendarFilter}></path>
      </svg>
    </button>
    <dialog
      class=${legendMenuClass(FILTER_MENU_CHECK)}
      tabindex="-1"
      aria-label=${name}
      aria-describedby="legend-scope"
      @close=${legend.onClosed}
      @pointerdown=${stopCardGesture}
      @click=${Menu.closeOnPressOutside}
    >
      <div class="legend-menu-actions">${showAll}${hideAll}</div>
      <div
        class="legend-menu-list"
        role=${sections ? nothing : 'group'}
        aria-label=${sections ? nothing : name}
        ${fadeEdges({ axis: 'y', ...(sections && { name }) })}
      >
        ${
          sections
            ? [
                section(legend.profilesName ?? name, legend.calendars, true),
                legend.lists!.length > 0
                  ? section(legend.listsName ?? '', legend.lists!, false)
                  : nothing,
                onlyTail,
              ]
            : direct
              ? direct.map(({ item, list, label }) =>
                  row(item, undefined, list, rowLead(item, list), label),
                )
              : [...legend.calendars.map((calendar) => person(calendar)), onlyTail]
        }
      </div>
      <p class="legend-menu-scope" id="legend-scope">${legend.scopeText}</p>
      <span class="legend-menu-status" role="status">${legend.status}</span>
      <span class="legend-menu-surface" aria-hidden="true"></span>
      <span class="legend-menu-page" aria-hidden="true"></span>
    </dialog>`;
}

/**
 * The calendars a legend lists: every entity on the card, once, in the order the
 * configuration first names it, except one it leaves out with `show_in_legend: false`. A
 * calendar listed twice, split by `event_type`, is one chip.
 *
 * Every reader of the hidden calendars filters them through this, so a calendar left out can
 * never be hidden, even where a device remembers it as hidden from before.
 *
 * @param entities - The card's normalized entities
 * @returns Entity ids
 */
export function legendCalendarIds(
  entities: ReadonlyArray<string | { entity: string; show_in_legend?: boolean }>,
): string[] {
  return Profiles.listedUnits(entities);
}

/**
 * The calendars a legend starts with hidden, on a device that has chosen nothing for the card:
 * those it lists that set `hidden_by_default`. Never one it leaves out, which nothing could show
 * again.
 *
 * @param entities - The card's normalized entities
 * @returns Entity ids and group keys, in the legend's order
 */
export function startHiddenCalendarIds(
  entities: ReadonlyArray<string | { entity: string; show_in_legend?: boolean }>,
): string[] {
  return Profiles.startHiddenUnits(entities);
}

/**
 * Names, in a tooltip, each chip whose name was cut short.
 *
 * A chip is only as wide as a long name allows (`.legend-chip-label`), so a long name ends in
 * an ellipsis. Its full name then shows on hover. Read after a render, from layout: a name
 * that fits needs no tooltip repeating it, and only layout can say which those are. Without
 * layout every box is empty and nothing changes.
 *
 * @param root - The card's shadow root
 */
export function markShortenedChips(root: ParentNode): void {
  for (const label of root.querySelectorAll<HTMLElement>('.legend-chip-label')) {
    const chip = label.closest('.legend-chip');
    if (!chip || chip.hasAttribute('data-sources')) continue;
    if (label.scrollWidth > label.clientWidth + 0.5) {
      chip.setAttribute('title', label.textContent ?? '');
    } else {
      chip.removeAttribute('title');
    }
  }
}

//-----------------------------------------------------------------------------
// ONLY (backlog item 823)
//-----------------------------------------------------------------------------

/**
 * What Only shows now, by name: a chip's, or Not assigned; undefined while it shows everyone.
 *
 * @param legend - Legend description from the card
 * @returns The name, or undefined
 */
export function onlyChosenName(legend: CalendarLegend): string | undefined {
  const only = legend.only;
  if (only?.chosen === undefined) return undefined;
  if (only.chosen === only.unassignedKey) return only.notAssigned;
  // A profile's chip first, whose key Only holds, then the calendars and lists split under one.
  return [...legend.calendars, ...(legend.lists ?? []), ...legendItems(legend)].find(
    (calendar) => calendar.id === only.chosen,
  )?.name;
}

/**
 * Not assigned's mark: a person with a minus, in the secondary text color.
 *
 * @returns The mark
 */
function unassignedMark(): TemplateResult {
  return html`<span class="legend-only-mark legend-only-unassigned" aria-hidden="true"
    ><svg viewBox="0 0 24 24" focusable="false">
      <path d=${mdiAccountMinusOutline}></path></svg
  ></span>`;
}

/**
 * A choice's mark: its face, as its chip draws it, else a dot in its color.
 *
 * @param calendar - The chip
 * @returns The mark
 */
function onlyMark(calendar: LegendCalendar): TemplateResult {
  return calendar.face
    ? html`<span class="legend-only-mark legend-chip-face" aria-hidden="true"
        >${calendar.face}</span
      >`
    : html`<span class="legend-only-mark legend-only-dot" aria-hidden="true"></span>`;
}

/**
 * Render the line that says what Only shows where the chips do not: under the heading while the
 * chips fold into the filter's button, as on a phone, and in the To-dos view, which draws none
 * (W2 § filtering). One pill, "Only Maya ×", whose × shows everyone again; nothing while Only
 * shows everyone, so the line costs room only while it says something.
 *
 * @param legend - Legend description from the card
 * @returns The line, or nothing
 */
export function renderOnlyLine(legend: CalendarLegend): TemplateResult | typeof nothing {
  const only = legend.only;
  const name = onlyChosenName(legend);
  if (!only || name === undefined) return nothing;
  const chip = [...legend.calendars, ...(legend.lists ?? []), ...legendItems(legend)].find(
    (calendar) => calendar.id === only.chosen,
  );
  const mark = chip ? onlyMark(chip) : unassignedMark();
  return html`<div class="card-toolbar legend-only-line">
    <span
      class="legend-only-pill"
      style=${styleMap({
        '--calendar-card-legend-color': chip?.color ?? 'var(--secondary-text-color)',
      })}
      >${mark}<span class="legend-only-pill-name"
        >${only.onlyName.replace('{name}', () => name)}</span
      ><button
        type="button"
        class="legend-only-clear"
        aria-label=${legend.showAllLabel}
        @pointerdown=${stopCardGesture}
        @click=${(ev: Event) => {
          ev.stopPropagation();
          if (!legend.inert) only.onOnly(undefined);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d=${mdiClose}></path>
        </svg></button
    ></span>
  </div>`;
}
