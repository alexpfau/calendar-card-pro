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
 * A to-do list that belongs to a calendar (`link_calendar`) shares that calendar's chip, a
 * person's: one press shows or hides the person, and the menu splits them into their calendar and
 * each of their lists (backlog item 563).
 */

import {
  mdiAccountMinusOutline,
  mdiCalendarFilter,
  mdiCheck,
  mdiChevronDown,
  mdiClose,
} from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { ChipStrip } from './chip-strip';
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
   * The lists that belong to this calendar (`link_calendar`), which share its chip: the chip is
   * then a person's, and the menu splits it into this calendar and each of them.
   */
  parts?: ReadonlyArray<LegendCalendar>;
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
 * chip's calendars and lists, and a person's to-dos on every list, or the to-dos nobody took. Only
 * a card with a person or shared space written offers it.
 */
export interface LegendOnly {
  /** What it shows: a chip's id, or {@link LegendOnly.unassignedKey}; undefined for everyone. */
  chosen?: string;
  /** The key of Not assigned, the to-dos nobody took. */
  unassignedKey: string;
  /** Whether the picker offers Not assigned: on a card that assigns to-dos to its people. */
  unassigned: boolean;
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
  /** What its status region says after the last change it made; empty before. */
  status: string;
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
   * The card's to-do lists, after its calendars, on a card whose filter offers them: rows and
   * chips like a calendar's, the list's ring color for its tint (spec §9.4, §9.5).
   */
  lists?: ReadonlyArray<LegendCalendar>;
  /** "To-do lists": the menu's second heading, and what each list chip is described by. */
  listsName?: string;
  /** "Calendar": a person's calendar, in the menu's split. */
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
  /** True while the card is being edited: everything is drawn, and nothing toggles or opens. */
  inert: boolean;
  /** The words on the menu's two buttons, in the card's language. */
  showAllLabel: string;
  hideAllLabel: string;
  onToggle: (id: string) => void;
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
  /** Whether the to-do choice took the hidden lists, on a card with lists alone. */
  listsStored?: boolean;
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

/** The legend's menu, to the controller: its kind, and the stand-ins its surface is read off. */
const LEGEND_MENU: Menu.MenuParts = {
  kind: 'legend',
  surface: 'legend-menu-surface',
  page: 'legend-menu-page',
};

/** Only's picker, to the controller, its surface read off the same stand-ins as the menu's. */
const ONLY_MENU: Menu.MenuParts = {
  kind: 'only',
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
 * the lists with chips of their own. The card judges a fold by these (`_legendSignature`), in the
 * render that draws the legend and in the measurement that folds it alike: the two once judged
 * different chips, and folded and unfolded the chips on every render.
 *
 * @param legend - The legend's calendars and lists
 * @returns Every item, each once
 */
export function legendItems(legend: Pick<CalendarLegend, 'calendars' | 'lists'>): LegendCalendar[] {
  return [...legend.calendars, ...(legend.lists ?? [])].flatMap((calendar) =>
    calendar.parts ? membersOf(calendar) : [calendar],
  );
}

/**
 * Whether the filter's button is drawn: while the legend is folded, and beside the chips while they
 * scroll or while a chip with a split is among them, so every calendar, and a profile's split in the
 * menu, is reachable at every width. A profile that is one list alone has none.
 *
 * @param legend - Legend description from the card
 * @returns True to draw the button
 */
export function drawsFilterButton(legend: CalendarLegend): boolean {
  return (
    legend.folded ||
    legend.scrolls === true ||
    [...legend.calendars, ...(legend.lists ?? [])].some(
      // A chip that is one list alone has no split to reach.
      (calendar) =>
        calendar.parts !== undefined && !(calendar.bare === true && calendar.parts.length === 1),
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
 * A person's calendar and their lists, which their chip and their menu row show and hide together.
 *
 * @param calendar - A calendar with parts
 * @returns The calendar, then its lists
 */
function membersOf(calendar: LegendCalendar): LegendCalendar[] {
  return calendar.bare ? [...(calendar.parts ?? [])] : [calendar, ...(calendar.parts ?? [])];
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
  return (
    (calendar.shown ? 'legend-chip' : 'legend-chip hidden-calendar') +
    (legend.lists?.includes(calendar) ? ' todo-list' : '') +
    (calendar.face ? ' faced' : '') +
    (calendar.parts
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
  if (!calendar.parts) {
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
            role=${calendar.parts ? 'checkbox' : nothing}
            class=${chipClass(legend, calendar)}
            style=${legendColor(calendar)}
            data-calendar=${calendar.id}
            data-sources=${calendar.sources ?? nothing}
            title=${calendar.sources ?? nothing}
            aria-pressed=${calendar.parts ? nothing : calendar.shown ? 'true' : 'false'}
            aria-checked=${calendar.parts ? checkedOf(membersOf(calendar)) : nothing}
            aria-description=${legend.lists?.includes(calendar) ? legend.listsName : (calendar.sources ?? nothing)}
            @click=${() => pressChip(legend, calendar)}
          >
            <span class="legend-chip-face" aria-hidden="true">${calendar.face}</span
            ><span class="legend-chip-label">${calendar.name}</span>
          </button>`
      : html`<button
            type="button"
            role=${calendar.parts ? 'checkbox' : nothing}
            class=${chipClass(legend, calendar)}
            style=${legendColor(calendar)}
            data-calendar=${calendar.id}
            data-sources=${calendar.sources ?? nothing}
            title=${calendar.sources ?? nothing}
            aria-pressed=${calendar.parts ? nothing : calendar.shown ? 'true' : 'false'}
            aria-checked=${calendar.parts ? checkedOf(membersOf(calendar)) : nothing}
            aria-description=${legend.lists?.includes(calendar) ? legend.listsName : (calendar.sources ?? nothing)}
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
    @scroll=${strip?.scroll ?? nothing}
    @focusin=${strip?.focusin ?? nothing}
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
 * The button carries a dot while any calendar is hidden, so a folded legend still says the
 * card is filtered. An icon, a calendar with a funnel: Home Assistant's name for it names it and
 * shows as its tooltip, and the English fallback names it and nothing else.
 *
 * `aria-expanded` is written once by the template and then kept by the menu itself, so a
 * re-render while the menu is open does not reset it.
 *
 * @param legend - Legend description from the card
 * @returns The button and its menu
 */
export function renderLegendButton(legend: CalendarLegend): TemplateResult {
  const name = legend.name ?? UNLOCALIZED_LEGEND_NAME;
  const every = legendItems(legend);
  const filtered = every.some((calendar) => !calendar.shown);
  const emptied = every.every((calendar) => !calendar.shown);
  // Kept at the indentation it had inline, since the whitespace beside its text is drawn. A list's
  // row is marked as its chip is, so what names a list is never its entity's domain: a `todo.*`
  // entity can be a calendar entry too.
  // A row of a person's split carries the person, whose split stays open while it is used.
  // prettier-ignore
  const row = (calendar: LegendCalendar, split?: { label?: string; person: string; list: boolean }) =>
    html`<label
              class=${(calendar.shown ? 'legend-menu-row' : 'legend-menu-row hidden-calendar') + (legend.lists?.includes(calendar) || split?.list ? ' todo-list' : '')}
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
              <span class="legend-menu-label">${calendar.sources ? groupLabel(calendar) : (split?.label ?? calendar.name)}</span>
            </label>`;
  // A person: a checkbox for all of them, mixed while partly shown, and a button that opens their
  // split, their calendar and each of their lists by name. It opens by itself while they are
  // partly shown, so a device's odd state is never folded away, and stays as the viewer leaves it.
  // Only, beside a chip's row (backlog item 823): outside its checkbox's label, so a press on it
  // never toggles the chip, and named for it, so eight of them never read as eight "Only"s.
  const only = legend.only;
  const onlyButton = (id: string, name: string) =>
    only
      ? html`<button
          type="button"
          class="legend-menu-only"
          aria-label=${only.showOnlyName.replace('{name}', name)}
          aria-pressed=${only.chosen === id ? 'true' : 'false'}
          @click=${() => {
            if (!legend.inert) only.onOnly(only.chosen === id ? undefined : id);
          }}
        >
          ${only.label}
        </button>`
      : nothing;
  const person = (calendar: LegendCalendar) => {
    if (!calendar.parts) {
      return only
        ? html`<div class="legend-menu-only-row">
            ${row(calendar)}${onlyButton(calendar.id, calendar.name)}
          </div>`
        : row(calendar);
    }
    const members = membersOf(calendar);
    const checked = checkedOf(members);
    const open = legend.opened?.get(calendar.id) ?? checked === 'mixed';
    const headLabel = calendar.sources ? groupLabel(calendar) : calendar.name;
    return html`<div class="legend-menu-person">
      <div class="legend-menu-person-head">
        <label
          class=${checked === 'false' ? 'legend-menu-row hidden-calendar' : 'legend-menu-row'}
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
          <span class="legend-menu-label">${headLabel}</span>
        </label>
        <button
          type="button"
          class="legend-menu-disclose"
          aria-label=${calendar.name}
          aria-expanded=${open ? 'true' : 'false'}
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
          ? html`<div class="legend-menu-split" role="group" aria-label=${calendar.name}>
              ${calendar.bare ? nothing : row(calendar, { label: legend.calendarLabel, person: calendar.id, list: false })}
              ${calendar.parts.map((part) =>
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
  // With lists, two sections, each a group named by the heading it shows (spec §9.4). The second
  // is left out while every list shares a person's chip.
  const section = (heading: string, items: ReadonlyArray<LegendCalendar>) =>
    html`<div class="legend-menu-section" role="group" aria-label=${heading}>
      <div class="legend-menu-heading" aria-hidden="true">${heading}</div>
      ${items.map((item) => person(item))}
    </div>`;
  // Not assigned's row and Only's status, at the menu's end, on a card that offers Only.
  const onlyTail = only
    ? [
        only.unassigned
          ? html`<div class="legend-menu-only-row legend-menu-unassigned">
              <span class="legend-menu-row legend-menu-plain"
                >${unassignedMark()}<span class="legend-menu-label">${only.notAssigned}</span></span
              >${onlyButton(only.unassignedKey, only.notAssigned)}
            </div>`
          : nothing,
        html`<span class="legend-only-status" role="status">${only.status}</span>`,
      ]
    : [];
  const showAll = renderSetAllButton(legend, true, !filtered, filtered);
  const hideAll = renderSetAllButton(legend, false, emptied, !filtered);
  const className = filtered
    ? 'toolbar-button legend-button filtered'
    : 'toolbar-button legend-button';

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
      aria-label=${legend.totalName ?? name}
      title=${legend.name ?? nothing}
      @pointerdown=${stopCardGesture}
      @click=${onClick}
    >
      <svg class="toolbar-button-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d=${mdiCalendarFilter}></path>
      </svg>
    </button>
    <dialog
      class="legend-menu"
      tabindex="-1"
      aria-label=${name}
      @pointerdown=${stopCardGesture}
      @click=${Menu.closeOnPressOutside}
    >
      <div class="legend-menu-actions">${showAll}${hideAll}</div>
      <div
        class="legend-menu-list"
        role=${legend.lists ? nothing : 'group'}
        aria-label=${legend.lists ? nothing : name}
      >
        ${
          legend.lists
            ? [
                section(name, legend.calendars),
                legend.lists.length > 0 ? section(legend.listsName ?? '', legend.lists) : nothing,
                ...onlyTail,
              ]
            : [
                ...legend.calendars.map((calendar) => (only ? person(calendar) : row(calendar))),
                ...onlyTail,
              ]
        }
      </div>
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
 * The chips Only can show: each chip of the strip, in its order, a person's and a shared space's
 * own with their lists.
 *
 * @param legend - Legend description from the card
 * @returns The chips
 */
function onlyChoices(legend: CalendarLegend): LegendCalendar[] {
  return [...legend.calendars, ...(legend.lists ?? [])];
}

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
  return legendItems(legend).find((calendar) => calendar.id === only.chosen)?.name;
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
 * Render Only's control at the strip's start, and the picker it opens (concept §8, D10).
 *
 * The control is compact and reads **Only** while everyone shows and **Show all** while Only
 * shows one, never a name: which one reads on the chips. It keeps the room of the wider of its
 * two words, so the strip beside it never moves as they change, and its name says its state
 * ("Show all or change selection, only Anna shown").
 *
 * The picker, "Show only", lists every chip with its face, and Not assigned on a card that assigns
 * to-dos. A press shows that one, and a press on the one shown, or on Show all, everyone again. It
 * stays open, so the next person is one press away, and closes as every toolbar menu does
 * (`menu.ts`). A polite status says what it shows after each press.
 *
 * @param legend - Legend description from the card
 * @returns The control and its picker, or nothing where the card offers no Only
 */
export function renderOnlyControl(legend: CalendarLegend): TemplateResult | typeof nothing {
  const only = legend.only;
  if (!only) return nothing;
  const chosen = onlyChosenName(legend);
  const name = chosen === undefined ? only.everyoneName : only.chosenName.replace('{name}', chosen);
  const onClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = (
      ev.currentTarget as HTMLElement
    ).parentElement?.querySelector<HTMLDialogElement>('dialog.legend-only-menu');
    if (dialog) Menu.pressMenuButton(ev, dialog, legend.inert, ONLY_MENU);
  };
  const choose = (key: string | undefined) => {
    if (!legend.inert) only.onOnly(key);
  };
  // Read from the name, so the words and the name never disagree.
  const shown = chosen !== undefined;
  // The chosen one's choice, else the first, is where a key that opens the picker lands.
  const first = only.chosen ?? onlyChoices(legend)[0]?.id;
  const choice = (id: string, label: string, mark: TemplateResult, color: string) =>
    html`<button
      type="button"
      class=${only.chosen === id ? 'legend-only-choice chosen' : 'legend-only-choice'}
      style=${styleMap({ '--calendar-card-legend-color': color })}
      data-only=${id}
      aria-pressed=${only.chosen === id ? 'true' : 'false'}
      ?autofocus=${id === first}
      @click=${() => choose(only.chosen === id ? undefined : id)}
    >
      ${mark}<span class="legend-only-name">${label}</span>${
        only.chosen === id
          ? html`<svg class="legend-only-check" viewBox="0 0 24 24" aria-hidden="true">
              <path d=${mdiCheck}></path>
            </svg>`
          : nothing
      }
    </button>`;
  return html`<div class="legend-only-control" @click=${stopCardGesture}>
    <button
      type="button"
      class=${shown ? 'legend-only shown' : 'legend-only'}
      aria-haspopup="dialog"
      aria-expanded="false"
      aria-label=${name}
      @pointerdown=${stopCardGesture}
      @click=${onClick}
    >
      <span class=${shown ? 'legend-only-word unseen' : 'legend-only-word'} aria-hidden="true"
        >${only.label}<svg class="legend-only-chevron" viewBox="0 0 24 24" focusable="false">
          <path d=${mdiChevronDown}></path></svg
      ></span>
      <span class=${shown ? 'legend-only-word' : 'legend-only-word unseen'} aria-hidden="true"
        >${legend.showAllLabel}</span
      >
    </button>
    <dialog
      class="legend-menu legend-only-menu"
      tabindex="-1"
      aria-label=${only.heading}
      @pointerdown=${stopCardGesture}
      @click=${Menu.closeOnPressOutside}
    >
      <div class="legend-only-head">
        <span class="legend-only-heading" aria-hidden="true">${only.heading}</span>
        <button
          type="button"
          class=${shown ? 'legend-menu-action' : 'legend-menu-action unavailable'}
          data-action="show-all"
          aria-disabled=${shown ? nothing : 'true'}
          @click=${() => {
            if (shown) choose(undefined);
          }}
        >
          ${legend.showAllLabel}
        </button>
      </div>
      <div class="legend-only-choices" role="group" aria-label=${only.heading}>
        ${onlyChoices(legend).map((calendar) =>
          choice(calendar.id, calendar.name, onlyMark(calendar), calendar.color),
        )}
      </div>
      ${
        only.unassigned
          ? html`<div class="legend-only-unassigned-choice">
              ${choice(
                only.unassignedKey,
                only.notAssigned,
                unassignedMark(),
                'var(--secondary-text-color)',
              )}
            </div>`
          : nothing
      }
      <span class="legend-only-status" role="status">${only.status}</span>
      <span class="legend-menu-surface" aria-hidden="true"></span>
      <span class="legend-menu-page" aria-hidden="true"></span>
    </dialog>
  </div>`;
}

/**
 * Render the line that says what Only shows where its control is not drawn: under the heading
 * while the chips fold into the filter's button, as on a phone, and in the To-dos view, which draws
 * none (W2 § filtering). One pill, "Only Maya ×", whose × shows everyone again; nothing while Only
 * shows everyone, so the line costs room only while it says something.
 *
 * @param legend - Legend description from the card
 * @returns The line, or nothing
 */
export function renderOnlyLine(legend: CalendarLegend): TemplateResult | typeof nothing {
  const only = legend.only;
  const name = onlyChosenName(legend);
  if (!only || name === undefined) return nothing;
  const chip = legendItems(legend).find((calendar) => calendar.id === only.chosen);
  const mark = chip ? onlyMark(chip) : unassignedMark();
  return html`<div class="card-toolbar legend-only-line">
    <span
      class="legend-only-pill"
      style=${styleMap({
        '--calendar-card-legend-color': chip?.color ?? 'var(--secondary-text-color)',
      })}
      >${mark}<span class="legend-only-pill-name">${only.onlyName.replace('{name}', name)}</span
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
