/**
 * One host's hold on the to-dos: its consumer of the shared store, its lists and options as
 * configured, and the model its surfaces draw from (spec §3.1, §20.1). The To-dos view, the
 * popover's sessions and the card's own chrome share it, so they never disagree about a row.
 *
 * A dashboard card's session flushes the check-offs it made when it is released (spec §13.1); the
 * overlay's card makes none of its own, so its release flushes nothing.
 */

import { limitedGate, rosterOf } from './assignees';
import { trackModality } from './checkoff';
import { TODO_CHOICE_MEMBERS } from './choice';
import { calendarColors } from './colors';
import {
  type ResolvedTodos,
  listLane,
  listLaneDrawn,
  normalizeTodoLists,
  resolveLinkColors,
  resolveTodos,
  withProfileLooks,
} from './config';
import type { LaneLabel, TodoHost, TodoKit, TodoPeopleFilter, TodoRoster } from './kit';
import { listAvatar } from './list-avatar';
import type { ListModel, RowModel } from './model';
import { type Model, buildModel, emptyOfOpen } from './model';
import { type MoveDraft, type MoveOperation, startMove } from './move';
import { rowShown } from './only';
import type { Reason } from './ops';
import type { TodoConsumer, TodoStore } from './store';
import { type TodoStrings, todoStrings } from './strings';
import type { Clock } from './text';
import type { EffectiveView, ResolvedTodoList, Translations } from '../config/types';
import type { TodoChoice } from '../utils/todo-choice';

/** No lists, kept as one set so a model built against it stays current. */
const NO_LISTS: ReadonlySet<string> = new Set();

export { rowShown } from './only';

/**
 * The people filter as a key: what decides which rows it shows.
 *
 * @param filter - The people filter, or none
 * @returns The key; empty for none
 */
function peopleKey(filter: TodoPeopleFilter | undefined): string {
  if (!filter) return '';
  const only = filter.only;
  return [
    [...filter.off].sort().join(','),
    only
      ? `${[...only.whole].sort().join(',')}|${only.assignedTo ?? ''}|${only.unassigned ? 1 : 0}`
      : '',
  ].join('\u0001');
}

/** A host's session. */
export class Session {
  readonly consumer: TodoConsumer;
  private version = 0;
  private built?: { key: readonly unknown[]; model: Model };
  private shownListsMemo?: {
    from: ResolvedTodoList[];
    gone: ReadonlySet<string>;
    lists: ResolvedTodoList[];
  };
  private shownMemo?: { model: Model; hidden: string; shown: Model };
  private filteredMemo?: {
    model: Model;
    filter: TodoPeopleFilter;
    filtered: Model;
    emptied: ReadonlySet<string>;
  };
  private veiledMemo?: { model: Model; veiled: ReadonlySet<string> };
  private laneVeiledMemo?: { veiled: ReadonlySet<string>; own: string; lists: ReadonlySet<string> };
  private displayedMemo?: { shown: Model; drop: string; displayed: Model };
  /** The filter's hidden lists as `noticeFilter` last saw them, and whom the card can assign. */
  private filterKey?: string;
  private rosterSeen?: TodoRoster;
  /** The lists the viewer's conditions hid at the last sync (`goneKey`); none before it. */
  private syncedGone?: string;
  private listsMemo?: {
    from: unknown;
    config: unknown;
    lists: ResolvedTodoList[];
    todos: ResolvedTodos;
  };
  private lanesMemo?: { from: unknown; lanes: ReadonlyMap<string, string | undefined> };
  private modalityStops = 0;
  private stopModality?: () => void;
  /** Told whenever the model may have moved, beside the host. */
  readonly watchers = new Set<() => void>();
  /**
   * Told when the lists the filter hides changed (`noticeFilter`): an open add form's or details'
   * own channel, apart from `watchers`, whose calls count as a change of the lists' data, on which
   * the To-dos view lets go of an unconfirmed add (backlog item 670).
   */
  readonly filterWatchers = new Set<() => void>();
  /** The to-do an add form shows on Grid while it is open (`addSession`), read as Grid is drawn. */
  adding?: () => RowModel | undefined;
  /** What runs once the host goes, with its lists. */
  private readonly releases = new Set<() => void>();

  /**
   * @param host - The card, Day Panel, popover or overlay card
   * @param kit - The card's kit
   * @param store - The page's store
   * @param attach - Adds the to-do stylesheet to a root, once
   * @param owners - The host of the dashboard card that owns the check-offs made under a card id,
   *   while that card is on the page
   */
  constructor(
    readonly host: TodoHost,
    readonly kit: TodoKit,
    private readonly store: TodoStore,
    readonly attach: (root: ShadowRoot | Document) => void,
    private readonly owners: (cardId: string) => TodoHost | undefined = () => undefined,
  ) {
    this.consumer = store.consume(
      () => {
        this.version += 1;
        host.requestUpdate();
        for (const watcher of [...this.watchers]) watcher();
      },
      () => (host.ownsCheckoffs ? host.cardId : undefined),
    );
  }

  /** The host of the card that owns what is pressed here: this one, or the overlay's opener. */
  private owner(): TodoHost {
    return this.host.ownsCheckoffs ? this.host : (this.owners(this.host.cardId) ?? this.host);
  }

  /**
   * Tells the watchers, every open surface, where the filter's hidden lists, or the lists or the
   * profiles the viewer's visibility conditions hide, changed since this was last asked (backlog
   * items 670, 671, 953); the host is drawing already, so it is not asked to again.
   */
  noticeFilter(): void {
    const key = `${this.host.hiddenLists().join('\n')}\u0000${[...this.gone()].join('\n')}\u0000${peopleKey(this.host.peopleFilter?.())}`;
    const roster = rosterOf(this.host);
    const changed =
      this.filterKey !== undefined && (this.filterKey !== key || this.rosterSeen !== roster);
    this.filterKey = key;
    this.rosterSeen = roster;
    this.syncGone();
    if (changed) for (const watcher of [...this.filterWatchers]) watcher();
  }

  /**
   * The model as the viewer's conditions stand at this moment, which every write of a to-do's
   * assignees reads first: the press that sends it may come before the card has drawn a change of
   * them, a window resized while the button was held, say (backlog item 953).
   */
  seeNow(): Model {
    this.host.judge?.();
    return this.model();
  }

  /** The lists the viewer's conditions hide, as a key, in any order. */
  private goneKey(): string {
    return [...this.gone()].sort().join('\n');
  }

  /**
   * Syncs again where the lists the viewer's conditions hide moved since the last sync, so a list
   * hidden is let go of and one shown again is taken up before anything draws it: asked before
   * every model is built, which a render builds before the host's `updated` would sync.
   */
  private syncGone(): void {
    if (this.syncedGone !== undefined && this.syncedGone !== this.goneKey()) this.sync();
  }

  /**
   * Reconciles the host's leases with its lists and `hass`, without those the viewer's visibility
   * conditions hide (backlog item 671): nothing draws them, so nothing is subscribed for them, and
   * nothing of them is kept for the next page. One that shows again, a time or a screen condition
   * turning, is subscribed again, starting from what was kept while it last showed.
   */
  sync(): void {
    const gone = this.gone();
    this.syncedGone = this.goneKey();
    const lists = this.host.setup().lists;
    this.consumer.update(
      this.host.hass(),
      gone.size === 0 ? lists : lists.filter((listId) => !gone.has(listId)),
    );
  }

  /** The lists as configured, normalized, and the `todos:` block; the overlay's are its opener's. */
  private configured(): { lists: ResolvedTodoList[]; todos: ResolvedTodos } {
    const frame = this.host.frame();
    const config = this.host.config();
    const from = frame ?? config;
    // The overlay's own configuration too, whose calendars set its lists' scale.
    if (this.listsMemo?.from === from && this.listsMemo.config === config) return this.listsMemo;
    const warn = (message: string, about: unknown) => this.kit.Logger.warn(message, about);
    const ids = this.host.setup().lists;
    // Each list draws the look its profile gives it; the overlay's lists come from its opener as
    // the opener read them, its own profiles giving them their look there.
    const lists = (
      (frame?.lists &&
        withProfileLooks([...frame.lists], config._profiles?.lists, config.accent_color)) ??
      withProfileLooks(
        normalizeTodoLists(config.todo_lists, warn),
        config._profiles?.lists,
        config.accent_color,
      )
    ).filter((list) => ids.includes(list.entity));
    // The overlay receives the opener's raw settings in its config even before the opener
    // can hand over the resolved block (spec §3.9).
    const todos = frame?.todos ?? resolveTodos(config.todos, warn);
    this.listsMemo = { from, config, lists, todos };
    return this.listsMemo;
  }

  /**
   * The lane a list's to-dos are drawn in where a layout draws lanes (spec §5): the lane its `lane`
   * names, a calendar's or its own (`listLane`), once per configuration, with a warning where it
   * names a calendar the card does not show.
   *
   * @param listId - The list
   * @returns The lane's key, or undefined
   */
  laneOf(listId: string): string | undefined {
    const config = this.host.config();
    if (this.lanesMemo?.from !== config) {
      const lanes = new Map<string, string | undefined>();
      // Every list, those the viewer's conditions hide included: a lane is the configuration's, so
      // a list that shows later finds its lane here (backlog item 671).
      for (const list of this.everyList()) {
        const lane = listLane(list.lane, config.entities);
        if (list.lane && lane === undefined) {
          this.kit.Logger.warn(
            `todo_lists: ${list.entity} names a lane for a calendar the card does not show:`,
            list.lane,
          );
        }
        lanes.set(list.entity, listLaneDrawn(lane, config));
      }
      this.lanesMemo = { from: config, lanes };
    }
    return this.lanesMemo.lanes.get(listId);
  }

  /** The `todos:` block, resolved. */
  todos(): ResolvedTodos {
    return this.configured().todos;
  }

  /**
   * Every list, normalized, in the order written, those the viewer's conditions hide included:
   * what the full-size overlay's card takes, judging their conditions itself (backlog item 671).
   */
  everyList(): ResolvedTodoList[] {
    return this.configured().lists;
  }

  /**
   * The lists this viewer's visibility conditions hide (backlog item 671), none where the host
   * does not say.
   *
   * @returns The lists, by entity id
   */
  private gone(): ReadonlySet<string> {
    return this.host.goneLists?.() ?? NO_LISTS;
  }

  /**
   * The lists, normalized, in the order written, without those this viewer's visibility conditions
   * hide (backlog item 671): the model, and everything drawn from it, never holds them.
   */
  lists(): ResolvedTodoList[] {
    const from = this.configured().lists;
    const gone = this.gone();
    if (gone.size === 0) return from;
    const memo = this.shownListsMemo;
    if (memo?.from === from && memo.gone === gone) return memo.lists;
    const lists = from.filter((list) => !gone.has(list.entity));
    this.shownListsMemo = { from, gone, lists };
    return lists;
  }

  /**
   * The model: built again whenever the store, `hass`, the configuration or the minute moved.
   *
   * @returns The model
   */
  model(): Model {
    this.syncGone();
    const now = Date.now();
    const hass = this.host.hass();
    const config = this.host.config();
    // The registry's colors too: a linked list may take its calendar's, and they change with no new
    // `hass` (`utils/entity-colors.ts`), each read handing over a new map.
    const registry = this.kit.entityColors();
    const roster = rosterOf(this.host);
    const key = [
      this.version,
      hass,
      config,
      this.host.frame(),
      Math.floor(now / 60_000),
      registry,
      this.host.templateVersion?.(),
      this.gone(),
      roster,
    ];
    if (this.built && key.every((part, index) => part === this.built!.key[index])) {
      return this.built.model;
    }
    const colorOf = this.host.templateColor;
    const lists = this.lists();
    const painted = colorOf ? lists.map((list) => resolveLinkColors(list, colorOf)) : lists;
    const model = buildModel({
      lists: painted,

      todos: this.todos(),
      consumer: this.consumer,
      hass,
      now,
      calendarColors: calendarColors(config),
      mixes: this.kit.supportsColorMix(),
      registry,
      roster,
    });
    this.built = { key, model };
    return model;
  }

  /**
   * The model with the rows the people filter hides taken out (backlog item 823): a to-do whose
   * every assignee's chip is off, and under Only, every to-do of another list but those its person
   * is assigned or nobody took (`rowShown`), each list's counts taken again. The model itself while
   * the filter hides no one and Only is off, which is every card without people, and the same
   * object while neither moved.
   *
   * Every list is kept, emptied or not, so a lookup by key, a drag's neighbors and a write read the
   * model itself; what the display leaves out of an emptied list is {@link emptied}.
   *
   * @returns The model of the rows the people filter shows
   */
  filtered(): Model {
    return this.filterPeople().filtered;
  }

  /**
   * The lists the people filter emptied (backlog item 823): those it took every row of. The display
   * leaves them out as it does a list the filter hides, so one reads as filtered rather than done.
   *
   * @returns The lists, by entity id
   */
  emptied(): ReadonlySet<string> {
    return this.filterPeople().emptied;
  }

  /** The model filtered by the people filter, and the lists it emptied, memoized. */
  private filterPeople(): { filtered: Model; emptied: ReadonlySet<string> } {
    const model = this.model();
    const filter = this.host.peopleFilter?.();
    if (!filter) return { filtered: model, emptied: NO_LISTS };
    const memo = this.filteredMemo;
    if (memo?.model === model && memo.filter === filter) return memo;
    const emptied = new Set<string>();
    let changed = false;
    const lists = model.lists.map((list): ListModel => {
      const rows = list.rows.filter((row) => rowShown(list, row, filter, model.notesLine?.roster));
      if (rows.length === list.rows.length) return list;
      changed = true;
      if (rows.length === 0) emptied.add(list.id);
      const open = rows.filter((row) => !row.done);
      return {
        ...list,
        rows,
        openCount: list.available ? open.length : 0,
        overdueCount: list.available ? open.filter((row) => row.due.overdue).length : 0,
      };
    });
    const filtered = changed ? { ...model, lists } : model;
    this.filteredMemo = {
      model,
      filter,
      filtered,
      emptied: emptied.size ? emptied : NO_LISTS,
    };
    return this.filteredMemo;
  }

  /**
   * The model without the lists the card's filter hides (spec §9.6, backlog item 670): what the
   * To-dos view, search and the add and move menus draw from, its rows those the people filter
   * shows ({@link filtered}). The model itself while nothing is hidden, and the same object while
   * neither moved, so memos keyed on it keep their hits.
   *
   * @returns The model of the shown lists
   */
  shown(): Model {
    const model = this.filtered();
    const hidden = this.host.hiddenLists();
    if (hidden.length === 0) return model;
    const key = hidden.join('\n');
    const memo = this.shownMemo;
    if (memo?.model === model && memo.hidden === key) return memo.shown;
    const gone = new Set(hidden);
    const shown = { ...model, lists: model.lists.filter((list) => !gone.has(list.id)) };
    this.shownMemo = { model, hidden: key, shown };
    return shown;
  }

  /**
   * The lists `hide_when_empty` takes off the display now (#1365): those that set it and hold no
   * open to-do in their loaded snapshot (`emptyOfOpen`). None, without building the model, on a
   * card where no list sets it, and the same set while the model stays, so keys and memos built on
   * it keep their hits.
   *
   * @returns The lists, by entity id
   */
  veiled(): ReadonlySet<string> {
    if (!this.lists().some((list) => list.hide_when_empty)) return NO_LISTS;
    const model = this.model();
    if (this.veiledMemo?.model === model) return this.veiledMemo.veiled;
    const opted = new Set(
      this.lists()
        .filter((list) => list.hide_when_empty)
        .map((list) => list.entity),
    );
    const found = model.lists.filter((list) => opted.has(list.id) && emptyOfOpen(list));
    const veiled = found.length ? new Set(found.map((list) => list.id)) : NO_LISTS;
    this.veiledMemo = { model, veiled };
    return veiled;
  }

  /**
   * The lists a layout's lanes leave out: {@link veiled}, but in Grid for the one whose first to-do
   * an open add form shows there ({@link previewed}), whose lane opens for it as it will once it is
   * added.
   *
   * @param view - The layout on screen, asked of the caller: a host's `calendar()` reads its lanes
   * @returns The lists, by entity id
   */
  laneVeiled(view: EffectiveView): ReadonlySet<string> {
    const veiled = this.veiled();
    const own = view === 'grid' && veiled.size ? this.previewed()?.row.listId : undefined;
    if (own === undefined || !veiled.has(own)) return veiled;
    const memo = this.laneVeiledMemo;
    if (memo?.veiled === veiled && memo.own === own) return memo.lists;
    const lists = new Set([...veiled].filter((id) => id !== own));
    this.laneVeiledMemo = { veiled, own, lists };
    return lists;
  }

  /**
   * The lists the display leaves out: those the filter hides, those the people filter emptied
   * (backlog item 823) and those `hide_when_empty` takes off (#1365). What the calendar's days, the
   * sidebar and search leave out; the add form and a move read the filter alone (`shown`), so a
   * list hidden empty still takes its first to-do.
   *
   * @returns The lists, by entity id
   */
  screened(): ReadonlyArray<string> {
    const hidden = this.host.hiddenLists();
    const veiled = this.veiled();
    const emptied = this.emptied();
    if (veiled.size === 0 && emptied.size === 0) return hidden;
    return [...new Set([...hidden, ...emptied, ...veiled])];
  }

  /**
   * The model with the to-do an open add form shows on Grid ({@link adding}) as its list's last
   * row, for Grid to draw it by every rule it draws the list's others by, and the lists the display
   * then leaves out: one emptied or hidden empty comes back with its first to-do, as it will once
   * that is added. None where the form shows none, or where the filters would hide it.
   *
   * @returns The model, the lists left out and the to-do, or undefined
   */
  previewed(): { model: Model; hidden: ReadonlyArray<string>; row: RowModel } | undefined {
    const row = this.adding?.();
    if (!row || this.host.hiddenLists().includes(row.listId)) return undefined;
    const model = this.filtered();
    const list = model.lists.find((each) => each.id === row.listId);
    const filter = this.host.peopleFilter?.();
    if (!list || (filter && !rowShown(list, row, filter, model.notesLine?.roster)))
      return undefined;
    return {
      model: {
        ...model,
        lists: model.lists.map((each) =>
          each === list ? { ...list, rows: [...list.rows, row] } : each,
        ),
      },
      hidden: this.screened().filter((id) => id !== row.listId),
      row,
    };
  }

  /**
   * The model the To-dos view draws (#1365): the lists the filter shows ({@link shown}) less those
   * the people filter emptied and those `hide_when_empty` takes off, but for those in `keep`, which
   * hold a row the view keeps in place after a check-off until it folds. The shown model itself
   * where none is taken off, and the same object while neither moved.
   *
   * @param keep - Lists to draw even while empty
   * @returns The model of the lists on display
   */
  displayed(keep?: ReadonlySet<string>): Model {
    const shown = this.shown();
    const veiled = this.veiled();
    const emptied = this.emptied();
    if (veiled.size === 0 && emptied.size === 0) return shown;
    const drop = new Set([...veiled, ...emptied].filter((id) => !keep?.has(id)));
    if (drop.size === 0) return shown;
    const key = [...drop].join('\n');
    const memo = this.displayedMemo;
    if (memo?.shown === shown && memo.drop === key) return memo.displayed;
    const displayed = { ...shown, lists: shown.lists.filter((list) => !drop.has(list.id)) };
    this.displayedMemo = { shown, drop: key, displayed };
    return displayed;
  }

  /**
   * Whether a surface drawing no list draws none because `hide_when_empty` took every one off and
   * the filter hides none (#1365): the sidebar and the To-dos view then say All done, where with the
   * filter hiding some, or the people filter emptying some (backlog item 823), they say so and
   * offer Show Lists.
   *
   * @param drawn - How many lists the surface draws
   * @returns Whether it does
   */
  allVeiled(drawn: number): boolean {
    if (drawn > 0) return false;
    const model = this.model();
    const hidden = new Set([...this.host.hiddenLists(), ...this.emptied()]);
    return model.lists.length > 0 && model.lists.every((list) => !hidden.has(list.id));
  }

  /**
   * A list's label, drawn by the card (`TodoKit.label`); `nothing` for a list without one, or one
   * whose label draws nothing.
   *
   * @param list - The list
   * @param omit - The label a lane's header draws alone, which a row in that lane leaves out
   * @returns The label
   */
  label(list: ListModel, omit?: LaneLabel): unknown {
    return list.label === undefined
      ? this.kit.lit.nothing
      : this.kit.label(list.label, list.labelFrom ?? list.id, this.host.hass(), omit);
  }

  /**
   * A list's mark where it is named: its profile's avatar and its label, else its dot in its color.
   *
   * @param list - The list
   * @returns The mark
   */
  mark(list: ListModel): unknown {
    const { html, nothing } = this.kit.lit;
    // Its profile's avatar leads its own label, where one does (`list-avatar.ts`).
    const avatar = listAvatar(this, list.id, { mark: true });
    const own = this.label(list);
    const label = avatar === undefined ? own : own === nothing ? avatar : html`${avatar}${own}`;
    return label === nothing
      ? html`<span class="todo-dot" style="--calendar-card-todo-ring:${list.color}"></span>`
      : html`<span class="todo-head-label" style="--calendar-card-todo-ring:${list.color}"
          >${label}</span
        >`;
  }

  /** The to-do strings in the card's language. */
  strings(): TodoStrings {
    return todoStrings(this.host.language());
  }

  /** The card's own strings in its language. */
  t(): Translations {
    return this.kit.translations(this.host.language());
  }

  /** The card's language and clock, and the moment. */
  clock(): Clock {
    const { host } = this;
    return {
      language: host.language(),
      hour24: host.hour24(),
      twoDigitHours: host.twoDigitHours(),
      now: Date.now(),
      separator: this.t().separator,
    };
  }

  /**
   * One of Home Assistant's strings, in its language, with an English fallback where it has none
   * (spec §19.4): `hass.localize` returns `""` for a key it does not know.
   *
   * @param key - The key
   * @param fallback - The English
   * @param values - Its placeholders' values
   * @returns The string
   */
  ha(key: string, fallback: string, values?: Record<string, string | number>): string {
    const localize = this.host.hass()?.localize as
      ((key: string, values?: Record<string, string | number>) => string) | undefined;
    const text = localize?.(key, values);
    if (text && text !== key) return text;
    return values
      ? fallback.replace(/\{\s*(\w+)\s*\}/g, (whole, name: string) =>
          name in values ? String(values[name]) : whole,
        )
      : fallback;
  }

  /**
   * Card-owned text, between its language's marks where the dashboard runs the other way.
   *
   * @param text - The text
   * @returns The text
   */
  inDirection(text: string): string {
    const mark = this.kit.languageMark(this.host.language(), this.host.hass());
    return mark && text ? `${mark}${text}${mark}` : text;
  }

  /**
   * What this device chose for the card's to-dos, every member `todos.js` reads. The overlay's
   * card takes its opener's choices, and reads nothing (spec §8.6). The sidebar's mode and list
   * are those the card holds (`sidebarMode`, `sidebarList`).
   */
  stored(): TodoChoice {
    return {
      ...this.chosen(),
      sidebarMode: this.sidebarMode(),
      sidebarList: this.sidebarList(),
    };
  }

  /**
   * The sidebar's mode a viewer chose for this card, or none, which follows the author's: the one
   * the card holds, read from the device or the opener the first time it is asked for under a
   * configuration, and changed by a press, so a sidebar made again draws the one last drawn.
   */
  sidebarMode(): TodoChoice['sidebarMode'] {
    let held = this.host.heldSidebarMode();
    if (held === undefined) {
      held = this.chosen().sidebarMode ?? null;
      this.host.holdSidebarMode(held);
    }
    return held ?? undefined;
  }

  /** The block the List Switcher shows alone, by its key, or none for All; held as the mode is. */
  sidebarList(): TodoChoice['sidebarList'] {
    let held = this.host.heldSidebarList();
    if (held === undefined) {
      held = this.chosen().sidebarList ?? null;
      this.host.holdSidebarList(held);
    }
    return held ?? undefined;
  }

  /** What the device or the opener chose, as it is stored there. */
  private chosen(): TodoChoice {
    const frame = this.host.frame();
    return frame
      ? {
          destination: frame.destination,
          sidebarMode: frame.sidebarMode,
          sidebarList: frame.sidebarList,
          add: frame.addMode,
          listSorts: frame.listSorts,
        }
      : this.host.stored(TODO_CHOICE_MEMBERS);
  }

  /**
   * Where focus goes when every nearer place is gone (spec §13.3): the action row's first control,
   * the title row's, the card's tap control, then `ha-card`, whose focus on a card with lists takes
   * it for this alone (`render.ts` › `focusCardItself`), and at last the card itself.
   *
   * @returns The target
   */
  focusTarget(): HTMLElement {
    const root = this.host.root();
    for (const selector of [
      '.toolbar-actions button',
      '.todo-title-end button',
      '.card-tap-control',
      'ha-card',
    ]) {
      const found = root?.querySelector<HTMLElement>(selector);
      if (found) return found;
    }
    return this.host.focusTarget();
  }

  /**
   * The gates a write from this host adds to the coordinator's (spec §3.4), read again before every
   * send: the card, the card that owns the write (the overlay's opener) and the coordinator all on
   * the one connection the write started on, neither card being edited, its list still on both, and
   * the lock still allowing what the write does (spec §3.9), the opener's own as it is now as well
   * as the one the overlay was opened with. Checking off and adding are never locked. A card that
   * let go of its connection by going away has not moved: its flushed check-offs go out through the
   * connection they started on (D4). A closed overlay's are read against its opener, which may have
   * moved or dropped the list since.
   *
   * @param listId - The list
   * @param lock - The lock the write needs open, for an edit or a delete
   * @returns The gate
   */
  gate(listId: string, lock?: 'allow_edit' | 'allow_delete'): () => Reason | null {
    const ops = this.consumer.ops;
    const owner = this.owner();
    const connection = owner.hass()?.connection;
    // An overlay still on a connection its opener has left writes through neither.
    const here = this.host.hass()?.connection;
    return () => {
      const now = this.consumer.ops;
      return (now !== undefined && now !== ops) ||
        here !== connection ||
        this.host.hass()?.connection !== connection ||
        owner.hass()?.connection !== connection
        ? 'connection'
        : this.host.inert() || owner.inert()
          ? 'edited'
          : !this.host.setup().lists.includes(listId) ||
              !owner.setup().lists.includes(listId) ||
              // A list the viewer's conditions hide takes no writes (backlog item 671).
              this.gone().has(listId)
            ? 'unconfigured'
            : lock &&
                (!this.todos()[lock] ||
                  (owner !== this.host && !resolveTodos(owner.config().todos)[lock]))
              ? 'locked'
              : null;
    };
  }

  /**
   * Starts moving a to-do from this host (spec §12.3): the copy to `target`, then the original
   * deleted from `source`, through the coordinator. The move holds a lease of its own on both lists
   * while it runs, so closing the popover or the overlay that started it neither aborts it nor lets
   * the lists go. Its gate, read before every send, closes once the dashboard card that owns the
   * write leaves the page, once either list leaves this host or that card, once the lock withholds
   * an edit or a delete (spec §3.9), or while the card is edited.
   *
   * @param source - The item's list
   * @param uid - The item
   * @param target - The list it moves to
   * @param draft - What the copy carries
   * @param onChange - Told as the move moves on
   * @returns The move, or undefined where this host has no connection
   */
  move(
    source: string,
    uid: string,
    target: string,
    draft: MoveDraft,
    onChange?: (move: MoveOperation) => void,
    describe?: () => string | null,
  ): MoveOperation | undefined {
    const ops = this.consumer.ops;
    const hass = this.host.hass();
    if (!ops || !hass) return undefined;
    const lease = this.store.consume(() => {});
    lease.update(hass, [source, target]);
    if (lease.ops !== ops) {
      lease.release();
      return undefined;
    }
    let written = draft.description;
    const gates = [
      this.gate(source, 'allow_edit'),
      this.gate(source, 'allow_delete'),
      // The notes go whole, so a list that keeps fewer characters refuses them (backlog item 817).
      limitedGate(hass, target, () => written, this.gate(target)),
    ];
    const cardId = this.host.cardId;
    const move = startMove({
      ops,
      source,
      uid,
      target,
      draft,
      ...(describe && { describe: () => (written = describe()) }),
      readFresh: (listId) => lease.readFresh(listId),
      gate: () =>
        this.owners(cardId) === undefined
          ? 'released'
          : gates.reduce<Reason | null>((reason, gate) => reason ?? gate(), null),
      onChange,
    });
    void move.settled.then(() => lease.release());
    return move;
  }

  /**
   * Says something in a status region: this host's while it is on the page, else the one of the
   * card that owns its writes, as the overlay's opener once the overlay has closed (spec §12.3
   * step 10).
   *
   * @param text - The words
   * @param sayHere - A surface's own live region, if it has one
   */
  announce(
    text: string,
    sayHere?: (text: string, sayOutside: (text: string) => void) => void,
  ): void {
    const words = this.inDirection(text);
    if (sayHere && this.host.root()?.host.isConnected !== false) {
      sayHere(words, (later) => this._announceOutside(later));
    } else {
      this._announceOutside(words);
    }
  }

  private _announceOutside(words: string): void {
    if (this.host.root()?.host.isConnected === false) this.owner().announce(words);
    else this.host.announce(words);
  }

  /**
   * Runs something once the host goes, as its lists are let go.
   *
   * @param release - What to run
   */
  onRelease(release: () => void): void {
    this.releases.add(release);
  }

  /** Tracks the input modality while a surface that draws checkboxes exists. */
  trackModality(): () => void {
    if (this.modalityStops++ === 0) this.stopModality = trackModality();
    let stopped = false;
    return () => {
      if (stopped || this.modalityStops === 0) return;
      stopped = true;
      if (--this.modalityStops === 0) this.stopModality?.();
    };
  }

  /** The host goes: its check-offs flushed where they are its own, its lists let go. */
  release(store: TodoStore): void {
    if (this.host.ownsCheckoffs) store.flush(this.host.cardId);
    this.consumer.release();
    this.stopModality?.();
    this.modalityStops = 0;
    this.watchers.clear();
    for (const release of [...this.releases]) release();
    this.releases.clear();
  }
}
