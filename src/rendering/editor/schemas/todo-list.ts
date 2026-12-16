/**
 * A to-do list's schema: what one list's page draws (spec §18.2). Its fields are members of the
 * list's entry in `todo_lists`, written through the list's own owner (`write-frames.ts`), never
 * the card's, and built only for a card with a list, so a card without lists meets none of them.
 */

import { bool, color, select, text } from './common';
import {
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SOURCE,
  LABEL_TYPE,
  VISIBILITY,
  entityConfigKeys,
  labelFamily,
  labelFamilyFor,
} from './entity';
import type { HaFormSchema } from '../ha-form';

/** The label path of a list's fields: `todo_list.name`. */
export const TODO_LIST_PATH: ReadonlyArray<string> = ['todo_list'];

/** Show on Calendar Days, the field a card with lists alone withholds. */
export const SHOW_IN_CALENDAR = 'todo_list:show_in_calendar';

/** Lane Name, the field a card whose layouts draw no lanes withholds (spec §5). */
export const LANE = 'todo_list:lane';

/**
 * Who Sees It: the list's own visibility conditions, which replace its calendar's (backlog item
 * 671). Drawn as Home Assistant's Visibility editor where it is defined, as a calendar's is.
 */
export const LIST_VISIBILITY = `todo_list:${VISIBILITY}`;

/** Calendar, the field a card with lists alone withholds (backlog item 481). */
export const LINK_CALENDAR = 'todo_list:link_calendar';

/**
 * Belongs To: whether the list follows a calendar, has a lane of its own, or neither (backlog item
 * 504). It stores nothing of its own: it is read off which of `link_calendar` and `lane` the entry
 * writes, and decides which of the two its page draws (`todoListSchemaFor`).
 */
export const LANE_MODE_NAME = 'lane_mode';

/** Belongs To's id, the field a card with lists alone withholds, as it does the calendar. */
export const LANE_MODE = `todo_list:${LANE_MODE_NAME}`;

/** Belongs To's choices, in the order offered: the preferred one first. */
export const LANE_MODES = ['calendar', 'own', 'none'] as const;

/** One of Belongs To's choices. */
export type LaneMode = (typeof LANE_MODES)[number];

/** The members Belongs To decides, which its Reset takes off. */
const LANE_MEMBERS: ReadonlyArray<string> = ['link_calendar', 'lane'];

/**
 * The strings a list's label fields are named by: a calendar's, which say the same of a list, but
 * for the icon source, whose helper names what a list without an icon keeps.
 */
const LABEL_TITLE_KEYS: Readonly<Record<string, string>> = {
  [LABEL_TYPE]: `entity.${LABEL_TYPE}`,
  [LABEL_ICON_SOURCE]: `todo_list.${LABEL_ICON_SOURCE}`,
  [LABEL_IMAGE_SOURCE]: `entity.${LABEL_IMAGE_SOURCE}`,
  label: 'entity.label',
  label_icon_color: 'entity.label_icon_color',
};

/**
 * A list's label fields, each named by {@link LABEL_TITLE_KEYS}.
 *
 * @param nodes - The fields
 * @returns The fields, titled
 */
function titled(nodes: ReadonlyArray<HaFormSchema>): HaFormSchema[] {
  return nodes.map((node) =>
    node.name in LABEL_TITLE_KEYS ? { ...node, titleKey: LABEL_TITLE_KEYS[node.name] } : node,
  );
}

/**
 * The members of a list's entry one of its fields answers for: its own name, but for Belongs To,
 * which stores nothing and decides `link_calendar` and `lane`, and the label's shape and sources,
 * which answer for the label as a calendar's do (`entityConfigKeys`).
 *
 * @param name - The field's name
 * @returns The members
 */
export function todoListConfigKeys(name: string): ReadonlyArray<string> {
  return name === LANE_MODE_NAME ? LANE_MEMBERS : entityConfigKeys(name);
}

/**
 * A list's fields: its name, then whom it belongs to, a calendar it follows or a lane of its own,
 * and that calendar or the lane's name; its color, then its label as a calendar's page offers one,
 * then whether it leaves the card while it holds no open to-do and whether its dated to-dos
 * appear on calendar days, then who sees it. The color is drawn as the editor's own color control
 * (`schemas/common.ts` › `color`).
 *
 * @param language - Effective language code, which names the dropdowns' options
 * @returns The schema, the label's value as plain text and both of Belongs To's fields until
 *   {@link todoListSchemaFor} narrows it
 */
export function buildTodoListSchema(language = 'en'): HaFormSchema[] {
  return [
    text('name'),
    // Before the color and the label, both of which a calendar fills where the list sets none.
    select(language, LANE_MODE_NAME, LANE_MODES, `todo_list.${LANE_MODE_NAME}`),
    // The element hands the picker the card's own calendars as `include_entities` as it draws it.
    { name: 'link_calendar', selector: { entity: { filter: { domain: 'calendar' } } } },
    text('lane'),
    color('color'),
    // Before its own label, as on a calendar's page: whether its profile's avatar leads it.
    bool('show_avatar'),
    ...titled(labelFamily(language)),
    // After the label: how large its to-dos draw on calendar days.
    { name: 'text_scale', selector: { number: { min: 0.1, step: 'any', mode: 'box' } } },
    bool('hide_when_empty'),
    bool('show_in_calendar'),
    { name: VISIBILITY, selector: { object: {} } },
  ];
}

/**
 * Which of Belongs To's fields a list's page draws: the calendar while it follows one, with the
 * lane's name too where the entry also writes a lane, which then takes the calendar's place; the
 * lane's name for a lane of its own; neither otherwise.
 *
 * @param mode - The list's choice
 * @param lane - The lane its entry writes, if any
 * @returns The fields' names
 */
export function laneFieldsFor(mode: LaneMode, lane: unknown): ReadonlyArray<string> {
  if (mode === 'calendar')
    return lane === undefined ? ['link_calendar'] : ['link_calendar', 'lane'];
  return mode === 'own' ? ['lane'] : [];
}

/**
 * A list's fields as its own label and Belongs To call for them: the label's shape, then what that
 * shape needs, as a calendar's page narrows its own (`entitySchemaFor`), and the calendar or the
 * lane's name its choice draws ({@link laneFieldsFor}).
 *
 * @param schema - The schema as declared ({@link buildTodoListSchema})
 * @param type - The shape the list's label holds
 * @param iconSource - Where an icon label comes from
 * @param imageSource - Where an image label comes from
 * @param lanes - Which of Belongs To's fields to keep; absent, both
 * @returns The schema this list draws
 */
export function todoListSchemaFor(
  schema: ReadonlyArray<HaFormSchema>,
  type: string,
  iconSource: string,
  imageSource: string,
  lanes?: ReadonlyArray<string>,
): HaFormSchema[] {
  const family = new Set(Object.keys(LABEL_TITLE_KEYS));
  let placed = false;
  return schema.flatMap((node) => {
    if (lanes !== undefined && LANE_MEMBERS.includes(node.name) && !lanes.includes(node.name)) {
      return [];
    }
    if (!family.has(node.name)) return [node];
    if (placed) return [];
    placed = true;
    return titled(labelFamilyFor(schema, type, iconSource, imageSource));
  });
}
