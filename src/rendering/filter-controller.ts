/**
 * The calendar filter's part of the card element: what this device hides, and what Only shows; its
 * memory, across the cards and tabs that share a configuration; the legend it hands the toolbar to
 * draw; and whether the chips fit, scroll or fold. What a legend draws is `legend.ts`'s.
 */

import type { TemplateResult } from 'lit';

import { drawAvatar, profileAvatar } from './avatar';
import * as ChipStrip from './chip-strip';
import * as Legend from './legend';
import type * as Overlay from './overlay';
import { focusCard } from './render';
import * as Config from '../config/config';
import * as Constants from '../config/constants';
import * as Profiles from '../config/profiles';
import * as TodoConfig from '../config/todo-config';
import type * as Types from '../config/types';
import type { SearchSession } from '../interaction/search-session';
import type { TodoHost, TodoPeopleFilter, TodoRoster, TodoRuntime } from '../todos/kit';
import * as Localize from '../translations/localize';
import * as CalendarNames from '../utils/calendar-names';
import {
  CARD_MEMORY_STORAGE_KEY,
  type Choices,
  choicesInText,
  wasEdited,
} from '../utils/card-memory';
import { computedPx } from '../utils/content-box';
import * as DeviceChoices from '../utils/device-choices';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as Helpers from '../utils/helpers';
import * as Logger from '../utils/logger';
import * as RowFit from '../utils/row-fit';
import * as ToolbarFold from '../utils/toolbar-fold';
import * as ViewChoice from '../utils/view-choice';
import * as Visibility from '../utils/visibility';

/** No calendar hidden: the one empty set, so an unchanged answer keeps its identity. */
const NO_HIDDEN_CALENDARS: ReadonlySet<string> = new Set();

/**
 * Whether a set of hidden calendars holds exactly these, in any order.
 *
 * @param hidden - The calendars hidden
 * @param ids - Entity ids, without repeats
 * @returns True when they are the same calendars
 */
function sameCalendars(hidden: ReadonlySet<string>, ids: ReadonlyArray<string>): boolean {
  return hidden.size === ids.length && ids.every((id) => hidden.has(id));
}

/** What the filter asks of the card. */
export interface FilterHost {
  calendarBodyWidth(cardPx: number): number;
  calendarName(entityId: string): string;
  config(): Types.Config;
  /** The card as its device's choices see it, or null where it remembers nothing. */
  choosing(): DeviceChoices.ChoosingCard | null;
  effectiveConfig(): Types.Config;
  effectiveLanguage(): string;
  dayIsOpen(): boolean;
  layoutView(): Types.EffectiveView;
  element(): HTMLElement;

  focusedInCard(): Element | null;
  goneIds(): ReadonlySet<string>;
  haString(key: string): string | undefined;
  hass(): Types.Hass | undefined;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  /** What the mode button beside the chips says, or '' where there is none. */
  modeWord(): string;
  /** Whether it says it only where the chips keep their room beside it. */
  modeYields(): boolean;
  overlayFrame(): Overlay.OverlayFrame | undefined;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  safeHass(): Types.Hass | null;
  searchSession(): SearchSession | null;
  showsTodos(): boolean;
  /** Notes whether the storage took a choice, and says it back. */
  kept(stored: boolean): boolean;
  todoHost(): TodoHost;
  todoRoster(): TodoRoster;
  todos(): TodoRuntime | null | undefined;
  todoSetup(): TodoConfig.TodoSetup;
  toolbarFontGeneration(): number;
  visibility(): Visibility.EntryVerdicts;
  wantsNavigation(): boolean;
  watchToolbarFonts(): void;
}

/** How wide the mode button in the chips' row is in one of its forms, drawn so or not. */
function modeButtonPx(lane: HTMLElement, form: string, widthOf: (part: Element) => number): number {
  const button = lane.parentElement?.querySelector(`.mode-measure > [data-form="${form}"]`);
  return button ? widthOf(button) : 0;
}

/**
 * One card's calendar filter. The card makes it once, tells it when its configuration, its width or
 * its focus moved, and reads from it what to leave out of the days, the lanes and the to-dos.
 */
export class FilterController {
  constructor(private readonly _host: FilterHost) {}

  /**
   * The calendars this device hid with the legend, by entity id; only ever calendars the legend
   * lists (`legendCalendarIds`). Replaced rather than changed in place, so the memo keyed on it
   * (`_shownEvents`) notices every change.
   */
  hiddenCalendars: ReadonlySet<string> = NO_HIDDEN_CALENDARS;

  /**
   * Whether `localStorage` holds `hiddenCalendars` as this card last read or wrote it. False
   * once a write was refused, when the set lives in this page only: catching up with the
   * storage then would show calendars someone hid here (`resyncHiddenCalendars`).
   */
  private _hiddenMatchesStorage = false;

  /**
   * Set once the legend's chips did not all fit in the heading row: what they were drawn with,
   * and the card width from which they fit again. See `syncLegendFit`.
   */
  legendFold: { signature: string; unfoldAtPx: number } | null = null;

  /**
   * Set while the legend's chips scroll in a strip rather than fit or fold: what they were drawn
   * with, as `legendFold` keeps it. See `syncLegendFit`.
   */
  private _legendStrip: string | null = null;

  /** What the chips were drawn with that leave the mode button its pictogram, or null. */
  private _pictogramFor: string | null = null;

  /** The strip's listeners, handed to the legend while its chips scroll (`chip-strip.ts`). */
  private readonly _chipStrip = new ChipStrip.ChipStrip();

  /**
   * What the filter's Only shows on this device (backlog item 823): a chip's key, the key of Not
   * assigned (`ViewChoice.ONLY_UNASSIGNED`), or null for everyone the chips show. A selection of its
   * own beside `hiddenCalendars`, which it never changes, so leaving it brings the chips back as
   * they were. Read and written beside them (`startFromDevice`), reset with them, and
   * taken up from another card or tab as they are. Read through `onlyActive`, which drops one the
   * card no longer offers.
   */
  private _only: string | null = null;

  /**
   * What the menu's status region last said, after Show all, Hide all or Only there: nothing once
   * the visibility conditions hide or show anything else, since it may name whom they hide now.
   */
  private get _status(): string {
    return this._said && this._said.gone === this._host.goneIds() ? this._said.words : '';
  }
  private set _status(words: string) {
    this._said = words === '' ? undefined : { words, gone: this._host.goneIds() };
  }
  private _said?: { readonly words: string; readonly gone: ReadonlySet<string> };

  /** The hidden set Only makes for a key (`_onlyHidden`), and what it was made from. */
  private _onlyHiddenMemo?: {
    readonly key: string;
    readonly from: unknown;
    readonly setup: unknown;
    readonly frame: unknown;
    readonly hidden: ReadonlySet<string>;
  };

  /** The hidden set the card draws from (`drawnHidden`), and the set it was made from. */
  private _drawnHiddenMemo?: {
    readonly hidden: ReadonlySet<string>;
    readonly only: string | null;
    readonly drawn: ReadonlySet<string>;
  };

  /** The people filter `filterPeople` last handed over, and its key. */
  private _peopleFilterMemo?: { readonly key: string; readonly filter: TodoPeopleFilter };

  /**
   * The people whose split the viewer opened or closed in the filter's menu, by calendar id; one
   * not here is open while partly shown (`renderLegendButton`). Kept while the card lives.
   */
  private _legendOpened: ReadonlyMap<string, boolean> = new Map();

  /**
   * The card width the legend's fold is judged at. Kept apart from `_toolbarWidthPx` and
   * moved only by the legend's own pass, a frame after a resize, so a render the resize
   * observer causes never folds or unfolds the legend: that changes the card's height, and a
   * height changed while the browser delivers resize observations is reported as an error.
   */
  private _legendWidthPx: number | null = null;

  /**
   * The card width at which the legend last unfolded, until a measurement at that width
   * confirms the chips fit. A fold that follows before then folds from wider than this, so a
   * lane that itself narrows the card cannot fold and unfold for good: drawing it can make the
   * page tall enough for a scrollbar, which narrows the card under the chips it just drew.
   */
  private _legendUnfoldedAtPx: number | null = null;

  private _legendFitRaf: number | null = null;

  /**
   * What of the legend held focus as the coming render began (`handFocusFromChips`).
   */
  private _chipFocusBefore: LegendPart | null = null;

  /**
   * The chip whose focus the filter's button took when the chips folded, kept while the button
   * holds focus, so unfolding hands focus back to that chip.
   */
  private _chipFoldedFrom: string | null = null;

  /**
   * Starts from what this device remembers for a newly set configuration, or from the calendars and
   * lists the configuration starts hidden where it chose nothing, or its storage cannot be read.
   *
   * @param choices - The device's choices for the card, or undefined where they cannot be read
   */
  startFromDevice(choices: Choices | undefined): void {
    const start = this._startHidden();
    const card = this._host.choosing();
    const chosen = card && choices && this.wantsLegend;
    this._startHiding(chosen ? DeviceChoices.chosenHidden(card, choices, start) : start);
    this._hiddenMatchesStorage = this.wantsLegend && choices !== undefined;
    // What Only shows on this device, read with the chips' choices (backlog item 823).
    this._only = this.wantsOnly ? (DeviceChoices.chosenOnly(choices ?? {}) ?? null) : null;
  }

  /**
   * Starts from what the card that opened the overlay hides and what its Only shows, for the
   * overlay's own card: shown, never stored.
   *
   * @param frame - The overlay the card is in
   */
  startFromFrame(frame: Overlay.OverlayFrame): void {
    this._startHiding(frame.hidden);
    this._only = frame.only ?? null;
    this._hiddenMatchesStorage = false;
  }

  /**
   * Holds these as hidden for a configuration just set, its chips not yet judged.
   *
   * @param ids - Keys, as stored or handed over
   */
  private _startHiding(ids: ReadonlyArray<string>): void {
    const hidden = this._keptHidden(ids);
    this.hiddenCalendars = hidden.length > 0 ? new Set(hidden) : NO_HIDDEN_CALENDARS;
    this._status = '';
    this.legendFold = null;
    this._legendStrip = null;
  }

  /**
   * Brings the filter back to the calendars the configuration starts hidden, and tells the other
   * cards with it, once the card has forgotten what this device remembered.
   *
   * @param stored - Whether `localStorage` took that, or undefined where the card remembers nothing
   */
  resetChoices(stored: boolean | undefined): void {
    if (stored !== undefined) this._hiddenMatchesStorage = stored;
    const start = this._startHidden();
    // Only goes with the chips' choices (backlog item 823), which the card forgot.
    const leftOnly = this._only !== null;
    this._only = null;
    this._status = '';
    if (leftOnly || !sameCalendars(this.hiddenCalendars, start)) {
      this.hiddenCalendars = start.length > 0 ? new Set(start) : NO_HIDDEN_CALENDARS;
      this._announceHiddenCalendars(start, this._hiddenMatchesStorage);
    }
    if (leftOnly) this._host.searchSession()?.visibilityChanged();
  }

  /** Whether the filter's menu is open, where someone may still be choosing whom to show. */
  get menuOpen(): boolean {
    // Asked while a configuration is set as well, before the card has drawn anything.
    const root = this._host.renderRoot() as HTMLElement | DocumentFragment | undefined;
    return root?.querySelector('dialog.legend-menu[open]') != null;
  }

  /** Drops the pass waiting for the next frame, for a card leaving the page. */
  cancelLegendFit(): void {
    if (this._legendFitRaf !== null) {
      cancelAnimationFrame(this._legendFitRaf);
      this._legendFitRaf = null;
    }
  }

  /**
   * Takes up the calendars another card hid with its legend, when that card has this card's
   * configuration and so shares its remembered choice. Without it the two would disagree on
   * screen, and the next press on either would write its own stale set over the other's.
   *
   * @param ev - The legend's change, naming the configuration and the calendars now hidden
   */
  readonly handleLegendChanged = (ev: Event): void => {
    const detail = (ev as CustomEvent<Legend.LegendChange>).detail;
    if (!detail || detail.source === this._host.element() || !this.wantsLegend) return;
    if (detail.fingerprint !== this._host.choosing()?.key) return;

    this._adoptHiddenCalendars(detail.hidden);
    if (detail.only !== undefined) this._adoptOnly(detail.only);
    this._hiddenMatchesStorage = detail.stored;
  };

  /**
   * Takes up the calendars another tab hid or showed for this card's configuration, the way
   * `handleLegendChanged` does for a card on the same page. A tab that kept its own stale
   * set would write it back on its next press, over a reset made in the other tab.
   *
   * Only this card's own choices count: a write that changed another card's, or only this one's
   * layout, leaves the filter as it is, and so does one that settled an edit of this card. Read from
   * the event's own before and after.
   *
   * @param ev - The `storage` event, fired on `window` for another tab's write
   */
  readonly handleStorageChanged = (ev: Event): void => {
    const change = ev as StorageEvent;
    const card = this._host.choosing();
    if (!this.wantsLegend || card === null) return;
    const { key } = card;
    const storage = ViewChoice.deviceStorage();
    if (storage === null || change.storageArea !== storage) return;
    // Another tab cleared the storage (`key` null): every choice went with it.
    const cleared = change.key === null;
    if (!cleared && (change.key !== CARD_MEMORY_STORAGE_KEY || wasEdited(key))) return;

    const before = choicesInText(change.oldValue, key);
    const after = cleared ? {} : choicesInText(change.newValue, key);
    const only = DeviceChoices.chosenOnly(after);
    if (this.wantsOnly && (cleared || only !== DeviceChoices.chosenOnly(before))) {
      this._adoptOnly(only ?? null);
    }
    const start = this._startHidden();
    const hidden = DeviceChoices.chosenHidden(card, after, start);
    const was = new Set(DeviceChoices.chosenHidden(card, before, start));
    if (!cleared && sameCalendars(was, hidden)) return;
    this._adoptHiddenCalendars(hidden);
    this._hiddenMatchesStorage = true;
  };

  /**
   * Reads the hidden calendars again, for a card that may have missed another tab's write:
   * one reattached, which listened for nothing while detached, and one whose tab comes back,
   * which may have been held where no event reaches it. Never when the set lives in this page
   * only, or when the storage cannot be read: neither says anything about this card.
   */
  resyncHiddenCalendars(): void {
    const card = this._host.choosing();
    if (!this.wantsLegend || card === null || !this._hiddenMatchesStorage) return;
    const chosen = DeviceChoices.chosenOn(card);
    if (!chosen || chosen.edited) return;
    const { choices } = chosen;
    if (this.wantsOnly) this._adoptOnly(DeviceChoices.chosenOnly(choices) ?? null);

    const next = this._keptHidden(DeviceChoices.chosenHidden(card, choices, this._startHidden()));
    const current = this.hiddenCalendars;
    if (next.length === current.size && next.every((id) => current.has(id))) return;
    this._adoptHiddenCalendars(next);
  }

  /**
   * Shows the calendars this card's configuration has hidden elsewhere: on another card on the
   * page, or in another tab. Only calendars the legend lists are kept.
   *
   * @param hidden - Entity ids of the calendars hidden now
   */
  private _adoptHiddenCalendars(hidden: ReadonlyArray<string>): void {
    const shown = this._keptHidden(hidden);
    if (sameCalendars(this.hiddenCalendars, shown)) return;
    // Somebody pressed elsewhere: silent here, and the next press on this card says its own.
    this._status = '';
    this.hiddenCalendars = shown.length > 0 ? new Set(shown) : NO_HIDDEN_CALENDARS;
    this._host.searchSession()?.visibilityChanged();
    this._host.requestUpdate();
  }

  /**
   * The calendars the legend hides now: none while the card is being edited, which shows
   * the card as configured, or while it has no legend. Under Only (backlog item 823), everything
   * but what Only shows (`_onlyHidden`); the chips' own choices stay in `hiddenCalendars`.
   */
  get activeHiddenCalendars(): ReadonlySet<string> {
    if (!this.wantsLegend || this._host.isBeingEdited()) return NO_HIDDEN_CALENDARS;
    const only = this.onlyActive;
    return only === null ? this.hiddenCalendars : this._onlyHidden(only);
  }

  /**
   * The chips' own choices now, as `activeHiddenCalendars` reads them without Only: what the
   * full-size card starts from, beside Only itself.
   */
  get activeChipChoices(): ReadonlySet<string> {
    return this.wantsLegend && !this._host.isBeingEdited()
      ? this.hiddenCalendars
      : NO_HIDDEN_CALENDARS;
  }

  /**
   * What the card draws its lanes and to-dos from: `activeHiddenCalendars`, less every list while
   * Only reads assignments (`_onlyReadsLists`): its rule decides each to-do (`todos/only.ts`, DESIGN
   * A4), a list that keeps no notes included, whose to-dos are nobody's and so its own profile's.
   * The same set where Only reads none, and the same object while neither moved.
   */
  get drawnHidden(): ReadonlySet<string> {
    const hidden = this.activeHiddenCalendars;
    const only = this.onlyActive;
    if (only === null || !this._onlyReadsLists(only)) return hidden;
    const memo = this._drawnHiddenMemo;
    if (memo?.hidden === hidden && memo.only === only) return memo.drawn;
    const drawn = new Set([...hidden].filter((id) => !this._host.todoSetup().lists.includes(id)));
    this._drawnHiddenMemo = { hidden, only, drawn };
    return drawn;
  }

  /**
   * Whether the card offers Only (backlog items 823, 782): on every card with a legend and two or
   * more profiles, but one without lists where fewer than two profiles hold a calendar, which leaves
   * Only nothing to leave out.
   */
  get wantsOnly(): boolean {
    const config = this._host.config();
    return (
      this.wantsLegend &&
      (config._profiles?.profiles.length ?? 0) > 1 &&
      (this._host.todoSetup().kind !== 'none' || Profiles.filterUnits(config.entities).length > 1)
    );
  }

  /**
   * What Only shows now: its choice where the card offers Only and the choice is still one it
   * offers; null for everyone, and always while the card is edited.
   */
  get onlyActive(): string | null {
    const only = this._only;
    if (only === null || this._host.isBeingEdited() || !this.wantsOnly) return null;
    if (only === ViewChoice.ONLY_UNASSIGNED) return this._offersUnassigned ? only : null;
    // Only a chip the filter draws for this viewer: one its conditions took away shows everyone.
    if (this._legendCalendarIds().includes(only)) return only;
    // A profile whose lists are all it holds has a chip of theirs, keyed as the profile.
    const identity = Profiles.profileOfKey(only, this._host.config());
    const gone = this._host.goneIds();
    const lists = Object.entries(this._host.config()._profiles?.lists ?? {});
    return identity !== undefined &&
      identity.show_in_legend !== false &&
      lists.some(([list, look]) => look.owner === identity.id && !gone.has(list))
      ? only
      : null;
  }

  /**
   * Whether Only's picker offers Not assigned, the to-dos nobody took: on a card that assigns to-dos
   * to its profiles, which has two or more and a list that takes assignees.
   */
  private get _offersUnassigned(): boolean {
    const config = this._host.config();
    if (Helpers.isConfigBlock(config.todos) && config.todos.assignees === false) return false;
    const lists = this._host.todoSetup().lists;
    return lists.length > 0 && lists.some((id) => this._host.todoRoster().takesAssignees(id));
  }

  /**
   * Whether Only reads to-dos assigned to someone, or nobody, from the lists that take assignees:
   * Only a person, and Not assigned, on a card that assigns.
   *
   * @param only - What Only shows
   * @returns True where it does
   */
  private _onlyReadsLists(only: string): boolean {
    if (!this._offersUnassigned) return false;
    if (only === ViewChoice.ONLY_UNASSIGNED) return true;
    return Profiles.profileOfKey(only, this._host.config()) !== undefined;
  }

  /**
   * What a chip shows and hides: its key, and the lists under its profile, as the legend draws
   * them.
   *
   * @param key - A chip's key
   * @returns The ids it holds
   */
  private _chipMembers(key: string): Set<string> {
    const members = new Set([key]);
    const projection = this._host.config()._profiles;
    if (Profiles.isProfileUnit(key)) {
      const id = key.slice(Profiles.PROFILE_PREFIX.length);
      for (const list of this._host.todoSetup().lists) {
        if (projection?.lists[list]?.owner === id) members.add(list);
      }
    }
    return members;
  }

  /**
   * What the filter hides under Only (backlog item 823): every calendar, list and person but those
   * its chip holds, whether or not the filter lists them, so a calendar left out of it hides too.
   * Not assigned holds none. The same set while the key and the configuration stay.
   *
   * @param only - What Only shows
   * @returns The ids hidden
   */
  private _onlyHidden(only: string): ReadonlySet<string> {
    const memo = this._onlyHiddenMemo;
    const frame = this._host.overlayFrame()?.todos?.lists;
    if (
      memo?.key === only &&
      memo.from === this._host.config() &&
      memo.setup === this._host.todoSetup() &&
      memo.frame === frame
    ) {
      return memo.hidden;
    }
    const members =
      only === ViewChoice.ONLY_UNASSIGNED ? new Set<string>() : this._chipMembers(only);
    const every = [
      ...Profiles.filterUnits(this._host.config().entities).map((unit) => unit.key),
      ...this._host.todoSetup().lists,
      // A profile whose lists are all it holds: its chip is theirs.
      ...Object.values(this._host.config()._profiles?.lists ?? {}).map((look) =>
        Profiles.profileKey(look.owner),
      ),
      ...this.sourcelessPeople(),
    ];
    const hidden = new Set(every.filter((id) => !members.has(id)));
    this._onlyHiddenMemo = {
      key: only,
      from: this._host.config(),
      setup: this._host.todoSetup(),
      frame,
      hidden,
    };
    return hidden;
  }

  /**
   * The chips of the profiles that hold no calendar or list (concept §9): one each, on a card whose
   * lists take assignees, so a café's staff can be shown and hidden as everyone else is. Never one
   * left out with `show_in_legend: false`, or on a card that turns assigning off.
   *
   * @returns Their keys, in order
   */
  sourcelessPeople(): string[] {
    const projection = this._host.config()._profiles;
    if (!projection) return [];
    const todos = this._host.config().todos;
    if (Helpers.isConfigBlock(todos) && todos.assignees === false) return [];
    const lists = this._host.todoSetup().lists;
    if (lists.length === 0 || !lists.some((id) => this._host.todoRoster().takesAssignees(id)))
      return [];
    return projection.profiles
      .filter(
        (profile) =>
          profile.calendars.length === 0 &&
          profile.lists.length === 0 &&
          profile.show_in_legend !== false,
      )
      .map((profile) => Profiles.profileKey(profile.id));
  }

  /**
   * Whose to-dos the filter shows (backlog item 823), for `todos.js`: the people whose chips are
   * off, by token, a person used by two identities off only while both are; and under Only, the
   * lists it shows whole and whose to-dos it shows from the rest. Undefined on a card without
   * people, while the filter hides none of them and Only is off, and while the card is edited. The
   * same object while it stays the same, so the model's filtered rows keep their memo.
   *
   * @returns The filter, or undefined
   */
  filterPeople(): TodoPeopleFilter | undefined {
    if (!this.wantsLegend || this._host.isBeingEdited()) return undefined;
    const projection = this._host.config()._profiles;
    if (!projection) return undefined;
    const only = this.onlyActive;
    let filter: TodoPeopleFilter | undefined;
    if (only !== null) {
      const members = this._chipMembers(only);
      const whole = new Set(
        only === ViewChoice.ONLY_UNASSIGNED
          ? []
          : this._host.todoSetup().lists.filter((id) => members.has(id)),
      );
      const profile = Profiles.profileOfKey(only, this._host.config());
      // Every profile's Only names its lists and its token, whether or not the card assigns, so
      // one predicate reads both (`todos/only.ts`).
      filter = {
        off: NO_HIDDEN_CALENDARS,
        only: {
          whole,
          ...(profile !== undefined && { assignedTo: profile.id }),
          ...(only === ViewChoice.ONLY_UNASSIGNED && { unassigned: true }),
        },
      };
    } else {
      const hidden = this.hiddenCalendars;
      const listed = new Set(this.filterIds);
      const off: string[] = [];
      for (const profile of projection.profiles) {
        // Off while everything their chip holds is off: their calendars and lists, or a chip of
        // lists alone, its lists. A chip the filter does not list is never off.
        const members = [...this._chipMembers(Profiles.profileKey(profile.id))].filter((id) =>
          listed.has(id),
        );
        if (members.length > 0 && members.every((id) => hidden.has(id))) off.push(profile.id);
      }
      if (off.length > 0) filter = { off: new Set(off) };
    }
    if (filter === undefined) {
      this._peopleFilterMemo = undefined;
      return undefined;
    }
    const chosen = filter.only;
    const key = JSON.stringify([
      [...filter.off],
      chosen && [[...chosen.whole], chosen.assignedTo ?? '', chosen.unassigned === true],
    ]);
    if (this._peopleFilterMemo?.key === key) return this._peopleFilterMemo.filter;
    this._peopleFilterMemo = { key, filter };
    return filter;
  }

  /**
   * Individual filter keys that are not hidden by visibility conditions.
   *
   * @param ids - Profile, calendar, list or source keys
   * @param split - Individual sources for each split profile
   * @returns The visible keys
   */
  private _visibleFilterKeys(
    ids: Iterable<string>,
    split: ReadonlyMap<string, readonly string[]>,
  ): string[] {
    const gone = this._host.goneIds();
    return [...ids].flatMap((id) => (split.get(id) ?? [id]).filter((key) => !gone.has(key)));
  }

  /**
   * Whether the legend hides a calendar the card would otherwise show. A calendar the legend
   * hid stays remembered as hidden while its conditions hide it, and counts again once they
   * show it.
   */
  get legendHidesAShownCalendar(): boolean {
    const hidden = this.activeHiddenCalendars;
    if (hidden.size === 0) return false;
    return (
      this._host.goneIds().size === 0 ||
      this._visibleFilterKeys(hidden, this._splitSources).length > 0
    );
  }

  /**
   * Whether the filter leaves the card no calendar: it hides every entry this viewer's visibility
   * conditions show them, so the days are empty because of it (backlog item 782).
   */
  get hidesEveryCalendar(): boolean {
    const hidden = this.activeHiddenCalendars;
    if (hidden.size === 0) return false;
    const verdicts = this._host.visibility();
    const shown = this._host
      .config()
      .entities.filter((entry) => !Visibility.configEntryHidden(entry, verdicts));
    return shown.length > 0 && shown.every((entry) => Profiles.entryFiltered(entry, hidden));
  }

  /**
   * Whether the legend shows other calendars than the configuration starts with: one hidden that
   * starts shown, or one shown that starts hidden (`hidden_by_default`), which is what a reset
   * undoes. A calendar its visibility conditions hide counts neither way, as in
   * `legendHidesAShownCalendar`.
   */
  get legendDiffersFromStart(): boolean {
    const hidden = this.activeHiddenCalendars;
    const start = new Set(this._host.isBeingEdited() ? [] : this._startHidden());
    if (sameCalendars(hidden, [...start])) return false;
    return this._visibleFilterKeys(new Set([...hidden, ...start]), this._splitSources).some(
      (key) => Profiles.keyHidden(hidden, key) !== Profiles.keyHidden(start, key),
    );
  }

  /**
   * The calendars the legend starts with hidden, on a device that has chosen nothing for this
   * configuration: those that set `hidden_by_default` (`startHiddenCalendarIds`). None where the
   * card has no legend, which could never show them again.
   *
   * @returns Entity ids
   */
  private _startHiddenCalendars(): string[] {
    if (!this.wantsLegend) return [];
    const start = Legend.startHiddenCalendarIds(this._host.config().entities);
    // A person who holds nothing starts hidden as their `hidden_by_default` says (backlog item 823).
    const people = this.sourcelessPeople().filter(
      (key) => Profiles.profileOfKey(key, this._host.config())?.hidden_by_default === true,
    );
    return people.length === 0 ? start : [...people, ...start];
  }

  /**
   * The calendars and lists the legend lists now: those the configuration lists in it, without
   * those the visibility conditions hide.
   *
   * @returns Entity ids
   */
  private _legendCalendarIds(): string[] {
    const ids = this.filterIds;
    const gone = this._host.goneIds();
    if (gone.size === 0) return ids;
    // A person who holds nothing has a chip while a list this viewer sees takes assignees.
    const lists = this._host.todoSetup().lists;
    const assigned =
      lists.length > 0 &&
      lists.some((id) => !gone.has(id) && this._host.todoRoster().takesAssignees(id));
    const people = assigned ? undefined : new Set(this.sourcelessPeople());
    return ids.filter((id) => !gone.has(id) && !people?.has(id));
  }

  /**
   * Every id the filter can hide: the legend's calendars, then the card's to-do lists where the
   * filter offers them (`TodoConfig.filterableIds`). Every reader of the hidden set reads it, or a
   * hidden list would come back.
   */
  get filterIds(): string[] {
    const ids = TodoConfig.filterableIds(
      Legend.legendCalendarIds(this._host.config().entities),
      this._host.todoSetup(),
    );
    if (this._host.config()._profiles === undefined) return ids;
    // An identity left out of the filter leaves its lists out with its calendars. The people who
    // hold nothing lead, in the order written (backlog item 823).
    const out = new Set(Profiles.listsByFlag(this._host.config(), 'left_out'));
    const people = this.sourcelessPeople();
    const kept = out.size === 0 ? ids : ids.filter((id) => !out.has(id));
    return people.length === 0 ? kept : [...people, ...kept];
  }

  /**
   * The calendars of each profile the filter lists that holds two or more, by the profile's unit:
   * those its menu hides one at a time (A23, `Profiles.sourceKey`).
   */
  private get _splitSources(): Map<string, string[]> {
    const listed = new Set(this.filterIds);
    const split = Profiles.splitUnits(Profiles.filterUnits(this._host.config().entities));
    for (const unit of [...split.keys()]) if (!listed.has(unit)) split.delete(unit);
    return split;
  }

  /**
   * Every key the filter's hidden set may hold: `filterIds`, and the calendars of a profile that
   * holds two or more (`_splitSources`).
   *
   * @returns The keys
   */
  private _hideableIds(): Set<string> {
    const ids = new Set(this.filterIds);
    for (const sources of this._splitSources.values()) for (const key of sources) ids.add(key);
    return ids;
  }

  /**
   * A hidden set as the card holds it: only keys the filter can hide, a profile whose every
   * calendar is hidden by its unit's key (`Profiles.collapseSources`). A calendar hidden on its own
   * where its profile holds it alone here, as the full-size card may hold one of its opener's
   * several, is its profile hidden.
   *
   * @param hidden - Keys, as stored, announced or handed over
   * @returns The set's keys
   */
  private _keptHidden(hidden: Iterable<string>): string[] {
    const ids = this._hideableIds();
    const alone = new Map(
      Profiles.filterUnits(this._host.config().entities)
        .filter((unit) => unit.profile !== undefined && unit.entityIds.length === 1)
        .map((unit) => [Profiles.sourceKey(unit.key, unit.entityIds[0]), unit.key]),
    );
    return [
      ...Profiles.collapseSources(
        [...hidden].map((id) => alone.get(id) ?? id).filter((id) => ids.has(id)),
        this._splitSources,
      ),
    ];
  }

  /** Every key the filter starts with hidden: calendars, profiles and lists. */
  private _startHidden(): string[] {
    return [...this._startHiddenCalendars(), ...this._startHiddenLists()];
  }

  /**
   * The lists the filter starts with hidden, on a device that has chosen nothing for this
   * configuration's lists: those under an identity that sets `hidden_by_default`. None on a card
   * without identities, or without a legend.
   *
   * @returns Entity ids
   */
  private _startHiddenLists(): string[] {
    if (!this.wantsLegend || this._host.config()._profiles === undefined) return [];
    const lists = new Set(this._host.todoSetup().lists);
    return Profiles.listsByFlag(this._host.config(), 'hidden_by_default').filter((id) =>
      lists.has(id),
    );
  }

  /**
   * Whether the configuration asks for the calendar legend, in either form, and leaves it a
   * calendar to list. A card whose every calendar is left out with `show_in_legend: false` has
   * no legend: nothing drawn, no hidden calendars read, and nothing for a reset to undo. One with a
   * single thing to hide reads them, since this device may have hidden it (`offersFilter`).
   */
  get wantsLegend(): boolean {
    const toolbar = Config.resolveToolbar(this._host.config());
    return toolbar.show && toolbar.legend !== false && this.filterIds.length > 0;
  }

  /**
   * Whether the card has a filter for anyone: two calendars or lists to hide, or one that is hidden
   * or starts so, which has to stay in reach. What this viewer's conditions leave of them decides
   * whether it is drawn (`filterLegend`).
   */
  get offersFilter(): boolean {
    if (!this.wantsLegend) return false;
    const split = this._splitSources;
    const count = this.filterIds.reduce((sum, id) => sum + (split.get(id)?.length ?? 1), 0);
    return count > 1 || this.hiddenCalendars.size > 0 || this._startHidden().length > 0;
  }

  /** Whether the configuration asks for the legend as chips, which fold where they do not fit. */
  private get _wantsLegendChips(): boolean {
    return this.wantsLegend && Config.resolveToolbar(this._host.config()).legend === 'chips';
  }

  /**
   * The calendar legend, when the configuration asks for it.
   *
   * One entry per calendar, colored by its accent as its events are and named as the card
   * names it: the name the configuration gives it, else Home Assistant's. While the card is
   * being edited every calendar is shown and nothing
   * toggles. Folded into a button under `menu`, and under `chips` while they did not all fit
   * at this width (`syncLegendFit`) or fewer than two profiles have one, since a chip turns a whole
   * profile on and off.
   *
   * None where this viewer has a single calendar or list to hide, unless it is hidden, or starts
   * so, and has to stay in reach. An open menu that just showed it keeps its button until it closes.
   * A profile that holds nothing counts too: what is assigned to it is hidden with it.
   *
   * @returns Legend description for the wrapper, or undefined for none
   */
  filterLegend(): Legend.CalendarLegend | undefined {
    if (!this.wantsLegend) return undefined;

    // Without the calendars the visibility conditions hide: no chip, no row, and nothing the
    // legend could show again.
    const ids = this._legendCalendarIds();
    if (ids.length === 0) return undefined;

    const hidden = this.activeHiddenCalendars;
    const registryColors = EntityColors.entityColors();
    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    // Lists are typed apart, named and colored as lists, never as calendars (spec §9.4): as
    // `todos.js` names and colors them, the automatic palette included, and before it is here as
    // the first entry naming each does (spec §2.2).
    const listIds = new Set(this._host.todoSetup().lists);
    const known = new Map(
      listIds.size
        ? (this._host.todos()?.chrome?.(this._host.todoHost()).lists ?? []).map((list) => [
            list.id,
            list,
          ])
        : [],
    );
    const written = (value: unknown) =>
      typeof value === 'string' && value.trim() !== '' ? value : undefined;
    // The overlay's lists are its opener's, as the opener read them, once the frame carries them:
    // its own `todo_lists` is the opener's with the `overlay:` block's on top, which reaches
    // nothing else.
    const resolved = this._host.overlayFrame()?.todos?.lists;
    const entries: readonly unknown[] = resolved ?? [this._host.config().todo_lists].flat();
    const lists = ids
      .filter((id) => listIds.has(id))
      .map((id) => {
        const first = entries.find(
          (item) =>
            (typeof item === 'string' ? item : (item as Types.TodoListConfig | null)?.entity) ===
            id,
        );
        const entry: Partial<Types.TodoListConfig> =
          typeof first === 'object' && first ? (first as Types.TodoListConfig) : {};
        return {
          id,
          name:
            known.get(id)?.name ??
            written(entry.name) ??
            String(this._host.hass()?.states?.[id]?.attributes?.friendly_name ?? id),
          color: known.get(id)?.color ?? written(entry.color) ?? 'var(--primary-color)',
          shown: !hidden.has(id),
        };
      });
    const projection = this._host.config()._profiles;
    const units = new Map(
      Profiles.filterUnits(this._host.config().entities).map((unit) => [unit.key, unit]),
    );
    // A list shares its profile's chip.
    const owner = (listId: string) => projection?.lists[listId]?.owner;
    const profileChip = (profile: Types.Profile, entries: ReadonlyArray<unknown>) =>
      this._profileChip(profile, entries, lists, hidden, registryColors);
    const calendars: Legend.LegendCalendar[] = ids
      .filter((id) => !listIds.has(id))
      .map((id) => {
        const unit = units.get(id);
        // A profile's chip; one that holds nothing has one too (backlog item 823).
        const profile = Profiles.profileOfKey(id, this._host.config());
        if (profile) return profileChip(profile, unit?.entries ?? []);
        return {
          id,
          name: this._host.calendarName(id),
          color: EventUtils.getEntityAccentColorWithOpacity(
            id,
            this._host.effectiveConfig(),
            undefined,
            undefined,
            registryColors,
            this._host.hass(),
          ),
          shown: !hidden.has(id),
        };
      });
    // An identity whose calendars this viewer's conditions hide keeps its chip, while a list of it
    // shows; one with only lists draws one too. Drawn as a list's chip, as they always were.
    const placed = new Set(calendars.map((calendar) => calendar.id));
    const listed = new Set(
      Profiles.listedUnits(this._host.config().entities).filter((key) =>
        Profiles.isProfileUnit(key),
      ),
    );
    const own: Legend.LegendCalendar[] = [];
    const loose: Legend.LegendCalendar[] = [];
    for (const list of lists) {
      const id = owner(list.id);
      if (id !== undefined) {
        const key = Profiles.profileKey(id);
        if (placed.has(key)) continue;
        const identity = Profiles.profileOfKey(key, this._host.config());
        // Left out of the filter with `show_in_legend: false` on a calendar of its own, its lists
        // keep their own chips, as a linked list does whose calendar is left out.
        const leftOut = units.has(key) ? !listed.has(key) : identity?.show_in_legend === false;
        if (identity && !leftOut) {
          placed.add(key);
          const chip = { ...profileChip(identity, []), bare: true as const };
          own.push(listed.has(key) ? chip : { ...chip, listish: true });
          continue;
        }
        if (identity?.show_in_legend === false) continue;
        own.push({ ...list, listish: true });
        continue;
      }
      loose.push(list);
    }
    // Every chip in the order the profiles are written, with no grouping by kind (A23): a list's
    // chip at its profile's place, a person holding nothing at theirs.
    const rank = new Map((projection?.profiles ?? []).map((profile, index) => [profile.id, index]));
    const rankOf = (chip: Legend.LegendCalendar) => {
      const profile = Profiles.isProfileUnit(chip.id)
        ? chip.id.slice(Profiles.PROFILE_PREFIX.length)
        : owner(chip.id);
      return (profile === undefined ? undefined : rank.get(profile)) ?? rank.size;
    };
    const chips = projection
      ? [...calendars, ...own].sort((a, b) => rankOf(a) - rankOf(b))
      : [...calendars, ...own];
    const items = Legend.legendItems({ calendars: chips, lists: loose });
    const startsHidden = new Set(this._startHidden());
    const chosen = this.onlyActive;
    if (
      items.length < 2 &&
      chosen === null &&
      !items.some((item) => !item.shown || Profiles.keyHidden(startsHidden, item.id)) &&
      !this.menuOpen
    ) {
      return undefined;
    }
    const drawn = chips.length + loose.length;
    // Only one of several, or the to-dos nobody took, is something to show alone.
    const offersOnly = this.wantsOnly && (drawn > 1 || chosen !== null || this._offersUnassigned);
    const signature = this.legendSignature(items);
    const folded =
      !this._wantsLegendChips ||
      (projection ? chips.length : drawn) < 2 ||
      this._legendFoldedFor(signature);
    // A strip is judged for these chips at the width they were measured at (`syncLegendFit`).
    const scrolls = !folded && this._legendStrip === signature;
    // Folded, or beside a strip, the button counts the calendars its menu offers, each in a
    // profile's split its own, since neither shows them all. One alone keeps the plain name, which
    // "1 calendars" would read worse than, and so does a menu that offers anything else: a to-do
    // list, or a person holding nothing.
    const onlyCalendars =
      loose.length === 0 &&
      chips.every(
        (chip) =>
          !chip.listish &&
          !chip.bare &&
          !chip.parts?.length &&
          (!Profiles.isProfileUnit(chip.id) || units.has(chip.id)),
      );
    const counted = (folded || scrolls) && items.length > 1 && onlyCalendars;

    return {
      calendars: chips,
      ...(lists.length > 0 && {
        lists: loose,
        profilesName: translations.filterProfiles,
        listsName: this._host.haString('panel.todo') ?? 'To-do lists',
        todosLabel: translations.viewTodos,
      }),
      // Read only where a profile opens to its calendars, so a card whose profiles hold one asks
      // Home Assistant for nothing more.
      ...(chips.some((chip) => chip.calendars) && {
        calendarLabel: this._host.haString('panel.calendar') ?? 'Calendar',
      }),
      sourcesName: translations.filterSources,
      opened: this._legendOpened,
      name: this._host.haString('ui.components.calendar.my_calendars'),
      folded,
      ...(scrolls && { scrolls, strip: this._chipStrip }),
      ...(counted && {
        totalName: translations.filterTotal.replace('{count}', String(items.length)),
      }),
      startsHidden,
      hiddenName: translations.filterHidden,
      // What full size hides ends with it, and the card behind keeps its own.
      scopeText: this._host.overlayFrame()
        ? translations.filterScopeFullSize
        : lists.length > 0
          ? translations.filterScopeLists
          : translations.filterScope,
      status: this._status,
      inert: this._host.isBeingEdited(),
      showAllLabel: translations.showAll,
      hideAllLabel: translations.hideAll,
      ...(offersOnly && { only: this._legendOnly(translations, chips.length) }),
      onToggle: (id) => this.toggleCalendar(id),
      // Grid counts its days anew by who is left (`_syncGridLanes`).
      onClosed: () => {
        if (this._host.isConnected()) this._host.requestUpdate();
      },
      onSetMany: (many, shown) => this.showCalendars(many, shown),
      onDisclose: (id, open) => {
        this._legendOpened = new Map([...this._legendOpened, [id, open]]);
        this._host.requestUpdate();
      },
      onSetAll: (shown) => this.setAllCalendars(shown),
    };
  }

  /**
   * The filter's Only, for the legend (backlog item 823): what it shows, whether its picker offers
   * Not assigned, its words, and what a press does.
   *
   * @param translations - The card's strings
   * @param chips - How many chips the legend lists
   * @returns Only, for the legend
   */
  private _legendOnly(translations: Types.Translations, chips: number): Legend.LegendOnly {
    const chosen = this.onlyActive;
    return {
      ...(chosen !== null && { chosen }),
      unassignedKey: ViewChoice.ONLY_UNASSIGNED,
      unassigned: this._offersUnassigned,
      // With two chips, a press on the other shows one alone, as Only would.
      besideChips: this._host.todoSetup().kind !== 'none' || chips > 2,
      label: translations.only,
      heading: translations.showOnly,
      notAssigned: translations.notAssigned,
      onlyName: translations.onlyName,
      showOnlyName: translations.showOnlyName,
      everyoneName: translations.onlyEveryone,
      chosenName: translations.onlyChosen,
      onOnly: (key) => this.setOnly(key ?? null, true),
    };
  }

  /**
   * The chip of a profile: one for everything under it, its calendars and lists each a row of their
   * own in the menu where it holds two or more (A23). Named as the profile, colored in its color
   * (else its first calendar's, as a calendar's chip always was), and drawing its avatar.
   *
   * @param profile - The profile
   * @param entries - Its calendar entries the filter lists, in order
   * @param lists - The lists the legend lists
   * @param hidden - The filter's hidden set
   * @param registryColors - Colors Home Assistant holds
   * @returns The chip
   */
  private _profileChip(
    profile: Types.Profile,
    entries: ReadonlyArray<unknown>,
    lists: ReadonlyArray<Legend.LegendCalendar>,
    hidden: ReadonlySet<string>,
    registryColors: ReadonlyMap<string, string>,
  ): Legend.LegendCalendar {
    const id = Profiles.profileKey(profile.id);
    const projection = this._host.config()._profiles;
    const parts = lists.filter((list) => projection?.lists[list.id]?.owner === profile.id);
    const name = Profiles.profileNameOn(profile, this._host.config(), this._host.hass());
    const from = Profiles.firstSourceOf(profile, this._host.config()) ?? '';
    const first = entries[0] as Types.EntityConfig | undefined;
    const look: Types.EntityConfig = {
      entity: from,
      accent_color: profile.color ?? first?.accent_color,
      _lookFrom: from,
    };
    // A list's own color must not override the color written on its profile. Home Assistant's
    // calendar registry has no list color, so keep the list's palette fallback in that case.
    const color =
      profile.calendars.length === 0 &&
      parts.length > 0 &&
      (profile.color === undefined || EntityColors.isEntityColorSentinel(profile.color))
        ? parts[0].color
        : EventUtils.getEntryAccentColor(
            look,
            this._host.effectiveConfig(),
            registryColors,
            this._host.hass(),
          );
    // Its calendars, each once, as rows of their own beside its lists: one alone keeps the profile's
    // key, as its chip's row always toggled it; two or more are hidden one at a time.
    // A calendar the viewer's conditions hide has no row, as a profile they hide has no chip; each
    // keeps the key it has while they show it.
    const verdicts = this._host.visibility();
    const split = this._splitSources.has(id);
    const seen = entries.filter(
      (entry) => !Visibility.configEntryHidden(entry as Types.EntityConfig | string, verdicts),
    );
    const entityIds = [
      ...new Set(
        seen
          .map((entry) => (entry as Types.EntityConfig | null)?.entity)
          .filter((entity): entity is string => typeof entity === 'string'),
      ),
    ];
    const calendars =
      entityIds.length > 1 || (entityIds.length === 1 && (parts.length > 0 || split))
        ? entityIds.map((entity) => {
            const key = split ? Profiles.sourceKey(id, entity) : id;
            const entry = entries.find(
              (each) => (each as Types.EntityConfig | null)?.entity === entity,
            ) as Types.EntityConfig;
            return {
              id: key,
              name: CalendarNames.calendarName(
                entity,
                { entities: seen as Types.EntityConfig[] },
                this._host.hass(),
              ),
              color: EventUtils.getEntryAccentColor(
                entry,
                this._host.effectiveConfig(),
                registryColors,
                this._host.hass(),
              ),
              shown: !Profiles.keyHidden(hidden, key),
            };
          })
        : undefined;
    // Its split names each calendar, and each list, so no two of them read alike (backlog item 893),
    // compared as the menu draws them: one named as the profile reads "Calendar" or "To-dos" there.
    const named = <T extends Legend.LegendCalendar>(
      rows: T[],
      entity: (row: T, at: number) => string,
      generic: string,
    ) =>
      CalendarNames.distinctNames(
        rows.map((row, at) => ({ entity: entity(row, at), name: row.name })),
        this._host.hass(),
        (each) => (each === name ? generic : each),
      ).map((distinct, at) =>
        distinct === rows[at].name ? rows[at] : { ...rows[at], name: distinct },
      );
    const ownCalendars =
      calendars &&
      named(
        calendars,
        (_, at) => entityIds[at],
        this._host.haString('panel.calendar') ?? 'Calendar',
      );
    const ownParts = named(
      [...parts],
      (part) => part.id,
      Localize.getTranslations(this._host.effectiveLanguage()).viewTodos,
    );
    return {
      id,
      name,
      shown: !hidden.has(id),
      ...(ownCalendars && { calendars: ownCalendars }),
      ...(parts.length > 0 && { parts: ownParts }),
      // A profile of lists alone is its lists: its key hides nothing of its own.
      ...(parts.length > 0 && profile.calendars.length === 0 && { bare: true }),
      color,
      face: this._profileFace(profile, name),
    };
  }

  /**
   * A profile's face on its chip: its avatar (`rendering/avatar.ts`), nothing for `avatar: none`.
   *
   * @param profile - The profile
   * @param name - Its name as the chip shows it
   * @returns The face, or undefined
   */
  private _profileFace(profile: Types.Profile, name: string): TemplateResult | undefined {
    const data = profileAvatar(
      profile,
      this._host.config(),
      this._host.safeHass(),
      this._host.effectiveLanguage(),
      name,
    );
    return data === undefined ? undefined : drawAvatar(data);
  }

  /**
   * What the width of the legend's chips depends on, other than the card's width.
   *
   * @param calendars - The calendars the legend lists
   * @returns A string that changes whenever the chips might change width
   */
  legendSignature(calendars: ReadonlyArray<Legend.LegendCalendar>): string {
    return [
      // The month beside the chips, which keeps the room of its widest name, follows all of
      // these, as the chips' own width follows the language and the fonts.
      this._host.effectiveLanguage(),
      // The heading row's inline padding follows the view. An opened day's own name stands beside
      // them, so a fold it causes ends with it.
      this._host.dayIsOpen() ? 'day' : this._host.layoutView(),
      String(this._host.toolbarFontGeneration()),
      this._host.wantsNavigation() ? 'navigation' : '',
      String(this._host.config().title_font_size ?? ''),
      // The chips and the arrows beside them are larger under `large`.
      Config.resolveToolbar(this._host.config()).size,
      // The mode button beside them, as wide as what it says.
      this._host.modeWord(),
      ...calendars.map(
        (calendar) =>
          `${calendar.id}\u0001${calendar.name}${'sources' in calendar ? `\u0001${calendar.sources}` : ''}`,
      ),
      // Beside a docked sidebar the heading row is the calendar column's, narrower than the card;
      // the calendar body's in the To-dos view too, so a fold holds there (backlog item 617).
      ...(this._host.todoSetup().kind === 'none'
        ? []
        : [`dock:${this._host.calendarBodyWidth(1000)}`]),
    ].join('\u0000');
  }

  /** How the mode button is drawn beside the chips, as far as they were measured. */
  get modeForm(): 'full' | 'icon' {
    const pictogram =
      this._host.modeYields() &&
      this._pictogramFor !== null &&
      this._pictogramFor === this._chipsSignature;
    return pictogram ? 'icon' : 'full';
  }

  /** What the chips drawn now are measured for. */
  private get _chipsSignature(): string | null {
    const legend = this.filterLegend();
    return legend ? this.legendSignature(Legend.legendItems(legend)) : null;
  }

  /**
   * Whether the legend's chips are folded into a button now.
   *
   * Folded from the width at which its chips did not fit, drawn with the same calendars,
   * names, language, view, fonts, navigation, title size and control size, until the card is
   * wide enough for them by a margin. Anything else draws the chips, which `syncLegendFit` then
   * measures.
   *
   * @param signature - From `legendSignature`
   * @returns True to draw the button
   */
  private _legendFoldedFor(signature: string): boolean {
    const fold = this.legendFold;
    if (!fold || fold.signature !== signature) return false;
    return this._legendWidthPx === null || this._legendWidthPx < fold.unfoldAtPx;
  }

  /**
   * Whether an open legend menu still has its button after the coming render.
   *
   * @returns False when the legend is going, unfolding or the card is being edited
   */
  legendMenuMayStayOpen(): boolean {
    if (!this.wantsLegend || this._host.isBeingEdited() || this._host.element().hidden)
      return false;
    const legend = this.filterLegend();
    // The To-dos view draws the button whatever the calendar draws (backlog item 708).
    return legend !== undefined && (this._host.showsTodos() || Legend.drawsFilterButton(legend));
  }

  /**
   * Hides a calendar's events on this device, or shows them again, and remembers it there.
   *
   * Nothing is fetched: hidden calendars stay loaded, so this only redraws.
   *
   * @param id - The calendar's entity id
   */
  toggleCalendar(id: string): void {
    // Under Only a chip turns from what it shows, and every other chip comes back as it was
    // (backlog item 823): a press on a gray chip shows it. One calendar of a profile is hidden
    // while it is, or while its profile is (A23).
    const shown = !Profiles.keyHidden(
      this.onlyActive === null ? this.hiddenCalendars : this.activeHiddenCalendars,
      id,
    );
    const next = Profiles.withKeysShown(this.hiddenCalendars, [id], !shown, this._splitSources);
    this._hideCalendars(next, `${shown ? 'Hid' : 'Showed'} ${id}`, shown ? [id] : []);
  }

  /**
   * Shows these calendars and lists on this device, or hides them, and remembers it there: a
   * person's chip, their calendar and the lists that belong to it.
   *
   * @param ids - Entity ids, each one the legend lists
   * @param shown - True to show them, false to hide them
   */
  showCalendars(ids: ReadonlyArray<string>, shown: boolean): void {
    // Every key of a profile's chip comes at once, so none of them was hidden by itself.
    const next = Profiles.withKeysShown(this.hiddenCalendars, ids, shown, this._splitSources);
    this._hideCalendars(next, `${shown ? 'Showed' : 'Hid'} ${ids.join(', ')}`);
  }

  /**
   * Shows every calendar the legend lists on this device, or hides every one, and remembers it
   * there: the menu's Show all and Hide all. A calendar the legend leaves out with
   * `show_in_legend: false` is not among them, so it stays shown either way, and one its
   * visibility conditions hide keeps what it was set to for when they show it again. The menu
   * offers neither while it would change nothing (`renderLegendButton`).
   *
   * @param shown - True to show every calendar, false to hide every one
   */
  setAllCalendars(shown: boolean): void {
    const split = this._splitSources;
    const next = Profiles.withKeysShown(
      this.hiddenCalendars,
      this._visibleFilterKeys(this._legendCalendarIds(), split),
      shown,
      split,
    );
    this._hideCalendars(next, shown ? 'Showed every calendar' : 'Hid every calendar');
  }

  /**
   * Shows every list the filter hides, and leaves hidden calendars hidden: the sidebar's Show
   * Lists, where the filter hides every list (spec §6.8). A list shares its profile's chip, so it
   * shows the profiles holding a list too, and those holding nothing whose chips hide their
   * assigned to-dos (backlog item 823), whose calendars come back with their chips; and it leaves
   * Only.
   */
  showEveryList(): void {
    const lists = new Set(this._host.todoSetup().lists);
    const people = new Set(
      (this._host.config()._profiles?.profiles ?? [])
        .filter(
          (profile) =>
            profile.lists.length > 0 ||
            (profile.calendars.length === 0 && profile.lists.length === 0),
        )
        .map((profile) => Profiles.profileKey(profile.id)),
    );
    this._hideCalendars(
      new Set([...this.hiddenCalendars].filter((id) => !lists.has(id) && !people.has(id))),
      'Showed every list',
    );
  }

  /**
   * Hides exactly these calendars on this device, remembers them there, and tells every other
   * card with this configuration (`_announceHiddenCalendars`).
   *
   * Nothing is fetched: hidden calendars stay loaded, so this only redraws.
   *
   * @param next - Entity ids of the calendars to hide, each one the legend lists
   * @param message - What changed, for the log
   * @param pressed - The key whose own chip or row was pressed to hide it: one calendar of a profile
   *   is hidden by itself, also where that leaves the set the profile's name alone
   */
  private _hideCalendars(
    next: ReadonlySet<string>,
    message: string,
    pressed: ReadonlyArray<string> = [],
  ): void {
    if (this._host.isBeingEdited()) {
      Logger.debug('Not hiding calendars while the card is being edited');
      return;
    }
    if (!this.wantsLegend) return;

    // Any choice made on the chips leaves Only, the chips' own choices coming back with it.
    const leftOnly = this._only !== null;
    this._only = null;
    this._adoptHiddenCalendars([...next]);
    // What the days show since, which a chip's own state says only of itself.
    this._status = this._shownNow();
    if (leftOnly) this._onlyChanged();
    this._remember(pressed);
    this._announceHiddenCalendars([...next], this._hiddenMatchesStorage);
    Logger.debug(message);
  }

  /**
   * Remembers what the filter shows on this device, the chips' choices and Only in one write. Only
   * what differs from the configured start is stored, so a reset and a choice that came back to it
   * read alike.
   *
   * @param pressed - The keys hidden just now
   */
  private _remember(pressed?: ReadonlyArray<string>): void {
    const card = this._host.choosing();
    if (card === null) return;
    const only = this._only ?? undefined;
    this._hiddenMatchesStorage = this._host.kept(
      DeviceChoices.rememberFilter(
        card,
        this.hiddenCalendars,
        this._startHidden(),
        only,
        undefined,
        pressed,
      ),
    );
  }

  /**
   * Shows what Only shows on this device, or everyone for null, remembers it there and tells every
   * other card with this configuration (backlog item 823). The chips' own choices stay as they
   * are, for when it shows everyone again. Nothing while the card is edited.
   *
   * @param key - A chip's key, Not assigned's, or null for everyone
   * @param said - Whether the picker's status says what it shows now, after a press there
   */
  setOnly(key: string | null, said = false): void {
    if (this._host.isBeingEdited() || !this.wantsOnly) return;
    if (key === this._only) return;
    this._only = key;
    if (said) this._status = this._shownNow();
    this._remember();
    this._announceHiddenCalendars([...this.hiddenCalendars], this._hiddenMatchesStorage);
    Logger.debug(key === null ? 'Showed everyone' : `Showed only ${key}`);
    this._onlyChanged();
  }

  /**
   * What the status regions say of what the filter shows now: "Only Anna shown.", else who is
   * hidden, by anyone at this device or by the configuration, else "Everyone shown."
   */
  private _shownNow(): string {
    const translations = Localize.getTranslations(this._host.effectiveLanguage());
    const legend = this.filterLegend();
    if (!legend) return '';
    const name = Legend.onlyChosenName(legend);
    if (name !== undefined) return translations.onlyStatus.replace('{name}', () => name);
    return Legend.filterState(legend) ?? translations.everyoneShown;
  }

  /**
   * Why a day whose events the filter hides is empty (backlog item 782): every calendar is hidden,
   * else whom Only shows, else who is hidden.
   *
   * @returns The words, or undefined where the filter hides nothing by name
   */
  emptiedText(): string | undefined {
    if (this.hidesEveryCalendar) {
      return Localize.getTranslations(this._host.effectiveLanguage()).calendarsHidden;
    }
    const legend = this.filterLegend();
    return legend && Legend.filterState(legend);
  }

  /** Redraws for a change of Only, which changes what search and every surface show. */
  private _onlyChanged(): void {
    this._host.searchSession()?.visibilityChanged();
    this._host.requestUpdate();
  }

  /**
   * Takes up what Only shows from another card or tab with this configuration.
   *
   * @param only - What it shows there, or null for everyone
   */
  private _adoptOnly(only: string | null): void {
    if (only === this._only) return;
    this._only = only;
    this._status = '';
    this._onlyChanged();
  }

  /**
   * Tells every other card with this configuration which calendars it hides now. They share
   * the remembered set, and take this one up at once (`handleLegendChanged`).
   *
   * @param hidden - Entity ids of the calendars hidden now
   * @param stored - Whether `localStorage` took the change
   */
  private _announceHiddenCalendars(hidden: string[], stored: boolean): void {
    const card = this._host.choosing();
    if (card === null) return;
    const change: Legend.LegendChange = {
      fingerprint: card.key,
      hidden,
      only: this._only,
      stored,
      source: this._host.element(),
    };
    window.dispatchEvent(new CustomEvent(Legend.LEGEND_CHANGED_EVENT, { detail: change }));
  }

  /**
   * Under `legend: chips`, scrolls the chips in a strip when they do not all fit in the heading
   * row but three of them do, folds them into the filter button below that, and, after a resize,
   * draws them again once they fit.
   *
   * Reads the chips the last render drew, laid out: their natural width against the room the
   * month, which keeps the room of its widest name in full, and the arrows leave them
   * (`_legendChipsRoom`), and the first three chips' widths (`ToolbarFold.chipStripPlan`). Chips
   * that fit are drawn as they always were. Chips that overflow while three complete ones fit
   * the strip scroll in it, beside the filter button (`chip-strip.ts`), for what they were drawn
   * with. Below that, the card remembers what they were drawn with and the card width from
   * which they would fit, or scroll, by a small margin, and draws exactly the `menu` layout
   * instead until the card is that wide, or the calendars, their names, the language, the view,
   * the fonts, the navigation or the title size change. Then the chips are drawn again and
   * measured again. An unfold that still does not fit folds again from a wider width, so the two
   * cannot alternate. The strip reads the same numbers whichever form is drawn, so it cannot
   * alternate with the chips either. Never a part of the chips without a strip, so the card never
   * shows a filter that seems to list every calendar and does not.
   *
   * After a render (`updated`) this only folds, at the width the legend was last judged at,
   * and before anything is painted, so a card that cannot fit its chips never shows them cut
   * off. Anything a width change decides waits for the pass a frame after the resize
   * (`scheduleLegendFit`): a fold or an unfold changes the card's height, which must not
   * happen while the browser is delivering resize observations.
   *
   * Only ever reads layout that exists. Without it — a card not laid out yet, a section folded
   * away, or a test environment with no layout engine — every box is empty, and nothing is
   * concluded.
   *
   * @param mayUnfold - Whether the card width may move, which can draw the chips again
   */
  syncLegendFit(mayUnfold = true): void {
    if (!this._host.isConnected() || !this._wantsLegendChips) return;
    this._host.watchToolbarFonts();

    // In the card's own pixels: at full size it is first judged while its window still grows, when
    // the row's padding would leave the chips no room.
    const widthOf = RowFit.widthsIn(this._host.element());
    const cardWidth = widthOf(this._host.element());
    if (cardWidth <= 0) return;
    // The To-dos view draws no chips, only the filter's button (backlog item 708): they are judged
    // on the calendar's heading row alone, a frame after the card returns to it (`_showTodos`).
    if (this._host.showsTodos()) return;
    if (mayUnfold || this._legendWidthPx === null) {
      this._legendWidthPx = cardWidth;
    } else if (Math.abs(cardWidth - this._legendWidthPx) > 0.5) {
      // A width the legend has not been judged at is a resize, and this render may be running
      // inside the browser's delivery of it: the pass a frame later decides.
      this.scheduleLegendFit();
      return;
    }

    const lane = this._host
      .renderRoot()
      .querySelector<HTMLElement>('.toolbar-legend:not([data-motion])');
    const chips = lane?.querySelector<HTMLElement>('.legend-chips');
    if (!lane || !chips) {
      // Folded: draw the chips again if the card is now wide enough for them.
      const drawnFolded = this._host.renderRoot().querySelector('.legend-button') !== null;
      if (mayUnfold && drawnFolded && this.filterLegend()?.folded === false) {
        this._legendUnfoldedAtPx = cardWidth;
        this._host.requestUpdate();
      }
      return;
    }

    const needed = widthOf(chips);
    const available = this._legendChipsRoom(lane, widthOf);
    if (needed <= 0 || available === null) {
      return;
    }
    this._judgeModeName(lane, widthOf, needed, available);
    // A strip's room is read off the strip, whose gaps are wider; the plan reasons from the room
    // chips that fit have, so it reads the same whichever form is drawn.
    const scrolling = lane.classList.contains('scrolls');
    const fitRoom = scrolling ? ToolbarFold.fitRoomFromStrip(available) : available;
    if (!scrolling && needed <= fitRoom + 0.5) {
      // Chips that fit, drawn as they always were: nothing else is read.
      this._legendUnfoldedAtPx = null;
      return;
    }
    const plan = ToolbarFold.chipStripPlan({
      neededPx: needed,
      fitRoomPx: fitRoom,
      firstChipsPx: [...chips.children].slice(0, 3).map(widthOf),
      chipGapPx: computedPx(getComputedStyle(chips).columnGap),
    });
    if (plan.mode === 'scroll' && scrolling) {
      // A strip drawn for these chips and still right: nothing to change, nothing more to read.
      this._legendUnfoldedAtPx = null;
      return;
    }

    const legend = this.filterLegend();
    if (!legend) return;
    const signature = this.legendSignature(Legend.legendItems(legend));

    if (plan.mode !== 'fold') {
      this._legendUnfoldedAtPx = null;
      const strip = plan.mode === 'scroll' ? signature : null;
      if (this._legendStrip !== strip) {
        this._legendStrip = strip;
        Logger.debug(
          strip ? `Legend chips need ${Math.ceil(needed)}px; they scroll` : 'Legend chips fit',
        );
        this._host.requestUpdate();
      }
      return;
    }

    const fitsFrom = Math.ceil(cardWidth + plan.shortPx) + Constants.UI.LEGEND_UNFOLD_MARGIN;
    this._legendWidthPx = cardWidth;
    this.legendFold = {
      signature,
      unfoldAtPx: Math.max(fitsFrom, (this._legendUnfoldedAtPx ?? 0) + 1),
    };
    this._legendUnfoldedAtPx = null;
    Logger.debug(
      `Legend chips need ${Math.ceil(needed)}px of ${Math.floor(fitRoom)}px; folded until ` +
        `${this.legendFold.unfoldAtPx}px`,
    );
    this._host.requestUpdate();
  }

  /**
   * Leaves a mode button whose name yields its pictogram, where all the chips need the room its name
   * would take.
   *
   * @param lane - The chips' box
   * @param widthOf - Reads a width in the card's own pixels
   * @param needed - What the chips take
   * @param available - What they have beside the pictogram, whichever is drawn
   */
  private _judgeModeName(
    lane: HTMLElement,
    widthOf: (part: Element) => number,
    needed: number,
    available: number,
  ): void {
    if (!this._host.modeYields()) return;
    const more = modeButtonPx(lane, 'full', widthOf) - modeButtonPx(lane, 'icon', widthOf);
    const room = lane.classList.contains('scrolls')
      ? ToolbarFold.fitRoomFromStrip(available)
      : available;
    const tight = needed > room - more + 0.5 ? this._chipsSignature : null;
    if (tight === this._pictogramFor) return;
    this._pictogramFor = tight;
    this._host.requestUpdate();
  }

  /**
   * The room the heading row leaves the legend's chips, in CSS pixels, in the form drawn: the row
   * less every month in full, which the month keeps the room of while the chips show, the mode
   * button, drawn in full beside them or, where its name yields to them, as its pictogram, the way
   * back before it, and the arrows, with a gap on either side of the chips, and less the chips' box's own padding, which
   * its negative margins give back, all of it but a strip's end gutter. Read from the month's hidden copy and the arrows' group rather than from
   * the chips' box, which never shrinks below nothing: a month and arrows that already overflow
   * the row would otherwise read as no room at all, and say nothing about how much wider the card
   * must be. The same answer whichever layout is drawn. Negative while they overflow.
   *
   * @param lane - The chips' box
   * @param widthOf - Reads a width in the card's own pixels
   * @returns The room, or null without layout
   */
  private _legendChipsRoom(lane: HTMLElement, widthOf: (part: Element) => number): number | null {
    const row = lane.parentElement;
    const probes = row?.querySelectorAll<HTMLElement>('.toolbar-month-probe') ?? [];
    // An opened day's name takes its short form before they fold.
    const probe = probes[this._host.dayIsOpen() ? probes.length - 1 : 0];
    if (!row || !probe) return null;
    const rowWidth = widthOf(row);
    const month = widthOf(probe);
    if (rowWidth <= 0 || month <= 0) return null;

    const rowStyle = getComputedStyle(row);
    const laneStyle = getComputedStyle(lane);
    const modes = row.querySelector<HTMLElement>('.mode-button');
    const navigation = row.querySelector<HTMLElement>('.date-navigation');
    const back = row.querySelector<HTMLElement>('.toolbar-heading-end > .day-way-back');
    // The month's own margin pulls it back over the row's padding, as drawn.
    const monthBox = row.querySelector<HTMLElement>('.toolbar-month');
    const monthMargin = monthBox ? computedPx(getComputedStyle(monthBox).marginInlineStart) : 0;
    return (
      rowWidth -
      computedPx(rowStyle.paddingLeft) -
      computedPx(rowStyle.paddingRight) -
      (month + monthMargin) -
      (navigation ? widthOf(navigation) : 0) -
      (modes
        ? (this._host.modeYields() ? modeButtonPx(lane, 'icon', widthOf) : widthOf(modes)) +
          (navigation ? 8 : 0)
        : 0) -
      (back ? widthOf(back) + computedPx(getComputedStyle(back).marginInlineEnd) : 0) -
      2 * computedPx(rowStyle.columnGap) -
      computedPx(laneStyle.paddingLeft) -
      computedPx(laneStyle.paddingRight) -
      // A strip's line in forced colors takes its width from the padding beside it, so the two
      // together read the same whether it is drawn or not.
      computedPx(laneStyle.borderLeftWidth) -
      computedPx(laneStyle.borderRightWidth) -
      computedPx(laneStyle.marginLeft) -
      computedPx(laneStyle.marginRight)
    );
  }

  /**
   * Runs `syncLegendFit` in the next frame, once per frame, for a card whose width moved.
   */
  scheduleLegendFit(): void {
    if (!this._wantsLegendChips || this._legendFitRaf !== null) return;
    this._legendFitRaf = requestAnimationFrame(() => {
      this._legendFitRaf = null;
      this.syncLegendFit();
    });
  }

  /**
   * Forgets the chip the filter's button took focus from once focus moves on from the button, so
   * focus that comes back to it before a render unfolds the chips to the first chip. A button the
   * render removes moves focus nowhere, so it keeps the chip (backlog item 670).
   *
   * @param event - The focus leaving an element in the card
   */
  readonly forgetFoldedChip = (event: FocusEvent): void => {
    const from = event.composedPath()[0];
    if (
      event.relatedTarget !== null &&
      from instanceof HTMLElement &&
      from.classList.contains('legend-button')
    ) {
      this._chipFoldedFrom = null;
    }
  };

  /** Notes what of the legend holds focus as a render begins, for `handFocusFromChips` after it. */
  noteLegendFocus(): void {
    this._chipFocusBefore = this._focusedLegendPart();
  }

  /**
   * The part of the legend holding focus: a chip, by its calendar's id, a control of a menu row, by
   * the row's and which of the row's it is, or the filter's button. A button that shows everyone and
   * goes with the press, Only's × or the emptied days' Show all, reads as the filter's button, which
   * takes its focus.
   * Focus anywhere else forgets which chip the button took focus from.
   *
   * @returns The part, or null where focus is elsewhere
   */
  private _focusedLegendPart(): LegendPart | null {
    const active = this._host.focusedInCard();
    if (active instanceof HTMLElement && active.classList.contains('legend-chip')) {
      return { chip: active.dataset.calendar ?? '' };
    }
    if (active?.matches('.legend-button')) return 'button';
    this._chipFoldedFrom = null;
    if (active?.closest('dialog.legend-menu')) {
      return { row: menuRowKey(active), control: active.classList[0] ?? '' };
    }
    return active?.matches('.legend-only-clear, .calendars-hidden-show') ? 'button' : null;
  }

  /**
   * Hands focus on where the render just made took the part of the legend that held it, so a
   * keyboard is never dropped at the start of the page (backlog item 670). Focus that survived the
   * render is left alone. Otherwise it goes, in this order, to:
   *
   * - in an open menu, the same control of the same row, that row's checkbox, the first checkbox,
   *   or the menu itself
   * - the filter's button, for what held it as one, also where it is drawn again elsewhere, as the
   *   To-dos view's is (backlog item 708)
   * - the chip that held it, or the one the button took it from as the chips folded, else the first
   * - the filter's button, which the chips folded into
   * - the row's next control, else the card itself, where the whole filter went
   */
  handFocusFromChips(): void {
    const before = this._chipFocusBefore;
    this._chipFocusBefore = null;
    if (before === null) return;
    const root = this._host.renderRoot();
    const card = root.querySelector<HTMLElement>('ha-card');
    const active = this._host.focusedInCard();
    if (active !== null && active !== card) return;

    const focus = (target: HTMLElement): void => target.focus({ preventScroll: true });
    const menu = root.querySelector<HTMLDialogElement>('dialog.legend-menu[open]');
    if (typeof before === 'object' && 'row' in before && menu) {
      const controls = [...menu.querySelectorAll<HTMLElement>('input, button')];
      const own = controls.filter((control) => menuRowKey(control) === before.row);
      focus(
        own.find((control) => control.classList.contains(before.control)) ??
          own[0] ??
          controls.find((control) => control.matches('.legend-menu-check')) ??
          menu,
      );
      return;
    }

    const button = root.querySelector<HTMLElement>('.legend-button');
    const chip = typeof before === 'object' && 'chip' in before ? before.chip : null;
    if (button && chip === null) {
      focus(button);
      return;
    }
    const chips = [
      ...root.querySelectorAll<HTMLElement>('.toolbar-legend:not([data-motion]) .legend-chip'),
    ];
    const from = chip ?? this._chipFoldedFrom;
    this._chipFoldedFrom = null;
    const next = chips.find((each) => each.dataset.calendar === from) ?? chips[0];
    if (next) {
      focus(next);
      return;
    }
    if (button) {
      this._chipFoldedFrom = chip;
      focus(button);
      return;
    }
    const control = root.querySelector<HTMLElement>(
      '.toolbar-start > button, .view-switcher-segment[aria-pressed="true"], .view-switcher-pill, .toolbar-end > button',
    );
    if (control) focus(control);
    else focusCard(card);
  }
}

/** A part of the legend that can hold focus. */
type LegendPart = { chip: string } | { row: string | undefined; control: string } | 'button';

/**
 * The row of the filter's menu a control is in, by the calendar, list or profile it is for.
 *
 * @param control - A checkbox or a button in the menu
 * @returns The row's key, or undefined for a control of no row, as Show all
 */
function menuRowKey(control: Element): string | undefined {
  const row = control.closest('.legend-menu-row, .legend-menu-only-row, .legend-menu-person-head');
  const keyed = row?.matches('[data-calendar], [data-person]')
    ? row
    : row?.querySelector('[data-calendar], [data-person]');
  return keyed?.getAttribute('data-calendar') ?? keyed?.getAttribute('data-person') ?? undefined;
}
