/**
 * Toggle chips (D08 A, D09 A): the eight parts each event shows, at the top of Events, and the
 * toolbar's built-in controls, on Card & Header for the card's own toolbar and on Full-Size
 * Settings for the full-size card's, under `overlay.toolbar`. What each chip is, whether it can be
 * pressed and what it says, with no DOM; the element draws them and writes a press through
 * `_writeFieldValue`, as the field's own form would.
 *
 * Which fields are chips is the page registry's (`{ chips: 'parts' | 'toolbar' }`); this module
 * only names each one's short label (`chip-labels.ts`), a table `tests/editor-chips.test.ts` pins
 * by value and reconciles against the registry in both directions.
 *
 * Calendar Filter is a chip whose value is a form rather than on and off: pressed, it writes the
 * form last named this session, by the YAML or its line, else Menu (`pressValue`), and its form is
 * its qualifier line under the chips. View Switcher's qualifier line is one field's values: Layouts in Switcher's checkboxes
 * (`layoutChips`), where a check writes the whole list, as a change of starting layout does where
 * the list would otherwise leave one layout (`layoutsKeptOnStart`).
 */

import { CHIP_LABELS } from './chip-labels';
import { type FieldId, parseFieldId } from './field-index';
import { fullSizeToolbarConfig } from './full-size';
import { GATES, type GateData, firstUnmet, needsText } from './gates';
import { agendaViews, namesUnknownLayout, startsInYear } from './layout-lines';
import { LEGEND_OFF } from './normalize';
import { PAGES } from './pages';
import { configKeysForField } from './synthetic';
import { type EditorWorkspace, isAgendaView, viewForWorkspace } from './workspace';
import { resolveToolbar, switcherOffers } from '../../config/config';
import { NO_TODOS, type TodoSetup, fullSizeReachable } from '../../config/todo-config';
import type * as Types from '../../config/types';
import { VIEWS, appliesToView } from '../../config/view';
import { DRAWN_VIEWS } from '../../config/views';
import { isConfigBlock } from '../../utils/helpers';

export { CHIP_LABELS };

export type ChipKind = 'parts' | 'toolbar';

/**
 * The fields the registry draws as chips of one kind, in its order.
 *
 * @param kind - Event parts or toolbar controls
 * @returns The field ids
 */
export function chipFields(kind: ChipKind): FieldId[] {
  return PAGES.flatMap((page) =>
    page.headings.flatMap((heading) =>
      heading.fields.flatMap(([id, appearance]) =>
        typeof appearance === 'object' && 'chips' in appearance && appearance.chips === kind
          ? [id]
          : [],
      ),
    ),
  );
}

/**
 * Whether a chip's field is offered in a scope at all: in the universe for it
 * (`universe.ts` › `universeIndex`), which for a chip comes down to whether every option it
 * writes applies to the scope's layout. Now is not offered in Grid. Derived rather than read
 * off the universe, which replays the whole gate corpus; `tests/editor-chips.test.ts` holds the
 * two to the same answer in every scope.
 *
 * @param id - The chip's field
 * @param workspace - Editing scope
 * @returns `true` where the chip is drawn
 */
export function inScope(id: FieldId, workspace: EditorWorkspace): boolean {
  const view = viewForWorkspace(workspace);
  return (
    view === undefined ||
    configKeysForField(parseFieldId(id).name).every((key) => appliesToView(key, view))
  );
}

/**
 * Whether a value reads as pressed: on, or a word that means on (`show_countdown: once_per_day`,
 * Calendar Filter's `menu` or `chips`). Calendar Filter's form data says `off` for `false`
 * (`normalize.ts` › `LEGEND_OFF`).
 *
 * @param value - The field's effective value
 * @returns `true` for a pressed chip
 */
export function isPressed(value: unknown): boolean {
  return (
    value !== undefined &&
    value !== null &&
    value !== false &&
    value !== 'false' &&
    value !== LEGEND_OFF
  );
}

/**
 * The string key a chip is labeled through: its own in `CHIP_LABELS`, but Add Event's on a card
 * with to-do lists, where the button adds a to-do as well and is named Add Button (spec §18.4).
 *
 * @param id - The chip's field
 * @param lists - Whether the card has to-do lists
 * @returns The key
 */
export function chipLabelKey(id: FieldId, lists: boolean): string {
  return lists && (id === 'card:toolbar.add_event' || id === 'actions:overlay.toolbar.add_event')
    ? 'toolbar.add_event.todos'
    : CHIP_LABELS[id];
}

/** The chip whose form, Menu or Chips, is its own qualifier line: Calendar Filter. */
export const LEGEND_FIELD: FieldId = 'card:toolbar.legend';

/** Calendar Filter of the card opened full size, on Full-Size Settings. */
export const FULL_SIZE_LEGEND_FIELD: FieldId = 'actions:overlay.toolbar.legend';

/**
 * Whether a chip is Calendar Filter, the card's own or the full-size card's.
 *
 * @param id - A field
 * @returns `true` for either Calendar Filter
 */
export function isLegendField(id: FieldId): boolean {
  return id === LEGEND_FIELD || id === FULL_SIZE_LEGEND_FIELD;
}

/**
 * Whether a chip is Mode Button, the card's own or the full-size card's.
 *
 * @param id - A field
 * @returns `true` for either
 */
export function isModeButton(id: FieldId): boolean {
  return id === 'card:toolbar.mode_button' || id === 'actions:overlay.toolbar.mode_button';
}

/** Calendar Filter's two forms, in the order its qualifier line offers them. */
export const LEGEND_FORMS: ReadonlyArray<Types.ToolbarLegendMode> = ['menu', 'chips'];

/**
 * What a press on a chip writes: the other of on and off; for Calendar Filter, off, or on in the
 * form last named this editing session, by the card's YAML or in its qualifier line, else Menu,
 * the default. Mode Button is on with View Switcher by itself, so a press that leaves it as View
 * Switcher is goes back to following it, and any other sets it.
 *
 * @param id - The chip's field
 * @param pressed - Whether it is pressed now
 * @param form - Calendar Filter's form last named this session, where one was
 * @param switcher - Whether the same toolbar's View Switcher is pressed
 * @returns The value to write
 */
export function pressValue(
  id: FieldId,
  pressed: boolean,
  form?: Types.ToolbarLegendMode,
  switcher?: boolean,
): boolean | string {
  if (isModeButton(id)) return !pressed === switcher ? 'auto' : !pressed;
  if (!isLegendField(id)) return !pressed;
  return pressed ? LEGEND_OFF : (form ?? 'menu');
}

/**
 * Why a chip cannot be pressed: the first condition its gate waits on, named by the chip that
 * answers it where one does ("Time"), else as a gate line would name it.
 *
 * @param id - The chip's field, offered in the scope but withheld
 * @param data - The scope's form data
 * @param language - Editor language
 * @param labelOf - A field's label, for a condition no chip answers
 * @param chipLabel - A chip's label
 * @returns The words, or `undefined` where no gate holds it
 */
export function needsPart(
  id: FieldId,
  data: GateData,
  language: string,
  labelOf: (id: FieldId) => string,
  chipLabel: (id: FieldId) => string,
): string | undefined {
  const gate = Object.values(GATES).find((each) => each.fields.includes(id));
  if (gate === undefined) return undefined;
  const unmet = firstUnmet(gate, data);
  if (unmet !== undefined && unmet.field in CHIP_LABELS) return chipLabel(unmet.field);
  return needsText(gate, data, language, labelOf);
}

/** The field drawn as a chip per layout: the layouts the toolbar's View Switcher offers. */
export const SWITCHER_LAYOUTS_FIELD: FieldId = 'card:toolbar.view_switcher_layouts';

/** The layouts the full-size card's View Switcher offers, on Full-Size Settings. */
export const FULL_SIZE_LAYOUTS_FIELD: FieldId = 'actions:overlay.toolbar.view_switcher_layouts';

/**
 * Whether a field is Layouts in Switcher, the card's own or the full-size card's.
 *
 * @param id - A field
 * @returns `true` for either
 */
export function isSwitcherLayoutsField(id: FieldId): boolean {
  return id === SWITCHER_LAYOUTS_FIELD || id === FULL_SIZE_LAYOUTS_FIELD;
}

/**
 * Whether a field belongs to the full-size card's toolbar, under `overlay.toolbar`, whose layout
 * is the full-size card's and whose Calendar Filter form is remembered apart from the card's.
 *
 * @param id - A field
 * @returns `true` for a field of Full-Size Settings' Toolbar
 */
export function isFullSizeToolbarField(id: FieldId): boolean {
  return id.startsWith('actions:overlay.toolbar.');
}

/**
 * Why a layout's chip stays pressed: it is the starting layout, which the switcher always offers,
 * or the one other layout offered, without which the switcher would offer one and not be drawn.
 */
export type LayoutKept = 'starting' | 'second';

/** The string naming why a checkbox under "View Switcher offers" stays as it is. */
export const KEPT_KEYS: Readonly<Record<LayoutKept, string>> = {
  starting: 'chip.kept_starting',
  second: 'chip.kept_second',
};

/** A layout as the switcher's checkboxes name it: Agenda for the views that draw its modes. */
export type SwitcherLayout = 'agenda' | Exclude<Types.EffectiveView, 'list' | 'column'>;

/** A checkbox on a card with lists: a layout's, or To-dos'. */
export type SwitcherChoice = SwitcherLayout | 'todos';

/**
 * The layout a view draws, as the switcher's checkboxes name it.
 *
 * @param view - The view
 * @returns Agenda for List's and Day Cards', the view itself for any other
 */
export const switcherLayout = (view: Types.EffectiveView): SwitcherLayout =>
  isAgendaView(view) ? 'agenda' : (view as SwitcherLayout);

/** The checkboxes, in the switcher's order. */
export const SWITCHER_LAYOUTS: ReadonlyArray<SwitcherLayout> = [
  ...new Set(DRAWN_VIEWS.map(switcherLayout)),
];

/**
 * How many layouts a list of views offers, Agenda's modes counting once: the switcher needs two.
 *
 * @param views - The views offered
 * @returns The number
 */
export const layoutCount = (views: ReadonlyArray<Types.EffectiveView>): number =>
  new Set(views.map(switcherLayout)).size;

/** One layout's chip under Layouts in Switcher. */
export interface LayoutChip {
  readonly layout: SwitcherLayout;
  readonly pressed: boolean;
  /** Why it cannot be pressed off; absent for a chip that can be pressed. */
  readonly kept?: LayoutKept;
}

/**
 * Layouts in Switcher's chips, one per layout in `DRAWN_VIEWS` order, Agenda one for its modes: which
 * of them it offers is Agenda's own setting, Viewers Can Pick. Pressed for each layout the
 * switcher offers, the starting layout always among them. The starting layout's chip is kept
 * pressed, and while it has one other layout beside it so is that one's, so no press leaves a
 * switcher of one layout, which the card would not draw. Turning the switcher off is View
 * Switcher's, never this field's.
 *
 * @param offered - The layouts offered, as the field's form holds them
 * @param starting - The layout the card opens in
 * @returns The chips
 */
export function layoutChips(
  offered: ReadonlyArray<unknown>,
  starting: Types.EffectiveView,
): LayoutChip[] {
  const opens = switcherLayout(starting);
  const on = new Set<SwitcherLayout>([
    opens,
    ...DRAWN_VIEWS.filter((view) => offered.includes(view)).map(switcherLayout),
  ]);
  return SWITCHER_LAYOUTS.map((layout) => {
    const pressed = on.has(layout);
    const kept: LayoutKept | undefined =
      layout === opens ? 'starting' : pressed && on.size === 2 ? 'second' : undefined;
    return kept === undefined ? { layout, pressed } : { layout, pressed, kept };
  });
}

/**
 * The list a press on a layout's chip writes: the layouts offered with that one turned on or off,
 * the starting layout among them, in `DRAWN_VIEWS` order, so the stored list says everything the
 * switcher offers and keeps offering it if the starting layout changes.
 *
 * @param offered - The layouts offered, as the field's form holds them
 * @param starting - The layout the card opens in
 * @param layout - The layout pressed
 * @param agenda - The views of the modes Agenda offers (`layout-lines.ts` › `agendaViews`), which
 *   checking it offers again
 * @returns The list, or `undefined` for a chip that is kept
 */
export function pressLayout(
  offered: ReadonlyArray<unknown>,
  starting: Types.EffectiveView,
  layout: SwitcherLayout,
  agenda: ReadonlyArray<Types.EffectiveView>,
): Types.EffectiveView[] | undefined {
  const chip = layoutChips(offered, starting).find((each) => each.layout === layout);
  if (chip === undefined || chip.kept !== undefined) return undefined;
  const added = chip.pressed ? [] : viewsOfLayout(layout, agenda);
  return DRAWN_VIEWS.filter((view) =>
    switcherLayout(view) === layout
      ? added.includes(view)
      : view === starting || offered.includes(view),
  );
}

/** The views a layout is named by in the list: Agenda by those of the modes it offers. */
const viewsOfLayout = (
  layout: SwitcherLayout,
  agenda: ReadonlyArray<Types.EffectiveView>,
): ReadonlyArray<Types.EffectiveView> => (layout === 'agenda' ? agenda : [layout]);

/**
 * Whether the switcher is on and offers one layout, so the card draws none. Neither the chips nor
 * Starting Layout leave a switcher that is on so (`layoutsKeptOnStart`), but a list written by hand
 * can name the starting layout alone, or nothing, and so can one kept while View Switcher was off.
 *
 * @param config - The configuration
 * @param starting - The layout the card opens in
 * @returns `true` while the toolbar and View Switcher are on and fewer than two layouts are offered
 */
export function switcherAlone(
  config: Readonly<Types.Config>,
  starting: Types.EffectiveView,
): boolean {
  const toolbar = resolveToolbar(config);
  return (
    toolbar.show &&
    toolbar.viewSwitcher &&
    layoutCount(switcherOffers({ ...config, view: starting })) < 2
  );
}

/**
 * The list Layouts in Switcher writes beside a change of starting layout, where the list stored
 * would otherwise leave the switcher offering one layout, which the card does not draw. A list of
 * one layout other than the starting one offers two; starting in that layout, it offers one. The
 * layout left joins the list, in `DRAWN_VIEWS` order, so the switcher keeps offering what it offered.
 *
 * Nothing is written where the switcher offered nothing before, or still offers two or more. With
 * no list stored, the switcher offers every layout, so the key is never written where it is absent.
 *
 * @param config - The configuration before the change
 * @param from - The layout the card opens in before the change
 * @param to - The layout it opens in after it
 * @param agenda - The views of the modes Agenda offers, all of which stay where it is the one left
 * @returns The list to write, or `undefined` where none is needed
 */
export function layoutsKeptOnStart(
  config: Readonly<Types.Config>,
  from: Types.EffectiveView,
  to: Types.EffectiveView,
  agenda: ReadonlyArray<Types.EffectiveView>,
): Types.EffectiveView[] | undefined {
  if (!leavesOne(config, from, to)) return undefined;
  const named = resolveToolbar(config).switcherViews;
  const left = [from, ...viewsOfLayout(switcherLayout(from), agenda)];
  return DRAWN_VIEWS.filter((view) => left.includes(view) || named.includes(view));
}

/** Whether a change of starting layout leaves a switcher that offered two layouts offering one. */
const leavesOne = (
  config: Readonly<Types.Config>,
  from: Types.EffectiveView,
  to: Types.EffectiveView,
): boolean =>
  layoutCount(switcherOffers({ ...config, view: from })) > 1 &&
  layoutCount(switcherOffers({ ...config, view: to })) < 2;

/** Every entry the switcher's list names on a card with lists: the layouts' views, then To-dos. */
export const SWITCHER_ENTRIES: ReadonlyArray<Types.SwitcherEntry> = [...DRAWN_VIEWS, 'todos'];

/**
 * Layouts in Switcher on a card with lists (spec §18.5), as one switcher's state: the card's own,
 * or the full-size card's. Read from the setup, so from the YAML as written.
 */
export interface SwitcherState {
  /** The list as the YAML writes it: its order, members the card cannot draw and an empty one kept. */
  readonly written?: ReadonlyArray<unknown>;
  /** Whether the YAML's list also names what no checkbox stands for, which `written` leaves out. */
  readonly namesUnknown: boolean;
  /** The layouts offered, in `DRAWN_VIEWS` order, the layout the card opens in among them. */
  readonly layouts: ReadonlyArray<Types.EffectiveView>;
  /** The views of the modes Agenda offers, which its one checkbox writes (`agendaViews`). */
  readonly agenda: ReadonlyArray<Types.EffectiveView>;
  /** Whether To-dos is offered. */
  readonly todos: boolean;
  /** Whether a mixed card's switcher has a To-dos option at all; never on a to-do-only card. */
  readonly todosOption: boolean;
  /** The entry the card starts on: its layout, or To-dos under `view: todos`. */
  readonly starting: Types.SwitcherEntry;
  /**
   * Whether the written list's first layout is the one a calendar choice returns to, as under
   * `view: todos` (spec §2.2), so a press may not drop the line where that would change it.
   */
  readonly returnsToFirst: boolean;
  /**
   * Whether the switcher offers To-dos where its list is not written: always on the card's own
   * (spec §8.1, rule 3); on the full-size card's, exactly where the card's does (§8.6).
   */
  readonly unwrittenOffersTodos: boolean;
}

/** One checkbox of Layouts in Switcher on a card with lists: a layout's, or To-dos'. */
export interface EntryChip {
  readonly entry: SwitcherChoice;
  readonly pressed: boolean;
  /** Why it cannot be unchecked; absent for one that can. */
  readonly kept?: LayoutKept;
}

/** What a press writes to a switcher's list: a list, or no line, so the switcher offers everything. */
export type SwitcherWrite = { readonly list: ReadonlyArray<unknown> } | { readonly remove: true };

/**
 * The layouts a list names, in `DRAWN_VIEWS` order: every layout where none is written.
 *
 * @param written - The list as written
 * @returns The layouts
 */
function namedLayouts(written: ReadonlyArray<unknown> | undefined): Types.EffectiveView[] {
  return DRAWN_VIEWS.filter((view) => written === undefined || written.includes(view));
}

/**
 * The card's own switcher on a card with lists: the layout it opens in, or the layout under
 * `view: todos`, which is the first layout the list writes (`TodoSetup.returnLayout`), and To-dos
 * while the To-dos view is reachable (spec §8.1).
 *
 * @param config - Merged configuration
 * @param setup - The card's to-do setup, read with its YAML
 * @returns The state
 */
export function cardSwitcher(config: Readonly<Types.Config>, setup: TodoSetup): SwitcherState {
  const written = setup.rawSwitcher;
  // `view: todos` names the first layout the list writes, whether or not the card starts on To-dos.
  const onTodos = setup.kind === 'mixed' && (config.view as string) === 'todos';
  const layout = onTodos
    ? setup.returnLayout
    : startsInYear(config as unknown as Record<string, unknown>)
      ? 'year'
      : (VIEWS.find((view) => view === config.view) ?? 'list');
  return {
    ...(written === undefined ? {} : { written }),
    namesUnknown: namesUnknownLayout(config as unknown as Record<string, unknown>),
    layouts: DRAWN_VIEWS.filter((view) => view === layout || namedLayouts(written).includes(view)),
    agenda: agendaViews(config),
    todos: setup.kind === 'mixed' && setup.reachable,
    todosOption: setup.kind === 'mixed',
    starting: setup.startsOnTodos ? 'todos' : layout,
    returnsToFirst: onTodos,
    unwrittenOffersTodos: true,
  };
}

/**
 * The full-size card's switcher on a card with lists: its own layout, Grid by default, and To-dos
 * where its list names it, or where it writes none and the card offers To-dos, or keeps them for
 * it (`fullSizeReachable`, spec §8.6).
 *
 * @param config - Merged configuration
 * @param setup - The card's to-do setup, read with its YAML
 * @returns The state
 */
export function fullSizeSwitcher(config: Readonly<Types.Config>, setup: TodoSetup): SwitcherState {
  const overlay: unknown = config.overlay;
  const toolbar = isConfigBlock(overlay) ? overlay.toolbar : undefined;
  const list = isConfigBlock(toolbar) ? toolbar.view_switcher_layouts : undefined;
  const written = Array.isArray(list) ? (list as ReadonlyArray<unknown>) : undefined;
  const target = fullSizeToolbarConfig(config);
  const opens = target.view as Types.EffectiveView;
  const named = resolveToolbar(target).switcherViews;
  const mixed = setup.kind === 'mixed';
  const reachable = fullSizeReachable(config, setup);
  return {
    ...(written === undefined ? {} : { written }),
    namesUnknown: namesUnknownLayout(config as unknown as Record<string, unknown>, true),
    layouts: DRAWN_VIEWS.filter((view) => view === opens || named.includes(view)),
    agenda: agendaViews(config, true),
    todos: mixed && (written === undefined ? reachable : written.includes('todos')),
    todosOption: mixed,
    starting: opens,
    returnsToFirst: false,
    unwrittenOffersTodos: mixed && reachable,
  };
}

/**
 * Layouts in Switcher's checkboxes on a card with lists, the layouts in `DRAWN_VIEWS` order and To-dos
 * last where the card has a calendar. The starting entry is kept checked, To-dos among them
 * under `view: todos`, and so is the one other layout beside it alone, as on a card without
 * lists. To-dos is kept only as the starting entry: unchecking it may leave one layout and no
 * switcher, since a card may keep its to-dos off the switcher (spec §18.4). Unchecked, full size
 * goes on offering it, as Offered On then says; checking it takes that back.
 *
 * @param state - The switcher
 * @returns The checkboxes
 */
export function entryChips(state: SwitcherState): EntryChip[] {
  const opens = choiceOf(state.starting);
  const on = new Set<SwitcherChoice>([opens, ...state.layouts.map(switcherLayout)]);
  if (state.todos) on.add('todos');
  const entries: ReadonlyArray<SwitcherChoice> = state.todosOption
    ? [...SWITCHER_LAYOUTS, 'todos']
    : SWITCHER_LAYOUTS;
  return entries.map((entry) => {
    const pressed = on.has(entry);
    const kept: LayoutKept | undefined =
      entry === opens
        ? 'starting'
        : entry !== 'todos' && pressed && on.size === 2
          ? 'second'
          : undefined;
    return kept === undefined ? { entry, pressed } : { entry, pressed, kept };
  });
}

/** The checkbox an entry of the switcher's list belongs to. */
const choiceOf = (entry: Types.SwitcherEntry): SwitcherChoice =>
  entry === 'todos' ? entry : switcherLayout(entry);

/**
 * Whether a list holds nothing but entries the switcher offers, so leaving it out loses nothing
 * written: a member the card cannot draw survives every write (spec §18.5).
 *
 * @param list - A list as written
 * @returns `true` for a list of layouts and To-dos alone
 */
function entriesOnly(list: ReadonlyArray<unknown>): boolean {
  return list.every((member) => SWITCHER_ENTRIES.includes(member as Types.SwitcherEntry));
}

/**
 * What a press on one of Layouts in Switcher's checkboxes writes on a card with lists (spec
 * §18.5). A written list is edited in place: a checked entry is appended, an unchecked one removed
 * where it stands, and nothing is sorted, so members the card cannot draw stay too. A list the
 * editor writes where none was is the entries checked, in `DRAWN_VIEWS` order with To-dos last. A press
 * that leaves every checkbox checked drops the line, the starting entry counted though the list
 * leaves it out, where leaving the line out offers the same: a list holding nothing the card cannot
 * draw, a switcher that offers To-dos unwritten, and no `view: todos` returning to a layout other
 * than the one a card with no written list returns to (`NO_TODOS.returnLayout`).
 *
 * @param state - The switcher
 * @param entry - The checkbox pressed
 * @returns What to write, or `undefined` for a checkbox that is kept
 */
export function pressEntry(state: SwitcherState, entry: SwitcherChoice): SwitcherWrite | undefined {
  const chips = entryChips(state);
  const chip = chips.find((each) => each.entry === entry);
  if (chip === undefined || chip.kept !== undefined) return undefined;
  const views: ReadonlyArray<unknown> =
    entry === 'todos' ? [entry] : viewsOfLayout(entry, state.agenda);
  if (state.written === undefined) {
    const offered = SWITCHER_ENTRIES.filter((each) =>
      each === 'todos' ? state.todos || state.starting === each : state.layouts.includes(each),
    );
    return {
      list: SWITCHER_ENTRIES.filter((each) =>
        choiceOf(each) === entry ? !chip.pressed && views.includes(each) : offered.includes(each),
      ),
    };
  }
  const list = chip.pressed
    ? state.written.filter(
        (member) =>
          !SWITCHER_ENTRIES.includes(member as Types.SwitcherEntry) ||
          choiceOf(member as Types.SwitcherEntry) !== entry,
      )
    : [...state.written, ...views];
  const first = list.find((member) => DRAWN_VIEWS.includes(member as Types.EffectiveView));
  // Every entry checked after the press, the starting one among them though the list leaves it
  // out (the layout the card opens in, or To-dos under `view: todos`), so it is the checkboxes
  // that say whether the press checked the last one, not the members written.
  const all = chips.every((each) => each.entry === entry || each.pressed);
  if (
    !chip.pressed &&
    state.todosOption &&
    state.unwrittenOffersTodos &&
    all &&
    entriesOnly(list) &&
    !state.namesUnknown &&
    (!state.returnsToFirst || first === NO_TODOS.returnLayout)
  ) {
    return { remove: true };
  }
  return { list };
}

/**
 * What the starting choice writes beside `view` on a card with lists: To-dos writes `view: todos`
 * and nothing more, and a layout under `view: todos` writes that layout and nothing more, the
 * switcher's list untouched (spec §18.5). Between two layouts the switcher keeps what it offered,
 * as `layoutsKeptOnStart` keeps it on a card without lists, but in place: where the list would
 * otherwise leave one entry, the layout left is appended to it.
 *
 * @param config - Merged configuration
 * @param state - The card's own switcher
 * @param to - The entry picked
 * @returns The list to write beside `view`, or `undefined` where none is needed
 */
export function entriesKeptOnStart(
  config: Readonly<Types.Config>,
  state: SwitcherState,
  to: Types.SwitcherEntry,
): SwitcherWrite | undefined {
  const from = state.starting;
  if (from === 'todos' || to === 'todos' || state.todos || state.written === undefined) {
    return undefined;
  }
  if (!leavesOne(config, from, to)) return undefined;
  const left = [from, ...viewsOfLayout(switcherLayout(from), state.agenda)];
  return { list: [...new Set([...state.written, ...left])] };
}

/**
 * The full-size card's list beside a change of the layout it opens in, on a card with lists: what
 * `entriesKeptOnStart` keeps for the card's own, read from the full-size card. A written list is
 * kept in place, its order, its members the card cannot draw and To-dos among them, and the layout
 * left is appended only where the list would otherwise leave one entry; one To-dos keeps is
 * already two. A list `overlay:` does not write is written as `layoutsKeptOnStart` writes it on a
 * card without lists, which is all it can hold.
 *
 * @param config - Merged configuration
 * @param setup - The card's to-do setup, read with its YAML
 * @param to - The layout full size opens in after the change
 * @returns What to write to the full-size card's list, or `undefined` where none is needed
 */
export function fullSizeEntriesKept(
  config: Readonly<Types.Config>,
  setup: TodoSetup,
  to: Types.EffectiveView,
): SwitcherWrite | undefined {
  const state = fullSizeSwitcher(config, setup);
  if (state.todos) return undefined;
  const target = fullSizeToolbarConfig(config);
  if (state.written !== undefined) return entriesKeptOnStart(target, state, to);
  const layouts = layoutsKeptOnStart(
    target,
    state.starting as Types.EffectiveView,
    to,
    state.agenda,
  );
  return layouts === undefined ? undefined : { list: layouts };
}

/**
 * Whether the switcher is on and offers fewer than two entries on a card with lists, so the card
 * draws none (`switcherAlone`): a layout beside To-dos is two.
 *
 * @param state - The switcher
 * @param toolbar - Its toolbar, read as the card reads it
 * @returns `true` while it is on and offers one entry
 */
export function entriesAlone(
  state: SwitcherState,
  toolbar: Pick<ReturnType<typeof resolveToolbar>, 'show' | 'viewSwitcher'>,
): boolean {
  const offered = layoutCount(state.layouts) + (state.todos ? 1 : 0);
  return toolbar.show && toolbar.viewSwitcher && offered < 2;
}
