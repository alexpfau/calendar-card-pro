/**
 * Card-level schema assembly.
 */

import { mdiButtonCursor } from '@mdi/js';

import { ACTION_OPTIONS } from './actions';
import * as Config from '../../../config/config';
import { modesOf } from '../../../config/v8/layouts';
import type { Layout, Mode } from '../../../config/v8/types';
import { TODO_SORT_ORDERS } from '../../../todos/config';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../../../todos/sidebar-width';
import type { HaFormSchema } from '../ha-form';
import type { SchemaCtx, SubformDef } from '../panels';
import { blockScope, bool, color, multiSelect, options, select, text } from './common';
import { YEAR_KEY, narrowDraws } from '../layout-lines';
import { LEGEND_EDITOR_VALUES } from '../normalize';
import { switcherValues, todoOnly, todosApply, todosMixed } from '../todos';
import { NARROW_KEY, SAME_START, narrowFormBlock } from '../value';
import { modeOptions, startOptions, startSelect } from './layout';
import { yearSchema } from './year';

/** The leading icon of each toolbar button's panel: one icon for every button, not its own. */
export const TOOLBAR_BUTTON_ICON = mdiButtonCursor;

/**
 * Where the toolbar's own buttons are written, and the path their fields' strings are filed
 * under: `toolbar.buttons.icon` and the rest.
 */
export const TOOLBAR_BUTTON_PATH: ReadonlyArray<string> = ['toolbar', 'buttons'];

/** What a button the editor adds holds: an icon, so the card draws it at once. */
export const NEW_TOOLBAR_BUTTON: Readonly<Record<string, unknown>> = {
  icon: 'mdi:gesture-tap-button',
};

/**
 * One toolbar button's fields, in the order a button is read: what it shows, what it is called,
 * what it acts on, and what a press does. The action offers what the card's own `tap_action`
 * offers, its own actions first, `back` among them, then Home Assistant's.
 *
 * @returns The fields, each in a form of its own per button
 */
export function buildToolbarButtonSchema(): HaFormSchema[] {
  return [
    { name: 'icon', required: true, selector: { icon: {} } },
    text('name'),
    { name: 'entity', selector: { entity: {} } },
    { name: 'tap_action', selector: { ui_action: { actions: ACTION_OPTIONS } } },
  ];
}

/**
 * The schemas the Card & Header panel renders outside its own form: a button's fields, drawn in
 * each button's panel (`_renderToolbarButtons`) under the heading the page registry names.
 * Declared whether or not the toolbar is shown, as the calendars' fields are, so the gate sees
 * them for every card; the editor draws them only while it is.
 *
 * @param _ctx - Schema context, unused
 * @returns The buttons' sub-form
 */
export function cardSubforms(_ctx: SchemaCtx): SubformDef[] {
  return [{ path: TOOLBAR_BUTTON_PATH, schema: buildToolbarButtonSchema() }];
}

/** How the to-do sidebar starts where it fits (`todos.sidebar`). */
export const TODO_SIDEBAR_VALUES = ['auto', 'open', 'closed'] as const;

/** The mode the to-do sidebar starts in (`todos.sidebar_mode`). */
export const TODO_SIDEBAR_MODE_VALUES = ['lists', 'today'] as const;

/** Where the To-dos view is offered (`todos.view_in`). */
export const TODO_VIEW_VALUES = ['card', 'full_size'] as const;

/** The sidebar's and the rail's sizes (`todos.sidebar_density`, backlog item 605). */
export const TODO_SIDEBAR_DENSITY_VALUES = ['default', 'compact'] as const;

/** The modes of a layout a narrow card can open in. */
export const NARROW_MODES: Readonly<Record<string, ReadonlyArray<Mode>>> = {
  agenda: modesOf('agenda'),
  grid: modesOf('time_grid'),
  month: modesOf('month'),
  year: modesOf('year'),
};

/**
 * What a narrow card opens in: the layout; once one is picked, its mode there, and the width a card is narrow below.
 *
 * @param ctx - Schema context
 * @param mixed - Whether To-dos is one of the starts
 * @returns The block's fields
 */
export function narrowSchema({ config, language }: SchemaCtx, mixed: boolean): HaFormSchema[] {
  const { view, mode: written } = narrowFormBlock(config);
  // A mode this card would not draw is no choice, unless it is the one written.
  const modes = NARROW_MODES[String(view)]?.filter(
    (mode) => mode === written || narrowDraws(config as unknown as Record<string, unknown>, mode),
  );
  return [
    startSelect('view', [
      ...options(language, `${NARROW_KEY}.view`, [SAME_START]),
      ...startOptions(language, mixed),
    ]),
    ...(modes
      ? [
          startSelect('mode', [
            ...options(language, `${NARROW_KEY}.mode`, [SAME_START]),
            ...modeOptions(
              language,
              view === 'grid' ? 'time_grid' : (view as Layout),
              modes,
              `${NARROW_KEY}.mode`,
            ),
          ]),
        ]
      : []),
    ...(view === SAME_START
      ? []
      : [
          {
            name: 'below',
            selector: {
              number: { min: 1, step: 1, mode: 'box' as const, unit_of_measurement: 'px' },
            },
          },
        ]),
  ];
}

/**
 * Builds the Card & Header panel schema: the title and the card's own background, Now & Next, then
 * the toolbar's switches, the first of which turns the whole toolbar on or off; only while it is on
 * are the rest offered, in the order the toolbar is read, and the layouts the Layout Switcher
 * offers only while it is on too.
 *
 * On a card with to-do lists it builds the To-dos page's settings too, under `todos:`, and the
 * toolbar's sidebar button (spec §18.3, §18.4): what acts beside a calendar only on a card that
 * has one, and on a card with lists and no calendar none of the toolbar's controls that act on
 * calendars. A card without lists builds exactly what it always did.
 *
 * @param ctx - Schema context
 * @returns The panel's schema
 */
export function buildCardSchema(ctx: SchemaCtx): HaFormSchema[] {
  const toolbar = Config.resolveToolbar(ctx.config);
  const lists = todosApply(ctx.config);
  const mixed = todosMixed(ctx.config);
  const calendars = !todoOnly(ctx.config);

  return [
    text('title'),
    text('title_font_size'),
    color('title_color'),
    color('background_color'),
    // Above the days, so a card of lists alone has none; how large they are only while they show.
    ...(calendars ? [bool('now_next')] : []),
    ...(calendars && ctx.config.now_next ? [text('now_next_font_size')] : []),
    blockScope('toolbar', [
      bool('show'),
      ...(toolbar.show
        ? [
            ...(lists ? [bool('todos')] : []),
            select(ctx.language, 'legend', LEGEND_EDITOR_VALUES, 'toolbar.legend'),
            bool('add_event'),
            ...(calendars ? [bool('view_switcher'), bool('mode_button')] : []),
            bool('reset'),
            bool('refresh'),
            // A card with lists alone searches its to-dos, so it has Search too.
            bool('search'),
            bool('overlay'),
            ...(calendars ? [bool('navigation')] : []),
            // Which layouts the switcher offers matters only while it is on; on a card with
            // to-do lists and a calendar, To-dos too, after the layouts.
            ...(calendars && toolbar.viewSwitcher
              ? [multiSelect(ctx.language, 'view_switcher_layouts', switcherValues(mixed), 'view')]
              : []),
            select(ctx.language, 'size', Config.TOOLBAR_SIZE_VALUES, 'toolbar.size'),
          ]
        : []),
    ]),
    // What the card opens in, which a card of lists alone has no choice of.
    ...(calendars
      ? [
          {
            ...startSelect('starting_layout', startOptions(ctx.language, mixed)),
            titleKey: 'view',
          },
        ]
      : []),
    ...(calendars
      ? [blockScope(NARROW_KEY, narrowSchema(ctx, mixed)), blockScope(YEAR_KEY, yearSchema(ctx))]
      : []),
    ...(lists
      ? [
          blockScope('todos', [
            ...(mixed
              ? [
                  select(ctx.language, 'sidebar', TODO_SIDEBAR_VALUES, 'todos.sidebar'),
                  select(
                    ctx.language,
                    'sidebar_mode',
                    TODO_SIDEBAR_MODE_VALUES,
                    'todos.sidebar_mode',
                  ),
                  bool('sidebar_list_switcher'),
                  {
                    name: 'sidebar_min_rows',
                    selector: { number: { min: 1, max: 10, step: 1, mode: 'box' as const } },
                  },
                  select(ctx.language, 'view_in', TODO_VIEW_VALUES, 'todos.view_in'),
                  bool('show_completed'),
                ]
              : []),
            select(ctx.language, 'default_sort', TODO_SORT_ORDERS, 'todos.default_sort'),
            bool('show_notes'),
            {
              name: 'all_min_rows',
              selector: { number: { min: 1, max: 10, step: 1, mode: 'box' as const } },
            },
            {
              name: 'sidebar_width',
              selector: {
                number: {
                  min: SIDEBAR_MIN_WIDTH,
                  max: SIDEBAR_MAX_WIDTH,
                  step: 1,
                  mode: 'box' as const,
                  unit_of_measurement: 'px',
                },
              },
            },
            // The sidebar's text and spacing, and the To-dos view's list rail's, which a card with
            // lists alone draws too; a to-do's own title and its row are the sidebar's alone.
            select(
              ctx.language,
              'sidebar_density',
              TODO_SIDEBAR_DENSITY_VALUES,
              'todos.sidebar_density',
            ),
            text('sidebar_list_name_font_size'),
            color('sidebar_list_name_color'),
            ...(mixed ? [text('sidebar_todo_font_size'), color('sidebar_todo_color')] : []),
            text('sidebar_secondary_font_size'),
            color('sidebar_secondary_color'),
            ...(mixed ? [text('sidebar_row_height')] : []),
            bool('allow_edit'),
            bool('allow_delete'),
          ]),
        ]
      : []),
  ];
}
