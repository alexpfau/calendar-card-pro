/**
 * Action schema rows.
 */

import * as Config from '../../../config/config';
import {
  ADD_EVENT_ACTION,
  CARD_ACTION_VALUES,
  DAY_PANEL_ACTION,
  EVENT_DETAILS_ACTION,
  OPEN_DAY_ACTION,
} from '../../../config/constants';
import { RETURN_PARTS } from '../../../config/idle-return';
import { MINUTE_STEPS } from '../../../config/minute-step';
import { OVERLAY_SIZES } from '../../../config/overlay';
import type { Layout, Mode } from '../../../config/v8/types';
import * as Helpers from '../../../utils/helpers';
import { FULL_SIZE_KEY, fullSizeCounts, fullSizeToolbarConfig } from '../full-size';
import type { HaFormSchema } from '../ha-form';
import { RETURN_DEVICES, returnsAfter } from '../idle-return';
import { fullStart } from '../layout-lines';
import { LEGEND_EDITOR_VALUES } from '../normalize';
import type { SchemaCtx } from '../panels';
import * as Synthetic from '../synthetic';
import { switcherValues, todoOnly, todosApply, todosMixed } from '../todos';
import { CARD_TAP_ACTION, SAME_START, cardTapIsSet, fullSizeDayTakesTap } from '../value';
import { blockScope, bool, multiSelect, number, options, select } from './common';
import { agendaOptions, modeOptions, startOptions, startSelect } from './layout';

/**
 * Actions this card implements itself, which Home Assistant cannot know about.
 *
 * `expand` has been honored by `handleAction` since long before the editor was
 * schema-driven, but the v4 rebuild swapped a hand-written dropdown for HA's `ui_action`
 * selector and stopped offering it. The runtime kept working throughout, so this only
 * ever failed the people configuring the card through the UI. `refresh` loads the events
 * again now, as the toolbar's refresh button does. `add-event` opens Home Assistant's
 * new-event dialog on the day the press landed on. `reset` brings the card back to its
 * configuration on this device, as the toolbar's reset button does. `overlay` opens the card full
 * size over the dashboard, and `back` goes back to the page before this one.
 */
export const CARD_ACTIONS = CARD_ACTION_VALUES;

/**
 * Home Assistant's own action list, mirrored because there is no way to append to it.
 *
 * `hui-action-editor` resolves its list as `this.actions ?? DEFAULT_ACTIONS` — a
 * replacement, not a merge — so naming one card action means naming all of them. The cost
 * is that an action Home Assistant adds later will not appear until this list is updated;
 * the consolation is that it stays configurable in YAML meanwhile, which is exactly where
 * every card-specific action already sits.
 */
const HA_ACTIONS = [
  'more-info',
  'toggle',
  'navigate',
  'url',
  'perform-action',
  'assist',
  'none',
] as const;

/** Every action the tap and hold dropdowns offer, card-specific ones first. */
export const ACTION_OPTIONS: ReadonlyArray<string> = [...CARD_ACTIONS, ...HA_ACTIONS];

/**
 * Actions only an event takes, which Home Assistant cannot know about and the card's own
 * dropdowns do not offer: `details` opens the tapped event's dialog.
 */
export const EVENT_ACTIONS = [EVENT_DETAILS_ACTION] as const;

/**
 * Actions only a day takes: `open-day`, the default, opens the tapped day inside the card, and
 * `day-panel` lists it in the Day Panel.
 */
export const DAY_ACTIONS = [OPEN_DAY_ACTION, DAY_PANEL_ACTION] as const;

/**
 * Every action the card names itself in Home Assistant's dropdowns, which have no string for
 * them: the card's own, the event's own and the day's own. The label wrapper answers for exactly these, and
 * `check:i18n` roots their strings on this list, so an action leaving it takes its string's
 * reachability with it rather than leaving a translated name for an option nothing offers.
 */
export const LABELED_ACTIONS: ReadonlyArray<string> = [
  ...CARD_ACTIONS,
  ...EVENT_ACTIONS,
  ...DAY_ACTIONS,
  CARD_TAP_ACTION,
];

/**
 * Every action the event tap and hold dropdowns offer: the event's own first, then Home
 * Assistant's, which run with the tapped event's fields filled in.
 *
 * Home Assistant's selector rather than a plain dropdown, since an event now runs any of Home
 * Assistant's actions, and its selector is what shows each one's own keys (the URL, the
 * path, the action and its data) to fill in. `toggle` is left out: a calendar cannot be
 * toggled. The card's own actions are left out too, since on an event they are nothing.
 */
export const EVENT_ACTION_OPTIONS: ReadonlyArray<string> = [
  ...EVENT_ACTIONS,
  ...HA_ACTIONS.filter((action) => action !== 'toggle'),
];

/**
 * Every action the day tap dropdown offers: the day's own first, adding an event on it, then Home
 * Assistant's, which run with the tapped day's date and times filled in.
 *
 * Home Assistant's selector, as for an event, since it is what shows each action's own keys
 * (the URL, the path, the action and its data) to fill in. `toggle` is left out, as there: a
 * calendar cannot be toggled. The card's other own actions are left out too, since on a day they
 * are nothing (`dayActionKind`).
 */
export const DAY_ACTION_OPTIONS: ReadonlyArray<string> = [
  ...DAY_ACTIONS,
  ADD_EVENT_ACTION,
  ...HA_ACTIONS.filter((action) => action !== 'toggle'),
];

/** The same on a card whose own tap is set, which a day takes until it is given one. */
const DAY_ACTIONS_OR_CARD_TAP: ReadonlyArray<string> = [CARD_TAP_ACTION, ...DAY_ACTION_OPTIONS];

/**
 * What a day's tap can be, on the card or at full size.
 *
 * @param cardTaps - Whether a day left without one takes the tap of the card, or of full size
 * @returns The selector
 */
const dayTapSelector = (cardTaps: boolean): { ui_action: { actions: ReadonlyArray<string> } } => ({
  ui_action: { actions: cardTaps ? DAY_ACTIONS_OR_CARD_TAP : DAY_ACTION_OPTIONS },
});

/**
 * String key naming one card-specific action in the editor's own table.
 *
 * Home Assistant labels its own actions, so only the card's need a string here — which is
 * why this is keyed on the action rather than on the field. Both dropdowns resolve the
 * same key, because both offer the same action and it means the same thing in each.
 *
 * @param action - A card-specific action value
 * @returns The option-label key for that action
 */
export function cardActionLabelKey(action: string): string {
  return `card_action.option.${action}.label`;
}

/**
 * The full-size card's toolbar controls, under `overlay.toolbar`, while its toolbar is shown: the
 * card's own controls in the card's order, each named as the card's is, but Open Full Size, which
 * the full-size card never draws (`config/overlay.ts` › `withoutOverlayAction`), and its own
 * buttons, which stay YAML's.
 *
 * On a card with to-do lists, the Sidebar Button first, as Card & Header leads with the card's own;
 * on one with lists and no calendar, none of the controls that act on calendars, as Card & Header
 * builds none of the card's own (spec §18.4).
 *
 * @param language - Effective language code
 * @param switcher - Whether the full-size toolbar draws its layout switcher
 * @param todos - Whether the card has to-do lists and a calendar, so its switcher can offer To-dos
 * @param calendars - Whether the card has a calendar, or no list at all
 * @param lists - Whether the card has to-do lists, so its toolbar has a Sidebar Button
 * @returns The controls
 */
function fullSizeToolbarControls(
  language: string,
  switcher: boolean,
  todos: boolean,
  calendars: boolean,
  lists: boolean,
): HaFormSchema[] {
  return [
    ...(lists ? [bool('todos')] : []),
    select(language, 'legend', LEGEND_EDITOR_VALUES, 'toolbar.legend'),
    bool('add_event'),
    ...(calendars ? [bool('view_switcher'), bool('mode_button')] : []),
    bool('reset'),
    bool('refresh'),
    bool('search'),
    ...(calendars ? [bool('navigation')] : []),
    // Which layouts the switcher offers matters only while it is on; To-dos too on a card with
    // to-do lists and a calendar, after them.
    ...(calendars && switcher
      ? [multiSelect(language, 'view_switcher_layouts', switcherValues(todos), 'view')]
      : []),
    select(language, 'size', Config.TOOLBAR_SIZE_VALUES, 'toolbar.size'),
  ];
}

/**
 * Builds the Actions & Refresh panel schema.
 *
 * Coarse to fine, by what a press lands on: the card's two gestures lead, as they always
 * have, then the day's tap, then the event's tap and hold. Each narrower target takes its
 * press from the card's action only where it has one of its own, so read top to bottom the
 * panel says what a press does on the whole card, then where it does something else.
 *
 * @param language - Effective language code
 * @param opensDetails - Whether a tap or a hold on an event opens its dialog, which is what
 *   the two `allow_event_*` switches depend on
 * @param eventActs - Whether a tap or a hold on an event runs something of its own, which
 *   keeps `open_links` out
 * @param fullSizeToolbar - Whether the card opened full size shows its toolbar, which its
 *   controls depend on
 * @param fullSizeSwitcher - Whether that toolbar draws its layout switcher, which the layouts it
 *   offers depend on
 * @param todos - Whether the card has to-do lists and a calendar, so that switcher can offer To-dos
 * @param calendars - Whether the card has a calendar, or no list at all: what that toolbar's
 *   calendar controls wait on, and the presses, locks and refresh that act on events
 * @param lists - Whether the card has to-do lists, which gives that toolbar its Sidebar Button
 * @param cardTaps - Whether the card's own tap is set, which a day then takes until given one
 * @param returns - Whether the card goes back to its start after some minutes
 * @param fewestDays - The least its Days To Show takes, where full size can show a layout that counts days
 * @param fullSizeTaps - Whether full size has a tap of its own, which a day there then takes
 * @returns The panel's schema
 */
const actionsSchema = Helpers.memoizeLast(
  (
    language: string,
    opensDetails: boolean,
    eventActs: boolean,
    fullSizeToolbar: boolean,
    fullSizeSwitcher: boolean,
    todos: boolean,
    calendars: boolean,
    lists: boolean,
    cardTaps: boolean,
    returns: boolean,
    layout: Layout,
    modes: string,
    listOffered: boolean,
    fewestDays: number | undefined,
    fullSizeTaps: boolean,
  ): HaFormSchema[] => [
    // Named as the card's, on keys of their own: `tap_action` and `hold_action` stay the terms
    // other labels are built on (Day Tap Action, a toolbar button's Tap Action).
    {
      name: 'tap_action',
      titleKey: 'card_tap_action',
      selector: { ui_action: { actions: ACTION_OPTIONS } },
    },
    {
      name: 'hold_action',
      titleKey: 'card_hold_action',
      selector: { ui_action: { actions: ACTION_OPTIONS } },
    },
    // A card with lists alone has no day or event to press, no event to change and no events
    // to load (`todos.ts` › `CALENDAR_FIELDS`).
    ...(calendars
      ? [
          {
            name: 'day_tap_action',
            selector: dayTapSelector(cardTaps),
          },
          { name: 'event_tap_action', selector: { ui_action: { actions: EVENT_ACTION_OPTIONS } } },
          {
            name: 'event_hold_action',
            selector: { ui_action: { actions: EVENT_ACTION_OPTIONS } },
          },
          // What a press on an event's text can do when the event does nothing of its own: follow
          // a link in it. Here rather than with the location and the description, because it is a
          // question of what a press does, and it competes with the two dropdowns above: shown
          // only while both are Nothing, directly under them, as the two switches below are shown
          // only while one opens details.
          ...(eventActs ? [] : [bool('open_links')]),
          // Dependent on purpose: they narrow what the event dialog offers, and without details
          // there is no dialog, so always-visible switches would be inert. Directly under the two
          // dropdowns that reveal them.
          ...(opensDetails ? [bool('allow_event_edit'), bool('allow_event_delete')] : []),
        ]
      : []),
    // How the card answers the pointer: every card has something under it to answer, a card with
    // lists alone included, so neither is gated.
    bool('hover_highlight'),
    bool('press_animation'),
    // Every time field the card draws steps by it, an event's and a to-do's alike, so a card with
    // lists alone has it too. Not gated on what opens a form: a day's tap, the toolbar's add button,
    // an event's details and a to-do's row each open one.
    select(language, 'minute_step', MINUTE_STEPS),
    // What the card opens full size with, drawn on the Full Size page rather than here: its layout,
    // its days, what a tap on one does and its toolbar, offered whatever opens it, a tap, a hold or a toolbar button. Every
    // other option of the overlay is YAML's, listed on that page. A card with lists alone opens on
    // its To-dos view, with no layout or days to choose.
    blockScope('overlay', [
      ...(calendars
        ? [
            ...fullSizeStart(language, layout, modes.split(',') as Mode[], listOffered, fewestDays),
            { name: 'day_tap_action', selector: dayTapSelector(fullSizeTaps) },
          ]
        : []),
      // How large it is drawn, a card with lists alone included.
      select(language, 'size', OVERLAY_SIZES, 'overlay.size'),
      // Its own key: the card's Show Toolbar names the card's toolbar. The controls are named as
      // the card's are (`toolbar.*`), since they are the same controls.
      blockScope('toolbar', [
        { ...bool('show'), titleKey: 'overlay.toolbar.show' },
        ...(fullSizeToolbar
          ? fullSizeToolbarControls(language, fullSizeSwitcher, todos, calendars, lists)
          : []),
      ]),
    ]),
    // When a card nobody touches goes back to its start, what of it and where, asked once there are
    // minutes to go by. Which devices is drawn as two answers of the editor's own (`idle-return.ts`),
    // Only Some with Home Assistant's condition editor under it.
    blockScope('idle_return', [
      number('minutes', 1, undefined, 'min'),
      ...(returns
        ? [
            multiSelect(language, 'to', RETURN_PARTS, 'idle_return.to'),
            select(language, 'devices', RETURN_DEVICES, 'idle_return.devices'),
          ]
        : []),
    ]),
    ...(calendars
      ? [number('refresh_interval', 1, undefined, 'min'), bool('refresh_on_navigate')]
      : []),
  ],
);

/**
 * What full size opens in: a layout, the mode it opens there and those viewers can pick, and its days.
 *
 * @param language - Editor language
 * @param layout - The layout it opens in
 * @param every - The modes it can draw there
 * @param listOffered - Whether viewers can pick List there
 * @param fewestDays - The least Days To Show takes, where it can show a layout that counts days
 * @returns The fields
 */
function fullSizeStart(
  language: string,
  layout: Layout,
  every: ReadonlyArray<Mode>,
  listOffered: boolean,
  fewestDays: number | undefined,
): HaFormSchema[] {
  const modes = modeOptions(language, layout, every);
  const starts = layout === 'agenda' ? agendaOptions(language, every, listOffered) : modes;
  const same = options(language, `${FULL_SIZE_KEY}.mode`, [SAME_START]);
  return [
    startSelect('view', startOptions(language, false)),
    startSelect('mode', [...same, ...starts]),
    {
      name: 'modes',
      selector: {
        select: {
          mode: 'list',
          multiple: true,
          options: modes.map(({ value, label }) => ({ value, label })),
        },
      },
    },
    ...(fewestDays === undefined ? [] : [number('days_to_show', fewestDays)]),
  ];
}

/**
 * Builds the Actions & Refresh panel schema for a context.
 *
 * @param ctx - Schema context
 * @returns The panel's schema
 */
export function buildActionsSchema(ctx: SchemaCtx): HaFormSchema[] {
  const fullSize = Config.resolveToolbar(fullSizeToolbarConfig(ctx.config));
  const full = fullStart(ctx.config as unknown as Record<string, unknown>);
  return actionsSchema(
    ctx.language,
    Synthetic.eventOpensDetails(ctx.config),
    Synthetic.eventHasOwnAction(ctx.config),
    fullSize.show,
    fullSize.show && fullSize.viewSwitcher,
    todosMixed(ctx.config),
    !todoOnly(ctx.config),
    todosApply(ctx.config),
    cardTapIsSet(ctx.config.tap_action),
    returnsAfter((ctx.config as { idle_return?: { minutes?: unknown } }).idle_return?.minutes),
    full.layout,
    full.every.join(),
    full.modes.includes('list'),
    // One day is Grid's Day, not a count every layout takes. Written already, it stays a choice.
    fullSizeCounts(ctx.config).length === 0
      ? undefined
      : Number(ctx.config.overlay?.days_to_show) === 1
        ? 1
        : 2,
    fullSizeDayTakesTap(ctx.config),
  );
}
