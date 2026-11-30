/**
 * A to-do list's schema: what one list's page draws (spec §18.2). Its fields are members of the
 * list's entry in `todo_lists`, written through the list's own owner (`write-frames.ts`), never
 * the card's, and built only for a card with a list, so a card without lists meets none of them.
 */

import { bool, color, text } from './common';
import {
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SOURCE,
  LABEL_TYPE,
  labelFamily,
  labelFamilyFor,
} from './entity';
import type { HaFormSchema } from '../ha-form';

/** The label path of a list's fields: `todo_list.name`. */
export const TODO_LIST_PATH: ReadonlyArray<string> = ['todo_list'];

/** Show on Calendar Days, the field a card with lists alone withholds. */
export const SHOW_IN_CALENDAR = 'todo_list:show_in_calendar';

/** Lane, the field a card whose layouts draw no lanes withholds (spec §5). */
export const LANE = 'todo_list:lane';

/** Linked Calendar, the field a card with lists alone withholds (backlog item 481). */
export const LINK_CALENDAR = 'todo_list:link_calendar';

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
 * A list's fields: its name, the calendar it is linked to, its color, then its label as a
 * calendar's page offers one, then
 * whether its dated to-dos appear on calendar days and the lane they are drawn in. The color is
 * drawn as the editor's own color control (`schemas/common.ts` › `color`).
 *
 * @param language - Effective language code, which names the dropdowns' options
 * @returns The schema, the label's value as plain text until {@link todoListSchemaFor} narrows it
 */
export function buildTodoListSchema(language = 'en'): HaFormSchema[] {
  return [
    text('name'),
    // Before the color and the label, both of which it fills where the list sets none.
    { name: 'link_calendar', selector: { entity: { filter: { domain: 'calendar' } } } },
    color('color'),
    ...titled(labelFamily(language)),
    bool('show_in_calendar'),
    text('lane'),
  ];
}

/**
 * A list's fields as its own label calls for them: the shape, then what that shape needs, as a
 * calendar's page narrows its own (`entitySchemaFor`).
 *
 * @param schema - The schema as declared ({@link buildTodoListSchema})
 * @param type - The shape the list's label holds
 * @param iconSource - Where an icon label comes from
 * @param imageSource - Where an image label comes from
 * @returns The schema this list draws
 */
export function todoListSchemaFor(
  schema: ReadonlyArray<HaFormSchema>,
  type: string,
  iconSource: string,
  imageSource: string,
): HaFormSchema[] {
  const family = new Set(Object.keys(LABEL_TITLE_KEYS));
  let placed = false;
  return schema.flatMap((node) => {
    if (!family.has(node.name)) return [node];
    if (placed) return [];
    placed = true;
    return titled(labelFamilyFor(schema, type, iconSource, imageSource));
  });
}
