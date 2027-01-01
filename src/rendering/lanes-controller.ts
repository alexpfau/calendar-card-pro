/**
 * The lanes' part of the card element: which lanes a day draws, from the profiles, calendars and lists
 * shown, whose events and to-dos each takes, and how List draws them, side by side, scrolling or one
 * under another. What a lane draws is `lanes.ts`'s.
 */

import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';

import * as Activation from './activation';
import { FADE, drawnScale } from './edge-fade';
import type { NamedLanes } from './grid';
import * as LaneRender from './lanes';
import type * as Overlay from './overlay';
import * as Render from './render';
import { seenIn } from './veil';
import * as Profiles from '../config/profiles';
import * as TodoConfig from '../config/todo-config';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import type { TodoHost, TodoRuntime } from '../todos/kit';
import * as Localize from '../translations/localize';
import { computedPx } from '../utils/content-box';
import * as Lanes from '../utils/lanes';
import { watchSizes } from '../utils/rests';
import * as Visibility from '../utils/visibility';

/** No lanes: the layout on screen draws none (`lanesDrawn`). */
const NO_LANES: ReadonlyArray<Lanes.Lane> = Object.freeze([]);

/** Nobody hidden. */
const NONE_HIDDEN: ReadonlySet<string> = new Set();

/**
 * The lists that make a lane their own, without those the viewer's visibility conditions hide, so
 * a lane of a hidden list's own takes no room and is not drawn (backlog item 671).
 *
 * @param lists - `laneLists`
 * @param gone - The lists the conditions hide
 * @returns The lists shown
 */
function shownLaneLists(
  lists: Types.Config['todo_lists'],
  gone: ReadonlySet<string>,
): Types.Config['todo_lists'] {
  if (gone.size === 0 || !Array.isArray(lists)) return lists;
  return lists.filter((list) => !gone.has(typeof list === 'string' ? list : String(list.entity)));
}

/** What the lanes ask of the card. */
export interface LanesHost {
  activeHiddenCalendars(): ReadonlySet<string>;
  /** Whether one of these calendars, shown here, could not be loaded. */
  calendarsFailed(ids: ReadonlyArray<string>): boolean;
  config(): Types.Config;
  drawnHidden(): ReadonlySet<string>;
  effectiveConfig(): Types.Config;
  /** Whether the names of Grid's lanes scroll out of view (`ScrollController.headScrollsAway`). */
  headScrollsAway(): boolean;
  /** Whether the page shown lacks a calendar still to answer. */
  pagePartial(): boolean;
  effectiveLanguage(): string;
  effectiveView(): Types.EffectiveView;
  fitConfig(): Types.Config;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  /**
   * What a lane may say of a calendar that failed: none where nothing did, or everything, which the
   * notice at the card's foot says once.
   */
  laneFailures(): LaneFailures | null;
  measuredWidthPx(): number | null;
  overlayFrame(): Overlay.OverlayFrame | undefined;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  safeHass(): Types.Hass | null;
  todoHost(): TodoHost;
  todos(): TodoRuntime | null | undefined;
  todoSetup(): TodoConfig.TodoSetup;
  visibility(): Visibility.EntryVerdicts;
}

/**
 * Where a failed lane's words start, in pixels: below where the hours fade out under the pinned rows
 * (`.grid-lane-says` in the stylesheet).
 */
const NOTE_FROM = 24;

/** The calendars that failed on a card where another answered. */
export interface LaneFailures {
  readonly failed: ReadonlySet<string>;
  /** Whether an earlier load of a calendar is still what the card draws of it. */
  known(id: string): boolean;
  /** What a lane says of it, by its name and calendars (`Render.renderLaneFailure`). */
  note(name: string, ids: ReadonlyArray<string>, aloud: boolean): TemplateResult;
}

/**
 * One card's lanes. Everything here is worked out when it is asked for and remembered per
 * configuration; what List's lanes were drawn as last holds the next answer, so a width near a
 * threshold does not flip them.
 */
export class LanesController {
  constructor(private readonly _host: LanesHost) {}

  /** The lists that make a lane their own (`laneLists`), and what they were read from. */
  private _laneListsCache?: {
    config: Types.Config;
    source: unknown;
    lists: NonNullable<Types.Config['todo_lists']>;
  };

  /** The legend's hidden set with the lists taken off empty (`_laneHiddenIds`), and its parts. */
  private _laneHiddenCache: {
    hidden: ReadonlySet<string>;
    veiled: ReadonlySet<string>;
    ids: ReadonlySet<string>;
  } | null = null;

  /** The lanes the layout on screen draws (`lanesDrawn`), and what they were found from. */
  private _shownLanesCache: {
    config: Types.Config;
    view: Types.EffectiveView;
    visibility: Visibility.EntryVerdicts;
    hidden: ReadonlySet<string>;
    lanes: ReadonlyArray<Lanes.Lane>;
  } | null = null;

  /** The room Grid's lanes were last counted (`gridLanesFitted`), and from what. */
  private _gridLanesCache: {
    config: Types.Config;
    visibility: Visibility.EntryVerdicts;
    hidden: ReadonlySet<string>;
    count: number;
  } | null = null;

  /**
   * How the list drew its lanes last (`listLaneMode`), which its next fit holds against, as a
   * day-column view's holds against its columns on screen.
   */
  listLaneModeDrawn: ViewConfig.ListLaneMode | null = null;

  /** How the list draws its lanes (`listLaneMode`), and what that was decided from. */
  private _listLaneModeCache: {
    config: Types.Config;
    width: number | null;
    drawn: ViewConfig.ListLaneMode | null;
    dateColumn: number | null;
    mode: ViewConfig.ListLaneMode | null;
  } | null = null;

  /**
   * The list's date column's width as drawn, padding aside, and the configuration it was drawn
   * under: what the lanes' fit reads in place of its estimate, which cannot size a day number
   * given in `em` or `calc()` (`measureListDateColumn`).
   */
  private _listDateColumn: { config: Types.Config; px: number } | null = null;

  /** The date column `measureListDateColumn` watches for a change of size, and its observer. */
  dateColumnWatched: HTMLElement | null = null;
  dateColumnObserver: ResizeObserver | null = null;

  /** The events area whose sideways scroll the card watches while a list's lanes scroll. */
  laneScrollArea: HTMLElement | null = null;

  /**
   * The lists that make a lane their own (backlog item 494), each as the lane it makes, for the
   * fit and the lanes drawn alike: read once against every calendar on the card, those hidden
   * from this viewer included, so a calendar's lane name is never a list's own for one viewer and
   * a calendar's for another; from the opener's lists in the overlay, as `todos.js` reads them;
   * and none on a card whose to-dos are off, so no lane stands empty there. The configuration's
   * own `todo_lists` where it has none, which leaves a card without lists as it was.
   *
   * @param config - The card's configuration
   * @returns `{ entity, lane }` per list, or the configuration's own `todo_lists`
   */
  laneLists(config: Types.Config): Types.Config['todo_lists'] {
    const source =
      this._host.todoSetup().kind === 'none'
        ? undefined
        : (this._host.overlayFrame()?.todos?.lists ?? config.todo_lists);
    if (source == null && config.todo_lists == null) return config.todo_lists;
    const cache = this._laneListsCache;
    if (cache && cache.config === config && cache.source === source) return cache.lists;
    const lists = Lanes.listLanes(source, config.entities).flatMap((lane) =>
      lane.lists!.map((entity) => ({ entity, lane: lane.key })),
    );
    this._laneListsCache = { config, source, lists };
    return lists;
  }

  /**
   * The lists that make a lane their own for this viewer, for the fit and the lanes drawn alike:
   * `laneLists` without those hidden from them, and with a profile's lists where another profile's
   * lane, which they are drawn in, holds only calendars hidden from them: its to-dos keep the lane,
   * under a name they see. A lane named by text goes with its calendars, whose name it is.
   *
   * @param config - The card's configuration
   * @returns `{ entity, lane }` per list, or the configuration's own `todo_lists`
   */
  seenLaneLists(config: Types.Config): Types.Config['todo_lists'] {
    const { hidden, lists: gone } = this._host.visibility();
    const own = shownLaneLists(this.laneLists(config), gone);
    if (hidden.size === 0 || !Array.isArray(own)) return own;
    // `Lanes.listLanes` leaves out those whose lane a calendar they see still draws in.
    const drawn = [...(this._identityLaneLists(gone) ?? [])].flatMap(([lane, ids]) =>
      Profiles.isProfileUnit(lane) ? ids.map((entity) => ({ entity, lane })) : [],
    );
    return drawn.length > 0 ? [...own, ...drawn] : own;
  }

  /**
   * The lanes the layout on screen draws, in order (`lanes`): those of the entries shown to this
   * viewer, less those whose every calendar the calendar filter hides. None where the layout
   * draws none.
   */
  get lanesDrawn(): ReadonlyArray<Lanes.Lane> {
    const config = this._host.effectiveConfig();
    const view = this._host.effectiveView();
    if (!Lanes.lanesOn(config, view)) return NO_LANES;

    const visibility = this._host.visibility();
    const hidden = this._laneHiddenIds(view);
    const cache = this._shownLanesCache;
    if (
      cache &&
      cache.config === config &&
      cache.view === view &&
      cache.visibility === visibility &&
      cache.hidden === hidden
    ) {
      return cache.lanes;
    }

    const lanes = this._lanesOf(config, view, hidden);
    this._shownLanesCache = { config, view, visibility, hidden, lanes };
    return lanes;
  }

  /** The lanes a layout with lanes on draws for this viewer, less those a set of ids leaves out. */
  private _lanesOf(
    config: Types.Config,
    view: Types.EffectiveView,
    hidden: ReadonlySet<string>,
  ): ReadonlyArray<Lanes.Lane> {
    const drawnIn = new Map<string, string[]>();
    for (const [lane, ids] of this._identityLaneLists(this._host.visibility().lists) ?? []) {
      const key = Lanes.laneDrawnFor(lane, config);
      drawnIn.set(key, [...(drawnIn.get(key) ?? []), ...ids]);
    }
    const visibility = this._host.visibility();
    const entities =
      visibility.hidden.size === 0
        ? config.entities
        : config.entities.filter((entry) => !Visibility.configEntryHidden(entry, visibility));
    return Lanes.shownLanes(
      Lanes.laneUniverse(
        {
          ...config,
          entities,
          todo_lists: this.seenLaneLists(config),
        },
        view,
      ),
      hidden,
      drawnIn,
    );
  }

  /** The configuration with a lane for everybody, as it is before a viewer leaves anyone out. */
  private _unsplit(config: Types.Config): Types.Config {
    const { lanesShown, ...shown } = config._shown ?? {};
    return lanesShown ? { ...config, _shown: shown } : config;
  }

  private _othersHiddenCache: {
    readonly config: Types.Config;
    readonly ids: ReadonlySet<string>;
  } | null = null;

  /**
   * Whom a viewer hides by hiding the lane they share (backlog item 970), as the calendar filter's
   * keys: their profiles and their lists. Nobody where the layout on screen draws no lanes.
   */
  get othersHidden(): ReadonlySet<string> {
    const config = this._host.config();
    if (config._shown?.lanesShown?.others !== false) return NONE_HIDDEN;
    if (!Lanes.lanesOn(this._host.effectiveConfig(), this._host.effectiveView())) {
      return NONE_HIDDEN;
    }
    const cache = this._othersHiddenCache;
    if (cache?.config === config) return cache.ids;
    const isOut = (key: string) => Lanes.laneDrawnFor(key, config) === Lanes.OTHERS_LANE;
    const ids = new Set<string>();
    for (const entry of config.entities) {
      if (isOut(Lanes.laneKey(entry))) ids.add(Profiles.filterUnit(entry));
    }
    for (const list of [config.todo_lists ?? []].flat()) {
      if (typeof list !== 'string' && typeof list.lane === 'string' && isOut(list.lane)) {
        ids.add(String(list.entity));
      }
    }
    this._othersHiddenCache = { config, ids };
    return ids;
  }

  /**
   * How many lanes a layout would draw for this viewer with its lanes on, whoever the calendar filter
   * hides: what decides whether there is anything to switch. None where the browser can't draw them.
   *
   * @param view - The layout
   */
  lanesToHave(view: Types.EffectiveView): number {
    const drawn = ViewConfig.resolveEffectiveConfig(this._host.config(), view);
    const config = { ...this._unsplit(drawn), lanes: true };
    return Lanes.lanesOn(config, view) ? this._lanesOf(config, view, NONE_HIDDEN).length : 0;
  }

  /**
   * How many lanes Grid would draw for this viewer from a configuration, once its lanes are on, with
   * whoever shares the others' lane in it.
   *
   * @param config - The configuration
   * @param filtered - Without those the calendar filter hides
   */
  gridLanesIn(config: Types.Config, filtered: boolean): number {
    const grid = { ...ViewConfig.resolveEffectiveConfig(config, 'grid'), lanes: true };
    const hidden = filtered ? this._laneHiddenIds('grid') : NONE_HIDDEN;
    return Math.max(1, this._lanesOf(grid, 'grid', hidden).length);
  }

  /**
   * Every lane a layout could draw for this viewer with its lanes on, whoever the filter hides and
   * whoever this device left out: who the mode menu lets choose from.
   *
   * @param view - The layout
   * @returns Their heads, in the order they are drawn
   */
  lanesToChoose(view: Types.EffectiveView): LaneRender.LaneHead[] {
    return this.laneHeadings(this._everyLane(view));
  }

  /** The same lanes by key alone, of the layout on screen, or of List where it can have none. */
  get laneKeysToChoose(): string[] {
    const view = this._host.effectiveView();
    return this._everyLane(Lanes.LANE_VIEWS.has(view) ? view : 'list').map(({ key }) => key);
  }

  private _everyLane(view: Types.EffectiveView): ReadonlyArray<Lanes.Lane> {
    const config = {
      ...this._unsplit(ViewConfig.resolveEffectiveConfig(this._host.config(), view)),
      lanes: true,
    };
    return this._lanesOf(config, view, NONE_HIDDEN);
  }

  /**
   * How many lanes Grid gives room in each day: those it draws with the calendar filter, one at
   * least, so hiding someone brings days back. Held while the filter's menu is open, where someone
   * may still be choosing, and counted anew once it closes. Null where Grid draws no lanes.
   *
   * @param held - Whether to keep the last count
   */
  gridLanesFitted(held: boolean): number | null {
    const config = this._gridConfig;
    if (!Lanes.lanesOn(config, 'grid')) return null;
    const visibility = this._host.visibility();
    const hidden = this._laneHiddenIds('grid');
    const cache = this._gridLanesCache;
    if (cache && cache.config === this._host.config() && cache.visibility === visibility) {
      if (held || cache.hidden === hidden) return cache.count;
    }
    const count = Math.max(1, this._lanesOf(config, 'grid', hidden).length);
    this._gridLanesCache = { config: this._host.config(), visibility, hidden, count };
    return count;
  }

  /** The configuration as Grid reads it, whichever layout is on screen. */
  private get _gridConfig(): Types.Config {
    return ViewConfig.resolveEffectiveConfig(this._host.config(), 'grid');
  }

  /**
   * The lists drawn into a profile's lane, by lane, without those this viewer's conditions hide or
   * that stay off calendar days: what keeps the lane while its calendars are hidden. A list whose
   * profile draws no lane (`lane: false`) keeps none.
   *
   * @param gone - The lists this viewer's conditions hide
   * @returns The lists, by lane key
   */
  private _identityLaneLists(
    gone: ReadonlySet<string>,
  ): ReadonlyMap<string, ReadonlyArray<string>> | undefined {
    const projection = this._host.config()._profiles;
    if (projection === undefined || this._host.todoSetup().kind === 'none') return undefined;
    // Read as `normalizeTodoLists` reads it: the first entry naming a list decides.
    const lanes = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const item of [this._host.config().todo_lists ?? []].flat()) {
      const entry = typeof item === 'string' ? { entity: item } : item;
      const id = entry?.entity;
      if (typeof id !== 'string' || seen.has(id)) continue;
      seen.add(id);
      const key = typeof entry.lane === 'string' ? entry.lane : undefined;
      if (key === undefined || entry.show_in_calendar === false || gone.has(id)) continue;
      if (projection.lists[id] === undefined || !this._host.todoSetup().lists.includes(id))
        continue;
      lanes.set(key, [...(lanes.get(key) ?? []), id]);
    }
    return lanes;
  }

  /**
   * What the lanes drawn leave out: the calendars and lists the legend hides, and the lists
   * `hide_when_empty` takes off while they hold no open to-do (#1365), so a lane of an empty
   * list's own takes no room. The legend's own set where no list is taken off, which a card
   * without lists always is, and the same set while neither moved.
   *
   * @param view - The layout the lanes are for
   */
  private _laneHiddenIds(view: Types.EffectiveView): ReadonlySet<string> {
    const hidden = this._host.drawnHidden();
    // Asked on a card that has lists alone: asking holds them.
    if (this._host.todoSetup().kind === 'none') return hidden;
    const veiled = this._host.todos()?.veiledLists?.(this._host.todoHost(), view);
    if (!veiled?.size) return hidden;
    const cache = this._laneHiddenCache;
    if (cache?.hidden === hidden && cache.veiled === veiled) return cache.ids;
    const ids = new Set([...hidden, ...veiled]);
    this._laneHiddenCache = { hidden, veiled, ids };
    return ids;
  }

  /**
   * Each lane's head, a lane of a list's own named, labeled and colored as `todos.js` draws its
   * lists (`LaneRender.laneHeads`).
   *
   * @param lanes - The lanes drawn
   * @returns Their heads
   */
  laneHeadings(lanes: ReadonlyArray<Lanes.Lane>): LaneRender.LaneHead[] {
    const listed = lanes.some((lane) => lane.lists);
    const lists = listed
      ? new Map(
          (this._host.todos()?.chrome?.(this._host.todoHost()).lists ?? []).map((list) => [
            list.id,
            list,
          ]),
        )
      : undefined;
    // A list `hide_when_empty` takes off (#1365) names and colors no lane it shares with another.
    const veiled = listed
      ? this._host.todos()?.veiledLists?.(this._host.todoHost(), this._host.effectiveView())
      : undefined;
    const heads = veiled?.size
      ? lanes.map((lane) =>
          lane.lists ? { ...lane, lists: lane.lists.filter((id) => !veiled.has(id)) } : lane,
        )
      : lanes;
    return LaneRender.laneHeads(
      heads,
      this._host.effectiveConfig(),
      this._host.safeHass(),
      lists,
      this._host.effectiveLanguage(),
    );
  }

  /** Whether Grid shades a lane as last drawn. */
  private _untold = false;

  /** The shaded lanes that leave it to the card's foot to say why, by place. */
  private _quiet: ReadonlySet<number> = new Set();

  /** What each lane's words took when they were last drawn, at this width: their height, and if cut. */
  private _notes: { readonly key: string; readonly took: Map<number, number> } | null = null;

  /**
   * Has a failed lane in Grid say why in its hours only where the words and their Retry fit there
   * whole, and no timed to-do of the first day stands in the lane, which they would cover. Elsewhere it
   * is shaded alone, and the card's foot says it.
   *
   * After every update, and whenever the events area or what is over the hours changes its size.
   */
  settleNotes(): void {
    if (!this._untold) {
      this._quiet = new Set();
      return;
    }
    const root = this._host.renderRoot();
    const area = root.querySelector<HTMLElement>('.content-container');
    // Days that slide have others drawn before the one in view.
    const [day] = seenIn(root, '.grid-day-body');
    if (!area || !day || area.clientHeight <= 0) return;
    const shades = [...day.querySelectorAll<HTMLElement>('.grid-lane-untold')];
    const key = [area.clientWidth, shades.length, getComputedStyle(day).fontSize].join();
    if (this._notes?.key !== key) this._notes = { key, took: new Map() };
    const { took } = this._notes;
    for (const says of day.querySelectorAll<HTMLElement>('.grid-lane-says')) {
      const note = says.firstElementChild as HTMLElement;
      const cut = note.scrollWidth > note.clientWidth + 1;
      took.set(Number(says.dataset.lane), cut ? Infinity : note.offsetHeight);
    }
    const scale = drawnScale(area);
    const over =
      (day.getBoundingClientRect().top - area.getBoundingClientRect().top) / scale + area.scrollTop;
    const room = Math.min(area.clientHeight - over, day.offsetHeight) - NOTE_FROM;
    const marks = [...root.querySelectorAll<HTMLElement>('.todo-grid-day')]
      .filter(({ style }) => style.gridColumn === day.style.gridColumn)
      .flatMap((layer) => [...layer.querySelectorAll('.todo-grid-marker')])
      .map((mark) => mark.getBoundingClientRect());
    const quiet = new Set(
      shades.flatMap((shade) => {
        const lane = Number(shade.dataset.lane);
        const { left, right } = shade.getBoundingClientRect();
        const covers = marks.some((mark) => mark.left < right && mark.right > left);
        return covers || (took.get(lane) ?? 0) > room ? [lane] : [];
      }),
    );
    if (quiet.size === this._quiet.size && [...quiet].every((lane) => this._quiet.has(lane)))
      return;
    this._quiet = quiet;
    this._host.requestUpdate();
  }

  /** The calendars whose failure their lane says as last drawn, which the card's notice leaves out. */
  toldInLanes: ReadonlySet<string> = new Set();

  /**
   * Has each lane whose every calendar failed say so in its header. One that shares its lane with a
   * calendar that loaded is left to the notice at the card's foot, which names it, and so is one of
   * another profile than the header names, who would be taken for the one it concerns.
   *
   * @param heads - The lanes drawn, as `laneHeadings` heads them
   * @param inHours - Whether they are Grid's, which says it in the lane's hours: only of calendars
   *   nothing is known of, as an earlier load's events need the hours, and only where it has room there
   *   (`settleNotes`)
   * @returns Them, and what they say
   */
  tellFailures(
    heads: ReadonlyArray<LaneRender.LaneHead>,
    inHours = false,
  ): ReadonlyArray<LaneRender.LaneHead> {
    const failures = this._host.laneFailures();
    const failed = (head: LaneRender.LaneHead) =>
      failures &&
      !head.holdsOthers &&
      head.entityIds.length > 0 &&
      head.entityIds.every((id) => failures.failed.has(id) && !(inHours && failures.known(id)));
    const told = heads.filter(failed);
    this._untold = inHours && told.length > 0;
    const quiet = (head: LaneRender.LaneHead) => inHours && this._quiet.has(heads.indexOf(head));
    this.toldInLanes = new Set(
      told.filter((head) => !quiet(head)).flatMap((head) => head.entityIds),
    );
    if (!failures || told.length === 0) return heads;
    return heads.map((head) =>
      failed(head)
        ? {
            ...head,
            failed: {
              note: (aloud) => failures.note(head.name, head.entityIds, aloud),
              known: head.entityIds.every((id) => failures.known(id)),
              ...(quiet(head) && { quiet: true }),
            },
          }
        : head,
    );
  }

  /**
   * How Grid names its lanes under each date, unless `lane_headers: never` leaves them unnamed. One
   * that holds nothing all day says so to a screen reader (`_laneAnswered`): shown, the words took a
   * line of every lane, and its empty hours say it.
   *
   * @param heads - The lanes drawn, as `laneHeadings` heads them
   * @returns The names, or undefined for none
   */
  namedLanes(heads: ReadonlyArray<LaneRender.LaneHead>): NamedLanes | undefined {
    if (heads.length === 0) return undefined;
    const config = this._host.effectiveConfig();
    if (ViewConfig.resolveTimeGridOption(config, 'lane_headers') === 'never') return undefined;
    const words = Localize.getTranslations(this._host.effectiveLanguage());
    return {
      of: this._host.headScrollsAway() ? undefined : heads.map(LaneRender.laneOfEvent),
      head: (index, empty, overdue) =>
        LaneRender.renderGridLaneHeader(
          heads[index],
          empty && this._laneAnswered(heads[index])
            ? html`<span class="label-name">${words.laneEmpty}</span>`
            : nothing,
          overdue,
        ),
    };
  }

  /** Whether every calendar and list of a lane has answered, so what it holds is all there is. */
  private _laneAnswered(head: LaneRender.LaneHead): boolean {
    if (this._host.pagePartial() || this._host.calendarsFailed(head.entityIds)) return false;
    if (this._host.todoSetup().kind === 'none') return true;
    const chrome = this._host.todos()?.chrome?.(this._host.todoHost());
    return chrome?.laneWaits?.(head.key) === false;
  }

  /**
   * Which of the lanes drawn holds the new event, or the event a press moves: the lane the press
   * was in while it holds the event's calendar, else the first lane that does.
   *
   * @param shown - The new event
   * @returns The lane, its place and how many there are, or undefined where none holds it
   */
  newLane(shown: {
    readonly calendarId?: string;
    readonly lane?: string;
  }): { key: string; index: number; count: number } | undefined {
    const lanes = this.lanesDrawn;
    if (lanes.length === 0) return undefined;

    const holds = (lane: Lanes.Lane) =>
      shown.calendarId === undefined || lane.entityIds.includes(shown.calendarId);
    let index = lanes.findIndex((lane) => lane.key === shown.lane && holds(lane));
    if (index < 0 && shown.calendarId !== undefined) index = lanes.findIndex(holds);
    return index < 0 ? undefined : { key: lanes[index].key, index, count: lanes.length };
  }

  /**
   * The calendars of a lane drawn, in order, for a new event pressed in it to start in.
   *
   * @param lane - The lane's key, if the press was in one
   * @returns Its calendars, or none
   */
  laneCalendars(lane: string | undefined): ReadonlyArray<string> {
    if (lane === undefined) return [];
    const shown = this.lanesDrawn.find((candidate) => candidate.key === lane);
    if (!shown) return [];
    // A calendar visible elsewhere can still be hidden in the pressed lane.
    const hidden = this._host.activeHiddenCalendars();
    return [
      ...new Set(
        shown.entries
          .filter((entry) => !Profiles.entryFiltered(entry, hidden))
          .map((entry) => entry.entity),
      ),
    ];
  }

  /**
   * How the list on screen draws its lanes at the card's width (`ViewConfig.resolveListLaneMode`):
   * side by side, scrolling sideways, or not at all under `lanes_fallback: list`. Null where the
   * layout on screen is not List, or the list draws no lanes.
   */
  get listLaneMode(): ViewConfig.ListLaneMode | null {
    if (this._host.effectiveView() !== 'list') return null;
    const config = this._host.fitConfig();
    const width = this._host.measuredWidthPx();
    const drawn = this.listLaneModeDrawn;
    const measured = this._listDateColumn;
    const dateColumn = measured && measured.config === config ? measured.px : null;
    const cache = this._listLaneModeCache;
    if (
      cache &&
      cache.config === config &&
      cache.width === width &&
      cache.drawn === drawn &&
      cache.dateColumn === dateColumn
    ) {
      return cache.mode;
    }
    const mode = ViewConfig.resolveListLaneMode(config, width, drawn, dateColumn);
    this._listLaneModeCache = { config, width, drawn, dateColumn, mode };
    return mode;
  }

  /** Whether the list on screen draws lanes that scroll sideways, which a swipe then leaves be. */
  get listLanesScroll(): boolean {
    return this.listLaneMode === 'scroll' && this.lanesDrawn.length > 0;
  }

  /**
   * The lanes the list on screen draws a column for each of, and whether they scroll, or
   * undefined for the plain list.
   */
  lanesInList(): Render.ListLanes | undefined {
    const mode = this.listLaneMode;
    if (mode !== 'matrix' && mode !== 'scroll') return undefined;
    const lanes = this.lanesDrawn;
    if (lanes.length === 0) return undefined;
    return {
      heads: this.laneHeadings(lanes),
      scrolls: mode === 'scroll',
    };
  }

  /**
   * Follows the events area's sideways scroll while a list's lanes scroll, and marks it
   * `data-lanes-before` while some lie scrolled under the dates, where they fade beside them
   * (`edge-fade.ts`), which a day's notice keeps clear of. Reconciled after every update, as the
   * area or the mode may have changed.
   */
  syncLaneScroll(): void {
    const area = this.listLanesScroll
      ? this._host.renderRoot().querySelector<HTMLElement>('.content-container')
      : null;
    if (area !== this.laneScrollArea) {
      this.laneScrollArea?.removeEventListener('scroll', this.markLanesBefore);
      this.laneScrollArea?.removeAttribute('data-lanes-before');
      this.laneScrollArea = area;
      area?.addEventListener('scroll', this.markLanesBefore, { passive: true });
    }
    this.markLanesBefore();
    this.pinLaneNotice();
  }

  /**
   * Where the dates that stay over scrolling lanes end, from the events area's inline start: what
   * the fade beside them starts at.
   *
   * @param area - The events area
   * @returns CSS pixels, or null where no lanes scroll
   */
  datesEnd(area: HTMLElement): number | null {
    const corner =
      area === this.laneScrollArea
        ? area.querySelector<HTMLElement>('.lane-matrix-scrolls > .lane-heads > .lane-corner')
        : null;
    if (!corner) return null;
    const box = area.getBoundingClientRect();
    const dates = corner.getBoundingClientRect();
    const rtl = getComputedStyle(area).direction === 'rtl';
    return Math.max(0, rtl ? box.right - dates.left : dates.right - box.left) / drawnScale(area);
  }

  /**
   * Writes on a scrolling list's lane matrix where its dates end, how wide the events area is and
   * how long its fades are, for the notice a day with nothing in any lane keeps beside its date
   * while the lanes scroll under it (the stylesheet's `.lane-matrix-scrolls > .lane-day >
   * .lane-over`). Read after every update and resize, and as the date column changes size; written
   * only when moved.
   */
  pinLaneNotice(): void {
    const area = this.laneScrollArea;
    const matrix = area?.querySelector<HTMLElement>('.lane-matrix-scrolls');
    const corner = matrix?.querySelector<HTMLElement>(':scope > .lane-heads > .lane-corner');
    if (!area || !matrix || !corner) return;
    const room = area.clientWidth - (this.datesEnd(area) ?? 0);
    const write = (property: string, value: string) => {
      if (matrix.style.getPropertyValue(property) !== value) {
        matrix.style.setProperty(property, value);
      }
    };
    const dates = corner.getBoundingClientRect().width / drawnScale(area);
    write('--calendar-card-lane-date-end', `${dates}px`);
    write('--calendar-card-lane-fade', `${Math.max(0, Math.min(FADE, room / 3))}px`);
    write('--calendar-card-lane-room', `${area.clientWidth}px`);
  }

  /** Marks whether some lanes lie scrolled under the dates (`syncLaneScroll`). */
  readonly markLanesBefore = (): void => {
    const area = this.laneScrollArea;
    // Right to left, scrollLeft runs from 0 down, so its size is how far the area has scrolled.
    area?.toggleAttribute('data-lanes-before', Math.abs(area.scrollLeft) > 1);
  };

  /**
   * Measures the list's date column, padding aside, and redraws when that moves the lanes' fit.
   * Every day's date column is as wide as the largest date, beside lanes or in the plain list
   * alike, so one measurement holds in every mode, and the plain list a narrow card falls back to
   * measures it too. The column is watched as well, so a size the configuration does not change,
   * such as an inherited font, refits the lanes. Nothing laid out, as in a test DOM, measures
   * nothing and leaves the estimate.
   */
  measureListDateColumn(): void {
    // Not once the card has left the page: an update queued before it left still runs, and
    // would watch a column `disconnectedCallback` has already stopped watching.
    const date =
      !this._host.isConnected() || this.listLaneMode === null
        ? null
        : this._host.renderRoot().querySelector<HTMLElement>('.content-container .date-column');
    if (date !== this.dateColumnWatched) {
      this.dateColumnObserver?.disconnect();
      this.dateColumnObserver = null;
      this.dateColumnWatched = date;
      if (date && typeof ResizeObserver !== 'undefined') {
        this.dateColumnObserver = watchSizes(() => this._readListDateColumn());
        this.dateColumnObserver.observe(date);
      }
    }
    this._readListDateColumn();
  }

  /** Reads the watched date column's width (`measureListDateColumn`). */
  private _readListDateColumn(): void {
    const date = this.dateColumnWatched;
    if (!date?.isConnected) return;
    this.pinLaneNotice();
    const px = computedPx(getComputedStyle(date).width);
    if (!(px > 0)) return;
    const config = this._host.fitConfig();
    const last = this._listDateColumn;
    if (last && last.config === config && Math.abs(last.px - px) < 0.5) return;
    const before = this.listLaneMode;
    this._listDateColumn = { config, px };
    if (this.listLaneMode !== before) this._host.requestUpdate();
  }

  /**
   * Whether a lane a to-do list has of its own is drawn (backlog item 494). False on a card
   * without lists, which never reads its lanes for it.
   */
  get hasListLanes(): boolean {
    return this._host.todoSetup().kind !== 'none' && this.lanesDrawn.some((lane) => lane.lists);
  }

  /**
   * Whether a press there is in a list's own lane that takes a to-do now (`laneTodoLists`): where
   * `add-event` adds a to-do (`_addTodoInLane`).
   *
   * @param hit - Where the press landed
   * @returns Whether it is
   */
  laneTakesTodo(hit: Activation.DayHit | null | undefined): boolean {
    return this.laneTodoLists(hit) !== undefined;
  }

  /**
   * The lists of the list's own lane a press there is in, where one of them can take a to-do now
   * and the card is not being edited.
   *
   * @param hit - Where the press landed
   * @returns The lane's lists, or undefined anywhere else
   */
  laneTodoLists(hit: Activation.DayHit | null | undefined): ReadonlyArray<string> | undefined {
    if (hit?.lane === undefined || this._host.isBeingEdited()) return undefined;
    const lists = this.lanesDrawn.find((candidate) => candidate.key === hit.lane)?.lists;
    if (!lists) return undefined;
    const chrome = this._host.todos()?.chrome?.(this._host.todoHost()).lists ?? [];
    const hidden = this._host.drawnHidden();
    const takes = chrome.some(
      (list) => list.canAdd === true && lists.includes(list.id) && !hidden.has(list.id),
    );
    return takes ? lists : undefined;
  }
}
