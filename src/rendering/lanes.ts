/**
 * What a lane looks like: its name, its label and its color, the header a list or column view
 * draws for it, and which of a day's events go into it.
 *
 * The card's alone. Which lanes there are is `utils/lanes.ts`, which the editor reads too; this
 * resolves labels and colors as an event row does, which reaches the card's formatting, so it
 * must never be imported from the editor (`check:bundle` refuses Day.js in `editor.js`).
 */

import { TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { DaySlot } from './activation';
import { drawAvatar, profileAvatar } from './avatar';
import * as Leaves from './leaves';
import { todoLeaves } from './todo-seam';
import * as Profiles from '../config/profiles';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import {
  type AvatarData,
  graphemes,
  initialsOf,
  lettersAreWide,
  lettersShare,
} from '../todos/avatar';
import type { TodoChrome } from '../todos/kit';
import { laneIsOnly, laneOwners } from '../todos/lane-owners';
import * as Localize from '../translations/localize';
import { calendarName } from '../utils/calendar-names';
import * as ColorMix from '../utils/color-mix';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as Helpers from '../utils/helpers';
import * as Lanes from '../utils/lanes';
import { todoListLabelParts } from '../utils/todos-loader';

/** The lists as `todos.js` names, colors and labels them, by id (`TodoChrome.lists`). */
export type LaneLists = ReadonlyMap<string, NonNullable<TodoChrome['lists']>[number]>;

/** A list lane's color before `todos.js` has colored its lists. */
const LIST_LANE_ACCENT = 'var(--secondary-text-color)';

/** The lane everybody without one of their own shares: several people, in no one's color. */
const OTHERS_ICON = 'mdi:account-group';

/** A lane as a layout draws it. */
export interface LaneHead {
  /** The lane's key (`Lanes.laneKey`). */
  readonly key: string;

  /** The calendars in the lane, in order. */
  readonly entityIds: ReadonlyArray<string>;

  /** The lane's `lane` value, else its calendar's name on this card. */
  readonly name: string;

  /**
   * Each part of the label of the lane's first entry with one to draw, as an event row draws it:
   * an entry whose label draws nothing, under `label_type: none`, leaves the header to the next.
   */
  readonly labels: ReadonlyArray<Types.ResolvedLabel>;

  /** The accent color of the lane's first entry: an icon label's, and its initials' circle. */
  readonly accent: string;

  /**
   * The avatar of the profile the lane is keyed by, which the header draws in place of a label,
   * and, where the lane holds that profile alone, its id, whose rows then leave their avatar to the
   * header (backlog item 821). Absent for a lane named by text; the lane the others share has one
   * that is no profile's.
   */
  readonly avatar?: { readonly data: AvatarData; readonly profile?: string };

  /** A lane named by text that profiles' calendars or lists share: its header draws its name alone. */
  readonly bare?: boolean;

  /** Whether a calendar here is another profile's than the one the header names. */
  readonly holdsOthers?: boolean;

  /**
   * Set where every calendar of the lane failed to load: what its header says after its name, and
   * whether an earlier load still says which of its days hold nothing (`LanesController.tellFailures`).
   */
  readonly failed?: {
    /** @param aloud - Whether a screen reader is told, which one of the lane's headers does */
    readonly note: (aloud: boolean) => TemplateResult;
    readonly known: boolean;
    /** Whether Grid only shades it, and the card's foot says it (`LanesController.settleNotes`). */
    readonly quiet?: boolean;
  };

  /**
   * The letters its header draws where it has no label or avatar: its name's initials in the
   * card's language, as its chip and its filter menu's row draw them ({@link laneInitials}).
   */
  readonly initials?: string;
}

/**
 * An entry, dressed as the event it would admit, so the card's own resolvers read that entry's
 * options rather than its calendar's first entry's.
 *
 * @param entry - An entry under `entities`
 * @returns The stand-in
 */
function admittedBy(entry: Types.EntityConfig): Types.CalendarEventData {
  return { _entityId: entry.entity, _matchedConfig: entry } as Types.CalendarEventData;
}

/**
 * The profile that heads a profile's lane: its own, or, where that is hidden from this viewer and
 * others share its lane, the first of those they see.
 *
 * @param key - The lane's key
 * @param config - Configuration resolved for the layout
 * @returns The profile, or undefined for a lane that is no profile's
 */
function headingProfile(key: string, config: Types.Config): Types.Profile | undefined {
  const own = Profiles.profileOfKey(key, config);
  if (own === undefined || !Profiles.isHiddenProfile(own, config)) return own;
  const owners = laneOwners(config, key);
  return config._profiles?.profiles.find(
    (profile) => owners.has(profile.id) && !Profiles.isHiddenProfile(profile, config),
  );
}

/**
 * Whether a lane holds a calendar of another profile than the one heading it, as where a profile with
 * lists alone has others in its lane: what fails there is not the heading profile's.
 *
 * @param lane - The lane
 * @param config - Configuration resolved for the layout
 * @returns True where one is; false for a lane no profile heads
 */
function holdsOthers(lane: Lanes.Lane, config: Types.Config): boolean {
  const heading = headingProfile(lane.key, config);
  if (heading === undefined) return false;
  const own = lane.entries.filter((entry) => entry._ownerId === heading.id);
  return lane.entityIds.some((id) => !own.some((entry) => entry.entity === id));
}

/**
 * The name of a profile's lane: that of the profile heading it (`config/profiles.ts` ›
 * `profileNameOn`).
 *
 * @param key - The lane's key
 * @param config - Configuration resolved for the layout
 * @param hass - Home Assistant, for a person's name
 * @returns The name, or undefined for a lane that is no identity's
 */
function identityLaneName(
  key: string,
  config: Types.Config,
  hass?: Types.Hass | null,
): string | undefined {
  const profile = headingProfile(key, config);
  return profile && Profiles.profileNameOn(profile, config, hass);
}

/**
 * Whether a profile draws its avatar ahead of none of its calendars and lists, every one of them
 * writing `show_avatar: false`, as an older card's migrate does for each that drew none
 * (`config/migrate.ts`). Its lane's header then keeps the label or initial it drew before.
 *
 * @param profile - The profile's id
 * @param config - Configuration resolved for the layout
 * @returns True where the profile has a calendar or list and each turns its avatar off
 */
function avatarOffEverywhere(profile: string, config: Types.Config): boolean {
  const flags: Array<boolean | undefined> = [];
  for (const entry of Array.isArray(config.entities) ? config.entities : []) {
    if (typeof entry !== 'string' && entry._ownerId === profile) flags.push(entry.show_avatar);
  }
  for (const list of Array.isArray(config.todo_lists) ? config.todo_lists : []) {
    if (typeof list !== 'object' || list === null) continue;
    const { entity, show_avatar } = list as { entity?: unknown; show_avatar?: unknown };
    if (typeof entity === 'string' && config._profiles?.lists[entity]?.owner === profile) {
      flags.push(show_avatar === false ? false : undefined);
    }
  }
  return flags.length > 0 && flags.every((flag) => flag === false);
}

/**
 * The one profile a lane named in free text holds, which heads it as its own lane does (A12): a
 * lane that one profile has carries its avatar, and only a lane several share is named alone.
 *
 * @param key - The lane's key
 * @param config - Configuration resolved for the layout
 * @returns The profile, where exactly one holds the lane
 */
function soleHolder(key: string, config: Types.Config): Types.Profile | undefined {
  if (Profiles.isProfileUnit(key)) return undefined;
  const owners = [...laneOwners(config, key)];
  return owners.length === 1
    ? config._profiles?.profiles.find((profile) => profile.id === owners[0])
    : undefined;
}

/**
 * Whether a lane named in free text is shared, so its header names it alone (A12).
 *
 * @param key - The lane's key
 * @param config - Configuration resolved for the layout
 * @returns True where two or more profiles hold it
 */
function sharedByName(key: string, config: Types.Config): boolean {
  return !Profiles.isProfileUnit(key) && laneOwners(config, key).size > 1;
}

/**
 * The avatar a lane's header draws: that of the profile heading it, whose own lane it is or which
 * other profiles share it with (backlog item 821, A12). Its rows leave theirs to the header only where
 * the lane holds that one profile alone; in a lane several profiles share, each row keeps its own.
 * A lane named by text draws no avatar.
 *
 * @param lane - The lane
 * @param config - Configuration resolved for the layout
 * @param hass - Home Assistant, for a person's picture
 * @param language - The language the card is drawn in, which its initials are spelled in
 * @returns The avatar, and the profile whose rows leave theirs out, or undefined
 */
function laneAvatar(
  lane: Lanes.Lane,
  config: Types.Config,
  hass: Types.Hass | null | undefined,
  language: string | undefined,
): LaneHead['avatar'] {
  const profile = headingProfile(lane.key, config) ?? soleHolder(lane.key, config);
  if (profile === undefined || avatarOffEverywhere(profile.id, config)) return undefined;
  const data = profileAvatar(profile, config, hass, language);
  if (data === undefined) return undefined;
  const alone = laneIsOnly(config, lane.key, profile.id);
  return { data, ...(alone && { profile: profile.id }) };
}

/** The avatar of the lane the others share, which its header and the menu that chooses draw. */
const othersAvatar = (name: string): AvatarData => ({
  shape: { kind: 'icon', icon: OTHERS_ICON },
  name,
});

/**
 * The same as the menu draws it ahead of the lane's name.
 *
 * @param name - The lane's name
 * @returns The avatar
 */
export const othersMark = (name: string): TemplateResult =>
  drawAvatar(othersAvatar(name), { className: 'lane-avatar' });

/**
 * Resolves the name, label and color of each lane. A lane of a list's own (backlog item 494) is
 * named as its lists name it, and takes the label of its first list with one and the color of its
 * first, as `todos.js` draws them; until it has, the lane draws its initials in a neutral circle.
 *
 * @param lanes - The lanes drawn, in order
 * @param config - Configuration resolved for the layout
 * @param hass - Home Assistant, for calendar names, person pictures and entity icons
 * @param lists - The lists as `todos.js` draws them, by id; none before it is here
 * @param language - The language the card is drawn in, which its chips spell initials in;
 *   unset, the configured one
 * @returns One head per lane
 */
export function laneHeads(
  lanes: ReadonlyArray<Lanes.Lane>,
  config: Types.Config,
  hass?: Types.Hass | null,
  lists?: LaneLists,
  language: string | undefined = config.language,
): LaneHead[] {
  if (lanes.length === 0) return [];
  const registryColors = EntityColors.entityColors();

  return lanes.map((lane) => {
    // Everybody left out shares it, so its avatar is nobody's, and each row keeps its own.
    if (lane.key === Lanes.OTHERS_LANE) {
      const name = Localize.getTranslations(language ?? 'en').othersLane;
      return {
        key: lane.key,
        entityIds: lane.entityIds,
        name,
        labels: [],
        accent: LIST_LANE_ACCENT,
        avatar: { data: othersAvatar(name) },
      };
    }
    if (lane.lists) {
      const drawn = lane.lists.map((id) => lists?.get(id));
      let labels: Types.ResolvedLabel[] = [];
      for (const list of drawn) {
        if (list?.label) labels = todoListLabelParts(list.label.members, list.label.entity, hass);
        if (labels.length > 0) break;
      }
      const accent = drawn[0]?.color ?? LIST_LANE_ACCENT;
      const avatar = laneAvatar(lane, config, hass, language);
      // Named by text and shared, as a lane of calendars below: its name alone (A12).
      const bare = sharedByName(lane.key, config);
      const name = identityLaneName(lane.key, config, hass) ?? lane.key;
      return {
        key: lane.key,
        entityIds: lane.entityIds,
        name,
        initials: laneInitials(name, language),
        labels: bare ? [] : labels,
        accent,
        ...(avatar !== undefined && { avatar }),
        ...(bare && { bare }),
      };
    }
    const first = lane.entries[0];
    const named = typeof first.lane === 'string' && first.lane.trim() !== '';
    let labels: Types.ResolvedLabel[] = [];
    for (const entry of lane.entries) {
      labels = EventUtils.resolveLabelParts(entry.entity, config, admittedBy(entry), hass).filter(
        (label) => Helpers.resolveLabelType(label.value, label.type) !== 'none',
      );
      if (labels.length > 0) break;
    }

    const accent = EventUtils.getEntityAccentColorWithOpacity(
      first.entity,
      config,
      undefined,
      admittedBy(first),
      registryColors,
      hass,
    );
    const avatar = laneAvatar(lane, config, hass, language);
    // A lane named by text that several profiles share: none of their marks speaks for the others.
    const bare = named && sharedByName(lane.key, config);
    const name =
      identityLaneName(lane.key, config, hass) ??
      (named ? lane.key : calendarName(first.entity, config, hass));
    return {
      key: lane.key,
      entityIds: lane.entityIds,
      name,
      initials: laneInitials(name, language),
      labels: bare ? [] : labels,
      accent,
      ...(avatar !== undefined && { avatar }),
      ...(bare && { bare }),
      ...(holdsOthers(lane, config) && { holdsOthers: true }),
    };
  });
}

/**
 * The custom properties a layout drawing lanes paints its lines with: the line between two lanes
 * (`lane_separator_*`), its color floored where `color-mix()` is unknown, as every rule's is.
 *
 * @param config - Configuration resolved for the layout
 * @returns The properties, for the element holding the lanes
 */
export function laneRuleProperties(config: Types.Config): Record<string, string> {
  // Where to-dos stand on the days, the lane's room does arithmetic with the width, which a blank
  // one would make invalid; it draws nothing, as `0px` does.
  const blank = config._todoDays !== undefined && config.lane_separator_width.trim() === '';
  return {
    '--calendar-card-lane-separator-width': blank ? '0px' : config.lane_separator_width,
    '--calendar-card-lane-separator-color': ColorMix.floorColor(config.lane_separator_color),
  };
}

/**
 * The lines a layout drawing lanes rules them with, as elements of their own laid over the grid:
 * the rail between the dates and the first lane, then a line between each two lanes, each the whole
 * way through rather than a piece per day. They are decoration, hidden from assistive technology
 * and from a press. Between lanes they follow `lane_separator_width`, and `0px` draws none; the
 * rail beside the dates is the frame the band and the days' rules hang on, so it is always drawn
 * where the layout has a place for it.
 *
 * @param count - The lanes drawn
 * @param config - Configuration resolved for the layout
 * @param place - Where the line before a lane goes, by the lane's place among those drawn, from 0;
 *   the rail is the line before the first; null for one the layout has no place for
 * @param over - Where the line goes that stands over the first lane, under what is drawn across them all
 * @returns The lines
 */
export function renderLaneRules(
  count: number,
  config: Types.Config,
  place: (index: number) => Record<string, string> | null,
  over?: Record<string, string>,
): TemplateResult[] {
  const ruled = !ViewConfig.isZeroLength(config.lane_separator_width);
  const lines: TemplateResult[] = [];
  for (let index = 0; index < count; index++) {
    const at = place(index);
    if (at === null || (index > 0 && !ruled)) continue;
    lines.push(
      html`<span
        class=${index === 0 ? 'lane-rail' : 'lane-rule'}
        aria-hidden="true"
        style=${styleMap(at)}
      ></span>`,
    );
  }
  if (over && ruled) {
    lines.push(html`<span class="lane-rule" aria-hidden="true" style=${styleMap(over)}></span>`);
  }
  return lines;
}

/**
 * The id a lane's header carries, by which each event in the lane names its lane to assistive
 * technology. One per place, the same on every day, so a header drawn once serves them all.
 *
 * @param index - The lane's place among the lanes drawn, from 0
 * @returns The id
 */
export function laneHeaderId(index: number): string {
  return `calendar-card-lane-${index}`;
}

/** What an event drawn in a lane needs of it: the header naming it, and the label it shows. */
export interface LaneOfEvent {
  /** The id of the lane's name in its header ({@link laneHeaderId}), which describes the event. */
  readonly id: string;

  /** The lane's name, which an event of the owner it names says itself. */
  readonly name: string;

  /**
   * The label the header shows where it shows one alone, and how it draws it, which an event in
   * the lane then leaves out rather than draw again under it. An event whose calendar has a label
   * of its own, such as a work calendar's icon in a person's lane, keeps it, and so does one
   * drawing the same value another way, as text where the header draws an icon.
   */
  readonly label?: { readonly value: string; readonly type: Helpers.LabelType };

  /** The profile whose avatar the header draws, whose rows here leave theirs out. */
  readonly avatarProfile?: string;
}

/**
 * What an event drawn in a lane needs of it ({@link LaneOfEvent}).
 *
 * @param head - The lane
 * @param index - Its place among the lanes drawn, from 0
 * @returns The lane, as its events read it
 */
export function laneOfEvent(head: LaneHead, index: number): LaneOfEvent {
  const [only] = head.labels;
  return {
    id: laneHeaderId(index),
    name: head.name,
    label:
      head.avatar === undefined && head.labels.length === 1
        ? { value: only.value, type: Helpers.resolveLabelType(only.value, only.type) }
        : undefined,
    ...(head.avatar?.profile !== undefined && { avatarProfile: head.avatar.profile }),
  };
}

/**
 * The letters for a lane with no label to draw: a circle in the lane's color with them inside
 * still tells the lanes apart where there is no room for the name. Its name's initials, by the rule
 * an avatar draws a name's by (`todos/avatar.ts` › `initialsOf`), so "Shifts & Bookings" reads
 * "SB" in its header as on its chip; a name with no letter in it, its first character.
 *
 * @param name - The lane's name
 * @param locale - The card's language, for upper case
 * @returns One or two letters, or the name's first character, upper-cased where the script has case
 */
export function laneInitials(name: string, locale?: string): string {
  const letters = initialsOf(name, locale);
  if (letters !== '') return letters;
  const [first = ''] = graphemes(name.trim());
  return first.toLocaleUpperCase();
}

/**
 * A lane's letters in a circle of its color; two letters of a wide script (Cyrillic, Han, Hangul,
 * …) take the smaller size an avatar's take, so they stay inside it.
 *
 * @param letters - The letters
 * @returns The circle
 */
function laneInitial(letters: string): TemplateResult {
  const wide = graphemes(letters).length > 1 && lettersAreWide(letters);
  // The stylesheet draws the letters at 1em, or 38/44em for a wide pair, in a circle 2.25 of the
  // header's ems across (styles/lanes.ts › .lane-initial). Letters whose ink would come too near its
  // edge (todos/avatar.ts › lettersShare) take a smaller size, and the circle keeps its own,
  // which is set in the letters' ems.
  const share = (100 * (wide ? 38 / 44 : 1)) / 2.25;
  const fits = lettersShare(letters, share);
  const em = (fits * 2.25) / 100;
  const across = `${(2.25 / em).toFixed(3)}em`;
  return html`<span
    class=${wide ? 'lane-initial lane-initial-wide' : 'lane-initial'}
    style=${
      fits < share ? `font-size: ${em.toFixed(3)}em; width: ${across}; height: ${across}` : nothing
    }
    >${letters}</span
  >`;
}

/**
 * What a lane's header leads with, for the eye: its profile's avatar, its label, or its initials in a
 * circle of its color where it has neither. A lane several profiles share by a name has none.
 *
 * @param head - The lane
 * @returns The mark, or nothing
 */
export function laneMark(head: LaneHead): unknown {
  if (head.avatar !== undefined) {
    return drawAvatar(head.avatar.data, { className: 'lane-avatar' });
  }
  const labels = head.labels.flatMap((label) => {
    const drawn = Leaves.renderLabel(label.value, label.iconColor, label.type, '', label.person);
    return drawn === nothing ? [] : [drawn];
  });
  if (labels.length > 0) return labels;
  return head.bare ? nothing : laneInitial(head.initials ?? laneInitials(head.name));
}

/**
 * One lane's header in List and Columns: its mark, then its name. The mark is for the eye; the name
 * is what assistive technology reads, and each event in the lane is described by it.
 *
 * @param head - The lane
 * @param index - Its place among the lanes drawn, from 0
 * @param gridRow - The row it heads, where it stands at the start of a column view's lane row
 * @param slot - The day slot it carries, where a press on it must not reach a day it covers
 * @param again - Whether another header of the lane stands above it, over the row of days before
 * @returns The header
 */
export function renderLaneHeader(
  head: LaneHead,
  index: number,
  gridRow?: number,
  slot?: DaySlot,
  again = false,
): TemplateResult {
  const style = styleMap({
    '--calendar-card-lane-accent': head.accent,
    gridRow: gridRow === undefined ? undefined : String(gridRow),
  });
  if (head.failed) {
    return html`<div
      class="lane-header"
      data-lane=${head.key}
      .calendarCardDaySlot=${slot}
      style=${style}
    >
      <span class="lane-label" aria-hidden="true">${laneMark(head)}</span
      ><span class="lane-says"
        ><span class="lane-name" id=${laneHeaderId(index)}>${head.name}</span
        >${head.failed.note(!again)}</span
      >
    </div>`;
  }
  return html`<div
    class="lane-header"
    data-lane=${head.key}
    .calendarCardDaySlot=${slot}
    style=${style}
  >
    <span class="lane-label" aria-hidden="true">${laneMark(head)}</span
    ><span class="lane-name" id=${laneHeaderId(index)}>${head.name}</span>
  </div>`;
}

/**
 * One lane's header under a date in Grid, drawn on every day, so it carries no id: Grid's events name
 * their lane themselves.
 *
 * @param head - The lane
 * @param note - What is read out after its name: that it holds nothing, or nothing
 * @param overdue - Its lists' overdue count, beside its name, or nothing
 * @returns The header
 */
export function renderGridLaneHeader(
  head: LaneHead,
  note: TemplateResult | typeof nothing,
  overdue: unknown = nothing,
): TemplateResult {
  const mark = laneMark(head);
  const beside = overdue === nothing ? note : html`${overdue}${note}`;
  return html`<div
    class=${mark === nothing ? 'lane-header lane-unmarked' : 'lane-header'}
    data-lane=${head.key}
    style=${styleMap({ '--calendar-card-lane-accent': head.accent })}
  >
    ${mark === nothing ? nothing : html`<span class="lane-label" aria-hidden="true">${mark}</span>`}
    <span class="lane-name" dir="auto">${head.name}</span>${beside}
  </div>`;
}

/**
 * The class of a lane's part of a day, which is shaded where what it would hold is not known: its
 * calendar failed, and no earlier load says. Its to-dos are drawn above the shade.
 *
 * @param head - The lane
 * @param events - Its events that day
 * @returns The class
 */
export function laneCellClass(head: LaneHead, events: ReadonlyArray<unknown>): string {
  return head.failed && !head.failed.known && events.length === 0
    ? 'lane-cell lane-untold'
    : 'lane-cell';
}

/** One day's events, divided among the lanes drawn. */
export interface LaneEvents {
  /** Each lane's events, in the order the day lists them, one list per lane drawn. */
  readonly lanes: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>;

  /**
   * What belongs to no lane drawn: a day's "No events" notice, drawn across the lanes. An event
   * whose lane is not drawn, which the filters that hide a lane never leave behind, is drawn
   * there too rather than lost.
   */
  readonly rest: ReadonlyArray<Types.CalendarEventData>;
}

/**
 * Whether a day holds something without a lane, drawn across them all: events, or to-dos.
 *
 * @param day - The day
 * @param rest - Its events in no lane ({@link eventsByLane})
 * @param keys - The lanes drawn, by key
 * @returns True where it does; the "No events" notice alone is none
 */
export const holdsShared = (
  day: Types.EventsByDay,
  rest: ReadonlyArray<Types.CalendarEventData>,
  keys: ReadonlyArray<string>,
): boolean =>
  keys.length > 0 &&
  (rest.some((event) => !event._isEmptyDay) ||
    todoLeaves(day.todos)?.inLane(day.todos, '', keys) === true);

/**
 * Divides a day's events among the lanes drawn, each event into the lane of the entry that
 * admitted it, keeping the day's order within each lane.
 *
 * @param events - The day's events, as grouping ordered them
 * @param heads - The lanes drawn, in order
 * @param config - The configuration drawn
 * @returns The events of each lane, and what belongs to none
 */
export function eventsByLane(
  events: ReadonlyArray<Types.CalendarEventData>,
  heads: ReadonlyArray<Pick<LaneHead, 'key'>>,
  config: Pick<Types.Config, '_shown'>,
): LaneEvents {
  const place = new Map(heads.map((head, index) => [head.key, index]));
  const lanes: Types.CalendarEventData[][] = heads.map(() => []);
  const rest: Types.CalendarEventData[] = [];

  for (const event of events) {
    const index = event._isEmptyDay ? undefined : place.get(Lanes.eventLaneKey(event, config));
    if (index === undefined) rest.push(event);
    else lanes[index].push(event);
  }

  return { lanes, rest };
}
